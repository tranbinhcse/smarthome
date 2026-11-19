//! Test đầu-cuối: PostgreSQL thật (cụm tạm dựng bằng initdb), cổng MQTT thật, HTTP qua router.
//! Cần `initdb`, `pg_ctl` trong PATH (Homebrew: postgresql).

use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use inix_cloud::api::HOME_ROUTES;
use inix_cloud::{App, api, devlink};
use rumqttc::{AsyncClient, Event, MqttOptions, Packet, QoS};
use serde_json::{Value, json};
use tokio::sync::mpsc;
use tower::ServiceExt;

const ADMIN: &str = "test-admin-token-0123456789abcdef0123";

/// Cụm PostgreSQL tạm, tắt và xoá khi test xong.
struct Pg {
    dir: PathBuf,
    port: u16,
}

impl Pg {
    fn start() -> Pg {
        // Tạo trước để Drop dọn thư mục cả khi khởi động lỗi.
        let pg = Pg {
            dir: std::env::temp_dir().join(format!("inix-pg-{}", inix_cloud::random_code(8))),
            port: 20000 + (rand::random::<u16>() % 20000),
        };
        // macOS: thiếu locale hợp lệ thì postgres từ chối chạy ("postmaster became multithreaded").
        let run = |c: &mut Command| {
            let out = c.env("LC_ALL", "C").output().expect("chạy lệnh PostgreSQL");
            assert!(out.status.success(), "{c:?}: {}", String::from_utf8_lossy(&out.stderr));
        };
        run(Command::new("initdb").args(["-A", "trust", "-U", "postgres", "--no-locale", "-E", "UTF8", "-D"]).arg(&pg.dir));
        let opts = format!("-k {} -p {} -c listen_addresses=''", pg.dir.display(), pg.port);
        run(Command::new("pg_ctl").args(["-w", "-l"]).arg(pg.dir.join("log")).arg("-D").arg(&pg.dir).args(["-o", &opts, "start"]));
        pg
    }
}

impl Drop for Pg {
    fn drop(&mut self) {
        let _ = Command::new("pg_ctl").args(["-m", "immediate", "-D"]).arg(&self.dir).arg("stop").output();
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

struct T {
    _pg: Pg,
    app: App,
    mqtt_port: u16,
}

async fn setup() -> T {
    setup_with(Duration::from_secs(15)).await
}

async fn setup_with(recheck: Duration) -> T {
    let pg = Pg::start();
    let opts = sqlx::postgres::PgConnectOptions::new()
        .socket(&pg.dir)
        .port(pg.port)
        .username("postgres")
        .database("postgres");
    let db = sqlx::postgres::PgPoolOptions::new().max_connections(5).connect_with(opts).await.unwrap();
    let app = App::with_recheck(db, ADMIN.to_string(), recheck).await.unwrap();
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let mqtt_port = l.local_addr().unwrap().port();
    tokio::spawn(devlink::serve(app.clone(), l, None));
    T { _pg: pg, app, mqtt_port }
}

impl T {
    async fn call(&self, method: &str, path: &str, token: Option<&str>, body: Value) -> (StatusCode, Value) {
        let mut req = Request::builder().method(method).uri(path).header("content-type", "application/json");
        if let Some(t) = token {
            req = req.header("authorization", format!("Bearer {t}"));
        }
        let body = if body.is_null() { Body::empty() } else { Body::from(body.to_string()) };
        let res = api::router(self.app.clone()).oneshot(req.body(body).unwrap()).await.unwrap();
        let status = res.status();
        let bytes = res.into_body().collect().await.unwrap().to_bytes();
        (status, serde_json::from_slice(&bytes).unwrap_or(Value::Null))
    }

    /// Tạo tài khoản và trả token đăng nhập.
    async fn user(&self, email: &str) -> (i64, String) {
        let (s, v) = self.call("POST", "/v1/auth/register", None, json!({"email": email, "password": "matkhau123"})).await;
        assert_eq!(s, StatusCode::CREATED, "{v}");
        let (s, v) = self.call("POST", "/v1/auth/login", None, json!({"email": email, "password": "matkhau123"})).await;
        assert_eq!(s, StatusCode::OK, "{v}");
        (v["user"].as_i64().unwrap(), v["token"].as_str().unwrap().to_string())
    }

    async fn home(&self, token: &str) -> i64 {
        let (s, v) = self.call("POST", "/v1/homes", Some(token), json!({"name": "Nhà thử"})).await;
        assert_eq!(s, StatusCode::CREATED, "{v}");
        v["id"].as_i64().unwrap()
    }

    /// Đăng ký bo mới qua API quản trị: (id, secret, claim_code).
    async fn device(&self, model: &str) -> (String, String, String) {
        let (s, v) = self.call("POST", "/v1/admin/devices", Some(ADMIN), json!({"model": model})).await;
        assert_eq!(s, StatusCode::CREATED, "{v}");
        let f = |k: &str| v[k].as_str().unwrap().to_string();
        (f("id"), f("secret"), f("claim_code"))
    }

    async fn claim(&self, token: &str, home: i64, id: &str, code: &str) -> (StatusCode, Value) {
        self.call("POST", &format!("/v1/homes/{home}/devices/claim"), Some(token), json!({"device_id": id, "claim_code": code}))
            .await
    }

    /// Nối MQTT như một bo; trả client và kênh nhận (topic, payload). Err = máy chủ từ chối.
    async fn board(&self, id: &str, secret: &str) -> Result<(AsyncClient, mpsc::Receiver<(String, Value)>), String> {
        let mut o = MqttOptions::new(id, "127.0.0.1", self.mqtt_port);
        o.set_credentials(id, secret).set_keep_alive(Duration::from_secs(30));
        let (client, mut ev) = AsyncClient::new(o, 32);
        match tokio::time::timeout(Duration::from_secs(5), ev.poll()).await {
            Ok(Ok(Event::Incoming(Packet::ConnAck(_)))) => {}
            other => return Err(format!("{other:?}")),
        }
        client.subscribe("v1/#", QoS::AtLeastOnce).await.unwrap();
        let (tx, rx) = mpsc::channel(64);
        tokio::spawn(async move {
            while let Ok(e) = ev.poll().await {
                if let Event::Incoming(Packet::Publish(p)) = e {
                    let v = serde_json::from_slice(&p.payload).unwrap_or(Value::Null);
                    if tx.send((p.topic, v)).await.is_err() {
                        break;
                    }
                }
            }
        });
        Ok((client, rx))
    }
}

async fn recv(rx: &mut mpsc::Receiver<(String, Value)>, topic: &str) -> Value {
    tokio::time::timeout(Duration::from_secs(5), async {
        loop {
            let (t, v) = rx.recv().await.expect("kênh MQTT đóng");
            if t == topic {
                return v;
            }
        }
    })
    .await
    .unwrap_or_else(|_| panic!("không nhận được {topic}"))
}

/// Chờ tới khi `f` đúng (tin MQTT đi bất đồng bộ).
async fn until<F: AsyncFn() -> bool>(f: F) {
    for _ in 0..50 {
        if f().await {
            return;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    panic!("hết giờ chờ");
}

#[tokio::test]
async fn board_reports_state_takes_commands_and_gets_ble_key() {
    let t = setup().await;
    let (_, owner) = t.user("chu@nha.vn").await;
    let home = t.home(&owner).await;
    let (dev, secret, code) = t.device("sensor").await;
    assert_eq!(t.claim(&owner, home, &dev, &code).await.0, StatusCode::CREATED);
    // Mã nhận chỉ dùng một lần.
    assert_eq!(t.claim(&owner, home, &dev, &code).await.0, StatusCode::CONFLICT);

    // Bo nối thẳng máy chủ: nhận khoá Bluetooth, trùng khoá app lấy qua API.
    let (client, mut rx) = t.board(&dev, &secret).await.unwrap();
    let key = recv(&mut rx, &format!("v1/d/{dev}/key")).await;
    let (s, api_key) = t.call("GET", &format!("/v1/homes/{home}/devices/{dev}/local-key"), Some(&owner), Value::Null).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!((&key["ver"], &key["key"]), (&api_key["ver"], &api_key["key"]));
    assert_eq!(api_key["key"].as_str().unwrap().len(), 64);

    // Số đo lên trạng thái và lịch sử.
    let state = json!({"v": {"co2": 612, "khoi": false, "ghi_chu": "x"}});
    client.publish(format!("v1/d/{dev}/state"), QoS::AtLeastOnce, false, state.to_string()).await.unwrap();
    let path = format!("/v1/homes/{home}/state");
    until(async || t.call("GET", &path, Some(&owner), Value::Null).await.1["devices"][0]["reported"]["co2"] == 612).await;
    let (s, v) = t.call("GET", &format!("/v1/homes/{home}/history?device={dev}&key=co2"), Some(&owner), Value::Null).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(v["points"][0][1], 612.0);
    let (_, v) = t.call("GET", &format!("/v1/homes/{home}/history?device={dev}&key=khoi"), Some(&owner), Value::Null).await;
    assert_eq!(v["points"][0][1], 0.0, "true/false lưu thành 1/0");

    // Lệnh từ app xuống thẳng bo, bo trả ack.
    let cmd_path = format!("/v1/homes/{home}/devices/{dev}/commands");
    let (s, v) = t.call("POST", &cmd_path, Some(&owner), json!({"do": "ac", "args": {"code": "temp_24"}})).await;
    assert_eq!(s, StatusCode::ACCEPTED, "{v}");
    let cmd = v["id"].as_i64().unwrap();
    let got = recv(&mut rx, &format!("v1/d/{dev}/cmd")).await;
    assert_eq!((got["id"].as_i64(), got["do"].as_str(), got["args"]["code"].as_str()), (Some(cmd), Some("ac"), Some("temp_24")));
    client.publish(format!("v1/d/{dev}/ack"), QoS::AtLeastOnce, false, json!({"id": cmd, "ok": true}).to_string()).await.unwrap();
    let path = format!("/v1/homes/{home}/commands/{cmd}");
    until(async || t.call("GET", &path, Some(&owner), Value::Null).await.1["ok"] == true).await;

    // Bo rớt: trạng thái offline, lệnh mới trả 409 để app chuyển sang Bluetooth.
    client.disconnect().await.unwrap();
    let path = format!("/v1/homes/{home}/state");
    until(async || t.call("GET", &path, Some(&owner), Value::Null).await.1["devices"][0]["online"] == false).await;
    assert_eq!(t.call("POST", &cmd_path, Some(&owner), json!({"do": "buzzer"})).await.0, StatusCode::CONFLICT);
}

/// Gỡ thành viên: khoá Bluetooth của nhà đổi và tới bo ngay, người bị gỡ không lấy được khoá, luồng SSE của họ đóng.
#[tokio::test]
async fn removed_member_loses_ble_key_and_event_stream() {
    let t = setup_with(Duration::from_millis(200)).await;
    let (_, owner) = t.user("chu@nha.vn").await;
    let (guest_id, guest) = t.user("khach@nha.vn").await;
    let home = t.home(&owner).await;
    let (dev, secret, code) = t.device("full").await;
    t.claim(&owner, home, &dev, &code).await;
    let (s, _) = t.call("POST", &format!("/v1/homes/{home}/members"), Some(&owner), json!({"email": "khach@nha.vn", "role": "guest", "days": 3})).await;
    assert_eq!(s, StatusCode::CREATED);

    let (_client, mut rx) = t.board(&dev, &secret).await.unwrap();
    let old = recv(&mut rx, &format!("v1/d/{dev}/key")).await;
    let key_path = format!("/v1/homes/{home}/devices/{dev}/local-key");
    assert_eq!(t.call("GET", &key_path, Some(&guest), Value::Null).await.1["key"], old["key"]);

    let req = Request::builder().uri(format!("/v1/homes/{home}/events")).header("authorization", format!("Bearer {guest}"));
    let sse = api::router(t.app.clone()).oneshot(req.body(Body::empty()).unwrap()).await.unwrap();
    assert_eq!(sse.status(), StatusCode::OK);
    let mut body = sse.into_body();

    let (s, _) = t.call("DELETE", &format!("/v1/homes/{home}/members/{guest_id}"), Some(&owner), Value::Null).await;
    assert_eq!(s, StatusCode::NO_CONTENT);
    let new = recv(&mut rx, &format!("v1/d/{dev}/key")).await;
    assert_eq!(new["ver"].as_i64(), old["ver"].as_i64().map(|v| v + 1));
    assert_ne!(new["key"], old["key"]);
    assert_eq!(t.call("GET", &key_path, Some(&guest), Value::Null).await.0, StatusCode::NOT_FOUND);

    let ended = tokio::time::timeout(Duration::from_secs(3), async {
        while let Some(f) = body.frame().await {
            if f.is_err() {
                break;
            }
        }
    })
    .await;
    assert!(ended.is_ok(), "luồng SSE của người bị gỡ phải đóng");
}

#[tokio::test]
async fn devices_cannot_speak_for_other_homes() {
    let t = setup().await;
    let (_, a) = t.user("a@nha.vn").await;
    let (_, b) = t.user("b@nha.vn").await;
    let (home_a, home_b) = (t.home(&a).await, t.home(&b).await);
    let (hub_a, secret_a, code_a) = t.device("full").await;
    let (hub_b, secret_b, code_b) = t.device("sensor").await;
    t.claim(&a, home_a, &hub_a, &code_a).await;
    t.claim(&b, home_b, &hub_b, &code_b).await;

    // Sai mật khẩu, hoặc bo bị khoá: không nối được.
    assert!(t.board(&hub_a, "sai").await.is_err());

    // Bo chủ nhà A gửi số đo giả danh bo chủ nhà B: máy chủ bỏ.
    let (client, _rx) = t.board(&hub_a, &secret_a).await.unwrap();
    client.publish(format!("v1/d/{hub_b}/state"), QoS::AtLeastOnce, false, json!({"v": {"co2": 9999}}).to_string()).await.unwrap();
    client.publish(format!("v1/d/{hub_a}/state"), QoS::AtLeastOnce, false, json!({"v": {"co2": 500}}).to_string()).await.unwrap();
    let pa = format!("/v1/homes/{home_a}/state");
    until(async || t.call("GET", &pa, Some(&a), Value::Null).await.1["devices"][0]["reported"]["co2"] == 500).await;
    let (_, v) = t.call("GET", &format!("/v1/homes/{home_b}/state"), Some(&b), Value::Null).await;
    assert_eq!(v["devices"][0]["reported"], json!({}), "tin giả danh không được ghi");

    // Khoá bo: kết nối bị đá, nối lại bị từ chối.
    let (s, _) = t.call("POST", &format!("/v1/admin/devices/{hub_b}/block"), Some(ADMIN), json!({"blocked": true})).await;
    assert_eq!(s, StatusCode::NO_CONTENT);
    assert!(t.board(&hub_b, &secret_b).await.is_err());
}

#[tokio::test]
async fn released_device_history_stays_with_old_home() {
    let t = setup().await;
    let (_, a) = t.user("cu@nha.vn").await;
    let (_, b) = t.user("moi@nha.vn").await;
    let (home_a, home_b) = (t.home(&a).await, t.home(&b).await);
    let (dev, secret, code) = t.device("sensor").await;
    t.claim(&a, home_a, &dev, &code).await;
    let (client, _rx) = t.board(&dev, &secret).await.unwrap();
    client.publish(format!("v1/d/{dev}/state"), QoS::AtLeastOnce, false, json!({"v": {"pm25": 40}}).to_string()).await.unwrap();
    let ha = format!("/v1/homes/{home_a}/history?device={dev}&key=pm25");
    until(async || !t.call("GET", &ha, Some(&a), Value::Null).await.1["points"].as_array().unwrap().is_empty()).await;

    // Chủ cũ gỡ bo, nhận mã nhận mới; mã cũ hết hiệu lực.
    let (s, v) = t.call("DELETE", &format!("/v1/homes/{home_a}/devices/{dev}"), Some(&a), Value::Null).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    let old_key = format!("/v1/homes/{home_a}/devices/{dev}/local-key");
    assert_eq!(t.call("GET", &old_key, Some(&a), Value::Null).await.0, StatusCode::NOT_FOUND, "chủ cũ hết khoá Bluetooth");
    let new_code = v["claim_code"].as_str().unwrap().to_string();
    assert_eq!(t.claim(&b, home_b, &dev, &code).await.0, StatusCode::FORBIDDEN);
    assert_eq!(t.claim(&b, home_b, &dev, &new_code).await.0, StatusCode::CREATED);

    // Chủ mới không thấy lịch sử của chủ cũ.
    let (_, v) = t.call("GET", &format!("/v1/homes/{home_b}/history?device={dev}&key=pm25"), Some(&b), Value::Null).await;
    assert_eq!(v["points"], json!([]));
}

/// Quét mọi route có `{home}` trong HOME_ROUTES (sinh ca từ bảng, không gõ tay):
/// người ngoài nhà nhận 404, vai trò không có trong danh sách nhận 403, chưa đăng nhập nhận 401.
#[tokio::test]
async fn isolation_sweep_over_every_home_route() {
    let t = setup().await;
    let (_, owner) = t.user("owner@nha.vn").await;
    let (_, outsider) = t.user("ngoai@nha.vn").await;
    let home = t.home(&owner).await;
    let (dev, _, code) = t.device("sensor").await;
    t.claim(&owner, home, &dev, &code).await;

    let roles = ["admin", "member", "guest", "installer"];
    let mut tokens = vec![("owner", owner.clone())];
    for role in roles {
        let (_, tok) = t.user(&format!("{role}@nha.vn")).await;
        let body = json!({"email": format!("{role}@nha.vn"), "role": role, "days": 7});
        let (s, v) = t.call("POST", &format!("/v1/homes/{home}/members"), Some(&owner), body).await;
        assert_eq!(s, StatusCode::CREATED, "{v}");
        tokens.push((role, tok));
    }

    let mut cases = 0;
    for r in HOME_ROUTES {
        assert!(r.path.starts_with("/v1/homes/{home}"), "{}", r.path);
        assert!(!r.roles.is_empty(), "route {} không khai báo vai trò", r.path);
        let path = r.path.replace("{home}", &home.to_string()).replace("{device}", &dev).replace("{user}", "1").replace("{cmd}", "1");

        let (s, _) = t.call(r.method, &path, None, json!({})).await;
        assert_eq!(s, StatusCode::UNAUTHORIZED, "{} {path} không đăng nhập", r.method);
        let (s, _) = t.call(r.method, &path, Some(&outsider), json!({})).await;
        assert_eq!(s, StatusCode::NOT_FOUND, "{} {path} người ngoài nhà", r.method);
        cases += 2;
        for (role, tok) in &tokens {
            if !r.roles.contains(role) {
                let (s, _) = t.call(r.method, &path, Some(tok), json!({})).await;
                assert_eq!(s, StatusCode::FORBIDDEN, "{} {path} vai trò {role}", r.method);
                cases += 1;
            }
        }
    }
    eprintln!("quét cách ly: {} route, {cases} ca", HOME_ROUTES.len());
}
