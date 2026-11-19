# App iNIX (Tauri 2)

App quản lý nhà và thiết bị iNIX cho iOS, Android (điện thoại, máy tính bảng); chạy được trên macOS để phát triển.
Hợp đồng với máy chủ: [`cloud/README.md`](../cloud/README.md), giao thức thiết bị và Bluetooth: [`cloud/PROTOCOL.md`](../cloud/PROTOCOL.md).

```
ui/            giao diện HTML/CSS/JS thuần, không bundler
src-tauri/     lõi Rust
  src/cloud.rs   gọi API, đọc SSE
  src/lib.rs     lệnh cho giao diện, kho khoá (Keychain/Keystore)
  src/ble/       Bluetooth: protocomm Security 2 (SRP6a + AES-GCM), esp_local_ctrl, nạp Wi-Fi
  gen/apple, gen/android   dự án Xcode/Gradle do `tauri ios|android init` sinh
```

Giao diện không giữ token và không thấy khoá Bluetooth: mọi lời gọi đi qua lệnh `api` của lõi Rust, lõi lọc đường dẫn
(chỉ `/v1/…`, không `/v1/auth`, `/v1/admin`, `local-key`). Token và khoá Bluetooth nằm trong Keychain (iOS, macOS) hoặc
Keystore (Android) qua `keyring-core`.

## Chạy

Cần Node, Rust; iOS cần Xcode + `xcodegen` + runtime giả lập khớp SDK của Xcode; Android cần SDK, NDK, JDK 17+.

```bash
npm install
npm run tauri dev                     # macOS
npm run tauri android build -- --debug --target aarch64 --apk
npm run tauri ios build -- --debug --target aarch64-sim
```

Biểu tượng sinh từ `ui/icon.svg`: `npx tauri icon ui/icon.svg -o src-tauri/icons`.

Android cần `ANDROID_HOME`, `NDK_HOME`, `JAVA_HOME`. Máy chủ mặc định là `http://127.0.0.1:8080` (giả lập Android:
`http://10.0.2.2:8080`); đổi ở màn đăng nhập (chạm vào địa chỉ máy chủ) hoặc đặt `INIX_CLOUD=https://…` lúc dịch.

Máy chủ thử và bo giả lập: xem `cloud/README.md` (PostgreSQL tạm dựng bằng `initdb`/`pg_ctl` với `LC_ALL=C`).

## Kiểm thử

```bash
cd src-tauri && cargo test
```

- `ble/srp.rs`: vector RFC 5054 phụ lục B (k, x, v, u, A, S); verifier khớp mảng `sec2_verifier` trong ví dụ
  `wifi_prov_mgr` của ESP-IDF ("wifiprov"/"abcd1234"); M, H(A|M|K), K khớp công thức của `esp_prov/security/srp6a.py`.
- `ble/fake.rs`: bo giả chép theo `esp_srp.c` và `security2.c` (chỉ giữ salt + verifier, nonce = 8 byte phiên + bộ đếm):
  bắt tay, sai khoá, nhiều lệnh liên tiếp, bo ESP-IDF cũ (nonce cố định), nạp Wi-Fi và báo sai mật khẩu.
- `ble/proto.rs`: byte protobuf so với bản dựng tay theo đặc tả mã hoá.
- `cloud.rs`: tách SSE, lọc đường dẫn; test sống (bỏ qua mặc định) chạy với máy chủ và `simdev` thật:

```bash
INIX_LIVE=http://127.0.0.1:8080 INIX_LIVE_SENSOR=ix…:<mã nhận> INIX_LIVE_OFFLINE=ix…:<mã nhận> \
  cargo test live -- --ignored --nocapture
```

## Bluetooth: chọn `tauri-plugin-blec`

| Lựa chọn | iOS | Android | Ghi chú |
|---|---|---|---|
| **`tauri-plugin-blec` 0.20** (chọn) | btleplug (CoreBluetooth) | Kotlin riêng trong plugin | Có API Rust (`get_handler()`: quét, nối, ghi/đọc đặc tính theo UUID dịch vụ), nên toàn bộ protocomm chạy trong lõi Rust, không qua JS. Cập nhật 11/2026. |
| `btleplug` trực tiếp | có | cần tự nối JNI/Activity | Phần Android chính là việc blec đã làm. |
| Bọc `esp-idf-provisioning-ios`/`-android` | có | có | Chỉ lo nạp Wi-Fi; vẫn phải tự viết `esp_local_ctrl`, thành ra hai bản Swift/Kotlin cùng một giao thức. |

Vì `esp_local_ctrl` và `wifi_provisioning` dùng chung protocomm Security 2, app tự viết một bản bằng Rust
(`src/ble/`) cho cả hai; không cần thư viện Espressif cho app.

## Đề xuất hợp đồng cho firmware (chưa có trong PROTOCOL.md)

- `esp_local_ctrl` qua BLE: dịch vụ `76750145-8de7-4421-a193-d499dcc3b6ad`; endpoint theo ESP-IDF
  (`esp_local_ctrl/version` 0xFF50, `/session` 0xFF51, `/control` 0xFF52; UUID đặc tính = UUID dịch vụ thay nhóm `0145`
  bằng mã 16 bit). Tên quảng bá `iNIX-` + 4 ký tự cuối `device_id`. ESP-IDF ≥ 5.4 (Security 2 `sec_patch_ver` = 1).
- Nạp Wi-Fi: `wifi_provisioning` scheme BLE với dịch vụ mặc định `1775244d-6b43-439b-877c-060f2d9bed07`, cùng tên
  quảng bá `iNIX-xxxx`; Security 2 với **username = `device_id`**, password = mã nhận in trên nhãn.
- QR trên nhãn: `ix…:<mã nhận>` (app cũng đọc `ix… <mã nhận>` hoặc URL có `?d=…&c=…`).

## Chưa làm

- Mã hồng ngoại đã học chỉ lưu trên máy (localStorage): máy chủ chưa có API lưu mã/thiết bị hồng ngoại.
- Đổi tên, chuyển phòng cho thiết bị (`PATCH …/devices/{device}`), chọn hãng máy lạnh (`config`).
- Quét Wi-Fi qua bo (`prov-scan`), thông báo đẩy.
- Phần Bluetooth chưa chạy với bo thật (chưa có firmware); đã test lớp mã hoá và giao thức bằng bo giả.
