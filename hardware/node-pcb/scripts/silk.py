"""In lụa cấp bo, một mặt (mặt trước): logo, tên và phiên bản, thông số chính, nhãn cổng. Chủ nhà chọn in lụa một
mặt; khối mặt sau chỉ vẽ khi layout có BACK. Chạy: cad run scripts/silk.py [full|sensor]. Xoá mọi hình/chữ cấp bo trên F.SilkS và
B.SilkS rồi vẽ lại. Nhãn neo vào linh kiện hoặc pad (layout_<bo>.LABELS), đổi bố trí thì nhãn đi theo.
Không in dấu chứng nhận (CE/FCC...): bo chưa được chứng nhận.

Tên linh kiện (R1, C12...): đặt lại cạnh thân linh kiện, chỗ không đè pad, lỗ via, nét lụa, chữ khác và mép bo; ưu tiên chỗ
không nằm dưới thân linh kiện khác. Không còn chỗ thì ẩn (vẫn có trên lớp Fab và file CPL). DRC còn báo chữ nào thì ẩn chữ đó.
"""
import math
import os
import re
import sys
from cad import kicad_pcb
from kicode.board_types import BoardCircle, BoardSegment, BoardShape, BoardText
from kicode.geometry import Vector2
from kicode.proto.board.board_types_pb2 import BoardLayer
from kicode.proto.common.types import base_types_pb2 as bt, enums_pb2 as en
from kicode.util.units import from_mm

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import inside, layout, pick  # noqa: E402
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

REF_CLEAR = 0.15            # chữ cách mép pad, lỗ via, nét lụa
REF_SIZE, REF_STROKE = 0.8, 0.15   # chủ nhà chọn chữ nhỏ; JLC khuyên cao ≥ 1 mm, 0,8 mm vẫn in được (nét kém sắc)
REF_T = REF_SIZE * 1.25     # bề cao mực chữ kể nét bút (hộp KiCad trả về ~1,7 × cỡ: rộng hơn mực thật)
EDGE = 0.5


def mm_box(bx, grow=0.0):
    x, y, w, h = bx.pos.x / 1e6, bx.pos.y / 1e6, bx.size.x / 1e6, bx.size.y / 1e6
    return (x - grow, y - grow, x + w + grow, y + h + grow)


def hits(r, boxes):
    """Hộp chữ r chạm vật cản: hộp (x0, y0, x1, y1) hoặc (hộp, hàm kiểm chi tiết)."""
    for q in boxes:
        q, fine = q if len(q) == 2 else (q, None)
        if r[0] < q[2] and r[2] > q[0] and r[1] < q[3] and r[3] > q[1] and (fine is None or fine(r)):
            return True
    return False


def segment(a, c, grow):
    n = max(1, int(math.dist(a, c) / 0.1))
    pts = [(a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n) for k in range(n + 1)]
    box = (min(a[0], c[0]) - grow, min(a[1], c[1]) - grow, max(a[0], c[0]) + grow, max(a[1], c[1]) + grow)
    return box, lambda r: any(r[0] - grow < x < r[2] + grow and r[1] - grow < y < r[3] + grow for x, y in pts)


def silk_shape(i):
    """Nét lụa của chân đế: đoạn thẳng, khung chữ nhật, vòng tròn kiểm theo đúng hình (tụ hoá có vòng tròn và nét gạch
    dày); hình khác (đa giác tô đặc, cung) lấy hộp bao. Trả danh sách vật cản, rỗng khi phải lấy hộp bao."""
    g = i.proto.shape
    kind = g.WhichOneof("geometry")
    grow = g.attributes.stroke.width.value_nm / 2e6 + REF_CLEAR
    if kind == "segment":
        return [segment((g.segment.start.x_nm / 1e6, g.segment.start.y_nm / 1e6),
                        (g.segment.end.x_nm / 1e6, g.segment.end.y_nm / 1e6), grow)]
    if kind == "rectangle" and g.attributes.fill.fill_type == bt.GFT_UNFILLED:      # khung rỗng: bốn cạnh
        x0, y0 = g.rectangle.top_left.x_nm / 1e6, g.rectangle.top_left.y_nm / 1e6
        x1, y1 = g.rectangle.bottom_right.x_nm / 1e6, g.rectangle.bottom_right.y_nm / 1e6
        return [segment(p, q, grow) for p, q in (((x0, y0), (x1, y0)), ((x1, y0), (x1, y1)),
                                                  ((x1, y1), (x0, y1)), ((x0, y1), (x0, y0)))]
    if kind == "circle":
        cx, cy = g.circle.center.x_nm / 1e6, g.circle.center.y_nm / 1e6
        R = math.dist((cx, cy), (g.circle.radius_point.x_nm / 1e6, g.circle.radius_point.y_nm / 1e6))

        def ring(r):
            far = max(math.dist((cx, cy), (x, y)) for x in (r[0], r[2]) for y in (r[1], r[3]))
            near = math.dist((cx, cy), (min(max(cx, r[0]), r[2]), min(max(cy, r[1]), r[3])))
            return not (far < R - grow or near > R + grow)
        return [((cx - R - grow, cy - R - grow, cx + R + grow, cy + R + grow), ring)]
    return []


def candidates(c, L, vertical):
    """Chỗ đặt chữ quanh thân linh kiện, gần trước. Giữ nguyên hướng chữ: API KiCad không đổi được góc của trường tên."""
    x0, y0, x1, y1 = c
    mx, my = (x0 + x1) / 2, (y0 + y1) / 2
    w, h = (REF_T, L) if vertical else (L, REF_T)
    for g in (0.05, 0.3, 0.7, 1.4):
        for s in (0, 0.8, -0.8, 1.6, -1.6):
            yield from ((mx + s, y0 - g - h / 2), (mx + s, y1 + g + h / 2), (x0 - g - w / 2, my + s), (x1 + g + w / 2, my + s))


def place_refs(b, made):
    """Đặt tên linh kiện mặt trên; trả (số đã đặt, tên bị ẩn)."""
    fps = [f for f in b.get_footprints() if f.layer == BoardLayer.BL_F_Cu]
    for f in fps:                               # chạy lại không bỏ sót chữ đã ẩn ở lần trước
        t = f.reference_field.text
        f.reference_field.visible = True
        t.attributes.size = Vector2.from_xy_mm(REF_SIZE, REF_SIZE)
        t.attributes.stroke_width = from_mm(REF_STROKE)
    b.update_items(fps)
    fps = [f for f in b.get_footprints() if f.layer == BoardLayer.BL_F_Cu]
    body = b.get_item_bounding_box(fps)
    silk = [i for f in fps for i in f.definition.items if isinstance(i, BoardShape) and i.layer == F]
    exact = [silk_shape(i) for i in silk]
    rough = [i for i, e in zip(silk, exact) if not e] + list(made)
    fixed = [o for e in exact for o in e] + [mm_box(q, REF_CLEAR) for q in b.get_item_bounding_box(rough)]
    for part in board.parts:
        for pad in part.pads:
            if pad.polygon and (pad.drill or pad.side == "top"):
                xs, ys = [q[0] for q in pad.polygon], [q[1] for q in pad.polygon]
                fixed.append((min(xs) - REF_CLEAR, min(ys) - REF_CLEAR, max(xs) + REF_CLEAR, max(ys) + REF_CLEAR))
            if pad.drill:
                r = (max(pad.drill) if isinstance(pad.drill, (tuple, list)) else pad.drill) / 2 + REF_CLEAR
                fixed.append((pad.at[0] - r, pad.at[1] - r, pad.at[0] + r, pad.at[1] + r))
    for v in board.vias:
        r = v.diameter / 2 + REF_CLEAR
        fixed.append((v.at[0] - r, v.at[1] - r, v.at[0] + r, v.at[1] + r))
    bodies = [mm_box(q) for q in body]
    texts = b.get_item_bounding_box([f.reference_field.text for f in fps])
    order = sorted(range(len(fps)), key=lambda i: (bodies[i][2] - bodies[i][0]) * (bodies[i][3] - bodies[i][1]))
    done, hidden = [], []                       # linh kiện nhỏ đặt trước: ít chỗ hơn
    for i in order:
        f, t = fps[i], fps[i].reference_field.text
        tb = mm_box(texts[i])
        a = round(t.attributes.angle) % 180
        L = (tb[2] - tb[0] if a == 0 else tb[3] - tb[1]) - 0.35 * REF_SIZE    # hộp KiCad dư ~0,2 × cỡ mỗi đầu
        others = bodies[:i] + bodies[i + 1:]
        spot = None
        x0, y0, x1, y1 = bodies[i]
        m = L + 3.5                             # mọi chỗ thử đều nằm trong khung này: chỉ xét vật cản gần
        near = [q for q in fixed + done + others
                if hits((x0 - m, y0 - m, x1 + m, y1 + m), [q if len(q) == 4 else q[0]])]
        nx, ny = max(2, int((x1 - x0) / 0.1)), max(2, int((y1 - y0) / 0.1))
        inner = sorted(((x0 + (x1 - x0) * u / nx, y0 + (y1 - y0) * v / ny) for v in range(1, ny) for u in range(1, nx)),
                       key=lambda q: math.dist(q, ((x0 + x1) / 2, (y0 + y1) / 2)))
        # lượt 1 tránh cả thân linh kiện khác; lượt 2 chỉ tránh thân mình; lượt 3 trong lòng thân mình (đầu nối lớn)
        hard = [q for q in near if q not in others]
        for tier, spots in ((near + [bodies[i]], candidates(bodies[i], L, a == 90)),
                            (hard + [bodies[i]], candidates(bodies[i], L, a == 90)), (hard, inner)):
            for x, y in spots:
                w, h = (REF_T, L) if a == 90 else (L, REF_T)
                r = (x - w / 2, y - h / 2, x + w / 2, y + h / 2)
                if (all(inside(B, cx, cy, EDGE) for cx in (r[0], r[2]) for cy in (r[1], r[3]))
                        and not hits(r, tier)):
                    spot = (x, y, r)
                    break
            if spot:
                break
        if spot:
            x, y, r = spot
            t.position = Vector2.from_xy_mm(round(x, 2), round(y, 2))
            t.attributes.horizontal_alignment = en.HorizontalAlignment.HA_CENTER
            t.attributes.vertical_alignment = en.VerticalAlignment.VA_CENTER
            done.append(r)
        else:
            f.reference_field.visible = False
            hidden.append(t.value)
    b.update_items(fps)
    return len(fps) - len(hidden), hidden


def hide_flagged():
    """DRC còn báo chữ tên linh kiện nào (đè pad, đè nét lụa, sát mép) thì ẩn chữ đó."""
    flagged = set()
    for line in kicad_pcb.drc(B["pcb"]).human_lines():
        if line.startswith("warning: silk") or line.startswith("error: silk"):
            flagged.update(re.findall(r"Reference field of ([A-Z]+[0-9]+)", line))
    if flagged:
        with kicad_pcb.edit(B["pcb"]) as b:
            fps = [f for f in b.get_footprints() if f.reference_field.text.value in flagged]
            for f in fps:
                f.reference_field.visible = False
            b.update_items(fps)
    return sorted(flagged)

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
    made = b.create_items(items)
    placed, hidden = place_refs(b, made)
hidden += hide_flagged()
print(B["key"], "silk items:", len(items), "| tên linh kiện: đặt", placed, "ẩn", len(hidden), ",".join(hidden))
