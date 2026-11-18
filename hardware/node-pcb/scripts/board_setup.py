"""Tạo bo từ sơ đồ: nạp netlist, viền chữ nhật bo góc. Chạy: cad run scripts/board_setup.py [full|sensor]

Chạy lại không đổi gì (viền chỉ vẽ khi bo chưa có nét Edge.Cuts nào).
"""
import math
import os
import subprocess
import sys
from cad import kicad_pcb
from kicode.board_types import BoardArc, BoardSegment
from kicode.geometry import Vector2
from kicode.proto.board.board_types_pb2 import BoardLayer
from kicode.util.units import from_mm

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import CORNER_R, pick  # noqa: E402

B = pick()
x0, y0, x1, y1, r = B["x0"], B["y0"], B["x1"], B["y1"], CORNER_R


def seg(a, b):
    s = BoardSegment()
    s.layer = BoardLayer.BL_Edge_Cuts
    s.start, s.end = Vector2.from_xy_mm(*a), Vector2.from_xy_mm(*b)
    s.attributes.stroke.width = from_mm(0.1)
    return s


def arc(cx, cy, a0):
    """Cung 90° tâm (cx, cy) từ góc a0 (độ, y xuống) tới a0 + 90."""
    pts = [(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))) for a in (a0, a0 + 45, a0 + 90)]
    a = BoardArc()
    a.layer = BoardLayer.BL_Edge_Cuts
    a.start, a.mid, a.end = (Vector2.from_xy_mm(*p) for p in pts)
    a.attributes.stroke.width = from_mm(0.1)
    return a


# kicad_sch.export lấy nhầm project khác khi hai project chung thư mục: gọi thẳng kicad-cli.
netlist = os.path.abspath(f"tmp/{B['name']}.net")
subprocess.run([os.path.expanduser("~/.local/bin/cad"), "run", "kicad-cli", "sch", "export", "netlist",
                "-o", netlist, B["sch"]], check=True, capture_output=True)
assert f'(source "{os.path.abspath(B["sch"])}")' in open(netlist).read(), "netlist không phải của " + B["sch"]
with kicad_pcb.edit(B["pcb"]) as b:
    print(b.import_netlist(str(netlist)).report.splitlines()[-1])
    if not any(s.layer == BoardLayer.BL_Edge_Cuts for s in b.get_shapes()):
        b.create_items([
            seg((x0 + r, y0), (x1 - r, y0)), seg((x1, y0 + r), (x1, y1 - r)),
            seg((x1 - r, y1), (x0 + r, y1)), seg((x0, y1 - r), (x0, y0 + r)),
            arc(x1 - r, y0 + r, 270), arc(x1 - r, y1 - r, 0), arc(x0 + r, y1 - r, 90), arc(x0 + r, y0 + r, 180),
        ])
print(B["pcb"], f"{B['w']:g} x {B['h']:g} mm")
