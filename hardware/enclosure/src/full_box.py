"""Vỏ lục giác cho bo đầy đủ REV C 150 × 100 (chủ nhà: giống vỏ cảm biến nhưng lớn hơn, một cạnh lõm chứa jack, chừa
khoang bo AP): hộp + tấm đế, không vít trong hộp. Bố cục chủ nhà duyệt 2026-11-19.

Lục giác đều như vỏ cảm biến (hai cạnh trái/phải đứng): 176 mm giữa hai cạnh phẳng, 200 mm giữa hai đỉnh (bo bo góc),
dày 34,6 mm tính cả tấm đế. Vách 2, mặt 1,6, mép mặt bo R4, mộng ghép và ngàm tấm đế như vỏ cảm biến.

Từ trần xuống phòng:
  tấm đế        bắt 4 vít trần, phủ kín đáy hộp; gờ mộng, 4 khung ngàm, khe cạy như vỏ cảm biến; rãnh nhận chân vách
                hốc jack; khe luồn dây từ trần xuống hốc jack.
  hộp           mặt liền vách, viền miệng ôm gờ tấm đế; 4 lưỡi ngàm ở 4 cạnh xiên gần đỉnh trái/phải.
                Hốc lõm cạnh phải (bo góc R4, mép miệng R1,5; chân vách cắm rãnh tấm đế): bo jack nằm ngang sát tấm
                đế, bắt 2 vít M2 vào 2 trụ liền khối 2 móc cứng mép phải bo chính (ăn vào vách, lên tới mặt); chỉ đầu
                cổng ló qua lỗ khoét đúng cỡ, phẳng mặt vách đáy hốc: loa L, loa R (cọc cắm 5,08), 36 V vào (jack DC 5,5 × 2,5); 2 LED IR
                D1, D2 nằm ngang + mắt thu U2 nhìn ra qua 3 lỗ tròn (bỏ RJ45, USB-C: nạp firmware qua J16 trước khi
                lắp vỏ, sau đó OTA).
                Đỉnh trên: buồng khói Ø25 đứng suốt chiều sâu (đĩa đáy áp mặt giữa 3 vấu, nắp dưới 2 lưỡi bấm).
                Tầng sau bo (17 mm): PMS7003 dán băng keo, khoang bo AP 40 × 56 × 13 (chưa chọn bo: gắn băng keo/dây
                rút), tụ C12/C13, RV1, RF433 hàn lật; SCD41, SGP41 nằm dẹt.
  bo mạch       mặt linh kiện quay ra phòng, cách mặt 11,4 mm; tựa 4 trụ mọc từ mặt (2 trụ chéo có chốt), 4 càng bấm
                mép bo. J1, J9, J14 không hàn cọc vít: dây từ bo jack hàn thẳng vào lỗ. Tản nhiệt TPA3251 cao ≤ 8 mm.
  mặt           8 vòng lỗ chấm quanh tâm mặt, 2 khe sáng 2 mm dọc cạnh trái, phải (dải LED nối J17), ống sáng
                BH1750 và cổng mic INMP441 (nằm dẹt trên bo) dưới lỗ chấm vòng; loa Ø40 áp mặt ở đỉnh dưới.
Gió: tầng trước (ampli, nguồn) kín quanh mép bo, khí nóng chỉ ra 2 ống khói phía ampli (x ≥ 160) lên khoang sau bên
phải rồi ra khe hông sát trần; khoang cảm biến sau bo (x < 160, vách trên tấm đế) lấy gió sạch từ lỗ mặt ngoài bo.

Hệ toạ độ như sensor_box.py: X = x KiCad, Y = -y KiCad, Z: mặt sau bo = 0, mặt trước bo = 1,6, phòng ở +Z.
Check: cad model dfm "$ID" --build-volume 256x256x256
"""
import math
import sys
from pathlib import Path

import build123d as bd
from cad import model, xbf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sensor_box as sb  # noqa: E402
from enclosure import CLR, LED_ANGLE, OPT_Z, PCB_T, PD_ANGLE, PETG, PMS, REF, VANES, P, box, chamber_cap, cyl  # noqa: E402
from hexgeo import Hex  # noqa: E402

CX, CY = 125.0, 100.0                # tâm bo 150 × 100 (x 50..200, y 50..150)
BOARD = (50.0, 50.0, 200.0, 150.0)
F_OUT = 176.0                        # góc bo nằm vừa đoạn vách phẳng, mỗi bên còn 11,8 mm
WALL, FACE, EDGE_R, R_CORNER = sb.WALL, sb.FACE, sb.EDGE_R, sb.R_CORNER
HX = Hex(CX, CY, F_OUT, WALL, R_CORNER)
Z_FACE_IN = 13.0                     # tụ C40..C43 cao 10,6, cuộn cảm L4..L7 10,2, tản nhiệt ≤ 8 trên TPA3251 (đỉnh 11,8)
Z_FACE_OUT = Z_FACE_IN + FACE
Z_PLATE_IN = -17.0                   # tầng sau bo: RJ45 trên bo jack cao 15,1, PMS7003 14,5, RF433 lật 14,4
PLATE_T = 3.0
Z_CEIL = Z_PLATE_IN - PLATE_T

# ---- mặt trước
HOLES = [(54.0, 54.0), (196.0, 54.0), (54.0, 146.0), (196.0, 146.0)]
PEG_HOLES = [(54.0, 54.0), (54.0, 146.0)]                # 2 trụ có chốt ở mép trái (mép phải là móc cứng, bo trượt vào)
ARMS = [("left", 82.0), ("top", 175.0), ("bottom", 175.0)]   # càng dẻo (trên, dưới ở phía ống khói: khe càng không rò
#                                                              khí nóng sang phía cảm biến)
# chủ nhà: 2 càng mép phải dày gấp 3, liền khối với trụ vít bo jack, ăn vào vách ngoài và lên tới mặt (móc cứng): lắp
# bo nghiêng, đẩy mép phải trượt vào dưới 2 móc rồi ấn mép trái cho càng dẻo bấm
RIGID_ARMS = [(55.0, 51.0, 61.0 - 0.6), (145.0, 138.0 + 0.6, 149.0)]   # tâm, y0, y1 (ăn vào vách đầu hốc)
BH1750 = (80.0, 104.0)
# chủ nhà 2026-11-20: không lỗ riêng cho BH1750, mic: 8 vòng lỗ chấm (bước trong vòng FACE_PITCH, thưa hơn vỏ cảm
# biến) phủ qua cả hai; lòng ống sáng Ø6 hứng lỗ vòng gần nhất (cách tâm cảm biến 1,7); mic nghe qua lỗ vòng cách
# cổng mic 1,8 và 2,9
FACE_PITCH = 5.0
BH_TUBE = 3.0                        # bán kính lòng ống sáng sát mặt (chân Ø3,2)
MIC = (104.0, 52.0, 118.0, 66.0)                         # INMP441 nằm dẹt trên mặt trước bo, dây về J7
MIC_Z = (3.6, 6.6)
LIGHT_L = 60.0                                           # dài 2 khe sáng cạnh trái, phải (cạnh đứng phẳng 90)
LIGHT_CH = (5.0, 5.0)                                    # rãnh dưới khe cho dải tán sáng + dải LED: rộng, sâu
SPEAKER = (CX, CY + HX.f_in / math.sqrt(3) - (sb.SPK_RIM[0] / 2 + sb.SPK_CLR + sb.SPK_WALL + 1.0) / math.cos(math.radians(30)))

# ---- buồng khói đỉnh trên, cao suốt chiều sâu hộp
# chủ nhà 2026-11-20: góc trên còn rộng, buồng Ø25 khó chắc -> buồng lớn như buồng Ø42 cũ (`enclosure.chamber_body`),
# khít tam giác giữa 2 vách trên (nắp cách 0,3) và khung kín mép bo (cách 0,9); 3 vấu định vị đĩa đáy, 2 lưỡi bấm đè nắp
FCH_D = 40.0
FCH_R_CAP = FCH_D / 2 + 1.6
FCH_TABS = (90.0, -60.0, -120.0)     # góc (mô hình) 3 vấu, tránh 2 ống ngắm (-22,5, -157,5)
SMOKE = (CX, CY - HX.f_in / math.sqrt(3) + (FCH_R_CAP + 0.3) / math.cos(math.radians(30)))
Z_CH_END = Z_PLATE_IN + 2.0
CH_H = Z_FACE_IN - 0.05 - Z_CH_END   # 27,95
ACC_ROOT = Z_CH_END + 13.5           # gốc lưỡi giữ nắp buồng

# ---- vách chắn nhiệt (chủ nhà 2026-11-19): khi treo trần tầng trước bo (ampli TPA3251, 2 LM2596) nằm dưới bo, khí nóng
# bốc lên vòng qua mép bo vào tầng cảm biến. Khung kín quanh mép bo trái/trên/dưới biến tầng trước thành buồng kín; khí nóng
# chỉ thoát qua 2 ống khói ở mép trên/dưới phía ampli (x ≥ CHIMNEY_X) lên khoang sau bên phải (bo jack) rồi ra khe hông sát
# trần. Vách ống khói cao suốt hộp tách 2 ống khói khỏi vùng đỉnh trên (buồng khói), đỉnh dưới (loa); vách trên tấm đế tách
# khoang cảm biến (PMS7003, SCD41, SGP41) khỏi khoang nóng. Khoang cảm biến lấy gió sạch từ lỗ mặt ngoài bo.
CHIMNEY_X = 160.0                    # giữa C12/C13 (x ≤ 156,3) và bo jack (x ≥ 172) ở lưng bo
SEAL_GAP, SEAL_T, SEAL_Z0 = 0.3, 1.2, -1.0   # khung kín: khe tới mép bo, dày, đáy (quá lưng bo 1 mm)
SEAL_OPEN = [("bottom", 63.0, 67.0, 4.5),    # chừa (mép, x0, x1, tới z): dây buồng khói vào J13
             ("bottom", 98.0, 102.0, 4.5)]   # dây loa từ J8
BAFFLE_NOTCH = (125.0, 131.0, 4.0)   # vách trên tấm đế: khe luồn 5 dây IR từ bo jack sang chân D1, D2, U2 (y0, y1, sâu)
BRACES = (78.0, 82.0, 95.0)          # giằng 3 cạnh trái theo nét chủ nhà vẽ: x cạnh xiên trên trái (ngoài đầu cắm USB-C
#                                      J16 x 59..71), x cạnh xiên dưới trái, y cạnh trái; cả 3 rơi giữa 2 khe gió
#                                      (khe căn giữa cạnh: giằng dưới trái dời 84 -> 82)

# ---- tấm đế: 4 ngàm ở 4 cạnh xiên gần hai đỉnh trái/phải (cạnh phải có hốc jack)
LATCHES = [("top_left", -40.0), ("top_right", 40.0), ("bottom_right", -40.0), ("bottom_left", 40.0),
           ("left", 25.0), ("left", -25.0)]   # chủ nhà: cạnh trái không ngàm thì vách ọt ẹt -> thêm 2 ngàm
LATCH_ROOT = Z_PLATE_IN + sb.LATCH_ROOT - sb.Z_PLATE_IN   # lưỡi dài như vỏ cảm biến
CEILING = [(60.0, 70.0), (60.0, 130.0), (150.0, 30.0), (150.0, 170.0)]   # vít trần Ø4 đầu bằng
CABLE_SLOT = (203.2, 66.0, 210.5, 134.0)                 # khe tấm đế dưới hốc jack: dây từ trần xuống cắm cổng
#                                                          (liền rãnh chân vách đáy hốc)

# ---- hốc jack, bo jack
NICHE = (61.0, 138.0, 11.0, 0.7, 4.0)   # y0, y1, sâu, đỉnh z (cao hơn RJ45 1,5), bo 2 góc trên R4; đáy là tấm đế;
#                                        vách đáy hốc cách mép bo chính 0,8
MOUTH_R = 1.5                        # bo mép miệng hốc
NICHE_WALL = 1.2                     # vách hốc giữ 1,2: mép bo jack (x 200,5) chỉ cách mặt cổng 1,5
IO_Z = Z_PLATE_IN + 1.8              # đáy bo jack: chân cổng cắt còn 1,5 dưới bo, cách tấm đế 0,3
IO_BOARD = (172.0, 54.5, 200.5, 145.5)   # = hardware/node-pcb/jack.kicad_pcb (cùng toạ độ); mép trước lùi 1,5 sau mặt cổng
IO_SCREWS = [(197.0, 58.5), (197.0, 141.0)]   # M2 tự ren từ dưới qua bo jack vào trụ (trụ liền khối móc mép phải)
NICHE_SEAT = 1.0                     # chân vách hốc cắm sâu 1 vào rãnh tấm đế (chủ nhà: vách hốc phải cứng, cắm rút dây)
NICHE_SILL = 1.2                     # bậc dày thêm ở chân vách đáy hốc, dưới các lỗ cổng
# cổng theo datasheet (bo jack hardware/node-pcb/jack.kicad_pcb): tên, tâm y, rộng, cao mặt cổng, sâu thân, bo góc lỗ,
# lùi sau mặt vách. Thứ tự theo chân bo chính phía trên: loa dưới J9, 36 V dưới J1 (dây ngắn).
IO_JACKS = [("speaker L", 86.5, 10.16, 8.4, 12.2, 0.5, 0.0),     # Kefa KF2EDGR-5.08-2P (C441204), 15 A
            ("speaker R", 99.0, 10.16, 8.4, 12.2, 0.5, 0.0),
            ("36V DC", 115.0, 10.0, 10.0, 12.0, 0.5, 0.0)]       # jack DC 5,5 × 2,5 10 A GlobTek JACK-L-PC-10A-RA(R)
#                                                                   (chủ nhà 2026-11-20 đổi cọc 36 V sang jack tròn)
HOLE_CLR = 0.2
# chủ nhà 2026-11-20: bỏ RJ45, IR sang bo jack cho mặt sạch: 2 LED IR Ø5 nằm ngang (trục cao 3 trên bo jack, đầu lùi
# 0,2 sau mặt vách) + mắt thu U2 (VS1838B, thấu kính cao 7,65) ở chỗ RJ45 cũ, nhìn ra qua lỗ tròn Ø5,4 vách đáy hốc
IR_SIDE = [("D1", 64.6, IO_Z + PCB_T + 3.0), ("U2", 71.16, IO_Z + PCB_T + 7.65), ("D2", 134.4, IO_Z + PCB_T + 3.0)]   # y, z tâm
#   (= IR_Y hardware/node-pcb/scripts/jack_pcb.py: chủ nhà 2026-11-20 để 2 LED hai đầu hốc đối xứng, lỗ cách vách đầu hốc
#   0,9; U2 cạnh D1)
IR_HOLE = 2.7
# bo AP (chủ nhà chốt cỡ 2026-11-19, mạch làm sau): 38 × 54, linh kiện cao ≤ 10,4 mặt quay về trần, dán băng keo xốp
# 2,5 lên lưng bo chính như PMS7003; 2 lỗ M2 chéo góc dự phòng. Ăng-ten IPEX kéo ra sát vách.
AP_BOARD = (104.0, 93.0, 142.0, 147.0)
AP_PARTS_H = 10.4
AP_Z = (-2.5 - PCB_T - AP_PARTS_H, -2.5)                  # -14,5 .. -2,5
AP_HOLES = [(107.0, 96.0), (139.0, 144.0)]

# ---- khe gió: hàng sát mặt bo (tầng ampli) trên cả 6 cạnh, 2 hàng tầng sau bo trên 5 cạnh (cạnh phải là hốc jack)
VENT_FRONT = [(3.0, 10.0)]
# chủ nhà 2026-11-20: chỉ 2 hàng khe (hàng tầng ampli + 1 hàng tầng sau bo), phần sát miệng hộp liền cho cứng
VENT_BACK = [(Z_PLATE_IN + 10.7, Z_PLATE_IN + 15.2)]
RIB_Z = Z_PLATE_IN + 8.7             # gân trong vách (giữ chỗ cũ, giữa dải liền)

MOVED = {"J1", "J9", "J14", "C12", "C13", "RV1", "J2", "J3", "J10", "D1", "D2", "U2"}   # không có ở mặt trước bo
#                                                                                     (D1, D2, U2 sang bo jack)
BACK = [("C12 back", 143.7, 60.7, 156.3, 73.3, -12.9, 0.0), ("C13 back", 143.7, 98.7, 156.3, 111.3, -12.9, 0.0),
        ("RV1 back", 75.7, 138.6, 85.2, 143.4, -11.0, 0.0),
        ("SRX882S back", 52.0, 118.0, 88.0, 122.0, -14.4, 0.0), ("STX882 back", 88.5, 118.3, 101.5, 124.5, -14.4, 0.0),
        ("SCD41 flat", 68.0, 95.0, 89.0, 113.0, -11.1, -3.0), ("SGP41 flat", 54.0, 78.0, 70.0, 94.0, -7.1, -3.0)]
FRONT = [("TPA3251 heatsink 8", 142.0, 75.0, 154.0, 97.0, 3.8, 11.8)]
PMS_BOX = (95.0, 52.0, 143.0, 89.0)
LOGO = {"name": "full", "logo": (CX, CY, 7.0, 5.0), "logo_area": (CX - 13, CX + 13, CY - 13, CY + 13)}


def niche_pocket(grow=0.0):
    """Khối hốc lõm: tiết diện (dọc cạnh × cao) chữ nhật bo 2 góc trên NICHE[4], hở xuống tấm đế, từ vách đáy hốc ra
    ngoài viền; grow nở đều để dựng vách hốc."""
    y0, y1, depth, ztop, r = NICHE
    zb = Z_PLATE_IN - 5.0
    w, h = y1 - y0 + 2 * grow, ztop + grow - zb
    pl = bd.Plane(origin=(CX + F_OUT / 2 - depth - grow, -(y0 + y1) / 2, (zb + ztop + grow) / 2), x_dir=(0, 1, 0),
                  z_dir=(1, 0, 0))
    sk = bd.RectangleRounded(w, h, r + grow) + bd.Pos(0, -h / 4) * bd.Rectangle(w, h / 2)
    return bd.extrude(pl * sk, depth + grow + 5)


def jack_face(y, w, h, r, x0, length, grow=0.0):
    """Lăng trụ tiết diện mặt cổng (chữ nhật bo góc) từ x0 dài length theo +X."""
    pl = bd.Plane(origin=(x0, -y, IO_Z + 1.6 + h / 2), x_dir=(0, 1, 0), z_dir=(1, 0, 0))
    return bd.extrude(pl * bd.RectangleRounded(w + 2 * grow, h + 2 * grow, r + grow), length)


def niche_parts(shell):
    """Hốc lõm + vách hốc, bo mép miệng, lỗ cổng, 2 trụ bắt bo jack."""
    outer = HX.prism(F_OUT, R_CORNER, Z_PLATE_IN, Z_FACE_OUT)
    shell = shell.fuse(niche_pocket(NICHE_WALL) & outer).cut(niche_pocket()).clean()
    x_out, (y0, y1, depth, ztop, _) = CX + F_OUT / 2, NICHE
    mouth = [e for e in shell.edges() if all(abs(v.X - x_out) < 0.01 and -y1 - 0.01 < v.Y < -y0 + 0.01
                                              and Z_PLATE_IN + 0.01 < v.Z < ztop + 0.01 for v in e.vertices())]
    shell = bd.fillet(mouth, MOUTH_R)
    xf = x_out - depth                                   # mặt cổng = mặt vách đáy hốc
    for name, y, w, h, d, r, back in IO_JACKS:
        shell -= jack_face(y, w, h, r, xf - NICHE_WALL - 1, NICHE_WALL + 2, HOLE_CLR)
    for name, y, z in IR_SIDE:                           # lỗ tròn IR: D1, U2, D2
        shell -= bd.Pos(xf, -y, z) * bd.Rot(0, 90, 0) * bd.Cylinder(IR_HOLE, 2 * NICHE_WALL + 2)
    seat = HX.prism(F_OUT, R_CORNER, Z_PLATE_IN - NICHE_SEAT, Z_PLATE_IN + 0.01)
    shell = shell.fuse((niche_pocket(NICHE_WALL) - niche_pocket()) & seat,
                       box(xf - 0.01, y0, xf + NICHE_SILL, y1, Z_PLATE_IN - NICHE_SEAT, IO_Z + 1.6 - 0.6)).clean()
    inner = HX.prism(HX.f_in, R_CORNER - WALL, Z_PLATE_IN, Z_FACE_IN + 0.01)
    # chủ nhà: in úp mặt thì trần hốc (z 0,7..1,9) treo cách bàn 12,7 chỉ bám vách ngoài: đổ đặc khoảng chết trên trần hốc
    # (giữa mép bo và vách ngoài, kín bốn phía) cho trần hốc và vách đáy hốc đứng trên khối từ mặt, hốc cứng thêm
    shell = shell.fuse(box(xf - NICHE_WALL, y0 - NICHE_WALL, x_out, y1 + NICHE_WALL, ztop + NICHE_WALL - 0.01,
                           Z_FACE_IN + 0.01) & inner).clean()
    for s, ya, yb in RIGID_ARMS:                         # móc cứng mép phải + trụ vít bo jack, ăn vào vách, lên tới mặt
        x0 = BOARD[2] + sb.ARM_GAP
        z_lo, z_hi, xb = IO_Z + 1.6, -2.5, 194.0          # phần trụ thò dưới bo: mặt phía mặt hộp vát 45° (in không treo)
        wedge = bd.extrude(bd.Plane.XZ.offset(ya) * bd.Polygon(
            (xb, z_lo), (x0, z_lo), (x0, z_hi), (xb, z_hi - (x0 - xb)), align=None), yb - ya)
        shell = shell.fuse(wedge,
                           box(x0, ya, CX + F_OUT / 2, yb, IO_Z + 1.6, Z_FACE_IN + 0.01) & inner,
                           sb.arm("right", s, BOARD, Z_FACE_IN, t=3 * sb.ARM_T)).clean()
    for x, y in IO_SCREWS:
        shell -= cyl(x, y, 0.8, IO_Z, -6.0)
    return shell


def niche_groove():
    """Rãnh trên tấm đế nhận chân vách hốc jack (và bậc chân vách đáy hốc), hở 0,15 mỗi bên."""
    y0, y1, depth = NICHE[:3]
    xf = CX + F_OUT / 2 - depth
    zone = HX.prism(F_OUT, R_CORNER, Z_PLATE_IN - NICHE_SEAT - 0.2, Z_PLATE_IN + 1)
    return ((niche_pocket(NICHE_WALL + 0.15) - niche_pocket(-0.15)) & zone).fuse(
        box(xf - 0.15, y0 - 0.15, xf + NICHE_SILL + 0.15, y1 + 0.15, Z_PLATE_IN - NICHE_SEAT - 0.2, Z_PLATE_IN + 1))


def thermal_walls():
    """Khung kín quanh mép bo (trái, trên, dưới tới CHIMNEY_X) và 2 vách ống khói cao suốt hộp ở CHIMNEY_X."""
    x0, y0, x1, y1 = BOARD
    g, t, zb, zf = SEAL_GAP, SEAL_T, SEAL_Z0, Z_FACE_IN + 0.01
    out = [box(x0 - g - t, y0 - g - t, x0 - g, y1 + g + t, zb, zf),          # mép trái
           box(x0 - g - t, y0 - g - t, CHIMNEY_X, y0 - g, zb, zf),          # mép trên
           box(x0 - g - t, y1 + g, CHIMNEY_X, y1 + g + t, zb, zf)]          # mép dưới
    cuts = []
    for side, s in ARMS:                                                     # càng dẻo bấm mép bo: chừa khung
        if side == "left":
            cuts.append(box(x0 - 5, s - 5.0, x0, s + 5.0, zb - 1, zf + 1))   # khe 1 mm hai bên càng
    for side, a, b, ztop in SEAL_OPEN:
        y = y0 - g - t / 2 if side == "top" else y1 + g + t / 2
        cuts.append(box(a, y - t, b, y + t, zb - 1, ztop))
    inner = HX.prism(HX.f_in, R_CORNER - WALL, Z_PLATE_IN + 0.3, zf)
    xc0, xc1 = CHIMNEY_X - t / 2, CHIMNEY_X + t / 2
    for ya, yb, yc in ((-50.0, y0 - g, y0 + g), (y1 + g, 300.0, y1 - g)):    # vách ống khói: tới khung (trên bo) và
        out.append(box(xc0, ya, xc1, yb, zb, zf) & inner)                   # luồn dưới mép bo tới vách tấm đế (sau bo)
        out.append(box(xc0, min(ya, yc), xc1, max(yb, yc), Z_PLATE_IN + 0.3, -0.3) & inner)
    # chủ nhà 2026-11-20: giằng 3 cạnh trái cho cứng như vách ống khói (vách cao suốt hộp nối vách ngoài với khung kín);
    # dưới mép bo trái chừa 1,5 cho bo trượt sang khi lắp, chân giằng chừa gờ tấm đế
    (xt, xd, yl), zlo = BRACES, Z_PLATE_IN + sb.LIP_H + 0.5
    out += [box(xt - t / 2, -50.0, xt + t / 2, y0 - g, zlo, zf) & inner,                 # cạnh xiên trên trái
            box(xd - t / 2, y1 + g, xd + t / 2, 300.0, zlo, zf) & inner,                 # cạnh xiên dưới trái
            box(-50.0, yl - t / 2, x0 - g, yl + t / 2, zb, zf) & inner,                  # cạnh trái, ngang khung
            box(-50.0, yl - t / 2, x0 - g - t - 1.5, yl + t / 2, zlo, zb + 0.01) & inner]   # cạnh trái, dưới mép bo
    walls = out[0].fuse(*out[1:]).clean()
    return walls.cut(*cuts).clean() if cuts else walls


def baffle():
    """Vách trên tấm đế ở CHIMNEY_X, từ tấm đế lên cách lưng bo 0,3, giữa 2 vách ống khói (khe 0,3); khe luồn dây IR."""
    x0, y0, x1, y1 = BOARD
    t = SEAL_T
    b = box(CHIMNEY_X - t / 2, y0 + SEAL_GAP + 0.3, CHIMNEY_X + t / 2, y1 - SEAL_GAP - 0.3, Z_PLATE_IN - 0.01, -0.3)
    n0, n1, d = BAFFLE_NOTCH
    return b - box(CHIMNEY_X - t, n0, CHIMNEY_X + t, n1, -0.3 - d, 0.0)


def chamber_big(h=None):
    """Buồng khói lớn Ø FCH_D cao h, tư thế in (đĩa đáy trên bàn, z = 0); như `enclosure.chamber_body`: vách mê cung xiên,
    bẫy sáng chữ V, 2 ống ngắm trong vòng lá (r 10..R+2), lỗ đèn Ø5,2 r 14..R+3, khẩu độ Ø3; mặt phẳng quang OPT_Z."""
    R, H = FCH_D / 2, CH_H if h is None else h
    body = bd.Pos(0, 0, 0.8) * bd.Cylinder(R, 1.6)
    body = bd.chamfer(body.edges().sort_by(bd.Axis.Z)[0], 0.5)
    for i in range(VANES):
        a = i * 360 / VANES
        if any(abs((a - k + 180) % 360 - 180) < 11 for k in (LED_ANGLE, PD_ANGLE, LED_ANGLE + 180)):
            continue
        body += bd.Rot(0, 0, a) * bd.Pos(R - 2.8, 0, 1.6 + (H - 3.2) / 2) * bd.Rot(0, 0, 40) * bd.Box(0.9, 7.0, H - 3.2)
    for side in (-1, 1):
        body += (bd.Rot(0, 0, LED_ANGLE + 180) * bd.Pos(R - 4.5, side * 2.2, 1.6 + (H - 3.2) / 2) * bd.Rot(0, 0, side * 35)
                 * bd.Box(6.0, 0.9, H - 3.2))
    for ang in (LED_ANGLE, PD_ANGLE):
        body += bd.Rot(0, 0, ang) * bd.Pos((10 + R + 2) / 2, 0, (OPT_Z + 4) / 2) * bd.Box(R + 2 - 10, 8.0, OPT_Z + 4)
    for ang in (LED_ANGLE, PD_ANGLE):
        body -= bd.Rot(0, 0, ang) * bd.Pos((14 + R + 3) / 2, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(2.6, R + 3 - 14)
        body -= bd.Rot(0, 0, ang) * bd.Pos(11.5, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(1.5, 6.0)
    body = body.clean()
    body.label, body.material, body.color = "smoke chamber", PETG, "#1b1b1b"
    return body


def chamber_big_in_box():
    """Buồng lớn đặt ở đỉnh trên: đĩa đáy áp mặt trong, nắp phía trần dưới 2 lưỡi bấm; LED, photodiode."""
    at = P(*SMOKE, Z_FACE_IN - 0.05) * bd.Rot(0, 0, sb.CH_SPIN) * bd.Rot(180, 0, 0)
    body = at * chamber_big(CH_H)
    cap = at * bd.Pos(0, 0, CH_H) * bd.Rot(180, 0, 0) * chamber_cap(FCH_D, notch=False)
    out = [body, cap]
    for ang, name, color in ((LED_ANGLE, "IR LED 940nm", "#d8e6f2"), (PD_ANGLE, "photodiode PD333", "#101010")):
        part = at * bd.Rot(0, 0, ang) * bd.Pos(14 + 4.3, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(2.5, 8.6)
        part.label, part.color = name, color
        out.append(part)
    body.label, body.color, body.material = "smoke chamber", "#1b1b1b", PETG
    cap.label, cap.color, cap.material = "smoke chamber cap", "#1b1b1b", PETG
    return out


def chamber_big_tabs():
    """3 vấu trên mặt trong định vị đĩa đáy buồng lớn (hở 0,15)."""
    sx, sy = SMOKE
    return [P(sx, sy, Z_FACE_IN - 1.0) * bd.Rot(0, 0, a) * bd.Pos(FCH_D / 2 + sb.CH_FIT + 0.6, 0, 0) * bd.Box(1.2, 5.0, 2.02)
            for a in FCH_TABS]


def joint_gaps(extra=0.0):
    """Đoạn bỏ mộng ghép: các lưỡi và cả đoạn hốc jack trên cạnh phải (vách hốc ngồi thẳng lên tấm đế)."""
    y0, y1 = NICHE[:2]
    niche = ("right", y0 - CY - NICHE_WALL - 1.0 - extra, y1 - CY + NICHE_WALL + 1.0 + extra)
    return sb.joint_gaps(sb.tongues(HX, LATCHES, SMOKE, FCH_R_CAP), extra) + [niche]


def box_shape():
    shell = HX.prism(F_OUT, R_CORNER, Z_PLATE_IN, Z_FACE_OUT, EDGE_R, tail=True)
    shell -= HX.prism(HX.f_in, R_CORNER - WALL, Z_PLATE_IN - 1, Z_FACE_IN, EDGE_R - WALL)
    adds, cuts, keep = [], [], []
    for hx, hy in HOLES:                                   # trụ đỡ bo; 2 trụ có chốt
        adds.append(cyl(hx, hy, 3.0, PCB_T, Z_FACE_IN + 0.01))
        if (hx, hy) in PEG_HOLES:
            adds.append(cyl(hx, hy, 1.4, PCB_T - 1.2, PCB_T + 0.01))
    adds += [sb.arm(side, s, BOARD, Z_FACE_IN) for side, s in ARMS]
    adds += chamber_big_tabs()
    bx, by = BH1750                                       # ống côn chắn sáng quanh BH1750: chân Ø5,6 tránh tụ C71, C72,
    zb, zt = PCB_T + 1.0, Z_FACE_IN + 0.01               # loe tới Ø8,4 sát mặt (thành 1,2, dốc 7° in úp mặt được)
    adds.append(bd.Pos(bx, -by, (zb + zt) / 2) * bd.Cone(2.8, BH_TUBE + 1.2, zt - zb))
    adds += sb.speaker_ring(*SPEAKER, Z_FACE_IN)
    adds += sb.wall_ribs(HX, RIB_Z, sb.tongues(HX, LATCHES, SMOKE, FCH_R_CAP), SMOKE,
                         edges=("top_right", "bottom_right", "bottom_left", "left", "top_left"), r_cap=FCH_R_CAP)   # cạnh phải là hốc jack
    for e, t, d in sb.smoke_hooks(HX, SMOKE, FCH_R_CAP):             # lưỡi bấm giữ nắp buồng khói
        cuts += sb.tongue_cuts(e, t, HX, Z_CEIL, ACC_ROOT)
        adds.append(sb.snap_lip(e, t, d, Z_CH_END - 0.05, hx=HX))
        keep.append((e, t - sb.HOOK_W / 2 - 2.5, t + sb.HOOK_W / 2 + 2.5))
    for e, t in LATCHES:                                   # 4 lưỡi ngàm bấm vào tấm đế
        c, barb, k = sb.latch_parts(e, t, HX, Z_PLATE_IN, LATCH_ROOT)
        cuts += c
        adds.append(barb)
        keep.append(k)
    cuts.append(bd.Pos(bx, -by, (PCB_T + Z_FACE_IN) / 2) * bd.Cone(1.6, BH_TUBE, Z_FACE_IN - PCB_T))   # lòng ống tới mặt
    #                                                       trong; sáng vào qua lỗ chấm vòng phía trên
    cuts += [cyl(hx, hy, 1.7, PCB_T - 1, PCB_T + 0.6) for hx, hy in HOLES if (hx, hy) not in PEG_HOLES]
    cuts += dots()
    cuts += HX.vents(VENT_FRONT, keep, sb.VENT_W, sb.VENT_P)
    cuts += HX.vents(VENT_BACK, keep, sb.VENT_W, sb.VENT_P,
                     edges=("top_right", "bottom_right", "bottom_left", "left", "top_left"))
    cuts.append(HX.band(sb.LIP_SKIRT, WALL + 0.01, Z_PLATE_IN - 1, Z_PLATE_IN + sb.LIP_H + 0.2, joint_gaps()))
    body = shell.fuse(*adds).clean().cut(*cuts).clean()
    body = niche_parts(body).fuse(thermal_walls()).clean()
    body = body.cut(*sb.light_slots(HX, Z_FACE_IN, Z_FACE_OUT, LIGHT_L), *light_channels()).clean()   # 2 khe sáng trái, phải
    body.label, body.material, body.color = "full box", PETG, "#efeee9"
    return body


def light_channels():
    """Rãnh dưới 2 khe sáng (LIGHT_CH); bên trái khuyết đầu giằng y 95. Khe phải nằm trên khối đặc trần hốc jack: rãnh mở vào phía bo (luồn dải LED
    từ trong), trần rãnh vát 45° xuống mép bo (in úp mặt không treo), khối còn ≥ 1,4 trên trần hốc."""
    (xl, y), (xr, _) = sb.light_xy(HX)
    w, d = LIGHT_CH
    y0, y1 = y - LIGHT_L / 2 - 1, y + LIGHT_L / 2 + 1
    left = box(xl - w / 2, y0, xl + w / 2, y1, Z_FACE_IN - d, Z_FACE_IN)
    xo, xi, zo = xr + w / 2, BOARD[2], Z_FACE_IN - 3.0
    prof = bd.Polygon((xi, zo - (xo - xi)), (xo, zo), (xo, Z_FACE_IN), (xi, Z_FACE_IN), align=None)   # ngược kim: đùn +y KiCad
    return [left, bd.extrude(bd.Plane.XZ.offset(y0) * prof, y1 - y0)]


def dots():
    """Lỗ chấm 8 vòng quanh tâm mặt (phủ cả BH1750 và mic); chừa trụ, càng, buồng khói, ngàm."""
    keep = [(hx, hy, 4.6) for hx, hy in HOLES] + [(*SMOKE, FCH_D / 2 + 3.5)]
    sx, sy = SMOKE
    keep += [(sx + 14.0 * math.cos(math.radians(-a)), sy + 14.0 * math.sin(math.radians(-a)), 7.0)
             for a in (sb.CH_SPIN - LED_ANGLE, sb.CH_SPIN - PD_ANGLE)]
    for side, s in ARMS:
        x0, y0, x1, y1 = BOARD
        e = {"left": (x0 - 1, s), "right": (x1 + 1, s), "top": (s, y0 - 1), "bottom": (s, y1 + 1)}[side]
        keep.append((*e, 6.0))
    keep += [(206.0, s, 8.0) for s, _, _ in RIGID_ARMS]   # móc cứng mép phải đứng trên mặt
    lim = HX.pts(F_OUT - 2 * EDGE_R - 10)
    # chủ nhà 2026-11-20: mặt bớt lỗ cho gọn, 8 vòng lỗ thưa (bước 5) quanh tâm (khí khu cảm biến, buồng khói vào qua khe hông);
    # giữ một cụm lỗ trên loa cho tiếng ra. Lỗ chỉ xuyên mặt (dot_field khoét z_in - 1: truyền z_in + 0,99), không khía
    # đỉnh ống sáng BH1750 hay khung kín mép bo nằm dưới vòng ngoài
    # không chừa vành loa: lỗ không khía vòng giữ loa
    return sb.dot_field(CX, CY, sb.DOT_R0 + 7 * sb.DOT_STEP + 0.5, lim, keep, [],
                        Z_FACE_IN + 0.99, Z_FACE_OUT, FACE_PITCH) + speaker_grille(*SPEAKER)


def speaker_grille(kx, ky):
    """Cụm lỗ Ø2 trên loa: tâm + 4 vòng r 4..16 với 6, 12, 18, 24 lỗ (cách đều ~4,2, thẳng hàng 6 nan; chủ nhà
    2026-11-20: vòng 5/11/17/22 lỗ lệch nửa bước trông như thiếu lỗ), trong vành loa."""
    out = [cyl(kx, ky, 1.0, Z_FACE_IN - 1, Z_FACE_OUT + 1)]
    for k, r in enumerate((4.0, 8.0, 12.0, 16.0)):
        n = 6 * (k + 1)
        for i in range(n):
            a = 2 * math.pi * i / n
            out.append(cyl(kx + r * math.cos(a), ky + r * math.sin(a), 1.0, Z_FACE_IN - 1, Z_FACE_OUT + 1))
    return out


def plate_shape():
    p = HX.prism(F_OUT, R_CORNER, Z_CEIL, Z_PLATE_IN).fuse(baffle())
    p = p.fuse(HX.band(sb.LIP_SKIRT + sb.LIP_CLR, WALL, Z_PLATE_IN - 0.01, Z_PLATE_IN + sb.LIP_H, joint_gaps(0.3)))
    cuts = []
    for e, t in LATCHES:
        blk, pry = sb.latch_block(e, t, HX, Z_PLATE_IN)
        p = p.fuse(blk)
        cuts.append(pry)
    for x, y in CEILING:
        cuts.append(cyl(x, y, 2.25, Z_CEIL - 1, Z_PLATE_IN + 1))
        cuts.append(P(x, y, Z_PLATE_IN - 1.1) * bd.Cone(2.25, 4.45, 2.2))
    x0, y0, x1, y1 = CABLE_SLOT
    cuts.append(box(x0, y0, x1, y1, Z_CEIL - 1, Z_PLATE_IN + 1))
    cuts.append(niche_groove())
    p = p.cut(*cuts).clean()
    p.label, p.material, p.color = "base plate", PETG, "#efeee9"
    return p


def placeholders():
    out = []
    for name, x0, y0, x1, y1, z0, z1 in BACK + FRONT:
        out.append((name, box(x0, y0, x1, y1, z0, z1), "#7d8590" if "back" in name else "#2f6f3e"))
    out.append(("INMP441 mic", box(*MIC, *MIC_Z), "#2f6f3e"))
    out.append(("PMS7003", box(*PMS_BOX, -2.5 - PMS[2], -2.5), "#9aa3ad"))
    ax0, ay0, ax1, ay1 = AP_BOARD
    ap = box(ax0, ay0, ax1, ay1, AP_Z[1] - PCB_T, AP_Z[1]) + box(ax0 + 1, ay0 + 1, ax1 - 1, ay1 - 1, AP_Z[0], AP_Z[1] - PCB_T + 0.01)
    out.append(("AP board 38x54", ap, "#5b8def"))
    (rd, rh), (md, mh) = sb.SPK_RIM, sb.SPK_MAG
    kx, ky = SPEAKER
    out.append(("speaker", cyl(kx, ky, rd / 2, Z_FACE_IN - rh, Z_FACE_IN)
                + cyl(kx, ky, md / 2, Z_FACE_IN - rh - mh, Z_FACE_IN - rh + 0.01), "#555555"))
    parts = []
    for name, shape, color in out:
        shape.label, shape.color = name, color
        parts.append(shape)
    return parts


@model
def full_box():
    return box_shape()


@model
def full_box_print():
    b = bd.Rot(180, 0, 0) * full_box().shape             # in úp mặt xuống bàn
    b.label, b.material, b.color = "full box", PETG, "#efeee9"
    return b


@model
def full_base_plate():
    return plate_shape()


@model
def full_smoke_chamber():
    return chamber_big(CH_H)


@model
def full_smoke_cap():
    c = chamber_cap(FCH_D, notch=False)
    c.label, c.color = "smoke chamber cap", "#1b1b1b"
    return c


@model
def jack_board():
    """Bo jack (hardware/node-pcb/jack.kicad_pcb), STEP KiCad có mô hình cổng (scripts/jack_3d.py) đặt vào chỗ trong vỏ:
    cùng toạ độ x, y, mặt dưới bo ở IO_Z. Dựng lại ref/jack.step: CAD_KICAD_3DMODELS=hardware/node-pcb/3dmodels
    cad kicad_pcb export jack.kicad_pcb --to step, rồi cad step export ref/jack.step ref/jack.xbf."""
    j = bd.Pos(0, 0, IO_Z) * xbf.read(str(REF / "jack.xbf"))
    j.label = "jack board"
    return j


@model
def full_box_assembly():
    board = xbf.read(str(REF / "node.xbf"))
    front = bd.Compound(children=[c for c in board.children if c.label not in MOVED], label="board")
    return bd.Compound(children=[full_base_plate().shape, full_box().shape,
                                 front,
                                 jack_board().shape, *placeholders(), *chamber_big_in_box()],
                       label="full box")


if __name__ == "__main__":
    full_box_assembly()
    full_box_print()
    full_base_plate()
    full_smoke_chamber()
    full_smoke_cap()
