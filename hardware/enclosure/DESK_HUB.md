# Vỏ để bàn bo full (desk hub), bản 6

Vỏ để bàn cho bo full REV C 150 × 100, màn 7" ESP32-8048S070C và nguồn hở KN10 36 V / KN8 24 V. Nguồn mô hình:
[`src/desk_hub.py`](src/desk_hub.py). Ảnh xem trước: `img/desk_hub_v6_*.png`.

Kích thước ngoài 198 × 151,5 × 134 mm. Mặt màn nghiêng 35°, đế vát (đáy nhỏ hơn thân), dải LED vàng 2 mm ở mặt trước và
2/3 hai hông. Dải LED này là LED trạng thái.

Vỏ in liền một khối; chỉ tấm đáy rời. Vít chỉ có ở đáy và 2 vít cạnh dưới màn; màn và bo giữ bằng ngàm.

## File CAD

| File | Nội dung |
|---|---|
| `STEP/desk_hub_assembly.step` | Cả cụm lắp ráp, đúng vị trí trong máy: vỏ, tấm đáy, khung đỡ, bo full, màn, nguồn, cảm biến, cổng. Mỗi chi tiết là một khối riêng có tên. |
| `STEP/desk_hub_{shell,plate,carrier}.step` | 3 chi tiết in, cùng tư thế in như STL / 3MF. |
| `3MF/desk_hub_{shell,plate,carrier}.3mf` | 3 chi tiết in dạng 3MF (`--tolerance 0.02`) sẵn sàng nạp Bambu Studio. |

## Chi tiết in (Bambu A1, PETG, lớp 0,2, đầu phun 0,4)

| STL / 3MF | Màu | Tư thế (đã xoay sẵn) | Ghi chú |
|---|---|---|---|
| `STL/desk_hub_shell.stl` (`3MF/desk_hub_shell.3mf`) | trắng | úp mặt màn xuống bàn | **Cần support cây trong lòng đế**, chỗ mặt sau vách hốc cổng (thành mái khi in úp). Support gỡ qua miệng đáy. Không đặt support quanh 2 móc bật ở trần. |
| `STL/desk_hub_plate.stl` (`3MF/desk_hub_plate.3mf`) | đen | nằm phẳng | Tấm đáy + vách chắn nhiệt mỏng 1,6 + 4 trụ nguồn + ngàm cảm biến khí + khe gió + hõm chân cao su. |
| `STL/desk_hub_carrier.stl` (`3MF/desk_hub_carrier.3mf`) | đen | mặt khung xuống bàn | Khung đỡ bo full: 2 gờ trên + 2 lẫy bật dưới giữ bo, 4 trụ tựa. |

**Màn hình:** vỏ chỗ mặt trước màn hình dày **4 mm**, khoét xuyên vừa kính đen **160 × 99 × 4** (cộng hở **0,2 mm** mỗi bên = **160,4 × 99,4**) để mặt kính đen nằm **bằng phẳng với mặt ngoài vỏ**. Mạch vàng **181 × 108 × 1** (tổng dày mô-đun 5 mm) tựa phẳng lên mặt trong vách 4 mm; phần khung đỡ mặt trong ôm quanh mép kính, có gờ chặn hai bên trái / phải, **2 gờ gài cố định mép trên mạch tại x = ±75 mm** (tránh khe thẻ `TF` và các giắc nối mép trên) và khe hở **29 mm** ở mép dưới phải (**138..167 mm** từ mép trái mạch, chừa **2,2 mm** vách trước) cho cáp cảm ứng FPC.

**Các chi tiết in liền vỏ:**
- Viền khung màn dày 4 mm và 4 khối góc nối ra vách hông; 2 lỗ mồi vít dưới sâu **2,6 mm** (còn **1,4 mm** mặt trước, không thủng mặt ngoài), 2 gờ gài cố định mép trên mạch màn tại **x = ±75 mm**.
- 2 móc bật treo từ trần tại **x = ±50 mm**, giữ thanh trên khung đỡ bo full.
- Dải liên kết sau rãnh LED: phần sau kênh LED còn liền 2 mm suốt rãnh, nối khối màn với đế.
- Ngàm chữ U cho mic INMP441 và module cảm biến sáng GY-302 (mặt trước).
- Trong vách hốc cổng lưng: ngàm chữ U cho mắt thu hồng ngoại VS1838B, 2 ống giữ LED hồng ngoại 5 mm.
- Vòng giữ loa Ø40 (2026-12-01): lỗ Ø40,3 (hở 0,15 mỗi bên), vách 2, cao 3,5 tính từ mặt trong vách hông, 3 mấu bấm dày 0,8 đè lưng vành loa 0,45 (cách vành 0,15), như vòng loa vỏ cảm biến đã in thử. Bản trước hở 0,3 và không mấu: vách hông đứng nên loa sẽ rơi vào trong.
- 4 trụ vít tấm đáy ở 4 góc, mỗi trụ có gân nối ra cả hai vách của góc (2 trụ sau nằm ngay trước vách hốc cổng).

**Ngàm trên tấm đáy:**
- PMS7003 đứng thẳng trên gờ tấm đáy, 2 lẫy bật ở hai đầu ngắn (không che cửa gió phía trước), 2 vấu chặn phía sau.
- SCD41 và SGP41 kê 4 chân cao 5 mm, mỗi bo có 2 lẫy bật ôm mép trước / sau và 2 vách chặn hai bên.

**Kiểm DFM** (`cad model dfm … --process printing --technology fdm --build-volume 256x256x256`, luật chung FDM với PETG): cả 3 chi tiết **OK** (0 lỗi), còn cảnh báo:
- Vỏ (`196.693 mm³`, 95 cảnh báo): mặt chìa dưới 45° khoảng 117,3 cm² (trong lòng đế, cần support như trên); cầu ngang trên các ô khoét cổng; lỗ Ø40,3 của vòng giữ loa nằm ngang; vài khe hẹp dưới 0,76 mm ở đỉnh khung U và gốc móc bật (nếu dính lại khi in không ảnh hưởng chức năng); 1 cạnh nhọn (`knife_edge`).
- Tấm đáy (`108.993 mm³`, 15 cảnh báo): mặt chìa trên ngàm cảm biến, nhịp cầu 13 mm, khe 0,2 mm và 2 cạnh nhọn ở chân gài.
- Khung đỡ (`17.424 mm³`, 4 cảnh báo): gờ và lẫy chìa dưới 45°.

Các luật DFM là luật chung, không phải giới hạn riêng của máy A1.

## Vật tư rời

| Món | Số lượng | Chỗ dùng |
|---|---|---|
| Ổ C8 gắn bấm 28,3 × 16 (khoét 19,2 × 12,2) | 1 | hốc cổng lưng |
| Công tắc bập bênh KCD1-101 6 A 250 V (khoét 13,2 × 20,2, đặt đứng) | 1 | hốc cổng lưng |
| Cọc loa 4P kẹp lò xo, tấm 64 × 18, lỗ vít cách 55 | 1 | hốc cổng lưng, vít M3 × 10 + 2 ê-cu |
| Đế cầu chì 5 × 20 kiểu ống nối dây + cầu chì T2A (chậm) | 1 | sau ổ C8; kiểm lại theo nhãn nguồn |
| Module GY-302 (BH1750) + 4 dây | 1 | ngàm U sau cửa sổ Ø3,2 mặt trước |
| LED phát hồng ngoại 5 mm 940 nm (D1, D2 của bo) + dây | 2 | ống giữ trong hốc cổng lưng: D1 giữa công tắc và cọc loa, D2 ở đầu phải hốc |
| Mắt thu hồng ngoại VS1838B (U2 của bo) + dây | 1 | ngàm U trong hốc cổng lưng, cạnh D1 |
| Dải LED vàng (LED trạng thái) | ~0,5 m | kênh sau ron trong rãnh LED |
| Dải silicone vàng dày 2,5 | ~0,5 m | ron phủ ngoài dải LED |
| Loa Ø40 4–8 Ω 3 W | 1 | vòng giữ sau khe hông trái |
| Vít M2.5 × 12 tự ren nhựa | 2 | cạnh dưới màn: xuyên khung đỡ + ống đệm + mạch màn vào khối đỡ (không dùng M2.5 × 14 vì vách trước dày 4 mm) |
| Ống đệm nylon Ø5 × 7, lỗ 2,6–2,8 (không ren) | 2 | giữa mạch màn và khung đỡ, ở 2 lỗ dưới |
| Vít nylon M3 × 10 + ê-cu | 4 | nguồn hở lên 4 trụ tấm đáy (vặn từ dưới) |
| Vít M3 × 12 tự ren nhựa | 4 | tấm đáy vào 4 trụ ở 4 góc vỏ (lỗ loe Ø6,4 dưới tấm) |
| Chân cao su Ø12 | 4 | hõm dưới tấm đáy |

## Cách ráp

Theo thứ tự của chủ nhà. Đặt vỏ úp mặt màn lên khăn mềm, miệng đáy quay lên, và lắp mọi thứ qua miệng đáy. Hốc cổng,
ron và dải LED lắp từ ngoài, lúc nào cũng được: bấm ổ C8 và công tắc vào hốc lưng, bắt cọc loa (vít M3, ê-cu phía trong),
đặt dải LED vào kênh trong rãnh rồi dán ron silicone vàng phủ ngoài. Dây dải LED đi vào trong qua lỗ Ø3 giữa mặt trước.

1. **Màn hình:**
   - Mạch màn rộng 181 mm, miệng đáy chỉ 175,3 mm, nên đưa màn vào nghiêng chéo khoảng 10° rồi xoay vào chỗ (trong khối
     màn rộng 193 mm).
   - Đưa mép trên mạch màn chéo nhẹ lên gài vào 2 gờ gài cố định trên trần (`x = ±75 mm`), rồi ép kính đen 160 × 99 × 4 lọt phẳng vào cửa vỏ 4 mm.
2. **Khung đỡ và bo mạch chủ:**
   - Đặt 2 ống đệm ở 2 lỗ dưới của mạch màn.
   - Ấn khung đỡ vào: thanh trên chạm vai chặn và gài vào 2 móc bật trên trần (`x = ±50 mm`).
   - Bắt 2 vít **M2.5 × 12** ở cạnh dưới (xuyên khung, ống đệm, mạch màn vào khối đỡ), vặn từ miệng đáy.
   - Đưa mép trên bo full vào 2 gờ trên của khung, ấn mép dưới qua 2 lẫy bật.
3. **Cảm biến, loa, mic:**
   - Loa Ø40 ấn thẳng vào vòng giữ (mặt màng áp vách khe hông) tới khi 3 mấu bấm kêu tách qua lưng vành.
   - Mic INMP441 và module GY-302: ấn từ phía sau vào khung chữ U của từng món, chấm keo.
   - Trong hốc cổng lưng: mắt thu VS1838B ấn từ trong vào khung chữ U; 2 LED hồng ngoại đẩy từ trong vào ống tới khi gờ LED
     chạm miệng ống.
   - Cắm dây về bo (mục Đấu dây).
4. **Mạch nguồn và cảm biến khí trên tấm đáy:** bắt nguồn lên tấm đáy bằng 4 vít nylon từ dưới. Ấn PMS7003, SCD41, SGP41
   vào ngàm của từng món ở khoang trước vách chắn nhiệt (ấn thẳng xuống, lẫy tự mở rồi gài). Cắm dây về bo.
5. **Nắp đáy:** úp tấm đáy vào, gờ 2 mm cắm vào miệng đáy.
6. **Vặn vít dưới đáy:** 4 vít M3 × 12. Dán 4 chân cao su.

**Đã kiểm:**
- Va chạm (`cad model interference`): chỉ còn 8 cặp chồng nhau nội bộ của mô hình linh kiện bo.
- Vỏ và khung đỡ đều liền một khối; không chi tiết nào lòi ra ngoài vỏ.
- Lát cắt giữa rãnh LED mặt trước có vật liệu nối (122 mm³); bản trước bằng 0, tức là khe xuyên vách.

**Chưa kiểm:**
- Độ bật của móc và lẫy mới tính tay (biến dạng dưới 2 %, PETG chịu được), chưa mô phỏng.
- Đường đưa màn qua miệng đáy mới tính hình học, chưa mô phỏng.
- Cần ráp thử sau khi in.

## Đấu dây

**220 V** (cẩn thận, nguồn hở không vỏ):
- C8 L → cầu chì T2A → công tắc → cọc L của nguồn.
- C8 N → cọc N của nguồn.
- Ổ C8 không có chân đất, nên để trống cọc PE của nguồn (vỏ nhựa).
- Bọc co nhiệt mọi đầu 220 V: chân C8, hai đầu cầu chì, chân công tắc.
- Kéo dây 220 V cách xa tản nhiệt và mạch thứ cấp.

**DC:** đầu ra nguồn → cọc 36 V mép phải bo full. Bo dùng được cả KN8 24 V và KN10 36 V. Báo cáo rà soát khuyên chạy
KN8 24 V trước. Đo điện áp ra không tải trước khi nối vào bo.

**Âm thanh:**
- Cọc loa mép phải bo (TPA3251) → cọc loa 4P ở lưng: đỏ +, đen −; nhìn từ sau, R bên trái, L bên phải.
- Loa Ø40 → JST PH 2 chân của MAX98357A.

**Hồng ngoại:** bo REV C không hàn D1, D2, U2 tại bo. Hàn dây từ 2 LED và VS1838B vào lỗ chân D1, D2, U2 trên bo full, như
bản vỏ đầy đủ (README bo, mục bo jack). Mắt thu quay ra sau: bấm remote từ phía trước thì nhờ phản xạ tường.

**Cảm biến:**
- SCD41, SGP41: rắc 1×4.
- INMP441: 1×6.
- PMS7003: header 2×5 bước 1,27.
- GY-302 → J17: chân 2 +3V3, 3 GND, 4 SDA, 5 SCL. Nối chân ADDR của module lên VCC để có địa chỉ 0x5C (BH1750 hàn trên
  bo là 0x23). Firmware cần thêm cảm biến thứ hai ở 0x5C.

**Màn:** 5 V từ LM2596-5 của bo.

**Dải LED trạng thái:** đầu điều khiển trên bo chưa chốt.

## Giả định cần đo lại và việc còn mở

1. Nguồn KN10 / KN8: dài × rộng × cao, vị trí 4 lỗ vít, phía đầu AC. Mô hình giả định 116 × 66 × 35, đầu AC bên trái.
2. Màn ESP32-8048S070C (**đã chốt theo số đo chủ nhà & ảnh mạch**):
   - kính đen 160 × 99 × 4 mm (nằm bằng mặt ngoài vách trước dày 4 mm), mạch vàng 181 × 108 × 1 mm (tổng dày 5 mm);
   - vùng hiển thị 153,84 × 85,63 mm trên kính 160 × 99; khe cảm ứng FPC ở rãnh khuyết mép dưới phải **138..167 mm**;
   - mép trên mạch mặt sau: `TF` ở `+31,5..+48,6 mm`, cụm giắc `JS-1.25`/`SH-1.0`/`Speak` ở `-63,8..+18,5 mm`, nên 2 gờ gài tại `±75 mm` nằm trên vùng mạch trống;
   - vẫn giữ giả định linh kiện mặt sau mạch màn nhô tối đa 6 mm và 4 lỗ góc cách mép 3 mm (cần kiểm lại khi ráp thử nếu dùng các giắc mép trên).
3. Bo full: 4 mm sát mép trái / phải gần 4 lỗ góc không có linh kiện (chỗ gờ và lẫy của khung đỡ ôm).
4. Cọc loa 4P: thân sau mặt bích sâu 8 mm (giả định). Loa Ø40: vành dày 2,5 (giả định chung với vỏ cảm biến); vành mỏng hơn thì loa rơ dọc trục, dày hơn 2,6 thì mấu không gài.
5. GY-302 18,5 × 13,9; VS1838B 7 × 6 × 5 (giả định).
6. PMS7003: cửa gió vẽ ở cạnh 48 × 12 quay ra trước; khe đáy hiện không trúng cửa gió. Cần ảnh con thật để chốt đường gió.
7. Bo SCD41, SGP41: mép trước / sau không có linh kiện ở giữa cạnh (chỗ lẫy ôm 0,8 mm).
8. Vật liệu: PETG không chống cháy, đặt gần nguồn 220 V; cân nhắc ASA hoặc PC cho vỏ.

## Dựng lại mô hình

`cad run src/desk_hub.py`. Hàm `shell()` có chốt kiểm: vỏ phải ra 1 khối hợp lệ, nếu không thì dừng và báo "vỏ dựng hỏng".
Phép gộp / khoét của OCC đôi khi hỏng khi worker của cad server ghép các bước lưu đệm với bước tính mới (cùng code, dựng trong
worker mới thì đúng). Gặp lỗi này thì dựng bằng một script ở đường dẫn mới (worker mới) hoặc khởi động lại cad server; file
STL / STEP bản này xuất từ bản dựng sạch như vậy và đã kiểm lại thể tích trên chính file.
