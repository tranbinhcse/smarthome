#!/bin/sh
# Dựng các gói .deb của iNIX Smart OS vào os/out/debs. Chạy trên máy dựng (Debian 13), trong thư mục gốc repo.
#   os/build-debs.sh                 dựng mọi gói
#   os/build-debs.sh inix-hubd ...   dựng các gói đã nêu
# Mỗi gói: os/packages/<gói>/control (@VERSION@ thay bằng os/VERSION), *.service, *.timer, postinst (tuỳ chọn);
# hàm stage_<gói> chép file vào cây gói. Unit được bật sẵn (systemctl enable chạy được cả trong chroot của trình cài).
set -eu
export PATH=/usr/local/go/bin:$PATH
root=$(pwd)
ver=$(cat os/VERSION)
out=$root/os/out/debs cache=$root/os/out/cache
mkdir -p "$out" "$cache"

stage_inix_hubd() {
  CGO_ENABLED=0 go build -trimpath -o "$1/usr/lib/inix/hubd" .
  gcc -O2 -Wall -shared -fPIC -o "$1/usr/lib/inix/soloist-key.so" soloist/key.c
  install -D -m 0644 os/packages/inix-hubd/tmpfiles.conf "$1/usr/lib/tmpfiles.d/inix-hubd.conf"
}

stage_inix_hikbridge() {
  CGO_ENABLED=0 go build -trimpath -o "$1/usr/lib/inix/hikbridge" ./hikbridge
}

stage_inix_go2rtc() {
  f=$cache/go2rtc_linux_amd64
  [ -f "$f" ] || curl -fsSLo "$f" https://github.com/AlexxIT/go2rtc/releases/download/v1.9.14/go2rtc_linux_amd64
  (cd "$cache" && sha256sum -c "$root/os/packages/inix-go2rtc/SHA256SUMS")
  install -m 0755 "$f" "$1/usr/lib/inix/go2rtc"
  install -D -m 0644 os/packages/inix-go2rtc/go2rtc.yaml "$1/etc/inix/go2rtc.yaml"
  echo /etc/inix/go2rtc.yaml > "$1/DEBIAN/conffiles"
}

stage_inix_base() {
  s=os/packages/inix-base
  install -m 0755 $s/firstboot $s/mosquitto-prestart $s/issue "$1/usr/lib/inix/"
  sed "s/@VERSION@/$ver/g" $s/os-release > "$1/usr/lib/inix/os-release"
  install -D -m 0644 os/files/etc/inix/config.yaml "$1/etc/inix/config.yaml"
  install -D -m 0644 $s/firewall.nft "$1/etc/inix/firewall.nft"
  install -D -m 0644 $s/mosquitto.conf "$1/etc/mosquitto/conf.d/inix.conf"
  install -D -m 0644 $s/inix-acl "$1/etc/mosquitto/inix-acl"
  install -D -m 0644 $s/mosquitto-dropin.conf "$1/usr/lib/systemd/system/mosquitto.service.d/inix.conf"
  install -D -m 0644 $s/spotify-connect.avahi "$1/etc/avahi/services/spotify-connect.service"
  install -D -m 0644 $s/grub.cfg "$1/etc/default/grub.d/inix.cfg"
  install -D -m 0644 $s/sshd.conf "$1/etc/ssh/sshd_config.d/inix.conf"
  printf '%s\n' /etc/inix/config.yaml /etc/inix/firewall.nft /etc/mosquitto/conf.d/inix.conf \
    /etc/mosquitto/inix-acl /etc/avahi/services/spotify-connect.service /etc/default/grub.d/inix.cfg \
    /etc/ssh/sshd_config.d/inix.conf > "$1/DEBIAN/conffiles"
}

stage_inix_smart_os() { :; }   # gói gộp: chỉ có Depends

# venv dựng thẳng ở /opt/inix/<dịch vụ> trên máy dựng (venv không dời chỗ được), Python 3.13 của Debian.
# ponytail: ghim phiên bản như requirements.txt hiện có, chưa khoá băm từng wheel; khoá băm làm ở kế hoạch 3 (kho cập nhật).
venv() {
  v=/opt/inix/$1
  sudo install -d -o "$(id -u)" -g "$(id -g)" "$v"
  python3 -m venv --clear "$v"
  "$v/bin/pip" install -q --disable-pip-version-check -r "$2"
}

stage_inix_tuya_bridge() {
  v=/opt/inix/tuya-bridge
  venv tuya-bridge tuya-bridge/requirements.txt
  install -d "$v/app" && install -m 0644 tuya-bridge/bridge.py tuya-bridge/gen_config.py tuya-bridge/qrsetup.py "$v/app/"
  "$v/bin/python" -m compileall -q "$v" >/dev/null   # /opt chỉ đọc lúc chạy (ProtectSystem=strict)
  install -d "$1/opt/inix" && cp -a "$v" "$1/opt/inix/"
}

stage_inix_voiced() {
  v=/opt/inix/voiced models=$cache/voiced-models
  venv voiced voiced/requirements.txt
  install -d "$v/app" && install -m 0644 voiced/voiced.py "$v/app/"
  "$v/bin/python" -m compileall -q "$v" >/dev/null
  [ -s "$models/speaker/campplus.onnx" ] || VOICED_MODELS=$models "$v/bin/python" voiced/fetch_models.py
  install -d "$1/opt/inix" "$1/usr/share/inix/voiced" && cp -a "$v" "$1/opt/inix/" && cp -a "$models" "$1/usr/share/inix/voiced/models"
}

build() {
  pkg=$1 src=$root/os/packages/$1
  [ -f "$src/control" ] || { echo "không có gói $pkg" >&2; exit 1; }
  st=$(mktemp -d)
  mkdir -p "$st/DEBIAN" "$st/usr/lib/inix" "$st/usr/lib/systemd/system"
  sed "s/@VERSION@/$ver/g" "$src/control" > "$st/DEBIAN/control"
  "stage_$(echo "$pkg" | tr - _)" "$st"
  [ -f "$src/postrm" ] && install -m 0755 "$src/postrm" "$st/DEBIAN/postrm"
  units=
  for u in "$src"/*.service "$src"/*.timer; do
    [ -f "$u" ] || continue
    install -m 0644 "$u" "$st/usr/lib/systemd/system/"
    units="$units $(basename "$u")"
  done
  {
    if [ -f "$src/postinst" ]; then cat "$src/postinst"; else printf '#!/bin/sh\nset -e\n'; fi
    if [ -n "$units" ]; then
      printf 'if [ "$1" = configure ]; then\n  systemctl enable%s >/dev/null 2>&1 || true\n' "$units"
      printf '  if [ -d /run/systemd/system ]; then systemctl daemon-reload; [ -f /var/lib/inix/firstboot.done ] && systemctl restart%s || true; fi\nfi\n' "$units"
    fi
  } > "$st/DEBIAN/postinst"
  chmod 0755 "$st/DEBIAN/postinst"
  dpkg-deb --root-owner-group -Zzstd --build "$st" "$out/${pkg}_${ver}_amd64.deb" >/dev/null
  rm -rf "$st"
  echo "đã dựng $out/${pkg}_${ver}_amd64.deb"
}

pkgs=${*:-$(ls os/packages)}
for p in $pkgs; do build "$p"; done
