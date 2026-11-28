//! Bo giả cho test: phía thiết bị của protocomm Security 2 chép theo `esp_srp.c` và `security2.c` của ESP-IDF
//! (chỉ giữ salt + verifier, không biết mật khẩu; B không đệm; nonce = 8 byte phiên + bộ đếm từ 1),
//! cùng `esp_local_ctrl` với ba thuộc tính `info`, `state`, `cmd` và `wifi_provisioning`.

use aes_gcm::aead::{Aead, KeyInit};
use aes_gcm::{Aes256Gcm, Nonce};
use num_bigint::BigUint;
use prost::Message;
use sha2::{Digest, Sha512};

use super::proto::*;
use super::srp::{self, Group};
use super::*;

fn sha(parts: &[&[u8]]) -> Vec<u8> {
    let mut d = Sha512::new();
    for p in parts {
        d.update(p);
    }
    d.finalize().to_vec()
}

pub struct FakeBoard {
    user: String,
    salt: Vec<u8>,
    v: BigUint,
    b: BigUint,
    a_bytes: Vec<u8>,
    b_bytes: Vec<u8>,
    key: Vec<u8>,
    iv: [u8; 12],
    patch: bool,
    pub props: Vec<(String, Vec<u8>)>,
    pub wifi: Option<(String, String)>,
    /// Màn hình: (id, mã nhận, đã có Internet) trả qua `inix-pair`.
    pair: Option<(String, String, bool)>,
    /// Tài khoản SRP khác, chọn theo username ở lệnh bắt tay đầu (màn hình có hai).
    others: Vec<(String, Vec<u8>, BigUint)>,
    /// Mạng dò được (`prov-scan`); rỗng = thiết bị không báo `wifi_scan`.
    pub scan: Vec<(String, i32, i32)>,
}

impl FakeBoard {
    /// Màn hình iNIX (display/main/prov.c): luồng QR như bo (`<id>`, setup_code); đường không QR (`<id>-pair`, `<id>`);
    /// `proto-ver` có khối `inix`.
    pub fn display(id: &str, code: &str, online: bool) -> FakeBoard {
        let g = Group::esp();
        let (s1, s2) = (rand::random::<[u8; 16]>(), rand::random::<[u8; 16]>());
        let mut b = FakeBoard::new(id, &s1, srp::verifier::<Sha512>(&g, &s1, id, code));
        let user = format!("{id}-pair");
        let v = srp::verifier::<Sha512>(&g, &s2, &user, id);
        b.others.push((user, s2.to_vec(), v));
        b.pair = Some((id.into(), code.into(), online));
        b
    }

    pub fn new(user: &str, salt: &[u8], verifier: BigUint) -> FakeBoard {
        FakeBoard {
            user: user.into(),
            salt: salt.to_vec(),
            v: verifier,
            b: BigUint::from_bytes_be(&rand::random::<[u8; 32]>()),
            a_bytes: vec![],
            b_bytes: vec![],
            key: vec![],
            iv: [0; 12],
            patch: true,
            props: vec![
                ("info".into(), br#"{"id":"ixtest","model":"sensor","fw":"0.1.0","online":false,"key_ver":3}"#.to_vec()),
                ("state".into(), br#"{"co2":612,"nhiet_do":29.5}"#.to_vec()),
                ("cmd".into(), b"{}".to_vec()),
            ],
            wifi: None,
            pair: None,
            others: vec![],
            scan: vec![],
        }
    }

    /// Bo dùng ESP-IDF cũ: nonce cố định, `sec_patch_ver` = 0.
    pub fn old_idf(mut self) -> FakeBoard {
        self.patch = false;
        self
    }

    fn step(&mut self) {
        if self.patch {
            let c = u32::from_be_bytes(self.iv[8..].try_into().unwrap()) + 1;
            self.iv[8..].copy_from_slice(&c.to_be_bytes());
        }
    }

    fn open(&mut self, sealed: &[u8]) -> Result<Vec<u8>, String> {
        let c = Aes256Gcm::new_from_slice(&self.key[..32]).unwrap();
        let out = c.decrypt(Nonce::from_slice(&self.iv), sealed).map_err(|_| "bo giả: không giải mã được")?;
        self.step();
        Ok(out)
    }

    fn seal(&mut self, plain: &[u8]) -> Vec<u8> {
        let c = Aes256Gcm::new_from_slice(&self.key[..32]).unwrap();
        let out = c.encrypt(Nonce::from_slice(&self.iv), plain).unwrap();
        self.step();
        out
    }

    fn session(&mut self, data: &[u8]) -> Result<Vec<u8>, String> {
        let g = Group::esp();
        let req = SessionData::decode(data).map_err(|e| e.to_string())?;
        match req.into_sec2() {
            Some(Sec2Body::Sc0(c0)) => {
                // Đổi sang tài khoản khớp username (một phiên protocomm chỉ có một verifier, chọn trước khi gửi B).
                if let Some(i) = self.others.iter().position(|(u, _, _)| u.as_bytes() == c0.client_username) {
                    let cur = (std::mem::take(&mut self.user), std::mem::take(&mut self.salt), std::mem::take(&mut self.v));
                    (self.user, self.salt, self.v) = std::mem::replace(&mut self.others[i], cur);
                }
                if c0.client_username != self.user.as_bytes() {
                    return Err("bo giả: sai username".into());
                }
                self.a_bytes = c0.client_pubkey;
                let k = srp::k::<Sha512>(&g);
                let b_pub = (k * &self.v + g.g.modpow(&self.b, &g.n)) % &g.n;
                self.b_bytes = b_pub.to_bytes_be();
                let sr0 = S2SessionResp0 { status: 0, device_pubkey: self.b_bytes.clone(), device_salt: self.salt.clone() };
                Ok(SessionData::sec2(S2_RESP0, Sec2Body::Sr0(sr0)).encode_to_vec())
            }
            Some(Sec2Body::Sc1(c1)) => {
                let a_pub = BigUint::from_bytes_be(&self.a_bytes);
                let u = srp::u::<Sha512>(&g, &a_pub, &BigUint::from_bytes_be(&self.b_bytes));
                let s = (a_pub * self.v.modpow(&u, &g.n)).modpow(&self.b, &g.n);
                self.key = sha(&[&s.to_bytes_be()]);
                let hng: Vec<u8> = sha(&[&g.pad(&g.n)]).iter().zip(sha(&[&g.pad(&g.g)])).map(|(a, b)| a ^ b).collect();
                let m = sha(&[&hng, &sha(&[self.user.as_bytes()]), &self.salt, &self.a_bytes, &self.b_bytes, &self.key]);
                if m != c1.client_proof {
                    return Err("bo giả: bằng chứng sai".into()); // security2.c: ESP_FAIL, không trả lời
                }
                let proof = sha(&[&self.a_bytes, &m, &self.key]);
                self.iv[..8].copy_from_slice(&rand::random::<[u8; 8]>());
                self.iv[8..].copy_from_slice(&1u32.to_be_bytes());
                let sr1 = S2SessionResp1 { status: 0, device_proof: proof, device_nonce: self.iv.to_vec() };
                Ok(SessionData::sec2(S2_RESP1, Sec2Body::Sr1(sr1)).encode_to_vec())
            }
            _ => Err("bo giả: bản tin phiên lạ".into()),
        }
    }

    fn control(&mut self, req: LocalCtrlMessage) -> LocalCtrlMessage {
        let (msg, body) = match req.payload {
            Some(LocalCtrlBody::CmdGetPropCount(_)) => {
                (1, LocalCtrlBody::RespGetPropCount(RespGetPropertyCount { status: 0, count: self.props.len() as u32 }))
            }
            Some(LocalCtrlBody::CmdGetPropVals(c)) => {
                let props = c
                    .indices
                    .iter()
                    .map(|&i| {
                        let (name, value) = self.props[i as usize].clone();
                        PropertyInfo { status: 0, name, r#type: 0, flags: 0, value }
                    })
                    .collect();
                (5, LocalCtrlBody::RespGetPropVals(RespGetPropertyValues { status: 0, props }))
            }
            Some(LocalCtrlBody::CmdSetPropVals(c)) => {
                for p in c.props {
                    // Bo nhận lệnh vào `cmd` và ghi kết quả vào chính thuộc tính đó.
                    let cmd: Value = serde_json::from_slice(&p.value).unwrap();
                    let ok = cmd["do"] == "buzzer";
                    let ack = if ok { serde_json::json!({"id": cmd["id"], "ok": true}) } else { serde_json::json!({"id": cmd["id"], "ok": false, "err": "unknown"}) };
                    self.props[p.index as usize].1 = ack.to_string().into_bytes();
                }
                (7, LocalCtrlBody::RespSetPropVals(RespStatus { status: 0 }))
            }
            _ => (7, LocalCtrlBody::RespSetPropVals(RespStatus { status: 2 })),
        };
        LocalCtrlMessage { msg, payload: Some(body) }
    }

    fn config(&mut self, req: WiFiConfigPayload) -> WiFiConfigPayload {
        let (msg, body) = match req.payload {
            Some(WiFiConfigBody::CmdSetConfig(c)) => {
                self.wifi = Some((String::from_utf8(c.ssid).unwrap(), String::from_utf8(c.passphrase).unwrap()));
                (3, WiFiConfigBody::RespSetConfig(RespStatus { status: 0 }))
            }
            Some(WiFiConfigBody::CmdApplyConfig(_)) => (5, WiFiConfigBody::RespApplyConfig(RespStatus { status: 0 })),
            _ => {
                let ok = self.wifi.as_ref().is_some_and(|(_, p)| p == "dung-mat-khau");
                let st = if ok {
                    RespGetStatus { status: 0, sta_state: STA_CONNECTED, state: None }
                } else {
                    RespGetStatus { status: 0, sta_state: STA_FAILED, state: Some(WifiState::FailReason(FAIL_AUTH)) }
                };
                (1, WiFiConfigBody::RespGetStatus(st))
            }
        };
        WiFiConfigPayload { msg, payload: Some(body) }
    }
}

impl Transport for FakeBoard {
    async fn call(&mut self, endpoint: &str, data: &[u8]) -> Result<Vec<u8>, String> {
        let patch = u8::from(self.patch);
        // Như ESP-IDF thật (đo trên màn iNIX-8373 ngày 28/11/2026): ghi rỗng vào endpoint phiên bản thì đọc lại 0 byte.
        if data.is_empty() && matches!(endpoint, LC_VERSION | PROV_VERSION) {
            return Ok(Vec::new());
        }
        match endpoint {
            LC_VERSION => Ok(format!(r#"{{"local_ctrl":{{"ver":"v1.0","sec_ver":2,"sec_patch_ver":{patch}}}}}"#).into_bytes()),
            PROV_VERSION => {
                // Đúng chuỗi của màn: khối "inix" đứng sau "prov".
                let inix = match &self.pair { Some((id, ..)) => format!(r#","inix":{{"ver":"{id}","cap":["display"]}}"#), None => String::new() };
                let cap = if self.scan.is_empty() { "" } else { r#""wifi_scan""# };
                Ok(format!(r#"{{"prov":{{"ver":"v1.1","sec_ver":2,"sec_patch_ver":{patch},"cap":[{cap}]}}{inix}}}"#).into_bytes())
            }
            PAIR => {
                let (id, code, online) = self.pair.clone().ok_or("bo giả: endpoint lạ")?;
                self.open(data)?; // protocomm giải mã yêu cầu trước khi gọi handler
                let body = serde_json::json!({"id": id, "code": code, "online": online}).to_string();
                Ok(self.seal(body.as_bytes()))
            }
            LC_SESSION | PROV_SESSION => self.session(data),
            LC_CONTROL => {
                let req = LocalCtrlMessage::decode(self.open(data)?.as_slice()).map_err(|e| e.to_string())?;
                let resp = self.control(req).encode_to_vec();
                Ok(self.seal(&resp))
            }
            PROV_SCAN if !self.scan.is_empty() => {
                let req = WiFiScanPayload::decode(self.open(data)?.as_slice()).map_err(|e| e.to_string())?;
                let body = match req.payload {
                    Some(WiFiScanBody::CmdScanStart(_)) => WiFiScanBody::RespScanStart(Empty {}),
                    Some(WiFiScanBody::CmdScanStatus(_)) => WiFiScanBody::RespScanStatus(RespScanStatus { scan_finished: true, result_count: self.scan.len() as u32 }),
                    Some(WiFiScanBody::CmdScanResult(c)) => {
                        let page = self.scan.iter().skip(c.start_index as usize).take(c.count as usize);
                        let entries = page.map(|(n, r, a)| WiFiScanResult { ssid: n.as_bytes().to_vec(), rssi: *r, auth: *a, ..Default::default() }).collect();
                        WiFiScanBody::RespScanResult(RespScanResult { entries })
                    }
                    _ => return Err("bo giả: lệnh dò lạ".into()),
                };
                let resp = WiFiScanPayload { msg: req.msg + 1, payload: Some(body), ..Default::default() }.encode_to_vec();
                Ok(self.seal(&resp))
            }
            PROV_CONFIG => {
                let req = WiFiConfigPayload::decode(self.open(data)?.as_slice()).map_err(|e| e.to_string())?;
                let resp = self.config(req).encode_to_vec();
                Ok(self.seal(&resp))
            }
            _ => Err("bo giả: endpoint lạ".into()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::ble::srp::tests::{ESP_SALT, ESP_VERIFIER, unhex};

    fn espressif_board() -> FakeBoard {
        // Bo chỉ có salt + verifier của ví dụ Espressif ("wifiprov" / "abcd1234").
        FakeBoard::new("wifiprov", &unhex(ESP_SALT), BigUint::from_bytes_be(&unhex(ESP_VERIFIER)))
    }

    fn board_for(device: &str, key_hex: &str) -> FakeBoard {
        let salt = rand::random::<[u8; 16]>();
        FakeBoard::new(device, &salt, srp::verifier::<Sha512>(&Group::esp(), &salt, device, key_hex))
    }

    #[tokio::test]
    async fn handshake_with_espressif_salt_and_verifier() {
        let mut b = espressif_board();
        let mut s = local_open(&mut b, "wifiprov", "abcd1234").await.unwrap();
        let v = local_read(&mut s, &mut b).await.unwrap();
        assert_eq!(v["state"]["co2"], 612);
        assert_eq!(v["info"]["key_ver"], 3);
    }

    #[tokio::test]
    async fn wrong_password_is_refused() {
        let mut b = espressif_board();
        let e = local_open(&mut b, "wifiprov", "sai-mat-khau").await.err().unwrap();
        assert!(e.starts_with(WRONG_KEY), "{e}");
    }

    #[tokio::test]
    async fn local_key_command_roundtrip_many_messages() {
        let key = "a1".repeat(32);
        let mut b = board_for("ix7k2m9q4w1zte", &key);
        let mut s = local_open(&mut b, "ix7k2m9q4w1zte", &key).await.unwrap();
        // Nhiều bản tin liên tiếp: bộ đếm nonce hai phía phải đi cùng nhau.
        for _ in 0..3 {
            let ack = local_command(&mut s, &mut b, "buzzer", &serde_json::json!({"on": true, "seconds": 5})).await.unwrap();
            assert_eq!(ack["ok"], true);
        }
        let ack = local_command(&mut s, &mut b, "lam_gi_do", &serde_json::json!({})).await.unwrap();
        assert_eq!(ack["err"], "unknown");
    }

    #[tokio::test]
    async fn old_idf_static_nonce_still_works() {
        let key = "0f".repeat(32);
        let mut b = board_for("ixabc", &key).old_idf();
        let mut s = local_open(&mut b, "ixabc", &key).await.unwrap();
        local_read(&mut s, &mut b).await.unwrap();
        local_read(&mut s, &mut b).await.unwrap();
    }

    #[tokio::test]
    async fn provisioning_sends_wifi_and_reports_bad_password() {
        let pop = "abcd23efgh";
        let mut b = board_for("ix7k2m9q4w1zte", pop);
        provision(&mut b, "ix7k2m9q4w1zte", pop, "NhaToi", "dung-mat-khau").await.unwrap();
        assert_eq!(b.wifi, Some(("NhaToi".into(), "dung-mat-khau".into())));
        let e = provision(&mut b, "ix7k2m9q4w1zte", pop, "NhaToi", "sai").await.err().unwrap();
        assert_eq!(e, "sai mật khẩu Wi-Fi");
    }

    #[tokio::test]
    async fn display_pairs_with_its_id_and_hands_over_claim_code() {
        let mut b = FakeBoard::display("ix7k2m9q4w1zte", "abcd23efgh", true);
        let p = display_pair(&mut b, None).await.unwrap().unwrap();
        assert_eq!(p, serde_json::json!({"id": "ix7k2m9q4w1zte", "code": "abcd23efgh", "online": true}));
        assert_eq!(b.wifi, None);
    }

    #[tokio::test]
    async fn offline_display_gets_wifi_in_the_same_session() {
        let mut b = FakeBoard::display("ix7k2m9q4w1zte", "abcd23efgh", false);
        assert_eq!(display_pair(&mut b, None).await.unwrap().unwrap()["online"], false);
        assert_eq!(b.wifi, None);
        let p = display_pair(&mut b, Some(("NhaToi", "dung-mat-khau"))).await.unwrap().unwrap();
        assert_eq!(p["code"], "abcd23efgh");
        assert_eq!(b.wifi, Some(("NhaToi".into(), "dung-mat-khau".into())));
        let e = display_pair(&mut b, Some(("NhaToi", "sai"))).await.err().unwrap();
        assert_eq!(e, "sai mật khẩu Wi-Fi");
    }

    #[tokio::test]
    async fn broken_version_reply_is_an_error_not_a_sensor() {
        // Màn trả 0 byte cho proto-ver (lỗi "bo trả phiên bản lạ" ngày 28/11/2026): phải báo lỗi, không coi là bo cảm biến
        // rồi chuyển sang luồng quét QR.
        struct Mute;
        impl Transport for Mute {
            async fn call(&mut self, _: &str, _: &[u8]) -> Result<Vec<u8>, String> {
                Ok(Vec::new())
            }
        }
        assert!(display_pair(&mut Mute, None).await.is_err());
    }

    #[tokio::test]
    async fn sensor_board_is_not_a_display() {
        let mut b = board_for("ix7k2m9q4w1zte", "abcd23efgh");
        assert_eq!(display_pair(&mut b, None).await.unwrap(), None);
    }

    #[tokio::test]
    async fn qr_flow_never_lets_proto_ver_pick_the_password() {
        // Thiết bị giả tên iNIX-xxxx tự xưng màn hình (SRP id, id): luồng QR vẫn bắt tay bằng mã trên nhãn, nên không bắt
        // tay được và không nhận được Wi-Fi.
        let mut b = board_for("ix7k2m9q4w1zte", "ix7k2m9q4w1zte");
        b.pair = Some(("ix7k2m9q4w1zte".into(), "abcd23efgh".into(), false));
        let e = provision(&mut b, "ix7k2m9q4w1zte", "abcd23efgh", "NhaToi", "dung-mat-khau").await.err().unwrap();
        assert!(e.starts_with(WRONG_KEY), "{e}");
        assert_eq!(b.wifi, None);
    }

    #[tokio::test]
    async fn qr_flow_on_a_display_uses_the_setup_code() {
        // Màn có cả hai tài khoản: quét QR ix…:<setup_code> rồi nạp Wi-Fi như bo.
        let mut b = FakeBoard::display("ix7k2m9q4w1zte", "abcd23efgh", false);
        provision(&mut b, "ix7k2m9q4w1zte", "abcd23efgh", "NhaToi", "dung-mat-khau").await.unwrap();
        assert_eq!(b.wifi, Some(("NhaToi".into(), "dung-mat-khau".into())));
    }

    #[tokio::test]
    async fn device_scan_lists_each_network_once_strongest_first() {
        // 6 mục, quá một trang (app hỏi 4 mục mỗi lần): trùng tên giữ mạnh nhất, bỏ tên rỗng, mạng mở báo không mật khẩu.
        let mut b = FakeBoard::display("ix7k2m9q4w1zte", "abcd23efgh", true);
        b.scan = vec![("NhaToi".into(), -70, 3), ("Hang xom".into(), -80, 3), ("NhaToi".into(), -48, 3), ("".into(), -40, 3),
            ("Cafe free".into(), -60, 0), ("Tang 2".into(), -65, 4)];
        let want = vec![("NhaToi".to_string(), -48, true), ("Cafe free".to_string(), -60, false), ("Tang 2".to_string(), -65, true),
            ("Hang xom".to_string(), -80, true)];
        assert_eq!(wifi_networks(&mut b, "ix7k2m9q4w1zte", Some("abcd23efgh")).await.unwrap(), want); // luồng QR
        assert_eq!(wifi_networks(&mut b, "ix7k2m9q4w1zte", None).await.unwrap(), want); // màn ghép không QR
    }

    #[tokio::test]
    async fn device_without_scan_gives_an_empty_list() {
        let mut b = FakeBoard::display("ix7k2m9q4w1zte", "abcd23efgh", true);
        assert!(wifi_networks(&mut b, "ix7k2m9q4w1zte", Some("abcd23efgh")).await.unwrap().is_empty());
    }
}
