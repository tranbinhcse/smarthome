# Giao thức thiết bị iNIX Cloud, bản v1

Hợp đồng giữa bo ESP32-S3 iNIX (bo cảm biến, bo đầy đủ) và máy chủ `inix-cloud`. Viết mới; tên số đo và mã hồng ngoại lấy từ giao thức node cũ (`firmware/README.md`, `firmware/khongkhi.yaml`, `firmware/ir.yaml` trên `master`) để không phải đổi thói quen.

## 1. Hình dạng

```
bo con ──MQTT trong LAN──► BO CHỦ ──MQTT/TLS──► inix-cloud (máy chủ)
                            (broker nhỏ)          xử lý mọi tác vụ
bo bất kỳ ──WebSocket/TLS (âm thanh, sau "Mây ơi")──► inix-cloud
```

- Mỗi nhà có đúng **một bo chủ**. Bo con nối vào broker của bo chủ; bo chủ giữ **một** kết nối lên máy chủ và chuyển nguyên topic hai chiều (không đổi tiền tố, không sửa nội dung).
- Máy chủ không phải broker: nó chỉ nói chuyện với từng bo chủ. Kết nối nào thì máy chủ biết bo nào đang nói, nên một bo chủ chỉ gửi được tin của chính nó và bo con trong nhà của nó.

## 2. Danh tính

- `device_id`: `ix` + 12 ký tự base32 thường (vd. `ix7k2m9q4w1zte`), in trên nhãn cùng **mã nhận** (10 ký tự). Máy chủ chỉ lưu bản băm của mã nhận và của `secret`.
- `secret`: 64 ký tự hex, ghi vào bo khi đăng ký. Giai đoạn thử dùng `secret` làm mật khẩu MQTT; bản bán chuyển sang chứng chỉ thiết bị (khoá trong khối Digital Signature).
- `model`: `sensor` (bo cảm biến) hoặc `full` (bo đầy đủ).

## 3. Kết nối lên máy chủ (bo chủ)

- MQTT 3.1.1, TLS cổng 8883 (cổng 1883 không TLS chỉ dùng khi phát triển).
- CONNECT: `client_id` = `device_id`, `username` = `device_id`, `password` = `secret`, `keep_alive` 30–60 giây. Sai thì CONNACK `BadUserNamePassword`. Bo bị khoá thì `NotAuthorized`.
- Kết nối mới cùng `device_id` thay kết nối cũ.
- Sau CONNACK, bo SUBSCRIBE `v1/#` (QoS 1). Máy chủ gửi ngay `v1/role`, và nếu bo là bo chủ thì gửi thêm `v1/children`; gửi lại mỗi khi vai trò hay danh sách đổi.
- **Vai trò do máy chủ quyết:** bo mới nạp Wi-Fi luôn nối thẳng máy chủ (chưa biết bo chủ ở đâu). Nhận `{"role":"hub"}` thì bật broker LAN và giữ kết nối; nhận `{"role":"node"}` thì ngắt máy chủ, tìm bo chủ qua mDNS và nối vào đó; `{"role":null}` (chưa có chủ) thì giữ kết nối chờ được nhận. Bo con mất bo chủ quá 5 phút thì tự nối thẳng máy chủ để hỏi lại vai trò; nhờ vậy chủ nhà đổi bo chủ được ngay cả khi bo chủ cũ đã chết.
- Máy chủ coi bo chủ mất kết nối khi đóng TCP hoặc quá 1,5 × `keep_alive` không nhận gói nào; lúc đó mọi bo trong nhà hiện `offline`.

## 4. Topic

Như nhau trong LAN và lên máy chủ. `{id}` là `device_id` của bo mà tin nói tới.

| Topic | Chiều | Payload (JSON) |
|---|---|---|
| `v1/d/{id}/status` | bo → | `"online"` / `"offline"`. Bo chủ tự gửi `"offline"` khi bo con rớt khỏi LAN. |
| `v1/d/{id}/meta` | bo → | `{"model":"sensor","fw":"0.1.0","hw":"C"}` khi khởi động |
| `v1/d/{id}/state` | bo → | `{"ts":1763560000,"v":{"co2":612,"pm25":8}}`; `ts` (giây Unix) tuỳ chọn. Gửi khi đổi quá ngưỡng hoặc tối đa 30–60 giây một lần. |
| `v1/d/{id}/event` | bo → | `{"type":"smoke","on":true}`, `{"type":"ir_learned","pronto":"0000 006D …"}`, `{"type":"button","name":"…"}`, `{"type":"boot","reason":"…"}` |
| `v1/d/{id}/ack` | bo → | `{"id":42,"ok":true}` hoặc `{"id":42,"ok":false,"err":"…"}` |
| `v1/d/{id}/cmd` | máy chủ → | `{"id":42,"do":"ac","args":{"code":"temp_24"},"exp":1763560030}`; bo bỏ lệnh khi giờ hiện tại > `exp` |
| `v1/role` | máy chủ → bo đang nối máy chủ | `{"role":"hub"}`, `{"role":"node","hub":"ix…"}` hoặc `{"role":null}` (mục 3) |
| `v1/children` | máy chủ → bo chủ | `[{"id":"ix…","h":"<sha256 hex của secret>"}]`: bo con được phép nối vào bo chủ. `h` để bo chủ kiểm mật khẩu bo con trong LAN mà không cần biết `secret`. |

Máy chủ bỏ (và ghi nhật ký) tin của `{id}` không phải chính bo chủ hay bo con trong nhà của nó.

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

Số `true`/`false` được máy chủ lưu thành 1/0.

### 4.2 Lệnh (`cmd.do`)

| `do` | `args` | Ghi chú |
|---|---|---|
| `ir_send` | `{"pronto":"0000 006D …"}` | Phát mã đã học (TV, loa, quạt); như `<node>/ir/send` cũ |
| `ac` | `{"code":"temp_24"}` | Mã nút máy lạnh như `<node>/ir/ac` cũ: `on`, `off`, `temp_<16–30>`, `mode_cool`, `mode_heat`, `mode_dry`, `mode_fan`, `mode_auto`, `fan_<1–3>`, `fan_auto`, `swing`, `sleep`, `turbo`. Hãng máy lạnh đặt bằng lệnh `config`. |
| `ir_learn` | `{}` | Bật thu 30 giây; mã thu được gửi bằng sự kiện `ir_learned` (như `<node>/ir/learned` cũ) |
| `buzzer` | `{"on":true,"seconds":5}` | Còi |
| `volume` | `{"level":0–100}` | Bo đầy đủ: âm lượng số |
| `config` | `{"ac_platform":"coolix", …}` | Cấu hình lưu trong flash của bo |
| `ota` | `{"version":"0.2.0","url":"https://…","sha256":"…"}` | Tải bằng HTTPS, kiểm chữ ký (Secure Boot v2) và `sha256`, khởi động lại; không xác nhận chạy tốt trong 5 phút thì quay về bản cũ |
| `reboot` | `{}` | |

Bo trả `ack` cho mọi lệnh, kể cả lệnh không hiểu (`ok:false`, `err:"unknown"`).

## 5. Trong LAN (bo con ↔ bo chủ)

- Bo chủ chạy broker MQTT (thành phần ESP-IDF `espressif/mosquitto`), quảng bá mDNS `_inix-hub._tcp`.
- Bo con CONNECT với `username` = `device_id`, `password` = `secret`. Bo chủ chấp nhận khi `sha256(password)` trùng `h` trong `v1/children`; bo không có trong danh sách bị từ chối hoặc bị ngắt ngay khi bị gỡ.
- Bo chủ chuyển lên máy chủ `v1/d/+/{status,meta,state,event,ack}` của bo con, và chuyển xuống `v1/d/{id}/cmd` cho đúng bo con.
- Bo chủ cũng tự publish dữ liệu của mình theo cùng topic.
- Mất internet: bo chủ vẫn giữ broker LAN; số đo chưa gửi được đệm tối đa 2 giờ trong PSRAM rồi gửi bù (có `ts`).

## 6. Giọng nói

- **Trên bo:** mô hình đánh thức nhỏ chạy tại chỗ, chỉ nghe từ **"Mây ơi"** (TFLite Micro kiểu microWakeWord: 16 kHz, 40 đặc trưng mỗi 10 ms, suy luận mỗi 30 ms). Không có lệnh từ xa để mở micro. Vòng LED sáng suốt lúc gửi âm thanh.
- **Sau "Mây ơi":** bo mở WebSocket/TLS tới `wss://<máy chủ>/v1/device/voice` (thẳng qua router, không qua bo chủ), header `Authorization: Basic base64(device_id:secret)`.

| Khung | Chiều | Nội dung |
|---|---|---|
| text `{"type":"start","rate":16000,"format":"pcm_s16le","wake":0.93}` | bo → | mở lượt nói |
| binary | bo → | PCM 16 kHz, 16 bit, mono, 20–40 ms mỗi khung |
| text `{"type":"end"}` | bo → | bo phát hiện im lặng (VAD của ESP-SR AFE) |
| text `{"type":"heard","text":"bật máy lạnh"}` | máy chủ → | câu nhận dạng được |
| text `{"type":"reply","text":"Dạ, đã bật máy lạnh"}` | máy chủ → | câu trả lời |
| binary | máy chủ → | âm thanh trả lời, PCM 16 kHz 16 bit mono, phát ra loa của bo |
| text `{"type":"done","listen":true}` | máy chủ → | `listen:true`: bo nghe tiếp tối đa 8 giây không cần gọi lại tên (như hội thoại liền mạch của trợ lý cũ) |

Máy chủ đóng phiên khi im quá 8 giây hoặc lượt nói dài quá 15 giây.
