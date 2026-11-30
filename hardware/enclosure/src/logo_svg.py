"""File vẽ logo in lụa dạng SVG 1:1 (mm, màu theo landing). Chạy: cad run src/logo_svg.py -> LOGO/<bo>_logo.svg.
DXF cùng hình: cad model export <id sensor_logo_art (sensor_box.py)|full_logo_art> LOGO/<bo>_logo.dxf.
"""
import sys
from pathlib import Path

import build123d as bd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import enclosure as e  # noqa: E402
import sensor_box as sb  # noqa: E402

OUT = Path(__file__).resolve().parent.parent / "LOGO"

for c in (sb.LOGO, e.FULL):
    sun, text = e.logo_faces(c, placed=False)
    svg = bd.ExportSVG(unit=bd.Unit.MM, margin=2)
    svg.add_layer("sun", fill_color=bd.Color(e.AMBER), line_color=None, line_weight=0)
    svg.add_layer("text", fill_color=bd.Color(e.INK), line_color=None, line_weight=0)
    svg.add_shape(sun.faces(), layer="sun")
    svg.add_shape(text.faces(), layer="text")
    path = OUT / f"{c['name']}_logo.svg"
    svg.write(str(path))
    bb = (sun + text).bounding_box()
    print(f"wrote {path.name}: {bb.size.X:.1f} × {bb.size.Y:.1f} mm")
