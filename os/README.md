# iNIX Smart OS — dựng ảnh cài

Thiết kế: [`docs/superpowers/specs/2026-11-01-inix-smart-os-design.md`](../docs/superpowers/specs/2026-11-01-inix-smart-os-design.md). Kế hoạch: [`docs/superpowers/plans/2026-11-01-inix-smart-os-iso.md`](../docs/superpowers/plans/2026-11-01-inix-smart-os-iso.md).

ISO dựa trên Debian 13, cài như một hệ điều hành; `hubd`, mosquitto, go2rtc, hikbridge, `tuya-bridge`, `voiced` là gói `.deb` của iNIX, chạy bằng systemd, không Docker. Bí mật (mật khẩu MQTT, token, PIN tạm) sinh trên từng máy ở lần khởi động đầu.

## Bản 0.1.0: giới hạn

- **Bản thử nội bộ.** Dashboard vẫn đăng nhập bằng PIN; PIN tạm in trên màn hình console. Kế hoạch 2 đổi sang tài khoản Linux (root).
- Chưa có kho cập nhật, chưa tự cập nhật và quay lui (kế hoạch 3); chưa có wizard và "Cấu hình nâng cao" (kế hoạch 4).
- Menu khởi động ISO ghi "Install iNIX Smart OS", nhưng nền và tiêu đề của trình cài vẫn là của Debian.
- Chỉ UEFI 64-bit.

## Cài lên máy thật (ví dụ ThinkCentre M900)

1. Lấy ISO bản phát hành: trên Proxmox ở `/var/lib/vz/template/iso/inix-smart-os-0.1.0-amd64.iso`, hoặc trên máy dựng ở `hubd/os/out/`.
   ```bash
   scp -i ~/.ssh/inix_proxmox_ed25519 root@180.93.139.244:/var/lib/vz/template/iso/inix-smart-os-0.1.0-amd64.iso .
   ```
2. Ghi ra USB (balenaEtcher, hoặc `dd`), cắm vào máy, vào BIOS chọn khởi động UEFI từ USB. Nên bật "After Power Loss: Power On".
3. Trình cài hỏi ngôn ngữ, bàn phím, mật khẩu root (hai lần), ổ để cài (khi có hơn một ổ), rồi **xác nhận xoá ổ** (mặc định "No"). Không cần internet.

   ![Menu khởi động ISO](images/iso-menu.png)
   ![Xác nhận xoá ổ](images/iso-xac-nhan-xoa-o.png)
4. Khởi động lại, màn hình console in địa chỉ dashboard (`http://<IP>:8080`, `http://inix.local:8080`) và PIN tạm. Router lên chậm hơn máy (sau mất điện) thì hub vẫn chạy, console báo "chưa có địa chỉ IP" rồi tự đổi sang IP khi có, không cần khởi động lại.
5. Tường lửa chỉ mở cổng của hub cho nguồn trong mạng nhà (dải IPv4 riêng `10/8`, `172.16/12`, `192.168/16`, IPv6 link-local và ULA). Mạng nhà dùng dải khác thì sửa `/etc/inix/firewall.nft`.
6. Ghi hình camera cần ổ cứng riêng (`hubd` từ chối ghi vào ổ hệ thống). Gắn ổ thứ hai rồi, với `/dev/sdb` là ổ mới (xem `lsblk`; lệnh định dạng xoá sạch ổ):
   ```bash
   mkfs.ext4 /dev/sdb
   echo "UUID=$(blkid -s UUID -o value /dev/sdb) /srv/hubd-video ext4 defaults,nofail 0 2" >> /etc/fstab
   reboot
   ```
   `nofail`: ổ hỏng hay bị rút thì máy vẫn khởi động, chỉ ghi hình dừng. Thẻ "Ổ ghi hình" trong Cài đặt báo dung lượng.

## Máy dựng trên Proxmox

Proxmox của chủ nhà (`180.93.139.244`) đang chạy máy ảo khác. Script chỉ tạo đúng VMID đã chọn và dừng nếu VMID đó đã có. Đăng nhập Proxmox bằng khoá `~/.ssh/inix_proxmox_ed25519`.

| VM | Vai trò | IP |
|---|---|---|
| 2100 `inix-build` | Dựng gói, dựng ISO, chạy test | `180.93.139.233` (và `10.99.0.1` tạm cho mạng thử) |
| 2101, 2102 | Cài thử ISO bản thử | `10.99.0.11`, mạng thử riêng trên `vmbr0`, không ra internet |

1. Tạo máy dựng (Debian 13 cloud image, 8 vCPU, 16 GB RAM, ổ 80 GB, user `builder`):
   ```bash
   NET0='virtio,bridge=vmbr0,firewall=1' IPCONFIG0='ip=180.93.139.233/24,gw=180.93.139.1' os/proxmox/create-build-vm.sh
   ```
2. Cài công cụ dựng (simple-cdd, dpkg-dev, Python, Go 1.26 kiểm SHA256 theo go.dev):
   ```bash
   os/proxmox/setup-build-vm.sh
   ```
3. Đưa mã lên và chạy test Go/Python (`sync.sh` không chép `.env`, `tuya/`, `music/`, `.git/`, `os/out/`):
   ```bash
   os/proxmox/sync.sh
   ssh -i ~/.ssh/inix_proxmox_ed25519 builder@180.93.139.233 'cd hubd && os/tests/run-tests.sh'
   ```

## Dựng gói và ISO (trên máy dựng, trong `~/hubd`)

```bash
os/build-debs.sh && os/tests/test-firstboot.sh && os/tests/test-mosquitto-prestart.sh && os/tests/test-debs.sh
os/build-iso.sh                                       # bản phát hành: os/out/inix-smart-os-<ver>-amd64.iso
INIX_TEST_ROOT_PASS=$(cat ~/.inix-test-root-pass) INIX_TEST_SSH_KEY=~/.ssh/inix-test.pub \
  os/build-iso.sh --test                               # bản thử: tự cài, IP tĩnh 10.99.0.11, tắt máy khi xong
INIX_TEST_ROOT_PASS=$(cat ~/.inix-test-root-pass) os/tests/test-iso.sh
```

- Phiên bản ở `os/VERSION`. Mật khẩu root thử và khoá `~/.ssh/inix-test` chỉ nằm trên máy dựng, không vào repo, không vào ISO bản phát hành.
- `build-iso.sh` xoá kho tạm của simple-cdd mỗi lần dựng (reprepro giữ gói cũ cùng phiên bản mà vẫn báo thành công); `test-iso.sh` so mã băm từng gói `inix-*` trong ISO với gói vừa dựng.
- simple-cdd 0.6.9 vẫn tải bộ cài i386 mà Debian 13 đã bỏ: `build-iso.sh` chạy bản chép đã tắt nhánh đó, cộng `DISABLE_UEFI_32=1`.

## Cài thử và kiểm khói trên Proxmox (từ Mac)

```bash
VMID=2101 os/proxmox/test-install.sh --recreate        # tạo VM, cài ISO bản thử, khởi động
ssh -i ~/.ssh/inix_proxmox_ed25519 builder@180.93.139.233 'cd hubd && os/tests/smoke.sh 10.99.0.11'
```

`smoke.sh` kiểm:
- mọi dịch vụ active và không tự khởi động lại trong 25 giây;
- tên máy, `/etc/os-release` và menu GRUB của iNIX;
- console in địa chỉ dashboard, dashboard trả lời;
- MQTT chặn kết nối vô danh;
- quét cổng: đúng 22, 8080, 8443, 1883, 1704, 8555/tcp và 5353, 8555/udp được mở; một cổng lạ (9999) mở trên máy thử vẫn bị tường lửa chặn;
- `tuya-bridge` không đọc được dữ liệu riêng của `hubd` (`hubd.db`), chỉ ghi được thư mục cấu hình sinh dùng chung `/var/lib/inix/gen`;
- ghi hình: chưa gắn ổ riêng thì `hubd` báo thư mục nằm trên ổ hệ thống; gắn ổ thứ hai (VM có `scsi1` 4 GB) theo hướng dẫn trên rồi khởi động lại thì `hubd` ghi được;
- khởi động lại không đổi bí mật;
- mất IP thì dịch vụ vẫn chạy và console tự báo "chưa có địa chỉ IP" (timer làm mới mỗi 30 giây).

Bài thử DHCP đến muộn (router lên chậm hơn hub): ISO thử biến thể cài với IP tĩnh rồi chuyển máy đã cài sang DHCP; VM 2102 khởi động lần đầu khi chưa có DHCP, 3 phút sau máy dựng mới cấp IP `10.99.0.12` (dnsmasq chỉ trả lời đúng MAC của VM 2102). Script tự xoá VM 2102 và ISO biến thể trên Proxmox khi xong.

```bash
ssh -i ~/.ssh/inix_proxmox_ed25519 builder@180.93.139.233 'cd hubd && INIX_TEST_NET=dhcp INIX_TEST_ROOT_PASS=$(cat ~/.inix-test-root-pass) INIX_TEST_SSH_KEY=~/.ssh/inix-test.pub os/build-iso.sh --test'
os/proxmox/test-dhcp-late.sh
```

Kết quả ngày 2026-11-01 trên VM 2101:
- `smoke: OK`;
- hai máy cài từ cùng một ISO có mật khẩu MQTT, file bí mật và khoá SSH khác nhau;
- ISO bản phát hành dừng ở màn hình xác nhận xoá ổ, như ảnh trên.
