"""Logo iNIX Smart trên lớp in lụa mặt trên: icon mặt trời (hình của landing/index.html, viewBox 24) và chữ.

Chạy: cad run scripts/logo.py [full|sensor]. Tâm logo lấy ở layout_<bo>.LOGO. Xoá rồi vẽ lại mọi hình/chữ cấp bo trên
F.SilkS (chỉ logo dùng lớp này ở cấp bo). scripts/stitch.py tránh box() để via không đâm vào logo.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import layout, pick  # noqa: E402

ICON = 6.5                     # cạnh icon, mm
TEXT_H = 1.6                   # cao chữ, mm
TEXT = "iNIX Smart"
GAP = 0.9
SUN_RAYS = [((12, 2), (12, 4)), ((12, 20), (12, 22)), ((4.9, 4.9), (6.3, 6.3)), ((17.7, 17.7), (19.1, 19.1)),
            ((2, 12), (4, 12)), ((20, 12), (22, 12)), ((4.9, 19.1), (6.3, 17.7)), ((17.7, 6.3), (19.1, 4.9))]


def box(lay):
    cx, cy = lay.LOGO
    return (cx - 7.5, cy - ICON / 2 - 0.5, cx + 7.5, cy + ICON / 2 + GAP + TEXT_H + 0.5)


if __name__ == "__main__":
    from cad import kicad_pcb
    from kicode.board_types import BoardCircle, BoardSegment, BoardText
    from kicode.geometry import Vector2
    from kicode.proto.board.board_types_pb2 import BoardLayer
    from kicode.proto.common.types import enums_pb2 as base
    from kicode.util.units import from_mm

    B = pick()
    CX, CY = layout(B).LOGO

    def icon_xy(x, y):
        k = ICON / 24
        return Vector2.from_xy_mm(CX + (x - 12) * k, CY + (y - 12) * k)

    stroke = from_mm(1.7 * ICON / 24)
    with kicad_pcb.edit(B["pcb"]) as b:
        old = [s for s in b.get_shapes() if s.layer == BoardLayer.BL_F_SilkS]
        old += [t for t in b.get_text() if isinstance(t, BoardText) and t.layer == BoardLayer.BL_F_SilkS]
        if old:
            b.remove_items(old)
        items = []
        ring = BoardCircle()
        ring.layer = BoardLayer.BL_F_SilkS
        ring.center = icon_xy(12, 12)
        ring.radius_point = icon_xy(16, 12)
        ring.attributes.stroke.width = stroke
        items.append(ring)
        for a, c in SUN_RAYS:
            s = BoardSegment()
            s.layer = BoardLayer.BL_F_SilkS
            s.start, s.end = icon_xy(*a), icon_xy(*c)
            s.attributes.stroke.width = stroke
            items.append(s)
        t = BoardText()
        t.layer = BoardLayer.BL_F_SilkS
        t.value = TEXT
        t.position = Vector2.from_xy_mm(CX, CY + ICON / 2 + GAP + TEXT_H / 2)
        t.attributes.size = Vector2.from_xy_mm(TEXT_H, TEXT_H)
        t.attributes.stroke_width = from_mm(0.25)
        t.attributes.bold = True
        t.attributes.horizontal_alignment = base.HorizontalAlignment.HA_CENTER
        t.attributes.vertical_alignment = base.VerticalAlignment.VA_CENTER
        items.append(t)
        b.create_items(items)
    print(B["key"], "logo at", (CX, CY))
