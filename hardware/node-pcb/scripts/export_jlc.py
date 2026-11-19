"""File đặt lắp ráp JLCPCB cho một bo: BOM và CPL chỉ gồm linh kiện dán có mã LCSC, độ xoay đã chỉnh theo mô hình
3D của JLC. Phần còn lại (chân cắm, cọc vít, tụ hoá, film, cuộn SRP1770TA) in ra danh sách hàn tay.

Chạy: python3 scripts/export_jlc.py [full|sensor]  ->  fab/<bo>/<bo>-pos.csv, <bo>-bom-jlc.csv, <bo>-cpl-jlc.csv
Dừng có lỗi khi một linh kiện dán chưa có mã (thêm vào JLC hoặc HAND bên dưới) hoặc khi mã LCSC gán cho chân cắm.

Mã LCSC và độ xoay lấy từ đơn thử 2026-11-18: chọn trên trang ghép BOM của JLC, xoay trên trình xem 3D cho chấm
chân 1 của mô hình trùng chân 1 của bo. Độ xoay cộng thêm vào góc KiCad, ngược chiều kim đồng hồ như cột Rotation.
"""
import csv
import os
import shutil
import subprocess
import sys
from collections import OrderedDict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import pick  # noqa: E402

R = "R_0805_2012Metric_Pad1.20x1.40mm_HandSolder"
C = "C_0805_2012Metric_Pad1.18x1.45mm_HandSolder"
C1206 = "C_1206_3216Metric_Pad1.33x1.80mm_HandSolder"
SOIC8 = "SOIC-8_3.9x4.9mm_P1.27mm"
TO263 = "TO-263-5_TabPin3"

# (giá trị, chân đế) -> (mã LCSC, độ xoay cộng thêm)
JLC = {
    ("22uF 10V", C1206): ("C12891", 0),
    ("10uF 25V", C1206): ("C13585", 0),
    ("100nF", C): ("C49678", 0),
    ("100nF 50V", C): ("C49678", 0),
    ("10uF 10V", C): ("C15850", 0),
    ("4.7uF", C): ("C1779", 0),
    ("10pF C0G", C): ("C107107", 0),
    ("10nF", C): ("C1710", 0),
    ("1uF", C): ("C28323", 0),
    ("33nF", C): ("C1739", 0),
    ("2.2uF", C): ("C377773", 0),
    ("2.2nF C0G", C): ("C28260", 0),
    ("10nF 100V", C): ("C107135", 0),
    ("1uF 100V", "C_1210_3225Metric_Pad1.33x2.70mm_HandSolder"): ("C382212", 0),
    ("10", R): ("C17415", 0),
    ("47", R): ("C17714", 0),
    ("100", R): ("C17408", 0),
    ("470", R): ("C17710", 0),
    ("1k", R): ("C17513", 0),
    ("4.7k", R): ("C17673", 0),
    ("10k", R): ("C17414", 0),
    ("10k 1%", R): ("C17414", 0),           # cùng mã Basic với 10k (đã 1%), khỏi tốn phí Extended
    ("10k 0.1%", R): ("C54974095", 0),      # cặp vi sai op-amp: giữ 0,1%
    ("22k", R): ("C17560", 0),
    ("47k", R): ("C17713", 0),
    ("100k", R): ("C149504", 0),
    ("1M", R): ("C17514", 0),
    ("3.3", R): ("C2907317", 0),
    ("SS14", "D_SMA"): ("C2480", 0),
    ("BZT52C15", "D_SOD-123"): ("C19077412", 0),
    ("SS510 100V 5A", "D_SMC"): ("C717458", 180),
    ("SS54 40V 5A", "D_SMC"): ("C211777", 0),
    ("SS8050", "SOT-23"): ("C7420370", 180),
    ("AO3400A", "SOT-23"): ("C20917", 180),
    ("AO3401A reverse protect", "SOT-23"): ("C15127", 180),
    ("SQD50P06-15L -60V", "TO-252-2"): ("C3281500", 180),
    ("10A NANO2 0451010", "Fuse_Littelfuse-NANO2-451_453"): ("C44479", 0),
    ("2A hold (1812)", "Fuse_1812_4532Metric_Pad1.30x3.40mm_HandSolder"): ("C20812", 0),
    ("47uH 3A SRR1260", "L_Bourns_SRR1260"): ("C1329363", 0),
    ("33uH 3A SRR1260", "L_Bourns_SRR1260"): ("C840528", 0),
    ("MCP6002", SOIC8): ("C116706", 270),
    ("OPA1656", SOIC8): ("C1849431", 270),  # thay OPA1678 (C192421 hết hàng 2026-11-19), cùng chân, soát chấm chân 1
    ("TPA3251D2DDV", "HTSSOP-44_6.1x14mm_P0.635mm_TopEP4.14x7.01mm"): ("C2879301", 270),
    ("PCM5102A", "TSSOP-20_4.4x6.5mm_P0.65mm"): ("C1520792", 270),
    ("LP5907MFX-3.3 low noise", "SOT-23-5"): ("C80670", 180),
    ("LM2596S-12", TO263): ("C5349986", 180),
    ("LM2596S-5", TO263): ("C347421", 180),
    # bản module hàn (REV C)
    ("USB-C", "USB_C_Receptacle_HRO_TYPE-C-31-M-12"): ("C165948", 0),
    ("USBLC6-2SC6", "SOT-23-6"): ("C7519", 270),
    ("5.1k", R): ("C27834", 0),
    ("TLV62569DBV", "SOT-23-5"): ("C141836", 180),
    ("2.2uH 2.6A 4x4", "L_Taiyo-Yuden_NR-40xx_HandSoldering"): ("C7427099", 0),
    ("RESET", "SW_Push_1P1T_XKB_TS-1187A"): ("C318884", 0),
    ("BOOT", "SW_Push_1P1T_XKB_TS-1187A"): ("C318884", 0),
    ("BH1750FVI", "ROHM_WSOF6I"): ("C78960", 0),           # chân đế vẽ theo EasyEDA của chính mã này: không lệch
    ("MAX98357A", "TQFN-16-1EP_3x3mm_P0.5mm_EP1.23x1.23mm"): ("C910544", 270),
}
# độ xoay chưa soát trên trình xem 3D của JLC (đặt 0): script nhắc soát khi tải lên, soát xong ghi số và bỏ khỏi đây.
# Đơn REV C 2026-11-19 đã soát: USB-C, nút, BH1750, OPA1656 đúng sẵn; USBLC6, MAX98357A xoay phải 90°, TLV62569 180°.
UNVERIFIED = set()
# linh kiện dán nhưng để hàn tay: SRP1770TA-100M (C2045568) JLC hết hàng ngày đặt thử; module ESP32 (C2913202) JLC chỉ
# lắp kiểu Standard (+$25 phí cài đặt mỗi đơn), chủ nhà chọn tự hàn
HAND = {("10uH SRP1770TA", "L_Bourns_SRP1770TA_16.9x16.9mm"), ("ESP32-S3-WROOM-1-N16R8", "ESP32-S3-WROOM-1")}


def natural(ref):
    head = ref.rstrip("0123456789")
    return head, int(ref[len(head):] or 0)


def pos(cad, pcb, path, *extra):
    subprocess.run([cad, "run", "kicad-cli", "pcb", "export", "pos", "--format", "csv", "--units", "mm",
                    "--side", "both", "--exclude-dnp", *extra, "-o", path, pcb], check=True, capture_output=True)
    with open(path, newline="") as f:
        return list(csv.DictReader(f))


def main():
    B = pick()
    n = B["name"]
    out = f"fab/{n}"
    os.makedirs(out, exist_ok=True)
    os.makedirs("tmp", exist_ok=True)
    cad = shutil.which("cad") or os.path.expanduser("~/.local/bin/cad")
    rows = pos(cad, B["pcb"], f"{out}/{n}-pos.csv")
    smd = {r["Ref"] for r in pos(cad, B["pcb"], f"tmp/{n}-pos-smd.csv", "--smd-only")}

    key = lambda r: (r["Val"], r["Package"])  # noqa: E731
    missing = sorted((r["Ref"] for r in rows if r["Ref"] in smd and key(r) not in JLC and key(r) not in HAND), key=natural)
    tht = sorted((r["Ref"] for r in rows if r["Ref"] not in smd and key(r) in JLC), key=natural)
    if missing or tht:
        raise SystemExit(f"{n}: linh kiện dán chưa có mã LCSC: {missing}; mã LCSC gán cho chân cắm: {tht}")

    fit = [r for r in rows if key(r) in JLC]
    groups = OrderedDict()
    for r in fit:
        groups.setdefault(JLC[key(r)][0], []).append(r)
    with open(f"{out}/{n}-bom-jlc.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["Comment", "Designator", "Footprint", "LCSC Part #"])
        for code, rs in groups.items():
            w.writerow([rs[0]["Val"], ",".join(sorted((r["Ref"] for r in rs), key=natural)), rs[0]["Package"], code])
    with open(f"{out}/{n}-cpl-jlc.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["Designator", "Mid X", "Mid Y", "Layer", "Rotation"])
        for r in sorted(fit, key=lambda r: natural(r["Ref"])):
            rot = (float(r["Rot"]) + JLC[key(r)][1]) % 360
            w.writerow([r["Ref"], r["PosX"] + "mm", r["PosY"] + "mm", "Top" if r["Side"] == "top" else "Bottom", f"{rot:g}"])

    hand = OrderedDict()
    for r in rows:
        if key(r) not in JLC:
            hand.setdefault(r["Val"], []).append(r["Ref"])
    print(f"{n}: JLC lắp {len(fit)} linh kiện, {len(groups)} mã LCSC; hàn tay {sum(map(len, hand.values()))}:")
    todo = sorted((r["Ref"] for r in fit if JLC[key(r)][0] in UNVERIFIED), key=natural)
    if todo:
        print(f"  SOÁT HƯỚNG XOAY trên JLC (chưa đo): {','.join(todo)}")
    for val, refs in hand.items():
        print(f"  {','.join(sorted(refs, key=natural))}: {val}")


if __name__ == "__main__":
    main()
