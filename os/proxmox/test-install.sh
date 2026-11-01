#!/bin/sh
# Cài thử ISO bản thử lên một máy ảo trên Proxmox của chủ nhà. Chạy trên Mac.
#   VMID=2101 os/proxmox/test-install.sh [--recreate]
# Mạng thử riêng trên vmbr0, không IP công khai: máy dựng 10.99.0.1 (IP tạm), máy thử theo ISO (mặc định 10.99.0.11).
# Chỉ đụng VMID 2101/2102; --recreate chỉ xoá đúng VMID đó.
set -eu
PVE=${PVE:-root@180.93.139.244}
BUILD=${BUILD:-builder@180.93.139.233}
KEY=${KEY:-$HOME/.ssh/inix_proxmox_ed25519}
VMID=${VMID:-2101}
recreate=${1:-}
case $VMID in 2101|2102) ;; *) echo "chỉ dùng VMID 2101 hoặc 2102" >&2; exit 1 ;; esac
ver=$(cat "$(dirname "$0")/../VERSION")
iso=${ISO:-inix-smart-os-$ver-amd64-test.iso}   # ISO=…-test-dhcp.iso cho bài thử DHCP đến muộn
o="-i $KEY -o IdentitiesOnly=yes -o BatchMode=yes"

# máy dựng có IP 10.99.0.1 trên eth0 (tạm, mất khi khởi động lại)
ssh $o "$BUILD" 'ip -4 addr show eth0 | grep -q " 10.99.0.1/24" || sudo ip addr add 10.99.0.1/24 dev eth0'

# chép ISO thử từ máy dựng sang Proxmox: đi thẳng giữa hai máy trong cùng máy chủ, dùng khoá của Mac qua agent (hết hạn sau 15 phút)
ssh-add -t 900 "$KEY" >/dev/null 2>&1
want=$(ssh $o "$BUILD" "sha256sum hubd/os/out/$iso" | cut -d' ' -f1)
have=$(ssh $o "$PVE" "sha256sum /var/lib/vz/template/iso/$iso 2>/dev/null" | cut -d' ' -f1)
[ "$want" = "$have" ] || ssh $o -A "$PVE" "scp -q -o StrictHostKeyChecking=accept-new $BUILD:hubd/os/out/$iso /var/lib/vz/template/iso/$iso"

ssh $o "$PVE" sh -s <<EOF
set -eu
if qm status $VMID >/dev/null 2>&1; then
  [ "$recreate" = --recreate ] || { echo "VM $VMID đã có, dùng --recreate để cài lại" >&2; exit 1; }
  qm stop $VMID >/dev/null 2>&1 || true
  qm destroy $VMID --purge >/dev/null
fi
qm create $VMID --name inix-test-$VMID --machine q35 --bios ovmf --ostype l26 --cpu host --cores 4 --memory 8192 \
  --scsihw virtio-scsi-single --net0 virtio,bridge=vmbr0 --serial0 socket \
  --efidisk0 local-lvm:1,efitype=4m,pre-enrolled-keys=0 --scsi0 local-lvm:32,discard=on,iothread=1 \
  --ide2 local:iso/$iso,media=cdrom --boot 'order=ide2;scsi0'
qm start $VMID
EOF
echo "đang cài lên VM $VMID…"
# trình cài bản thử tự tắt máy khi xong (debian-installer/exit/poweroff); chờ tối đa 40 phút
s=running
for _ in $(seq 160); do
  s=$(ssh $o "$PVE" "qm status $VMID" | awk '{print $2}')
  [ "$s" = stopped ] && break
  sleep 15
done
[ "$s" = stopped ] || { echo "cài quá 40 phút, xem console VM $VMID trên Proxmox" >&2; exit 1; }
# ổ ghi hình 4 GB gắn sau khi cài (trình cài chỉ thấy một ổ); smoke.sh định dạng và gắn vào /srv/hubd-video
ssh $o "$PVE" "qm set $VMID --ide2 none --boot order=scsi0 --scsi1 local-lvm:4,discard=on,iothread=1 >/dev/null && qm start $VMID"
echo "đã cài xong và khởi động VM $VMID"
