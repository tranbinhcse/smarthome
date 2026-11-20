# App iNIX (Tauri 2)

App quản lý nhà và thiết bị iNIX cho iOS, Android (điện thoại, máy tính bảng); chạy được trên macOS để phát triển.
Hợp đồng với máy chủ: [`cloud/README.md`](../cloud/README.md), giao thức thiết bị và Bluetooth: [`cloud/PROTOCOL.md`](../cloud/PROTOCOL.md).

```
ui/            giao diện HTML/CSS/JS thuần, không bundler
  shell.js       khung: biểu tượng, màu/chế độ, thanh tab, định tuyến, vuốt, rung, thông báo, khởi động
  screens.js     Trang chủ, Phòng, Thiết bị, Thêm thiết bị, Tự động, Môi trường, An ninh, Năng lượng, Khác
  things.js      loại thiết bị (đèn, rèm, khoá…), ô thiết bị, trang điều khiển, cài đặt/cập nhật bo
  app.js         trạng thái, gọi API, trang bo (số đo, máy lạnh, còi, hồng ngoại), lịch sử, thành viên, sự kiện sống
  auth.js, scenes.js   đăng nhập/tài khoản, kịch bản
  img/           ảnh minh hoạ nhà và phòng (theo loại phòng)
src-tauri/     lõi Rust
  src/cloud.rs   gọi API, đọc SSE
  src/lib.rs     lệnh cho giao diện, kho khoá (Keychain/Keystore)
  src/ble/       Bluetooth: protocomm Security 2 (SRP6a + AES-GCM), esp_local_ctrl, nạp Wi-Fi
  gen/apple, gen/android   dự án Xcode/Gradle do `tauri ios|android init` sinh
```

Giao diện không giữ token và không thấy khoá Bluetooth: mọi lời gọi đi qua lệnh `api` của lõi Rust, lõi lọc đường dẫn
(chỉ `/v1/…`, không `/v1/auth`, `/v1/admin`, `local-key`). Token và khoá Bluetooth nằm trong Keychain (iOS, macOS) hoặc
Keystore (Android) qua `keyring-core`.

## Hệ điều hành hỗ trợ

**iOS 17.4** và **Android 9 (API 28)** trở lên (chủ nhà chốt 20/11/2026, đúng mức passkey cần). Khai báo ở
`tauri.conf.json` (`bundle.iOS.minimumSystemVersion`, `bundle.android.minSdkVersion`), `gen/apple/project.yml`
(`deploymentTarget`) và `gen/android/app/build.gradle.kts` (`minSdk`); app không có nhánh riêng cho máy cũ hơn.

## Chạy

Cần Node, Rust; iOS cần Xcode + `xcodegen` + runtime giả lập khớp SDK của Xcode; Android cần SDK, NDK, JDK 17+.

```bash
npm install
npm run tauri dev                     # macOS
npm run tauri android build -- --debug --target aarch64 --apk
npm run tauri ios build -- --debug --target aarch64-sim
```

Biểu tượng sinh từ `ui/icon.svg`: `npx tauri icon ui/icon.svg -o src-tauri/icons`.

Android cần `ANDROID_HOME`, `NDK_HOME`, `JAVA_HOME`.

iPhone thật (ký bằng team TINO GROUP `SRVX3YR33G`, khai báo trong `tauri.conf.json`): lần đầu cắm một iPhone mới,
cho Xcode đăng ký máy vào team rồi mới chạy Tauri:

```bash
cd src-tauri/gen/apple && xcodebuild -project inix-app.xcodeproj -scheme inix-app_iOS -configuration debug \
  -destination 'id=<UDID>' -allowProvisioningUpdates -allowProvisioningDeviceRegistration build
npm run tauri ios build -- --debug --target aarch64
xcrun devicectl device install app --device <UDID> src-tauri/gen/apple/build/arm64/iNIX.ipa
```

(Lệnh `xcodebuild` đầu có thể báo lỗi ở bước dịch Rust vì chạy ngoài Tauri; chỉ cần bước ký đi qua.)

Bản iOS **không nhận `INIX_CLOUD`**: bước dịch Rust chạy trong Xcode, biến môi trường không tới được `rustc`, nên
app dùng địa chỉ mặc định. Đặt máy chủ ở màn đăng nhập (chạm vào địa chỉ máy chủ), hoặc ghi sẵn từ máy Mac:

```bash
printf 'http://192.168.1.254:8090' > /tmp/server.txt
xcrun devicectl device copy to --device <UDID> --domain-type appDataContainer --domain-identifier vn.inix.smarthome \
  --source /tmp/server.txt --destination "Library/Application Support/vn.inix.smarthome/server.txt"
```

Máy chủ mặc định: bản phát hành (`tauri ios build` không `--debug`, bản App Store) dùng `https://api.inix.vn`; bản debug
dùng `http://127.0.0.1:8080` (giả lập Android: `http://10.0.2.2:8080`). Đổi ở màn đăng nhập (chạm vào địa chỉ máy chủ),
hoặc đặt `INIX_CLOUD=https://…` lúc dịch (bản iOS không nhận, xem trên).

Bản App Store:

```bash
npx tauri ios build --target aarch64 --export-method app-store-connect
sh tests/ipa-server.sh src-tauri/gen/apple/build/arm64/iNIX.ipa   # phải in OK: trỏ về https://api.inix.vn
```

Máy chủ thử và bo giả lập: xem `cloud/README.md` (PostgreSQL tạm dựng bằng `initdb`/`pg_ctl` với `LC_ALL=C`).

## Kiểm thử

```bash
cd src-tauri && cargo test
node tests/ui-escape.js ui   # dữ liệu máy chủ độc (id, loại phòng/thiết bị, tên trong thẻ cảnh báo, nhạc) không chèn được mã
node tests/ai-intent.js ui   # Trợ lý hiểu đúng lệnh tiếng Việt (mọi từ chỉ loại thiết bị)
node tests/load-order.js ui  # tệp nạp trước shell.js không dùng biến của tệp sau ngay lúc nạp (I, $tabbar…)
sh tests/ipa-server.sh src-tauri/gen/apple/build/arm64/iNIX.ipa   # IPA phát hành trỏ về máy chủ công khai
```

- `ble/srp.rs`: vector RFC 5054 phụ lục B (k, x, v, u, A, S); verifier khớp mảng `sec2_verifier` trong ví dụ
  `wifi_prov_mgr` của ESP-IDF ("wifiprov"/"abcd1234"); M, H(A|M|K), K khớp công thức của `esp_prov/security/srp6a.py`.
- `ble/fake.rs`: bo giả chép theo `esp_srp.c` và `security2.c` (chỉ giữ salt + verifier, nonce = 8 byte phiên + bộ đếm):
  bắt tay, sai khoá, nhiều lệnh liên tiếp, bo ESP-IDF cũ (nonce cố định), nạp Wi-Fi và báo sai mật khẩu.
- `ble/proto.rs`: byte protobuf so với bản dựng tay theo đặc tả mã hoá.
- `cloud.rs`: tách SSE, lọc đường dẫn, PKCE theo RFC 7636 phụ lục B; test sống (bỏ qua mặc định) chạy với máy chủ và `simdev` thật:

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

## Đăng nhập

Mọi route trả phiên (`/v1/auth/*`) đi qua lệnh `auth` của lõi: lõi cất token, giao diện chỉ nhận phần còn lại.

| Cách | App làm | Plugin |
|---|---|---|
| Email + mật khẩu, số điện thoại + OTP | gọi thẳng máy chủ | — |
| Google | lấy `id_token` bằng SDK native | `tauri-plugin-google-auth` 0.5.1 (iOS, Android) |
| Apple | lấy `identityToken` (+ tên ở lần đầu); chỉ hiện trên máy Apple | `tauri-plugin-siwa` 1.0.0 (chỉ iOS) |
| Zalo | lõi sinh PKCE + `state`, mở trang Zalo trong Custom Tab / ASWebAuthenticationSession, nhận `inix://auth/zalo?code=…&state=…`, gửi `{code, code_verifier}` | `tauri-plugin-auth-session` 0.2.2 |
| Passkey | đưa `options.publicKey` của máy chủ cho plugin, gửi lại JSON WebAuthn chuẩn | `tauri-plugin-passkey` 0.1.0-alpha.1 (iOS, Android) |
| Face ID / vân tay | bật ở màn Tài khoản: token chuyển từ kho khoá thường vào mục chỉ mở bằng sinh trắc (iOS: Keychain `.userPresence`; Android: Keystore + BiometricPrompt); lõi từ chối mọi lệnh tới khi mở khoá | `tauri-plugin-biometry` 0.2.8 |

Cấu hình lúc dịch (biến môi trường, không ghi vào kho):

- `INIX_GOOGLE_WEB_CLIENT_ID` (Android; thành `aud` của `id_token`), `INIX_GOOGLE_IOS_CLIENT_ID` (iOS). Máy chủ phải
  nhận cả hai trong `INIX_GOOGLE_CLIENT_IDS`. iOS còn cần client ID đảo ngược trong `CFBundleURLSchemes`
  (`gen/apple/project.yml`); Android cần client Android (tên gói + SHA-1 của khoá ký) trên Google Cloud.
- `INIX_ZALO_APP_ID`; `INIX_ZALO_REDIRECT` (mặc định `https://inix.vn/auth/zalo`): trang này phải chuyển tiếp nguyên
  `code` và `state` sang `inix://auth/zalo?…`.
- `INIX_RP_ID` (mặc định `inix.vn`), phải khớp `plugins.passkey.allowedOrigins` trong `tauri.conf.json`.
  `inix.vn` cần `/.well-known/apple-app-site-association` (`webcredentials`) và `/.well-known/assetlinks.json`
  (`get_login_creds`, SHA-256 khoá ký); máy chủ phải thêm origin `android:apk-key-hash:…` vào `INIX_RP_ORIGINS`.


## Giao diện

Theo bốn hình mẫu chủ nhà gửi (bản cuối: nền tối, màu cam). Một bản dựng chạy cả iPhone và iPad
(`TARGETED_DEVICE_FAMILY "1,2"`): dưới 768 px là thanh tab dưới đáy, từ 768 px là thanh bên trái, lưới ô tự tăng cột.

- Thanh tab (chủ nhà duyệt theo hình "iNIX Smart — Tính năng đầy đủ"): Trang chủ · Phòng · Tự động · Thiết bị · Khác.
  Nút "+" ở đầu Trang chủ mở tấm: thêm thiết bị, kịch bản, lịch, phòng, mời người.
- Vuốt ngang chỉ đổi tab tính năng trong cùng một trang (Kịch bản/Lịch/Điều kiện; Điều khiển/Lịch/Sử dụng/Cài đặt) và
  nhóm thiết bị (lật tại chỗ); không lật cả trang (đổi phòng bằng nút ‹ ›). Vuốt từ mép trái để quay lại. Kéo xuống ở đầu
  trang để tải lại.
- Khác → Giao diện: màu chủ đạo (6 màu + tự chọn), chế độ Theo máy/Tối/Sáng, nền chế độ sáng kiểu thư thái (Nắng sớm mặc định,
  Biển, Vườn, Hoàng hôn, Trơn: màu dịu + quầng sáng mờ, thẻ hơi trong có bóng mềm) và hình nền ảnh cho cả sáng/tối (Đà Lạt,
  Biển chiều, Ruộng bậc thang, Nhà bên hồ: ảnh tạo bằng AI, `img/bg-*.jpg`; Nhà phố: `img/home.jpg`), ảnh mờ nhẹ dưới lớp phủ
  để chữ rõ; lưu trên máy, thanh trạng thái đổi theo.
- Tận dụng máy: rung phản hồi (`tauri-plugin-haptics`), Face ID/vân tay trước khi mở khoá cửa, mở cổng, tắt an ninh
  (lệnh `confirm`), thông báo của hệ điều hành cho khói/rò nước/cửa mở (`tauri-plugin-notification`), bảng chia sẻ để
  gửi lời mời và mã nhận thiết bị, quét Bluetooth tìm bo mới (lệnh `ble_scan`), ô giờ/ngày của máy, tự điền mã OTP.
- Thiết bị trong nhà đi qua bo iNIX làm hub (`link`: Wi-Fi, Bluetooth, hồng ngoại, RF, Zigbee, Matter, RS485) hoặc là
  thiết bị ảo. Thêm thủ công theo loại + kênh + giao thức, hoặc để bo dò thiết bị trong mạng nhà. Thiết bị hồng ngoại/RF
  dùng nút đã học (bấm, học nút mới). Khách và thợ lắp không thấy nút điều khiển khoá cửa, cổng, cửa cuốn.
- Camera: ảnh chụp (lõi trả `{image: "data:image/jpeg;base64,…"}` cho phản hồi là ảnh); xem trực tiếp chỉ chép địa chỉ RTSP.
- Tự động hoá: giờ, số đo, sự kiện, vị trí (về/rời nhà); điều kiện khung giờ, người ở nhà, an ninh; nhánh Thì/Không thì.
- Vị trí nhà: toạ độ từ `tauri-plugin-geolocation`; bật "Tự báo khi về hoặc rời nhà" thì mỗi lần mở app so khoảng cách
  và gọi `POST …/presence` khi đổi trạng thái (không chạy nền khi app đóng).
- Màn nào máy chủ chưa có route (404/405) thì hiện "sắp có".
- Bộ điều khiển: tab Điều khiển chỉ còn loa/nhạc (hồng ngoại, RF thuộc thiết bị dùng nó; số đo ở mục không khí từng
  phòng); tab Cài đặt liệt kê thiết bị đang liên kết (`via_device`). Còi vẫn dùng được trong kịch bản, tự động hoá.
- Nhạc theo phòng qua Spotify của máy chủ (`music.js`, hợp đồng §9b: máy chủ giữ tài khoản Spotify của nhà, bo có loa là loa
  Spotify Connect của phòng; app chỉ gọi API iNIX). Theo hai hình mẫu chủ nhà: trang Nhạc `#/music` (tìm kiếm, phát ở phòng nào,
  nghe gần đây, danh sách phát, bài đã thích, thanh đang phát kính mờ), màn Đang phát (bìa tròn xoay, thanh sóng tua được, trộn,
  lặp, thích, âm lượng từng phòng, chuyển sang phòng khác, Tiếp theo; nền theo màu bìa). Thẻ nhạc ở Trang chủ, phòng, bộ điều
  khiển. Máy chủ chưa có API nhạc: mỗi phòng có loa (`speaker`) là một vùng, chỉ phát/tạm dừng và âm lượng.
- Trợ lý iNIX (`ai.js`, nút ✦ ở đầu Trang chủ và mục Khác): gửi `POST …/assistant {text, history}` (đề xuất §10); máy chủ
  chưa có thì tự hiểu lệnh tiếng Việt trên máy: bật/tắt, mở/đóng theo tên thiết bị, loại, phòng, "tất cả"; đặt nhiệt độ máy
  lạnh; mở/khoá cửa (vẫn hỏi Face ID); chạy kịch bản; hỏi nhiệt độ, độ ẩm, không khí, thiết bị đang bật. Mic: nút đọc chính
  tả của bàn phím iOS/Android. Phép thử: `node tests/ai-intent.js ui` (quét mọi từ chỉ loại + câu thường gặp).
- Thao tác nhanh: Trang chủ (màn rộng: đầu cột phải) và chi tiết phòng (kịch bản có điều khiển thiết bị trong phòng).
- Thêm camera dò được (Hikvision, Dahua): chỉ hỏi tài khoản (mặc định admin) và mật khẩu; "Kết nối thử" chạy trên điện thoại
  (`cam_test`, `src-tauri/src/cam.rs`: Digest RFC 2617 + ảnh ISAPI/`snapshot.cgi`), sai mật khẩu báo số lần còn thử trước khi
  camera khoá; thấy hình mới hiện Tên/Phòng/Lưu. Xem camera qua máy chủ (API §14, feat/cloud 946f232): mở trang
  camera là xem trực tiếp, hỏi `GET …/live` ~3 lần/giây (máy chủ nhờ hub đẩy khung hình), "● Trực tiếp" / "Đang kết nối camera…";
  Tạm dừng / Xem tiếp; dừng khi rời trang, chờ khi app chạy nền, tự dừng sau 5 phút. Máy chủ chưa có /live: chỉ ảnh chụp. SSE
  `snapshot` làm mới ảnh nhỏ. App không còn chép link RTSP.
- Màn Thêm thiết bị → Dò: chỉ chính điện thoại dò (máy chủ ở xa không biết trong nhà có gì), hai nguồn: (1) mạng nhà (`lan_scan`, `src-tauri/src/lan.rs`): thử TCP
  mọi địa chỉ /24 của Wi-Fi (bỏ 4G/VPN) trên cổng 6668 Tuya, 6053 ESPHome, 8000 Hikvision, 37777 Dahua, 554 RTSP, 80 + `/shelly`
  Shelly, khoảng 8 giây (iOS cấm multicast/broadcast khi chưa có quyền riêng của Apple nên không dùng ONVIF WS-Discovery/mDNS);
  đo thật 20/11/2026 trên mạng nhà: 7 Tuya + 5 camera Hikvision trong 8,2 s (`cargo test --lib lan::tests::live -- --ignored
  --nocapture`). Chạm camera/ESPHome/Shelly điền sẵn form thêm (Hikvision: ISAPI cổng 80).
  (2) Bluetooth điện thoại (bo iNIX). Thiết bị Tuya (lõi vẫn nhận ra, `ble::tuya_of`) không hiện vì phải qua Smart Life: mục
  "Tuya / Smart Life" ở Kết nối khác.
- Màn Thêm thiết bị → Dò: một lượt quét Bluetooth 8 giây (`ble_scan`) ra cả bo iNIX lẫn thiết bị Tuya vừa reset (dịch vụ
  0xFD50/0xA201, mã hãng 0x07D0 hoặc tên "TUYA…"; mã sản phẩm đọc từ dữ liệu FD50, `ble::tuya_of` có test), cùng danh sách bo dò
  trong mạng nhà. Chạm thiết bị Tuya mở màn liên kết Smart Life (kích hoạt vẫn qua Smart Life vì đám mây Tuya cấp khoá).
- Tuya / Smart Life (Khác → Tuya / Smart Life, API §13, feat/cloud 0d7a9d1): nhập Mã người dùng Smart Life → máy chủ trả
  ảnh QR → quét bằng app Smart Life (cùng máy thì "Lưu ảnh mã QR" qua bảng chia sẻ rồi quét bằng máy khác) → app hỏi
  `GET …/tuya/link` mỗi 2 giây tới khi liên kết / hết hạn (180 giây). Máy chủ chạy thử (demo) liên kết ngay. Sau đó chọn
  thiết bị (công tắc nhiều nút tách từng nút), chọn bo điều khiển và phòng rồi thêm. `local_key` không bao giờ tới app.
- Ảnh nhà / ảnh phòng (API §12, feat/cloud d14bbd7): chọn ở form Thêm/Sửa phòng, khi tạo nhà, hoặc Khác → Nhà của tôi
  (chọn xong lưu luôn). App cắt giữa khung 16:10 (tối đa 1600×1000) và nén JPEG ≤ 500 KB, gửi `POST …/photo {image}`;
  `photo` (số phiên bản) trên nhà/phòng là khoá bộ nhớ đệm; SSE `photo` đổi ảnh ngay ở máy khác. Máy chủ chưa có route thì
  ảnh chỉ nằm trên máy đó (localStorage). Chế độ sáng không có ảnh riêng: Trang chủ dùng ảnh nhà ban ngày `img/home-day.jpg`.
- Cảnh báo nổi bật (thẻ đỏ nhấp nháy, kèm lời khuyên): rò gas, khói, rò nước luôn hiện; cửa mở và chuyển động chỉ khi đang
  bật an ninh; CO₂ cao là nhắc nhở màu vàng. Hiện ở Trang chủ, chi tiết phòng, bảng điều khiển; ô phòng có viền đỏ.
  Chạm thẻ mở tấm chi tiết của thiết bị. Trạng thái đổi qua SSE thì trang vẽ lại ngay.
- Trang chủ và chi tiết phòng cùng bố cục: ảnh + số đo, cảnh báo, không khí (của phòng: biểu đồ từ bo trong phòng), chip
  nhóm thiết bị; mỗi mục thiết bị một hàng vuốt ngang. Nhóm "Tất cả" = Yêu thích (ô ghim qua menu ⋮) rồi các thiết bị còn
  lại (không lặp). Màn rộng (≥1000 px): hai cột, ảnh/không khí/thao tác nhanh thu gọn để vừa một màn iPad ngang. Trang Phòng:
  mỗi tầng một hàng vuốt ngang. Trang Thiết bị là lưới ô giãn theo cửa sổ (chạm biểu tượng để bật/tắt, chạm hai lần mở tấm).
- Trong lúc vuốt chỉ dịch nội dung theo ngón tay, không dựng lại trang (kể cả khi có sự kiện mới): dựng lại sẽ gỡ phần tử
  dưới ngón tay, iOS ngừng gửi sự kiện chạm và trang kẹt. Thả tay mới dựng tab mới; ngón thứ hai hoặc `touchcancel` đưa nội
  dung về chỗ cũ. Tấm chi tiết mở thì trang dưới bị ghim, không cuộn theo.
- Đang xử lý: chạy kịch bản (Thao tác nhanh, thẻ kịch bản) thì nền dâng từ dưới lên theo % việc đã xong (bước không cần
  chờ + bước bo đã xác nhận), góc hiện %; xong loé màu nhấn, lỗi viền đỏ;
  bật/tắt thiết bị qua hub có vòng quay trên ô (và tấm chi tiết) tới khi hub xác nhận, hub báo lỗi thì trả trạng thái cũ.
  Vòng quay chỉ hiện nếu chờ quá 0,15 s. Điện thoại: Thao tác nhanh và Phòng nằm trước lưới thiết bị.

## Bảng điều khiển (iPad gắn tường)

Khác → "Mở bảng điều khiển" (`#/panel`): toàn màn hình, không thanh tab; đồng hồ, ngày, nhiệt độ/độ ẩm trong nhà và
ngoài trời, thẻ không khí, nút an ninh, lọc theo phòng, ô thiết bị, kịch bản, ảnh camera. Màn hình luôn sáng (lệnh
`keep_awake` → `UIApplication.idleTimerDisabled`), mở app lại thì vào thẳng bảng; thoát cần Face ID hoặc mã máy. Dùng kèm
Guided Access của iOS (Cài đặt → Trợ năng) để khoá iPad trong app, và một tài khoản vai trò thành viên cho máy chung.
iPad 7–10 inch: dọc dùng bố cục điện thoại/tablet, ngang (≥ 1000 px) Trang chủ chia hai cột.

## App Store

App Store Connect: "iNIX Smart Home", Apple ID 6837167568, bundle `vn.inix.smarthome`, SKU `inix-smarthome`, ngôn ngữ
chính Tiếng Việt, đội TINO GROUP (`SRVX3YR33G`). Chưa tải bản dựng nào lên. Thông báo đẩy: app có `aps-environment`
(development cho bản debug) và gửi mã thiết bị lên `POST /v1/me/push-tokens`; máy chủ cần khoá APNs (.p8) để gửi.

## Hợp đồng với firmware

Đã ghi vào `cloud/PROTOCOL.md` mục 2 và 5: dịch vụ `esp_local_ctrl` `76750145-8de7-4421-a193-d499dcc3b6ad`
(endpoint 0xFF50–52), nạp Wi-Fi bằng dịch vụ mặc định của ESP-IDF với username SRP = `device_id`, password = mã trên
nhãn, tên quảng bá `iNIX-xxxx`, ESP-IDF ≥ 5.4. QR trên nhãn: `ix…:<mã trên nhãn>` (app cũng đọc `ix… <mã>` hoặc URL
có `?d=…&c=…`).

## Chưa làm

- Chạy thật Google, Apple, Zalo, passkey: cần client ID, app ID Zalo, trang chuyển tiếp và tệp xác minh trên `inix.vn`.
- Chọn hãng máy lạnh (`config`), quét Wi-Fi qua bo (`prov-scan`).
- Thông báo đẩy khi app đã tắt hẳn (máy chủ đã lưu mã đẩy, chờ APNs/FCM); xem camera trực tiếp trong app;
  báo về/rời nhà khi app đang đóng (cần geofence nền); mở app từ liên kết mời `inix.vn/moi/…`.
- Phần Bluetooth chưa chạy với bo thật (chưa có firmware); đã test lớp mã hoá và giao thức bằng bo giả.
