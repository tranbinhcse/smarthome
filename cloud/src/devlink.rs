//! Cổng MQTT cho bo chủ (PROTOCOL.md mục 3–4). Máy chủ không phải broker: mỗi kết nối là một bo,
//! nên quyền "bo này được gửi tin của bo nào" kiểm ngay trong mã, không cần ACL của broker.

use std::io;
use std::time::Duration;

use bytes::BytesMut;
use rumqttc::mqttbytes::v4::{ConnAck, ConnectReturnCode, Packet, PubAck, Publish, SubAck, SubscribeReasonCode};
use rumqttc::mqttbytes::{Error as CodecError, QoS};
use serde_json::{Value, json};
use tokio::io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::mpsc;
use tokio::time::{Instant, sleep_until, timeout};

use crate::{App, hex, now, same, sha256};

const MAX_PACKET: usize = 64 * 1024;

/// Nhận kết nối mãi mãi. `tls` = None chỉ dùng khi phát triển.
pub async fn serve(app: App, listener: TcpListener, tls: Option<rumqttc::tokio_rustls::TlsAcceptor>) {
    loop {
        let Ok((sock, peer)) = listener.accept().await else { continue };
        let app = app.clone();
        let tls = tls.clone();
        tokio::spawn(async move {
            let r = match tls {
                Some(acc) => match timeout(Duration::from_secs(10), acc.accept(sock)).await {
                    Ok(Ok(s)) => handle(app, s).await,
                    _ => Ok(()),
                },
                None => handle(app, sock).await,
            };
            if let Err(e) = r {
                eprintln!("devlink {peer}: {e}");
            }
        });
    }
}

async fn read_packet<R: AsyncRead + Unpin>(rd: &mut R, buf: &mut BytesMut) -> io::Result<Packet> {
    loop {
        match Packet::read(buf, MAX_PACKET) {
            Ok(p) => return Ok(p),
            Err(CodecError::InsufficientBytes(_)) => {}
            Err(e) => return Err(io::Error::new(io::ErrorKind::InvalidData, format!("{e:?}"))),
        }
        if rd.read_buf(buf).await? == 0 {
            return Err(io::ErrorKind::UnexpectedEof.into());
        }
    }
}

async fn write_packet<W: AsyncWrite + Unpin>(wr: &mut W, p: Packet) -> io::Result<()> {
    let mut b = BytesMut::new();
    p.write(&mut b, MAX_PACKET)
        .map_err(|e| io::Error::new(io::ErrorKind::InvalidData, format!("{e:?}")))?;
    wr.write_all(&b).await
}

async fn handle<S: AsyncRead + AsyncWrite + Unpin>(app: App, stream: S) -> io::Result<()> {
    let (mut rd, mut wr) = tokio::io::split(stream);
    let mut buf = BytesMut::with_capacity(4096);

    let Ok(Ok(Packet::Connect(c))) = timeout(Duration::from_secs(10), read_packet(&mut rd, &mut buf)).await else {
        return Ok(());
    };
    let code = match &c.login {
        Some(l) => check_login(&app, &l.username, &l.password).await,
        None => ConnectReturnCode::BadUserNamePassword,
    };
    write_packet(&mut wr, Packet::ConnAck(ConnAck::new(code, false))).await?;
    if code != ConnectReturnCode::Success {
        return Ok(());
    }
    let device = c.login.unwrap().username;

    let (tx, mut rx) = mpsc::channel(64);
    let generation = app.attach(&device, tx);
    set_online(&app, &device).await;

    let keep = Duration::from_secs(u64::from(c.keep_alive.max(10)) * 3 / 2);
    let mut deadline = Instant::now() + keep;
    let mut pkid: u16 = 0;
    let result = loop {
        tokio::select! {
            r = read_packet(&mut rd, &mut buf) => {
                let Ok(p) = r else { break Ok(()) };
                deadline = Instant::now() + keep;
                match p {
                    Packet::Publish(p) => {
                        if p.qos == QoS::AtLeastOnce {
                            write_packet(&mut wr, Packet::PubAck(PubAck::new(p.pkid))).await?;
                        }
                        ingest(&app, &device, &p.topic, &p.payload).await;
                    }
                    Packet::Subscribe(s) => {
                        let codes = s.filters.iter().map(|_| SubscribeReasonCode::Success(QoS::AtLeastOnce)).collect();
                        write_packet(&mut wr, Packet::SubAck(SubAck::new(s.pkid, codes))).await?;
                        push_role(&app, &device).await;
                    }
                    Packet::PingReq => write_packet(&mut wr, Packet::PingResp).await?,
                    Packet::Disconnect => break Ok(()),
                    _ => {}
                }
            }
            out = rx.recv() => {
                let Some(out) = out else { break Ok(()) }; // bị thay bằng kết nối mới hoặc bị đá
                pkid = pkid % u16::MAX + 1;
                let mut p = Publish::new(out.topic, QoS::AtLeastOnce, out.payload);
                p.pkid = pkid;
                write_packet(&mut wr, Packet::Publish(p)).await?;
            }
            _ = sleep_until(deadline) => break Ok(()),
        }
    };
    if app.detach(&device, generation) {
        set_offline(&app, &device).await;
    }
    result
}

async fn check_login(app: &App, device: &str, secret: &str) -> ConnectReturnCode {
    let row: Option<(Vec<u8>, bool)> = sqlx::query_as("SELECT secret_hash, blocked FROM devices WHERE id = $1")
        .bind(device)
        .fetch_optional(&app.db)
        .await
        .unwrap_or(None);
    match row {
        Some((h, _)) if !same(&h, &sha256(secret.as_bytes())) => ConnectReturnCode::BadUserNamePassword,
        Some((_, true)) => ConnectReturnCode::NotAuthorized,
        Some(_) => ConnectReturnCode::Success,
        None => ConnectReturnCode::BadUserNamePassword,
    }
}

/// (nhà, vai trò, bo chủ của nhà) của một bo.
async fn placement(app: &App, device: &str) -> Option<(Option<i64>, Option<String>, Option<String>)> {
    sqlx::query_as(
        "SELECT d.home_id, d.role, h.id FROM devices d
         LEFT JOIN devices h ON h.home_id = d.home_id AND h.role = 'hub' WHERE d.id = $1",
    )
    .bind(device)
    .fetch_optional(&app.db)
    .await
    .unwrap_or(None)
}

async fn set_online(app: &App, device: &str) {
    let home: Option<Option<i64>> =
        sqlx::query_scalar("UPDATE devices SET online = true, last_seen = now() WHERE id = $1 RETURNING home_id")
            .bind(device)
            .fetch_optional(&app.db)
            .await
            .unwrap_or(None);
    if let Some(Some(home)) = home {
        app.emit(home, json!({"type": "status", "device": device, "online": true}));
    }
}

/// Bo chủ rớt thì cả nhà coi như rớt; bo khác chỉ rớt chính nó.
async fn set_offline(app: &App, device: &str) {
    let Some((Some(home), role, _)) = placement(app, device).await else { return };
    let hub = role.as_deref() == Some("hub");
    let _ = sqlx::query("UPDATE devices SET online = false WHERE home_id = $1 AND ($3 OR id = $2)")
        .bind(home)
        .bind(device)
        .bind(hub)
        .execute(&app.db)
        .await;
    app.emit(home, json!({"type": "status", "device": device, "online": false, "hub": role.as_deref() == Some("hub")}));
}

/// Gửi `v1/role` (và `v1/children` nếu là bo chủ) cho bo đang nối máy chủ.
pub async fn push_role(app: &App, device: &str) {
    let Some((home, role, hub)) = placement(app, device).await else { return };
    let msg = match role.as_deref() {
        Some("hub") => json!({"role": "hub"}),
        Some(_) => json!({"role": "node", "hub": hub}),
        None => json!({"role": null}),
    };
    app.send(device, "v1/role", msg.to_string().into_bytes());
    if let (Some(home), Some("hub")) = (home, role.as_deref()) {
        push_children(app, home).await;
    }
}

/// Gửi danh sách bo con cho bo chủ của nhà.
pub async fn push_children(app: &App, home: i64) {
    let rows: Vec<(String, String, Vec<u8>)> =
        sqlx::query_as("SELECT id, role, secret_hash FROM devices WHERE home_id = $1 AND NOT blocked")
            .bind(home)
            .fetch_all(&app.db)
            .await
            .unwrap_or_default();
    let Some(hub) = rows.iter().find(|r| r.1 == "hub").map(|r| r.0.clone()) else { return };
    let children: Vec<Value> =
        rows.iter().filter(|r| r.1 == "node").map(|r| json!({"id": r.0, "h": hex(&r.2)})).collect();
    app.send(&hub, "v1/children", Value::Array(children).to_string().into_bytes());
}

async fn ingest(app: &App, conn: &str, topic: &str, payload: &[u8]) {
    let parts: Vec<&str> = topic.split('/').collect();
    let ["v1", "d", id, kind] = parts[..] else { return };
    let Some((Some(home), _, hub)) = placement(app, id).await else { return };
    // Kết nối chỉ được nói thay chính nó, hoặc thay bo con nếu nó là bo chủ của nhà đó.
    if id != conn && hub.as_deref() != Some(conn) {
        eprintln!("devlink: bỏ {topic} từ {conn}");
        return;
    }
    let Ok(msg) = serde_json::from_slice::<Value>(payload) else { return };
    match kind {
        "state" => ingest_state(app, home, id, &msg).await,
        "status" => {
            let online = msg == "online";
            let _ = sqlx::query("UPDATE devices SET online = $2, last_seen = now() WHERE id = $1")
                .bind(id)
                .bind(online)
                .execute(&app.db)
                .await;
            app.emit(home, json!({"type": "status", "device": id, "online": online}));
        }
        "meta" => {
            let fw = msg["fw"].as_str().unwrap_or_default();
            let _ = sqlx::query("UPDATE devices SET fw = $2, last_seen = now() WHERE id = $1")
                .bind(id)
                .bind(fw)
                .execute(&app.db)
                .await;
        }
        "event" => app.emit(home, json!({"type": "event", "device": id, "event": msg})),
        "ack" => {
            let Some(cmd) = msg["id"].as_i64() else { return };
            let ok = msg["ok"].as_bool().unwrap_or(false);
            let err = msg["err"].as_str();
            let _ = sqlx::query(
                "UPDATE commands SET acked_at = now(), ok = $4, err = $5
                 WHERE id = $1 AND device_id = $2 AND home_id = $3 AND acked_at IS NULL",
            )
            .bind(cmd)
            .bind(id)
            .bind(home)
            .bind(ok)
            .bind(err)
            .execute(&app.db)
            .await;
            app.emit(home, json!({"type": "ack", "device": id, "command": cmd, "ok": ok, "err": err}));
        }
        _ => {}
    }
}

async fn ingest_state(app: &App, home: i64, id: &str, msg: &Value) {
    let Some(v) = msg["v"].as_object() else { return };
    let t = now();
    // Số đệm khi mất mạng được giữ giờ gốc; giờ lạ (tương lai, quá 2 ngày) thì lấy giờ nhận.
    let ts = msg["ts"].as_i64().filter(|ts| *ts <= t + 60 && *ts >= t - 2 * 86400).unwrap_or(t);
    let (mut keys, mut vals) = (Vec::new(), Vec::new());
    for (k, x) in v {
        let n = match x {
            Value::Number(n) => n.as_f64(),
            Value::Bool(b) => Some(f64::from(u8::from(*b))),
            _ => None,
        };
        if let Some(n) = n.filter(|n| n.is_finite()) {
            keys.push(k.clone());
            vals.push(n);
        }
    }
    let _ = sqlx::query("UPDATE devices SET reported = reported || $2, last_seen = now(), online = true WHERE id = $1")
        .bind(id)
        .bind(Value::Object(v.clone()))
        .execute(&app.db)
        .await;
    if !keys.is_empty() {
        let _ = sqlx::query(
            "INSERT INTO samples (home_id, device_id, key, ts, v)
             SELECT $1, $2, k, $3, v FROM UNNEST($4::text[], $5::float8[]) AS t(k, v)",
        )
        .bind(home)
        .bind(id)
        .bind(ts)
        .bind(&keys)
        .bind(&vals)
        .execute(&app.db)
        .await;
    }
    app.emit(home, json!({"type": "state", "device": id, "ts": ts, "v": v}));
}
