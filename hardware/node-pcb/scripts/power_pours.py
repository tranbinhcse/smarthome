"""Mảng đồng cho mạch dòng lớn: mỗi đoạn dây của mạch trong layout.POWER_POURS được phủ một vùng đồng cùng mạch,
rộng thêm mỗi bên một khoảng; KiCad đổ đầy phần trống (giữ khe với mạch khác), nên đường thực tế rộng ra hết chỗ có.

Chạy sau route.py, trước stitch.py: cad run scripts/power_pours.py [full|sensor]. Xoá vùng PWR_* cũ rồi tạo lại.
Lý do (bản đầy đủ): 2x175 W vào 4 Ω -> ~6,6 A hiệu dụng mỗi kênh, 36 V vào tới ~11 A; IPC-2221 đồng 1 oz, tăng
20 °C cần ~2,7 mm, nên chỉ dây 1-1,5 mm là thiếu; đồng 2 oz (TI khuyên cho TPA3251) cộng mảng đồng này cho đủ.
"""
import math
import os
import sys
from cad import kicad_pcb
from kicode.board_types import Zone
from kicode.geometry import PolygonWithHoles, PolyLine, PolyLineNode, Vector2
from kicode.proto.board import board_types_pb2 as bt
from kicode.util.units import from_mm

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import layout, pick  # noqa: E402

B = pick()
POURS = getattr(layout(B), "POWER_POURS", {})


def rect(a, c, half):
    (x0, y0), (x1, y1) = a, c
    L = math.dist(a, c) or 1e-6
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    nx, ny = -uy * half, ux * half
    ex, ey = ux * half, uy * half                     # kéo dài hai đầu cho các đoạn nối nhau liền
    pts = [(x0 - ex + nx, y0 - ey + ny), (x1 + ex + nx, y1 + ey + ny), (x1 + ex - nx, y1 + ey - ny), (x0 - ex - nx, y0 - ey - ny)]
    line = PolyLine()
    for x, y in pts:
        line.append(PolyLineNode.from_point(Vector2.from_xy_mm(x, y)))
    line.closed = True
    p = PolygonWithHoles()
    p.outline = line
    return p


board = kicad_pcb.read(B["pcb"])
AVOID = getattr(layout(B), "POUR_AVOID", [])          # quanh hàng chân mảnh: không đổ, kẻo cắt GND của chân


def avoided(p):
    return any(x0 <= p[0] <= x1 and y0 <= p[1] <= y1 for x0, y0, x1, y1 in AVOID)


segs = [(t.net, t.layer, a, c, t.width) for t in board.tracks if t.net in POURS and not t.arc
        for a, c in zip(t.points, t.points[1:]) if not (avoided(a) or avoided(c))]
with kicad_pcb.edit(B["pcb"]) as b:
    old = [z for z in b.get_zones() if z.name.startswith("PWR_")]
    if old:
        b.remove_items(old)
    nets = {n.name: n for n in b.get_nets()}
    prio = {net: i + 1 for i, net in enumerate(POURS)}         # GND = 0; mỗi mạch một mức, không trùng
    new = []
    for i, (net, layer, a, c, w) in enumerate(segs):
        z = Zone()
        z.proto.type = bt.ZoneType.ZT_COPPER
        z.name = f"PWR_{net.strip('/+')}_{i}"
        z.layers = [bt.BoardLayer.BL_F_Cu if "F" in str(layer) else bt.BoardLayer.BL_B_Cu]
        z.outline = rect(a, c, w / 2 + POURS[net])
        z.net = nets[net]
        z.priority = prio[net]
        cs = z.proto.copper_settings
        cs.connection.zone_connection = bt.ZoneConnectionStyle.ZCS_FULL
        cs.clearance.value_nm = from_mm(0.3)
        cs.min_thickness.value_nm = from_mm(0.3)
        cs.island_mode = bt.IslandRemovalMode.IRM_ALWAYS
        cs.fill_mode = bt.ZoneFillMode.ZFM_SOLID
        new.append(z)
    if new:
        b.create_items(new)
    b.refill_zones()
print(B["key"], "power pours:", len(segs), "over", len({s[0] for s in segs}), "nets")
