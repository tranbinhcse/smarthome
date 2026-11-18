"""Xếp linh kiện theo scripts/layout_<bo>.py. Chạy: cad run scripts/place.py [full|sensor]

Mỗi linh kiện đặt ở vị trí tuyệt đối (chạy lại không đổi gì). Khung module cắm (bảng nằm cao 8,5 mm, bảng đứng,
thân DevKit, tản nhiệt ampli) vẽ lên Dwgs.User để soát va chạm và làm vỏ; kích thước khung là ước lượng, đối chiếu
bảng thật. Cuối script soát: khung chồng khung, khung đè linh kiện xuyên lỗ, khung ra ngoài bo.
"""
import math
import os
import sys
from cad import kicad_pcb
from kicode.board_types import BoardRectangle, BoardText
from kicode.geometry import Angle, Vector2
from kicode.proto.board.board_types_pb2 import BoardLayer
from kicode.util.units import from_mm

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import inside, layout, pick  # noqa: E402

B = pick()
L = layout(B)
POS = L.POS
DEVKIT = (-1.27, -8.0, 24.13, 54.87)   # thân DevKit so với chân 1, cao 8,5 mm
TALL = ("J", "D1", "D2", "U2", "RV1", "H", "C12", "C13", "C14", "C16", "C17", "C18", "L")


def rot(x, y, deg):
    """Hệ y xuống của KiCad: góc dương quay ngược chiều kim đồng hồ trên màn hình."""
    c, s = math.cos(math.radians(deg)), math.sin(math.radians(deg))
    return x * c + y * s, -x * s + y * c


def box(ref, x0, y0, x1, y1):
    px, py, deg = POS[ref]
    pts = [rot(x, y, deg) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]
    return [(px + a, py + b) for a, b in pts]


def envelopes(span):
    out = {"U1": ("DevKit", box("U1", *DEVKIT), True)}
    for ref, (name, length, d0, d1, lying) in L.ENVELOPE.items():
        mid = span[ref] / 2
        out[ref] = (name, box(ref, d0, mid - length / 2, d1, mid + length / 2), lying)
    for name, (x0, y0, x1, y1) in L.ELEVATED.items():
        out[name] = (name, [(x0, y0), (x1, y0), (x1, y1), (x0, y1)], True)
    return out


def bbox(pts):
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    return min(xs), min(ys), max(xs), max(ys)


def overlap(a, b):
    ax0, ay0, ax1, ay1 = bbox(a)
    bx0, by0, bx1, by1 = bbox(b)
    return ax0 < bx1 - 0.05 and bx0 < ax1 - 0.05 and ay0 < by1 - 0.05 and by0 < ay1 - 0.05


with kicad_pcb.edit(B["pcb"]) as b:
    fps = {f.reference_field.text.value: f for f in b.get_footprints()}
    missing = set(fps) - set(POS)
    assert not missing, f"chưa có chỗ: {sorted(missing)}"
    extra = set(POS) - set(fps)
    assert not extra, f"không có trên bo: {sorted(extra)}"
    for ref, (x, y, deg) in POS.items():
        f = fps[ref]
        f.position = Vector2.from_xy_mm(x, y)
        f.orientation = Angle.from_degrees(deg)
    b.update_items(list(fps.values()))
    old = [s for s in b.get_shapes() if s.layer == BoardLayer.BL_Dwgs_User]
    old += [t for t in b.get_text() if isinstance(t, BoardText) and t.layer == BoardLayer.BL_Dwgs_User]
    if old:
        b.remove_items(old)
    span = {ref: (len(fps[ref].definition.pads) - 1) * 2.54 for ref in L.ENVELOPE}
    ENV = envelopes(span)
    new = []
    for ref, (name, pts, _) in ENV.items():
        x0, y0, x1, y1 = bbox(pts)
        r = BoardRectangle()
        r.layer = BoardLayer.BL_Dwgs_User
        r.top_left, r.bottom_right = Vector2.from_xy_mm(x0, y0), Vector2.from_xy_mm(x1, y1)
        r.attributes.stroke.width = from_mm(0.15)
        t = BoardText()
        t.layer = BoardLayer.BL_Dwgs_User
        t.value = name
        t.position = Vector2.from_xy_mm((x0 + x1) / 2, (y0 + y1) / 2)
        new += [r, t]
    b.create_items(new)

board = kicad_pcb.read(B["pcb"])
tall = {p.ref: p.outline for p in board.parts if p.ref.startswith(TALL) and p.ref not in ENV}
names = list(ENV)
problems = 0
for i, a in enumerate(names):
    name_a, pa, lying_a = ENV[a]
    for c in names[i + 1:]:
        if overlap(pa, ENV[c][1]):
            print(f"CHỒNG: {a} {name_a} và {c} {ENV[c][0]}"); problems += 1
    for ref, outline in tall.items():
        if overlap(pa, outline):
            print(f"ĐÈ: {a} {name_a} và {ref}"); problems += 1
    for x, y in pa:
        if not inside(B, x, y):
            print(f"RA NGOÀI: {a} góc ({x:.1f}, {y:.1f})"); problems += 1
part_wall = getattr(L, "PARTITION", None)
if part_wall:
    for p in board.parts:
        if overlap(p.outline, [(part_wall[0], part_wall[1]), (part_wall[2], part_wall[3])]):
            print(f"VÁCH: {p.ref} nằm trong dải vách ngăn"); problems += 1
print(B["key"], "placed", len(POS), "| vấn đề:", problems)
