"""Tìm nhóm GND bị tách: đồ thị liên thông của mảng đồng hai mặt, via, chân xuyên lỗ, dây và pad dán GND.

Chạy: cad run scripts/gnd_islands.py [full|sensor]. In mọi nhóm ngoài nhóm lớn nhất (khung toạ độ, pad trong nhóm).
"""
import math
import os
import sys
from cad import kicad_pcb
from cad.kicad_pcb import inside

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import pick  # noqa: E402

B = pick()
b = kicad_pcb.read(B["pcb"])
parent = {}


def find(a):
    while parent.setdefault(a, a) != a:
        parent[a] = parent[parent[a]]
        a = parent[a]
    return a


def union(a, c):
    parent[find(a)] = find(c)


polys = {}                                   # (lớp, i) -> đa giác
for z in b.zones:
    if z.net != "GND":
        continue
    layer = str(getattr(z, "layer", z.layers))
    for i, poly in enumerate(z.fills):
        key = ("F" if "F.Cu" in layer else "B", len(polys))
        polys[key] = poly
        find(key)


def polys_at(pt, layers):
    return [k for k, p in polys.items() if k[0] in layers and inside(pt, p)]


points = {}                                  # nút điểm: via, pad -> (toạ độ, lớp, bán kính chạm mảng đồng)
for v in b.vias:
    if v.net == "GND":
        points[("via", v.at)] = (v.at, "FB", v.diameter / 2 + 0.15)
same = {}                                    # pad cùng số chồng lên nhau là một (pad giữa có via); pad cùng số ở chỗ khác
                                             # (hai chân nút bấm) KiCad không coi là nối: không gộp
for part in b.parts:
    for i, pad in enumerate(part.pads):
        if pad.net == "GND":
            poly = getattr(pad, "polygon", None) or [pad.at]
            r = max(math.dist(pad.at, q) for q in poly) + 0.15 if len(poly) > 1 else 0.6
            key = ("pad", f"{pad.part}.{pad.number}", i)
            points[key] = (pad.at, "FB" if pad.drill else ("F" if pad.side == "top" else "B"), r)
            same.setdefault(key[1], []).append(key)
for key, (at, layers, r) in points.items():
    find(key)
    ring = [at] + [(at[0] + r * math.cos(a * math.pi / 8), at[1] + r * math.sin(a * math.pi / 8)) for a in range(16)]
    for pt in ring:
        for k in polys_at(pt, layers):
            union(key, k)
for keys in same.values():
    for i, a in enumerate(keys):
        for c in keys[i + 1:]:
            if math.dist(points[a][0], points[c][0]) < 0.5:
                union(a, c)
for t in b.tracks:
    if t.net != "GND":
        continue
    lay = "F" if "F" in str(t.layer) else "B"
    key = ("trk", id(t))
    find(key)
    for x, y in (t.points[0], t.points[-1]):             # đoạn dây nối tiếp nhau qua đầu mút chung
        union(key, ("end", lay, round(x, 2), round(y, 2)))
    for (x0, y0), (x1, y1) in zip(t.points, t.points[1:]):
        n = max(1, int(math.dist((x0, y0), (x1, y1)) / 0.3))
        for i in range(n + 1):
            pt = (x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)
            for k in polys_at(pt, lay):
                union(key, k)
        for pk, (at, layers, _r) in points.items():
            if lay in layers and (math.dist(at, (x0, y0)) < 0.15 or math.dist(at, (x1, y1)) < 0.15):
                union(key, pk)

groups = {}
for k in list(parent):
    groups.setdefault(find(k), []).append(k)
big = max(groups.values(), key=len)
for g in groups.values():
    if g is big:
        continue
    pads = sorted({k[1] for k in g if k[0] == "pad"})
    pts = [polys[k] for k in g if k in polys]
    xs = [p[0] for poly in pts for p in poly] + [points[k][0][0] for k in g if k in points]
    ys = [p[1] for poly in pts for p in poly] + [points[k][0][1] for k in g if k in points]
    if not pads and not any(k[0] in ("via", "trk") for k in g):
        continue                             # mảnh đồng trống không chạm gì: KiCad tự bỏ, không phải lỗi nối
    print(f"NHÓM TÁCH: x {min(xs):.1f}..{max(xs):.1f} y {min(ys):.1f}..{max(ys):.1f} pads {pads[:10]} "
          f"vias {sum(1 for k in g if k[0] == 'via')}")
print(B["key"], "nhóm GND:", len(groups), "| nhóm lớn nhất:", len(big))
