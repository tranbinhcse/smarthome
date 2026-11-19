"""Đi dây theo kế hoạch: đoạn cục bộ cần đi trước (FIRST_PLAN), buck 3,3 V và USB, ampli (bản đầy đủ), tín hiệu từ
module ESP32 (cần lối thoát khỏi hàng chân), mạch cục bộ (khói, hồng ngoại, còi, nguồn vào), rồi nguồn phân phối. GND đi bằng mảng đồng hai mặt (scripts/rules_zones.py).

Chạy: cad run scripts/route.py [full|sensor]. Bộ đi dây (cad.kicad.route) chỉ đi những gì được nêu, theo thứ tự nêu;
mạch đã nối thì bỏ qua, nên chạy lại vô hại. Mạch không có trên bo đang đi (bản cảm biến không có ampli) được bỏ qua.
layout_<bo>.FIRST_PLAN (chân bước nhỏ, vòng dòng buck) đi trước hết; phần ampli của bản đầy đủ (mạch dòng lớn,
layout_full.AMP_PLAN) đi sau buck và USB, trước tín hiệu từ module.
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
LONG = {"F.Cu": 1.3, "B.Cu": 1}     # tín hiệu dài từ module: ưu tiên mặt dưới, chừa mặt trên cho mạch cục bộ

PLAN = [
    *getattr(L, "FIRST_PLAN", []),
    # Buck 3,3 V: nút chuyển mạch và hồi tiếp ngắn, một lớp; USB sẵn trong S3 (12 Mb/s), hai dây đi cùng nhau
    {"net": "/SW_3V3", "layers": TOP, "vias": 0, "width": 0.6},
    {"net": "/FB_3V3", "layers": TOP, "vias": 0},
    {"net": "/V3IN", "layers": BOTH},
    {"net": "/USB_DPOS", "layers": BOTH},
    {"net": "/USB_DNEG", "layers": BOTH},
    {"net": "/VBUS", "layers": BOTH},
    {"net": "/CC1", "layers": BOTH},
    {"net": "/CC2", "layers": BOTH},
    {"net": "/EN", "layers": BOTH},
    {"net": "/BOOT", "layers": BOTH},
    {"net": "/BH_DVI", "layers": BOTH},
    {"net": "/SPK_HI", "layers": BOTH},
    {"net": "/SPK_LO", "layers": BOTH},
    # Ampli (bản đầy đủ): sau các mạch cục bộ ở nửa cảm biến, hai vùng ở hai bên vách ngăn
    *getattr(L, "AMP_PLAN", []),
    # Tín hiệu từ module ESP32
    *[{"net": n, "layers": LONG} for n in (
        "/I2S0_BCK", "/I2S0_LRCK", "/I2S0_DIN", "/AMP_RESET", "/AMP_FAULT", "/IR_OUT", "/SMOKE_LED", "/SIREN_ON",
        "/RF_RX", "/RF_TX", "/PMS_TX", "/PMS_RX", "/EXP_RX", "/EXP_TX", "/SPK_DIN", "/SPK_SD",
        "/MIC_SD", "/I2S1_BCLK", "/I2S1_WS", "/SDA", "/SCL", "/IR_IN", "/SMOKE_ADC",
        "/EXP_IO38", "/EXP_IO48", "/EXP_IO3")],
    # Khói: nút khuếch đại dòng 1 MΩ, chỉ lớp trên, không via
    {"net": "/SMK_PD_K", "layers": TOP, "vias": 0},
    {"net": "/SMK_TIA", "layers": TOP, "vias": 0},
    {"net": "/SMK_FB", "layers": TOP, "vias": 0},
    {"net": "/SMK_AMP", "layers": BOTH},              # ra op-amp, trở kháng thấp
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
