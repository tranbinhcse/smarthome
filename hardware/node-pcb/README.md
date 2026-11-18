# Cụm cảm biến iNIX Smart — bo mạch tự hàn (đặc tả, 2026-11-18)

Một bản mạch in tròn, hai cách hàn. Chưa vẽ KiCad; tài liệu này chốt linh kiện và chân trước khi vẽ.

## Chủ nhà chốt (2026-11-18)

- PCB KiCad đặt in, mua chip rời về tự hàn; không dùng các bo module làm sẵn.
- Bản **đầy đủ**: không khí, khói, hồng ngoại, RF433, âm thanh ra jack 3,5 mm sang ZK-TB21 (bo không tự khuếch đại).
- Bản **cảm biến**: không khí, khói, hồng ngoại.
- **Một PCB, hai cách hàn**: bản cảm biến để trống RF433, PCM5102A, jack âm thanh.
- **Khói**: buồng quang của vỏ đầu báo CBX cũ, nối qua đầu nối.
- **Bo tròn, vỏ in 3D** thiết kế theo bo.
- **Chỉ có mỏ hàn**: chỉ cổng USB-C (chân 0,5 mm) nhờ JLCPCB hàn sẵn; còn lại tự hàn (0805, SOT-23, SOIC-8, TSSOP-20, ESP32-S3).
- **Có ngõ ra còi** (đặc tả camera–báo động mục 6).
- **Ba cảm biến không khí dùng bảng có sẵn trong giỏ, cắm vào rắc cái 4 chân 2,54 mm** (chủ nhà chốt 2026-11-18):
  - **SCD40 và SGP41 cắm đứng** vuông góc bo chính: nằm trong luồng khí, xa nhiệt ESP32 và mạch nguồn.
  - **BH1750 (GY-30) cắm nằm song song bo, mặt chip quay xuống ô cửa sáng trên vỏ** (Claude): cắm đứng thì chip nhìn
    ngang, số lux sai. Giữ nguyên firmware BH1750 (`firmware/khongkhi.yaml`), không đổi sang LTR-303.
  - **Đối chiếu thứ tự chân của từng bảng thật trước khi đặt in** (mỗi hãng một kiểu); bảng có thể đã có trở kéo lên
    I2C và mạch hạ áp riêng.
- **Mắt thu và LED hồng ngoại nhô lên** ló qua lỗ trên vỏ: VS1838B và 2 LED 940 nm 5 mm hàn xuyên lỗ, kê ống đệm cho
  đầu linh kiện chạm mặt vỏ (vỏ in 3D chắn hồng ngoại). Hai LED nghiêng hai hướng để tia dội tường phủ phòng; mắt thu
  đặt xa LED, quay khác hướng để không tự thu. Chiều cao nhô quyết khi vẽ vỏ.

## Quyết định của người làm (Claude)

| Quyết định | Vì sao |
|---|---|
| ESP32-S3-WROOM-1-N16R8 cho cả hai bản | Nạp qua USB có sẵn (không cần CH340), đủ RAM cho phát nhạc; một mã linh kiện |
| Buck TLV62569DBV (2 A) thay LDO | Ít toả nhiệt làm sai nhiệt/ẩm của SCD40; có sẵn ký hiệu và chân đế KiCad |
| SRX882S / STX882 hàn đứng | Hai module RF là ngoại lệ duy nhất (tự làm mạch 433 MHz không đáng). Ăng-ten lò xo hàn thẳng lên module |
| PMS7003, buồng khói gắn vào vỏ, nối dây | Không chiếm diện tích bo |
| Bo Ø ~80 mm, 2 lớp, 3 lỗ M3 cách 120° | Ước theo diện tích linh kiện; chỉnh khi xếp |
| Mặt trên (mặt có linh kiện) quay xuống phòng | Bảng cảm biến, LED hồng ngoại, mắt thu nhìn xuống phòng qua vỏ |

## Nguồn

- Vào 5 V từ HLK-10M05 (hộp kín trên trần, như danh-sach-mua.md), cọc vít 2 chân 5,08 mm.
- Cầu chì tự phục hồi 2 A, P-MOSFET AO3401A chống cắm ngược.
- USB-C (HRO TYPE-C-31-M-12): CC1/CC2 trở 5,1 kΩ xuống mass, ESD USBLC6-2SC6, VBUS qua Schottky SS14 vào +5V (chỉ để nạp).
- 3V3: TLV62569DBV + cuộn 2,2 µH (bão hoà ≥ 2,5 A).

## Sơ đồ chân ESP32-S3 (tránh GPIO26–37: flash/PSRAM; 45, 46: chân khởi động)

| Chức năng | GPIO | Ghi chú |
|---|---|---|
| USB D− / D+ | 19 / 20 | |
| I2C SDA / SCL | 8 / 9 | Ba rắc cắm chung bus: SCD40 0x62, SGP41 0x59, BH1750 0x23. Trở kéo lên 4,7 kΩ trên bo chính, để trống nếu các bảng đã có sẵn |
| PMS7003 RX ← TX cảm biến / TX → RX cảm biến | 17 / 18 | PMS nuôi 5 V, logic 3,3 V; đầu nối 2×5 1,27 mm |
| Hồng ngoại thu / phát | 4 / 5 | VS1838B 3V3 (100 Ω + 4,7 µF lọc nguồn); phát: SS8050, 1 kΩ, 2 LED 940 nm nối tiếp + 10 Ω từ 5 V; jack PJ-320 phụ + 47 Ω |
| RF433 thu DATA / phát DATA | 6 / 7 | Chỉ bản đầy đủ. SRX882S CS nối 3V3 |
| Khói: xung LED / ADC | 15 / 1 (ADC1) | AO3400A kéo LED buồng khói; photodiode → MCP6002 (khuếch đại dòng 1 MΩ + tầng 2 có biến trở) |
| Còi | 16 | AO3400A + SS14 chống gai; nguồn còi chọn bằng cầu hàn: 5 V trên bo hoặc 12 V vào từ cọc riêng |
| I2S BCK / LRCK / DIN | 10 / 11 / 12 | PCM5102A, chỉ bản đầy đủ |
| PCM5102A XSMT | 13 | Kéo xuống 10 kΩ: im khi chưa chạy firmware |
| LED trạng thái | 2 | |
| Mở rộng (LD2410C) | 14 (TX), 21 (RX) | Đầu nối 6 chân: 5V, GND, IO14, IO21, SDA, SCL |
| BOOT / EN | 0 / EN | Hai nút nhấn; EN có RC 10 kΩ + 1 µF |

## Chân đế tự vẽ (theo datasheet; cần chủ nhà xem trước khi đặt in)

- **SCD40, SGP41, BH1750**: dùng bảng cắm, không còn chân đế chip. Số liệu SGP41 giữ lại nếu sau này đổi về chip rời:
  DFN-6 2,44×2,44 mm, bước 0,8 mm (Sensirion datasheet v1.0, 12/2021, hình 18); chân 1 VDD, 2 VSS, 3 SDA, 4 nối mass,
  5 VDDH, 6 SCL; VDD qua 4,7 Ω + 1 µF, VDDH 1 µF.
- **SRX882S** (NiceRF V1.0): hàng chân 2,54 mm ở cạnh dài: GND, DATA, CS, VCC; cách 18,86 mm tới GND, ANT.
  Module 35×10,4 mm, hàn đứng. **Đo module mua về trước khi đặt in** (bản SRX882 cũ có thứ tự chân khác).
- **STX882**: 3 chân 2,54 mm ở cạnh: DATA, VCC, GND (trái → phải, ANT ở góc trên); module 12×15,2 mm, hàn đứng.
- **Buồng khói CBX**: chưa biết chân. Đầu nối JST PH 4 chân (LED+, LED−, PD anode, PD cathode).
  **Phải tháo một buồng ra đo** (LED hay phototransistor, chiều chân) trước khi đặt in.

## Hai cách hàn

| Nhóm | Đầy đủ | Cảm biến |
|---|---|---|
| Nguồn, ESP32-S3, USB-C, nút, LED | ✓ | ✓ |
| Rắc cắm bảng SCD40, SGP41, BH1750; đầu nối PMS7003 | ✓ | ✓ |
| Khói (MCP6002, AO3400A, JST PH 4) | ✓ | ✓ |
| Hồng ngoại | ✓ | ✓ |
| Còi | ✓ | ✓ |
| RF433 (SRX882S, STX882) | ✓ | để trống |
| PCM5102A + jack 3,5 mm | ✓ | để trống |

## Còn lại

1. Vẽ sơ đồ nguyên lý KiCad (thư viện chuẩn KiCad chép vào dự án), kiểm ERC.
2. Xếp linh kiện trên bo tròn, đi dây, kiểm DRC.
3. Xuất Gerber, BOM hai bản, file vị trí cho JLC hàn cổng USB-C.
4. Thiết kế vỏ in 3D theo STEP của bo.
