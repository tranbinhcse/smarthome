# Cụm cảm biến iNIX Smart: hai bo mẹ (đặc tả, cập nhật 2026-11-18)

Hai bo chữ nhật, 2 lớp, đặt in JLCPCB, cắm DevKit và các bảng cảm biến có sẵn. Ampli và DAC của bản đầy đủ hàn chip
thẳng lên bo. Mọi chữ trên sơ đồ và bo ghi tiếng Anh (trình xem lỗi font tiếng Việt).

| Bo | Kích thước | Số bộ | Nguồn vào | Tệp |
|---|---|---|---|---|
| Bản cảm biến | 100 × 70 mm | 7 | 5 V (HLK-10M05) | `node_s.kicad_sch`, `node_s.kicad_pcb` |
| Bản đầy đủ | 150 × 100 mm | 3 | 36 V (bộ nguồn đóng hộp) | `node.kicad_sch`, `node.kicad_pcb` |

Bản chip rời (hàn ESP32-S3, buck, USB-C) ở commit `bb3eb5a`; bo tròn Ø100 các lần trước đã bỏ.

## Chủ nhà chốt

- Bo mẹ cắm module; mọi bộ có không khí, khói (buồng quang CBX), hồng ngoại, còi, **micro nghe lệnh, loa nhỏ trả lời**.
- Hộp lắp **trên trần** (đầu báo khói chỉ hiệu quả trên trần). Mặt linh kiện quay xuống phòng.
- Bản đầy đủ: thêm RF433 và **ampli hàn chip TPA3251, nguồn 36 V** (không dùng ZK-TB21, không dùng bảng GY-PCM5102),
  **âm thanh chất lượng nhất**, **tách nửa âm thanh và nửa cảm biến**, vỏ có vách ngăn nhiệt.
- **Màn hình 5 inch: thiết bị rời gắn tường** (màn có sẵn ESP32-S3, lấy dữ liệu từ hub qua Wi-Fi), bo không đổi.
- Đặt in **JLCPCB 2 lớp** cả hai bo (không tự ăn mòn).
- In logo (icon mặt trời và chữ iNIX Smart), thông số bo, ký hiệu.

## Quyết định của người làm (Claude)

| Quyết định | Vì sao |
|---|---|
| ESP32-S3-DevKitC-1 N16R8 cắm 2 hàng rắc 1×22 | Một chân đế cho cả hai bo; S3 có 2 cổng I2S, đủ RAM nghe từ đánh thức |
| I2S1: INMP441 + MAX98357A chung xung nhịp; I2S0: PCM5102A (bản đầy đủ) | Giọng nói và media tách hẳn |
| TPA3251 stereo BTL, 600 kHz, OC 16,3 A (22 kΩ), độ lợi 20 dB | Theo mạch mẫu TI SLASE40D hình 25 |
| Op-amp OPA1678 tạo tín hiệu vi sai cho TPA3251 (đệm + đảo, VREF 6 V) | TPA3251 thiết kế cho ngõ vào vi sai; chống ù, nhiễu tốt hơn đánh một đầu |
| LP5907-3.3 riêng cho analog DAC; EN lấy 3V3 DevKit | 3V3 của DevKit nhiễu số; EN chỉ cần > 1,2 V |
| Tụ film MKP 1 µF ở lọc ra, tụ lưỡng cực âm thanh 10 µF ở tụ ghép | Tụ gốm X7R méo theo điện áp trong đường tín hiệu |
| 36 V → LM2596-12 → 12 V (TPA3251 cần 10,8–13,2 V, op-amp, còi) → LM2596-5 → 5 V | LM2596 hàn mỏ được, 40 V vào tối đa |
| Chống ngược 36 V bằng P-MOSFET −60 V (SQD50P06) + zener 15 V; cầu chì NANO2 10 A | Dòng vào tới ~11 A ở công suất tối đa |
| Không tự vẽ mạch 220 V AC | Biến áp cách ly, khoảng cách an toàn, chống cháy: dùng bộ nguồn đóng hộp có chứng nhận |
| MAX98357A và INMP441 cắm đứng | Không cần quay mặt nào, đỡ chiếm chỗ |

## Nguồn

- **Bản cảm biến:** 5 V vào (HLK-10M05), cầu chì tự phục hồi 2 A, AO3401A chống ngược; còi chọn 5 V hoặc 12 V từ cọc J15.
- **Bản đầy đủ:** 36 V vào từ bộ nguồn Mean Well LRS-xxx-36 (**chủ nhà chọn công suất**: LRS-350-36 9,7 A cho đủ 2×175 W;
  LRS-200-36 5,9 A mát hơn, nghe trong nhà vẫn dư). Trên bo tự hạ 12 V và 5 V; còi chọn 5 V hoặc 12 V bằng cầu hàn JP1.
- +3V3 lấy từ DevKit cho cảm biến, micro, op-amp khói, RF; DAC analog có LP5907 riêng.

## Sơ đồ chân ESP32-S3-DevKitC-1 (Espressif v1.1; GPIO35–37 dành cho PSRAM)

| Chức năng | GPIO | Chân DevKit |
|---|---|---|
| I2C SDA / SCL | 8 / 9 | J1-12 / J1-15 |
| PMS7003: nhận TX cảm biến / phát sang RX cảm biến | 17 / 18 | J1-10 / J1-11 |
| Hồng ngoại thu / phát | 4 / 5 | J1-4 / J1-5 |
| RF433 thu / phát (bản đầy đủ) | 6 / 7 | J1-6 / J1-7 |
| Khói: xung LED / ADC1 | 15 / 1 | J1-8 / J3-4 |
| Còi | 16 | J1-9 |
| I2S0 media → PCM5102A: BCK / LRCK / DIN (bản đầy đủ) | 10 / 11 / 12 | J1-16 / 17 / 18 |
| TPA3251 RESET (100 kΩ kéo xuống: tắt khi khởi động) / FAULT | 2 / 47 | J3-5 / J3-17 |
| I2S1 giọng nói: BCLK / WS (chung micro và loa) | 13 / 14 | J1-19 / J1-20 |
| Micro INMP441 SD | 21 | J3-18 |
| MAX98357A DIN / SD (bật loa) | 40 / 39 | J3-8 / J3-9 |
| Mở rộng LD2410C TX / RX | 41 / 42 | J3-7 / J3-6 |

## Module cắm vào (thứ tự chân mặc định; **đối chiếu với bảng thật trước khi đặt in**)

| Module | Rắc trên bo | Chân |
|---|---|---|
| ESP32-S3-DevKitC-1 | 2 hàng 1×22, cách nhau 22,86 mm | Theo bảng trên |
| SCD40, SGP41 | 1×4 cắm đứng | VCC, GND, SCL, SDA |
| BH1750 GY-30 | 1×5 cắm nằm | VCC, GND, SCL, SDA, ADDR (mass: 0x23) |
| INMP441 | 1×6 cắm đứng | SCK, WS, L/R (mass), SD, VDD, GND |
| MAX98357A | 1×7 cắm đứng | LRC, BCLK, DIN, GAIN (trống: 9 dB), SD (10 kΩ kéo xuống), GND, VIN; loa 4 Ω 3 W nối vào cọc của bảng |
| PMS7003 | header 2×5 bước 1,27 mm | 1-2 VCC 5 V, 3-4 GND, 7 RX, 9 TX |
| SRX882S / STX882 (bản đầy đủ) | hàng lỗ hàn đứng | GND, DATA, CS, VCC … ANT / DATA, VCC, GND |
| Buồng khói CBX | JST PH 4 chân | LED+, LED−, PD anode (mass), PD cathode — **phải tháo đo** |

## Bố trí

**Bản cảm biến 100×70:** DevKit nằm ngang sát mép trên, ăng-ten đầu phải (vùng cấm đồng). Dải giữa: GY-30 nằm, 4 bảng đứng,
mạch khói. Mép phải: jack và LED hồng ngoại. Mép dưới: 3 cọc vít, header PMS và mở rộng, JST buồng khói. Mắt thu IR mép trái.

**Bản đầy đủ 150×100:** dải x 104..110 để trống cho vách ngăn của vỏ (in vạch đứt, chữ SENSORS / AUDIO).
- Nửa cảm biến (trái): DevKit dọc sát vách, ăng-ten mép trên; GY-30, SCD40, SGP41, micro, MAX98357A, hồng ngoại, RF433,
  khói, còi.
- Nửa âm thanh (phải): DAC → op-amp vi sai → TPA3251 (chân tín hiệu quay trái, chân công suất quay phải) → 4 cuộn
  SRP1770TA 10 µH → tụ film → cọc loa mép phải; cọc 36 V mép phải; hàng dưới hai mạch LM2596.
- Tản nhiệt dán lưng TPA3251, đế ≥ 12 × 22 mm (vùng Dwgs.User); vùng dưới thân chip để GND + 4 via tản nhiệt.

**Đường dòng lớn (bản đầy đủ):** 2×175 W vào 4 Ω → ~6,6 A hiệu dụng mỗi kênh, 36 V vào tới ~11 A. IPC-2221 đồng 1 oz,
tăng 20 °C cần ~2,7 mm. Đoạn ra chân TPA3251 0,4–0,6 mm (bước 0,635 mm), xa chân 1–1,5 mm, cộng mảng đồng riêng bám dọc
+36V, OUT_A–D, loa, nguồn vào, nút chuyển mạch buck (`scripts/power_pours.py`). **Đặt in đồng 2 oz** (TI khuyên cho TPA3251).

GND đổ hai mặt; chân dán nối đặc, chân xuyên lỗ cầu nhiệt (dễ hàn mỏ); via khâu bước 4 mm và via vào mọi đảo đồng.

## In lụa

**Chỉ in một mặt (mặt trước), chỉ logo và tên bo** (chủ nhà chọn): icon mặt trời theo landing, chữ iNIX Smart và
"SENSOR NODE FULL REV B" / "SENSOR NODE REV B"; lớp in lụa mặt sau trống hoàn toàn. Tên linh kiện (R1, C2...) của chân đế
vẫn in để lắp ráp. Thứ tự chân cọc vít: xem bảng ở trên. Thêm nhãn hay khối mặt sau: `LABELS`, `SILK_LINES`, `BACK`
trong `scripts/layout_<bo>.py` (xem `scripts/silk.py`).

## Dựng lại

```bash
python3 scripts/make_parts.py          # ký hiệu, chân đế DevKit và Conn_01x07
bash scripts/build_all.sh full         # sơ đồ, bo, xếp chỗ, luật, đi dây, đổ đồng, khâu via, in lụa, kiểm
bash scripts/build_all.sh sensor
```

Bố trí từng bo: `scripts/layout_full.py`, `scripts/layout_sensor.py`. Kiểm: ERC, DRC, `gnd_islands.py` (GND liền một khối),
`check_board.py` (mỗi chân đúng mạng, góc 45°, bề rộng theo nhóm).

## Còn lại

1. **Đối chiếu bảng thật trước khi đặt in:** thứ tự chân và kích thước GY-30, SCD40, SGP41, INMP441, MAX98357A, PMS7003,
   SRX882; đo chân buồng khói CBX.
2. Chủ nhà chọn bộ nguồn 36 V; chọn tản nhiệt TPA3251 theo vỏ.
3. Dọn tên linh kiện in lụa chồng nhau (DRC chỉ cảnh báo).
4. Xuất Gerber, BOM hai bo (bản đầy đủ: đồng 2 oz).
5. Thiết kế vỏ in 3D theo STEP (vách ngăn nhiệt ở bản đầy đủ).
6. Phần mềm: micro → `voiced`, phát trả lời ra loa; điều khiển TPA3251 (RESET, đọc FAULT), âm lượng số.
