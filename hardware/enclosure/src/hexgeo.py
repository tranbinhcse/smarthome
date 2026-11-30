"""Hình học vỏ lục giác đều dùng chung cho vỏ cảm biến (sensor_box.py) và vỏ bo đầy đủ (full_box.py).

Lục giác đỉnh trên/dưới, hai cạnh trái/phải đứng; toạ độ KiCad (x, y xuống), mô hình X = x, Y = -y, Z lên phòng.
"""
import math

import build123d as bd

EDGES = {"top_right": (0, 1), "right": (1, 2), "bottom_right": (2, 3), "bottom_left": (3, 4), "left": (4, 5),
         "top_left": (5, 0)}


def inside(x, y, poly):
    s = None
    for (x0, y0), (x1, y1) in zip(poly, poly[1:] + poly[:1]):
        c = (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)
        if s is None:
            s = c > 0
        elif (c > 0) != s:
            return False
    return True


def up(sketch, z0, z1):
    """Đùn phác 2D lên +Z từ z0 tới z1 (phác lật y nên pháp tuyến quay xuống: ép chiều)."""
    return bd.Pos(0, 0, z0) * bd.extrude(sketch, z1 - z0, dir=(0, 0, 1))


class Hex:
    """Vỏ lục giác tâm (cx, cy), f_out giữa hai cạnh phẳng ngoài, vách wall, góc bo r_corner."""

    def __init__(self, cx, cy, f_out, wall, r_corner):
        self.cx, self.cy, self.f_out, self.wall, self.r_corner = cx, cy, f_out, wall, r_corner
        self.f_in = f_out - 2 * wall
        self.inner = self.pts(self.f_in)

    def pts(self, F):
        """6 đỉnh lục giác (KiCad), bắt đầu từ đỉnh trên."""
        R = F / math.sqrt(3)
        return [(self.cx + R * math.cos(math.radians(a)), self.cy + R * math.sin(math.radians(a)))
                for a in (-90, -30, 30, 90, 150, 210)]

    def sketch(self, F, r):
        return bd.fillet(bd.Polygon(*[(x, -y) for x, y in self.pts(F)], align=None).vertices(), r)

    def prism(self, F, r, z0, z1, fillet=0.0, tail=False):
        """Lăng trụ z0..z1, mép trên bo tròn `fillet`. tail: cung chỉ xuống tới 45°, phần sát mặt trên là vát 45° tiếp
        tuyến (in úp mặt xuống bàn thì cung tròn sát bàn bị treo, vát 45° thì không)."""
        body = up(self.sketch(F, r), z0, z1)
        if fillet <= 0:
            return body
        body = bd.fillet(body.faces().sort_by(bd.Axis.Z)[-1].edges(), fillet)
        if tail:
            h = fillet * (1 - math.sqrt(0.5))              # điểm 45° trên cung: lùi vào h, cách mặt h
            cham = bd.loft([bd.Plane.XY.offset(z1 - h) * self.sketch(F - 2 * h, r - h),
                            bd.Plane.XY.offset(z1) * self.sketch(F - 4 * h, r - 2 * h)])
            body = body.fuse(cham).clean()
        return body

    def edge_frame(self, name):
        """(trung điểm, vectơ dọc cạnh u, pháp tuyến vào trong n, chiều dài) của cạnh trong (KiCad)."""
        i, j = EDGES[name]
        (x0, y0), (x1, y1) = self.inner[i], self.inner[j]
        L = math.dist((x0, y0), (x1, y1))
        u = ((x1 - x0) / L, (y1 - y0) / L)
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        n = (-u[1], u[0])
        if (self.cx - mx) * n[0] + (self.cy - my) * n[1] < 0:
            n = (-n[0], -n[1])
        return (mx, my), u, n, L

    def flat_half(self, name):
        """Nửa chiều dài đoạn vách trong phẳng (trừ góc bo)."""
        return self.edge_frame(name)[3] / 2 - (self.r_corner - self.wall) * math.tan(math.radians(30))

    def on_edge(self, name, t, width, prof):
        """Lăng trụ bám mặt trong cạnh `name`, tâm cách trung điểm cạnh t (dọc cạnh), rộng width; prof [(nhô vào, z)]."""
        (mx, my), u, n, _ = self.edge_frame(name)
        px, py = mx + u[0] * t, my + u[1] * t
        x_dir = bd.Vector(n[0], -n[1], 0)
        z_dir = bd.Vector(u[0], -u[1], 0)
        if z_dir.cross(x_dir).Z < 0:
            z_dir = -z_dir
        pl = bd.Plane(origin=(px, -py, 0), x_dir=x_dir, z_dir=z_dir)
        return bd.extrude(pl * bd.Polygon(*prof, align=None), width / 2, both=True)

    def wall_cut(self, name, t0, t1, z0, z1, inset=0.5):
        """Ô cắt xuyên vách cạnh `name` từ t0 tới t1 (dọc cạnh)."""
        return self.on_edge(name, (t0 + t1) / 2, t1 - t0, [(-self.wall - 1, z0), (inset, z0), (inset, z1),
                                                             (-self.wall - 1, z1)])

    def band(self, a, b, z0, z1, gaps=()):
        """Vành z0..z1 giữa hai đường lùi a < b vào trong từ mặt ngoài vách, bỏ các đoạn gaps [(cạnh, t0, t1)]."""
        ring = up(self.sketch(self.f_out - 2 * a, self.r_corner - a), z0, z1) - \
            up(self.sketch(self.f_out - 2 * b, self.r_corner - b), z0 - 1, z1 + 1)
        for e, t0, t1 in gaps:
            ring -= self.on_edge(e, (t0 + t1) / 2, t1 - t0, [(-self.wall - 1, z0 - 1), (1, z0 - 1), (1, z1 + 1),
                                                             (-self.wall - 1, z1 + 1)])
        return ring

    def foot(self, name, x, y):
        """Toạ độ dọc cạnh (t) và khoảng cách vào trong từ cạnh trong tới điểm (x, y)."""
        (mx, my), u, n, _ = self.edge_frame(name)
        return (x - mx) * u[0] + (y - my) * u[1], (x - mx) * n[0] + (y - my) * n[1]

    def vents(self, rows, keep=(), w=2.0, pitch=4.0, edges=tuple(EDGES)):
        """Nhóm khe căn giữa mỗi cạnh (bỏ góc bo và đoạn trong `keep` [(cạnh, t0, t1)]); keep đối xứng thì khe đối xứng."""
        out = []
        for name in edges:
            half = self.edge_frame(name)[3] / 2 - self.r_corner - 4.0
            n = int((2 * half - w) // pitch) + 1
            for i in range(n):
                c = (i - (n - 1) / 2) * pitch                # chủ nhà 2026-11-20: khe lệch về một đầu cạnh, căn giữa
                lo, hi = c - w / 2, c + w / 2
                if any(e == name and lo < b and hi > a for e, a, b in keep):
                    continue
                out += [self.wall_cut(name, lo, hi, z0, z1, inset=0.01) for z0, z1 in rows]
        return out
