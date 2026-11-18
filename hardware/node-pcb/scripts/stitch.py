"""Via khâu GND: lưới 4 mm trong bo, nối mảng đồng mặt trên xuống mặt dưới. Chạy: cad run scripts/stitch.py [full|sensor]

Bỏ chỗ nằm trong khung linh kiện, gần đường/via mạng khác, trong vùng cấm ăng-ten, dưới logo. Bước 4 mm < λ/10 ở
2,4 GHz trên FR-4 (~6 mm). Chạy lại không thêm via trùng. layout_<bo>.STITCH_EXTRA: chỗ khâu thêm (đảo đồng DRC báo).
"""
import math
import os
import sys
from cad import kicad_pcb
from kicode.board_types import Via
from kicode.geometry import Vector2
from kicode.util.units import from_mm

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import inside, layout, pick  # noqa: E402
from cad.kicad_pcb import inside as in_poly  # noqa: E402
from logo import box as logo_box  # noqa: E402

B = pick()
L = layout(B)
STEP = 4.0
VIA_D, VIA_DRILL, CLEAR = 0.6, 0.3, 0.3
k0, k1, k2, k3 = L.ANT_KEEPOUT
KEEPOUT = [(k0 - 1, k1 - 1, k2 + 1, k3 + 1), logo_box(L)]
if getattr(L, "BACK", None):                         # khối chữ in lụa mặt sau: via không đục vào chữ
    ix, iy, isz, step = L.BACK["info"]
    KEEPOUT.append((ix - 11, iy - 1.5, ix + 11, iy + step * len(L.BACK["lines"])))


def seg_dist(p, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / ((dx * dx + dy * dy) or 1)))
    return math.dist(p, (a[0] + t * dx, a[1] + t * dy))


board = kicad_pcb.read(B["pcb"])
boxes = []
for part in board.parts:
    xs = [x for x, _ in part.outline] + [pad.at[0] for pad in part.pads]
    ys = [y for _, y in part.outline] + [pad.at[1] for pad in part.pads]
    boxes.append((min(xs) - 0.6, min(ys) - 0.6, max(xs) + 0.6, max(ys) + 0.6))
tracks = [(t.points, t.width) for t in board.tracks if t.net != "GND"]
vias = [(v.at, v.diameter) for v in board.vias if v.net != "GND"]
gnd_vias = [v.at for v in board.vias if v.net == "GND"]
pads = [(pad.at, pad.net) for part in board.parts for pad in part.pads]


def clear(p):
    return (not any(seg_dist(p, a, b) < w / 2 + VIA_D / 2 + CLEAR for pts, w in tracks for a, b in zip(pts, pts[1:]))
            and not any(math.dist(p, at) < d / 2 + VIA_D / 2 + CLEAR for at, d in vias))


spots = []
y = B["y0"] + 2
while y <= B["y1"] - 2:
    x = B["x0"] + 2
    while x <= B["x1"] - 2:
        p = (x, y)
        if (inside(B, x, y, margin=1.5)
                and not any(a <= x <= c and b <= y <= d for a, b, c, d in KEEPOUT + boxes)
                and clear(p) and not any(math.dist(p, at) < 0.1 for at in gnd_vias)):
            spots.append(p)
        x += STEP
    y += STEP
for p in L.STITCH_EXTRA:
    assert clear(p) and not any(math.dist(p, at) < 1.8 for at, net in pads if net != "GND"), f"chỗ khâu {p} chạm đồng mạng khác"
    if not any(math.dist(p, at) < 0.1 for at in gnd_vias):
        spots.append(p)

with kicad_pcb.edit(B["pcb"]) as b:
    gnd = next(net for net in b.get_nets() if net.name == "GND")
    new = []
    for x, y in spots:
        v = Via()
        v.position = Vector2.from_xy_mm(x, y)
        v.diameter = from_mm(VIA_D)
        v.drill_diameter = from_mm(VIA_DRILL)
        v.net = gnd
        new.append(v)
    if new:
        b.create_items(new)
    b.refill_zones()
print(B["key"], "added", len(spots), "GND stitching vias")


# Lượt 2: mảng đồng GND (hai mặt) không có via/chân xuyên lỗ nào (đảo, DRC báo thiếu nối) -> đặt via vào chỗ rộng nhất
def edge_dist(p, poly):
    return min(seg_dist(p, a, b) for a, b in zip(poly, poly[1:] + poly[:1]))


board = kicad_pcb.read(B["pcb"])
tracks = [(t.points, t.width) for t in board.tracks if t.net != "GND"]
vias = [(v.at, v.diameter) for v in board.vias if v.net != "GND"]
links = [v.at for v in board.vias if v.net == "GND"] + [p.at for part in board.parts for p in part.pads if p.net == "GND" and p.drill]
pad_at = [p.at for part in board.parts for p in part.pads]
extra = []
for z in board.zones:
    if z.net != "GND":
        continue
    for poly in z.fills:
        if any(in_poly(a, poly) for a in links):
            continue
        xs, ys = [q[0] for q in poly], [q[1] for q in poly]
        best = None
        y = min(ys)
        while y <= max(ys):
            x = min(xs)
            while x <= max(xs):
                if (in_poly((x, y), poly) and not any(math.dist((x, y), a) < 0.9 for a in pad_at)
                        and clear((x, y))):                     # cả hai mặt: via xuyên qua mặt dưới
                    d = edge_dist((x, y), poly)
                    if d >= VIA_D / 2 + 0.05 and (best is None or d > best[0]):
                        best = (d, (x, y))
                x += 0.1
            y += 0.1
        if best:
            extra.append(best[1])
if extra:
    with kicad_pcb.edit(B["pcb"]) as b:
        gnd = next(net for net in b.get_nets() if net.name == "GND")
        new = []
        for x, y in extra:
            v = Via()
            v.position = Vector2.from_xy_mm(round(x, 2), round(y, 2))
            v.diameter = from_mm(VIA_D)
            v.drill_diameter = from_mm(VIA_DRILL)
            v.net = gnd
            new.append(v)
        b.create_items(new)
        b.refill_zones()
print(B["key"], "island vias", len(extra), [(round(x, 2), round(y, 2)) for x, y in extra])
