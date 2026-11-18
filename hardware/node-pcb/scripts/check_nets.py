"""In mạng chỉ có một chân và các mạng cần soát. Chạy: cad run scripts/check_nets.py [full|sensor]"""
import os
import sys
from cad import kicad_sch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import pick

sch = kicad_sch.read(pick()["sch"])
nets = {}
for pin in sch.pins:
    if not pin.ref.startswith("#"):
        nets.setdefault(pin.net, []).append(f"{pin.ref}.{pin.number}")
single = [n for n in nets if n is None or len(nets[n]) < 2]
print(len(nets), "nets;", sum(1 for n in single if not str(n).startswith("unconnected")), "single-pin nets besides NC:",
      [(n, nets[n]) for n in single if not str(n).startswith("unconnected")])
for n in ["+36V", "+12V", "+5V", "/SW12", "/SW5", "/AUD_L", "/AUD_R", "/AMP_INA", "/AMP_INB", "/OUT_A", "/OUT_D",
          "/SPK_L+", "/SPK_R-", "/AMP_RESET", "/AMP_FAULT", "/VSIREN", "/I2S0_BCK", "/Q1_G"]:
    if n in nets:
        print(n, sorted(nets[n]))
