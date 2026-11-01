#!/bin/sh
# Tạo máy ảo dựng iNIX Smart OS trên Proxmox của chủ nhà (kế hoạch 1, Task 2). Chạy trên Mac, ra lệnh qua SSH.
# Proxmox đang chạy máy ảo khác: script chỉ tạo đúng VMID đã chọn, có rồi thì dừng, không sửa gì khác.
#
#   NET0='virtio,bridge=vmbr0,firewall=1' IPCONFIG0='ip=180.93.139.233/24,gw=180.93.139.1' os/proxmox/create-build-vm.sh
set -eu
PVE=${PVE:-root@180.93.139.244}
KEY=${KEY:-$HOME/.ssh/inix_proxmox_ed25519}
VMID=${VMID:-2100}
NAME=${NAME:-inix-build}
CORES=${CORES:-8}
MEM=${MEM:-16384}
DISK=${DISK:-80G}
STORAGE=${STORAGE:-local-lvm}
NET0=${NET0:?đặt NET0, ví dụ virtio,bridge=vmbr0,firewall=1}
IPCONFIG0=${IPCONFIG0:?đặt IPCONFIG0, ví dụ ip=180.93.139.233/24,gw=180.93.139.1}
NAMESERVER=${NAMESERVER:-1.1.1.1 8.8.8.8}

ssh_pve() { ssh -i "$KEY" -o IdentitiesOnly=yes -o BatchMode=yes "$PVE" "$@"; }

scp -q -i "$KEY" -o IdentitiesOnly=yes "$KEY.pub" "$PVE:/tmp/inix-build-$VMID.pub"
ssh_pve sh -s <<EOF
set -eu
if qm status $VMID >/dev/null 2>&1; then echo "VMID $VMID đã có, không tạo lại" >&2; exit 1; fi
dir=/var/lib/vz/template/inix-cache
mkdir -p \$dir && cd \$dir
base=https://cloud.debian.org/images/cloud/trixie/latest
img=debian-13-genericcloud-amd64.qcow2
wget -q -N \$base/\$img \$base/SHA512SUMS
grep " \$img\$" SHA512SUMS | sha512sum -c -
qm create $VMID --name $NAME --machine q35 --bios ovmf --ostype l26 --cpu host \
  --cores $CORES --memory $MEM --scsihw virtio-scsi-single --agent enabled=1 \
  --serial0 socket --vga serial0 --net0 '$NET0' \
  --efidisk0 $STORAGE:1,efitype=4m,pre-enrolled-keys=0
qm set $VMID --scsi0 $STORAGE:0,import-from=\$dir/\$img,discard=on,iothread=1 --boot order=scsi0
qm resize $VMID scsi0 $DISK
qm set $VMID --ide2 $STORAGE:cloudinit --ciuser builder --sshkeys /tmp/inix-build-$VMID.pub \
  --ipconfig0 '$IPCONFIG0' --nameserver '$NAMESERVER' --ciupgrade 1
rm -f /tmp/inix-build-$VMID.pub
qm start $VMID
echo "đã tạo và khởi động VM $VMID ($NAME)"
EOF
