//! Thử camera trong mạng nhà ngay từ điện thoại trước khi lưu: đăng nhập (HTTP Digest) và lấy một ảnh chụp, để người dùng
//! thấy đúng hình camera rồi mới lưu. Sai mật khẩu thì báo số lần còn thử được (Hikvision khoá đăng nhập sau vài lần sai).
//! - Hikvision (ISAPI): `/ISAPI/System/deviceInfo` (model, tên) + `/ISAPI/Streaming/channels/101/picture`.
//! - Dahua (CGI): `/cgi-bin/magicBox.cgi?action=getDeviceType` + `/cgi-bin/snapshot.cgi`.

use base64::Engine;
use md5::{Digest, Md5};
use reqwest::header::{AUTHORIZATION, WWW_AUTHENTICATE};
use serde_json::{Value, json};
use std::time::Duration;

fn md5hex(s: &str) -> String {
    Md5::digest(s.as_bytes()).iter().map(|b| format!("{b:02x}")).collect()
}

/// Tham số trong `WWW-Authenticate: Digest realm="…", nonce="…", qop="auth"…` (giá trị có thể có dấu phẩy trong ngoặc kép).
pub fn digest_params(h: &str) -> Option<Vec<(String, String)>> {
    let rest = h.trim().strip_prefix("Digest")?.trim();
    let (mut out, mut key, mut val, mut in_q, mut in_val) = (Vec::new(), String::new(), String::new(), false, false);
    for ch in rest.chars().chain([',']) {
        match ch {
            '"' => in_q = !in_q,
            '=' if !in_val && !in_q => in_val = true,
            ',' if !in_q => {
                if !key.trim().is_empty() {
                    out.push((key.trim().to_ascii_lowercase(), val.trim().to_string()));
                }
                (key, val, in_val) = (String::new(), String::new(), false);
            }
            c if in_val => val.push(c),
            c => key.push(c),
        }
    }
    Some(out)
}

/// Giá trị `Authorization: Digest …` cho GET `uri` (RFC 2617, MD5, qop=auth nếu camera đòi).
pub fn digest_header(params: &[(String, String)], user: &str, pass: &str, uri: &str, cnonce: &str) -> String {
    let p = |k: &str| params.iter().find(|(x, _)| x == k).map(|(_, v)| v.as_str()).unwrap_or("");
    let (realm, nonce, opaque) = (p("realm"), p("nonce"), p("opaque"));
    let ha1 = md5hex(&format!("{user}:{realm}:{pass}"));
    let ha2 = md5hex(&format!("GET:{uri}"));
    let auth = p("qop").split(',').any(|q| q.trim() == "auth");
    let resp = if auth { md5hex(&format!("{ha1}:{nonce}:00000001:{cnonce}:auth:{ha2}")) } else { md5hex(&format!("{ha1}:{nonce}:{ha2}")) };
    let mut h = format!(r#"Digest username="{user}", realm="{realm}", nonce="{nonce}", uri="{uri}", response="{resp}", algorithm=MD5"#);
    if auth {
        h += &format!(r#", qop=auth, nc=00000001, cnonce="{cnonce}""#);
    }
    if !opaque.is_empty() {
        h += &format!(r#", opaque="{opaque}""#);
    }
    h
}

/// Nội dung thẻ XML đơn giản (`<model>DS-2CD…</model>`), không cần thư viện XML.
pub fn xml_tag<'a>(xml: &'a str, tag: &str) -> Option<&'a str> {
    let start = xml.find(&format!("<{tag}>"))? + tag.len() + 2;
    let end = xml[start..].find(&format!("</{tag}>"))? + start;
    Some(xml[start..end].trim())
}

/// Câu báo khi camera từ chối đăng nhập. Hikvision gửi kèm `<lockStatus>`, `<unlockTime>` (giây), `<retryLoginTime>` (lần còn lại).
pub fn denied(body: &str) -> String {
    if xml_tag(body, "isActivated") == Some("false") {
        return "Camera chưa được kích hoạt (chưa đặt mật khẩu). Kích hoạt camera bằng app của hãng trước rồi thử lại.".into();
    }
    if xml_tag(body, "lockStatus") == Some("lock") {
        let min = xml_tag(body, "unlockTime").and_then(|s| s.parse::<u64>().ok()).map(|s| s.div_ceil(60)).unwrap_or(30);
        return format!("Camera đang tạm khoá do nhập sai mật khẩu nhiều lần. Thử lại sau khoảng {min} phút.");
    }
    match xml_tag(body, "retryLoginTime").and_then(|s| s.parse::<u32>().ok()) {
        Some(n) => format!("Sai tài khoản hoặc mật khẩu camera. Còn {n} lần thử trước khi camera tạm khoá."),
        None => "Sai tài khoản hoặc mật khẩu camera.".into(),
    }
}

async fn get(c: &reqwest::Client, base: &str, uri: &str, user: &str, pass: &str) -> Result<reqwest::Response, String> {
    let url = format!("{base}{uri}");
    let first = c.get(&url).send().await.map_err(|_| "unreachable".to_string())?;
    if first.status() != 401 {
        return Ok(first);
    }
    let params = first.headers().get_all(WWW_AUTHENTICATE).iter().filter_map(|h| h.to_str().ok()).find_map(digest_params)
        .ok_or("Camera không dùng kiểu đăng nhập app hỗ trợ.")?;
    let cnonce = format!("{:016x}", rand::random::<u64>());
    c.get(&url).header(AUTHORIZATION, digest_header(&params, user, pass, uri, &cnonce)).send().await.map_err(|_| "unreachable".to_string())
}

/// Đăng nhập và lấy ảnh: `{model, name, image: "data:image/jpeg;base64,…"}`; lỗi là câu tiếng Việt cho người dùng.
pub async fn test(host: &str, port: u16, user: &str, pass: &str, brand: &str) -> Result<Value, String> {
    let c = reqwest::Client::builder().timeout(Duration::from_secs(6)).build().map_err(|e| e.to_string())?;
    let base = format!("http://{host}:{port}");
    let (info_uri, pic_uri) = match brand {
        "dahua" => ("/cgi-bin/magicBox.cgi?action=getDeviceType", "/cgi-bin/snapshot.cgi"),
        _ => ("/ISAPI/System/deviceInfo", "/ISAPI/Streaming/channels/101/picture"),
    };
    let unreachable = || format!("Không kết nối được camera ở {host}. Điện thoại cần dùng cùng Wi-Fi với camera.");
    let r = get(&c, &base, info_uri, user, pass).await.map_err(|e| if e == "unreachable" { unreachable() } else { e })?;
    let status = r.status();
    let text = r.text().await.unwrap_or_default();
    if status == 401 || status == 403 {
        return Err(denied(&text));
    }
    if !status.is_success() {
        return Err(format!("Camera trả lỗi {}.", status.as_u16()));
    }
    let (model, name) = match brand {
        "dahua" => (text.trim().strip_prefix("type=").map(str::to_string), None),
        _ => (xml_tag(&text, "model").map(str::to_string), xml_tag(&text, "deviceName").map(str::to_string)),
    };
    let p = get(&c, &base, pic_uri, user, pass).await.map_err(|e| if e == "unreachable" { unreachable() } else { e })?;
    if !p.status().is_success() {
        return Err("Đăng nhập được nhưng camera không gửi ảnh.".into());
    }
    let bytes = p.bytes().await.map_err(|_| unreachable())?;
    if bytes.len() > 4_000_000 || !bytes.starts_with(&[0xFF, 0xD8]) {
        return Err("Camera gửi ảnh không đọc được.".into());
    }
    let image = format!("data:image/jpeg;base64,{}", base64::engine::general_purpose::STANDARD.encode(&bytes));
    Ok(json!({"model": model, "name": name, "image": image}))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn digest_matches_rfc2617_example() {
        // Ví dụ trong RFC 2617 mục 3.5: Mufasa / Circle Of Life → response 6629fae49393a05397450978507c4ef1.
        let p = digest_params(r#"Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41""#).unwrap();
        let h = digest_header(&p, "Mufasa", "Circle Of Life", "/dir/index.html", "0a4f113b");
        assert!(h.contains(r#"response="6629fae49393a05397450978507c4ef1""#), "{h}");
        assert!(h.contains(r#"opaque="5ccc069c403ebaf9f0171e9517f40e41""#) && h.contains("qop=auth,") && h.contains("nc=00000001"));
        assert!(digest_params("Basic realm=\"x\"").is_none());
    }

    #[test]
    fn hikvision_refusals_explain_what_to_do() {
        let body = |inner: &str| format!("<userCheck><statusValue>401</statusValue>{inner}</userCheck>");
        assert!(denied(&body("<lockStatus>unlock</lockStatus><retryLoginTime>4</retryLoginTime>")).contains("Còn 4 lần"));
        assert!(denied(&body("<lockStatus>lock</lockStatus><unlockTime>1500</unlockTime>")).contains("25 phút"));
        assert!(denied(&body("<isActivated>false</isActivated>")).contains("chưa được kích hoạt"));
        assert_eq!(denied(""), "Sai tài khoản hoặc mật khẩu camera.");
        assert_eq!(xml_tag("<a><model> DS-2CD1023 </model></a>", "model"), Some("DS-2CD1023"));
    }
}
