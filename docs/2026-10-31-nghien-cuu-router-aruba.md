# Hub kiêm router và AP Aruba: nghiên cứu phương án (2026-10-31)

Báo cáo này chỉ là nghiên cứu: tra tài liệu hãng, wiki dự án, thông số phần cứng, và đọc vài tệp trong kho mã `hubd` (chỉ đọc). Không cài đặt, không nạp firmware, không cấu hình thiết bị nào, không truy cập máy thử `192.168.1.254`, không mua gì. Mọi bước ở mục 4–6 là việc chủ nhà hoặc thợ làm sau. Các câu hỏi mở ở mục 8 do chủ nhà chốt.

**Nhãn:** [Nguồn N] là nguồn số N ở mục 9; [Nguồn Ln] là tệp nội bộ. [Ước tính] là số suy ra, chưa đo. [Đề xuất] là khuyến nghị, chưa phải quyết định. "(diễn đàn)" nghĩa là chỉ có nguồn diễn đàn hoặc blog; "(trích tìm kiếm)" nghĩa là trang gốc bị chặn, chỉ đọc được đoạn trích của máy tìm kiếm.

## 1. Tóm tắt và khuyến nghị

**Khuyến nghị [Đề xuất]: Debian 13 (trixie) làm router ngay trên máy chủ, `hubd` giữ nguyên Docker Compose.** Router là các dịch vụ systemd của máy chủ: systemd-networkd (WAN, VLAN), pppd khi nhà mạng dùng PPPoE, nftables, dnsmasq (DHCP, DNS, trỏ `cbx.vn` về hub), chrony (NTP cho camera), avahi (chỉ trên VLAN chủ nhà và IoT), Tailscale hoặc WireGuard.

Vì sao chọn:
- **Router vẫn chạy khi `hubd` lỗi.** Định tuyến nằm trong kernel và dịch vụ máy chủ, không trong container. `hubd` bị OOM hay khởi động lại không đụng tới. Thêm một lớp bảo vệ RAM: `router.slice` có `MemoryMin=`; lưu ý bảo vệ chỉ có tác dụng khi slice cha cũng được cấp [Nguồn 1].
- **Giữ được mục tiêu 4 GB của Hub Center.** Ngăn xếp router (networkd, dnsmasq, nftables, WireGuard trong kernel) cỡ vài chục MiB [Ước tính, chưa đo]. Các phương án khác không vừa: VyOS tự đòi tối thiểu 4 GB [Nguồn 2], OPNsense tối thiểu 3 GB và khuyên 8 GB [Nguồn 3], Proxmox cần ≥ 2 GB cho máy chủ cộng RAM các VM [Nguồn 4].
- **Docker chạy bản gốc, Compose hiện có giữ nguyên.** OPNsense và pfSense là FreeBSD, không chạy image Linux [Nguồn 5]. VyOS chỉ có Podman qua CLI, không có Compose [Nguồn 6]. OpenWrt có Docker, nhưng xung đột với tường lửa fw4 và cách chữa chỉ có trên diễn đàn [Nguồn 7, 8].
- **Cập nhật bảo mật dài.** Debian 13 có vá bảo mật rồi LTS miễn phí tới 2030-06-30; ELTS trả phí tới 2035-06-30 [Nguồn 9, 10]. Bản thương mại chuyển sang ảnh A/B bằng RAUC như Home Assistant OS [Nguồn 11], khớp mục H8 của báo cáo thương mại [Nguồn L8].
- **Giấy phép gọn.** Được ghi "dựa trên Debian" mà không cần thoả thuận [Nguồn 12]. Ubuntu bản sửa đổi muốn giữ thương hiệu phải được Canonical chấp thuận, có thể mất phí [Nguồn 13].

Nhược điểm phải nói thẳng:
- Không có API router, không có giao diện router. iNIX tự viết và tự kiểm bộ luật nftables. Bù lại, giao diện router chính là dashboard `hubd`.
- **Docker trên máy làm router là rủi ro kỹ thuật số 1** (mục 3.9).
- Một máy gánh internet, IoT và ghi hình. Cập nhật hỏng là cả nhà và quán mất mạng, nên A/B có tự quay lui quan trọng hơn so với một hub thường [Ước tính].

**Phương án thứ hai: OpenWrt x86 25.12.** Chọn khi chủ nhà muốn LuCI làm giao diện cứu hộ và chấp nhận hai điều: không có A/B hay rollback trên x86, và tự giữ cấu hình Docker + fw4 qua mỗi bản nâng cấp [Nguồn 14, 7]. OpenWrt nhẹ nhất nhóm (~78 MB RAM lúc rảnh, đo trong VM bởi bên thứ ba) [Nguồn 15].

**Khi nào chọn OPNsense:** chỉ khi tách router và hub thành **hai máy riêng**. OPNsense có API chính thức tốt nhất nhóm (DHCP tĩnh Kea, VLAN, luật tường lửa, firmware) [Nguồn 16], nhưng không chạy được ngăn xếp Docker của hub. Không khuyên pfSense, Proxmox + VM, VyOS (lý do ở mục 2).

**Aruba [Đề xuất]:** dùng chế độ Instant với Virtual Controller, không cần controller hay Aruba Central. Theo danh sách EoL chính thức của HPE: **AP-325 hết hỗ trợ 2027-07-31**, bản cuối 8.10.x; **AP-315 hết hỗ trợ 2028-12-31**, bản cuối 8.13.x [Nguồn 17, 18]. Cụm trộn hai loại phải cùng phiên bản nên kẹt ở 8.10.x. AP-325 cần PoE 802.3at; cổng MiniPC không có PoE nên cần switch PoE+ quản lý được.

**Phần cứng [Đề xuất]:** N150 với 4 cổng i226-V. Nhà chủ (có `voiced` và 10 camera) dùng 16 GB vì máy chỉ có một khe RAM. i226-V cần bước kiểm khi nhận máy (ASPM, EEE, NVM). Chưa tìm thấy hộp 4 cổng N100/N150 nào có tài liệu cấp nguồn cho ổ 3,5″ bên trong; các lựa chọn ổ ghi hình ở mục 5.5.

**Lưu ý khi đọc:**
1. Ngày hết hỗ trợ Aruba lấy từ trang EoL chính thức của HPE ở trên. Thông báo PDF năm 2021 ghi EOSL 2026-10-31 (320 Series) và 2026-12-30 (310 Series); các ngày này đã bị thay, nhưng vài trang bên thứ ba vẫn ghi số cũ [Nguồn 19, 20]. Chỉ SKU quản lý bằng Central (đuôi `CM`) hết sớm hơn: JW327ACM ngày 2026-10-31, JW813ACM ngày 2026-12-31.
2. `"ip-forward-no-drop": true` có từ **Docker Engine 28.0.0** (phát hành 2025-02-19) [Nguồn 21, 22].
3. Giữ `192.168.1.0/24` cho VLAN IoT là hợp lý để thiết bị tự nối lại, nhưng **trùng dải LAN thường gặp của ONT nhà mạng**. Các VLAN mới dùng dải `10.x` cũng vì lý do này. Muốn giữ dải cũ thì ONT phải chạy bridge (PPPoE trên MiniPC) hoặc đổi dải LAN của ONT [Ước tính].
4. Node ESP32 đang trỏ MQTT tới `192.168.1.254` [Nguồn L6] và snapclient trỏ `--host` cùng địa chỉ [Nguồn L1]. Địa chỉ này là của **máy thử**, không phải MiniPC. Vì vậy hub có giữ địa chỉ thiết bị đang biết hay không là việc chủ nhà chốt (câu 10, mục 8).
5. Ổ ghi hình: không có hộp N100-class 4×i226-V nào được xác nhận có nguồn cho ổ 3,5″ bên trong. Mục 5.5 trình bày các phương án và rủi ro.

## 2. Bảng so sánh các OS

Bảng A: kỹ thuật (trạng thái 2026-10-31).

| OS | Router còn chạy khi `hubd` lỗi | RAM/CPU trên N100 4–8 GB | Docker/Compose | API cho `hubd` đặt DHCP tĩnh, VLAN, tường lửa |
|---|---|---|---|---|
| OpenWrt x86 25.12 | Có (kernel + dịch vụ hệ thống). Rủi ro: dockerd hoặc fw4 nạp lại làm hỏng luật | ~78 MB lúc rảnh (VM, bên thứ ba) [Nguồn 15]; vừa 4 GB | Có gói Docker CE 29.6.1 + docker-compose; xung đột fw4, cách chữa từ diễn đàn [Nguồn 7, 8] | ubus JSON-RPC `POST /ubus` + UCI, ACL theo vai trò [Nguồn 24] |
| OPNsense 26.7 | Có, nhưng hub không chạy cùng OS | Tối thiểu 3 GB, khuyên 8 GB cho riêng router [Nguồn 3] | Không. Chỉ có VM bhyve tự dựng, không được hỗ trợ [Nguồn 5] | REST chính thức: Kea reservation, VLAN, luật lọc, Unbound, firmware [Nguồn 16] |
| pfSense CE / Plus | Có, nhưng hub không chạy cùng OS | Tối thiểu 1 GB [Nguồn 25] | Không | Không có API chính thức; gói cộng đồng pfrest, Netgate không hỗ trợ [Nguồn 26] |
| **Debian 13 tự dựng** | **Có.** Dịch vụ systemd; bảo vệ RAM bằng `router.slice` [Nguồn 1] | Vài chục MiB cho router [Ước tính, chưa đo]; vừa 4 GB nếu không bật `voiced` | **Docker bản gốc, Compose giữ nguyên.** Phải xử lý FORWARD DROP (mục 3.9) | Không có API router. Ghi file (`dhcp-hostsdir`), tập tên của nftables thêm/bớt lúc chạy [Nguồn 23, 27] |
| Proxmox VE 9 + VM router + VM hub | Có khi VM hub lỗi; **không** khi máy chủ cập nhật hay khởi động lại | Máy chủ ≥ 2 GB + VM OPNsense ≥ 3 GB + VM hub: không vừa 4 GB, sát nút 8 GB [Nguồn 4, 3] | Docker trong VM hub, giữ nguyên | API của Proxmox + API của OS router khách |
| VyOS 1.5 LTS | Có; container Podman mặc định giới hạn 512 MB [Nguồn 6] | Tài liệu đòi tối thiểu 4 GB RAM, 10 GB đĩa cho riêng OS [Nguồn 2] | Podman qua `set container`, **không có Compose** [Nguồn 6] | REST `/configure`, `/retrieve`, có commit-confirm [Nguồn 28] |

Bảng B: vận hành và thương mại.

| OS | Cập nhật bảo mật/OS từ xa | Rollback | Người dùng phổ thông | Giấy phép khi đóng gói bán |
|---|---|---|---|---|
| OpenWrt x86 | sysupgrade, Attended Sysupgrade, owut. ~1 bản lớn/năm; 24.10 hết vá sau 9/2026 [Nguồn 29] | **Không có A/B.** Ảnh `combined` ghi đè bảng phân vùng [Nguồn 14] | LuCI, giao diện kỹ thuật | GPL, kèm mã nguồn; tên "OpenWrt" chỉ dùng để mô tả [Nguồn 30] |
| OPNsense | 2 bản lớn/năm + bản vá khoảng 2 tuần; có API firmware [Nguồn 31, 16] | ZFS boot environment từ 24.7.3, cần console hoặc GUI [Nguồn 32] | GUI cho kỹ sư mạng | BSD-2. "Based on OPNsense" được; tên hoặc logo dẫn xuất cần Deciso cho phép [Nguồn 33] |
| pfSense | CE ra "khi xong", ~1–2 bản/năm; trình cài cần internet [Nguồn 34, 35] | Chưa tra | GUI cho kỹ sư mạng | Bán máy cài sẵn cần ESF cho phép bằng văn bản [Nguồn 36]. Plus trên máy không phải Netgate: TAC từ 129 USD/năm/máy [Nguồn 37] |
| **Debian 13** | Vá bảo mật + LTS tới 2030-06-30; ELTS trả phí tới 2035-06-30 [Nguồn 9, 10] | Chỉ có khi tự dựng RAUC A/B kiểu HAOS [Nguồn 11] | Không có UI router; dashboard `hubd` làm UI | "Dựa trên Debian", không cần thoả thuận; nghĩa vụ GPL [Nguồn 12, 38] |
| Proxmox + VM | Ba lớp cập nhật (máy chủ, VM router, VM hub). Repo enterprise từ 120 €/socket/năm; repo miễn phí "không khuyên cho production" [Nguồn 39, 40] | Snapshot VM; máy chủ không có sẵn | Hai GUI quản trị phải giấu đi | AGPLv3; tên Proxmox đã đăng ký, chưa thấy chính sách OEM công khai [Nguồn 41] |
| VyOS | Ảnh LTS chỉ cho thuê bao hoặc người đóng góp; bản rolling/Stream miễn phí không có vá kiểu LTS [Nguồn 42] | Nhiều ảnh song song, `default-boot` để quay lui [Nguồn 43] | Không có GUI chính thức | Phải gỡ thương hiệu VyOS hoặc ký thoả thuận (EULA 8/2025, trích tìm kiếm) [Nguồn 44] |

**OpenWrt x86.** Bản ổn định là 25.12; 25.12.5 ra 2026-07-01, vá các lỗi kích hoạt từ xa trong dịch vụ mạng bật sẵn, có lỗi từ chối dịch vụ DHCPv6 trước xác thực [Nguồn 45]. Docker cài được bằng gói, nhưng gói `dockerd` dựa trên iptables, còn tường lửa mặc định fw4 dùng nftables. Một luồng diễn đàn năm 2026 vẫn báo container Compose không nói chuyện được với nhau, phải thêm `br-+` vào vùng docker [Nguồn 8]. Phân vùng gốc mặc định chỉ 104 MB, mở rộng được; nâng cấp bằng ảnh `combined` xoá phân vùng phụ [Nguồn 14]. Mạnh ở chỗ nhẹ, có LuCI, API ubus có ACL.

**OPNsense.** Router tốt nhất nhóm cho tự động hoá: API có sẵn cho Kea, VLAN, luật lọc, firmware [Nguồn 16]. Nhưng hub không chạy cùng máy được. Bản 26.7.2 tắt PCIe ASPM cho driver igc để ổn định i226 [Nguồn 31]. Hợp khi chủ nhà muốn router và hub là hai máy riêng.

**pfSense CE/Plus.** Không có API chính thức. CE ra bản không theo lịch. Bán máy cài sẵn cần ESF cho phép bằng văn bản; Plus trên phần cứng không phải Netgate phải trả phí từng máy [Nguồn 36, 37]. Không hợp sản phẩm thương mại.

**Debian 13 tự dựng.** Đủ mảnh ghép phổ biến: systemd-networkd làm WAN DHCP, VLAN, masquerade, RA, DHCPv6-PD [Nguồn 46]. PPPoE không có sẵn trong networkd; dùng pppd + `pppoe.so`, networkd quản `ppp0` theo hướng dẫn cộng đồng [Nguồn 47]. dnsmasq là lựa chọn DHCP + DNS nhẹ nhất. Kea trong Debian 13 bản ổn định chưa có hook `host_cmds` để thêm DHCP tĩnh lúc chạy; muốn có phải dùng backports [Nguồn 48]. Tiền lệ thương mại: Firewalla chạy Ubuntu [Nguồn 49]; UniFi OS 6.x lên Debian trixie theo bản sao ghi chú phát hành (bên thứ ba) [Nguồn 50]. Cả hai đều tự làm giao diện riêng.

**Proxmox + VM.** Là cách duy nhất giữ nguyên Compose trên một máy mà vẫn cách ly router. Đổi lại: không vừa 4 GB, ba lớp cập nhật, mỗi lần cập nhật máy chủ là mất mạng. Chuyển thẳng cổng i226-V vào VM có báo cáo lỗi AER và rớt link (diễn đàn) [Nguồn 51].

**VyOS.** Có rollback và commit-confirm tốt nhất nhóm [Nguồn 28, 43]. Nhưng tối thiểu 4 GB cho riêng OS, không có Compose, ảnh LTS phải trả phí, bán lại phải gỡ thương hiệu. Không hợp.

## 3. Thiết kế mạng gợi ý

### 3.1 Năm VLAN; IoT giữ dải cũ

Hướng dẫn của NSA tối thiểu tách ba mạng: Wi-Fi chính, Wi-Fi khách, IoT (trích tìm kiếm) [Nguồn 52]. Ở đây tách năm vì camera Hikvision là nhóm rủi ro cao nhất và hub là router nên thêm VLAN gần như không tốn gì [Đề xuất].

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
- Điều kiện: ONT không được giữ LAN `192.168.1.0/24` ở phía WAN của MiniPC (mục 1, điểm 4).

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

Mặc định chặn giữa các vùng, chỉ mở cái cần [Đề xuất]. "Hub" là các cổng dịch vụ trên chính MiniPC (dịch vụ máy chủ và cổng Docker publish).

| Từ ↓ / Tới → | Internet | Hub | MGMT | OWNER | GUEST | IOT | CAM |
|---|---|---|---|---|---|---|---|
| MGMT (AP, switch) | **Chặn** (chống Activate/Central) | DHCP, DNS, NTP | — | Chặn | Chặn | Chặn | Chặn |
| OWNER | Cho | 8080, 8443, 8555, 1883, DNS, DHCP, NTP, mDNS; SSH từ máy quản trị | Cho (web AP 4343, SSH, web switch) | — | Chặn | Cho (OTA 3232, API 6053, web thiết bị) | Cho (web camera) |
| GUEST | Cho | **Chỉ DHCP, DNS** | Chặn | Chặn | Chặn (AP cách ly thêm) | Chặn | Chặn |
| IOT | Cho lúc chuyển; sau thu hẹp theo danh sách (câu 11) | 1883, 1704, DNS, DHCP, NTP, UDP của CBX, mDNS | Chặn | Chặn | Chặn | — | Chặn |
| CAM | **Chặn** | NTP 123, DNS 53 | Chặn | Chặn | Chặn | Chặn | — |
| WAN | — | Chặn hết (trừ UDP WireGuard nếu dùng) | Chặn | Chặn | Chặn | Chặn | Chặn |
| VPN (`tailscale0`/`wg0`) | Không làm exit node | 8080, 8443, 8555 | Chặn | Chặn | Chặn | Chặn | Chặn |

Hub được đi ra mọi VLAN (quét camera, RTSP, ISAPI, Tuya 6668, SMB tới NAS). Gói trả lời (`ct state established,related`) luôn cho qua. Không có luật nào cho GUEST tới cổng 8080, 8443, 1883, 1704, 8555, 5353.

### 3.4 mDNS và avahi

Hub là router nên avahi của máy chủ đã nằm trên mọi VLAN. Dịch vụ hub tự quảng bá (`_spotify-connect._tcp` cổng 8080 [Nguồn L7]) không cần reflector. Rủi ro ngược lại: avahi mặc định nghe mọi giao diện trừ loopback và point-to-point [Nguồn 53]. Không chặn thì khách quán thấy loa Spotify của nhà và gọi được `/zc`, vì app Spotify gọi HTTP thẳng tới IP và cổng của thiết bị sau khi dò [Nguồn 54].

Cấu hình [Đề xuất]:
- `allow-interfaces=` chỉ giao diện OWNER (thêm IOT nếu cần). `deny-interfaces` gồm GUEST, CAM, MGMT, WAN; `deny-interfaces` thắng `allow-interfaces` [Nguồn 53].
- Giữ `enable-reflector=no` (mặc định).
- Chỉ khi điện thoại OWNER cần thấy thiết bị trong IOT (ESPHome, loa AirPlay/Chromecast): bật reflector với `reflect-filters` và chỉ OWNER + IOT. Kiểm tên tuỳ chọn trên bản avahi đã cài: Debian 0.8-18 có ghi chú tính năng này, có nguồn viết số ít `reflect-filter` [Nguồn 55]. Reflector của avahi 0.8 có lỗi gói dị dạng đã báo [Nguồn 56].
- ESPHome dùng mDNS để tìm IP node; không có mDNS thì dùng IP tĩnh [Nguồn 57].

### 3.5 Multicast và lọc broadcast của Aruba

Instant có `broadcast-filter` theo SSID: All, ARP, Unicast-ARP-Only, Disabled; **mặc định ARP**. Chế độ ARP bỏ phần lớn broadcast và multicast xuống client, chỉ cho DHCP, ARP, IGMP, IPv6 ND (trích tìm kiếm) [Nguồn 58]. Vì vậy mDNS có thể không tới điện thoại.

[Đề xuất]:
- GUEST: giữ ARP, tắt DMO.
- OWNER, IOT: nếu điện thoại không thấy loa Spotify hoặc node ESPHome, chuyển `Unicast-ARP-Only` (vẫn đổi ARP thành unicast, cho multicast qua). Đo trước và sau. Các bài diễn đàn mâu thuẫn nhau về tác động của DMO [Nguồn 59].
- Dò Tuya bằng UDP 6666/6667/7000 [Nguồn 60] và ONVIF WS-Discovery multicast không qua VLAN. Hub đã tránh cả hai: Tuya dùng IP cố định, camera dò bằng quét unicast [Nguồn L4].
- IGMP snooping trên switch: ưu tiên thấp, vì không gì trong thiết kế dùng multicast định tuyến [Ước tính].

### 3.6 Camera không ra internet

Cách chính là chặn theo IP (CAM → WAN drop), không dựa vào chặn tên miền. Hub chủ động mở RTSP, ISAPI, ONVIF tới camera, nên camera chỉ cần tự mở NTP (và DNS nếu có) tới hub [Đề xuất].

- **NTP từ hub:** chrony mặc định không phục vụ client; thêm `allow 10.10.50.0/24` [Nguồn 61]. Có thể DNAT `udp dport 123` từ CAM về hub cho camera ghi cứng máy chủ NTP [Đề xuất].
- **Tắt trên từng camera:** Platform Access/Hik-Connect, UPnP, P2P.
- **DNS:** hub trả NXDOMAIN cho các máy chủ Hik-Connect. Hikvision xác nhận các tên `dev.hik-connect.com`, `litedev.hik-connect.com`, `dev.us.hik-connect.com`, `litedev.us.hik-connect.com`; danh sách cổng STUN 6002, 6800, 8555, 9010, 9020 [Nguồn 62]. Tên miền EZVIZ, ys7 chưa kiểm.
- Trùng số: STUN của Hik-Connect có 8555, cùng số với cổng WebRTC của go2rtc. Khi CAM → WAN đã chặn thì không ảnh hưởng, chỉ đừng nhầm khi đọc log.
- Mất Hik-Connect không mất gì, vì xem từ xa đi qua hub.

### 3.7 Truy cập từ xa: WireGuard hay Tailscale khi bị CGNAT

| | WireGuard | Tailscale |
|---|---|---|
| Cần IP công khai | Có. CGNAT chặn kết nối vào | Không. Bắt đầu qua relay DERP rồi nâng lên kết nối thẳng nếu NAT cho phép [Nguồn 63] |
| Cổng mở trên WAN | Một cổng UDP | Không |
| Ghi chú | Giao thức "không nói nhiều"; sau NAT dùng `PersistentKeepalive` 25 s [Nguồn 64] | WAN nằm trong `100.64.0.0/10` thì xem `disable-linux-cgnat-drop-rule`, giữ `rp_filter` [Nguồn 65] |

Cách quyết [Đề xuất]:
1. Xem địa chỉ WAN router nhận được. Nằm trong `100.64.0.0/10` hoặc khác kết quả "what is my IP" là bị CGNAT. Viettel đang nâng cấp CGNAT (trích tìm kiếm) [Nguồn 66]; chưa có nguồn chắc về gói nào có IPv4 công khai.
2. Có IPv4 công khai: WireGuard trên máy chủ là đủ.
3. CGNAT: Tailscale, chạy `tailscaled` trên máy chủ, không trong Docker (đỡ RAM).
4. Tailscale chỉ quảng bá một route: IP hub ở OWNER `/32` [Nguồn 67]. Ở ngoài vẫn dùng đúng URL `https://10.10.20.1:8443`, khớp chứng chỉ CA nội bộ chỉ ký cho IP LAN [Đề xuất, chưa thử]. Không quảng bá CAM, IOT; không làm exit node.
5. Bản thương mại: truy cập từ xa theo hướng relay Hub Center của báo cáo thương mại [Nguồn L8]; WireGuard/Tailscale ở đây là cho nhà chủ.

### 3.8 Tác động lên tính năng của hub

| Tính năng | Luồng sau khi chia VLAN | Luật router | Đổi cấu hình hoặc mã |
|---|---|---|---|
| go2rtc WebRTC 8555 tcp+udp | Điện thoại OWNER → hub; từ xa qua VPN | Cho OWNER, VPN; chặn GUEST, IOT, CAM, WAN | `webrtc.candidates: [10.10.20.1:8555]`. go2rtc luôn loại ứng viên dải Docker `172.16.0.0/12` nên phải khai tay [Nguồn 68]. Thêm IP Tailscale nếu không quảng bá `/32`. Bỏ `stun:8555` khi CGNAT |
| MSE/HLS qua 8080/8443 | OWNER, VPN → hub | Như trên | Không đổi |
| MQTT 1883 | ESP32 (IOT) → hub | Cho IOT, OWNER; chặn GUEST, CAM, WAN | `mqtt_broker` trong firmware = IP hub ở VLAN IoT (câu 10) [Nguồn L6] |
| Dò camera `camera.lan_cidr` | `hubd` → CAM cổng 80/8080/2020 | Hub đi ra; CAM chỉ nhận gói trả lời | Đặt `camera.lan_cidr` = `10.10.50.0/24`. `camscan.go` chỉ quét tối đa /24 và **một** dải, nên mọi camera phải ở cùng VLAN CAM [Nguồn L5]. Hub là router nên `hubd` điền sẵn được [Đề xuất] |
| Ghi hình go2rtc, hikbridge | Hub → CAM RTSP 554, ISAPI 80 | Như trên | IP camera mới trong dải CAM, giữ cố định bằng DHCP reservation |
| Snapcast 1704 | snapclient (IOT) → hub TCP | Cho IOT | `--host` của snapclient = IP hub ở VLAN IoT [Nguồn L1]. `hubd` không quảng bá `_snapcast._tcp`, nên không phụ thuộc mDNS |
| Spotify Connect qua avahi | Điện thoại OWNER: mDNS → HTTP hub:8080 `/zc` | Cho OWNER → 5353/udp, 8080 | avahi chỉ OWNER (mục 3.4); có thể phải đổi `broadcast-filter` (mục 3.5) |
| `tuya-bridge` (`network_mode: host`) | Hub → IOT:6668 | Hub đi ra | Giữ dải IoT + reservation thì IP Tuya không đổi. Quét UDP 6667 vốn đã bị chặn |
| ESPHome OTA 3232 | Hub hoặc laptop OWNER → IOT:3232 (và 6053 nếu dùng API) | Cho OWNER → IOT tcp 3232 | Dùng IP tĩnh, vì mDNS không qua VLAN [Nguồn 69] |
| CBX báo cháy | Tủ (Wi-Fi IoT) hỏi DNS `cbx.vn` → hub; gửi UDP tới hub và chờ phản hồi | Cho IOT → 53 và cổng UDP của CBX (chưa biết) | dnsmasq `address=/cbx.vn/<IP hub IoT>` [Nguồn 23]; DNAT udp/53 từ IoT về hub phòng tủ ghi cứng DNS. Tủ phải chạy Wi-Fi, không 4G [Nguồn L3] |
| Telegram | Hub → internet (long polling) | Hub đi ra | Không đổi |
| NAS SMB 445 | `hubd` → NAS (OWNER) | Container đi ra OWNER | Cập nhật IP NAS mới |

### 3.9 Sửa Docker trên máy làm router

Đây là rủi ro kỹ thuật số 1. Docker mặc định bật `ip_forward` và đặt FORWARD = DROP; tài liệu Docker nói chính sách này "sẽ ngăn máy Docker làm router" [Nguồn 70]. Cổng publish được DNAT trước chuỗi INPUT nên **bỏ qua ufw** [Nguồn 70], và mặc định publish trên **mọi địa chỉ** của máy, kể cả WAN/PPPoE [Nguồn 71]. `hubd` đang publish 8080, 8443, 1704; mosquitto 1883; go2rtc 8555 [Nguồn L2].

Cách sửa [Đề xuất, chưa thử trên Debian 13]:
1. `/etc/docker/daemon.json`: `{"ip-forward-no-drop": true}`. Cần **Docker Engine ≥ 28.0.0**; bản cũ hơn không biết khoá này [Nguồn 22, 21].
2. Router tự bật forwarding (networkd `IPv4Forwarding=` hoặc sysctl.d) **trước** dockerd. Theo mô tả PR, nếu forwarding đã bật khi dockerd khởi động thì Docker không đổi chính sách FORWARD [Nguồn 21]. Tuỳ chọn ở bước 1 là chốt chặn thêm.
3. Biết giới hạn: tuỳ chọn này không mở cổng container chưa publish, và **không lọc cổng đã publish** [Nguồn 21, 72].
4. Luật router để trong một bảng riêng `table inet router`. **Không bao giờ `flush ruleset`**, vì lệnh đó xoá luôn bảng của Docker. File `/etc/nftables.conf` mặc định của Debian mở đầu bằng `flush ruleset` (chưa kiểm trên máy thật), phải thay.
5. Trong nftables, `accept` ở một base chain không phải quyết định cuối; `drop` thì có hiệu lực ngay [Nguồn 73]. Vì vậy chuỗi `forward` của router (policy drop) phải chủ động cho qua lưu lượng Docker: từ `docker0`/`br-*` đi ra, và gói đã DNAT (`ct status dnat`) từ đúng giao diện được phép, ví dụ `iifname "vlan40" tcp dport { 1883, 1704 } ct status dnat accept`. Ánh xạ cổng của hub là 1:1 nên lọc theo cổng đích sau DNAT vẫn đúng.
6. Chốt thêm: bind cổng publish vào IP tĩnh của hub ở từng VLAN (vd `"10.10.20.1:8443:8443"`) [Nguồn 71]. Không bind vào IP Tailscale, vì giao diện đó có thể lên sau Docker [Ước tính]. Hoặc dùng chuỗi `DOCKER-USER` chặn theo giao diện vào [Nguồn 74].
7. Bỏ ufw trên máy router: ba tầng luật trộn nhau rất khó đoán thứ tự.
8. Giữ backend iptables(-nft) của Docker. Backend nftables có từ 29.0.0 nhưng vẫn là thử nghiệm và không có `DOCKER-USER` [Nguồn 75].
9. Kiểm sau mỗi lần khởi động lại dockerd và mỗi lần reboot: ping ra internet từ một máy LAN trong lúc `systemctl restart docker`; quét cổng 1883, 8080, 8443, 1704, 8555 từ phía WAN và từ VLAN khách.

`tuya-bridge` chạy `network_mode: host` nên không qua NAT của Docker; chuỗi `input`/`output` của router lọc nó như dịch vụ máy chủ.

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

Nguồn: datasheet 320 Series và 310 Series [Nguồn 76, 77].

- Cổng MiniPC không có PoE. Cần **switch PoE+ (802.3at) quản lý được, có VLAN**, hoặc injector 30 W như AP-POE-ATSR [Nguồn 78].
- Switch 8 cổng PoE+ ngân sách ≥ 120 W đủ cho vài AP trộn 315/325 [Ước tính].
- Switch PoE phải nằm trên mạch backup inverter cùng MiniPC, nếu muốn Wi-Fi còn khi mất điện.

### 4.2 Các bước (chủ nhà hoặc thợ làm sau)

1. **Kiểm kê và đọc nhãn từng AP.**
   - `AP-315`/`AP-325` là bản cần controller; `IAP-315`/`IAP-325` là bản Instant [Nguồn 76, 77].
   - Hậu tố miền tần số: `-RW`, `-US`, `-JP`, `-IL`. Miền này **ghi cứng, không đổi được** (diễn đàn, 2013) [Nguồn 79]. Việt Nam chỉ dùng bản RW. Bản US và RW **không chung cụm được** [Nguồn 80].
   - SKU đuôi `CM` (JW327ACM, JW813ACM) hết hỗ trợ sớm hơn (mục 1).
   - Ghi số serial (cũng là mật khẩu mặc định).
2. **Dựng bàn thử cô lập.** AP cắm vào VLAN 10 với **internet bị chặn**. IAP vừa reset sẽ gọi Activate, và có thể bị chuyển về Aruba Central của chủ cũ (diễn đàn) [Nguồn 81]. Chặn internet ở router là cách rẻ và bền. Tên máy chủ Activate cụ thể và cú pháp `activate-disable` chưa kiểm.
3. **Reset hoặc chuyển đổi.**
   - IAP: giữ nút reset trong lúc cấp điện để về mặc định [Nguồn 76]. Từ Instant 8.5.0.0, đăng nhập mặc định là `admin` / số serial của AP; có người báo phải viết hoa (trích tìm kiếm) [Nguồn 82].
   - AP bản controller: cách HPE công nhận là lệnh `ap convert` trên controller AOS ≥ 8.6; nhân viên HPE nói chỉ dùng cho lab và AP đã chuyển không được hỗ trợ (diễn đàn) [Nguồn 83, 84]. Cách nạp qua APBoot/TFTP không cần controller chỉ có trong bài cộng đồng, các nguồn mâu thuẫn (diễn đàn) [Nguồn 85].
   - **Không ghi lại CCODE** bằng `proginv` để đổi miền tần số: vòng qua khoá pháp quy, rủi ro pháp lý ở Việt Nam [Đề xuất].
   - Danh sách nước của bản RW có "VN" hay không: chưa kiểm.
4. **Chốt firmware.**
   - AP-325 dừng ở 8.10.x; AP-315 lên tới 8.13.x [Nguồn 17, 18]. Instant 8.11 bỏ 320 Series (trích tìm kiếm) [Nguồn 86]. Các model khác nhau chung cụm được nếu cùng phiên bản (diễn đàn) [Nguồn 87], nên **cụm trộn 315 + 325 kẹt ở 8.10.x**.
   - Ghim ở bản 8.10.0.x mới nhất đã vá. HPESBNW05026 (3/2026) sửa ở 8.10.0.22; CVE-2026-23812 cần 8.10.0.23 [Nguồn 88]. Một trang bên thứ ba ghi 8.10.0.23 ngày 2026-08-10, chưa đối chiếu HPE [Nguồn 89]. HPESBNW05049 (5/2026) có ảnh hưởng 8.10, chưa lấy được bản sửa [Nguồn 90]: đọc trước khi chốt.
   - **Không chạy 8.6, 8.7, 8.8, 8.9, 8.11**: đã hết bảo trì, HPE không vá [Nguồn 88, 91].
   - Hạn: AP-325 hết hỗ trợ 2027-07-31, AP-315 2028-12-31 [Nguồn 17, 18]. Cụm trộn còn khoảng 9 tháng hỗ trợ của hãng. Ngày hết hỗ trợ phần cứng không đồng nghĩa với cam kết vá 8.10 tới ngày đó. Chưa tìm được ngày ngừng bảo trì chính thức của 8.10: bảng EoL phần mềm của HPE không hiện dòng nào khi xem ẩn danh [Nguồn 92].
   - Một số AP-315 có APBoot 1.5.5.4 nạp bản mới báo "Image is too big"; nhân viên HPE nói không nên nâng APBoot ngoài hiện trường (diễn đàn) [Nguồn 93]. Tải firmware cũ có thể cần đăng ký hoặc hợp đồng (diễn đàn) [Nguồn 94].
5. **Dựng cụm Instant.**
   - Một AP làm Virtual Controller (VC) và tự phân phối cấu hình cho các AP khác trong mạng [Nguồn 76]. Nếu VC hỏng, AP khác tự nhận vai trò [Nguồn 95]. VC không cần giấy phép; chỉ Central mới cần (nguồn cũ 2012–2019) [Nguồn 95].
   - Cụm kiểm định 128 AP, 2.048 client (diễn đàn trích VRD) [Nguồn 96]; nhà 3 tầng còn xa giới hạn.
   - Đặt: IP VC tĩnh trong VLAN 10, mã nước, mật khẩu admin mới riêng từng nhà, NTP và DNS = hub.
6. **SSID và VLAN.** Mọi SSID dùng chế độ cấp IP "Network assigned" với VLAN tĩnh; **không dùng "Virtual Controller managed"**, vì chế độ đó tạo mạng NAT riêng trên AP và giấu client khỏi hub (trích tìm kiếm) [Nguồn 97].

   | SSID | VLAN | Băng tần | Bảo mật | 802.11r/k/v | Cách ly | `broadcast-filter` |
   |---|---|---|---|---|---|---|
   | Nhà | 20 | 5 GHz ưu tiên, có 2,4 GHz | WPA2 hoặc WPA2/WPA3 | Bật r, k, v | Không | ARP; thử `Unicast-ARP-Only` nếu không thấy loa |
   | IoT | 40 | **Chỉ 2,4 GHz** | **WPA2-PSK**, PMF optional, không chế độ chuyển tiếp WPA3 | **Tắt 802.11r** | Không | ARP; đổi nếu cần mDNS |
   | Khách | 30 | 2,4 + 5 GHz | WPA2-PSK in ở quầy | Tắt r | `deny-inter-user-bridging`, `deny-local-routing` | ARP |

   - Lý do SSID IoT: ESP32 chỉ hỗ trợ 802.11r khi firmware bật và chỉ FT qua không khí [Nguồn 98]; PMF mặc định của ESP-IDF là optional [Nguồn 99]; bật 802.11r trên SSID chuyển tiếp WPA3 hay gây lỗi kết nối mã 43 [Nguồn 100]. Node ESPHome, Tuya đứng yên, FT không lợi gì.
   - Instant 8.10 có hỗ trợ FT với PSK hay chỉ 802.1X: chưa kiểm. Thử trên SSID Nhà.
   - Cách ly khách trên AP không chặn khách tới máy có dây; phần đó do VLAN và tường lửa hub lo (diễn đàn) [Nguồn 101]. Cách ly làm hỏng AirPlay/Chromecast trên SSID đó, chấp nhận được với khách.
   - Theo AGENTS.md: cách ly khách, `per-user-bandwidth-limit`, captive portal là tính năng có sẵn của Instant [Nguồn 102]; dùng của AP, không dựng lại trong `hubd`. Cú pháp giới hạn băng thông trên 8.10 chưa kiểm.
   - Cổng switch tới AP: trunk, native VLAN 10, tag 20/30/40.
7. **Bật REST API trên VC.** Từ CLI của VC: `allow-rest-api`, `end`, `commit apply`; cổng HTTPS 4343 [Nguồn 103]. API tắt mặc định; chỉ chạy trên AP đang làm VC; đăng nhập bằng POST JSON trả về `sid` dùng cho mọi lệnh sau; 8.12 hỗ trợ cả cụm và AP đơn (trích tìm kiếm) [Nguồn 104, 105]. Danh sách endpoint đầy đủ chưa đọc được (403); người làm `hubd` cần tải REST API Guide 8.10 về đọc trước.
8. **Tự động hoá từ `hubd`** (chi tiết mục 6.4). Bước 1–7 là việc tay một lần cho mỗi AP; không có zero-touch khi không dùng Central.
9. **Trước 2027-07-31:** quyết định cho AP-325 nghỉ hoặc tách cụm. Hướng gợi ý: AP-315 lên 8.12/8.13 thành một cụm. Tách hai cụm bằng hai VLAN quản trị khác nhau là cách thường dùng, nhưng chưa kiểm trong tài liệu chính thức.

### 4.3 Mesh, OpenWrt và đồ cũ

- **Mesh:** cả hai dòng có mesh. Instant chỉ dùng radio 5 GHz làm đường trục, chung với client; giới hạn 2 bước nhảy và 8 điểm mesh mỗi portal (diễn đàn) [Nguồn 106]. [Đề xuất]: kéo dây mọi AP về switch PoE; mesh chỉ để dự phòng cho một AP.
- **OpenWrt trên AP-325:** đã có hỗ trợ trong nhánh ipq806x (PR #20738, áp lại 2026-06-16). Phải nạp APBoot đã vá qua cổng console mức RS-232; bootloader vá vẫn chạy được firmware gốc nên quay lại được [Nguồn 107]. Chưa kiểm có trong bản stable nào. **AP-315 không có bản OpenWrt** (chỉ có luồng diễn đàn 2022–2023) [Nguồn 108]. Kết luận [Đề xuất]: không dùng OpenWrt cho AP trong sản phẩm; có thể là việc thử trên bàn cho AP-325 sau 2027-07-31.
- **Đồ cũ, lỗi thường gặp:** mua nhầm bản controller; bản US; AP còn gắn Central của chủ cũ, reset xong vẫn bị kéo về; APBoot cũ trên AP-315. Cách gỡ khoá Central là người bán huỷ gán hoặc HPE hỗ trợ khi có giấy tờ sở hữu (diễn đàn) [Nguồn 81]. Chỉ mua thêm IAP-xxx-RW.
- **Bảo mật:** dịch vụ quản trị của Instant (web, SSH, PAPI UDP 8211, REST 4343) có nhiều CVE nghiêm trọng [Nguồn 91, 88]. Chỉ máy quản trị ở OWNER được vào VLAN 10.

## 5. Phần cứng MiniPC gợi ý

### 5.1 CPU

Mọi chip Alder Lake-N/Twin Lake đã xem đều có **1 kênh RAM, tối đa chính thức 16 GB**, AES-NI, VT-x, VT-d, Quick Sync [Nguồn 109, 110].
- **N150 (4 nhân, 6 W, ra quý 1/2025) [Đề xuất]:** đủ cho router, `hubd`, mosquitto, go2rtc ghi hình chỉ chép luồng (không chuyển mã), `voiced`.
- N100: cùng hạng, đời trước.
- i3-N305 / Core 3 N355 (8 nhân, 15 W) [Nguồn 111]: chỉ khi có kế hoạch Frigate/OpenVINO hoặc STT nặng; hộp không quạt sẽ nóng hơn.
- Tải CPU của go2rtc khi ghi 10 luồng 4 Mbit/s trên N150: chưa đo.

### 5.2 Hộp máy

- **Protectli VP2430/VP2430e (N150, 4×i226-V):** tài liệu tốt nhất. 1 khe DDR5, 1 M.2 NVMe, ổ 2,5″ SATA bên trong (**phải bỏ tản nhiệt lớn**), không có chỗ ổ 3,5″, TPM, console nối tiếp, BIOS AMI hoặc coreboot [Nguồn 112]. Nguồn 12 V 5 A, tối đa 45 W, chạy −10…50 °C; VP2430e giá niêm yết 419 USD (chưa rõ cấu hình) [Nguồn 113].
- **CWWK/Topton N100/N150 4×i226-V:** rẻ hơn nhưng tài liệu mỏng. STH đo bản N100: nguồn 12 V. Bình luận dưới bài: đời này bỏ cổng console, IOMMU tắt mặc định, máy treo tới khi tắt C-state (diễn đàn) [Nguồn 114]. Phải kiểm từng listing: nguồn SATA, tuỳ chọn tự bật khi có điện, watchdog.
- **Watchdog phần cứng:** không hãng nào trong nhóm có tài liệu. Đường khả dĩ là driver `iTCO_wdt` của Intel, chưa kiểm cho các bo này.

### 5.3 i226-V: bước kiểm khi nhận máy

Hai lớp lỗi khác nhau [Nguồn 115, 116, 117]:
- **ASPM/L1 làm treo hoặc rớt NIC.** Kernel đã tắt L1.2 cho I226 từ **v6.16** (commit `0325143b59c6`, không có trong v6.15). Debian 13 dùng kernel 6.12; có backport hay không chưa kiểm. Tháng 9/2025 vẫn có báo cáo trên Debian 13 (6.12.41): NIC biến mất sau lúc rảnh, Intel trả lời đây là chuyện nền tảng/BIOS. Bài viết 8/2026 trên N150 (6.12.90) chữa bằng `pcie_aspm=off intel_idle.max_cstate=1` hoặc tắt ASPM trong BIOS (blog).
- **NVM cũ (≤ 2.17) rớt link khi bật EEE,** sửa ở NVM 2.25+ (bảng cộng đồng, không chính thức) [Nguồn 118]. Protectli: máy xuất xưởng thường ở 2.17, đã kiểm bản 2.27+, nhưng file NVM Intel không phát hành công khai và có rủi ro hỏng NIC khi nạp [Nguồn 119].
- i225-V: tránh stepping trước B3 (diễn đàn) [Nguồn 120].

| Bước kiểm khi nhận [Đề xuất] | Cách làm | Đạt khi |
|---|---|---|
| Đúng chip | `lspci`, ảnh bo mạch | 4 cổng đều i226-V |
| Ghi NVM | `ethtool -i <if>` | Ghi lại phiên bản; không nạp nếu chưa thấy rớt link |
| Tắt ASPM | BIOS (ASPM, L1 substates) + `pcie_aspm=off` | `lspci -vv` báo ASPM tắt |
| Tắt EEE | `ethtool --set-eee <if> eee off` | `ethtool --show-eee` báo tắt (các nguồn mâu thuẫn về mặc định) |
| Chạy tải | iperf qua cả 4 cổng nhiều giờ | Không rớt link |
| Rảnh rồi tải | Để rảnh qua đêm rồi chạy tải | Không có `igc: Failed to read reg` trong journal |
| Cảnh báo | Theo dõi journal tìm `Failed to read reg` và link down | Có cảnh báo về dashboard |

Nhiệt và ASPM kéo hai chiều: ASPM bật giảm điện và nhiệt (diễn đàn) [Nguồn 121], nhưng là thứ làm treo i226. Tắt ASPM rồi thêm quạt 92–120 mm thổi qua tản nhiệt [Đề xuất].

### 5.4 RAM

| Cấu hình | Dùng cho | Lý do |
|---|---|---|
| **4 GB** | Hub Center thương mại: router + `hubd` + mosquitto + `tuya-bridge`, ít camera, **không bật `voiced`** | Router Debian vài chục MiB [Ước tính, chưa đo]. Với OPNsense, VyOS, Proxmox thì 4 GB không đủ (mục 2) |
| 8 GB | Tối thiểu cho nhà chủ: `voiced` (615–860 MiB) + 10 camera ghi hình | Trạng thái ổn định khoảng 3–4 GB [Ước tính, chưa đo] |
| **16 GB** | **Khuyên cho nhà chủ** | Một khe RAM, nâng sau là thay thanh. Còn chỗ page cache cho ghi liên tục, Frigate sau này. 16 GB là mức tối đa chính thức của Intel; Protectli đã thử 64 GB [Nguồn 112] |

- Giá DDR5 SO-DIMM 2026 khoảng gấp 6 lần năm trước, thiếu hàng tới 2027 (theo một hãng laptop) [Nguồn 122]. Mua một lần, mua kèm máy.
- Bảo vệ router khi thiếu RAM [Đề xuất]: `router.slice` có `MemoryMin=` cho networkd, pppd, dnsmasq, nftables; `mem_limit` cho `voiced` trong Compose [Nguồn 1].

### 5.5 Ổ ghi hình (không phải ổ hệ thống)

10 camera × 4 Mbit/s = 432 GB/ngày ≈ 158 TB/năm [Ước tính: 0,5 MB/s mỗi camera]. Ổ WD Purple 1–6 TB và SkyHawk định mức 180 TB/năm; WD Purple 8–18 TB định mức 360 TB/năm [Nguồn 123, 124]. Mức ghi 10 camera đã gần 88% định mức ổ ≤ 6 TB, chưa tính đọc lại.

| Số camera | GB/ngày | 4 TB giữ được | 8 TB giữ được |
|---|---|---|---|
| 4 | 172,8 | 23 ngày | 46 ngày |
| 6 | 259,2 | 15 ngày | 31 ngày |
| 10 | 432 | 9,3 ngày | 18,5 ngày |

[Ước tính: số thập phân, chưa trừ phần định dạng.] **[Đề xuất]: 8 TB 3,5″ dòng giám sát cho 10 camera; 4 TB cho 4–6 camera.** Ổ hệ thống NVMe chỉ chứa OS, container, SQLite. Gắn ổ video với `nofail` để router vẫn khởi động khi ổ hỏng.

**Chưa có hộp N100-class 4×i226-V nào được xác nhận có nguồn cho ổ 3,5″ bên trong.** Các phương án:

| Phương án | Ổ | Được | Mất / rủi ro |
|---|---|---|---|
| A. Hộp 4 cổng (vd VP2430) + ổ 2,5″ bên trong | 2,5″ | Gọn, một khối | Phải bỏ tản nhiệt lớn [Nguồn 112]; không tìm thấy dòng ổ giám sát 2,5″ nào; chỉ hợp ≤ 4 camera, giữ vài ngày |
| B. Hộp 4 cổng + hộp ổ 3,5″ USB có nguồn riêng | 3,5″ | Hộp máy có tài liệu tốt; dễ thay ổ | UAS reset dưới tải là lỗi kernel đã biết [Nguồn 125]; reset hay xảy ra khi nhiều ổ cùng truy cập (diễn đàn) [Nguồn 126]. Quirk `usb-storage.quirks=VID:PID:u` có người nói chỉ làm lỗi chậm lại. Thêm một cục nguồn |
| C. Bo mini-ITX 4×i226-V có SATA + ổ 3,5″ trong vỏ nhỏ | 3,5″ trên cổng SATA gốc | SATA bên trong, không qua USB | Xem dưới bảng |
| D. CWWK N150-K (2×i226-V, 6 SATA) + switch VLAN | 3,5″ | Bo N150 đang bán, 287,71–306,22 USD [Nguồn 127] | Chỉ 2 cổng: mất cổng cứu hộ và cổng dự phòng; chưa kiểm |

Chi tiết phương án C:
- Bo có tài liệu tốt nhất là **Topton N5105/N6005** (2022): 4×i226-V, 6 SATA (5 cổng qua JMB585), 2 NVMe, 2 khe DDR4, nguồn ATX 24+4 chân, có tự bật khi có điện; giá 195,76–472,18 USD tuỳ cấu hình [Nguồn 128]. Một bài đánh giá Đức nói chip mạng đổi theo phiên bản bo (trích tìm kiếm) [Nguồn 129]. Có nguồn nói chỉ 2 cổng SATA đi từ CPU (trích tìm kiếm) [Nguồn 130]. CPU chậm hơn N100/N150.
- Bản N100/N305 4×i226-V + 6 SATA: trang sản phẩm CWWK **đã chuyển về trang chủ** ngày 2026-10-31; hiện chủ yếu do người bán thứ ba bán [Nguồn 131]. Có listing ghi phải cắm cả 24 + 4 chân (trích tìm kiếm) [Nguồn 132].
- Nguồn: bo dùng ATX 24+4 chân nên một jack 12 V không đủ. Dùng DC-ATX/picoPSU với cục 12 V 8–10 A (ổ 3,5″ lúc quay lên cần ~1,8 A ở 12 V [Nguồn 124]), hoặc nguồn SFX trong vỏ lớn hơn chút [Ước tính].
- Vỏ: ví dụ Chieftec IX-03B-OP, 220×197×63 mm, chứa 1 ổ 3,5″ + 1 ổ 2,5″ với bộ MK-35DV, có tuỳ chọn nguồn DC-DC [Nguồn 133]. Chưa kiểm khe sau có vừa 4 cổng RJ45 chồng không.
- Chỉ mua listing có **ảnh thấy rõ 4 chip i226-V** và ghi rõ đầu vào nguồn, đầu ra nguồn SATA. Cắm ổ ghi hình vào cổng SATA gốc, không qua JMB585. Người mua bo CWWK 2 cổng báo đầu ra 4 chân không đủ nuôi ổ SATA (trích tìm kiếm) [Nguồn 134].

### 5.6 Nguồn và mạch dự phòng

- Hộp N100 4×i226-V đo được ~10,5–12 W lúc rảnh, 22–23 W lúc đỉnh [Nguồn 135]. Cộng ổ 3,5″ và quạt: ~17–32 W ổn định [Ước tính].
- Switch PoE cũng trên mạch backup: mỗi AP-325 tới 20 W [Nguồn 76], cộng camera PoE.
- Tất cả chạy 12 V DC. Nếu thời gian chuyển mạch của Deye quá lâu cho máy, thêm UPS DC 12 V hoặc LiFePO4 mini sau mạch Deye. Thời gian chuyển của Deye chưa tra.

### 5.7 Cài đặt BIOS [Đề xuất]

1. **Tự bật khi có điện lại** ("After Power Failure", "Restore on AC Power Loss" = Power On) [Nguồn 136]. Một số máy giấu mục này; kiểm từng model.
2. **ASPM và L1 substates: Off** (mục 5.3).
3. C-state: để mặc định; nếu treo thì giới hạn.
4. VT-d: không cần khi Debian chạy trực tiếp; chỉ Proxmox mới cần.
5. Watchdog: bật nếu BIOS có.
6. Ghi lại phiên bản BIOS; chỉ nâng khi có lý do.

## 6. Đường cấu hình từ hubd

Cả mục này là [Đề xuất], chưa dựng thử.

### 6.1 Nguyên tắc

- Cấu hình router **không phụ thuộc `hubd` đang chạy**. `hubd` ghi trạng thái mong muốn; dịch vụ máy chủ áp dụng; cấu hình áp dụng gần nhất giữ nguyên khi `hubd` chết [Đề xuất].
- **Không thêm container.** Không giao `CAP_NET_ADMIN` hay `network_mode: host` cho `hubd`. `hubd` không cần quyền root trên máy chủ.

### 6.2 DHCP tĩnh và tên DNS: ghi file

- dnsmasq chạy với `--dhcp-hostsdir=<thư mục A>` và `--hostsdir=<thư mục B>`. Hai thư mục bind-mount ghi được vào `hubd`. Mỗi thiết bị một file.
- `--dhcp-hostsdir`: file mới hoặc sửa được đọc tự động, không cần SIGHUP. Bản ghi bị xoá hoặc bị thay **còn tới khi SIGHUP** [Nguồn 23].
- `--hostsdir`: thêm, sửa, xoá đều tự xử lý [Nguồn 23].
- Để xoá hoặc đổi DHCP tĩnh mà `hubd` không cần gửi tín hiệu: một unit `.path` của systemd theo dõi thư mục A, kích một service chạy `systemctl kill -s HUP dnsmasq.service` [Đề xuất, chưa thử].
- Danh sách thiết bị: mount file lease của dnsmasq chỉ đọc vào `hubd`.
- CBX: dòng `address=/cbx.vn/<IP hub IoT>` cố định trong cấu hình dnsmasq lúc cài [Nguồn 23, L3].
- Camera: reservation cho camera nằm trong dải CAM, nên `hubd` điền sẵn `camera.lan_cidr` [Nguồn L5].

### 6.3 VLAN và tường lửa: cố định theo ảnh hệ điều hành

- File `.netdev`/`.network` của systemd-networkd (VLAN, IP hub, masquerade) [Nguồn 46] và bảng `inet router` của nftables cài cùng ảnh OS, theo bảng VLAN mục 3.1. Đổi tay hiếm, qua bản cập nhật.
- Chỗ cần thay đổi lúc chạy dùng **tập tên (named set)** của nftables, ví dụ `iot_cloud_allowed`: phần tử thêm, bớt bất cứ lúc nào [Nguồn 27].
- **Về sau, khi cần thì mới làm:** một dịch vụ nhỏ trên máy chủ (systemd, không phải container) nhận một tập thao tác đóng qua Unix socket mount vào `hubd`: thêm/bớt thiết bị trong tập có sẵn, mở/đóng nhóm cổng định sẵn. Dịch vụ kiểm hợp lệ, áp dụng có hẹn giờ, và tự quay lại nếu `hubd` không xác nhận còn kết nối, giống commit-confirm của VyOS [Nguồn 28] + [Đề xuất]. Dịch vụ này không nhận luật nftables tuỳ ý.

### 6.4 Aruba: gọi thẳng từ `hubd`

- `hubd` gọi REST API của VC: `https://<IP VC>:4343`, đăng nhập lấy `sid`, thao tác, đăng xuất [Nguồn 104]. Dùng `net/http` của thư viện chuẩn Go. Chứng chỉ của AP tự ký: ghim chứng chỉ, không tắt kiểm tra.
- Dự phòng cho phần REST thiếu: SSH CLI (`wlan ssid-profile …`, `commit apply`) [Nguồn 102]. Gói `golang.org/x/crypto/ssh` thuộc module đã có trong `go.mod` (đang là phụ thuộc gián tiếp) [Nguồn L9].
- Việc nên tự động hoá [Đề xuất]: đọc danh sách AP và client cho dashboard; đổi mật khẩu SSID khách theo lịch; bật/tắt SSID. Không tự động hoá bước dựng ban đầu (mục 4.2 bước 1–7).
- Thư viện tham khảo: `aioarubainstant` (6/2026, chỉ giám sát) [Nguồn 103], `instantpy` (8.6, cấu hình đang làm dở) [Nguồn 137]. Không cần dùng; đọc để biết hình dạng API.
- Gọi VC chỉ từ IP hub ở VLAN 10; tài khoản dùng cho `hubd` lưu trong kho cài đặt như các bí mật khác.

### 6.5 Cập nhật từ xa

- Pilot: Debian 13 + vá bảo mật tự động (cấu hình `unattended-upgrades` chưa tra) + image container ký sẵn [Nguồn L8].
- Sản phẩm: RAUC A/B, dữ liệu router và `hubd` ở phân vùng riêng [Nguồn 11]. Lên lịch cập nhật ngoài giờ mở quán.

## 7. Rủi ro

| Rủi ro | Mức | Cách giảm |
|---|---|---|
| Cập nhật hoặc reboot hub làm cả nhà và quán mất mạng | Cao | A/B có tự quay lui; lịch ngoài giờ quán; giữ router cũ làm dự phòng |
| Docker FORWARD DROP chặn định tuyến; cổng publish lộ ra WAN | Cao | `ip-forward-no-drop`, lọc `ct status dnat` theo giao diện, quét cổng từ WAN sau mỗi cập nhật (mục 3.9) |
| i226-V treo hoặc rớt link, mất cả internet lẫn ghi hình | Cao | Bước kiểm khi nhận (mục 5.3); ASPM, EEE tắt; tự bật khi có điện; watchdog nếu có |
| Bộ luật nftables sai, tự khoá mình ra ngoài | Trung bình | Cổng cứu hộ số 3; hẹn giờ tự quay lại khi đổi luật |
| Thiếu RAM, OOM giết dịch vụ router | Trung bình | `router.slice` `MemoryMin=`; `mem_limit` cho `voiced`; 16 GB cho nhà chủ |
| AP-325 hết hỗ trợ 2027-07-31; 8.10 không có ngày ngừng vá công bố | Trung bình | Ghim bản vá mới nhất; cô lập VLAN 10; kế hoạch cho AP-325 nghỉ |
| AP cũ sai loại (controller, US) hoặc còn khoá Central | Trung bình | Kiểm kê trước; chặn internet VLAN 10; chỉ mua IAP-RW |
| Lỗ hổng dịch vụ quản trị Instant | Trung bình | Chỉ OWNER quản trị vào được VLAN 10 |
| Dải IoT `192.168.1.0/24` trùng LAN của ONT | Trung bình | ONT bridge + PPPoE, hoặc đổi dải ONT |
| ESP32 không vào được SSID có FT hoặc WPA3 chuyển tiếp | Trung bình | SSID IoT riêng: WPA2-PSK, tắt 802.11r |
| HDD qua USB bị reset; mức ghi gần định mức ổ | Trung bình | SATA bên trong hoặc bridge đã thử; ổ 8 TB 360 TB/năm; `nofail`; cảnh báo |
| Hộp không quạt quá nóng trong quán | Trung bình | Quạt 92–120 mm, chỗ thoáng |
| PPPoE với networkd không có sẵn; route mặc định sai sau khi `ppp0` lên (diễn đàn, cũ) | Thấp | Thử trên máy thật trước ngày chuyển |
| CGNAT chặn WireGuard | Thấp | Tailscale |
| mDNS không tới điện thoại vì `broadcast-filter` | Thấp | `Unicast-ARP-Only` trên SSID Nhà, IoT |
| iNIX tự viết giao diện router, không có hỗ trợ của hãng | Trung bình | Giữ tập tính năng tối thiểu: WAN, SSID/VLAN, danh sách thiết bị, cách ly khách, truy cập từ xa, trạng thái cập nhật |

## 8. Câu hỏi chủ nhà cần chốt

1. **Nhà mạng nào? ONT có chạy bridge được không? PPPoE hay DHCP? IPv4 công khai hay CGNAT?** Mặc định: ONT bridge, PPPoE trên MiniPC; truy cập từ xa bằng Tailscale nếu CGNAT.
2. **Hệ điều hành router: chốt Debian 13?** Mặc định: có. OpenWrt x86 chỉ khi cần LuCI và chấp nhận không rollback.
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

## 9. Nguồn

Tệp nội bộ (đọc, không sửa):

- L1. `README.md` của `hubd` (snapclient `--host`, cổng 1704)
- L2. `docker-compose.yml` của `hubd` (cổng publish 1883, 8080, 8443, 1704, 8555; `tuya-bridge` `network_mode: host`)
- L3. `docs/2026-10-26-trung-tam-dieu-khien-nha-design.md`, mục 17 (CBX: `cbx.vn` ghi cứng, UDP, chờ phản hồi)
- L4. `docs/superpowers/specs/2026-10-29-camera-bao-dong-telegram-design.md` (dò camera bằng quét unicast, ổ `/srv/hubd-video`)
- L5. `camscan.go`, commit `8116c18` trên nhánh camera (chưa vào `master`): `camera.lan_cidr`, tối đa /24, cổng 80/8080/2020
- L6. `firmware/secrets.example.yaml`, `firmware/README.md` (`mqtt_broker: "192.168.1.254"`)
- L7. `avahi/spotify-connect.service` (`_spotify-connect._tcp` cổng 8080)
- L8. `inix-smarthome/research/2026-10-27-giai-phap-thuong-mai.md`, ngoài kho `hubd` (H8: OS A/B RAUC; pilot Debian/Ubuntu LTS; relay Hub Center)
- L9. `go.mod` của `hubd` (`golang.org/x/crypto` gián tiếp)

Nguồn ngoài:

1. systemd.resource-control(5), systemd 262 — https://www.freedesktop.org/software/systemd/man/latest/systemd.resource-control.html
2. VyOS 1.5, Installation — https://docs.vyos.io/en/1.5/installation/install.html
3. OPNsense, Hardware sizing — https://docs.opnsense.org/manual/hardware.html
4. Proxmox VE, System Requirements — https://pve.proxmox.com/wiki/System_Requirements (trang sửa lần cuối 11/2024)
5. Diễn đàn OPNsense, Docker in the OPNsense environment — https://forum.opnsense.org/English_Forums/General_Discussion/Docker_in_the_OPNsense_environment (diễn đàn, 2019)
6. VyOS docs, Containers — https://docs.vyos.io/en/latest/configuration/container/index.html
7. OpenWrt wiki, Docker host — https://openwrt.org/docs/guide-user/virtualization/docker_host
8. Diễn đàn OpenWrt, Docker containers can not communicate with each other (2026) — https://forum.openwrt.org/t/docker-containers-can-not-communicate-with-each-other/249623 (diễn đàn)
9. Debian wiki, LTS — https://wiki.debian.org/LTS
10. Freexian, Extended LTS — https://www.freexian.com/lts/extended/
11. Home Assistant developer docs, OS update system (RAUC) — https://developers.home-assistant.io/docs/operating-system/update-system
12. Debian, Trademark policy — https://www.debian.org/trademark
13. Canonical, Intellectual property rights policy — https://canonical.com/legal/intellectual-property-policy
14. OpenWrt wiki, OpenWrt on x86 — https://openwrt.org/docs/guide-user/installation/openwrt_x86
15. computingforgeeks, đo OpenWrt 25.12.5 x86-64 trong VM — https://computingforgeeks.com/lightweight-linux-distros-iot-old-hardware/ (bên thứ ba)
16. OPNsense, API reference — https://docs.opnsense.org/development/api.html
17. HPE, Product End of Life: 320 Series Campus Access Points — https://networkingsupport.hpe.com/notification/product-eol/Tm90aWZpY2F0aW9uOjEyNDg3 (xem 2026-10-31)
18. HPE, Product End of Life: 310 Series Campus Access Points — https://networkingsupport.hpe.com/notification/product-eol/Tm90aWZpY2F0aW9uOjEyNDg0 (xem 2026-10-31)
19. Aruba, EOS Notice 320 Series Campus APs v1.2 (2021, đã bị thay) — https://asp-documents.arubanetworks.com/portals/0/el/EOS_Notice_320_Series_Campus_APs.pdf
20. Park Place, EOSL JW186A (ngày cũ) — https://www.parkplacetechnologies.com/eosl/hpe/jw186a/ (bên thứ ba, đã lỗi thời)
21. moby/moby PR #48594 — https://github.com/moby/moby/pull/48594
22. moby v28.0.0, daemon/config/config_linux.go — https://raw.githubusercontent.com/moby/moby/v28.0.0/daemon/config/config_linux.go
23. dnsmasq man page — https://thekelleys.org.uk/dnsmasq/docs/dnsmasq-man.html
24. OpenWrt wiki, ubus — https://openwrt.org/docs/techref/ubus
25. Netgate docs, pfSense minimum requirements — https://docs.netgate.com/pfsense/en/latest/hardware/minimum-requirements.html
26. pfrest, REST API cho pfSense — https://pfrest.org/ (cộng đồng)
27. nft(8) man page — https://www.netfilter.org/projects/nftables/manpage.html
28. VyOS docs, HTTP API — https://docs.vyos.io/en/latest/automation/vyos-api.html
29. OpenWrt 25.12.0 release notes — https://openwrt.org/releases/25.12/notes-25.12.0
30. OpenWrt, Trademarks — https://openwrt.org/trademark
31. OPNsense 26.7 release notes — https://docs.opnsense.org/releases/CE_26.7.html
32. OPNsense, Snapshots — https://docs.opnsense.org/manual/snapshots.html
33. OPNsense, Legal guidelines — https://opnsense.org/legal-guidelines/
34. pfSense, Release schedule — https://doc.pfsense.org/development/release-schedule.html
35. pfSense, Netgate online installer — https://doc.pfsense.org/install/netinstaller.html
36. Netgate docs, Can I sell pfSense software — https://docs.netgate.com/pfsense/en/latest/general/can-i-sell-pfsense.html
37. Netgate blog, pfSense Plus TAC Lite 129 USD/năm — https://www.netgate.com/blog/netgate-pfsense-plus-tac-lite-available-for-129-per-year
38. GNU GPL FAQ — https://www.gnu.org/licenses/gpl-faq.html
39. Proxmox VE, Pricing — https://www.proxmox.com/en/products/proxmox-virtual-environment/pricing
40. Proxmox VE, Package Repositories — https://pve.proxmox.com/wiki/Package_Repositories
41. Proxmox, Media kit (thương hiệu) — https://proxmox.com/en/about/company-details/media-kit
42. VyOS blog, VyOS 1.5.0 GA — https://blog.vyos.io/vyos-1.5.0-ga-release
43. VyOS docs, Update VyOS — https://docs.vyos.io/en/latest/installation/update.html
44. VyOS, EULA — https://vyos.io/eula (trích tìm kiếm, trang trả 403)
45. OpenWrt 25.12.5 release notes — https://openwrt.org/releases/25.12/notes-25.12.5
46. systemd.network(5) — https://www.freedesktop.org/software/systemd/man/latest/systemd.network.html
47. colmbuckley, PPPoE + systemd-networkd (gist) — https://gist.github.com/colmbuckley/fc8b9c6349b322a949e0d0b0af400d41 (cộng đồng)
48. Debian packages, tìm libdhcp_host_cmds.so trong trixie — https://packages.debian.org/search?searchon=contents&keywords=libdhcp_host_cmds.so&mode=filename&suite=trixie&arch=any
49. Firewalla help center (chạy Ubuntu) — https://help.firewalla.com/hc/en-us/articles/360007345553
50. Bản sao ghi chú phát hành UniFi OS 6.x (Debian trixie) — https://ubiquiti-networks-forum.de/board/thread/15133-beta-unifi-os-dream-machines-6-x-x/ (bên thứ ba)
51. Diễn đàn Proxmox, i226-V passthrough gây lỗi AER và rớt link — https://forum.proxmox.com/threads/intel-i226-v-2-5gbe-pcie-passthrough-causes-host-pcie-aer-errors-and-link-flap-on-vm-boot-pve-8-2.186325/ (diễn đàn)
52. NSA, Best Practices for Securing Your Home Network (2/2023) — https://media.defense.gov/2023/Feb/22/2003165170/-1/-1/0/CSI_BEST_PRACTICS_FOR_SECURING_YOUR_HOME_NETWORK.PDF (trích tìm kiếm)
53. avahi-daemon.conf(5), avahi master — https://github.com/avahi/avahi/blob/master/man/avahi-daemon.conf.5.xml.in
54. Spotify, Zeroconf API — https://developer.spotify.com/documentation/commercial-hardware/implementation/guides/zeroconf
55. Debian avahi 0.8-18 NEWS — https://sources.debian.org/src/avahi/0.8-18/docs/NEWS
56. vyos.dev T9266, mDNS repeater phát gói dị dạng — https://vyos.dev/T9266
57. ESPHome, mDNS component — https://esphome.io/components/mdns/
58. Aruba Instant CLI Bank, wlan ssid-profile — https://arubanetworking.hpe.com/techdocs/CLI-Bank/Content/instant/wlan-ssid-prof.htm (trích tìm kiếm)
59. Airheads, Broadcast filtering ARP với DMO — https://community.arubanetworks.com/discussion/broadcast-filtering-arp-with-dynamic-multicast-optimization-enabled (diễn đàn)
60. tinytuya README — https://github.com/jasonacox/tinytuya
61. chrony.conf(5) 4.6 — https://chrony-project.org/doc/4.6/chrony.conf.html
62. Hikvision USA, Troubleshooting Platform Access offline — https://supportusa.hikvision.com/support/solutions/articles/17000146654-troubleshooting-platform-access-offline-on-device
63. Tailscale KB 1257, Connection types — https://tailscale.com/kb/1257/connection-types
64. WireGuard, Quick start — https://www.wireguard.com/quickstart/
65. Tailscale, CGNAT interoperability — https://tailscale.com/docs/reference/cgnat-interoperability
66. Telecom Review Asia, Viettel nâng cấp CGNAT — https://www.telecomreviewasia.com/?p=3548 (trích tìm kiếm)
67. Tailscale KB 1019, Subnet routers — https://tailscale.com/kb/1019/subnets
68. go2rtc, WebRTC README — https://github.com/AlexxIT/go2rtc/blob/master/internal/webrtc/README.md
69. ESPHome, OTA — https://esphome.io/components/ota/esphome/
70. Docker docs, Packet filtering and firewalls — https://docs.docker.com/engine/network/packet-filtering-firewalls/
71. Docker docs, Port publishing — https://docs.docker.com/engine/network/port-publishing/
72. Docker blog, Engine v28 hardening container networking — https://www.docker.com/blog/docker-engine-28-hardening-container-networking-by-default/
73. nftables wiki, Configuring chains — https://wiki.nftables.org/wiki-nftables/index.php/Configuring_chains
74. Docker docs, iptables — https://docs.docker.com/engine/network/firewall-iptables/
75. Docker docs, Docker with nftables — https://docs.docker.com/engine/network/firewall-nftables/
76. Aruba AP-320 Series datasheet (bản sao) — https://cdn.blueally.com/securewirelessworks/datasheets/access-points/ds_ap320series.pdf
77. Aruba AP-310 Series datasheet (bản sao) — https://cdn.blueally.com/securewirelessworks/datasheets/access-points/ds_ap310series.pdf
78. SHI, AP-POE-ATSR injector 802.3at 30 W — https://www.publicsector.shidirect.com/product/49820866/AP-POE-ATSR-1-PORT-802.3AT-30W-INJECTOR
79. HPE Community, Regulatory domain of IAP — https://community.networking.hpe.com/discussion/regulatory-domain-of-iap (diễn đàn, 2013)
80. Airheads, IAP-325 JW325A/JW327A compatible — https://community.arubanetworks.com/discussion/iap-325-jw325a-jw327a-compatible (diễn đàn)
81. Airheads, Delete access point from Central — https://airheads.hpe.com/discussion/delete-accesspoint-from-central-1 (diễn đàn, trích tìm kiếm)
82. ArubaOS 8.11 Web Help, Access Points (mật khẩu mặc định) — https://arubanetworking.hpe.com/techdocs/Archived/AOS-8/ArubaOS_8.11.0_Web_Help/Content/arubaos-solutions/access-points/ap-over.htm (trích tìm kiếm)
83. Airheads, AP315 to IAP315 — https://community.networking.hpe.com/discussion/ap315-to-iap315 (diễn đàn, có nhân viên HPE)
84. HPE Community, Transition CAP to IAP AOS-8.x — https://community.networking.hpe.com/discussion/transition-cap-to-iap-aos-8x-or-above (diễn đàn)
85. iecho.cc, Convert Aruba CAP to IAP — https://iecho.cc/posts/convert-aruba-cap-to-iap (blog, 2022)
86. Aruba Instant 8.11.1.1 Release Notes — https://arubanetworking.hpe.com/techdocs/Aruba-Instant-8.x-Books/Release-Notes/8111/Aruba-Instant-8.11.1.1-Release-Notes.pdf (trích tìm kiếm)
87. Airheads, Mixing different models of IAPs — https://community.arubanetworks.com/discussion/mixing-different-models-of-iaps (diễn đàn, trích tìm kiếm)
88. HPE PSIRT HPESBNW05026 (CSAF) — https://csaf.arubanetworking.hpe.com/2026/hpe_aruba_networking_-_hpesbnw05026.json
89. versio.io, ArubaOS release EoL — https://www.versio.io/es/product-release-end-of-life-eol-aruba-networks-arubaos.html (bên thứ ba)
90. CCCS AV26-457, HPE security advisory (HPESBNW05049) — https://cyber.gc.ca/en/alerts-advisories/hpe-security-advisory-av26-457
91. HPE PSIRT HPESBNW04958 (CSAF) — https://csaf.arubanetworking.hpe.com/2025/hpe_aruba_networking_-_hpesbnw04958.txt
92. HPE, Software Release End of Life — https://networkingsupport.hpe.com/notification/software-release-eol (không hiện dòng nào khi xem ẩn danh)
93. HPE Community, APBoot upgrade file of IAP-315 — https://community.networking.hpe.com/discussion/how-to-obtain-the-apboot-upgrade-file-of-iap-315 (diễn đàn)
94. computerbase.de, Firmware Update HPE IAP 325 — https://www.computerbase.de/forum/threads/firmware-update-hpe-aip-325.2268013/ (diễn đàn)
95. Macnica, Features of Aruba Instant AP — https://www.macnica.co.jp/en/business/network/manufacturers/aruba/iap.html (nhà phân phối, nguồn cũ)
96. Airheads, IAP max AP per cluster — https://community.arubanetworks.com/discussion/iap-max-ap-per-cluster (diễn đàn)
97. Instant 8.7 WebHelp, VLAN settings for a WLAN SSID profile — https://arubanetworking.hpe.com/techdocs/Archived/Instant-AOS-8/Instant_87_WebHelp/Content/instant-ug/wlan-ssid-conf/conf-vlan-sett.htm (trích tìm kiếm)
98. ESP-IDF v6.1, Security and Roaming — https://docs.espressif.com/projects/esp-idf/en/v6.1/esp32s2/api-guides/wifi-driver/security-and-roaming.html
99. ESP-IDF v5.5.5, Wi-Fi Security — https://docs.espressif.com/projects/esp-idf/en/v5.5.5/api-guides/wifi-security.html
100. Purple, WPA3 transition mode connection failures — https://www.purple.ai/en-gb/guides/wpa3-transition-mode-connection-failures (hướng dẫn của hãng thứ ba)
101. Airheads, Guest client isolation — https://airheads.hpe.com/discussion/guest-client-isolation (diễn đàn)
102. Aruba community, Instant CLI — https://community.arubanetworks.com/discussion/instant-cli (diễn đàn)
103. PyPI, aioarubainstant 0.1.4 — https://pypi.org/project/aioarubainstant/
104. Aruba Instant 8.10.0.x REST API Guide — https://arubanetworking.hpe.com/techdocs/Aruba-Instant-8.x-Books/810/Aruba-Instant-8.10.0.x-REST-API-Guide.pdf (trích tìm kiếm, trang trả 403)
105. Aruba Instant 8.12.0.0 REST API Guide — https://arubanetworking.hpe.com/techdocs/Aruba-Instant-8.x-Books/812/Aruba-Instant-8.12.0.0-REST-API-Guide.pdf (trích tìm kiếm, trang trả 403)
106. Aruba community, Mesh connectivity limitation — https://community.arubanetworks.com/discussion/mesh-connectivity-limitation (diễn đàn)
107. openwrt/openwrt PR #20738, ipq806x: add support for Aruba AP-32x — https://github.com/openwrt/openwrt/pull/20738
108. Diễn đàn OpenWrt, Adding OpenWrt support for Aruba AP-315 — https://forum.openwrt.org/t/adding-openwrt-support-for-aruba-ap-315/145174?page=2 (diễn đàn)
109. Intel ARK, Processor N150 — https://www.intel.com/content/www/us/en/products/sku/241636/intel-processor-n150-6m-cache-up-to-3-60-ghz/specifications.html
110. Intel ARK, Processor N100 — https://www.intel.com/content/www/us/en/products/sku/231803/intel-processor-n100-6m-cache-up-to-3-40-ghz/specifications.html
111. Intel ARK, Core i3-N305 — https://www.intel.com/content/www/us/en/products/sku/231805/intel-core-i3n305-processor-6m-cache-up-to-3-80-ghz/specifications.html
112. Protectli KB, VP2430 hardware overview — https://kb.protectli.com/?p=132742
113. Protectli, VP2430 — https://protectli.com/product/vp2430/
114. ServeTheHome, Fanless Intel N100 firewall appliance review (và bình luận) — https://www.servethehome.com/fanless-intel-n100-firewall-and-virtualization-appliance-review/ (bình luận là diễn đàn)
115. Linux commit 0325143b59c6, igc: disable L1.2 — https://github.com/torvalds/linux/commit/0325143b59c6
116. netdev 2025-09-07, igc: ASPM causes I226-V NIC to drop after idle — https://lists.openwall.net/netdev/2025/09/07/41
117. Karubits, Intel i226 hard freezes (2026-08-27) — https://karubits.com/posts/Intel-i226-Hard-Freezes/ (blog)
118. n100firewall.com, i226-V vs i225-V — https://n100firewall.com/posts/intel-i226-v-vs-i225-v-nic-differences/ (blog)
119. Protectli KB, Update Intel NIC NVM firmware — https://kb.protectli.com/kb/how-to-update-intel-nic-nvm-firmware-on-protectli-vaults/
120. Intel Community, Intel Network I225-V — https://community.intel.com/t5/Ethernet-Products/Intel-Network-I225-V/td-p/1214396 (diễn đàn, có nhân viên Intel)
121. Diễn đàn Netgate, Topton/Kingdel N100 nóng và ASPM — https://forum.netgate.com/post/1156446 (diễn đàn, trích tìm kiếm)
122. Tom's Hardware, DDR5 SO-DIMM đắt gấp 6 lần — https://www.tomshardware.com/laptops/laptop-maker-says-ddr5-so-dimms-are-6x-pricier-than-last-year-schenker-says-other-component-costs-are-rising-too-announces-price-hikes
123. Blocks & Files, WD Purple Pro (định mức TB/năm) — https://www.blocksandfiles.com/disk/2021/05/18/i-always-feel-like-somebodys-watching-me-wd-releases-higher-rated-pro-version-of-purple-surveillance-hdd/1604995
124. Seagate SkyHawk ST12000VX0008 datasheet (bản sao) — https://cdn.shopify.com/s/files/1/0011/8675/8756/files/ST12000VX0008-data-sheet.pdf
125. kernel.org bugzilla 215333, UAS keeps resetting disks — https://bugzilla.kernel.org/show_bug.cgi?id=215333
126. Launchpad question 688498, reset ổ USB dưới tải — https://answers.edge.launchpad.net/ubuntu/+source/linux/+question/688498 (diễn đàn)
127. cwwk.net, tìm bo NAS 4x i226-V (2026-10-31) — https://cwwk.net/search?q=4x+i226-V+NAS+motherboard&type=product
128. CNX Software, bo NAS Jasper Lake 6 SATA, 2 NVMe (2022-10-14) — https://www.cnx-software.com/2022/10/14/jasper-lake-mini-itx-motherboard-comes-with-6-sata-3-0-connectors-2-m-2-nvme-sockets/
129. techtest.org, đánh giá bo NAS Topton N5105 — https://techtest.org/ein-hervorragendes-nas-mainboard-fuer-150e-mit-cpu-topton-nas-motherboard-n5105/ (trích tìm kiếm)
130. Liliputing, bo mini-ITX Jasper Lake cho NAS — https://liliputing.com/build-your-own-nas-with-this-intel-jasper-lake-powered-mini-itx-motherboard/ (trích tìm kiếm)
131. cwwk.net, trang bo N100/N305 NAS 4x i226-V (đã chuyển về trang chủ) — https://cwwk.net/products/12th-i3-n305-n100-nas-motherboard-6-bay-dc-power-2xm-2-nvme-6xsata3-0-pcie-x1-4x-i226-v-2-5g-lan-ddr5-itx-mainboard
132. Newegg 3C6-018V-015P2, bo N100 4x i226-V 6 SATA — https://www.newegg.com/p/3C6-018V-015P2 (trích tìm kiếm, trang trả 403)
133. Chieftec IX-03B-OP datasheet — https://edshop.edsystem.cz/fileshare/products/datasheet/chi/ix-03b-op-datasheet-en(524302).pdf
134. judge.me, đánh giá của người mua bo CWWK N100/N305 2x i226-V 6 SATA — https://judge.me/reviews/stores/cwwk.net/products/cwwk-12th-gen-i3-n305-n100-2-intel-i226-v-2-5g-nas-motherboard-6-sata3-0-6-bay-soft-rout-1-ddr5-4800mhz-firewall-itx-mainboard (đánh giá người mua, trích tìm kiếm)
135. ServeTheHome, N100 review trang công suất — https://www.servethehome.com/fanless-intel-n100-firewall-and-virtualization-appliance-review/4/
136. Intel support 000059976, After Power Failure — https://intel.com/content/www/us/en/support/articles/000059976.html
137. GitHub mww012/instantpy — https://github.com/mww012/instantpy
