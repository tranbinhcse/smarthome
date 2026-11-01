#!/bin/bash
# Bài thử DHCP đến muộn: sau khi mất điện, router thường lên chậm hơn hub. Chạy trên Mac.
#   (máy dựng) INIX_TEST_NET=dhcp INIX_TEST_ROOT_PASS=… INIX_TEST_SSH_KEY=~/.ssh/inix-test.pub os/build-iso.sh --test
#   os/proxmox/test-dhcp-late.sh            KEEP=1: giữ VM 2102 để xem console
# Cài ISO …-test-dhcp lên VM 2102, khởi động lần đầu khi mạng chưa có DHCP; LATE giây sau (mặc định 180) máy dựng mới
# cấp 10.99.0.12 bằng dnsmasq chỉ trả lời đúng MAC của VM 2102 (không cổng ra, không DNS). Kiểm: dịch vụ và màn hình đăng
# nhập lên trước khi có IP, console báo chưa có IP rồi tự đổi sang IP mới, không khởi động lại.
set -u
PVE=${PVE:-root@180.93.139.244} BUILD=${BUILD:-builder@180.93.139.233} KEY=${KEY:-$HOME/.ssh/inix_proxmox_ed25519}
VMID=2102 ip=10.99.0.12 late=${LATE:-180}
cd "$(dirname "$0")/../.." && ver=$(cat os/VERSION) iso=inix-smart-os-$ver-amd64-test-dhcp.iso
o="-i $KEY -o IdentitiesOnly=yes -o BatchMode=yes"
fail=0; bad() { echo "HỎNG: $*"; fail=1; }
B() { ssh $o "$BUILD" "$@"; }
T() { B "ssh -i ~/.ssh/inix-test -o BatchMode=yes -o ConnectTimeout=5 -o StrictHostKeyChecking=no -o UserKnownHostsFile=/dev/null -o LogLevel=ERROR root@$ip $*"; }
cleanup() {
  B 'sudo pkill -x dnsmasq' 2>/dev/null   # máy dựng không chạy dnsmasq nào khác
  [ "${KEEP:-}" = 1 ] || ssh $o "$PVE" "qm stop $VMID >/dev/null 2>&1; qm destroy $VMID --purge >/dev/null 2>&1; rm -f /var/lib/vz/template/iso/$iso"
}
trap cleanup EXIT

VMID=$VMID ISO=$iso os/proxmox/test-install.sh --recreate || exit 1
t0=$(date +%s)
mac=$(ssh $o "$PVE" "qm config $VMID" | sed -n 's/^net0: virtio=\([0-9A-Fa-f:]*\),.*/\1/p')
[ -n "$mac" ] || { echo "HỎNG: không đọc được MAC của VM $VMID"; exit 1; }
sleep $((late - ($(date +%s) - t0)))
B "sudo sh -c 'timeout 1200 dnsmasq --keep-in-foreground --conf-file=/dev/null --port=0 --interface=eth0 --bind-interfaces \
  --dhcp-range=$ip,static,255.255.255.0,10m --dhcp-host=$mac,$ip --dhcp-ignore=tag:!known --dhcp-option=3 --dhcp-option=6 \
  --log-dhcp > /tmp/dnsmasq-inix-test.log 2>&1 &'"
tdhcp=$(($(date +%s) - t0))
echo "bắt đầu cấp DHCP ở giây $tdhcp sau khi khởi động VM $VMID"
for _ in $(seq 60); do T true 2>/dev/null && break; sleep 5; done
T true 2>/dev/null || { bad "không nhận IP $ip sau khi có DHCP (không khởi động lại)"; B "tail -5 /tmp/dnsmasq-inix-test.log"; exit 1; }
echo "nhận IP ở giây $(($(date +%s) - t0))"

T "sh -s -- $tdhcp $ip" <<'EOF' || fail=1
tdhcp=$1 ip=$2 fail=0; bad() { echo "HỎNG: $*"; fail=1; }
grep -q 'inet dhcp' /etc/network/interfaces || bad "máy thử không cấu hình DHCP: bài thử vô nghĩa"
[ "$(cut -d. -f1 /proc/uptime)" -ge "$tdhcp" ] || bad "máy đã khởi động lại"
[ -s /etc/inix/hubd.env ] && [ -f /var/lib/inix/firstboot.done ] || bad "firstboot chưa chạy xong"
for u in inix-hubd mosquitto inix-go2rtc inix-hikbridge inix-tuya-bridge inix-voiced avahi-daemon inix-firewall getty@tty1; do
  [ "$(systemctl is-active $u)" = active ] || bad "$u không active"
  t=$(($(systemctl show -p ActiveEnterTimestampMonotonic --value $u) / 1000000))
  [ "$t" -gt 0 ] && [ "$t" -lt "$tdhcp" ] || bad "$u không lên trước khi có DHCP (giây $t)"
  [ "$(systemctl show -p NRestarts --value $u)" = 0 ] || bad "$u tự khởi động lại khi chưa có mạng"
done
log=$(journalctl -b -u inix-issue -o cat | grep '^Dashboard:')
echo "$log" | sed 's/^/    console: /'
echo "$log" | head -1 | grep -q 'chưa có địa chỉ IP' || bad "console không báo chưa có IP khi chưa có DHCP"
echo "$log" | tail -1 | grep -q "http://$ip:8080" || bad "console không tự đổi sang IP mới"
grep -q "http://$ip:8080" /run/issue.d/50-inix.issue || bad "/run/issue.d chưa có IP mới"
exit $fail
EOF
code=$(B "curl -s -o /dev/null -w '%{http_code}' http://$ip:8080/")
case $code in 200|302) ;; *) bad "dashboard trả $code" ;; esac

[ $fail = 0 ] && echo "test-dhcp-late: OK" || echo "test-dhcp-late: HỎNG"
exit $fail
