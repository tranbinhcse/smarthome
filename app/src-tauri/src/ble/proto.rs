//! Các bản tin protobuf của protocomm (ESP-IDF) mà app cần, viết tay bằng `prost` derive theo đúng số trường của
//! `protocomm/proto/{session,sec2,constants}.proto`, `esp_local_ctrl/proto/esp_local_ctrl.proto`,
//! `wifi_provisioning/proto/{wifi_config,wifi_constants}.proto`. Trường enum để `int32` (cùng dạng varint).

use prost::{Message, Oneof};

pub const SEC_SCHEME2: i32 = 2;
pub const STATUS_SUCCESS: i32 = 0;

#[derive(Clone, PartialEq, Message)]
pub struct Empty {}

// ---------- session.proto, sec2.proto ----------

#[derive(Clone, PartialEq, Message)]
pub struct SessionData {
    #[prost(int32, tag = "2")]
    pub sec_ver: i32,
    #[prost(oneof = "SessionProto", tags = "12")]
    pub proto: Option<SessionProto>,
}

#[derive(Clone, PartialEq, Oneof)]
pub enum SessionProto {
    #[prost(message, tag = "12")]
    Sec2(Sec2Payload),
}

pub const S2_CMD0: i32 = 0;
#[cfg(test)]
pub const S2_RESP0: i32 = 1;
pub const S2_CMD1: i32 = 2;
#[cfg(test)]
pub const S2_RESP1: i32 = 3;

#[derive(Clone, PartialEq, Message)]
pub struct Sec2Payload {
    #[prost(int32, tag = "1")]
    pub msg: i32,
    #[prost(oneof = "Sec2Body", tags = "20, 21, 22, 23")]
    pub payload: Option<Sec2Body>,
}

#[derive(Clone, PartialEq, Oneof)]
pub enum Sec2Body {
    #[prost(message, tag = "20")]
    Sc0(S2SessionCmd0),
    #[prost(message, tag = "21")]
    Sr0(S2SessionResp0),
    #[prost(message, tag = "22")]
    Sc1(S2SessionCmd1),
    #[prost(message, tag = "23")]
    Sr1(S2SessionResp1),
}

#[derive(Clone, PartialEq, Message)]
pub struct S2SessionCmd0 {
    #[prost(bytes = "vec", tag = "1")]
    pub client_username: Vec<u8>,
    #[prost(bytes = "vec", tag = "2")]
    pub client_pubkey: Vec<u8>,
}

#[derive(Clone, PartialEq, Message)]
pub struct S2SessionResp0 {
    #[prost(int32, tag = "1")]
    pub status: i32,
    #[prost(bytes = "vec", tag = "2")]
    pub device_pubkey: Vec<u8>,
    #[prost(bytes = "vec", tag = "3")]
    pub device_salt: Vec<u8>,
}

#[derive(Clone, PartialEq, Message)]
pub struct S2SessionCmd1 {
    #[prost(bytes = "vec", tag = "1")]
    pub client_proof: Vec<u8>,
}

#[derive(Clone, PartialEq, Message)]
pub struct S2SessionResp1 {
    #[prost(int32, tag = "1")]
    pub status: i32,
    #[prost(bytes = "vec", tag = "2")]
    pub device_proof: Vec<u8>,
    #[prost(bytes = "vec", tag = "3")]
    pub device_nonce: Vec<u8>,
}

impl SessionData {
    pub fn sec2(msg: i32, body: Sec2Body) -> SessionData {
        SessionData { sec_ver: SEC_SCHEME2, proto: Some(SessionProto::Sec2(Sec2Payload { msg, payload: Some(body) })) }
    }

    pub fn into_sec2(self) -> Option<Sec2Body> {
        match self.proto? {
            SessionProto::Sec2(p) => p.payload,
        }
    }
}

// ---------- esp_local_ctrl.proto ----------

pub const LC_CMD_GET_COUNT: i32 = 0;
pub const LC_CMD_GET_VALUES: i32 = 4;
pub const LC_CMD_SET_VALUES: i32 = 6;

#[derive(Clone, PartialEq, Message)]
pub struct LocalCtrlMessage {
    #[prost(int32, tag = "1")]
    pub msg: i32,
    #[prost(oneof = "LocalCtrlBody", tags = "10, 11, 12, 13, 14, 15")]
    pub payload: Option<LocalCtrlBody>,
}

#[derive(Clone, PartialEq, Oneof)]
pub enum LocalCtrlBody {
    #[prost(message, tag = "10")]
    CmdGetPropCount(Empty),
    #[prost(message, tag = "11")]
    RespGetPropCount(RespGetPropertyCount),
    #[prost(message, tag = "12")]
    CmdGetPropVals(CmdGetPropertyValues),
    #[prost(message, tag = "13")]
    RespGetPropVals(RespGetPropertyValues),
    #[prost(message, tag = "14")]
    CmdSetPropVals(CmdSetPropertyValues),
    #[prost(message, tag = "15")]
    RespSetPropVals(RespStatus),
}

#[derive(Clone, PartialEq, Message)]
pub struct RespGetPropertyCount {
    #[prost(int32, tag = "1")]
    pub status: i32,
    #[prost(uint32, tag = "2")]
    pub count: u32,
}

#[derive(Clone, PartialEq, Message)]
pub struct PropertyInfo {
    #[prost(int32, tag = "1")]
    pub status: i32,
    #[prost(string, tag = "2")]
    pub name: String,
    #[prost(uint32, tag = "3")]
    pub r#type: u32,
    #[prost(uint32, tag = "4")]
    pub flags: u32,
    #[prost(bytes = "vec", tag = "5")]
    pub value: Vec<u8>,
}

#[derive(Clone, PartialEq, Message)]
pub struct CmdGetPropertyValues {
    #[prost(uint32, repeated, tag = "1")]
    pub indices: Vec<u32>,
}

#[derive(Clone, PartialEq, Message)]
pub struct RespGetPropertyValues {
    #[prost(int32, tag = "1")]
    pub status: i32,
    #[prost(message, repeated, tag = "2")]
    pub props: Vec<PropertyInfo>,
}

#[derive(Clone, PartialEq, Message)]
pub struct PropertyValue {
    #[prost(uint32, tag = "1")]
    pub index: u32,
    #[prost(bytes = "vec", tag = "2")]
    pub value: Vec<u8>,
}

#[derive(Clone, PartialEq, Message)]
pub struct CmdSetPropertyValues {
    #[prost(message, repeated, tag = "1")]
    pub props: Vec<PropertyValue>,
}

#[derive(Clone, PartialEq, Message)]
pub struct RespStatus {
    #[prost(int32, tag = "1")]
    pub status: i32,
}

// ---------- wifi_config.proto, wifi_constants.proto ----------

pub const WIFI_CMD_GET_STATUS: i32 = 0;
pub const WIFI_CMD_SET_CONFIG: i32 = 2;
pub const WIFI_CMD_APPLY_CONFIG: i32 = 4;

pub const STA_CONNECTED: i32 = 0;
pub const STA_FAILED: i32 = 3;
pub const FAIL_AUTH: i32 = 0;

#[derive(Clone, PartialEq, Message)]
pub struct WiFiConfigPayload {
    #[prost(int32, tag = "1")]
    pub msg: i32,
    #[prost(oneof = "WiFiConfigBody", tags = "10, 11, 12, 13, 14, 15")]
    pub payload: Option<WiFiConfigBody>,
}

#[derive(Clone, PartialEq, Oneof)]
pub enum WiFiConfigBody {
    #[prost(message, tag = "10")]
    CmdGetStatus(Empty),
    #[prost(message, tag = "11")]
    RespGetStatus(RespGetStatus),
    #[prost(message, tag = "12")]
    CmdSetConfig(CmdSetConfig),
    #[prost(message, tag = "13")]
    RespSetConfig(RespStatus),
    #[prost(message, tag = "14")]
    CmdApplyConfig(Empty),
    #[prost(message, tag = "15")]
    RespApplyConfig(RespStatus),
}

#[derive(Clone, PartialEq, Message)]
pub struct RespGetStatus {
    #[prost(int32, tag = "1")]
    pub status: i32,
    #[prost(int32, tag = "2")]
    pub sta_state: i32,
    #[prost(oneof = "WifiState", tags = "10, 11, 12")]
    pub state: Option<WifiState>,
}

#[derive(Clone, PartialEq, Oneof)]
pub enum WifiState {
    #[prost(int32, tag = "10")]
    FailReason(i32),
    #[prost(message, tag = "11")]
    Connected(WifiConnectedState),
    #[prost(message, tag = "12")]
    AttemptFailed(WifiAttemptFailed),
}

#[derive(Clone, PartialEq, Message)]
pub struct WifiConnectedState {
    #[prost(string, tag = "1")]
    pub ip4_addr: String,
    #[prost(int32, tag = "2")]
    pub auth_mode: i32,
    #[prost(bytes = "vec", tag = "3")]
    pub ssid: Vec<u8>,
    #[prost(bytes = "vec", tag = "4")]
    pub bssid: Vec<u8>,
    #[prost(int32, tag = "5")]
    pub channel: i32,
}

#[derive(Clone, PartialEq, Message)]
pub struct WifiAttemptFailed {
    #[prost(uint32, tag = "1")]
    pub attempts_remaining: u32,
}

#[derive(Clone, PartialEq, Message)]
pub struct CmdSetConfig {
    #[prost(bytes = "vec", tag = "1")]
    pub ssid: Vec<u8>,
    #[prost(bytes = "vec", tag = "2")]
    pub passphrase: Vec<u8>,
    #[prost(bytes = "vec", tag = "3")]
    pub bssid: Vec<u8>,
    #[prost(int32, tag = "4")]
    pub channel: i32,
}

pub fn decode<M: Message + Default>(b: &[u8]) -> Result<M, String> {
    M::decode(b).map_err(|e| format!("bo trả dữ liệu lạ: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Byte tự dựng theo đặc tả mã hoá protobuf (không qua prost) để chắc số trường đúng.
    #[test]
    fn wire_layout() {
        let cmd0 = SessionData::sec2(S2_CMD0, Sec2Body::Sc0(S2SessionCmd0 { client_username: b"u".to_vec(), client_pubkey: vec![7] }));
        // sec_ver=2 (10 02), sec2 #12 len 9 (62 09): msg=0 bỏ qua, sc0 #20 len 6 (a2 01 06): username #1 "u", pubkey #2 [7].
        assert_eq!(cmd0.encode_to_vec(), [0x10, 0x02, 0x62, 0x09, 0xa2, 0x01, 0x06, 0x0a, 0x01, b'u', 0x12, 0x01, 0x07]);

        let get = LocalCtrlMessage { msg: LC_CMD_GET_VALUES, payload: Some(LocalCtrlBody::CmdGetPropVals(CmdGetPropertyValues { indices: vec![1] })) };
        // msg=4 (08 04), #12 len 3 (62 03): indices #1 packed len 1 (0a 01 01).
        assert_eq!(get.encode_to_vec(), [0x08, 0x04, 0x62, 0x03, 0x0a, 0x01, 0x01]);

        let status = WiFiConfigPayload { msg: WIFI_CMD_GET_STATUS, payload: Some(WiFiConfigBody::CmdGetStatus(Empty {})) };
        // msg=0 bỏ qua, #10 rỗng (52 00).
        assert_eq!(status.encode_to_vec(), [0x52, 0x00]);
    }
}

// ---------- wifi_scan.proto (ESP-IDF wifi_provisioning, endpoint `prov-scan`) ----------

pub const SCAN_START: i32 = 0;
pub const SCAN_STATUS: i32 = 2;
pub const SCAN_RESULT: i32 = 4;

#[derive(Clone, PartialEq, Message)]
pub struct WiFiScanPayload {
    #[prost(int32, tag = "1")]
    pub msg: i32,
    #[prost(int32, tag = "2")]
    pub status: i32,
    #[prost(oneof = "WiFiScanBody", tags = "10, 11, 12, 13, 14, 15")]
    pub payload: Option<WiFiScanBody>,
}

#[derive(Clone, PartialEq, Oneof)]
pub enum WiFiScanBody {
    #[prost(message, tag = "10")]
    CmdScanStart(CmdScanStart),
    #[prost(message, tag = "11")]
    RespScanStart(Empty),
    #[prost(message, tag = "12")]
    CmdScanStatus(Empty),
    #[prost(message, tag = "13")]
    RespScanStatus(RespScanStatus),
    #[prost(message, tag = "14")]
    CmdScanResult(CmdScanResult),
    #[prost(message, tag = "15")]
    RespScanResult(RespScanResult),
}

#[derive(Clone, PartialEq, Message)]
pub struct CmdScanStart {
    #[prost(bool, tag = "1")]
    pub blocking: bool,
    #[prost(bool, tag = "2")]
    pub passive: bool,
    #[prost(uint32, tag = "3")]
    pub group_channels: u32,
    #[prost(uint32, tag = "4")]
    pub period_ms: u32,
}

#[derive(Clone, PartialEq, Message)]
pub struct RespScanStatus {
    #[prost(bool, tag = "1")]
    pub scan_finished: bool,
    #[prost(uint32, tag = "2")]
    pub result_count: u32,
}

#[derive(Clone, PartialEq, Message)]
pub struct CmdScanResult {
    #[prost(uint32, tag = "1")]
    pub start_index: u32,
    #[prost(uint32, tag = "2")]
    pub count: u32,
}

#[derive(Clone, PartialEq, Message)]
pub struct WiFiScanResult {
    #[prost(bytes = "vec", tag = "1")]
    pub ssid: Vec<u8>,
    #[prost(uint32, tag = "2")]
    pub channel: u32,
    #[prost(int32, tag = "3")]
    pub rssi: i32,
    #[prost(bytes = "vec", tag = "4")]
    pub bssid: Vec<u8>,
    /// 0 = mạng mở, khác 0 = có mật khẩu (WifiAuthMode).
    #[prost(int32, tag = "5")]
    pub auth: i32,
}

#[derive(Clone, PartialEq, Message)]
pub struct RespScanResult {
    #[prost(message, repeated, tag = "1")]
    pub entries: Vec<WiFiScanResult>,
}
