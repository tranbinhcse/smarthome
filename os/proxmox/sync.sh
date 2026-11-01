#!/bin/sh
# Chép mã từ Mac lên máy dựng (không chép bí mật, dữ liệu nhà, kết quả dựng).
set -eu
BUILD=${BUILD:-builder@180.93.139.233}
KEY=${KEY:-$HOME/.ssh/inix_proxmox_ed25519}
root=$(cd "$(dirname "$0")/../.." && pwd)
rsync -az --delete -e "ssh -i $KEY -o IdentitiesOnly=yes" \
  --exclude .env --exclude '.env.*' --exclude /tuya/ --exclude /music/ --exclude .git/ \
  --exclude /os/out/ --exclude .superpowers/ --exclude __pycache__/ --exclude .venv/ \
  "$root/" "$BUILD:hubd/"
