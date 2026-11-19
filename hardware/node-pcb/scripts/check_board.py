"""Đối chiếu bo với sơ đồ (mỗi chân đúng mạng) và kiểm đường: góc 45°, bề rộng theo nhóm mạng; rãnh khoan đủ rộng.
Chạy: cad run scripts/check_board.py [full|sensor] [đường_dẫn_bo_khác]"""
import json
import math
import os
import re
import sys
from cad import kicad_pcb, kicad_sch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import pick  # noqa: E402

B = pick()
sch = kicad_sch.read(B["sch"])
brd = kicad_pcb.read(sys.argv[2] if len(sys.argv) > 2 else B["pcb"])
want = {(p.ref, p.number): p.net for p in sch.pins if not p.ref.startswith("#")}
have = {(pad.part, pad.number): pad.net for part in brd.parts for pad in part.pads if pad.number}
bad = 0
for key, net in sorted(want.items()):
    got = have.get(key, "<không có chân>")
    if net != got and not (str(net).startswith("unconnected") and str(got).startswith("unconnected")):
        print("SAI MẠNG", key, "sơ đồ", net, "bo", got); bad += 1
for key in sorted(set(have) - set(want)):
    if have[key]:
        print("CHÂN THỪA", key, have[key]); bad += 1
print(f"{B['key']}: chân {len(want)} trong sơ đồ, {bad} sai")

pro = json.load(open(B["pro"], encoding="utf-8"))["net_settings"]
width = {c["name"]: c["track_width"] for c in pro["classes"]}
cls = {p["pattern"]: p["netclass"] for p in pro["netclass_patterns"]}
NARROW_OK = {"/VSIREN": 0.6}                    # cầu hàn JP1 bước 1,3 mm
off45 = narrow = 0
for t in brd.tracks:
    if t.arc:
        continue
    for (x0, y0), (x1, y1) in zip(t.points, t.points[1:]):
        a = math.degrees(math.atan2(y1 - y0, x1 - x0)) % 45
        if min(a, 45 - a) > 0.5 and math.dist((x0, y0), (x1, y1)) > 0.05:
            off45 += 1
    need = min(width[cls.get(t.net, "Default")], NARROW_OK.get(t.net, 99))
    if t.net != "GND" and t.width + 1e-6 < need and cls.get(t.net) != "HiPower":
        narrow += 1; print("HẸP", t.net, t.width, "<", need)

# rãnh khoan (lỗ oval): JLCDFM báo đỏ dưới 0,61 mm; USB-C HRO của JLC dùng 0,6. Jack SJ1-3523N thư viện KiCad 0,4 -> nới 0,65
MIN_SLOT = 0.6
text = open(sys.argv[2] if len(sys.argv) > 2 else B["pcb"], encoding="utf-8").read()
slots = [(float(a), float(b)) for a, b in re.findall(r"\(drill oval ([\d.]+) ([\d.]+)\)", text)]
thin = [s for s in slots if min(s) + 1e-6 < MIN_SLOT]
for s in thin:
    print("RÃNH HẸP", s)
print(f"đoạn lệch 45°: {off45}, đường hẹp hơn nhóm: {narrow}, rãnh khoan {len(slots)}, hẹp hơn {MIN_SLOT} mm: {len(thin)}")
