# Vỏ in 3D: bo cảm biến và bo đầy đủ (REV C)

| Bo | Kích thước ngoài | Mô hình |
| --- | --- | --- |
| Cảm biến 100×70 | lục giác 130 (cạnh–cạnh) × 147 (đỉnh–đỉnh), dày 28,7 mm tính cả tấm đế | `src/sensor_box.py` (hộp + tấm đế, không vít) |
| Đầy đủ 150×100 | lục giác 176 (cạnh–cạnh) × 200 (đỉnh–đỉnh), dày 34,6 mm tính cả tấm đế | `src/full_box.py` (hộp + tấm đế + hốc jack, không vít trong hộp) |

Chạy `cad run src/sensor_box.py`, `cad run src/full_box.py` (build123d). Hai vỏ dùng chung hình học lục giác
(`src/hexgeo.py`) và các chi tiết của vỏ cảm biến (ngàm tấm đế, lưỡi giữ buồng khói, càng bấm bo, lỗ chấm, khe
sáng, vòng loa, buồng khói Ø25). Vỏ hộp chữ nhật cũ của bo đầy đủ (`src/enclosure.py` FULL, buồng khói Ø42) đã bị thay; STL, STEP, bàn in, ảnh
của vỏ cũ và khối mạch in thử đã in xong được dọn khỏi `STL/`, `STEP/`, `print/`, `img/` (2026-11-19, nằm trong Thùng rác).

**Sửa sau bản in thử 2026-11-19** (chủ nhà: vách 1,2 yếu, ngàm không giữ, bo và loa lỏng, buồng khói lỏng): vách 2 mm;
mộng ghép hộp – tấm đế (tấm đế có gờ nửa trong vách cao 2, hộp chừa viền nửa ngoài ôm gờ); ngàm tấm đế làm lại (mấu
xuyên thủng cửa sổ khung, mặt giữ phẳng, đầu mấu móc); càng bấm bo dày 2 cách mép bo 0,2 (trước 1,6 và 0,7); vòng giữ
loa dày 2 hở 0,15; buồng khói khoá xoay (3 tai trên đĩa đáy lùa dưới 3 ngàm chữ L trên mặt), lưỡi bấm nắp buồng rộng
11 đè 1,45 mm. Mặt cắt ngàm: `img/latch_section.png`
(tấm đế ở trên như khi treo trần).

**Sửa sau bản in hộp full 2026-11-20** (chủ nhà: vách có khe gió ọt ẹt ở mặt không bám đế): khe gió thấp nhất dời lên chừa
dải vách đặc dày đủ 2 mm trên viền mộng (trước khe ăn vào chỗ viền chỉ còn 0,9); khe 2 mm cách 5 (cột giữa khe 3 mm, trước
2); gân trong vách nhô 1,5, cao 2, chạy giữa 2 hàng khe (mặt dưới dốc 50°, in không treo; chừa lưỡi ngàm và đoạn sát buồng
khói); hộp full thêm 2 ngàm ở cạnh trái (6 ngàm, mọi cạnh trừ hốc jack đều bám đế).

**Sửa đợt 2 ngày 2026-11-20** (chủ nhà xem STL trước khi in): bỏ đĩa sáng rời, vòng WS2812 và hộp gom sáng ở giữa,
thay bằng 2 khe sáng dọc cạnh trái, phải; mặt hộp full chỉ còn 8 vòng lỗ thưa (cách 5 mm trong vòng, 4 mm giữa vòng) căn đúng tâm mặt, phủ qua cả BH1750 và mic (không lỗ riêng); lỗ mắt thu tròn; hộp full
giằng 3 cạnh trái, khe gió còn 2 hàng (phần sát miệng hộp liền) và căn giữa mỗi cạnh ở cả hai hộp. Bo jack bỏ RJ45 (không làm bo AP) và USB-C (nạp
firmware một lần qua J16 trước khi lắp vỏ, sau đó OTA); IR dời khỏi mặt hộp full ra hốc jack (2 LED hai đầu hốc, mắt
thu cạnh LED trên); 36 V vào đổi sang jack tròn DC 5,5 × 2,5 mm 10 A.

## Vỏ bo cảm biến (lục giác, chủ nhà chốt theo hình mẫu)

Lục giác đều, hai cạnh trái/phải đứng. Hình mẫu ghi 120 × 120 nhưng bo 100 × 70 cùng buồng khói, PMS7003, loa không
lọt, nên nới ra 130 mm giữa hai cạnh phẳng. Dày 28,7 mm (PMS7003 dán sau bo là thứ sâu nhất). Vách 2 mm, mặt
1,6 mm, mép mặt bo tròn R4 cho cảm giác mỏng; riêng 1,2 mm sát mặt là vát 45° tiếp tuyến cung bo, vì hộp in úp mặt
xuống bàn mà cung tròn sát bàn in sẽ bị treo. Logo in lụa sau, mô hình không vẽ.

Từ trần xuống phòng:

| Tầng | Phần |
| --- | --- |
| Tấm đế (bắt trần) | 4 vít trần; phủ kín cả đáy hộp, cùng viền lục giác ngoài (dày 3 mm, chỉ chừa lỗ luồn dây Ø14); gờ mộng cao 2 ở nửa trong vách (dày 0,95, hở viền hộp 0,15), ngắt ở các lưỡi; 4 khung ngàm dày 2, cao 6,5, cửa sổ xuyên mép phẳng; mép tấm đế dưới mỗi ngàm có khe cạy 6 × 1,2 luồn tới dưới dốc mấu |
| Hộp (một khối) | Mặt liền vách 2 mm, phía trần mở; miệng chừa viền ngoài dày 0,9 cao 2,2 ôm gờ tấm đế; 4 lưỡi ngàm dài 20 (2 ở vách trái, 2 ở vách phải, ngoài nhóm khe gió): mấu xuyên cửa sổ khung, mặt giữ phẳng ăn 2,5 mm, đầu mấu ló 0,5 qua khung chúc xuống 45° móc mép trong khung (hộp treo thì móc khoá); khe đứng 0,5 trên mặt giữ để đẩy hộp lên nhả móc; nhóm khe gió giữa mỗi cạnh sát trần |
| Góc trên (ngoài bo) | Buồng khói Ø25 đứng suốt chiều sâu hộp: đĩa đáy có 3 tai nhô ra (nửa dưới, giữa 2 ống ngắm) khoá xoay vào 3 ngàm chữ L trên mặt trong: ấn buồng vào lệch 15° rồi xoay về tới chặn, tai nằm dưới mấu (hở 0,2), vách ngoài ngàm định tâm; nắp phía trần nằm dưới 2 lưỡi bấm rộng 11 ở 2 cạnh trên (đè 1,45 mm; sâu hơn thì lưỡi vướng lá mê cung khi lắp), cách tấm đế 2 mm |
| Tầng sau bo (15,5 mm) | PMS7003 dán băng keo xốp 2,5 mm lên lưng bo (vùng trống trên RV1). SCD41, SGP41 nằm dẹt |
| Bo mạch | Mặt linh kiện quay ra mặt, cách mặt 7 mm; tựa 4 trụ mọc từ mặt (2 trụ phía cọc vít có chốt qua lỗ bo), giữ bằng 4 càng bấm mép bo dày 2, cách mép bo 0,2 |
| Mặt | Lỗ chấm xếp vòng quanh tâm (gió vào, tiếng loa, mic), 2 khe sáng rộng 2 dài 40 dọc cạnh trái, phải; LED IR nhô ra, mắt thu (lỗ tròn Ø8,8 trên bệ tròn: thân mắt thu nhô qua mặt), BH1750; loa áp mặt trong vòng giữ dày 2 (hở vành loa 0,15) ở đỉnh dưới |

**Khe sáng trạng thái** (chủ nhà 2026-11-20: bỏ đĩa sáng rời, vòng WS2812 và hộp gom sáng; giữa mặt in liền):
2 khe xuyên mặt rộng 2 mm, đầu tròn, giữa cạnh đứng trái và phải, tâm khe cách mép ngoài 8 mm; dài 40 (vỏ cảm biến),
60 (vỏ đầy đủ), đối xứng. Sau gắn dải nhựa tán sáng dày 2 vào khe, dải LED WS2812 phía sau, hàn dây vào J17 (5V, GND,
IO48). Cách giữ dải LED chưa vẽ: chốt khi có hàng. Vỏ cảm biến dưới khe trống sẵn. Vỏ đầy đủ có rãnh 5 × 5 dưới khe
trái, khuyết đầu giằng y 95. Khe phải nằm trên khối đặc trần hốc jack: rãnh mở vào phía bo, trần rãnh vát 45° (in úp
mặt không treo), khối còn ≥ 1,4 trên trần hốc. Firmware đổi màu theo chất lượng không khí (xanh lá tốt, xanh dương
cần lưu ý, cam xấu như hình mẫu). Logo in lụa giữa mặt (vùng trống Ø44 trong vòng lỗ trong cùng).

Gió: vào lỗ mặt ở góc trên/dưới (ngoài bo che), qua tầng sau bo, ra khe hông sát trần; buồng khói (lỗ mặt bao quanh,
khe hông 2 cạnh trên ngay cạnh), PMS7003, SCD41/SGP41 nằm trên đường gió. Mic INMP441 nằm dẹt giữa bo và mặt (ô x 119–133, y 95–109 toạ độ bo), nghe qua 7 lỗ nhỏ.

**Hàn tay** (cắm từ mặt sau bo, hàn ở mặt trước): cọc vít J1, J14, J15; J5, J6, J8, J13; RV1. SCD41 (J2) và SGP41 (J3)
hàn chân cong 90° cho bảng nằm dẹt cách lưng bo 3 mm: SCD41 ngả về phía vách trái, SGP41 về phía phải. J17 hàn 3 dây
dải LED khe sáng, không lắp hàng rào. Mặt trước: LED IR D1, D2 (đầu LED cách mặt trước bo 11,6 mm để nhô qua mặt), mắt thu
U2. Không hàn jack J10 (đã có 2 LED IR), không khoét lỗ USB-C (nạp firmware lần đầu, sau đó cập nhật qua WiFi; cần nạp
lại thì lấy bo ra). J7 không dùng đế cắm: INMP441 nối dây ngắn.

## Vỏ bo đầy đủ (lục giác, chủ nhà duyệt bố cục 2026-11-19)

Giống vỏ cảm biến nhưng lớn hơn: lục giác đều 176 mm giữa hai cạnh phẳng (bo 150 × 100 vừa đoạn vách phẳng, mỗi bên
còn 11,8 mm), dày 34,6 mm. Cạnh phải có hốc lõm chứa cổng. Mặt cách mặt trước bo 11,4 mm: cuộn cảm L4..L7 cao 10,2,
tụ C40..C43 10,6, **tản nhiệt TPA3251 cao tối đa 8 mm** (chủ nhà chọn để giữ vỏ mỏng; ở 2 × 150 W liên tục ampli dễ
nóng và tự giảm công suất).

**Vách chắn nhiệt** (chủ nhà chọn 2026-11-19, giữ bo REV C): khi treo trần, tầng trước bo (ampli TPA3251, cuộn L4..L7,
2 IC nguồn LM2596) nằm dưới bo; khí nóng bốc lên vòng qua mép bo sẽ vào tầng cảm biến sau bo. Khung kín dày 1,2 cách
mép bo 0,3, từ mặt lên quá lưng bo 1 mm, chạy dọc mép trái, mép trên và mép dưới bo tới x 160; tầng trước thành buồng
kín chỉ thoát qua 2 ống khói ở mép trên/dưới đoạn x 160–200 (phía ampli), lên khoang sau bên phải (bo jack) rồi ra khe
hông cạnh xiên phải sát trần. Hai vách ống khói cao suốt hộp ở x 160 tách ống khói khỏi vùng đỉnh trên (buồng khói)
và đỉnh dưới (loa); vách trên tấm đế ở x 160 (từ tấm đế lên cách lưng bo 0,3) tách khoang cảm biến (PMS7003, SCD41,
SGP41, RF433) khỏi khoang nóng. Khoang cảm biến lấy gió sạch từ lỗ mặt ngoài bo (bên trái, đỉnh trên, đỉnh dưới), ra
khe hông các cạnh trái. Khung chừa chỗ: càng mép trái (khe 1 mm hai bên), dây buồng khói vào J13, dây loa từ J8; vách
tấm đế có khe 6 × 4 luồn 5 dây IR từ bo jack sang chân D1, D2, U2 bo chính. Ảnh: `img/full_box_thermal.png`, `img/full_plate_baffle.png`.

| Tầng | Phần |
| --- | --- |
| Tấm đế (bắt trần) | 4 vít trần; phủ kín đáy hộp; gờ mộng và 4 khung ngàm như vỏ cảm biến (gờ ngắt ở hốc jack); rãnh sâu 1 nhận chân vách hốc jack; khe 7,3 × 68 mm dưới hốc jack (liền rãnh) cho dây từ trần xuống cắm cổng; vách chắn nhiệt cao 16,7 ở x 160 |
| Hộp (một khối) | Mặt liền vách 2 mm, miệng ôm gờ tấm đế như vỏ cảm biến; 6 lưỡi ngàm: 4 ở cạnh xiên gần hai đỉnh trái/phải, 2 ở cạnh trái (như vỏ cảm biến); gân trong vách; giằng 3 cạnh trái theo nét chủ nhà vẽ (cạnh xiên trên x 78, cạnh xiên dưới x 82, cạnh trái y 95: cả 3 rơi giữa 2 khe gió): vách cao suốt hộp nối vách ngoài với khung kín như vách ống khói; khe gió 2 hàng căn giữa mỗi cạnh (ngàm đối xứng thì khe đối xứng): một hàng sát mặt bo trên cả 6 cạnh (tầng ampli), một hàng tầng sau bo trên 5 cạnh, phần sát miệng hộp liền cho cứng |
| Hốc jack (cạnh phải) | Lõm 11 mm, dài 77 mm, cao từ tấm đế tới ngang mặt sau bo; góc bo R4, mép miệng bo R1,5. Vách hốc 1,2 (mép bo jack chỉ cách mặt cổng 1,5 nên không dày vào trong được): chân vách cắm sâu 1 mm vào rãnh tấm đế, chân vách đáy hốc dày thêm 1,2 dưới các lỗ cổng (chủ nhà: cắm rút dây dễ gãy). Bo jack nằm ngang cách tấm đế 1,8 mm (chân cổng cắt còn 1,5 mm dưới bo), bắt 2 vít M2 tự ren từ dưới vào 2 trụ; 2 trụ liền khối với 2 móc cứng mép phải bo chính, ăn vào vách ngoài và lên tới mặt (chủ nhà: không để lơ lửng); chỉ đầu cổng ló qua lỗ khoét đúng cỡ (hở 0,2), phẳng mặt vách đáy hốc; LED IR, mắt thu nhìn ra qua lỗ tròn Ø5,4. In úp mặt không cần chống đỡ: khoảng chết trên trần hốc (giữa mép bo và vách ngoài) đổ đặc làm chân cho trần hốc và vách đáy hốc; phần trụ thò dưới bo vát 45° |
| Đỉnh trên | Buồng khói lớn Ø40 (chủ nhà 2026-11-20: góc còn rộng, buồng Ø25 khó chắc) đứng suốt chiều sâu, cao 27,95 cả nắp (`full_smoke_chamber`, nắp riêng `full_smoke_cap` Ø43,2): thân như buồng Ø42 cũ, 2 ống ngắm nằm trong vòng lá. Nằm khít tam giác giữa 2 vách trên (nắp cách 0,3) và khung kín mép bo (cách 0,9) nên không xê dịch ngang; đĩa đáy giữa 3 vấu trên mặt (hở 0,15), nắp dưới 2 lưỡi bấm rộng 11 đè 1,45 mm. Không khoá xoay |
| Tầng sau bo (17 mm) | PMS7003 dán băng keo xốp 2,5 mm (ô x 95–143, y 52–89); khoang chừa bo AP 40 × 56 × 13 (x 103–143, y 92–148); tụ C12, C13, RV1, RF433 hàn lật; SCD41, SGP41 nằm dẹt |
| Bo mạch | Mặt linh kiện quay ra phòng; tựa 4 trụ mọc từ mặt (2 trụ mép trái có chốt); mép phải trượt vào dưới 2 móc cứng (y 55, y 145, dày gấp 3 càng thường, liền trụ vít bo jack); 3 càng dẻo dày 2: mép trái y 82, mép trên và dưới x 175 (phía ống khói); khung kín quanh mép trái, trên, dưới |
| Mặt | 8 vòng lỗ chấm quanh tâm mặt, lỗ cách 5 mm trong vòng, 4 mm giữa vòng (356 lỗ) (chủ nhà: bớt lỗ cho gọn) và cụm lỗ Ø2 trên loa (tâm + 4 vòng 6, 12, 18, 24 lỗ cách đều); BH1750 và mic nằm dưới lỗ vòng (không lỗ riêng): ống chắn sáng côn quanh BH1750 (chân Ø5,6 tránh tụ C71, C72, loe Ø8,4 sát mặt) hứng lỗ vòng cách tâm cảm biến 1,7, mic nghe qua lỗ vòng cách cổng 1,8 và 2,9; lỗ chấm chỉ xuyên mặt, không khía ống hay khung kín bên dưới; 2 khe sáng rộng 2 dài 60 dọc cạnh trái, phải; không còn LED IR, mắt thu (dời ra hốc jack); ống sáng BH1750; cổng mic INMP441 (nằm dẹt trên bo ở ô x 104–118, y 52–66, dây về J7); loa Ø40 áp mặt ở đỉnh dưới |

**Bo jack** (`hardware/node-pcb/jack.kicad_sch`, `jack.kicad_pcb`, 28,5 × 91 mm, 2 lớp; dựng bằng
`scripts/jack_sch.py`, `board_setup.py jack`, `jack_pcb.py`; file đặt JLC ở `hardware/node-pcb/fab/jack/`): bo thụ
động nằm ngang cách tấm đế 1,8 mm, cùng toạ độ bo chính; bản 3D có mô hình cổng (`scripts/jack_3d.py`) nằm trong
cụm lắp vỏ (`jack_board`, `ref/jack.step`). Ló qua vách đáy hốc, tâm theo y: LED IR D1 64,6, mắt thu U2 71,16
(VS1838B, thấu kính cao 7,65 trên bo), loa L 86,5, loa R 99 (Kefa KF2EDGR-5.08-2P, C441204, 15 A, chân 1 dưới là +),
36 V vào 115 (jack DC 5,5 × 2,5 mm GlobTek JACK-L-PC-10A-RA(R), 10 A 50 V, chốt giữa +), LED IR D2 134,4. Hai LED IR
5 mm nằm ngang (chân bẻ 90°, trục cao 3 trên bo, đầu đèn lùi 0,2 sau mặt vách) nối tiếp. Dây ra bo chính hàn qua
lỗ: W1 loa (thứ tự trùng J9: R−, R+, L−, L+, thẳng dưới J9), W2 36 V (thẳng dưới J1; mảng đồng hai mặt từ W2 tới
jack DC, vùng cấm đi dây quanh), W3 5 dây IR vào lỗ chân linh kiện không hàn trên bo chính: 1 +5 V → chân 2 D1, 2 IR_R
→ chân 1 D2, 3 IR_VCC → chân 3 U2, 4 GND → chân 2 U2, 5 IR_IN → chân 1 U2; tụ C1 100 nF lọc nguồn sát U2. JLC lắp C1;
hàn tay 2 cọc cắm, jack DC, 2 LED, U2. Datasheet jack DC: chạy liên tục 10 A ở 55 °C thì chốt giữa nóng hơn 130 °C;
nghe nhạc thường dòng 36 V trung bình 1–2 A. Chân đế KF2EDGR vẽ từ khung KiCad MSTBA theo datasheet Kefa, jack DC theo
"PCB LAYOUT" của GlobTek (`scripts/gen_jack_parts.py`): soát lại với linh kiện thật trước khi đặt mạch.

**Bo AP** (chủ nhà chốt cỡ 2026-11-19, mạch làm sau): 38 × 54 mm, linh kiện cao ≤ 10,4 mm quay về trần, dán băng
keo xốp 2,5 mm lên lưng bo chính như PMS7003 (x 104–142, y 93–147, z −14,5..−2,5); 2 lỗ M2 chéo góc dự phòng. Bo chính
che ăng-ten về phía phòng nên kéo ăng-ten (IPEX) ra sát vách.

**Hàn tay vỏ đầy đủ** (khác lắp mặc định): tụ C12, C13, biến trở RV1, module RF433 (J11, J12) cắm từ mặt trước, hàn ở
mặt trước cho thân nằm sau bo; SCD41 (J2), SGP41 (J3) hàn chân cong 90° nằm dẹt sau bo; J1, J9, J14 không hàn cọc vít
(dây hàn thẳng vào lỗ); không hàn J10. Không hàn LED IR D1, D2, mắt thu U2 trên bo chính (đã sang bo jack): hàn 5
dây W3 bo jack vào lỗ chân của chúng.

## In

PETG, lớp 0,2 mm, đầu phun 0,4 mm, không cần chống đỡ. File `STL/` đã quay đúng tư thế in. Bàn in tối thiểu 220 ×
220 mm (Bambu A1 256 × 256 vừa).

Kiểm in: `cad model dfm <id> --build-volume 256x256x256`. Vỏ cảm biến: tấm đế, buồng khói nhỏ và nắp buồng đạt; hộp quá nhiều mặt (lỗ chấm) nên bước dò tự cắt của kiểm in hết hạn mức, không đo được, Bambu Studio cắt lớp được
không báo lỗi. Vỏ đầy đủ: tấm đế, buồng khói đạt; hộp như vỏ cảm biến (không còn lỗi vách mỏng), đo bằng cắt lớp.

**Đã cắt lớp sẵn** (Bambu Studio 2.9, preset của chủ nhà: Bambu Lab A1 đầu 0,4, 0.20mm Standard @BBL A1, Bambu PETG
Basic, tấm PEI nhám 70 °C, đầu 245 °C, không chống đỡ, 2 vách, đặc 15 %), `print/`:

| Bàn in | File | Thời gian | Nhựa |
| --- | --- | --- | --- |
| 1: hộp lục giác vỏ cảm biến (úp mặt) | `print/sensor_box/sensor_box.gcode.3mf` | 2 h 36 | 49 g |
| 1b: tấm đế vỏ cảm biến | `print/sensor_base/sensor_base.gcode.3mf` | 0 h 56 | 34 g |
| 1c: buồng khói Ø25 + nắp (vỏ cảm biến), **nhựa đen** | `print/sensor_smoke/sensor_smoke.gcode.3mf` | 0 h 29 | 5 g |
| 1–1c gộp: cả bộ vỏ cảm biến một bàn, AMS 2 nhựa (1 trắng, 2 đen) | `print/sensor_all/sensor_all.gcode.3mf` | 7 h 05 | 138 g (88 g vào vật, 50 g xả khi đổi nhựa 103 lần) |
| 2: hộp lục giác vỏ đầy đủ (úp mặt) | `print/full_box/full_box.gcode.3mf` | 4 h 24 | 101 g |
| 2b: tấm đế vỏ đầy đủ | `print/full_plate/full_plate.gcode.3mf` | 1 h 47 | 63 g |
| 2c: buồng khói Ø40 + nắp (vỏ đầy đủ), **nhựa đen** | `print/full_smoke/full_smoke.gcode.3mf` | 0 h 48 | 11 g |

Bàn gộp: hộp và tấm đế xoay 45° lồng theo đường chéo bàn A1 (mô hình `sensor_print_plate`), buồng khói, nắp buồng
góc trái trên, tháp xả nhựa x 165, y 10. Đổi nhựa mỗi lớp suốt chiều cao buồng khói đen nên lâu gần gấp đôi và tốn
thêm 50 g so với in 3 bàn 1–1c riêng (tổng 4 h 01, 88 g). Dựng lại: `cad model export <id sensor_print_plate>
print/sensor_all/layout.3mf --tolerance 0.02`, rồi `python3 src/slice_sensor_all.py`. Khi gửi in, gán nhựa 1 trắng,
2 đen vào đúng khe AMS.

Cắt lại khi đổi mô hình: `print/presets/` (đã ghi `curr_bed_type` Textured PEI Plate), lệnh
`BambuStudio <stl...> --load-settings "print/presets/process.json;print/presets/printer.json" --load-filaments
print/presets/filament-1.json --arrange 1 --slice 0 --outputdir <thư mục tuyệt đối> --export-3mf <tên>.gcode.3mf`.

## Khối mạch in thử (ráp thử vỏ khi chưa có mạch)

`src/dummies.py`: bo + linh kiện thành khối in, mỗi linh kiện cao hơn 0,5 mm là một khối theo hộp bao mô hình 3D của nó
(to hơn hoặc bằng linh kiện thật); LED IR là trụ Ø5 tới đầu LED, cổng bo jack đúng tiết diện mặt cổng, LED IR và mắt
thu bo jack là trụ Ø5 tới sau mặt vách hốc. Linh kiện mặt sau theo khối giữ chỗ (hàn lật, nằm dẹt, PMS7003 kèm băng keo). Bo có linh kiện
hai mặt in hai nửa tách ở giữa bo: nửa trên (mặt trước) và nửa dưới (mặt sau), mỗi nửa nằm phẳng không chống đỡ; in
xong dán lưng vào nhau, xỏ vít M3 qua 4 lỗ góc để canh. Đặt lại vào vỏ (`dummy_full_fit`, `dummy_sensor_fit`): không
khối nào chạm vỏ, buồng khói, loa.

Chủ nhà đã in (2026-11-19: bo đầy đủ 2 nửa + bo jack + bo AP, bo cảm biến 2 nửa, nhựa đen); STL và bàn in đã dọn.
Vỏ sửa sau đó vẫn lọt các khối này (`dummy_full_fit`, `dummy_sensor_fit` không chạm). Khối bo jack đã in là bản
có RJ45, USB-C: không còn khớp hốc mới, in lại `dummy_jack` nếu muốn ráp thử. In lại: `cad run src/dummies.py`
rồi xuất STL các mô hình `dummy_*`.

## Buồng khói in sẵn

Buồng quang in rời bằng nhựa đen; chỉ mua LED hồng ngoại và photodiode cắm vào. Hai cỡ, cùng nguyên lý: vách mê
cung xiên 40° chắn sáng ngoài nhưng cho khói lọt từ sườn, bẫy sáng chữ V đối diện LED, hai ống ngắm khẩu độ 3 mm lệch
nhau 135° (photodiode chỉ thấy ánh sáng tán xạ thuận 45° từ hạt khói, không nhìn thẳng LED), mặt phẳng quang cách đĩa
buồng 9 mm.

| Vỏ | File | Cỡ | Cách lắp |
| --- | --- | --- | --- |
| Cảm biến | `STL/sensor_smoke_chamber.stl` + `STL/sensor_smoke_cap.stl` | vòng lá Ø25, cao 22,05 cả nắp; 16 lá; LED, photodiode nằm trong 2 ống nhô ngoài vòng lá (gờ đèn tựa miệng ống) | đứng ở góc trên lục giác, đĩa đáy áp mặt hộp, 2 ống chĩa về phía bo |
| Đầy đủ | `STL/full_smoke_chamber.stl` + `STL/full_smoke_cap.stl` | vòng lá Ø40, cao 27,95 cả nắp; 24 lá; 2 ống ngắm nằm trong vòng lá (LED, photodiode cắm từ ngoài vào, gờ đèn tựa miệng ống) | đứng khít góc trên lục giác, đĩa đáy giữa 3 vấu, nắp dưới 2 lưỡi bấm |

In tấm 1d và 2d bằng PETG **đen**, càng mờ càng tốt (mặt bóng phản xạ làm tăng tín hiệu nền). Nhựa sáng màu không dùng
được: ánh sáng LED xuyên vách.

Đấu J13 (JST PH 4 chân): 1 chân dài LED (anode), 2 chân ngắn LED (cathode), 3 anode photodiode (GND), 4 cathode
photodiode. Chân photodiode xác định bằng đồng hồ đo diode (que đỏ ở anode thì đọc ~0,5 V), không dựa vào độ dài
chân. Chỉnh độ nhạy bằng biến trở RV1 khi có khói thử, ngưỡng báo đặt trong firmware.

## In lụa logo

Logo iNIX Smart in lụa lên mặt nạ/mặt nắp sau khi in 3D (chủ nhà chọn; mô hình không khắc). Mặt trời và chữ Be
Vietnam Pro SemiBold như landing, xếp chồng như logo trên bo; hai màu: mặt trời vàng hổ phách #f6b93b, chữ xanh đậm
#1e293b. File vẽ 1:1 (mm) cho thợ in: `LOGO/<bo>_logo.svg` (có màu), `LOGO/<bo>_logo.dxf` (nét).

| Mặt | Cỡ logo | Vị trí (nhìn thẳng mặt, buồng khói ở trên) |
| --- | --- | --- |
| Vỏ cảm biến (lục giác 130) | 26,2 × 11,7 mm | giữa mặt, trong vòng lỗ trong cùng |
| Vỏ đầy đủ (lục giác 176) | 26,2 × 11,7 mm | giữa mặt, trong vòng lỗ trong cùng, dùng chung file `LOGO/sensor_logo.*` (`LOGO/full_logo.*` là của nắp hộp chữ nhật cũ) |

Mặt in úp xuống tấm PEI nhám nên mặt nhám đều: in lụa bám tốt nhưng nét mảnh hơi rỗ; muốn mặt nhẵn để in lụa sắc, in
trên tấm PEI nhẵn (High Temp Plate) có bôi keo cho PETG dễ tách. Dựng lại file vẽ: `cad run src/logo_svg.py`, DXF:
`cad model export <id sensor_logo_art (sensor_box.py) | full_logo_art> LOGO/<bo>_logo.dxf`.

## Vật tư lắp

Vỏ cảm biến (mỗi bộ):

- 4 vít trần Ø3,5–4 đầu bằng cho tấm đế (lỗ Ø4,5, loe chìm phía hộp); không cần ốc cấy, trụ lục giác, vít trong hộp.
- Băng keo xốp 2 mặt dày 2,5 mm cho PMS7003; chân cong 90° cho SCD41, SGP41.
- 2 đoạn dải LED WS2812 cho 2 khe sáng, 2 dải nhựa trong/mờ dày 2 làm tán sáng, 3 sợi dây về J17 (cách giữ dải LED
  chốt khi có hàng).
- Buồng khói: 1 LED hồng ngoại 5 mm 940 nm (thân Ø5, gờ Ø5,8), 1 photodiode 5 mm 940 nm vỏ đen lọc ánh sáng thấy
  được (PD333-3C/H0/L2 hoặc tương đương), 1 cáp JST PH 4 chân 2 đầu (vỏ cảm biến: dài 15 cm, J13 ở góc dưới phải bo
  tới buồng ở góc trên).

Vỏ bo đầy đủ: 4 vít trần Ø3,5–4 đầu bằng; 2 vít M2 × 6 tự ren cho bo jack; bo jack như mục "Bo jack" (5 dây mảnh W3
cho IR); phích DC 5,5 × 2,5 mm có dây 1,5 mm² từ bộ nguồn LRS; dây loa ≥ 0,75 mm²; dải LED + dải tán sáng cho 2 khe
sáng; băng keo xốp 2,5 mm cho PMS7003; bộ buồng khói như trên (cáp JST PH 4 chân
15 cm); tản nhiệt dán lưng TPA3251 12 × 22 mm, **cao ≤ 8 mm**, có đệm tản nhiệt 0,5 mm; loa Ø40 cho J8.

## Lắp vỏ cảm biến

1. Hàn tay theo mục "Hàn tay" ở trên.
2. Hộp úp mặt xuống bàn: ấn loa vào vòng ở đỉnh dưới (3 mấu bấm vành), gắn dải tán sáng và dải LED vào 2 khe sáng;
   INMP441 đặt dẹt vào ô của nó.
3. Ấn bo vào (mặt linh kiện quay xuống mặt hộp): 2 lỗ phía cọc vít lọt 2 chốt, 4 càng kêu tách (càng dày 2, ấn hơi mạnh).
4. Dán PMS7003 lên lưng bo bằng băng keo xốp 2,5 mm (ô x 99–147, y 62–99). Buồng khói: cắm LED, photodiode vào hai ống
   ngắm, úp nắp buồng. Đặt buồng vào góc trên, xoay lệch 15° theo chiều kim đồng hồ (nhìn từ lưng hộp) so với vị trí
   lắp để 3 tai đĩa đáy nằm ngoài 3 ngàm, ấn xuống tới mặt (nắp lọt dưới 2 lưỡi bấm ở 2 cạnh trên), rồi xoay ngược lại
   tới chặn: 3 tai lùa dưới mấu, 2 ống ngắm chĩa về phía bo. Cắm cáp J5, J13, J8, J17.
5. Bắt tấm đế lên trần, luồn dây nguồn/còi qua lỗ tấm đế, đấu vào cọc vít.
6. Ấn thẳng hộp lên tấm đế (viền hộp ôm gờ tấm đế, 4 ngàm ở hai cạnh trái/phải) tới khi kêu tách. Kéo thẳng không
   nhả: mặt giữ phẳng, đầu mấu móc mép khung khi hộp treo. Tháo: đẩy hộp lên sát trần (hết khe 0,5) cho móc nhả, cắm
   tua vít dẹt vào khe cạy ở mép tấm đế dưới một ngàm, bẩy lên dốc mấu cho lưỡi bung ra; lần lượt từng ngàm.

## Lắp vỏ bo đầy đủ

1. Nạp firmware qua J16 trên bàn (một lần, sau đó cập nhật OTA). Hàn tay theo mục "Hàn tay vỏ đầy đủ"; hàn dây bo
   jack vào J1, J9 và 5 dây IR (W3) vào lỗ chân D1, D2, U2.
2. Hộp úp mặt xuống bàn: loa vào vòng ở đỉnh dưới, dải tán sáng + dải LED vào 2 khe sáng (dải bên phải luồn vào
   rãnh trên hốc jack từ phía bo), INMP441 dán dẹt lên bo.
3. Lắp bo (mặt linh kiện quay xuống mặt hộp) nghiêng, mép trái nâng ~3 mm cho qua khung kín:
   mép phải (phía hốc jack) áp xuống 4 trụ rồi đẩy sang phải cho trượt vào dưới 2 móc cứng, sau đó hạ mép trái vào
   trong khung cho 2 chốt lọt lỗ, 3 càng dẻo kêu tách. Luồn dây buồng khói, dây loa qua khe chừa ở khung, 5 dây IR qua khe vách tấm
   đế. Dán PMS7003. Buồng khói Ø40: cắm LED, photodiode, úp nắp, thả đĩa đáy vào giữa 3 vấu ở góc trên (2 ống chĩa sang hai
   bên, về phía bo), ấn tới khi nắp lọt dưới 2 lưỡi bấm.
4. Bo jack nằm ngang (song song mặt hộp), cổng chúc vào trong hộp, đầu cổng hướng vách hốc: hạ bo xuống cách vách
   hốc ~2 mm (hạ thẳng vào chỗ thì đầu cổng vướng vách dưới lỗ), tới mức đáy 2 trụ thì đẩy về vách cho đầu cổng lọt
   lỗ, phẳng mặt ngoài vách; bắt 2 vít M2 từ phía miệng hộp vào 2 trụ. Mặt cắt: `img/jack_step1_lower.png`,
   `img/jack_step2_slide.png`.
5. Bắt tấm đế lên trần (khe dây nằm dưới hốc jack, phía cạnh phải); kéo dây loa, dây nguồn 36 V (phích DC) từ trần qua khe.
6. Ấn thẳng hộp lên tấm đế tới khi 6 ngàm kêu tách (chân vách hốc jack lọt rãnh tấm đế), cắm dây vào cổng trong hốc.
   Tháo như vỏ cảm biến: đẩy hộp lên cho móc nhả, tua vít bẩy từng ngàm qua khe cạy.

## Số đo giả định: đo thật rồi sửa mô hình, chạy lại

| Hằng số | Giả định | Ảnh hưởng |
| --- | --- | --- |
| `PLUGIN` J2 SCD41 | bảng 21 × 18 mm (vỏ cảm biến: nằm dẹt, cao 8 mm; vỏ đầy đủ: cắm đứng) | chiều cao vỏ |
| `PLUGIN` J3 SGP41 | 16 × 13 mm | |
| `MIC` INMP441 | 14 × 14 mm, dày 3 mm nằm dẹt | ô và lỗ mic trên mặt |
| `SPK_RIM`, `SPK_MAG` (vỏ cảm biến) | vành Ø40 × 2,5, nam châm Ø25 × 3,5 | vòng giữ loa trên mặt |
| `PMS` | 48 × 37 × 12 mm | kẹp góc, khe gió vách |
| `chamber_body`, `chamber_small` ống ngắm Ø5,2 | LED, photodiode 5 mm thân Ø5, dài 8,6 | ống ngắm buồng khói: đèn lỏng thì bôi keo nến |
| `IO_JACKS`, `IR_SIDE` (vỏ đầy đủ) | mặt cổng theo datasheet: KF2EDGR 10,16 × 8,4, jack DC 10 × 10; LED IR Ø5, mắt thu VS1838B | lỗ khoét vách đáy hốc, lỗ IR Ø5,4 |
| `AP_BAY` (vỏ đầy đủ) | bo AP ≤ 40 × 56 × 13 mm | chọn bo AP rồi chỉnh khoang |
| RF433 (bo đầy đủ) | module cao ≤ 14 mm, hàn lật sau bo; anten lò xo uốn nằm | |

Chưa có chỗ cho radar LD2410C (J6): sóng 24 GHz không xuyên qua bo, nên nếu dùng phải đặt bằng cáp ở trước bo (vỏ
cảm biến: giữa bo và mặt, mặt nhựa cho sóng qua).

## Dựng lại

`ref/`, `STEP/`, `print/<bàn>/` không lưu trong git (nặng, dựng lại được). Từ `hardware/node-pcb`, với thư mục mô hình
3D linh kiện ở `$K3D`:

```bash
CAD_KICAD_3DMODELS=$K3D cad kicad_pcb export node.kicad_pcb --to step --out ../enclosure/ref/node.step
cad run kicad-cli pcb export step -D KICAD10_3DMODEL_DIR=$K3D --subst-models \
  --component-filter "<mọi ref trừ J1,J14,J15,J2,J3,J5,J6,J8,J13,J17,RV1,J7,J10>" -o ../enclosure/ref/node_s_front.step node_s.kicad_pcb
cd ../enclosure && cad step export ref/node.step ref/node.xbf && cad step export ref/node_s_front.step ref/node_s_front.xbf
cad run src/sensor_box.py                # vỏ cảm biến; STL/STEP: cad model export <id> <file>
cad run src/full_box.py                  # vỏ bo đầy đủ (lục giác)
cad run src/logo_svg.py                  # file vẽ logo SVG
```

## Kiểm

`cad model interference <id lắp ráp>`. Vỏ cảm biến (`sensor_box_assembly`, đã bấm lên tấm đế): không hai
chi tiết nào chồng nhau: tấm đế, hộp, buồng khói, LED/photodiode, bo (STEP chỉ linh kiện mặt
trước) và khối giữ chỗ linh kiện mặt sau, PMS7003, loa, mic. Vỏ bo đầy đủ (`full_box_assembly`): vỏ, tấm đế,
buồng khói, bo jack + cổng + IR, khoang AP, khối giữ chỗ không chồng nhau; 8 chạm còn báo đều nằm bên trong mô hình
linh kiện của thư viện (U6, U7, Q1 TO-263, chốt JST J8, J13 lọt vào bo), không phải vỏ.

STEP lắp ráp: `STEP/sensor_box.step`, `STEP/full_box.step`. Ảnh:
`img/` (vỏ cảm biến: `sensor_box_face.png`, `sensor_box_edge.png`, `sensor_box_ceiling.png`, `sensor_base_plate.png`, `sensor_box_inside.png`, `sensor_box_back.png`,
`sensor_smoke_chamber.png`; vỏ đầy đủ: `full_box_face.png`, `full_box_back.png`, `full_box_inside.png`,
`full_box_ports.png`; ngàm tấm đế: `latch_section.png`, `sensor_plate_lip.png`, `sensor_box_mouth.png`). Font: `fonts/BeVietnamPro-SemiBold.ttf` (OFL).
