"""Đánh dấu 'bắt buộc đỡ' (paint_supports=4, Bambu Studio) cho các tam giác chìa ra NGOÀI vỏ sát bàn in của thân in đứng:
mặt chúc xuống theo phương in (+x máy) quá ~32°, cách bàn < 14 mm, khoảng không ngay dưới nằm ngoài vỏ. Cắt lớp với tree(manual)
thì chỉ những chỗ này có support (dải vát chân, đầu tấm than, đáy rãnh LED hông trái); lòng máy không có cây đỡ.
Chạy: cad run src/paint_support.py 3MF/desk_hub_body.3mf print/desk_hub_body/desk_hub_body_paint.3mf      (thân)
      cad run src/paint_support.py 3MF/desk_hub_cover.3mf print/desk_hub_cover/desk_hub_cover_paint.3mf -1  (nắp)"""
import re, sys, zipfile, math
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build123d as bd
import desk_hub as d

src, dst = sys.argv[1], sys.argv[2]
UP = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0          # +1: thân (lên = +x), −1: nắp (lên = −x)
BED = 0.0 if UP > 0 else d.W
zin = zipfile.ZipFile(src)
model = zin.read("3D/3dmodel.model").decode()
vs = [tuple(map(float, m)) for m in re.findall(r'<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/>', model)]
env = d.body()
count, cand = 0, 0

def paint(m):
    global count, cand
    a, b, c = (int(m.group(i)) for i in (1, 2, 3))
    p, q, r = vs[a], vs[b], vs[c]
    u = [q[i] - p[i] for i in range(3)]; w = [r[i] - p[i] for i in range(3)]
    n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]
    ln = math.sqrt(sum(x * x for x in n)) or 1.0
    n = [x / ln for x in n]
    cx = [(p[i] + q[i] + r[i]) / 3 for i in range(3)]
    h = (cx[0] - BED) * UP                                              # cao so với bàn in
    if n[0] * UP > -0.85 or h > 14.0 or h < 0.3:
        return m.group(0)
    cand += 1
    probe = bd.Vector(cx[0] + n[0] * 1.0, cx[1] + n[1] * 1.0, cx[2] + n[2] * 1.0)
    if env.is_inside(probe):
        return m.group(0)
    count += 1
    return m.group(0)[:-2] + ' paint_supports="4"/>'

out = re.sub(r'<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/>', paint, model)
with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zo:
    for it in zin.infolist():
        zo.writestr(it, out if it.filename == "3D/3dmodel.model" else zin.read(it.filename))
print(f"tam giác ứng viên {cand}, đánh dấu đỡ {count}")
