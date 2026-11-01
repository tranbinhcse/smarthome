#!/bin/sh
# Kiểm hai ISO của iNIX Smart OS (chạy trên máy dựng, sau os/build-iso.sh và os/build-iso.sh --test).
#   INIX_TEST_ROOT_PASS=… os/tests/test-iso.sh
set -u
ver=$(cat os/VERSION)
rel=os/out/inix-smart-os-$ver-amd64.iso test=os/out/inix-smart-os-$ver-amd64-test.iso
fail=0
bad() { echo "HỎNG: $*"; fail=1; }
cat_iso() { t=$(mktemp); rm -f "$t"; xorriso -osirrox on -indev "$1" -extract "$2" "$t" >/dev/null 2>&1; cat "$t" 2>/dev/null; rm -f "$t"; }   # in một file trong ISO
ls_iso() { xorriso -indev "$1" -find / -type f 2>/dev/null; }

for iso in "$rel" "$test"; do
  [ -f "$iso" ] || { bad "chưa có $iso"; continue; }
  [ "$(stat -c %s "$iso")" -lt 4294967296 ] || bad "$iso lớn hơn 4 GB"
  files=$(ls_iso "$iso")
  for p in inix-base inix-hubd inix-hikbridge inix-go2rtc inix-tuya-bridge inix-voiced inix-smart-os; do
    f=$(echo "$files" | grep "/${p}_${ver}_amd64.deb" | tr -d "'" | head -1)
    [ -n "$f" ] || { bad "$(basename "$iso") thiếu gói $p"; continue; }
    # gói trong ISO phải đúng là gói vừa dựng (reprepro giữ bản cũ cùng phiên bản mà simple-cdd vẫn báo thành công)
    t=$(mktemp); rm -f "$t"; xorriso -osirrox on -indev "$iso" -extract "$f" "$t" >/dev/null 2>&1
    [ "$(sha256sum < "$t")" = "$(sha256sum < "os/out/debs/${p}_${ver}_amd64.deb")" ] ||
      bad "$(basename "$iso"): $p trong ISO khác gói vừa dựng"
    rm -f "$t"
  done
  cat_iso "$iso" /boot/grub/grub.cfg | grep -q "iNIX Smart OS" || bad "$(basename "$iso"): menu GRUB không có tên iNIX Smart OS"
done

# bản phát hành: trình cài phải hỏi mật khẩu root, chọn ổ, xác nhận xoá ổ
if [ -f "$rel" ]; then
  p=$(cat_iso "$rel" /simple-cdd/default.preseed)
  [ -n "$p" ] || bad "bản phát hành thiếu simple-cdd/default.preseed"
  for q in passwd/root-password partman/confirm partman-auto/disk partman/confirm_nooverwrite; do
    echo "$p" | grep -v '^#' | grep -q "$q" && bad "bản phát hành không được trả lời sẵn $q"
  done
  echo "$p" | grep -q 'passwd/make-user boolean false' || bad "bản phát hành phải không tạo user thường"
  echo "$p" | grep -q 'netcfg/hostname string inix' || bad "tên máy mặc định phải là inix"
  if [ -n "${INIX_TEST_ROOT_PASS:-}" ]; then
    grep -a -q -- "$INIX_TEST_ROOT_PASS" "$rel" && bad "bản phát hành chứa mật khẩu root thử"
  fi
  grep -a -q 'root-password-crypted' "$rel" && bad "bản phát hành chứa mật khẩu root đã băm"
fi

# bản thử: tự cài hết, có mật khẩu root thử (đã băm) và khoá SSH thử
if [ -f "$test" ]; then
  p=$(cat_iso "$test" /simple-cdd/default.preseed)
  for q in passwd/root-password-crypted partman/confirm partman-auto/disk; do
    echo "$p" | grep -q "$q" || bad "bản thử thiếu $q"
  done
  [ -n "${INIX_TEST_ROOT_PASS:-}" ] && grep -a -q -- "$INIX_TEST_ROOT_PASS" "$test" && bad "bản thử chứa mật khẩu root chưa băm"
  cat_iso "$test" /boot/grub/grub.cfg | grep -q 'auto=true priority=critical' || bad "bản thử phải khởi động với auto=true priority=critical"
fi

[ $fail = 0 ] && echo "test-iso: OK" || echo "test-iso: HỎNG"
exit $fail
