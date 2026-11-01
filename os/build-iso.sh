#!/bin/sh
# Dựng ISO cài iNIX Smart OS bằng simple-cdd. Chạy trên máy dựng, trong thư mục gốc repo, sau os/build-debs.sh.
#   os/build-iso.sh            bản phát hành nội bộ: hỏi ngôn ngữ, bàn phím, mật khẩu root, ổ, xác nhận xoá ổ
#   INIX_TEST_ROOT_PASS=… INIX_TEST_SSH_KEY=<file .pub> os/build-iso.sh --test
#                              bản thử: tự cài hết lên /dev/sda, tắt máy khi xong; chỉ để cài thử trên Proxmox
set -eu
root=$(pwd) ver=$(cat os/VERSION) mode=${1:-release}
case $mode in release) name=inix-smart-os-$ver-amd64 ;; --test) mode=test name=inix-smart-os-$ver-amd64-test ;;
  *) echo "dùng: os/build-iso.sh [--test]" >&2; exit 1 ;; esac
work=$root/os/out/iso-$mode
rm -rf "$work/profiles" "$work/images" && mkdir -p "$work/profiles"
cp os/iso/profiles/* "$work/profiles/"
export INIX_VERSION=$ver INIX_KERNEL_EXTRA= INIX_BOOT_TIMEOUT=
if [ "$mode" = test ]; then
  : "${INIX_TEST_ROOT_PASS:?đặt INIX_TEST_ROOT_PASS}" "${INIX_TEST_SSH_KEY:?đặt INIX_TEST_SSH_KEY (file khoá công khai)}"
  hash=$(openssl passwd -6 -stdin <<P
$INIX_TEST_ROOT_PASS
P
)
  sed -e "s|@ROOT_HASH@|$hash|" -e "s|@SSH_KEY@|$(cat "$INIX_TEST_SSH_KEY")|" os/iso/test.preseed.in >> "$work/profiles/default.preseed"
  INIX_KERNEL_EXTRA="auto=true priority=critical" INIX_BOOT_TIMEOUT=30
  extra="--locale en_US.UTF-8 --keyboard us"
fi
# ponytail: simple-cdd 0.6.9 luôn tải thêm bộ cài i386 khi dựng amd64 (mẹo cho debian-cd cũ), mà Debian 13 không còn
# installer-i386 (404). Chạy bản chép đã tắt đúng nhánh đó; bỏ khi simple-cdd của Debian sửa.
scdd=$root/os/out/simple-cdd
rm -rf "$scdd" && cp -a /usr/share/simple-cdd "$scdd"
sed -i 's/if a == "amd64" and "i386" not in self.env.get("ARCHES"):/if False:  # iNIX: trixie không còn installer-i386/' "$scdd/build-simple-cdd"
grep -q 'iNIX: trixie' "$scdd/build-simple-cdd" || { echo "không vá được build-simple-cdd (simple-cdd đã đổi?)" >&2; exit 1; }
cd "$work"
python3 "$scdd/build-simple-cdd" --conf "$root/os/iso/inix.conf" --dist trixie --dvd --profiles inix --auto-profiles inix \
  --local-packages "$root/os/out/debs" ${extra:-} --logfile "$work/build.log" --quiet
iso=$(ls -t images/*.iso | head -1)
# Tên iNIX trong menu GRUB của ISO (debian-cd ghi "Install"/"Graphical install"); không dấu vì font GRUB của bộ cài
# có thể thiếu chữ tiếng Việt. Ghi lại ISO, giữ nguyên phần khởi động (-boot_image any replay).
g=$work/grub.cfg
xorriso -osirrox on -indev "$iso" -extract /boot/grub/grub.cfg "$g" >/dev/null 2>&1
sed -i -e "s/menuentry --hotkey=g 'Graphical install'/menuentry --hotkey=g 'Graphical install iNIX Smart OS'/" \
       -e "s/menuentry --hotkey=i 'Install'/menuentry --hotkey=i 'Install iNIX Smart OS'/" "$g"
grep -q "Install iNIX Smart OS" "$g" || { echo "không đặt được tên iNIX trong grub.cfg" >&2; exit 1; }
rm -f "$root/os/out/$name.iso"
xorriso -indev "$iso" -outdev "$root/os/out/$name.iso" -boot_image any replay -map "$g" /boot/grub/grub.cfg -commit >/dev/null 2>&1
echo "đã dựng os/out/$name.iso ($(du -h "$root/os/out/$name.iso" | cut -f1))"
