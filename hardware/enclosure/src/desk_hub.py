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

Bản 8 (2026-12-01, sau bản in thử bản 7: hốc cổng in hỏng khi in úp mặt, kính màn không lọt cửa): còn 2 mảnh in. THÂN = vỏ + đáy
liền một khối với mọi ngàm (màn, bo full, nguồn, cảm biến, loa, mic, cảm biến sáng, hồng ngoại), in đứng trên hông trái; NẮP HÔNG
PHẢI bắt 4 vít M3. Mọi linh kiện luồn ngang vào qua miệng hông phải. Ngàm dày gấp 3 bản 7. Cửa màn rộng thêm 5 × 2. Hướng dẫn:
DESK_HUB.md.
Kiểm: cad model interference <desk_hub_assembly>; cad model dfm <desk_body_print | desk_cover_print> --process printing
--technology fdm --build-volume 256x256x256; cad run src/desk_hub_paths.py (đường lắp).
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
WIN = (LCD[0] + 0.4 + 5.0, LCD[1] + 0.4 + 2.0)   # cửa kính: bản 7 160,4 × 99,4 không lọt kính thật, chủ nhà 2026-12-01: dài +5, rộng +2

# bo full song song sau màn, mặt linh kiện quay vào trong (tản nhiệt, cuộn cảm ra khoang giữa), mép ESP32 (y KiCad 50) lên đỉnh
BOARD_T = D_BACK + 1.0 + 14.4 + 1.0    # 27,4: mặt sau bo full cách mặt ngoài (RF433 hàn lật cao 14,4 hướng về màn)
BOARD_DS = 7.0                         # tâm bo cao hơn tâm màn 7 dọc mặt

# nguồn hở nằm ngang ở đáy sau, lún 4 mm vào hõm tấm đáy, đứng trên 4 trụ (vít nylon từ dưới); không bao kín (chủ nhà: chỉ cần
# 1 vách mỏng chắn nhiệt toả sang cụm cảm biến ở đáy trước). Giả định KN10 116 × 66 × 35, đầu AC bên trái (đo thật KN8, KN10 rồi sửa)
PSU = (59.5, 58.5, 6.0, 116.0, 66.0, 35.0)   # x0, y0, z0 (mặt dưới mạch), dài, rộng, cao; trái nguồn chừa chỗ C8 + công tắc;
#                                              bản 8: y0 60 -> 58,5 cho nguồn luồn ngang lọt qua 2 ống LED hồng ngoại
PSU_POCKET = 2.0                       # đáy hõm: tấm đáy còn dày 2 dưới nguồn
# cổng mặt sau theo tính năng bo full (chủ nhà: ảnh mẫu chỉ để tham khảo):
# tên, tâm x, tâm z, khoét rộng, cao, sâu thân trong, mặt bích ngoài rộng, cao
# mọi cổng nằm trong hốc cổng lõm ở lưng đế, mặt đứng 90° (chủ nhà); không có vị trí cắm nào khác.
# Một hàng ngang, tâm cùng z 21,5 (chủ nhà: "rời ra, nằm thẳng hàng"): C8 | công tắc | cọc loa. Bỏ USB-C: thân sâu 20 không lọt cạnh nguồn.
PORTS = [("AC inlet C8 28.3x16 (snap 19x11.8)", 29.15, 21.5, 19.2, 12.2, 18.5, 28.3, 16.0, "bay"),   # 220 V vào (số đo chủ nhà gửi)
         ("power switch KCD1-101 15x21", 51.8, 21.5, 13.2, 20.2, 20.0, 15.0, 21.0, "bay"),   # công tắc rời 6 A 250 V, đứng
         ("speaker terminal 4P spring clip 64x18", 120.0, 21.5, 46.0, 13.0, 8.0, 64.0, 18.0, "bay")]  # loa ngoài L/R:
#                                                                                   tấm ngoài, 2 vít M3 cách 55 (chủ nhà gửi)
BAY = (14.0, W - 16.0, 6.0, 37.0)      # hốc cổng lưng đế: x0, x1, z0, z1 (bản 8: đầu phải 182 vuông, nằm trên nắp)
Y_BAY = 136.5                          # mặt đứng của hốc (lõm 11 mm ở chân, 17 mm ở đỉnh hốc); mặt trong cách nguồn 2 mm
R_BAY = 5.0
SPK_SCREWS = 27.5                      # nửa khoảng cách 2 lỗ vít cọc loa
VENT_Z, VENT_L, VENT_X = 88.0, 18.0, (34.0, 166.0)   # hàng khe tản nhiệt dọc trên lưng khối màn (khí nóng nguồn, ampli ra)
FUSE = (30.0, 84.0, 110.0, 14.5, 5.5)  # đế cầu chì 5 × 20 nằm dọc Y trong ngăn C8: x, y0, y1, z tâm, bán kính

PLUG = 2.0                             # gờ tấm đáy cắm vào miệng đáy vành đế

# cảm biến khí + mic: khoang trước đáy, dưới mép dưới bo full
# ngàm trên tấm đáy (chủ nhà: bo mạch dùng ngàm giữ): PMS7003 đặt thẳng trên gờ tấm đáy, 2 lẫy bật hai đầu ngắn + 2 vấu chặn sau;
# bo SCD41 / SGP41 kê 4 chân 5 mm (lẫy đủ dài để bật không gãy), 2 lẫy bật ôm mép trước / sau + 2 vách chặn hai bên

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


def u_frame(loc, pw, ph, depth, t=None):
    """Ngàm chữ U (hở trên) áp mặt trong vách: mạch / linh kiện pw × ph thả từ trên xuống, sâu `depth` sau mặt trong vách. Thành dày
    t (bản 8: 3, gấp 3 bản 7). Dưới thành thấp nhất theo x có nêm 45° nối vào vách: thân in đứng (x lên trên) không có mặt chìa."""
    t = K3 if t is None else t
    mn = (bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN)
    h = depth + 0.3
    outer = bd.Pos(0, -t / 2, -(WALL + depth)) * bd.Box(pw + 2 * t, ph + t, h, align=mn)
    pocket = bd.Pos(0, 1.0, -(WALL + depth + 0.1)) * bd.Box(pw, ph + 2.0, depth + 0.5, align=mn)
    fr = loc * (outer - pocket)
    x_min = fr.bounding_box().min.X
    wide = loc * (bd.Pos(0, -t / 2, -(WALL + depth)) * bd.Box(pw + 2 * t + 2 * h + 2.0, ph + t, h, align=mn))
    wall_pt = (loc * bd.Pos(0, 0, -WALL)).position
    out = (loc * bd.Pos(0, 0, 1)).position - loc.position
    wedge = (wide & halfspace(bd.Vector(x_min + 0.2, 0, 0), bd.Vector(-1, 0, 0))) - lead_in(x_min - h - 0.2, wall_pt, out)
    return fr.fuse(wedge)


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


def _poly_sd(pts, x, w):
    """Đa giác trong mặt phẳng (s dọc mặt màn, d sâu vào trong), kéo dày w quanh x."""
    face = bd.Polygon(*[(sv, -dv) for sv, dv in pts], align=None)
    return at_face(0.0, 0.0, x) * bd.extrude(bd.Plane.YZ * face, amount=w / 2, both=True)


def board_loc():
    """Bo full (toạ độ KiCad P: x, -y, mặt sau z = 0) -> song song sau màn, mặt linh kiện vào trong, mép ESP32 lên đỉnh."""
    pc = at_face(S_MID + BOARD_DS, BOARD_T).position
    u = bd.Vector(0, CA, SA)
    origin = pc + bd.Vector(125.0, 0, 0) + u * 100.0
    return bd.Location(bd.Plane(origin=origin, x_dir=(-1, 0, 0), z_dir=(0, SA, -CA)))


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


def groove_clear(env):
    """Vùng rãnh ron + 0,3 mm: không chi tiết nào khác được lấn vào."""
    return band(env, RECESS + RON_T + CHANNEL + 0.3, Z_LED1 - Z_LED0 + 0.6)


# =====================================================================================================================
# Bản 8 (chủ nhà 2026-12-01, sau bản in thử bản 7: hốc cổng in hỏng khi in úp mặt, màn không lọt cửa).
# Còn 2 mảnh in: THÂN (vỏ + đáy liền một khối, mọi ngàm giữ màn, bo full, nguồn, cảm biến) và NẮP HÔNG PHẢI bắt 4 vít M3.
# Thân in đứng trên vách hông trái (như ảnh chủ nhà gửi), mọi linh kiện luồn ngang vào qua hông phải. Ngàm dày gấp 3 bản 7.
# Hướng in: x hướng lên. Mọi khối mọc từ vách mà nhô xa (> ~6 mm) đều có chân vát 45° phía dưới (lead_in) để không cần đỡ.
# =====================================================================================================================
SEAM_X = W - 20.0                      # mặt ghép thân / nắp (chủ nhà 2026-12-01, cắt nắp sâu dần): thấp hơn mép phải cửa màn (x 181,7) và
#                                        đầu phải hốc cổng (x 182): dải vách trên cửa màn và đầu hốc vuông thuộc nắp, thân in đứng không
#                                        còn cầu ngang cửa màn hay mái hốc; cao hơn ngàm GY-302 (tới x 177,4). Nắp chứa trọn bo R8, dải
#                                        vát chân hông phải; tấm than đáy dừng ở mặt ghép
assert SEAM_X < CX + WIN[0] / 2 and SEAM_X < BAY[1], "mặt ghép phải thấp hơn mép phải cửa màn và đầu phải hốc cổng"
K3 = 3.0                               # ngàm dày gấp 3 bản 7 (chủ nhà: PETG yếu)
assert SEAM_X > LUX[0] + (GY302[0] + 0.3) / 2 + K3 + 0.3, "mặt ghép cắt qua ngàm GY-302"
OUT_F = bd.Vector(0, -SA, CA)          # pháp tuyến ra ngoài mặt màn

# màn: luồn ngang sau vách trước (mặt trước mạch ở SLIDE_D), hạ thấp DROP, ấn ra trước cho kính lọt cửa, đẩy lên DROP cho mép
# trên lọt dưới 2 gờ trên cố định; mép dưới giữ bằng 2 thanh bật dọc trục x (thanh dài, uốn theo dọc mặt màn)
SLIDE_D = PCB_F + 4.3                  # 8,3: kính lùi sau mặt trong khung 0,3 khi luồn
RET_D = SLIDE_D - 0.3                  # 8,0: mọi ngàm sau màn nằm trước đường luồn
DROP, LIP_OVER = 1.0, 0.8              # hạ màn 1,0 khi ấn vào; gờ trên đè lưng mạch 0,8
LIP_XS, LIP_W = (-76.0, 67.0), 22.0     # 2 gờ trên (tâm theo x, tránh khe TF +31,5..+48,6, cụm giắc −63,8..+18,5); gờ phải nằm trọn
#                                        trong thân (x ≤ 177)
BEAM_X, BEAM_L, BEAM_T = (28.0, 104.0), 40.0, 1.5 * K3   # 2 thanh bật mép dưới: chân ở x, dài 40, dày 4,5 (né cáp FPC 146..176)
assert (WIN[1] - LCD[1]) / 2 >= DROP + 0.2, "cửa màn không đủ chỗ hạ màn"

# bo full: 2 mép ngắn ăn rãnh. Mép trái (KiCad x 200, cọc J1 / J9) vào rãnh liền thân, mép phải (x 50) vào rãnh trên nắp.
# Toạ độ bo như file node.xbf (x, y = −y KiCad; z = 0 mặt sau bo, +z mặt linh kiện quay vào trong máy).
SLOT_LIP = 1.5 * K3                    # 2 má rãnh dày 4,5
SLOT_L = [(-153.0, -124.0, -150.3, None), (-66.0, -47.0, None, -49.7)]   # mép trái: y0, y1, chặn dưới, chặn trên (né J1, J9, vòng loa)
SLOT_R = [(-153.0, -110.0, -150.3, None), (-90.0, -47.0, None, -49.7)]   # mép phải: né J10 (y −106..−94)

# nắp hông: 4 vít M3 × 12 tự ren vào 4 trụ liền thân (y, z, bán kính trụ)
BOSSES = [(129.5, 10.2, 4.5), (139.5, 46.25, 5.0), (112.2, 94.25, 5.0), (85.0, 127.2, 4.0)]   # lưng: lùi vào 1,5 khỏi vách; trần: r 4 (khối rãnh bo trên nắp ngay dưới)
#   để ngàm âm dương giữa vách chạy liền qua chân trụ (cách hõm chốt định vị > 2)
BOSS_WALL = [(0.0, -1.0), (0.866, 0.5), (0.866, 0.5), (0.0, 1.0)]   # hướng (y, z) từ tâm trụ tới vách nó tựa: đáy, lưng, lưng, trần
BOSS_L, BOSS_PILOT = 14.0, 1.3
SPIGOT_R, SPIGOT_H = 3.0, 1.8         # chốt định vị nắp: trên đầu ống vít nắp, cắm vào hõm đầu trụ thân
# chỗ ghép thân / nắp (chủ nhà 2026-12-01): vách dày 4 mm trong dải ±8 quanh mặt ghép, ngàm âm dương giữa vách: gân trên nắp
# rộng 1,2 nhô 1 mm cắm vào mương trên thân (rộng 1,6, sâu 1,2): giữ hai mảnh không lệch ra vào
SEAM_T, SEAM_BAND = 4.0, 8.0
TONGUE_W, TONGUE_H, GROOVE_CLR = 1.2, 1.0, 0.2
SCREW_SEAT = 3.0                       # mặt tựa đầu vít nắp cách mặt ghép 3: M3 × 12 tự ren ăn 9 mm vào trụ thân (lỗ mồi sâu 13)


def halfspace(p, n, size=800.0):
    """Nửa không gian phía +n của mặt phẳng qua p."""
    return bd.Location(bd.Plane(origin=p, z_dir=n)) * bd.Box(size, size, size, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MIN))


def lead_in(x_at, p_wall, out):
    """Phần bỏ đi để khối mọc từ vách (p_wall trên mặt vách, out: pháp tuyến ra ngoài, vuông góc trục x) bắt đầu ở x_at và nhô sâu
    dần 45° theo +x: in đứng (x lên trên) không có mặt chìa."""
    o = bd.Vector(*out).normalized()
    return halfspace(bd.Vector(x_at, p_wall.Y, p_wall.Z), -(bd.Vector(1, 0, 0) + o).normalized())


def _poly_x(pts, x0, x1):
    """Đa giác (s dọc mặt màn, d sâu vào trong) kéo theo x từ x0 tới x1."""
    return _poly_sd(pts, (x0 + x1) / 2 - CX, x1 - x0)


def display_blocks():
    """Khung đỡ màn sau viền vỏ (vỏ chỗ màn dày 4 mm bằng kính): vách trước dày tới mặt trước mạch màn quanh cửa kính, ôm mép mạch
    181 × 108; gờ chặn mép trái mạch dày 6 nối vách hông (gờ phải nằm trên nắp); 2 khối góc trái nối ra vách hông. Phần khung sau
    mặt ghép thuộc nắp."""
    env = cavity(0.5)
    blocks, cuts = [], []
    hx, hs = DPCB[0] / 2 + 1.5, DPCB[1] / 2 + 1.5
    wx, ws = WIN[0] / 2, WIN[1] / 2
    dz, dt = (0.5 + PCB_F) / 2, PCB_F - 0.5
    x_lo, x_hi = CX - hx, CX + hx
    s_lo, s_hi = -2.0, S_MID + hs                                       # khung kéo xuống tới góc gập: nhập hẳn vách, không vụn mỏng
    frame = at_face((s_lo + s_hi) / 2, dz, (x_lo + x_hi) / 2 - CX) * bd.Box(x_hi - x_lo, s_hi - s_lo, dt) - at_face(S_MID, dz) * bd.Box(2 * wx, 2 * ws, dt + 2)
    blocks.append(frame & env)
    x_edge, x_wall = -DPCB[0] / 2 - 0.5, WALL - 0.5 - CX
    blocks.append(at_face(S_MID, PCB_F + 0.75, (x_edge + x_wall) / 2) * bd.Box(x_edge - x_wall, DPCB[1] - 24.0, 1.7))
    for sy in (-1, 1):                                                  # 2 khối góc trái nối ra vách hông
        x_in, x_out = -(hx - 1.5), -(W / 2 + 1.0)
        blocks.append((at_face(S_MID + sy * (DPCB[1] / 2 - DHOLE), (0.5 + PCB_F) / 2, (x_in + x_out) / 2) * bd.Box(abs(x_out - x_in), 8.0, PCB_F - 0.5)) & env)
    # khe cho cáp cảm ứng FPC của LCD vòng qua mép dưới mạch (138..167 mm từ mép trái mạch, chừa 2,2 mm vách ngoài)
    cuts.append(at_face(S_MID - (ws + hs) / 2, (2.2 + PCB_F) / 2 + 0.05, FPC_X) * bd.Box(FPC_W, hs - ws + 0.4, PCB_F - 2.2 + 0.1))
    return blocks, cuts


def display_retainers():
    """2 gờ trên cố định (đè lưng mép trên mạch màn LIP_OVER) + 2 thanh bật mép dưới (chân liền vách trước, đầu tự do có lẫy ôm lưng
    mạch 1,0; mặt vát phía sau để màn ấn vào tự đẩy thanh xuống). Thanh dọc trục x: in đứng là cột thẳng."""
    env = cavity(0.5)
    sp, sb = S_MID + DPCB[1] / 2, S_MID - DPCB[1] / 2
    dpb = PCB_F + DPCB_T
    out = []
    lip = [(sp + 0.3, 3.5), (sp + 4.8, 3.5), (sp + 4.8, RET_D), (sp - LIP_OVER, RET_D), (sp - LIP_OVER, dpb + 0.2), (sp + 0.3, dpb + 0.2)]
    for xc in LIP_XS:
        x1 = CX + xc + LIP_W / 2
        x0 = x1 - LIP_W - (RET_D - 3.5)                                 # kéo dài xuống 4,5 cho chân vát 45°
        out.append((_poly_x(lip, x0, x1) - lead_in(x0, at_face(S_MID, 3.5).position, OUT_F)) & env)
    t0 = sb - 0.2 - BEAM_T
    beam = [(t0, 4.8), (sb - 0.2, 4.8), (sb - 0.2, 6.49), (sb - 1.6, RET_D), (t0, RET_D)]
    barb = [(t0, 4.8), (sb - 0.2, 4.8), (sb - 0.2, 5.2), (sb + 1.0, 5.2), (sb - 1.6, RET_D), (t0, RET_D)]
    base = [(t0, 2.0), (sb - 2.2, 2.0), (sb - 2.2, RET_D), (t0, RET_D)]  # chân thấp hơn mép mạch khi hạ (sb − DROP) 1,2
    for i, x0 in enumerate(BEAM_X):
        xb = WALL - 0.5 if i == 0 else x0 - 12.0                         # thanh 1: chân chạy từ vách hông trái; thanh 2: chân vát
        b = _poly_x(base, xb, x0 + 1.0)
        if i:
            b -= lead_in(xb, at_face(S_MID, 2.5).position, OUT_F)
        out += [b & env, _poly_x(beam, x0, x0 + BEAM_L - 9.5), _poly_x(barb, x0 + BEAM_L - 10.0, x0 + BEAM_L)]
    return out


def board_slot(edge_x, y0, y1, stop_lo, stop_hi, x_far, lip_in):
    """Khối rãnh ôm mép ngắn bo full (toạ độ bo): má trước / sau dày SLOT_LIP, rãnh sâu lip_in vào bo, chặn đầu dưới / trên."""
    sgn = 1.0 if x_far > edge_x else -1.0                               # phía ngoài mép bo
    xa, xb = edge_x - sgn * lip_in, x_far
    blk = bd.Pos((xa + xb) / 2, (y0 + y1) / 2, PCB_T / 2) * bd.Box(abs(xb - xa), y1 - y0, PCB_T + 0.5 + 2 * SLOT_LIP)
    ga, gb = edge_x - sgn * (lip_in + 0.1), edge_x + sgn * 0.3
    g0 = stop_lo if stop_lo is not None else y0 - 1.0
    g1 = stop_hi if stop_hi is not None else y1 + 1.0
    blk -= bd.Pos((ga + gb) / 2, (g0 + g1) / 2, PCB_T / 2) * bd.Box(abs(gb - ga), g1 - g0, PCB_T + 0.5)
    return board_loc() * blk


def board_slots_body():
    """Rãnh mép trái bo (cọc J1 / J9): khối mọc từ vách hông trái, rãnh sâu 3 (mép trái bo 5 mm không linh kiện trừ J1, J9)."""
    env = cavity(0.5)
    x_wall = 224.0 - (WALL - 0.5)                                        # toạ độ bo của mặt trong vách trái (x thế giới = 224 − x bo)
    return [board_slot(200.0, y0, y1, lo, hi, x_wall, 3.0) & env for y0, y1, lo, hi in SLOT_L]


def board_slots_cover(env):
    """Rãnh mép phải bo trên nắp: khối mọc từ mặt trong nắp, rãnh sâu 1,5 (SW1, SW2 cách mép 1,9; J10 thò ra ngoài mép, né)."""
    x_wall = 224.0 - (W - WALL + 0.5)
    return [board_slot(50.0, y0, y1, lo, hi, x_wall, 1.5) & env for y0, y1, lo, hi in SLOT_R]


def bosses():
    """4 trụ nhận vít nắp ở miệng hông phải, gân vào vách; dưới trụ côn lệch đỉnh chạm vách (in đứng không có điểm treo); đầu trụ có
    hõm nhận chốt định vị nắp."""
    out, holes = [], []
    x0 = SEAM_X - BOSS_L
    for (y, z, r), (dy, dz) in zip(BOSSES, BOSS_WALL):
        ax = bd.Pos(x0, y, z) * bd.Rot(0, 90, 0)                        # cục bộ +z = +x
        top = bd.Plane(origin=(x0, y, z), z_dir=(1, 0, 0)) * bd.Circle(r)
        tip = bd.Plane(origin=(x0 - 2 * r, y + dy * r, z + dz * r), z_dir=(1, 0, 0)) * bd.Circle(0.3)
        out.append(ax * zcyl(r, 0.0, BOSS_L) + bd.loft([top, tip]))     # côn lệch: đỉnh nằm trên vách, sườn xa nghiêng 45°
        holes += [ax * zcyl(BOSS_PILOT, 1.0, BOSS_L + 1.0), ax * zcyl(SPIGOT_R + 0.15, BOSS_L - SPIGOT_H - 0.2, BOSS_L + 1.0)]   # lỗ mồi + hõm chốt
    return out, holes


# ---- hộp cảm biến (chủ nhà 2026-12-01): cụm riêng in nằm (khay + nắp trượt), lắp PMS7003, SCD41, SGP41 xong mới đặt vào máy.
# Gió vào lưới đáy đầu trái, đi dọc qua 3 cảm biến, ra lưới đáy đầu phải (đáy máy có khe trùng 2 lưới). Hộp kín 4 phía + nắp:
# chặn khí nóng từ bo chính / nguồn (vách sau hộp thay vách chắn nhiệt cũ). Đặt vào: luồn ngang ở đúng độ cao lắp, từ miệng hông
# phải sang trái tới khi đầu trái chạm vách vát hông trái, bắt 3 vít M3 từ dưới đáy. Đặt hộp TRƯỚC khi gắn module GY-302 (chân
# header của nó nhô tới y 17, hộp quệt phải). Đoạn hẹp bên phải (x ≥ 125) lùi vách trước về y 19 né header GY-302 khi đã lắp.
CAS_X0, CAS_XN, CAS_X1 = 11.5, 125.0, 176.5     # đầu trái (vách vát chân hông trái vào tới x 10,9), chỗ bậc (né ngàm mic), đầu phải
CAS_YF, CAS_YFN, CAS_YB = 13.6, 19.0, 58.0      # mặt trước đoạn rộng (ngàm mic nhô tới y 13,2), đoạn hẹp (né header GY-302),
#                                                 mặt sau (nguồn bắt đầu ở y 58,5)
CAS_Z0 = Z_SK + PLUG                            # đáy hộp nằm trên sàn máy
CAS_W, CAS_F, CAS_GD = 2.0, 1.6, 1.0            # vách, đáy, rãnh nắp sâu vào vách
CAS_IN = CAS_Z0 + CAS_F                         # mặt trong đáy 7,6
LID_Z, LID_T = CAS_IN + 12.0 + 0.3, 1.6         # mặt dưới nắp (trên đỉnh PMS7003 0,3), dày nắp
CAS_TOP = LID_Z + LID_T + 0.3 + 1.0             # 22,8: dưới dải liên kết LED (z 23) và đáy bo full (z 27)
CAS_SCREWS = [(18.0, 34.0), (135.0, 27.0), (157.0, 27.0)]   # 3 vít M3 từ dưới đáy máy vào trụ trong hộp
CAS_VENT_L = [(18.3, y, 7.0) for y in (24.0, 28.0, 40.0, 44.0, 48.0, 52.0)]   # lưới vào: (x tâm, y, dài) dọc x (né góc bo tấm than)
CAS_VENT_R = [(163.0, y, 18.0) for y in (38.0, 42.0, 46.0, 50.0)]                            # lưới ra (né hõm chân cao su x 169)
PMS_AT = (70.0, CAS_YB - CAS_W - 0.3 - 37.0, CAS_IN)   # PMS7003 48 × 37 × 12 tựa vách sau hộp, trước nó hở 2,7 cho cửa gió
BOARD_Z = CAS_IN + 2.0                                  # mặt dưới mạch SCD41 / SGP41 trong rãnh
SCD41_AT, SGP41_AT = (44.0, 26.0, BOARD_Z), (24.0, 28.5, BOARD_Z)
SCD41_PCB, SGP41_PCB = (21.0, 18.0), (16.0, 13.0)
assert CAS_TOP < Z_LED0 - 2.0 and PMS_AT[1] - (CAS_YF + CAS_W) >= 2.5


def _xbox(x0, x1, y0, y1, z0, z1):
    return bd.Pos((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * bd.Box(x1 - x0, y1 - y0, z1 - z0)


def _vent_slots(spec, z0, z1, width=2.2):
    return [bd.Pos(x, y, (z0 + z1) / 2) * bd.extrude(bd.SlotOverall(length, width), (z1 - z0) / 2, both=True) for x, y, length in spec]


def board_rails(x0, x1, y0, y1):
    """2 rãnh ôm mép trước / sau mạch cảm biến (mạch trượt ngang vào từ phải): gờ đỡ dưới 1,2, má ngoài 2,4, lưỡi đè trên 1,2 dày
    1,6; đầu trái kín làm chặn. Giả định: mép trước / sau mạch trống 1,5 mm (đo lại trên mạch thật)."""
    out = []
    top = BOARD_Z + PCB_T + 0.4 + 1.6
    for e, sg in ((y0, -1), (y1, 1)):                        # sg: phía ngoài mạch
        ya, yb = e - sg * 1.2, e + sg * (0.3 + 2.4)
        blk = _xbox(x0 - 2.4, x1, min(ya, yb), max(ya, yb), CAS_IN - 0.1, top)
        ga, gb = e - sg * 1.3, e + sg * 0.3
        out.append(blk - _xbox(x0, x1 + 1.0, min(ga, gb), max(ga, gb), BOARD_Z, BOARD_Z + PCB_T + 0.4))
    return out


def sensor_tray():
    """Khay hộp cảm biến (in nằm, đáy xuống bàn): vách 2,5, đáy 1,6, rãnh nắp ở mặt trong vách trước / sau / đầu phải; đầu trái thấp
    tới mặt dưới nắp để nắp trượt vào từ trái. Bên trong: rãnh SGP41, SCD41 (trượt ngang vào từ phải), ổ PMS7003 (đặt từ trên xuống,
    nắp ép), 3 trụ vít, lưới đáy hai đầu, 2 khe luồn dây ở vách sau (dán băng keo kín sau khi luồn)."""
    w = CAS_W
    outer = _xbox(CAS_X0, CAS_XN + w, CAS_YF, CAS_YB, CAS_Z0, CAS_TOP) + _xbox(CAS_XN, CAS_X1, CAS_YFN, CAS_YB, CAS_Z0, CAS_TOP)
    inner = _xbox(CAS_X0 + w, CAS_XN, CAS_YF + w, CAS_YB - w, CAS_IN, CAS_TOP + 1) \
        + _xbox(CAS_XN - 0.5, CAS_X1 - w, CAS_YFN + w, CAS_YB - w, CAS_IN, CAS_TOP + 1)
    t = outer - inner
    g0, g1 = LID_Z - 0.15, LID_Z + LID_T + 0.15
    cuts = [_xbox(CAS_X0 - 1, CAS_XN, CAS_YF + w - CAS_GD, CAS_YB - w + CAS_GD, g0, g1),          # rãnh nắp đoạn rộng
            _xbox(CAS_XN - 1, CAS_X1 - w + CAS_GD, CAS_YFN + w - CAS_GD, CAS_YB - w + CAS_GD, g0, g1),  # đoạn hẹp + đầu phải
            _xbox(CAS_X0 - 1, CAS_X0 + w + 0.01, CAS_YF + w - CAS_GD, CAS_YB - w + CAS_GD, LID_Z - 0.15, CAS_TOP + 1)]  # đầu trái thấp
    cuts += _vent_slots(CAS_VENT_L + CAS_VENT_R, CAS_Z0 - 1, CAS_IN + 0.5)
    cuts += [_xbox(88.0, 100.0, CAS_YB - w - 1, CAS_YB + 1, CAS_IN + 2.0, CAS_IN + 10.0),          # khe ổ 10 chân PMS7003 + dây
             _xbox(26.0, 48.0, CAS_YB - w - 1, CAS_YB + 1, LID_Z - 4.5, LID_Z - 0.5)]              # khe dây SCD41, SGP41
    t = t.cut(*cuts)
    adds = []
    for (bx, by, _), (pw, ph) in ((SCD41_AT, SCD41_PCB), (SGP41_AT, SGP41_PCB)):
        adds += board_rails(bx, bx + pw, by, by + ph)
    px, py, pz = PMS_AT
    for x0, x1 in ((px - 0.3 - 2.5, px - 0.3), (px + 48.3, px + 50.8)):                    # chặn hai đầu PMS, thấp 1,8 (SGP / SCD trượt qua)
        adds.append(_xbox(x0, x1, py + 13.0, py + 23.0, CAS_IN - 0.1, CAS_IN + 1.8))
    for xl in (1.0, 45.5):                                                                  # chặn trước PMS ở 2 góc (né cửa gió)
        adds.append(_xbox(px + xl - 1.2, px + xl + 1.2, CAS_YF + w - 0.1, py - 0.3, CAS_IN - 0.1, CAS_IN + 6.0))
    for x, y in CAS_SCREWS:
        adds.append(bd.Pos(x, y, CAS_IN - 0.1) * bd.Cylinder(3.5, 5.1, align=MIN_Z))
    t = t.fuse(*adds)
    t = t.cut(*[bd.Pos(x, y, CAS_Z0 - 1) * bd.Cylinder(1.3, CAS_F + 5.0 + 0.5, align=MIN_Z) for x, y in CAS_SCREWS])   # lỗ mồi M3 từ dưới
    t = _one(t.clean(), "khay hộp cảm biến")
    t.label, t.material, t.color = "sensor box tray", PETG, GRAPHITE
    return t


def sensor_lid():
    """Nắp trượt hộp cảm biến: tấm 1,6 hình bậc (đoạn rộng + đoạn hẹp), luồn vào rãnh từ đầu trái tới chạm bậc / đầu phải."""
    w, c = CAS_W, 0.2
    z0, z1 = LID_Z, LID_Z + LID_T
    lid = _xbox(CAS_X0, CAS_XN - c, CAS_YF + w - CAS_GD + c, CAS_YB - w + CAS_GD - c, z0, z1) \
        + _xbox(CAS_X0, CAS_X1 - w + CAS_GD - c, CAS_YFN + w - CAS_GD + c, CAS_YB - w + CAS_GD - c, z0, z1)
    lid = _one(lid.clean(), "nắp hộp cảm biến")
    lid.label, lid.material, lid.color = "sensor box lid", PETG, GRAPHITE
    return lid


def floor():
    """Đáy liền thân (bản 7 là tấm đáy rời): tấm than thụt dưới vành, sàn trong, hõm + 4 trụ nguồn (vít nylon từ dưới), khe gió dưới
    nguồn, 2 lưới trùng lưới hộp cảm biến, 3 lỗ vít bắt hộp cảm biến, hõm chân cao su. Vách sau hộp cảm biến thay vách chắn nhiệt."""
    env = body()
    p = bd.Pos(CX, D / 2, 0) * bd.extrude(bd.RectangleRounded(W - 2 * (BI_X + SK_IN), D - 2 * (BI_Y + SK_IN), 14.0), Z_SK)
    p += (bd.Pos(CX, D / 2, Z_SK - 0.5) * bd.Box(W + 10, D + 10, PLUG + 0.5, align=MIN_Z)) & env
    x0, y0, z0, lx, ly, lz = PSU
    p -= bd.Pos(x0 + lx / 2, y0 + ly / 2, PSU_POCKET) * bd.Box(lx + 1.0, ly + 1.0, 10.0, align=MIN_Z)   # hõm nguồn lún 4 mm
    for hx, hy in ((x0 + 4, y0 + 4), (x0 + lx - 4, y0 + 4), (x0 + 4, y0 + ly - 4), (x0 + lx - 4, y0 + ly - 4)):
        p += bd.Pos(hx, hy, PSU_POCKET) * bd.Cylinder(3.5, z0 - PSU_POCKET, align=MIN_Z)
        p -= bd.Pos(hx, hy, 0) * bd.Cylinder(1.7, 20)
        p -= bd.Pos(hx, hy, 0) * bd.Cylinder(3.2, 1.2)                     # loe đầu vít nylon từ dưới
    # khe gió đáy chạy dọc x (bản 8): in đứng khe dựng thẳng, không thành cầu ngang
    vents = [bd.Pos(x, y, Z_SK / 2) * bd.SlotOverall(18.0, 2.2) for x in (80.0, 104.0, 128.0, 152.0) for y in (78.0, 90.0, 102.0, 114.0)]
    for v in vents:
        p -= bd.extrude(v, Z_SK + 4, both=True)
    p = p.cut(*_vent_slots(CAS_VENT_L + CAS_VENT_R, -1.0, Z_SK + PLUG + 1.0))             # 2 lưới trùng lưới đáy hộp cảm biến
    for x, y in CAS_SCREWS:                                                                 # 3 lỗ vít M3 bắt hộp cảm biến từ dưới
        p -= bd.Pos(x, y, -1.0) * bd.Cylinder(1.7, 20)
        p -= bd.Pos(x, y, 0) * bd.Cylinder(3.2, 1.2)
    for fx, fy in ((29.0, 28.0), (W - 29.0, 28.0), (30.0, D - 28.0), (W - 30.0, D - 28.0)):
        p -= bd.Pos(fx, fy, 0) * bd.Cylinder(6.5, 2.0)                        # hõm chân cao su Ø12
    return p


@memo                                   # dùng chung cho thân, nắp, cụm lắp ráp: dựng một lần
def shell_full():
    """Vỏ trọn khối trước khi tách nắp: khoét lòng, cửa màn, khe, cổng, rãnh led; đáy liền; khung + ngàm màn, gân tạm trong cửa
    màn, dải liên kết sau rãnh LED, vòng giữ loa, ngàm mic / cảm biến sáng / 3 mắt hồng ngoại."""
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
    # hốc cổng: khối bao vách hốc rồi khoét lòng hốc; hai đầu vuông (đầu phải nằm trên nắp: in úp mặt ngoài là mặt hướng lên)
    recess = bay_box()
    x0, x1, z0, z1 = BAY
    fill = bd.Pos((WALL - 0.5 + x0) / 2, (Y_BAY - WALL + D + 10.0) / 2, (z0 + z1) / 2) * bd.Box(x0 - WALL + 0.5, D + 10.0 - Y_BAY + WALL, z1 - z0 + 2 * WALL)
    fill_r = bd.Pos((x1 + W - WALL + 0.5) / 2, (Y_BAY - WALL + D + 10.0) / 2, (z0 + z1) / 2) * bd.Box(W - WALL + 0.5 - x1, D + 10.0 - Y_BAY + WALL, z1 - z0 + 2 * WALL)
    sh = (sh + (bay_box(WALL) & env) + (fill & env) + (fill_r & env)).cut(recess)   # đầu phải đổ đặc tới tấm nắp (in úp không treo)
    ports = [port(xc, zc, w, h, dep, fw, fh, wh)[0] for _, xc, zc, w, h, dep, fw, fh, wh in PORTS]
    ports += [loc * bd.Cylinder(1.7, 2 * WALL + 4.0) for loc in spk_screw_locs()]   # lỗ vít M3 cọc loa (ê-cu phía trong)
    holes = ports + ir_windows() + back_vents()
    blocks, fpc = display_blocks()
    adds = blocks + display_retainers()
    bridge = band(env, BRIDGE_T, BRIDGE_H, extra=4.0) - band(env, 0.5, BRIDGE_H + 1.0, extra=5.0)   # lùi 0,5 khỏi mặt ngoài
    adds.append(bridge - halfspace(bd.Vector(SEAM_X - 8.0, 0, 0), bd.Vector(1, 0, 0)))   # thân: dừng trước mặt ghép 8 (in đứng)
    adds.append(bridge & halfspace(bd.Vector(SEAM_X, 0, 0), bd.Vector(1, 0, 0)))         # phần của nắp
    adds += speaker_ring()
    adds += [lux_frame(), u_frame(on_face(*MIC), 14.3, 14.3, 4.0, t=K3)] + ir_parts()
    adds.append(floor())
    face = face_zone(2 * SEAM_BAND + 4.0)                                # mặt màn: khung kính đã dày 4
    adds.append(seam_ring(SEAM_T, SEAM_BAND, 0.0).cut(seam_keepout(env), face))   # vách dày 4 quanh mặt ghép (trần, lưng, vách trước dưới)
    wire = on_face(CX, (Z_LED0 + Z_LED1) / 2) * bd.Pos(0, 0, -5.0) * bd.Cylinder(1.5, 6.0, align=(bd.Align.CENTER, bd.Align.CENTER, bd.Align.MAX))
    s = sh.fuse(*adds)
    if len(s.solids()) != 1 or not s.is_valid:   # gộp nhiều khối một lần đôi khi hỏng (OCC): gộp lần lượt, sửa khối nếu cần
        s = sh
        for a in adds:
            nxt = s.fuse(a)
            s = nxt if nxt.is_valid else s.fix().fuse(a.fix())
    assert len(s.solids()) == 1 and s.is_valid, f"vỏ dựng hỏng khi gộp: {len(s.solids())} khối, hợp lệ {s.is_valid}"
    return safe_cut(s, [groove_clear(env), wire, *fpc] + holes, "rãnh / cáp FPC / cổng / hồng ngoại / khe lưng").clean()


def seam_ring(t_in, half, t_out=0.0, x_lo=None, x_hi=None):
    """Vành vách từ độ sâu t_out tới t_in (tính từ mặt ngoài) trong dải x quanh mặt ghép, chỉ các vách đứng (trên sàn)."""
    x_lo = SEAM_X - half if x_lo is None else x_lo
    x_hi = SEAM_X + half if x_hi is None else x_hi
    ring = cavity(t_out) - cavity(t_in) if t_out > 0 else body() - cavity(t_in)
    return ring & _xbox(x_lo, x_hi, -50, D + 50, Z_SK + PLUG, H + 50)


def seam_keepout(env):
    """Chỗ không được đắp vách / ngàm ở mặt ghép: cửa màn, lòng hốc cổng, rãnh LED."""
    win = at_face(S_MID, PCB_F + 0.2) * bd.extrude(bd.Rectangle(*WIN), PCB_F + 1.2)
    disp = at_face(S_MID, PCB_F - 0.1 + 3.0) * bd.Box(DPCB[0] + 2.0, DPCB[1] + 2.0, 6.0)          # mạch màn (trước mạch ≥ d 3,9)
    lux = on_face(*LUX) * bd.Pos(0, 0, -(WALL + 8.0)) * bd.Box(GY302[0] + 3.0, GY302[1] + 3.0, 16.0)   # mạch GY-302 + header
    return win + disp + lux + bay_box() + groove_clear(env)


def face_zone(width):
    """Lớp vách mặt màn quanh mặt ghép (s −6..128, sâu tới 5,5 sau mặt ngoài): không đắp vách / ngàm ở đây."""
    return at_face((-6.0 + 128.0) / 2, (5.5 - 15.0) / 2, SEAM_X - CX) * bd.Box(width, 134.0, 20.5)


def tongue_keepout():
    """Ngàm ở vách dừng tại mặt sàn (đoạn đáy chạy riêng trong tấm than) và tránh mặt màn (vách đó toàn cửa kính, khung, cung bo:
    chỉ để lại vụn mỏng). Ngàm chạy dọc trần, lưng, vách trước dưới, đáy; ngắt ở miệng hốc cổng (vách hốc 2,5 không đủ chỗ)."""
    return [_xbox(SEAM_X - 10, SEAM_X + 10, -50, D + 50, -10, Z_SK + PLUG + 0.5), face_zone(30.0)]


FLOOR_JOINT_Y = (13.0, 141.0)          # đoạn ngàm ngang đáy, giữa bề dày tấm than (z 0..4), cách mép tấm than ≥ 1,5


def tongue():
    """Gân giữa vách ở mặt ghép (thuộc nắp), cắm vào rãnh trên thân."""
    mid = SEAM_T / 2
    g = seam_ring(mid + TONGUE_W / 2, 0, mid - TONGUE_W / 2, SEAM_X - TONGUE_H, SEAM_X + 0.5)
    g = g.cut(seam_keepout(body()), *tongue_keepout())
    zc = Z_SK / 2
    return g + _xbox(SEAM_X - TONGUE_H, SEAM_X + 0.5, *FLOOR_JOINT_Y, zc - TONGUE_W / 2, zc + TONGUE_W / 2)


def tongue_groove():
    mid = SEAM_T / 2
    g = seam_ring(mid + TONGUE_W / 2 + GROOVE_CLR, 0, mid - TONGUE_W / 2 - GROOVE_CLR, SEAM_X - TONGUE_H - GROOVE_CLR, SEAM_X + 0.1)
    g = g.cut(seam_keepout(body()), *tongue_keepout())
    zc, y0, y1 = Z_SK / 2, *FLOOR_JOINT_Y
    return g + _xbox(SEAM_X - TONGUE_H - GROOVE_CLR, SEAM_X + 0.1, y0 - GROOVE_CLR, y1 + GROOVE_CLR,
                     zc - TONGUE_W / 2 - GROOVE_CLR, zc + TONGUE_W / 2 + GROOVE_CLR)


def _one(shape, what):
    solids = shape.solids()
    assert len(solids) == 1 and shape.is_valid, f"{what} dựng hỏng: {len(solids)} khối"
    return solids[0]


@memo
def body_part():
    """THÂN: vỏ + đáy phía trái mặt ghép, 4 trụ vít nắp, 2 khối rãnh mép trái bo full."""
    env = body()
    b = shell_full() & halfspace(bd.Vector(SEAM_X, 0, 0), bd.Vector(-1, 0, 0))
    bs, pilots = bosses()
    b = b.fuse(*[x & env for x in bs], *board_slots_body())
    b = _one(safe_cut(b, pilots + [tongue_groove()], "lỗ mồi vít nắp / rãnh ngàm").clean(), "thân")
    b.label, b.material, b.color = "body (shell + floor, one piece)", PETG, WHITE
    return b


@memo
def cover_part():
    """NẮP HÔNG PHẢI: phần vỏ phải mặt ghép (trọn bo R8, dải vát chân, cụm khe hông phải), gờ chặn mép phải màn, 2 khối rãnh mép
    phải bo full, 4 ống vít (lỗ M3 + hõm đầu vít) có chốt định vị Ø6 cắm vào hõm đầu trụ thân. Lỗ khoét trước khi gộp (OCC)."""
    env = body()
    c = shell_full() & halfspace(bd.Vector(SEAM_X, 0, 0), bd.Vector(1, 0, 0))   # gồm cả đoạn tấm than đáy (x 178..186): đoạn ngàm
    holes, tubes = [], []                                               # ngang đáy chạy trong đó; in úp nó nằm sát bàn, có support ngoài
    for y, z, r in BOSSES:
        ax = bd.Pos(SEAM_X, y, z) * bd.Rot(0, 90, 0)                      # cục bộ +z = +x
        h = [ax * zcyl(1.7, -SPIGOT_H - 1.0, 20.0), ax * zcyl(3.1, SCREW_SEAT, 20.0)]   # lỗ M3, hõm đầu vít tới cách mặt ghép 3
        holes += h
        tubes.append(((ax * (zcyl(r, 0.0, W - SEAM_X) + zcyl(SPIGOT_R, -SPIGOT_H, 0.0))) & env).cut(*h))
    c = _one(safe_cut(c, holes, "lỗ vít nắp"), "nắp (khoét lỗ)")
    xs0, xs1 = CX + DPCB[0] / 2 + 0.5, W - WALL + 0.5                    # gờ chặn mép phải mạch màn
    adds = [(at_face(S_MID, PCB_F + 0.75, (xs0 + xs1) / 2 - CX) * bd.Box(xs1 - xs0, DPCB[1] - 24.0, 1.7)) & env]
    adds += board_slots_cover(env) + tubes + [tongue()]
    f = c.fuse(*adds)
    if len(f.solids()) != 1 or not f.is_valid:
        f = c
        for a in adds:
            f = f.fuse(a)
    c = _one(f.clean(), "nắp")
    c.label, c.material, c.color = "right side cover", PETG, WHITE
    return c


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
    shell_dummy, ron = shell_and_gasket()
    return [body_part(), cover_part(), sensor_tray(), sensor_lid(), ron, logo()] + placeholders()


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


# ---- chi tiết in, đúng tư thế in trên Bambu A1 (PETG)
BODY_UP = (0.0, -90.0, 0.0)            # thân: hông trái nằm trên bàn, x hướng lên (như ảnh chủ nhà gửi)
COVER_DOWN = (0.0, 90.0, 0.0)          # nắp: mặt ngoài nằm trên bàn


def on_bed(shape, rot=(0.0, 0.0, 0.0)):
    """Quay (độ, quanh X, Y, Z) rồi đặt sát bàn in z = 0, tâm XY ở gốc."""
    s = bd.Rot(*rot) * shape
    bb = s.bounding_box()
    return bd.Pos(-(bb.min.X + bb.max.X) / 2, -(bb.min.Y + bb.max.Y) / 2, -bb.min.Z) * s


def _printed(shape, label, color, rot):
    out = on_bed(shape, rot)
    out.label, out.material, out.color = label, PETG, color
    return out


@model
def desk_body_print():
    """Thân một khối (vỏ + đáy + mọi ngàm), in đứng trên hông trái."""
    return _printed(body_part(), "body one piece (white), left side down", WHITE, BODY_UP)


@model
def desk_cover_print():
    """Nắp hông phải, mặt ngoài nằm trên bàn."""
    return _printed(cover_part(), "right side cover (white), outside down", WHITE, COVER_DOWN)


@model
def desk_sensor_box_print():
    """Hộp cảm biến: khay (đáy xuống bàn) và nắp (nằm phẳng) chung một bàn in."""
    t = on_bed(sensor_tray())
    lid = on_bed(sensor_lid())
    tb, lb = t.bounding_box(), lid.bounding_box()
    lid = bd.Pos(0, tb.max.Y - lb.min.Y + 8.0, 0) * lid
    t.label, t.material, t.color = "sensor box tray (black)", PETG, GRAPHITE
    lid.label, lid.material, lid.color = "sensor box lid (black)", PETG, GRAPHITE
    return bd.Compound(children=[t, lid], label="sensor box print")


@model
def desk_hub():
    shell, gasket = shell_and_gasket()
    return bd.Compound(children=[skirt(), shell, gasket, glass(), logo()], label="desk hub")


if __name__ == "__main__":
    desk_hub_assembly()
    desk_hub_section()
    for m in (desk_body_print, desk_cover_print, desk_sensor_box_print):
        m()
    h = desk_hub()
    bb = h.shape.bounding_box()
    print(f"bounds {bb.size.X:.1f} × {bb.size.Y:.1f} × {bb.size.Z:.1f} mm; D(z=Z_H0) = {D:.1f}")
