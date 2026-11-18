"""In lụa cấp bo, một mặt (mặt trước): logo, tên và phiên bản, thông số chính, nhãn cổng. Chủ nhà chọn in lụa một
mặt; khối mặt sau chỉ vẽ khi layout có BACK. Chạy: cad run scripts/silk.py [full|sensor]. Xoá mọi hình/chữ cấp bo trên F.SilkS và
B.SilkS rồi vẽ lại. Nhãn neo vào linh kiện hoặc pad (layout_<bo>.LABELS), đổi bố trí thì nhãn đi theo.
Không in dấu chứng nhận (CE/FCC...): bo chưa được chứng nhận.
"""
import math
import os
import sys
from cad import kicad_pcb
from kicode.board_types import BoardCircle, BoardSegment, BoardText
from kicode.geometry import Vector2
from kicode.proto.board.board_types_pb2 import BoardLayer
from kicode.proto.common.types import enums_pb2 as en
from kicode.util.units import from_mm

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import layout, pick  # noqa: E402
from logo import GAP, ICON, SUN_RAYS, TEXT, TEXT_H  # noqa: E402

B = pick()
L = layout(B)
board = kicad_pcb.read(B["pcb"])
parts = {p.ref: p for p in board.parts}
pads = {f"{p.part}.{p.number}": p for part in board.parts for p in part.pads}


def anchor(name):
    if isinstance(name, tuple):                # toạ độ tuyệt đối (x, y)
        return name
    if name in pads:
        return pads[name].at
    if name in parts:
        o = parts[name].outline
        xs, ys = [q[0] for q in o], [q[1] for q in o]
        return ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
    return None


def text(value, x, y, size, layer, angle=0.0, mirror=False, bold=False, halign=en.HorizontalAlignment.HA_CENTER):
    t = BoardText()
    t.layer = layer
    t.value = value
    t.position = Vector2.from_xy_mm(x, y)
    t.attributes.size = Vector2.from_xy_mm(size, size)
    t.attributes.stroke_width = from_mm(max(0.15, size * 0.15))
    t.attributes.bold = bold
    t.attributes.mirrored = mirror
    t.attributes.horizontal_alignment = halign
    t.attributes.vertical_alignment = en.VerticalAlignment.VA_CENTER
    if angle:
        t.attributes.angle = angle
    return t


def sun(cx, cy, size, layer, mirror=False):
    k = size / 24
    sx = -1 if mirror else 1

    def p(x, y):
        return Vector2.from_xy_mm(cx + sx * (x - 12) * k, cy + (y - 12) * k)

    w = from_mm(1.7 * k)
    ring = BoardCircle()
    ring.layer = layer
    ring.center, ring.radius_point = p(12, 12), p(16, 12)
    ring.attributes.stroke.width = w
    out = [ring]
    for a, c in SUN_RAYS:
        s = BoardSegment()
        s.layer = layer
        s.start, s.end = p(*a), p(*c)
        s.attributes.stroke.width = w
        out.append(s)
    return out


def line(a, c, layer, w=0.15):
    s = BoardSegment()
    s.layer = layer
    s.start, s.end = Vector2.from_xy_mm(*a), Vector2.from_xy_mm(*c)
    s.attributes.stroke.width = from_mm(w)
    return s


F, BK = BoardLayer.BL_F_SilkS, BoardLayer.BL_B_SilkS
items = []
# mặt trước: logo + tên bo
cx, cy = L.LOGO
items += sun(cx, cy, ICON, F)
items.append(text(TEXT, cx, cy + ICON / 2 + GAP + TEXT_H / 2, TEXT_H, F, bold=True))
for spec in L.LABELS:
    name, value, dx, dy, *rest = spec
    size = rest[0] if rest else 1.0
    angle = rest[1] if len(rest) > 1 else 0.0
    at = anchor(name)
    assert at, f"nhãn neo vào thứ không có trên bo: {name}"
    items.append(text(value, at[0] + dx, at[1] + dy, size, F, angle=angle))
for (x0, y0), (x1, y1) in getattr(L, "SILK_LINES", []):          # vạch đứt dải vách ngăn
    n = max(1, int(math.dist((x0, y0), (x1, y1)) // 3))
    for i in range(n):
        a = (x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)
        c = (x0 + (x1 - x0) * (i + 0.5) / n, y0 + (y1 - y0) * (i + 0.5) / n)
        items.append(line(a, c, F))
# mặt sau: chỉ in khi layout có BACK (mặc định không: in lụa một mặt cho gọn)
if getattr(L, "BACK", None):
    lx, ly, lsz = L.BACK["logo"]
    items += sun(lx, ly, lsz, BK, mirror=True)
    tx, ty, tsz = L.BACK["title"]
    items.append(text(TEXT, tx, ty, tsz, BK, mirror=True, bold=True))
    ix, iy, isz, step = L.BACK["info"]
    for i, row in enumerate(L.BACK["lines"]):
        items.append(text(row, ix, iy + i * step, isz, BK, mirror=True))

with kicad_pcb.edit(B["pcb"]) as b:
    old = [s for s in b.get_shapes() if s.layer in (F, BK)]
    old += [t for t in b.get_text() if isinstance(t, BoardText) and t.layer in (F, BK)]
    if old:
        b.remove_items(old)
    b.create_items(items)
print(B["key"], "silk items:", len(items))
