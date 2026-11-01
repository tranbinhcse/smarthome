#!/bin/bash
# Kiểm khói một máy vừa cài iNIX Smart OS. Chạy trên máy dựng: os/tests/smoke.sh 10.99.0.11
# Khoá root thử ~/.ssh/inix-test (bản ISO thử cài sẵn khoá công khai của nó). Máy thử sẽ được khởi động lại hai lần.
set -u
ip=${1:?IP máy thử}
key=${KEY:-$HOME/.ssh/inix-test}
units="inix-hubd mosquitto inix-go2rtc inix-hikbridge inix-tuya-bridge inix-voiced avahi-daemon inix-firewall"
allowed=" 22 8080 8443 1883 1704 8555 "
fail=0
bad() { echo "HỎNG: $*"; fail=1; }
r() { ssh -i "$key" -o BatchMode=yes -o ConnectTimeout=8 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null \
        -o LogLevel=ERROR "root@$ip" "$@"; }
wait_up() { for _ in $(seq 60); do r true 2>/dev/null && return 0; sleep 5; done; return 1; }
# mọi unit active và ổn định: số lần tự khởi động lại không tăng sau 10 giây (dịch vụ chết liên tục vẫn có lúc "active")
restarts() { r "systemctl show -p NRestarts --value $units" | awk '{s += $1} END {print s + 0}'; }
wait_active() {
  for _ in $(seq 36); do
    if [ "$(r systemctl is-active $units | sort -u)" = active ]; then
      n=$(restarts); sleep 25   # dài hơn RestartSec lớn nhất (hikbridge 10 giây)
      [ "$(r systemctl is-active $units | sort -u)" = active ] && [ "$(restarts)" = "$n" ] && return 0
    fi
    sleep 5
  done
  paste <(tr ' ' '\n' <<<"$units") <(r systemctl is-active $units) <(r "systemctl show -p NRestarts --value $units") |
    sed 's/^/    /'; return 1
}

wait_up || { echo "HỎNG: không SSH được vào $ip"; exit 1; }
wait_active || bad "có dịch vụ không active"
[ "$(r hostname)" = inix ] || bad "tên máy không phải inix"
r "grep -q 'NAME=\"iNIX Smart OS\"' /etc/os-release" || bad "/etc/os-release không phải iNIX Smart OS"
r "grep -q 'iNIX Smart OS' /boot/grub/grub.cfg" || bad "menu GRUB của máy đã cài không có tên iNIX"
r "grep -q 'Dashboard: http://$ip:8080' /run/issue.d/50-inix.issue" || bad "console không in địa chỉ dashboard"
code=$(curl -s -o /dev/null -w '%{http_code}' "http://$ip:8080/")
case $code in 200|302) ;; *) bad "dashboard trả $code" ;; esac

# MQTT: không cho vô danh, tài khoản hubd sinh trên máy thì vào được
mosquitto_pub -h "$ip" -t inix/smoke -m x -q 1 2>/dev/null && bad "mosquitto cho kết nối vô danh"
pass=$(r sed -n 's/^HUBD_MQTT_PASS=//p' /etc/inix/hubd.env)
mosquitto_pub -h "$ip" -u hubd -P "$pass" -t inix/smoke -m x -q 1 || bad "tài khoản MQTT hubd không vào được"

# cổng mở nhìn từ máy khác: chỉ các cổng cho phép; 1984 (go2rtc API) và 8090 (voiced) phải đóng
open=$(nmap -Pn -p- -sT --open -oG - "$ip" | grep -o '[0-9]*/open/tcp' | cut -d/ -f1 | tr '\n' ' ')
for p in $open; do [[ $allowed == *" $p "* ]] || bad "cổng tcp $p mở ra mạng"; done
for p in 22 8080 8443 1883 1704 8555; do [[ " $open" == *" $p "* ]] || bad "cổng tcp $p phải mở"; done
udp=$(sudo nmap -Pn -sU -p 5353,8555,1984,8090 -oG - "$ip" | grep -o '[0-9]*/open/udp' | cut -d/ -f1 | tr '\n' ' ')
for p in $udp; do case $p in 5353|8555) ;; *) bad "cổng udp $p mở ra mạng" ;; esac; done

# một cổng lạ mở trên máy thử phải bị tường lửa chặn (policy drop), không chỉ nhờ dịch vụ nghe 127.0.0.1
r "systemd-run --unit=inix-smoke-9999 python3 -m http.server 9999" >/dev/null 2>&1; sleep 2
nmap -Pn -p 9999 -sT --open -oG - "$ip" | grep -q '9999/open' && bad "tường lửa không chặn cổng lạ 9999"
r "systemctl stop inix-smoke-9999" >/dev/null 2>&1
# tuya-bridge không đọc được dữ liệu riêng của hubd (token đăng nhập, khoá CA trong hubd.db)
r "runuser -u tuya -- test -r /var/lib/inix/hubd/hubd.db" && bad "tuya đọc được hubd.db"
r "runuser -u tuya -- test -w /var/lib/inix/gen" || bad "tuya không ghi được /var/lib/inix/gen"

# khởi động lại: dịch vụ lên lại, bí mật không đổi
before=$(r sha256sum /etc/inix/*.env /etc/mosquitto/inix-passwd)
r systemctl reboot 2>/dev/null; sleep 20
wait_up || bad "không lên lại sau khởi động lại"
wait_active || bad "sau khởi động lại có dịch vụ không active"
[ "$before" = "$(r sha256sum /etc/inix/*.env /etc/mosquitto/inix-passwd)" ] || bad "khởi động lại làm đổi bí mật"

# mất mạng: bỏ IP, dịch vụ vẫn chạy, console báo chưa có IP; rồi khởi động lại để lấy lại mạng
r "nohup sh -c 'sleep 2; dev=\$(ip -o -4 addr show | awk \"\\\$4 ~ /^$ip\\// {print \\\$2}\"); ip -4 addr flush dev \$dev;
  sleep 45; systemctl is-active $units > /root/nonet.txt; cat /run/issue.d/50-inix.issue >> /root/nonet.txt;
  systemctl reboot' >/dev/null 2>&1 &"
sleep 80
wait_up || bad "không lên lại sau bài mất mạng"
nonet=$(r cat /root/nonet.txt)
grep -q 'chưa có địa chỉ IP' <<<"$nonet" || bad "mất mạng: console không báo chưa có IP"
[ "$(grep -c '^active$' <<<"$nonet")" = "$(wc -w <<<"$units")" ] || bad "mất mạng: có dịch vụ không active"
wait_active || bad "sau bài mất mạng có dịch vụ không active"

[ $fail = 0 ] && echo "smoke: OK" || echo "smoke: HỎNG"
exit $fail
