# iNIX Smart OS — dựng ảnh cài

Thiết kế: [`docs/superpowers/specs/2026-11-01-inix-smart-os-design.md`](../docs/superpowers/specs/2026-11-01-inix-smart-os-design.md). Kế hoạch: [`docs/superpowers/plans/2026-11-01-inix-smart-os-iso.md`](../docs/superpowers/plans/2026-11-01-inix-smart-os-iso.md).

## Máy dựng trên Proxmox

Proxmox của chủ nhà (`180.93.139.244`) đang chạy máy ảo khác. Script chỉ tạo đúng VMID đã chọn và dừng nếu VMID đó đã có. Đăng nhập Proxmox bằng khoá `~/.ssh/inix_proxmox_ed25519`.

| VM | Vai trò | IP |
|---|---|---|
| 2100 `inix-build` | Dựng gói, dựng ISO, chạy test Go/Python | `180.93.139.233` |
| 2101, 2102 | Cài thử ISO | chủ nhà cấp khi tới bước cài thử |

1. Tạo máy dựng (Debian 13 cloud image, 8 vCPU, 16 GB RAM, ổ 80 GB, user `builder`):
   ```bash
   NET0='virtio,bridge=vmbr0,firewall=1' IPCONFIG0='ip=180.93.139.233/24,gw=180.93.139.1' os/proxmox/create-build-vm.sh
   ```
2. Cài công cụ dựng (simple-cdd, dpkg-dev, Python, Go 1.26 kiểm SHA256 theo go.dev):
   ```bash
   os/proxmox/setup-build-vm.sh
   ```
3. Đưa mã lên và chạy test:
   ```bash
   os/proxmox/sync.sh
   ssh -i ~/.ssh/inix_proxmox_ed25519 builder@180.93.139.233 'cd hubd && go test ./... && python3 -m pytest -q voiced tuya-bridge'
   ```
   `sync.sh` không chép `.env`, `tuya/`, `music/`, `.git/`, `os/out/`.
