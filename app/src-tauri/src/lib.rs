//! Lõi Rust của app iNIX. Giao diện (`ui/`) chỉ gọi các lệnh dưới đây; token đăng nhập và khoá Bluetooth
//! ở lại lõi, cất trong Keychain (iOS, macOS) hoặc Keystore (Android).

mod ble;
mod cam;
mod cloud;
mod lan;

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use serde_json::{Map, Value, json};
use tauri::{Emitter, Manager, State};

use cloud::Cloud;

const SERVICE: &str = "vn.inix.smarthome";
const TOKEN: &str = "session";
/// Mục Keychain/Keystore chứa phiên khi bật Face ID / vân tay. PHẢI khác `TOKEN`: cùng service + account thì cất vào mục
/// sinh trắc sẽ ghi đè mục phiên thường, rồi `vault_del(TOKEN)` xoá luôn mục vừa cất (lần mở sau: Keychain -25300,
/// app bắt đăng nhập lại mãi).
const BIO_NAME: &str = "session-biometric";
const BLE_KEYS: &str = "ble-keys";

/// Máy chủ mặc định khi chưa đặt: máy chủ công khai cho mọi bản (debug lẫn phát hành; chủ nhà chạy chính trên VPS, máy chủ
/// thử trong nhà đã gỡ). `INIX_CLOUD` lúc dịch ghi đè được ở bản máy tính; bản iOS dịch Rust trong Xcode nên không nhận biến
/// này. Ai cần máy chủ cục bộ thì chạm địa chỉ máy chủ ở màn đăng nhập (ghi `server.txt`). Kiểm IPA: `tests/ipa-server.sh`.
fn default_server() -> &'static str {
    option_env!("INIX_CLOUD").unwrap_or("https://api.inix.vn")
}

// ---------- kho khoá ----------

fn vault_init() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let store = apple_native_keyring_store::keychain::Store::new();
    #[cfg(target_os = "ios")]
    let store = apple_native_keyring_store::protected::Store::new();
    #[cfg(target_os = "android")]
    let store = android_native_keyring_store::Store::new();
    #[cfg(target_os = "windows")]
    let store = windows_native_keyring_store::Store::new();
    #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android", target_os = "windows"))]
    {
        keyring_core::set_default_store(store.map_err(|e| e.to_string())?);
        Ok(())
    }
    #[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "android", target_os = "windows")))]
    Err("hệ điều hành này chưa có kho khoá".into())
}

fn vault_get(user: &str) -> Option<String> {
    keyring_core::Entry::new(SERVICE, user).ok()?.get_password().ok()
}

fn vault_set(user: &str, value: &str) -> Result<(), String> {
    let e = keyring_core::Entry::new(SERVICE, user).map_err(|e| e.to_string())?;
    e.set_password(value).map_err(|e| format!("không cất được vào kho khoá: {e}"))
}

fn vault_del(user: &str) {
    if let Ok(e) = keyring_core::Entry::new(SERVICE, user) {
        let _ = e.delete_credential();
    }
}

/// Khoá Bluetooth của mọi bo: `{device_id: {ver, key, ble_name, home}}`, một mục trong kho khoá.
fn ble_keys() -> Map<String, Value> {
    vault_get(BLE_KEYS).and_then(|s| serde_json::from_str(&s).ok()).unwrap_or_default()
}

// ---------- trạng thái ----------

struct Core {
    cloud: Mutex<Cloud>,
    vault: bool,
    server_file: std::path::PathBuf,
    events: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
    zalo: Mutex<Option<cloud::Pkce>>,
    /// Bật khoá sinh trắc học: tệp này tồn tại. `locked` = token còn đó nhưng chưa mở khoá lần này.
    bio_file: std::path::PathBuf,
    locked: AtomicBool,
    app: tauri::AppHandle,
}

impl Core {
    fn cloud(&self) -> Cloud {
        self.cloud.lock().unwrap().clone()
    }

    /// Mọi lệnh dùng phiên (mạng, khoá Bluetooth) đi qua đây: app đang khoá thì từ chối.
    fn open(&self) -> Result<Cloud, String> {
        if self.locked.load(Ordering::SeqCst) {
            return Err("app đang khoá, hãy mở bằng Face ID / vân tay".into());
        }
        Ok(self.cloud())
    }

    fn set_token(&self, token: Option<String>) {
        if self.vault && self.bio_file.exists() {
            // Khoá sinh trắc đang bật: token chỉ nằm trong mục được Face ID / vân tay / mật mã máy bảo vệ.
            let r = match &token {
                Some(t) => bio::store(&self.app, t),
                None => bio::remove(&self.app),
            };
            if let Err(e) = &r {
                eprintln!("{e}");
            }
            // Không còn token (hết phiên, đăng xuất) hoặc cất vào mục sinh trắc hỏng: bỏ cờ Face ID, nếu không lần mở
            // app sau sẽ khoá chờ Face ID rồi không tìm thấy mục (Keychain -25300).
            if token.is_none() || r.is_err() {
                let _ = std::fs::remove_file(&self.bio_file);
                if let (Some(t), Err(_)) = (&token, &r) {
                    let _ = vault_set(TOKEN, t);
                    return;
                }
            }
            vault_del(TOKEN);
        } else if self.vault {
            match &token {
                Some(t) => {
                    if let Err(e) = vault_set(TOKEN, t) {
                        eprintln!("{e}");
                    }
                }
                None => vault_del(TOKEN),
            }
        }
        self.cloud.lock().unwrap().token = token;
    }
}

type Out = Result<Value, String>;

fn reply((status, body): cloud::Reply) -> Value {
    json!({"status": status, "body": body})
}

// ---------- lệnh: phiên đăng nhập ----------

#[tauri::command]
async fn session(app: tauri::AppHandle, core: State<'_, Core>) -> Result<Value, String> {
    let c = core.cloud();
    let locked = core.locked.load(Ordering::SeqCst);
    let (available, kind) = blocking(move || Ok(bio::status(&app))).await?;
    let available = core.vault && available;
    let google = if cfg!(target_os = "ios") { option_env!("INIX_GOOGLE_IOS_CLIENT_ID") } else { option_env!("INIX_GOOGLE_WEB_CLIENT_ID") };
    Ok(json!({"server": c.base, "logged_in": c.token.is_some() || locked, "vault": core.vault,
              "locked": locked, "biometric": core.bio_file.exists(), "biometric_available": available, "biometric_type": kind,
              "google_client_id": google, "rp_origin": format!("https://{RP_ID}")}))
}

/// Tên miền passkey (RP ID); phải khớp `plugins.passkey.allowedOrigins` và INIX_RP_ID của máy chủ.
const RP_ID: &str = match option_env!("INIX_RP_ID") {
    Some(r) => r,
    None => "inix.vn",
};

/// Gọi plugin native (chờ người dùng) ngoài luồng async.
async fn blocking<T: Send + 'static>(f: impl FnOnce() -> Result<T, String> + Send + 'static) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f).await.map_err(|e| e.to_string())?
}

/// Mở khoá app: lấy token từ mục chỉ mở được bằng Face ID / vân tay / mật mã máy.
#[tauri::command]
async fn unlock(app: tauri::AppHandle, core: State<'_, Core>) -> Out {
    match blocking(move || bio::load(&app, "Mở khoá iNIX")).await {
        Ok(token) => {
            core.cloud.lock().unwrap().token = Some(token);
            core.locked.store(false, Ordering::SeqCst);
            Ok(Value::Null)
        }
        // Người dùng bấm Huỷ: vẫn khoá, thử lại được.
        Err(e) if e == bio::CANCELLED => Err(e),
        // Mục sinh trắc không còn (Keychain -25300, máy đổi Face ID, cài lại app…): quên phiên, về màn đăng nhập.
        Err(e) => {
            eprintln!("mở khoá sinh trắc: {e}");
            let _ = std::fs::remove_file(&core.bio_file);
            core.locked.store(false, Ordering::SeqCst);
            core.cloud.lock().unwrap().token = None;
            vault_del(TOKEN);
            Err(RELOGIN.into())
        }
    }
}

/// Giao diện nhận đúng chuỗi này thì chuyển về màn đăng nhập.
const RELOGIN: &str = "Phiên đăng nhập bằng Face ID / vân tay không còn. Hãy đăng nhập lại, rồi bật lại trong Tài khoản.";

/// Bật: xác thực một lần rồi chuyển token vào mục sinh trắc. Tắt: mở mục đó, trả token về kho khoá thường.
#[tauri::command]
async fn biometric_set(app: tauri::AppHandle, core: State<'_, Core>, on: bool) -> Out {
    let token = core.open()?.token.ok_or("chưa đăng nhập")?;
    if on == core.bio_file.exists() {
        return Ok(Value::Null);
    }
    if on {
        let a = app.clone();
        blocking(move || bio::confirm(&a, "Bật mở khoá iNIX bằng sinh trắc học")).await?;
        blocking(move || bio::store(&app, &token)).await?;
        std::fs::write(&core.bio_file, b"1").map_err(|e| e.to_string())?;
        vault_del(TOKEN);
    } else {
        let a = app.clone();
        let token = blocking(move || bio::load(&a, "Tắt mở khoá iNIX bằng sinh trắc học")).await?;
        vault_set(TOKEN, &token)?;
        let _ = std::fs::remove_file(&core.bio_file);
        let _ = blocking(move || bio::remove(&app)).await;
    }
    Ok(Value::Null)
}

#[tauri::command]
fn set_server(core: State<'_, Core>, url: String) -> Out {
    let url = url.trim().trim_end_matches('/').to_string();
    if !(url.starts_with("https://") || url.starts_with("http://")) || url.len() < 10 {
        return Err("địa chỉ máy chủ phải bắt đầu bằng https://".into());
    }
    if let Some(dir) = core.server_file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    std::fs::write(&core.server_file, &url).map_err(|e| e.to_string())?;
    core.set_token(None);
    *core.cloud.lock().unwrap() = Cloud::new(&url, None);
    Ok(json!({"server": url}))
}

/// Mọi cách đăng nhập/đăng ký qua máy chủ (mật khẩu, OTP, Google, Apple, passkey): có phiên thì lõi cất token.
/// `remember` = false: phiên chỉ sống tới khi tắt app (không ghi vào kho khoá, xoá phiên đã nhớ trước đó).
#[tauri::command]
async fn auth(core: State<'_, Core>, path: String, body: Value, remember: Option<bool>) -> Out {
    if !cloud::auth_allowed(&path) {
        return Err("đường dẫn không được phép".into());
    }
    let r = core.cloud().auth(&path, &body).await?;
    Ok(signed_in(&core, r, remember.unwrap_or(true)))
}

fn signed_in(core: &Core, r: Result<(String, Value), cloud::Reply>, remember: bool) -> Value {
    match r {
        Ok((token, body)) => {
            if core.vault {
                vault_del(BLE_KEYS); // khoá Bluetooth của tài khoản trước không còn giá trị
            }
            if remember {
                core.set_token(Some(token));
            } else {
                core.set_token(None); // xoá phiên đã nhớ (kho khoá thường hoặc mục sinh trắc)
                let _ = std::fs::remove_file(&core.bio_file);
                core.cloud.lock().unwrap().token = Some(token);
            }
            core.locked.store(false, Ordering::SeqCst); // vừa chứng minh bằng thông tin đăng nhập
            json!({"status": 200, "body": body})
        }
        Err(r) => reply(r),
    }
}

/// Zalo đăng nhập bằng mã ủy quyền + PKCE; trang `ZALO_REDIRECT` chuyển tiếp về `inix://auth/zalo?code=…&state=…`.
const ZALO_REDIRECT: &str = match option_env!("INIX_ZALO_REDIRECT") {
    Some(u) => u,
    None => "https://inix.vn/auth/zalo",
};

#[tauri::command]
fn zalo_begin(core: State<'_, Core>) -> Out {
    let app_id = option_env!("INIX_ZALO_APP_ID").ok_or("bản dựng này chưa cấu hình đăng nhập Zalo")?;
    let p = cloud::Pkce::new();
    let url = p.zalo_url(app_id, ZALO_REDIRECT);
    *core.zalo.lock().unwrap() = Some(p);
    Ok(json!({"url": url, "scheme": "inix"}))
}

/// `link` = gắn Zalo vào tài khoản đang đăng nhập thay vì đăng nhập.
#[tauri::command]
async fn zalo_finish(core: State<'_, Core>, callback: String, link: bool) -> Out {
    let p = core.zalo.lock().unwrap().take().ok_or("phiên đăng nhập Zalo đã hết, hãy thử lại")?;
    let body = json!({"code": p.code_from(&callback)?, "code_verifier": p.verifier});
    if link {
        return Ok(reply(core.open()?.request("POST", "/v1/me/identities/zalo", Some(&body)).await?));
    }
    let r = core.cloud().auth("/v1/auth/oauth/zalo", &body).await?;
    Ok(signed_in(&core, r, true))
}

#[tauri::command]
async fn logout(core: State<'_, Core>) -> Out {
    stop_events(&core);
    let _ = core.cloud().request("POST", "/v1/auth/logout", None).await;
    core.set_token(None);
    if core.vault {
        vault_del(BLE_KEYS);
    }
    let _ = std::fs::remove_file(&core.bio_file);
    core.locked.store(false, Ordering::SeqCst);
    Ok(Value::Null)
}

/// Gọi API cho giao diện. Mã 401 nghĩa là phiên hết hạn: xoá token để giao diện về màn đăng nhập.
#[tauri::command]
async fn api(core: State<'_, Core>, method: String, path: String, body: Option<Value>) -> Out {
    if !cloud::allowed(&method, &path) {
        return Err("đường dẫn không được phép".into());
    }
    let r = core.open()?.request(&method, &path, body.as_ref()).await?;
    if r.0 == 401 {
        core.set_token(None);
    }
    Ok(reply(r))
}

// ---------- lệnh: luồng sự kiện ----------

fn stop_events(core: &Core) {
    if let Some(t) = core.events.lock().unwrap().take() {
        t.abort();
    }
}

/// Mở SSE của một nhà, phát từng sự kiện ra giao diện (`cloud-event`); đứt thì nối lại, bị từ chối thì dừng.
#[tauri::command]
fn events_start(app: tauri::AppHandle, core: State<'_, Core>, home: i64) -> Result<(), String> {
    let cloud = core.open()?;
    stop_events(&core);
    let task = tauri::async_runtime::spawn(async move {
        let mut wait = 1;
        loop {
            let app2 = app.clone();
            let r = cloud.stream(home, move |v| {
                let _ = app2.emit("cloud-event", v);
            });
            match r.await {
                Ok(Some(status)) => {
                    let _ = app.emit("cloud-event", json!({"type": "stream", "state": "closed", "status": status}));
                    return;
                }
                Ok(None) => wait = 1,
                Err(_) => wait = (wait * 2).min(30),
            }
            let _ = app.emit("cloud-event", json!({"type": "stream", "state": "lost"}));
            tokio::time::sleep(std::time::Duration::from_secs(wait)).await;
        }
    });
    *core.events.lock().unwrap() = Some(task);
    Ok(())
}

#[tauri::command]
fn events_stop(core: State<'_, Core>) {
    stop_events(&core);
}

// ---------- lệnh: Bluetooth ----------

/// Lấy khoá Bluetooth của mọi bo trong nhà khi còn mạng (PROTOCOL.md mục 5), cất vào kho khoá.
#[tauri::command]
async fn keys_sync(core: State<'_, Core>, home: i64) -> Out {
    if !core.vault {
        return Err("máy này không có kho khoá an toàn; không cất khoá Bluetooth".into());
    }
    let c = core.open()?;
    let (status, state) = c.request("GET", &format!("/v1/homes/{home}/state"), None).await?;
    if status != 200 {
        return Ok(json!({"saved": 0}));
    }
    let mut keys = ble_keys();
    keys.retain(|_, v| v["home"] != home);
    for d in state["devices"].as_array().into_iter().flatten() {
        let Some(id) = d["id"].as_str() else { continue };
        let (status, k) = c.request("GET", &format!("/v1/homes/{home}/devices/{id}/local-key"), None).await?;
        if status == 200 {
            keys.insert(id.into(), json!({"ver": k["ver"], "key": k["key"], "ble_name": k["ble_name"], "home": home}));
        }
    }
    vault_set(BLE_KEYS, &Value::Object(keys.clone()).to_string())?;
    Ok(json!({"saved": keys.values().filter(|v| v["home"] == home).count()}))
}

fn ble_key(device: &str) -> Result<(String, String), String> {
    let k = ble_keys().remove(device).ok_or("chưa có khoá Bluetooth của thiết bị này; mở nhà khi có mạng để tải khoá")?;
    Ok((k["key"].as_str().unwrap_or_default().to_string(), k["ble_name"].as_str().unwrap_or_default().to_string()))
}

#[tauri::command]
async fn ble_read(core: State<'_, Core>, device: String) -> Out {
    core.open()?;
    let (key, name) = ble_key(&device)?;
    let mut link = ble::Ble::connect(&name, ble::LOCAL_SERVICE).await?;
    let r = async {
        let mut s = ble::local_open(&mut link, &device, &key).await?;
        ble::local_read(&mut s, &mut link).await
    }
    .await;
    link.close().await;
    r
}

#[tauri::command]
async fn ble_command(core: State<'_, Core>, device: String, action: String, args: Value) -> Out {
    core.open()?;
    let (key, name) = ble_key(&device)?;
    let mut link = ble::Ble::connect(&name, ble::LOCAL_SERVICE).await?;
    let r = async {
        let mut s = ble::local_open(&mut link, &device, &key).await?;
        ble::local_command(&mut s, &mut link, &action, &args).await
    }
    .await;
    link.close().await;
    r
}

/// Nạp Wi-Fi cho bo mới qua Bluetooth; mã cài đặt trên nhãn là mật khẩu SRP (PROTOCOL.md mục 5.2).
#[tauri::command]
async fn ble_provision(device: String, setup_code: String, ssid: String, password: String) -> Out {
    let device = device.trim().to_lowercase();
    let name = format!("iNIX-{}", &device[device.len().saturating_sub(4)..]);
    let mut link = ble::Ble::connect(&name, ble::PROV_SERVICE).await?;
    let r = ble::provision(&mut link, &device, setup_code.trim(), &ssid, &password).await;
    link.close().await;
    r.map(|_| Value::Null)
}

/// Mạng Wi-Fi thiết bị dò được, để người dùng chọn thay vì gõ tên: `[{ssid, rssi, secure}]`, mạnh nhất trước; thiết bị
/// không hỗ trợ dò thì `[]`. `setup_code`: luồng QR; bỏ trống với màn hình ghép không QR.
#[tauri::command]
async fn ble_wifi_scan(device: String, setup_code: Option<String>) -> Out {
    let device = device.trim().to_lowercase();
    let name = format!("iNIX-{}", &device[device.len().saturating_sub(4)..]);
    let mut link = ble::Ble::connect(&name, ble::PROV_SERVICE).await?;
    let r = ble::wifi_networks(&mut link, &device, setup_code.as_deref().map(str::trim)).await;
    link.close().await;
    Ok(r?.into_iter().map(|(ssid, rssi, secure)| json!({"ssid": ssid, "rssi": rssi, "secure": secure})).collect())
}

/// Tên Wi-Fi điện thoại đang nối, để điền sẵn khi nạp Wi-Fi cho thiết bị. iOS: CaptiveNetwork, cần quyền "Access WiFi
/// Information" (entitlements) và quyền vị trí; thiếu thì `null`. Máy khác: `null`.
#[tauri::command]
fn wifi_ssid() -> Out {
    #[cfg(target_os = "ios")]
    return Ok(wifi::current_ssid().map_or(Value::Null, Value::String));
    #[cfg(not(target_os = "ios"))]
    Ok(Value::Null)
}

#[cfg(target_os = "ios")]
mod wifi {
    use std::ffi::c_void;
    type Ref = *const c_void;
    #[link(name = "SystemConfiguration", kind = "framework")]
    unsafe extern "C" {
        fn CNCopySupportedInterfaces() -> Ref;
        fn CNCopyCurrentNetworkInfo(interface: Ref) -> Ref;
        static kCNNetworkInfoKeySSID: Ref;
    }
    #[link(name = "CoreFoundation", kind = "framework")]
    unsafe extern "C" {
        fn CFArrayGetCount(a: Ref) -> isize;
        fn CFArrayGetValueAtIndex(a: Ref, i: isize) -> Ref;
        fn CFDictionaryGetValue(d: Ref, key: Ref) -> Ref;
        fn CFStringGetCString(s: Ref, buf: *mut std::ffi::c_char, size: isize, encoding: u32) -> u8;
        fn CFRelease(x: Ref);
    }
    const UTF8: u32 = 0x0800_0100;

    pub fn current_ssid() -> Option<String> {
        // SAFETY: các hàm CF/CaptiveNetwork trả đối tượng +1 (Copy) được CFRelease đúng một lần; giá trị lấy từ mảng/từ điển
        // (Get) không được giải phóng; mọi con trỏ được kiểm null trước khi dùng.
        unsafe {
            let ifaces = CNCopySupportedInterfaces();
            if ifaces.is_null() {
                return None;
            }
            let mut found = None;
            for i in 0..CFArrayGetCount(ifaces) {
                let info = CNCopyCurrentNetworkInfo(CFArrayGetValueAtIndex(ifaces, i));
                if info.is_null() {
                    continue;
                }
                let ssid = CFDictionaryGetValue(info, kCNNetworkInfoKeySSID);
                let mut buf = [0 as std::ffi::c_char; 128];
                if !ssid.is_null() && CFStringGetCString(ssid, buf.as_mut_ptr(), buf.len() as isize, UTF8) != 0 {
                    found = std::ffi::CStr::from_ptr(buf.as_ptr()).to_str().ok().map(str::to_string).filter(|s| !s.is_empty());
                }
                CFRelease(info);
                if found.is_some() {
                    break;
                }
            }
            CFRelease(ifaces);
            found
        }
    }
}

/// Ghép màn hình iNIX qua Bluetooth, không cần QR (PROTOCOL.md mục 7): `{id, code, online}`, hoặc `null` khi `name` là
/// bo cảm biến (đi luồng quét QR). Có `ssid` thì gửi Wi-Fi trong cùng phiên và chờ màn nối.
#[tauri::command]
async fn ble_pair(name: String, ssid: Option<String>, password: Option<String>) -> Out {
    let mut link = ble::Ble::connect(&name, ble::PROV_SERVICE).await?;
    let wifi = ssid.as_deref().map(|s| (s, password.as_deref().unwrap_or("")));
    let r = ble::display_pair(&mut link, wifi).await;
    link.close().await;
    r.map(Option::unwrap_or_default)
}

/// Bảng điều khiển (iPad gắn tường): giữ màn hình luôn sáng khi đang mở, trả lại bình thường khi thoát.
#[tauri::command]
fn keep_awake(app: tauri::AppHandle, on: bool) -> Result<(), String> {
    #[cfg(target_os = "ios")]
    app.run_on_main_thread(move || unsafe {
        use objc2::runtime::AnyObject;
        use objc2::{class, msg_send};
        let ui: *mut AnyObject = msg_send![class!(UIApplication), sharedApplication];
        if !ui.is_null() {
            let _: () = msg_send![ui, setIdleTimerDisabled: on];
        }
    })
    .map_err(|e| e.to_string())?;
    #[cfg(not(target_os = "ios"))]
    let _ = (app, on);
    Ok(())
}

/// Thử camera trong mạng nhà trước khi lưu (cam.rs): `{model, name, image}` hoặc lỗi tiếng Việt.
#[tauri::command]
async fn cam_test(host: String, port: u16, user: String, password: String, brand: String) -> Out {
    cam::test(&host, port, &user, &password, &brand).await
}

/// Dò mạng nhà từ máy (lan.rs): `[{host, kind, protocol, brand, port, ports}]`.
#[tauri::command]
async fn lan_scan() -> Out {
    Ok(Value::Array(lan::sweep().await?))
}

/// Một lượt quét Bluetooth 8 giây: bo iNIX `{name, rssi}` và thiết bị Tuya đang chờ ghép `{tuya: true, name, rssi, product}`
/// (`ble::tuya_of`), mạnh nhất trước. Hai lượt quét cùng lúc sẽ hỏng nhau nên gộp một.
#[tauri::command]
async fn ble_scan() -> Out {
    let list = ble::sweep().await?;
    let mut v: Vec<Value> = list.iter().filter(|d| d.name.starts_with("iNIX-")).map(|d| json!({"name": d.name, "rssi": d.rssi.unwrap_or(-100)})).collect();
    v.extend(list.iter().filter_map(ble::tuya_of).map(|mut t| {
        t["tuya"] = true.into();
        t
    }));
    v.sort_by_key(|x| -x["rssi"].as_i64().unwrap_or(-100));
    Ok(Value::Array(v))
}

/// Hỏi Face ID / vân tay / mã máy trước thao tác nhạy cảm (mở khoá cửa, tắt báo động).
#[tauri::command]
async fn confirm(app: tauri::AppHandle, reason: String) -> Result<(), String> {
    bio::confirm(&app, &reason)
}

// ---------- sinh trắc học (tauri-plugin-biometry) ----------
// iOS/macOS: mục Keychain có `.userPresence`; Android: khoá Keystore cần xác thực, giải mã qua BiometricPrompt.

#[cfg(any(target_os = "android", target_os = "ios", target_os = "macos"))]
mod bio {
    use tauri_plugin_biometry::{AuthOptions, BiometryExt, DataOptions, GetDataOptions, SetDataOptions};

    const DOMAIN: &str = super::SERVICE;
    pub const CANCELLED: &str = "đã huỷ";
    const NAME: &str = super::BIO_NAME;

    fn err(e: impl std::fmt::Display) -> String {
        let e = e.to_string();
        if e.to_lowercase().contains("cancel") { CANCELLED.into() } else { format!("sinh trắc học: {e}") }
    }

    /// (dùng được không, kiểu: 1 tự chọn (Android), 2 Touch ID, 3 Face ID)
    pub fn status(app: &tauri::AppHandle) -> (bool, u8) {
        app.biometry().status().map(|s| (s.is_available, s.biometry_type as u8)).unwrap_or((false, 0))
    }

    pub fn confirm(app: &tauri::AppHandle, reason: &str) -> Result<(), String> {
        let opts = AuthOptions { allow_device_credential: Some(true), cancel_title: Some("Huỷ".into()), ..Default::default() };
        app.biometry().authenticate(reason.into(), opts).map_err(err)
    }

    pub fn store(app: &tauri::AppHandle, token: &str) -> Result<(), String> {
        let opts = SetDataOptions { domain: DOMAIN.into(), name: NAME.into(), data: token.into() };
        app.biometry().set_data(opts).map_err(err)
    }

    pub fn load(app: &tauri::AppHandle, reason: &str) -> Result<String, String> {
        let opts = GetDataOptions { domain: DOMAIN.into(), name: NAME.into(), reason: reason.into(), cancel_title: Some("Huỷ".into()) };
        app.biometry().get_data(opts).map(|d| d.data).map_err(err)
    }

    pub fn remove(app: &tauri::AppHandle) -> Result<(), String> {
        app.biometry().remove_data(DataOptions { domain: DOMAIN.into(), name: NAME.into() }).map_err(err)
    }
}

#[cfg(not(any(target_os = "android", target_os = "ios", target_os = "macos")))]
mod bio {
    const NO: &str = "máy này không hỗ trợ mở khoá bằng sinh trắc học";
    pub const CANCELLED: &str = "đã huỷ";
    pub fn status(_: &tauri::AppHandle) -> (bool, u8) {
        (false, 0)
    }
    pub fn confirm(_: &tauri::AppHandle, _: &str) -> Result<(), String> {
        Err(NO.into())
    }
    pub fn store(_: &tauri::AppHandle, _: &str) -> Result<(), String> {
        Err(NO.into())
    }
    pub fn load(_: &tauri::AppHandle, _: &str) -> Result<String, String> {
        Err(NO.into())
    }
    pub fn remove(_: &tauri::AppHandle) -> Result<(), String> {
        Ok(())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let mut builder = tauri::Builder::default();
    match tauri_plugin_blec::try_init() {
        Ok(p) => builder = builder.plugin(p),
        Err(e) => eprintln!("Bluetooth không dùng được: {e}"),
    }
    #[cfg(mobile)]
    {
        builder = builder
            .plugin(tauri_plugin_barcode_scanner::init())
            .plugin(tauri_plugin_google_auth::init())
            .plugin(tauri_plugin_passkey::init())
            .plugin(tauri_plugin_haptics::init())
            .plugin(tauri_plugin_geolocation::init())
            .plugin(tauri_plugin_stt::init());
    }
    #[cfg(any(target_os = "android", target_os = "ios", target_os = "macos"))]
    {
        builder = builder
            .plugin(tauri_plugin_auth_session::init())
            .plugin(tauri_plugin_biometry::init());
    }
    #[cfg(target_os = "ios")]
    {
        builder = builder.plugin(tauri_plugin_siwa::init()).plugin(tauri_plugin_mobile_push::init());
    }
    builder = builder.plugin(tauri_plugin_notification::init());
    builder
        .setup(|app| {
            let vault = match vault_init() {
                Ok(()) => true,
                Err(e) => {
                    eprintln!("kho khoá: {e}; token chỉ giữ trong bộ nhớ");
                    false
                }
            };
            let server_file = app.path().app_config_dir()?.join("server.txt");
            let server = std::fs::read_to_string(&server_file).unwrap_or_else(|_| default_server().to_string());
            // Khoá sinh trắc bật: token nằm trong mục sinh trắc, chỉ lấy ra khi mở khoá.
            let bio_file = app.path().app_config_dir()?.join("biometric");
            let bio_on = vault && bio_file.exists();
            let token = if vault && !bio_on { vault_get(TOKEN) } else { None };
            let cloud = Mutex::new(Cloud::new(server.trim(), token));
            let (locked, handle) = (AtomicBool::new(bio_on), app.handle().clone());
            app.manage(Core { cloud, vault, server_file, events: Mutex::new(None), zalo: Mutex::new(None), bio_file, locked, app: handle });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            session,
            set_server,
            auth,
            zalo_begin,
            zalo_finish,
            unlock,
            biometric_set,
            logout,
            api,
            events_start,
            events_stop,
            keys_sync,
            ble_read,
            ble_command,
            ble_provision,
            ble_pair,
            ble_wifi_scan,
            wifi_ssid,
            ble_scan,
            lan_scan,
            cam_test,
            confirm,
            keep_awake
        ])
        .run(tauri::generate_context!())
        .expect("không khởi động được app");
}

#[cfg(test)]
mod tests {
    /// Mục sinh trắc và mục phiên thường phải là hai mục Keychain khác nhau (lỗi "đăng nhập lại mãi", Keychain -25300).
    #[test]
    fn biometric_item_differs_from_session_item() {
        assert_ne!(super::BIO_NAME, super::TOKEN);
        assert_ne!(super::BIO_NAME, super::BLE_KEYS);
    }
}
