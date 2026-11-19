//! Lõi Rust của app iNIX. Giao diện (`ui/`) chỉ gọi các lệnh dưới đây; token đăng nhập và khoá Bluetooth
//! ở lại lõi, cất trong Keychain (iOS, macOS) hoặc Keystore (Android).

mod ble;
mod cloud;

use std::sync::Mutex;

use serde_json::{Map, Value, json};
use tauri::{Emitter, Manager, State};

use cloud::Cloud;

const SERVICE: &str = "vn.inix.smarthome";
const TOKEN: &str = "session";
const BLE_KEYS: &str = "ble-keys";

/// Máy chủ mặc định khi chưa đặt: biến `INIX_CLOUD` lúc dịch, không có thì máy chủ thử trên máy phát triển
/// (giả lập Android thấy máy chủ ở 10.0.2.2).
fn default_server() -> &'static str {
    option_env!("INIX_CLOUD").unwrap_or(if cfg!(target_os = "android") { "http://10.0.2.2:8080" } else { "http://127.0.0.1:8080" })
}

// ---------- kho khoá ----------

fn vault_init() -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let store = apple_native_keyring_store::keychain::Store::new();
    #[cfg(target_os = "ios")]
    let store = apple_native_keyring_store::protected::Store::new();
    #[cfg(target_os = "android")]
    let store = android_native_keyring_store::Store::new();
    #[cfg(any(target_os = "macos", target_os = "ios", target_os = "android"))]
    {
        keyring_core::set_default_store(store.map_err(|e| e.to_string())?);
        Ok(())
    }
    #[cfg(not(any(target_os = "macos", target_os = "ios", target_os = "android")))]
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
}

impl Core {
    fn cloud(&self) -> Cloud {
        self.cloud.lock().unwrap().clone()
    }

    fn set_token(&self, token: Option<String>) {
        if self.vault {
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
fn session(core: State<'_, Core>) -> Value {
    let c = core.cloud();
    json!({"server": c.base, "logged_in": c.token.is_some(), "vault": core.vault})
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

#[tauri::command]
async fn register(core: State<'_, Core>, email: String, password: String, name: String) -> Out {
    let body = json!({"email": email, "password": password, "name": name});
    Ok(reply(core.cloud().request("POST", "/v1/auth/register", Some(&body)).await?))
}

#[tauri::command]
async fn login(core: State<'_, Core>, email: String, password: String) -> Out {
    match core.cloud().login(&email, &password).await? {
        Ok((token, body)) => {
            if core.vault {
                vault_del(BLE_KEYS); // khoá Bluetooth của tài khoản trước không còn giá trị
            }
            core.set_token(Some(token));
            Ok(json!({"status": 200, "body": body}))
        }
        Err(r) => Ok(reply(r)),
    }
}

#[tauri::command]
async fn logout(core: State<'_, Core>) -> Out {
    stop_events(&core);
    let _ = core.cloud().request("POST", "/v1/auth/logout", None).await;
    core.set_token(None);
    if core.vault {
        vault_del(BLE_KEYS);
    }
    Ok(Value::Null)
}

/// Gọi API cho giao diện. Mã 401 nghĩa là phiên hết hạn: xoá token để giao diện về màn đăng nhập.
#[tauri::command]
async fn api(core: State<'_, Core>, method: String, path: String, body: Option<Value>) -> Out {
    if !cloud::allowed(&method, &path) {
        return Err("đường dẫn không được phép".into());
    }
    let r = core.cloud().request(&method, &path, body.as_ref()).await?;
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
fn events_start(app: tauri::AppHandle, core: State<'_, Core>, home: i64) {
    stop_events(&core);
    let cloud = core.cloud();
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
    let c = core.cloud();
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
async fn ble_read(device: String) -> Out {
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
async fn ble_command(device: String, action: String, args: Value) -> Out {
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

/// Nạp Wi-Fi cho bo mới qua Bluetooth; mã nhận trên nhãn là mật khẩu SRP.
#[tauri::command]
async fn ble_provision(device: String, claim_code: String, ssid: String, password: String) -> Out {
    let device = device.trim().to_lowercase();
    let name = format!("iNIX-{}", &device[device.len().saturating_sub(4)..]);
    let mut link = ble::Ble::connect(&name, ble::PROV_SERVICE).await?;
    let r = ble::provision(&mut link, &device, claim_code.trim(), &ssid, &password).await;
    link.close().await;
    r.map(|_| Value::Null)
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
        builder = builder.plugin(tauri_plugin_barcode_scanner::init());
    }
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
            let token = if vault { vault_get(TOKEN) } else { None };
            app.manage(Core { cloud: Mutex::new(Cloud::new(server.trim(), token)), vault, server_file, events: Mutex::new(None) });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            session,
            set_server,
            register,
            login,
            logout,
            api,
            events_start,
            events_stop,
            keys_sync,
            ble_read,
            ble_command,
            ble_provision
        ])
        .run(tauri::generate_context!())
        .expect("không khởi động được app");
}
