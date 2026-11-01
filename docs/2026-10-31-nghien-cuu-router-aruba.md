# Hub kiêm router và AP Aruba: nghiên cứu phương án (2026-10-31)

Báo cáo này chỉ là nghiên cứu: tra tài liệu hãng, wiki dự án, kho gói của các bản phân phối, thông số phần cứng, và đọc một số tệp trong kho mã `hubd` (chỉ đọc). Không cài đặt, không dựng ảnh OS, không nạp firmware, không cấu hình thiết bị nào, không truy cập máy thử `192.168.1.254`, không mua gì. Mọi bước ở mục 4–7 là việc chủ nhà, thợ hoặc đội iNIX làm sau. Các câu hỏi mở ở mục 9 do chủ nhà chốt.

> **Cập nhật phạm vi, 2026-10-31.** Chủ nhà: "mục tiêu là sẽ build thành 1 OS đầy đủ, không phải chạy docker", và "docker là do đang test thôi; khi hoàn chỉnh sẽ build thành service chạy mặc định trong os, đóng gói thành OS để build lên thiết bị".
>
> Vì vậy khuyến nghị cũ **"Debian 13 + `hubd` giữ Docker Compose" đã bị thay** bằng khuyến nghị ở mục 1: một ảnh OS hoàn chỉnh, router và mọi dịch vụ hub chạy thẳng trên máy. **Docker chỉ còn là môi trường thử** hiện nay.

**Nhãn:** [Nguồn N] là nguồn số N ở mục 10; [Nguồn Ln] là tệp nội bộ. [Ước tính] là số hoặc kết luận suy ra, chưa đo. [Đề xuất] là khuyến nghị, chưa phải quyết định. "(diễn đàn)" nghĩa là chỉ có nguồn diễn đàn hoặc blog; "(trích tìm kiếm)" nghĩa là trang gốc bị chặn, chỉ đọc được đoạn trích của máy tìm kiếm.

## 1. Tóm tắt và khuyến nghị

**Khuyến nghị [Đề xuất]: iNIX OS, một ảnh OS dựng từ Debian 13 (trixie), cập nhật A/B, mọi dịch vụ là systemd unit chạy mặc định, không có container runtime.** Ảnh nạp lên MiniPC N150 4×i226-V và gồm:
- **Router:** systemd-networkd (WAN, VLAN), pppd khi nhà mạng dùng PPPoE, nftables, dnsmasq (DHCP, DNS, trỏ `cbx.vn` về hub), chrony (NTP cho camera), avahi (chỉ VLAN chủ nhà và IoT), Tailscale hoặc WireGuard.
- **Hub:** `hubd` (PulseAudio và Soloist là tiến trình con), mosquitto, go2rtc, hikbridge, `tuya-bridge`, `voiced`. Mỗi dịch vụ một unit, có giới hạn riêng (mục 6.7).
- **Đóng gói:** ảnh dựng bằng mkosi; cập nhật A/B bằng RAUC, tự quay lui khi ảnh mới không khoẻ (mục 6).

Vì sao chọn:
- **Chạy được cả ngăn xếp hub mà không phải dựng lại gói.** glibc là điều kiện cứng. `voiced` cần sherpa-onnx, onnxruntime, numba/llvmlite, sentencepiece; các gói này chỉ có wheel manylinux (glibc), không có wheel musllinux [Nguồn 158, 159, 160, 161]. Soloist cần glibc ≥ 2.38 [Nguồn L10]. Debian 13 có glibc 2.41 và Python 3.13.5 [Nguồn 156, 155]; mọi wheel kể trên đều có bản cho Python 3.13 [Nguồn 157, 159, 160, 161]. PulseAudio và BlueZ là gói Debian mà `hubd` đang dùng trong môi trường thử [Nguồn L10].
- **Router vẫn chạy khi `hubd` lỗi.** Định tuyến nằm trong kernel và các unit router, tách khỏi unit `hubd`. Thêm `router.slice` có `MemoryMin=` và `MemoryMax=` cho `voiced`; bảo vệ chỉ có tác dụng khi slice cha cũng được cấp [Nguồn 1].
- **Đội Debian Security vá gói, iNIX chỉ dựng lại ảnh.** Vá bảo mật rồi LTS miễn phí tới 2030-06-30; ELTS trả phí tới 2035-06-30 [Nguồn 6, 7]. iNIX quét ảnh bằng debsecan và phát hành theo lịch (mục 6.6) [Nguồn 149]. Với Buildroot hay Yocto, iNIX tự theo dõi CVE của phần lớn gói ML.
- **A/B có tự quay lui, đúng hướng H8 của báo cáo thương mại** [Nguồn L8]. RAUC có sẵn trong Debian 13 (bản 1.13) [Nguồn 134]; Home Assistant OS dùng RAUC [Nguồn 8].
- **Giữ được mục tiêu 4 GB.** Không còn dockerd và containerd; ngăn xếp router cỡ vài chục MiB [Ước tính, chưa đo]. VyOS tự đòi tối thiểu 4 GB [Nguồn 2]; OPNsense tối thiểu 3 GB, khuyên 8 GB [Nguồn 3].
- **Giấy phép gọn.** Được ghi "dựa trên Debian" mà không cần thoả thuận [Nguồn 9]. Ubuntu bản sửa đổi muốn giữ thương hiệu phải được Canonical chấp thuận, có thể mất phí [Nguồn 10].

Nhược điểm phải nói thẳng:
- Không có API router, không có giao diện router. iNIX tự viết và tự kiểm bộ luật nftables; giao diện router chính là dashboard `hubd`.
- **Đóng gói ảnh OS là khối việc mới:** khoảng 3–5 tháng-người tới ảnh dùng cho pilot, 6–9 tháng-người tới bản bán được, chưa gồm tính năng router và giao diện [Ước tính] (mục 6.11).
- Công cụ còn trẻ. mkosi ra bản lớn nhanh [Nguồn 123]. RAUC trên x86 không có backend systemd-boot, và chỉ đếm số lần thử với U-Boot/barebox [Nguồn 136, 137]. systemd-sysupdate còn ghi "experimental" [Nguồn 129].
- `voiced` và `tuya-bridge` đang ghim Python 3.12 [Nguồn L13, L14]; Debian 13 dùng 3.13. Chưa thử `voiced` trên 3.13.
- Mỗi bản cập nhật `hubd` là một bản ảnh và một lần khởi động lại, tức mất mạng ngắn. Một máy gánh internet, IoT và ghi hình, nên tự quay lui và lịch cập nhật ngoài giờ quán là bắt buộc [Ước tính].

**Phương án thứ hai: Buildroot 2025.02 LTS + RAUC.** glibc 2.41 và Python 3.12.16, khớp pin hiện tại [Nguồn 177]; có gói RAUC; HAOS chứng minh Buildroot + RAUC chạy trên x86 [Nguồn 182]. Đổi lại: tự viết khoảng 15–20 gói Python/ML (onnxruntime, sherpa-onnx, numba/llvmlite, sentencepiece, librosa, gradio…) cùng go2rtc và tinytuya [Nguồn 178]; tự theo dõi CVE các gói đó; không có lớp router. Chọn khi muốn ảnh nhỏ và chịu tự viết gói.

**Vì sao các nền khác bị loại:**
- **OpenWrt x86 25.12:** lớp router tốt nhất (LuCI, UCI, ubus), nhưng mặc định musl. Không có wheel musllinux cho các gói ML của `voiced` [Nguồn 158, 159, 160]. gcompat 1.1 (2022) không có các ký hiệu `__isoc23_*` của glibc ≥ 2.38, và kho 25.12 không có gói gcompat [Nguồn 170, 171]; Soloist có dùng các ký hiệu đó không thì chưa kiểm, nhưng chạy Soloist trên musl là rủi ro cao. Dùng toolchain glibc thì phải tự build và tự host mọi gói [Nguồn 172]. Không có A/B trên x86; procd không giới hạn RAM theo dịch vụ [Nguồn 173]. Chỉ hợp nếu bỏ `voiced` và Spotify khỏi thiết bị.
- **Yocto Wrynose 6.0 LTS (tới 4/2030):** bền nhất nhưng nặng nhất. Máy build cần ≥ 140 GB đĩa trống; tài liệu nêu dựng được với 32 GB RAM, 16 nhân [Nguồn 183, 184]. Nhiều recipe ML không có [Nguồn 185].
- **NixOS:** khớp gói tốt nhất và có quay lui sẵn; đáng nghĩ nếu đội học Nix [Nguồn 191, 192]. **Alpine:** musl, vướng như OpenWrt [Nguồn 190].
- **OPNsense/pfSense, Proxmox, VyOS:** không còn hợp làm nền cho ảnh hub (mục 2.2).

**Tài liệu cần sửa sau.** Báo cáo thương mại (dòng H8 và mục 1.7, "image container ký sẵn") [Nguồn L8] và mục 6 thiết kế chính (triển khai Docker Compose trên máy thử) [Nguồn L16] nay chỉ còn đúng cho môi trường thử. Cần cập nhật khi bắt đầu làm OS. Báo cáo này không sửa các tệp đó.

**Aruba [Đề xuất]:** dùng chế độ Instant với Virtual Controller, không cần controller hay Aruba Central. Theo danh sách EoL chính thức của HPE: **AP-325 hết hỗ trợ 2027-07-31**, bản cuối 8.10.x; **AP-315 hết hỗ trợ 2028-12-31**, bản cuối 8.13.x [Nguồn 14, 15]. Cụm trộn hai loại phải cùng phiên bản nên kẹt ở 8.10.x. AP-325 cần PoE 802.3at; cổng MiniPC không có PoE nên cần switch PoE+ quản lý được.

**Phần cứng [Đề xuất]:** N150 với 4 cổng i226-V. Nhà chủ (có `voiced` và 10 camera) dùng 16 GB vì máy chỉ có một khe RAM. i226-V cần bước kiểm khi nhận máy (ASPM, EEE, NVM). Chưa tìm thấy hộp 4 cổng N100/N150 nào có tài liệu cấp nguồn cho ổ 3,5″ bên trong; các lựa chọn ổ ghi hình ở mục 5.5.

**Thiết bị chủ nhà gửi xem (2026-11-01) [Đề xuất]:**
- **Meraki MR33:** dùng làm AP chạy OpenWrt được; không chạy được hub (mục 4.4).
- **Meraki MX65W:** làm router riêng chạy OpenWrt được, nhưng Wi-Fi của nó không dùng được; không chạy được hub (mục 4.4).
- **Meraki Z1:** không dùng; OpenWrt bản hiện hành không còn hỗ trợ (mục 4.4).
- **Mini PC MQR6:** làm hub tốt, nhưng chỉ có một cổng LAN nên muốn làm router phải thêm switch quản lý được hoặc máy router riêng (mục 5.8). **Chủ nhà bỏ qua (2026-11-01):** giá khoảng 7 triệu ₫, quá cao.

**Lưu ý khi đọc:**
1. Ngày hết hỗ trợ Aruba lấy từ trang EoL chính thức của HPE ở trên. Thông báo PDF năm 2021 ghi EOSL 2026-10-31 (320 Series) và 2026-12-30 (310 Series); các ngày này đã bị thay, nhưng vài trang bên thứ ba vẫn ghi số cũ [Nguồn 16, 17]. Chỉ SKU quản lý bằng Central (đuôi `CM`) hết sớm hơn: JW327ACM ngày 2026-10-31, JW813ACM ngày 2026-12-31.
2. Giữ `192.168.1.0/24` cho VLAN IoT là hợp lý để thiết bị tự nối lại, nhưng **trùng dải LAN thường gặp của ONT nhà mạng**. Các VLAN mới dùng dải `10.x` cũng vì lý do này. Muốn giữ dải cũ thì ONT phải chạy bridge (PPPoE trên MiniPC) hoặc đổi dải LAN của ONT [Ước tính].
3. Node ESP32 đang trỏ MQTT tới `192.168.1.254` [Nguồn L6] và snapclient trỏ `--host` cùng địa chỉ [Nguồn L1]. Địa chỉ này là của **máy thử**, không phải MiniPC. Vì vậy hub có giữ địa chỉ thiết bị đang biết hay không là việc chủ nhà chốt (câu 10, mục 9).
4. Ổ ghi hình: không có hộp N100-class 4×i226-V nào được xác nhận có nguồn cho ổ 3,5″ bên trong. Mục 5.5 trình bày các phương án và rủi ro.

## 2. Bảng so sánh nền OS

Tiêu chí mới: sản phẩm là một ảnh OS chạy mọi dịch vụ thẳng trên máy. Docker không còn là tiêu chí. Trạng thái 2026-10-31.

### 2.1 Năm nền còn đáng xét

Bảng A: kỹ thuật.

| Nền | Router còn chạy khi `hubd` lỗi | RAM trên N150 4–8 GB | Chạy ngăn xếp hub thẳng (glibc, Python ML, Soloist, PulseAudio/BlueZ) | API cấu hình cho `hubd` |
|---|---|---|---|---|
| **Ảnh Debian 13** | **Có.** Mỗi dịch vụ một unit; `router.slice` có `MemoryMin=`, `voiced` có `MemoryMax=` [Nguồn 1] | Router vài chục MiB, không có dockerd [Ước tính, chưa đo]. Vừa 4 GB khi không bật `voiced` | **Có, không dựng lại gói.** glibc 2.41, Python 3.13.5 [Nguồn 156, 155]; wheel cp313 manylinux có đủ [Nguồn 157, 159, 160, 161]; PulseAudio, BlueZ là gói Debian [Nguồn L10] | Không có API router. Ghi file (`dhcp-hostsdir`), tập tên của nftables [Nguồn 20, 23] |
| Buildroot 2025.02 LTS | Có, nếu dùng systemd làm init và đặt slice như Debian [Ước tính] | Chưa đo | **Có, nhưng tự viết gói.** glibc 2.41, Python 3.12.16 [Nguồn 177]; có PulseAudio 17 + BlueZ, mosquitto dynamic security [Nguồn 178]; thiếu onnxruntime, sherpa-onnx, numba/llvmlite, sentencepiece, scikit-learn, librosa, gradio, go2rtc, tinytuya [Nguồn 178] | Không có |
| OpenWrt x86 25.12 | Có. Nhưng procd không có tham số giới hạn RAM theo dịch vụ; `voiced` có thể làm cả máy OOM [Nguồn 173] | ~78 MB lúc rảnh (VM, bên thứ ba) [Nguồn 12] | **Không, nếu giữ musl.** Không có wheel musllinux cho onnxruntime, sherpa-onnx-core, numba, llvmlite, sentencepiece [Nguồn 158, 159, 160, 161]; gcompat không có `__isoc23_*`, kho 25.12 không có gcompat [Nguồn 170, 171]. Chọn được toolchain glibc 2.41 nhưng không có kho gói chính thức [Nguồn 172] | ubus JSON-RPC `POST /ubus` + UCI, ACL theo vai trò [Nguồn 21] |
| Yocto Wrynose 6.0 | Có [Ước tính] | Chưa đo | Có glibc, nhưng thiếu recipe ML: onnxruntime chỉ ở layer BSP của TI, NXP; numba, llvmlite, sentencepiece ở layer một người giữ; sherpa-onnx, librosa, gradio, go2rtc, tinytuya không có [Nguồn 185, 186] | Không có |
| NixOS / Alpine | Có | Chưa đo | NixOS: glibc, có gần đủ gói của `voiced` (thiếu vieneu, sea-g2p) [Nguồn 192]. Alpine: musl, vướng như OpenWrt [Nguồn 190] | Không có |

Bảng B: đóng gói, vận hành, thương mại.

| Nền | Ảnh + A/B, quay lui | Vá bảo mật; ai theo dõi CVE | Người dùng phổ thông | Giấy phép khi bán | Công sức thô [Ước tính] |
|---|---|---|---|---|---|
| **Ảnh Debian 13** | mkosi dựng ảnh GPT, UKI, verity [Nguồn 125]; RAUC 1.13 có trong trixie [Nguồn 134]; sysupdate có nhưng ghi "experimental" [Nguồn 129] | Đội Debian Security vá; LTS tới 2030-06-30, ELTS tới 2035-06-30 [Nguồn 6, 7]. iNIX dựng lại ảnh, quét debsecan [Nguồn 149]; tự theo dõi Go, wheel, Soloist | Không có UI router; dashboard `hubd` làm UI | "Dựa trên Debian", không cần thoả thuận; nghĩa vụ GPL [Nguồn 9, 30] | 3–5 tháng-người tới pilot, 6–9 tới bản bán (mục 6.11) |
| Buildroot 2025.02 LTS | Chỉ có ảnh, không có trình quản lý gói lúc chạy; có gói RAUC, SWUpdate [Nguồn 178]; HAOS là tiền lệ x86 [Nguồn 182] | LTS 3 năm, hết khi 2028.02 ra [Nguồn 179]; `pkg-stats`, `cve-check`, SBOM CycloneDX cho gói trong cây [Nguồn 180]. iNIX tự theo dõi gói tự viết và wheel | Như Debian | `make legal-info` gom giấy phép, cần rà lại [Nguồn 181]; chưa thấy ràng buộc thương hiệu | Trung bình: 15–20 gói + lớp router |
| OpenWrt x86 25.12 | **Không có A/B** trên x86, chỉ có script cộng đồng [Nguồn 175]; phân vùng gốc mặc định 104 MiB [Nguồn 174] | Bản vá điểm cho lõi; ~1 bản lớn/năm [Nguồn 25, 35]. iNIX giữ gói ML/Python, và mọi gói nếu dùng glibc | LuCI, giao diện kỹ thuật | GPL; tên "OpenWrt" chỉ dùng để mô tả [Nguồn 26] | Router thấp; `voiced` rất cao; Soloist chưa giải được |
| Yocto Wrynose 6.0 | meta-rauc, meta-swupdate, meta-mender có nhánh wrynose [Nguồn 187] | LTS tới 4/2030 [Nguồn 183]; SBOM SPDX 3.0 + `sbom-cve-check` [Nguồn 188]. iNIX giữ layer ML | Như Debian | SBOM SPDX, danh sách giấy phép; điều khoản thương hiệu Yocto chưa kiểm | Cao: máy build riêng, đường học BitBake [Nguồn 184] |
| NixOS / Alpine | NixOS: mỗi cấu hình một mục khởi động, quay lui ở menu [Nguồn 191]. Alpine: tự làm | NixOS: nhánh stable giữ tới khi nhánh sau ra [Nguồn 191]. Alpine: kho `community` chỉ tới bản ổn định kế [Nguồn 189] | Không | Nghĩa vụ thường của bản phân phối | NixOS trung bình nếu đội biết Nix; Alpine không khuyên |

**Ảnh Debian 13.** Đủ mảnh router phổ biến: systemd-networkd làm WAN DHCP, VLAN, masquerade, RA, DHCPv6-PD [Nguồn 36]. PPPoE không có sẵn trong networkd; dùng pppd + `pppoe.so`, networkd quản `ppp0` theo hướng dẫn cộng đồng [Nguồn 37]. dnsmasq là lựa chọn DHCP + DNS nhẹ nhất. Kea trong Debian 13 bản ổn định chưa có hook `host_cmds` để thêm DHCP tĩnh lúc chạy; muốn có phải dùng backports [Nguồn 38]. Gói mosquitto của Debian có kèm plugin dynamic security hay không: chưa kiểm. Phần ảnh (mkosi, RAUC, debsecan, hardening) ở mục 6.

**Buildroot 2025.02 LTS.** Mặc định dùng toolchain glibc [Nguồn 176]; có ngăn xếp router, Tailscale, AppArmor, RAUC [Nguồn 178]. Mỗi gói thiếu cần một gói BR2_EXTERNAL hoặc một bước cài wheel ghim sẵn; wheel cài kiểu này nằm ngoài công cụ CVE và giấy phép của Buildroot, phải theo dõi tay [Ước tính]. HAOS dựng bằng Buildroot, chạy x86-64 UEFI, cập nhật bằng RAUC, nhưng đẩy mọi ứng dụng vào Docker [Nguồn 182].

**OpenWrt x86 25.12.** Bản 25.12.5 ra 2026-07-01, vá các lỗi kích hoạt từ xa trong dịch vụ mạng bật sẵn [Nguồn 35]. Mặc định musl 1.2.5; chọn được glibc 2.41 nhưng kho gói chính thức chỉ có bản musl [Nguồn 172]. Ba cách đi tiếp đều tốn [Ước tính]: mang theo một cây glibc + Python + wheel riêng trong `/opt` (iNIX thành người vá cây đó); build toàn bộ trên glibc và tự host mọi gói, kể cả LuCI; hoặc port khoảng 9 gói gốc của `voiced` cùng LLVM 22 sang musl. procd mặc định `respawn 3600 5 5`, dừng hẳn sau 5 lần sập nhanh, nên kiểu "thoát để chạy lại" của `hubd` phải chỉnh [Nguồn 173]. Ảnh `combined` ghi đè bảng phân vùng [Nguồn 11]. Mạnh ở LuCI, ubus có ACL [Nguồn 21], và có sẵn gói go2rtc 1.9.14, đúng bản hub dùng [Nguồn 171].

**Yocto Wrynose 6.0.** Các bản LTS sau sẽ giữ 4 năm [Nguồn 183]. meta-python-ai do một người giữ nên phải fork [Nguồn 186]. Mạnh nhất về SBOM và giấy phép; nặng nhất về hạ tầng và đường học.

**NixOS và Alpine.** NixOS: đội phải học Nix, và Soloist tải lúc chạy phải vá đường loader vì NixOS không theo bố cục thư mục chuẩn [Ước tính]. Alpine có cả go2rtc, onnxruntime và gcompat, nhưng thiếu numba, llvmlite, librosa, sentencepiece, sherpa-onnx [Nguồn 190]. Không khuyên Alpine.

### 2.2 OPNsense, pfSense, Proxmox, VyOS: không còn hợp làm nền

| Nền | Điểm mạnh còn đúng | Vì sao không làm nền cho ảnh hub |
|---|---|---|
| OPNsense 26.7 | API chính thức tốt nhất nhóm: Kea, VLAN, luật lọc, firmware [Nguồn 13] | FreeBSD. Ngăn xếp hub cần tính năng chỉ có trên Linux (bluetoothd, avahi, wheel Linux); chỉ chạy được trong VM bhyve tự dựng, không được hỗ trợ [Nguồn 5]. Riêng router đã tối thiểu 3 GB, khuyên 8 GB [Nguồn 3] |
| pfSense CE / Plus | — | Như OPNsense. Không có API chính thức [Nguồn 22]. Bán máy cài sẵn cần ESF cho phép bằng văn bản [Nguồn 28]; Plus trên máy không phải Netgate từ 129 USD/năm/máy [Nguồn 29] |
| Proxmox VE 9 + VM | Cách ly router và hub bằng VM | Chỉ có nghĩa khi chạy VM. Máy chủ ≥ 2 GB cộng RAM các VM [Nguồn 4]; ba lớp cập nhật; repo miễn phí "không khuyên cho production" [Nguồn 31]. Chuyển thẳng i226-V vào VM có báo lỗi AER, rớt link (diễn đàn) [Nguồn 41] |
| VyOS 1.5 LTS | Tiền lệ tốt: ảnh Debian nhiều bản song song, quay lui, commit-confirm [Nguồn 144, 33, 24] | Tối thiểu 4 GB RAM cho riêng OS [Nguồn 2]. Ảnh LTS chỉ cho thuê bao hoặc người đóng góp [Nguồn 32]. Bán lại phải gỡ thương hiệu hoặc ký thoả thuận (EULA, trích tìm kiếm) [Nguồn 34] |

Nếu sau này chủ nhà muốn router và hub là **hai máy riêng**, OPNsense lại là ứng viên tốt nhất cho máy router nhờ API [Nguồn 13].

### 2.3 Tiền lệ: thiết bị dựng từ Debian chạy dịch vụ thẳng

- **VyOS:** mỗi ảnh một thư mục gồm kernel, squashfs và dữ liệu bền, có bản sao cấu hình riêng; quay lui bằng `default-boot` rồi khởi động lại [Nguồn 144].
- **UniFi OS:** bản 1.x chạy container Debian bằng podman trên nền kiểu Alpine (wiki bên thứ ba) [Nguồn 145]; từ 3.x không còn podman (cộng đồng) [Nguồn 146]; 6.x lên Debian trixie (bản sao ghi chú phát hành) [Nguồn 40]. **Firewalla** chạy Ubuntu [Nguồn 39], phát hành ứng dụng theo kênh là các nhánh git [Nguồn 193].
- **Home Assistant OS:** Buildroot + Docker + RAUC [Nguồn 182]; Docker ở đó phục vụ add-on của bên thứ ba, iNIX không cần.

Kết luận [Ước tính]: router thương mại dựng từ Debian, dịch vụ chạy thẳng dưới systemd, là mô hình đã có người làm.

## 3. Thiết kế mạng gợi ý

### 3.1 Năm VLAN; IoT giữ dải cũ

Hướng dẫn của NSA tối thiểu tách ba mạng: Wi-Fi chính, Wi-Fi khách, IoT (trích tìm kiếm) [Nguồn 42]. Ở đây tách năm vì camera Hikvision là nhóm rủi ro cao nhất và hub là router nên thêm VLAN gần như không tốn gì [Đề xuất].

| VLAN | Tên | Dải [Đề xuất] | IP hub | Thành viên | SSID |
|---|---|---|---|---|---|
| 10 | MGMT (quản trị) | 10.10.10.0/24 | 10.10.10.1 | IP các AP và Virtual Controller, IP quản trị switch | Không (untagged trên cổng AP) |
| 20 | OWNER (chủ nhà) | 10.10.20.0/24 | 10.10.20.1 | Điện thoại, laptop gia đình, NAS, máy POS dạng tablet | SSID nhà |
| 30 | GUEST (khách quán) | 10.10.30.0/24 | 10.10.30.1 | Khách quán | SSID khách |
| 40 | IOT | **192.168.1.0/24 (giữ dải cũ)** | Gateway cũ (thường `.1`, chưa kiểm) + IP dịch vụ hub (câu 10) | ESP32 ESPHome, Tuya, snapclient, tủ CBX; camera trong lúc chuyển | SSID IoT, **giữ tên và mật khẩu hiện tại** |
| 50 | CAM | 10.10.50.0/24 | 10.10.50.1 | Camera Hikvision có dây | Không |
| 60 | POS (tuỳ chọn) | 10.10.60.0/24 | 10.10.60.1 | Máy quẹt thẻ | Không |
| — | Cứu hộ (cổng 3, không VLAN) | 10.10.99.0/29 | 10.10.99.1 | Laptop kỹ thuật viên | — |

Cách chuyển không phải ghép lại thiết bị [Đề xuất]:
- VLAN IoT giữ `192.168.1.0/24` và SSID IoT giữ đúng tên + mật khẩu. Thiết bị Tuya tự nối lại, không phải ghép lại trong Smart Life (ghép lại làm đổi local key). Node ESP32 không phải nạp lại.
- Chép các DHCP reservation đang có ở router cũ sang dnsmasq (cùng MAC, cùng IP), để `tuya-bridge` vẫn gọi đúng IP.
- Tắt Wi-Fi của router hoặc ONT cũ khi SSID IoT trên Aruba lên, để không có hai mạng trùng tên.
- Camera chuyển sang VLAN 50 sau, từng cái, khi router đã chạy ổn.
- Điều kiện: ONT không được giữ LAN `192.168.1.0/24` ở phía WAN của MiniPC (mục 1, lưu ý 2).

IPv6 [Đề xuất]: giai đoạn đầu chỉ IPv4 trong LAN. Nếu bật, luật v6 phải giống v4, và không phát RA trên CAM, IOT; nếu không, camera nhận địa chỉ toàn cầu và đi vòng qua luật chặn v4.

### 3.2 Gán 4 cổng

Gán cổng [Đề xuất]:

| Cổng | Vai trò | Ghi chú |
|---|---|---|
| 1 | WAN → ONT | PPPoE trên MiniPC khi ONT bridge: tránh NAT kép và tránh trùng dải `192.168.1.0/24` |
| 2 | Trunk 802.1Q → switch PoE+ quản lý được | Tag 20/30/40/50(/60); MGMT 10 untagged |
| 3 | Cổng cứu hộ | Dải riêng, dnsmasq cấp một IP cho laptop; vào SSH và giao diện hub khi lỡ khoá VLAN hoặc nftables |
| 4 | Dự phòng | Trunk thứ hai, hoặc nối thẳng một AP qua injector 802.3at |

Trên switch [Đề xuất]: cổng AP là trunk (native 10, tag 20/30/40); cổng camera là access VLAN 50; cổng NAS là access VLAN 20. Không bắc cầu 4 cổng MiniPC thành switch mềm: switch phần cứng giữ lưu lượng cùng VLAN khỏi CPU. 10 camera × 4 Mbit/s ≈ 40 Mbit/s đi qua trunk, nhỏ so với link 1–2,5 Gbit/s [Ước tính]. Đặt nhãn cổng vật lý; tên giao diện (`enp1s0`…) phải đọc trên máy thật.

### 3.3 Ma trận tường lửa

Mặc định chặn giữa các vùng, chỉ mở cái cần [Đề xuất]. "Hub" là các cổng dịch vụ trên chính MiniPC; mọi dịch vụ hub chạy thẳng trên máy (mục 3.9).

| Từ ↓ / Tới → | Internet | Hub | MGMT | OWNER | GUEST | IOT | CAM |
|---|---|---|---|---|---|---|---|
| MGMT (AP, switch) | **Chặn** (chống Activate/Central) | DHCP, DNS, NTP | — | Chặn | Chặn | Chặn | Chặn |
| OWNER | Cho | 8080, 8443, 8555, 1883, DNS, DHCP, NTP, mDNS; SSH từ máy quản trị | Cho (web AP 4343, SSH, web switch) | — | Chặn | Cho (OTA 3232, API 6053, web thiết bị) | Cho (web camera) |
| GUEST | Cho | **Chỉ DHCP, DNS** | Chặn | Chặn | Chặn (AP cách ly thêm) | Chặn | Chặn |
| IOT | Cho lúc chuyển; sau thu hẹp theo danh sách (câu 11) | 1883, 1704, DNS, DHCP, NTP, UDP của CBX, mDNS | Chặn | Chặn | Chặn | — | Chặn |
| CAM | **Chặn** | NTP 123, DNS 53 | Chặn | Chặn | Chặn | Chặn | — |
| WAN | — | Chặn hết (trừ UDP WireGuard nếu dùng) | Chặn | Chặn | Chặn | Chặn | Chặn |
| VPN (`tailscale0`/`wg0`) | Không làm exit node | 8080, 8443, 8555 | Chặn | Chặn | Chặn | Chặn | Chặn |

Hub được đi ra mọi VLAN (quét camera, RTSP, ISAPI, Tuya 6668, SMB tới NAS). Gói trả lời (`ct state established,related`) luôn cho qua. Không có luật nào cho GUEST tới cổng 8080, 8443, 1883, 1704, 8555, 5353. Cổng chỉ dùng trong máy (API go2rtc 1984, `voiced` 8090) không mở cho vùng nào.

### 3.4 mDNS và avahi

Hub là router nên avahi của máy đã nằm trên mọi VLAN. Dịch vụ hub tự quảng bá (`_spotify-connect._tcp` cổng 8080 [Nguồn L7]) không cần reflector. Rủi ro ngược lại: avahi mặc định nghe mọi giao diện trừ loopback và point-to-point [Nguồn 43]. Không chặn thì khách quán thấy loa Spotify của nhà và gọi được `/zc`, vì app Spotify gọi HTTP thẳng tới IP và cổng của thiết bị sau khi dò [Nguồn 44].

Cấu hình [Đề xuất]:
- `allow-interfaces=` chỉ giao diện OWNER (thêm IOT nếu cần). `deny-interfaces` gồm GUEST, CAM, MGMT, WAN; `deny-interfaces` thắng `allow-interfaces` [Nguồn 43].
- Giữ `enable-reflector=no` (mặc định).
- Chỉ khi điện thoại OWNER cần thấy thiết bị trong IOT (ESPHome, loa AirPlay/Chromecast): bật reflector với `reflect-filters` và chỉ OWNER + IOT. Kiểm tên tuỳ chọn trên bản avahi đã cài: Debian 0.8-18 có ghi chú tính năng này, có nguồn viết số ít `reflect-filter` [Nguồn 45]. Reflector của avahi 0.8 có lỗi gói dị dạng đã báo [Nguồn 46].
- ESPHome dùng mDNS để tìm IP node; không có mDNS thì dùng IP tĩnh [Nguồn 47].

**Soloist tự quảng bá mDNS.** Trong Docker, mDNS của Soloist không ra khỏi mạng bridge; vì vậy `hubd` chuyển `/zc` tới cổng ZeroConf ngẫu nhiên của Soloist, còn avahi quảng bá thay [Nguồn L11, L7]. Chạy thẳng trên máy, Soloist có thể quảng bá trên mọi giao diện, kể cả VLAN khách. Soloist dùng responder riêng hay qua avahi: chưa kiểm. Nếu nó quảng bá cổng ngẫu nhiên của chính nó, cổng đó bị chuỗi `input` chặn nên bản ghi ấy không dùng được; điện thoại chọn bản ghi nào cần thử [Ước tính, chưa kiểm]. Cách chặn [Đề xuất]: chuỗi `output` của nftables bỏ udp 5353 đi ra GUEST, CAM, WAN; giữ cách `/zc` + avahi như hiện nay.

### 3.5 Multicast và lọc broadcast của Aruba

Instant có `broadcast-filter` theo SSID: All, ARP, Unicast-ARP-Only, Disabled; **mặc định ARP**. Chế độ ARP bỏ phần lớn broadcast và multicast xuống client, chỉ cho DHCP, ARP, IGMP, IPv6 ND (trích tìm kiếm) [Nguồn 48]. Vì vậy mDNS có thể không tới điện thoại.

[Đề xuất]:
- GUEST: giữ ARP, tắt DMO.
- OWNER, IOT: nếu điện thoại không thấy loa Spotify hoặc node ESPHome, chuyển `Unicast-ARP-Only` (vẫn đổi ARP thành unicast, cho multicast qua). Đo trước và sau. Các bài diễn đàn mâu thuẫn nhau về tác động của DMO [Nguồn 49].
- Dò Tuya bằng UDP 6666/6667/7000 [Nguồn 50] và ONVIF WS-Discovery multicast không qua VLAN. Hub đã tránh cả hai: Tuya dùng IP cố định, camera dò bằng quét unicast [Nguồn L4].
- IGMP snooping trên switch: ưu tiên thấp, vì không gì trong thiết kế dùng multicast định tuyến [Ước tính].

### 3.6 Camera không ra internet

Cách chính là chặn theo IP (CAM → WAN drop), không dựa vào chặn tên miền. Hub chủ động mở RTSP, ISAPI, ONVIF tới camera, nên camera chỉ cần tự mở NTP (và DNS nếu có) tới hub [Đề xuất].

- **NTP từ hub:** chrony mặc định không phục vụ client; thêm `allow 10.10.50.0/24` [Nguồn 51]. Có thể DNAT `udp dport 123` từ CAM về hub cho camera ghi cứng máy chủ NTP [Đề xuất].
- **Tắt trên từng camera:** Platform Access/Hik-Connect, UPnP, P2P.
- **DNS:** hub trả NXDOMAIN cho các máy chủ Hik-Connect. Hikvision xác nhận các tên `dev.hik-connect.com`, `litedev.hik-connect.com`, `dev.us.hik-connect.com`, `litedev.us.hik-connect.com`; danh sách cổng STUN 6002, 6800, 8555, 9010, 9020 [Nguồn 52]. Tên miền EZVIZ, ys7 chưa kiểm.
- Trùng số: STUN của Hik-Connect có 8555, cùng số với cổng WebRTC của go2rtc. Khi CAM → WAN đã chặn thì không ảnh hưởng, chỉ đừng nhầm khi đọc log.
- Mất Hik-Connect không mất gì, vì xem từ xa đi qua hub.

### 3.7 Truy cập từ xa: WireGuard hay Tailscale khi bị CGNAT

| | WireGuard | Tailscale |
|---|---|---|
| Cần IP công khai | Có. CGNAT chặn kết nối vào | Không. Bắt đầu qua relay DERP rồi nâng lên kết nối thẳng nếu NAT cho phép [Nguồn 53] |
| Cổng mở trên WAN | Một cổng UDP | Không |
| Ghi chú | Giao thức "không nói nhiều"; sau NAT dùng `PersistentKeepalive` 25 s [Nguồn 54] | WAN nằm trong `100.64.0.0/10` thì xem `disable-linux-cgnat-drop-rule`, giữ `rp_filter` [Nguồn 55] |

Cách quyết [Đề xuất]:
1. Xem địa chỉ WAN router nhận được. Nằm trong `100.64.0.0/10` hoặc khác kết quả "what is my IP" là bị CGNAT. Viettel đang nâng cấp CGNAT (trích tìm kiếm) [Nguồn 56]; chưa có nguồn chắc về gói nào có IPv4 công khai.
2. Có IPv4 công khai: WireGuard trên máy là đủ.
3. CGNAT: Tailscale; `tailscaled` là một unit như mọi dịch vụ khác của ảnh.
4. Tailscale chỉ quảng bá một route: IP hub ở OWNER `/32` [Nguồn 57]. Ở ngoài vẫn dùng đúng URL `https://10.10.20.1:8443`, khớp chứng chỉ CA nội bộ chỉ ký cho IP LAN [Đề xuất, chưa thử]. Không quảng bá CAM, IOT; không làm exit node.
5. Bản thương mại: truy cập từ xa theo hướng relay Hub Center của báo cáo thương mại [Nguồn L8]; WireGuard/Tailscale ở đây là cho nhà chủ.

### 3.8 Tác động lên tính năng của hub

| Tính năng | Luồng sau khi chia VLAN | Luật router | Đổi cấu hình hoặc mã |
|---|---|---|---|
| go2rtc WebRTC 8555 tcp+udp | Điện thoại OWNER → hub; từ xa qua VPN | Cho OWNER, VPN; chặn GUEST, IOT, CAM, WAN | Chạy thẳng, go2rtc thấy mọi IP giao diện của máy (WAN, GUEST, CAM…). Đặt `webrtc.candidates: [10.10.20.1:8555]` [Nguồn 58] thay `192.168.1.254:8555` hiện tại [Nguồn L15]; Tailscale quảng bá `/32` này nên từ xa vẫn tới (mục 3.7). Giới hạn `webrtc.listen` (bind theo IP được không: chưa kiểm) và thêm `RestrictNetworkInterfaces=` [Nguồn 1]. Bỏ `stun:8555` khi CGNAT |
| API go2rtc 1984, `voiced` 8090 | Chỉ `hubd`, hikbridge, `voiced` gọi trong máy | Không mở cho vùng nào | Trong Docker hai cổng này không publish. Chạy thẳng thì go2rtc nghe `":1984"` và `voiced` nghe mọi địa chỉ [Nguồn L15, L14]: đổi thành `127.0.0.1` |
| MSE/HLS qua 8080/8443 | OWNER, VPN → hub | Như go2rtc | Không đổi |
| MQTT 1883 | ESP32 (IOT) → hub | Cho IOT, OWNER; chặn GUEST, CAM, WAN | `mqtt_broker` trong firmware = IP hub ở VLAN IoT (câu 10) [Nguồn L6]. mosquitto đang `listener 1883 0.0.0.0` [Nguồn L15], nên chuỗi `input` phải chặn |
| Dò camera `camera.lan_cidr` | `hubd` → CAM cổng 80/8080/2020 | Hub đi ra; CAM chỉ nhận gói trả lời | Đặt `camera.lan_cidr` = `10.10.50.0/24`. `camscan.go` chỉ quét tối đa /24 và **một** dải, nên mọi camera phải ở cùng VLAN CAM [Nguồn L5]. Hub là router nên `hubd` điền sẵn được [Đề xuất] |
| Ghi hình go2rtc, hikbridge | Hub → CAM RTSP 554, ISAPI 80 | Như trên | IP camera mới trong dải CAM, giữ cố định bằng DHCP reservation |
| Snapcast 1704 | snapclient (IOT) → hub TCP | Cho IOT | `--host` của snapclient = IP hub ở VLAN IoT [Nguồn L1]. `hubd` không quảng bá `_snapcast._tcp`, nên không phụ thuộc mDNS |
| Spotify Connect qua avahi | Điện thoại OWNER: mDNS → HTTP hub:8080 `/zc` | Cho OWNER → 5353/udp, 8080 | avahi chỉ OWNER (mục 3.4); có thể phải đổi `broadcast-filter` (mục 3.5). Chặn mDNS của Soloist ra GUEST, CAM, WAN ở chuỗi `output` (mục 3.4) |
| `tuya-bridge` | Hub → IOT:6668; quét QR đọc broadcast của thiết bị bằng socket `AF_PACKET` | Hub đi ra | Giữ dải IoT + reservation thì IP Tuya không đổi. Quét QR đọc broadcast dù tường lửa chặn [Nguồn L13], chỉ thấy thiết bị cùng VLAN IoT |
| ESPHome OTA 3232 | Hub hoặc laptop OWNER → IOT:3232 (và 6053 nếu dùng API) | Cho OWNER → IOT tcp 3232 | Dùng IP tĩnh, vì mDNS không qua VLAN [Nguồn 59] |
| CBX báo cháy | Tủ (Wi-Fi IoT) hỏi DNS `cbx.vn` → hub; gửi UDP tới hub và chờ phản hồi | Cho IOT → 53 và cổng UDP của CBX (chưa biết) | dnsmasq `address=/cbx.vn/<IP hub IoT>` [Nguồn 20]; DNAT udp/53 từ IoT về hub phòng tủ ghi cứng DNS. Tủ phải chạy Wi-Fi, không 4G [Nguồn L3] |
| Telegram | Hub → internet (long polling) | Hub đi ra | Không đổi |
| NAS SMB 445 | `hubd` → NAS (OWNER) | Hub đi ra OWNER | Cập nhật IP NAS mới |

### 3.9 Dịch vụ chạy thẳng trên máy: lọc cổng

Bỏ Docker thì mọi dịch vụ hub nghe thẳng trên máy, như dnsmasq hay chrony. Không còn chính sách FORWARD của Docker chặn định tuyến, không còn cổng publish được DNAT vượt tường lửa; chuỗi `input` của router lọc cổng hub như mọi dịch vụ khác. Đổi lại, cổng nào đang nghe "mọi địa chỉ" sẽ có mặt trên mọi giao diện, kể cả WAN/PPPoE và VLAN khách, nên phải lọc chủ động.

Bốn lớp [Đề xuất, chưa thử]:
1. **nftables, chuỗi `input` theo giao diện vào.** Luật router ở bảng riêng `table inet router`, policy drop. Mở từng cổng theo ma trận mục 3.3, ví dụ `iifname "vlan40" tcp dport { 1883, 1704 } accept`; `ct state established,related accept` [Nguồn 23].
2. **nftables, chuỗi `output`:** bỏ udp 5353 đi ra GUEST, CAM, WAN (mDNS của Soloist, mục 3.4).
3. **Giới hạn theo unit systemd:** `SocketBindAllow=`/`SocketBindDeny=` chọn cổng được bind; `RestrictNetworkInterfaces=` chọn giao diện được dùng (phải ghi cả `lo`); `IPAddressAllow=`/`IPAddressDeny=` chỉ lọc socket `AF_INET`/`AF_INET6` và cần eBPF cgroup [Nguồn 1]. Chi tiết từng dịch vụ ở mục 6.7.
4. **Cổng chỉ dùng trong máy nghe `127.0.0.1`.**

| Dịch vụ | Cổng | Nghe ở [Đề xuất] | Ai được vào |
|---|---|---|---|
| `hubd` | 8080, 8443 tcp | Mọi địa chỉ, lọc ở `input` | OWNER, VPN |
| `hubd` (Snapcast) | 1704 tcp | Mọi địa chỉ, lọc ở `input` | IOT |
| Soloist (con của `hubd`) | ZeroConf: cổng ngẫu nhiên, nghe ngoài loopback; WebSocket `127.0.0.1:0` | Không đổi được cổng [Nguồn L11] | Không ai từ mạng; `hubd` chuyển `/zc` tới qua `127.0.0.1` |
| mosquitto | 1883 tcp | Đang `0.0.0.0` [Nguồn L15]; lọc ở `input` | IOT, OWNER, trong máy |
| go2rtc | 8555 tcp+udp; 1984 tcp | 8555 lọc ở `input`; 1984 → `127.0.0.1` [Nguồn L15] | 8555: OWNER, VPN. 1984: trong máy |
| `voiced` | 8090 tcp | Đang `("", 8090)` → `127.0.0.1` [Nguồn L14] | Chỉ `hubd` |

Kiểm sau mỗi bản cập nhật [Đề xuất]: quét cổng 1883, 1704, 1984, 8080, 8090, 8443, 8555 từ phía WAN và từ VLAN khách.

Các cách sửa Docker trong bản trước (`"ip-forward-no-drop": true` từ Docker Engine 28.0.0, lọc `ct status dnat`, chuỗi `DOCKER-USER`) chỉ còn cần nếu thử định tuyến trên một máy vẫn chạy Docker, vì Docker mặc định đặt FORWARD = DROP [Nguồn 60, 18, 19].

## 4. Kế hoạch tích hợp Aruba theo từng bước

### 4.1 Điều kiện trước: nguồn PoE

| | AP-325 | AP-315 |
|---|---|---|
| Tối đa trên 802.3at | 20 W | 14,4 W |
| Tối đa trên 802.3af | 13,5 W, **giảm chức năng** | 13,6 W |
| Khi chỉ có 802.3af | Tắt cổng E1, tắt USB, 2,4 GHz còn 1x1 | Có IPM: tắt USB trước, "đa số trường hợp" chạy đủ. Không IPM: tắt USB, 2,4 GHz giảm 3 dB (tối đa 15 dBm) |
| Nguồn DC | 12 V, tối đa 18,5 W; jack 2,1/5,5 mm dương giữa; DC được ưu tiên | 12 V, tối đa 12,7 W |
| Cổng mạng | 2 × GbE (E0 nhận PoE, E1) | 1 × GbE |
| Console | RJ-45 | Cáp riêng của hãng |

Nguồn: datasheet 320 Series và 310 Series [Nguồn 61, 62].

- Cổng MiniPC không có PoE. Cần **switch PoE+ (802.3at) quản lý được, có VLAN**, hoặc injector 30 W như AP-POE-ATSR [Nguồn 63].
- Switch 8 cổng PoE+ ngân sách ≥ 120 W đủ cho vài AP trộn 315/325 [Ước tính].
- Switch PoE phải nằm trên mạch backup inverter cùng MiniPC, nếu muốn Wi-Fi còn khi mất điện.

### 4.2 Các bước (chủ nhà hoặc thợ làm sau)

1. **Kiểm kê và đọc nhãn từng AP.**
   - `AP-315`/`AP-325` là bản cần controller; `IAP-315`/`IAP-325` là bản Instant [Nguồn 61, 62].
   - Hậu tố miền tần số: `-RW`, `-US`, `-JP`, `-IL`. Miền này **ghi cứng, không đổi được** (diễn đàn, 2013) [Nguồn 64]. Việt Nam chỉ dùng bản RW. Bản US và RW **không chung cụm được** [Nguồn 65].
   - SKU đuôi `CM` (JW327ACM, JW813ACM) hết hỗ trợ sớm hơn (mục 1).
   - Ghi số serial (cũng là mật khẩu mặc định).
2. **Dựng bàn thử cô lập.** AP cắm vào VLAN 10 với **internet bị chặn**. IAP vừa reset sẽ gọi Activate, và có thể bị chuyển về Aruba Central của chủ cũ (diễn đàn) [Nguồn 66]. Chặn internet ở router là cách rẻ và bền. Tên máy chủ Activate cụ thể và cú pháp `activate-disable` chưa kiểm.
3. **Reset hoặc chuyển đổi.**
   - IAP: giữ nút reset trong lúc cấp điện để về mặc định [Nguồn 61]. Từ Instant 8.5.0.0, đăng nhập mặc định là `admin` / số serial của AP; có người báo phải viết hoa (trích tìm kiếm) [Nguồn 67].
   - AP bản controller: cách HPE công nhận là lệnh `ap convert` trên controller AOS ≥ 8.6; nhân viên HPE nói chỉ dùng cho lab và AP đã chuyển không được hỗ trợ (diễn đàn) [Nguồn 68, 69]. Cách nạp qua APBoot/TFTP không cần controller chỉ có trong bài cộng đồng, các nguồn mâu thuẫn (diễn đàn) [Nguồn 70].
   - **Không ghi lại CCODE** bằng `proginv` để đổi miền tần số: vòng qua khoá pháp quy, rủi ro pháp lý ở Việt Nam [Đề xuất].
   - Danh sách nước của bản RW có "VN" hay không: chưa kiểm.
4. **Chốt firmware.**
   - AP-325 dừng ở 8.10.x; AP-315 lên tới 8.13.x [Nguồn 14, 15]. Instant 8.11 bỏ 320 Series (trích tìm kiếm) [Nguồn 71]. Các model khác nhau chung cụm được nếu cùng phiên bản (diễn đàn) [Nguồn 72], nên **cụm trộn 315 + 325 kẹt ở 8.10.x**.
   - Ghim ở bản 8.10.0.x mới nhất đã vá. HPESBNW05026 (3/2026) sửa ở 8.10.0.22; CVE-2026-23812 cần 8.10.0.23 [Nguồn 73]. Một trang bên thứ ba ghi 8.10.0.23 ngày 2026-08-10, chưa đối chiếu HPE [Nguồn 74]. HPESBNW05049 (5/2026) có ảnh hưởng 8.10, chưa lấy được bản sửa [Nguồn 75]: đọc trước khi chốt.
   - **Không chạy 8.6, 8.7, 8.8, 8.9, 8.11**: đã hết bảo trì, HPE không vá [Nguồn 73, 76].
   - Hạn: AP-325 hết hỗ trợ 2027-07-31, AP-315 2028-12-31 [Nguồn 14, 15]. Cụm trộn còn khoảng 9 tháng hỗ trợ của hãng. Ngày hết hỗ trợ phần cứng không đồng nghĩa với cam kết vá 8.10 tới ngày đó. Chưa tìm được ngày ngừng bảo trì chính thức của 8.10: bảng EoL phần mềm của HPE không hiện dòng nào khi xem ẩn danh [Nguồn 77].
   - Một số AP-315 có APBoot 1.5.5.4 nạp bản mới báo "Image is too big"; nhân viên HPE nói không nên nâng APBoot ngoài hiện trường (diễn đàn) [Nguồn 78]. Tải firmware cũ có thể cần đăng ký hoặc hợp đồng (diễn đàn) [Nguồn 79].
5. **Dựng cụm Instant.**
   - Một AP làm Virtual Controller (VC) và tự phân phối cấu hình cho các AP khác trong mạng [Nguồn 61]. Nếu VC hỏng, AP khác tự nhận vai trò [Nguồn 80]. VC không cần giấy phép; chỉ Central mới cần (nguồn cũ 2012–2019) [Nguồn 80].
   - Cụm kiểm định 128 AP, 2.048 client (diễn đàn trích VRD) [Nguồn 81]; nhà 3 tầng còn xa giới hạn.
   - Đặt: IP VC tĩnh trong VLAN 10, mã nước, mật khẩu admin mới riêng từng nhà, NTP và DNS = hub.
6. **SSID và VLAN.** Mọi SSID dùng chế độ cấp IP "Network assigned" với VLAN tĩnh; **không dùng "Virtual Controller managed"**, vì chế độ đó tạo mạng NAT riêng trên AP và giấu client khỏi hub (trích tìm kiếm) [Nguồn 82].

   | SSID | VLAN | Băng tần | Bảo mật | 802.11r/k/v | Cách ly | `broadcast-filter` |
   |---|---|---|---|---|---|---|
   | Nhà | 20 | 5 GHz ưu tiên, có 2,4 GHz | WPA2 hoặc WPA2/WPA3 | Bật r, k, v | Không | ARP; thử `Unicast-ARP-Only` nếu không thấy loa |
   | IoT | 40 | **Chỉ 2,4 GHz** | **WPA2-PSK**, PMF optional, không chế độ chuyển tiếp WPA3 | **Tắt 802.11r** | Không | ARP; đổi nếu cần mDNS |
   | Khách | 30 | 2,4 + 5 GHz | WPA2-PSK in ở quầy | Tắt r | `deny-inter-user-bridging`, `deny-local-routing` | ARP |

   - Lý do SSID IoT: ESP32 chỉ hỗ trợ 802.11r khi firmware bật và chỉ FT qua không khí [Nguồn 83]; PMF mặc định của ESP-IDF là optional [Nguồn 84]; bật 802.11r trên SSID chuyển tiếp WPA3 hay gây lỗi kết nối mã 43 [Nguồn 85]. Node ESPHome, Tuya đứng yên, FT không lợi gì.
   - Instant 8.10 có hỗ trợ FT với PSK hay chỉ 802.1X: chưa kiểm. Thử trên SSID Nhà.
   - Cách ly khách trên AP không chặn khách tới máy có dây; phần đó do VLAN và tường lửa hub lo (diễn đàn) [Nguồn 86]. Cách ly làm hỏng AirPlay/Chromecast trên SSID đó, chấp nhận được với khách.
   - Theo AGENTS.md: cách ly khách, `per-user-bandwidth-limit`, captive portal là tính năng có sẵn của Instant [Nguồn 87]; dùng của AP, không dựng lại trong `hubd`. Cú pháp giới hạn băng thông trên 8.10 chưa kiểm.
   - Cổng switch tới AP: trunk, native VLAN 10, tag 20/30/40.
7. **Bật REST API trên VC.** Từ CLI của VC: `allow-rest-api`, `end`, `commit apply`; cổng HTTPS 4343 [Nguồn 88]. API tắt mặc định; chỉ chạy trên AP đang làm VC; đăng nhập bằng POST JSON trả về `sid` dùng cho mọi lệnh sau; 8.12 hỗ trợ cả cụm và AP đơn (trích tìm kiếm) [Nguồn 89, 90]. Danh sách endpoint đầy đủ chưa đọc được (403); người làm `hubd` cần tải REST API Guide 8.10 về đọc trước.
8. **Tự động hoá từ `hubd`** (chi tiết mục 7.4). Bước 1–7 là việc tay một lần cho mỗi AP; không có zero-touch khi không dùng Central.
9. **Trước 2027-07-31:** quyết định cho AP-325 nghỉ hoặc tách cụm. Hướng gợi ý: AP-315 lên 8.12/8.13 thành một cụm. Tách hai cụm bằng hai VLAN quản trị khác nhau là cách thường dùng, nhưng chưa kiểm trong tài liệu chính thức.

### 4.3 Mesh, OpenWrt và đồ cũ

- **Mesh:** cả hai dòng có mesh. Instant chỉ dùng radio 5 GHz làm đường trục, chung với client; giới hạn 2 bước nhảy và 8 điểm mesh mỗi portal (diễn đàn) [Nguồn 91]. [Đề xuất]: kéo dây mọi AP về switch PoE; mesh chỉ để dự phòng cho một AP.
- **OpenWrt trên AP-325:** đã có hỗ trợ trong nhánh ipq806x (PR #20738, áp lại 2026-06-16). Phải nạp APBoot đã vá qua cổng console mức RS-232; bootloader vá vẫn chạy được firmware gốc nên quay lại được [Nguồn 92]. Chưa kiểm có trong bản stable nào. **AP-315 không có bản OpenWrt** (chỉ có luồng diễn đàn 2022–2023) [Nguồn 93]. Kết luận [Đề xuất]: không dùng OpenWrt cho AP trong sản phẩm; có thể là việc thử trên bàn cho AP-325 sau 2027-07-31.
- **Đồ cũ, lỗi thường gặp:** mua nhầm bản controller; bản US; AP còn gắn Central của chủ cũ, reset xong vẫn bị kéo về; APBoot cũ trên AP-315. Cách gỡ khoá Central là người bán huỷ gán hoặc HPE hỗ trợ khi có giấy tờ sở hữu (diễn đàn) [Nguồn 66]. Chỉ mua thêm IAP-xxx-RW.
- **Bảo mật:** dịch vụ quản trị của Instant (web, SSH, PAPI UDP 8211, REST 4343) có nhiều CVE nghiêm trọng [Nguồn 76, 73]. Chỉ máy quản trị ở OWNER được vào VLAN 10.

### 4.4 Thiết bị Meraki cũ chạy OpenWrt: MR33, MX65W, Z1

Chủ nhà gửi ảnh và tin rao của ba máy Meraki cũ, người bán cài sẵn OpenWrt [Nguồn L17]. Máy Meraki gốc phải quản lý qua cloud của Meraki, nên khi cài OpenWrt thì không còn phụ thuộc cloud đó.

| | MR33 | MX65W | Z1 |
|---|---|---|---|
| Loại | AP gắn trần | Router 12 cổng, có Wi-Fi | Router nhỏ có Wi-Fi |
| Chip, RAM, flash | Qualcomm IPQ4029 (ARM), 256 MiB, NAND 128 MiB [Nguồn 196] | Broadcom BCM58625 hai nhân Cortex-A9 1,2 GHz, 2 GB, NAND 1 GB [Nguồn 200] | Atheros AR9344 (MIPS) 560 MHz, 128 MiB, flash 128 MiB (trích tìm kiếm) [Nguồn 203] |
| Cổng mạng | 1 cổng có PoE (biểu tượng trên nhãn) [Nguồn L17]; tốc độ chưa đối chiếu datasheet | 2 WAN + 10 LAN GbE; LAN 11, 12 cấp PoE [Nguồn 200]; Meraki ghi 2 cổng PoE+, không ghi tổng công suất PoE; nguồn 90 W [Nguồn 202] | — |
| Wi-Fi | 802.11ac Wave 2, 2×2:2 MU-MIMO, thêm một radio quét an ninh, có BLE (trích tìm kiếm) [Nguồn 198] | 2 chip Broadcom BCM43520, **OpenWrt không hỗ trợ** [Nguồn 200] | 802.11n (trích tìm kiếm) [Nguồn 203] |
| OpenWrt 25.12 | **Có** (`meraki_mr33`, nhánh ipq40xx) [Nguồn 197] | **Có**, dùng ảnh `meraki_mx65` [Nguồn 201] | **Không**. Thêm vào nhánh cũ ar71xx năm 2016 [Nguồn 204]; diễn đàn báo không có trong 21.02 [Nguồn 205]; không có trong `ath79/nand.mk` của 25.12 [Nguồn 206] |
| Cách cài | Mở vỏ, nối serial, nạp U-Boot đã sửa bằng `ubootwrite.py`, rồi TFTP. Wiki cảnh báo: thấy dòng báo đốt fuse trên console là máy hỏng hẳn (trích tìm kiếm) [Nguồn 196] | Không cần serial: giữ reset lúc cấp điện để vào chế độ chẩn đoán, telnet `192.168.1.1`, nạp U-Boot và initramfs từ USB, rồi `sysupgrade` qua SSH [Nguồn 200] | Cần UART (trích tìm kiếm) [Nguồn 203] |
| Dùng được vào đâu | **AP** | **Router riêng** (chỉ có dây) | **Không dùng** |

Hai máy đầu đều không chạy được hub: ARM 32-bit, RAM và flash nhỏ, OpenWrt dùng musl nên `voiced` và Soloist không chạy (mục 2.1).

**MR33 làm AP [Đề xuất]:**
- So với Aruba đang có: MR33 2×2, yếu hơn AP-325 (4×4). Bù lại, firmware OpenWrt còn được vá, còn AP-325 hết hỗ trợ ngày 2027-07-31 (mục 4.2). Không vướng khoá Activate/Central.
- Không có Virtual Controller: `hubd` đẩy cấu hình tới từng AP, qua SSH (`uci set …`, `uci commit`, `wifi reload`) hoặc ubus JSON-RPC `POST /ubus` có ACL [Nguồn 21].
- Bảng SSID ở mục 4.2 bước 6 dịch sang tuỳ chọn OpenWrt 25.12 như sau [Nguồn 199]:
  - SSID Nhà: `ieee80211r '1'`; `mobility_domain` mặc định lấy từ băm tên SSID nên mọi AP cùng SSID tự trùng; `ft_psk_generate_local` mặc định bật với PSK; `ieee80211k '1'` bật luôn neighbor report và beacon report; `bss_transition '1'` cho 802.11v.
  - SSID IoT: để `ieee80211r` mặc định `0`; `ieee80211w '1'` (PMF tuỳ chọn, hợp với ESP32).
  - SSID Khách: bật cách ly client trên AP (tên tuỳ chọn trên 25.12 chưa đối chiếu); chặn tới các VLAN khác vẫn do tường lửa hub (mục 3.3).
- Mỗi SSID gắn vào một VLAN trên cổng trunk duy nhất của AP. Cách khai VLAN trên MR33 với OpenWrt 25.12 chưa kiểm.
- PoE: nhãn có biểu tượng PoE và nguồn DC 12 V 1,5 A [Nguồn L17]; chuẩn 802.3af hay at chưa kiểm từ datasheet.

**MX65W làm router riêng [Đề xuất, chỉ cho nhà chủ]:**
- Đủ cổng cho sơ đồ mục 3.2 mà khỏi cần switch riêng cho vài thiết bị đầu tiên; 2 cổng PoE+ nuôi được AP. Ngân sách PoE thực tế chưa kiểm.
- Wi-Fi của MX65W bỏ không dùng; máy chỉ là router có dây.
- Tốc độ định tuyến NAT trên OpenWrt chưa đo. Meraki ghi 250 Mbit/s tường lửa ở chế độ NAT, nhưng đó là số của firmware Meraki [Nguồn 202]. Gói cáp quang từ 300 Mbit/s trở lên phải đo trước khi dùng.
- Firmware Meraki của dòng này dừng ở MX 18.1 [Nguồn 202]; với OpenWrt điều đó không còn ảnh hưởng.
- Đi cặp với một máy hub riêng (ví dụ mini PC mục 5.8). Đây là mô hình **hai máy**, khác mục tiêu một hộp của sản phẩm, nên chỉ hợp cho nhà chủ.

**Chung cho mọi máy mua lại có OpenWrt cài sẵn:**
- Không giữ firmware người bán cài (có chặn quảng cáo, không rõ phiên bản, không rõ bên trong). Nhận máy xong, nạp lại ảnh chính thức từ downloads.openwrt.org và xoá cấu hình cũ (`sysupgrade -n`).
- Chặn quảng cáo đặt ở dnsmasq của hub (mục 7.2), không cần trên từng AP.
- Mua một máy thử trước: VLAN theo SSID, roaming, ESP32 trên SSID IoT, PoE từ switch; đạt rồi mới mua cả thùng.
- Hàng Wi-Fi cũ nhập về: chuyện hợp quy tần số để chủ nhà xét sau, như các phần pháp lý khác.

## 5. Phần cứng MiniPC gợi ý

### 5.1 CPU

Mọi chip Alder Lake-N/Twin Lake đã xem đều có **1 kênh RAM, tối đa chính thức 16 GB**, AES-NI, VT-x, VT-d, Quick Sync [Nguồn 94, 95].
- **N150 (4 nhân, 6 W, ra quý 1/2025) [Đề xuất]:** đủ cho router, `hubd`, mosquitto, go2rtc ghi hình chỉ chép luồng (không chuyển mã), `voiced`.
- N100: cùng hạng, đời trước.
- i3-N305 / Core 3 N355 (8 nhân, 15 W) [Nguồn 96]: chỉ khi có kế hoạch Frigate/OpenVINO hoặc STT nặng; hộp không quạt sẽ nóng hơn.
- Tải CPU của go2rtc khi ghi 10 luồng 4 Mbit/s trên N150: chưa đo.

### 5.2 Hộp máy

- **Protectli VP2430/VP2430e (N150, 4×i226-V):** tài liệu tốt nhất. 1 khe DDR5, 1 M.2 NVMe, ổ 2,5″ SATA bên trong (**phải bỏ tản nhiệt lớn**), không có chỗ ổ 3,5″, TPM, console nối tiếp, BIOS AMI hoặc coreboot [Nguồn 97]. Nguồn 12 V 5 A, tối đa 45 W, chạy −10…50 °C; VP2430e giá niêm yết 419 USD (chưa rõ cấu hình) [Nguồn 98].
- **CWWK/Topton N100/N150 4×i226-V:** rẻ hơn nhưng tài liệu mỏng. STH đo bản N100: nguồn 12 V. Bình luận dưới bài: đời này bỏ cổng console, IOMMU tắt mặc định, máy treo tới khi tắt C-state (diễn đàn) [Nguồn 99]. Phải kiểm từng listing: nguồn SATA, tuỳ chọn tự bật khi có điện, watchdog.
- **Watchdog phần cứng:** không hãng nào trong nhóm có tài liệu. Đường khả dĩ là driver `iTCO_wdt` của Intel, chưa kiểm cho các bo này. Với ảnh A/B, watchdog quan trọng hơn trước (mục 6.4).

### 5.3 i226-V: bước kiểm khi nhận máy

Hai lớp lỗi khác nhau [Nguồn 100, 101, 102]:
- **ASPM/L1 làm treo hoặc rớt NIC.** Kernel đã tắt L1.2 cho I226 từ **v6.16** (commit `0325143b59c6`, không có trong v6.15). Debian 13 dùng kernel 6.12; có backport hay không chưa kiểm. Tháng 9/2025 vẫn có báo cáo trên Debian 13 (6.12.41): NIC biến mất sau lúc rảnh, Intel trả lời đây là chuyện nền tảng/BIOS. Bài viết 8/2026 trên N150 (6.12.90) chữa bằng `pcie_aspm=off intel_idle.max_cstate=1` hoặc tắt ASPM trong BIOS (blog). OPNsense 26.7.2 cũng tắt PCIe ASPM cho driver igc để ổn định i226 [Nguồn 27].
- **NVM cũ (≤ 2.17) rớt link khi bật EEE,** sửa ở NVM 2.25+ (bảng cộng đồng, không chính thức) [Nguồn 103]. Protectli: máy xuất xưởng thường ở 2.17, đã kiểm bản 2.27+, nhưng file NVM Intel không phát hành công khai và có rủi ro hỏng NIC khi nạp [Nguồn 104].
- i225-V: tránh stepping trước B3 (diễn đàn) [Nguồn 105].

| Bước kiểm khi nhận [Đề xuất] | Cách làm | Đạt khi |
|---|---|---|
| Đúng chip | `lspci`, ảnh bo mạch | 4 cổng đều i226-V |
| Ghi NVM | `ethtool -i <if>` | Ghi lại phiên bản; không nạp nếu chưa thấy rớt link |
| Tắt ASPM | BIOS (ASPM, L1 substates) + `pcie_aspm=off` | `lspci -vv` báo ASPM tắt |
| Tắt EEE | `ethtool --set-eee <if> eee off` | `ethtool --show-eee` báo tắt (các nguồn mâu thuẫn về mặc định) |
| Chạy tải | iperf qua cả 4 cổng nhiều giờ | Không rớt link |
| Rảnh rồi tải | Để rảnh qua đêm rồi chạy tải | Không có `igc: Failed to read reg` trong journal |
| Cảnh báo | Theo dõi journal tìm `Failed to read reg` và link down | Có cảnh báo về dashboard |

Nhiệt và ASPM kéo hai chiều: ASPM bật giảm điện và nhiệt (diễn đàn) [Nguồn 106], nhưng là thứ làm treo i226. Tắt ASPM rồi thêm quạt 92–120 mm thổi qua tản nhiệt [Đề xuất]. Tham số kernel như `pcie_aspm=off` nằm trong UKI của ảnh, nên đổi chúng là một bản cập nhật ảnh [Ước tính].

### 5.4 RAM

| Cấu hình | Dùng cho | Lý do |
|---|---|---|
| **4 GB** | Hub Center thương mại: router + `hubd` + mosquitto + `tuya-bridge`, ít camera, **không bật `voiced`** | Router Debian vài chục MiB; không có dockerd, containerd [Ước tính, chưa đo]. Với OPNsense, VyOS, Proxmox thì 4 GB không đủ (mục 2.2) |
| 8 GB | Tối thiểu cho nhà chủ: `voiced` (615–860 MiB) + 10 camera ghi hình | Trạng thái ổn định khoảng 3–4 GB [Ước tính, chưa đo] |
| **16 GB** | **Khuyên cho nhà chủ** | Một khe RAM, nâng sau là thay thanh. Còn chỗ page cache cho ghi liên tục, Frigate sau này. 16 GB là mức tối đa chính thức của Intel; Protectli đã thử 64 GB [Nguồn 97] |

- Giá DDR5 SO-DIMM 2026 khoảng gấp 6 lần năm trước, thiếu hàng tới 2027 (theo một hãng laptop) [Nguồn 107]. Mua một lần, mua kèm máy.
- Bảo vệ router khi thiếu RAM [Đề xuất]: `router.slice` có `MemoryMin=` cho networkd, pppd, dnsmasq, nftables; `MemoryHigh=`/`MemoryMax=` cho `voiced` (mục 6.7) [Nguồn 1].

### 5.5 Ổ ghi hình (không phải ổ hệ thống)

10 camera × 4 Mbit/s = 432 GB/ngày ≈ 158 TB/năm [Ước tính: 0,5 MB/s mỗi camera]. Ổ WD Purple 1–6 TB và SkyHawk định mức 180 TB/năm; WD Purple 8–18 TB định mức 360 TB/năm [Nguồn 108, 109]. Mức ghi 10 camera đã gần 88% định mức ổ ≤ 6 TB, chưa tính đọc lại.

| Số camera | GB/ngày | 4 TB giữ được | 8 TB giữ được |
|---|---|---|---|
| 4 | 172,8 | 23 ngày | 46 ngày |
| 6 | 259,2 | 15 ngày | 31 ngày |
| 10 | 432 | 9,3 ngày | 18,5 ngày |

[Ước tính: số thập phân, chưa trừ phần định dạng.] **[Đề xuất]: 8 TB 3,5″ dòng giám sát cho 10 camera; 4 TB cho 4–6 camera.** Ổ hệ thống NVMe chỉ chứa hai khe OS và phân vùng dữ liệu (mục 6.2). Gắn ổ video với `nofail` để router vẫn khởi động khi ổ hỏng.

**Chưa có hộp N100-class 4×i226-V nào được xác nhận có nguồn cho ổ 3,5″ bên trong.** Các phương án:

| Phương án | Ổ | Được | Mất / rủi ro |
|---|---|---|---|
| A. Hộp 4 cổng (vd VP2430) + ổ 2,5″ bên trong | 2,5″ | Gọn, một khối | Phải bỏ tản nhiệt lớn [Nguồn 97]; không tìm thấy dòng ổ giám sát 2,5″ nào; chỉ hợp ≤ 4 camera, giữ vài ngày |
| B. Hộp 4 cổng + hộp ổ 3,5″ USB có nguồn riêng | 3,5″ | Hộp máy có tài liệu tốt; dễ thay ổ | UAS reset dưới tải là lỗi kernel đã biết [Nguồn 110]; reset hay xảy ra khi nhiều ổ cùng truy cập (diễn đàn) [Nguồn 111]. Quirk `usb-storage.quirks=VID:PID:u` có người nói chỉ làm lỗi chậm lại. Thêm một cục nguồn |
| C. Bo mini-ITX 4×i226-V có SATA + ổ 3,5″ trong vỏ nhỏ | 3,5″ trên cổng SATA gốc | SATA bên trong, không qua USB | Xem dưới bảng |
| D. CWWK N150-K (2×i226-V, 6 SATA) + switch VLAN | 3,5″ | Bo N150 đang bán, 287,71–306,22 USD [Nguồn 112] | Chỉ 2 cổng: mất cổng cứu hộ và cổng dự phòng; chưa kiểm |

Chi tiết phương án C:
- Bo có tài liệu tốt nhất là **Topton N5105/N6005** (2022): 4×i226-V, 6 SATA (5 cổng qua JMB585), 2 NVMe, 2 khe DDR4, nguồn ATX 24+4 chân, có tự bật khi có điện; giá 195,76–472,18 USD tuỳ cấu hình [Nguồn 113]. Một bài đánh giá Đức nói chip mạng đổi theo phiên bản bo (trích tìm kiếm) [Nguồn 114]. Có nguồn nói chỉ 2 cổng SATA đi từ CPU (trích tìm kiếm) [Nguồn 115]. CPU chậm hơn N100/N150.
- Bản N100/N305 4×i226-V + 6 SATA: trang sản phẩm CWWK **đã chuyển về trang chủ** ngày 2026-10-31; hiện chủ yếu do người bán thứ ba bán [Nguồn 116]. Có listing ghi phải cắm cả 24 + 4 chân (trích tìm kiếm) [Nguồn 117].
- Nguồn: bo dùng ATX 24+4 chân nên một jack 12 V không đủ. Dùng DC-ATX/picoPSU với cục 12 V 8–10 A (ổ 3,5″ lúc quay lên cần ~1,8 A ở 12 V [Nguồn 109]), hoặc nguồn SFX trong vỏ lớn hơn chút [Ước tính].
- Vỏ: ví dụ Chieftec IX-03B-OP, 220×197×63 mm, chứa 1 ổ 3,5″ + 1 ổ 2,5″ với bộ MK-35DV, có tuỳ chọn nguồn DC-DC [Nguồn 118]. Chưa kiểm khe sau có vừa 4 cổng RJ45 chồng không.
- Chỉ mua listing có **ảnh thấy rõ 4 chip i226-V** và ghi rõ đầu vào nguồn, đầu ra nguồn SATA. Cắm ổ ghi hình vào cổng SATA gốc, không qua JMB585. Người mua bo CWWK 2 cổng báo đầu ra 4 chân không đủ nuôi ổ SATA (trích tìm kiếm) [Nguồn 119].

### 5.6 Nguồn và mạch dự phòng

- Hộp N100 4×i226-V đo được ~10,5–12 W lúc rảnh, 22–23 W lúc đỉnh [Nguồn 120]. Cộng ổ 3,5″ và quạt: ~17–32 W ổn định [Ước tính].
- Switch PoE cũng trên mạch backup: mỗi AP-325 tới 20 W [Nguồn 61], cộng camera PoE.
- Tất cả chạy 12 V DC. Nếu thời gian chuyển mạch của Deye quá lâu cho máy, thêm UPS DC 12 V hoặc LiFePO4 mini sau mạch Deye. Thời gian chuyển của Deye chưa tra.

### 5.7 Cài đặt BIOS [Đề xuất]

1. **Tự bật khi có điện lại** ("After Power Failure", "Restore on AC Power Loss" = Power On) [Nguồn 121]. Một số máy giấu mục này; kiểm từng model.
2. **ASPM và L1 substates: Off** (mục 5.3).
3. C-state: để mặc định; nếu treo thì giới hạn.
4. VT-d: không cần khi không chạy VM.
5. Watchdog: bật nếu BIOS có.
6. Ghi lại phiên bản BIOS; chỉ nâng khi có lý do.
7. TPM (PTT) bật; ghi lại BIOS có Setup Mode cho Secure Boot, có giữ BootNext/BootOrder không (danh sách kiểm ở mục 6.10).

### 5.8 Mini PC một cổng LAN (ví dụ MQR6)

> **Chủ nhà bỏ qua MQR6 (2026-11-01):** tin rao ghi "SOAYAN MQR6 AMD Ryzen 5 6600H 8GB/16GB DDR5", giá khoảng 7 triệu ₫, quá cao. Phần dưới giữ lại làm mốc cho các mini PC một cổng khác.

Chủ nhà gửi ảnh một mini PC [Nguồn L17]:
- **Nhãn hộp:** model MQR6, CPU 6600H, RAM 12G, Storage "---", Network WiFi + LAN 1000M, nguồn 19 V 3,42 A.
- **Bo mạch:** ghi `HAHAPPYLIFE-FP7-SE-LP`; hai khe M.2 NVMe (2280 đã có ổ, 2242 còn trống).
- **Mặt sau:** 4 cổng USB-A, 2 HDMI, 1 cổng LAN, jack nguồn DC.

FP7 là đế chip của dòng Ryzen 6000 bản laptop, nên "6600H" nhiều khả năng là AMD Ryzen 5 6600H: 6 nhân 12 luồng, Zen 3+, TDP 45 W, GPU Radeon 660M, ra 1/2022 (nguồn bên thứ ba) [Nguồn 207, 208]. Chưa kiểm trên máy thật.

**Làm hub [Đề xuất]:** dư sức. CPU mạnh hơn N150 nhiều; 12 GB đủ cho `hubd`, `voiced` và 10 camera ghi hình [Ước tính, chưa đo].
- Ảnh OS Debian 13 chạy được trên AMD x86-64. Bước kiểm i226-V ở mục 5.3 không áp dụng; chip mạng của máy này chưa biết, phải xem bằng `lspci`.
- Chip AMD không có Quick Sync của Intel, nên các tính toán Frigate/OpenVINO ở mục 5.1 không áp dụng.
- Điện: cục nguồn 65 W; điện lúc rảnh chưa đo, chắc chắn cao hơn N150 (TDP 6 W).
- Không dùng Wi-Fi của máy để phát sóng (mục 3.1: Wi-Fi do AP lo).
- 12 GB nhiều khả năng là hai thanh lệch nhau hoặc RAM hàn; số khe chưa kiểm.

**Ổ cứng:**
- Khe 2242 cho ổ hệ thống (256–512 GB là đủ, xem mục 6.2), khe 2280 cho ghi hình.
- Thiết kế camera khuyên HDD dòng giám sát vì SSD mòn khi ghi liên tục. Có thể tính tuổi thọ SSD theo TBW in trên datasheet: 10 camera ghi khoảng 158 TB/năm (mục 5.5), nên số năm ≈ TBW ÷ 158. Ví dụ ổ ghi 1.200 TBW dùng được khoảng 7,6 năm; 4 camera (~63 TB/năm) thì gấp 2,5 lần [Ước tính].
- Nếu cần dung lượng lớn: HDD 3,5″ qua USB 3, kèm rủi ro reset UAS ở mục 5.5.

**Làm router: chỉ có một cổng LAN.** Ba cách [Đề xuất]:

| Cách | Làm thế nào | Được | Mất |
|---|---|---|---|
| A. Router trên một cổng (router-on-a-stick) | ONT cắm vào cổng access thuộc VLAN WAN riêng trên switch quản lý được; cổng của MQR6 là trunk mang cả WAN lẫn các VLAN mục 3.1 | Không thêm phần cứng ngoài switch đã cần cho AP | Switch thành điểm sống còn; cấu hình sai là WAN lộ vào LAN. Cổng 1 Gbit/s song công: tải xuống đi chiều nhận từ ONT và chiều gửi tới máy, nên một chiều vẫn gần 1 Gbit/s, nhưng tải lên và tải xuống cùng lúc thì chia nhau [Ước tính] |
| B. Thêm card mạng USB | Dùng 1–2 card USB 3 Ethernet làm WAN/LAN | Có cổng WAN riêng | Card USB chạy 24/7 làm router: độ ổn định chưa kiểm |
| C. Hai máy | MX65 chạy OpenWrt (mục 4.4) hoặc một hộp 4 cổng làm router; MQR6 chỉ làm hub | Router và hub độc lập; hub khởi động lại không ảnh hưởng internet | Hai máy, hai lớp cập nhật; khác mục tiêu một hộp của sản phẩm |

Kết luận: MQR6 hợp làm hub cho nhà chủ theo cách C hoặc A. Với sản phẩm Hub Center, hộp 4 cổng (mục 5.2) vẫn là khuyến nghị.

## 6. Đóng gói thành ảnh OS

Cả mục này là [Đề xuất], chưa dựng thử. Số cỡ phân vùng và công sức là [Ước tính].

### 6.1 Công cụ dựng: mkosi, ghim bản upstream

- **mkosi.** Dựng ảnh Debian dạng đĩa GPT từ định nghĩa systemd-repart; dựng và ký UKI, systemd-boot; ký verity; ghim gói theo `snapshot.debian.org` (`Snapshot=`); `SourceDateEpoch=` và `Seed=` cho ảnh dựng lại được [Nguồn 125]. Từ v26 ký roothash verity tách rời (`--verity defer`), để khoá ký nằm ngoài máy CI [Nguồn 123].
- mkosi đổi nhanh: v25.3 lên v27.1 trong khoảng 18 tháng; Debian 13 đóng gói 25.3, upstream đã 27.1 [Nguồn 123, 124]. Ghim một tag upstream trong container CI; không dùng bản 25.3 của trixie.
- mkosi có sẵn động từ `sysupdate`, không có bước đóng bundle RAUC [Nguồn 125]. Đội tự viết bước đó từ các phân vùng mkosi xuất ra (`SplitArtifacts=partitions`) [Ước tính]. ParticleOS, bản tham chiếu của systemd dựng bằng mkosi, hỗ trợ Debian nhưng còn "đang phát triển" [Nguồn 126]: đọc để học cấu trúc, không dùng làm nền.
- Phương án khác: Isar + isar-cip-core (Siemens/CIP, BitBake) có sẵn SWUpdate, Secure Boot, mã hoá TPM2, khôi phục cài đặt gốc [Nguồn 127], nhưng kéo theo đường học BitBake. debos, ELBE dựng rootfs tốt nhưng không có phần A/B. live-build (VyOS dùng) hợp làm USB cài đặt, không hợp bố cục A/B.

### 6.2 Bố cục đĩa

| Phân vùng | Cỡ [Ước tính] | Nội dung |
|---|---|---|
| ESP | 1 GiB | Bootloader, 2–3 kernel/UKI. Với RAUC backend `efi` có thể dùng phân vùng khởi động VFAT riêng cho mỗi khe; chỉ một phân vùng mang mã loại ESP [Nguồn 137] |
| root A + verity | 3–4 GiB | Hệ thống chỉ đọc (EROFS hoặc squashfs) có dm-verity. Gồm cả venv của `voiced` và mô hình ~250 MB |
| root B + verity | 3–4 GiB | Như A |
| data (`/var`) | Phần còn lại | Tạo bằng systemd-repart ở lần khởi động đầu (`Type=var`); tuỳ chọn LUKS2 khoá bằng TPM2 (`Encrypt=tpm2`), có `FactoryReset=` [Nguồn 131] |
| Ổ video | Ổ riêng | `/srv/hubd-video`, gắn `nofail` và `x-systemd.device-timeout=` ngắn |

- Khe root 3–4 GiB vì ảnh `voiced` trên máy thử đã 2,05 GB. `/var` chứa SQLite và thư mục Soloist của `hubd`, dữ liệu mosquitto (gồm tài khoản node của plugin), trạng thái Tuya, cache `voiced`, cấu hình router, journal, khoá credentials.
- Home Assistant OS làm tương tự: kernel A/B 24 MB mỗi khe; hệ thống A/B 256 MB mỗi khe, dạng EROFS nén chỉ đọc; overlay 96 MB chứa cài đặt máy, bind vào `/etc`; phần còn lại là dữ liệu [Nguồn 139]. Root chỉ đọc có verity buộc mọi trạng thái ghi được vào `/var`.
- Ổ video gắn `nofail` để ổ hỏng không chặn khởi động, định tuyến hay quay lui.
- **Soloist không nằm trong ảnh được.** Spotify cấm phân phối lại bản Soloist, và mỗi bản hết hạn 90 ngày sau ngày dựng [Nguồn 169]. `hubd` đã tự tải Soloist lúc chạy vào thư mục dữ liệu [Nguồn L11]. Thư mục đó nằm trên `/var`, ngoài phần verity bảo vệ; không gắn `/var` kiểu `noexec` ở chỗ đó [Ước tính].

### 6.3 /etc và dữ liệu bền

- `/etc` nằm trong ảnh. Chỉ vài file đổi được trỏ sang `/var/lib/inix/etc` (bind-mount hoặc symlink): hostname, machine-id, khoá SSH của máy, file networkd/nftables/dnsmasq mà `hubd` sinh. Hoặc unit đọc cấu hình từ `/var/lib/inix/...` qua drop-in.
- Cấu hình router (kiểu WAN, tài khoản PPPoE) không bao giờ nằm trong khe root; cập nhật hay quay lui không được làm mất nó.
- Quay lui là chạy mã cũ trên dữ liệu mới. VyOS giữ bản sao cấu hình riêng cho từng ảnh [Nguồn 144]. Với iNIX: cấu hình theo phiên bản (`/var/lib/inix/config/<phiên bản OS>/`), ảnh mới chép và nâng cấu hình ở lần khởi động đầu; lược đồ SQLite của `hubd` giữ tương thích ngược ít nhất một bản.
- Không dùng overlay ghi được đè lên root như VyOS, vì trạng thái sẽ trôi dần vào ảnh [Ước tính].

### 6.4 Cập nhật A/B: RAUC mặc định, sysupdate là phương án gọn

**Mặc định: RAUC.**
- Trưởng thành; bundle ký X.509, khuyên dùng định dạng verity; tải dạng stream qua HTTP; delta thích ứng theo khối, chỉ mục chiếm khoảng 0,8% cỡ ảnh [Nguồn 138]. Debian 13 có 1.13 [Nguồn 134]; HAOS dùng RAUC [Nguồn 8]; khớp H8 [Nguồn L8].
- Trên x86, RAUC chạy với backend `efi` (đặt BootNext/BootOrder; `efi-use-bootnext` mặc định bật) hoặc GRUB. **Không có backend systemd-boot.** Đếm số lần thử (`boot-attempts`) chỉ có cho U-Boot và barebox [Nguồn 136]; ví dụ tích hợp GRUB chỉ cho một lần thử mỗi khe [Nguồn 137]. Hệ quả: ảnh mới được thử một lần; treo sau khi kernel đã chạy thì cần watchdog reset hoặc ngắt điện để về khe cũ. Hành vi trên bo N150 cụ thể, và HAOS bản x86-64 chung dùng GRUB hay `efi`: chưa kiểm.
- RAUC khuyên một unit chạy `rauc status mark-good` sau các dịch vụ khác, cộng `RuntimeWatchdogSec=20`; dùng đường dẫn thiết bị ổn định, không dùng UUID hay nhãn hệ tệp vì trùng giữa hai khe [Nguồn 137].
- RAUC 1.15.2 (3/2026) vá CVE-2026-34155: từ chối bundle dạng plain lớn hơn 2 GiB [Nguồn 135]. Bản 1.13 của trixie đã có bản vá này chưa: chưa kiểm. Dùng bundle verity.

**Phương án gọn hơn: systemd-sysupdate + systemd-boot đếm lần khởi động.**
- Tên tệp mục khởi động mang bộ đếm (`+3` → `+2-1` → … → `+0-3`). Hết lượt thì mục bị đánh "bad" và bản trước khởi động. `systemd-bless-boot` xoá bộ đếm khi đạt `boot-complete.target` [Nguồn 128].
- sysupdate ghi khe A/B và UKI; không tự tạo phân vùng, phần đó do systemd-repart [Nguồn 129, 130]. Có trong trixie: systemd 257.13, sysupdate nằm trong gói `systemd-container` [Nguồn 132, 133].
- Nhưng man page ghi thành phần này "experimental and subject to change" [Nguồn 129]. Xét lại khi bỏ nhãn đó.

**Không chọn:** Mender (trang chuyển ảnh Debian không có x86 UEFI; delta cần bản trả phí, mã đóng) [Nguồn 140, 141]. SWUpdate (trên x86 cần EFI Boot Guard; không có watchdog chạy được thì EFI Boot Guard cố ý không khởi động; không hỗ trợ systemd-boot) [Nguồn 142, 143].

Thêm [Ước tính]:
- Ảnh tải đủ, không delta, khoảng 1–2 GB nén mỗi lần; chấp nhận được với cáp quang. Delta để sau.
- Mỗi bản `hubd` mới là một bản ảnh và một lần khởi động lại. Về sau có thể tách `hubd`, `voiced` thành thành phần cập nhật riêng (systemd-sysext hoặc thành phần sysupdate), như Firewalla tách ứng dụng khỏi OS [Nguồn 193]. Bản đầu gói chung một ảnh.
- Giữ hai ảnh trên máy; giữ bản phát hành trước trên máy chủ cập nhật để cài lại khi cần.

### 6.5 Kiểm sức khoẻ và quay lui

- Kiểm sức khoẻ quyết định giữ hay bỏ ảnh mới **chỉ kiểm cục bộ**: bộ luật nftables đã nạp; link LAN và VLAN lên; dnsmasq trả lời DHCP/DNS trên LAN; `hubd` trả HTTP 200 ở localhost; mosquitto đang nghe.
- **Không đòi WAN hay internet.** Nhà mạng mất mạng đúng lúc vừa cập nhật thì máy không được quay lui vô cớ.
- Với sysupdate: các unit kiểm đặt trước `boot-complete.target` và được target đó `Requires=` [Nguồn 128]. Với RAUC: unit `mark-good` chạy sau các unit kiểm [Nguồn 137].
- Phát hành theo vòng: máy của iNIX → pilot → tất cả. Không tự khởi động lại trong giờ quán. Giữ một USB cài đặt cứu hộ.

### 6.6 Luồng vá bảo mật

Debian không công bố thời hạn vá cố định; đội bảo mật phân loại, sửa, và có thể phát hành ngay tuỳ độ khẩn; bản vá chỉ đi qua security.debian.org; contrib, non-free không được hỗ trợ [Nguồn 147]. Khoảng 2/2026–5/2026 có chừng 170 DSA trong ~15 tuần cho mọi bản đang hỗ trợ; riêng kernel trixie có DSA gần như hằng tuần trong tháng 5/2026 [Nguồn 150]. Vì vậy không thể ra một bản ảnh cho mỗi DSA.

Luồng gợi ý:
1. CI dựng ảnh hằng đêm từ `trixie` + `trixie-security` + `trixie-updates`, ghim theo mốc của `snapshot.debian.org` [Nguồn 125]. Quét bằng `debsecan --suite trixie --only-fixed --status <ảnh>/var/lib/dpkg/status` rồi so với báo cáo của bản đã phát hành [Nguồn 149]. Ảnh phải giữ trạng thái dpkg; mkosi có xoá mặc định không: chưa kiểm. Security Tracker có dữ liệu JSON [Nguồn 148].
2. CVE mới có bản sửa trong gói **lộ ra mạng** (kernel, dnsmasq, openssl, glibc, mosquitto, nftables, ppp, bluez, openssh nếu bật): phát hành ngoài lịch trong khoảng 72 giờ [Ước tính].
3. Còn lại đi theo bản hằng tháng. Vá kernel cần khởi động lại, nên đặt vào khung đêm.

Phần ngoài Debian debsecan không thấy: binary Go (`hubd`, hikbridge, go2rtc), wheel Python, Soloist. Thêm quét lỗ hổng Go và quét file lock của pip mỗi bản (tên công cụ chưa kiểm); theo dõi bản phát hành của go2rtc và phiên bản Soloist.

Khoá ký giữ ngoài máy CI (HSM hoặc smartcard): khoá ký bản cập nhật (CA của RAUC), khoá Secure Boot/MOK, khoá ký verity. CI dựng bản chưa ký; một bước riêng ký. Máy chỉ tin khoá phát hành, cộng một khoá dự phòng để xoay vòng.

### 6.7 Thay cách ly container bằng giới hạn của systemd

Mọi tính chất cách ly mà Compose đang dựa vào đều có tương đương trong systemd 257 của Debian 13; các tuỳ chọn dưới đây có từ v254 trở xuống [Nguồn 152, 1]. AppArmor bật mặc định trên Debian từ bản 10 [Nguồn 154].

Nền chung cho mọi unit hub (drop-in `inix-hardening.conf`): `NoNewPrivileges=yes`, `ProtectSystem=strict`, `ProtectHome=yes`, `PrivateTmp=yes`, `ProtectKernelTunables=yes`, `ProtectKernelModules=yes`, `ProtectControlGroups=yes`, `RestrictNamespaces=yes`, `LockPersonality=yes`, `RestrictRealtime=yes`, `SystemCallArchitectures=native`, `SystemCallFilter=@system-service`, `Slice=hub.slice` [Nguồn 152].

| Dịch vụ | Người chạy | Quyền, thiết bị, thư mục | Mạng | Bộ nhớ, ghi chú |
|---|---|---|---|---|
| `hubd` (+ PulseAudio, Soloist) | User tĩnh `hubd` | `CapabilityBoundingSet=` rỗng; `SupplementaryGroups=audio bluetooth`; `DeviceAllow=char-alsa rw`, `DevicePolicy=closed`; `StateDirectory=hubd`; `ReadWritePaths=/srv/hubd-video`; `AppArmorProfile=inix-hubd` | `RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6 AF_NETLINK AF_BLUETOOTH`. Không dùng `SocketBindAllow=`: Soloist nghe cổng ngẫu nhiên [Nguồn L11]; lọc bằng nftables | `Restart=always`, `RestartSec=2s`. Chưa bật `MemoryDenyWriteExecute=` tới khi thử Soloist. `MemoryHigh=`/`MemoryMax=` theo số đo |
| `voiced` | `DynamicUser=yes` | `StateDirectory=voiced`, `CacheDirectory=voiced`; `NUMBA_CACHE_DIR=/var/cache/voiced/numba` | Nghe `127.0.0.1:8090`; `RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6`. Không đặt `IPAddressDeny=any`: `voiced` gọi thẳng địa chỉ AI do người dùng nhập [Nguồn L14] | **Không `MemoryDenyWriteExecute=`**, vì numba sinh mã lúc chạy [Nguồn 152]. `MemoryHigh=900M`, `MemoryMax=1200M` [Ước tính từ 615–860 MiB]; `ManagedOOMMemoryPressure=kill`; `OOMScoreAdjust=500` |
| `tuya-bridge` | User tĩnh `tuya`, chung nhóm với `hubd` cho thư mục cấu hình sinh | `AmbientCapabilities=CAP_NET_RAW`, `CapabilityBoundingSet=CAP_NET_RAW`. Thay `setcap` trên `python3` dùng chung, vốn cấp raw socket cho mọi tiến trình Python [Nguồn L13] | Phải có `AF_PACKET` vì quét QR mở socket `AF_PACKET` [Nguồn L13]; `IPAddressAllow=` không lọc loại socket này [Nguồn 1]. Quét QR gọi cloud Tuya [Nguồn L13], nên không khoá giao diện chỉ còn IoT | Local key Tuya ở file quyền 600 trên `/var` (mục 6.8) |
| go2rtc | `DynamicUser=yes` | `ReadWritePaths=/srv/hubd-video` chỉ khi go2rtc tự ghi ở đó | `SocketBindAllow=tcp:8555 udp:8555 tcp:1984`, `SocketBindDeny=any`; `RestrictNetworkInterfaces=lo <OWNER> <CAM> tailscale0`; API `127.0.0.1:1984` | — |
| hikbridge | `DynamicUser=yes` | — | `IPAddressAllow=localhost <dải CAM>`, `IPAddressDeny=any` | — |
| mosquitto | Unit của gói Debian + drop-in | `ProtectSystem=strict`, `StateDirectory=mosquitto` | `SocketBindAllow=tcp:1883`; `RestrictNetworkInterfaces=lo <OWNER> <IOT>` | Gói Debian có plugin dynamic security không: chưa kiểm |
| Router (networkd, pppd, dnsmasq, nftables, chrony) | Unit của gói | — | — | `Slice=router.slice`, `MemoryMin=` [Nguồn 1] |
| Dịch vụ phụ cấu hình router (về sau) | root | Unit hub duy nhất có `CAP_NET_ADMIN` | Unix socket chỉ user `hubd` nối được | Tập lệnh đóng (mục 7.3) |

Ghi chú:
- PulseAudio và Soloist là tiến trình con, cùng cgroup và namespace với `hubd`, nên chịu chung mọi giới hạn trên [Ước tính].
- `hubd` hiện chạy root trong container và dựa vào AppArmor `inix-hubd` để chỉ cho D-Bus tới bus và bluez, chặn systemd1, login1 [Nguồn L12]. Chuyển sang user `hubd` không root thì quyền D-Bus tới bluez phải cấp qua chính sách D-Bus; chưa kiểm nhóm `bluetooth` có đủ không.
- Soloist dưới `SystemCallFilter=@system-service`, `PrivateDevices=`, `MemoryDenyWriteExecute=`: chỉ biết khi chạy thử.
- CI chặn bằng `systemd-analyze security --offline=yes --image=<ảnh>`. Công cụ chỉ chấm các tuỳ chọn sandbox của chính systemd, không xét D-Bus [Nguồn 151]; thang của `--threshold=` phải kiểm bằng cách chạy thử. AppArmor chạy chế độ complain một vòng pilot, rồi enforce [Nguồn 154].

### 6.8 Bí mật: credentials thay `.env`

- **Bí mật cài một lần** (mật khẩu MQTT từng dịch vụ, token trợ lý, token camera): mã hoá bằng `systemd-creds encrypt --with-key=host+tpm2 --name=<id>`, lưu ở `/etc/credstore.encrypted` trỏ sang `/var/lib/inix/credstore.encrypted`. Unit nạp bằng `LoadCredentialEncrypted=` và đọc `$CREDENTIALS_DIRECTORY/<id>` [Nguồn 152, 153].
- Thư mục credentials chỉ đọc, chỉ user của unit và root đọc được, nằm trên bộ nhớ không swap khi có thể [Nguồn 152]. Mã hoá AES256-GCM; khoá máy `/var/lib/systemd/credential.secret` chỉ root đọc [Nguồn 153]. Không có TPM thì dùng `--with-key=host`; khi đó chỉ chống được trộm đĩa nếu `/var` được mã hoá [Ước tính].
- **Bí mật đổi lúc chạy là dữ liệu, không phải credentials.** Local key Tuya được ghi lại sau mỗi lần quét QR [Nguồn L13]; tài khoản node nằm trong file của plugin mosquitto. Giữ ở file quyền 600 trên `/var` mã hoá. Unit không tự ghi được credentials của mình, nên đổi mật khẩu từ dashboard cần một đường có quyền nhỏ [Ước tính].
- Gắn TPM với chính sách PCR có ký (`--tpm2-public-key=`, mặc định PCR 11) thay vì PCR cố định, để cập nhật ảnh không làm mất khoá [Nguồn 153]. Khi bật cả TPM2 và Secure Boot, credentials khoá rỗng bị từ chối [Nguồn 153].
- **Bẫy khi quay lui.** Từ systemd 262, credentials gắn với SRK của TPM2; man page ghi rõ chúng không tương thích với các bản systemd cũ hơn [Nguồn 153]. Debian 13 dùng 257 [Nguồn 132]. Nếu một ảnh sau lên ≥ 262 và mã hoá lại credentials, quay lui về ảnh 257 sẽ không giải mã được. Quy tắc: không mã hoá lại khi nâng cấp; hoặc giữ một bản để chuyển đổi trong `/var` đã mã hoá LUKS.

### 6.9 Python: venv từ wheelhouse, thử lại trên 3.13

- Dùng Python 3.13 của Debian 13 [Nguồn 155], không dựng CPython riêng. Các wheel nhị phân cần đều có bản cp313 x86-64 manylinux 2_17/2_27/2_28, đòi glibc cũ hơn 2.41 nên tương thích [Nguồn 157, 159, 160, 161, 156]. vieneu là wheel thuần Python, cần Python ≥ 3.10 [Nguồn 162].
- **Pin hiện tại là Python 3.12** (`FROM python:3.12-slim`) [Nguồn L14, L13]. Phải khoá lại và chạy thử `voiced`, `tuya-bridge` trên 3.13 trước khi dựng ảnh. Chưa thử.
- Công thức:
  1. CI khoá `requirements.lock` có băm cho mọi gói, kể cả gói kéo theo. Bật chế độ băm thì pip đòi băm cho mọi gói [Nguồn 166].
  2. `pip download --only-binary :all: --require-hashes` vào một wheelhouse; lưu wheelhouse làm đầu vào có phiên bản của bản dựng.
  3. Trong mkosi: `python3 -m venv /opt/inix/voiced`, rồi `pip install --no-index --find-links <wheelhouse> --require-hashes --only-binary :all: -r requirements.lock`. Chạy `compileall`, vì root chỉ đọc không ghi được `__pycache__`. Bỏ pip khỏi venv. venv trỏ tới `/usr/bin/python3.13` trong cùng ảnh nên Python và venv luôn đổi cùng lúc; lên Debian 14 thì khoá lại [Ước tính].
  4. Mô hình đặt ở `/usr/share/inix/voiced/models`, trong vùng verity, nên bị sửa là phát hiện được.
  5. Lúc chạy: `PYTHONDONTWRITEBYTECODE=1`, `HF_HUB_OFFLINE=1` (Dockerfile đang đặt) [Nguồn L14], `NUMBA_CACHE_DIR` trên `/var/cache/voiced`.
- **paho-mqtt 1.6.1 chỉ có sdist** [Nguồn 165], nên `--only-binary :all:` sẽ từ chối. Dựng wheel một lần trong CI rồi đưa vào wheelhouse có băm. tinytuya 1.17.4 và tuya-device-sharing-sdk 0.2.15 là wheel thuần Python [Nguồn 194, 195]; qrcode chưa kiểm.
- **Gói nặng do `vieneu` khai báo.** vieneu 3.8.3 bắt buộc `gradio>=5.49.1` và `librosa>=0.11.0` [Nguồn 162]. librosa kéo numba, scipy, scikit-learn [Nguồn 163]; gradio kéo khoảng 28 gói (fastapi, uvicorn, pandas, pillow…) [Nguồn 164]. `voiced.py` chỉ nhập thẳng `vieneu`, `sherpa_onnx`, `numpy`, `paho.mqtt` [Nguồn L14]. Chuỗi nạp của chính `vieneu` có dùng librosa, gradio không: chưa kiểm; cách kiểm là `python -X importtime` trong môi trường thử. Nếu không dùng, cài `vieneu` với `--no-deps` cộng đúng gói cần: ảnh nhỏ hơn, ít CVE phải theo dõi. Bỏ được numba thì có thể thử thêm `MemoryDenyWriteExecute=` cho `voiced` [Ước tính, chưa kiểm].
- Cỡ venv + mô hình khoảng 1–1,5 GB [Ước tính]; đo bằng `du` ở bản dựng đầu.

### 6.10 Secure Boot và TPM: bản đầu thực dụng

- **v1, pilot:** Secure Boot tắt hoặc để mặc định. Bảo vệ bằng root dm-verity, bản cập nhật có ký, và `/var` LUKS2 khoá bằng TPM2 theo chính sách PCR 11 có ký, cộng khoá khôi phục riêng từng máy (in trên nhãn hoặc lưu ở hệ thống hỗ trợ của iNIX) [Nguồn 168]. Khởi động bằng UKI thì systemd-stub đo UKI vào PCR 11 dù Secure Boot bật hay tắt, nên hệ điều hành lạ khởi động từ USB không mở được `/var` [Ước tính]. Người có quyền vào BIOS vẫn tắt được bảo vệ; chấp nhận được với router gia đình.
- TPM thường là PTT (TPM firmware của Intel). Nâng BIOS có thể reset PTT và mất khoá, nên khoá khôi phục là bắt buộc [Ước tính]. systemd không thêm được khoá khôi phục vào phân vùng chỉ enroll bằng token, nên phải enroll khoá khôi phục ngay lúc tạo [Nguồn 126]. Không gắn PCR 0/2, vì nâng firmware làm chúng đổi [Nguồn 168].
- **v2, sau khi kiểm một bo cụ thể:** shim (Microsoft ký) → systemd-boot do Debian ký (từ trixie dùng được với shim) → UKI do iNIX ký, khoá iNIX enroll làm MOK. Mỗi thay đổi MOK phải xác nhận ở console lúc khởi động, tức là một bước ở xưởng. Dùng khoá MOK 2048 bit; một số máy 2024+ chỉ có "Windows UEFI CA 2023" trong db [Nguồn 167]. Hoặc nạp PK/KEK/db riêng của iNIX nếu BIOS có Setup Mode; chưa có tài liệu cho CWWK/Topton.
- Chuỗi Secure Boot khi RAUC dùng backend `efi` (không qua systemd-boot): chưa kiểm. Thêm một lý do để Secure Boot sang v2.
- **Kiểm từng bo trước khi mua số lượng:** (a) BIOS có Setup Mode hay quản lý khoá; (b) PTT bật và thấy được (`systemd-analyze has-tpm2`); (c) BIOS tôn trọng BootNext/BootOrder và giữ mục khởi động; (d) có watchdog TCO của Intel (`/dev/watchdog0`, `iTCO_wdt`) cho `RuntimeWatchdogSec=`; (e) nâng BIOS không xoá khoá; (f) tự bật khi có điện lại (mục 5.7). Protectli VP2430 có TPM và bản coreboot [Nguồn 97], là nền dự phòng có tài liệu.
- **Rủi ro giấy phép (chưa kiểm pháp lý):** máy chỉ khởi động ảnh do iNIX ký có thể kéo theo nghĩa vụ "Installation Information" của GPLv3 với hàng tiêu dùng, vì Debian có phần mềm GPLv3. Cho chủ máy cách tắt Secure Boot hoặc nạp khoá riêng có thể giảm rủi ro này [Ước tính].

### 6.11 Công sức ước tính

| Việc | Tuần-người [Ước tính] |
|---|---|
| Chuyển Compose sang unit systemd, hardening, credentials, sửa AppArmor | 2–4 |
| Đường venv/wheelhouse, thử lại trên Python 3.13 | 1–2 |
| Ảnh mkosi: bố cục repart, verity, UKI, tạo `/var` lần đầu, gắn HDD | 3–5 |
| Đường cập nhật: bundle RAUC hoặc sysupdate, ký, máy chủ cập nhật HTTPS tĩnh, kiểm sức khoẻ, thử quay lui và mất điện | 4–8 |
| Ảnh cài đặt và quy trình xưởng: enroll TPM, khoá khôi phục, MOK | 2–4 |
| Kiểm Secure Boot/TPM trên bo đã chọn | 2–4 |
| CI dựng lại bảo mật; quét debsecan, Go, pip; quy trình phát hành | 1–2 |
| **Tổng** | **15–29 (~3,5–7 tháng-người)** |

- Mốc: khoảng 3–5 tháng-người tới ảnh dùng cho pilot (unit gốc, ảnh A/B, quay lui, bản phát hành ký, CI dựng lại bảo mật); khoảng 6–9 tháng-người tới bản bán được (thêm Secure Boot/TPM trên bo đã kiểm, ảnh cài, quy trình xưởng, ma trận thử mất điện và quay lui, máy chủ cập nhật). Bảng và mốc không khớp nhau hoàn toàn; coi là cỡ độ lớn, thay bằng số thật sau giai đoạn 0–1.
- Chưa gồm tính năng router (sinh cấu hình networkd, nftables, dnsmasq) và giao diện.
- Vận hành sau đó: vá bảo mật khoảng 0,5–1 ngày/tuần.
- Không tìm được số liệu công bố về công sức một đội nhỏ dựng OS ảnh từ Debian.

Giai đoạn:
- **Giai đoạn 0:** unit gốc trên Debian 13 thường (cài bằng apt), chứng minh dịch vụ chạy không cần Docker. Đây cũng là chỗ thử Python 3.13, Soloist dưới hardening, mDNS của Soloist.
- **Giai đoạn 1:** ảnh mkosi + A/B tay trên máy của iNIX.
- **Giai đoạn 2:** bản phát hành ký, tự quay lui, CI dựng lại bảo mật; rồi pilot.
- **Giai đoạn 3:** Secure Boot/TPM trên bo đã kiểm, quy trình xưởng; rồi bán.

### 6.12 Việc phải đổi trong `hubd` khi bỏ Docker (chỉ liệt kê, chưa làm)

1. **Tự khởi động lại.** `restartHub` và việc nạp lại khi cấu hình đổi đều thoát bằng `os.Exit(0)` để Docker chạy lại [Nguồn L11]. Unit cần `Restart=always`; `Restart=on-failure` không chạy lại khi mã thoát là 0.
2. **Thông báo lỗi nhắc Docker.** `nodes.go` bảo người dùng chạy `docker compose up -d`; `hubout.go` báo "container hubd chưa được gắn D-Bus" và chỉ tới `docker-compose.yml` [Nguồn L11]. Chú thích trong `main.go`, `devoverride.go`, `camera.go` cũng nói về Docker.
3. **Tên máy trong mạng Docker.** `config.yaml` dùng `tcp://mosquitto:1883`; `camera.go` mặc định `http://go2rtc:1984`; Compose đặt `HUBD_VOICED_URL=http://voiced:8090` và `HUBD_URL=http://hubd:8080`; hikbridge và `voiced` mặc định `MQTT_HOST=mosquitto` [Nguồn L11, L2, L14, L15]. Đổi thành `127.0.0.1`, đặt qua biến môi trường trong unit.
4. **Cổng nội bộ đang nghe mọi địa chỉ.** go2rtc `api.listen: ":1984"`; `voiced` `ThreadingHTTPServer(("", 8090))`; mosquitto `listener 1883 0.0.0.0` [Nguồn L15, L14]. Xem mục 3.9.
5. **Volume thành thư mục trên `/var`.** `/db` (`hubd.db`, `soloist/`), `/gen`, `/data/config.yaml`, `/tls`, `/mosquitto/data`, `/cache`, `/data` của `voiced`, `/tuya`, `/state` [Nguồn L2]. Phần lớn đã là biến môi trường (`HUBD_DB`, `HUBD_GEN_DIR`, `HUBD_CONFIG`, `HUBD_SOLOIST_DIR`, `TUYA_DIR`, `TUYA_STATE`, `TUYA_GEN`) [Nguồn L2, L11].
6. **`.env` thành credentials** (mục 6.8). `scripts/init-secrets.sh` đổi thành bước sinh credentials lần đầu.
7. **AppArmor, D-Bus, `/dev/snd`.** Hồ sơ `inix-hubd` hiện là docker-default cộng D-Bus tới bluez, có luật tín hiệu cho runc/crun [Nguồn L12]; đổi thành hồ sơ gắn theo binary `hubd` trên máy. Socket D-Bus và `/dev/snd` nay là của máy, không còn bind-mount [Nguồn L2]; quyền đi qua nhóm `audio`, `bluetooth` và chính sách D-Bus (mục 6.7).
8. **tini và `soloist-key.so`.** Dockerfile dùng tini làm PID 1 để dọn crashpad-handler của Soloist, và dựng `soloist-key.so` vào `/usr/local/lib` [Nguồn L10, L11]. Dưới systemd, PID 1 nhận tiến trình mồ côi nên bỏ được tini [Ước tính, chưa thử]; `soloist-key.so` dựng trong CI và nằm trong ảnh.
9. **`tuya-bridge`.** Bỏ `setcap` trên `python3`; dùng `AmbientCapabilities=CAP_NET_RAW` (mục 6.7) [Nguồn L13].
10. **mosquitto.** `start.sh` dùng đường dẫn `/mosquitto/...` và `/tmp` của container [Nguồn L15]; chuyển thành bước `ExecStartPre=` với đường dẫn trên `/var/lib/mosquitto`.
11. **Nhạc từ USB.** Compose gắn `/media` để USB cắm sau vẫn hiện [Nguồn L2]; máy thử do hệ điều hành tự gắn USB. Ảnh OS cần thêm cách tự gắn USB: chưa thiết kế.
12. **Còn lại:** ứng viên WebRTC `192.168.1.254:8555` đổi thành IP OWNER (mục 3.8) [Nguồn L15]; Python 3.12 trong Dockerfile thành venv 3.13 (mục 6.9); cập nhật bằng `git pull` + `docker compose up -d --build` [Nguồn L16] thành bản ảnh RAUC (mục 6.4).

## 7. Đường cấu hình từ hubd

Cả mục này là [Đề xuất], chưa dựng thử.

### 7.1 Nguyên tắc

- Cấu hình router **không phụ thuộc `hubd` đang chạy**. `hubd` ghi trạng thái mong muốn; các unit router áp dụng; cấu hình áp dụng gần nhất giữ nguyên khi `hubd` chết.
- `hubd` là một systemd service chạy bằng user `hubd`, không phải container. Không giao `CAP_NET_ADMIN` cho `hubd`; `hubd` không cần root.

### 7.2 DHCP tĩnh và tên DNS: ghi file

- dnsmasq chạy với `--dhcp-hostsdir=<thư mục A>` và `--hostsdir=<thư mục B>`, đặt dưới `/var/lib/inix/`. User `hubd` được ghi hai thư mục này (`ReadWritePaths=`). Mỗi thiết bị một file.
- `--dhcp-hostsdir`: file mới hoặc sửa được đọc tự động, không cần SIGHUP. Bản ghi bị xoá hoặc bị thay **còn tới khi SIGHUP** [Nguồn 20].
- `--hostsdir`: thêm, sửa, xoá đều tự xử lý [Nguồn 20].
- Để xoá hoặc đổi DHCP tĩnh mà `hubd` không cần gửi tín hiệu: một unit `.path` của systemd theo dõi thư mục A, kích một service chạy `systemctl kill -s HUP dnsmasq.service` [Đề xuất, chưa thử].
- Danh sách thiết bị: `hubd` được quyền đọc file lease của dnsmasq.
- CBX: dòng `address=/cbx.vn/<IP hub IoT>` cố định trong cấu hình dnsmasq của ảnh [Nguồn 20, L3].
- Camera: reservation cho camera nằm trong dải CAM, nên `hubd` điền sẵn `camera.lan_cidr` [Nguồn L5].

### 7.3 VLAN và tường lửa: cố định theo ảnh

- File `.netdev`/`.network` của systemd-networkd (VLAN, IP hub, masquerade) [Nguồn 36] và bảng `inet router` của nftables nằm trong ảnh, theo bảng VLAN mục 3.1. Giá trị riêng từng nhà (kiểu WAN, tài khoản PPPoE) nằm trên `/var` (mục 6.3). Đổi bộ luật là qua bản cập nhật ảnh.
- Chỗ cần thay đổi lúc chạy dùng **tập tên (named set)** của nftables, ví dụ `iot_cloud_allowed`: phần tử thêm, bớt bất cứ lúc nào [Nguồn 23].
- **Về sau, khi cần thì mới làm:** một dịch vụ nhỏ trên máy (unit hub duy nhất có `CAP_NET_ADMIN`) nhận một tập thao tác đóng qua Unix socket mà chỉ user `hubd` nối được: thêm/bớt thiết bị trong tập có sẵn, mở/đóng nhóm cổng định sẵn. Dịch vụ kiểm hợp lệ, áp dụng có hẹn giờ, và tự quay lại nếu `hubd` không xác nhận còn kết nối, giống commit-confirm của VyOS [Nguồn 24] + [Đề xuất]. Dịch vụ này không nhận luật nftables tuỳ ý.

### 7.4 Aruba: gọi thẳng từ `hubd`

- `hubd` gọi REST API của VC: `https://<IP VC>:4343`, đăng nhập lấy `sid`, thao tác, đăng xuất [Nguồn 89]. Dùng `net/http` của thư viện chuẩn Go. Chứng chỉ của AP tự ký: ghim chứng chỉ, không tắt kiểm tra.
- Dự phòng cho phần REST thiếu: SSH CLI (`wlan ssid-profile …`, `commit apply`) [Nguồn 87]. Gói `golang.org/x/crypto/ssh` thuộc module đã có trong `go.mod` (đang là phụ thuộc gián tiếp) [Nguồn L9].
- Việc nên tự động hoá [Đề xuất]: đọc danh sách AP và client cho dashboard; đổi mật khẩu SSID khách theo lịch; bật/tắt SSID. Không tự động hoá bước dựng ban đầu (mục 4.2 bước 1–7).
- Thư viện tham khảo: `aioarubainstant` (6/2026, chỉ giám sát) [Nguồn 88], `instantpy` (8.6, cấu hình đang làm dở) [Nguồn 122]. Không cần dùng; đọc để biết hình dạng API.
- Gọi VC chỉ từ IP hub ở VLAN 10; tài khoản dùng cho `hubd` lưu trong kho cài đặt như các bí mật khác.

### 7.5 Cập nhật từ xa

- Hiện nay: Docker Compose trên máy thử, cập nhật bằng `git pull` rồi `docker compose up -d --build` [Nguồn L16]. Đây chỉ là môi trường thử.
- Pilot và sản phẩm: ảnh OS A/B bằng RAUC (mục 6.4); dữ liệu router và `hubd` ở `/var` [Nguồn 8]. Lên lịch ngoài giờ mở quán; phát hành theo vòng (mục 6.5).

## 8. Rủi ro

| Rủi ro | Mức | Cách giảm |
|---|---|---|
| Cập nhật hoặc reboot hub làm cả nhà và quán mất mạng | Cao | A/B tự quay lui; kiểm sức khoẻ chỉ cục bộ; lịch ngoài giờ quán; phát hành theo vòng; giữ router cũ làm dự phòng |
| Quay lui chạy mã cũ trên `/var` đã nâng (SQLite, cấu hình router) | Cao | Cấu hình theo phiên bản OS; lược đồ tương thích ngược một bản (mục 6.3) |
| Cổng nội bộ (1984, 8090) hoặc 1883 lộ ra WAN, VLAN khách khi chạy thẳng | Cao | Bind `127.0.0.1`; chuỗi `input` policy drop; `SocketBindAllow=`; quét cổng sau mỗi bản (mục 3.9) |
| i226-V treo hoặc rớt link, mất cả internet lẫn ghi hình | Cao | Bước kiểm khi nhận (mục 5.3); ASPM, EEE tắt; tự bật khi có điện; watchdog nếu có |
| Đội nhỏ gánh cả OS, router và hub | Cao | Đi theo giai đoạn 0–3; sổ tay cập nhật và quay lui; USB cài đặt cứu hộ (mục 6.11) |
| RAUC trên x86: không có backend systemd-boot, không đếm lần thử; treo sau kernel cần watchdog | Trung bình | Backend `efi` với BootNext; kiểm watchdog TCO và BootNext trên bo (mục 6.10). sysupdate là phương án gọn nhưng còn "experimental" [Nguồn 129] |
| `voiced`, `tuya-bridge` chưa thử trên Python 3.13; ảnh phình vì gradio, librosa do `vieneu` khai báo | Trung bình | Thử ở giai đoạn 0; khoá lại wheel; kiểm chuỗi nạp, cài `--no-deps` nếu được (mục 6.9) |
| Soloist dưới hardening chưa thử; mDNS của Soloist lộ ra VLAN khách | Trung bình | Thử ở giai đoạn 0; chặn udp 5353 ra GUEST, CAM, WAN ở chuỗi `output` (mục 3.4) |
| Secure Boot, PTT, BootNext, watchdog khác nhau trên bo whitebox | Trung bình | Kiểm một SKU và chỉ mua SKU đó, hoặc dùng Protectli có tài liệu (mục 6.10) |
| Credentials không giải mã được sau khi quay lui qua systemd 262 | Trung bình | Không mã hoá lại khi nâng; giữ bản chuyển đổi trong LUKS (mục 6.8) |
| Công cụ đổi nhanh (mkosi, sysupdate) | Trung bình | Ghim mkosi trong container CI; ghim systemd theo bản trixie |
| Bộ luật nftables sai, tự khoá mình ra ngoài | Trung bình | Cổng cứu hộ số 3; hẹn giờ tự quay lại khi đổi luật |
| Thiếu RAM, OOM giết dịch vụ router | Trung bình | `router.slice` `MemoryMin=`; `MemoryMax=` cho `voiced`; 16 GB cho nhà chủ |
| AP-325 hết hỗ trợ 2027-07-31; 8.10 không có ngày ngừng vá công bố | Trung bình | Ghim bản vá mới nhất; cô lập VLAN 10; kế hoạch cho AP-325 nghỉ |
| AP cũ sai loại (controller, US) hoặc còn khoá Central | Trung bình | Kiểm kê trước; chặn internet VLAN 10; chỉ mua IAP-RW |
| Lỗ hổng dịch vụ quản trị Instant | Trung bình | Chỉ OWNER quản trị vào được VLAN 10 |
| Dải IoT `192.168.1.0/24` trùng LAN của ONT | Trung bình | ONT bridge + PPPoE, hoặc đổi dải ONT |
| ESP32 không vào được SSID có FT hoặc WPA3 chuyển tiếp | Trung bình | SSID IoT riêng: WPA2-PSK, tắt 802.11r |
| HDD qua USB bị reset; mức ghi gần định mức ổ | Trung bình | SATA bên trong hoặc bridge đã thử; ổ 8 TB 360 TB/năm; `nofail`; cảnh báo |
| Hộp không quạt quá nóng trong quán | Trung bình | Quạt 92–120 mm, chỗ thoáng |
| iNIX tự viết giao diện router, không có hỗ trợ của hãng | Trung bình | Giữ tập tính năng tối thiểu: WAN, SSID/VLAN, danh sách thiết bị, cách ly khách, truy cập từ xa, trạng thái cập nhật |
| PPPoE với networkd không có sẵn; route mặc định sai sau khi `ppp0` lên (diễn đàn, cũ) | Thấp | Thử trên máy thật trước ngày chuyển |
| CGNAT chặn WireGuard | Thấp | Tailscale |
| mDNS không tới điện thoại vì `broadcast-filter` | Thấp | `Unicast-ARP-Only` trên SSID Nhà, IoT |
| Máy Meraki mua lại chạy firmware OpenWrt do người bán tự làm, không rõ phiên bản và nội dung | Cao | Nạp lại ảnh chính thức, `sysupgrade -n` (mục 4.4) |
| Cài OpenWrt lên MR33 qua serial làm hỏng máy | Trung bình | Để người bán làm bước mở khoá; thử một máy trước (mục 4.4) |
| MX65 định tuyến NAT không đủ nhanh cho gói cáp quang | Trung bình | Đo trước khi dùng; dùng hộp 4 cổng nếu không đạt (mục 4.4) |
| Router trên một cổng: switch cấu hình sai làm WAN lộ vào LAN | Trung bình | Cổng WAN là access riêng; khoá trang quản trị switch; kiểm sau mỗi lần đổi (mục 5.8) |

## 9. Câu hỏi chủ nhà cần chốt

1. **Nhà mạng nào? ONT có chạy bridge được không? PPPoE hay DHCP? IPv4 công khai hay CGNAT?** Mặc định: ONT bridge, PPPoE trên MiniPC; truy cập từ xa bằng Tailscale nếu CGNAT.
2. **Nền OS: chốt ảnh Debian 13?** Mặc định: có. Buildroot 2025.02 LTS nếu muốn ảnh nhỏ và chịu tự viết khoảng 15–20 gói. OpenWrt chỉ khi bỏ `voiced` và Spotify khỏi thiết bị.
3. **AP đang có: bao nhiêu cái, nhãn AP- hay IAP-, RW hay US, có SKU đuôi CM không?** Mặc định: dùng ngay IAP-RW; AP bản controller để sau; không dùng bản US.
4. **Có controller Aruba cũ không? AP còn bị khoá Central/Activate không?** Mặc định: không mượn controller; chặn internet VLAN 10 khi reset.
5. **Một cụm 8.10 hay hai cụm?** Mặc định: một cụm 8.10.0.x mới nhất tới 2027-07-31; sau đó AP-315 lên 8.13, AP-325 nghỉ.
6. **Đã có switch PoE+ quản lý được (VLAN) chưa? Bao nhiêu cổng, ngân sách PoE?** Mặc định: switch 8 cổng PoE+ ≥ 120 W có VLAN, đặt trên mạch backup.
7. **RAM 8 hay 16 GB?** Mặc định: 16 GB cho nhà chủ.
8. **Ổ ghi hình: hộp 4 cổng + hộp ổ USB, hay bo mini-ITX + ổ 3,5″ bên trong?** Mặc định: bo mini-ITX 4×i226-V + ổ 3,5″ trên SATA gốc nếu tìm được listing đạt điều kiện mục 5.5; không thì Protectli VP2430 + hộp ổ 3,5″ USB có nguồn riêng.
9. **Dung lượng ổ?** Mặc định: 8 TB cho 10 camera (~18 ngày).
10. **Khi chuyển `hubd` sang MiniPC, hub ở VLAN IoT dùng địa chỉ nào?** Node ESP32 và snapclient đang trỏ `192.168.1.254`, là máy thử. Mặc định: MiniPC dùng một IP mới trong `192.168.1.0/24`; trước ngày chuyển, OTA lại node với `mqtt_broker` mới và sửa `--host` của snapclient; không đụng máy thử. Cách khác: chủ nhà tự chuyển máy thử khỏi `.254` để MiniPC nhận `.254`, khỏi nạp lại node.
11. **IoT có được ra internet không?** Mặc định: được trong lúc chuyển (app Smart Life vẫn chạy); sau đó thu hẹp theo danh sách thiết bị cần cloud.
12. **Giữ dải `192.168.1.0/24` và tên + mật khẩu Wi-Fi hiện tại cho SSID IoT?** Mặc định: giữ.
13. **Quán có máy POS, máy in hoá đơn mạng, máy quẹt thẻ không?** Mặc định: POS dạng tablet ở OWNER; máy quẹt thẻ ở VLAN 60 chỉ ra internet.
14. **Wi-Fi khách: mật khẩu in ở quầy hay captive portal? Có giới hạn băng thông mỗi người không?** Mặc định: WPA2-PSK in ở quầy, `hubd` đổi theo lịch, có giới hạn mỗi người, không captive portal.
15. **Giữ router cũ của nhà mạng làm dự phòng không?** Mặc định: giữ, lưu cấu hình, dùng khi MiniPC hỏng.
16. **Camera chuyển sang VLAN CAM lúc nào? Tắt Hik-Connect được không?** Mặc định: chuyển từng cái sau khi router chạy ổn; tắt Hik-Connect, UPnP, P2P.
17. **Hub kiêm router là tính năng của bản nào?** Mặc định: chỉ máy MiniPC của iNIX; bản phần mềm chạy trên thiết bị người dùng không làm router.
18. **Secure Boot ở bản đầu hay để sau?** Mặc định: để sau. Bản đầu dùng root verity, bản cập nhật có ký, `/var` khoá bằng TPM2 (mục 6.10).
19. **Ảnh OS có cho cài lên PC x86 cũ của người dùng không?** Mặc định: chưa ở bản đầu; chỉ hỗ trợ bo đã kiểm. Nếu sau này cho cài thì làm như bản x86-64 UEFI chung của HAOS [Nguồn 182], và tắt chức năng router (câu 17).
20. **Bản Hub Center 4 GB có kèm `voiced` không?** Mặc định: không. `voiced` dùng 615–860 MiB và chỉ bật trên máy 8–16 GB (mục 5.4).
21. **AP cho nhà chủ: Aruba đang có hay MR33 chạy OpenWrt?** Mặc định: dùng Aruba đang có trước; mua một MR33 thử, thay dần AP-325 trước 2027-07-31 nếu đạt (mục 4.4).
22. **Nhà chủ dùng một máy hay hai máy?** Mặc định: một hộp 4 cổng như khuyến nghị. MQR6 đã bị loại vì giá; nếu sau này chọn một mini PC một cổng khác làm hub thì router là MX65 chạy OpenWrt (cách C) hoặc router trên một cổng qua switch (cách A) (mục 5.8).

## 10. Nguồn

Tệp nội bộ (đọc, không sửa):

- L1. `README.md` của `hubd` (snapclient `--host`, cổng 1704)
- L2. `docker-compose.yml` của `hubd` (cổng publish 1883, 8080, 8443, 1704, 8555; `tuya-bridge` `network_mode: host`; `HUBD_VOICED_URL`, `HUBD_URL`, `MQTT_HOST`; socket D-Bus, `/dev/snd`, `/media`; các volume và biến đường dẫn)
- L3. `docs/2026-10-26-trung-tam-dieu-khien-nha-design.md`, mục 17 (CBX: `cbx.vn` ghi cứng, UDP, chờ phản hồi)
- L4. `docs/superpowers/specs/2026-10-29-camera-bao-dong-telegram-design.md` (dò camera bằng quét unicast, ổ `/srv/hubd-video`)
- L5. `camscan.go`, commit `8116c18` trên nhánh camera (chưa vào `master`): `camera.lan_cidr`, tối đa /24, cổng 80/8080/2020
- L6. `firmware/secrets.example.yaml`, `firmware/README.md` (`mqtt_broker: "192.168.1.254"`)
- L7. `avahi/spotify-connect.service` (`_spotify-connect._tcp` cổng 8080)
- L8. `inix-smarthome/research/2026-10-27-giai-phap-thuong-mai.md`, ngoài kho `hubd` (dòng H8: OS A/B RAUC và image container ký sẵn; mục 1.7: OTA hai lớp; pilot Debian/Ubuntu LTS; relay Hub Center)
- L9. `go.mod` của `hubd` (`golang.org/x/crypto` gián tiếp)
- L10. `Dockerfile` của `hubd` (Soloist cần glibc ≥ 2.38, libatomic1, PulseAudio; tini làm PID 1; dựng `soloist-key.so`; `pulseaudio-module-bluetooth`, `bluez` từ trixie)
- L11. Mã `hubd`: `devoverride.go` (`restartHub` thoát `os.Exit(0)`), `main.go`, `nodes.go`, `hubout.go`, `camera.go` (`http://go2rtc:1984`), `spotifyhub.go` (Soloist tải vào `/db/soloist`, cổng ZeroConf ngẫu nhiên, mDNS của Soloist không ra khỏi mạng Docker), `config.yaml` (`tcp://mosquitto:1883`)
- L12. `deploy/apparmor/inix-hubd` (docker-default + D-Bus chỉ tới bus và bluez; `hubd` chạy root trong container)
- L13. `tuya-bridge/qrsetup.py` (socket `AF_PACKET`, đăng nhập cloud qua `tuya_sharing`, ghi lại `devices.json`), `tuya-bridge/Dockerfile` (`python:3.12-slim`, `setcap cap_net_raw` trên `python3`), `tuya-bridge/requirements.txt`
- L14. `voiced/voiced.py` (nghe `("", 8090)`, gọi `{url}/chat/completions`, chỉ nhập thẳng `vieneu`, `sherpa_onnx`, `numpy`, `paho.mqtt`), `voiced/Dockerfile` (`python:3.12-slim`, `HF_HUB_OFFLINE=1`, `NUMBA_CACHE_DIR`), `voiced/requirements.txt`
- L15. `go2rtc/go2rtc.yaml` (`api.listen: ":1984"`, `webrtc.candidates: 192.168.1.254:8555`), `mosquitto/mosquitto.conf` (`listener 1883 0.0.0.0`), `mosquitto/start.sh`, `hikbridge/main.go` (`MQTT_HOST` mặc định `mosquitto`)
- L16. `docs/2026-10-26-trung-tam-dieu-khien-nha-design.md`, mục 6 (Docker Compose trên máy thử; cập nhật bằng `git pull` và `docker compose up -d --build`)
- L17. Ảnh và tin rao chủ nhà gửi ngày 2026-11-01: nhãn đáy Meraki MR33 (`MR33-HW`, 12 V 1,5 A, biểu tượng PoE) kèm tin rao 330.000 ₫/bộ mới, 250.000 ₫/bộ khi lấy 8 bộ, phí mở khoá cài 30.000 ₫; ảnh quảng cáo Meraki Z1 chạy OpenWrt của người bán; nhãn hộp, bo mạch và mặt sau mini PC MQR6

Nguồn ngoài:

1. systemd.resource-control(5), systemd 262 — https://www.freedesktop.org/software/systemd/man/latest/systemd.resource-control.html
2. VyOS 1.5, Installation — https://docs.vyos.io/en/1.5/installation/install.html
3. OPNsense, Hardware sizing — https://docs.opnsense.org/manual/hardware.html
4. Proxmox VE, System Requirements — https://pve.proxmox.com/wiki/System_Requirements (trang sửa lần cuối 11/2024)
5. Diễn đàn OPNsense, Docker in the OPNsense environment — https://forum.opnsense.org/English_Forums/General_Discussion/Docker_in_the_OPNsense_environment (diễn đàn, 2019)
6. Debian wiki, LTS — https://wiki.debian.org/LTS
7. Freexian, Extended LTS — https://www.freexian.com/lts/extended/
8. Home Assistant developer docs, OS update system (RAUC) — https://developers.home-assistant.io/docs/operating-system/update-system
9. Debian, Trademark policy — https://www.debian.org/trademark
10. Canonical, Intellectual property rights policy — https://canonical.com/legal/intellectual-property-policy
11. OpenWrt wiki, OpenWrt on x86 — https://openwrt.org/docs/guide-user/installation/openwrt_x86
12. computingforgeeks, đo OpenWrt 25.12.5 x86-64 trong VM — https://computingforgeeks.com/lightweight-linux-distros-iot-old-hardware/ (bên thứ ba)
13. OPNsense, API reference — https://docs.opnsense.org/development/api.html
14. HPE, Product End of Life: 320 Series Campus Access Points — https://networkingsupport.hpe.com/notification/product-eol/Tm90aWZpY2F0aW9uOjEyNDg3 (xem 2026-10-31)
15. HPE, Product End of Life: 310 Series Campus Access Points — https://networkingsupport.hpe.com/notification/product-eol/Tm90aWZpY2F0aW9uOjEyNDg0 (xem 2026-10-31)
16. Aruba, EOS Notice 320 Series Campus APs v1.2 (2021, đã bị thay) — https://asp-documents.arubanetworks.com/portals/0/el/EOS_Notice_320_Series_Campus_APs.pdf
17. Park Place, EOSL JW186A (ngày cũ) — https://www.parkplacetechnologies.com/eosl/hpe/jw186a/ (bên thứ ba, đã lỗi thời)
18. moby/moby PR #48594 — https://github.com/moby/moby/pull/48594
19. moby v28.0.0, daemon/config/config_linux.go — https://raw.githubusercontent.com/moby/moby/v28.0.0/daemon/config/config_linux.go
20. dnsmasq man page — https://thekelleys.org.uk/dnsmasq/docs/dnsmasq-man.html
21. OpenWrt wiki, ubus — https://openwrt.org/docs/techref/ubus
22. pfrest, REST API cho pfSense — https://pfrest.org/ (cộng đồng)
23. nft(8) man page — https://www.netfilter.org/projects/nftables/manpage.html
24. VyOS docs, HTTP API — https://docs.vyos.io/en/latest/automation/vyos-api.html
25. OpenWrt 25.12.0 release notes — https://openwrt.org/releases/25.12/notes-25.12.0
26. OpenWrt, Trademarks — https://openwrt.org/trademark
27. OPNsense 26.7 release notes — https://docs.opnsense.org/releases/CE_26.7.html
28. Netgate docs, Can I sell pfSense software — https://docs.netgate.com/pfsense/en/latest/general/can-i-sell-pfsense.html
29. Netgate blog, pfSense Plus TAC Lite 129 USD/năm — https://www.netgate.com/blog/netgate-pfsense-plus-tac-lite-available-for-129-per-year
30. GNU GPL FAQ — https://www.gnu.org/licenses/gpl-faq.html
31. Proxmox VE, Package Repositories — https://pve.proxmox.com/wiki/Package_Repositories
32. VyOS blog, VyOS 1.5.0 GA — https://blog.vyos.io/vyos-1.5.0-ga-release
33. VyOS docs, Update VyOS — https://docs.vyos.io/en/latest/installation/update.html
34. VyOS, EULA — https://vyos.io/eula (trích tìm kiếm, trang trả 403)
35. OpenWrt 25.12.5 release notes — https://openwrt.org/releases/25.12/notes-25.12.5
36. systemd.network(5) — https://www.freedesktop.org/software/systemd/man/latest/systemd.network.html
37. colmbuckley, PPPoE + systemd-networkd (gist) — https://gist.github.com/colmbuckley/fc8b9c6349b322a949e0d0b0af400d41 (cộng đồng)
38. Debian packages, tìm libdhcp_host_cmds.so trong trixie — https://packages.debian.org/search?searchon=contents&keywords=libdhcp_host_cmds.so&mode=filename&suite=trixie&arch=any
39. Firewalla help center (chạy Ubuntu) — https://help.firewalla.com/hc/en-us/articles/360007345553
40. Bản sao ghi chú phát hành UniFi OS 6.x (Debian trixie) — https://ubiquiti-networks-forum.de/board/thread/15133-beta-unifi-os-dream-machines-6-x-x/ (bên thứ ba)
41. Diễn đàn Proxmox, i226-V passthrough gây lỗi AER và rớt link — https://forum.proxmox.com/threads/intel-i226-v-2-5gbe-pcie-passthrough-causes-host-pcie-aer-errors-and-link-flap-on-vm-boot-pve-8-2.186325/ (diễn đàn)
42. NSA, Best Practices for Securing Your Home Network (2/2023) — https://media.defense.gov/2023/Feb/22/2003165170/-1/-1/0/CSI_BEST_PRACTICS_FOR_SECURING_YOUR_HOME_NETWORK.PDF (trích tìm kiếm)
43. avahi-daemon.conf(5), avahi master — https://github.com/avahi/avahi/blob/master/man/avahi-daemon.conf.5.xml.in
44. Spotify, Zeroconf API — https://developer.spotify.com/documentation/commercial-hardware/implementation/guides/zeroconf
45. Debian avahi 0.8-18 NEWS — https://sources.debian.org/src/avahi/0.8-18/docs/NEWS
46. vyos.dev T9266, mDNS repeater phát gói dị dạng — https://vyos.dev/T9266
47. ESPHome, mDNS component — https://esphome.io/components/mdns/
48. Aruba Instant CLI Bank, wlan ssid-profile — https://arubanetworking.hpe.com/techdocs/CLI-Bank/Content/instant/wlan-ssid-prof.htm (trích tìm kiếm)
49. Airheads, Broadcast filtering ARP với DMO — https://community.arubanetworks.com/discussion/broadcast-filtering-arp-with-dynamic-multicast-optimization-enabled (diễn đàn)
50. tinytuya README — https://github.com/jasonacox/tinytuya
51. chrony.conf(5) 4.6 — https://chrony-project.org/doc/4.6/chrony.conf.html
52. Hikvision USA, Troubleshooting Platform Access offline — https://supportusa.hikvision.com/support/solutions/articles/17000146654-troubleshooting-platform-access-offline-on-device
53. Tailscale KB 1257, Connection types — https://tailscale.com/kb/1257/connection-types
54. WireGuard, Quick start — https://www.wireguard.com/quickstart/
55. Tailscale, CGNAT interoperability — https://tailscale.com/docs/reference/cgnat-interoperability
56. Telecom Review Asia, Viettel nâng cấp CGNAT — https://www.telecomreviewasia.com/?p=3548 (trích tìm kiếm)
57. Tailscale KB 1019, Subnet routers — https://tailscale.com/kb/1019/subnets
58. go2rtc, WebRTC README — https://github.com/AlexxIT/go2rtc/blob/master/internal/webrtc/README.md
59. ESPHome, OTA — https://esphome.io/components/ota/esphome/
60. Docker docs, Packet filtering and firewalls — https://docs.docker.com/engine/network/packet-filtering-firewalls/
61. Aruba AP-320 Series datasheet (bản sao) — https://cdn.blueally.com/securewirelessworks/datasheets/access-points/ds_ap320series.pdf
62. Aruba AP-310 Series datasheet (bản sao) — https://cdn.blueally.com/securewirelessworks/datasheets/access-points/ds_ap310series.pdf
63. SHI, AP-POE-ATSR injector 802.3at 30 W — https://www.publicsector.shidirect.com/product/49820866/AP-POE-ATSR-1-PORT-802.3AT-30W-INJECTOR
64. HPE Community, Regulatory domain of IAP — https://community.networking.hpe.com/discussion/regulatory-domain-of-iap (diễn đàn, 2013)
65. Airheads, IAP-325 JW325A/JW327A compatible — https://community.arubanetworks.com/discussion/iap-325-jw325a-jw327a-compatible (diễn đàn)
66. Airheads, Delete access point from Central — https://airheads.hpe.com/discussion/delete-accesspoint-from-central-1 (diễn đàn, trích tìm kiếm)
67. ArubaOS 8.11 Web Help, Access Points (mật khẩu mặc định) — https://arubanetworking.hpe.com/techdocs/Archived/AOS-8/ArubaOS_8.11.0_Web_Help/Content/arubaos-solutions/access-points/ap-over.htm (trích tìm kiếm)
68. Airheads, AP315 to IAP315 — https://community.networking.hpe.com/discussion/ap315-to-iap315 (diễn đàn, có nhân viên HPE)
69. HPE Community, Transition CAP to IAP AOS-8.x — https://community.networking.hpe.com/discussion/transition-cap-to-iap-aos-8x-or-above (diễn đàn)
70. iecho.cc, Convert Aruba CAP to IAP — https://iecho.cc/posts/convert-aruba-cap-to-iap (blog, 2022)
71. Aruba Instant 8.11.1.1 Release Notes — https://arubanetworking.hpe.com/techdocs/Aruba-Instant-8.x-Books/Release-Notes/8111/Aruba-Instant-8.11.1.1-Release-Notes.pdf (trích tìm kiếm)
72. Airheads, Mixing different models of IAPs — https://community.arubanetworks.com/discussion/mixing-different-models-of-iaps (diễn đàn, trích tìm kiếm)
73. HPE PSIRT HPESBNW05026 (CSAF) — https://csaf.arubanetworking.hpe.com/2026/hpe_aruba_networking_-_hpesbnw05026.json
74. versio.io, ArubaOS release EoL — https://www.versio.io/es/product-release-end-of-life-eol-aruba-networks-arubaos.html (bên thứ ba)
75. CCCS AV26-457, HPE security advisory (HPESBNW05049) — https://cyber.gc.ca/en/alerts-advisories/hpe-security-advisory-av26-457
76. HPE PSIRT HPESBNW04958 (CSAF) — https://csaf.arubanetworking.hpe.com/2025/hpe_aruba_networking_-_hpesbnw04958.txt
77. HPE, Software Release End of Life — https://networkingsupport.hpe.com/notification/software-release-eol (không hiện dòng nào khi xem ẩn danh)
78. HPE Community, APBoot upgrade file of IAP-315 — https://community.networking.hpe.com/discussion/how-to-obtain-the-apboot-upgrade-file-of-iap-315 (diễn đàn)
79. computerbase.de, Firmware Update HPE IAP 325 — https://www.computerbase.de/forum/threads/firmware-update-hpe-aip-325.2268013/ (diễn đàn)
80. Macnica, Features of Aruba Instant AP — https://www.macnica.co.jp/en/business/network/manufacturers/aruba/iap.html (nhà phân phối, nguồn cũ)
81. Airheads, IAP max AP per cluster — https://community.arubanetworks.com/discussion/iap-max-ap-per-cluster (diễn đàn)
82. Instant 8.7 WebHelp, VLAN settings for a WLAN SSID profile — https://arubanetworking.hpe.com/techdocs/Archived/Instant-AOS-8/Instant_87_WebHelp/Content/instant-ug/wlan-ssid-conf/conf-vlan-sett.htm (trích tìm kiếm)
83. ESP-IDF v6.1, Security and Roaming — https://docs.espressif.com/projects/esp-idf/en/v6.1/esp32s2/api-guides/wifi-driver/security-and-roaming.html
84. ESP-IDF v5.5.5, Wi-Fi Security — https://docs.espressif.com/projects/esp-idf/en/v5.5.5/api-guides/wifi-security.html
85. Purple, WPA3 transition mode connection failures — https://www.purple.ai/en-gb/guides/wpa3-transition-mode-connection-failures (hướng dẫn của hãng thứ ba)
86. Airheads, Guest client isolation — https://airheads.hpe.com/discussion/guest-client-isolation (diễn đàn)
87. Aruba community, Instant CLI — https://community.arubanetworks.com/discussion/instant-cli (diễn đàn)
88. PyPI, aioarubainstant 0.1.4 — https://pypi.org/project/aioarubainstant/
89. Aruba Instant 8.10.0.x REST API Guide — https://arubanetworking.hpe.com/techdocs/Aruba-Instant-8.x-Books/810/Aruba-Instant-8.10.0.x-REST-API-Guide.pdf (trích tìm kiếm, trang trả 403)
90. Aruba Instant 8.12.0.0 REST API Guide — https://arubanetworking.hpe.com/techdocs/Aruba-Instant-8.x-Books/812/Aruba-Instant-8.12.0.0-REST-API-Guide.pdf (trích tìm kiếm, trang trả 403)
91. Aruba community, Mesh connectivity limitation — https://community.arubanetworks.com/discussion/mesh-connectivity-limitation (diễn đàn)
92. openwrt/openwrt PR #20738, ipq806x: add support for Aruba AP-32x — https://github.com/openwrt/openwrt/pull/20738
93. Diễn đàn OpenWrt, Adding OpenWrt support for Aruba AP-315 — https://forum.openwrt.org/t/adding-openwrt-support-for-aruba-ap-315/145174?page=2 (diễn đàn)
94. Intel ARK, Processor N150 — https://www.intel.com/content/www/us/en/products/sku/241636/intel-processor-n150-6m-cache-up-to-3-60-ghz/specifications.html
95. Intel ARK, Processor N100 — https://www.intel.com/content/www/us/en/products/sku/231803/intel-processor-n100-6m-cache-up-to-3-40-ghz/specifications.html
96. Intel ARK, Core i3-N305 — https://www.intel.com/content/www/us/en/products/sku/231805/intel-core-i3n305-processor-6m-cache-up-to-3-80-ghz/specifications.html
97. Protectli KB, VP2430 hardware overview — https://kb.protectli.com/?p=132742
98. Protectli, VP2430 — https://protectli.com/product/vp2430/
99. ServeTheHome, Fanless Intel N100 firewall appliance review (và bình luận) — https://www.servethehome.com/fanless-intel-n100-firewall-and-virtualization-appliance-review/ (bình luận là diễn đàn)
100. Linux commit 0325143b59c6, igc: disable L1.2 — https://github.com/torvalds/linux/commit/0325143b59c6
101. netdev 2025-09-07, igc: ASPM causes I226-V NIC to drop after idle — https://lists.openwall.net/netdev/2025/09/07/41
102. Karubits, Intel i226 hard freezes (2026-08-27) — https://karubits.com/posts/Intel-i226-Hard-Freezes/ (blog)
103. n100firewall.com, i226-V vs i225-V — https://n100firewall.com/posts/intel-i226-v-vs-i225-v-nic-differences/ (blog)
104. Protectli KB, Update Intel NIC NVM firmware — https://kb.protectli.com/kb/how-to-update-intel-nic-nvm-firmware-on-protectli-vaults/
105. Intel Community, Intel Network I225-V — https://community.intel.com/t5/Ethernet-Products/Intel-Network-I225-V/td-p/1214396 (diễn đàn, có nhân viên Intel)
106. Diễn đàn Netgate, Topton/Kingdel N100 nóng và ASPM — https://forum.netgate.com/post/1156446 (diễn đàn, trích tìm kiếm)
107. Tom's Hardware, DDR5 SO-DIMM đắt gấp 6 lần — https://www.tomshardware.com/laptops/laptop-maker-says-ddr5-so-dimms-are-6x-pricier-than-last-year-schenker-says-other-component-costs-are-rising-too-announces-price-hikes
108. Blocks & Files, WD Purple Pro (định mức TB/năm) — https://www.blocksandfiles.com/disk/2021/05/18/i-always-feel-like-somebodys-watching-me-wd-releases-higher-rated-pro-version-of-purple-surveillance-hdd/1604995
109. Seagate SkyHawk ST12000VX0008 datasheet (bản sao) — https://cdn.shopify.com/s/files/1/0011/8675/8756/files/ST12000VX0008-data-sheet.pdf
110. kernel.org bugzilla 215333, UAS keeps resetting disks — https://bugzilla.kernel.org/show_bug.cgi?id=215333
111. Launchpad question 688498, reset ổ USB dưới tải — https://answers.edge.launchpad.net/ubuntu/+source/linux/+question/688498 (diễn đàn)
112. cwwk.net, tìm bo NAS 4x i226-V (2026-10-31) — https://cwwk.net/search?q=4x+i226-V+NAS+motherboard&type=product
113. CNX Software, bo NAS Jasper Lake 6 SATA, 2 NVMe (2022-10-14) — https://www.cnx-software.com/2022/10/14/jasper-lake-mini-itx-motherboard-comes-with-6-sata-3-0-connectors-2-m-2-nvme-sockets/
114. techtest.org, đánh giá bo NAS Topton N5105 — https://techtest.org/ein-hervorragendes-nas-mainboard-fuer-150e-mit-cpu-topton-nas-motherboard-n5105/ (trích tìm kiếm)
115. Liliputing, bo mini-ITX Jasper Lake cho NAS — https://liliputing.com/build-your-own-nas-with-this-intel-jasper-lake-powered-mini-itx-motherboard/ (trích tìm kiếm)
116. cwwk.net, trang bo N100/N305 NAS 4x i226-V (đã chuyển về trang chủ) — https://cwwk.net/products/12th-i3-n305-n100-nas-motherboard-6-bay-dc-power-2xm-2-nvme-6xsata3-0-pcie-x1-4x-i226-v-2-5g-lan-ddr5-itx-mainboard
117. Newegg 3C6-018V-015P2, bo N100 4x i226-V 6 SATA — https://www.newegg.com/p/3C6-018V-015P2 (trích tìm kiếm, trang trả 403)
118. Chieftec IX-03B-OP datasheet — https://edshop.edsystem.cz/fileshare/products/datasheet/chi/ix-03b-op-datasheet-en(524302).pdf
119. judge.me, đánh giá của người mua bo CWWK N100/N305 2x i226-V 6 SATA — https://judge.me/reviews/stores/cwwk.net/products/cwwk-12th-gen-i3-n305-n100-2-intel-i226-v-2-5g-nas-motherboard-6-sata3-0-6-bay-soft-rout-1-ddr5-4800mhz-firewall-itx-mainboard (đánh giá người mua, trích tìm kiếm)
120. ServeTheHome, N100 review trang công suất — https://www.servethehome.com/fanless-intel-n100-firewall-and-virtualization-appliance-review/4/
121. Intel support 000059976, After Power Failure — https://intel.com/content/www/us/en/support/articles/000059976.html
122. GitHub mww012/instantpy — https://github.com/mww012/instantpy
123. mkosi, Releases (v25.3 → v27.1) — https://github.com/systemd/mkosi/releases
124. Debian packages, mkosi theo từng bản (trixie 25.3-7) — https://packages.debian.org/search?keywords=mkosi&searchon=names&suite=all&section=all
125. mkosi(1) — https://raw.githubusercontent.com/systemd/mkosi/main/mkosi/resources/man/mkosi.1.md
126. systemd/particleos — https://github.com/systemd/particleos
127. isar-cip-core, README — https://gitlab.com/cip-project/cip-core/isar-cip-core/-/raw/master/README.md
128. systemd.io, Automatic Boot Assessment — https://systemd.io/AUTOMATIC_BOOT_ASSESSMENT/
129. systemd-sysupdate(8) — https://www.freedesktop.org/software/systemd/man/latest/systemd-sysupdate.html
130. sysupdate.d(5) — https://www.freedesktop.org/software/systemd/man/latest/sysupdate.d.html
131. repart.d(5) — https://www.freedesktop.org/software/systemd/man/latest/repart.d.html
132. Debian packages, systemd trong trixie (257.13-1~deb13u1) — https://packages.debian.org/trixie/systemd
133. Debian packages, tệp systemd-sysupdate trong trixie (gói systemd-container) — https://packages.debian.org/search?keywords=systemd-sysupdate&searchon=contents&suite=trixie&arch=amd64&mode=filename
134. Debian packages, rauc theo từng bản (trixie 1.13-3+deb13u1) — https://packages.debian.org/search?keywords=rauc&searchon=names&suite=all&section=all
135. RAUC, Releases — https://github.com/rauc/rauc/releases
136. RAUC, Reference — https://rauc.readthedocs.io/en/latest/reference.html
137. RAUC, Integration — https://rauc.readthedocs.io/en/latest/integration.html
138. RAUC, Advanced topics — https://rauc.readthedocs.io/en/latest/advanced.html
139. Home Assistant OS, Partitions — https://contributors.home-assistant.io/os/operating-system/partitions/
140. Mender, Convert a Debian image — https://docs.mender.io/operating-system-updates-debian-family/convert-a-mender-debian-image
141. Mender, Delta update support — https://docs.mender.io/system-updates-yocto-project/customize-mender/delta-update-support
142. SWUpdate, Bootloader interface — https://sbabic.github.io/swupdate/bootloader_interface.html
143. siemens/efibootguard — https://github.com/siemens/efibootguard
144. VyOS docs, Image Management — https://docs.vyos.io/en/latest/installation/image.html
145. ubntwiki, UniFi OS software information — https://ubntwiki.com/products/software/unifi-os/software_information (wiki bên thứ ba)
146. unifi-utilities/unifios-utilities — https://github.com/unifi-utilities/unifios-utilities (cộng đồng)
147. Debian, Security FAQ — https://www.debian.org/security/faq
148. Debian Security Tracker — https://security-tracker.debian.org/tracker/
149. debsecan(1), trixie — https://manpages.debian.org/trixie/debsecan/debsecan.1.en.html
150. DSA-6253-1, DSA-6274-1, DSA-6295-1 (linux, bản sao của bên thứ ba) — https://linuxsecurity.com/advisories/debian/debian-dsa-6253-1-linux ; https://linuxsecurity.com/advisories/debian/debian-dsa-6274-1-linux ; https://linuxsecurity.com/advisories/debian/debian-dsa-6295-1-linux
151. systemd-analyze(1) — https://www.freedesktop.org/software/systemd/man/latest/systemd-analyze.html
152. systemd.exec(5), systemd 262 — https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html
153. systemd-creds(1) — https://www.freedesktop.org/software/systemd/man/latest/systemd-creds.html
154. Debian wiki, AppArmor/HowToUse — https://wiki.debian.org/AppArmor/HowToUse
155. Debian packages, python3 trong trixie (3.13.5-1) — https://packages.debian.org/trixie/python3
156. Debian packages, libc6 trong trixie (2.41-12+deb13u4) — https://packages.debian.org/trixie/libc6
157. PyPI, sherpa-onnx 2.0.1 — https://pypi.org/pypi/sherpa-onnx/2.0.1/json
158. PyPI, sherpa-onnx-core 2.0.1 — https://pypi.org/pypi/sherpa-onnx-core/2.0.1/json
159. PyPI, onnxruntime — https://pypi.org/pypi/onnxruntime/json
160. PyPI, numba và llvmlite — https://pypi.org/pypi/numba/json ; https://pypi.org/pypi/llvmlite/json
161. PyPI, sentencepiece 0.2.2 — https://pypi.org/pypi/sentencepiece/0.2.2/json
162. PyPI, vieneu 3.8.3 — https://pypi.org/pypi/vieneu/3.8.3/json
163. PyPI, librosa — https://pypi.org/pypi/librosa/json
164. PyPI, gradio — https://pypi.org/pypi/gradio/json
165. PyPI, paho-mqtt 1.6.1 — https://pypi.org/pypi/paho-mqtt/1.6.1/json
166. pip, Secure installs — https://pip.pypa.io/en/stable/topics/secure-installs/
167. Debian wiki, SecureBoot — https://wiki.debian.org/SecureBoot
168. systemd-cryptenroll(1) — https://www.freedesktop.org/software/systemd/man/latest/systemd-cryptenroll.html
169. Spotify, Soloist: Getting started — https://developer.spotify.com/documentation/soloist/tutorials/getting-started
170. gcompat (Adélie Linux) — https://git.adelielinux.org/adelie/gcompat
171. openwrt/packages, nhánh openwrt-25.12 — https://github.com/openwrt/packages/tree/openwrt-25.12
172. OpenWrt 25.12, toolchain/Config.in — https://github.com/openwrt/openwrt/blob/openwrt-25.12/toolchain/Config.in
173. OpenWrt, procd init scripts — https://openwrt.org/docs/guide-developer/procd-init-scripts
174. OpenWrt 25.12, config/Config-images.in — https://github.com/openwrt/openwrt/blob/openwrt-25.12/config/Config-images.in
175. eth-p/openwrt-abpp, A/B cho OpenWrt x86 — https://github.com/eth-p/openwrt-abpp (cộng đồng, trích tìm kiếm)
176. Buildroot, toolchain-buildroot/Config.in — https://github.com/buildroot/buildroot/blob/master/toolchain/toolchain-buildroot/Config.in
177. Buildroot 2025.02.x, python3.mk và glibc.mk — https://github.com/buildroot/buildroot/blob/2025.02.x/package/python3/python3.mk ; https://github.com/buildroot/buildroot/blob/2025.02.x/package/glibc/glibc.mk
178. Buildroot, cây package — https://github.com/buildroot/buildroot/tree/master/package
179. Buildroot manual, Release engineering — https://github.com/buildroot/buildroot/blob/master/docs/manual/release-engineering.adoc
180. Buildroot manual, Common usage (pkg-stats, cve-check, CycloneDX) — https://github.com/buildroot/buildroot/blob/master/docs/manual/common-usage.adoc
181. Buildroot manual, Legal notice — https://github.com/buildroot/buildroot/blob/master/docs/manual/legal-notice.adoc
182. home-assistant/operating-system, README — https://github.com/home-assistant/operating-system/blob/dev/README.md
183. Yocto Project wiki, Releases — https://wiki.yoctoproject.org/wiki/Releases
184. Yocto Project, System requirements — https://docs.yoctoproject.org/ref-manual/system-requirements.html
185. OpenEmbedded layer index, recipe onnxruntime — https://layers.openembedded.org/layerindex/api/recipes/?filter=pn:onnxruntime
186. zboszor/meta-python-ai — https://github.com/zboszor/meta-python-ai
187. rauc/meta-rauc — https://github.com/rauc/meta-rauc
188. bootlin/sbom-cve-check — https://github.com/bootlin/sbom-cve-check
189. Alpine Linux, Releases — https://alpinelinux.org/releases/
190. alpinelinux/aports (bản sao GitHub) — https://github.com/alpinelinux/aports
191. NixOS manual — https://nixos.org/manual/nixos/stable/
192. NixOS/nixpkgs — https://github.com/NixOS/nixpkgs
193. firewalla/firewalla — https://github.com/firewalla/firewalla
194. PyPI, tinytuya 1.17.4 — https://pypi.org/pypi/tinytuya/1.17.4/json
195. PyPI, tuya-device-sharing-sdk 0.2.15 — https://pypi.org/pypi/tuya-device-sharing-sdk/0.2.15/json
196. OpenWrt wiki, Meraki MR33 — https://openwrt.org/toh/meraki/mr33 (trích tìm kiếm, trang chặn truy cập tự động)
197. OpenWrt 25.12, ipq40xx/image/generic.mk — https://github.com/openwrt/openwrt/blob/openwrt-25.12/target/linux/ipq40xx/image/generic.mk
198. Meraki MR33 datasheet (bản sao) — https://cdn.blueally.com/cloudwifiworks/datasheets/meraki_datasheet_mr33.pdf (trích tìm kiếm)
199. OpenWrt 25.12, wifi-scripts hostapd.sh — https://github.com/openwrt/openwrt/blob/openwrt-25.12/package/network/config/wifi-scripts/files/lib/netifd/hostapd.sh
200. OpenWrt commit, bcm53xx: thêm Meraki MX64/MX65 — https://github.com/openwrt/openwrt/commit/d14cfa3ecacedbaa19363e7b6368a0637dea711e
201. OpenWrt 25.12, bcm53xx/image/Makefile — https://github.com/openwrt/openwrt/blob/openwrt-25.12/target/linux/bcm53xx/image/Makefile
202. Meraki, MX64 and MX65 Overview and Specifications — https://documentation.meraki.com/MX/MX_Overviews_and_Specifications/MX64_and_MX65_Overview_and_Specifications
203. OpenWrt wiki, Meraki Z1 — https://openwrt.org/toh/meraki/z1 (trích tìm kiếm)
204. openwrt-devel 4/2016, add support for Cisco Z1 — https://lists.openwrt.org/pipermail/openwrt-devel/2016-April/014847.html
205. Diễn đàn OpenWrt, Meraki Z1 and 21.02.0 Stable — https://forum.openwrt.org/t/meraki-z1-and-21-02-0-stable/105674 (diễn đàn)
206. OpenWrt 25.12, ath79/image/nand.mk — https://github.com/openwrt/openwrt/blob/openwrt-25.12/target/linux/ath79/image/nand.mk
207. TechPowerUp, AMD Ryzen 5 6600H — https://techpowerup.com/cpu-specs/ryzen-5-6600h.c2525 (bên thứ ba)
208. Notebookcheck, AMD Ryzen 5 6600H — https://www.notebookcheck.com/AMD-Ryzen-5-6600H-Prozessor-Benchmarks-und-Specs.589890.0.html (bên thứ ba)
