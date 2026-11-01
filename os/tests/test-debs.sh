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
           'HUBD_DB=/var/lib/inix/hubd/hubd.db' 'HUBD_GEN_DIR=/var/lib/inix/hubd/gen' 'GO2RTC_URL=http://127.0.0.1:1984' \
           'HUBD_VOICED_URL=http://127.0.0.1:8090' 'HUBD_SOLOIST_PRELOAD=/usr/lib/inix/soloist-key.so'; do has "$u" "$s"; done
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

[ $fail = 0 ] && echo "test-debs: OK" || echo "test-debs: HỎNG"
exit $fail
