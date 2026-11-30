"""Cắt lớp cả bộ vỏ cảm biến trên một bàn Bambu Lab A1 + AMS: hộp, tấm đế (nhựa 1 trắng),
buồng khói, nắp buồng (nhựa 2 đen). Vị trí lấy từ mô hình sensor_print_plate (sensor_box.py), xuất sẵn ra
print/sensor_all/layout.3mf bằng `cad model export <id sensor_print_plate> print/sensor_all/layout.3mf --tolerance 0.02`.

Bambu Studio dòng lệnh không gán nhựa theo vật, nên nạp trước (giữ nguyên chỗ), sửa Metadata/model_settings.config,
đặt tháp xả nhựa vào góc trống rồi mới cắt lớp. Chạy từ hardware/enclosure: python3 src/slice_sensor_all.py
"""
import json
import re
import subprocess
import zipfile
from pathlib import Path

BS = "/Applications/BambuStudio.app/Contents/MacOS/BambuStudio"
HERE = Path(__file__).resolve().parent.parent
PRESETS = HERE / "print" / "presets"
OUT = HERE / "print" / "sensor_all"
FILAMENT = {"sensor box": 1, "base plate": 1, "smoke chamber": 2, "smoke chamber cap": 2}
COLOURS = ["#F2F1EE", "#1B1B1B"]              # trắng, đen: để chọn đúng khe AMS khi gửi in
TOWER = (165, 10)                              # góc phải dưới, ngoài mọi vật (sensor_print_plate)
FLUSH = {(1, 2): 120, (2, 1): 600}             # mm³ xả khi đổi từ → sang:
#                                              đen sang trắng/trong xả nhiều cho hộp trắng không vệt xám


def run(*args):
    subprocess.run([BS, *map(str, args)], check=True, capture_output=True)


def rewrite(path, edits):
    with zipfile.ZipFile(path) as z:
        items = [(i, z.read(i.filename)) for i in z.infolist()]
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for info, data in items:
            z.writestr(info, edits[info.filename](data.decode()).encode() if info.filename in edits else data)


def assign(cfg):
    """Gán nhựa cho từng vật và phần của nó theo tên."""
    out, seen = [], set()
    for block in re.split(r"(?=<object id=)", cfg):
        name = re.search(r'<metadata key="name" value="([^"]+)"/>', block)
        if block.startswith("<object") and name:
            seen.add(name.group(1))
            block = re.sub(r'(<metadata key="extruder" value=")\d+(")', rf"\g<1>{FILAMENT[name.group(1)]}\g<2>", block)
        out.append(block)
    assert seen == set(FILAMENT), f"vật trong file khác danh sách: {seen ^ set(FILAMENT)}"
    return "".join(out)


def settings(text):
    c = json.loads(text)
    n = len(COLOURS)
    c["filament_colour"] = COLOURS
    c["flush_volumes_matrix"] = [str(FLUSH.get((i, j), 0)) for i in range(1, n + 1) for j in range(1, n + 1)]   # n × n
    c["wipe_tower_x"], c["wipe_tower_y"] = [str(TOWER[0])], [str(TOWER[1])]
    return json.dumps(c, indent=4)


def main():
    fil = ";".join([str(PRESETS / "filament-1.json")] * len(COLOURS))
    run(OUT / "layout.3mf", "--arrange", "0", "--load-settings", f"{PRESETS / 'process.json'};{PRESETS / 'printer.json'}",
        "--load-filaments", fil, "--outputdir", OUT, "--export-3mf", "project.3mf")
    project = OUT / "project.3mf"
    rewrite(project, {"Metadata/model_settings.config": assign, "Metadata/project_settings.config": settings})
    run(project, "--slice", "0", "--outputdir", OUT, "--export-3mf", "sensor_all.gcode.3mf")
    r = json.loads((OUT / "result.json").read_text())
    plate = r["sliced_plates"][0]
    used = {f["id"]: round(f["main_used_g"], 1) for f in plate["filaments"]}
    total = {f["id"]: round(f["total_used_g"], 1) for f in plate["filaments"]}
    assert r["return_code"] == 0 and len(used) == len(COLOURS), f"phải dùng {len(COLOURS)} nhựa: {used}"
    swaps = len(re.findall(r"^T[0-9]+$", (OUT / "plate_1.gcode").read_text(), re.M))
    print(f"{r['error_string']} {plate['main_predication'] / 60:.0f} phút; nhựa vào vật (g) {used}, "
          f"cả xả (g) {total}; {swaps} lần chọn nhựa")


if __name__ == "__main__":
    main()
