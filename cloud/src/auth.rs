//! Các cách đăng nhập ngoài email + mật khẩu (`api.rs`): mã OTP qua SMS, Google, Apple, Zalo, passkey;
//! và liên kết nhiều cách vào một tài khoản. Face ID/vân tay là việc của app (khoá token bằng sinh trắc học,
//! hoặc passkey).
//!
//! Không tự gộp tài khoản theo email từ Google/Apple: email/mật khẩu ở đây chưa xác minh email, nên tự gộp sẽ cho
//! phép kẻ xấu đăng ký trước bằng email của nạn nhân rồi chiếm tài khoản. Muốn gộp thì liên kết khi đã đăng nhập.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use axum::extract::{Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::IntoResponse;
use axum::routing::{delete, get, post};
use axum::{Json, Router};
use jsonwebtoken::{Algorithm, DecodingKey, Validation, decode, decode_header};
use serde_json::{Value, json};
use webauthn_rs::prelude::{
    Passkey, PasskeyAuthentication, PasskeyRegistration, PublicKeyCredential, RegisterPublicKeyCredential, Uuid,
};

use crate::api::{E, R, bad, email_of, ok, start_session, user_from};
use crate::{App, Sms, hex, same, sha256};

pub fn routes() -> Router<App> {
    Router::new()
        .route("/v1/auth/otp/request", post(otp_request))
        .route("/v1/auth/otp/verify", post(otp_verify))
        .route("/v1/auth/oauth/{provider}", post(oauth_login))
        .route("/v1/auth/passkey/start", post(passkey_login_start))
        .route("/v1/auth/passkey/finish", post(passkey_login_finish))
        .route("/v1/me/identities", get(identities))
        .route("/v1/me/identities/{provider}", post(identity_link).delete(identity_unlink))
        .route("/v1/me/phone", post(phone_link))
        .route("/v1/me/passkeys", get(passkey_list))
        .route("/v1/me/passkeys/start", post(passkey_register_start))
        .route("/v1/me/passkeys/finish", post(passkey_register_finish))
        .route("/v1/me/passkeys/{id}", delete(passkey_delete))
}

fn unauth(msg: &str) -> E {
    E::new(StatusCode::UNAUTHORIZED, msg)
}

fn off(what: &str) -> E {
    E::new(StatusCode::SERVICE_UNAVAILABLE, &format!("máy chủ chưa cấu hình {what}"))
}

// ---------- OTP qua SMS ----------

const OTP_TTL_SECS: f64 = 300.0;
const OTP_RESEND_SECS: f64 = 60.0;
const OTP_MAX_TRIES: i32 = 5;
const OTP_MAX_SENDS_PER_DAY: i32 = 10;

/// Số di động Việt Nam về dạng +84 và 9 chữ số.
// ponytail: chỉ số Việt Nam; số nước ngoài thì dùng thư viện số điện thoại khi cần.
pub(crate) fn phone_of(v: &Value) -> Result<String, E> {
    let raw: String = v["phone"].as_str().unwrap_or_default().chars().filter(|c| c.is_ascii_digit() || *c == '+').collect();
    let rest = raw
        .strip_prefix("+84")
        .or_else(|| raw.strip_prefix("84").filter(|r| r.len() == 9))
        .or_else(|| raw.strip_prefix('0'))
        .ok_or_else(|| bad("số điện thoại không hợp lệ"))?;
    if rest.len() != 9 || !rest.bytes().all(|b| b.is_ascii_digit()) || rest.starts_with('0') {
        return Err(bad("số điện thoại không hợp lệ"));
    }
    Ok(format!("+84{rest}"))
}

fn otp_hash(phone: &str, code: &str) -> Vec<u8> {
    sha256(format!("{phone}:{code}").as_bytes())
}

async fn otp_request(State(app): State<App>, Json(b): Json<Value>) -> R {
    let phone = phone_of(&b)?;
    if matches!(app.cfg.sms, Sms::Off) {
        return Err(off("gửi SMS"));
    }
    let code = format!("{:06}", rand::random::<u32>() % 1_000_000);
    // Gửi lại mã mới thì đặt lại số lần thử, nhưng chỉ sau 60 giây và tối đa 10 lần một ngày.
    let sent: Option<i32> = sqlx::query_scalar(
        "INSERT INTO otp (target, code_hash, expires_at, attempts, sent_at, day, sends)
         VALUES ($1, $2, now() + make_interval(secs => $3), 0, now(), current_date, 1)
         ON CONFLICT (target) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at,
           attempts = 0, sent_at = now(), day = current_date,
           sends = CASE WHEN otp.day = current_date THEN otp.sends + 1 ELSE 1 END
         WHERE otp.sent_at < now() - make_interval(secs => $4)
           AND (otp.day <> current_date OR otp.sends < $5)
         RETURNING sends",
    )
    .bind(&phone)
    .bind(otp_hash(&phone, &code))
    .bind(OTP_TTL_SECS)
    .bind(OTP_RESEND_SECS)
    .bind(OTP_MAX_SENDS_PER_DAY)
    .fetch_optional(&app.db)
    .await?;
    if sent.is_none() {
        return Err(E::new(StatusCode::TOO_MANY_REQUESTS, "vừa gửi mã hoặc đã gửi quá nhiều lần hôm nay, thử lại sau"));
    }
    let text = format!("Mã đăng nhập iNIX: {code}. Hết hạn sau 5 phút. Không đưa mã này cho ai.");
    match &app.cfg.sms {
        Sms::Log => eprintln!("SMS (chế độ phát triển) tới {phone}: {text}"),
        Sms::Memory(out) => out.lock().unwrap().push((phone.clone(), text)),
        Sms::Off => unreachable!(),
    }
    Ok(StatusCode::ACCEPTED.into_response())
}

/// Kiểm mã: mỗi lần gọi đều tăng số lần thử trước khi so (an toàn khi gọi song song). Không xoá mã: người gọi xoá
/// trong cùng giao dịch với việc tạo/cập nhật tài khoản, để lỗi giữa chừng không làm mất mã.
async fn check_otp(app: &App, phone: &str, code: &str) -> Result<(), E> {
    let hash: Option<Vec<u8>> = sqlx::query_scalar(
        "UPDATE otp SET attempts = attempts + 1 WHERE target = $1 AND attempts < $2 AND expires_at > now() RETURNING code_hash",
    )
    .bind(phone)
    .bind(OTP_MAX_TRIES)
    .fetch_optional(&app.db)
    .await?;
    let hash = hash.ok_or_else(|| unauth("mã đã hết hạn hoặc nhập sai quá nhiều lần, hãy gửi mã mới"))?;
    if !same(&hash, &otp_hash(phone, code.trim())) {
        return Err(unauth("mã không đúng"));
    }
    Ok(())
}

async fn otp_verify(State(app): State<App>, Json(b): Json<Value>) -> R {
    let phone = phone_of(&b)?;
    check_otp(&app, &phone, b["code"].as_str().unwrap_or_default()).await?;
    let mut tx = app.db.begin().await?;
    let user: i64 = sqlx::query_scalar(
        "INSERT INTO users (phone) VALUES ($1) ON CONFLICT (phone) DO UPDATE SET phone = EXCLUDED.phone RETURNING id",
    )
    .bind(&phone)
    .fetch_one(&mut *tx)
    .await?;
    sqlx::query("DELETE FROM otp WHERE target = $1").bind(&phone).execute(&mut *tx).await?;
    tx.commit().await?;
    start_session(&app, user).await
}

/// Thêm hoặc đổi số điện thoại cho tài khoản đang đăng nhập (sau khi gửi mã tới số đó).
async fn phone_link(State(app): State<App>, h: HeaderMap, Json(b): Json<Value>) -> R {
    let user = user_from(&app, &h).await?;
    let phone = phone_of(&b)?;
    check_otp(&app, &phone, b["code"].as_str().unwrap_or_default()).await?;
    let taken: Option<i64> =
        sqlx::query_scalar("SELECT id FROM users WHERE phone = $1 AND id <> $2").bind(&phone).bind(user).fetch_optional(&app.db).await?;
    if taken.is_some() {
        return Err(E::new(StatusCode::CONFLICT, "số này đã thuộc tài khoản khác"));
    }
    let mut tx = app.db.begin().await?;
    sqlx::query("UPDATE users SET phone = $2 WHERE id = $1").bind(user).bind(&phone).execute(&mut *tx).await?;
    sqlx::query("DELETE FROM otp WHERE target = $1").bind(&phone).execute(&mut *tx).await?;
    tx.commit().await?;
    ok(json!({"phone": phone}))
}

// ---------- Google, Apple, Zalo ----------

struct Who {
    subject: String,
    name: String,
    email: Option<String>,
}

const JWKS_TTL: Duration = Duration::from_secs(3600);

/// Khoá công khai `kid` của nhà cung cấp; tải lại bộ khoá khi hết hạn hoặc thấy `kid` lạ.
async fn jwk(app: &App, provider: &str, kid: &str) -> Option<jsonwebtoken::jwk::Jwk> {
    {
        let cache = app.jwks.lock().unwrap();
        if let Some((set, until)) = cache.get(provider)
            && let Some(k) = set.find(kid)
            && *until > Instant::now()
        {
            return Some(k.clone());
        }
    }
    let url = match provider {
        "google" => "https://www.googleapis.com/oauth2/v3/certs",
        "apple" => "https://appleid.apple.com/auth/keys",
        _ => return None,
    };
    let set: jsonwebtoken::jwk::JwkSet = app.http.get(url).send().await.ok()?.json().await.ok()?;
    let found = set.find(kid).cloned();
    app.jwks.lock().unwrap().insert(provider.to_string(), (set, Instant::now() + JWKS_TTL));
    found
}

/// Kiểm id_token (RS256) của Google hoặc Apple: chữ ký, `iss`, `aud`, hạn dùng.
async fn id_token(app: &App, provider: &str, token: &str, issuers: &[&str], audiences: &[String]) -> Result<Who, E> {
    if audiences.is_empty() {
        return Err(off(&format!("đăng nhập {provider}")));
    }
    let invalid = || unauth("token đăng nhập không hợp lệ");
    let header = decode_header(token).map_err(|_| invalid())?;
    if header.alg != Algorithm::RS256 {
        return Err(invalid());
    }
    let kid = header.kid.ok_or_else(invalid)?;
    let key = jwk(app, provider, &kid).await.ok_or_else(invalid)?;
    let key = DecodingKey::from_jwk(&key).map_err(|_| invalid())?;
    let mut v = Validation::new(Algorithm::RS256);
    v.set_issuer(issuers);
    v.set_audience(audiences);
    v.set_required_spec_claims(&["exp", "iss", "aud", "sub"]);
    let claims = decode::<Value>(token, &key, &v).map_err(|_| invalid())?.claims;
    let subject = claims["sub"].as_str().filter(|s| !s.is_empty()).ok_or_else(invalid)?.to_string();
    // Apple gửi email_verified dạng chuỗi "true".
    let verified = claims["email_verified"] == true || claims["email_verified"] == "true";
    let email = claims["email"].as_str().filter(|_| verified).map(str::to_string);
    let name = claims["name"].as_str().unwrap_or_default().to_string();
    Ok(Who { subject, name, email })
}

/// Zalo: app gửi mã ủy quyền (PKCE), máy chủ tự đổi lấy token bằng secret của ứng dụng iNIX rồi hỏi id người dùng.
/// Nhờ vậy token của ứng dụng khác không dùng được ở đây.
// Chưa kiểm với tài khoản Zalo thật: đường dẫn và tên trường theo tài liệu OAuth v4 của Zalo qua nguồn phụ.
async fn zalo(app: &App, b: &Value) -> Result<Who, E> {
    let (app_id, secret) = app.cfg.zalo.as_ref().ok_or_else(|| off("đăng nhập Zalo"))?;
    let invalid = || unauth("đăng nhập Zalo không thành công");
    let code = b["code"].as_str().ok_or_else(|| bad("cần code"))?;
    let verifier = b["code_verifier"].as_str().ok_or_else(|| bad("cần code_verifier"))?;
    let tok: Value = app
        .http
        .post(format!("{}/v4/access_token", app.cfg.zalo_oauth))
        .header("secret_key", secret)
        .form(&[("code", code), ("app_id", app_id), ("grant_type", "authorization_code"), ("code_verifier", verifier)])
        .send()
        .await
        .map_err(|_| invalid())?
        .json()
        .await
        .map_err(|_| invalid())?;
    let access = tok["access_token"].as_str().ok_or_else(invalid)?;
    let me: Value = app
        .http
        .get(format!("{}/v2.0/me?fields=id,name", app.cfg.zalo_graph))
        .header("access_token", access)
        .send()
        .await
        .map_err(|_| invalid())?
        .json()
        .await
        .map_err(|_| invalid())?;
    let subject = match &me["id"] {
        Value::String(s) if !s.is_empty() => s.clone(),
        Value::Number(n) => n.to_string(),
        _ => return Err(invalid()),
    };
    Ok(Who { subject, name: me["name"].as_str().unwrap_or_default().to_string(), email: None })
}

async fn who(app: &App, provider: &str, b: &Value) -> Result<Who, E> {
    let token = || b["id_token"].as_str().ok_or_else(|| bad("cần id_token"));
    match provider {
        "google" => id_token(app, "google", token()?, &["https://accounts.google.com", "accounts.google.com"], &app.cfg.google_aud).await,
        "apple" => {
            let mut w = id_token(app, "apple", token()?, &["https://appleid.apple.com"], &app.cfg.apple_aud).await?;
            // Apple chỉ cho tên ở lần đăng nhập đầu, qua app chứ không qua token.
            if w.name.is_empty() {
                w.name = b["name"].as_str().unwrap_or_default().to_string();
            }
            Ok(w)
        }
        "zalo" => zalo(app, b).await,
        _ => Err(E::new(StatusCode::NOT_FOUND, "không hỗ trợ cách đăng nhập này")),
    }
}

async fn oauth_login(State(app): State<App>, Path(provider): Path<String>, Json(b): Json<Value>) -> R {
    let w = who(&app, &provider, &b).await?;
    let found: Option<i64> = sqlx::query_scalar("SELECT user_id FROM identities WHERE provider = $1 AND subject = $2")
        .bind(&provider)
        .bind(&w.subject)
        .fetch_optional(&app.db)
        .await?;
    let user = match found {
        Some(u) => u,
        None => {
            let mut tx = app.db.begin().await?;
            let u: i64 = sqlx::query_scalar("INSERT INTO users (name) VALUES ($1) RETURNING id").bind(&w.name).fetch_one(&mut *tx).await?;
            sqlx::query("INSERT INTO identities (provider, subject, user_id, email) VALUES ($1, $2, $3, $4)")
                .bind(&provider)
                .bind(&w.subject)
                .bind(u)
                .bind(&w.email)
                .execute(&mut *tx)
                .await?;
            tx.commit().await?;
            u
        }
    };
    start_session(&app, user).await
}

/// Liên kết Google/Apple/Zalo vào tài khoản đang đăng nhập.
async fn identity_link(State(app): State<App>, h: HeaderMap, Path(provider): Path<String>, Json(b): Json<Value>) -> R {
    let user = user_from(&app, &h).await?;
    let w = who(&app, &provider, &b).await?;
    let owner: Option<i64> = sqlx::query_scalar("SELECT user_id FROM identities WHERE provider = $1 AND subject = $2")
        .bind(&provider)
        .bind(&w.subject)
        .fetch_optional(&app.db)
        .await?;
    match owner {
        Some(u) if u == user => return ok(json!({"provider": provider})),
        Some(_) => return Err(E::new(StatusCode::CONFLICT, "tài khoản này đã gắn với người dùng khác")),
        None => {}
    }
    let added = sqlx::query(
        "INSERT INTO identities (provider, subject, user_id, email) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING",
    )
    .bind(&provider)
    .bind(&w.subject)
    .bind(user)
    .bind(&w.email)
    .execute(&app.db)
    .await?;
    if added.rows_affected() == 0 {
        return Err(E::new(StatusCode::CONFLICT, "đã gắn một tài khoản cùng loại, gỡ cái cũ trước"));
    }
    Ok((StatusCode::CREATED, Json(json!({"provider": provider}))).into_response())
}

/// Số cách đăng nhập còn lại của người dùng (mật khẩu, số điện thoại, Google/Apple/Zalo, passkey).
async fn login_methods(app: &App, user: i64) -> Result<i64, E> {
    Ok(sqlx::query_scalar(
        "SELECT (CASE WHEN u.pass IS NOT NULL AND u.email IS NOT NULL THEN 1 ELSE 0 END)
              + (CASE WHEN u.phone IS NOT NULL THEN 1 ELSE 0 END)
              + (SELECT count(*) FROM identities WHERE user_id = u.id)
              + (SELECT count(*) FROM passkeys WHERE user_id = u.id)
         FROM users u WHERE u.id = $1",
    )
    .bind(user)
    .fetch_one(&app.db)
    .await?)
}

fn last_method() -> E {
    E::new(StatusCode::CONFLICT, "đây là cách đăng nhập cuối cùng, thêm cách khác trước khi gỡ")
}

async fn identity_unlink(State(app): State<App>, h: HeaderMap, Path(provider): Path<String>) -> R {
    let user = user_from(&app, &h).await?;
    if login_methods(&app, user).await? <= 1 {
        return Err(last_method());
    }
    let gone = sqlx::query("DELETE FROM identities WHERE user_id = $1 AND provider = $2").bind(user).bind(&provider).execute(&app.db).await?;
    if gone.rows_affected() == 0 {
        return Err(E::new(StatusCode::NOT_FOUND, "chưa gắn tài khoản này"));
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}

async fn identities(State(app): State<App>, h: HeaderMap) -> R {
    let user = user_from(&app, &h).await?;
    let (email, phone, password): (Option<String>, Option<String>, bool) =
        sqlx::query_as("SELECT email, phone, pass IS NOT NULL FROM users WHERE id = $1").bind(user).fetch_one(&app.db).await?;
    let providers: Vec<(String, Option<String>)> =
        sqlx::query_as("SELECT provider, email FROM identities WHERE user_id = $1 ORDER BY provider").bind(user).fetch_all(&app.db).await?;
    let passkeys: i64 = sqlx::query_scalar("SELECT count(*) FROM passkeys WHERE user_id = $1").bind(user).fetch_one(&app.db).await?;
    let providers: Vec<Value> = providers.into_iter().map(|(p, e)| json!({"provider": p, "email": e})).collect();
    ok(json!({"email": email, "phone": phone, "password": password && email.is_some(), "providers": providers, "passkeys": passkeys}))
}

// ---------- passkey ----------

/// Một lượt đăng ký hoặc đăng nhập passkey đang dở (hết hạn sau 5 phút, dùng một lần).
pub enum Ceremony {
    Register { user: i64, state: PasskeyRegistration },
    Login { user: i64, state: PasskeyAuthentication },
}

const CEREMONY_TTL: Duration = Duration::from_secs(300);

fn ceremony_put(app: &App, c: Ceremony) -> String {
    let ticket = hex(&rand::random::<[u8; 16]>());
    let mut map = app.ceremonies.lock().unwrap();
    map.retain(|_, (_, until)| *until > Instant::now());
    map.insert(ticket.clone(), (c, Instant::now() + CEREMONY_TTL));
    ticket
}

fn ceremony_take(app: &App, b: &Value) -> Result<Ceremony, E> {
    let ticket = b["ticket"].as_str().unwrap_or_default();
    match app.ceremonies.lock().unwrap().remove(ticket) {
        Some((c, until)) if until > Instant::now() => Ok(c),
        _ => Err(unauth("phiên passkey đã hết hạn, thử lại")),
    }
}

fn webauthn(app: &App) -> Result<&webauthn_rs::Webauthn, E> {
    app.cfg.webauthn.as_ref().ok_or_else(|| off("passkey"))
}

async fn user_passkeys(app: &App, user: i64) -> Result<Vec<Passkey>, E> {
    let rows: Vec<Value> = sqlx::query_scalar("SELECT passkey FROM passkeys WHERE user_id = $1").bind(user).fetch_all(&app.db).await?;
    Ok(rows.into_iter().filter_map(|v| serde_json::from_value(v).ok()).collect())
}

async fn passkey_register_start(State(app): State<App>, h: HeaderMap) -> R {
    let user = user_from(&app, &h).await?;
    let wa = webauthn(&app)?;
    let (wid, email, phone, name): (Option<String>, Option<String>, Option<String>, String) =
        sqlx::query_as("SELECT webauthn_id, email, phone, name FROM users WHERE id = $1").bind(user).fetch_one(&app.db).await?;
    let wid = match wid.and_then(|w| Uuid::parse_str(&w).ok()) {
        Some(w) => w,
        None => {
            let w = Uuid::from_bytes(rand::random());
            sqlx::query("UPDATE users SET webauthn_id = $2 WHERE id = $1").bind(user).bind(w.to_string()).execute(&app.db).await?;
            w
        }
    };
    let login = email.or(phone).unwrap_or_else(|| format!("inix-{user}"));
    let display = if name.is_empty() { login.clone() } else { name };
    let exclude = user_passkeys(&app, user).await?.iter().map(|p| p.cred_id().clone()).collect();
    let (options, state) = wa
        .start_passkey_registration(wid, &login, &display, Some(exclude))
        .map_err(|_| E::new(StatusCode::INTERNAL_SERVER_ERROR, "lỗi passkey"))?;
    let ticket = ceremony_put(&app, Ceremony::Register { user, state });
    // webauthn-rs mặc định residentKey "discouraged"; Credential Manager trên Android chỉ tạo passkey discoverable và
    // từ chối yêu cầu này. Đây chỉ là gợi ý cho máy người dùng: bước kiểm khi hoàn tất không phụ thuộc trường này.
    let mut options = serde_json::to_value(&options).unwrap();
    options["publicKey"]["authenticatorSelection"]["residentKey"] = json!("required");
    options["publicKey"]["authenticatorSelection"]["requireResidentKey"] = json!(true);
    ok(json!({"ticket": ticket, "options": options}))
}

async fn passkey_register_finish(State(app): State<App>, h: HeaderMap, Json(b): Json<Value>) -> R {
    let user = user_from(&app, &h).await?;
    let wa = webauthn(&app)?;
    let Ceremony::Register { user: owner, state } = ceremony_take(&app, &b)? else {
        return Err(unauth("phiên passkey không đúng"));
    };
    if owner != user {
        return Err(unauth("phiên passkey không đúng"));
    }
    let cred: RegisterPublicKeyCredential = serde_json::from_value(b["credential"].clone()).map_err(|_| bad("credential sai dạng"))?;
    let pk = wa.finish_passkey_registration(&cred, &state).map_err(|_| unauth("passkey không hợp lệ"))?;
    let id: &[u8] = pk.cred_id().as_ref();
    sqlx::query("INSERT INTO passkeys (cred_id, user_id, passkey, name) VALUES ($1, $2, $3, $4)")
        .bind(id)
        .bind(user)
        .bind(serde_json::to_value(&pk).unwrap())
        .bind(b["name"].as_str().unwrap_or_default())
        .execute(&app.db)
        .await?;
    Ok((StatusCode::CREATED, Json(json!({"id": hex(id)}))).into_response())
}

/// Đăng nhập passkey: người dùng nhập email hoặc số điện thoại, rồi xác thực bằng Face ID/vân tay trên máy.
async fn passkey_login_start(State(app): State<App>, Json(b): Json<Value>) -> R {
    let wa = webauthn(&app)?;
    let user: Option<i64> = if b.get("phone").is_some() {
        sqlx::query_scalar("SELECT id FROM users WHERE phone = $1").bind(phone_of(&b)?).fetch_optional(&app.db).await?
    } else {
        sqlx::query_scalar("SELECT id FROM users WHERE email = $1").bind(email_of(&b)?).fetch_optional(&app.db).await?
    };
    let none = || E::new(StatusCode::NOT_FOUND, "tài khoản chưa có passkey");
    let user = user.ok_or_else(none)?;
    let keys = user_passkeys(&app, user).await?;
    if keys.is_empty() {
        return Err(none());
    }
    let (options, state) =
        wa.start_passkey_authentication(&keys).map_err(|_| E::new(StatusCode::INTERNAL_SERVER_ERROR, "lỗi passkey"))?;
    let ticket = ceremony_put(&app, Ceremony::Login { user, state });
    ok(json!({"ticket": ticket, "options": options}))
}

async fn passkey_login_finish(State(app): State<App>, Json(b): Json<Value>) -> R {
    let wa = webauthn(&app)?;
    let Ceremony::Login { user, state } = ceremony_take(&app, &b)? else {
        return Err(unauth("phiên passkey không đúng"));
    };
    let cred: PublicKeyCredential = serde_json::from_value(b["credential"].clone()).map_err(|_| bad("credential sai dạng"))?;
    let res = wa.finish_passkey_authentication(&cred, &state).map_err(|_| unauth("passkey không hợp lệ"))?;
    // Cập nhật bộ đếm chữ ký để phát hiện passkey bị sao chép.
    for mut pk in user_passkeys(&app, user).await? {
        if pk.update_credential(&res).is_some() {
            let id: &[u8] = pk.cred_id().as_ref();
            sqlx::query("UPDATE passkeys SET passkey = $2, last_used_at = now() WHERE cred_id = $1")
                .bind(id)
                .bind(serde_json::to_value(&pk).unwrap())
                .execute(&app.db)
                .await?;
        }
    }
    start_session(&app, user).await
}

async fn passkey_list(State(app): State<App>, h: HeaderMap) -> R {
    let user = user_from(&app, &h).await?;
    let rows: Vec<(Vec<u8>, String, i64, Option<i64>)> = sqlx::query_as(
        "SELECT cred_id, name, extract(epoch FROM created_at)::bigint, extract(epoch FROM last_used_at)::bigint
         FROM passkeys WHERE user_id = $1 ORDER BY created_at",
    )
    .bind(user)
    .fetch_all(&app.db)
    .await?;
    let list: Vec<Value> = rows
        .into_iter()
        .map(|(id, name, created, used)| json!({"id": hex(&id), "name": name, "created": created, "last_used": used}))
        .collect();
    ok(json!({"passkeys": list}))
}

async fn passkey_delete(State(app): State<App>, h: HeaderMap, Path(p): Path<HashMap<String, String>>) -> R {
    let user = user_from(&app, &h).await?;
    let id = (0..p["id"].len())
        .step_by(2)
        .map(|i| p["id"].get(i..i + 2).and_then(|x| u8::from_str_radix(x, 16).ok()))
        .collect::<Option<Vec<u8>>>()
        .ok_or_else(|| bad("id sai"))?;
    if login_methods(&app, user).await? <= 1 {
        return Err(last_method());
    }
    let gone = sqlx::query("DELETE FROM passkeys WHERE cred_id = $1 AND user_id = $2").bind(&id).bind(user).execute(&app.db).await?;
    if gone.rows_affected() == 0 {
        return Err(E::new(StatusCode::NOT_FOUND, "không có passkey này"));
    }
    Ok(StatusCode::NO_CONTENT.into_response())
}
