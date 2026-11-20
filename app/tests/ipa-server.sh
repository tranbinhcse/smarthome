#!/bin/sh
# Bản phát hành (IPA) phải trỏ về máy chủ công khai: có https://api.inix.vn trong file chạy, không còn địa chỉ thử.
# Dùng: sh tests/ipa-server.sh src-tauri/gen/apple/build/arm64/iNIX.ipa
set -eu
ipa=${1:?đường dẫn tới .ipa}
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
unzip -q "$ipa" -d "$tmp"
bin=$(find "$tmp/Payload" -maxdepth 2 -type f -name iNIX | head -1)
strings -a "$bin" > "$tmp/strings" # không qua echo: sh của macOS hiểu \c trong chuỗi là "dừng in"
grep -q 'https://api.inix.vn' "$tmp/strings" || { echo "LỖI: IPA không có https://api.inix.vn"; exit 1; }
if grep -qE 'http://(127\.0\.0\.1|10\.0\.2\.2|192\.168\.)' "$tmp/strings"; then echo "LỖI: IPA còn địa chỉ máy chủ thử"; exit 1; fi
echo "OK: IPA trỏ về https://api.inix.vn"
