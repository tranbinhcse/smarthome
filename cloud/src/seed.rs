//! Dữ liệu thử cho app và máy chủ: tài khoản đủ 5 vai trò, nhiều nhà, phòng, bo, mã hồng ngoại, kịch bản,
//! 7 ngày lịch sử số đo. Chỉ dùng cho CSDL thử (`cargo run --bin seed`, `dev.sh`).

use serde_json::{Value, json};

use crate::{App, hex, now, random_code, sha256};

/// Mật khẩu chung của mọi tài khoản thử.
pub const PASSWORD: &str = "inix-thu-123";

/// Bộ sinh số giả cố định (LCG) để lịch sử mỗi lần seed giống nhau.
struct Rng(u64);
impl Rng {
    fn next(&mut self) -> f64 {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (self.0 >> 11) as f64 / (1u64 << 53) as f64
    }
}

async fn user(app: &App, email: &str, phone: Option<&str>, name: &str, hash: &str) -> sqlx::Result<i64> {
    sqlx::query_scalar("INSERT INTO users (email, phone, name, pass) VALUES ($1, $2, $3, $4) RETURNING id")
        .bind(email)
        .bind(phone)
        .bind(name)
        .bind(hash)
        .fetch_one(&app.db)
        .await
}

async fn home(app: &App, name: &str, owner: i64) -> sqlx::Result<i64> {
    let id: i64 = sqlx::query_scalar("INSERT INTO homes (name) VALUES ($1) RETURNING id").bind(name).fetch_one(&app.db).await?;
    member(app, id, owner, "owner", None).await?;
    Ok(id)
}

async fn member(app: &App, home: i64, user: i64, role: &str, days: Option<i32>) -> sqlx::Result<()> {
    sqlx::query(
        "INSERT INTO memberships (home_id, user_id, role, expires_at)
         VALUES ($1, $2, $3, CASE WHEN $4::int IS NULL THEN NULL ELSE now() + make_interval(days => $4::int) END)",
    )
    .bind(home)
    .bind(user)
    .bind(role)
    .bind(days)
    .execute(&app.db)
    .await?;
    Ok(())
}

async fn room(app: &App, home: i64, name: &str, floor: i32) -> sqlx::Result<i64> {
    sqlx::query_scalar("INSERT INTO rooms (home_id, name, floor) VALUES ($1, $2, $3) RETURNING id")
        .bind(home)
        .bind(name)
        .bind(floor)
        .fetch_one(&app.db)
        .await
}

/// Đăng ký bo như API quản trị; nếu có nhà thì nhận luôn vào nhà (sinh khoá Bluetooth).
async fn device(app: &App, model: &str, place: Option<(i64, i64, &str)>) -> sqlx::Result<Value> {
    let id = format!("ix{}", random_code(12));
    let secret = hex(&rand::random::<[u8; 32]>());
    let setup = random_code(10);
    sqlx::query("INSERT INTO devices (id, model, secret_hash, claim_hash) VALUES ($1, $2, $3, $4)")
        .bind(&id)
        .bind(model)
        .bind(sha256(secret.as_bytes()))
        .bind(sha256(setup.as_bytes()))
        .execute(&app.db)
        .await?;
    let mut out = json!({"id": id, "model": model, "secret": secret, "setup_code": setup, "qr": format!("{id}:{setup}")});
    if let Some((home, room, name)) = place {
        sqlx::query(
            "UPDATE devices SET home_id = $2, room_id = $3, name = $4, claim_hash = NULL,
             local_key = $5, key_ver = 1 WHERE id = $1",
        )
        .bind(&id)
        .bind(home)
        .bind(room)
        .bind(name)
        .bind(rand::random::<[u8; 32]>().to_vec())
        .execute(&app.db)
        .await?;
        out["home"] = json!(home);
        out["name"] = json!(name);
    }
    Ok(out)
}

/// 7 ngày số đo mỗi 5 phút, theo nhịp ngày đêm; cập nhật `reported` bằng giá trị cuối.
async fn history(app: &App, home: i64, dev: &str, bedroom: bool, rng: &mut Rng) -> sqlx::Result<()> {
    let end = now() / 300 * 300;
    let start = end - 7 * 86400;
    let (mut keys, mut ts, mut vals) = (Vec::new(), Vec::new(), Vec::new());
    let mut last = serde_json::Map::new();
    let mut t = start;
    while t <= end {
        // Giờ Việt Nam (UTC+7), 0..24.
        let h = ((t + 7 * 3600) % 86400) as f64 / 3600.0;
        let day = (std::f64::consts::PI * (h - 6.0) / 12.0).sin().max(0.0);
        let night = (21.0..=24.0).contains(&h) || h < 7.0;
        let occupied = if bedroom { night } else { (18.0..22.0).contains(&h) };
        let co2 = 450.0 + if occupied { 650.0 } else { 80.0 } + rng.next() * 60.0;
        let sample = [
            ("co2", co2.round()),
            ("nhiet_do", ((27.0 + 5.0 * day + rng.next() * 0.6) * 10.0).round() / 10.0),
            ("do_am", (82.0 - 18.0 * day + rng.next() * 3.0).round()),
            ("pm25", (8.0 + 20.0 * (if (17.0..20.0).contains(&h) { 1.0 } else { 0.2 }) + rng.next() * 6.0).round()),
            ("voc", (90.0 + if occupied { 60.0 } else { 0.0 } + rng.next() * 20.0).round()),
            ("lux", (if bedroom { 300.0 } else { 900.0 } * day + if occupied && h >= 18.0 { 150.0 } else { 0.0 }).round()),
            ("khoi", 0.0),
        ];
        for (k, v) in sample {
            keys.push(k.to_string());
            ts.push(t);
            vals.push(v);
            last.insert(k.to_string(), json!(v));
        }
        t += 300;
    }
    sqlx::query(
        "INSERT INTO samples (home_id, device_id, key, ts, v)
         SELECT $1, $2, k, t, v FROM UNNEST($3::text[], $4::bigint[], $5::float8[]) AS x(k, t, v)",
    )
    .bind(home)
    .bind(dev)
    .bind(&keys)
    .bind(&ts)
    .bind(&vals)
    .execute(&app.db)
    .await?;
    sqlx::query("UPDATE devices SET reported = $2, last_seen = now() WHERE id = $1").bind(dev).bind(Value::Object(last)).execute(&app.db).await?;
    Ok(())
}

async fn ir(app: &App, home: i64, dev: &str, codes: &[(&str, &str)]) -> sqlx::Result<()> {
    for (name, pronto) in codes {
        sqlx::query("INSERT INTO ir_codes (home_id, device_id, name, pronto) VALUES ($1, $2, $3, $4)")
            .bind(home)
            .bind(dev)
            .bind(name)
            .bind(pronto)
            .execute(&app.db)
            .await?;
    }
    Ok(())
}

async fn scene(app: &App, home: i64, name: &str, icon: &str, steps: Value) -> sqlx::Result<()> {
    sqlx::query("INSERT INTO scenes (home_id, name, icon, steps) VALUES ($1, $2, $3, $4)")
        .bind(home)
        .bind(name)
        .bind(icon)
        .bind(steps)
        .execute(&app.db)
        .await?;
    Ok(())
}

/// Xoá sạch dữ liệu (chỉ gọi trên CSDL thử).
pub async fn reset(app: &App) -> sqlx::Result<()> {
    sqlx::raw_sql(
        "TRUNCATE users, sessions, homes, memberships, rooms, devices, samples, commands, identities, otp, passkeys,
         ir_codes, scenes RESTART IDENTITY CASCADE",
    )
    .execute(&app.db)
    .await?;
    Ok(())
}

/// Tạo dữ liệu thử; trả JSON mô tả tài khoản, nhà, bo (kèm `secret`, `setup_code` để chạy bo giả lập và thử QR).
pub async fn run(app: &App) -> Result<Value, Box<dyn std::error::Error>> {
    use argon2::password_hash::PasswordHasher;
    let hash = argon2::Argon2::default().hash_password(PASSWORD.as_bytes()).map_err(|e| e.to_string())?.to_string();

    let chu = user(app, "chu@inix.test", Some("+84900000001"), "Anh Bình", &hash).await?;
    let admin = user(app, "admin@inix.test", None, "Chị Lan", &hash).await?;
    let thanhvien = user(app, "thanhvien@inix.test", None, "Em Minh", &hash).await?;
    let khach = user(app, "khach@inix.test", None, "Khách", &hash).await?;
    let tho = user(app, "tho@inix.test", None, "Thợ lắp đặt", &hash).await?;
    let khac = user(app, "khac@inix.test", None, "Người nhà khác", &hash).await?;

    let h1 = home(app, "Nhà phố Quận 7", chu).await?;
    member(app, h1, admin, "admin", None).await?;
    member(app, h1, thanhvien, "member", None).await?;
    member(app, h1, khach, "guest", Some(30)).await?;
    member(app, h1, tho, "installer", Some(30)).await?;
    let khach_room = room(app, h1, "Phòng khách", 1).await?;
    let bep = room(app, h1, "Bếp", 1).await?;
    let ngu1 = room(app, h1, "Phòng ngủ 1", 2).await?;
    let ngu2 = room(app, h1, "Phòng ngủ 2", 2).await?;
    room(app, h1, "Sân thượng", 3).await?;

    let h2 = home(app, "Căn hộ Thảo Điền", chu).await?;
    member(app, h2, thanhvien, "member", None).await?;
    let h2_room = room(app, h2, "Phòng khách", 1).await?;
    room(app, h2, "Phòng ngủ", 1).await?;

    let h3 = home(app, "Nhà khác (thử cách ly)", khac).await?;
    let h3_room = room(app, h3, "Phòng khách", 1).await?;

    let mut rng = Rng(20261120);
    let mut devices = Vec::new();
    // (model, nhà, phòng, tên, phòng ngủ?, có bo giả lập chạy?)
    let plan: [(&str, i64, i64, &str, bool, bool); 6] = [
        ("full", h1, khach_room, "Bộ phát nhạc phòng khách", false, true),
        ("sensor", h1, bep, "Cảm biến bếp", false, true),
        ("sensor", h1, ngu1, "Cảm biến phòng ngủ 1", true, true),
        ("sensor", h1, ngu2, "Cảm biến phòng ngủ 2 (luôn offline)", true, false),
        ("sensor", h2, h2_room, "Cảm biến căn hộ", false, true),
        ("sensor", h3, h3_room, "Cảm biến nhà khác", false, true),
    ];
    for (model, h, r, name, bedroom, sim) in plan {
        let mut d = device(app, model, Some((h, r, name))).await?;
        history(app, h, d["id"].as_str().unwrap(), bedroom, &mut rng).await?;
        d["sim"] = json!(sim);
        devices.push(d);
    }
    let unclaimed = device(app, "sensor", None).await?;

    let (d_full, d_bep, d_ngu1) = (devices[0]["id"].as_str().unwrap(), devices[1]["id"].as_str().unwrap(), devices[2]["id"].as_str().unwrap());
    // Mã Pronto mẫu (không phải mã của TV thật).
    ir(app, h1, d_full, &[
        ("TV: nguồn", "0000 006D 0022 0002 0157 00AC 0015 0016 0015 0041 0015 0016 0015 0016"),
        ("TV: tăng âm lượng", "0000 006D 0022 0002 0157 00AC 0015 0041 0015 0041 0015 0016 0015 0016"),
        ("TV: giảm âm lượng", "0000 006D 0022 0002 0157 00AC 0015 0016 0015 0016 0015 0041 0015 0016"),
    ])
    .await?;
    ir(app, h1, d_ngu1, &[("Quạt: bật/tắt", "0000 006D 000C 0000 0050 0018 0018 0050 0018 0050 0050 0018")]).await?;
    let pronto_tv = "0000 006D 0022 0002 0157 00AC 0015 0016 0015 0041 0015 0016 0015 0016";
    scene(app, h1, "Về nhà", "home", json!([
        {"device": d_full, "do": "ac", "args": {"code": "on"}},
        {"device": d_full, "do": "ac", "args": {"code": "temp_25"}},
        {"device": d_full, "do": "ir_send", "args": {"pronto": pronto_tv}},
    ]))
    .await?;
    scene(app, h1, "Đi ngủ", "moon", json!([
        {"device": d_ngu1, "do": "ac", "args": {"code": "temp_27"}},
        {"device": d_full, "do": "ac", "args": {"code": "off"}},
    ]))
    .await?;
    scene(app, h1, "Ra khỏi nhà", "door", json!([
        {"device": d_full, "do": "ac", "args": {"code": "off"}},
        {"device": d_bep, "do": "ac", "args": {"code": "off"}},
        {"device": d_ngu1, "do": "ac", "args": {"code": "off"}},
    ]))
    .await?;

    let users = json!([
        {"email": "chu@inix.test", "phone": "+84900000001", "name": "Anh Bình", "role": "owner (2 nhà)"},
        {"email": "admin@inix.test", "name": "Chị Lan", "role": "admin"},
        {"email": "thanhvien@inix.test", "name": "Em Minh", "role": "member (2 nhà)"},
        {"email": "khach@inix.test", "name": "Khách", "role": "guest, hết hạn sau 30 ngày"},
        {"email": "tho@inix.test", "name": "Thợ lắp đặt", "role": "installer, hết hạn sau 30 ngày"},
        {"email": "khac@inix.test", "name": "Người nhà khác", "role": "owner nhà khác (thử cách ly)"},
    ]);
    Ok(json!({
        "password": PASSWORD,
        "users": users,
        "homes": [{"id": h1, "name": "Nhà phố Quận 7"}, {"id": h2, "name": "Căn hộ Thảo Điền"}, {"id": h3, "name": "Nhà khác (thử cách ly)"}],
        "devices": devices,
        "unclaimed": unclaimed,
    }))
}
