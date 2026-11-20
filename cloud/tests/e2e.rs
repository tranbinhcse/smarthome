//! Test đầu-cuối: PostgreSQL thật (cụm tạm dựng bằng initdb), cổng MQTT thật, HTTP qua router.
//! Cần `initdb`, `pg_ctl` trong PATH (Homebrew: postgresql).

use std::path::PathBuf;
use std::process::Command;
use std::time::Duration;

use axum::body::Body;
use axum::http::{Request, StatusCode};
use http_body_util::BodyExt;
use inix_cloud::api::HOME_ROUTES;
use inix_cloud::{App, Config, Sms, api, devlink};
use rumqttc::{AsyncClient, Event, MqttOptions, Packet, QoS};
use serde_json::{Value, json};
use tokio::sync::mpsc;
use tower::ServiceExt;

const ADMIN: &str = "test-admin-token-0123456789abcdef0123";
const GOOGLE_AUD: &str = "google-client-id";
const APPLE_AUD: &str = "vn.inix.app";
const RP_ID: &str = "inix.test";
const RP_ORIGIN: &str = "https://inix.test";
const ANDROID_ORIGIN: &str = "android:apk-key-hash:k0yH9jw5Nrjf3oP2uaCqGyc5pNnBe5ktZQB4fBC0lj8";

/// Máy chủ Zalo giả: đổi mã "ma-tot" (đúng secret) lấy token "tk", token đó trả người dùng id 8888.
async fn zalo_mock() -> String {
    use axum::extract::Form;
    use axum::http::HeaderMap;
    use axum::routing::{get, post};
    use std::collections::HashMap;
    let r = axum::Router::new()
        .route(
            "/v4/access_token",
            post(|h: HeaderMap, Form(f): Form<HashMap<String, String>>| async move {
                let good = h.get("secret_key").is_some_and(|v| v == "zalo-secret")
                    && f.get("code").is_some_and(|c| c == "ma-tot")
                    && f.get("app_id").is_some_and(|a| a == "zalo-app")
                    && f.get("code_verifier").is_some();
                axum::Json(if good { json!({"access_token": "tk"}) } else { json!({"error": -1}) })
            }),
        )
        .route(
            "/v2.0/me",
            get(|h: HeaderMap| async move {
                let good = h.get("access_token").is_some_and(|v| v == "tk");
                axum::Json(if good { json!({"id": "8888", "name": "Người Zalo"}) } else { json!({"error": -1}) })
            }),
        );
    let l = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let url = format!("http://{}", l.local_addr().unwrap());
    tokio::spawn(async move { axum::serve(l, r).await.unwrap() });
    url
}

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
    setup_full(recheck, None).await
}

/// `old_schema`: chạy lược đồ của bản cũ trước, để thử máy chủ mới nâng cấp CSDL cũ.
async fn setup_full(recheck: Duration, old_schema: Option<&'static str>) -> T {
    let pg = Pg::start();
    let opts = sqlx::postgres::PgConnectOptions::new()
        .socket(&pg.dir)
        .port(pg.port)
        .username("postgres")
        .database("postgres");
    let db = sqlx::postgres::PgPoolOptions::new().max_connections(5).connect_with(opts).await.unwrap();
    if let Some(sql) = old_schema {
        sqlx::raw_sql(sql).execute(&db).await.unwrap();
    }
    let mut cfg = Config::new(ADMIN.to_string());
    cfg.recheck = recheck;
    cfg.sms = Sms::Memory(Default::default());
    cfg.google_aud = vec![GOOGLE_AUD.to_string()];
    cfg.apple_aud = vec![APPLE_AUD.to_string()];
    let zalo = zalo_mock().await;
    cfg.zalo = Some(("zalo-app".to_string(), "zalo-secret".to_string()));
    cfg.zalo_oauth = zalo.clone();
    cfg.zalo_graph = zalo;
    let origin = url::Url::parse(RP_ORIGIN).unwrap();
    let android = url::Url::parse(ANDROID_ORIGIN).unwrap();
    cfg.webauthn = Some(webauthn_rs::WebauthnBuilder::new(RP_ID, &origin).unwrap().rp_name("iNIX thử").append_allowed_origin(&android).build().unwrap());
    let app = App::new(db, cfg).await.unwrap();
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

    /// Đăng ký bo mới qua API quản trị: (id, secret, setup_code in trên nhãn).
    async fn device(&self, model: &str) -> (String, String, String) {
        let (s, v) = self.call("POST", "/v1/admin/devices", Some(ADMIN), json!({"model": model})).await;
        assert_eq!(s, StatusCode::CREATED, "{v}");
        let f = |k: &str| v[k].as_str().unwrap().to_string();
        (f("id"), f("secret"), f("setup_code"))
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
    let ir = format!("/v1/homes/{home_a}/devices/{dev}/ir-codes");
    let pronto = "0000 006D 0022 0002 0157 00AC 0015 0016 0015 0041";
    let (s, v) = t.call("POST", &ir, Some(&a), json!({"name": "TV: nguồn", "pronto": pronto.to_lowercase()})).await;
    assert_eq!(s, StatusCode::CREATED, "{v}");
    let (_, v) = t.call("GET", &ir, Some(&a), Value::Null).await;
    assert_eq!((v["codes"][0]["name"].as_str(), v["codes"][0]["pronto"].as_str()), (Some("TV: nguồn"), Some(pronto)));
    assert_eq!(t.call("POST", &ir, Some(&a), json!({"name": "x", "pronto": "khong phai pronto"})).await.0, StatusCode::BAD_REQUEST);

    let (s, v) = t.call("DELETE", &format!("/v1/homes/{home_a}/devices/{dev}"), Some(&a), Value::Null).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    let old_key = format!("/v1/homes/{home_a}/devices/{dev}/local-key");
    assert_eq!(t.call("GET", &old_key, Some(&a), Value::Null).await.0, StatusCode::NOT_FOUND, "chủ cũ hết khoá Bluetooth");
    let new_code = v["claim_code"].as_str().unwrap().to_string();
    assert_eq!(t.claim(&b, home_b, &dev, &code).await.0, StatusCode::FORBIDDEN);
    assert_eq!(t.claim(&b, home_b, &dev, &new_code).await.0, StatusCode::CREATED);
    let ir_b = format!("/v1/homes/{home_b}/devices/{dev}/ir-codes");
    assert_eq!(t.call("GET", &ir_b, Some(&b), Value::Null).await.1["codes"], json!([]), "mã hồng ngoại của nhà cũ không theo bo sang nhà mới");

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
        let path = r.path.replace("{home}", &home.to_string()).replace("{device}", &dev).replace("{user}", "1").replace("{cmd}", "1").replace("{code}", "1").replace("{scene}", "1").replace("{room}", "1");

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

// ---------- đăng nhập ----------

fn b64url(b: &[u8]) -> String {
    const A: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = String::new();
    for c in b.chunks(3) {
        let n = (u32::from(c[0]) << 16) | (u32::from(*c.get(1).unwrap_or(&0)) << 8) | u32::from(*c.get(2).unwrap_or(&0));
        for i in 0..=c.len() {
            out.push(A[((n >> (18 - 6 * i)) & 63) as usize] as char);
        }
    }
    out
}

/// Cặp khoá RSA thử (openssl), trả (PEM khoá riêng, JWK công khai với `kid`).
fn rsa_key(kid: &str) -> (Vec<u8>, Value) {
    let pem = Command::new("openssl").args(["genrsa", "2048"]).output().unwrap().stdout;
    let mut child = Command::new("openssl")
        .args(["rsa", "-noout", "-modulus"])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .spawn()
        .unwrap();
    use std::io::Write;
    child.stdin.take().unwrap().write_all(&pem).unwrap();
    let out = String::from_utf8(child.wait_with_output().unwrap().stdout).unwrap();
    let hexmod = out.trim().strip_prefix("Modulus=").unwrap();
    let n: Vec<u8> = (0..hexmod.len()).step_by(2).map(|i| u8::from_str_radix(&hexmod[i..i + 2], 16).unwrap()).collect();
    (pem, json!({"kty": "RSA", "kid": kid, "alg": "RS256", "use": "sig", "n": b64url(&n), "e": "AQAB"}))
}

fn sign(pem: &[u8], kid: &str, claims: Value) -> String {
    let mut h = jsonwebtoken::Header::new(jsonwebtoken::Algorithm::RS256);
    h.kid = Some(kid.to_string());
    jsonwebtoken::encode(&h, &claims, &jsonwebtoken::EncodingKey::from_rsa_pem(pem).unwrap()).unwrap()
}

fn claims(iss: &str, aud: &str, sub: &str, exp_in: i64) -> Value {
    json!({"iss": iss, "aud": aud, "sub": sub, "exp": inix_cloud::now() + exp_in, "iat": inix_cloud::now(),
           "email": "ban@gmail.com", "email_verified": true, "name": "Bạn Google"})
}

impl T {
    fn last_sms(&self) -> String {
        let Sms::Memory(out) = &self.app.cfg.sms else { unreachable!() };
        let text = out.lock().unwrap().last().unwrap().1.clone();
        text.split(|c: char| !c.is_ascii_digit()).find(|w| w.len() == 6).unwrap().to_string()
    }

    async fn me(&self, token: &str) -> Value {
        self.call("GET", "/v1/me", Some(token), Value::Null).await.1
    }
}

#[tokio::test]
async fn phone_otp_login_and_brute_force_limits() {
    let t = setup().await;
    assert_eq!(t.call("POST", "/v1/auth/otp/request", None, json!({"phone": "0912 345 678"})).await.0, StatusCode::ACCEPTED);
    let code = t.last_sms();
    assert_eq!(t.call("POST", "/v1/auth/otp/request", None, json!({"phone": "+84912345678"})).await.0, StatusCode::TOO_MANY_REQUESTS, "gửi lại trong 60 giây");
    let wrong = if code == "000000" { "111111" } else { "000000" };
    assert_eq!(t.call("POST", "/v1/auth/otp/verify", None, json!({"phone": "0912345678", "code": wrong})).await.0, StatusCode::UNAUTHORIZED);
    let (s, v) = t.call("POST", "/v1/auth/otp/verify", None, json!({"phone": "84912345678", "code": code})).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    let token = v["token"].as_str().unwrap();
    assert_eq!(t.me(token).await["phone"], "+84912345678");
    // Mã đã dùng thì hết hiệu lực.
    assert_eq!(t.call("POST", "/v1/auth/otp/verify", None, json!({"phone": "0912345678", "code": code})).await.0, StatusCode::UNAUTHORIZED);

    // Sai 5 lần thì mã bị khoá, nhập đúng cũng không vào được.
    t.call("POST", "/v1/auth/otp/request", None, json!({"phone": "0987654321"})).await;
    let code = t.last_sms();
    let wrong = if code == "000000" { "111111" } else { "000000" };
    for _ in 0..5 {
        assert_eq!(t.call("POST", "/v1/auth/otp/verify", None, json!({"phone": "0987654321", "code": wrong})).await.0, StatusCode::UNAUTHORIZED);
    }
    assert_eq!(t.call("POST", "/v1/auth/otp/verify", None, json!({"phone": "0987654321", "code": code})).await.0, StatusCode::UNAUTHORIZED);
    assert_eq!(t.call("POST", "/v1/auth/otp/request", None, json!({"phone": "12345"})).await.0, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn google_apple_zalo_login_checks_signature_audience_and_expiry() {
    let t = setup().await;
    let (pem, jwk) = rsa_key("k1");
    let (other_pem, _) = rsa_key("k1"); // khoá lạ, cùng kid
    let set: jsonwebtoken::jwk::JwkSet = serde_json::from_value(json!({"keys": [jwk]})).unwrap();
    t.app.preload_jwks("google", set.clone());
    t.app.preload_jwks("apple", set);
    let g = "https://accounts.google.com";
    let login = async |provider: &str, body: Value| t.call("POST", &format!("/v1/auth/oauth/{provider}"), None, body).await;

    let (s, v) = login("google", json!({"id_token": sign(&pem, "k1", claims(g, GOOGLE_AUD, "g-1", 600))})).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    let first = t.me(v["token"].as_str().unwrap()).await["id"].clone();
    let (_, v) = login("google", json!({"id_token": sign(&pem, "k1", claims(g, GOOGLE_AUD, "g-1", 600))})).await;
    assert_eq!(t.me(v["token"].as_str().unwrap()).await["id"], first, "cùng sub thì cùng tài khoản");

    for (why, tok) in [
        ("sai aud", sign(&pem, "k1", claims(g, "ung-dung-khac", "g-1", 600))),
        ("sai iss", sign(&pem, "k1", claims("https://evil.example", GOOGLE_AUD, "g-1", 600))),
        ("hết hạn", sign(&pem, "k1", claims(g, GOOGLE_AUD, "g-1", -600))),
        ("khoá lạ", sign(&other_pem, "k1", claims(g, GOOGLE_AUD, "g-1", 600))),
    ] {
        assert_eq!(login("google", json!({"id_token": tok})).await.0, StatusCode::UNAUTHORIZED, "{why}");
    }

    let mut apple = claims("https://appleid.apple.com", APPLE_AUD, "a-1", 600);
    apple["email_verified"] = json!("true");
    apple.as_object_mut().unwrap().remove("name"); // token Apple thật không có tên
    let (s, v) = login("apple", json!({"id_token": sign(&pem, "k1", apple), "name": "Bạn Apple"})).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    assert_eq!(t.me(v["token"].as_str().unwrap()).await["name"], "Bạn Apple");

    let (s, v) = login("zalo", json!({"code": "ma-tot", "code_verifier": "v"})).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    let zalo_user = t.me(v["token"].as_str().unwrap()).await["id"].clone();
    let (_, v) = login("zalo", json!({"code": "ma-tot", "code_verifier": "v"})).await;
    assert_eq!(t.me(v["token"].as_str().unwrap()).await["id"], zalo_user);
    assert_eq!(login("zalo", json!({"code": "ma-sai", "code_verifier": "v"})).await.0, StatusCode::UNAUTHORIZED);

    // Không tự gộp theo email: tài khoản email/mật khẩu trùng email Google vẫn là tài khoản khác.
    let (_, tok) = t.user("ban@gmail.com").await;
    assert_ne!(t.me(&tok).await["id"], first);
}

#[tokio::test]
async fn link_and_unlink_keep_at_least_one_login_method() {
    let t = setup().await;
    let (pem, jwk) = rsa_key("k1");
    t.app.preload_jwks("google", serde_json::from_value(json!({"keys": [jwk]})).unwrap());
    let g = "https://accounts.google.com";

    // Người dùng chỉ đăng nhập bằng Google: không gỡ được cách duy nhất.
    let (_, v) = t.call("POST", "/v1/auth/oauth/google", None, json!({"id_token": sign(&pem, "k1", claims(g, GOOGLE_AUD, "g-solo", 600))})).await;
    let solo = v["token"].as_str().unwrap().to_string();
    assert_eq!(t.call("DELETE", "/v1/me/identities/google", Some(&solo), Value::Null).await.0, StatusCode::CONFLICT);

    // Người dùng email: gắn Google, xem danh sách, gỡ được vì còn mật khẩu.
    let (_, tok) = t.user("nguoi@nha.vn").await;
    let body = json!({"id_token": sign(&pem, "k1", claims(g, GOOGLE_AUD, "g-2", 600))});
    assert_eq!(t.call("POST", "/v1/me/identities/google", Some(&tok), body).await.0, StatusCode::CREATED);
    let (_, v) = t.call("GET", "/v1/me/identities", Some(&tok), Value::Null).await;
    assert_eq!((v["password"].as_bool(), v["providers"][0]["provider"].as_str()), (Some(true), Some("google")));
    // Google của người khác thì không gắn được.
    let taken = json!({"id_token": sign(&pem, "k1", claims(g, GOOGLE_AUD, "g-solo", 600))});
    assert_eq!(t.call("POST", "/v1/me/identities/google", Some(&tok), taken).await.0, StatusCode::CONFLICT);
    assert_eq!(t.call("DELETE", "/v1/me/identities/google", Some(&tok), Value::Null).await.0, StatusCode::NO_CONTENT);

    // Gắn số điện thoại bằng OTP.
    t.call("POST", "/v1/auth/otp/request", None, json!({"phone": "0901234567"})).await;
    let code = t.last_sms();
    let (s, v) = t.call("POST", "/v1/me/phone", Some(&tok), json!({"phone": "0901234567", "code": code})).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    assert_eq!(t.me(&tok).await["phone"], "+84901234567");
}


/// SoftPasskey không làm được passkey discoverable (máy thật làm được); hạ gợi ý residentKey trước khi đưa cho nó.
/// Bước kiểm của máy chủ khi hoàn tất không phụ thuộc gợi ý này.
fn for_soft(options: &Value) -> webauthn_rs::prelude::CreationChallengeResponse {
    let mut o = options.clone();
    o["publicKey"]["authenticatorSelection"]["residentKey"] = json!("discouraged");
    o["publicKey"]["authenticatorSelection"]["requireResidentKey"] = json!(false);
    serde_json::from_value(o).unwrap()
}

#[tokio::test]
async fn passkey_register_then_login() {
    use webauthn_authenticator_rs::AuthenticatorBackend;
    use webauthn_authenticator_rs::softpasskey::SoftPasskey;
    use webauthn_rs::prelude::RequestChallengeResponse;

    let t = setup().await;
    let origin = url::Url::parse(RP_ORIGIN).unwrap();
    let mut device = SoftPasskey::new(true); // đóng vai Face ID trên máy
    let (_, tok) = t.user("passkey@nha.vn").await;

    let (s, v) = t.call("POST", "/v1/me/passkeys/start", Some(&tok), Value::Null).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    assert_eq!(v["options"]["publicKey"]["authenticatorSelection"]["residentKey"], "required", "Android chỉ tạo passkey discoverable");
    let ccr = for_soft(&v["options"]);
    let cred = device.perform_register(origin.clone(), ccr.public_key, 60_000).unwrap();
    let body = json!({"ticket": v["ticket"], "credential": cred, "name": "iPhone"});
    assert_eq!(t.call("POST", "/v1/me/passkeys/finish", Some(&tok), body).await.0, StatusCode::CREATED);

    // Người khác không hoàn tất được lượt đăng ký của mình.
    let (_, other) = t.user("khac@nha.vn").await;
    let (_, v) = t.call("POST", "/v1/me/passkeys/start", Some(&tok), Value::Null).await;
    let ccr = for_soft(&v["options"]);
    let mut device2 = SoftPasskey::new(true);
    let cred2 = device2.perform_register(origin.clone(), ccr.public_key, 60_000).unwrap();
    let stolen = json!({"ticket": v["ticket"], "credential": cred2});
    assert_eq!(t.call("POST", "/v1/me/passkeys/finish", Some(&other), stolen).await.0, StatusCode::UNAUTHORIZED);

    // Đăng nhập: nhập email, xác thực trên máy.
    let (s, v) = t.call("POST", "/v1/auth/passkey/start", None, json!({"email": "passkey@nha.vn"})).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    let rcr: RequestChallengeResponse = serde_json::from_value(v["options"].clone()).unwrap();
    let assertion = device.perform_auth(origin.clone(), rcr.public_key, 60_000).unwrap();
    let body = json!({"ticket": v["ticket"], "credential": assertion});
    let (s, login) = t.call("POST", "/v1/auth/passkey/finish", None, body.clone()).await;
    assert_eq!(s, StatusCode::OK, "{login}");
    assert_eq!(t.me(login["token"].as_str().unwrap()).await["id"], t.me(&tok).await["id"]);
    // Không dùng lại được cùng một lượt.
    assert_eq!(t.call("POST", "/v1/auth/passkey/finish", None, body).await.0, StatusCode::UNAUTHORIZED);

    let (_, v) = t.call("GET", "/v1/me/passkeys", Some(&tok), Value::Null).await;
    assert_eq!(v["passkeys"][0]["name"], "iPhone");

    // App Android ký với origin android:apk-key-hash:… (khai trong INIX_RP_ORIGINS).
    let android = url::Url::parse(ANDROID_ORIGIN).unwrap();
    let mut phone = SoftPasskey::new(true);
    let (_, v) = t.call("POST", "/v1/me/passkeys/start", Some(&tok), Value::Null).await;
    let ccr = for_soft(&v["options"]);
    let cred = phone.perform_register(android.clone(), ccr.public_key, 60_000).unwrap();
    let body = json!({"ticket": v["ticket"], "credential": cred, "name": "Android"});
    assert_eq!(t.call("POST", "/v1/me/passkeys/finish", Some(&tok), body).await.0, StatusCode::CREATED);
    // Origin không khai báo thì bị từ chối.
    let (_, v) = t.call("POST", "/v1/me/passkeys/start", Some(&tok), Value::Null).await;
    let ccr = for_soft(&v["options"]);
    let mut rogue = SoftPasskey::new(true);
    let evil = url::Url::parse("https://evil.example").unwrap();
    let cred = rogue.perform_register(evil, ccr.public_key, 60_000).unwrap();
    let body = json!({"ticket": v["ticket"], "credential": cred});
    assert_eq!(t.call("POST", "/v1/me/passkeys/finish", Some(&tok), body).await.0, StatusCode::UNAUTHORIZED);
}

/// CSDL tạo từ bản 9b668e1 (trước khi có đăng nhập bằng số điện thoại) phải nâng cấp được khi chạy bản mới.
#[tokio::test]
async fn upgrades_database_created_by_older_version() {
    let t = setup_full(Duration::from_secs(15), Some(include_str!("fixtures/schema_9b668e1.sql"))).await;
    t.call("POST", "/v1/auth/otp/request", None, json!({"phone": "0911111111"})).await;
    let code = t.last_sms();
    let (s, v) = t.call("POST", "/v1/auth/otp/verify", None, json!({"phone": "0911111111", "code": code})).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    let (_, owner) = t.user("cu@nha.vn").await;
    let home = t.home(&owner).await;
    let (dev, _, code) = t.device("sensor").await;
    assert_eq!(t.claim(&owner, home, &dev, &code).await.0, StatusCode::CREATED);
    let (s, v) = t.call("GET", &format!("/v1/homes/{home}/devices/{dev}/local-key"), Some(&owner), Value::Null).await;
    assert_eq!(s, StatusCode::OK, "{v}");
}

// ---------- kịch bản, tài khoản do nhân viên tạo, dữ liệu thử ----------

#[tokio::test]
async fn scenes_send_steps_and_report_offline_boards() {
    let t = setup().await;
    let (_, owner) = t.user("chu@nha.vn").await;
    let home = t.home(&owner).await;
    let (on, on_secret, on_code) = t.device("full").await;
    let (off, _, off_code) = t.device("sensor").await;
    t.claim(&owner, home, &on, &on_code).await;
    t.claim(&owner, home, &off, &off_code).await;
    let (_client, mut rx) = t.board(&on, &on_secret).await.unwrap();
    recv(&mut rx, &format!("v1/d/{on}/key")).await;

    let path = format!("/v1/homes/{home}/scenes");
    let steps = json!([{"device": on, "do": "ac", "args": {"code": "off"}}, {"device": off, "do": "buzzer"}]);
    let (s, v) = t.call("POST", &path, Some(&owner), json!({"name": "Ra khỏi nhà", "icon": "door", "steps": steps})).await;
    assert_eq!(s, StatusCode::CREATED, "{v}");
    let scene = v["id"].as_i64().unwrap();
    let (_, v) = t.call("GET", &path, Some(&owner), Value::Null).await;
    assert_eq!(v["scenes"][0]["steps"][1]["args"], json!({}), "args trống được chuẩn hoá");

    // Thiết bị nhà khác, hoặc bước thiếu `do`, bị từ chối khi lưu.
    let bad_steps = json!({"name": "x", "steps": [{"device": "ixkhongcotrongnha", "do": "ac"}]});
    assert_eq!(t.call("POST", &path, Some(&owner), bad_steps).await.0, StatusCode::BAD_REQUEST);
    assert_eq!(t.call("POST", &path, Some(&owner), json!({"name": "x", "steps": [{"device": on}]})).await.0, StatusCode::BAD_REQUEST);

    let (s, v) = t.call("POST", &format!("{path}/{scene}/run"), Some(&owner), Value::Null).await;
    assert_eq!(s, StatusCode::OK, "{v}");
    let got = recv(&mut rx, &format!("v1/d/{on}/cmd")).await;
    assert_eq!((got["do"].as_str(), got["args"]["code"].as_str()), (Some("ac"), Some("off")));
    assert_eq!(v["results"][0]["command"], got["id"]);
    assert!(v["results"][1]["error"].as_str().unwrap().contains("mất kết nối"), "{v}");

    let (s, _) = t.call("PATCH", &format!("{path}/{scene}"), Some(&owner), json!({"name": "Đi vắng"})).await;
    assert_eq!(s, StatusCode::NO_CONTENT);
    assert_eq!(t.call("GET", &path, Some(&owner), Value::Null).await.1["scenes"][0]["name"], "Đi vắng");
    assert_eq!(t.call("DELETE", &format!("{path}/{scene}"), Some(&owner), Value::Null).await.0, StatusCode::NO_CONTENT);
    assert_eq!(t.call("GET", &path, Some(&owner), Value::Null).await.1["scenes"], json!([]));
}

#[tokio::test]
async fn staff_create_accounts_with_email_or_phone() {
    let t = setup().await;
    let add = async |body: Value, token: &str| t.call("POST", "/v1/admin/users", Some(token), body).await;
    let (s, _) = add(json!({"email": "a@b.vn", "password": "matkhau123"}), "sai-token").await;
    assert_eq!(s, StatusCode::UNAUTHORIZED);
    let (s, v) = add(json!({"email": "Moi@Nha.vn", "password": "matkhau123", "name": "Người mới"}), ADMIN).await;
    assert_eq!(s, StatusCode::CREATED, "{v}");
    let (s, _) = t.call("POST", "/v1/auth/login", None, json!({"email": "moi@nha.vn", "password": "matkhau123"})).await;
    assert_eq!(s, StatusCode::OK, "đăng nhập được bằng tài khoản nhân viên tạo");
    assert_eq!(add(json!({"email": "moi@nha.vn", "password": "matkhau123"}), ADMIN).await.0, StatusCode::CONFLICT);
    assert_eq!(add(json!({"email": "x@nha.vn"}), ADMIN).await.0, StatusCode::BAD_REQUEST, "email cần mật khẩu");
    let (s, v) = add(json!({"phone": "0933 333 333", "name": "Khách SĐT"}), ADMIN).await;
    assert_eq!((s, v["phone"].as_str()), (StatusCode::CREATED, Some("+84933333333")));
}

#[tokio::test]
async fn seed_data_works_for_every_role() {
    let t = setup().await;
    let data = inix_cloud::seed::run(&t.app).await.unwrap();
    let pass = data["password"].as_str().unwrap();
    let login = async |email: &str| {
        let (s, v) = t.call("POST", "/v1/auth/login", None, json!({"email": email, "password": pass})).await;
        assert_eq!(s, StatusCode::OK, "{email}: {v}");
        v["token"].as_str().unwrap().to_string()
    };
    let chu = login("chu@inix.test").await;
    let (_, v) = t.call("GET", "/v1/homes", Some(&chu), Value::Null).await;
    assert_eq!(v["homes"].as_array().unwrap().len(), 2);
    let h1 = data["homes"][0]["id"].as_i64().unwrap();
    let (_, v) = t.call("GET", &format!("/v1/homes/{h1}/state"), Some(&chu), Value::Null).await;
    assert_eq!(v["devices"].as_array().unwrap().len(), 4);
    assert!(v["devices"][0]["reported"]["co2"].as_f64().is_some(), "có số đo gần nhất");
    let dev = data["devices"][1]["id"].as_str().unwrap();
    let (_, v) = t.call("GET", &format!("/v1/homes/{h1}/history?device={dev}&key=co2&hours=168"), Some(&chu), Value::Null).await;
    assert!(v["points"].as_array().unwrap().len() > 400, "7 ngày lịch sử");
    assert_eq!(t.call("GET", &format!("/v1/homes/{h1}/scenes"), Some(&chu), Value::Null).await.1["scenes"].as_array().unwrap().len(), 3);
    let full = data["devices"][0]["id"].as_str().unwrap();
    let (_, v) = t.call("GET", &format!("/v1/homes/{h1}/devices/{full}/ir-codes"), Some(&chu), Value::Null).await;
    assert_eq!(v["codes"].as_array().unwrap().len(), 3);

    let khach = login("khach@inix.test").await;
    assert_eq!(t.call("GET", &format!("/v1/homes/{h1}/history?device={dev}&key=co2"), Some(&khach), Value::Null).await.0, StatusCode::FORBIDDEN);
    let tho = login("tho@inix.test").await;
    assert_eq!(t.call("POST", &format!("/v1/homes/{h1}/rooms"), Some(&tho), json!({"name": "Kho"})).await.0, StatusCode::CREATED);
    let khac = login("khac@inix.test").await;
    assert_eq!(t.call("GET", &format!("/v1/homes/{h1}/state"), Some(&khac), Value::Null).await.0, StatusCode::NOT_FOUND);

    // Bo chưa nhận: nhận bằng mã trên nhãn vào căn hộ.
    let h2 = data["homes"][1]["id"].as_i64().unwrap();
    let u = &data["unclaimed"];
    let (s, v) = t.claim(&chu, h2, u["id"].as_str().unwrap(), u["setup_code"].as_str().unwrap()).await;
    assert_eq!(s, StatusCode::CREATED, "{v}");
    assert_eq!(u["qr"].as_str().unwrap(), format!("{}:{}", u["id"].as_str().unwrap(), u["setup_code"].as_str().unwrap()));

    // Bo giả lập dùng được secret trong dữ liệu thử.
    let d0 = &data["devices"][0];
    assert!(t.board(d0["id"].as_str().unwrap(), d0["secret"].as_str().unwrap()).await.is_ok());
}

#[tokio::test]
async fn rooms_can_be_renamed_and_removed_within_their_home() {
    let t = setup().await;
    let (_, a) = t.user("a@nha.vn").await;
    let (_, b) = t.user("b@nha.vn").await;
    let (home_a, home_b) = (t.home(&a).await, t.home(&b).await);
    let (_, v) = t.call("POST", &format!("/v1/homes/{home_a}/rooms"), Some(&a), json!({"name": "Phòng khách", "floor": 1})).await;
    let room = v["id"].as_i64().unwrap();
    let (dev, _, code) = t.device("sensor").await;
    t.call("POST", &format!("/v1/homes/{home_a}/devices/claim"), Some(&a), json!({"device_id": dev, "claim_code": code, "room_id": room})).await;

    // Chuyển phòng bo: không gửi room_id thì giữ, gửi null thì về chưa xếp phòng.
    let dev_path = format!("/v1/homes/{home_a}/devices/{dev}");
    let room_of = async || t.call("GET", &format!("/v1/homes/{home_a}/state"), Some(&a), Value::Null).await.1["devices"][0]["room_id"].clone();
    assert_eq!(t.call("PATCH", &dev_path, Some(&a), json!({"name": "Bo khách"})).await.0, StatusCode::NO_CONTENT);
    assert_eq!(room_of().await, json!(room), "không gửi room_id thì giữ phòng");
    assert_eq!(t.call("PATCH", &dev_path, Some(&a), json!({"room_id": null})).await.0, StatusCode::NO_CONTENT);
    assert_eq!(room_of().await, Value::Null, "room_id null thì về chưa xếp phòng");
    assert_eq!(t.call("PATCH", &dev_path, Some(&a), json!({"room_id": "phòng khách"})).await.0, StatusCode::BAD_REQUEST);
    assert_eq!(t.call("PATCH", &dev_path, Some(&a), json!({"room_id": room})).await.0, StatusCode::NO_CONTENT);
    assert_eq!(room_of().await, json!(room));

    let path = format!("/v1/homes/{home_a}/rooms/{room}");
    assert_eq!(t.call("PATCH", &path, Some(&a), json!({"name": "Phòng sinh hoạt", "floor": 2})).await.0, StatusCode::NO_CONTENT);
    let (_, v) = t.call("GET", &format!("/v1/homes/{home_a}"), Some(&a), Value::Null).await;
    assert_eq!((v["rooms"][0]["name"].as_str(), v["rooms"][0]["floor"].as_i64()), (Some("Phòng sinh hoạt"), Some(2)));
    // Phòng của nhà A gọi qua nhà B (B là chủ nhà B): không thấy.
    let other = format!("/v1/homes/{home_b}/rooms/{room}");
    assert_eq!(t.call("PATCH", &other, Some(&b), json!({"name": "x"})).await.0, StatusCode::NOT_FOUND);
    assert_eq!(t.call("DELETE", &other, Some(&b), Value::Null).await.0, StatusCode::NOT_FOUND);

    assert_eq!(t.call("DELETE", &path, Some(&a), Value::Null).await.0, StatusCode::NO_CONTENT);
    let (_, v) = t.call("GET", &format!("/v1/homes/{home_a}/state"), Some(&a), Value::Null).await;
    assert_eq!(v["devices"][0]["room_id"], Value::Null, "bo về chưa xếp phòng");
}
