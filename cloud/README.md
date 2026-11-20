# inix-cloud

Máy chủ cloud nhiều tài khoản của iNIX, viết mới bằng Rust: một tài khoản có nhiều nhà, mỗi nhà có nhiều bo ESP32-S3 (bo cảm biến, bo đầy đủ); **mỗi bo nối thẳng máy chủ** như thiết bị Smart Life, máy chủ xử lý mọi tác vụ; bo mất internet thì app ở gần điều khiển qua Bluetooth. Giao thức với bo: [PROTOCOL.md](PROTOCOL.md). Kế hoạch tổng: `research/2026-11-19-ke-hoach-cloud-nhieu-tai-khoan.md` (ngoài kho git).

Một tiến trình, hai cổng:

- **HTTP** (`INIX_HTTP`, mặc định `0.0.0.0:8080`): API cho app, `src/api.rs`.
- **MQTT** (`INIX_MQTT`, mặc định `0.0.0.0:8883`): các bo nối vào, `src/devlink.rs`. Máy chủ không phải broker: mỗi kết nối là một bo và bo chỉ gửi được tin của chính nó. Gói tin MQTT dùng bộ mã hoá của `rumqttc`.

Dữ liệu ở PostgreSQL (`schema.sql`, tự tạo bảng khi khởi động).

## Chạy thử trên máy (app + máy chủ + dữ liệu thử)

```bash
./dev.sh
```

Một lệnh: PostgreSQL thử (`.dev/pg`), `inix-cloud` (HTTP `127.0.0.1:8080`, MQTT `127.0.0.1:1883`, mã OTP in ra log), nạp dữ liệu thử, chạy bo giả lập cho mọi bo cần online. Mỗi lần chạy, dữ liệu thử tạo lại từ đầu. Giả lập Android gọi `http://10.0.2.2:8080`; điện thoại thật trong mạng nhà: `HOST=0.0.0.0 ./dev.sh`. Cổng đổi bằng `HTTP_PORT`, `MQTT_PORT`, `PGP`.

Dữ liệu thử (`src/seed.rs`, chi tiết kèm secret của bo ở `.dev/seed.json`), mật khẩu chung `inix-thu-123`:

| Tài khoản | Vai trò |
|---|---|
| `chu@inix.test` (số `+84900000001` để thử OTP) | chủ "Nhà phố Quận 7" và "Căn hộ Thảo Điền" |
| `admin@inix.test` | admin nhà phố |
| `thanhvien@inix.test` | member nhà phố và căn hộ |
| `khach@inix.test` | guest nhà phố, hết hạn sau 30 ngày |
| `tho@inix.test` | installer nhà phố, hết hạn sau 30 ngày |
| `khac@inix.test` | chủ "Nhà khác", để thử cách ly |

Nhà phố có 5 phòng, 4 bo (1 bo đầy đủ, 3 bo cảm biến; "Cảm biến phòng ngủ 2" luôn offline để thử Bluetooth), mã hồng ngoại mẫu, 3 kịch bản; mọi bo có 7 ngày lịch sử. Thêm 1 bo chưa nhận, mã QR in khi seed chạy, để thử luồng nhận bo. Bo giả lập trả ack mọi lệnh, đổi `may_lanh`/`am_luong` theo lệnh, và trả mã hồng ngoại giả 2 giây sau `ir_learn`.

## Chạy

```bash
DATABASE_URL=postgres://user:pass@127.0.0.1/inix \
INIX_ADMIN_TOKEN=$(head -c 32 /dev/urandom | xxd -p -c 64) \
INIX_TLS_CERT=cert.pem INIX_TLS_KEY=key.pem \
cargo run --release
```

Thiếu `INIX_TLS_CERT`/`INIX_TLS_KEY` thì cổng MQTT chạy không TLS (chỉ để phát triển; máy chủ in cảnh báo).

Đăng nhập (thiếu biến nào thì cách đó trả 503 "chưa cấu hình"): `INIX_GOOGLE_CLIENT_IDS`, `INIX_APPLE_CLIENT_IDS` (cách nhau dấu phẩy), `INIX_ZALO_APP_ID` + `INIX_ZALO_SECRET`, `INIX_RP_ID` + `INIX_RP_ORIGINS` (passkey, vd. `inix.vn` và `https://inix.vn`), `INIX_SMS=log` (in mã OTP ra log, chỉ để phát triển: chưa nối nhà cung cấp SMS).

Dựng trên macOS cần OpenSSL của Homebrew cho thư viện passkey: `export OPENSSL_DIR=$(brew --prefix openssl@3)`.

Đăng ký bo mới (nhân viên iNIX; `secret` và `setup_code` chỉ trả một lần, `secret` nạp vào bo, `device_id` + `setup_code` in lên nhãn):

```bash
curl -X POST http://127.0.0.1:8080/v1/admin/devices -H "authorization: Bearer $INIX_ADMIN_TOKEN" \
  -H 'content-type: application/json' -d '{"model":"sensor"}'
```

Giả lập một bo khi chưa có bo thật (mỗi bo một tiến trình):

```bash
SIM_MQTT=127.0.0.1:8883 SIM_ID=ix… SIM_SECRET=… cargo run --bin simdev
```

## API

Đăng nhập bằng `Authorization: Bearer <token>` hoặc cookie `inix` (từ `/v1/auth/login`).

| Route | Vai trò |
|---|---|
| `POST /v1/auth/register` `{email, password}`, `POST /v1/auth/login`, `POST /v1/auth/logout`, `GET /v1/me` | |
| `POST /v1/auth/otp/request` `{phone}` → 202 (mã 6 số qua SMS, hết hạn 5 phút, gửi lại sau 60 giây, tối đa 10 lần/ngày); `POST /v1/auth/otp/verify` `{phone, code}` → phiên (tạo tài khoản nếu chưa có; sai 5 lần thì mã bị khoá) | |
| `POST /v1/auth/oauth/google` và `/apple` `{id_token}` (Apple thêm `name` ở lần đầu); `/zalo` `{code, code_verifier}` (máy chủ tự đổi mã bằng secret) → phiên | |
| `POST /v1/auth/passkey/start` `{email}` hoặc `{phone}` → `{ticket, options}`; `POST /v1/auth/passkey/finish` `{ticket, credential}` → phiên | |
| `GET /v1/me/identities`; `POST /v1/me/identities/{google,apple,zalo}` (gắn), `DELETE …` (gỡ, phải còn ít nhất một cách đăng nhập); `POST /v1/me/phone` `{phone, code}` | đã đăng nhập |
| `GET /v1/me/passkeys`; `POST /v1/me/passkeys/start` → `{ticket, options}`; `POST /v1/me/passkeys/finish` `{ticket, credential, name}`; `DELETE /v1/me/passkeys/{id}` | đã đăng nhập |
| `GET /v1/homes`, `POST /v1/homes` (người tạo là chủ nhà) | đã đăng nhập |
| `GET /v1/homes/{home}`, `/state`, `/events` (SSE; tự đóng khi mất quyền, kiểm lại mỗi 15 giây) | mọi thành viên |
| `GET /v1/homes/{home}/devices/{device}/local-key` → `{ver, key, ble_name}` (khoá Bluetooth, PROTOCOL.md mục 5); `GET …/devices/{device}/ir-codes` → `{codes: [{id, name, pronto}]}` | mọi thành viên |
| `GET /v1/homes/{home}/history?device=&key=&hours=` | owner, admin, member |
| `POST /v1/homes/{home}/members` `{email hoặc phone, role, days}`, `DELETE …/members/{user}` | owner, admin |
| `POST /v1/homes/{home}/rooms` `{name, floor}`, `PATCH`/`DELETE …/rooms/{room}` (xoá phòng thì bo về chưa xếp phòng), `POST …/devices/claim` `{device_id, claim_code}` (lần đầu là mã cài đặt trên nhãn), `PATCH …/devices/{device}`, `POST/DELETE …/devices/{device}/ir-codes[/{code}]` `{name, pronto}` | owner, admin, installer |
| `DELETE /v1/homes/{home}/devices/{device}` (trả mã nhận mới, xoá khoá Bluetooth) | owner, admin |
| `POST /v1/homes/{home}/devices/{device}/commands` `{do, args}` → 202 `{id}`; 409 khi bo mất kết nối (app chuyển sang Bluetooth); `GET …/commands/{cmd}` | mọi thành viên |
| `GET /v1/homes/{home}/scenes`; `POST /v1/homes/{home}/scenes` `{name, icon, steps: [{device, do, args}]}`, `PATCH`/`DELETE …/scenes/{scene}` (owner, admin, installer); `POST …/scenes/{scene}/run` → `{results: [{device, do, command | error}]}` | mọi thành viên chạy được |
| `POST /v1/admin/devices` `{model}`, `POST /v1/admin/devices/{device}/block` `{blocked}`, `POST /v1/admin/users` `{email + password | phone, name}` | token quản trị |

Bảng vai trò nằm ở `HOME_ROUTES` trong `src/api.rs`; router chỉ dựng từ bảng đó. Người ngoài nhà nhận 404 (không lộ nhà có tồn tại), vai trò không đủ nhận 403. Khách (`guest`) và thợ lắp (`installer`) bắt buộc có số ngày hết hạn. Gỡ thành viên hoặc thành viên hết hạn thì khoá Bluetooth của mọi bo trong nhà được đổi.

## Kiểm thử

```bash
cargo test
```

Cần `initdb` và `pg_ctl` (Homebrew: `brew install postgresql`); mỗi test dựng một cụm PostgreSQL tạm rồi xoá. `tests/e2e.rs` gồm:

- bo gửi số đo, nhận lệnh, trả ack, nhận khoá Bluetooth trùng khoá app lấy qua API; bo rớt thì lệnh trả 409;
- gỡ thành viên: khoá Bluetooth đổi và tới bo ngay, người bị gỡ hết lấy được khoá, luồng SSE của họ đóng;
- bo này không gửi được tin thay bo khác; bo bị khoá không nối được;
- OTP: đăng nhập bằng số điện thoại, chặn gửi lại sớm, khoá mã sau 5 lần sai; Google/Apple: từ chối token sai `aud`, sai `iss`, hết hạn, ký bằng khoá lạ; Zalo qua máy chủ Zalo giả; không tự gộp tài khoản theo email;
- gắn/gỡ cách đăng nhập, không gỡ được cách cuối cùng; passkey đăng ký rồi đăng nhập bằng passkey phần mềm, không dùng lại được lượt cũ, người khác không hoàn tất được lượt của mình;
- bo đổi chủ thì lịch sử và mã hồng ngoại cũ ở lại nhà cũ, mã nhận cũ hết hiệu lực;
- kịch bản: lưu chỉ thiết bị trong nhà, chạy gửi lệnh tới bo online và báo lỗi bo offline; nhân viên tạo tài khoản bằng email hoặc số điện thoại; dữ liệu thử dùng được với từng vai trò;
- quét mọi route trong `HOME_ROUTES`: chưa đăng nhập 401, người ngoài 404, vai trò thiếu 403.

## Chưa làm

- Nối nhà cung cấp SMS brandname (đang chỉ có chế độ in mã ra log); xác minh email khi đăng ký bằng email; đăng nhập passkey không cần gõ email.
- Gọi Zalo thật: đường dẫn và tên trường theo tài liệu OAuth v4 của Zalo qua nguồn phụ, chưa thử với tài khoản Zalo thật.
- Cổng giọng nói `/v1/device/voice` (PROTOCOL.md mục 6), luật tự động, cảnh báo và thông báo, OTA.
- Chứng chỉ thiết bị (đang dùng `secret` làm mật khẩu MQTT), giới hạn số lần thử đăng nhập và mã nhận, RLS trong PostgreSQL.
- Số đo thô giữ 30 ngày bằng `DELETE` mỗi giờ; chưa có bảng gộp 5 phút và phân vùng.
- Sự kiện SSE nằm trong RAM của một tiến trình.
