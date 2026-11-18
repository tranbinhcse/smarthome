"""Hai bo từ một sơ đồ gốc (scripts/build_schematic.py):

- full: bản đầy đủ 150 × 100 mm (hộp chứa thêm ampli ZK-TB21 xếp chồng phía sau, bắt vào vỏ), có RF433 và GY-PCM5102.
- sensor: bản cảm biến 100 × 70 mm, bỏ các linh kiện đánh dấu FULL trong sơ đồ gốc.

Mỗi script nhận tên bo ở đối số đầu: cad run scripts/place.py sensor (mặc định full).
"""
import sys

BOARDS = {
    "full": dict(name="node", x0=50.0, y0=50.0, w=150.0, h=100.0,
                 title="iNIX Smart sensor node, full build: module carrier 150x100"),
    "sensor": dict(name="node_s", x0=50.0, y0=50.0, w=100.0, h=70.0,
                   title="iNIX Smart sensor node, sensor build: module carrier 100x70"),
}
CORNER_R = 3.0      # bo góc viền
HOLE_INSET = 4.0    # tâm lỗ M3 cách mép


def pick(argv=None):
    argv = sys.argv if argv is None else argv
    key = argv[1] if len(argv) > 1 else "full"
    if key not in BOARDS:
        raise SystemExit(f"bo không có: {key} (chọn {', '.join(BOARDS)})")
    b = dict(BOARDS[key], key=key)
    b.update(sch=f"{b['name']}.kicad_sch", pcb=f"{b['name']}.kicad_pcb", pro=f"{b['name']}.kicad_pro",
             x1=b["x0"] + b["w"], y1=b["y0"] + b["h"])
    return b


def inside(b, x, y, margin=0.0):
    """Điểm nằm trong viền chữ nhật bo góc, cách mép ít nhất margin."""
    x0, y0, x1, y1, r = b["x0"] + margin, b["y0"] + margin, b["x1"] - margin, b["y1"] - margin, max(CORNER_R - margin, 0)
    if not (x0 <= x <= x1 and y0 <= y <= y1):
        return False
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 1e-9


def layout(b):
    """Mô-đun bố trí của bo: scripts/layout_<key>.py (POS, ENVELOPE, ELEVATED, ANT_KEEPOUT, LOGO, GND_PAIRS...)."""
    import importlib
    return importlib.import_module(f"layout_{b['key']}")
