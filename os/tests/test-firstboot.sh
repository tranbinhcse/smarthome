#!/bin/sh
# Kiểm /usr/lib/inix/firstboot trên gốc giả (INIX_ROOT), chạy trên máy dựng: os/tests/test-firstboot.sh
set -u
fb=$(pwd)/os/packages/inix-base/firstboot
fail=0
bad() { echo "HỎNG: $*"; fail=1; }
envs="hubd hikbridge tuya-bridge voiced mosquitto"
files() { for e in $envs; do echo "$1/etc/inix/$e.env"; done; echo "$1/etc/mosquitto/inix-passwd"; }
val() { sed -n "s/^$2=//p" "$1"; }

a=$(mktemp -d) b=$(mktemp -d)
INIX_ROOT=$a "$fb" || bad "chạy lần 1 lỗi"
for f in $(files "$a"); do [ -s "$f" ] || bad "thiếu $f"; done
for e in $envs; do
  [ "$(stat -c %a "$a/etc/inix/$e.env" 2>/dev/null)" = 600 ] || bad "$e.env không phải 0600"
done
[ -f "$a/var/lib/inix/firstboot.done" ] || bad "thiếu cờ xong"
# thư mục cha phải đi qua được: dịch vụ chạy bằng user riêng (hubd, tuya) có StateDirectory=inix/<dịch vụ>
for d in var/lib/inix etc/inix; do
  [ "$(stat -c %a "$a/$d")" = 755 ] || bad "/$d phải 0755 (đang $(stat -c %a "$a/$d"))"
done
pin=$(val "$a/etc/inix/hubd.env" HUBD_PIN)
echo "$pin" | grep -qE '^[0-9]{6}$' || bad "PIN không phải 6 chữ số: '$pin'"
pw=$(cat "$a"/etc/inix/*.env | sed -n 's/^\(HUBD_MQTT_PASS\|HUBD_MQTT_ADMIN_PASS\|MQTT_PASS\|MQTT_ADMIN_PASS\)=//p' | sort -u)
for p in $pw; do [ ${#p} -ge 32 ] || bad "mật khẩu MQTT ngắn hơn 32 ký tự"; done
[ "$(echo "$pw" | wc -l)" -ge 5 ] || bad "các dịch vụ dùng chung mật khẩu MQTT"
for u in hubd tuya hik voiced; do grep -q "^$u:" "$a/etc/mosquitto/inix-passwd" || bad "inix-passwd thiếu $u"; done
# không có tài khoản node dùng chung: mỗi node có tài khoản riêng qua dynamic security (trang Node), ACL của passwd rộng (#)
grep -q "^node:" "$a/etc/mosquitto/inix-passwd" && bad "inix-passwd không được có tài khoản node dùng chung"
grep -q "$(val "$a/etc/inix/voiced.env" MQTT_PASS)" "$a/etc/mosquitto/inix-passwd" && bad "inix-passwd chứa mật khẩu chưa băm"

[ "$(stat -c %a "$a/etc/inix/secrets")" = 600 ] || bad "/etc/inix/secrets không phải 0600"

# lần 2: không đổi gì
before=$(files "$a" | xargs sha256sum)
INIX_ROOT=$a "$fb" || bad "chạy lần 2 lỗi"
[ "$before" = "$(files "$a" | xargs sha256sum)" ] || bad "chạy lần 2 làm đổi bí mật"

# mất điện giữa chừng: mất cờ xong và một file .env → chạy lại đủ file, giữ đúng bí mật cũ
rm -f "$a/var/lib/inix/firstboot.done" "$a/etc/inix/voiced.env"
INIX_ROOT=$a "$fb" || bad "chạy lại sau mất điện lỗi"
[ -s "$a/etc/inix/voiced.env" ] && [ -f "$a/var/lib/inix/firstboot.done" ] || bad "chạy lại không đủ file"
[ "$(val "$a/etc/inix/hubd.env" HUBD_PIN)" = "$pin" ] || bad "chạy lại đổi PIN"
[ "$(val "$a/etc/inix/voiced.env" HUBD_ASSISTANT_TOKEN)" = "$(val "$a/etc/inix/hubd.env" HUBD_ASSISTANT_TOKEN)" ] ||
  bad "token trợ lý của voiced và hubd lệch nhau"

# mất điện sau khi đã có cờ xong mà file chưa xuống đĩa: cờ còn, file rỗng → lần sau phải tự chữa, không phải gõ lệnh
: > "$a/etc/inix/hubd.env"; : > "$a/etc/mosquitto/inix-passwd"
INIX_ROOT=$a "$fb" || bad "tự chữa lỗi"
[ "$(val "$a/etc/inix/hubd.env" HUBD_PIN)" = "$pin" ] || bad "tự chữa: hubd.env không dựng lại đúng PIN cũ"
grep -q '^hubd:' "$a/etc/mosquitto/inix-passwd" || bad "tự chữa: inix-passwd không dựng lại"
# mất cả file gốc secrets: sinh bộ mới, mọi file khớp nhau
: > "$a/etc/inix/secrets"
INIX_ROOT=$a "$fb" || bad "tự chữa khi mất secrets lỗi"
[ -s "$a/etc/inix/secrets" ] || bad "tự chữa: không sinh lại secrets"
[ "$(val "$a/etc/inix/voiced.env" HUBD_ASSISTANT_TOKEN)" = "$(val "$a/etc/inix/hubd.env" HUBD_ASSISTANT_TOKEN)" ] ||
  bad "tự chữa: token trợ lý của voiced và hubd lệch nhau"

# hai máy: bí mật khác nhau
INIX_ROOT=$b "$fb" || bad "chạy trên gốc thứ hai lỗi"
[ "$(val "$a/etc/inix/hubd.env" HUBD_MQTT_PASS)" != "$(val "$b/etc/inix/hubd.env" HUBD_MQTT_PASS)" ] || bad "hai máy trùng mật khẩu"

rm -rf "$a" "$b"
[ $fail = 0 ] && echo "test-firstboot: OK" || echo "test-firstboot: HỎNG"
exit $fail
