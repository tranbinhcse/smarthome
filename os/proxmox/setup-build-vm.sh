#!/bin/sh
# Cài công cụ dựng iNIX Smart OS lên máy dựng (Debian 13). Chạy trên Mac: os/proxmox/setup-build-vm.sh
# Go lấy bản 1.26 mới nhất từ go.dev, kiểm SHA256 theo danh sách chính thức của go.dev.
set -eu
BUILD=${BUILD:-builder@180.93.139.233}
KEY=${KEY:-$HOME/.ssh/inix_proxmox_ed25519}
GO_SERIES=${GO_SERIES:-go1.26}

ssh -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes "$BUILD" sh -s <<EOF
set -eu
sudo DEBIAN_FRONTEND=noninteractive apt-get update -q
sudo DEBIAN_FRONTEND=noninteractive apt-get install -yq simple-cdd dpkg-dev python3-venv python3-pip \
  python3-pytest git rsync qemu-utils gcc libc6-dev curl jq xorriso nmap mosquitto mosquitto-clients nftables file bc dnsmasq-base
ver=\$(curl -fsSL 'https://go.dev/dl/?mode=json' | jq -r '[.[] | select(.version|startswith("$GO_SERIES"))][0].version')
sum=\$(curl -fsSL 'https://go.dev/dl/?mode=json' | jq -r --arg v "\$ver" '.[] | select(.version==\$v) | .files[] | select(.os=="linux" and .arch=="amd64" and .kind=="archive") | .sha256')
[ -n "\$ver" ] && [ -n "\$sum" ] || { echo "không tìm được $GO_SERIES trên go.dev" >&2; exit 1; }
if [ "\$(/usr/local/go/bin/go version 2>/dev/null | cut -d' ' -f3)" != "\$ver" ]; then
  curl -fsSLo /tmp/go.tgz "https://go.dev/dl/\$ver.linux-amd64.tar.gz"
  echo "\$sum  /tmp/go.tgz" | sha256sum -c -
  sudo rm -rf /usr/local/go && sudo tar -C /usr/local -xzf /tmp/go.tgz && rm /tmp/go.tgz
fi
grep -q /usr/local/go/bin ~/.profile || echo 'export PATH=/usr/local/go/bin:\$PATH' >> ~/.profile
/usr/local/go/bin/go version
build-simple-cdd --help >/dev/null && echo "simple-cdd ok"
EOF
