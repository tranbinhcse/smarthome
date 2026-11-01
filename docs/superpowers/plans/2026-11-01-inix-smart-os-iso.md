# iNIX Smart OS, kế hoạch 1: ISO cài được, dịch vụ chạy bằng systemd — kế hoạch làm

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dựng được một ISO "iNIX Smart OS" từ Debian 13, cài lên máy ảo UEFI trên Proxmox của chủ nhà, khởi động lên là `hubd`, mosquitto, go2rtc, hikbridge, `tuya-bridge`, `voiced` tự chạy bằng systemd, không Docker.

**Architecture:**
- Một máy ảo dựng (Debian 13) trên Proxmox của chủ nhà dựng các gói `.deb` của iNIX bằng `dpkg-deb`, rồi dựng ISO bằng `simple-cdd` (Debian Installer + preseed + gói của iNIX mang theo trong ISO).
- Mỗi dịch vụ một gói, một unit systemd. Bí mật sinh ở lần khởi động đầu bằng một unit `inix-firstboot`, không nằm trong ảnh.
- Một máy ảo thử cài ISO và chạy bài kiểm khói (smoke test) qua SSH.

**Tech Stack:** Debian 13 trixie amd64, simple-cdd, dpkg-deb, systemd, Go 1.26 (tarball chính thức trên máy dựng), Python 3.13 của Debian, Proxmox VE 9.2 (`qm`, cloud-init).

**Spec:** `docs/superpowers/specs/2026-11-01-inix-smart-os-design.md` (mục 4, 5.1, 5.2, 6). Kế hoạch này chỉ làm ảnh cài và dịch vụ. Phần còn lại mỗi phần một kế hoạch sau:
- kế hoạch 2: đăng nhập bằng tài khoản Linux, `inix-rootd`, bỏ PIN ở bản OS (mục 5.3);
- kế hoạch 3: kho cập nhật, tự cập nhật, chụp nhanh và tự quay lui (mục 5.4);
- kế hoạch 4: wizard, "Cấu hình nâng cao", công tắc `protected` (mục 5.5).

## Global Constraints

- Nền Debian 13 (trixie) amd64, khởi động UEFI. ISO ghi "dựa trên Debian", không dùng logo Debian.
- Không Docker, không container runtime trong ảnh. Mỗi dịch vụ là một unit systemd.
- Không bí mật nào trong ảnh hay trong repo: mật khẩu MQTT, token, PIN sinh trên từng máy ở lần khởi động đầu.
- Soloist không nằm trong ảnh; `hubd` vẫn tự tải lúc chạy.
- Tên gói `inix-*`. Binary ở `/usr/lib/inix/`, venv Python ở `/opt/inix/<dịch vụ>/`, cấu hình ở `/etc/inix/`, bí mật ở `/etc/inix/<dịch vụ>.env` quyền 0600, dữ liệu ở `/var/lib/inix/<dịch vụ>/`.
- `/etc/os-release`: `NAME="iNIX Smart OS"`, `ID=inix`, `ID_LIKE=debian`, `VERSION_ID` theo phiên bản iNIX. Tên máy mặc định `inix`.
- Cổng mở ra mạng: 22, 8080, 8443, 1883, 1704, 8555 (tcp, udp), 5353/udp. Cổng nội bộ (go2rtc 1984, `voiced` 8090) chỉ nghe `127.0.0.1`.
- **Tạm thời ở kế hoạch này:** dashboard vẫn đăng nhập bằng PIN; `inix-firstboot` sinh PIN 6 số và màn hình console in ra. ISO của kế hoạch 1 chỉ dùng thử nội bộ; kế hoạch 2 thay bằng tài khoản Linux.
- **Proxmox của chủ nhà đang chạy máy ảo khác** (100–106, 9000, 10003, 10005): không dừng, sửa hay xoá chúng; không sửa cấu hình mạng của máy chủ nếu chủ nhà chưa đồng ý. Máy ảo của kế hoạch này dùng VMID 2100 (dựng), 2101 và 2102 (thử). SSH vào Proxmox bằng `~/.ssh/inix_proxmox_ed25519`.
- Không ssh hay thử gì trên máy thử `192.168.1.254`.
- Test Go và Python chạy trên máy dựng 2100, không chạy trên Mac.
- Chữ hiện cho người dùng bằng tiếng Việt có dấu. Conventional commits, không ghi dòng AI attribution.

## Review Focus

1. **Khởi động lần đầu không có mạng (DHCP không trả lời):** mọi dịch vụ vẫn lên, `inix-firstboot` vẫn sinh bí mật, màn hình console ghi "chưa có địa chỉ IP". Test ở Task 7.
2. **Khởi động lại sau lần đầu:** `inix-firstboot` không sinh lại bí mật, PIN và mật khẩu MQTT giữ nguyên. Test ở Task 4 và Task 7.
3. **Mất điện giữa lúc `inix-firstboot` đang chạy:** lần sau chạy lại trọn vẹn, không để một nửa bí mật cũ một nửa mới (ghi file tạm rồi đổi tên, đánh dấu xong ở bước cuối). Test ở Task 4.
4. **Cài lên ổ đã có dữ liệu:** ISO bản phát hành phải dừng ở màn hình xác nhận xoá ổ, không tự xoá. Test ở Task 6.
5. **Cổng lộ ra mạng:** từ máy khác chỉ thấy đúng các cổng ở Global Constraints; 1984 và 8090 không mở. Test ở Task 7.

---

### Task 1: Chạy được ngoài Docker (sửa mã nhỏ)

**Files:**
- Modify: `voiced/voiced.py` (dòng `ThreadingHTTPServer(("", 8090), …)`)
- Test: `voiced/test_voiced.py`
- Test: `config_test.go` (hoặc tệp test cấu hình đang có)

**Interfaces:**
- Produces: biến môi trường `VOICED_LISTEN` (dạng `host:port`, mặc định `:8090` giữ nguyên hành vi Docker); `listen_addr(env: dict) -> tuple[str, int]` trong `voiced.py`.

- [ ] **Step 1: Viết test hỏng**

```python
def test_listen_addr_default_keeps_docker_behaviour():
    assert voiced.listen_addr({}) == ("", 8090)

def test_listen_addr_localhost_for_os():
    assert voiced.listen_addr({"VOICED_LISTEN": "127.0.0.1:8090"}) == ("127.0.0.1", 8090)
```

```go
// cấu hình tối thiểu của ảnh OS: chỉ mqtt, http, db; không zones/devices/rules
func TestLoadConfigMinimalOS(t *testing.T)
// nạp os/files/etc/inix/config.yaml (Task 5) không lỗi, len(cfg.Zones)==0, len(cfg.Devices)==0
```

- [ ] **Step 2: Chạy trên máy dựng, thấy hỏng** — `cd voiced && python3 -m pytest test_voiced.py -k listen_addr`; `go test -run TestLoadConfigMinimalOS ./...`. Kỳ vọng: FAIL (chưa có `listen_addr`, chưa có file cấu hình).
- [ ] **Step 3: Thêm `listen_addr` và dùng nó cho `ThreadingHTTPServer`.** Nếu `hubd` không nạp được cấu hình không có `zones`/`devices`, sửa chỗ nạp cho chấp nhận danh sách rỗng.
- [ ] **Step 4: Chạy lại, thấy qua** — cùng hai lệnh trên, kèm `go test ./...` và `python3 -m pytest voiced tuya-bridge`. Kỳ vọng: PASS hết.
- [ ] **Step 5: Commit** — `fix(voiced): listen address from VOICED_LISTEN`.

### Task 2: Máy ảo dựng trên Proxmox

**Files:**
- Create: `os/proxmox/create-build-vm.sh`
- Create: `os/README.md` (cách dựng, chỉ phần máy dựng)

**Interfaces:**
- Produces: máy ảo VMID 2100 tên `inix-build`, Debian 13, 8 vCPU, 16 GB RAM, ổ 80 GB trên `local-lvm`; user `builder` đăng nhập bằng khoá `~/.ssh/inix_proxmox_ed25519.pub`; lệnh SSH ghi trong `os/README.md`.

- [ ] **Step 1: Mạng.** Proxmox chỉ có `vmbr0` mang IP công khai, mỗi máy ảo một IP tĩnh `180.93.139.x/24`, cổng ra `180.93.139.1`. Chủ nhà cấp `180.93.139.233` cho máy dựng 2100. Trước khi tạo, kiểm không máy ảo nào đang khai IP đó (`qm config` mọi VM) và IP không trả lời ping. IP cho máy thử 2101/2102: hỏi chủ nhà ở Task 7. Script nhận cấu hình mạng qua biến `NET0` và `IPCONFIG0`, không ghi cứng.
- [ ] **Step 2: Viết `create-build-vm.sh`.** Chạy trên Proxmox qua SSH: tải ảnh `debian-13-genericcloud-amd64.qcow2` và `SHA512SUMS` từ `https://cloud.debian.org/images/cloud/trixie/latest/`, kiểm SHA512, `qm create 2100` (q35, OVMF, virtio-scsi, `serial0` socket, agent bật), `qm importdisk`, cloud-init với user `builder` + khoá SSH, `firewall=1` trên `net0`. Từ chối chạy nếu VMID 2100 đã tồn tại.
- [ ] **Step 3: Chạy và kiểm** — `ssh builder@<IP 2100> 'cat /etc/debian_version; nproc; free -g'`. Kỳ vọng: `13.x`, 8, ~15.
- [ ] **Step 4: Cài công cụ dựng trên 2100** (ghi trong `os/README.md`): `simple-cdd`, `dpkg-dev`, `python3-venv`, `python3-pip`, `git`, `rsync`, `qemu-utils`; Go 1.26 từ `https://go.dev/dl/` có kiểm SHA256. Kiểm: `go version` ra `go1.26`, `build-simple-cdd --help` chạy.
- [ ] **Step 5: Đưa repo lên 2100** (`rsync` từ Mac, bỏ `.env`, `tuya/`, `music/`), chạy `go test ./...` và test Python. Kỳ vọng: PASS như Task 1.
- [ ] **Step 6: Commit** — `build(os): Proxmox build VM for iNIX Smart OS`.

### Task 3: Gói cho dịch vụ Go (`inix-hubd`, `inix-hikbridge`, `inix-go2rtc`)

**Files:**
- Create: `os/build-debs.sh` (dựng mọi gói vào `os/out/debs/`)
- Create: `os/packages/inix-hubd/{control,inix-hubd.service,hubd.env.example}`
- Create: `os/packages/inix-hikbridge/{control,inix-hikbridge.service}`
- Create: `os/packages/inix-go2rtc/{control,inix-go2rtc.service,go2rtc.yaml,SHA256SUMS}`
- Create: `os/tests/test-debs.sh`

**Interfaces:**
- Consumes: Task 2 (máy dựng).
- Produces: `os/out/debs/inix-hubd_<ver>_amd64.deb`, `inix-hikbridge_…`, `inix-go2rtc_…`; `os/build-debs.sh [gói…]` (không tham số = dựng hết); phiên bản lấy từ `os/VERSION` (bắt đầu `0.1.0`).

- [ ] **Step 1: Viết `os/tests/test-debs.sh` hỏng trước:** với mỗi gói, `.deb` tồn tại; `dpkg-deb -f` có `Depends` đúng; unit có trong gói; `systemd-analyze verify` unit qua. `inix-hubd` phải `Depends: mosquitto, pulseaudio, pulseaudio-module-bluetooth, bluez, libatomic1, ca-certificates, avahi-daemon`.
- [ ] **Step 2: Chạy, thấy hỏng** — `os/tests/test-debs.sh`. Kỳ vọng: FAIL, chưa có gói.
- [ ] **Step 3: Viết gói.**
  - `inix-hubd`: `CGO_ENABLED=0 go build -o /usr/lib/inix/hubd`; `soloist-key.so` dựng bằng `gcc` như `Dockerfile` đang làm; `web/` vào `/usr/share/inix/web` nếu `hubd` đọc từ đĩa (xem `main.go`). Unit: `User=hubd`, `Restart=always`, `RestartSec=2`, `EnvironmentFile=/etc/inix/hubd.env`, `StateDirectory=inix/hubd`, `SupplementaryGroups=audio bluetooth`. Biến: `HUBD_CONFIG=/etc/inix/config.yaml`, `HUBD_DB=/var/lib/inix/hubd/hubd.db`, `HUBD_GEN_DIR=/var/lib/inix/hubd/gen`, `GO2RTC_URL=http://127.0.0.1:1984`, `HUBD_VOICED_URL=http://127.0.0.1:8090`, `HUBD_SOLOIST_DIR=/var/lib/inix/hubd/soloist`. `postinst` tạo user hệ thống `hubd`.
  - `inix-hikbridge`: binary Go tĩnh; `DynamicUser=yes`, `MQTT_HOST=127.0.0.1:1883`, `HUBD_URL=http://127.0.0.1:8080`, `EnvironmentFile=/etc/inix/hikbridge.env`.
  - `inix-go2rtc`: tải `go2rtc_linux_amd64` bản 1.9.14 từ GitHub release của AlexxIT, kiểm theo `SHA256SUMS` trong repo (ghi lần đầu, so với checksum của release nếu có). `go2rtc.yaml`: `api.listen: "127.0.0.1:1984"`, `rtsp.listen: ""`, `webrtc.listen: ":8555"`, không ghi `candidates` (chạy thẳng trên máy nên go2rtc tự lấy IP các giao diện). `DynamicUser=yes`.
- [ ] **Step 4: Chạy lại, thấy qua** — `os/build-debs.sh inix-hubd inix-hikbridge inix-go2rtc && os/tests/test-debs.sh`. Kỳ vọng: PASS.
- [ ] **Step 5: Commit** — `build(os): Debian packages for hubd, hikbridge and go2rtc`.

### Task 4: Gói nền `inix-base` (bí mật lần đầu, mosquitto, tường lửa, nhận diện)

**Files:**
- Create: `os/packages/inix-base/{control,postinst}`
- Create: `os/files/usr/lib/inix/firstboot` (script sinh bí mật)
- Create: `os/files/lib/systemd/system/inix-firstboot.service`
- Create: `os/files/etc/mosquitto/conf.d/inix.conf`, `os/files/usr/lib/inix/mosquitto-prestart`
- Create: `os/files/etc/nftables.d/inix.nft`
- Create: `os/files/usr/lib/os-release.inix`, `os/files/etc/issue.d/inix.issue`
- Create: `os/files/etc/avahi/services/spotify-connect.service` (chép từ `avahi/`)
- Create: `os/files/etc/inix/config.yaml` (cấu hình nhà trống: `mqtt.broker: tcp://127.0.0.1:1883`, `http.listen: ":8080"`, `db` như Task 3)
- Test: `os/tests/test-firstboot.sh`

**Interfaces:**
- Consumes: Task 3 (đường dẫn `/etc/inix/*.env`, user `hubd`).
- Produces: `/usr/lib/inix/firstboot` sinh `/etc/inix/{hubd,tuya-bridge,voiced,hikbridge}.env` (0600), `/etc/mosquitto/inix-passwd`, cờ xong `/var/lib/inix/firstboot.done`; tên máy `inix`.

- [ ] **Step 1: Viết `test-firstboot.sh` hỏng trước**, chạy `firstboot` với gốc giả (`INIX_ROOT=$tmp`):
  - chạy lần 1: có đủ các file `.env` quyền 0600, PIN 6 chữ số, mật khẩu MQTT ≥ 32 ký tự, các mật khẩu khác nhau;
  - chạy lần 2: không file nào đổi (so `sha256sum`);
  - giả mất điện: xoá cờ xong và một file `.env` giữa chừng, chạy lại: đủ file và hợp lệ;
  - hai lần chạy trên hai gốc giả cho bí mật khác nhau.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết `firstboot`** (shell, `set -eu`, ghi file tạm rồi `mv`, cờ xong ghi cuối cùng): sinh như `scripts/init-secrets.sh` nhưng ghi vào `/etc/inix/`, tạo `mosquitto/passwd` bằng `mosquitto_passwd`, đặt tên máy `inix` nếu đang là mặc định của trình cài. Unit `inix-firstboot.service`: `Type=oneshot`, `Before=` mọi unit `inix-*` và `mosquitto.service`, `ConditionPathExists=!/var/lib/inix/firstboot.done`.
- [ ] **Step 4: Viết phần còn lại của `inix-base`:**
  - `mosquitto-prestart` làm việc của `mosquitto/start.sh` (dynamic security, `acl_file`) với đường dẫn Debian. Tìm plugin bằng `dpkg -L mosquitto | grep dynamic_security`; không có thì dừng, báo chủ nhà.
  - `inix.nft`: bảng `inet inix`, policy drop ở `input`, cho `lo`, `established,related` và đúng các cổng ở Global Constraints. Không dùng `flush ruleset`.
  - `os-release.inix` thay `/etc/os-release` bằng `dpkg-divert`.
  - `/etc/issue.d/inix.issue` in `iNIX Smart OS`, `https://\4:8443`, `http://\4:8080`, `https://inix.local:8443`, và PIN tạm (Global Constraints) đọc từ file do `firstboot` ghi.
  - Gói gộp `inix-smart-os` phụ thuộc mọi gói `inix-*`.
- [ ] **Step 5: Chạy lại, thấy qua** — `os/tests/test-firstboot.sh && os/build-debs.sh && os/tests/test-debs.sh`.
- [ ] **Step 6: Commit** — `build(os): base package with first-boot secrets, mosquitto and firewall`.

### Task 5: Gói Python (`inix-tuya-bridge`, `inix-voiced`)

**Files:**
- Create: `os/packages/inix-tuya-bridge/{control,inix-tuya-bridge.service}`
- Create: `os/packages/inix-voiced/{control,inix-voiced.service}`
- Modify: `os/build-debs.sh`, `os/tests/test-debs.sh`

**Interfaces:**
- Consumes: Task 4 (`/etc/inix/tuya-bridge.env`, `/etc/inix/voiced.env`), Task 1 (`VOICED_LISTEN`).
- Produces: `inix-tuya-bridge_<ver>_amd64.deb` (venv `/opt/inix/tuya-bridge`), `inix-voiced_<ver>_amd64.deb` (venv `/opt/inix/voiced`, mô hình `/usr/share/inix/voiced/models`).

- [ ] **Step 1: Thêm vào `test-debs.sh` (hỏng trước):** venv trong gói chạy `python -c 'import tinytuya, paho.mqtt'` và `python -c 'import sherpa_onnx, vieneu'` trên máy dựng; unit `inix-tuya-bridge` có `AmbientCapabilities=CAP_NET_RAW` và không có `setcap`; unit `inix-voiced` có `VOICED_LISTEN=127.0.0.1:8090`, `VOICED_MODELS=/usr/share/inix/voiced/models`, không có `MemoryDenyWriteExecute`.
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Dựng venv bằng Python 3.13 của Debian** từ `requirements.txt` hiện có (`pip install --require-hashes` nếu đã có file khoá; chưa có thì ghim đúng phiên bản như hiện nay và ghi `ponytail:` rằng khoá băm làm ở kế hoạch 3). Chạy `fetch_models.py` vào thư mục mô hình. `compileall` venv. Unit `inix-voiced`: `DynamicUser=yes`, `StateDirectory=inix/voiced`, `CacheDirectory=inix/voiced`, `HUBD_URL=http://127.0.0.1:8080`, `MQTT_HOST=127.0.0.1`, `HF_HUB_OFFLINE=1`, `NUMBA_CACHE_DIR=/var/cache/inix/voiced/numba`, `MemoryHigh=900M`, `MemoryMax=1200M`. Unit `inix-tuya-bridge`: `TUYA_DIR=/var/lib/inix/tuya`, `TUYA_STATE`, `TUYA_GEN=/var/lib/inix/hubd/gen/tuya.yaml`, `MQTT_HOST=127.0.0.1`.
- [ ] **Step 4: Chạy test Python hiện có bằng venv mới** (`/opt/inix/voiced/bin/python -m pytest voiced`, tương tự `tuya-bridge`). Kỳ vọng: PASS. Hỏng vì Python 3.13 thì dừng và báo, không ép qua.
- [ ] **Step 5: Chạy lại `test-debs.sh`**, kỳ vọng PASS.
- [ ] **Step 6: Commit** — `build(os): Python service packages for tuya-bridge and voiced`.

### Task 6: ISO bằng simple-cdd

**Files:**
- Create: `os/iso/profiles/inix.packages`, `os/iso/profiles/inix.preseed`, `os/iso/profiles/inix.postinst`, `os/iso/profiles/inix.conf`
- Create: `os/iso/test-answers.preseed.in` (chỉ cho ISO thử)
- Create: `os/build-iso.sh`
- Create: `os/tests/test-iso.sh`

**Interfaces:**
- Consumes: `os/out/debs/*.deb` (Task 3–5).
- Produces: `os/out/inix-smart-os-<ver>-amd64.iso` (phát hành nội bộ) và `os/out/inix-smart-os-<ver>-amd64-test.iso` (tự cài, mật khẩu root thử lấy từ biến `INIX_TEST_ROOT_PASS`, không ghi vào repo); `os/build-iso.sh [--test]`.

- [ ] **Step 1: Viết `test-iso.sh` hỏng trước:** ISO tồn tại; trong ISO có `preseed` và mọi gói `inix-*`; bản phát hành **không** preseed `passwd/root-password`, `partman/confirm`, `partman-auto/disk`; bản thử thì có; tên mục GRUB chứa "iNIX Smart OS"; không file nào trong ISO chứa chuỗi PIN hay mật khẩu (kiểm bằng cách quét các file văn bản của ISO tìm các giá trị trong `INIX_TEST_ROOT_PASS` ở bản phát hành).
- [ ] **Step 2: Chạy, thấy hỏng.**
- [ ] **Step 3: Viết profile và `build-iso.sh`.** Preseed bản phát hành trả lời sẵn mọi câu trừ ngôn ngữ/bàn phím, mật khẩu root, chọn ổ, xác nhận xoá ổ. Không tạo user thường (`passwd/make-user false`). Phân vùng: ESP + một phân vùng btrfs cho `/` (kế hoạch 3 thêm chụp nhanh), không swap phân vùng. Gói: `inix-smart-os`, `openssh-server`, `nftables`, `chrony`, `avahi-daemon`. `inix.postinst` bật `nftables`, cấu hình SSH root chỉ khoá (`PermitRootLogin prohibit-password`). Bản `--test` thêm `test-answers.preseed` (mật khẩu root thử, chọn ổ duy nhất, xác nhận xoá).
- [ ] **Step 4: Chạy lại** — `os/build-iso.sh && INIX_TEST_ROOT_PASS=… os/build-iso.sh --test && os/tests/test-iso.sh`. Kỳ vọng: PASS, ISO < 4 GB.
- [ ] **Step 5: Commit** — `build(os): iNIX Smart OS installer ISO with simple-cdd`.

### Task 7: Cài thử trên Proxmox và kiểm khói

**Files:**
- Create: `os/proxmox/test-install.sh`
- Create: `os/tests/smoke.sh`

**Interfaces:**
- Consumes: ISO bản thử (Task 6), mạng đã chốt ở Task 2.
- Produces: kết quả kiểm trên VM 2101 (và 2102 cho bài so bí mật), ghi vào `os/README.md`.

- [ ] **Step 1: Viết `smoke.sh` (chạy từ máy dựng, SSH vào máy thử bằng khoá root thử):**
  - `systemctl is-active` cho `inix-hubd`, `mosquitto`, `inix-go2rtc`, `inix-hikbridge`, `inix-tuya-bridge`, `inix-voiced`, `avahi-daemon`, `nftables`: đều `active`;
  - `curl -s http://<IP>:8080/` trả 200; `/etc/os-release` có `iNIX Smart OS`;
  - quét cổng từ máy dựng (`nmap -p 1-65535 -sT`, và `-sU` cho 5353, 8555): chỉ thấy cổng ở Global Constraints;
  - khởi động lại máy thử: dịch vụ lên lại, `sha256sum /etc/inix/*.env` không đổi;
  - không mạng: tắt `net0` (`qm set 2101 --net0 …,link_down=1`), khởi động lại: dịch vụ `active`, `/etc/issue` hiện "chưa có địa chỉ IP"; bật lại mạng.
- [ ] **Step 2: Viết `test-install.sh`:** chép ISO thử lên Proxmox (`/var/lib/vz/template/iso/`), `qm create 2101` (q35, OVMF, 8 GB RAM, 4 vCPU, ổ 32 GB, `firewall=1`), gắn ISO, khởi động, chờ cài xong (máy tự tắt cuối cài), gỡ ISO, khởi động. Từ chối chạy nếu VMID đã tồn tại mà không có `--recreate`; `--recreate` chỉ xoá đúng 2101/2102. Máy thử mang IP công khai nên **trước khi khởi động** đặt tường lửa Proxmox cho VM (`/etc/pve/firewall/2101.fw`): policy vào DROP, chỉ cho IP máy dựng `180.93.139.233` và IP chủ nhà đưa; dashboard (đăng nhập bằng PIN tạm) không được mở ra internet.
- [ ] **Step 3: Chạy cài và `smoke.sh` trên 2101.** Kỳ vọng: mọi mục PASS.
- [ ] **Step 4: Cài thêm 2102 từ cùng ISO, so** `/etc/inix/hubd.env` và `/etc/mosquitto/inix-passwd` của 2101 và 2102: khác nhau. Xoá 2102.
- [ ] **Step 5: Thử tay ISO bản phát hành một lần** qua console noVNC của Proxmox: trình cài hỏi mật khẩu root, chọn ổ, và dừng ở màn hình xác nhận xoá ổ. Chụp màn hình vào `os/README.md`.
- [ ] **Step 6: Ghi `os/README.md`** (dựng gói, dựng ISO, cài thử, giới hạn của bản này: PIN tạm, chưa tự cập nhật, chưa wizard). Commit — `test(os): install and smoke-test the ISO on Proxmox`.
