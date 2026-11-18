"""Đi dây theo kế hoạch: mạch ngắn, nhạy trước (khói, hồng ngoại, còi, nguồn vào), rồi tín hiệu từ DevKit,
rồi nguồn phân phối. GND đi bằng mảng đồng hai mặt (scripts/rules_zones.py).

Chạy: cad run scripts/route.py [full|sensor]. Bộ đi dây (cad.kicad.route) chỉ đi những gì được nêu, theo thứ tự nêu;
mạch đã nối thì bỏ qua, nên chạy lại vô hại. Mạch không có trên bo đang đi (bản cảm biến không có ampli) được bỏ qua.
Phần ampli của bản đầy đủ (mạch dòng lớn) nằm trong layout_full.AMP_PLAN, đi trước các mạch khác.
"""
import os
import sys
from cad import kicad_pcb
from cad.kicad import route

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import layout, pick  # noqa: E402

B = pick()
L = layout(B)
TOP = {"F.Cu": 1}
BOTH = {"F.Cu": 1, "B.Cu": 1.3}

PLAN = [
    *getattr(L, "AMP_PLAN", []),
    # Khói: nút khuếch đại dòng 1 MΩ, chỉ lớp trên, không via
    {"net": "/SMK_PD_K", "layers": TOP, "vias": 0},
    {"net": "/SMK_TIA", "layers": TOP, "vias": 0},
    {"net": "/SMK_FB", "layers": TOP, "vias": 0},
    {"net": "/SMK_AMP", "layers": TOP, "vias": 0},
    {"net": "/SMK_G", "layers": TOP, "vias": 0},
    {"net": "/SMK_LED_K", "layers": BOTH},
    {"net": "/SMK_LED_A", "layers": BOTH},
    # Hồng ngoại
    {"net": "/IR_B", "layers": TOP, "vias": 0},
    {"net": "/IR_C", "layers": BOTH},
    {"net": "/IR_R", "layers": BOTH},
    {"net": "/IR_MID", "layers": BOTH},
    {"net": "/IRX_A", "layers": BOTH},
    {"net": "/IR_VCC", "layers": BOTH},
    # Còi, nguồn vào
    {"net": "/SIREN_G", "layers": BOTH},
    {"net": "/SIREN_K", "layers": BOTH},
    {"net": "/VSIREN", "layers": BOTH, "width": 0.6},   # cầu hàn JP1 bước 1,3 mm
    {"net": "/VEXT", "layers": BOTH},
    {"net": "/VIN_RAW", "layers": BOTH},
    {"net": "/VIN_F", "layers": BOTH},
    # Tín hiệu từ DevKit
    *[{"net": n, "layers": BOTH} for n in (
        "/I2S0_BCK", "/I2S0_LRCK", "/I2S0_DIN", "/AMP_RESET", "/AMP_FAULT", "/IR_OUT", "/SMOKE_LED", "/SIREN_ON",
        "/RF_RX", "/RF_TX", "/PMS_TX", "/PMS_RX", "/EXP_RX", "/EXP_TX", "/SPK_DIN", "/SPK_SD",
        "/MIC_SD", "/I2S1_BCLK", "/I2S1_WS", "/SDA", "/SCL", "/IR_IN", "/SMOKE_ADC")],
    # Nguồn phân phối
    {"net": "+12V", "layers": BOTH},
    {"net": "+5V", "layers": BOTH},
    {"net": "+3V3", "layers": BOTH},
    # GND: chân mà mảng đồng hai mặt không với tới (DRC báo cô lập), nối tới chân GND gần nhất
    *[{"pair": p} for p in L.GND_PAIRS],
]

with kicad_pcb.edit(B["pcb"]) as b:
    have = {n.name for n in b.get_nets()}
    plan = [e["pair"] if "pair" in e else e for e in PLAN if "pair" in e or "pads" in e or e["net"] in have]
    routed = route(b, plan, layers=BOTH, via_cost=3)
    b.refill_zones()
print("\n".join(routed.human_lines()))
