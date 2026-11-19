//! iNIX Cloud: một máy chủ cho mọi tài khoản. HTTP API cho app (`api`), cổng MQTT cho các bo (`devlink`).
//! Giao thức thiết bị: PROTOCOL.md.

pub mod api;
pub mod devlink;

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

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

#[derive(Clone)]
pub struct App(Arc<Inner>);

pub struct Inner {
    pub db: PgPool,
    admin_token: String,
    /// Chu kỳ kiểm lại phiên và tư cách thành viên của luồng SSE đang mở.
    pub recheck: std::time::Duration,
    links: Mutex<(u64, HashMap<String, Link>)>,
    // ponytail: kênh sự kiện trong RAM, một tiến trình; nhiều tiến trình thì cần LISTEN/NOTIFY của PostgreSQL.
    events: Mutex<HashMap<i64, broadcast::Sender<String>>>,
}

impl std::ops::Deref for App {
    type Target = Inner;
    fn deref(&self) -> &Inner {
        &self.0
    }
}

impl App {
    /// Tạo bảng nếu chưa có rồi trả về App.
    pub async fn new(db: PgPool, admin_token: String) -> sqlx::Result<App> {
        App::with_recheck(db, admin_token, std::time::Duration::from_secs(15)).await
    }

    pub async fn with_recheck(db: PgPool, admin_token: String, recheck: std::time::Duration) -> sqlx::Result<App> {
        sqlx::raw_sql(include_str!("../schema.sql")).execute(&db).await?;
        Ok(App(Arc::new(Inner {
            db,
            admin_token,
            recheck,
            links: Mutex::new((0, HashMap::new())),
            events: Mutex::new(HashMap::new()),
        })))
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
