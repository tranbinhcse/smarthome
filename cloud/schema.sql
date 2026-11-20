-- Chạy mỗi lần khởi động; mọi lệnh đều an toàn khi chạy lại.
CREATE TABLE IF NOT EXISTS users (
  id          bigserial PRIMARY KEY,
  email       text UNIQUE,                     -- chữ thường; NULL nếu tạo bằng cách khác
  phone       text UNIQUE,                     -- +84…; NULL nếu chưa có
  name        text NOT NULL DEFAULT '',
  pass        text,                            -- argon2id PHC; NULL nếu không đăng nhập bằng mật khẩu
  webauthn_id text UNIQUE,                     -- id người dùng gửi cho passkey (sinh khi đăng ký passkey đầu tiên)
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Đăng nhập qua Google, Apple, Zalo. Không tự gộp theo email (chống chiếm tài khoản tạo trước bằng email chưa xác minh);
-- muốn gộp thì liên kết khi đã đăng nhập.
CREATE TABLE IF NOT EXISTS identities (
  provider   text NOT NULL CHECK (provider IN ('google','apple','zalo')),
  subject    text NOT NULL,                    -- sub của id_token, hoặc id Zalo
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  email      text,                             -- chỉ để hiện
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, subject),
  UNIQUE (user_id, provider)
);

-- Mã OTP qua SMS. Chỉ lưu bản băm; mỗi lần nhập đều tính một lần thử; tối đa 10 lần gửi mỗi ngày.
CREATE TABLE IF NOT EXISTS otp (
  target     text PRIMARY KEY,                 -- số điện thoại +84…
  code_hash  bytea NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts   int NOT NULL DEFAULT 0,
  sent_at    timestamptz NOT NULL,
  day        date NOT NULL DEFAULT current_date,
  sends      int NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS passkeys (
  cred_id      bytea PRIMARY KEY,
  user_id      bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  passkey      jsonb NOT NULL,                 -- webauthn_rs::Passkey (khoá công khai, bộ đếm)
  name         text NOT NULL DEFAULT '',
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash bytea PRIMARY KEY,               -- sha256 của token
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS homes (
  id         bigserial PRIMARY KEY,
  name       text NOT NULL,
  tz         text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS memberships (
  home_id    bigint NOT NULL REFERENCES homes ON DELETE CASCADE,
  user_id    bigint NOT NULL REFERENCES users ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('owner','admin','member','guest','installer')),
  expires_at timestamptz,                     -- bắt buộc với guest, installer (kiểm ở API)
  PRIMARY KEY (home_id, user_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS memberships_one_owner ON memberships (home_id) WHERE role = 'owner';

CREATE TABLE IF NOT EXISTS rooms (
  id      bigserial PRIMARY KEY,
  home_id bigint NOT NULL REFERENCES homes ON DELETE CASCADE,
  name    text NOT NULL,
  floor   int NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS devices (
  id          text PRIMARY KEY,
  model       text NOT NULL CHECK (model IN ('sensor','full')),
  secret_hash bytea NOT NULL,                 -- sha256 của secret (secret 256 bit ngẫu nhiên)
  claim_hash  bytea,                          -- sha256 của mã nhận; NULL khi đã có chủ
  home_id     bigint REFERENCES homes ON DELETE SET NULL,
  room_id     bigint REFERENCES rooms ON DELETE SET NULL,
  name        text NOT NULL DEFAULT '',
  local_key   bytea,                          -- khoá điều khiển qua Bluetooth (PROTOCOL.md mục 5); NULL khi chưa có chủ
  key_ver     int NOT NULL DEFAULT 0,          -- tăng mỗi lần đổi khoá
  blocked     boolean NOT NULL DEFAULT false,
  online      boolean NOT NULL DEFAULT false,
  fw          text NOT NULL DEFAULT '',
  reported    jsonb NOT NULL DEFAULT '{}',
  last_seen   timestamptz
);
CREATE INDEX IF NOT EXISTS devices_home ON devices (home_id);

-- ponytail: bảng thô một khối, xoá theo tuổi bằng DELETE; chia phân vùng tháng + bảng gộp 5 phút khi số bo lên hàng nghìn.
CREATE TABLE IF NOT EXISTS samples (
  home_id   bigint NOT NULL,                  -- giữ nhà lúc ghi: bo đổi chủ thì lịch sử cũ không theo sang
  device_id text NOT NULL,
  key       text NOT NULL,
  ts        bigint NOT NULL,                  -- giây Unix
  v         double precision NOT NULL
);
CREATE INDEX IF NOT EXISTS samples_lookup ON samples (home_id, device_id, key, ts);

CREATE TABLE IF NOT EXISTS commands (
  id         bigserial PRIMARY KEY,
  home_id    bigint NOT NULL REFERENCES homes ON DELETE CASCADE,
  device_id  text NOT NULL,
  user_id    bigint,
  body       jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  acked_at   timestamptz,
  ok         boolean,
  err        text
);

-- Mã hồng ngoại học được từ remote gốc (TV, quạt, loa…), dùng chung cho mọi thành viên của nhà.
CREATE TABLE IF NOT EXISTS ir_codes (
  id         bigserial PRIMARY KEY,
  home_id    bigint NOT NULL REFERENCES homes ON DELETE CASCADE,
  device_id  text NOT NULL,                    -- bo phát mã
  name       text NOT NULL,                    -- vd. "TV phòng khách: nguồn"
  pronto     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ir_codes_device ON ir_codes (home_id, device_id);

-- Nâng cấp CSDL tạo từ bản cũ: CREATE TABLE IF NOT EXISTS không thêm cột mới vào bảng đã có.
-- ponytail: các lệnh dưới chạy lại được; trước khi có khách thật thì chuyển sang migration đánh số (sqlx migrate).
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;                 -- trước 5e895c9
ALTER TABLE users ALTER COLUMN pass DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone text UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS webauthn_id text UNIQUE;
ALTER TABLE devices ADD COLUMN IF NOT EXISTS local_key bytea;      -- trước 9b668e1
ALTER TABLE devices ADD COLUMN IF NOT EXISTS key_ver int NOT NULL DEFAULT 0;

-- Kịch bản một chạm: danh sách bước [{device, do, args}] gửi lần lượt như lệnh thường.
CREATE TABLE IF NOT EXISTS scenes (
  id         bigserial PRIMARY KEY,
  home_id    bigint NOT NULL REFERENCES homes ON DELETE CASCADE,
  name       text NOT NULL,
  icon       text NOT NULL DEFAULT '',
  steps      jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS scenes_home ON scenes (home_id);
