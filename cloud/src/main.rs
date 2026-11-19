//! inix-cloud: đọc cấu hình từ biến môi trường, chạy HTTP API và cổng MQTT cho các bo.
//!
//!   DATABASE_URL      postgres://…            (bắt buộc)
//!   INIX_ADMIN_TOKEN  ≥ 32 ký tự              (bắt buộc; dùng cho /v1/admin/*)
//!   INIX_HTTP         mặc định 0.0.0.0:8080
//!   INIX_MQTT         mặc định 0.0.0.0:8883
//!   INIX_TLS_CERT, INIX_TLS_KEY  PEM cho cổng MQTT; thiếu thì cổng MQTT chạy không TLS (chỉ để phát triển)

use std::sync::Arc;

use inix_cloud::{App, api, devlink, now};
use rumqttc::tokio_rustls::{TlsAcceptor, rustls};
use rustls::pki_types::pem::PemObject;
use rustls::pki_types::{CertificateDer, PrivateKeyDer};

fn env(k: &str, default: Option<&str>) -> String {
    std::env::var(k).ok().or(default.map(str::to_string)).unwrap_or_else(|| panic!("thiếu biến môi trường {k}"))
}

fn tls() -> Option<TlsAcceptor> {
    let (cert, key) = (std::env::var("INIX_TLS_CERT").ok()?, std::env::var("INIX_TLS_KEY").ok()?);
    let certs: Vec<CertificateDer> = CertificateDer::pem_file_iter(&cert).expect("đọc chứng chỉ").map(|c| c.expect("PEM")).collect();
    let key = PrivateKeyDer::from_pem_file(&key).expect("đọc khoá");
    let cfg = rustls::ServerConfig::builder().with_no_client_auth().with_single_cert(certs, key).expect("cặp chứng chỉ/khoá");
    Some(TlsAcceptor::from(Arc::new(cfg)))
}

#[tokio::main]
async fn main() {
    let db = sqlx::postgres::PgPoolOptions::new()
        .max_connections(20)
        .connect(&env("DATABASE_URL", None))
        .await
        .expect("nối PostgreSQL");
    let app = App::new(db, env("INIX_ADMIN_TOKEN", None)).await.expect("tạo bảng");

    let tls = tls();
    if tls.is_none() {
        eprintln!("CẢNH BÁO: cổng MQTT chạy không TLS, chỉ dùng khi phát triển");
    }
    let mqtt = tokio::net::TcpListener::bind(env("INIX_MQTT", Some("0.0.0.0:8883"))).await.expect("mở cổng MQTT");
    tokio::spawn(devlink::serve(app.clone(), mqtt, tls));

    // ponytail: giữ số đo thô 30 ngày, xoá bằng DELETE mỗi giờ; đổi sang phân vùng + bảng gộp 5 phút khi bảng lớn.
    let retention = app.clone();
    tokio::spawn(async move {
        loop {
            let _ = sqlx::query("DELETE FROM samples WHERE ts < $1").bind(now() - 30 * 86400).execute(&retention.db).await;
            let _ = sqlx::query("DELETE FROM sessions WHERE expires_at < now()").execute(&retention.db).await;
            // Khách, thợ lắp hết hạn: gỡ hẳn và đổi khoá Bluetooth của nhà để app của họ hết điều khiển được bo.
            let homes: Vec<i64> = sqlx::query_scalar("DELETE FROM memberships WHERE expires_at < now() RETURNING home_id")
                .fetch_all(&retention.db)
                .await
                .unwrap_or_default();
            for home in homes.into_iter().collect::<std::collections::BTreeSet<_>>() {
                let _ = api::rotate_home_keys(&retention, home).await;
            }
            tokio::time::sleep(std::time::Duration::from_secs(3600)).await;
        }
    });

    let http = tokio::net::TcpListener::bind(env("INIX_HTTP", Some("0.0.0.0:8080"))).await.expect("mở cổng HTTP");
    eprintln!("inix-cloud: HTTP {}, MQTT {}", http.local_addr().unwrap(), env("INIX_MQTT", Some("0.0.0.0:8883")));
    axum::serve(http, api::router(app)).await.expect("HTTP");
}
