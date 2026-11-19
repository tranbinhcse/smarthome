# inix-cloud

Máy chủ cloud nhiều tài khoản của iNIX, viết mới bằng Rust: một tài khoản có nhiều nhà, mỗi nhà có nhiều bo ESP32-S3 (bo cảm biến, bo đầy đủ); **mỗi bo nối thẳng máy chủ** như thiết bị Smart Life, máy chủ xử lý mọi tác vụ; bo mất internet thì app ở gần điều khiển qua Bluetooth. Giao thức với bo: [PROTOCOL.md](PROTOCOL.md). Kế hoạch tổng: `research/2026-11-19-ke-hoach-cloud-nhieu-tai-khoan.md` (ngoài kho git).

Một tiến trình, hai cổng:

- **HTTP** (`INIX_HTTP`, mặc định `0.0.0.0:8080`): API cho app, `src/api.rs`.
- **MQTT** (`INIX_MQTT`, mặc định `0.0.0.0:8883`): các bo nối vào, `src/devlink.rs`. Máy chủ không phải broker: mỗi kết nối là một bo và bo chỉ gửi được tin của chính nó. Gói tin MQTT dùng bộ mã hoá của `rumqttc`.

Dữ liệu ở PostgreSQL (`schema.sql`, tự tạo bảng khi khởi động).

## Chạy

```bash
DATABASE_URL=postgres://user:pass@127.0.0.1/inix \
INIX_ADMIN_TOKEN=$(head -c 32 /dev/urandom | xxd -p -c 64) \
INIX_TLS_CERT=cert.pem INIX_TLS_KEY=key.pem \
cargo run --release
```

Thiếu `INIX_TLS_CERT`/`INIX_TLS_KEY` thì cổng MQTT chạy không TLS (chỉ để phát triển; máy chủ in cảnh báo).

Đăng ký bo mới (nhân viên iNIX; `secret` và `claim_code` chỉ trả một lần, `secret` nạp vào bo, `device_id` + `claim_code` in lên nhãn):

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
| `POST /v1/auth/register`, `POST /v1/auth/login`, `POST /v1/auth/logout`, `GET /v1/me` | |
| `GET /v1/homes`, `POST /v1/homes` (người tạo là chủ nhà) | đã đăng nhập |
| `GET /v1/homes/{home}`, `/state`, `/events` (SSE; tự đóng khi mất quyền, kiểm lại mỗi 15 giây) | mọi thành viên |
| `GET /v1/homes/{home}/devices/{device}/local-key` → `{ver, key, ble_name}` (khoá Bluetooth, PROTOCOL.md mục 5) | mọi thành viên |
| `GET /v1/homes/{home}/history?device=&key=&hours=` | owner, admin, member |
| `POST /v1/homes/{home}/members` `{email, role, days}`, `DELETE …/members/{user}` | owner, admin |
| `POST /v1/homes/{home}/rooms`, `POST …/devices/claim` `{device_id, claim_code}`, `PATCH …/devices/{device}` | owner, admin, installer |
| `DELETE /v1/homes/{home}/devices/{device}` (trả mã nhận mới, xoá khoá Bluetooth) | owner, admin |
| `POST /v1/homes/{home}/devices/{device}/commands` `{do, args}` → 202 `{id}`; 409 khi bo mất kết nối (app chuyển sang Bluetooth); `GET …/commands/{cmd}` | mọi thành viên |
| `POST /v1/admin/devices` `{model}`, `POST /v1/admin/devices/{device}/block` `{blocked}` | token quản trị |

Bảng vai trò nằm ở `HOME_ROUTES` trong `src/api.rs`; router chỉ dựng từ bảng đó. Người ngoài nhà nhận 404 (không lộ nhà có tồn tại), vai trò không đủ nhận 403. Khách (`guest`) và thợ lắp (`installer`) bắt buộc có số ngày hết hạn. Gỡ thành viên hoặc thành viên hết hạn thì khoá Bluetooth của mọi bo trong nhà được đổi.

## Kiểm thử

```bash
cargo test
```

Cần `initdb` và `pg_ctl` (Homebrew: `brew install postgresql`); mỗi test dựng một cụm PostgreSQL tạm rồi xoá. `tests/e2e.rs` gồm:

- bo gửi số đo, nhận lệnh, trả ack, nhận khoá Bluetooth trùng khoá app lấy qua API; bo rớt thì lệnh trả 409;
- gỡ thành viên: khoá Bluetooth đổi và tới bo ngay, người bị gỡ hết lấy được khoá, luồng SSE của họ đóng;
- bo này không gửi được tin thay bo khác; bo bị khoá không nối được;
- bo đổi chủ thì lịch sử cũ ở lại nhà cũ, mã nhận cũ hết hiệu lực;
- quét mọi route trong `HOME_ROUTES`: chưa đăng nhập 401, người ngoài 404, vai trò thiếu 403.

## Chưa làm

- Cổng giọng nói `/v1/device/voice` (PROTOCOL.md mục 6), luật tự động, cảnh báo và thông báo, OTA.
- Chứng chỉ thiết bị (đang dùng `secret` làm mật khẩu MQTT), giới hạn số lần thử đăng nhập và mã nhận, RLS trong PostgreSQL.
- Số đo thô giữ 30 ngày bằng `DELETE` mỗi giờ; chưa có bảng gộp 5 phút và phân vùng.
- Sự kiện SSE nằm trong RAM của một tiến trình.
