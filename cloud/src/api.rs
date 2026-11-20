//! HTTP API cho app. Mọi route có `{home}` khai báo trong `HOME_ROUTES` kèm vai trò được phép;
//! router chỉ dựng từ bảng này, và test quét cách ly sinh ca kiểm thử từ chính bảng này.

use std::collections::HashMap;
use std::convert::Infallible;

use axum::extract::{Path, Query, Request, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::middleware::{Next, from_fn_with_state};
use axum::response::sse::{Event, KeepAlive, Sse};
use axum::response::{IntoResponse, Response};
use axum::routing::{MethodRouter, delete, get, patch, post};
use axum::{Extension, Json, Router};
use serde_json::{Value, json};
use tokio_stream::StreamExt;

use crate::devlink::push_key;
use crate::{App, hex, now, random_code, same, sha256};

pub struct Route {
    pub method: &'static str,
    pub path: &'static str,
    pub roles: &'static [&'static str],
}

const ALL: &[&str] = &["owner", "admin", "member", "guest", "installer"];
const MANAGE: &[&str] = &["owner", "admin", "installer"];
const HISTORY: &[&str] = &["owner", "admin", "member"];
const PEOPLE: &[&str] = &["owner", "admin"];

pub const HOME_ROUTES: &[Route] = &[
    Route { method: "GET", path: "/v1/homes/{home}", roles: ALL },
    Route { method: "GET", path: "/v1/homes/{home}/state", roles: ALL },
    Route { method: "GET", path: "/v1/homes/{home}/events", roles: ALL },
    Route { method: "GET", path: "/v1/homes/{home}/history", roles: HISTORY },
    Route { method: "POST", path: "/v1/homes/{home}/members", roles: PEOPLE },
    Route { method: "DELETE", path: "/v1/homes/{home}/members/{user}", roles: PEOPLE },
    Route { method: "POST", path: "/v1/homes/{home}/rooms", roles: MANAGE },
    Route { method: "PATCH", path: "/v1/homes/{home}/rooms/{room}", roles: MANAGE },
    Route { method: "DELETE", path: "/v1/homes/{home}/rooms/{room}", roles: MANAGE },
    Route { method: "POST", path: "/v1/homes/{home}/devices/claim", roles: MANAGE },
    Route { method: "PATCH", path: "/v1/homes/{home}/devices/{device}", roles: MANAGE },
    Route { method: "DELETE", path: "/v1/homes/{home}/devices/{device}", roles: PEOPLE },
    Route { method: "GET", path: "/v1/homes/{home}/devices/{device}/local-key", roles: ALL },
    Route { method: "GET", path: "/v1/homes/{home}/devices/{device}/ir-codes", roles: ALL },
    Route { method: "POST", path: "/v1/homes/{home}/devices/{device}/ir-codes", roles: MANAGE },
    Route { method: "DELETE", path: "/v1/homes/{home}/devices/{device}/ir-codes/{code}", roles: MANAGE },
    Route { method: "POST", path: "/v1/homes/{home}/devices/{device}/commands", roles: ALL },
    Route { method: "GET", path: "/v1/homes/{home}/commands/{cmd}", roles: ALL },
    Route { method: "GET", path: "/v1/homes/{home}/scenes", roles: ALL },
    Route { method: "POST", path: "/v1/homes/{home}/scenes", roles: MANAGE },
    Route { method: "PATCH", path: "/v1/homes/{home}/scenes/{scene}", roles: MANAGE },
    Route { method: "DELETE", path: "/v1/homes/{home}/scenes/{scene}", roles: MANAGE },
    Route { method: "POST", path: "/v1/homes/{home}/scenes/{scene}/run", roles: ALL },
];

fn home_handler(r: &Route) -> MethodRouter<App> {
    match (r.method, r.path) {
        ("GET", "/v1/homes/{home}") => get(home_detail),
        ("GET", "/v1/homes/{home}/state") => get(home_state),
        ("GET", "/v1/homes/{home}/events") => get(home_events),
        ("GET", "/v1/homes/{home}/history") => get(home_history),
        ("POST", "/v1/homes/{home}/members") => post(member_add),
        ("DELETE", "/v1/homes/{home}/members/{user}") => delete(member_remove),
        ("POST", "/v1/homes/{home}/rooms") => post(room_add),
        ("PATCH", "/v1/homes/{home}/rooms/{room}") => patch(room_edit),
        ("DELETE", "/v1/homes/{home}/rooms/{room}") => delete(room_remove),
        ("POST", "/v1/homes/{home}/devices/claim") => post(device_claim),
        ("PATCH", "/v1/homes/{home}/devices/{device}") => patch(device_edit),
        ("DELETE", "/v1/homes/{home}/devices/{device}") => delete(device_release),
        ("GET", "/v1/homes/{home}/devices/{device}/local-key") => get(device_local_key),
        ("GET", "/v1/homes/{home}/devices/{device}/ir-codes") => get(ir_list),
        ("POST", "/v1/homes/{home}/devices/{device}/ir-codes") => post(ir_add),
        ("DELETE", "/v1/homes/{home}/devices/{device}/ir-codes/{code}") => delete(ir_remove),
        ("POST", "/v1/homes/{home}/devices/{device}/commands") => post(command_send),
        ("GET", "/v1/homes/{home}/commands/{cmd}") => get(command_get),
        ("GET", "/v1/homes/{home}/scenes") => get(scene_list),
        ("POST", "/v1/homes/{home}/scenes") => post(scene_add),
        ("PATCH", "/v1/homes/{home}/scenes/{scene}") => patch(scene_edit),
        ("DELETE", "/v1/homes/{home}/scenes/{scene}") => delete(scene_remove),
        ("POST", "/v1/homes/{home}/scenes/{scene}/run") => post(scene_run),
        _ => unreachable!("route {} {} chưa có handler", r.method, r.path),
    }
}

pub fn router(app: App) -> Router {
    let mut r = Router::new()
        .route("/v1/auth/register", post(register))
        .route("/v1/auth/login", post(login))
        .route("/v1/auth/logout", post(logout))
        .route("/v1/me", get(me))
        .route("/v1/homes", get(homes_list).post(home_create))
        .route("/v1/admin/devices", post(admin_device_add))
        .route("/v1/admin/devices/{device}/block", post(admin_device_block))
        .route("/v1/admin/users", post(admin_user_add))
        .merge(crate::auth::routes());
    for route in HOME_ROUTES {
        let guard = from_fn_with_state((app.clone(), route.roles), home_guard);
        r = r.route(route.path, home_handler(route).route_layer(guard));
    }
    r.with_state(app)
}

// ---------- lỗi ----------

pub struct E(StatusCode, String);

impl E {
    pub(crate) fn new(code: StatusCode, msg: &str) -> E {
        E(code, msg.to_string())
    }
}

impl IntoResponse for E {
    fn into_response(self) -> Response {
        (self.0, Json(json!({"error": self.1}))).into_response()
    }
}

impl From<sqlx::Error> for E {
    fn from(e: sqlx::Error) -> E {
        eprintln!("db: {e}");
        E::new(StatusCode::INTERNAL_SERVER_ERROR, "lỗi máy chủ")
    }
}

pub(crate) type R = Result<Response, E>;

pub(crate) fn ok(v: Value) -> R {
    Ok(Json(v).into_response())
}

pub(crate) fn bad(msg: &str) -> E {
    E::new(StatusCode::BAD_REQUEST, msg)
}

// ---------- đăng nhập ----------

const COOKIE: &str = "inix";
const SESSION_DAYS: i64 = 30;

fn token_from(h: &HeaderMap) -> Option<String> {
    if let Some(t) = h.get(header::AUTHORIZATION).and_then(|v| v.to_str().ok()).and_then(|v| v.strip_prefix("Bearer ")) {
        return Some(t.to_string());
    }
    h.get(header::COOKIE)?
        .to_str()
        .ok()?
        .split(';')
        .find_map(|c| c.trim().strip_prefix("inix="))
        .map(str::to_string)
}

pub(crate) async fn user_from(app: &App, h: &HeaderMap) -> Result<i64, E> {
    let unauth = || E::new(StatusCode::UNAUTHORIZED, "chưa đăng nhập");
    let token = token_from(h).ok_or_else(unauth)?;
    let user: Option<i64> =
        sqlx::query_scalar("SELECT user_id FROM sessions WHERE token_hash = $1 AND expires_at > now()")
            .bind(sha256(token.as_bytes()))
            .fetch_optional(&app.db)
            .await?;
    user.ok_or_else(unauth)
}

#[derive(Clone)]
pub struct Ctx {
    pub user: i64,
    pub home: i64,
    pub role: String,
    token_hash: Vec<u8>,
}

/// Chặn mọi route `/v1/homes/{home}/…`: phải đăng nhập, là thành viên còn hạn, và có vai trò trong danh sách.
/// Không phải thành viên thì trả 404 để không lộ nhà có tồn tại hay không.
async fn home_guard(
    State((app, roles)): State<(App, &'static [&'static str])>,
    mut req: Request,
    next: Next,
) -> Response {
    let user = match user_from(&app, req.headers()).await {
        Ok(u) => u,
        Err(e) => return e.into_response(),
    };
    let token_hash = sha256(token_from(req.headers()).unwrap_or_default().as_bytes());
    let not_found = || E::new(StatusCode::NOT_FOUND, "không có nhà này").into_response();
    let Some(home) = req.uri().path().split('/').nth(3).and_then(|s| s.parse::<i64>().ok()) else {
        return not_found();
    };
    let role: Result<Option<String>, _> = sqlx::query_scalar(
        "SELECT role FROM memberships WHERE home_id = $1 AND user_id = $2 AND (expires_at IS NULL OR expires_at > now())",
    )
    .bind(home)
    .bind(user)
    .fetch_optional(&app.db)
    .await;
    match role {
        Err(e) => E::from(e).into_response(),
        Ok(None) => not_found(),
        Ok(Some(r)) if !roles.contains(&r.as_str()) => {
            E::new(StatusCode::FORBIDDEN, "vai trò của bạn không làm được việc này").into_response()
        }
        Ok(Some(role)) => {
            req.extensions_mut().insert(Ctx { user, home, role, token_hash });
            next.run(req).await
        }
    }
}

async fn hash_password(p: String) -> Result<String, E> {
    use argon2::password_hash::PasswordHasher;
    tokio::task::spawn_blocking(move || argon2::Argon2::default().hash_password(p.as_bytes()).map(|h| h.to_string()))
        .await
        .ok()
        .and_then(Result::ok)
        .ok_or_else(|| E::new(StatusCode::INTERNAL_SERVER_ERROR, "lỗi máy chủ"))
}

async fn verify_password(p: String, stored: String) -> bool {
    use argon2::password_hash::{PasswordVerifier, phc::PasswordHash};
    tokio::task::spawn_blocking(move || {
        PasswordHash::new(&stored).is_ok_and(|h| argon2::Argon2::default().verify_password(p.as_bytes(), &h).is_ok())
    })
    .await
    .unwrap_or(false)
}

pub(crate) fn email_of(v: &Value) -> Result<String, E> {
    let e = v["email"].as_str().unwrap_or_default().trim().to_lowercase();
    if e.len() < 3 || !e.contains('@') {
        return Err(bad("email không hợp lệ"));
    }
    Ok(e)
}

async fn register(State(app): State<App>, Json(b): Json<Value>) -> R {
    let email = email_of(&b)?;
    let pass = b["password"].as_str().unwrap_or_default().to_string();
    if pass.chars().count() < 8 {
        return Err(bad("mật khẩu cần ít nhất 8 ký tự"));
    }
    let name = b["name"].as_str().unwrap_or_default();
    let hash = hash_password(pass).await?;
    let id: Option<i64> =
        sqlx::query_scalar("INSERT INTO users (email, name, pass) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING id")
            .bind(&email)
            .bind(name)
            .bind(hash)
            .fetch_optional(&app.db)
            .await?;
    let id = id.ok_or_else(|| E::new(StatusCode::CONFLICT, "email đã có tài khoản"))?;
    Ok((StatusCode::CREATED, Json(json!({"id": id, "email": email}))).into_response())
}

async fn login(State(app): State<App>, Json(b): Json<Value>) -> R {
    let email = email_of(&b)?;
    let pass = b["password"].as_str().unwrap_or_default().to_string();
    let row: Option<(i64, Option<String>)> = sqlx::query_as("SELECT id, pass FROM users WHERE email = $1")
        .bind(&email)
        .fetch_optional(&app.db)
        .await?;
    let wrong = || E::new(StatusCode::UNAUTHORIZED, "sai email hoặc mật khẩu");
    let (user, stored) = row.ok_or_else(wrong)?;
    // Tài khoản tạo bằng số điện thoại, Google… không có mật khẩu.
    if !verify_password(pass, stored.ok_or_else(wrong)?).await {
        return Err(wrong());
    }
    start_session(&app, user).await
}

/// Mở phiên đăng nhập: token ngẫu nhiên (chỉ lưu bản băm), trả trong JSON và cookie HttpOnly.
pub(crate) async fn start_session(app: &App, user: i64) -> R {
    let token = hex(&rand::random::<[u8; 32]>());
    sqlx::query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3))")
        .bind(sha256(token.as_bytes()))
        .bind(user)
        .bind(SESSION_DAYS as i32)
        .execute(&app.db)
        .await?;
    let cookie = format!("{COOKIE}={token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age={}", SESSION_DAYS * 86400);
    let mut res = Json(json!({"token": token, "user": user})).into_response();
    res.headers_mut().insert(header::SET_COOKIE, HeaderValue::from_str(&cookie).unwrap());
    Ok(res)
}

async fn logout(State(app): State<App>, h: HeaderMap) -> R {
    if let Some(t) = token_from(&h) {
        sqlx::query("DELETE FROM sessions WHERE token_hash = $1").bind(sha256(t.as_bytes())).execute(&app.db).await?;
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

async fn me(State(app): State<App>, h: HeaderMap) -> R {
    let user = user_from(&app, &h).await?;
    let (email, phone, name): (Option<String>, Option<String>, String) =
        sqlx::query_as("SELECT email, phone, name FROM users WHERE id = $1").bind(user).fetch_one(&app.db).await?;
    ok(json!({"id": user, "email": email, "phone": phone, "name": name}))
}

// ---------- nhà ----------

async fn homes_list(State(app): State<App>, h: HeaderMap) -> R {
    let user = user_from(&app, &h).await?;
    let rows: Vec<(i64, String, String)> = sqlx::query_as(
        "SELECT h.id, h.name, m.role FROM homes h JOIN memberships m ON m.home_id = h.id
         WHERE m.user_id = $1 AND (m.expires_at IS NULL OR m.expires_at > now()) ORDER BY h.id",
    )
    .bind(user)
    .fetch_all(&app.db)
    .await?;
    let homes: Vec<Value> = rows.into_iter().map(|(id, name, role)| json!({"id": id, "name": name, "role": role})).collect();
    ok(json!({"homes": homes}))
}

async fn home_create(State(app): State<App>, h: HeaderMap, Json(b): Json<Value>) -> R {
    let user = user_from(&app, &h).await?;
    let name = b["name"].as_str().unwrap_or_default().trim();
    if name.is_empty() {
        return Err(bad("cần tên nhà"));
    }
    let mut tx = app.db.begin().await?;
    let id: i64 = sqlx::query_scalar("INSERT INTO homes (name) VALUES ($1) RETURNING id").bind(name).fetch_one(&mut *tx).await?;
    sqlx::query("INSERT INTO memberships (home_id, user_id, role) VALUES ($1, $2, 'owner')")
        .bind(id)
        .bind(user)
        .execute(&mut *tx)
        .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(json!({"id": id, "name": name}))).into_response())
}

async fn home_detail(State(app): State<App>, Extension(c): Extension<Ctx>) -> R {
    let (name, tz): (String, String) =
        sqlx::query_as("SELECT name, tz FROM homes WHERE id = $1").bind(c.home).fetch_one(&app.db).await?;
    let rooms: Vec<(i64, String, i32)> =
        sqlx::query_as("SELECT id, name, floor FROM rooms WHERE home_id = $1 ORDER BY floor, id").bind(c.home).fetch_all(&app.db).await?;
    let rooms: Vec<Value> = rooms.into_iter().map(|(id, name, floor)| json!({"id": id, "name": name, "floor": floor})).collect();
    let mut out = json!({"id": c.home, "name": name, "tz": tz, "role": c.role, "rooms": rooms});
    if PEOPLE.contains(&c.role.as_str()) {
        let members: Vec<(i64, Option<String>, String, String, Option<i64>)> = sqlx::query_as(
            "SELECT u.id, u.email, u.name, m.role, extract(epoch FROM m.expires_at)::bigint
             FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.home_id = $1 ORDER BY u.id",
        )
        .bind(c.home)
        .fetch_all(&app.db)
        .await?;
        out["members"] = members
            .into_iter()
            .map(|(id, email, name, role, exp)| json!({"id": id, "email": email, "name": name, "role": role, "expires": exp}))
            .collect();
    }
    ok(out)
}

async fn home_state(State(app): State<App>, Extension(c): Extension<Ctx>) -> R {
    let rows: Vec<(String, String, Option<i64>, String, bool, String, Value, Option<i64>)> = sqlx::query_as(
        "SELECT id, model, room_id, name, online, fw, reported, extract(epoch FROM last_seen)::bigint
         FROM devices WHERE home_id = $1 ORDER BY id",
    )
    .bind(c.home)
    .fetch_all(&app.db)
    .await?;
    let devices: Vec<Value> = rows
        .into_iter()
        .map(|(id, model, room, name, online, fw, reported, seen)| {
            let ble = ble_name(&id);
            json!({"id": id, "model": model, "room_id": room, "name": name, "ble_name": ble,
                   "online": online, "fw": fw, "reported": reported, "last_seen": seen})
        })
        .collect();
    ok(json!({"devices": devices}))
}

/// Luồng sự kiện của nhà. Cứ `Config::recheck` lại kiểm phiên đăng nhập và tư cách thành viên;
/// bị gỡ, hết hạn hay đăng xuất thì luồng đóng.
async fn home_events(State(app): State<App>, Extension(c): Extension<Ctx>) -> impl IntoResponse {
    let mut events = app.subscribe(c.home);
    let (tx, rx) = tokio::sync::mpsc::channel::<String>(64);
    tokio::spawn(async move {
        let mut tick = tokio::time::interval(app.cfg.recheck);
        tick.tick().await;
        loop {
            tokio::select! {
                m = events.recv() => match m {
                    Ok(m) => if tx.send(m).await.is_err() { break },
                    Err(tokio::sync::broadcast::error::RecvError::Lagged(_)) => {}
                    Err(_) => break,
                },
                _ = tick.tick() => {
                    let still: bool = sqlx::query_scalar(
                        "SELECT EXISTS (SELECT 1 FROM sessions s JOIN memberships m ON m.user_id = s.user_id
                         WHERE s.token_hash = $1 AND s.expires_at > now() AND m.home_id = $2
                           AND (m.expires_at IS NULL OR m.expires_at > now()))",
                    )
                    .bind(&c.token_hash)
                    .bind(c.home)
                    .fetch_one(&app.db)
                    .await
                    .unwrap_or(false);
                    if !still { break }
                }
            }
        }
    });
    let stream = tokio_stream::wrappers::ReceiverStream::new(rx).map(|s| Ok::<_, Infallible>(Event::default().data(s)));
    Sse::new(stream).keep_alive(KeepAlive::default())
}

async fn home_history(State(app): State<App>, Extension(c): Extension<Ctx>, Query(q): Query<HashMap<String, String>>) -> R {
    let device = q.get("device").ok_or_else(|| bad("cần device"))?;
    let key = q.get("key").ok_or_else(|| bad("cần key"))?;
    let hours: i64 = q.get("hours").and_then(|h| h.parse().ok()).unwrap_or(24).clamp(1, 24 * 90);
    let bucket = (hours * 3600 / 500).max(60); // tối đa ~500 điểm
    let rows: Vec<(i64, f64)> = sqlx::query_as(
        "SELECT ts / $5 * $5, avg(v) FROM samples
         WHERE home_id = $1 AND device_id = $2 AND key = $3 AND ts >= $4 GROUP BY 1 ORDER BY 1",
    )
    .bind(c.home)
    .bind(device)
    .bind(key)
    .bind(now() - hours * 3600)
    .bind(bucket)
    .fetch_all(&app.db)
    .await?;
    let points: Vec<Value> = rows.into_iter().map(|(t, v)| json!([t, v])).collect();
    ok(json!({"device": device, "key": key, "bucket": bucket, "points": points}))
}

// ---------- thành viên, phòng ----------

async fn member_add(State(app): State<App>, Extension(c): Extension<Ctx>, Json(b): Json<Value>) -> R {
    let role = b["role"].as_str().unwrap_or_default();
    if !["admin", "member", "guest", "installer"].contains(&role) {
        return Err(bad("vai trò phải là admin, member, guest hoặc installer"));
    }
    if c.role == "admin" && role == "admin" {
        return Err(E::new(StatusCode::FORBIDDEN, "chỉ chủ nhà thêm được admin"));
    }
    let days = b["days"].as_i64();
    if matches!(role, "guest" | "installer") && !days.is_some_and(|d| (1..=365).contains(&d)) {
        return Err(bad("khách và thợ lắp cần số ngày (1–365)"));
    }
    // Mời bằng email hoặc số điện thoại của tài khoản đã có.
    let user: Option<i64> = if b.get("phone").is_some() {
        let phone = crate::auth::phone_of(&b)?;
        sqlx::query_scalar("SELECT id FROM users WHERE phone = $1").bind(phone).fetch_optional(&app.db).await?
    } else {
        sqlx::query_scalar("SELECT id FROM users WHERE email = $1").bind(email_of(&b)?).fetch_optional(&app.db).await?
    };
    let user = user.ok_or_else(|| E::new(StatusCode::NOT_FOUND, "chưa có tài khoản với email hoặc số điện thoại này"))?;
    let added = sqlx::query(
        "INSERT INTO memberships (home_id, user_id, role, expires_at)
         VALUES ($1, $2, $3, CASE WHEN $4::bigint IS NULL THEN NULL ELSE now() + make_interval(days => $4::int) END)
         ON CONFLICT DO NOTHING",
    )
    .bind(c.home)
    .bind(user)
    .bind(role)
    .bind(days)
    .execute(&app.db)
    .await?;
    if added.rows_affected() == 0 {
        return Err(E::new(StatusCode::CONFLICT, "người này đã là thành viên"));
    }
    Ok((StatusCode::CREATED, Json(json!({"user": user, "role": role}))).into_response())
}

async fn member_remove(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let target: i64 = p["user"].parse().map_err(|_| bad("user sai"))?;
    let role: Option<String> = sqlx::query_scalar("SELECT role FROM memberships WHERE home_id = $1 AND user_id = $2")
        .bind(c.home)
        .bind(target)
        .fetch_optional(&app.db)
        .await?;
    match role.as_deref() {
        None => return Err(E::new(StatusCode::NOT_FOUND, "không có thành viên này")),
        Some("owner") => return Err(E::new(StatusCode::CONFLICT, "không gỡ được chủ nhà")),
        Some("admin") if c.role == "admin" => return Err(E::new(StatusCode::FORBIDDEN, "chỉ chủ nhà gỡ được admin")),
        _ => {}
    }
    sqlx::query("DELETE FROM memberships WHERE home_id = $1 AND user_id = $2").bind(c.home).bind(target).execute(&app.db).await?;
    rotate_home_keys(&app, c.home).await?;
    Ok(StatusCode::NO_CONTENT.into_response())
}

async fn room_add(State(app): State<App>, Extension(c): Extension<Ctx>, Json(b): Json<Value>) -> R {
    let name = b["name"].as_str().unwrap_or_default().trim();
    if name.is_empty() {
        return Err(bad("cần tên phòng"));
    }
    let floor = b["floor"].as_i64().unwrap_or(1) as i32;
    let id: i64 = sqlx::query_scalar("INSERT INTO rooms (home_id, name, floor) VALUES ($1, $2, $3) RETURNING id")
        .bind(c.home)
        .bind(name)
        .bind(floor)
        .fetch_one(&app.db)
        .await?;
    Ok((StatusCode::CREATED, Json(json!({"id": id, "name": name, "floor": floor}))).into_response())
}

async fn room_edit(
    State(app): State<App>,
    Extension(c): Extension<Ctx>,
    Path(p): Path<HashMap<String, String>>,
    Json(b): Json<Value>,
) -> R {
    let room = room_of(&app, c.home, p["room"].parse().ok()).await.map_err(|_| E::new(StatusCode::NOT_FOUND, "không có phòng này"))?;
    let room = room.ok_or_else(|| E::new(StatusCode::NOT_FOUND, "không có phòng này"))?;
    if let Some(name) = b["name"].as_str() {
        let name = name.trim();
        if name.is_empty() {
            return Err(bad("cần tên phòng"));
        }
        sqlx::query("UPDATE rooms SET name = $2 WHERE id = $1").bind(room).bind(name).execute(&app.db).await?;
    }
    if let Some(floor) = b["floor"].as_i64() {
        sqlx::query("UPDATE rooms SET floor = $2 WHERE id = $1").bind(room).bind(floor as i32).execute(&app.db).await?;
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

/// Xoá phòng; bo trong phòng về "chưa xếp phòng" (khoá ngoại ON DELETE SET NULL).
async fn room_remove(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let room: i64 = p["room"].parse().map_err(|_| E::new(StatusCode::NOT_FOUND, "không có phòng này"))?;
    let gone = sqlx::query("DELETE FROM rooms WHERE id = $1 AND home_id = $2").bind(room).bind(c.home).execute(&app.db).await?;
    if gone.rows_affected() == 0 {
        return Err(E::new(StatusCode::NOT_FOUND, "không có phòng này"));
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

/// room_id phải thuộc đúng nhà.
async fn room_of(app: &App, home: i64, room: Option<i64>) -> Result<Option<i64>, E> {
    let Some(room) = room else { return Ok(None) };
    let found: Option<i64> =
        sqlx::query_scalar("SELECT id FROM rooms WHERE id = $1 AND home_id = $2").bind(room).bind(home).fetch_optional(&app.db).await?;
    found.map(Some).ok_or_else(|| bad("phòng không thuộc nhà này"))
}

// ---------- thiết bị ----------

async fn device_claim(State(app): State<App>, Extension(c): Extension<Ctx>, Json(b): Json<Value>) -> R {
    let id = b["device_id"].as_str().unwrap_or_default().trim().to_lowercase();
    let code = b["claim_code"].as_str().unwrap_or_default().trim().to_lowercase();
    let room = room_of(&app, c.home, b["room_id"].as_i64()).await?;
    let name = b["name"].as_str().unwrap_or_default();
    let mut tx = app.db.begin().await?;
    let row: Option<(Option<Vec<u8>>, Option<i64>)> =
        sqlx::query_as("SELECT claim_hash, home_id FROM devices WHERE id = $1 FOR UPDATE").bind(&id).fetch_optional(&mut *tx).await?;
    let wrong = || E::new(StatusCode::FORBIDDEN, "mã thiết bị hoặc mã nhận không đúng");
    let (hash, owner) = row.ok_or_else(wrong)?;
    if owner.is_some() {
        return Err(E::new(StatusCode::CONFLICT, "thiết bị đã thuộc một nhà; chủ cũ phải gỡ trước"));
    }
    if !hash.is_some_and(|h| same(&h, &sha256(code.as_bytes()))) {
        return Err(wrong());
    }
    sqlx::query(
        "UPDATE devices SET home_id = $2, room_id = $3, name = $4, claim_hash = NULL, reported = '{}',
         local_key = $5, key_ver = key_ver + 1 WHERE id = $1",
    )
    .bind(&id)
    .bind(c.home)
    .bind(room)
    .bind(name)
    .bind(rand::random::<[u8; 32]>().to_vec())
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    push_key(&app, &id).await; // bo đang nối máy chủ thì nhận khoá Bluetooth ngay
    Ok((StatusCode::CREATED, Json(json!({"id": id}))).into_response())
}

async fn device_in_home(app: &App, home: i64, device: &str) -> Result<(), E> {
    let found: Option<String> = sqlx::query_scalar("SELECT id FROM devices WHERE id = $1 AND home_id = $2")
        .bind(device)
        .bind(home)
        .fetch_optional(&app.db)
        .await?;
    found.map(|_| ()).ok_or_else(|| E::new(StatusCode::NOT_FOUND, "nhà không có thiết bị này"))
}

/// Khoá Bluetooth để app điều khiển bo khi bo mất internet (PROTOCOL.md mục 5). App giữ trong Keychain/Keystore.
async fn device_local_key(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let device = &p["device"];
    let row: Option<(Option<Vec<u8>>, i32)> =
        sqlx::query_as("SELECT local_key, key_ver FROM devices WHERE id = $1 AND home_id = $2")
            .bind(device)
            .bind(c.home)
            .fetch_optional(&app.db)
            .await?;
    let (Some(key), ver) = row.ok_or_else(|| E::new(StatusCode::NOT_FOUND, "nhà không có thiết bị này"))? else {
        return Err(E::new(StatusCode::NOT_FOUND, "thiết bị chưa có khoá"));
    };
    ok(json!({"device": device, "ver": ver, "key": hex(&key), "ble_name": ble_name(device)}))
}

/// Tên quảng bá Bluetooth của bo: "iNIX-" + 4 ký tự cuối của mã thiết bị.
pub fn ble_name(device: &str) -> String {
    format!("iNIX-{}", &device[device.len().saturating_sub(4)..])
}

/// Đổi khoá Bluetooth của mọi bo trong nhà (gỡ thành viên, thành viên hết hạn): khoá cũ trong app của người
/// bị gỡ hết dùng được khi bo nhận khoá mới (ngay nếu bo đang nối, hoặc lúc bo nối lại).
pub async fn rotate_home_keys(app: &App, home: i64) -> Result<(), sqlx::Error> {
    let devices: Vec<String> = sqlx::query_scalar("SELECT id FROM devices WHERE home_id = $1").bind(home).fetch_all(&app.db).await?;
    for d in &devices {
        sqlx::query("UPDATE devices SET local_key = $2, key_ver = key_ver + 1 WHERE id = $1")
            .bind(d)
            .bind(rand::random::<[u8; 32]>().to_vec())
            .execute(&app.db)
            .await?;
        push_key(app, d).await;
    }
    Ok(())
}

async fn device_edit(
    State(app): State<App>,
    Extension(c): Extension<Ctx>,
    Path(p): Path<HashMap<String, String>>,
    Json(b): Json<Value>,
) -> R {
    let device = &p["device"];
    device_in_home(&app, c.home, device).await?;
    if let Some(name) = b["name"].as_str() {
        sqlx::query("UPDATE devices SET name = $2 WHERE id = $1").bind(device).bind(name).execute(&app.db).await?;
    }
    // Có khoá room_id: số = chuyển phòng, null = về "chưa xếp phòng". Không có khoá: giữ nguyên.
    if let Some(r) = b.get("room_id") {
        if !r.is_null() && r.as_i64().is_none() {
            return Err(bad("room_id phải là số hoặc null"));
        }
        let room = room_of(&app, c.home, r.as_i64()).await?;
        sqlx::query("UPDATE devices SET room_id = $2 WHERE id = $1").bind(device).bind(room).execute(&app.db).await?;
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

/// Gỡ thiết bị khỏi nhà. Trả mã nhận mới (chỉ hiện một lần) để giao cho người dùng sau.
async fn device_release(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let device = &p["device"];
    device_in_home(&app, c.home, device).await?;
    let code = random_code(10);
    sqlx::query(
        "UPDATE devices SET home_id = NULL, room_id = NULL, name = '', reported = '{}', online = false,
         local_key = NULL, key_ver = key_ver + 1, claim_hash = $2 WHERE id = $1",
    )
    .bind(device)
    .bind(sha256(code.as_bytes()))
    .execute(&app.db)
    .await?;
    sqlx::query("DELETE FROM ir_codes WHERE home_id = $1 AND device_id = $2").bind(c.home).bind(device).execute(&app.db).await?;
    app.kick(device);
    ok(json!({"id": device, "claim_code": code}))
}

async fn command_send(
    State(app): State<App>,
    Extension(c): Extension<Ctx>,
    Path(p): Path<HashMap<String, String>>,
    Json(b): Json<Value>,
) -> R {
    let device = &p["device"];
    device_in_home(&app, c.home, device).await?;
    let id = send_command(&app, &c, device, b["do"].as_str().unwrap_or_default(), b.get("args").cloned()).await?;
    Ok((StatusCode::ACCEPTED, Json(json!({"id": id}))).into_response())
}

/// Ghi lệnh và gửi xuống bo (bo phải thuộc nhà, đã kiểm ở người gọi). Trả id lệnh; 409 khi bo mất kết nối.
async fn send_command(app: &App, c: &Ctx, device: &str, action: &str, args: Option<Value>) -> Result<i64, E> {
    if action.is_empty() {
        return Err(bad("cần do"));
    }
    let offline = || E::new(StatusCode::CONFLICT, "thiết bị đang mất kết nối; ở gần thì điều khiển qua Bluetooth");
    if !app.connected(device) {
        return Err(offline());
    }
    let body = json!({"do": action, "args": args.unwrap_or(json!({}))});
    let id: i64 = sqlx::query_scalar("INSERT INTO commands (home_id, device_id, user_id, body) VALUES ($1, $2, $3, $4) RETURNING id")
        .bind(c.home)
        .bind(device)
        .bind(c.user)
        .bind(&body)
        .fetch_one(&app.db)
        .await?;
    let msg = json!({"id": id, "do": body["do"], "args": body["args"], "exp": now() + 30});
    if !app.send(device, &format!("v1/d/{device}/cmd"), msg.to_string().into_bytes()) {
        return Err(offline());
    }
    Ok(id)
}

async fn command_get(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let id: i64 = p["cmd"].parse().map_err(|_| bad("cmd sai"))?;
    let row: Option<(String, Value, Option<bool>, Option<String>, Option<i64>)> = sqlx::query_as(
        "SELECT device_id, body, ok, err, extract(epoch FROM acked_at)::bigint FROM commands WHERE id = $1 AND home_id = $2",
    )
    .bind(id)
    .bind(c.home)
    .fetch_optional(&app.db)
    .await?;
    let (device, body, okv, err, acked) = row.ok_or_else(|| E::new(StatusCode::NOT_FOUND, "không có lệnh này"))?;
    ok(json!({"id": id, "device": device, "do": body["do"], "args": body["args"], "ok": okv, "err": err, "acked": acked}))
}

// ---------- quản trị iNIX ----------

fn admin_ok(app: &App, h: &HeaderMap) -> Result<(), E> {
    let given = token_from(h).unwrap_or_default();
    if app.cfg.admin_token.len() < 32 || !same(given.as_bytes(), app.cfg.admin_token.as_bytes()) {
        return Err(E::new(StatusCode::UNAUTHORIZED, "cần token quản trị"));
    }
    Ok(())
}

/// Đăng ký một bo mới. `secret` và `setup_code` chỉ trả về một lần. `setup_code` in trên nhãn: cố định, dùng làm
/// Proof of Possession khi nạp Wi-Fi và làm mã nhận ở lần nhận đầu (PROTOCOL.md mục 2).
async fn admin_device_add(State(app): State<App>, h: HeaderMap, Json(b): Json<Value>) -> R {
    admin_ok(&app, &h)?;
    let model = b["model"].as_str().unwrap_or_default();
    if !["sensor", "full"].contains(&model) {
        return Err(bad("model phải là sensor hoặc full"));
    }
    let id = format!("ix{}", random_code(12));
    let secret = hex(&rand::random::<[u8; 32]>());
    let code = random_code(10);
    sqlx::query("INSERT INTO devices (id, model, secret_hash, claim_hash) VALUES ($1, $2, $3, $4)")
        .bind(&id)
        .bind(model)
        .bind(sha256(secret.as_bytes()))
        .bind(sha256(code.as_bytes()))
        .execute(&app.db)
        .await?;
    Ok((StatusCode::CREATED, Json(json!({"id": id, "model": model, "secret": secret, "setup_code": code}))).into_response())
}

async fn admin_device_block(State(app): State<App>, h: HeaderMap, Path(p): Path<HashMap<String, String>>, Json(b): Json<Value>) -> R {
    admin_ok(&app, &h)?;
    let device = &p["device"];
    let blocked = b["blocked"].as_bool().unwrap_or(true);
    let home: Option<Option<i64>> = sqlx::query_scalar("UPDATE devices SET blocked = $2, online = online AND NOT $2 WHERE id = $1 RETURNING home_id")
        .bind(device)
        .bind(blocked)
        .fetch_optional(&app.db)
        .await?;
    if home.is_none() {
        return Err(E::new(StatusCode::NOT_FOUND, "không có thiết bị này"));
    }
    if blocked {
        app.kick(device);
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

// ---------- mã hồng ngoại đã học ----------

async fn ir_list(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let device = &p["device"];
    device_in_home(&app, c.home, device).await?;
    let rows: Vec<(i64, String, String)> =
        sqlx::query_as("SELECT id, name, pronto FROM ir_codes WHERE home_id = $1 AND device_id = $2 ORDER BY name, id")
            .bind(c.home)
            .bind(device)
            .fetch_all(&app.db)
            .await?;
    let codes: Vec<Value> = rows.into_iter().map(|(id, name, pronto)| json!({"id": id, "name": name, "pronto": pronto})).collect();
    ok(json!({"codes": codes}))
}

/// Pronto hex: các nhóm 4 chữ số hex cách nhau dấu cách, bắt đầu bằng 0000 (mã học được, như node cũ).
fn pronto_ok(p: &str) -> bool {
    let groups: Vec<&str> = p.split_whitespace().collect();
    groups.len() >= 6
        && groups.len() <= 1024
        && groups[0] == "0000"
        && groups.iter().all(|g| g.len() == 4 && g.bytes().all(|b| b.is_ascii_hexdigit()))
}

async fn ir_add(
    State(app): State<App>,
    Extension(c): Extension<Ctx>,
    Path(p): Path<HashMap<String, String>>,
    Json(b): Json<Value>,
) -> R {
    let device = &p["device"];
    device_in_home(&app, c.home, device).await?;
    let name = b["name"].as_str().unwrap_or_default().trim();
    if name.is_empty() || name.chars().count() > 64 {
        return Err(bad("cần tên nút (tối đa 64 ký tự)"));
    }
    let pronto = b["pronto"].as_str().unwrap_or_default().split_whitespace().collect::<Vec<_>>().join(" ").to_uppercase();
    if !pronto_ok(&pronto) {
        return Err(bad("mã Pronto không hợp lệ"));
    }
    let id: i64 = sqlx::query_scalar("INSERT INTO ir_codes (home_id, device_id, name, pronto) VALUES ($1, $2, $3, $4) RETURNING id")
        .bind(c.home)
        .bind(device)
        .bind(name)
        .bind(&pronto)
        .fetch_one(&app.db)
        .await?;
    Ok((StatusCode::CREATED, Json(json!({"id": id}))).into_response())
}

async fn ir_remove(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let id: i64 = p["code"].parse().map_err(|_| bad("id mã sai"))?;
    let gone = sqlx::query("DELETE FROM ir_codes WHERE id = $1 AND home_id = $2 AND device_id = $3")
        .bind(id)
        .bind(c.home)
        .bind(&p["device"])
        .execute(&app.db)
        .await?;
    if gone.rows_affected() == 0 {
        return Err(E::new(StatusCode::NOT_FOUND, "không có mã này"));
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

// ---------- kịch bản ----------

/// Kiểm danh sách bước: tối đa 50 bước, mỗi bước có `device` thuộc nhà và `do`; `args` là object nếu có.
async fn scene_steps(app: &App, home: i64, v: &Value) -> Result<Value, E> {
    let steps = v.as_array().ok_or_else(|| bad("steps phải là danh sách"))?;
    if steps.is_empty() || steps.len() > 50 {
        return Err(bad("kịch bản cần 1–50 bước"));
    }
    let mut out = Vec::new();
    for st in steps {
        let device = st["device"].as_str().unwrap_or_default();
        let action = st["do"].as_str().unwrap_or_default();
        if action.is_empty() || !(st["args"].is_null() || st["args"].is_object()) {
            return Err(bad("mỗi bước cần do và args dạng object"));
        }
        device_in_home(app, home, device).await.map_err(|_| bad("bước có thiết bị không thuộc nhà này"))?;
        out.push(json!({"device": device, "do": action, "args": st.get("args").cloned().filter(|a| !a.is_null()).unwrap_or(json!({}))}));
    }
    Ok(Value::Array(out))
}

async fn scene_list(State(app): State<App>, Extension(c): Extension<Ctx>) -> R {
    let rows: Vec<(i64, String, String, Value)> =
        sqlx::query_as("SELECT id, name, icon, steps FROM scenes WHERE home_id = $1 ORDER BY id").bind(c.home).fetch_all(&app.db).await?;
    let scenes: Vec<Value> =
        rows.into_iter().map(|(id, name, icon, steps)| json!({"id": id, "name": name, "icon": icon, "steps": steps})).collect();
    ok(json!({"scenes": scenes}))
}

async fn scene_add(State(app): State<App>, Extension(c): Extension<Ctx>, Json(b): Json<Value>) -> R {
    let name = b["name"].as_str().unwrap_or_default().trim();
    if name.is_empty() || name.chars().count() > 64 {
        return Err(bad("cần tên kịch bản (tối đa 64 ký tự)"));
    }
    let steps = scene_steps(&app, c.home, &b["steps"]).await?;
    let id: i64 = sqlx::query_scalar("INSERT INTO scenes (home_id, name, icon, steps) VALUES ($1, $2, $3, $4) RETURNING id")
        .bind(c.home)
        .bind(name)
        .bind(b["icon"].as_str().unwrap_or_default())
        .bind(&steps)
        .fetch_one(&app.db)
        .await?;
    Ok((StatusCode::CREATED, Json(json!({"id": id}))).into_response())
}

async fn scene_id(app: &App, home: i64, p: &HashMap<String, String>) -> Result<i64, E> {
    let id: i64 = p["scene"].parse().map_err(|_| bad("id kịch bản sai"))?;
    let found: Option<i64> =
        sqlx::query_scalar("SELECT id FROM scenes WHERE id = $1 AND home_id = $2").bind(id).bind(home).fetch_optional(&app.db).await?;
    found.ok_or_else(|| E::new(StatusCode::NOT_FOUND, "không có kịch bản này"))
}

async fn scene_edit(
    State(app): State<App>,
    Extension(c): Extension<Ctx>,
    Path(p): Path<HashMap<String, String>>,
    Json(b): Json<Value>,
) -> R {
    let id = scene_id(&app, c.home, &p).await?;
    if let Some(name) = b["name"].as_str() {
        let name = name.trim();
        if name.is_empty() || name.chars().count() > 64 {
            return Err(bad("cần tên kịch bản (tối đa 64 ký tự)"));
        }
        sqlx::query("UPDATE scenes SET name = $2 WHERE id = $1").bind(id).bind(name).execute(&app.db).await?;
    }
    if let Some(icon) = b["icon"].as_str() {
        sqlx::query("UPDATE scenes SET icon = $2 WHERE id = $1").bind(id).bind(icon).execute(&app.db).await?;
    }
    if !b["steps"].is_null() {
        let steps = scene_steps(&app, c.home, &b["steps"]).await?;
        sqlx::query("UPDATE scenes SET steps = $2 WHERE id = $1").bind(id).bind(&steps).execute(&app.db).await?;
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

async fn scene_remove(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let id = scene_id(&app, c.home, &p).await?;
    sqlx::query("DELETE FROM scenes WHERE id = $1").bind(id).execute(&app.db).await?;
    Ok(StatusCode::NO_CONTENT.into_response())
}

/// Chạy kịch bản: gửi từng bước; bước lỗi (bo mất kết nối, bo đã rời nhà) không chặn các bước khác.
async fn scene_run(State(app): State<App>, Extension(c): Extension<Ctx>, Path(p): Path<HashMap<String, String>>) -> R {
    let id = scene_id(&app, c.home, &p).await?;
    let steps: Value = sqlx::query_scalar("SELECT steps FROM scenes WHERE id = $1").bind(id).fetch_one(&app.db).await?;
    let mut results = Vec::new();
    for st in steps.as_array().cloned().unwrap_or_default() {
        let device = st["device"].as_str().unwrap_or_default().to_string();
        let r = match device_in_home(&app, c.home, &device).await {
            Err(_) => Err("thiết bị không còn trong nhà".to_string()),
            Ok(()) => send_command(&app, &c, &device, st["do"].as_str().unwrap_or_default(), st.get("args").cloned()).await.map_err(|e| e.1),
        };
        results.push(match r {
            Ok(cmd) => json!({"device": device, "do": st["do"], "command": cmd}),
            Err(err) => json!({"device": device, "do": st["do"], "error": err}),
        });
    }
    ok(json!({"scene": id, "results": results}))
}

// ---------- tài khoản do nhân viên iNIX tạo ----------

/// Tạo tài khoản (hỗ trợ khách hàng, tài khoản thử). Cần email + mật khẩu, hoặc số điện thoại (đăng nhập bằng OTP).
async fn admin_user_add(State(app): State<App>, h: HeaderMap, Json(b): Json<Value>) -> R {
    admin_ok(&app, &h)?;
    let email = if b["email"].is_null() { None } else { Some(email_of(&b)?) };
    let phone = if b["phone"].is_null() { None } else { Some(crate::auth::phone_of(&b)?) };
    let pass = b["password"].as_str().map(str::to_string);
    if email.is_none() && phone.is_none() {
        return Err(bad("cần email hoặc số điện thoại"));
    }
    if email.is_some() && !pass.as_ref().is_some_and(|p| p.chars().count() >= 8) {
        return Err(bad("tài khoản email cần mật khẩu ít nhất 8 ký tự"));
    }
    let hash = match pass {
        Some(p) => Some(hash_password(p).await?),
        None => None,
    };
    let id: Option<i64> = sqlx::query_scalar(
        "INSERT INTO users (email, phone, name, pass) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id",
    )
    .bind(&email)
    .bind(&phone)
    .bind(b["name"].as_str().unwrap_or_default())
    .bind(hash)
    .fetch_optional(&app.db)
    .await?;
    let id = id.ok_or_else(|| E::new(StatusCode::CONFLICT, "email hoặc số điện thoại đã có tài khoản"))?;
    Ok((StatusCode::CREATED, Json(json!({"id": id, "email": email, "phone": phone}))).into_response())
}
