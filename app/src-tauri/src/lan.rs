//! Dò thiết bị trong mạng nhà ngay từ máy (không cần bo): thử kết nối TCP tới mọi địa chỉ trong dải /24 của máy, trên vài
//! cổng đặc trưng. iOS cấm gửi multicast/broadcast khi chưa có quyền đặc biệt của Apple (ONVIF WS-Discovery, mDNS thô, gói
//! UDP của Tuya), còn kết nối TCP thẳng chỉ cần quyền "mạng cục bộ" (`NSLocalNetworkUsageDescription`, đã khai).

use futures_util::stream::{self, StreamExt};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::net::Ipv4Addr;
use std::time::Duration;

/// Cổng thử, cũng là tập dấu hiệu `classify` hiểu. Thêm loại mới: thêm cổng ở đây và nhánh ở `classify`.
pub const PORTS: [u16; 6] = [6668, 6053, 8000, 37777, 554, 80];

/// Loại thiết bị theo các cổng đang mở: (kind của app, protocol của bo, hãng, cổng dùng). Chỉ cổng 80 thì chưa đủ (router,
/// máy in…), `sweep` hỏi thêm `/shelly`. None: không phải thiết bị app hỗ trợ.
pub fn classify(open: &[u16]) -> Option<(&'static str, &'static str, Option<&'static str>, u16)> {
    let has = |p| open.contains(&p);
    if has(6668) {
        Some(("tuya", "tuya", Some("tuya"), 6668))
    } else if has(6053) {
        Some(("switch", "esphome", Some("esphome"), 6053))
    } else if has(8000) {
        Some(("camera", "hikvision", Some("hikvision"), 80)) // bo dùng ISAPI qua HTTP, không dùng cổng SDK 8000
    } else if has(37777) {
        Some(("camera", "rtsp", Some("dahua"), 554))
    } else if has(554) {
        Some(("camera", "rtsp", None, 554))
    } else {
        None
    }
}

/// Địa chỉ IPv4 riêng của máy trên Wi-Fi/Ethernet (bỏ qua 4G `pdp_ip*`, VPN `utun*`, `lo`, `awdl`…).
fn local_ip() -> Option<Ipv4Addr> {
    let mut found = None;
    // SAFETY: getifaddrs cấp danh sách liên kết, chỉ đọc rồi trả lại bằng freeifaddrs.
    unsafe {
        let mut head: *mut libc::ifaddrs = std::ptr::null_mut();
        if libc::getifaddrs(&mut head) != 0 {
            return None;
        }
        let mut p = head;
        while !p.is_null() {
            let a = &*p;
            let name = std::ffi::CStr::from_ptr(a.ifa_name).to_string_lossy();
            if !a.ifa_addr.is_null() && (*a.ifa_addr).sa_family as i32 == libc::AF_INET && wifi_like(&name) {
                let sin = &*(a.ifa_addr as *const libc::sockaddr_in);
                let ip = Ipv4Addr::from(u32::from_be(sin.sin_addr.s_addr));
                if ip.is_private() {
                    found = Some(ip);
                    break;
                }
            }
            p = a.ifa_next;
        }
        libc::freeifaddrs(head);
    }
    found
}

/// Giao diện mạng nhà: `en*` (iOS, macOS), `wlan*`/`eth*` (Android, Linux).
fn wifi_like(name: &str) -> bool {
    ["en", "wlan", "eth"].iter().any(|p| name.starts_with(p))
}

/// Mọi (địa chỉ, cổng) cần thử trong dải /24 của máy, trừ chính máy.
pub fn targets(me: Ipv4Addr) -> Vec<(Ipv4Addr, u16)> {
    let [a, b, c, own] = me.octets();
    (1..=254u8).filter(|&d| d != own).flat_map(|d| PORTS.iter().map(move |&p| (Ipv4Addr::new(a, b, c, d), p))).collect()
}

async fn open(ip: Ipv4Addr, port: u16) -> bool {
    matches!(tokio::time::timeout(Duration::from_millis(500), tokio::net::TcpStream::connect((ip, port))).await, Ok(Ok(_)))
}

/// Shelly trả JSON ở `/shelly` (`type` ở Gen1, `gen` ở Gen2+).
async fn shelly(ip: Ipv4Addr) -> bool {
    let Ok(c) = reqwest::Client::builder().timeout(Duration::from_millis(1500)).build() else { return false };
    let Ok(r) = c.get(format!("http://{ip}/shelly")).send().await else { return false };
    let Ok(t) = r.text().await else { return false };
    serde_json::from_str::<Value>(&t).is_ok_and(|v| v.get("type").is_some() || v.get("gen").is_some())
}

/// Quét khoảng 6–10 giây: `[{host, kind, protocol, brand, port, ports}]`, thiết bị lạ bỏ qua.
pub async fn sweep() -> Result<Vec<Value>, String> {
    let me = local_ip().ok_or("máy chưa nối Wi-Fi nhà")?;
    let hits: Vec<(Ipv4Addr, u16)> = stream::iter(targets(me))
        .map(|(ip, p)| async move { open(ip, p).await.then_some((ip, p)) })
        .buffer_unordered(96)
        .filter_map(|x| async move { x })
        .collect()
        .await;
    let mut by_host: BTreeMap<Ipv4Addr, Vec<u16>> = BTreeMap::new();
    for (ip, p) in hits {
        by_host.entry(ip).or_default().push(p);
    }
    let mut out = Vec::new();
    for (ip, ports) in by_host {
        let found = match classify(&ports) {
            Some(c) => Some(c),
            None if ports.contains(&80) && shelly(ip).await => Some(("switch", "shelly", Some("shelly"), 80)),
            None => None,
        };
        if let Some((kind, protocol, brand, port)) = found {
            out.push(json!({"host": ip.to_string(), "kind": kind, "protocol": protocol, "brand": brand, "port": port, "ports": ports}));
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_probe_port_has_a_meaning() {
        // Tập đóng: mỗi cổng trong PORTS một mình phải ra một loại, trừ 80 (cần hỏi /shelly).
        for p in PORTS {
            assert_eq!(classify(&[p]).is_some(), p != 80, "cổng {p}");
        }
        assert_eq!(classify(&[554, 8000]).unwrap().1, "hikvision"); // Hikvision mở cả RTSP: theo hãng
        assert_eq!(classify(&[80, 6668]).unwrap().0, "tuya");
        assert_eq!(classify(&[22, 443]), None);
    }

    /// Dò thật mạng nhà của máy đang chạy: `cargo test --lib lan::tests::live -- --ignored --nocapture`.
    #[tokio::test]
    #[ignore]
    async fn live() {
        let t = std::time::Instant::now();
        let r = sweep().await.unwrap();
        println!("{} thiết bị trong {:.1}s", r.len(), t.elapsed().as_secs_f32());
        for d in r {
            println!("{d}");
        }
    }

    #[test]
    fn targets_cover_the_subnet_except_self() {
        let t = targets(Ipv4Addr::new(192, 168, 1, 50));
        assert_eq!(t.len(), 253 * PORTS.len());
        assert!(t.iter().all(|(ip, _)| ip.octets()[..3] == [192, 168, 1] && ip.octets()[3] != 50 && ip.octets()[3] != 0 && ip.octets()[3] != 255));
        assert!(wifi_like("en0") && wifi_like("wlan0") && !wifi_like("pdp_ip0") && !wifi_like("utun3") && !wifi_like("lo0"));
    }
}
