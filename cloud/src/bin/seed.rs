//! Nạp dữ liệu thử vào CSDL thử (PostgreSQL trên máy này).
//!
//!   DATABASE_URL=postgres://postgres@127.0.0.1:25432/postgres cargo run --bin seed -- --reset --out .dev/seed.json
//!
//! `--reset` xoá sạch CSDL trước; chỉ chấp nhận CSDL trên 127.0.0.1, localhost hoặc socket cục bộ.

use inix_cloud::{App, Config, seed};

#[tokio::main]
async fn main() {
    let url = std::env::var("DATABASE_URL").expect("thiếu DATABASE_URL");
    let args: Vec<String> = std::env::args().collect();
    let reset = args.iter().any(|a| a == "--reset");
    let out = args.iter().position(|a| a == "--out").and_then(|i| args.get(i + 1)).cloned().unwrap_or(".dev/seed.json".into());
    let local = ["@127.0.0.1", "@localhost", "@[::1]", "host=/"].iter().any(|h| url.contains(h));
    if !local {
        eprintln!("từ chối: seed chỉ chạy trên CSDL cục bộ (127.0.0.1, localhost, socket)");
        std::process::exit(2);
    }
    let db = sqlx::postgres::PgPoolOptions::new().max_connections(5).connect(&url).await.expect("nối PostgreSQL");
    let app = App::new(db, Config::new(String::new())).await.expect("tạo bảng");
    let has_users: bool = sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM users)").fetch_one(&app.db).await.unwrap();
    if has_users && !reset {
        eprintln!("CSDL đã có dữ liệu; thêm --reset để xoá và tạo lại dữ liệu thử");
        std::process::exit(1);
    }
    if reset {
        seed::reset(&app).await.expect("xoá dữ liệu");
    }
    let data = seed::run(&app).await.expect("tạo dữ liệu thử");
    if let Some(dir) = std::path::Path::new(&out).parent() {
        std::fs::create_dir_all(dir).ok();
    }
    std::fs::write(&out, serde_json::to_string_pretty(&data).unwrap()).expect("ghi tệp");
    println!("Dữ liệu thử đã nạp. Mật khẩu mọi tài khoản: {}", seed::PASSWORD);
    for u in data["users"].as_array().unwrap() {
        println!("  {:<22} {}", u["email"].as_str().unwrap(), u["role"].as_str().unwrap());
    }
    println!("  Đăng nhập OTP: {} (mã in ra log máy chủ khi INIX_SMS=log)", data["users"][0]["phone"].as_str().unwrap());
    println!("Bo chưa nhận để thử quét QR: {}", data["unclaimed"]["qr"].as_str().unwrap());
    println!("Chi tiết (gồm secret của bo để chạy simdev): {out}");
}
