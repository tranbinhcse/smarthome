# iNIX Smart OS bản đầu: hub trung tâm trên ThinkCentre M900

Thiết kế ngày 2026-11-01, từ trao đổi với chủ nhà ngày 31/10–01/11. Dựa trên [báo cáo hub kiêm router](../../2026-10-31-nghien-cuu-router-aruba.md) (mục 6 "Đóng gói thành ảnh OS") nhưng **thay hai quyết định của báo cáo**: cập nhật bằng kho gói riêng thay cho ảnh A/B, và đăng nhập bằng tài khoản Linux thay cho PIN.

Ký hiệu nguồn quyết định:
- **[chủ nhà]**: chủ nhà nói hoặc xác nhận;
- **[Claude]**: Claude tự quyết, chủ nhà sửa nếu sai;
- **[báo cáo]**: lấy từ báo cáo hub kiêm router.

## 1. Vì sao

- **Sản phẩm là một hệ điều hành, không phải phần mềm cài thêm.** Chủ nhà muốn "build thành OS riêng để cài lên luôn, ko phải chỉ cài phần mềm". Docker Compose trong repo chỉ là môi trường thử. [chủ nhà]
- **Có máy thật để làm:** chủ nhà có sẵn Lenovo ThinkCentre M900 Tiny (Core i5-6500T, RAM 8 GB, SSD 256 GB, Wi-Fi), đang mua lại cục nguồn. [chủ nhà]
- **Bước này chỉ làm hub trung tâm:** chạy hub và kết nối các đầu cảm biến; phần router để sau. [chủ nhà]

## 2. Chủ nhà đã chốt

1. **Tên:** iNIX Smart OS. [chủ nhà]
2. **Cài như một hệ điều hành:** ghi ảnh ra USB, khởi động M900 từ USB, trình cài hỏi tài khoản root như khi cài hệ điều hành, rồi cài vào ổ. [chủ nhà]
3. **Không dùng Docker** ở bản sản phẩm; mọi dịch vụ chạy mặc định trong OS. [chủ nhà]
4. **Đăng nhập web bằng tài khoản Linux** (xác thực của hệ điều hành), **dùng chính root**. Bỏ PIN dùng chung. Tài khoản của hệ điều hành quản lý toàn bộ. [chủ nhà]
5. **Cập nhật qua kho riêng của iNIX (mirror):** iNIX đưa bản nâng cấp của Debian và bản mới của iNIX lên kho; các máy đã cài tự kiểm tra và tự cập nhật từ kho đó. [chủ nhà]
6. **Làm mới từ đầu,** không mang dữ liệu từ máy thử `192.168.1.254` sang. Có **trình hướng dẫn cài đặt (wizard)** trên dashboard. [chủ nhà]
7. **Chưa làm router:** M900 cắm vào mạng hiện tại như một máy thường. [chủ nhà]

## 3. Không làm, và thất bại nếu

**Không làm ở bản này:**
- Router, VLAN, tường lửa cho cả nhà (báo cáo mục 3). [chủ nhà]
- Ảnh A/B có tự quay lui (RAUC). Thay bằng kho gói (mục 2.5). [chủ nhà]
- Bản ARM (NanoPi, Rockchip), Secure Boot, mã hoá ổ bằng TPM. [Claude]
- Mang dữ liệu từ máy thử sang. [chủ nhà]
- Cloud, tài khoản iNIX trên mạng, truy cập từ xa có sẵn. [Claude]
- Đụng vào máy thử `192.168.1.254`. Chủ nhà tự quyết lúc nào thôi chạy hub ở đó. [Claude, theo dặn của chủ nhà]
- Trình sửa luật và kịch bản bằng giao diện; bản này dùng trang "Cấu hình nâng cao" (mục 5.5). [chủ nhà]

**Thất bại nếu, dù chạy được:**
- Một bản cập nhật tự động làm hub ngừng chạy mà không ai biết, hoặc làm máy không khởi động lại được.
- Trang đăng nhập (đăng nhập bằng root) mở được từ internet, hoặc đoán mật khẩu không bị chặn.
- Mật khẩu root hay mật khẩu MQTT nằm sẵn trong ảnh cài, giống nhau trên mọi máy.
- Người dùng phải gõ lệnh để hub chạy được lần đầu.
- Trợ lý giọng nói, hay một người chỉ đứng trước màn hình treo tường, tắt được còi hoặc bật/tắt thiết bị được bảo vệ mà không nhập mật khẩu.
- Cài lên máy đang có dữ liệu mà không cảnh báo rằng ổ sẽ bị xoá.

## 4. Ràng buộc

- **Máy đích bản đầu:** M900 Tiny, x86-64, khởi động UEFI. Ảnh nên chạy được trên PC x86-64 UEFI khác nhưng chỉ M900 được kiểm. [Claude]
- **Nền:** Debian 13 (trixie) bản tối giản; ghi "dựa trên Debian", không dùng logo Debian. Lý do: `voiced` cần wheel chỉ có cho glibc; Soloist (Spotify) cần glibc ≥ 2.38; Debian Security vá gói [báo cáo mục 1, 2]. [Claude]
- **Không Docker, không container runtime.** Mỗi dịch vụ là một unit systemd. [chủ nhà]
- **Python:** Debian 13 có Python 3.13, `voiced` và `tuya-bridge` đang ghim 3.12. Phải chạy thử trên 3.13 trước khi đóng gói [báo cáo mục 6.9].
- **Soloist không được nằm trong ảnh hay trong kho:** Spotify cấm phân phối lại; `hubd` vẫn tự tải lúc chạy như hiện nay [báo cáo mục 6.2].
- **Máy thử `192.168.1.254` đang chạy dịch vụ khác:** không ssh, không thử trên đó. [chủ nhà, từ trước]
- **M900 chưa có nguồn:** việc làm ảnh và thử trong máy ảo đi trước; cài lên M900 khi chủ nhà có nguồn. [Claude]
- **Máy dựng ISO, chạy máy ảo thử và chứa kho: một VPS Tino.** VPS cụ thể và tên miền của kho do chủ nhà chọn rồi báo. [chủ nhà] VPS phải là x86-64 và bật ảo hoá lồng (nested KVM) để chạy máy ảo UEFI thử ISO; kiểm điều này trước khi bắt đầu. Mac của chủ nhà là ARM, máy thử không được dùng, repo chưa có CI. [Claude]

## 5. Cách làm

### 5.1 Ảnh cài đặt

- **Dạng:** một file ISO ghi ra USB. Trình cài là Debian Installer có sẵn câu trả lời (preseed), mang tên và màu iNIX Smart OS. [Claude]
- **Trình cài chỉ hỏi những gì bắt buộc:** ngôn ngữ/bàn phím, mật khẩu root (hai lần), ổ để cài. Mạng tự nhận IP (DHCP). Không tạo tài khoản người dùng thường. [chủ nhà: hỏi root như hệ điều hành; còn lại Claude]
- **Cảnh báo xoá ổ** rõ ràng trước khi ghi, dùng toàn bộ ổ đã chọn. [Claude]
- **Cài được khi không có internet:** ISO mang theo mọi gói cần cho lần cài đầu, kể cả `voiced` và mô hình (~250 MB). [Claude]
- **Hệ thống tệp:** root dùng btrfs để chụp nhanh trước mỗi lần cập nhật và tự quay lui (mục 5.4). Bố cục ổ cố định từ trình cài. [chủ nhà chọn quay lui tự động; btrfs là cách của Claude]
- **Nhận diện:** `/etc/os-release` ghi `NAME="iNIX Smart OS"`, `ID=inix`, `ID_LIKE=debian`, có phiên bản iNIX riêng; mục GRUB và màn hình đăng nhập console mang tên iNIX. Tên máy mặc định `inix`. [Claude]
- **Màn hình console sau khi khởi động** in địa chỉ dashboard (`http://<IP>:8080` và `http://inix.local:8080`; chứng chỉ 8443 chưa có tên `inix.local`) để người cài biết mở gì trên iPad. Làm mới mỗi 30 giây: router lên chậm hơn hub sau mất điện thì console tự đổi từ "chưa có địa chỉ IP" sang IP, không cần khởi động lại; không dịch vụ nào chờ mạng có IP mới chạy. [Claude]
- **Bí mật sinh trên từng máy** ở lần khởi động đầu, không nằm trong ảnh: mật khẩu MQTT của từng dịch vụ, token trợ lý, token camera, khoá phiên, CA và chứng chỉ HTTPS (thay cho `scripts/init-secrets.sh` và `scripts/tls-selfsigned.sh`). [Claude]

### 5.2 Dịch vụ trong OS

Mỗi dịch vụ đang có trong `docker-compose.yml` thành một gói `.deb` của iNIX và một unit systemd, bật sẵn:

| Dịch vụ | Ghi chú |
|---|---|
| `hubd` | Binary Go tĩnh. `Restart=always` vì `restartHub` thoát bằng `os.Exit(0)` để được chạy lại. PulseAudio và Soloist vẫn là tiến trình con. Chạy bằng user `hubd`, không phải root [báo cáo 6.7] |
| mosquitto | Gói Debian + cấu hình iNIX, giữ dynamic security cho tài khoản node. Kiểm gói Debian có plugin đó không [báo cáo 6.7] |
| go2rtc | Đóng gói lại binary của upstream 1.9.14. API `1984` chỉ nghe `127.0.0.1` |
| hikbridge | Binary Go tĩnh |
| `tuya-bridge` | Python trong venv ở `/opt`, quyền `CAP_NET_RAW` cấp riêng cho unit thay cho `setcap` trên `python3` [báo cáo 6.7] |
| `voiced` | Python venv + mô hình nằm sẵn. Nghe `127.0.0.1:8090`. Bật/tắt trong wizard |
| avahi | Quảng bá `inix.local` và Spotify Connect như hiện nay |

- **Tên máy trong mạng Docker** (`mosquitto`, `go2rtc`, `voiced`, `hubd`) đổi thành `127.0.0.1`; đường dẫn volume Docker thành thư mục trên `/var/lib/...`. Danh sách đầy đủ ở báo cáo mục 6.12. [báo cáo]
- **Cổng mở ra mạng nhà:** 22 (SSH, mục 5.3), 8080, 8443 (dashboard), 1883 (MQTT cho node), 1704 (Snapcast), 8555 (WebRTC), 5353 (mDNS). Mọi cổng nội bộ khác chỉ nghe `127.0.0.1`. Có tường lửa máy (nftables) chỉ cho các cổng này vào, và chỉ từ nguồn trong mạng nhà (dải IPv4 riêng, IPv6 link-local và ULA), để máy nhận IPv6 toàn cầu từ nhà mạng không lộ dashboard, MQTT ra internet. [Claude]
- **Cấu hình nhà** (`config.yaml` với khu, thiết bị, luật) trong ảnh là bản trống; mọi thứ của từng nhà do wizard và trang Cài đặt sinh ra, nằm trên `/var` (mục 5.5). File `config.yaml` của nhà chủ trong repo không đưa vào ảnh. [Claude]

### 5.3 Đăng nhập bằng tài khoản Linux

- **Dashboard đăng nhập bằng tên và mật khẩu tài khoản Linux của máy, qua PAM.** Root đăng nhập được. Cookie phiên như hiện nay (`hub_token` HttpOnly, lưu SQLite). PIN bị bỏ khỏi mọi nơi: `HUBD_PIN`, `auth.go`, giao diện. [chủ nhà]
- **Ai được vào:** root, và người dùng Linux thuộc nhóm `inix-admin`. Thêm người dùng/nhóm hẹp hơn (người nhà, nhân viên, màn hình treo tường) để bản sau. [Claude]
- **`hubd` không chạy bằng root.** Việc cần quyền root đi qua một dịch vụ nhỏ chạy root (gọi tạm `inix-rootd`), `hubd` nói chuyện qua Unix socket chỉ user `hubd` mở được. Dịch vụ chỉ nhận **một danh sách việc cố định**, không nhận lệnh tuỳ ý [Claude]:
  - kiểm mật khẩu Linux (trả đúng/sai);
  - đổi mật khẩu root;
  - đặt múi giờ;
  - bật/tắt dịch vụ `voiced`;
  - định dạng và gắn ổ ghi hình;
  - thêm/xoá khoá SSH của root;
  - khởi động lại máy, và quay lui bản cập nhật (mục 5.4).

  Định dạng ổ, quay lui, đổi mật khẩu và đổi khoá SSH phải nhập lại mật khẩu ngay lúc đó; định dạng ổ còn phải gõ xác nhận tên ổ. Người làm chọn cách cụ thể (PAM qua dịch vụ này hay cách khác giữ `hubd` không root).
- **Chống đoán mật khẩu:** sai 5 lần thì khoá 1 phút **theo địa chỉ máy gửi tới**, không khoá chung theo tên đăng nhập, để một máy lạ trong mạng không khoá được root của mọi người. Lần nhập lại mật khẩu cho tắt còi/thiết bị được bảo vệ đếm riêng với đăng nhập. [Claude]
- **Mật khẩu root:** trình cài đòi tối thiểu 10 ký tự. [Claude]
- **Chỉ trong mạng nhà:** không mở cổng ra internet, không UPnP. Đăng nhập chỉ qua HTTPS 8443; cổng 8080 chuyển sang 8443. Bản này chưa làm router nên khách quán có thể cùng mạng với hub: các lớp trên là thứ chặn họ. [Claude]
- **SSH:** bật trong mạng nhà, root chỉ đăng nhập bằng khoá, không bằng mật khẩu. Ảnh **không** mang sẵn khoá của iNIX. Thêm khoá bằng cách dán khoá công khai trong Cài đặt (cần nhập lại mật khẩu root); chưa có khoá thì không ai SSH được. [Claude]
- **Giai đoạn chuyển:** máy thử Docker vẫn dùng PIN tới khi chủ nhà thôi chạy hub ở đó. `hubd` giữ cả hai cách: có `HUBD_PIN` thì dùng PIN như hiện nay, bản OS thì dùng tài khoản Linux và không có PIN. Bản OS không có `HUBD_PIN`. [Claude]
- **Đánh dấu "được bảo vệ" trên giao diện:** trang thiết bị có công tắc `protected` (cần nhập lại mật khẩu khi bỏ đánh dấu), vì cài mới không còn `config.yaml` viết tay để đánh dấu cầu dao tổng, ổ bể cá… Thiếu nó thì trợ lý giọng nói bật/tắt được các thiết bị đó. [Claude]
- **Hành động nhạy cảm phải nhập lại mật khẩu ngay lúc đó:** tắt còi, tắt canh, bật/tắt thiết bị `pin`/`protected`, chạy kịch bản đụng tới chúng, đổi mật khẩu. Trợ lý giọng nói vẫn bị chặn như hiện nay. [Claude, chủ nhà đồng ý "web chuyển sang LINUX Auth"]
- **Đổi mật khẩu root** trong Cài đặt (nhập mật khẩu cũ) đăng xuất mọi màn hình khác. [Claude, giữ hành vi đổi PIN đã thiết kế]
- **Ảnh hưởng tới thiết kế camera–báo động (2026-10-29):** mọi chỗ ghi "PIN" ở đó đổi thành "mật khẩu tài khoản Linux" trên bản OS. Nhánh `feat/camera-2b` đã có `CheckPIN`; khi gộp, hàm này đi qua cùng lớp xác thực mới (PIN ở máy thử, mật khẩu Linux ở bản OS). Phần báo động (canh, còi, tắt còi) chưa làm ở nhánh nào. Việc sửa thiết kế camera thuộc người làm phần camera; tài liệu này chỉ ghi yêu cầu. [Claude]

### 5.4 Cập nhật qua kho riêng

- **Kho của iNIX** có hai phần [chủ nhà, cách làm Claude]:
  - bản chép Debian 13 (`trixie`, `trixie-updates`, `trixie-security`; thành phần `main` và `non-free-firmware`) theo từng đợt đã thử;
  - gói của iNIX (`hubd`, `voiced`, `tuya-bridge`, go2rtc, hikbridge, cấu hình, gói gộp `inix-smart-os`).
- **Quy trình:** chép bản mới của Debian về → dựng và cài thử trong máy ảo (và máy của iNIX) → đạt thì công bố lên kênh `stable` mà máy khách dùng. Kho ký bằng khoá GPG của iNIX; khoá ký cất ngoài máy dựng. [Claude]
- **Máy khách** chỉ lấy gói từ kho iNIX (không trỏ thẳng Debian), tự cập nhật bằng `unattended-upgrades` ban đêm, ngoài giờ quán. Chỉ khởi động lại khi bản vá kernel bắt buộc, cũng ban đêm. [chủ nhà: máy tự cập nhật; giờ giấc Claude]
- **Chụp nhanh trước khi cập nhật:** chụp root btrfs trước mỗi lần cài gói (snapper hoặc tương đương). [chủ nhà chọn quay lui; công cụ Claude]
- **Tự quay lui khi bản mới hỏng:** sau khi cập nhật (và sau lần khởi động lại nếu có), một bộ kiểm **riêng, không phụ thuộc `hubd`** kiểm trong một khoảng thời gian cố định rằng `hubd` trả lời ở localhost, mosquitto nhận kết nối, dashboard mở được. Không đạt thì tự về bản chụp trước, khởi động lại, rồi báo trên dashboard và Telegram (khi đã cài) rằng đã quay lui và bản nào hỏng. Bộ kiểm chỉ kiểm trong máy, không đòi internet, để nhà mạng rớt đúng lúc cập nhật không gây quay lui vô cớ [báo cáo mục 6.5]. [chủ nhà chọn tự quay lui; cách kiểm Claude]
- **Nút "Quay lui" trên dashboard** về bản chụp trước, cần nhập lại mật khẩu (qua `inix-rootd`). GRUB vẫn có mục khởi động vào bản chụp trước, cho lúc cắm màn hình bàn phím. [chủ nhà]
- Máy đã quay lui thì không tự cài lại đúng bản hỏng đó; đợi bản sửa trên kho. [Claude]
- **Chỗ đặt kho:** VPS Tino, cùng máy dựng [chủ nhà]; địa chỉ dạng `https://repo.<tên miền iNIX>`, tên miền chủ nhà chọn. Địa chỉ kho và khoá ký đi vào mọi ISO, nên chốt trước khi phát hành ISO cho người khác; ISO thử nội bộ dùng kho thử. [Claude]

### 5.5 Wizard lần đầu

Sau khi cài xong và khởi động lại, mở dashboard, đăng nhập root, wizard dẫn từng bước. **Bước nào cũng bỏ qua được**, sau này làm trong Cài đặt. [chủ nhà: có wizard; các bước Claude đoán, chủ nhà chưa sửa]

1. Tên nhà, múi giờ (mặc định Asia/Ho_Chi_Minh).
2. Địa chỉ cố định: hiện IP và MAC của máy, hướng dẫn đặt giữ IP trên router.
3. Khu/phòng: tạo các khu (tầng, phòng, quán).
4. Thiết bị Tuya: quét QR như trang hiện có (`tuyasetup.go`), chọn khu cho từng thiết bị.
5. Node ESP32: tạo tài khoản MQTT cho từng node (trang Node hiện có), hiện địa chỉ hub và tài khoản để nạp vào firmware.
6. Camera: dò trong mạng như Phần 2 (`camscan.go`), thêm camera.
7. Telegram: bot và người nhận (nhánh `feat/telegram`).
8. Nhạc, Spotify.
9. Trợ lý giọng nói: bật hay tắt.
10. Ổ ghi hình: nếu có ổ thứ hai, chọn ổ, định dạng và gắn ở `/srv/hubd-video` (Phần 2B). [Claude, chủ nhà chưa nói]

- **Bước phụ thuộc nhánh chưa gộp:** Telegram (`feat/telegram`), dò camera (`feat/camera-2a`) và ghi hình (`feat/camera-2b`) chưa vào `master`. Bản OS dựng từ `master`; wizard chỉ hiện bước nào có tính năng trong bản đó, bước còn lại tự hiện khi nhánh tương ứng được gộp. Không chờ các nhánh đó mới làm OS. [Claude]

- **Khu và gán thiết bị vào khu** đã sửa được trên dashboard (`devoverride.go`, lưu trong cơ sở dữ liệu cài đặt); wizard dùng lại phần này. [Claude]
- **Trang "Cấu hình nâng cao"** trong Cài đặt để dán hoặc sửa phần YAML cho số đo (của node, inverter, BMS…), luật, kịch bản và các cờ thiết bị. Lưu trên `/var` theo cơ chế file sinh sẵn có (`gendir.go`), không sửa `config.yaml` của ảnh. Yêu cầu [chủ nhà chọn cách này; chi tiết Claude]:
  - kiểm hợp lệ trước khi áp dụng; sai thì báo lỗi, giữ cấu hình cũ;
  - giữ bản trước để lùi lại;
  - cần nhập lại mật khẩu khi lưu;
  - nhà chủ dán được các luật và số đo đang có trong `config.yaml` hiện tại.
- **Trình sửa luật và kịch bản bằng giao diện** cho khách phổ thông: bản sau. [chủ nhà]
- **Hệ quả của việc làm mới:** node ESP32 đang trỏ `192.168.1.254` với mật khẩu MQTT cũ, phải nạp lại; thiết bị Tuya quét QR lại; camera thêm lại; giọng người nhà ghi lại. [chủ nhà chốt làm mới; hệ quả Claude]

## 6. Thử và nghiệm thu

- **Máy ảo trước** (QEMU, UEFI, ổ 32 GB, RAM 8 GB): cài từ ISO không cần internet; khởi động lại; đăng nhập root trên web; đi hết wizard với thiết bị giả (MQTT giả lập node, RTSP giả lập camera như các bài thử hiện có); cập nhật từ một kho thử có bản `hubd` mới; lùi về bản chụp trước.
- **Rồi M900** khi có nguồn: như trên với thiết bị thật trong nhà: một node ESP32 nạp lại, một thiết bị Tuya, một camera.
- **Đạt khi:**
  - cài từ USB tới lúc thấy wizard không phải gõ lệnh nào;
  - tắt điện đột ngột, có điện lại máy tự lên và hub chạy (bật "After Power Loss: Power On" trong BIOS M900);
  - sai mật khẩu 5 lần bị khoá; trang đăng nhập không mở được từ phía internet;
  - quét cổng từ máy khác trong mạng chỉ thấy các cổng ở mục 5.2;
  - hai máy cài từ cùng một ISO có mật khẩu MQTT, token và chứng chỉ khác nhau;
  - một bản `hubd` mới đưa lên kho thử được máy tự cài trong đêm; một bản cố tình hỏng (`hubd` không lên) thì máy **tự** về bản chụp trước, báo trên dashboard, và không cài lại bản hỏng đó; nút "Quay lui" cũng chạy;
  - dán luật và số đo từ `config.yaml` hiện tại vào "Cấu hình nâng cao" thì chạy như trên máy thử; dán YAML sai thì bị từ chối, cấu hình cũ giữ nguyên;
  - `go test ./...` và các bài thử Python hiện có vẫn qua.

## 7. Để người làm quyết

- Công cụ dựng ISO (Debian Installer + preseed bằng simple-cdd/debian-cd, hoặc cách khác cho cùng kết quả), công cụ kho (aptly, reprepro).
- Cách kiểm mật khẩu Linux cụ thể (PAM qua dịch vụ nhỏ, hay cách khác giữ `hubd` không chạy root).
- Cách đóng gói venv Python và mô hình giọng nói.
- Cách sinh bí mật lần đầu và nơi cất (file quyền 600 trên `/var`, hay systemd credentials).
- Thứ tự làm và chia nhỏ (gói và unit trước, rồi ISO, rồi kho, rồi wizard).
