"""Khối mạch in thử (chủ nhà: in bo + linh kiện ráp vào vỏ xem khớp trước khi có mạch thật).

Mỗi linh kiện cao hơn 0,5 mm là một khối theo hộp bao mô hình 3D của nó (bo thật: ref/node.xbf, node_s_front.xbf,
jack.xbf), lớn hơn hoặc bằng linh kiện thật nên khối lọt thì linh kiện lọt. LED IR là trụ Ø5 tới đầu LED (nhô qua mặt);
cổng bo jack đúng tiết diện mặt cổng. Linh kiện mặt sau theo khối giữ chỗ trong vỏ (hàn lật, nằm dẹt, PMS7003, bo AP).

Bo có linh kiện hai mặt in hai nửa tách ở giữa bo dày 1,6: nửa trên (mặt trước + 0,8 bo) và nửa dưới (mặt sau + 0,8
bo), mỗi nửa nằm phẳng trên bàn, không chống đỡ; in xong dán lưng vào nhau, 4 lỗ M3 thẳng hàng để xỏ vít canh.
Chạy: cad run src/dummies.py
"""
import sys
from pathlib import Path

import build123d as bd
from cad import model, xbf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import full_box as fb  # noqa: E402
import sensor_box as sb  # noqa: E402
from enclosure import PCB_T, box, cyl  # noqa: E402

GREY = "#b8bcc2"
MIN_H = 0.5


def outline(x0, y0, x1, y1, z0, z1, holes, hole_r, r=3.0):
    pl = bd.Pos((x0 + x1) / 2, -(y0 + y1) / 2, z0) * bd.extrude(bd.RectangleRounded(x1 - x0, y1 - y0, r), z1 - z0)
    return pl - [cyl(x, y, hole_r, z0 - 1, z1 + 1) for x, y in holes]


def part_blocks(xbf_name, skip=(), leds=(), led_tip=0.0, exact=("U1",)):
    """Khối mặt trước từ mô hình 3D bo: hộp bao từ mặt bo lên đỉnh linh kiện; LED IR là trụ Ø5 tới led_tip; linh kiện
    trong exact giữ hình thật (module ESP32: hộp bao cấn hộp gom sáng mà module thật không chạm)."""
    out = []
    for c in xbf.read(str(fb.REF / xbf_name)).children:
        if c.label.endswith("_PCB") or c.label in skip:
            continue
        bb = c.bounding_box()
        if bb.max.Z < PCB_T + MIN_H:
            continue
        if c.label in exact:
            out.extend(c.solids())
            continue
        if c.label in leds:
            x, y = (bb.min.X + bb.max.X) / 2, -(bb.min.Y + bb.max.Y) / 2
            out.append(cyl(x, y, 2.5, PCB_T, led_tip))
            continue
        out.append(box(bb.min.X, -bb.max.Y, bb.max.X, -bb.min.Y, PCB_T - 0.01, bb.max.Z))
    return out


def halves(board, front, back):
    """(nửa trên, nửa dưới) tại chỗ trong vỏ (toạ độ bo)."""
    top = board & box(-1e3, -1e3, 1e3, 1e3, PCB_T / 2, PCB_T)
    top = top.fuse(*front).clean()
    bot = board & box(-1e3, -1e3, 1e3, 1e3, 0, PCB_T / 2)
    bot = bot.fuse(*back).clean() if back else bot
    return top, bot


def bed(top, bot):
    """Đặt hai nửa nằm trên bàn in: nửa trên úp mặt cắt xuống, nửa dưới lật."""
    return sb.on_bed(top, 0, 0), sb.on_bed(bd.Rot(180, 0, 0) * bot, 0, 0)


def named(shape, label):
    shape.label, shape.color = label, GREY
    return shape


# ---- bo đầy đủ (vỏ lục giác full_box.py)
def full():
    board = outline(*fb.BOARD, 0, PCB_T, fb.HOLES, 1.6)
    front = part_blocks("node.xbf", skip=fb.MOVED, leds=("D1", "D2"), led_tip=fb.Z_FACE_OUT + 2.0)
    front += [box(x0, y0, x1, y1, z0, z1) for _, x0, y0, x1, y1, z0, z1 in fb.FRONT]
    front.append(box(*fb.MIC, *fb.MIC_Z))
    back = [box(x0, y0, x1, y1, z0, z1 + 0.01) for _, x0, y0, x1, y1, z0, z1 in fb.BACK]
    back.append(box(*fb.PMS_BOX, -2.5 - sb.PMS[2], 0.01))             # PMS7003 + băng keo 2,5 (bo AP in riêng)
    return halves(board, front, back)


# ---- bo cảm biến (vỏ lục giác sensor_box.py)
def sensor():
    board = outline(50.0, 50.0, 150.0, 120.0, 0, PCB_T, sb.HOLES, 1.6)
    front = part_blocks("node_s_front.xbf", leds=("D1", "D2"), led_tip=PCB_T + 11.6)
    front.append(box(*sb.MIC, *sb.MIC_Z))
    back = [box(x0, y0, x1, y1, z0, z1 + 0.01) for _, x0, y0, x1, y1, z0, z1 in sb.BACK_PARTS]
    back.append(box(*sb.PMS_BOX, sb.PMS_Z[0], 0.01))
    return halves(board, front, back)


# ---- bo jack (một mặt) và bo AP
def jack():
    """Tại chỗ trong vỏ (mặt dưới bo ở IO_Z)."""
    x0, y0, x1, y1 = fb.IO_BOARD
    b = outline(x0, y0, x1, y1, 0, PCB_T, fb.IO_SCREWS, 1.1)
    xf = fb.CX + fb.F_OUT / 2 - fb.NICHE[2]
    for name, y, w, h, d, r, back in fb.IO_JACKS:
        b = b.fuse(bd.Pos(0, 0, -fb.IO_Z) * fb.jack_face(y, w, h, r, xf - back - d, d))
    for name, y, z in fb.IR_SIDE:                          # LED IR Ø5 / mắt thu: khối trụ tới sau mặt vách 0,2
        b = b.fuse(bd.Pos(xf - 0.2 - 4.0, -y, z - fb.IO_Z) * bd.Rot(0, 90, 0) * bd.Cylinder(2.5, 8.0))
    return bd.Pos(0, 0, fb.IO_Z) * b.clean()


def ap():
    """Tại chỗ trong vỏ: bo áp băng keo dưới lưng bo chính, linh kiện quay về trần."""
    x0, y0, x1, y1 = fb.AP_BOARD
    b = outline(x0, y0, x1, y1, 0, PCB_T, fb.AP_HOLES, 1.1, r=2.0)
    b = b.fuse(box(x0 + 1, y0 + 1, x1 - 1, y1 - 1, PCB_T - 0.01, PCB_T + fb.AP_PARTS_H)).clean()
    return bd.Pos(0, 0, fb.AP_Z[1]) * bd.Rot(180, 0, 0) * bd.Pos(0, 0, 0) * b


@model
def dummy_full_top():
    return named(bed(*full())[0], "full board top half")


@model
def dummy_full_bottom():
    return named(bed(*full())[1], "full board bottom half")


@model
def dummy_sensor_top():
    return named(bed(*sensor())[0], "sensor board top half")


@model
def dummy_sensor_bottom():
    return named(bed(*sensor())[1], "sensor board bottom half")


@model
def dummy_jack():
    return named(sb.on_bed(jack(), 0, 0), "jack board")


@model
def dummy_ap():
    return named(sb.on_bed(ap(), 0, 0), "AP board")


@model
def dummy_full_fit():
    """Khối in thử đặt lại vào vỏ đầy đủ để kiểm va chạm (khối hộp bao to hơn linh kiện thật)."""
    top, bot = full()
    parts = [named(top, "full top"), named(bot, "full bottom"), named(jack(), "jack"), named(ap(), "AP"),
             fb.full_box().shape, fb.full_base_plate().shape,
             *fb.chamber_big_in_box()]
    ph = {s.label: s for s in fb.placeholders()}
    parts += [ph["speaker"]]
    return bd.Compound(children=parts, label="full dummy fit")


@model
def dummy_sensor_fit():
    """Khối in thử đặt lại vào vỏ cảm biến để kiểm va chạm."""
    top, bot = sensor()
    ph = {s.label: s for s in sb.placeholders()}
    parts = [named(top, "sensor top"), named(bot, "sensor bottom"), sb.sensor_box().shape, sb.sensor_slide_plate().shape,
             *sb.chamber_in_box(), ph["speaker"]]
    return bd.Compound(children=parts, label="sensor dummy fit")


if __name__ == "__main__":
    dummy_full_top()
    dummy_full_bottom()
    dummy_sensor_top()
    dummy_sensor_bottom()
    dummy_jack()
    dummy_ap()
    dummy_full_fit()
    dummy_sensor_fit()
