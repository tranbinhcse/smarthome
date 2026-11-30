"""Vỏ để bàn bo full, bản 7: thân một khối, mặt vát dưới khối màn và vách đế nằm trên MỘT đường thẳng (chủ nhà 2026-11-24).

Từ dưới lên (mặt bàn z = 0), cao tổng H = 134:
  tấm đáy than      z 0..4      thụt vào dưới thân, máy như nổi trên bàn
  phần vát          z 4..37     một mặt phẳng nghiêng liền từ mép rộng nhất của khối màn (z 37) thẳng xuống đáy: hai hông 15°, trước và
                                sau 12° (đáy nhỏ hơn trên); chỗ vát gặp khối màn bo R10 cho mềm
  dải led           z 25..27    rãnh mỏng 2 mm cắt ngang mặt vát (25 mm đế + 2 mm led), ron silicone vàng thụt vào trong rãnh; chỉ mặt
                                trước và 2 hông (2/3 chiều sâu), đầu rãnh tròn; phía sau liền, không rãnh
  khối màn          z 37..134   mặt màn nghiêng 35° so với phương thẳng đứng, dài 112 dọc mặt (màn 110 + bo đỉnh); mặt sau 30°; mặt
                                trên chừa 30 mm để lắp mạch; hai hông thẳng đứng, rộng nhất 198
Mọi cạnh góc bo tròn: hông R8, đỉnh R12, đáy R5. Kính màn vuông góc (không bo).

Lịch sử dáng (chủ nhà): đế 2 cm → 3 cm → "màn 110 + vát 10 + led + đế 25", led 5 → 2 mm, màn 35° (cao ≈ 130); chân khối màn vát
riêng 36° (bản 6) bị chê "vát mạnh như góc nhọn" và phải thẳng hàng với vách đế → bản này.

Sắp xếp bên trong (ảnh lát cắt chủ nhà gửi, làm ở giai đoạn 2): bo chính song song và sát sau màn, ăng-ten Wi-Fi ở cạnh trên bo, xa loa;
nguồn hở và loa ở phần dưới; khe thoát nhiệt tự nhiên ở hông và lưng phần trên; cổng ở lưng.

Giai đoạn 2 (bản 6 lòng vỏ): vỏ in liền một khối (úp mặt màn, support cây trong lòng đế), chỉ tấm đáy rời bắt 4 vít từ dưới;
cổng một hàng trong hốc lưng. Màn: 2 vít cạnh dưới + 2 móc bật trên vỏ; bo full gài ngàm vào khung đỡ; mic, cảm biến sáng, 3 mắt
hồng ngoại nằm trong ngàm in liền vỏ; dải liên kết sau rãnh LED nối khối màn với đế. Hướng dẫn: DESK_HUB.md.
Kiểm: cad model interference <desk_hub_assembly>; cad model dfm <desk_shell_print> --process printing --technology fdm
--build-volume 256x256x256 (và mask, plate, carrier).
Toạ độ: X trái → phải (0..W), Y trước → sau (0..D), Z lên; mặt bàn z = 0.
"""
import math
import sys
from pathlib import Path

import build123d as bd
from cad import model, xbf
from cad.build123d import memo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import full_box as fb  # noqa: E402
from enclosure import FONT, PCB_T, PETG, REF  # noqa: E402

tan = lambda d: math.tan(math.radians(d))

# ---- các lớp theo chiều cao
W = 198.0                              # khối màn rộng nhất (kính 186 nằm trọn mặt phẳng sau bo hông)
Z_SK, Z_LED0, Z_LED1, Z_H0 = 4.0, 25.0, 27.0, 37.0
SCREEN_V = 97.0                        # khối màn cao đứng: mặt nghiêng 35° dài 118 (kính 100 + bo chân R18 + bo đỉnh + mạch màn 108)
H = Z_H0 + SCREEN_V
LEAN_F, LEAN_B = 35.0, 30.0            # mặt màn, mặt sau nghiêng vào so với phương thẳng đứng
TOP = 30.0                             # mặt trên (trước khi bo)
ALPHA = 90.0 - LEAN_F                  # mặt màn so với mặt bàn
CA, SA = math.cos(math.radians(ALPHA)), math.sin(math.radians(ALPHA))
RF = SCREEN_V * tan(LEAN_F)
RB = SCREEN_V * tan(LEAN_B)
D = RF + RB + TOP                      # sâu ở z = Z_H0 (khối màn rộng nhất)
CX = W / 2

# ---- phần vát (một mặt phẳng từ z = Z_H0 xuống chân vỏ trắng z = Z_SK)
FB_TAPER, SIDE_TAPER = 12.0, 15.0      # trước/sau, hai hông (độ so với phương thẳng đứng)
BI_Y = (Z_H0 - Z_SK) * tan(FB_TAPER)
BI_X = (Z_H0 - Z_SK) * tan(SIDE_TAPER)
SK_IN = 3.0                            # tấm đáy than thụt thêm so với chân vỏ trắng

# ---- bo
R_TOP, R_KINK_Y, R_KINK_X, R_EDGE, R_BOT = 12.0, 18.0, 30.0, 8.0, 5.0   # chỗ vát gặp khối màn bo lớn: 2 góc dưới màn cong lên ôm màn (chủ nhà)

# ---- rãnh dải led + ron silicone vàng
RECESS, RON_T, CHANNEL = 1.5, 2.5, 1.5 # miệng rãnh sâu RECESS, ron dày RON_T, sau ron CHANNEL cho dải LED
ARM = 2.0 / 3.0                        # rãnh hông dài bằng ARM chiều sâu, từ mặt trước

# ---- kính màn 7": mạch 181 × 108 × 1, kính đen 160 × 99 × 4 đặt bằng mặt ngoài vỏ (tổng dày 5 mm)
BW, BH = 160.0, 99.0                  # kính đen màn 7" đặt bằng phẳng mặt ngoài vỏ dày 4 mm (đo thật)
GLASS_S0 = 11.5                        # mép dưới kính cách chỗ vát gặp mặt màn (z = Z_H0), dọc mặt: giữ S_MID = 61
S_MID = GLASS_S0 + BH / 2
POCKET = 1.5

WHITE, GRAPHITE, GLASS, AMBER, INK = "#f3f2ee", "#2b2e33", "#0d0e10", "#ffb23a", "#6a6e75"


def slope(s):
    """Mặt màn cách chân s (dọc mặt, chân ở y = 0, z = Z_H0): local Y lên dốc, Z ra ngoài."""
    return bd.Pos(CX, s * CA, Z_H0 + s * SA) * bd.Rot(ALPHA, 0, 0)


def _round(face, y, z, r):
    vs = [v for v in face.vertices() if abs(v.X - y) < 0.05 and abs(v.Y - z) < 0.05]
    assert len(vs) == 1, (y, z, len(vs))
    return bd.fillet(vs, r)


def profile_yz(z0=Z_SK):
    """Mặt cắt dọc (Y, Z): vát 12° trước/sau từ đáy z0 lên z = Z_H0, mặt màn 35°, mặt sau 30°, đỉnh phẳng TOP; các góc bo."""
    bi = (Z_H0 - z0) * tan(FB_TAPER)
    f = bd.Polygon((bi, z0), (D - bi, z0), (D, Z_H0), (D - RB, H), (RF, H), (0.0, Z_H0), align=None)
    for y, z, r in ((RF, H, R_TOP), (D - RB, H, R_TOP), (0.0, Z_H0, R_KINK_Y), (D, Z_H0, R_KINK_Y)):
        f = _round(f, y, z, r)
    return f


def profile_xz(z0=Z_SK):
    """Mặt cắt ngang (X, Z): hông vát 15° từ đáy z0 lên z = Z_H0 rồi thẳng đứng; chỗ gập bo."""
    bi = (Z_H0 - z0) * tan(SIDE_TAPER)
    t = bd.Polygon((bi, z0), (W - bi, z0), (W, Z_H0), (W, 400.0), (0.0, 400.0), (0.0, Z_H0), align=None)
    return _round(_round(t, W, Z_H0, R_KINK_X), 0.0, Z_H0, R_KINK_X)


def body():
    """Thân liền = mặt cắt dọc đùn theo X giao mặt cắt ngang đùn theo Y; bo vòng hai hông và vòng đáy (vòng kín nên OCC làm được)."""
    b = bd.extrude(bd.Plane.YZ * profile_yz(), W) & bd.extrude(bd.Plane.XZ * profile_xz(), 500.0, both=True)
    on_bottom = lambda e: abs(e.center().Z - Z_SK) < 0.3 and e.bounding_box().max.Z < Z_SK + 0.3
    side = [e for e in b.edges() if (e.bounding_box().min.X < BI_X + 1 or e.bounding_box().max.X > W - BI_X - 1) and not on_bottom(e)]
    b = bd.fillet(side, R_EDGE)
    return bd.fillet([e for e in b.edges() if on_bottom(e)], R_BOT)


def band(env, t, h=Z_LED1 - Z_LED0, extra=0.0):
    """Lớp vỏ dày t quanh dải led (mặt trước + 2 hông, hông dài ARM chiều sâu), cao h, đầu sau tròn, nằm trong `env`.
    Độ dày đo vuông góc mặt ngoài: offset 2D của hai mặt cắt."""
    fy = profile_yz()
    fx = profile_xz()
    skin = bd.extrude(bd.Plane.YZ * (fy - bd.offset(fy, amount=-t)), W)
    skin += bd.extrude(bd.Plane.XZ * (fx - bd.offset(fx, amount=-t)), 500.0, both=True)
    y_end, r = ARM * D + extra, h / 2                 # extra: dài quá đầu rãnh (dải liên kết không để lại mảnh mỏng)
    face = bd.Pos((y_end - r - 30.0) / 2, 0) * bd.Rectangle(y_end - r + 30.0, h) + bd.Pos(y_end - r, 0) * bd.Circle(r)
    window = bd.Pos(CX, 0, (Z_LED0 + Z_LED1) / 2) * bd.extrude(bd.Plane.YZ * face, W + 4, both=True)
    return (skin & window) & env


def side_slits(x_wall):
    """Cụm khe chéo song song mặt màn (ảnh 28), xuyên vách hông khối màn."""
    ny, nz = SA, -CA                                       # pháp tuyến vào trong, vuông góc mặt màn
    cuts = []
    for k in range(9):
        off = 26.0 + 4.8 * k
        ts = []
        t = 0.0
        while t < 200:
            y = t * CA + off * ny
            z = Z_H0 + t * SA + off * nz
            y_back = D - (z - Z_H0) * tan(LEAN_B)
            if z >= Z_H0 + 14.0 and y <= y_back - 22.0 and z <= H - 30.0:
                ts.append(t)
            t += 0.5
        if len(ts) < 30:
            continue
        t0, t1 = ts[0] + 3, ts[-1] - 3
        t0 = max(t0, t1 - 58.0)
        tm = (t0 + t1) / 2
        ym, zm = tm * CA + off * ny, Z_H0 + tm * SA + off * nz
        slot = bd.extrude(bd.Plane.YZ * (bd.Pos(ym, zm, 0) * bd.Rot(0, 0, ALPHA) * bd.SlotOverall(t1 - t0, 2.0)), 6.0)
        cuts.append(bd.Pos(x_wall - 3.0, 0, 0) * slot)
    return cuts


def face_y(z):
    """Mặt vát trước (nghiêng FB_TAPER, qua y = 0 ở z = Z_H0) tại độ cao z."""
    return (Z_H0 - z) * tan(FB_TAPER)


def on_face(x, z):
    """Điểm trên mặt vát trước; trục Z địa phương vuông góc mặt (ra ngoài, hơi xuống)."""
    return bd.Pos(x, face_y(z), z) * bd.Rot(90 + FB_TAPER, 0, 0)


def shell_and_gasket():
    env = body()
    ron = (band(env, RECESS + RON_T) - band(env, RECESS)).clean()
    groove = band(env, RECESS + RON_T + CHANNEL)
    cuts = [slope(S_MID) * bd.Pos(0, 0, -LCD_T) * bd.extrude(bd.Rectangle(*WIN), LCD_T + 2)]
    cuts += side_slits(1.0) + side_slits(W - 1.0)
    # mặt vát trước, dưới dải led: lưới chấm mic (chữ in lụa vẽ riêng; dải LED vàng là đèn trạng thái)
    for i in range(9):
        for j in range(2):
            cuts.append(on_face(128.0 + i * 3.2, 12.9 + j * 3.2) * bd.Cylinder(0.55, 4))
    shell = env.cut(groove, *cuts).clean()
    shell.label, shell.material, shell.color = "shell", PETG, WHITE
    ron.label, ron.color = "silicone light gasket", AMBER
    return shell, ron


def skirt():
    """Tấm đáy than thụt vào dưới thân: máy như nổi trên bàn, khe gió quanh đáy."""
    s = bd.Pos(CX, D / 2, 0) * bd.extrude(bd.RectangleRounded(W - 2 * (BI_X + SK_IN), D - 2 * (BI_Y + SK_IN), 14.0), Z_SK)
    s.label, s.material, s.color = "base plate", PETG, GRAPHITE
    return s


def glass():
    g = slope(S_MID) * bd.Pos(0, 0, -LCD_T) * bd.extrude(bd.Rectangle(*LCD), LCD_T)
    g.label, g.color = "display glass", GLASS
    return g


def logo():
    t = bd.extrude(bd.Text("iNIX Smart", font_size=7.0, font_path=FONT, align=(bd.Align.MIN, bd.Align.CENTER)), 0.2)
    t = on_face(36.0, 14.5) * t
    t.label, t.color = "logo (silkscreen)", INK
    return t



# =====================================================================================================================
# Giai đoạn 2: lòng vỏ, chia chi tiết in, khối giữ chỗ linh kiện (chủ nhà duyệt dáng bản 7, 2026-11-24)
# Sắp xếp theo ảnh lát cắt chủ nhà gửi: bo full song song sát sau màn, ăng-ten ESP32 ở mép trên bo (xa loa), nguồn hở trong
# đáy sau (vách mỏng chắn nhiệt sang cảm biến), loa nhỏ ở hông trái sau cụm khe, cảm biến khí ở đáy trước, cổng trong hốc lưng.
# =====================================================================================================================
WALL = 2.5

# màn ESP32-8048S070C: mạch vàng 181 × 108 × 1, kính đen 160 × 99 × 4 (tổng dày 5 mm); vách trước chỗ màn dày 4 mm bằng kính
DPCB, DPCB_T, LCD, LCD_T, DBACK, DHOLE = (181.0, 108.0), 1.0, (160.0, 99.0), 4.0, 6.0, 3.0
GLASS_D = 0.0                          # mặt kính đen bằng phẳng mặt ngoài vỏ (vỏ chỗ màn dày 4 mm = LCD_T)
PCB_F = GLASS_D + LCD_T                # 4,0: mặt trước mạch vàng tựa lên vách dày 4 mm
D_BACK = PCB_F + DPCB_T + DBACK        # 11,0: sau linh kiện mặt sau mạch màn
FPC_X, FPC_W = -DPCB[0] / 2 + 152.5, 29.0   # khe cáp cảm ứng FPC ở rãnh khuyết mép dưới phải (138..167 mm từ mép trái mạch)
AA, AA_OFF = (153.84, 85.63), (0.0, 2.5)    # vùng hiển thị trên kính 160 × 99 (viền dưới lớn hơn phía FPC)
WIN = (LCD[0] + 0.4, LCD[1] + 0.4)          # cửa xuyên mặt trước cho kính đen 160 × 99 (+0,2 mỗi bên)

# bo full song song sau màn, mặt linh kiện quay vào trong (tản nhiệt, cuộn cảm ra khoang giữa), mép ESP32 (y KiCad 50) lên đỉnh
CARRIER_D = (D_BACK + 1.0, D_BACK + 3.0)   # khung đỡ bo (sau mạch màn; 2 vít M2.5 × 12 xuyên khung + ống đệm + lỗ mạch màn vào trụ vỏ)
BOARD_T = D_BACK + 1.0 + 14.4 + 1.0    # 27,4: mặt sau bo full cách mặt ngoài (RF433 hàn lật cao 14,4 hướng về màn)
BOARD_DS = 7.0                         # tâm bo cao hơn tâm màn 7 dọc mặt
BOARD_BOSS = [(-71.0, BOARD_DS + 46.0), (71.0, BOARD_DS + 46.0), (-71.0, BOARD_DS - 46.0), (71.0, BOARD_DS - 46.0)]

# nguồn hở nằm ngang ở đáy sau, lún 4 mm vào hõm tấm đáy, đứng trên 4 trụ (vít nylon từ dưới); không bao kín (chủ nhà: chỉ cần
# 1 vách mỏng chắn nhiệt toả sang cụm cảm biến ở đáy trước). Giả định KN10 116 × 66 × 35, đầu AC bên trái (đo thật KN8, KN10 rồi sửa)
PSU = (59.5, 60.0, 6.0, 116.0, 66.0, 35.0)   # x0, y0, z0 (mặt dưới mạch), dài, rộng, cao; trái nguồn chừa chỗ C8 + công tắc
PSU_POCKET = 2.0                       # đáy hõm: tấm đáy còn dày 2 dưới nguồn
HEAT_WALL = (49.0, 1.6, 26.0)          # vách chắn nhiệt: y, dày, đỉnh z (dưới mép sâu nhất của bo full 2 mm)
# cổng mặt sau theo tính năng bo full (chủ nhà: ảnh mẫu chỉ để tham khảo):
# tên, tâm x, tâm z, khoét rộng, cao, sâu thân trong, mặt bích ngoài rộng, cao
# mọi cổng nằm trong hốc cổng lõm ở lưng đế, mặt đứng 90° (chủ nhà); không có vị trí cắm nào khác.
# Một hàng ngang, tâm cùng z 21,5 (chủ nhà: "rời ra, nằm thẳng hàng"): C8 | công tắc | cọc loa. Bỏ USB-C: thân sâu 20 không lọt cạnh nguồn.
PORTS = [("AC inlet C8 28.3x16 (snap 19x11.8)", 29.15, 21.5, 19.2, 12.2, 18.5, 28.3, 16.0, "bay"),   # 220 V vào (số đo chủ nhà gửi)
         ("power switch KCD1-101 15x21", 51.8, 21.5, 13.2, 20.2, 20.0, 15.0, 21.0, "bay"),   # công tắc rời 6 A 250 V, đứng
         ("speaker terminal 4P spring clip 64x18", 120.0, 21.5, 46.0, 13.0, 8.0, 64.0, 18.0, "bay")]  # loa ngoài L/R:
#                                                                                   tấm ngoài, 2 vít M3 cách 55 (chủ nhà gửi)
BAY = (14.0, W - 14.0, 6.0, 37.0)      # hốc cổng lưng đế: x0, x1, z0, z1
Y_BAY = 136.5                          # mặt đứng của hốc (lõm 11 mm ở chân, 17 mm ở đỉnh hốc); mặt trong cách nguồn 2 mm
R_BAY = 5.0
SPK_SCREWS = 27.5                      # nửa khoảng cách 2 lỗ vít cọc loa
VENT_Z, VENT_L, VENT_X = 88.0, 18.0, (34.0, 166.0)   # hàng khe tản nhiệt dọc trên lưng khối màn (khí nóng nguồn, ampli ra)
FUSE = (30.0, 84.0, 110.0, 14.5, 5.5)  # đế cầu chì 5 × 20 nằm dọc Y trong ngăn C8: x, y0, y1, z tâm, bán kính

# vỏ liền một khối (chủ nhà 2026-11-24: "vỏ làm liền khối, chỉ có đế là rời bắt vít vào"): tấm đáy bắt 4 vít M3 × 12 tự ren từ dưới
# vào 4 trụ ngắn trong lòng đế (trụ có gân ra vách hông)
# 4 góc (chủ nhà: vít ở 4 góc, không lơ lửng): trước trên đường chéo góc bo R14 tấm đáy (đủ chỗ lỗ loe), sau ngay trước vách hốc cổng
COLUMNS = [(19.0, 17.5), (W - 19.0, 17.5), (17.0, 129.0), (W - 17.0, 129.0)]
COL_R, COL_HOLE, COL_PILOT, PLATE_BOSS_H = 4.5, 1.7, 1.3, 9.0     # trụ cao 9 (dưới thân ổ C8)
PLUG = 2.0                             # gờ tấm đáy cắm vào miệng đáy vành đế

# cảm biến khí + mic: khoang trước đáy, dưới mép dưới bo full
# ngàm trên tấm đáy (chủ nhà: bo mạch dùng ngàm giữ): PMS7003 đặt thẳng trên gờ tấm đáy, 2 lẫy bật hai đầu ngắn + 2 vấu chặn sau;
# bo SCD41 / SGP41 kê 4 chân 5 mm (lẫy đủ dài để bật không gãy), 2 lẫy bật ôm mép trước / sau + 2 vách chặn hai bên
SENSOR_PAD = 5.0
PMS_AT = (24.0, 10.0, Z_SK + PLUG)     # góc PMS7003 48 × 37 × 12, đứng trên gờ tấm đáy
SCD41_AT, SGP41_AT = (78.0, 13.5, Z_SK + PLUG + SENSOR_PAD), (104.0, 13.5, Z_SK + PLUG + SENSOR_PAD)
SCD41_PCB, SGP41_PCB = (21.0, 18.0), (16.0, 13.0)

# cảm biến ánh sáng: BH1750 hàn trên bo quay vào trong (bo nằm sau màn) nên thêm module GY-302 rời (BH1750, ADDR nối VCC -> 0x5C,
# không trùng 0x23 trên bo), dây 4 sợi về J17 (2 +3V3, 3 GND, 4 SDA, 5 SCL). Chủ nhà chọn mặt trước dưới màn: cùng hàng logo / LED / mic.
LUX = (165.0, 14.5)                    # tâm cửa sổ Ø3,2 (x, z), bên phải lưới lỗ mic

# 3 mắt hồng ngoại (bo REV C không hàn D1, D2, U2 tại bo; nối dây ra): trong hốc cổng lưng, cùng hàng cổng (chủ nhà: "đưa ra phía
# sau chỗ cổng loa", như bản vỏ đầy đủ: 2 LED hai phía, mắt thu cạnh D1). D1 + mắt thu VS1838B (U2) giữa công tắc và cọc loa, D2 ở
# đầu phải hốc. Mỗi món nằm trong ngàm (ống hoặc khung chữ U) in liền vách hốc, nhìn ra qua lỗ Ø5,2.
IR_Z, IR_RX_X, IR_LED_X = 21.5, 79.0, (66.0, 170.0)
IR_LED_L = 8.6                         # LED 5 mm: chóp + thân trước gờ
VS1838 = (7.0, 6.0, 5.0)               # mắt thu: rộng, cao, sâu thân (giả định, đo lại)

# dải liên kết sau rãnh LED (chủ nhà: rãnh xuyên vách làm yếu, cần nối phần trên và đế): vách dày thêm phía trong, cao 6 quanh
# rãnh, sau kênh dải LED còn 2 mm liền suốt rãnh; lỗ Ø3 giữa mặt trước cho dây dải LED vào trong
BRIDGE_T, BRIDGE_H = RECESS + RON_T + CHANNEL + 0.3 + 2.0, 6.0
MIC = (141.0, 14.5)                    # mic INMP441 sau lưới lỗ (x, z)
GY302 = (18.5, 13.9)                   # mạch module, giả định (đo lại); cạnh dài nằm ngang, chip BH1750 ở giữa


def at_face(s, depth=0.0, x=0.0):
    """Hệ toạ độ mặt màn: cách chỗ vát gặp mặt màn s (dọc mặt), lùi vào trong depth, lệch x; local Y lên dốc, Z ra ngoài."""
    return bd.Pos(CX + x, s * CA + depth * SA, Z_H0 + s * SA - depth * CA) * bd.Rot(ALPHA, 0, 0)


def zspan(z0, z1):
    return bd.Pos(CX, D / 2, (z0 + z1) / 2) * bd.Box(W + 60, D + 60, z1 - z0)


def cavity(t=WALL):
    """Lòng vỏ: mặt cắt dọc và ngang lùi vào t (offset 2D), kéo xuyên đáy; bo cạnh hông bớt t để vách góc không mỏng đi."""
    fy = bd.offset(profile_yz(Z_SK - 15.0), amount=-t)
    fx = bd.offset(profile_xz(Z_SK - 15.0), amount=-t)
    c = bd.extrude(bd.Plane.YZ * fy, W) & bd.extrude(bd.Plane.XZ * fx, 500.0, both=True)
    side = [e for e in c.edges() if (e.bounding_box().min.X < t + BI_X + 1 or e.bounding_box().max.X > W - t - BI_X - 1)
            and e.bounding_box().min.Z > Z_SK - 14.0]
    try:
        return bd.fillet(side, R_EDGE - t)
    except Exception:
        return c


def wall_frame(y_at, z, lean):
    """Mặt sau tại độ cao z: lean so với phương thẳng đứng (12° vát đế, 30° lưng khối màn); local Z ra ngoài."""
    n = bd.Vector(0, math.cos(math.radians(lean)), math.sin(math.radians(lean)) * (1 if z > Z_H0 else -1))
    return bd.Location(bd.Plane(origin=(0, y_at, z), x_dir=(1, 0, 0), z_dir=n))


def rear_y(z):
    """Mặt sau ngoài tại độ cao z."""
    return D - (Z_H0 - z) * tan(FB_TAPER) if z <= Z_H0 else D - (z - Z_H0) * tan(LEAN_B)


def port_loc(xc, zc, where="back"):
    if where == "bay":
        return bd.Location(bd.Plane(origin=(xc, Y_BAY, zc), x_dir=(1, 0, 0), z_dir=(0, 1, 0)))
    return bd.Pos(xc, 0, 0) * wall_frame(rear_y(zc), zc, FB_TAPER if zc <= Z_H0 else LEAN_B)


def bay_box(grow=0.0):
    """Lòng hốc cổng (grow = 0) hoặc khối bao vách hốc (grow = WALL); mở ra phía sau, các cạnh dọc Y bo tròn."""
    x0, x1, z0, z1 = BAY
    b = bd.Pos((x0 + x1) / 2, (Y_BAY - grow + D + 20.0) / 2, (z0 + z1) / 2) * bd.Box(x1 - x0 + 2 * grow, D + 20.0 - Y_BAY + grow, z1 - z0 + 2 * grow)
    return bd.fillet(b.edges().filter_by(bd.Axis.Y), R_BAY + grow)


def port(xc, zc, w, h, depth, fw, fh, where="back"):
    """Khoét cổng (trên mặt sau, hoặc mặt đứng hốc cổng) và khối giữ chỗ (mặt bích ngoài + thân trong)."""
    loc = port_loc(xc, zc, where)
    cut = loc * bd.Pos(0, 0, -(WALL + 1.0)) * bd.extrude(bd.Rectangle(w, h), WALL + 3.0)
    part = loc * bd.Pos(0, 0, 1.25) * bd.Box(fw, fh, 2.5) + loc * bd.Pos(0, 0, -depth / 2) * bd.Box(w - 0.4, h - 0.4, depth)
    return cut, part


def port_row(key):
    return next(p for p in PORTS if key in p[0])


def spk_screw_locs():
    _, xc, zc, *_, where = port_row("speaker terminal")
    return [port_loc(xc + sx * SPK_SCREWS, zc, where) for sx in (-1, 1)]


def back_vents():
    """Hàng khe dọc trên lưng khối màn (dọc theo dốc lưng), như ảnh mặt sau chủ nhà gửi."""
    loc = wall_frame(rear_y(VENT_Z), VENT_Z, LEAN_B)
    n = int((VENT_X[1] - VENT_X[0]) / 6.0) + 1
    return [bd.Pos(VENT_X[0] + 6.0 * i, 0, 0) * loc * bd.Pos(0, 0, -(WALL + 1.0))
            * bd.extrude(bd.SlotOverall(VENT_L, 2.2, rotation=90), WALL + 3.0) for i in range(n)]


def slit_center():
    bb = bd.Compound(children=side_slits(1.0)).bounding_box()
    return (bb.min.Y + bb.max.Y) / 2, (bb.min.Z + bb.max.Z) / 2


SPK_RIM, SPK_CLR, SPK_WALL = fb.sb.SPK_RIM, fb.sb.SPK_CLR, fb.sb.SPK_WALL   # cùng loa Ø40 và cùng khe hở đã in thử ở vỏ cảm biến


def speaker_ring():
    """Vòng giữ loa áp mặt trong vách hông trái + 3 mấu bấm vành, như vỏ cảm biến (bản in 2026-11-19: hở 0,3 không mấu thì loa
    lỏng). Vách hông đứng, trục loa nằm ngang: không mấu thì loa rơi vào trong."""
    yc, zc = slit_center()
    rd, rh = SPK_RIM
    ax = bd.Pos(WALL, yc, zc) * bd.Rot(0, 90, 0)                       # cục bộ z = 0 ở mặt trong vách, +z vào trong máy
    ring = zcyl(rd / 2 + SPK_CLR + SPK_WALL, -0.2, rh + 1.0) - zcyl(rd / 2 + SPK_CLR, -1.0, rh + 2.0)
    out = [ax * ring]
    for a in (30.0, 150.0, 270.0):                                      # mấu đè lưng vành 0,45, cách vành 0,15, dày 0,8 (2 đường đùn)
        out.append(ax * bd.Rot(0, 0, a) * bd.Pos(rd / 2 + SPK_CLR - 0.1, 0, rh + 0.55) * bd.Box(1.0, 4.0, 0.8))
    return out


def lux_cuts():
    """Cửa sổ cảm biến ánh sáng + hõm 0,9 mm mặt trong vách cho chip BH1750 (mạch module áp phẳng vào vách)."""
    loc = on_face(*LUX)
    return [loc * bd.Cylinder(1.6, 8.0), loc * bd.Pos(0, 0, -(WALL + 0.1)) * bd.Box(5.0, 3.6, 1.0, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))]


def u_frame(loc, pw, ph, depth, t=1.0):
    """Ngàm chữ U (hở trên) áp mặt trong vách trước: mạch / linh kiện pw × ph thả từ trên xuống, sâu `depth` sau mặt trong vách."""
    mn = (bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)
    outer = bd.Pos(0, -t / 2, -(WALL + depth)) * bd.Box(pw + 2 * t, ph + t, depth + 0.3, align=mn)
    pocket = bd.Pos(0, 1.0, -(WALL + depth + 0.1)) * bd.Box(pw, ph + 2.0, depth + 0.5, align=mn)
    return loc * (outer - pocket)


def lux_frame():
    """Ngàm chữ U giữ module GY-302 áp mặt trong vách trước: thả từ trên xuống, chấm keo; chắn sáng dải led lọt vào."""
    return u_frame(on_face(*LUX), GY302[0] + 0.3, GY302[1] + 0.3, 2.6)


def ir_loc(x):
    """Hệ toạ độ trên mặt đứng hốc cổng tại x (cục bộ: Z ra ngoài, Y lên trên)."""
    return port_loc(x, IR_Z, "bay") * bd.Rot(0, 0, 180)


def ir_parts():
    """Ngàm 3 mắt hồng ngoại: ống Ø5,2 dài 8,6 cho 2 LED 5 mm (đẩy từ sau tới khi gờ LED chạm miệng ống), khung U cho VS1838B."""
    mn = (bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)
    out = []
    for x in IR_LED_X:
        out.append(ir_loc(x) * bd.Pos(0, 0, -(WALL + IR_LED_L)) * (bd.Cylinder(3.8, IR_LED_L + 0.3, align=mn)
                                                                         - bd.Cylinder(2.6, IR_LED_L + 1.0, align=mn)))
    out.append(u_frame(ir_loc(IR_RX_X), VS1838[0] + 0.3, VS1838[1] + 0.3, VS1838[2]))
    return out


def ir_windows():
    return [ir_loc(x) * bd.Cylinder(2.6, 8) for x in (*IR_LED_X, IR_RX_X)]


def display_blocks():
    """Khung đỡ màn sau viền vỏ (vỏ chỗ màn dày 4 mm bằng kính đen 160 × 99 × 4): vách trước dày tới mặt trước mạch màn quanh
    cửa kính, đủ ôm mép mạch 181 × 108 × 1; gờ chặn hai bên trái / phải; 2 gờ gài cố định mép trên mạch tại x = ±75 (tránh TF
    và các giắc nối); 4 khối góc nối ra vách hông; 2 khối dưới có lỗ mồi vít M2.5 (sâu 2,6 mm, còn 1,4 mm mặt trước)."""
    env = cavity(0.5)                                                   # thân lùi 0,5: không mặt nào trùng mặt ngoài vỏ
    blocks, pilots = [], []
    hx, hs = DPCB[0] / 2 + 1.5, DPCB[1] / 2 + 1.5                   # khung ra quá mép mạch 1,5
    wx, ws = WIN[0] / 2, WIN[1] / 2                                     # mép trong khung = cửa kính đen 160 × 99 (+0,2)
    dz, dt = (0.5 + PCB_F) / 2, PCB_F - 0.5
    blocks.append((at_face(S_MID, dz) * (bd.Box(2 * hx, 2 * hs, dt) - bd.Box(2 * wx, 2 * ws, dt + 2))) & env)
    for sx in (-1, 1):                                                  # gờ chặn mép trái / phải mạch (sau khung)
        blocks.append(at_face(S_MID, PCB_F + (DPCB_T + 0.6) / 2 - 0.05, sx * (DPCB[0] / 2 + 0.8)) * bd.Box(1.2, DPCB[1] - 24.0, DPCB_T + 0.7))
    sp, dpb = S_MID + DPCB[1] / 2, PCB_F + DPCB_T                       # mép trên mạch màn, mặt sau mạch màn (5,0)
    for sx in (-1, 1):                                                  # 2 gờ gài cố định mép trên mạch màn tại ±75 (tránh TF/giắc)
        blocks.append(_poly_sd([(sp + 0.3, 3.5), (sp + 2.0, 3.5), (sp + 2.0, dpb + 1.8),
                                (sp - 1.2, dpb + 1.8), (sp - 1.2, dpb + 0.25), (sp + 0.3, dpb + 0.25)], sx * 75.0, 8.0) & env)
    # khe cho cáp cảm ứng FPC của LCD vòng qua mép dưới mạch (138..167 mm từ mép trái mạch, chừa 2,2 mm vách ngoài)
    pilots.append(at_face(S_MID - (ws + hs) / 2, (2.2 + PCB_F) / 2 + 0.05, FPC_X) * bd.Box(FPC_W, hs - ws + 0.4, PCB_F - 2.2 + 0.1))
    mn = (bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)
    for sx in (-1, 1):
        for sy in (-1, 1):
            x, ds = sx * (DPCB[0] / 2 - DHOLE), sy * (DPCB[1] / 2 - DHOLE)
            x_in, x_out = sx * (hx - 1.5), sx * (W / 2 + 1.0)
            blocks.append((at_face(S_MID + ds, (0.5 + PCB_F) / 2, (x_in + x_out) / 2) * bd.Box(abs(x_out - x_in), 8.0, PCB_F - 0.5)) & env)
            if sy < 0:
                pilots.append(at_face(S_MID + ds, PCB_F, x) * bd.Cylinder(1.05, 2.6, align=mn))
    return blocks, pilots


def _poly_sd(pts, x, w):
    """Đa giác trong mặt phẳng (s dọc mặt màn, d sâu vào trong), kéo dày w quanh x."""
    face = bd.Polygon(*[(sv, -dv) for sv, dv in pts], align=None)
    return at_face(0.0, 0.0, x) * bd.extrude(bd.Plane.YZ * face, amount=w / 2, both=True)


HOOK_X, HOOK_W = 50.0, 8.0             # 2 móc bật mép trên khung đỡ, cách tâm ±50 (tránh gờ màn ±75 và kẹp bo ±71)


def display_hooks():
    """Móc bật trên vỏ, treo từ trần xuống giữ thanh trên khung đỡ: vai chặn + lẫy bật (khung đỡ ấn thẳng vào). Thân móc 1,5 × 8."""
    sc, dcf, dcb = S_MID + 56.0, CARRIER_D[0], CARRIER_D[1]   # mép trên khung đỡ, mặt trước, mặt sau
    a0, a1, top = sc + 0.3, sc + 1.8, dcb + 1.8
    shapes = [[(a0, 3.0), (a1, 3.0), (a1, top), (a0, top)],                                            # thân 1,5 mm
              [(a0, dcf - 1.4), (a0, dcf - 0.1), (sc - 1.0, dcf - 0.1)],                                 # vai chặn khung
              [(sc - 1.0, dcb + 0.1), (a0, dcb + 0.1), (a0, top), (sc - 1.0, dcb + 0.5)]]               # lẫy khung
    out = []
    for sx in (-1, 1):
        h = None
        for pts in shapes:
            piece = _poly_sd(pts, sx * HOOK_X, HOOK_W)
            h = piece if h is None else h.fuse(piece)
        out.append(h)
    return out


def board_loc():
    """Bo full (toạ độ KiCad P: x, -y, mặt sau z = 0) -> song song sau màn, mặt linh kiện vào trong, mép ESP32 lên đỉnh."""
    pc = at_face(S_MID + BOARD_DS, BOARD_T).position
    u = bd.Vector(0, CA, SA)
    origin = pc + bd.Vector(125.0, 0, 0) + u * 100.0
    return bd.Location(bd.Plane(origin=origin, x_dir=(-1, 0, 0), z_dir=(0, SA, -CA)))


def _rib(x, y, z0, z1, cav):
    """Gân 2 mm nối trụ ra vách hông gần nhất, nằm trong lòng vỏ."""
    x0, x1 = (0.0, x) if x < CX else (x, W)
    return (bd.Pos((x0 + x1) / 2, y, (z0 + z1) / 2) * bd.Box(x1 - x0, 2.0, z1 - z0)) & cav


def _rib_y(x, y, z0, z1, cav):
    """Gân 2 mm nối trụ góc ra vách trước, hoặc ra vách hốc cổng phía sau (không lấn vào lòng hốc)."""
    y0, y1 = (0.0, y) if y < D / 2 else (y, Y_BAY - WALL + 0.5)
    return (bd.Pos(x, (y0 + y1) / 2, (z0 + z1) / 2) * bd.Box(2.0, y1 - y0, z1 - z0)) & cav


def safe_cut(shape, tools, what):
    """Khoét an toàn: OCC đôi khi trả khối hỏng khi khoét nhiều dụng cụ một lần (cùng code, lúc đúng lúc sai). Kiểm khối hợp lệ và
    thể tích không tăng; nếu sai thì khoét từng dụng cụ một, kiểm sau mỗi lần."""
    ok = lambda new, old: new.is_valid and len(new.solids()) == 1 and new.volume <= old.volume + 1e-6
    out = shape.cut(*tools)
    if ok(out, shape):
        return out
    for t in tools:
        nxt = shape.cut(t)
        if not ok(nxt, shape):
            nxt = shape.fix().cut(t)
        assert ok(nxt, shape), f"vỏ hỏng khi khoét {what}"
        shape = nxt
    return shape


@memo                                   # vỏ dùng chung cho cụm lắp ráp, mặt cắt và bản in: dựng một lần
def shell():
    """Vỏ liền một khối: khoét lòng, cửa màn, khe, cổng, rãnh led; cộng khối đỡ + móc bật màn, dải liên kết sau rãnh LED, vòng giữ
    loa, ngàm mic / cảm biến sáng / 3 mắt hồng ngoại, 4 trụ vít tấm đáy."""
    env = body()
    cav = cavity()
    groove = band(env, RECESS + RON_T + CHANNEL)
    cuts = [cav, groove, at_face(S_MID, PCB_F + 0.2) * bd.extrude(bd.Rectangle(*WIN), PCB_F + 1.2)]
    cuts += side_slits(1.0) + side_slits(W - 1.0)
    cuts += lux_cuts()
    for i in range(9):
        for j in range(2):
            cuts.append(on_face(128.0 + i * 3.2, 12.9 + j * 3.2) * bd.Cylinder(0.55, 8))
    sh = env.cut(*cuts)
    # hốc cổng: thêm khối bao vách hốc (trong thân) rồi khoét lòng hốc, sau đó khoét cổng trên mặt đứng
    sh = (sh + (bay_box(WALL) & env)).cut(bay_box())
    ports = [port(xc, zc, w, h, dep, fw, fh, wh)[0] for _, xc, zc, w, h, dep, fw, fh, wh in PORTS]
    ports += [loc * bd.Cylinder(1.7, 2 * WALL + 4.0) for loc in spk_screw_locs()]   # lỗ vít M3 cọc loa (ê-cu phía trong)
    holes = ports + ir_windows() + back_vents()                         # khoét sau cùng (sau khi gộp khối thêm): ổn định hơn
    mn = (bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)
    # khối đỡ mạch màn liền vách (2 dưới bắt vít M2.5 × 14 xuyên khung đỡ + ống đệm + mạch màn), 2 móc bật mép trên
    blocks, pilots = display_blocks()
    adds = blocks + display_hooks()
    adds.append(band(env, BRIDGE_T, BRIDGE_H, extra=4.0) - band(env, 0.5, BRIDGE_H + 1.0, extra=5.0))   # lùi 0,5 khỏi mặt ngoài                                     # dải liên kết sau rãnh LED
    adds += speaker_ring()                                              # vòng giữ loa Ø40 sau cụm khe hông trái
    # trụ nhận vít tấm đáy (đứng trên gờ tấm đáy), gân ra vách hông
    z0 = Z_SK + PLUG
    for x, y in COLUMNS:
        adds.append(bd.Pos(x, y, z0) * (bd.Cylinder(COL_R, PLATE_BOSS_H, align=mn) - bd.Cylinder(COL_PILOT, PLATE_BOSS_H, align=mn)))
        for rib in (_rib, _rib_y):                                      # gân ra cả hai vách của góc
            adds.append(rib(x, y, z0, z0 + PLATE_BOSS_H, cav) - bd.Pos(x, y, z0) * bd.Cylinder(COL_PILOT, PLATE_BOSS_H, align=mn))
    adds += [lux_frame(), u_frame(on_face(*MIC), 14.3, 14.3, 4.0)] + ir_parts()
    wire = on_face(CX, (Z_LED0 + Z_LED1) / 2) * bd.Pos(0, 0, -5.0) * bd.Cylinder(1.5, 6.0, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MAX))
    post = [groove_clear(env), wire, *pilots]                           # gân không cắt qua chỗ ron
    s = sh.fuse(*adds)
    if len(s.solids()) != 1:            # gộp nhiều khối một lần đôi khi hỏng (OCC): gộp lần lượt từng khối
        s = sh
        for a in adds:
            s = s.fuse(a)
    assert len(s.solids()) == 1 and s.is_valid and s.volume > sh.volume, f"vỏ dựng hỏng khi gộp: {len(s.solids())} khối"
    s = safe_cut(s, post + holes, "rãnh / lỗ mồi / cổng / hồng ngoại / khe lưng").clean()
    s.label, s.material, s.color = "shell", PETG, WHITE
    return s


def groove_clear(env):
    """Vùng rãnh ron + 0,3 mm: không chi tiết nào khác được lấn vào."""
    return band(env, RECESS + RON_T + CHANNEL + 0.3, Z_LED1 - Z_LED0 + 0.6)


def carrier():
    """Khung đỡ bo full (in rời). Mép dưới bắt chung 2 vít M2.5 × 12 của màn (xuyên khung + ống đệm + mạch màn vào khối đỡ vỏ), thanh
    trên gài 2 móc bật của vỏ. Bo full gài ngàm, không vít: tựa 4 trụ, đưa mép trên bo vào 2 gờ trên trước rồi ấn mép dưới qua 2
    lẫy bật (chủ nhà: bo mạch dùng ngàm giữ)."""
    mn = (bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)
    sr = BOARD_DS / 2 + 2.0
    plate = bd.Rectangle(DPCB[0], 112.0) - bd.Pos(0, BOARD_DS) * bd.Rectangle(160.0, 80.0)
    f = at_face(S_MID + sr, CARRIER_D[1]) * bd.extrude(bd.Pos(0, -sr) * plate, CARRIER_D[1] - CARRIER_D[0])
    for sx in (-1, 1):                                                      # 2 lỗ vít dưới (chung vít màn)
        f -= at_face(S_MID - (DPCB[1] / 2 - DHOLE), CARRIER_D[1] + 1, sx * (DPCB[0] / 2 - DHOLE)) * bd.Cylinder(1.4, 5, align=mn)
    for x, ds in BOARD_BOSS:                                                # 4 trụ tựa bo (không lỗ vít)
        f += at_face(S_MID + ds, BOARD_T, x) * bd.Cylinder(3.0, BOARD_T - CARRIER_D[1] + 0.5, align=mn)
    s_top, s_bot = S_MID + BOARD_DS + 50.0, S_MID + BOARD_DS - 50.0        # mép trên / dưới bo full
    d_bf, d_bb = BOARD_T, BOARD_T + PCB_T                                   # mặt trước / sau bo full
    dcf, dcb = CARRIER_D
    for x in (BOARD_BOSS[0][0], BOARD_BOSS[1][0]):
        # gờ trên: tai nối thanh trên khung, cột sau mép trên bo, gờ ôm mặt sau bo 1,5
        f += _poly_sd([(s_top - 2.0, dcf), (s_top + 2.3, dcf), (s_top + 2.3, d_bb + 1.6), (s_top - 1.5, d_bb + 1.6),
                       (s_top - 1.5, d_bb + 0.3), (s_top + 0.3, d_bb + 0.3), (s_top + 0.3, dcb), (s_top - 2.0, dcb)], x, 8.0)
        # lẫy bật dưới: thanh 1,5 dài ~17 mọc từ khung, lẫy 1 ôm mặt sau bo, mặt vát phía sau để bo ấn vào tự mở
        f += _poly_sd([(s_bot - 1.6, dcf), (s_bot - 0.1, dcf), (s_bot - 0.1, d_bb + 1.9), (s_bot - 1.6, d_bb + 1.9)], x, 6.0)
        f += _poly_sd([(s_bot - 0.1, d_bb + 0.1), (s_bot + 0.9, d_bb + 0.1), (s_bot + 0.9, d_bb + 0.5), (s_bot - 0.1, d_bb + 1.5)], x, 6.0)
    f = f & cavity(WALL + 0.3)                                             # thanh dưới khung không chạm cung bo dưới màn
    f.label, f.material, f.color = "board carrier", PETG, GRAPHITE
    return f


def snap_latch(edge, inward, along, width, z_top, axis):
    """Lẫy bật đứng trên gờ tấm đáy giữ mép linh kiện: thanh 1,5 từ gờ lên quá mặt trên linh kiện, lẫy 0,8 ôm mặt trên, mặt vát
    phía trên (ấn linh kiện xuống là lẫy tự mở). axis 'x': mép linh kiện nằm ở x = edge; 'y': ở y = edge. inward ±1: phía linh kiện."""
    zb, a = Z_SK + PLUG, edge - inward * 0.2
    arm = [(a, zb), (a - inward * 1.5, zb), (a - inward * 1.5, z_top + 1.5), (a, z_top + 1.5)]
    barb = [(a, z_top + 0.1), (edge + inward * 0.8, z_top + 0.1), (edge + inward * 0.8, z_top + 0.5), (a, z_top + 1.5)]
    plane, pos = (bd.Plane.YZ, bd.Pos(along, 0, 0)) if axis == "y" else (bd.Plane.XZ, bd.Pos(0, along, 0))
    shapes = [pos * bd.extrude(plane * bd.Polygon(*pts, align=None), amount=width / 2, both=True) for pts in (arm, barb)]
    return shapes[0].fuse(shapes[1])


def sensor_mounts():
    """Ngàm cảm biến khí trên tấm đáy (in liền tấm đáy, mọi chi tiết mọc lên: in phẳng không cần đỡ)."""
    zb = Z_SK + PLUG
    out = []
    px, py, pz = PMS_AT
    for edge, inward in ((px, 1), (px + 48.0, -1)):                          # PMS7003: lẫy hai đầu ngắn (không che cửa gió trước)
        out.append(snap_latch(edge, inward, py + 18.5, 8.0, pz + 12.0, "x"))
    for x in (px + 3.0, px + 39.0):                                          # vấu chặn sau (tránh ổ cắm 10 chân giữa cạnh sau)
        out.append(bd.Pos(x + 3.0, py + 37.2 + 0.5, zb) * bd.Box(6.0, 1.0, 6.0, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)))
    for (bx, by, bz), (w, h) in ((SCD41_AT, SCD41_PCB), (SGP41_AT, SGP41_PCB)):
        for cx in (bx + 1.5, bx + w - 1.5):                                  # 4 chân kê
            for cy in (by + 1.5, by + h - 1.5):
                out.append(bd.Pos(cx, cy, zb) * bd.Box(3.0, 3.0, bz - zb, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)))
        for edge, inward in ((by, 1), (by + h, -1)):                         # lẫy ôm mép trước / sau
            out.append(snap_latch(edge, inward, bx + w / 2, 6.0, bz + PCB_T, "y"))
        for edge, inward in ((bx, 1), (bx + w, -1)):                         # vách chặn hai bên
            out.append(bd.Pos(edge - inward * 0.8, by + h / 2, zb) * bd.Box(1.2, 8.0, bz - zb + PCB_T + 0.5, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)))
    return out


def bottom_plate(cav_clr):
    """Tấm đáy than: thụt vào dưới vành đế, gờ cắm vào miệng đáy, lỗ vít ghép (loe đầu), trụ nguồn, khe gió, hõm chân cao su,
    hõm + 4 trụ cho nguồn, vách mỏng chắn nhiệt nguồn -> cảm biến (chủ nhà: không cần bao kín nguồn)."""
    plate = bd.Pos(CX, D / 2, 0) * bd.extrude(bd.RectangleRounded(W - 2 * (BI_X + SK_IN), D - 2 * (BI_Y + SK_IN), 14.0), Z_SK)
    plug = ((bd.Pos(CX, D / 2, Z_SK) * bd.Box(W, D, PLUG, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))) & cav_clr) - bay_box(WALL + 0.3)
    p = plate + plug
    x0, y0, z0, lx, ly, lz = PSU
    hy, ht, hz = HEAT_WALL
    wall = bd.Pos(CX, hy + ht / 2, (Z_SK + hz) / 2) * bd.Box(W, ht, hz - Z_SK)
    p = p + ((wall & cav_clr) - band(body(), BRIDGE_T + 0.3, BRIDGE_H + 0.6, extra=4.3))    # vách mỏng chắn nhiệt nguồn -> cảm biến
    p -= bd.Pos(x0 + lx / 2, y0 + ly / 2, PSU_POCKET + 5.0) * bd.Box(lx + 1.0, ly + 1.0, 10.0)   # hõm cho nguồn lún 4 mm
    for hx, hy2 in ((x0 + 4, y0 + 4), (x0 + lx - 4, y0 + 4), (x0 + 4, y0 + ly - 4), (x0 + lx - 4, y0 + ly - 4)):
        p += bd.Pos(hx, hy2, PSU_POCKET) * bd.Cylinder(3.5, z0 - PSU_POCKET, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))
        p -= bd.Pos(hx, hy2, 0) * bd.Cylinder(1.7, 20)
        p -= bd.Pos(hx, hy2, 0) * bd.Cylinder(3.2, 1.2)                     # loe đầu vít nylon từ dưới
    for x, y in COLUMNS:
        p -= bd.Pos(x, y, 0) * bd.Cylinder(1.7, 20)
        p -= bd.Pos(x, y, 0) * bd.Cylinder(3.2, 2.5)
    vents = [bd.Pos(x, y, Z_SK / 2) * bd.SlotOverall(24.0, 2.2, rotation=90) for x in range(64, 160, 8) for y in (99.0,)]
    vents += [bd.Pos(x, 28.5, Z_SK / 2) * bd.SlotOverall(20.0, 2.0, rotation=90) for x in range(38, 68, 6)]
    for v in vents:
        p -= bd.extrude(v, Z_SK + 4, both=True)
    for fx, fy in ((29.0, 28.0), (W - 29.0, 28.0), (30.0, D - 28.0), (W - 30.0, D - 28.0)):   # tránh lỗ vít góc và khe gió trước
        p -= bd.Pos(fx, fy, 0) * bd.Cylinder(6.5, 2.0)                        # hõm chân cao su Ø12
    p = p.fuse(*sensor_mounts()).clean()
    p.label, p.material, p.color = "bottom plate + heat wall + sensor snaps", PETG, GRAPHITE
    return p


# ---- linh kiện mô phỏng (không in): đủ hình để nhận ra từng món. Số đo chủ nhà gửi: C8, KCD1-101, cọc loa; còn lại giả định.
# Mỗi linh kiện là vài khối rời nhau (không chồng thể tích), mỗi khối một màu; toạ độ cục bộ z = 0 ở mặt lắp, +z ra ngoài.
BLACK, DARK, METAL, BRASS, RED = "#1b1b1b", "#3a3a3a", "#c9ccd1", "#c9a23a", "#c62828"
GREEN_PCB, ALU, TAPE, BLUE = "#2f6f3e", "#b8bec6", "#e8c33a", "#2f5fa8"
MIN_Z = (bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)


def zbox(x, y, z0, z1, cx=0.0, cy=0.0):
    return bd.Pos(cx, cy, z0) * bd.Box(x, y, z1 - z0, align=MIN_Z)


def zcyl(r, z0, z1, cx=0.0, cy=0.0):
    return bd.Pos(cx, cy, z0) * bd.Cylinder(r, z1 - z0, align=MIN_Z)


def c8_inlet():
    """Ổ C8 (số 8) gắn bấm: mặt bích 28,3 × 16 × 2,7, lỗ số 8 có 2 chân; thân 19 × 11,8 sâu 13,3 + 2 vấu hàn (18,5 sau mặt bích)."""
    eight = bd.Pos(-3.3, 0) * bd.Circle(3.9) + bd.Pos(3.3, 0) * bd.Circle(3.9)
    housing = (bd.extrude(bd.RectangleRounded(28.3, 16.0, 2.0), 2.7) + zbox(18.8, 11.8, -13.3, 0.0)) \
        - bd.Pos(0, 0, -7.3) * bd.extrude(eight, 10.1)
    pins = zcyl(1.15, -7.3, 0.7, -3.3) + zcyl(1.15, -7.3, 0.7, 3.3)
    lugs = zbox(0.6, 4.8, -18.5, -13.3, -3.3) + zbox(0.6, 4.8, -18.5, -13.3, 3.3)
    return [("housing", housing, BLACK), ("pins", pins, METAL), ("solder lugs", lugs, METAL)]


def rocker_switch():
    """Công tắc bập bênh KCD1-101 đứng: viền 15 × 21, phím đỏ in I (trên) / O (dưới), thân 12,8 × 19,8 sâu 14 + 2 vấu (20)."""
    tilt = bd.Pos(0, 0, 2.6) * bd.Rot(-8, 0, 0)                     # cục bộ -y là phía trên: đầu "I" nhô ra
    key = tilt * zbox(11.6, 17.6, -1.2, 1.2)
    marks = tilt * (zbox(1.0, 4.0, 1.2, 1.5, cy=-4.5) + (zcyl(1.7, 1.2, 1.5, cy=4.5) - zcyl(1.0, 1.2, 1.5, cy=4.5)))
    bezel = (bd.extrude(bd.RectangleRounded(15.0, 21.0, 1.2), 2.4) - zbox(12.4, 18.4, 0.8, 2.5)) - key
    lugs = zbox(4.8, 0.8, -20.0, -14.0, cy=-4.5) + zbox(4.8, 0.8, -20.0, -14.0, cy=4.5)
    return [("bezel", bezel, BLACK), ("red rocker", key, RED), ("I/O marks", marks, "#f2f2f2"),
            ("body", zbox(12.8, 19.8, -14.0, 0.0), BLACK), ("solder lugs", lugs, METAL)]


def spk_terminal():
    """Cọc loa 4P kẹp lò xo: tấm 64 × 18, 2 vít M3 cách 55 + ê-cu sau vách, 4 kẹp (đỏ +, đen −; L trái, R phải) có lỗ luồn dây."""
    xs = (-16.5, -5.5, 5.5, 16.5)
    plate = bd.extrude(bd.RectangleRounded(64.0, 18.0, 2.0), 1.5).cut(*[zcyl(1.75, -1.0, 3.0, sx * SPK_SCREWS) for sx in (-1, 1)])
    housing = zbox(43.0, 14.0, 1.5, 6.5).cut(*[zcyl(1.5, 2.0, 6.6, x, 3.2) for x in xs])
    btn = [zbox(7.6, 5.4, 6.5, 9.0, x, -3.0) for x in xs]
    screws, nuts = [], []
    for sx in (-1, 1):
        x = sx * SPK_SCREWS
        screws.append((zcyl(2.75, 1.5, 3.3, x) - zbox(0.6, 5.6, 2.8, 3.4, x)) + zcyl(1.4, -(WALL + 2.4), 1.5, x))
        nuts.append(bd.Pos(x, 0, -(WALL + 2.4)) * bd.extrude(bd.RegularPolygon(3.2, 6) - bd.Circle(1.5), 2.4))
    tabs = [zbox(0.5, 4.0, -8.0, -5.5, x) for x in xs]
    return [("plate", plate, BLACK), ("clip housing", housing, DARK), ("red buttons (+)", btn[0] + btn[2], RED),
            ("black buttons (-)", btn[1] + btn[3], BLACK), ("M3 screws", screws[0] + screws[1], METAL),
            ("M3 nuts", nuts[0] + nuts[1], METAL), ("body", zbox(45.6, 12.6, -5.5, 0.0), DARK),
            ("solder tabs", bd.Compound(children=tabs), METAL)]


PORT_MODELS = {"C8": c8_inlet, "KCD1": rocker_switch, "speaker terminal": spk_terminal}


def psu_model():
    """Nguồn hở (giả định KN10 116 × 66 × 35, đầu AC bên trái): mạch xanh, cầu đấu vào L N ⏚ và ra V+ V−, tụ lọc lớn, cuộn lọc
    xuyến, biến áp xung băng vàng, 2 tản nhiệt nhôm, tụ ra, chiết áp chỉnh áp."""
    x0, y0, z0, lx, ly, lz = PSU
    o = bd.Pos(x0, y0, z0)
    t = 1.6
    pcb = bd.Pos(lx / 2, ly / 2, 0) * bd.extrude(bd.Rectangle(lx, ly), t)
    pcb = pcb.cut(*[zcyl(1.7, -1, 3, hx, hy) for hx in (4.0, lx - 4.0) for hy in (4.0, ly - 4.0)])
    tb_in, tb_out = zbox(10.0, 24.0, t, t + 11.0, 6.0, 24.0), zbox(10.0, 30.0, t, t + 11.0, lx - 7.0, ly - 22.0)
    screws = [zcyl(1.6, t + 11.0, t + 11.6, 6.0, 24.0 + 8.0 * k) for k in (-1, 0, 1)]
    screws += [zcyl(1.6, t + 11.0, t + 11.6, lx - 7.0, ly - 22.0 + 7.5 * k) for k in (-1.5, -0.5, 0.5, 1.5)]
    cap_in = zcyl(9.0, t, t + 29.4, 24.0, 46.0)
    cap_tops = [zcyl(8.6, t + 29.4, t + 30.0, 24.0, 46.0)]
    cap_out = zcyl(5.0, t, t + 19.4, 95.0, 14.0) + zcyl(5.0, t, t + 19.4, 95.0, 30.0)
    cap_tops += [zcyl(4.6, t + 19.4, t + 20.0, 95.0, y) for y in (14.0, 30.0)]
    choke = bd.Pos(22.0, 18.0, t + 8.6) * bd.Rot(0, 90, 0) * bd.Torus(6.0, 2.6)
    core = zbox(10.0, 30.0, t, t + 26.0, 62.0, 33.0)
    tape = zbox(26.0, 22.0, t, t + 20.0, 62.0, 33.0) - core
    hs = [zbox(2.5, 54.0, t, t + 26.0, 42.0, 33.0) + zbox(8.0, 54.0, t + 24.0, t + 26.0, 38.0, 33.0),
          zbox(2.5, 54.0, t, t + 24.0, 84.0, 33.0) + zbox(8.0, 54.0, t + 22.0, t + 24.0, 88.0, 33.0)]
    pot = zbox(6.5, 6.5, t, t + 5.0, 96.0, 56.0)
    parts = [("PCB", pcb, GREEN_PCB), ("terminal blocks AC in / DC out", tb_in + tb_out, BLUE),
             ("terminal screws", bd.Compound(children=screws), METAL), ("bulk + output capacitors", cap_in + cap_out, BLACK),
             ("capacitor tops", bd.Compound(children=cap_tops), METAL), ("common-mode choke", choke, "#5a4632"),
             ("transformer core", core, DARK), ("transformer tape", tape, TAPE), ("heatsinks", hs[0] + hs[1], ALU),
             ("voltage trim pot", pot, BLUE)]
    return [(n, o * s, c) for n, s, c in parts]


def speaker_model():
    """Loa Ø40 sau cụm khe hông trái: vành, màng nón lõm ra ngoài, nắp chống bụi, nam châm."""
    yc, zc = slit_center()
    ax = bd.Pos(WALL, yc, zc) * bd.Rot(0, 90, 0)                       # cục bộ +z = +x (vào trong máy)
    rim = zcyl(SPK_RIM[0] / 2, 0.0, SPK_RIM[1]) - zcyl(17.0, -0.1, SPK_RIM[1] + 0.1)
    cone = bd.Cone(17.0, 7.0, 6.0, align=MIN_Z) - bd.Pos(0, 0, -0.01) * bd.Cone(16.0, 6.0, 5.2, align=MIN_Z)
    cap = (bd.Pos(0, 0, 9.5) * bd.Sphere(8.0)) & zcyl(5.8, 1.0, 5.15)
    back = zcyl(12.5, 6.0, 7.0) + zcyl(11.0, 7.0, 13.0)
    return [("speaker 40: rim", ax * rim, BLACK), ("speaker 40: cone", ax * cone, "#4a4a4a"),
            ("speaker 40: dust cap", ax * cap, BLACK), ("speaker 40: magnet", ax * back, METAL)]


def pms_model():
    """PMS7003 48 × 37 × 12, vỏ kim loại; cửa gió vẽ ở cạnh 48 × 12 quay ra trước (giả định: Plantower có bản đổi hướng cửa gió)."""
    px, py, pz = PMS_AT
    o = bd.Pos(px, py, pz)
    vent_out, vent_in = zbox(18.0, 2.0, 3.0, 10.0, 15.0, 0.0), zbox(8.0, 2.0, 4.5, 7.5, 38.0, 0.0)
    can = zbox(48.0, 37.0, 0.0, 12.0, 24.0, 18.5) - vent_out - vent_in
    grille = [zbox(1.0, 0.4, 3.0, 10.0, 15.0 + dx, 0.8) for dx in (-7.5, -4.5, -1.5, 1.5, 4.5, 7.5)] + [zbox(8.0, 0.4, 4.5, 7.5, 38.0, 0.8)]
    plug = zbox(10.0, 4.0, 3.0, 8.0, 24.0, 37.0 - 2.0)
    can -= plug
    return [("PMS7003: can", o * can, METAL), ("PMS7003: air grille (in, fan out)", o * bd.Compound(children=grille), BLACK),
            ("PMS7003: 10-pin socket", o * plug, "#efefef")]


def sensor_boards():
    sx, sy, sz = SCD41_AT
    gx, gy, gz = SGP41_AT
    return [("SCD41 board: PCB", bd.Pos(sx + 10.5, sy + 9, sz) * zbox(21, 18, 0, 1.6), GREEN_PCB),
            ("SCD41 board: CO2 sensor", bd.Pos(sx + 10.5, sy + 9, sz) * zbox(10.1, 10.1, 1.6, 8.0, 2.0), "#55595e"),
            ("SCD41 board: connector", bd.Pos(sx + 10.5, sy + 9, sz) * zbox(4.5, 10.0, 1.6, 6.0, -7.5), "#efefef"),
            ("SGP41 board: PCB", bd.Pos(gx + 8, gy + 6.5, gz) * zbox(16, 13, 0, 1.6), GREEN_PCB),
            ("SGP41 board: VOC/NOx sensor", bd.Pos(gx + 8, gy + 6.5, gz) * zbox(2.44, 2.44, 1.6, 2.45, 2.5), "#55595e"),
            ("SGP41 board: connector", bd.Pos(gx + 8, gy + 6.5, gz) * zbox(3.5, 9.0, 1.6, 5.0, -5.5), "#efefef")]


def board_extras(loc):
    """Linh kiện mặt sau bo full (hàn lật, theo full_box) + tản nhiệt TPA3251 có cánh, vẽ theo hình thật."""
    pz = PCB_T + 3.3
    fins = [fb.box(142.0, 75.5, 155.0, 97.5, pz, pz + 2.5)] + [fb.box(142.0 + 2.36 * k, 75.5, 143.2 + 2.36 * k, 97.5, pz + 2.5, pz + 11.0)
                                                              for k in range(6)]
    out = [("TPA3251 heatsink 22x13x11 (fins)", fins[0].fuse(*fins[1:]), ALU)]
    for name, cx, cy in (("C12", 150.0, 67.0), ("C13", 150.0, 105.0)):
        out += [(f"{name} capacitor", fb.cyl(cx, cy, 6.3, -12.4, 0.0), BLACK), (f"{name} capacitor top", fb.cyl(cx, cy, 6.0, -12.9, -12.4), METAL)]
    out += [("RV1 100k trim pot (3296)", fb.box(75.7, 138.6, 85.2, 143.4, -10.0, 0.0), BLUE),
            ("RV1 adjust screw", fb.cyl(77.6, 141.0, 1.1, -11.0, -10.0), BRASS)]
    out += [("SRX882S RF433 RX: PCB", fb.box(52.0, 120.8, 88.0, 122.0, -14.4, 0.0), GREEN_PCB),
            ("SRX882S RF433 RX: chip + crystal", fb.box(60.0, 118.5, 68.0, 120.8, -10.0, -4.0) + fb.box(72.0, 119.0, 80.0, 120.8, -9.0, -5.0), DARK),
            ("STX882 RF433 TX: PCB", fb.box(88.5, 123.3, 101.5, 124.5, -14.4, 0.0), GREEN_PCB),
            ("STX882 RF433 TX: chip", fb.box(91.0, 120.0, 97.0, 123.3, -10.0, -5.0), DARK)]
    return [(n, loc * s, c) for n, s, c in out]


def placeholders():
    """Linh kiện mô phỏng (không in)."""
    out = []
    def add(name, shape, color):
        shape.label, shape.color = name, color
        out.append(shape)
    aa = at_face(S_MID + AA_OFF[1], GLASS_D + 0.05, AA_OFF[0]) * bd.Box(*AA, 0.1)
    add("display glass (black border)", at_face(S_MID, GLASS_D + LCD_T / 2) * bd.Box(LCD[0], LCD[1], LCD_T) - aa, "#111111")
    add("display active area 153.84x85.63", aa, "#4b4f55")
    add("display PCB", at_face(S_MID, PCB_F + DPCB_T / 2) * bd.Box(*DPCB, DPCB_T), "#e0a020")
    add("display back parts", at_face(S_MID, PCB_F + DPCB_T + DBACK / 2) * bd.Box(DPCB[0] - 20, DPCB[1] - 12, DBACK), "#c08010")
    for sx in (-1, 1):
        for sy in (-1, 1):
            if sy > 0:
                continue
            add("spacer tube 5x7 (M2.5 x 12 screw through)", at_face(S_MID + sy * (DPCB[1] / 2 - DHOLE), CARRIER_D[0], sx * (DPCB[0] / 2 - DHOLE))
                * bd.extrude(bd.Circle(2.5) - bd.Circle(1.4), CARRIER_D[0] - (PCB_F + DPCB_T) - 0.1), "#efefef")
    loc = board_loc()
    board = xbf.read(str(REF / "node.xbf"))
    out.append(loc * bd.Compound(children=[c for c in board.children if c.label not in fb.MOVED], label="main board"))
    parts = board_extras(loc) + psu_model() + speaker_model() + pms_model() + sensor_boards()
    for name, xc, zc, *_, wh in PORTS:
        key = next(k for k in PORT_MODELS if k in name)
        parts += [(f"{name}: {sub}", port_loc(xc, zc, wh) * s, c) for sub, s, c in PORT_MODELS[key]()]
    fx, fy0, fy1, fz, fr = FUSE
    ax = bd.Pos(fx, fy0, fz) * bd.Rot(-90, 0, 0)                      # cục bộ +z = +y
    parts += [("fuse holder 5x20 (inline): tube", ax * zcyl(fr - 0.9, 5.0, fy1 - fy0 - 5.0), BLACK),
              ("fuse holder 5x20 (inline): caps", ax * (zcyl(fr, 0.0, 5.0) + zcyl(fr, fy1 - fy0 - 5.0, fy1 - fy0)), DARK)]
    mic = on_face(*MIC)
    z0 = -(WALL + 0.3)
    parts += [("INMP441 mic: PCB", mic * zcyl(7.0, z0 - 1.6, z0), "#24408f"),
              ("INMP441 mic: MEMS can", mic * zbox(4.0, 3.0, z0 - 2.6, z0 - 1.6, cy=3.5), METAL),
              ("INMP441 mic: 6-pin header", mic * zbox(8.0, 2.5, z0 - 3.0, z0 - 1.6, cy=-3.0), BLACK)]
    lux, hz = on_face(*LUX), -(WALL + 1.6)
    pins = [zbox(0.64, 0.64, hz - 8.5, hz - 2.5, 7.6, -5.08 + 2.54 * k) for k in range(5)]
    parts += [("GY-302 light sensor: PCB", lux * zbox(*GY302, hz, -WALL), "#1d4fa3"),
              ("GY-302 light sensor: BH1750 chip", lux * zbox(3.0, 1.6, -WALL, -(WALL - 0.7)), BLACK),
              ("GY-302 light sensor: header", lux * zbox(2.5, 12.7, hz - 2.5, hz, 7.6), BLACK),
              ("GY-302 light sensor: header pins", lux * bd.Compound(children=pins), BRASS)]
    for name, shape, color in parts:
        add(name, shape, color)
    env = body()
    add("LED strip (status light) behind gasket", band(env, RECESS + RON_T + CHANNEL - 0.2) - band(env, RECESS + RON_T + 0.1), "#fff3c4")
    for i, x in enumerate(IR_LED_X):
        loc, d0 = ir_loc(x), -(WALL + IR_LED_L)
        led = (bd.Pos(0, 0, -(WALL + 2.5)) * bd.Sphere(2.5) & zcyl(2.5, -(WALL + 2.5), -WALL)) + zcyl(2.5, d0, -(WALL + 2.5)) + zcyl(2.9, d0 - 1.0, d0)
        add(f"IR LED 5 mm D{i + 1}", loc * led, "#d8e6f2")
    rx, rz = ir_loc(IR_RX_X), -WALL
    add("IR receiver VS1838B U2: body", rx * zbox(VS1838[0], VS1838[1], rz - VS1838[2], rz), "#202020")
    add("IR receiver VS1838B U2: lens", rx * zcyl(2.2, rz, rz + 1.5), "#3a3a3a")
    return out


def assembly_parts():
    cav_clr = cavity(WALL + 0.3)
    shell_dummy, ron = shell_and_gasket()
    return [shell(), ron, carrier(), bottom_plate(cav_clr), logo()] + placeholders()


@model
def desk_hub_assembly():
    return bd.Compound(children=assembly_parts(), label="desk hub assembly")


@model
def desk_hub_section():
    """Cắt đôi ở mặt giữa (x ≤ CX), nhìn từ hông phải: như ảnh lát cắt chủ nhà gửi."""
    half = bd.Pos(CX / 2 - 20, D / 2, 60) * bd.Box(CX + 40, D + 80, 200)
    kids = []
    for c in desk_hub_assembly().shape.children:
        if c.label == "main board":
            kids.append(c)
            continue
        cut = c & half
        if cut is None or not hasattr(cut, "volume") or cut.volume < 1e-3:
            continue
        cut.label, cut.color = c.label, c.color
        kids.append(cut)
    return bd.Compound(children=kids, label="desk hub section")



# ---- chi tiết in, đúng tư thế in trên Bambu A1 (PETG, không cần đỡ)
FACE_DOWN = 90.0 + 35.0               # quay quanh X: pháp tuyến mặt màn (ra ngoài) chúc thẳng xuống bàn


def on_bed(shape, rot_x=0.0):
    """Quay (độ, quanh X) rồi đặt sát bàn in z = 0, tâm XY ở gốc."""
    s = bd.Rot(rot_x, 0, 0) * shape
    bb = s.bounding_box()
    return bd.Pos(-(bb.min.X + bb.max.X) / 2, -(bb.min.Y + bb.max.Y) / 2, -bb.min.Z) * s


def _printed(shape, label, color, rot_x=0.0, ref=None):
    """ref: chi tiết chung một bàn in (AMS) thì đặt theo cùng phép dời của ref để hai STL khớp nhau."""
    if ref is None:
        out = on_bed(shape, rot_x)
    else:
        s = bd.Rot(rot_x, 0, 0) * ref
        bb = s.bounding_box()
        out = bd.Pos(-(bb.min.X + bb.max.X) / 2, -(bb.min.Y + bb.max.Y) / 2, -bb.min.Z) * (bd.Rot(rot_x, 0, 0) * shape)
    out.label, out.material, out.color = label, PETG, color
    return out


@model
def desk_shell_print():
    """Vỏ liền một khối, úp mặt màn xuống bàn (mặt màn phẳng nhẵn, cửa màn nằm trên bàn)."""
    return _printed(shell(), "shell one piece (white)", WHITE, FACE_DOWN)


@model
def desk_plate_print():
    return _printed(bottom_plate(cavity(WALL + 0.3)), "bottom plate + heat wall + sensor snaps (black)", GRAPHITE)


@model
def desk_carrier_print():
    """Khung đỡ bo full: mặt khung nằm trên bàn, trụ nhận vít hướng lên."""
    return _printed(carrier(), "board carrier (black)", GRAPHITE, FACE_DOWN)


@model
def desk_hub():
    shell, gasket = shell_and_gasket()
    return bd.Compound(children=[skirt(), shell, gasket, glass(), logo()], label="desk hub")


if __name__ == "__main__":
    desk_hub_assembly()
    desk_hub_section()
    for m in (desk_shell_print, desk_plate_print, desk_carrier_print):
        m()
    h = desk_hub()
    bb = h.shape.bounding_box()
    print(f"bounds {bb.size.X:.1f} × {bb.size.Y:.1f} × {bb.size.Z:.1f} mm; D(z=Z_H0) = {D:.1f}")
