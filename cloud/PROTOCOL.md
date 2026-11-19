# Giao thức thiết bị iNIX Cloud, bản v1

Hợp đồng giữa bo ESP32-S3 iNIX (bo cảm biến, bo đầy đủ), máy chủ `inix-cloud` và app. Viết mới; tên số đo và mã hồng ngoại lấy từ giao thức node cũ (`firmware/README.md`, `firmware/khongkhi.yaml`, `firmware/ir.yaml` trên `master`).

## 1. Hình dạng

```
           ┌──────── MQTT/TLS ────────► inix-cloud ◄──── HTTPS ──── app (Tauri 2)
mỗi bo ────┤                            (xử lý mọi tác vụ)               │
           ├──── WebSocket/TLS (âm thanh sau "Mây ơi") ──► inix-cloud     │
           └──── Bluetooth LE (khi bo mất internet, app ở gần) ◄──────────┘
```

- **Mỗi bo nối thẳng máy chủ**, như thiết bị Wi-Fi của Tuya/Smart Life. Không có bo chủ, không có broker trong nhà.
- Máy chủ không phải broker: mỗi kết nối MQTT là một bo, và bo chỉ gửi được tin của chính nó.
- **Bo mất internet** (router còn hay mất đều được): app ở trong tầm Bluetooth điều khiển bo trực tiếp (mục 5).

## 2. Danh tính

- `device_id`: `ix` + 12 ký tự base32 thường (vd. `ix7k2m9q4w1zte`), in trên nhãn cùng **mã cài đặt** (`setup_code`, 10 ký tự). QR trên nhãn: `ix…:<mã cài đặt>`.
- **Mã cài đặt** cố định suốt đời bo: là Proof of Possession khi nạp Wi-Fi (mục 5.2) và là **mã nhận** ở lần nhận bo đầu tiên. Bo giữ salt/verifier SRP của mã này từ xưởng.
- **Mã nhận** chỉ để chuyển quyền sở hữu trên máy chủ: lần đầu bằng mã cài đặt; khi chủ cũ gỡ bo, máy chủ sinh mã nhận mới (chỉ hiện cho chủ cũ một lần) để giao cho người mua. Bo không cần biết mã nhận. Máy chủ chỉ lưu bản băm của mã nhận và của `secret`.
- `secret`: 64 ký tự hex, ghi vào bo khi đăng ký. Giai đoạn thử dùng `secret` làm mật khẩu MQTT; bản bán chuyển sang chứng chỉ thiết bị (khoá trong khối Digital Signature).
- `model`: `sensor` (bo cảm biến) hoặc `full` (bo đầy đủ).
- `local_key`: 32 byte (64 hex) do máy chủ sinh khi bo được nhận vào nhà, dùng cho Bluetooth (mục 5). Có `ver`, tăng mỗi lần đổi.
- Tên Bluetooth: `iNIX-` + 4 ký tự cuối của `device_id`.

## 3. Kết nối lên máy chủ

- MQTT 3.1.1, TLS cổng 8883 (cổng không TLS chỉ dùng khi phát triển).
- CONNECT: `client_id` = `username` = `device_id`, `password` = `secret`, `keep_alive` 30–60 giây. Sai thì CONNACK `BadUserNamePassword`; bo bị khoá thì `NotAuthorized`. Kết nối mới cùng `device_id` thay kết nối cũ.
- Sau CONNACK, bo SUBSCRIBE `v1/#` (QoS 1). Máy chủ gửi ngay `v1/d/{id}/key`.
- Máy chủ coi bo mất kết nối khi đóng TCP hoặc quá 1,5 × `keep_alive` không nhận gói nào.
- Mất internet: bo đệm số đo tối đa 2 giờ trong PSRAM, có mạng lại thì gửi bù kèm `ts`.

## 4. Topic

`{id}` luôn là `device_id` của chính bo đang nối.

| Topic | Chiều | Payload (JSON) |
|---|---|---|
| `v1/d/{id}/meta` | bo → | `{"model":"sensor","fw":"0.1.0","hw":"C"}` khi khởi động |
| `v1/d/{id}/state` | bo → | `{"ts":1763560000,"v":{"co2":612,"pm25":8}}`; `ts` (giây Unix) tuỳ chọn. Gửi khi đổi quá ngưỡng hoặc tối đa 30–60 giây một lần. |
| `v1/d/{id}/event` | bo → | `{"type":"smoke","on":true}`, `{"type":"ir_learned","pronto":"0000 006D …"}`, `{"type":"button","name":"…"}`, `{"type":"boot","reason":"…"}`, `{"type":"local_cmd","by":"ble","do":"…","ts":…}` (lệnh đã nhận qua Bluetooth lúc mất mạng) |
| `v1/d/{id}/ack` | bo → | `{"id":42,"ok":true}` hoặc `{"id":42,"ok":false,"err":"…"}` |
| `v1/d/{id}/cmd` | máy chủ → | `{"id":42,"do":"ac","args":{"code":"temp_24"},"exp":1763560030}`; bo bỏ lệnh khi giờ hiện tại > `exp` |
| `v1/d/{id}/key` | máy chủ → | `{"ver":3,"key":"<64 hex>"}`; `{"ver":n,"key":null}` khi bo chưa có chủ (xoá khoá). Bo lưu vào flash, dùng ngay cho Bluetooth. |

Trạng thái online/offline do máy chủ tự biết từ kết nối, bo không cần gửi.

### 4.1 Khoá số đo trong `state.v`

Giữ tên của node cũ để đối chiếu được số liệu:

| Khoá | Đơn vị | Nguồn |
|---|---|---|
| `co2`, `nhiet_do`, `do_am` | ppm, °C, % | SCD41 |
| `voc`, `nox` | chỉ số | SGP41 |
| `pm1`, `pm25`, `pm10` | µg/m³ | PMS7003 |
| `lux` | lx | BH1750 |
| `khoi` | 0/1 | buồng khói (0/1 để vẽ biểu đồ, viết luật bằng ngưỡng 0,5 như node cũ) |
| `rssi`, `uptime` | dBm, giây | Wi-Fi, thời gian chạy |

`true`/`false` được máy chủ lưu thành 1/0.

### 4.2 Lệnh (`do`)

Dùng chung cho MQTT và Bluetooth.

| `do` | `args` | Ghi chú |
|---|---|---|
| `ir_send` | `{"pronto":"0000 006D …"}` | Phát mã đã học (TV, loa, quạt); như `<node>/ir/send` cũ |
| `ac` | `{"code":"temp_24"}` | Mã nút máy lạnh như `<node>/ir/ac` cũ: `on`, `off`, `temp_<16–30>`, `mode_cool`, `mode_heat`, `mode_dry`, `mode_fan`, `mode_auto`, `fan_<1–3>`, `fan_auto`, `swing`, `sleep`, `turbo`. Hãng máy lạnh đặt bằng `config`. |
| `ir_learn` | `{}` | Bật thu 30 giây; mã thu được gửi bằng sự kiện `ir_learned` |
| `buzzer` | `{"on":true,"seconds":5}` | Còi |
| `volume` | `{"level":0–100}` | Bo đầy đủ: âm lượng số |
| `config` | `{"ac_platform":"coolix", …}` | Cấu hình lưu trong flash của bo |
| `ota` | `{"version":"0.2.0","url":"https://…","sha256":"…"}` | Chỉ qua MQTT. Tải bằng HTTPS, kiểm chữ ký (Secure Boot v2) và `sha256`, khởi động lại; không nối lại được máy chủ trong 5 phút thì quay về bản cũ |
| `reboot` | `{}` | |

Bo trả `ack` cho mọi lệnh, kể cả lệnh không hiểu (`ok:false`, `err:"unknown"`).

## 5. Bluetooth

### 5.1 Điều khiển khi bo mất internet

Tham chiếu: với thiết bị Wi-Fi + Bluetooth của Tuya, khi thiết bị bị coi là offline, khung panel tự chạy "local connection recovery" để nối thẳng qua Bluetooth của điện thoại và điều khiển ở gần; module combo tự chuyển sang chế độ điều khiển Bluetooth sau khoảng 3–5 phút mất WAN (tài liệu developer và support của Tuya).

- **Bo:** luôn chạy GATT server của thành phần ESP-IDF `esp_local_ctrl`, transport BLE, **Security 2** (trao khoá SRP6a, mã hoá AES-GCM đầu-cuối). Tài khoản SRP: `username` = `device_id`, `password` = `local_key` (64 hex). Bo tự tính salt/verifier mỗi khi nhận khoá mới qua `v1/d/{id}/key`.
- **Thuộc tính (property) của `esp_local_ctrl`:**

  | Tên | Quyền | Nội dung |
  |---|---|---|
  | `info` | đọc | `{"id":"ix…","model":"sensor","fw":"0.1.0","online":false,"key_ver":3}` |
  | `state` | đọc | `state.v` mới nhất (mục 4.1) |
  | `cmd` | ghi, rồi đọc | ghi `{"id":<số do app tự đặt>,"do":…,"args":…}` (như mục 4.2, không có `exp`); đọc lại `{"id":…,"ok":…,"err":…}` |

- **App:** khi còn mạng, lấy `GET /v1/homes/{home}/devices/{device}/local-key` → `{ver, key, ble_name}` cho mọi bo của các nhà mình là thành viên, lưu trong Keychain (iOS) / Keystore (Android). Khi máy chủ báo bo `offline` (hoặc chính điện thoại mất mạng), app quét Bluetooth tìm `ble_name`, mở phiên Security 2 bằng `local_key`, đọc `state` và ghi `cmd`.
- **Đổi khoá:** máy chủ đổi `local_key` mọi bo trong nhà khi gỡ một thành viên, khi khách/thợ lắp hết hạn, và xoá khoá khi bo bị gỡ khỏi nhà. Bo đang nối nhận khoá mới ngay; bo đang mất mạng nhận khi nối lại, nên **trong lúc bo mất mạng, khoá cũ vẫn mở được** (giới hạn đã biết).
- **Ghi nhận:** bo ghi lại lệnh nhận qua Bluetooth và gửi sự kiện `local_cmd` khi có mạng lại.
- **GATT:** dịch vụ `76750145-8de7-4421-a193-d499dcc3b6ad`; endpoint theo ESP-IDF: `esp_local_ctrl/version` 0xFF50, `esp_local_ctrl/session` 0xFF51, `esp_local_ctrl/control` 0xFF52 (UUID đặc tính = UUID dịch vụ với nhóm `0145` thay bằng mã 16 bit). Tên quảng bá `iNIX-` + 4 ký tự cuối `device_id`.
- **Phiên bản:** ESP-IDF ≥ 5.4 (Security 2 `sec_patch_ver` = 1, bộ đếm nonce); app (`app/src-tauri/src/ble/`) viết theo bản này.

### 5.2 Nạp Wi-Fi

- Thành phần `wifi_provisioning` của ESP-IDF, scheme BLE, dịch vụ mặc định `1775244d-6b43-439b-877c-060f2d9bed07`, cùng tên quảng bá `iNIX-xxxx`.
- Security 2: `username` = `device_id`, `password` = **mã cài đặt** in trên nhãn (cố định, mục 2), nên bán lại bo vẫn nạp Wi-Fi được bằng nhãn.
- Chỉ chạy khi bo chưa có Wi-Fi hoặc sau khi giữ nút reset.

## 6. Giọng nói

- **Trên bo:** mô hình đánh thức nhỏ chạy tại chỗ, chỉ nghe từ **"Mây ơi"** (TFLite Micro kiểu microWakeWord: 16 kHz, 40 đặc trưng mỗi 10 ms, suy luận mỗi 30 ms). Không có lệnh từ xa để mở micro. Vòng LED sáng suốt lúc gửi âm thanh.
- **Sau "Mây ơi":** bo mở WebSocket/TLS tới `wss://<máy chủ>/v1/device/voice`, header `Authorization: Basic base64(device_id:secret)`.

| Khung | Chiều | Nội dung |
|---|---|---|
| text `{"type":"start","rate":16000,"format":"pcm_s16le","wake":0.93}` | bo → | mở lượt nói |
| binary | bo → | PCM 16 kHz, 16 bit, mono, 20–40 ms mỗi khung |
| text `{"type":"end"}` | bo → | bo phát hiện im lặng (VAD của ESP-SR AFE) |
| text `{"type":"heard","text":"bật máy lạnh"}` | máy chủ → | câu nhận dạng được |
| text `{"type":"reply","text":"Dạ, đã bật máy lạnh"}` | máy chủ → | câu trả lời |
| binary | máy chủ → | âm thanh trả lời, PCM 16 kHz 16 bit mono, phát ra loa của bo |
| text `{"type":"done","listen":true}` | máy chủ → | `listen:true`: bo nghe tiếp tối đa 8 giây không cần gọi lại tên |

Máy chủ đóng phiên khi im quá 8 giây hoặc lượt nói dài quá 15 giây. Mất internet thì không có trợ lý (nhận dạng tiếng Việt chạy trên máy chủ).
