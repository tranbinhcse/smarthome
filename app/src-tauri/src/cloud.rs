//! Gọi API `inix-cloud` (cloud/README.md) và đọc luồng sự kiện SSE. Token chỉ nằm ở lõi Rust; giao diện
//! gọi qua lệnh `api` với đường dẫn đã lọc.

use std::time::Duration;

use futures_util::StreamExt;
use serde_json::{Value, json};

pub const OFFLINE: &str = "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.";

#[derive(Clone)]
pub struct Cloud {
    http: reqwest::Client,
    pub base: String,
    pub token: Option<String>,
}

/// Kết quả một lần gọi: mã HTTP và thân JSON (Null khi rỗng).
pub type Reply = (u16, Value);

impl Cloud {
    pub fn new(base: &str, token: Option<String>) -> Cloud {
        Cloud { http: reqwest::Client::new(), base: base.trim_end_matches('/').to_string(), token }
    }

    pub async fn request(&self, method: &str, path: &str, body: Option<&Value>) -> Result<Reply, String> {
        let m = reqwest::Method::from_bytes(method.as_bytes()).map_err(|_| "phương thức lạ")?;
        let mut rq = self.http.request(m, format!("{}{path}", self.base)).timeout(Duration::from_secs(20));
        if let Some(t) = &self.token {
            rq = rq.bearer_auth(t);
        }
        if let Some(b) = body {
            rq = rq.header("content-type", "application/json").body(b.to_string());
        }
        let res = rq.send().await.map_err(|_| OFFLINE.to_string())?;
        let status = res.status().as_u16();
        // Ảnh chụp camera (JPEG/PNG): trả `{image: "data:…;base64,…"}` để giao diện gắn thẳng vào <img>.
        let ct = res.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or_default().to_string();
        if let Some(ty) = image_type(&ct) {
            use base64::Engine;
            let bytes = res.bytes().await.map_err(|_| OFFLINE.to_string())?;
            let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
            return Ok((status, json!({ "image": format!("data:{ty};base64,{b64}") })));
        }
        let text = res.text().await.map_err(|_| OFFLINE.to_string())?;
        Ok((status, serde_json::from_str(&text).unwrap_or(Value::Null)))
    }

    /// Gọi một route đăng nhập. Có phiên thì tách token ra (token không về giao diện), trả phần còn lại.
    pub async fn auth(&self, path: &str, body: &Value) -> Result<Result<(String, Value), Reply>, String> {
        let (status, mut body) = self.request("POST", path, Some(body)).await?;
        let token = body.get("token").and_then(Value::as_str).map(str::to_string);
        match (token, body.as_object_mut()) {
            (Some(t), Some(o)) if status == 200 => {
                o.remove("token");
                Ok(Ok((t, body)))
            }
            _ => Ok(Err((status, body))),
        }
    }

    /// Đọc SSE `/v1/homes/{home}/events` tới khi luồng đóng. Trả mã HTTP nếu máy chủ từ chối (401/403/404),
    /// `Ok(None)` nếu luồng đứt giữa chừng (nên nối lại).
    pub async fn stream(&self, home: i64, mut on_event: impl FnMut(Value)) -> Result<Option<u16>, String> {
        let mut rq = self.http.get(format!("{}/v1/homes/{home}/events", self.base)).header("accept", "text/event-stream");
        if let Some(t) = &self.token {
            rq = rq.bearer_auth(t);
        }
        let res = rq.send().await.map_err(|_| OFFLINE.to_string())?;
        if !res.status().is_success() {
            return Ok(Some(res.status().as_u16()));
        }
        on_event(json!({"type": "stream", "state": "open"}));
        let mut body = res.bytes_stream();
        let mut sse = Sse::default();
        // Máy chủ gửi keep-alive khoảng 15 giây một lần; im quá 45 giây coi như đứt.
        while let Ok(Some(chunk)) = tokio::time::timeout(Duration::from_secs(45), body.next()).await {
            let Ok(chunk) = chunk else { break };
            for data in sse.push(&chunk) {
                if let Ok(v) = serde_json::from_str(&data) {
                    on_event(v);
                }
            }
        }
        Ok(None)
    }
}

/// Bộ tách SSE tối giản: gom các dòng `data:` của một sự kiện, bỏ qua chú thích và trường khác.
#[derive(Default)]
pub struct Sse {
    buf: String,
    data: Vec<String>,
}

impl Sse {
    pub fn push(&mut self, chunk: &[u8]) -> Vec<String> {
        self.buf.push_str(&String::from_utf8_lossy(chunk));
        let mut out = vec![];
        while let Some(i) = self.buf.find('\n') {
            let line: String = self.buf.drain(..=i).collect();
            let line = line.trim_end_matches(['\n', '\r']);
            if line.is_empty() {
                if !self.data.is_empty() {
                    out.push(self.data.join("\n"));
                    self.data.clear();
                }
            } else if let Some(d) = line.strip_prefix("data:") {
                self.data.push(d.strip_prefix(' ').unwrap_or(d).to_string());
            }
        }
        out
    }
}

/// Route đăng nhập giao diện được gọi qua lệnh `auth` (lõi giữ token trả về). Zalo đi qua `zalo_begin`/`zalo_finish`.
pub fn auth_allowed(path: &str) -> bool {
    matches!(
        path,
        "/v1/auth/register"
            | "/v1/auth/login"
            | "/v1/auth/otp/request"
            | "/v1/auth/otp/verify"
            | "/v1/auth/oauth/google"
            | "/v1/auth/oauth/apple"
            | "/v1/auth/passkey/start"
            | "/v1/auth/passkey/finish"
    )
}

/// PKCE (RFC 7636, S256) cho đăng nhập Zalo: app chỉ giữ `verifier`, máy chủ đổi mã bằng secret.
pub struct Pkce {
    pub verifier: String,
    pub challenge: String,
    pub state: String,
}

pub fn b64url(b: &[u8]) -> String {
    use base64::Engine;
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(b)
}

pub fn challenge(verifier: &str) -> String {
    use sha2::Digest;
    b64url(&sha2::Sha256::digest(verifier.as_bytes()))
}

impl Pkce {
    pub fn new() -> Pkce {
        let verifier = b64url(&rand::random::<[u8; 32]>()); // 43 ký tự
        Pkce { challenge: challenge(&verifier), verifier, state: b64url(&rand::random::<[u8; 16]>()) }
    }

    pub fn zalo_url(&self, app_id: &str, redirect: &str) -> String {
        let mut u = reqwest::Url::parse("https://oauth.zaloapp.com/v4/permission").unwrap();
        u.query_pairs_mut()
            .append_pair("app_id", app_id)
            .append_pair("redirect_uri", redirect)
            .append_pair("code_challenge", &self.challenge)
            .append_pair("state", &self.state);
        u.to_string()
    }

    /// Lấy `code` từ URL quay về, kiểm `state` khớp (chống giả mạo yêu cầu).
    pub fn code_from(&self, callback: &str) -> Result<String, String> {
        let u = reqwest::Url::parse(callback).map_err(|_| "địa chỉ quay về không hợp lệ")?;
        let get = |k: &str| u.query_pairs().find(|(n, _)| n == k).map(|(_, v)| v.into_owned());
        if get("state").as_deref() != Some(self.state.as_str()) {
            return Err("phiên đăng nhập Zalo không khớp, hãy thử lại".into());
        }
        get("code").filter(|c| !c.is_empty()).ok_or_else(|| "Zalo không trả mã đăng nhập (bạn đã huỷ?)".into())
    }
}

/// Đường dẫn giao diện được phép gọi qua `api`: chỉ `/v1/…`, không đăng nhập/quản trị (lõi tự lo),
/// không lấy khoá Bluetooth (khoá không ra khỏi lõi).
/// Phần đường dẫn (trước `?`) không được có `%` hay `\`: `%2e%2e`, `local%2Dkey` sẽ lách bộ lọc chuỗi, nên chỉ
/// nhận đường dẫn mà bộ chuẩn hoá URL giữ nguyên.
/// Chỉ nhận đúng vài kiểu ảnh; kiểu lạ (kể cả có ký tự chèn) coi như không phải ảnh.
fn image_type(content_type: &str) -> Option<&'static str> {
    match content_type.split(';').next().unwrap_or_default().trim().to_ascii_lowercase().as_str() {
        "image/jpeg" => Some("image/jpeg"),
        "image/png" => Some("image/png"),
        "image/webp" => Some("image/webp"),
        _ => None,
    }
}

pub fn allowed(method: &str, path: &str) -> bool {
    let route = path.split('?').next().unwrap_or_default();
    let normalized = reqwest::Url::parse(&format!("http://h{path}")).map(|u| u.path() == route).unwrap_or(false);
    matches!(method, "GET" | "POST" | "PATCH" | "DELETE")
        && route.starts_with("/v1/")
        && !route.starts_with("/v1/auth/")
        && !route.starts_with("/v1/admin/")
        && !route.contains("local-key")
        && !route.contains(['%', '\\', '#'])
        && !route.contains("..")
        && !route.contains("//")
        && path.is_ascii()
        && normalized
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn image_types_are_allowlisted() {
        assert_eq!(image_type("image/jpeg"), Some("image/jpeg"));
        assert_eq!(image_type("Image/PNG; charset=binary"), Some("image/png"));
        assert_eq!(image_type("image/svg+xml"), None);
        assert_eq!(image_type("image/jpeg\";x=\""), None);
        assert_eq!(image_type("application/json"), None);
    }

    #[test]
    fn sse_split_across_chunks() {
        let mut s = Sse::default();
        assert!(s.push(b": keep-alive\n\ndata: {\"type\":\"st").is_empty());
        assert_eq!(s.push(b"ate\"}\r\n\r\ndata:a\ndata: b\n\n"), vec!["{\"type\":\"state\"}".to_string(), "a\nb".to_string()]);
    }

    /// Chạy với máy chủ thật và một bo `simdev` đang nối (cloud/README.md):
    /// `INIX_LIVE=http://127.0.0.1:8080 INIX_LIVE_SENSOR=ix…:<mã nhận> INIX_LIVE_OFFLINE=ix…:<mã nhận> cargo test live -- --ignored --nocapture`
    #[tokio::test]
    #[ignore]
    async fn live_against_inix_cloud_and_simdev() {
        let base = std::env::var("INIX_LIVE").expect("INIX_LIVE");
        let pair = |k: &str| {
            let v = std::env::var(k).unwrap_or_else(|_| panic!("{k}"));
            let (a, b) = v.split_once(':').unwrap();
            (a.to_string(), b.to_string())
        };
        let (sensor, sensor_code) = pair("INIX_LIVE_SENSOR");
        let (dead, dead_code) = pair("INIX_LIVE_OFFLINE");
        let tag = rand::random::<u32>();
        let (owner_mail, guest_mail) = (format!("chu{tag}@vd.vn"), format!("khach{tag}@vd.vn"));

        let anon = Cloud::new(&base, None);
        for m in [&owner_mail, &guest_mail] {
            let (s, _) = anon.request("POST", "/v1/auth/register", Some(&json!({"email": m, "password": "matkhau123", "name": "Thử"}))).await.unwrap();
            assert_eq!(s, 201);
        }
        let login = |p: &str| json!({"email": owner_mail, "password": p});
        let (token, _) = anon.auth("/v1/auth/login", &login("matkhau123")).await.unwrap().unwrap();
        assert!(anon.auth("/v1/auth/login", &login("sai")).await.unwrap().is_err());
        let c = Cloud::new(&base, Some(token));

        let (s, home) = c.request("POST", "/v1/homes", Some(&json!({"name": "Nhà thử"}))).await.unwrap();
        assert_eq!(s, 201);
        let h = home["id"].as_i64().unwrap();
        let (s, room) = c.request("POST", &format!("/v1/homes/{h}/rooms"), Some(&json!({"name": "Phòng khách", "floor": 1}))).await.unwrap();
        assert_eq!(s, 201);
        let claim = |id: &str, code: &str| json!({"device_id": id, "claim_code": code, "name": "Cảm biến", "room_id": room["id"]});
        assert_eq!(c.request("POST", &format!("/v1/homes/{h}/devices/claim"), Some(&claim(&sensor, &sensor_code))).await.unwrap().0, 201);
        assert_eq!(c.request("POST", &format!("/v1/homes/{h}/devices/claim"), Some(&claim(&dead, &dead_code))).await.unwrap().0, 201);

        // Luồng sự kiện: chờ số đo từ simdev, gửi lệnh, chờ ack.
        let (tx, mut rx) = tokio::sync::mpsc::unbounded_channel();
        let sc = c.clone();
        tokio::spawn(async move { sc.stream(h, move |v| drop(tx.send(v))).await });
        let next = async |rx: &mut tokio::sync::mpsc::UnboundedReceiver<Value>, want: &dyn Fn(&Value) -> bool| {
            tokio::time::timeout(Duration::from_secs(25), async {
                loop {
                    let v = rx.recv().await.unwrap();
                    if want(&v) {
                        return v;
                    }
                }
            })
            .await
            .expect("chờ sự kiện quá lâu")
        };
        next(&mut rx, &|v| v["type"] == "stream" && v["state"] == "open").await;
        let st = next(&mut rx, &|v| v["type"] == "state" && v["device"] == sensor.as_str()).await;
        println!("số đo: {}", st["v"]);
        assert!(st["v"]["co2"].is_number());

        let (s, cmd) = c.request("POST", &format!("/v1/homes/{h}/devices/{sensor}/commands"), Some(&json!({"do": "buzzer", "args": {"on": true, "seconds": 5}}))).await.unwrap();
        assert_eq!(s, 202);
        let id = cmd["id"].clone();
        let ack = next(&mut rx, &|v| v["type"] == "ack" && v["command"] == id).await;
        assert_eq!(ack["ok"], true);
        let (s, got) = c.request("GET", &format!("/v1/homes/{h}/commands/{id}"), None).await.unwrap();
        assert_eq!((s, got["ok"].clone()), (200, json!(true)));

        let (s, body) = c.request("POST", &format!("/v1/homes/{h}/devices/{dead}/commands"), Some(&json!({"do": "ac", "args": {"code": "on"}}))).await.unwrap();
        assert_eq!(s, 409, "bo không nối phải trả 409: {body}");

        let (s, hist) = c.request("GET", &format!("/v1/homes/{h}/history?device={sensor}&key=co2&hours=24"), None).await.unwrap();
        assert_eq!(s, 200);
        assert!(!hist["points"].as_array().unwrap().is_empty());

        let (s, key) = c.request("GET", &format!("/v1/homes/{h}/devices/{sensor}/local-key"), None).await.unwrap();
        assert_eq!(s, 200);
        assert_eq!(key["key"].as_str().unwrap().len(), 64);
        assert_eq!(key["ble_name"], format!("iNIX-{}", &sensor[sensor.len() - 4..]));

        // Thành viên: khách cần số ngày; gỡ khách thì khoá Bluetooth đổi.
        let add = |days: Option<i64>| json!({"email": guest_mail, "role": "guest", "days": days});
        assert_eq!(c.request("POST", &format!("/v1/homes/{h}/members"), Some(&add(None))).await.unwrap().0, 400);
        let (s, m) = c.request("POST", &format!("/v1/homes/{h}/members"), Some(&add(Some(3)))).await.unwrap();
        assert_eq!(s, 201);
        let (_, detail) = c.request("GET", &format!("/v1/homes/{h}"), None).await.unwrap();
        assert!(detail["members"].as_array().unwrap().iter().any(|x| x["role"] == "guest" && x["expires"].is_number()));
        assert_eq!(c.request("DELETE", &format!("/v1/homes/{h}/members/{}", m["user"]), None).await.unwrap().0, 204);
        let (_, key2) = c.request("GET", &format!("/v1/homes/{h}/devices/{sensor}/local-key"), None).await.unwrap();
        assert_ne!(key2["key"], key["key"], "gỡ thành viên phải đổi khoá");
        println!("tài khoản thử: {owner_mail} / matkhau123, nhà {h}");
    }

    #[test]
    fn pkce_rfc7636_appendix_b() {
        assert_eq!(challenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"), "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
        let p = Pkce::new();
        assert_eq!(p.verifier.len(), 43);
        let url = p.zalo_url("123", "https://inix.vn/auth/zalo");
        assert!(url.starts_with("https://oauth.zaloapp.com/v4/permission?app_id=123&redirect_uri=https%3A%2F%2Finix.vn%2Fauth%2Fzalo&code_challenge="));
        let back = format!("inix://auth/zalo?code=abc&state={}", p.state);
        assert_eq!(p.code_from(&back).unwrap(), "abc");
        assert!(p.code_from("inix://auth/zalo?code=abc&state=khac").is_err());
        assert!(p.code_from(&format!("inix://auth/zalo?state={}", p.state)).is_err());
    }

    #[test]
    fn auth_paths() {
        assert!(auth_allowed("/v1/auth/otp/verify"));
        assert!(!auth_allowed("/v1/auth/oauth/zalo"));
        assert!(!auth_allowed("/v1/auth/logout"));
        assert!(!auth_allowed("/v1/me"));
    }

    #[test]
    fn api_paths() {
        assert!(allowed("GET", "/v1/homes/3/history?device=ix1&key=co2&hours=24"));
        assert!(allowed("POST", "/v1/homes/3/devices/ix1/commands"));
        assert!(!allowed("GET", "/v1/homes/3/devices/ix1/local-key"));
        assert!(!allowed("POST", "/v1/auth/login"));
        assert!(!allowed("POST", "/v1/admin/devices"));
        assert!(!allowed("GET", "/v1/homes/3/../../admin"));
        assert!(!allowed("GET", "https://evil/v1/x"));
        assert!(!allowed("PUT", "/v1/homes"));
        // Mã hoá phần trăm và dấu chấm được chuẩn hoá không lách được bộ lọc.
        assert!(!allowed("GET", "/v1/homes/3/devices/ix1/local%2Dkey"));
        assert!(!allowed("GET", "/v1/homes/3/%2e%2e/%2e%2e/admin/devices"));
        assert!(!allowed("GET", "/v1/homes/3/./devices"));
        assert!(!allowed("GET", "/v1/homes\\3"));
        assert!(allowed("GET", "/v1/homes/3/history?device=ix1&key=a%20b&hours=24"));
    }
}
