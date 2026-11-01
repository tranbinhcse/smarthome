#!/bin/sh
# Kiểm /usr/lib/inix/mosquitto-prestart trên gốc giả (INIX_ROOT), chạy trên máy dựng.
set -u
ps=$(pwd)/os/packages/inix-base/mosquitto-prestart
fail=0; bad() { echo "HỎNG: $*"; fail=1; }
a=$(mktemp -d); mkdir -p "$a/var/lib/mosquitto"; f=$a/var/lib/mosquitto/dynamic-security.json
export INIX_ROOT=$a MQTT_ADMIN_USER=hubd-admin MQTT_ADMIN_PASS=pass1234567890pass
"$ps" || bad "lần đầu lỗi"
grep -q '"hubd-admin"' "$f" || bad "lần đầu không tạo tài khoản quản trị"
# file rỗng (mất điện sau khi tạo file) phải được tạo lại, không coi là đã có
: > "$f"; "$ps" || bad "file rỗng: lỗi"
grep -q '"hubd-admin"' "$f" || bad "file rỗng không được tạo lại"
# đổi mật khẩu quản trị (bí mật sinh lại): file vẫn là JSON hợp lệ, chỉ một tài khoản quản trị
MQTT_ADMIN_PASS=khac0987654321khac "$ps" || bad "đổi mật khẩu lỗi"
python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert [c['username'] for c in d['clients']]==['hubd-admin']" "$f" ||
  bad "sau khi đổi mật khẩu file không hợp lệ"
# mật khẩu lưu trong file phải là mật khẩu mới (PBKDF2-SHA512 của plugin dynamic security), không chỉ "không lỗi"
pbkdf2() { python3 -c "import json,sys,hashlib,base64 as b; c=json.load(open(sys.argv[1]))['clients'][0]
sys.exit(hashlib.pbkdf2_hmac('sha512', sys.argv[2].encode(), b.b64decode(c['salt']), c['iterations'], 64) != b.b64decode(c['password']))" "$f" "$1"; }
pbkdf2 khac0987654321khac || bad "mật khẩu quản trị trong file không đổi theo bí mật mới"
# chạy lại cùng mật khẩu: không ghi lại file
h=$(sha256sum < "$f"); MQTT_ADMIN_PASS=khac0987654321khac "$ps" || bad "chạy lại lỗi"
[ "$h" = "$(sha256sum < "$f")" ] || bad "chạy lại cùng mật khẩu làm đổi file"
rm -rf "$a"
[ $fail = 0 ] && echo "test-mosquitto-prestart: OK" || echo "test-mosquitto-prestart: HỎNG"
exit $fail
