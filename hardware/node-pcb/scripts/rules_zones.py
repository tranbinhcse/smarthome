"""Luật đi dây (JLCPCB 2 lớp, 1 oz) và vùng đồng: GND đổ hai mặt, cấm đồng dưới ăng-ten module ESP32.

Chạy: cad run scripts/rules_zones.py [full|sensor]. Chạy lại không đổi gì.
Bề rộng theo IPC-2221 lớp ngoài, tăng nhiệt 10 °C: 2 A cần 0,78 mm -> nhóm Power 0,8 mm (+5V vào, còi);
xung LED hồng ngoại ~220 mA, LED buồng khói ~80 mA, 3V3 < 0,6 A -> nhóm Mid 0,4 mm.
Giới hạn JLCPCB tiêu chuẩn (jlcpcb.com/capabilities, 2 lớp 1 oz): đường/khe 0,127 mm, lỗ via 0,3 mm, vành 0,13 mm;
bo này dùng 0,25/0,2 mm cho dễ hàn tay và kiểm.
"""
import json
import os
import sys
from cad import kicad_pcb
from kicode.board_types import Zone
from kicode.geometry import PolygonWithHoles, PolyLine, PolyLineNode
from kicode.geometry import Vector2
from kicode.proto.board import board_types_pb2 as bt
from kicode.util.units import from_mm

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import layout, pick  # noqa: E402

B = pick()
PRO, BOARD = B["pro"], B["pcb"]
# Bản đầy đủ: 36 V vào và ngõ ra ampli tới ~12 A đỉnh (2x175 W, 4 Ω) -> HiPower 2 mm, đi chính bằng mảng đồng
# quanh ampli; chân TPA3251 bước 0,635 mm nên đoạn ra chân đi hẹp (bộ đi dây đặt bề rộng riêng).
CLASSES = {
    "HiPower": dict(track_width=2.0, clearance=0.2, via_diameter=1.0, via_drill=0.5,
                    nets=["+36V", "/OUT_A", "/OUT_B", "/OUT_C", "/OUT_D", "/SPK_L_HI", "/SPK_L_LO", "/SPK_R_HI", "/SPK_R_LO"]
                    + (["/VIN_RAW", "/VIN_F"] if B["key"] == "full" else [])),
    "Power": dict(track_width=0.8, clearance=0.25, via_diameter=0.8, via_drill=0.4,
                  nets=["+5V", "+12V", "/SW12", "/SW5", "/VSIREN", "/SIREN_K", "/VEXT"]
                  + (["/VIN_RAW", "/VIN_F"] if B["key"] == "sensor" else [])),
    "Mid": dict(track_width=0.4, clearance=0.2, via_diameter=0.6, via_drill=0.3,
                nets=["+3V3", "/IR_MID", "/IR_R", "/IR_C", "/IRX_A", "/SMK_LED_A", "/SMK_LED_K", "/IR_VCC",
                      "/V3IN", "/SW_3V3", "/VBUS", "/SPK_HI", "/SPK_LO"]),
}
ANT_KEEPOUT = layout(B).ANT_KEEPOUT            # dưới ăng-ten ESP32-S3-WROOM-1


def project_rules():
    d = json.load(open(PRO, encoding="utf-8"))
    ns = d["net_settings"]
    default = next(c for c in ns["classes"] if c["name"] == "Default")
    default.update(track_width=0.25, clearance=0.2, via_diameter=0.6, via_drill=0.3)
    ns["classes"] = [default]
    for prio, (name, c) in enumerate(CLASSES.items()):
        cls = dict(default, name=name, priority=prio)
        cls.update({k: v for k, v in c.items() if k != "nets"})
        ns["classes"].append(cls)
    ns["netclass_patterns"] = [{"netclass": n, "pattern": net} for n, c in CLASSES.items() for net in c["nets"]]
    rules = d["board"]["design_settings"]["rules"]
    rules.update(min_track_width=0.15, min_clearance=0.15, min_via_diameter=0.6, min_through_hole_diameter=0.3,
                 min_via_annular_width=0.13, min_copper_edge_clearance=0.5, min_hole_clearance=0.25)
    json.dump(d, open(PRO, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
    open(PRO, "a").write("\n")


def poly(points):
    line = PolyLine()
    for x, y in points:
        line.append(PolyLineNode.from_point(Vector2.from_xy_mm(x, y)))
    line.closed = True
    p = PolygonWithHoles()
    p.outline = line
    return p


project_rules()
with kicad_pcb.edit(BOARD) as b:
    have = {z.name for z in b.get_zones()}
    gnd = next(n for n in b.get_nets() if n.name == "GND")
    new = []
    for layer, name in ((bt.BoardLayer.BL_F_Cu, "GND_F"), (bt.BoardLayer.BL_B_Cu, "GND_B")):
        if name in have:
            continue
        z = Zone()
        z.proto.type = bt.ZoneType.ZT_COPPER
        z.name = name
        z.layers = [layer]
        z.outline = poly([(B["x0"] - 2, B["y0"] - 2), (B["x1"] + 2, B["y0"] - 2), (B["x1"] + 2, B["y1"] + 2), (B["x0"] - 2, B["y1"] + 2)])
        z.net = gnd
        cs = z.proto.copper_settings
        cs.connection.zone_connection = bt.ZoneConnectionStyle.ZCS_PTH_THERMAL   # chân dán nối đặc, chân xuyên lỗ cầu nhiệt (dễ hàn mỏ)
        cs.clearance.value_nm = from_mm(0.3)
        cs.min_thickness.value_nm = from_mm(0.25)
        cs.island_mode = bt.IslandRemovalMode.IRM_ALWAYS
        cs.fill_mode = bt.ZoneFillMode.ZFM_SOLID
        new.append(z)
    if "ANT_KEEPOUT" not in have:
        x0, y0, x1, y1 = ANT_KEEPOUT
        k = Zone()
        k.proto.type = bt.ZoneType.ZT_RULE_AREA
        k.name = "ANT_KEEPOUT"
        k.layers = [bt.BoardLayer.BL_F_Cu, bt.BoardLayer.BL_B_Cu]
        k.outline = poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
        rs = k.proto.rule_area_settings
        rs.keepout_copper = rs.keepout_tracks = rs.keepout_vias = True
        new.append(k)
    for i, (x0, y0, x1, y1) in enumerate(getattr(layout(B), "TRACK_KEEPOUTS", [])):
        name = f"TRACK_KEEPOUT_{i}"
        if name in have:
            continue
        k = Zone()
        k.proto.type = bt.ZoneType.ZT_RULE_AREA
        k.name = name
        k.layers = [bt.BoardLayer.BL_F_Cu]
        k.outline = poly([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
        rs = k.proto.rule_area_settings
        rs.keepout_tracks = True          # chỉ cấm đường; đồng GND và via khâu vẫn vào được
        new.append(k)
    if new:
        b.create_items(new)
    b.refill_zones()
print(B["key"], "rules and zones set")
