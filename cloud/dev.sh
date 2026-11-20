#!/bin/sh
# Chạy máy chủ thử trên máy này: PostgreSQL thử (.dev/pg), inix-cloud (mã OTP in ra log), dữ liệu thử, bo giả lập.
#   ./dev.sh             máy chủ nghe ở 127.0.0.1 (giả lập iOS dùng 127.0.0.1, giả lập Android dùng 10.0.2.2)
#   HOST=0.0.0.0 ./dev.sh   cho điện thoại thật trong mạng nhà nối vào (chỉ dùng mạng tin cậy: tài khoản thử công khai)
#   HTTP_PORT=8080 MQTT_PORT=1883 PGP=25432 là cổng mặc định, đổi được khi trùng.
# Ctrl-C để dừng hết. Mỗi lần chạy, dữ liệu thử được tạo lại từ đầu.
set -eu
cd "$(dirname "$0")"
D=.dev
PGP=${PGP:-25432}
HOST=${HOST:-127.0.0.1}
HTTP_PORT=${HTTP_PORT:-8080}
MQTT_PORT=${MQTT_PORT:-1883}
export LC_ALL=C
export OPENSSL_DIR="${OPENSSL_DIR:-$(brew --prefix openssl@3 2>/dev/null || true)}"
export CARGO_PROFILE_DEV_DEBUG=0
mkdir -p "$D"

[ -d "$D/pg" ] || initdb -A trust -U postgres --no-locale -E UTF8 -D "$D/pg" >/dev/null
pg_ctl -w -l "$D/pg.log" -D "$D/pg" -o "-k '' -p $PGP -c listen_addresses=127.0.0.1" start >/dev/null 2>&1 || true

cargo build --bins

export DATABASE_URL="postgres://postgres@127.0.0.1:$PGP/postgres"
export INIX_ADMIN_TOKEN=dev-admin-token-0123456789abcdef0123
export INIX_SMS=log
export INIX_HTTP="$HOST:$HTTP_PORT"
export INIX_MQTT="$HOST:$MQTT_PORT"

CLOUD=""; SIM=""
stop() {
  [ -n "$SIM" ] && kill "$SIM" 2>/dev/null || true
  [ -n "$CLOUD" ] && kill "$CLOUD" 2>/dev/null || true
  pg_ctl -m fast -D "$D/pg" stop >/dev/null 2>&1 || true
}
trap stop EXIT INT TERM

./target/debug/inix-cloud &
CLOUD=$!
i=0; until curl -s -o /dev/null "http://127.0.0.1:$HTTP_PORT/v1/me"; do
  i=$((i + 1)); [ $i -gt 100 ] && { echo "máy chủ không lên"; exit 1; }; sleep 0.2
done

./target/debug/seed --reset --out "$D/seed.json"
echo "Token quản trị (/v1/admin/*): $INIX_ADMIN_TOKEN"
echo "API: http://$HOST:$HTTP_PORT   MQTT: $HOST:$MQTT_PORT"

SIM_MQTT="127.0.0.1:$MQTT_PORT" SIM_SEED="$D/seed.json" ./target/debug/simdev &
SIM=$!
wait "$CLOUD"
