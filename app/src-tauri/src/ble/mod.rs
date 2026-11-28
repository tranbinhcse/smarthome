//! Nói chuyện với bo qua Bluetooth LE bằng protocomm của ESP-IDF, Security 2:
//! - điều khiển khi bo mất internet: `esp_local_ctrl` (PROTOCOL.md mục 5), tài khoản SRP = `device_id` + `local_key` hex;
//! - nạp Wi-Fi lần đầu: `wifi_provisioning`, tài khoản SRP = `device_id` + mã nhận trên nhãn.
//!
//! Lớp mã hoá (SRP6a, AES-GCM, protobuf) không phụ thuộc Bluetooth: chạy trên `Transport`, test bằng bo giả `fake`.

pub mod proto;
pub mod srp;
#[cfg(test)]
mod fake;

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use prost::Message;
use serde_json::Value;
use sha2::Sha512;

use proto::*;

/// Một endpoint protocomm: ghi yêu cầu rồi đọc trả lời.
#[allow(async_fn_in_trait)]
pub trait Transport {
    async fn call(&mut self, endpoint: &str, data: &[u8]) -> Result<Vec<u8>, String>;
}

/// Phiên Security 2 đã xác thực. Nonce AES-GCM = 8 byte phiên + bộ đếm 4 byte big-endian, tăng sau mỗi lần
/// mã hoá hoặc giải mã ở cả hai phía (ESP-IDF ≥ 5.4, `sec_patch_ver` = 1); bản cũ dùng nonce cố định.
pub struct Session {
    cipher: Aes256Gcm,
    nonce: [u8; 12],
    counter: bool,
}

impl Session {
    fn step(&mut self) -> Result<(), String> {
        if self.counter {
            let c = u32::from_be_bytes(self.nonce[8..].try_into().unwrap());
            let c = c.checked_add(1).ok_or("phiên Bluetooth đã dùng hết, hãy nối lại")?;
            self.nonce[8..].copy_from_slice(&c.to_be_bytes());
        }
        Ok(())
    }

    pub fn encrypt(&mut self, plain: &[u8]) -> Result<Vec<u8>, String> {
        let out = self.cipher.encrypt(Nonce::from_slice(&self.nonce), plain).map_err(|_| "lỗi mã hoá")?;
        self.step()?;
        Ok(out)
    }

    pub fn decrypt(&mut self, sealed: &[u8]) -> Result<Vec<u8>, String> {
        let out = self.cipher.decrypt(Nonce::from_slice(&self.nonce), sealed).map_err(|_| "bo trả dữ liệu không giải mã được")?;
        self.step()?;
        Ok(out)
    }

    /// Gửi một bản tin đã mã hoá tới `endpoint` và giải mã trả lời.
    pub async fn call<T: Transport, M: Message + Default>(&mut self, t: &mut T, endpoint: &str, req: &impl Message) -> Result<M, String> {
        decode(&self.call_raw(t, endpoint, &req.encode_to_vec()).await?)
    }

    /// Như `call` nhưng bytes vào, bytes ra (endpoint riêng không dùng protobuf, như `inix-pair`).
    pub async fn call_raw<T: Transport>(&mut self, t: &mut T, endpoint: &str, data: &[u8]) -> Result<Vec<u8>, String> {
        let sealed = self.encrypt(data)?;
        let reply = t.call(endpoint, &sealed).await?;
        self.decrypt(&reply)
    }
}

/// Đọc endpoint phiên bản (không mã hoá), trả về có dùng bộ đếm nonce hay không.
/// Dạng: `{"local_ctrl":{"ver":"v1.0","sec_ver":2,"sec_patch_ver":1}}` hoặc `{"prov":{…}}`; màn hình gửi thêm khối `"inix"`.
/// serde_json xếp khoá theo chữ cái, nên lấy khối có `sec_ver` chứ không lấy khối đầu tiên.
pub fn counter_from_version(raw: &[u8]) -> Result<bool, String> {
    let v: Value = serde_json::from_slice(raw).map_err(|_| "bo trả phiên bản lạ")?;
    let info = v.as_object().and_then(|o| o.values().find(|x| x.get("sec_ver").is_some())).ok_or("bo trả phiên bản lạ")?;
    if info["sec_ver"].as_i64() != Some(2) {
        return Err("bo không dùng Security 2".into());
    }
    Ok(info["sec_patch_ver"].as_i64().unwrap_or(0) >= 1)
}

pub const WRONG_KEY: &str = "bo không nhận khoá này (khoá đã đổi hoặc bạn không còn quyền)";

/// Bắt tay Security 2 trên endpoint phiên (`esp_local_ctrl/session` hoặc `prov-session`).
pub async fn handshake<T: Transport>(t: &mut T, endpoint: &str, user: &str, pass: &str, counter: bool) -> Result<Session, String> {
    let g = srp::Group::esp();
    let client = srp::Client::random(&g);
    let cmd0 = SessionData::sec2(
        S2_CMD0,
        Sec2Body::Sc0(S2SessionCmd0 { client_username: user.as_bytes().to_vec(), client_pubkey: client.a_pub.clone() }),
    );
    let resp: SessionData = decode(&t.call(endpoint, &cmd0.encode_to_vec()).await?)?;
    let Some(Sec2Body::Sr0(sr0)) = resp.into_sec2() else { return Err("bo trả lời bắt tay sai dạng".into()) };
    if sr0.status != STATUS_SUCCESS {
        return Err(format!("bo từ chối phiên (mã {})", sr0.status));
    }
    let p = client.proofs::<Sha512>(&g, user, pass, &sr0.device_salt, &sr0.device_pubkey)?;

    // Bo từ chối bằng chứng sai bằng cách báo lỗi ghi (security2.c trả ESP_FAIL), không có bản tin trả lời.
    let cmd1 = SessionData::sec2(S2_CMD1, Sec2Body::Sc1(S2SessionCmd1 { client_proof: p.m }));
    let raw = t.call(endpoint, &cmd1.encode_to_vec()).await.map_err(|e| format!("{WRONG_KEY} ({e})"))?;
    let resp: SessionData = decode(&raw)?;
    let Some(Sec2Body::Sr1(sr1)) = resp.into_sec2() else { return Err("bo trả lời bắt tay sai dạng".into()) };
    if sr1.status != STATUS_SUCCESS {
        return Err(WRONG_KEY.into());
    }
    if sr1.device_proof != p.expect {
        return Err("bo không chứng minh được nó giữ đúng khoá".into());
    }
    let nonce: [u8; 12] = sr1.device_nonce.as_slice().try_into().map_err(|_| "bo gửi nonce sai độ dài")?;
    Ok(Session { cipher: Aes256Gcm::new_from_slice(&p.key[..32]).unwrap(), nonce, counter })
}

// ---------- esp_local_ctrl ----------

/// Dữ liệu gửi khi hỏi phiên bản. ESP-IDF thật trả 0 byte nếu ghi rỗng (đo trên màn iNIX-8373, 28/11/2026), nên làm như
/// công cụ esp_prov của Espressif: gửi "---".
pub const VERSION_PROBE: &[u8] = b"---";
pub const LC_VERSION: &str = "esp_local_ctrl/version";
pub const LC_SESSION: &str = "esp_local_ctrl/session";
pub const LC_CONTROL: &str = "esp_local_ctrl/control";

/// Mở phiên điều khiển tại chỗ với bo. `local_key` (64 hex) dùng nguyên chuỗi làm mật khẩu SRP.
pub async fn local_open<T: Transport>(t: &mut T, device_id: &str, local_key: &str) -> Result<Session, String> {
    let counter = counter_from_version(&t.call(LC_VERSION, VERSION_PROBE).await?)?;
    handshake(t, LC_SESSION, device_id, local_key, counter).await
}

/// Đọc mọi thuộc tính, trả về (tên, giá trị) theo thứ tự chỉ số.
pub async fn local_props<T: Transport>(s: &mut Session, t: &mut T) -> Result<Vec<(String, Vec<u8>)>, String> {
    let req = LocalCtrlMessage { msg: LC_CMD_GET_COUNT, payload: Some(LocalCtrlBody::CmdGetPropCount(Empty {})) };
    let resp: LocalCtrlMessage = s.call(t, LC_CONTROL, &req).await?;
    let Some(LocalCtrlBody::RespGetPropCount(c)) = resp.payload else { return Err("bo trả số thuộc tính sai dạng".into()) };
    let req = LocalCtrlMessage {
        msg: LC_CMD_GET_VALUES,
        payload: Some(LocalCtrlBody::CmdGetPropVals(CmdGetPropertyValues { indices: (0..c.count).collect() })),
    };
    let resp: LocalCtrlMessage = s.call(t, LC_CONTROL, &req).await?;
    let Some(LocalCtrlBody::RespGetPropVals(v)) = resp.payload else { return Err("bo trả thuộc tính sai dạng".into()) };
    if v.status != STATUS_SUCCESS {
        return Err(format!("bo không đọc được thuộc tính (mã {})", v.status));
    }
    Ok(v.props.into_iter().map(|p| (p.name, p.value)).collect())
}

fn prop_json(props: &[(String, Vec<u8>)], name: &str) -> Result<Value, String> {
    let (_, raw) = props.iter().find(|(n, _)| n == name).ok_or_else(|| format!("bo thiếu thuộc tính {name}"))?;
    serde_json::from_slice(raw).map_err(|_| format!("thuộc tính {name} không phải JSON"))
}

/// Đọc `info` và `state` của bo: `{"info":{…},"state":{…}}`.
pub async fn local_read<T: Transport>(s: &mut Session, t: &mut T) -> Result<Value, String> {
    let props = local_props(s, t).await?;
    Ok(serde_json::json!({"info": prop_json(&props, "info")?, "state": prop_json(&props, "state")?}))
}

/// Ghi `cmd` (`{"id","do","args"}`, như mục 4.2 nhưng không có `exp`) rồi đọc lại kết quả `{"id","ok","err"}`.
pub async fn local_command<T: Transport>(s: &mut Session, t: &mut T, action: &str, args: &Value) -> Result<Value, String> {
    let props = local_props(s, t).await?;
    let index = props.iter().position(|(n, _)| n == "cmd").ok_or("bo thiếu thuộc tính cmd")? as u32;
    let id = rand::random::<u32>() >> 1;
    let body = serde_json::json!({"id": id, "do": action, "args": args});
    let req = LocalCtrlMessage {
        msg: LC_CMD_SET_VALUES,
        payload: Some(LocalCtrlBody::CmdSetPropVals(CmdSetPropertyValues {
            props: vec![PropertyValue { index, value: body.to_string().into_bytes() }],
        })),
    };
    let resp: LocalCtrlMessage = s.call(t, LC_CONTROL, &req).await?;
    match resp.payload {
        Some(LocalCtrlBody::RespSetPropVals(r)) if r.status == STATUS_SUCCESS => {}
        _ => return Err("bo không nhận lệnh".into()),
    }
    let req = LocalCtrlMessage {
        msg: LC_CMD_GET_VALUES,
        payload: Some(LocalCtrlBody::CmdGetPropVals(CmdGetPropertyValues { indices: vec![index] })),
    };
    let resp: LocalCtrlMessage = s.call(t, LC_CONTROL, &req).await?;
    let Some(LocalCtrlBody::RespGetPropVals(v)) = resp.payload else { return Err("bo trả kết quả sai dạng".into()) };
    let raw = v.props.first().map(|p| p.value.as_slice()).unwrap_or_default();
    let ack: Value = serde_json::from_slice(raw).map_err(|_| "bo trả kết quả lạ")?;
    if ack["id"].as_u64() != Some(u64::from(id)) {
        return Err("bo trả kết quả của lệnh khác".into());
    }
    Ok(ack)
}

// ---------- nạp Wi-Fi (wifi_provisioning) ----------

pub const PROV_VERSION: &str = "proto-ver";
pub const PROV_SCAN: &str = "prov-scan";
pub const PROV_SESSION: &str = "prov-session";
pub const PROV_CONFIG: &str = "prov-config";
/// Endpoint riêng của màn hình iNIX: `{}` → `{"id","code","online"}`, mã hoá theo phiên (PROTOCOL.md mục 7).
pub const PAIR: &str = "inix-pair";

/// `id` của màn hình iNIX nếu `proto-ver` có `"inix":{"ver":"<id>","cap":["display"]}`; bo cảm biến: None.
pub fn display_of(raw: &[u8]) -> Option<String> {
    let v: Value = serde_json::from_slice(raw).ok()?;
    let inix = &v["inix"];
    if !inix["cap"].as_array()?.iter().any(|c| c == "display") {
        return None;
    }
    inix["ver"].as_str().map(str::to_string)
}

/// Nạp Wi-Fi rồi chờ bo báo nối được (tối đa ~30 giây). `pop` = mã nhận trên nhãn (QR). Luôn bắt tay bằng `pop`:
/// `proto-ver` chưa xác thực, không được để nó chọn mật khẩu (thiết bị giả tên tự xưng màn hình sẽ nhận được Wi-Fi).
pub async fn provision<T: Transport>(t: &mut T, device_id: &str, pop: &str, ssid: &str, pass: &str) -> Result<(), String> {
    let counter = counter_from_version(&t.call(PROV_VERSION, VERSION_PROBE).await?)?;
    let mut s = handshake(t, PROV_SESSION, device_id, pop, counter).await?;
    send_wifi(&mut s, t, ssid, pass).await
}

/// Ghép màn hình iNIX qua Bluetooth, không QR: bắt tay Security 2 với username `<id>-pair`, mật khẩu `<id>` (màn chọn bộ
/// kiểm SRP theo username; `<id>` + setup_code là của luồng QR), hỏi `inix-pair` lấy mã nhận; có `wifi` thì gửi Wi-Fi trong
/// cùng phiên và chờ màn nối. Trả `{"id","code","online"}`; không phải màn hình: `None`.
pub async fn display_pair<T: Transport>(t: &mut T, wifi: Option<(&str, &str)>) -> Result<Option<Value>, String> {
    let ver = t.call(PROV_VERSION, VERSION_PROBE).await?;
    let counter = counter_from_version(&ver)?; // trước display_of: phiên bản hỏng là lỗi, không phải "bo cảm biến"
    let Some(id) = display_of(&ver) else { return Ok(None) };
    let mut s = handshake(t, PROV_SESSION, &format!("{id}-pair"), &id, counter).await?;
    let pair: Value = serde_json::from_slice(&s.call_raw(t, PAIR, b"{}").await?).map_err(|_| "màn hình trả mã ghép lạ")?;
    if let Some((ssid, pass)) = wifi {
        send_wifi(&mut s, t, ssid, pass).await?;
    }
    Ok(Some(pair))
}

/// Mạng Wi-Fi thiết bị dò được (endpoint `prov-scan` của ESP-IDF), để người dùng chọn thay vì gõ tên. `pop`: mã cài đặt
/// (luồng QR); `None` với màn hình ghép không QR (`<id>-pair`, `<id>`). Thiết bị không báo `wifi_scan` trong `cap`: `[]`.
/// Trả `[(ssid, rssi, có mật khẩu)]`, mạnh nhất trước, mỗi tên một lần, bỏ tên rỗng (mạng ẩn).
pub async fn wifi_networks<T: Transport>(t: &mut T, device_id: &str, pop: Option<&str>) -> Result<Vec<(String, i32, bool)>, String> {
    let ver = t.call(PROV_VERSION, VERSION_PROBE).await?;
    let v: Value = serde_json::from_slice(&ver).map_err(|_| "bo trả phiên bản lạ")?;
    let can_scan = v.as_object().is_some_and(|o| o.values().any(|b| b["cap"].as_array().is_some_and(|c| c.iter().any(|x| x == "wifi_scan"))));
    if !can_scan {
        return Ok(Vec::new());
    }
    let counter = counter_from_version(&ver)?;
    let mut s = match (pop, display_of(&ver)) {
        (Some(pop), _) => handshake(t, PROV_SESSION, device_id, pop, counter).await?,
        (None, Some(id)) => handshake(t, PROV_SESSION, &format!("{id}-pair"), &id, counter).await?,
        (None, None) => return Err("cần mã cài đặt của thiết bị".into()),
    };
    let msg = |msg, body| WiFiScanPayload { msg, payload: Some(body), ..Default::default() };
    let start = CmdScanStart { blocking: true, passive: false, group_channels: 0, period_ms: 120 };
    let _: WiFiScanPayload = s.call(t, PROV_SCAN, &msg(SCAN_START, WiFiScanBody::CmdScanStart(start))).await?;
    let mut count = None;
    for _ in 0..30 {
        let r: WiFiScanPayload = s.call(t, PROV_SCAN, &msg(SCAN_STATUS, WiFiScanBody::CmdScanStatus(Empty {}))).await?;
        if let Some(WiFiScanBody::RespScanStatus(st)) = r.payload {
            if st.scan_finished {
                count = Some(st.result_count);
                break;
            }
        }
        tokio::time::sleep(std::time::Duration::from_millis(300)).await;
    }
    let count = count.ok_or("thiết bị dò Wi-Fi quá lâu")?;
    let mut best: std::collections::HashMap<String, (i32, bool)> = std::collections::HashMap::new();
    let mut i = 0;
    while i < count {
        let n = (count - i).min(4);
        let r: WiFiScanPayload = s.call(t, PROV_SCAN, &msg(SCAN_RESULT, WiFiScanBody::CmdScanResult(CmdScanResult { start_index: i, count: n }))).await?;
        let Some(WiFiScanBody::RespScanResult(page)) = r.payload else { return Err("thiết bị trả danh sách Wi-Fi sai dạng".into()) };
        for e in page.entries {
            let name = String::from_utf8_lossy(&e.ssid).trim_end_matches('\0').to_string();
            if !name.is_empty() && best.get(&name).is_none_or(|(r, _)| e.rssi > *r) {
                best.insert(name, (e.rssi, e.auth != 0));
            }
        }
        i += n;
    }
    let mut out: Vec<_> = best.into_iter().map(|(n, (r, s))| (n, r, s)).collect();
    out.sort_by(|a, b| b.1.cmp(&a.1).then(a.0.cmp(&b.0)));
    Ok(out)
}

async fn send_wifi<T: Transport>(s: &mut Session, t: &mut T, ssid: &str, pass: &str) -> Result<(), String> {
    let set = WiFiConfigPayload {
        msg: WIFI_CMD_SET_CONFIG,
        payload: Some(WiFiConfigBody::CmdSetConfig(CmdSetConfig {
            ssid: ssid.as_bytes().to_vec(),
            passphrase: pass.as_bytes().to_vec(),
            ..Default::default()
        })),
    };
    let r: WiFiConfigPayload = s.call(t, PROV_CONFIG, &set).await?;
    if !matches!(r.payload, Some(WiFiConfigBody::RespSetConfig(RespStatus { status: STATUS_SUCCESS }))) {
        return Err("thiết bị không nhận cấu hình Wi-Fi".into());
    }
    let apply = WiFiConfigPayload { msg: WIFI_CMD_APPLY_CONFIG, payload: Some(WiFiConfigBody::CmdApplyConfig(Empty {})) };
    let r: WiFiConfigPayload = s.call(t, PROV_CONFIG, &apply).await?;
    if !matches!(r.payload, Some(WiFiConfigBody::RespApplyConfig(RespStatus { status: STATUS_SUCCESS }))) {
        return Err("thiết bị không áp dụng được cấu hình Wi-Fi".into());
    }
    for _ in 0..30 {
        let get = WiFiConfigPayload { msg: WIFI_CMD_GET_STATUS, payload: Some(WiFiConfigBody::CmdGetStatus(Empty {})) };
        let r: WiFiConfigPayload = s.call(t, PROV_CONFIG, &get).await?;
        let Some(WiFiConfigBody::RespGetStatus(st)) = r.payload else { return Err("thiết bị trả trạng thái Wi-Fi sai dạng".into()) };
        match st.sta_state {
            STA_CONNECTED => return Ok(()),
            STA_FAILED => {
                return Err(match st.state {
                    Some(proto::WifiState::FailReason(FAIL_AUTH)) => "sai mật khẩu Wi-Fi".into(),
                    Some(proto::WifiState::FailReason(_)) => "thiết bị không thấy mạng Wi-Fi này".into(),
                    _ => "thiết bị không nối được Wi-Fi".into(),
                });
            }
            _ => tokio::time::sleep(std::time::Duration::from_secs(1)).await,
        }
    }
    Err("hết thời gian chờ thiết bị nối Wi-Fi".into())
}

// ---------- Bluetooth thật (tauri-plugin-blec) ----------

/// Dịch vụ GATT `esp_local_ctrl` của bo iNIX (đề xuất cho firmware, xem app/README.md).
pub const LOCAL_SERVICE: uuid::Uuid = uuid::uuid!("76750145-8de7-4421-a193-d499dcc3b6ad");
/// Dịch vụ GATT mặc định của `wifi_provisioning` (scheme_ble.c).
pub const PROV_SERVICE: uuid::Uuid = uuid::uuid!("1775244d-6b43-439b-877c-060f2d9bed07");

/// UUID đặc tính của endpoint: UUID dịch vụ với byte 12–13 (dạng LSB trước) thay bằng mã 16 bit
/// (protocomm_nimble.c), tức nhóm 4 hex đầu sau 4 hex đầu tiên trong dạng chuỗi.
pub fn endpoint_uuid(service: uuid::Uuid, short: u16) -> uuid::Uuid {
    let mut b = *service.as_bytes();
    b[2..4].copy_from_slice(&short.to_be_bytes());
    uuid::Uuid::from_bytes(b)
}

fn short_of(endpoint: &str) -> Option<u16> {
    Some(match endpoint {
        LC_VERSION => 0xFF50,
        LC_SESSION => 0xFF51,
        LC_CONTROL => 0xFF52,
        PROV_SCAN => 0xFF50,
        PROV_SESSION => 0xFF51,
        PROV_CONFIG => 0xFF52,
        PROV_VERSION => 0xFF53,
        PAIR => 0xFF54,
        _ => return None,
    })
}

/// Mọi thiết bị BLE nghe được trong 8 giây (theo địa chỉ, bản tin mới nhất).
pub async fn sweep() -> Result<Vec<tauri_plugin_blec::models::BleDevice>, String> {
    use tauri_plugin_blec::models::ScanFilter;
    if !tauri_plugin_blec::check_permissions(true).await.map_err(ble_err)? {
        return Err("chưa được cấp quyền Bluetooth".into());
    }
    let h = tauri_plugin_blec::get_handler().map_err(ble_err)?;
    let (tx, mut rx) = tokio::sync::mpsc::channel(16);
    h.discover(Some(tx), 8_000, ScanFilter::None, false).await.map_err(ble_err)?;
    let mut seen = std::collections::HashMap::new();
    let _ = tokio::time::timeout(std::time::Duration::from_secs(9), async {
        while let Some(list) = rx.recv().await {
            for d in list {
                seen.insert(d.address.clone(), d);
            }
        }
    })
    .await;
    let _ = h.stop_scan().await;
    Ok(seen.into_values().collect())
}

/// Thiết bị Tuya đang chờ ghép phát BLE: dịch vụ 0xFD50 (mã Bluetooth SIG của Tuya) hoặc 0xA201 (bản cũ), mã hãng 0x07D0,
/// hoặc tên "TUYA…". Dữ liệu dịch vụ có mã sản phẩm: 4 byte đầu (byte thứ tư = độ dài) rồi chuỗi ASCII, ví dụ
/// `43 04 00 10` + "key7mapd9sdpyyf9" (bắt được thật trên Mac ngày 20/11/2026). Không phải Tuya: None.
pub fn tuya_of(d: &tauri_plugin_blec::models::BleDevice) -> Option<Value> {
    let svc = |s: u16| uuid::Uuid::from_u128(((s as u128) << 96) | 0x0000_1000_8000_0080_5F9B_34FB);
    let ids = [svc(0xFD50), svc(0xA201)];
    let data = ids.iter().find_map(|u| d.service_data.get(u));
    let tuya = data.is_some()
        || d.services.iter().any(|u| ids.contains(u))
        || d.manufacturer_data.contains_key(&0x07D0)
        || d.name.starts_with("TUYA");
    if !tuya {
        return None;
    }
    let product = data.and_then(|b| {
        let p = b.get(4..4 + *b.get(3)? as usize)?;
        (!p.is_empty() && p.iter().all(u8::is_ascii_alphanumeric)).then(|| String::from_utf8_lossy(p).into_owned())
    });
    Some(serde_json::json!({"name": d.name, "rssi": d.rssi.unwrap_or(-100), "product": product}))
}

pub struct Ble {
    address: String,
    service: uuid::Uuid,
}

impl Transport for Ble {
    async fn call(&mut self, endpoint: &str, data: &[u8]) -> Result<Vec<u8>, String> {
        use tauri_plugin_blec::models::WriteType;
        let h = tauri_plugin_blec::get_handler().map_err(ble_err)?;
        let c = endpoint_uuid(self.service, short_of(endpoint).ok_or("endpoint lạ")?);
        h.send_data_to(&self.address, c, Some(self.service), data, WriteType::WithResponse).await.map_err(ble_err)?;
        h.recv_data_from(&self.address, c, Some(self.service)).await.map_err(ble_err)
    }
}

fn ble_err(e: tauri_plugin_blec::Error) -> String {
    match e {
        tauri_plugin_blec::Error::HandlerNotInitialized | tauri_plugin_blec::Error::NoAdapters => {
            "máy này không có Bluetooth hoặc Bluetooth chưa sẵn sàng".into()
        }
        e => format!("lỗi Bluetooth: {e}"),
    }
}

impl Ble {
    /// Quét tìm bo theo tên quảng bá (`iNIX-xxxx`) rồi nối. Bo phải ở trong tầm Bluetooth.
    pub async fn connect(ble_name: &str, service: uuid::Uuid) -> Result<Ble, String> {
        use tauri_plugin_blec::models::ScanFilter;
        if !tauri_plugin_blec::check_permissions(true).await.map_err(ble_err)? {
            return Err("chưa được cấp quyền Bluetooth".into());
        }
        let h = tauri_plugin_blec::get_handler().map_err(ble_err)?;
        let (tx, mut rx) = tokio::sync::mpsc::channel(16);
        h.discover(Some(tx), 10_000, ScanFilter::None, false).await.map_err(ble_err)?;
        let found = tokio::time::timeout(std::time::Duration::from_secs(11), async {
            while let Some(list) = rx.recv().await {
                if let Some(d) = list.into_iter().find(|d| d.name == ble_name) {
                    return Some(d.address);
                }
            }
            None
        })
        .await
        .ok()
        .flatten();
        let _ = h.stop_scan().await;
        let address = found.ok_or_else(|| format!("không thấy {ble_name} quanh đây; hãy lại gần thiết bị"))?;
        h.connect(&address, tauri_plugin_blec::OnDisconnectHandler::None, false).await.map_err(ble_err)?;
        Ok(Ble { address, service })
    }

    pub async fn close(self) {
        if let Ok(h) = tauri_plugin_blec::get_handler() {
            let _ = h.disconnect_device(&self.address).await;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn dev(name: &str, services: &[u16], data: &[(u16, &[u8])], company: Option<u16>) -> tauri_plugin_blec::models::BleDevice {
        let u = |s: u16| uuid::Uuid::from_u128(((s as u128) << 96) | 0x0000_1000_8000_0080_5F9B_34FB);
        tauri_plugin_blec::models::BleDevice {
            address: "aa".into(),
            name: name.into(),
            is_connected: false,
            is_bonded: false,
            manufacturer_data: company.map(|c| (c, vec![1, 2])).into_iter().collect(),
            service_data: data.iter().map(|(s, b)| (u(*s), b.to_vec())).collect(),
            services: services.iter().map(|s| u(*s)).collect(),
            rssi: Some(-60),
            tx_power_level: None,
        }
    }

    #[test]
    fn tuya_advertisements_are_recognised() {
        // Bản tin thật: FD50 + mã sản phẩm.
        let real = b"\x43\x04\x00\x10key7mapd9sdpyyf9";
        let v = tuya_of(&dev("", &[0xFD50], &[(0xFD50, real)], None)).unwrap();
        assert_eq!(v["product"], "key7mapd9sdpyyf9");
        // Mỗi dấu hiệu một mình cũng đủ (tập dấu hiệu: FD50, A201 trong dịch vụ hoặc dữ liệu, mã hãng 0x07D0, tên TUYA).
        for d in [dev("", &[0xFD50], &[], None), dev("", &[0xA201], &[], None), dev("", &[], &[(0xA201, &[0, 0, 0, 0])], None),
            dev("", &[], &[], Some(0x07D0)), dev("TUYA_", &[], &[], None)] {
            assert_eq!(tuya_of(&d).unwrap()["product"], Value::Null);
        }
        // Không phải Tuya, và dữ liệu hỏng (độ dài vượt, ký tự lạ) không thành mã sản phẩm.
        assert!(tuya_of(&dev("Bình iPhone", &[0x180F], &[], Some(0x004C))).is_none());
        assert_eq!(tuya_of(&dev("", &[], &[(0xFD50, b"\x43\x04\x00\x20key")], None)).unwrap()["product"], Value::Null);
        assert_eq!(tuya_of(&dev("", &[], &[(0xFD50, b"\x43\x04\x00\x03k\"<")], None)).unwrap()["product"], Value::Null);
    }

    #[test]
    fn endpoint_uuids_follow_espressif_layout() {
        // Ví dụ của ESP-IDF: dịch vụ 021a9004-… → prov-session 021aff51-….
        let svc = uuid::uuid!("021a9004-0382-4aea-bff4-6b3f1c5adfb4");
        assert_eq!(endpoint_uuid(svc, 0xFF51), uuid::uuid!("021aff51-0382-4aea-bff4-6b3f1c5adfb4"));
        // inix-pair của màn hình: 0xFF54 trên dịch vụ nạp Wi-Fi (display/tools/ble_pair.py).
        assert_eq!(endpoint_uuid(PROV_SERVICE, short_of(PAIR).unwrap()), uuid::uuid!("1775ff54-6b43-439b-877c-060f2d9bed07"));
    }

    #[test]
    fn version_parsing() {
        assert!(counter_from_version(br#"{"local_ctrl":{"ver":"v1.0","sec_ver":2,"sec_patch_ver":1}}"#).unwrap());
        assert!(!counter_from_version(br#"{"prov":{"ver":"v1.1","sec_ver":2,"cap":["wifi_scan"]}}"#).unwrap());
        assert!(counter_from_version(br#"{"local_ctrl":{"ver":"v1.0","sec_ver":1,"sec_patch_ver":0}}"#).is_err());
        // Màn hình iNIX (display/main/prov.c) gửi thêm khối "inix" cạnh "prov"; serde_json xếp khoá theo chữ cái nên "inix"
        // đứng trước: phải lấy đúng khối có sec_ver, không lấy khối đầu tiên.
        let panel = br#"{"prov":{"ver":"v1.1","sec_ver":2,"sec_patch_ver":1,"cap":[]},"inix":{"ver":"ix7k2m9q4w1zte","cap":["display"]}}"#;
        assert!(counter_from_version(panel).unwrap());
        assert_eq!(display_of(panel).as_deref(), Some("ix7k2m9q4w1zte"));
        assert_eq!(display_of(br#"{"prov":{"ver":"v1.1","sec_ver":2,"cap":[]}}"#), None);
        assert_eq!(display_of(br#"{"prov":{"sec_ver":2},"inix":{"ver":"ixabc","cap":["wifi"]}}"#), None);
    }
}
