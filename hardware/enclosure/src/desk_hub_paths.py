"""Kiểm đường lắp vỏ để bàn bản 8: màn, bo full, nguồn luồn ngang vào qua hông phải; chạm thân ở đâu thì in ra.
Chạy: cad run src/desk_hub_paths.py   (cuối cùng in "KẾT QUẢ: SẠCH" hoặc số chỗ chạm; khi ấn màn, chỉ 2 thanh bật được phép chạm)."""
import sys; from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import build123d as bd
from cad import xbf
import desk_hub as d
import full_box as fb

body = d.body_part()
X_OUT = d.W + 5.0
bad = 0

def vol(a):
    r = a & body
    return 0.0 if r is None else r.volume


def hit(name, solid, allow=0.05):
    global bad
    v = vol(solid)
    flag = v > allow
    bad += flag
    if flag or "--all" in sys.argv:
        print(f"  {'CHẠM' if flag else 'ok  '} {v:8.2f} mm³  {name}")
    return v

# 1) màn: hộp kính + mạch + linh kiện sau, đúng hệ toạ độ mặt màn
def display(ds, dd, x_to=None):
    """Màn lệch dọc mặt ds, lùi dd; x_to: kéo dài mọi khối tới x này (đường quét ngang)."""
    S, PF = d.S_MID + ds, d.PCB_F + dd
    out = None
    for (w, h), dc, t in ((d.LCD, dd + d.LCD_T / 2, d.LCD_T), (d.DPCB, PF + d.DPCB_T / 2, d.DPCB_T),
                          ((d.DPCB[0] - 20, d.DPCB[1] - 12), PF + d.DPCB_T + d.DBACK / 2, d.DBACK)):
        x0 = -w / 2
        x1 = w / 2 if x_to is None else x_to - d.CX
        b = d.at_face(S, dc, (x0 + x1) / 2) * bd.Box(x1 - x0, h, t)
        out = b if out is None else out + b
    return out

print("1. màn luồn ngang ở độ sâu trượt (kéo từ chỗ lắp ra ngoài hông phải):")
for ds in (0.0, -d.DROP):
    swept = display(ds, d.SLIDE_D - d.PCB_F, X_OUT)
    hit(f"màn trượt ngang, lệch dọc mặt {ds:+.1f}", swept)
print("2. màn ấn ra trước khi hạ 1,0 (thanh bật được phép chạm; gờ trên thì không):")
for dd in (4.3, 3.3, 2.3, 1.3, 0.6, 0.0):
    sw = display(-d.DROP, dd)
    v = vol(sw)
    print(f"     sâu +{dd:.1f}: chạm thân {v:7.2f} mm³")
print("   rồi đẩy lên 1,0 ở độ sâu cuối:")
for ds in (-1.0, -0.5, 0.0):
    v = vol(display(ds, 0.0))
    print(f"     lệch {ds:+.1f}: chạm thân {v:7.2f} mm³")

# 3) bo full: mỗi linh kiện là hộp theo trục bo, kéo dài theo +x thế giới (−x của bo) ra tới ngoài hông phải
print("3. bo full luồn ngang (hộp bao từng linh kiện theo trục bo, kéo dài ra ngoài):")
loc = d.board_loc()
board = xbf.read(str(d.REF / "node.xbf"))
items = [(c.label, c.bounding_box()) for c in board.children if c.label not in fb.MOVED]
for n, *b in fb.BACK + fb.FRONT:
    x0, y0, x1, y1, z0, z1 = b
    items.append((n, bd.BoundBox(bd.Vector(x0, -y1, z0), bd.Vector(x1, -y0, z1)) if False else (x0, -y1, x1, -y0, z0, z1)))
worst = []
for n, q in items:
    if isinstance(q, tuple):
        x0, y0, x1, y1, z0, z1 = q
    else:
        x0, y0, x1, y1, z0, z1 = q.min.X, q.min.Y, q.max.X, q.max.Y, q.min.Z, q.max.Z
    xe = 224.0 - X_OUT                                                 # x bo ứng với ngoài hông phải
    blk = loc * (bd.Pos((min(x0, xe) + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2) * bd.Box(x1 - min(x0, xe), y1 - y0, z1 - z0))
    v = vol(blk)
    if v > 0.05:
        worst.append((v, n))
for v, n in sorted(worst, reverse=True)[:12]:
    print(f"  CHẠM {v:8.2f} mm³  {n}")
bad += len(worst)

# 4) nguồn: hộp bao 116 × 66 × 35 + chân hàn 2 mm, nâng 2,5 khi luồn qua trụ
print("4. nguồn luồn ngang, nâng 2,5 mm qua trụ:")
x0, y0, z0, lx, ly, lz = d.PSU
psu = bd.Pos((x0 + X_OUT) / 2, y0 + ly / 2, z0 - 2.0 + 2.5 + (lz + 2.0) / 2) * bd.Box(X_OUT - x0, ly, lz + 2.0)
hit("nguồn trượt", psu)
# 5) hộp cảm biến: luồn ngang ở đúng độ cao lắp từ ngoài hông phải tới chỗ lắp (trước khi gắn GY-302: bỏ GY-302 khỏi phép quét)
print("5. hộp cảm biến luồn ngang ở độ cao lắp:")
box = d.sensor_tray() + d.sensor_lid()
bb = box.bounding_box()
swept = bd.extrude(bd.Plane.YZ * bd.Rectangle(1, 1), 1)
outline = d._xbox(d.CAS_X0, d.CAS_XN + d.CAS_W, d.CAS_YF, d.CAS_YB, d.CAS_Z0, d.CAS_TOP) + d._xbox(d.CAS_XN, d.CAS_X1, d.CAS_YFN, d.CAS_YB, d.CAS_Z0, d.CAS_TOP)
wide = d._xbox(d.CAS_X0, X_OUT, d.CAS_YF, d.CAS_YB, d.CAS_Z0 + 0.05, d.CAS_TOP)        # đoạn rộng kéo dài ra ngoài: phủ mọi chỗ hộp đi qua
narrow = d._xbox(d.CAS_XN, X_OUT, d.CAS_YFN, d.CAS_YB, d.CAS_Z0 + 0.05, d.CAS_TOP)
hit("hộp trượt (đoạn rộng kéo dài)", wide)
hit("hộp ở chỗ lắp", box)
print("KẾT QUẢ:", "SẠCH" if bad == 0 else f"{bad} chỗ chạm")

print("chi tiết chỗ chạm:")
def where(name, a):
    r = a & body
    if r is None or r.volume < 0.05:
        return
    for so in (r.solids() if hasattr(r, "solids") else [r]):
        q = so.bounding_box()
        print(f"  {name}: {so.volume:6.2f} mm³ x {q.min.X:.1f}..{q.max.X:.1f} y {q.min.Y:.1f}..{q.max.Y:.1f} z {q.min.Z:.1f}..{q.max.Z:.1f}")
where("nguồn", psu)
for dd in (2.3, 1.3, 0.0):
    where(f"màn ấn sâu +{dd}", display(-d.DROP, dd))
print("thanh bật x:", [(x0, x0 + d.BEAM_L) for x0 in d.BEAM_X], " gờ trên x:", [(d.CX + xc - d.LIP_W / 2, d.CX + xc + d.LIP_W / 2) for xc in d.LIP_XS])
