#!/bin/sh
# Kiểm các gói .deb của iNIX Smart OS trong os/out/debs (chạy trên máy dựng, sau os/build-debs.sh).
set -u
out=${OUT:-os/out/debs}
fail=0
bad() { echo "HỎNG: $*"; fail=1; }

deb() { ls "$out/$1"_*_amd64.deb 2>/dev/null | tail -1; }

# Đặt R = thư mục đã giải nén; R rỗng khi gói hoặc unit thiếu (đã báo HỎNG).
check_unit() {
  R= pkg=$1 unit=$2 d=$(deb "$1")
  [ -n "$d" ] || { bad "$pkg: chưa có .deb"; return; }
  tmp=$(mktemp -d); dpkg-deb -x "$d" "$tmp"
  [ -f "$tmp/usr/lib/systemd/system/$unit" ] || { bad "$pkg: thiếu $unit"; rm -rf "$tmp"; return; }
  # cây kiểm = unit hệ thống của máy dựng (sysinit.target…) + file của gói; xoá sau khi kiểm, giữ R chỉ có file của gói
  v=$(mktemp -d); cp -a "$tmp/." "$v/"; mkdir -p "$v/usr/lib/systemd/system"; cp -an /usr/lib/systemd/system/. "$v/usr/lib/systemd/system/"
  # lệnh Exec* thuộc gói phụ thuộc (vd /usr/sbin/nft của nftables, /usr/bin/python3 mà venv trỏ tới): lấy từ máy dựng.
  # Đi theo chuỗi symlink bên trong cây kiểm; chỉ chép vào đường dẫn chưa có trong cây, không ghi ra ngoài cây.
  for x in $(sed -n 's/^Exec[A-Za-z]*=[-@!+:]*\(\/[^ ]*\).*/\1/p' "$tmp/usr/lib/systemd/system/$unit"); do
    p=$x
    for _ in 1 2 3 4 5 6; do
      if [ -L "$v$p" ]; then t=$(readlink "$v$p"); case $t in /*) p=$t ;; *) p=$(dirname "$p")/$t ;; esac; continue; fi
      [ -e "$v$p" ] || [ ! -e "$p" ] || { mkdir -p "$v$(dirname "$p")"; cp -L "$p" "$v$p"; }
      break
    done
  done
  # verify chỉ cảnh báo (mã 0) với khoá sai chính tả: có dòng nào ra stderr cũng tính là hỏng
  if ! systemd-analyze verify --root="$v" "/usr/lib/systemd/system/$unit" >/dev/null 2>"$v.err" || [ -s "$v.err" ]; then
    bad "$pkg: systemd-analyze verify $unit"; sed 's/^/    /' "$v.err"
  fi
  rm -rf "$v" "$v.err"
  R=$tmp
}

has() { grep -q -- "$2" "$1" || bad "$(basename "$1"): thiếu '$2'"; }

depends() { dpkg-deb -f "$(deb "$1")" Depends 2>/dev/null; }

static_bin() { file "$1" | grep -q 'statically linked' || bad "$1 không phải binary tĩnh"; }

# --- inix-hubd
check_unit inix-hubd inix-hubd.service; r=$R
if [ -n "$r" ]; then
  for p in mosquitto pulseaudio pulseaudio-module-bluetooth bluez libatomic1 ca-certificates avahi-daemon; do
    depends inix-hubd | grep -qw "$p" || bad "inix-hubd: Depends thiếu $p"
  done
  static_bin "$r/usr/lib/inix/hubd"
  [ -f "$r/usr/lib/inix/soloist-key.so" ] || bad "inix-hubd: thiếu soloist-key.so"
  u=$r/usr/lib/systemd/system/inix-hubd.service
  for s in 'User=hubd' 'Restart=always' 'EnvironmentFile=/etc/inix/hubd.env' 'HUBD_CONFIG=/etc/inix/config.yaml' \
           'HUBD_DB=/var/lib/inix/hubd/hubd.db' 'GO2RTC_URL=http://127.0.0.1:1984' \
           'HUBD_VOICED_URL=http://127.0.0.1:8090' 'HUBD_SOLOIST_PRELOAD=/usr/lib/inix/soloist-key.so' \
           'HUBD_SNAP_LISTEN=:1704' 'StateDirectoryMode=0700' 'UMask=0077'; do has "$u" "$s"; done
  # thư mục cấu hình sinh dùng chung với tuya-bridge tách khỏi dữ liệu riêng của hubd (hubd.db giữ token, khoá CA)
  has "$u" 'HUBD_GEN_DIR=/var/lib/inix/gen '
  grep -q 'HUBD_GEN_DIR=/var/lib/inix/hubd/gen' "$u" && bad "inix-hubd: gen không được nằm trong /var/lib/inix/hubd"
  has "$r/usr/lib/tmpfiles.d/inix-hubd.conf" 'd /var/lib/inix/gen 2770 hubd inix'
  # ghi hình camera (recorder.go): thư mục của hubd; ổ riêng gắn ở đó (fstab, nofail) thì chờ gắn xong và sửa quyền gốc ổ
  for s in 'HUBD_REC_DIR=/srv/hubd-video' 'WantsMountsFor=/srv/hubd-video' \
           'ExecStartPre=+/usr/bin/systemd-tmpfiles --create inix-hubd.conf'; do has "$u" "$s"; done
  has "$r/usr/lib/tmpfiles.d/inix-hubd.conf" 'd /srv/hubd-video 0700 hubd inix'
  rm -rf "$r"
fi

# --- inix-hikbridge
check_unit inix-hikbridge inix-hikbridge.service; r=$R
if [ -n "$r" ]; then
  static_bin "$r/usr/lib/inix/hikbridge"
  has "$r/usr/lib/systemd/system/inix-hikbridge.service" 'MQTT_HOST=127.0.0.1 '
  rm -rf "$r"
fi

# --- inix-go2rtc
check_unit inix-go2rtc inix-go2rtc.service; r=$R
if [ -n "$r" ]; then
  (cd "$r/usr/lib/inix" && sed -n 's/  go2rtc_linux_amd64$/  go2rtc/p' "$OLDPWD/os/packages/inix-go2rtc/SHA256SUMS" | sha256sum -c - >/dev/null) ||
    bad "inix-go2rtc: binary không khớp SHA256SUMS"
  y=$r/etc/inix/go2rtc.yaml
  has "$y" 'listen: "127.0.0.1:1984"'
  grep -q candidates "$y" && bad "go2rtc.yaml không được ghi candidates"
  rm -rf "$r"
fi

# DHCP im lặng hay mất mạng thì hub vẫn phải chạy và console phải hiện: không unit nào của OS chờ network-online
for u in os/packages/*/*.service; do
  grep -v '^#' "$u" | grep -q 'network-online' && bad "$(basename "$u") không được chờ network-online"
done

# --- inix-base
for u in inix-firstboot.service inix-firewall.service inix-issue.service inix-issue.timer; do
  check_unit inix-base $u; [ -n "$R" ] && rm -rf "$R"
done
check_unit inix-base inix-firstboot.service; r=$R
if [ -n "$r" ]; then
  for p in mosquitto nftables chrony avahi-daemon openssh-server; do
    depends inix-base | grep -qw "$p" || bad "inix-base: Depends thiếu $p"
  done
  for f in usr/lib/inix/firstboot usr/lib/inix/mosquitto-prestart usr/lib/inix/issue usr/lib/inix/os-release \
           etc/inix/config.yaml etc/inix/firewall.nft etc/mosquitto/conf.d/inix.conf etc/mosquitto/inix-acl \
           usr/lib/systemd/system/mosquitto.service.d/inix.conf etc/avahi/services/spotify-connect.service; do
    [ -e "$r/$f" ] || bad "inix-base: thiếu /$f"
  done
  has "$r/usr/lib/inix/os-release" 'NAME="iNIX Smart OS"'
  has "$r/usr/lib/inix/os-release" 'ID_LIKE=debian'
  has "$r/usr/lib/inix/os-release" "VERSION_ID=\"$(cat os/VERSION)\""
  sudo nft -c -f "$r/etc/inix/firewall.nft" || bad "firewall.nft sai cú pháp"
  rules=$(sed 's/#.*//' "$r/etc/inix/firewall.nft")   # bỏ chú thích trước khi dò
  echo "$rules" | grep -q 'flush ruleset' && bad "firewall.nft không được flush ruleset"
  for port in 22 8080 8443 1883 1704 8555; do echo "$rules" | grep -qw "$port" || bad "firewall.nft thiếu $port"; done
  for port in 1984 8090; do echo "$rules" | grep -qw "$port" && bad "firewall.nft không được mở $port"; done
  echo "$rules" | grep -q 'policy drop' || bad "firewall.nft phải policy drop"
  # cổng dịch vụ chỉ mở cho nguồn trong mạng nhà: không có thì máy có IPv6 toàn cầu lộ dashboard, MQTT ra internet
  echo "$rules" | grep 'dport' | grep 'accept' | grep -v 'saddr' | grep -q . && bad "firewall.nft: có cổng mở cho mọi nguồn"
  echo "$rules" | grep -q 'ip6 saddr' || bad "firewall.nft thiếu giới hạn nguồn IPv6"
  i=$r/usr/lib/inix/issue
  for s in 'agetty --reload' 'umask 077' 'http://inix.local:8080'; do has "$i" "$s"; done
  # timer gọi start: unit còn "active" nhờ RemainAfterExit thì không chạy lại, console không bao giờ cập nhật
  grep -q '^RemainAfterExit=' "$r/usr/lib/systemd/system/inix-issue.service" && bad "inix-issue.service không được RemainAfterExit"
  has "$r/usr/lib/systemd/system/inix-issue.timer" 'OnUnitActiveSec='
  grep -q 'inix.local:8443' "$i" && bad "issue không được in https://inix.local:8443 (chưa có chứng chỉ cho tên này)"
  grep -q 'ConditionPathExists' "$r/usr/lib/systemd/system/inix-firstboot.service" &&
    bad "inix-firstboot phải chạy mỗi lần khởi động (tự chữa file bí mật hỏng)"
  m=$r/etc/mosquitto/conf.d/inix.conf
  has "$m" 'password_file /etc/mosquitto/inix-passwd'
  has "$m" 'allow_anonymous false'
  plugin=$(sed -n 's/^plugin //p' "$m"); [ -f "$plugin" ] || bad "plugin mosquitto không có ở $plugin"
  has "$r/usr/lib/systemd/system/mosquitto.service.d/inix.conf" 'ExecStartPre=/usr/lib/inix/mosquitto-prestart'
  has "$r/etc/default/grub.d/inix.cfg" 'GRUB_DISTRIBUTOR="iNIX Smart OS"'
  has "$r/etc/ssh/sshd_config.d/inix.conf" 'PasswordAuthentication no'
  rm -rf "$r"
fi

# --- inix-tuya-bridge
check_unit inix-tuya-bridge inix-tuya-bridge.service; r=$R
if [ -n "$r" ]; then
  u=$r/usr/lib/systemd/system/inix-tuya-bridge.service
  for s in 'AmbientCapabilities=CAP_NET_RAW' 'CapabilityBoundingSet=CAP_NET_RAW' 'MQTT_HOST=127.0.0.1' \
           'TUYA_GEN=/var/lib/inix/gen/tuya.yaml' 'ReadWritePaths=-/var/lib/inix/gen' \
           'EnvironmentFile=/etc/inix/tuya-bridge.env'; do has "$u" "$s"; done
  grep -q '/var/lib/inix/hubd' "$u" && bad "inix-tuya-bridge không được đụng /var/lib/inix/hubd"
  getcap -r "$r/opt" 2>/dev/null | grep -q . && bad "inix-tuya-bridge: không được setcap trên python (dùng AmbientCapabilities)"
  "$r/opt/inix/tuya-bridge/bin/python" -c 'import tinytuya, paho.mqtt.client, tuya_sharing, qrcode, qrcode.image.svg' ||
    bad "venv tuya-bridge thiếu thư viện"
  rm -rf "$r"
fi

# --- inix-voiced
check_unit inix-voiced inix-voiced.service; r=$R
if [ -n "$r" ]; then
  u=$r/usr/lib/systemd/system/inix-voiced.service
  for s in 'VOICED_LISTEN=127.0.0.1:8090' 'VOICED_MODELS=/usr/share/inix/voiced/models' 'HF_HUB_OFFLINE=1' \
           'EnvironmentFile=/etc/inix/voiced.env' 'MemoryMax='; do has "$u" "$s"; done
  grep -q MemoryDenyWriteExecute "$u" && bad "inix-voiced không được MemoryDenyWriteExecute (numba sinh mã lúc chạy)"
  "$r/opt/inix/voiced/bin/python" -c 'import sherpa_onnx, vieneu, paho.mqtt.client' || bad "venv voiced thiếu thư viện"
  [ -s "$r/usr/share/inix/voiced/models/speaker/campplus.onnx" ] || bad "inix-voiced: thiếu mô hình"
  rm -rf "$r"
fi

# --- inix-smart-os (gói gộp)
d=$(deb inix-smart-os)
if [ -n "$d" ]; then
  for p in inix-base inix-hubd inix-hikbridge inix-go2rtc inix-tuya-bridge inix-voiced openssh-server; do
    depends inix-smart-os | grep -qw "$p" || bad "inix-smart-os: Depends thiếu $p"
  done
else
  bad "inix-smart-os: chưa có .deb"
fi

[ $fail = 0 ] && echo "test-debs: OK" || echo "test-debs: HỎNG"
exit $fail
