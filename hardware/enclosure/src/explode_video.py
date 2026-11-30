"""Chụp các khung src/full_explode.py bằng một góc máy cố định (lấy từ khung tách xa nhất) rồi ghép MP4 20 hình/giây.
Chạy: python3 src/explode_video.py   (sau cad run src/full_explode.py)
"""
import json
import shutil
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
TMP = HERE / "tmp" / "explode"
CAD = shutil.which("cad")


def snap(doc_id, png, camera):
    out = subprocess.run([CAD, "model", "snapshot", doc_id, str(png), "--camera", camera, "--width", "1280",
                          "--height", "960", "--json"], check=True, capture_output=True, text=True).stdout
    return json.loads(out[out.index("{"):])


def find(d, key):
    if isinstance(d, dict):
        if key in d:
            return d[key]
        for v in d.values():
            r = find(v, key)
            if r is not None:
                return r
    if isinstance(d, list):
        for v in d:
            r = find(v, key)
            if r is not None:
                return r
    return None


def main():
    job = json.loads((TMP / "ids.json").read_text())
    ids, hold = job["ids"], job["hold"]
    cam = find(snap(ids[0], TMP / "f000.png", job["camera"]), "settledCamera")
    assert cam, "không lấy được góc máy"
    for i, doc in enumerate(ids[1:], 1):
        snap(doc, TMP / f"f{i:03d}.png", json.dumps(cam))
    n = len(ids) - 1
    seq = [0] * hold + list(range(n + 1)) + [n] * (hold * 2)
    for k, i in enumerate(seq):
        (TMP / f"v{k:04d}.png").write_bytes((TMP / f"f{i:03d}.png").read_bytes())
    mp4 = HERE / "img" / "full_box_assembly.mp4"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", "20", "-i", str(TMP / "v%04d.png"),
                    "-vf", "format=yuv420p", "-c:v", "libx264", "-crf", "20", str(mp4)], check=True)
    print("wrote", mp4, len(seq), "frames,", round(len(seq) / 20, 1), "s")


if __name__ == "__main__":
    main()
