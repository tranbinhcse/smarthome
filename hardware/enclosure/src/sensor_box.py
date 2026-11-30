"""Vỏ lục giác cho bo cảm biến REV C (chủ nhà chốt theo hình mẫu): hộp + tấm đế, không vít trong hộp.

Lục giác đều, hai cạnh trái/phải thẳng đứng: 130 mm giữa hai cạnh phẳng, 147 mm giữa hai đỉnh (bo 100 × 70 cùng
buồng khói, PMS7003, loa không lọt lục giác 120 × 120 của hình mẫu); dày 28,7 mm tính cả tấm đế. Vách 2 mm, mặt
1,6 mm, mép mặt bo tròn R4 cho cảm giác mỏng (1,2 mm sát mặt đổi thành vát 45° tiếp tuyến: in úp mặt không treo).

Từ trần xuống phòng:
  tấm đế        bắt vít lên trần, phủ kín cả đáy hộp (cùng viền lục giác ngoài, chỉ chừa lỗ luồn dây); gờ mộng nửa trong
                vách cao 2; 4 khung ngàm có cửa sổ xuyên; dưới mỗi ngàm có khe cạy tua vít ở mép.
  hộp           in một khối: mặt liền vách, phía trần mở, viền nửa ngoài miệng ôm gờ tấm đế; 4 lưỡi ngàm trên 2 vách
                trái/phải, mấu xuyên cửa sổ khung tấm đế, mặt giữ phẳng, đầu mấu móc (ấn thẳng lên).
                Buồng khói Ø25 đứng ở góc trên (ngoài bo), cao suốt từ mặt tới gần tấm đế: đĩa đáy áp mặt (3 vấu
                định vị), nắp phía trần nằm dưới 2 lưỡi bấm ở 2 cạnh trên.
                Tầng sau bo (15,5 mm): PMS7003 dán băng keo xốp lên lưng bo (thứ sâu nhất, định chiều dày hộp),
                SCD41/SGP41 nằm dẹt sau bo (hàn chân cong 90°), cọc vít và đầu nối mặt sau bo.
  bo mạch       mặt linh kiện quay ra mặt, cách mặt 7 mm; tựa 4 trụ mọc từ mặt (2 trụ có chốt), 4 càng bấm mép bo.
  mặt           lỗ chấm xếp vòng quanh tâm (gió vào, mic, tiếng loa), 2 khe sáng 2 mm dọc cạnh trái, phải (dải nhựa
                tán sáng + dải LED gắn sau), LED IR nhô ra, mắt thu, BH1750; loa áp mặt trong vòng giữ ở đỉnh dưới.
                Logo in lụa sau.
Gió vào lỗ mặt ở góc trên/dưới (ngoài bo), qua tầng sau bo, ra nhóm khe giữa mỗi cạnh hông sát trần.
Lắp (trên bàn): loa ấn vào mặt, dải tán sáng + dải LED vào 2 khe; bo ấn từ lưng hộp vào 4 càng; dán PMS7003, cắm cáp, ấn buồng
khói vào chỗ. Lên trần: bắt tấm đế, đấu dây cọc vít qua lỗ tấm đế, ấn thẳng hộp lên tới khi 4 ngàm kêu tách. Tháo:
đẩy hộp lên cho móc đầu mấu nhả, cắm tua vít dẹt vào khe cạy ở mép tấm đế dưới ngàm, bẩy
dốc mấu cho lưỡi bung ra (lần lượt từng ngàm).

Linh kiện hàn tay ở mặt sau bo (về phía trần): cọc vít J1, J14, J15; J2, J3 (SCD41, SGP41 nằm dẹt); J5, J6, J8, J13;
RV1; J17 hàn dây dải LED khe sáng (5V, GND, IO48). Mặt trước: LED IR D1, D2, mắt thu U2. Không hàn J10, không khoét lỗ USB-C.

Hệ toạ độ như enclosure.py: X = x KiCad, Y = -y KiCad, Z: mặt sau bo = 0, mặt trước bo = 1,6, phòng ở +Z.
Check: cad model dfm "$ID" --build-volume 256x256x256
"""
import math
import sys
from pathlib import Path

import build123d as bd
from cad import model, xbf

sys.path.insert(0, str(Path(__file__).resolve().parent))
from enclosure import (AMBER, CLR, INK, LED_ANGLE, OPT_Z, PCB_T, PD_ANGLE, PETG, PMS, REF,  # noqa: E402
                       P, box, chamber_cap, cyl, logo_faces)
from hexgeo import EDGES, Hex, inside  # noqa: E402

WALL, FACE = 2.0, 1.6                # chủ nhà in thử: vách 1,2 yếu, ngàm không giữ -> 2,0
EDGE_R = 4.0                         # bo tròn mép mặt (chủ nhà: vát cho mỏng, rồi bo tròn cho mịn)

# ---- lục giác (KiCad x, y): tâm = tâm bo, hai cạnh đứng ở x = tâm ± F/2
CX, CY = 100.0, 85.0
F_OUT = 130.0
F_IN = F_OUT - 2 * WALL
R_CORNER = 10.0
HOLES = [(54.0, 54.0), (146.0, 54.0), (54.0, 116.0), (146.0, 116.0)]
PEG_HOLES = [(hx, hy) for hx, hy in HOLES if hy > 100]   # chốt chỉ ở 2 trụ phía cọc vít (chủ nhà: 4 chốt khó ráp)
GAP_F = 7.0                          # mặt trước bo tới mặt trong mặt hộp
Z_MASK_IN = PCB_T + GAP_F            # 8,6
Z_MASK_OUT = Z_MASK_IN + FACE        # 10,2
PLATE_T = 3.0
Z_PLATE_IN = -2.5 - PMS[2] - 1.0     # -15,5: PMS7003 (băng keo 2,5 + thân 12 sau lưng bo) là sâu nhất, cách tấm đế 1
Z_CEIL = Z_PLATE_IN - PLATE_T        # -18,5: mặt trần; miệng hộp ngồi trên mặt tấm đế ở Z_PLATE_IN


H = Hex(CX, CY, F_OUT, WALL, R_CORNER)
hexagon, hex_sketch, hex_prism, HEX_IN = H.pts, H.sketch, H.prism, H.inner
edge_frame, on_edge, wall_cut, foot = H.edge_frame, H.on_edge, H.wall_cut, H.foot

# ---- phụ kiện tầng sau bo
PMS_BOX = (99.0, 62.0, 147.0, 99.0)  # PMS7003 dán băng keo xốp 2,5 mm lên lưng bo (vùng trống trên RV1)
PMS_Z = (-2.5 - PMS[2], -2.5)
SPEAKER = (CX, 130.0)                # loa áp mặt ở đỉnh dưới: nam châm ra ngoài bo, vành lấn mép bo
SPK_RIM, SPK_MAG = (40.0, 2.5), (25.0, 3.5)   # vành + màng Ø40 × 2,5, nam châm Ø25 × 3,5 (giả định, đo lại)
SPK_CLR, SPK_WALL = 0.15, 2.0        # vòng giữ loa: khe với vành loa, dày (chủ nhà: bản in lỏng; từ 0,3 và 1,6)

# ---- mặt trước
TUBES = [(140.47, 104.0, 5.4), (133.47, 84.0, 5.4)]  # tâm thân LED IR D1, D2: chụp nhô qua mặt
U2_BODY = (52.95, 98.46, 58.55, 104.46)              # thân mắt thu IR U2: lỗ chữ nhật ôm thân
BH1750 = (74.0, 57.0)
MIC = (119.0, 95.0, 133.0, 109.0)    # INMP441 nằm dẹt (dây ngắn về J7), cổng mic quay ra mặt
MIC_Z = (3.6, 6.6)
# chủ nhà 2026-11-20: bỏ vòng LED WS2812 + hộp gom sáng ở giữa; 2 khe sáng 2 mm đối xứng dọc cạnh trái, phải (sau gắn
# dải nhựa tán sáng, dải LED dưới khe; dưới khe hộp này trống sẵn)
LIGHT_W, LIGHT_INSET = 2.0, 8.0      # rộng khe; tâm khe cách mép ngoài vách
LIGHT_L = 40.0                       # dài khe (cạnh đứng phẳng 63,5)

# ---- buồng khói nhỏ đứng ở góc trên (chủ nhà: Ø ~25, cao bằng hộp), ngoài bo nên chạy suốt chiều sâu
CH_D = 25.0                          # vòng lá mê cung; đĩa đáy Ø26, nắp Ø28,2
CH_R_DISC, CH_R_CAP = CH_D / 2 + 0.5, CH_D / 2 + 1.6
CH_XY = (CX, HEX_IN[0][1] + (CH_R_CAP + 0.3) / math.cos(math.radians(30)))   # nắp cách 2 vách trên 0,3
Z_CH_END = Z_PLATE_IN + 2.0          # nắp buồng cách tấm đế 2: chừa dốc mấu lưỡi giữ (dốc 1,6, mép mấu ≥ 45°)
CH_H = Z_MASK_IN - 0.05 - Z_CH_END   # 22,05 cả nắp; đĩa đáy cách mặt trong 0,05
CH_LEAVES = 16
CH_SPIN = -22.5                      # 2 ống ngắm chĩa trái-dưới, phải-dưới (về phía bo, xa 2 vách trên)
# chủ nhà: 3 tai nhô ra khỏi vòng đĩa buồng khói ngàm vào mặt (khoá xoay): ấn buồng xuống lệch CH_TWIST rồi xoay về cho 3
# tai lùa dưới mấu 3 ngàm chữ L trên mặt tới khi chạm chặn; không chi tiết nào phải uốn
CH_FIT = 0.15                        # khe tai - ngàm
CH_GRIP = 1.5                        # lưỡi bấm đè lên mép nắp buồng
CH_LUGS = (-48.0, -81.0, -114.0)     # góc (mô hình) tai lúc khoá: nửa dưới giữa 2 ống ngắm (-22,5, -157,5) kể cả lúc xoay;
#                                      phía góc lục giác vướng cung bo mặt - vách
CH_LUG = (2.6, 15.0, 1.0)            # tai: rộng, bán kính đầu tai, dày (sát đáy đĩa, in nằm trên bàn)
CH_TWIST = 15.0                      # góc xoay khoá (lúc ấn vào tai lệch +15°, xoay ngược kim đồng hồ nhìn từ lưng hộp về 0)
CH_CATCH = (1.2, 1.2, 1.2)           # ngàm L: vách ngoài dày, mấu dày, chặn cuối dày (mm)

# ---- tấm đế phủ kín (chủ nhà: nắp hở): 4 lưỡi ngàm trên vách trái/phải, ngoài nhóm khe gió, bấm vào hốc 4 khối
LATCHES = [("left", -27.0), ("left", 27.0), ("right", -27.0), ("right", 27.0)]
# chủ nhà: mấu xuyên thủng cửa sổ khung ngàm trên tấm đế, mặt giữ phẳng tựa lên mép cửa sổ phẳng (hộp + mạch nặng không
# bung); đầu mấu ló qua khung 0,5 chúc xuống 45° (về phía mặt hộp) thành móc ôm mép trong khung khi hộp treo. Tháo: đẩy
# hộp lên hết khe LATCH_GAP cho móc nhả mép khung, rồi cạy lưỡi ra (tua vít qua khe cạy đẩy dốc mấu)
BLOCK_T, BLOCK_H, POST = 2.0, 6.5, 1.6   # khung ngàm trên tấm đế: dày, cao, trụ hai bên cửa sổ
LATCH_W = 7.0                        # lưỡi rộng 7
LATCH_D = CLR + BLOCK_T + 0.5        # mấu nhô vào 2,8: xuyên khung dày 2 (cách vách 0,3), ló ra 0,5
LATCH_NOSE = 0.4                     # móc đầu mấu chúc xuống 0,4 (vát 45°), nằm ngoài mặt trong khung 0,1
LATCH_GAP = LATCH_NOSE + 0.1         # khe đứng trên mặt giữ trong cửa sổ: đẩy hộp lên hết khe thì móc nhả
LATCH_ROOT = Z_PLATE_IN + 20.0       # gốc lưỡi: lưỡi dài 20, uốn 2,5 mm để mấu qua khung còn ~1,9 %
PRY = (6.0, LATCH_D - 0.8, 1.2)      # khe cạy ở mép tấm đế: rộng, luồn vào tới dưới dốc mấu (tính từ mặt trong vách), cao
# mộng ghép hộp - tấm đế (chủ nhà): tấm đế có gờ nửa trong vách nhô lên 2, hộp chừa viền nửa ngoài 2 ôm gờ; bỏ ở lưỡi
LIP_H, LIP_SKIRT, LIP_CLR = 2.0, 0.9, 0.15    # cao gờ; viền ngoài hộp dày 0,9; khe gờ - viền (gờ dày 0,95)
CEILING = [(70.0, 85.0), (130.0, 85.0), (75.0, 120.0), (125.0, 120.0)]   # vít trần Ø4 đầu bằng
CABLE_HOLE = (CX, 125.0, 7.0)        # lỗ luồn dây trần vào cọc vít

# ---- ngàm bấm
HOOK_W = 11.0                        # lưỡi bấm buồng khói (chủ nhà: to thêm 3; sâu hơn thì vướng lá mê cung khi lắp)
ARMS = [("left", 75.0), ("right", 92.0), ("top", 130.0), ("bottom", 62.0)]   # càng bấm mép bo, mọc từ mặt
ARM_T, ARM_LIP = 2.0, 0.8            # chủ nhà: bản in lỏng -> càng dày 2 (từ 1,6)
ARM_GAP = 0.2                        # càng cách mép bo (từ 0,7: bo xê dịch được)
ACC_ROOT = -1.0                      # gốc lưỡi giữ buồng khói (lưỡi hở ra miệng sau hộp, dài 17,5 cho dẻo)

# ---- thông gió: nhóm khe giữa mỗi cạnh, hai hàng sát trần (hình mẫu); lỗ chấm mặt
# chủ nhà (in thử hộp full): vách khe gió ọt ẹt -> cột giữa khe 3 (từ 2); hàng khe thấp dời lên chừa dải vách đặc 2 trên
# viền mộng (trước khe ăn vào chỗ viền chỉ còn 0,9); gân trong vách chạy giữa 2 hàng khe
VENT_W, VENT_P = 2.0, 5.0
VENT_ROWS = [(Z_PLATE_IN + 4.2, Z_PLATE_IN + 8.7), (Z_PLATE_IN + 10.7, Z_PLATE_IN + 15.2)]
RIB = (1.5, 2.0)                     # gân trong vách: nhô vào, cao (mặt phía mặt hộp dốc 50°, in không treo)
DOT_R0, DOT_STEP, DOT_PITCH = 22.0, 4.0, 4.4

# ---- linh kiện mặt sau bo (khối giữ chỗ): tên, x0, y0, x1, y1, z0, z1
BACK_PARTS = [("J2 SCD41 flat", 46.0, 56.3, 64.0, 77.3, -11.1, -3.0),     # nằm dẹt về phía vách trái (gió vào)
              ("J3 SGP41 flat", 74.0, 61.8, 87.0, 77.8, -7.1, -3.0),
              ("J1 terminal", 58.7, 108.8, 69.6, 118.6, -12.2, 0.0),
              ("J15 terminal", 71.2, 108.8, 82.1, 118.6, -12.2, 0.0),
              ("J14 terminal", 83.7, 108.8, 94.6, 118.6, -12.2, 0.0),
              ("J5 + PMS plug", 99.0, 110.5, 103.5, 118.5, -8.0, 0.0),
              ("J6 header", 103.7, 112.7, 119.0, 115.3, -8.5, 0.0),
              ("J8 + plug", 91.0, 94.2, 97.0, 98.8, -10.0, 0.0),
              ("J13 + plug", 124.0, 111.2, 134.0, 115.8, -10.0, 0.0),
              ("J17 wires", 147.2, 58.2, 149.8, 78.6, -2.0, 0.0),
              ("RV1", 113.7, 99.6, 123.2, 104.4, -9.5, 0.0)]


# ---- buồng khói: lưỡi bấm trên 2 cạnh trên, trụ từ mặt
def smoke_hooks(hx=None, xy=None, r_cap=None):
    """(cạnh, t, độ nhô): lưỡi có mấu đè nắp buồng khói trên 2 cạnh trên; lưỡi giữ trong đoạn vách phẳng (góc bo
    lục giác chiếm 5,1 mm đầu cạnh)."""
    hx, (sx, sy) = hx or H, xy or CH_XY
    out = []
    for e in ("top_left", "top_right"):
        t, d = hx.foot(e, sx, sy)
        lim = hx.flat_half(e) - HOOK_W / 2 - 1.5
        out.append((e, max(-lim, min(lim, t)), d - (r_cap or CH_R_CAP) + CH_GRIP))
    return out


def tongues(hx=None, latches=LATCHES, xy=None, r_cap=None):
    """Các lưỡi cắt từ vách (cạnh, t, rộng): 4 ngàm tấm đế, 2 lưỡi bấm buồng khói."""
    return [(e, t, LATCH_W) for e, t in latches] + [(e, t, HOOK_W) for e, t, _ in smoke_hooks(hx, xy, r_cap)]


def joint_gaps(tongs, extra=0.0):
    """Đoạn bỏ mộng ghép ở các lưỡi: hộp giữ đủ dày vách tới miệng (extra 0), gờ tấm đế chừa khe hai bên (extra 0,3)."""
    return [(e, t - w / 2 - extra, t + w / 2 + extra) for e, t, w in tongs]


def snap_lip(name, t, depth, z_hold, ramp=1.6, hx=None):
    """Mấu: mặt phẳng ở z_hold quay ra mặt hộp giữ vật phía trần; mặt vát quay về trần để ấn vật từ lưng hộp vào."""
    return (hx or H).on_edge(name, t, HOOK_W - 0.4, [(-0.3, z_hold - ramp), (0.3, z_hold - ramp), (depth, z_hold),
                                                     (-0.3, z_hold)])


def tongue_cuts(name, t, hx=None, z_mouth=None, root=None):
    """Hai khe dọc tách lưỡi đàn hồi rộng HOOK_W, từ gốc ACC_ROOT ra tới miệng sau hộp."""
    hx, z0, z1 = hx or H, Z_CEIL if z_mouth is None else z_mouth, ACC_ROOT if root is None else root
    w0, w1 = t - HOOK_W / 2, t + HOOK_W / 2
    return [hx.wall_cut(name, w0 - 1.0, w0, z0, z1), hx.wall_cut(name, w1, w1 + 1.0, z0, z1)]


def latch_parts(e, t, hx=None, zm=None, root=None):
    """Lưỡi ngàm tấm đế trên vách hộp: (khe tách lưỡi, mấu, đoạn chừa khe gió)."""
    hx, zm, root = hx or H, Z_PLATE_IN if zm is None else zm, LATCH_ROOT if root is None else root
    w0, w1 = t - LATCH_W / 2, t + LATCH_W / 2
    cuts = [hx.wall_cut(e, w0 - 1.0, w0, zm - 3.0, root), hx.wall_cut(e, w1, w1 + 1.0, zm - 3.0, root)]
    return cuts, hx.on_edge(e, t, LATCH_W - 0.4, latch_barb(zm=zm)), (e, w0 - 2.0, w1 + 2.0)


def latch_block(e, t, hx=None, zm=None):
    """Khung ngàm trên tấm đế (mép trên vát dẫn), cửa sổ xuyên cho mấu lọt qua; khe cạy ở mép tấm đế luồn dưới lưỡi tới
    dưới dốc mấu: cắm tua vít đẩy lên, dốc mấu ép lưỡi bung ra."""
    hx, zm, (w, dp, hp) = hx or H, Z_PLATE_IN if zm is None else zm, PRY
    blk = hx.on_edge(e, t, LATCH_W + 0.4 + 2 * POST, [(CLR, zm - 0.01), (CLR + BLOCK_T, zm - 0.01),
                                                       (CLR + BLOCK_T, zm + BLOCK_H), (CLR + 0.6, zm + BLOCK_H),
                                                       (CLR, zm + BLOCK_H - 0.6)])
    blk -= hx.on_edge(e, t, LATCH_W + 0.4, latch_barb(grow=0.3, zm=zm))
    pry = hx.on_edge(e, t, w, [(-hx.wall - 1, zm - hp), (dp, zm - hp), (dp, zm + 0.01), (-hx.wall - 1, zm + 0.01)])
    return blk, pry


def latch_barb(grow=0.0, zm=None):
    """Mấu cuối lưỡi ngàm (nhô vào, z), từ miệng hộp: dốc dẫn 45° phía trần, mặt giữ phẳng phía mặt hộp, đầu mấu chúc
    LATCH_NOSE về phía mặt hộp (móc).
    grow > 0: cửa sổ xuyên khung ngàm, chữ nhật, mép trên phẳng cách mặt giữ LATCH_GAP."""
    zm, d, n = Z_PLATE_IN if zm is None else zm, LATCH_D, LATCH_NOSE
    zh = zm + d + 0.8                                   # đầu mấu giữa dốc dẫn và móc dày 0,85
    if grow:
        return [(-0.5, zm - 0.1), (d + grow, zm - 0.1), (d + grow, zh + LATCH_GAP), (-0.5, zh + LATCH_GAP)]
    return [(-0.3, zm), (0.0, zm), (d, zm + d), (d, zh + n), (d - n, zh), (-0.3, zh)]


def wall_ribs(hx, z0, tongs, chamber_xy, edges=None, r_cap=None):
    """Gân trong dọc đoạn vách phẳng mỗi cạnh từ z0 (phía miệng) cao RIB[1], nhô RIB[0]; bỏ chỗ các lưỡi và đoạn vách
    sát buồng khói (nắp buồng cách vách 0,3, ấn từ miệng vào)."""
    d, h = RIB
    prof = [(-0.01, z0), (d, z0), (d, z0 + 0.2), (-0.01, z0 + h)]   # mặt dốc lên 1,8 trên 1,5: 50°
    out = []
    for e in edges or EDGES:
        fh = hx.flat_half(e)
        cuts = [(t - w / 2 - 1.5, t + w / 2 + 1.5) for ee, t, w in tongs if ee == e]
        ft, fd = hx.foot(e, *chamber_xy)
        rc = r_cap or CH_R_CAP
        if fd < rc + 3:
            cuts.append((ft - rc - 1.0, ft + rc + 1.0))
        a = -fh
        for c0, c1 in sorted(cuts) + [(fh, fh)]:
            if c0 - a > 3.0:
                out.append(hx.on_edge(e, (a + c0) / 2, c0 - a, prof))
            a = max(a, c1)
    return out


def vents(keep=()):
    """Nhóm khe giữa mỗi cạnh (bỏ góc bo, lưỡi, mấu)."""
    return H.vents(VENT_ROWS, keep, VENT_W, VENT_P)

def arm(side, s, board=(50.0, 50.0, 150.0, 120.0), z_top=None, t=None):
    """Càng bấm mép bo mọc từ mặt: thanh dẻo ngoài mép bo dày t (mặc định ARM_T), mấu vát ôm mặt sau bo ARM_LIP."""
    z0, z1, lo, hi = -2.5, (Z_MASK_IN if z_top is None else z_top) + 0.01, -2.5, -0.05
    e = {"left": board[0], "right": board[2], "top": board[1], "bottom": board[3]}[side]
    k = -1 if side in ("left", "top") else 1             # hướng ra ngoài bo
    a0, a1 = e + k * ARM_GAP, e + k * (ARM_GAP + (t or ARM_T))   # mặt trong, mặt ngoài càng
    tip = e - k * ARM_LIP
    if side in ("left", "right"):
        bar = box(min(a0, a1), s - 4, max(a0, a1), s + 4, z0, z1)
        pl = bd.Plane.XZ * bd.Polygon((a0 + k * 0.3, lo), (tip, hi), (a0 + k * 0.3, hi), align=None)
        lip = bd.Pos(0, -s, 0) * bd.extrude(pl, 4.0, both=True)
    else:
        bar = box(s - 4, min(a0, a1), s + 4, max(a0, a1), z0, z1)
        pl = bd.Plane.YZ * bd.Polygon((-(a0 + k * 0.3), lo), (-tip, hi), (-(a0 + k * 0.3), hi), align=None)
        lip = bd.Pos(s, 0, 0) * bd.extrude(pl, 4.0, both=True)
    return bar.fuse(lip)


def chamber_tubes_xy():
    """Tâm 2 ống ngắm buồng khói (KiCad), để chừa lỗ chấm mặt."""
    sx, sy = CH_XY
    return [(sx + 14.0 * math.cos(math.radians(-a)), sy + 14.0 * math.sin(math.radians(-a)))
            for a in (CH_SPIN - LED_ANGLE, CH_SPIN - PD_ANGLE)]


def dots():
    """Lỗ chấm xếp vòng quanh tâm mặt, to dần ra ngoài; chừa LED IR, mắt thu, BH1750, trụ, càng, vòng loa, khe sáng."""
    ux0, uy0, ux1, uy1 = U2_BODY
    keep = [(x, y, d / 2 + 2.5) for x, y, d in TUBES] + [((ux0 + ux1) / 2, (uy0 + uy1) / 2,
                                                           math.hypot(ux1 - ux0, uy1 - uy0) / 2 + 0.3 + 2.5),   # lỗ Ø8,8 + 2,5
                                                          (*BH1750, 4.0)]
    keep += [(hx, hy, 4.6) for hx, hy in HOLES] + [(*CH_XY, CH_LUG[1] + 3.0)] + [(x, y, 7.0) for x, y in chamber_tubes_xy()]
    for side, s in ARMS:
        e = {"left": (49.0, s), "right": (151.0, s), "top": (s, 49.0), "bottom": (s, 121.0)}[side]
        keep.append((*e, 6.0))
    mx, my = (MIC[0] + MIC[2]) / 2, (MIC[1] + MIC[3]) / 2
    keep.append((mx, my, 4.5))
    keep += light_keep(H)
    lim = hexagon(F_OUT - 2 * EDGE_R - 10)
    return dot_field(CX, CY, F_IN / 2 + 12, lim, keep, [speaker_band(*SPEAKER)], Z_MASK_IN, Z_MASK_OUT) + \
        mic_port(mx, my, Z_MASK_IN, Z_MASK_OUT)


def speaker_band(kx, ky):
    """Vành vòng giữ loa (tâm, bán kính trong, ngoài): không đục lỗ chấm."""
    return (kx, ky, SPK_RIM[0] / 2 - 0.6, SPK_RIM[0] / 2 + SPK_CLR + SPK_WALL + 1.0)


def dot_field(cx, cy, r_max, lim, keep, bands, z_in, z_out, pitch=DOT_PITCH):
    """Lỗ chấm xếp vòng đồng tâm quanh (cx, cy), to dần ra ngoài, trong đa giác lim; bỏ vòng tròn keep [(x, y, r)] và
    vành bands [(x, y, r0, r1)]; pitch: khoảng cách lỗ trong vòng."""
    out, r, k = [], DOT_R0, 0
    while r < r_max:
        n = int(2 * math.pi * r / pitch)
        d = 1.3 + 0.7 * min(1.0, (r - DOT_R0) / 32)
        for i in range(n):
            a = 2 * math.pi * (i + 0.5 * (k % 2)) / n
            x, y = cx + r * math.cos(a), cy + r * math.sin(a)
            if inside(x, y, lim) and not any(math.dist((x, y), (qx, qy)) < kr for qx, qy, kr in keep) \
                    and not any(b0 - d / 2 < math.dist((x, y), (bx, by)) < b1 + d / 2 for bx, by, b0, b1 in bands):
                out.append(cyl(x, y, d / 2, z_in - 1, z_out + 1))
        r += DOT_STEP
        k += 1
    return out


def mic_port(mx, my, z_in, z_out):
    """7 lỗ Ø1,2 nghe trên cổng mic."""
    return [cyl(mx + 2.2 * math.cos(math.radians(a)), my + 2.2 * math.sin(math.radians(a)), 0.6, z_in - 1, z_out + 1)
            for a in range(0, 360, 60)] + [cyl(mx, my, 0.6, z_in - 1, z_out + 1)]


def light_xy(hx):
    """Tâm 2 khe sáng (KiCad): giữa cạnh đứng trái, phải, cách mép ngoài vách LIGHT_INSET."""
    return [(hx.cx + s * (hx.f_out / 2 - LIGHT_INSET), hx.cy) for s in (-1, 1)]


def light_slots(hx, z_in, z_out, length=LIGHT_L):
    """2 khe sáng đầu tròn rộng LIGHT_W dọc cạnh đứng, xuyên mặt (sau gắn dải nhựa tán sáng)."""
    slot = bd.SlotCenterToCenter(length - LIGHT_W, LIGHT_W, rotation=90)
    return [bd.Pos(x, -y, z_in - 1) * bd.extrude(slot, z_out - z_in + 2, dir=(0, 0, 1)) for x, y in light_xy(hx)]


def light_keep(hx, length=LIGHT_L):
    """Vòng chừa lỗ chấm dọc 2 khe sáng (cách mép khe 2,5)."""
    return [(x, y + t, LIGHT_W / 2 + 2.5) for x, y in light_xy(hx) for t in range(-int(length / 2), int(length / 2) + 1)]


def speaker_ring(kx, ky, z_face_in):
    """Vòng giữ loa áp mặt trong, 3 mấu bấm vành."""
    rd, rh = SPK_RIM
    out = [cyl(kx, ky, rd / 2 + SPK_CLR + SPK_WALL, z_face_in - rh - 0.5, z_face_in + 0.01)
           - cyl(kx, ky, rd / 2 + SPK_CLR, z_face_in - rh - 2, z_face_in + 1)]
    for a in (30.0, 150.0, 270.0):
        out.append(bd.Pos(kx, -ky, z_face_in - rh - 0.4) * bd.Rot(0, 0, a) * bd.Pos(rd / 2 + SPK_CLR - 0.1, 0, 0) * bd.Box(1.0, 4.0, 0.5))
    return out


def sector(cx, cy, r0, r1, a0, a1, z0, z1):
    """Khối hình quạt vành khuyên tâm (cx, cy) KiCad, góc mô hình a0..a1 (độ), z0..z1."""
    n = max(4, int(abs(a1 - a0) / 2) + 1)
    arc = [math.radians(a0 + (a1 - a0) * k / n) for k in range(n + 1)]
    pts = [(cx + r1 * math.cos(a), -cy + r1 * math.sin(a)) for a in arc]
    pts += [(cx + r0 * math.cos(a), -cy + r0 * math.sin(a)) for a in reversed(arc)]
    return bd.Pos(0, 0, z0) * bd.extrude(bd.Polygon(*pts, align=None), z1 - z0)


def chamber_tabs(xy, z_face_in):
    """3 ngàm chữ L trên mặt trong giữ 3 tai đĩa buồng khói (khoá xoay): vách ngoài định tâm, mấu đè lưng tai, chặn cuối
    hành trình xoay. Tai vào từ phía góc lớn (lệch CH_TWIST), xoay về góc CH_LUGS."""
    sx, sy = xy
    w, r_tip, t = CH_LUG
    wall, lip, stop = CH_CATCH
    z_lip0 = z_face_in - 0.05 - t - 0.2                    # đáy mấu: trên lưng tai 0,2
    out = []
    for a in CH_LUGS:
        half = math.degrees((w / 2 + CH_FIT) / (CH_R_DISC + 1.0))
        lo = a - half                                     # mép tai phía chặn
        hi = a + CH_TWIST - math.degrees((w / 2 + 0.5) / (CH_R_DISC + 1.0))   # mấu dừng trước chỗ tai thả xuống
        s_ang = math.degrees(stop / (r_tip + CH_FIT))
        r_out = r_tip + CH_FIT
        out.append(sector(sx, sy, r_out, r_out + wall, lo - s_ang, hi, z_lip0 - lip, z_face_in + 0.01))   # vách ngoài
        out.append(sector(sx, sy, CH_R_DISC + CH_FIT, r_out + wall, lo - s_ang, hi, z_lip0 - lip, z_lip0))   # mấu
        out.append(sector(sx, sy, CH_R_DISC + CH_FIT, r_out + wall, lo - s_ang, lo, z_lip0 - lip, z_face_in + 0.01))   # chặn
    return out


def box_shape():
    """Hộp một khối: mặt + vách lục giác bo mép, mở phía trần."""
    shell = hex_prism(F_OUT, R_CORNER, Z_PLATE_IN, Z_MASK_OUT, EDGE_R, tail=True)
    shell -= hex_prism(F_IN, R_CORNER - WALL, Z_CEIL - 1, Z_MASK_IN, EDGE_R - WALL)   # cung trong cùng tâm dọc: vách đều
    adds, cuts, keep = [], [], []
    for hx, hy in HOLES:                                    # trụ đỡ bo; 2 trụ có chốt
        adds.append(cyl(hx, hy, 3.0, PCB_T, Z_MASK_IN + 0.01))
        if (hx, hy) in PEG_HOLES:
            adds.append(cyl(hx, hy, 1.4, PCB_T - 1.2, PCB_T + 0.01))
    adds += [arm(side, s) for side, s in ARMS]
    adds += chamber_tabs(CH_XY, Z_MASK_IN)                 # 3 ngàm khoá xoay đĩa buồng khói
    adds += [cyl(x, y, d / 2 + 1.2, Z_MASK_IN - 2.5, Z_MASK_IN + 0.01) for x, y, d in TUBES]
    ux0, uy0, ux1, uy1 = U2_BODY
    uc, ur = ((ux0 + ux1) / 2, (uy0 + uy1) / 2), math.hypot(ux1 - ux0, uy1 - uy0) / 2 + 0.3   # lỗ tròn Ø8,8 ôm thân U2
    adds.append(cyl(*uc, ur + 1.2, Z_MASK_IN - 2.5, Z_MASK_IN + 0.01))   # bệ tròn: thành 1,2 quanh lỗ (bệ vuông cũ còn 0,1)
    adds.append(cyl(*BH1750, 2.8, PCB_T + 1.0, Z_MASK_IN + 0.01))
    adds += speaker_ring(*SPEAKER, Z_MASK_IN)
    adds += wall_ribs(H, VENT_ROWS[0][1], tongues(), CH_XY)    # gân trong vách giữa 2 hàng khe
    for e, t, d in smoke_hooks():                          # lưỡi bấm giữ đĩa buồng khói
        cuts += tongue_cuts(e, t)
        adds.append(snap_lip(e, t, d, Z_CH_END - 0.05))
        keep.append((e, t - HOOK_W / 2 - 2.5, t + HOOK_W / 2 + 2.5))
    for e, t in LATCHES:                                   # 4 lưỡi ngàm bấm vào tấm đế
        c, barb, k = latch_parts(e, t)
        cuts += c
        adds.append(barb)
        keep.append(k)
    cuts += [cyl(x, y, d / 2, Z_MASK_IN - 4, Z_MASK_OUT + 1) for x, y, d in TUBES]
    cuts.append(box(ux0 - 0.3, uy0 - 0.3, ux1 + 0.3, uy1 + 0.3, Z_MASK_IN - 4, Z_MASK_IN))   # hốc ôm thân mắt thu
    cuts.append(cyl(*uc, ur, Z_MASK_IN - 0.5, Z_MASK_OUT + 1))   # lỗ tròn Ø8,8: thân mắt thu (đỉnh 11,9) nhô qua mặt
    #                                                                               (chủ nhà: lỗ vuông làm tròn cho đồng bộ)
    cuts.append(cyl(*BH1750, 1.6, PCB_T, Z_MASK_OUT + 1))
    cuts += [cyl(hx, hy, 1.7, PCB_T - 1, PCB_T + 0.6) for hx, hy in HOLES if (hx, hy) not in PEG_HOLES]
    cuts += light_slots(H, Z_MASK_IN, Z_MASK_OUT)                                     # 2 khe sáng cạnh trái, phải
    cuts += dots()
    cuts += vents(keep)
    cuts.append(H.band(LIP_SKIRT, WALL + 0.01, Z_PLATE_IN - 1, Z_PLATE_IN + LIP_H + 0.2, joint_gaps(tongues())))
    body = shell.fuse(*adds).clean().cut(*cuts).clean()
    body.label, body.material, body.color = "sensor box", PETG, "#efeee9"
    return body


def plate_shape():
    """Tấm đế phủ kín đáy hộp (cùng viền ngoài); 4 khối có hốc nhận mấu lưỡi ngàm (mép khối vát dẫn); khe cạy tua
    vít ở mép dưới mỗi lưỡi; lỗ dây, vít trần."""
    p = hex_prism(F_OUT, R_CORNER, Z_CEIL, Z_PLATE_IN)
    p = p.fuse(H.band(LIP_SKIRT + LIP_CLR, WALL, Z_PLATE_IN - 0.01, Z_PLATE_IN + LIP_H, joint_gaps(tongues(), 0.3)))
    cuts = []
    for e, t in LATCHES:
        blk, pry = latch_block(e, t)
        p = p.fuse(blk)
        cuts.append(pry)
    for x, y in CEILING:                                   # vít trần Ø4 đầu bằng, chìm phía hộp
        cuts.append(cyl(x, y, 2.25, Z_CEIL - 1, Z_PLATE_IN + 1))
        cuts.append(P(x, y, Z_PLATE_IN - 1.1) * bd.Cone(2.25, 4.45, 2.2))
    cuts.append(cyl(*CABLE_HOLE, Z_CEIL - 1, Z_PLATE_IN + 1))
    p = p.cut(*cuts).clean()
    p.label, p.material, p.color = "base plate", PETG, "#efeee9"
    return p


def placeholders():
    out = []
    for name, x0, y0, x1, y1, z0, z1 in BACK_PARTS:
        out.append((name, box(x0, y0, x1, y1, z0, z1), "#2f6f3e" if "flat" in name else "#7d8590"))
    out.append(("INMP441 mic", box(*MIC, *MIC_Z), "#2f6f3e"))
    out.append(("PMS7003", box(*PMS_BOX, *PMS_Z), "#9aa3ad"))
    sx, sy = SPEAKER
    (rd, rh), (md, mh) = SPK_RIM, SPK_MAG
    spk = cyl(sx, sy, rd / 2, Z_MASK_IN - rh, Z_MASK_IN) + cyl(sx, sy, md / 2, Z_MASK_IN - rh - mh, Z_MASK_IN - rh + 0.01)
    out.append(("speaker", spk, "#555555"))
    parts = []
    for name, shape, color in out:
        shape.label, shape.color = name, color
        parts.append(shape)
    return parts


def chamber_small(h=None):
    """Buồng khói nhỏ cao h (mặc định CH_H), tư thế in (đĩa đáy trên bàn, z = 0, mép đĩa vát 0,5 mm lọt cung bo trong của hộp). 16 lá xiên 40°
    chắn sáng nhưng cho khói lọt từ sườn; bẫy sáng chữ V đối diện LED. LED hồng ngoại và photodiode 5 mm nằm trong 2
    ống ngoài vòng lá (gờ đèn tựa miệng ống), nhìn qua khẩu độ Ø3 dài 4; trục lệch 135° (tán xạ thuận 45°), mặt phẳng
    quang cách đĩa OPT_Z. Tâm buồng ở gốc toạ độ."""
    R, H = CH_D / 2, CH_H if h is None else h
    disc = bd.Pos(0, 0, 0.8) * bd.Cylinder(CH_R_DISC, 1.6)
    body = bd.chamfer(disc.edges().sort_by(bd.Axis.Z)[0], 0.5)
    for i in range(CH_LEAVES):
        a = i * 360 / CH_LEAVES
        if any(abs((a - k + 180) % 360 - 180) < 11 for k in (LED_ANGLE, PD_ANGLE, LED_ANGLE + 180)):
            continue
        body += bd.Rot(0, 0, a) * bd.Pos(R - 2.6, 0, 1.6 + (H - 3.2) / 2) * bd.Rot(0, 0, 40) * bd.Box(0.8, 6.0, H - 3.2)
    for side in (-1, 1):                                  # bẫy sáng chữ V
        body += (bd.Rot(0, 0, LED_ANGLE + 180) * bd.Pos(R - 3.5, side * 1.6, 1.6 + (H - 3.2) / 2) * bd.Rot(0, 0, side * 35)
                 * bd.Box(4.0, 0.8, H - 3.2))
    w, r_tip, t = CH_LUG                                  # 3 tai khoá xoay sát đáy đĩa (góc buồng = CH_SPIN - góc mô hình)
    for a in CH_LUGS:
        body += bd.Rot(0, 0, CH_SPIN - a) * bd.Pos((CH_R_DISC - 1.0 + r_tip) / 2, 0, t / 2) * bd.Box(r_tip - CH_R_DISC + 1.0, w, t)
    for ang in (LED_ANGLE, PD_ANGLE):                     # ống ngắm r 7,5..20: lỗ đèn Ø5,2 r 11..20, khẩu độ Ø3 r 7..11
        tube = bd.Rot(0, 0, ang)
        body += tube * bd.Pos(13.75, 0, (OPT_Z + 3.8) / 2) * bd.Box(12.5, 7.6, OPT_Z + 3.8)
        body -= tube * bd.Pos(16.0, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(2.6, 10.0)
        body -= tube * bd.Pos(9.05, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(1.5, 4.1)
    body = body.clean()
    body.label, body.material, body.color = "smoke chamber", PETG, "#1b1b1b"
    return body


def chamber_in_box(xy=None, z_face_in=None, h=None):
    """Buồng khói nhỏ đứng ở góc trên: đĩa đáy áp mặt trong, nắp phía trần; LED, photodiode."""
    h = CH_H if h is None else h
    at = P(*(xy or CH_XY), (Z_MASK_IN if z_face_in is None else z_face_in) - 0.05) * bd.Rot(0, 0, CH_SPIN) * bd.Rot(180, 0, 0)
    body = at * chamber_small(h)
    cap = at * bd.Pos(0, 0, h) * bd.Rot(180, 0, 0) * chamber_cap(CH_D, notch=False)
    out = [body, cap]
    for ang, name, color in ((LED_ANGLE, "IR LED 940nm", "#d8e6f2"), (PD_ANGLE, "photodiode PD333", "#101010")):
        part = at * bd.Rot(0, 0, ang) * bd.Pos(20.0 - 4.3, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(2.5, 8.6)
        part.label, part.color = name, color
        out.append(part)
    body.label, body.color, body.material = "smoke chamber", "#1b1b1b", PETG
    cap.label, cap.color, cap.material = "smoke chamber cap", "#1b1b1b", PETG
    return out


LOGO = {"name": "sensor", "logo": (CX, CY, 7.0, 5.0), "logo_area": (CX - 13, CX + 13, CY - 13, CY + 13)}   # in lụa sau


@model
def sensor_smoke_chamber():
    return chamber_small()


@model
def sensor_smoke_cap():
    c = chamber_cap(CH_D, notch=False)
    c.label, c.color = "smoke chamber cap", "#1b1b1b"
    return c


@model
def sensor_box():
    return box_shape()


@model
def sensor_box_print():
    b = bd.Rot(180, 0, 0) * sensor_box().shape            # in úp mặt xuống bàn
    b.label, b.material, b.color = "sensor box", PETG, "#efeee9"
    return b


@model
def sensor_slide_plate():
    return plate_shape()


@model
def sensor_logo_art():
    sun, text = logo_faces(LOGO, placed=False)
    sun.label, sun.color = "sun", AMBER
    text.label, text.color = "iNIX Smart", INK
    return bd.Compound(children=[sun, text], label="sensor logo art")


BED = 256.0                          # Bambu Lab A1


def on_bed(shape, x, y, a=0.0):
    """Xoay quanh trục Z góc a, đặt tâm hộp bao ở (x, y) trên bàn in, đáy ở z = 0."""
    s = bd.Rot(0, 0, a) * shape
    bb = s.bounding_box()
    out = bd.Pos(x - (bb.min.X + bb.max.X) / 2, y - (bb.min.Y + bb.max.Y) / 2, -bb.min.Z) * s
    out.label, out.color, out.material = shape.label, shape.color, shape.material
    return out


@model
def sensor_print_plate():
    """Cả bộ vỏ cảm biến trên một bàn A1 (tư thế in): hộp úp mặt và tấm đế xoay 45° cho một cạnh phẳng nằm dọc đường
    chéo bàn, lồng nhau cách 4 mm; buồng khói, nắp buồng ở góc trái trên, chừa chỗ tháp xả
    nhựa (x 165..200, y 10..45). Nhựa: hộp, tấm đế trắng; buồng, nắp đen."""
    d = (F_OUT + 4.0) / 2 / math.sqrt(2)
    parts = [on_bed(sensor_box_print().shape, BED / 2 - d, BED / 2 - d, 45.0),
             on_bed(sensor_slide_plate().shape, BED / 2 + d, BED / 2 + d, 45.0),
             on_bed(sensor_smoke_chamber().shape, 45.0, 228.0),
             on_bed(sensor_smoke_cap().shape, 40.0, 186.0)]
    for p in parts:
        bb = p.bounding_box()
        assert 2 <= bb.min.X and bb.max.X <= BED - 2 and 2 <= bb.min.Y and bb.max.Y <= BED - 2, f"{p.label} tràn bàn: {bb}"
    return bd.Compound(children=parts, label="sensor print plate")


@model
def sensor_box_assembly():
    board = xbf.read(str(REF / "node_s_front.xbf"))
    board.label = "board"
    return bd.Compound(children=[sensor_slide_plate().shape, sensor_box().shape,
                                 board,
                                 *placeholders(), *chamber_in_box()], label="sensor box")


if __name__ == "__main__":
    sensor_box_assembly()
    sensor_box_print()
    sensor_slide_plate()
    sensor_box()
    sensor_logo_art()
    sensor_smoke_chamber()
    sensor_smoke_cap()
    sensor_print_plate()
