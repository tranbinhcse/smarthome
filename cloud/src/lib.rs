//! iNIX Cloud: một máy chủ cho mọi tài khoản. HTTP API cho app (`api`), cổng MQTT cho các bo (`devlink`).
//! Giao thức thiết bị: PROTOCOL.md.

pub mod api;
pub mod auth;
pub mod devlink;
pub mod seed;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use sha2::{Digest, Sha256};
use sqlx::PgPool;
use tokio::sync::{broadcast, mpsc};

/// Một tin gửi xuống bo qua kết nối MQTT đang mở.
pub struct Out {
    pub topic: String,
    pub payload: Vec<u8>,
}

struct Link {
    tx: mpsc::Sender<Out>,
    generation: u64,
}

/// Cách gửi mã OTP. `Log` chỉ để phát triển (mã in ra log máy chủ); `Memory` cho test.
// ponytail: chưa nối nhà cung cấp SMS brandname nào; thêm một nhánh gọi API của nhà cung cấp khi chủ nhà chọn.
pub enum Sms {
    Off,
    Log,
    Memory(Mutex<Vec<(String, String)>>),
}

pub struct Config {
    pub admin_token: String,
    /// Chu kỳ kiểm lại phiên và tư cách thành viên của luồng SSE đang mở.
    pub recheck: Duration,
    /// `aud` hợp lệ của id_token Google (client ID iOS, Android, web).
    pub google_aud: Vec<String>,
    /// `aud` hợp lệ của id_token Apple (bundle ID, Services ID).
    pub apple_aud: Vec<String>,
    /// (app_id, secret_key) của ứng dụng Zalo.
    pub zalo: Option<(String, String)>,
    pub zalo_oauth: String,
    pub zalo_graph: String,
    pub sms: Sms,
    /// None = tắt passkey.
    pub webauthn: Option<webauthn_rs::Webauthn>,
}

impl Config {
    pub fn new(admin_token: String) -> Config {
        Config {
            admin_token,
            recheck: Duration::from_secs(15),
            google_aud: Vec::new(),
            apple_aud: Vec::new(),
            zalo: None,
            zalo_oauth: "https://oauth.zaloapp.com".into(),
            zalo_graph: "https://graph.zalo.me".into(),
            sms: Sms::Off,
            webauthn: None,
        }
    }
}

#[derive(Clone)]
pub struct App(Arc<Inner>);

pub struct Inner {
    pub db: PgPool,
    pub cfg: Config,
    pub http: reqwest::Client,
    links: Mutex<(u64, HashMap<String, Link>)>,
    // ponytail: kênh sự kiện, khoá công khai và phiên passkey nằm trong RAM của một tiến trình;
    // nhiều tiến trình thì chuyển sang PostgreSQL (LISTEN/NOTIFY, bảng phiên).
    events: Mutex<HashMap<i64, broadcast::Sender<String>>>,
    jwks: Mutex<HashMap<String, (jsonwebtoken::jwk::JwkSet, Instant)>>,
    ceremonies: Mutex<HashMap<String, (auth::Ceremony, Instant)>>,
}

impl std::ops::Deref for App {
    type Target = Inner;
    fn deref(&self) -> &Inner {
        &self.0
    }
}

impl App {
    /// Tạo bảng nếu chưa có rồi trả về App.
    pub async fn new(db: PgPool, cfg: Config) -> sqlx::Result<App> {
        sqlx::raw_sql(include_str!("../schema.sql")).execute(&db).await?;
        let http = reqwest::Client::builder().timeout(Duration::from_secs(10)).build().expect("HTTP client");
        Ok(App(Arc::new(Inner {
            db,
            cfg,
            http,
            links: Mutex::new((0, HashMap::new())),
            events: Mutex::new(HashMap::new()),
            jwks: Mutex::new(HashMap::new()),
            ceremonies: Mutex::new(HashMap::new()),
        })))
    }

    /// Nạp sẵn bộ khoá công khai của nhà cung cấp đăng nhập (dùng trong test; máy thật tự tải).
    pub fn preload_jwks(&self, provider: &str, set: jsonwebtoken::jwk::JwkSet) {
        let far = Instant::now() + Duration::from_secs(365 * 86400);
        self.jwks.lock().unwrap().insert(provider.to_string(), (set, far));
    }

    /// Gửi sự kiện tới mọi app đang mở SSE của nhà này.
    pub fn emit(&self, home: i64, v: serde_json::Value) {
        if let Some(tx) = self.events.lock().unwrap().get(&home) {
            let _ = tx.send(v.to_string());
        }
    }

    pub fn subscribe(&self, home: i64) -> broadcast::Receiver<String> {
        self.events
            .lock()
            .unwrap()
            .entry(home)
            .or_insert_with(|| broadcast::channel(256).0)
            .subscribe()
    }

    /// Gửi tin xuống bo `device` nếu nó đang nối. false = không có kết nối hoặc hàng đợi đầy.
    pub fn send(&self, device: &str, topic: &str, payload: Vec<u8>) -> bool {
        let links = self.links.lock().unwrap();
        links.1.get(device).is_some_and(|l| {
            l.tx.try_send(Out { topic: topic.to_string(), payload }).is_ok()
        })
    }

    pub fn connected(&self, device: &str) -> bool {
        self.links.lock().unwrap().1.contains_key(device)
    }

    /// Ghi kết nối mới của bo; kết nối cũ cùng id mất `tx` nên tự đóng.
    fn attach(&self, device: &str, tx: mpsc::Sender<Out>) -> u64 {
        let mut links = self.links.lock().unwrap();
        links.0 += 1;
        let generation = links.0;
        links.1.insert(device.to_string(), Link { tx, generation });
        generation
    }

    /// Bỏ kết nối nếu nó vẫn là kết nối hiện hành. true = đã bỏ (bo thật sự rớt).
    fn detach(&self, device: &str, generation: u64) -> bool {
        let mut links = self.links.lock().unwrap();
        if links.1.get(device).is_some_and(|l| l.generation == generation) {
            links.1.remove(device);
            return true;
        }
        false
    }

    /// Đóng kết nối của bo (bị khoá, bị gỡ khỏi nhà).
    pub fn kick(&self, device: &str) {
        self.links.lock().unwrap().1.remove(device);
    }
}

pub fn sha256(b: &[u8]) -> Vec<u8> {
    Sha256::digest(b).to_vec()
}

pub fn hex(b: &[u8]) -> String {
    b.iter().map(|x| format!("{x:02x}")).collect()
}

/// So sánh không lộ thời gian.
pub fn same(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// Chuỗi ngẫu nhiên từ bảng 32 ký tự không có 0, 1, l, o để đọc trên nhãn khỏi nhầm.
pub fn random_code(n: usize) -> String {
    const A: &[u8; 32] = b"abcdefghijkmnpqrstuvwxyz23456789";
    let bytes: [u8; 32] = rand::random();
    bytes[..n].iter().map(|b| A[(b & 31) as usize] as char).collect()
}

pub fn now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64
}
