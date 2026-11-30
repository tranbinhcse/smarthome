"""Vỏ in 3D cho hai bo iNIX Smart REV C, lắp nổi trên trần: đế bắt vít lên trần, bo treo dưới đế trên trụ, nắp quay
xuống phòng mang lỗ cảm biến. In FDM bằng PETG, lớp 0,2 mm, đầu phun 0,4 mm.

Hệ toạ độ mô hình: X = x KiCad, Y = -y KiCad (như STEP của bo), Z: mặt dưới bo = 0, mặt linh kiện = 1,6, phòng ở +Z.
Lắp: (1) bắt đế lên trần; (2) đặt bo lên 4 trụ đế, vặn 4 trụ lục giác nhựa M3 đực-cái 30 mm qua lỗ bo vào ốc cấy
trên trụ (kẹp bo); (3) chụp nắp, 4 vít M3×6 đầu bằng qua mặt nắp vào đầu cái của trụ. Nhựa cả trụ và vít: lỗ gần
ăng-ten WiFi.

Kích thước bảng cắm và phụ kiện chưa đo thật (PLUGIN, PMS, SPEAKER): đo rồi sửa số, chạy lại. Buồng khói in
rời bằng nhựa đen (smoke_chamber_print, smoke_cap_print), cắm LED hồng ngoại 5 mm và photodiode 5 mm.

Check: cad model dfm "$ID" --build-volume 256x256x256
"""
import math
from pathlib import Path

import build123d as bd
from bd_materials import plastics
from bd_materials.processes import fdm
from cad import model, xbf

REF = Path(__file__).resolve().parent.parent / "ref"

WALL, FACE, BASE_T = 2.4, 2.4, 3.0
STANDOFF = 7.0          # đáy bo cách mặt đế: chân xuyên lỗ mặt dưới sâu nhất 4,4 mm (biến trở RV1)
SPACER = 30.0           # trụ lục giác M3 đực-cái 30 mm: kẹp bo, đầu cái nhận vít nắp
PAD = 1.0               # gờ dưới mặt nắp tựa đầu trụ
PCB_T = 1.6
CLR = 0.3               # khe lắp FDM
R_OUT = 5.0
Z_PCB = PCB_T
Z_FACE_IN = PCB_T + SPACER + PAD                 # 32,6
Z_FACE_OUT = Z_FACE_IN + FACE                    # 35,0
Z_BASE_TOP = -STANDOFF                           # -7
Z_BASE_BOT = Z_BASE_TOP - BASE_T                 # -10
DIVIDER_BOTTOM = Z_BASE_TOP + 3.5                # trên gờ định vị của đế (cao 3)

# phụ kiện (giả định, chưa đo): bảng cắm đứng (rộng dọc hàng chân, cao), PMS7003, buồng khói CBX, loa
PLUGIN = {"J2": (21.0, 18.0), "J3": (16.0, 13.0), "J7": (14.0, 14.0)}
PLUGIN_Z0 = 12.6        # mép dưới bảng cắm: đỉnh đế cắm 10,1 + nhựa hàng chân đực 2,5
PMS = (48.0, 37.0, 12.0)
SMOKE_D, SMOKE_H = 42.0, 15.0  # buồng khói cao 15 mm (chủ nhà chốt); in rời (nhựa đen mờ), cắm vào vòng giữ trên mặt trong nắp
SMOKE_RING_H = 5.0              # vòng giữ thấp: ống ngắm LED/photodiode nằm dưới vòng
OPT_Z = 9.0                     # mặt phẳng quang, tính từ mặt áp nắp
LED_ANGLE, PD_ANGLE = 0.0, 135.0   # trục LED và photodiode lệch 135°: tán xạ thuận 45°, không nhìn thẳng nhau
VANES = 24
SPEAKER_D, SPEAKER_H = 40.0, 6.0
PETG = plastics.petg(process=fdm(layer_height_mm=0.2))

# logo theo landing (landing/index.html): mặt trời viewBox 24 nét 1,7, chữ Be Vietnam Pro SemiBold; xếp chồng như logo
# in lụa trên bo. Chủ nhà in lụa logo lên mặt nắp sau khi in 3D: mô hình không khắc, chỉ vẽ lớp mực mỏng để xem và xuất
# file vẽ 1:1 (sensor_logo_art, full_logo_art -> DXF, SVG) cho thợ in lụa.
FONT = str(Path(__file__).resolve().parent.parent / "fonts" / "BeVietnamPro-SemiBold.ttf")
SUN_RAYS = [((12, 2), (12, 4)), ((12, 20), (12, 22)), ((4.9, 4.9), (6.3, 6.3)), ((17.7, 17.7), (19.1, 19.1)),
            ((2, 12), (4, 12)), ((20, 12), (22, 12)), ((4.9, 19.1), (6.3, 17.7)), ((17.7, 6.3), (19.1, 4.9))]
INK_T = 0.02            # lớp mực in lụa, chỉ để xem
AMBER, INK = "#f6b93b", "#1e293b"


def P(x, y, z=0.0):
    return bd.Pos(x, -y, z)


def box(x0, y0, x1, y1, z0, z1):
    return P((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * bd.Box(x1 - x0, y1 - y0, z1 - z0)


def rbox(x0, y0, x1, y1, r, z0, z1):
    return P((x0 + x1) / 2, (y0 + y1) / 2, z0) * bd.extrude(bd.RectangleRounded(x1 - x0, y1 - y0, r), z1 - z0)


def cyl(x, y, r, z0, z1):
    return P(x, y, (z0 + z1) / 2) * bd.Cylinder(r, z1 - z0)


def slot(x0, y0, x1, y1, z0, z1):
    """Khe tròn đầu, trục dài theo cạnh dài của khung."""
    w, h = x1 - x0, y1 - y0
    sk = bd.SlotOverall(max(w, h), min(w, h), rotation=0 if w >= h else 90)
    return P((x0 + x1) / 2, (y0 + y1) / 2, z0) * bd.extrude(sk, z1 - z0)


def slot_field(x0, y0, x1, y1, z0, z1, w=2.0, pitch=4.0):
    """Hàng khe dọc theo y KiCad trong khung (x0, y0, x1, y1)."""
    n = int((x1 - x0 - w) // pitch) + 1
    start = (x0 + x1) / 2 - (n - 1) * pitch / 2
    return [slot(start + i * pitch - w / 2, y0, start + i * pitch + w / 2, y1, z0, z1) for i in range(n)]


def grille(x, y, r, z0, z1, d=2.0, pitch=3.5):
    out, row = [], 0
    yy = -r
    while yy <= r:
        off = pitch / 2 if row % 2 else 0
        xx = -r + off
        while xx <= r:
            if (xx * xx + yy * yy) ** 0.5 + d / 2 <= r:
                out.append(cyl(x + xx, y + yy, d / 2, z0, z1))
            xx += pitch
        yy += pitch * 0.866
        row += 1
    return out


def logo_faces(c, placed=True):
    """(mặt trời, chữ) dạng phác 2D trên z = 0: đặt vào tâm logo trên mặt nắp (kiểm nằm gọn vùng trống), hoặc quanh gốc
    toạ độ cho file vẽ."""
    cx, cy, icon, size = c["logo"]
    k, w = icon / 24, 1.7 * icon / 24
    sun = bd.Circle(4 * k + w / 2) - bd.Circle(4 * k - w / 2)
    for (x0, y0), (x1, y1) in SUN_RAYS:
        ang = math.degrees(math.atan2(-(y1 - y0), x1 - x0))
        sun += (bd.Pos(((x0 + x1) / 2 - 12) * k, -((y0 + y1) / 2 - 12) * k) * bd.Rot(0, 0, ang)
                * bd.SlotOverall(math.dist((x0, y0), (x1, y1)) * k + w, w))
    text = bd.Text("iNIX Smart", font_size=size, font_path=FONT, align=(bd.Align.CENTER, bd.Align.CENTER))
    tb = text.bounding_box()
    gap = icon / 6                               # xếp chồng như logo in lụa trên bo: mặt trời trên, chữ dưới
    top = (icon + gap + tb.size.Y) / 2
    at = P(cx, cy) if placed else bd.Pos(0, 0)
    sun = at * bd.Pos(0, top - icon / 2) * sun
    text = at * bd.Pos(-(tb.min.X + tb.max.X) / 2, top - icon - gap - tb.max.Y) * text
    if not placed:
        return sun, text
    bb = (sun + text).bounding_box()
    a0, a1, b0, b1 = c["logo_area"]
    assert a0 <= bb.min.X and bb.max.X <= a1 and b0 <= -bb.max.Y and -bb.min.Y <= b1, (
        f"logo {bb.min.X:.1f}..{bb.max.X:.1f} × {-bb.max.Y:.1f}..{-bb.min.Y:.1f} tràn vùng trống {c['logo_area']}")
    return sun, text


def chamber_body():
    """Thân buồng khói, tư thế in: đĩa áp nắp nằm trên bàn (z = 0), lớn dần về phía bo. Vách mê cung xiên chắn sáng
    nhưng cho khói lọt; hai ống ngắm có khẩu độ 3 mm cho LED hồng ngoại 5 mm và photodiode 5 mm (cắm từ ngoài vào, gờ
    đèn tựa miệng ống); bẫy sáng chữ V đối diện LED. Tâm buồng ở gốc toạ độ."""
    R, H = SMOKE_D / 2, SMOKE_H
    body = bd.Pos(0, 0, 0.8) * bd.Cylinder(R, 1.6)
    keep_out = (LED_ANGLE, PD_ANGLE, LED_ANGLE + 180)
    for i in range(VANES):
        a = i * 360 / VANES
        if any(abs((a - k + 180) % 360 - 180) < 11 for k in keep_out):
            continue
        body += bd.Rot(0, 0, a) * bd.Pos(R - 2.8, 0, 1.6 + (H - 3.2) / 2) * bd.Rot(0, 0, 40) * bd.Box(0.9, 7.0, H - 3.2)
    trap = LED_ANGLE + 180                                            # bẫy sáng: hai tấm chữ V hứng tia LED
    for side in (-1, 1):
        body += (bd.Rot(0, 0, trap) * bd.Pos(R - 4.5, side * 2.2, 1.6 + (H - 3.2) / 2) * bd.Rot(0, 0, side * 35)
                 * bd.Box(6.0, 0.9, H - 3.2))
    for ang in (LED_ANGLE, PD_ANGLE):                                 # ống ngắm: khối đứng từ bàn in, lỗ ngang
        body += bd.Rot(0, 0, ang) * bd.Pos((10 + R + 2) / 2, 0, (OPT_Z + 4) / 2) * bd.Box(R + 2 - 10, 8.0, OPT_Z + 4)
    for ang in (LED_ANGLE, PD_ANGLE):
        body -= bd.Rot(0, 0, ang) * bd.Pos((14 + R + 3) / 2, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(2.6, R + 3 - 14)
        body -= bd.Rot(0, 0, ang) * bd.Pos(11.5, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(1.5, 6.0)
    body.label, body.material = "smoke chamber", PETG
    body.color = "#1b1b1b"
    return body


def chamber_cap(D=SMOKE_D, notch=True):
    """Nắp đáy buồng (phía bo), tư thế in: đĩa Ø(D + 3,2) + gờ ôm ngoài đỉnh vách; notch: khoét chỗ hai ống ngắm
    (buồng nhỏ của vỏ cảm biến có ống ở đầu kia, không khoét)."""
    R = D / 2
    cap = bd.Pos(0, 0, 0.8) * bd.Cylinder(R + 1.6, 1.6)
    cap += bd.Pos(0, 0, 1.6 + 1.0) * bd.Cylinder(R + 1.6, 2.0) - bd.Pos(0, 0, 1.6 + 1.0) * bd.Cylinder(R + CLR / 2, 2.2)
    for ang in (LED_ANGLE, PD_ANGLE) if notch else ():
        cap -= bd.Rot(0, 0, -ang) * bd.Pos(R + 1, 0, 2.6) * bd.Box(6, 9, 2.4)
    cap.label, cap.material = "smoke chamber cap", PETG
    cap.color = "#1b1b1b"
    return cap


def chamber_installed(c):
    """Thân + nắp đáy + LED + photodiode, đặt vào nắp vỏ (lật úp: đĩa áp mặt trong nắp)."""
    x, y, _ = c["smoke"]
    at = P(x, y, Z_FACE_IN - 0.05) * bd.Rot(180, 0, 0)          # khe 0,05 với mặt nắp
    body = at * chamber_body()
    cap = at * bd.Pos(0, 0, SMOKE_H) * bd.Rot(180, 0, 0) * chamber_cap()        # đĩa nắp tựa đỉnh vách
    out = [body, cap]
    for ang, name, color in ((LED_ANGLE, "IR LED 940nm", "#d8e6f2"), (PD_ANGLE, "photodiode PD333", "#101010")):
        R = SMOKE_D / 2
        part = at * bd.Rot(0, 0, ang) * bd.Pos(14 + 4.3, 0, OPT_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(2.5, 8.6)
        part.label, part.color = name, color
        out.append(part)
    body.label, body.color, body.material = "smoke chamber", "#1b1b1b", PETG
    cap.label, cap.color, cap.material = "smoke chamber cap", "#1b1b1b", PETG
    return out


def silk_print(c):
    """Lớp mực in lụa trên mặt nắp (chỉ để xem, không in 3D): mặt trời hổ phách, chữ đậm."""
    out = []
    for face, name, color in zip(logo_faces(c), ("logo sun", "logo text"), (AMBER, INK)):
        part = bd.Pos(0, 0, Z_FACE_OUT) * bd.extrude(face, INK_T)
        part.label, part.color = f"{c['name']} silk {name}", color
        out.append(part)
    return out


def logo_art(c):
    """Logo 2D 1:1 quanh gốc toạ độ, mm: file vẽ cho thợ in lụa."""
    sun, text = logo_faces(c, placed=False)
    sun.label, sun.color = "sun", AMBER
    text.label, text.color = "iNIX Smart", INK
    return bd.Compound(children=[sun, text], label=c["name"] + " logo art")


def inner(c):
    x0, y0, x1, y1 = c["board"]
    g = c["gap"]
    bottom = y1 + g["bottom"] + (WALL + c["bay"] if c["bay"] else 0)
    return x0 - g["left"], y0 - g["top"], x1 + g["right"], bottom


def divider_y(c):
    return c["board"][3] + c["gap"]["bottom"]


def wall_cut(c, side, a0, a1, z0, z1):
    """Ô cắt xuyên vách bên (top/bottom/left/right theo KiCad), từ a0 tới a1 dọc vách."""
    ix0, iy0, ix1, iy1 = inner(c)
    t = WALL + 1
    if side == "top":
        return box(a0, iy0 - t, a1, iy0 + 0.5, z0, z1)
    if side == "bottom":
        return box(a0, iy1 - 0.5, a1, iy1 + t, z0, z1)
    if side == "left":
        return box(ix0 - t, a0, ix0 + 0.5, a1, z0, z1)
    return box(ix1 - 0.5, a0, ix1 + t, a1, z0, z1)


def cover_shape(c):
    ix0, iy0, ix1, iy1 = inner(c)
    body = rbox(ix0 - WALL, iy0 - WALL, ix1 + WALL, iy1 + WALL, R_OUT, Z_BASE_TOP, Z_FACE_OUT)
    top = body.faces().sort_by(bd.Axis.Z)[-1]
    body = bd.chamfer(top.edges(), 1.0)
    body -= rbox(ix0, iy0, ix1, iy1, R_OUT - WALL, Z_BASE_TOP - 1, Z_FACE_IN)

    adds, cuts = [], []
    through = (Z_FACE_IN - 1, Z_FACE_OUT + 1)
    for x, y in c["holes"]:                      # vít nắp vào đầu cái trụ lục giác
        adds.append(cyl(x, y, 4.0, Z_FACE_IN - PAD, Z_FACE_IN + 0.01))
        cuts.append(cyl(x, y, 1.7, Z_FACE_IN - PAD - 1, Z_FACE_OUT + 1))
        cuts.append(P(x, y, Z_FACE_OUT - 0.75) * bd.Cone(1.7, 3.4, 1.7))
    for x, y, d, depth in c["tubes"]:            # ống dẫn: LED IR, mắt thu IR, ống dẫn sáng BH1750
        adds.append(cyl(x, y, d / 2 + 1.2, Z_FACE_IN - depth, Z_FACE_IN + 0.01))
        cuts.append(cyl(x, y, d / 2, Z_FACE_IN - depth - 1, Z_FACE_OUT + 1))
    for area in c["slots"]:                      # khe gió mặt nắp
        cuts += slot_field(*area, *through)
    for x, y, r in c["grilles"]:                 # lưới lỗ: micro, loa
        cuts += grille(x, y, r, *through, d=1.5 if r < 6 else 2.0, pitch=2.4 if r < 6 else 3.5)
    for x, y, d, h in c["rings"]:                # vòng giữ loa / buồng khói, 4 khe cho khói vào sườn buồng
        ring = cyl(x, y, d / 2 + CLR + 1.6, Z_FACE_IN - h, Z_FACE_IN + 0.01) - cyl(x, y, d / 2 + CLR, Z_FACE_IN - h - 1, Z_FACE_IN + 1)
        if c.get("smoke") and (x, y) == c["smoke"][:2]:     # khe vòng đúng chỗ hai ống ngắm (buồng lật úp: góc đổi dấu)
            for a in (-LED_ANGLE, -PD_ANGLE):
                ring -= P(x, y, Z_FACE_IN - h / 2) * bd.Rot(0, 0, a) * bd.Box(d + 10, 10, h + 2)
        adds.append(ring)
    if c.get("smoke"):                           # vành khe quanh buồng khói, chừa ống và lưới gần đó
        x, y, _ = c["smoke"]
        rc = SMOKE_D / 2 + CLR + 2.4 + 2.0
        busy = ([(tx, ty, d / 2 + 1.2) for tx, ty, d, _ in c["tubes"]] + [(gx, gy, r) for gx, gy, r in c["grilles"]]
                + [(hx, hy, 4.0) for hx, hy in c["holes"]]
                + [(rx, ry, rd / 2 + CLR + 1.6) for rx, ry, rd, _ in c["rings"] if (rx, ry) != (x, y)])
        dy = divider_y(c)
        lo, hi = (iy0, dy) if y < dy else (dy + WALL, iy1)              # ngăn chứa buồng khói
        boxes = []
        if c.get("pms"):
            px, py = c["pms"]
            boxes.append((px - CLR - 1.6, py - CLR - 1.6, px + PMS[0] + CLR + 1.6, py + PMS[1] + CLR + 1.6))

        def free(qx, qy):
            return (ix0 + 2 < qx < ix1 - 2 and lo + 2 < qy < hi - 2
                    and not any(math.dist((qx, qy), (bx, by)) < br + 2 for bx, by, br in busy)
                    and not any(b0 - 2 < qx < b2 + 2 and b1 - 2 < qy < b3 + 2 for b0, b1, b2, b3 in boxes))
        for i in range(24):
            a = math.radians(i * 15)
            ends = [(x + r * math.cos(a), y - r * math.sin(a)) for r in (rc - 2, rc, rc + 2)]
            if not all(free(*q) for q in ends):
                continue
            cuts.append(P(x, y, Z_FACE_IN + FACE / 2) * bd.Rot(0, 0, i * 15) * bd.Pos(rc, 0, 0)
                        * bd.extrude(bd.SlotOverall(4.0, 2.0), FACE + 2, both=True))
    if c.get("pms"):                             # 4 kẹp góc giữ PMS7003 áp mặt nắp
        x0, y0 = c["pms"]
        L, W, H = PMS
        a0, b0, a1, b1 = x0 - CLR, y0 - CLR, x0 + L + CLR, y0 + W + CLR
        for cx, cy, sx, sy in ((a0, b0, -1, -1), (a1, b0, 1, -1), (a0, b1, -1, 1), (a1, b1, 1, 1)):
            z0 = Z_FACE_IN - H + 2
            adds.append(box(min(cx, cx + sx * 1.6), min(cy, cy - sy * 8), max(cx, cx + sx * 1.6), max(cy, cy - sy * 8), z0, Z_FACE_IN + 0.01))
            adds.append(box(min(cx, cx - sx * 8), min(cy, cy + sy * 1.6), max(cx, cx - sx * 8), max(cy, cy + sy * 1.6), z0, Z_FACE_IN + 0.01))
    if c["bay"]:                                 # vách ngăn bo / ngăn phụ, khe cáp ở mép đế
        dy = divider_y(c)
        adds.append(box(ix0 - 0.01, dy, ix1 + 0.01, dy + WALL, DIVIDER_BOTTOM, Z_FACE_IN + 0.01))
        n0, n1, nz = c["divider_notch"]
        cuts.append(box(n0, dy - 1, n1, dy + WALL + 1, DIVIDER_BOTTOM - 1, nz))
    if c.get("partition"):                       # vách nhiệt giữa nửa cảm biến và nửa âm thanh
        px = c["partition"]
        adds.append(box(px - WALL / 2, iy0 - 0.01, px + WALL / 2, divider_y(c) + 0.01, Z_PCB + 1.0, Z_FACE_IN + 0.01))
    for side, a0, a1, z1 in c["u_slots"]:        # khe chữ U hở phía đế: USB-C, jack (lồi qua mép bo)
        cuts.append(wall_cut(c, side, a0, a1, Z_BASE_TOP - 1, z1))
    for side, a0, a1, z0, z1 in c["wall_vents"]:
        n = int((a1 - a0 - 2) // 5) + 1
        for i in range(n):
            a = a0 + 1 + i * 5
            cuts.append(wall_cut(c, side, a, a + 2, z0, z1))

    body = body.fuse(*adds).clean()
    body = body.cut(*cuts).clean()
    body.label = c["name"] + " cover"
    body.color = "#efeee9"
    body.material = PETG
    return body


def base_shape(c):
    ix0, iy0, ix1, iy1 = inner(c)
    body = rbox(ix0 - WALL, iy0 - WALL, ix1 + WALL, iy1 + WALL, R_OUT, Z_BASE_BOT, Z_BASE_TOP)
    o = CLR
    rim = (rbox(ix0 + o, iy0 + o, ix1 - o, iy1 - o, R_OUT - WALL - o, Z_BASE_TOP - 0.01, Z_BASE_TOP + 3)
           - rbox(ix0 + o + 2, iy0 + o + 2, ix1 - o - 2, iy1 - o - 2, max(R_OUT - WALL - o - 2, 0.5), Z_BASE_TOP - 1, Z_BASE_TOP + 4))
    adds = [rim] + [cyl(x, y, 3.5, Z_BASE_TOP - 0.01, 0) for x, y in c["holes"]]
    cuts = [cyl(x, y, 2.0, -6.0, 1) for x, y in c["holes"]]          # lỗ ốc cấy nhiệt M3 (Ø4,0 × 6)
    for x, y in c["ceiling"]:                                        # vít trần Ø4, đầu bằng chìm mặt trong
        cuts.append(cyl(x, y, 2.25, Z_BASE_BOT - 1, Z_BASE_TOP + 1))
        cuts.append(P(x, y, Z_BASE_TOP - 1.0) * bd.Cone(2.25, 4.4, 2.1))
    for area in c["cable"]:                                          # lỗ luồn dây từ trần
        cuts.append(slot(*area, Z_BASE_BOT - 1, Z_BASE_TOP + 4))
    body = body.fuse(*adds).clean().cut(*cuts).clean()
    body.label = c["name"] + " base"
    body.color = "#3b4045"
    body.material = PETG
    return body


def extras(c):
    """Vật giữ chỗ để kiểm va chạm: bảng cắm đứng, trụ lục giác, phụ kiện, tản nhiệt. Không in."""
    out = []
    for ref, (x, y, n) in c["plugins"].items():
        w, h = PLUGIN[ref]
        mid = y + (n - 1) * 2.54 / 2
        out.append((f"{ref} plug-in board", box(x - 3, mid - w / 2, x + 3, mid + w / 2, PLUGIN_Z0, PLUGIN_Z0 + h), "#2f6f3e"))
    for x, y in c["holes"]:
        out.append(("hex spacer", P(x, y, Z_PCB + SPACER / 2) * bd.extrude(bd.RegularPolygon(5.5 / 3 ** 0.5, 6), SPACER / 2, both=True), "#d8d2c0"))
    if c.get("pms"):
        x0, y0 = c["pms"]
        out.append(("PMS7003", box(x0, y0, x0 + PMS[0], y0 + PMS[1], Z_FACE_IN - PMS[2], Z_FACE_IN), "#9aa3ad"))
    x, y = c["speaker"]
    out.append(("speaker", cyl(x, y, SPEAKER_D / 2, Z_FACE_IN - SPEAKER_H, Z_FACE_IN), "#555555"))
    for name, (x0, y0, x1, y1, z0, z1) in c.get("blocks", {}).items():
        out.append((name, box(x0, y0, x1, y1, z0, z1), "#7d8590"))
    parts = []
    for name, shape, color in out:
        shape.label, shape.color = name, color
        parts.append(shape)
    return parts


def assembly(c, base, cover):
    board = xbf.read(str(REF / c["xbf"]))
    board.label = "board"
    return bd.Compound(children=[base.shape, board, *extras(c), cover.shape, *silk_print(c), *chamber_installed(c)],
                       label=c["name"] + " enclosure")


def printable(shape, flip):
    s = bd.Rot(180, 0, 0) * shape if flip else shape
    s.label, s.color, s.material = shape.label, shape.color, shape.material
    return s


# ---- bo đầy đủ 150 × 100 (x 50..200, y 50..150)
FULL = {
    "name": "full", "xbf": "node.xbf",
    "board": (50.0, 50.0, 200.0, 150.0),
    "holes": [(54.0, 54.0), (196.0, 54.0), (54.0, 146.0), (196.0, 146.0)],
    "gap": {"top": 1.0, "left": 1.0, "right": 10.0, "bottom": 8.0},  # phải: rãnh dây loa và 36 V vào cọc vít
    "bay": 52.0,                                                      # ngăn phụ: PMS7003, buồng khói (chừa vành khe), loa
    "divider_notch": (60.0, 130.0, 14.0),
    "partition": 107.0,
    "plugins": {"J2": (90.0, 100.0, 4), "J3": (70.0, 86.0, 4), "J7": (80.0, 80.0, 6)},
    "tubes": [(52.5, 131.0, 5.4, 8.0), (52.5, 110.0, 5.4, 8.0),       # LED IR
              (97.0, 98.0, 6.4, 2.0),                                 # mắt thu IR: ống ngắn, sát bảng SCD41
              (80.0, 104.0, 3.2, Z_FACE_IN - 4.0)],                   # BH1750
    "slots": [(84.0, 92.0, 91.5, 115.0), (65.5, 81.0, 74.5, 98.0),   # SCD41, SGP41
              (114.0, 60.0, 162.0, 102.0), (114.0, 124.0, 186.0, 148.0)],   # nhiệt ampli, hạ áp
    "grilles": [(80.0, 86.4, 4.5), (176.0, 186.4, 17.0)],             # micro, loa
    "smoke": (128.0, 186.4, 0),
    "rings": [(128.0, 186.4, SMOKE_D, SMOKE_RING_H), (176.0, 186.4, SPEAKER_D, 5.0)],
    "pms": (55.0, 167.9),
    "speaker": (176.0, 186.4),
    "logo": (75.0, 186.4, 12.0, 8.5), "logo_area": (51.5, 98.5, 172.0, 202.0),    # mặt nắp trên PMS7003
    "u_slots": [("top", 59.0, 71.0, 7.0),                             # USB-C
                ("left", 93.3, 106.7, 8.5)],                          # jack IR
    "wall_vents": [("top", 115.0, 195.0, 3.0, 13.0), ("right", 56.0, 80.0, 3.0, 13.0),
                   ("right", 124.0, 148.0, 3.0, 13.0),                # thoát nhiệt sát mặt bo (phía trần)
                   ("bottom", 55.0, 103.0, Z_FACE_IN - 12.0, Z_FACE_IN - 1.0),   # cửa gió PMS7003
                   ("left", 169.0, 206.0, Z_FACE_IN - 12.0, Z_FACE_IN - 1.0)],
    "ceiling": [(70.0, 80.0), (185.0, 80.0), (70.0, 200.0), (190.0, 172.0)],
    "cable": [(202.0, 95.0, 208.0, 125.0), (70.0, 151.5, 100.0, 156.5)],
    "blocks": {"TPA3251 heatsink": (142.0, 75.0, 154.0, 97.0, 3.3, 15.0),   # trên đệm tản nhiệt 0,5 mm
               "SRX882S": (52.0, 118.0, 88.0, 122.0, 3.0, 16.0), "STX882": (88.5, 118.3, 101.5, 124.5, 3.0, 16.0)},
}


@model
def full_cover():
    return cover_shape(FULL)


@model
def full_base():
    return base_shape(FULL)


@model
def full_cover_print():
    return printable(full_cover().shape, flip=True)


@model
def full_logo_art():
    return logo_art(FULL)


@model
def smoke_chamber_print():
    return chamber_body()


@model
def smoke_cap_print():
    return chamber_cap()


@model
def full_assembly():
    return assembly(FULL, full_base(), full_cover())


if __name__ == "__main__":
    full_assembly()
    full_cover_print()
    full_logo_art()
    smoke_chamber_print()
    smoke_cap_print()
