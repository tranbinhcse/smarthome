# Cụm cảm biến iNIX Smart: hai bo mẹ (đặc tả REV C, cập nhật 2026-11-19)

Hai bo chữ nhật, 2 lớp, đặt in và lắp linh kiện dán ở JLCPCB. Module ESP32-S3, USB-C, BH1750, MAX98357A, ampli và DAC
hàn thẳng lên bo; SCD41, SGP41, micro INMP441, PMS7003, buồng khói, RF433 vẫn cắm hoặc nối dây. Mọi chữ trên sơ đồ và bo ghi tiếng Anh (trình xem lỗi font tiếng Việt).

| Bo | Kích thước | Số bộ | Nguồn vào | Tệp |
|---|---|---|---|---|
| Bản cảm biến | 100 × 70 mm | 7 | 5 V (HLK-10M05) | `node_s.kicad_sch`, `node_s.kicad_pcb` |
| Bản đầy đủ | 150 × 100 mm | 3 | 36 V (bộ nguồn đóng hộp) | `node.kicad_sch`, `node.kicad_pcb` |

REV B (cắm DevKit, các bảng cảm biến cắm) ở commit `88fe0ae`; bo tròn Ø100 các lần trước đã bỏ.

## Chủ nhà chốt

- **Hàn module ESP32 lên bo thay DevKit** (JLC lắp sẵn, 2026-11-19); **SCD41 và micro giữ bảng cắm rời**; buồng khói
  tận dụng buồng có sẵn. Mọi bộ có không khí, khói (buồng quang CBX), hồng ngoại, còi, **micro nghe lệnh, loa nhỏ trả lời**.
- Hộp lắp **trên trần** (đầu báo khói chỉ hiệu quả trên trần). Mặt linh kiện quay xuống phòng.
- Bản đầy đủ: thêm RF433 và **ampli hàn chip TPA3251, nguồn 36 V** (không dùng ZK-TB21, không dùng bảng GY-PCM5102),
  **âm thanh chất lượng nhất**, **tách nửa âm thanh và nửa cảm biến**, vỏ có vách ngăn nhiệt.
- **Màn hình 5 inch: thiết bị rời gắn tường** (màn có sẵn ESP32-S3, lấy dữ liệu từ hub qua Wi-Fi), bo không đổi.
- Đặt in **JLCPCB 2 lớp** cả hai bo (không tự ăn mòn).
- In logo (icon mặt trời và chữ iNIX Smart), thông số bo, ký hiệu.

## Quyết định của người làm (Claude)

| Quyết định | Vì sao |
|---|---|
| ESP32-S3-WROOM-1-N16R8 hàn trên bo, ăng-ten sát mép (vùng cấm đồng) | S3 có 2 cổng I2S, đủ RAM nghe từ đánh thức; GPIO giữ như bản DevKit |
| 3V3: buck TLV62569 2 A (100k/22k → 3,33 V), vào qua 2 diode SS14 từ 5 V của bo hoặc từ USB | Ít toả nhiệt làm sai SCD41; cắm USB chỉ nuôi phần 3,3 V, không đẩy ngược vào LM2596/HLK |
| USB-C (nạp, log qua USB sẵn trong S3) + USBLC6 + CC 5,1k; nút RESET (EN, RC 10k/1 µF) và BOOT (IO0) | Không cần chip USB-UART |
| BH1750 hàn trên bo; SCD41 (CO2 tới 5.000 ppm) và SGP41 cắm đứng, góc xa module và buck | Chủ nhà chọn SCD41 cắm rời; JLC hết chip SGP41 |
| I2S1: INMP441 + MAX98357A chung xung nhịp; I2S0: PCM5102A (bản đầy đủ) | Giọng nói và media tách hẳn |
| TPA3251 stereo BTL, 600 kHz, OC 16,3 A (22 kΩ), độ lợi 20 dB | Theo mạch mẫu TI SLASE40D hình 25 |
| Op-amp OPA1656 (thay OPA1678 hết hàng, cùng chân) tạo tín hiệu vi sai cho TPA3251 (đệm + đảo, VREF 6 V) | TPA3251 thiết kế cho ngõ vào vi sai; chống ù, nhiễu tốt hơn đánh một đầu |
| LP5907-3.3 riêng cho analog DAC; EN lấy +3V3 | +3V3 chung nhiễu số; EN chỉ cần > 1,2 V |
| Tụ film MKP 1 µF ở lọc ra, tụ lưỡng cực âm thanh 10 µF ở tụ ghép | Tụ gốm X7R méo theo điện áp trong đường tín hiệu |
| 36 V → LM2596-12 → 12 V (TPA3251 cần 10,8–13,2 V, op-amp, còi) → LM2596-5 → 5 V | LM2596 hàn mỏ được, 40 V vào tối đa |
| Chống ngược 36 V bằng P-MOSFET −60 V (SQD50P06) + zener 15 V; cầu chì NANO2 10 A | Dòng vào tới ~11 A ở công suất tối đa |
| Không tự vẽ mạch 220 V AC | Biến áp cách ly, khoảng cách an toàn, chống cháy: dùng bộ nguồn đóng hộp có chứng nhận |
| MAX98357A hàn trên bo (SD_MODE từ GPIO: kênh trái; GAIN trống: 9 dB), loa qua JST PH 2 chân; INMP441 cắm đứng | Micro chip thu âm qua lỗ ở mặt dưới: hàn mặt linh kiện thì lỗ quay lên trần |

## Nguồn

- **Bản cảm biến:** 5 V vào (HLK-10M05), cầu chì tự phục hồi 2 A, AO3401A chống ngược; còi chọn 5 V hoặc 12 V từ cọc J15.
- **Bản đầy đủ:** 36 V vào từ bộ nguồn Mean Well LRS-xxx-36 (**chủ nhà chọn công suất**: LRS-350-36 9,7 A cho đủ 2×175 W;
  LRS-200-36 5,9 A mát hơn, nghe trong nhà vẫn dư). Trên bo tự hạ 12 V và 5 V; còi chọn 5 V hoặc 12 V bằng cầu hàn JP1.
- +3V3 từ buck TLV62569 trên bo cho module, cảm biến, micro, op-amp khói, RF; DAC analog có LP5907 riêng.

## Sơ đồ chân ESP32-S3-WROOM-1 (GPIO35–37 dành cho PSRAM; GPIO giữ như bản DevKit)

| Chức năng | GPIO | Chân module |
|---|---|---|
| I2C SDA / SCL | 8 / 9 | 12 / 17 |
| PMS7003: nhận TX cảm biến / phát sang RX cảm biến | 17 / 18 | 10 / 11 |
| Hồng ngoại thu / phát | 4 / 5 | 4 / 5 |
| RF433 thu / phát (bản đầy đủ) | 6 / 7 | 6 / 7 |
| Khói: xung LED / ADC1 | 15 / 1 | 8 / 39 |
| Còi | 16 | 9 |
| I2S0 media → PCM5102A: BCK / LRCK / DIN (bản đầy đủ) | 10 / 11 / 12 | 18 / 19 / 20 |
| TPA3251 RESET (100 kΩ kéo xuống: tắt khi khởi động) / FAULT | 2 / 47 | 38 / 24 |
| I2S1 giọng nói: BCLK / WS (chung micro và loa) | 13 / 14 | 21 / 22 |
| Micro INMP441 SD | 21 | 23 |
| MAX98357A DIN / SD (bật loa) | 40 / 39 | 33 / 32 |
| Mở rộng LD2410C TX / RX | 41 / 42 | 34 / 35 |
| USB D− / D+; BOOT; EN | 19 / 20; 0; – | 13 / 14; 27; 3 |
| Header dự phòng J17: 3 GPIO tự do (IO3 đọc analog ADC1, là chân strapping: không kéo lúc khởi động) | 38 / 48 / 3 | 31 / 25 / 15 |

## Module cắm vào (thứ tự chân mặc định; **đối chiếu với bảng thật trước khi đặt in**)

| Module | Rắc trên bo | Chân |
|---|---|---|
| SCD41, SGP41 | 1×4 cắm đứng | VCC, GND, SCL, SDA |
| INMP441 | 1×6 cắm đứng | SCK, WS, L/R (mass), SD, VDD, GND |
| Loa 4–8 Ω 3 W (MAX98357A trên bo) | JST PH 2 chân | 1 OUT+, 2 OUT− |
| PMS7003 | header 2×5 bước 1,27 mm | 1-2 VCC 5 V, 3-4 GND, 7 RX, 9 TX |
| SRX882S / STX882 (bản đầy đủ) | hàng lỗ hàn đứng | GND, DATA, CS, VCC … ANT / DATA, VCC, GND |
| Buồng khói CBX | JST PH 4 chân | LED+, LED−, PD anode (mass), PD cathode — **phải tháo đo** |
| **J17 dự phòng** (cảm biến rời sau này: HCHO, khí...) | header đực 1×8 bước 2,54 mm | 1 +5V, 2 +3V3, 3 GND, 4 SDA, 5 SCL, 6 IO38, 7 IO48, 8 IO3 |

## Bố trí

**Bản cảm biến 100×70:** mép trên: module ESP32 bên phải (ăng-ten sát mép, vùng cấm đồng), nút RESET/BOOT bên phải
module, USB-C và buck 3,3 V ở giữa, bảng SCD41, BH1750, bảng SGP41 ở góc trái. Dải giữa: logo, micro cắm đứng, MAX98357A và
đầu loa, mạch khói. Mép phải: jack và LED hồng ngoại. Mép dưới: 3 cọc vít, header PMS và mở rộng, JST buồng khói. Mắt thu IR mép trái.

**Bản đầy đủ 150×100:** dải x 104..110 để trống cho vách ngăn của vỏ (in vạch đứt, chữ SENSORS / AUDIO).
- Nửa cảm biến (trái): module ESP32 ở mép trên (ăng-ten sát mép), USB-C và buck bên trái, nút bên phải; dưới module:
  micro, MAX98357A, bảng SCD41, BH1750, bảng SGP41; mép trái và dưới: hồng ngoại, RF433, khói, còi.
- Nửa âm thanh (phải): DAC → op-amp vi sai → TPA3251 (chân tín hiệu quay trái, chân công suất quay phải) → 4 cuộn
  SRP1770TA 10 µH → tụ film → cọc loa mép phải; cọc 36 V mép phải; hàng dưới hai mạch LM2596.
- Tản nhiệt dán lưng TPA3251, đế ≥ 12 × 22 mm (vùng Dwgs.User); vùng dưới thân chip để GND + 4 via tản nhiệt.

**Header dự phòng J17:** bo node ở mép phải dưới nút bấm, bo full giữa module và vách (nút RESET/BOOT dời ra mép trái).
Cùng thứ tự chân trên hai bo; cùng J6 (5V, GND, UART, I2C) là đủ gắn thêm cảm biến I2C hoặc UART.

**Thu phát:** vùng trống đồng hai mặt dưới ăng-ten WiFi kéo ra hai bên (bo node x 110–142, bo full x 72–103,5; y tới
56,5 mm). Mắt thu IR cách LED IR 79–85 mm (bo node), 47 mm (bo full) và cách RF433 phát ~22 mm (bo full). Vỏ: không đặt
kim loại quanh ăng-ten (lỗ H2 bo node cách ~10 mm: vít nhựa); ống dẫn sáng cho BH1750 (mặt vỏ cách bo ~25 mm); loa
nhỏ và PMS7003 (có quạt) đặt xa micro.

**Đường dòng lớn (bản đầy đủ):** 2×175 W vào 4 Ω → ~6,6 A hiệu dụng mỗi kênh, 36 V vào tới ~11 A. IPC-2221 đồng 1 oz,
tăng 20 °C cần ~2,7 mm. Đoạn ra chân TPA3251 0,4–0,6 mm (bước 0,635 mm), xa chân 1–1,5 mm, cộng mảng đồng riêng bám dọc
+36V, OUT_A–D, loa, nguồn vào, nút chuyển mạch buck (`scripts/power_pours.py`). **Đặt in đồng 2 oz** (TI khuyên cho TPA3251).

GND đổ hai mặt; chân dán nối đặc, chân xuyên lỗ cầu nhiệt (dễ hàn mỏ); via khâu bước 4 mm và via vào mọi đảo đồng.

## In lụa

**Chỉ in một mặt (mặt trước), chỉ logo và tên bo** (chủ nhà chọn): icon mặt trời theo landing, chữ iNIX Smart và
"SENSOR NODE FULL REV C" / "SENSOR NODE REV C"; lớp in lụa mặt sau trống hoàn toàn. Tên linh kiện (R1, C2...) in cỡ 0,8 mm
(chủ nhà chọn; JLC khuyên ≥ 1 mm): `silk.py` tự xếp cạnh thân linh kiện, tránh pad, lỗ via, nét lụa và mép bo; chỗ
quá chật thì ẩn và in tên ra khi chạy (REV C: 9 linh kiện dán vùng ampli bo full, đều do JLC lắp). Thứ tự chân cọc vít: xem bảng ở trên. Thêm nhãn hay khối mặt sau: `LABELS`, `SILK_LINES`, `BACK`
trong `scripts/layout_<bo>.py` (xem `scripts/silk.py`).

## Dựng lại

```bash
python3 scripts/make_parts.py          # ký hiệu, chân đế BH1750 (WSOF6I) và Conn_01x07
bash scripts/build_all.sh full         # sơ đồ, bo, xếp chỗ, luật, đi dây, đổ đồng, khâu via, in lụa, kiểm
bash scripts/build_all.sh sensor
python3 scripts/export_jlc.py full    # BOM + CPL cho JLC lắp ráp (mã LCSC, độ xoay đã chỉnh), in danh sách hàn tay
python3 scripts/export_jlc.py sensor
cad kicad_pcb export node.kicad_pcb --to gerbers --out fab/node/gerber      # rồi khoan PTH/NPTH riêng:
cad run kicad-cli pcb export drill --excellon-separate-th -o fab/node/gerber/ node.kicad_pcb
(cd fab/node/gerber && zip ../node-gerber.zip node-*.gbr node-*.drl node-job.gbrjob)   # node_s tương tự
```

File đặt JLC ở `fab/<bo>/`. BOM chỉ gồm linh kiện dán có mã LCSC; CPL đã cộng độ xoay theo mô hình 3D của JLC
(SOIC/TSSOP/HTSSOP 270°, SOT-23/TO-252/TO-263/SS510 180°). Script dừng nếu một linh kiện dán chưa có mã: thêm vào
bảng `JLC` trong `scripts/export_jlc.py`. Hướng xoay linh kiện REV C đã soát trên trình xem JLC (đơn 2026-11-19):
USBLC6, MAX98357A cộng 270°, TLV62569 180°; USB-C, nút, BH1750, OPA1656 đúng sẵn. Module ESP32 tự hàn (JLC chỉ lắp
kiểu Standard, +$25/đơn); OPA1678 hết hàng nên dùng OPA1656 (cùng chân). Jack J10: rãnh khoan nới 0,65 mm (JLCDFM).

Đi dây (`scripts/route.py`): `FIRST_PLAN` của từng bo đi trước hết (cầu GND qua các vùng bó dây vây kín, vòng dòng
vào buck, chân bước 0,5 mm của MAX98357A, tín hiệu module đi xa), rồi buck/USB, ampli, tín hiệu module, mạch cục bộ.

Bố trí từng bo: `scripts/layout_full.py`, `scripts/layout_sensor.py`. Kiểm: ERC, DRC, `gnd_islands.py` (GND liền một khối),
`check_board.py` (mỗi chân đúng mạng, góc 45°, bề rộng theo nhóm).

## Còn lại

1. **Đối chiếu bảng thật trước khi đặt in:** thứ tự chân và kích thước SCD41, SGP41, INMP441, PMS7003, SRX882; đo chân buồng
   khói CBX.
2. Chủ nhà chọn bộ nguồn 36 V; chọn tản nhiệt TPA3251 theo vỏ.
3. Dọn tên linh kiện in lụa chồng nhau (DRC chỉ cảnh báo).
4. Đợt thử (2026-11-18) in đồng 1 oz. Muốn in 2 oz: nới vòng đồng lỗ chân J5 (0,175 mm) và J13 (0,225 mm) lên
   ≥ 0,254 mm (luật 2 oz của JLC); J5 bước 1,27 mm không đủ chỗ, phải đổi sang đầu cắm dán.
5. Vỏ in 3D: bản nháp ở `hardware/enclosure/` (đế bắt trần, nắp quay xuống phòng, vách nhiệt bản đầy đủ). Còn đo thật bảng SCD41/SGP41/INMP441, buồng khói, loa rồi sửa số trong `src/enclosure.py`.
6. Phần mềm: micro → `voiced`, phát trả lời ra loa; điều khiển TPA3251 (RESET, đọc FAULT), âm lượng số.
