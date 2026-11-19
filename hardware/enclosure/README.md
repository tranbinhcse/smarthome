# Vỏ in 3D: bo cảm biến và bo đầy đủ (REV C)

Lắp nổi trên trần: **đế** bắt vít lên trần, bo treo dưới đế trên 4 trụ, **nắp** quay xuống phòng mang lỗ cảm biến.
Mặt linh kiện của bo quay xuống phòng. Mô hình: `src/enclosure.py` (build123d, chạy `cad run src/enclosure.py`).

| Bo | Kích thước ngoài (D × R × C) | Ngăn |
| --- | --- | --- |
| Cảm biến 100×70 | 107 × 134 × 45 mm | ngăn bo (có buồng khói áp mặt nắp) + ngăn phụ: PMS7003, loa |
| Đầy đủ 150×100 | 166 × 168 × 45 mm | nửa cảm biến / vách nhiệt / nửa âm thanh + ngăn phụ: PMS7003, buồng khói, loa |

## In

PETG, lớp 0,2 mm, đầu phun 0,4 mm, không cần chống đỡ. File `STL/` đã quay đúng tư thế in: đế nằm phẳng, nắp úp
mặt xuống bàn. Bàn in tối thiểu 220 × 220 mm (Bambu A1 256 × 256 vừa).

Kiểm in (quy tắc chung, không phải giới hạn máy riêng): `cad model dfm <id> --build-volume 256x256x256`: cả 4 chi
tiết đạt, không lỗi, không cảnh báo; khe gió vách là cầu 2 mm.

**Đã cắt lớp sẵn** (Bambu Studio 2.9, preset của chủ nhà: Bambu Lab A1 đầu 0,4, 0.20mm Standard @BBL A1, Bambu PETG
Basic, tấm PEI nhám 70 °C, đầu 245 °C, không chống đỡ, 2 vách, đặc 15 %), `print/`:

| Bàn in | File | Thời gian | Nhựa |
| --- | --- | --- | --- |
| 1: đế + nắp vỏ cảm biến | `print/sensor/sensor_plate.gcode.3mf` | 3 h 56 | 120 g |
| 2: nắp bo đầy đủ | `print/full_cover/full_cover.gcode.3mf` | 4 h 36 | 138 g |
| 3: đế bo đầy đủ | `print/full_base/full_base.gcode.3mf` | 1 h 46 | 67 g |

Cắt lại khi đổi mô hình: `print/presets/` (đã ghi `curr_bed_type` Textured PEI Plate), lệnh
`BambuStudio <stl...> --load-settings "print/presets/process.json;print/presets/printer.json" --load-filaments
print/presets/filament-1.json --arrange 1 --slice 0 --outputdir <thư mục tuyệt đối> --export-3mf <tên>.gcode.3mf`.

## In lụa logo

Logo iNIX Smart in lụa lên mặt nắp sau khi in 3D (chủ nhà chọn; mô hình không khắc). Mặt trời và chữ Be Vietnam Pro
SemiBold như landing, xếp chồng như logo trên bo; hai màu: mặt trời vàng hổ phách #f6b93b, chữ xanh đậm #1e293b.
File vẽ 1:1 (mm) cho thợ in: `LOGO/<bo>_logo.svg` (có màu), `LOGO/<bo>_logo.dxf` (nét).

| Nắp | Cỡ logo | Mép trái logo cách mép trái nắp | Mép dưới logo cách mép dưới nắp |
| --- | --- | --- | --- |
| Cảm biến (106,8 × 134,2) | 52,4 × 23,4 mm | 7,2 mm | 14,3 mm |
| Đầy đủ (165,8 × 168,2) | 44,5 × 20,0 mm | 6,2 mm | 18,1 mm |

Nhìn thẳng mặt nắp, cạnh có khe USB-C ở trên; logo nằm trên ngăn PMS7003 (góc dưới trái). Mặt nắp in úp xuống tấm PEI
nhám nên mặt nhám đều: in lụa bám tốt nhưng nét mảnh hơi rỗ; muốn mặt nhẵn để in lụa sắc, in nắp trên tấm PEI nhẵn
(High Temp Plate) có bôi keo cho PETG dễ tách. Dựng lại file vẽ: `cad run src/logo_svg.py`, DXF:
`cad model export <id sensor_logo_art|full_logo_art> LOGO/<bo>_logo.dxf`.

## Vật tư lắp (mỗi vỏ)

- 4 ốc cấy nhiệt M3 (lỗ Ø4,0 sâu 6 mm trên trụ đế).
- 4 trụ lục giác **nhựa** M3 đực-cái 30 mm (ren đực 6 mm): kẹp bo xuống đế, đầu cái nhận vít nắp. Nhựa vì lỗ H2 bo
  cảm biến cách ăng-ten WiFi ~10 mm.
- 4 vít M3×6 đầu bằng (nhựa) bắt nắp; 4 vít trần Ø3,5–4 đầu bằng (lỗ đế Ø4,5, loe chìm).
- Que nhựa trong Ø3 × 28 mm cắm vào ống BH1750 làm ống dẫn sáng.
- Bo đầy đủ: tản nhiệt dán lưng TPA3251 12 × 22 mm, cao ≤ 12 mm, có đệm tản nhiệt 0,5 mm (tụ 0805 cạnh chip cao
  gần bằng chip).

## Lắp

1. Bắt đế lên trần; luồn dây qua lỗ đế (khe ở rãnh dây cạnh cọc vít).
2. Đặt bo lên 4 trụ đế, vặn 4 trụ lục giác qua lỗ bo vào ốc cấy. Đấu dây cọc vít từ rãnh dây.
3. Kê chân LED IR cho chụp đèn nằm cách mặt trong nắp 8 mm (gờ đèn tựa đáy ống, chân dài ~23 mm trên mặt bo); kê
   mắt thu VS1838B cho mắt sát lỗ nắp.
4. Gắn PMS7003 vào 4 kẹp góc trong ngăn phụ (mặt hút/xả quay về vách có khe), loa vào vòng có lưới, buồng khói vào
   vòng 4 cung; đấu cáp qua khe dưới vách ngăn.
5. Chụp nắp (khe chữ U ôm cổng USB-C và jack IR), vặn 4 vít M3×6.

## Số đo giả định: đo thật rồi sửa trong `src/enclosure.py`, chạy lại

| Hằng số | Giả định | Ảnh hưởng |
| --- | --- | --- |
| `PLUGIN` J2 SCD41 | bảng 21 × 18 mm cắm đứng | quyết định chiều sâu vỏ (mép trên bảng 30,6 mm, mặt trong nắp 32,6) |
| `PLUGIN` J3 SGP41, J7 INMP441 | 16 × 13, 14 × 14 mm | |
| `PMS` | 48 × 37 × 12 mm | kẹp góc, khe gió vách |
| `SMOKE_D`, `SMOKE_H` | buồng khói CBX Ø42 × 14 mm | vòng giữ, vành khe |
| `SPEAKER_D`, `SPEAKER_H` | loa Ø40 × 6 mm | vòng giữ, lưới |
| RF433 (bo đầy đủ) | module đứng cao ≤ 14 mm; anten lò xo uốn nằm | |

Chưa có chỗ cho radar LD2410C (J6): nếu dùng, đặt bằng cáp trong ngăn phụ.

## Dựng lại

`ref/`, `STEP/`, `print/<bàn>/` không lưu trong git (nặng, dựng lại được). Từ `hardware/node-pcb`, với thư mục mô hình
3D linh kiện ở `$K3D`:

```bash
CAD_KICAD_3DMODELS=$K3D cad kicad_pcb export node.kicad_pcb --to step --out ../enclosure/ref/node.step
CAD_KICAD_3DMODELS=$K3D cad kicad_pcb export node_s.kicad_pcb --to step --out ../enclosure/ref/node_s.step
cd ../enclosure && cad step export ref/node.step ref/node.xbf && cad step export ref/node_s.step ref/node_s.xbf
cad run src/enclosure.py                 # mô hình; STL/STEP: cad model export <id> <file>
cad run src/logo_svg.py                  # file vẽ logo SVG
```

## Kiểm

`cad model interference <id lắp ráp>`: nắp, đế, trụ, vật giữ chỗ không chạm linh kiện trên STEP bo (`ref/`, xuất từ
`hardware/node-pcb` có mô hình 3D). Các chạm còn báo là chồng lấn bên trong mô hình linh kiện của thư viện (TO-263,
SOT-23, chốt JST lọt vào bo), không phải vỏ.

STEP lắp ráp: `STEP/sensor_enclosure.step`, `STEP/full_enclosure.step` (có lớp mực logo dày 0,02 mm trên mặt
nắp chỉ để xem). Ảnh: `img/`. Font: `fonts/BeVietnamPro-SemiBold.ttf` (OFL).
