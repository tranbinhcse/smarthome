"""Video lắp ráp vỏ bo đầy đủ: các lớp tách rời theo trục mặt hộp rồi hạ dần vào chỗ (mặt hộp ở trên).

Mỗi khung là một mô hình (model(..., name="full_explode_NNN")); chụp bằng cùng một góc máy rồi ghép MP4:
    cad run src/full_explode.py          # dựng khung -> tmp/explode/ids.json
    python3 src/explode_video.py         # chụp mọi khung cùng góc máy, ghép -> img/full_box_assembly.mp4
Lớp từ trần lên: tấm đế, bo jack, linh kiện sau bo (PMS7003, khoang AP, tụ, RF433, SCD41/SGP41), buồng khói, bo
chính, loa, hộp gom sáng, vòng LED, đĩa sáng, hộp.
"""
import json
import shutil
import sys
from pathlib import Path

import build123d as bd
from cad import model, xbf

sys.path.insert(0, str(Path(__file__).resolve().parent))
import full_box as fb  # noqa: E402
import sensor_box as sb  # noqa: E402

HERE = Path(__file__).resolve().parent.parent
FRAMES, HOLD = 40, 18                  # khung chuyển động, khung giữ đầu/cuối (20 hình/giây)
STEP = 22.0                            # khoảng tách mỗi lớp, mm
CAM = "35:22"


def layers():
    ph = {s.label: s for s in fb.placeholders()}
    board = xbf.read(str(fb.REF / "node.xbf"))
    front = bd.Compound(children=[c for c in board.children if c.label not in fb.MOVED], label="board")
    back = [ph[n] for n, *_ in fb.BACK] + [ph["PMS7003"], ph["AP board 38x54"]]
    return [  # (tên, các phần) theo thứ tự từ trần lên
        ("base plate", [fb.full_base_plate().shape]),
        ("jack board", [fb.jack_board().shape]),
        ("back parts", back),
        ("smoke chamber", fb.chamber_big_in_box()),
        ("main board", [front, ph["TPA3251 heatsink 8"], ph["INMP441 mic"]]),
        ("speaker", [ph["speaker"]]),
        ("box", [fb.full_box().shape]),
    ]


def ease(t):
    return t * t * (3 - 2 * t)


def frame(groups, t):
    kids = []
    for rank, (name, parts) in enumerate(groups):
        dz = (1 - ease(t)) * rank * STEP
        kids.append(bd.Compound(children=[bd.Pos(0, 0, dz) * p for p in parts], label=name))
    return bd.Compound(children=kids, label="full box assembly")


if __name__ == "__main__":
    groups = layers()
    tmp = HERE / "tmp" / "explode"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    ids = [model(frame(groups, i / FRAMES), name=f"full_explode_{i:03d}").id for i in range(FRAMES + 1)]
    (tmp / "ids.json").write_text(json.dumps({"ids": ids, "hold": HOLD, "camera": CAM}))
    print("frames", len(ids), "->", tmp / "ids.json")
