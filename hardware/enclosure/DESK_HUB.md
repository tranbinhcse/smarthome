# Vỏ để bàn bo full (desk hub), bản 8

Vỏ để bàn cho bo full REV C 150 × 100, màn 7" ESP32-8048S070C và nguồn hở KN10 36 V / KN8 24 V. Nguồn mô hình:
[`src/desk_hub.py`](src/desk_hub.py). Ảnh: `img/desk_hub_v8_*.png`.

Kích thước ngoài 198 × 151,5 × 134 mm (dáng giữ nguyên bản 7: mặt màn nghiêng 35°, đế vát 15° / 12°, dải LED vàng 2 mm).

**Bản 8 (2026-12-01)** sửa sau bản in thử bản 7. Bản 7 có 2 lỗi: hốc cổng in hỏng vì in úp mặt nên mái hốc treo, và kính màn
không lọt cửa. Chủ nhà chốt:
- Vỏ còn **2 mảnh**:
  - **thân**: vỏ + đáy liền một khối, gồm mọi ngàm giữ màn, bo full, nguồn;
  - **nắp hông phải** bắt 4 vít; chỗ ghép có vách dày 4 mm và ngàm âm dương.
- Cảm biến khí nằm trong **hộp cảm biến riêng** (khay + nắp trượt), lắp cảm biến xong mới đặt vào máy.
- Thân **in đứng trên hông trái** như ảnh chủ nhà gửi.
- Mọi linh kiện **luồn ngang vào qua miệng hông phải**.
- Ngàm **dày gấp 3** bản 7, vì PETG yếu.
- Cửa màn **dài thêm 5, rộng thêm 2**: 165,4 × 101,4.

Bỏ hẳn tấm đáy rời và khung đỡ bo của bản 7.

## File

| File | Nội dung |
|---|---|
| `STL/desk_hub_body.stl`, `3MF/desk_hub_body.3mf`, `STEP/desk_hub_body.step` | Thân, đã xoay đúng tư thế in (hông trái nằm trên bàn) |
| `STL/desk_hub_cover.stl`, `3MF/desk_hub_cover.3mf`, `STEP/desk_hub_cover.step` | Nắp hông phải, đã xoay đúng tư thế in (mặt ngoài nằm trên bàn) |
| `STL/desk_hub_sensor_box.stl`, `3MF/desk_hub_sensor_box.3mf`, `STEP/desk_hub_sensor_box.step` | Hộp cảm biến: khay + nắp trượt, chung một bàn in |
| `STEP/desk_hub_assembly.step` | Cả cụm đúng vị trí trong máy: thân, nắp, ron, màn, bo full, nguồn, cảm biến, cổng (mỗi chi tiết một khối có tên) |
| `print/desk_hub_{body,cover,sensor_box}/desk_hub_*.gcode.3mf` | Bản cắt sẵn cho Bambu A1 (không vào git, dựng lại theo mục cuối) |

## In (Bambu A1, PETG Basic, đầu 0,4, lớp 0,2, PEI nhám 70 °C, 245 °C)

| Chi tiết | Tư thế | Thời gian, nhựa | Support |
|---|---|---|---|
| Thân | hông trái nằm trên bàn, miệng hông phải ngửa lên, cao 178 | 9,0 h, 214 g | Tree support **chỉ** ở mặt ngoài sát bàn: dải vát chân 15° hông trái, đầu tấm than đáy, đáy rãnh LED hông trái (34 phút). Lòng máy không có cây đỡ. |
| Nắp | mặt ngoài nằm trên bàn, cao 25,5 | 3,5 h, 71 g | Tree support chỉ ở dải vát chân hông phải và đoạn tấm than đáy, ngoài mặt (34 phút). |
| Hộp cảm biến (khay + nắp) | nằm phẳng, cao 16,8 | 1,1 h, 41 g | Không cần (preset `process.json`). Nên in màu đen. |

Support được đánh dấu sẵn trên từng tam giác (`paint_supports`) rồi cắt lớp ở chế độ `tree(manual)`
(`print/presets/process_support_painted.json`). Nếu nạp STL / 3MF thường vào Bambu Studio và bật support tự động, cây đỡ sẽ leo
vào lòng thân qua cửa màn và các khe, mất thêm khoảng 3 giờ. Khi đó nên dùng file `.gcode.3mf` cắt sẵn, hoặc tô "chặn support"
trong lòng máy.

**In thân và nắp hông 2 lần riêng.** Mỗi mảnh chiếm 134 × 151 mm trên bàn, bàn A1 rộng 256 mm, nên đặt 2 mảnh chung một bàn
thì đè nhau (Bambu báo "Conflicts of gcode paths"). Hộp cảm biến in một lần riêng (khay và nắp chung bàn).

Cảnh báo còn lại khi cắt lớp thân, "1 overhang region could not get support", là một dải 106 mm² ở **lớp thứ 2** (cao 0,4 mm),
chỗ cung bo R30 của hông trái cong rời khỏi bàn. Mép đó chỉ vượt lớp đầu 0,2 mm, in bình thường. Nắp không còn cảnh báo.

**Sau khi in:** gỡ support ngoài dải vát chân. Mặt ghép thân / nắp nằm ở x = 178, thấp hơn mép phải cửa màn (x 181,7) và đầu
phải hốc cổng (x 182). Vì vậy dải vách phía trên cửa màn và đầu hốc vuông thuộc về nắp; trên thân, cửa màn và hốc cổng hở về phía
mặt ghép. Khi in đứng, thân không còn cầu ngang cửa màn hay mái hốc (chủ nhà 2026-12-01). Mặt ghép không hạ thấp hơn được nữa vì
ngàm GY-302 kéo tới x 177,4.

## Thân: các ngàm (in liền)

- **Màn:**
  - khung dày 4 quanh cửa kính 165,4 × 101,4;
  - gờ chặn mép trái mạch dày 6, nối vào vách trái;
  - 2 gờ trên cố định, tâm ở x = −76 và +67 (gờ phải nằm trọn trong thân, vẫn né khe TF), rộng 22, đè lưng mép trên mạch 0,8;
  - 2 thanh bật mép dưới dày 4,5, dài 40, chân ở x 28 và 104: thanh nằm dọc trục in nên in ra là cột thẳng, lẫy ôm lưng mạch
    1,0, mặt sau vát để màn ấn vào tự đẩy thanh;
  - mọi ngàm sau màn nằm trước đường luồn màn (độ sâu ≤ 8,0, màn luồn ở 8,3).
- **Bo full:** 2 khối rãnh mọc từ vách trái, ôm mép bo phía cọc J1 / J9:
  - rãnh sâu 3, má dày 4,5;
  - 2 đoạn y KiCad −153..−124 và −66..−47 (né J1, J9 và vòng loa), có chặn đầu dưới / trên.
- **Nguồn:** hõm lún 4 mm + 4 trụ, vít nylon từ dưới đáy. Nguồn dời ra trước 1,5 mm (y 58,5) cho lúc luồn ngang lọt qua 2 ống
  LED hồng ngoại.
- **Đáy chỗ hộp cảm biến:** 2 lưới khe trùng lưới đáy hộp (vào ở x 18, ra ở x 163) và 3 lỗ vít M3 (loe đầu dưới đáy). Bỏ vách chắn
  nhiệt và mọi ngàm cảm biến trên đáy: vách sau hộp làm việc chắn nhiệt.
- **Vòng giữ loa Ø40** + 3 mấu bấm (như vỏ cảm biến). **Ngàm chữ U** cho mic, GY-302, mắt thu hồng ngoại: thành dày 3, có nêm 45°
  dưới thành thấp nhất. **Ống LED hồng ngoại** trong hốc cổng.
- **Hốc cổng lưng:** x 14..182, hai đầu vuông. Đầu trái đổ đặc tới vách trái. Đầu phải nằm trên nắp và đổ đặc tới tấm nắp.
- **4 trụ vít nắp** ở miệng hông phải (y, z, bán kính): đáy (129,5; 10,2; 4,5) sau nguồn, lưng dưới (139,5; 46,25; 5), lưng trên
  (112,2; 94,25; 5), trần (85; 127,2; 4); trụ lưng lùi vào 1,5 khỏi vách cho mương chạy liền qua chân trụ. Mỗi trụ dài 14; dưới trụ có côn lệch, đỉnh côn nằm trên vách nên in đứng không có điểm treo;
  đầu trụ có hõm Ø6,3 nhận chốt định vị của nắp.
- **Khe gió đáy** chạy dọc trục in (in đứng không thành cầu). **Khe gió lưng** giữ dáng cũ: in đứng mỗi khe là cầu 18 mm.

- **Chỗ ghép với nắp:** trong dải ±8 mm quanh mặt ghép, vách trần, lưng, vách trước dưới dày **4 mm** (chỗ khác 2,5). Mặt màn ở
  mặt ghép vốn dày 4 nhờ khung kính. Giữa vách có **mương** rộng 1,6 sâu 1,2 nhận gân của nắp (nắp: gân rộng 1,2 nhô 1 mm). Mương chạy
  liền trần, lưng (qua chân 3 trụ vít), vách trước dưới và **ngang đáy** (giữa bề dày tấm than, y 13..141); chỉ ngắt ở mặt màn và
  miệng hốc cổng (vách hốc 2,5 không đủ chỗ). Ảnh: `img/desk_hub_v8_seam_joint.png`.

Mọi khối nhô xa khỏi vách đều có chân vát 45° phía dưới theo phương in.

## Hộp cảm biến (in riêng, nên dùng nhựa đen)

- **Khay** dài x 11,5..176,5, cao 16,8 (đáy hộp nằm trên sàn máy, đỉnh hộp z 22,8, dưới dải liên kết LED và đáy bo full). Vách 2,
  đáy 1,6. Đoạn rộng (x ≤ 125, mặt trước y 13,6) chứa 3 cảm biến; đoạn hẹp bên phải lùi mặt trước về y 19 né header GY-302.
  Mặt sau y 58 (nguồn bắt đầu ở 58,5).
- **Gió:** vào 6 khe đáy đầu trái, đi dọc qua SGP41, SCD41, PMS7003, ra 4 khe đáy đầu phải. Đáy máy có khe trùng chỗ. Hộp kín 4 phía
  và có nắp, chặn khí nóng từ bo full và nguồn.
- **SGP41, SCD41:** mạch trượt ngang vào rãnh từ phải sang tới chạm đầu rãnh: gờ đỡ dưới 1,2, lưỡi đè trên 1,2 dày 1,6, má 2,4.
- **PMS7003:** đặt từ trên xuống, tựa vách sau; trước nó hở 3,1 cho cửa gió. Chặn hai đầu (thấp 1,8 cho 2 mạch kia trượt qua) và
  2 chốt trước ở 2 góc. Nắp ép trên (hở 0,3).
- **Nắp trượt** dày 1,6, hình bậc theo khay, luồn vào rãnh từ đầu trái. Khi hộp đã nằm trong máy, đầu trái sát vách trái nên nắp không
  tuột ra.
- **Khe luồn dây** ở vách sau: ổ 10 chân PMS7003 (x 88..100) và dây SCD41 / SGP41 (x 26..48). Luồn dây xong dán băng keo kín.
- **3 trụ vít** trong khay, bắt M3 × 10 tự ren từ dưới đáy máy.

## Nắp hông phải

Phần vỏ từ x = 178 tới 198, gồm:
- dải vách trước phía trên cửa màn: mép phải cửa màn nằm trên nắp;
- đầu phải hốc cổng: vuông, đổ đặc tới tấm nắp (in úp thì mặt đầu hốc hướng lên);
- trọn bo R8, dải vát chân hông phải và đoạn tấm than đáy x 178..186 (đoạn gân ngang đáy nằm trong đó; in úp nó sát bàn, có
  support ngoài mặt);
- cụm khe hông phải;
- gờ chặn mép phải mạch màn;
- 2 khối rãnh ôm mép bo phía J10: rãnh sâu 1,5 vì SW1, SW2 cách mép 1,9; 2 đoạn y KiCad −153..−110 và −90..−47 để né J10;
- 4 ống vít: lỗ M3, hõm đầu vít Ø6,2 khoét tới cách mặt ghép 3 mm, chốt định vị Ø6 cao 1,8.

## Vật tư rời

| Món | Số lượng | Chỗ dùng |
|---|---|---|
| Vít M3 × 12 tự ren nhựa | 4 | nắp hông vào 4 trụ thân (ăn 9 mm vào trụ, lỗ mồi sâu 13) |
| Vít nylon M3 × 10 + ê-cu | 4 | nguồn hở lên 4 trụ đáy (vặn từ dưới) |
| Vít M3 × 10 tự ren nhựa | 3 | hộp cảm biến, vặn từ dưới đáy máy |
| Băng keo (nhôm hoặc vải) | ít | dán kín 2 khe luồn dây của hộp cảm biến |
| Ổ C8 gắn bấm 28,3 × 16 (khoét 19,2 × 12,2) | 1 | hốc cổng lưng |
| Công tắc bập bênh KCD1-101 6 A 250 V (khoét 13,2 × 20,2, đặt đứng) | 1 | hốc cổng lưng |
| Cọc loa 4P kẹp lò xo, tấm 64 × 18, lỗ vít cách 55 | 1 | hốc cổng lưng, vít M3 × 10 + 2 ê-cu |
| Đế cầu chì 5 × 20 kiểu ống nối dây + cầu chì T2A (chậm) | 1 | sau ổ C8; kiểm lại theo nhãn nguồn |
| Module GY-302 (BH1750) + 4 dây | 1 | ngàm U sau cửa sổ Ø3,2 mặt trước |
| LED phát hồng ngoại 5 mm 940 nm (D1, D2 của bo) + dây | 2 | ống giữ trong hốc cổng lưng |
| Mắt thu hồng ngoại VS1838B (U2 của bo) + dây | 1 | ngàm U trong hốc cổng lưng |
| Loa Ø40 4–8 Ω 3 W | 1 | vòng giữ sau khe hông trái |
| Dải LED vàng (LED trạng thái) | ~0,5 m | kênh sau ron trong rãnh LED |
| Dải silicone vàng dày 2,5 | ~0,5 m | ron phủ ngoài dải LED |
| Chân cao su Ø12 | 4 | hõm dưới đáy |

Bản 8 bỏ: vít M2.5 × 12, ống đệm nylon (khung đỡ bo cũ), vít tấm đáy.

## Cách ráp

Đặt thân đứng như khi dùng, miệng hông phải quay về phía người ráp. Phần lắp từ ngoài (ổ C8, công tắc, cọc loa, ron + dải LED)
làm lúc nào cũng được.

1. **Hộp cảm biến** (làm trước khi gắn module GY-302: chân header của nó nhô ra chỗ hộp đi qua):
   - ngoài máy: trượt SGP41 vào rãnh trái nhất, rồi SCD41 vào rãnh giữa (từ phải sang); đặt PMS7003 từ trên xuống; luồn dây ra
     2 khe vách sau; luồn nắp vào từ đầu trái; dán băng keo kín 2 khe dây;
   - luồn cả hộp ngang qua miệng hông phải, ở đúng độ cao đáy, tới khi đầu trái chạm vách vát hông trái;
   - vặn 3 vít M3 × 10 từ dưới đáy máy.
2. **Loa, mic, cảm biến sáng, hồng ngoại:**
   - loa Ø40 ấn vào vòng giữ hông trái tới khi 3 mấu bấm qua lưng vành;
   - mic, GY-302 (sau khi đã đặt hộp cảm biến): ấn vào ngàm U, chấm keo;
   - VS1838B ấn vào ngàm U trong hốc cổng; 2 LED đẩy vào ống tới khi gờ LED chạm miệng ống.
3. **Nguồn:** luồn ngang vào, nâng khoảng 2,5 mm cho chân hàn qua đầu trụ, đặt xuống 4 trụ, vặn 4 vít nylon từ dưới đáy.
4. **Màn:**
   - Luồn ngang qua miệng hông phải, kính quay ra trước, mạch nằm sau khung khoảng 4 mm. Đẩy tới khi mép trái mạch chạm gờ chặn
     trái.
   - Hạ màn khoảng 1 mm, rồi ấn thẳng ra trước cho kính lọt cửa. 2 thanh bật dưới tự bị đẩy xuống, rồi bật lại ôm lưng mạch.
   - Đẩy màn lên khoảng 1 mm cho mép trên mạch lọt dưới 2 gờ trên.
   - Tháo màn: ấn 2 thanh bật xuống, hạ màn 1 mm, kéo ra sau.
5. **Bo full:** bắt dây vào J1 (36 V) và J9 (loa) trước. Luồn bo ngang, mặt linh kiện quay vào trong, mép có cọc J1 / J9 đi
   trước, cho tới khi mép này lọt vào 2 rãnh liền thân. Cắm các dây còn lại (mục Đấu dây).
6. **Nắp:** đóng ngang vào. Gân giữa vách nắp lọt rãnh trên thân, 2 rãnh trên nắp ôm mép bo còn lại, gờ chặn ôm mép phải màn,
   4 chốt định vị lọt hõm đầu trụ. Vặn 4 vít M3 × 12.
7. Dán 4 chân cao su.

## Đấu dây

**220 V** (cẩn thận, nguồn hở không vỏ):
- C8 L → cầu chì T2A → công tắc → cọc L của nguồn.
- C8 N → cọc N của nguồn.
- Ổ C8 không có chân đất, nên để trống cọc PE của nguồn (vỏ nhựa).
- Bọc co nhiệt mọi đầu 220 V: chân C8, hai đầu cầu chì, chân công tắc.
- Kéo dây 220 V cách xa tản nhiệt và mạch thứ cấp.

**DC:** đầu ra nguồn → cọc 36 V (J1) mép phải bo full (trong vỏ, mép này nằm phía hông trái, cắm vào rãnh liền thân: bắt dây J1, J9 trước khi luồn bo). Bo dùng được cả KN8 24 V và KN10 36 V. Báo cáo rà soát khuyên chạy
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

## Đã kiểm (bản 8, worktree `node-pcb`)

- Va chạm cả cụm (`cad model interference`): chỉ còn 8 cặp chồng nhau nội bộ của mô hình linh kiện bo (như bản 7).
- DFM in FDM (`cad model dfm … --process printing --technology fdm --build-volume 256x256x256`, luật chung, không phải giới hạn
  riêng của A1), chạy trên cả mô hình lẫn file STL:
  - thân **OK** (0 lỗi), 263.819 mm³;
  - nắp **OK** (0 lỗi), 83.616 mm³;
  - hộp cảm biến **OK** (0 lỗi), 34.915 mm³.
- Chỗ ghép: vách cách mặt ghép 6 mm đo được 4,00 mm ở trần và lưng (chỗ khác 2,50); gân nắp nhô 1,00 mm vào mương sâu 1,20,
  không chạm.
- Mảng treo (cắt lát theo phương in, tìm mảng mới không có lớp dưới đỡ): đã bỏ gốc lẫy PMS ngoài tấm than, chân kê cảm biến,
  đầu côn trụ vít, mẩu tấm than trên nắp; mặt ghép hạ xuống x 178 bỏ luôn cầu mép cửa màn và mái hốc cổng. Thân: 0 mảng treo.
- Mặt chìa theo tư thế in đứng (đo riêng theo toạ độ máy): mặt chìa lớn của thân đều nằm ngoài mặt, sát bàn (dải vát chân, đầu
  tấm than, đáy rãnh LED) hoặc là cầu ngắn (khe lưng 18 mm, lỗ cổng). Trong lòng chỉ còn gờ khung 1,5 mm,
  đáy hõm nguồn 4 mm và vấu chặn PMS 6 mm. Hai mặt 181 mm² ở y 131 là lỗ ống LED Ø5,2 nằm ngang, không cần đỡ.
- Đường lắp (`cad run src/desk_hub_paths.py`):
  - màn luồn ngang (cả lúc hạ 1 mm) **không chạm thân**;
  - lúc ấn màn ra cửa, chỗ chạm chỉ nằm trong 2 thanh bật (đúng thiết kế); đẩy lên hết thì 0 chạm;
  - bo full luồn ngang (hộp bao từng linh kiện kéo dài ra ngoài hông phải) **không chạm**;
  - nguồn luồn ngang (nâng 2,5) **không chạm**;
  - hộp cảm biến luồn ngang ở độ cao lắp từ ngoài hông phải (không có GY-302) **không chạm**. Đã thử gài lỗi (mặt trước hộp
    ra y 11,5, quệt ngàm mic): báo chạm 109,8 mm³; trả lại thì sạch.
  Phép kiểm này đã thử gài lỗi (cho ngàm lấn đường luồn màn) và báo chạm 17,4 mm³; trả lại thì sạch.
- Cắt lớp Bambu Studio thành công cả 2 file. Đã đọc lại thông số trong G-code: A1, đầu 0,4, PETG, 245 °C, PEI nhám,
  `tree(manual)`; support chỉ nằm trong 15 mm đầu của cả thân lẫn nắp. Cảnh báo của Bambu: xem mục In.

## Chưa kiểm

- Lực bấm và độ bền thanh bật màn, lẫy cảm biến: mới tính tay (uốn dưới 2 %), chưa mô phỏng, chưa in thử.
- Thao tác hạ / ấn / đẩy màn và luồn nghiêng cảm biến dưới gờ trước: mới kiểm bằng hình học.
- Chất lượng cầu khi in đứng ở khe lưng (18 mm); bo R8 ở mép sát bàn của thân và nắp.
- Rãnh mép bo rộng 2,1 cho mạch 1,6 (mạch thật trong mô hình KiCad dày 1,51) và chốt định vị nắp (hở 0,15): cần ráp thử.
- Kiểm đường lắp chưa gồm dây cáp và chưa gồm đường đóng nắp (nắp đóng dọc trục x, chỉ kiểm ở vị trí cuối).
- Hộp cảm biến: độ kín thật (khe nắp trượt 0,15, khe dây), lưu lượng gió qua lưới đáy khi máy đứng trên chân cao su, độ vừa của
  rãnh mạch cảm biến và nắp trượt.
- Ngàm âm dương ở chỗ ghép: gân 1,2 × 1 trong mương 1,6 × 1,2 (hở 0,2 mỗi phía) cần ráp thử.

## Giả định cần đo lại và việc còn mở

1. **Kính màn thật:** cửa 165,4 × 101,4 theo chủ nhà (bản 7 160,4 × 99,4 không lọt). Mạch 181 × 108 × 1 giữ nguyên. Linh kiện
   mặt sau mạch màn giả định nhô tối đa 6.
2. Nguồn KN10 / KN8: dài × rộng × cao, 4 lỗ vít, phía đầu AC. Mô hình giả định 116 × 66 × 35, đầu AC bên trái.
3. Bo full: mép trái (cọc J1, J9) 3 mm và mép phải 1,5 mm không có linh kiện ngoài J1, J9, J10. Đã đối chiếu với mô hình KiCad.
4. Loa Ø40: vành dày 2,5 (giả định chung với vỏ cảm biến).
5. Cọc loa 4P: thân sau mặt bích sâu 8 (giả định). GY-302 18,5 × 13,9; VS1838B 7 × 6 × 5 (giả định).
6. PMS7003: cửa gió vẽ ở cạnh 48 × 12 quay ra trước, ổ 10 chân giữa cạnh sau. SCD41, SGP41: mép trước / sau trống 1,5 mm suốt
   chiều dài (chỗ rãnh ôm).
7. Vật liệu: PETG không chống cháy, đặt gần nguồn 220 V; cân nhắc ASA hoặc PC cho thân.

## Dựng lại

```
cad run src/desk_hub.py                     # mô hình + cụm + bản in (thân, nắp)
cad run src/desk_hub_paths.py               # kiểm đường lắp, phải ra "KẾT QUẢ: SẠCH"
cad model export <id desk_body_print> STL/desk_hub_body.stl 3MF/desk_hub_body.3mf --tolerance 0.02    # STEP xuất riêng
cad model export <id desk_cover_print> STL/desk_hub_cover.stl 3MF/desk_hub_cover.3mf --tolerance 0.02
cad model export <id desk_sensor_box_print> STL/desk_hub_sensor_box.stl 3MF/desk_hub_sensor_box.3mf --tolerance 0.02   # cắt lớp với process.json, không support
cad run src/paint_support.py 3MF/desk_hub_body.3mf print/desk_hub_body/desk_hub_body_paint.3mf
cad run src/paint_support.py 3MF/desk_hub_cover.3mf print/desk_hub_cover/desk_hub_cover_paint.3mf -1
BambuStudio <…_paint.3mf> --load-settings "print/presets/process_support_painted.json;print/presets/printer.json" \
  --load-filaments print/presets/filament-1.json --arrange 1 --slice 0 --outputdir <thư mục tuyệt đối> --export-3mf <tên>.gcode.3mf
```

Phép gộp / khoét của OCC đôi khi hỏng khi worker của cad server ghép các bước lưu đệm với bước tính mới. Gặp lỗi "vỏ dựng hỏng"
hoặc "hỏng khi khoét" thì chạy `cad server stop && cad server start` rồi dựng lại. Thân và nắp đều có chốt kiểm: mỗi mảnh phải ra
đúng 1 khối hợp lệ.
