"""Sinh ký hiệu và chân đế riêng của bo mẹ: ESP32-S3-DevKitC-1 (2 hàng rắc 1×22) và Conn_01x07.

Chạy: python3 scripts/make_parts.py (từ hardware/node-pcb). Ghi đè file cũ, chạy lại không đổi gì.
Chân DevKit theo bảng chân Espressif ESP32-S3-DevKitC-1 v1.1: J1 là chân 1–22, J3 là chân 23–44.
"""
SYMDIR, PRETTY = "parts.kicad_symdir", "parts.pretty"
P = 2.54

J1 = ["3V3", "3V3", "RST", "IO4", "IO5", "IO6", "IO7", "IO15", "IO16", "IO17", "IO18", "IO8",
      "IO3", "IO46", "IO9", "IO10", "IO11", "IO12", "IO13", "IO14", "5V", "G"]
J3 = ["G", "TX/IO43", "RX/IO44", "IO1", "IO2", "IO42", "IO41", "IO40", "IO39", "IO38", "IO37", "IO36",
      "IO35", "IO0", "IO45", "IO48", "IO47", "IO21", "IO20", "IO19", "G", "G"]
assert len(J1) == len(J3) == 22


def etype(num, name):
    if num == 1:
        return "power_out"      # một chân ra nguồn 3V3 (hai chân power_out cùng mạng là lỗi ERC)
    if num == 2:
        return "passive"
    if name in ("5V", "G"):
        return "power_in"
    if name == "RST":
        return "input"
    return "bidirectional"


def font(size=1.27):
    return f"(effects (font (size {size} {size})))"


def prop(name, val, x=0, y=0, hide=False):
    h = " (hide yes)" if hide else ""
    return f'\t\t(property "{name}" "{val}" (at {x:g} {y:g} 0){h} {font()})\n'


def pin(num, name, kind, x, y, angle):
    return (f'\t\t\t(pin {kind} line (at {x:g} {y:g} {angle}) (length {P:g})\n'
            f'\t\t\t\t(name "{name}" {font()}) (number "{num}" {font()}))\n')


def symbol_lib(name, body):
    return ('(kicad_symbol_lib\n\t(version 20251024)\n\t(generator "make_parts")\n'
            f'\t(symbol "{name}"\n{body}\t\t(embedded_fonts no)\n\t)\n)\n')


def devkit_symbol():
    top, bot = 13 * P, -12 * P          # chân i (1..22) ở y = (12 - i)·P
    body = ('\t\t(exclude_from_sim no) (in_bom yes) (on_board yes)\n'
            + prop("Reference", "U", 0, top + P)
            + prop("Value", "ESP32-S3-DevKitC-1", 0, bot - P)
            + prop("Footprint", "parts:ESP32-S3-DevKitC-1_Socket", hide=True)
            + prop("Datasheet", "https://docs.espressif.com/projects/esp-dev-kits/en/latest/esp32s3/esp32-s3-devkitc-1/user_guide_v1.1.html", hide=True)
            + prop("Description", "ESP32-S3-DevKitC-1 v1.1 on two 1x22 female headers (J1 = pins 1-22, J3 = pins 23-44)", hide=True)
            + '\t\t(symbol "ESP32-S3-DevKitC-1_0_1"\n'
            f'\t\t\t(rectangle (start {-5 * P:g} {top:g}) (end {5 * P:g} {bot:g}) (stroke (width 0.254) (type default)) (fill (type background)))\n'
            '\t\t)\n\t\t(symbol "ESP32-S3-DevKitC-1_1_1"\n')
    for i, name in enumerate(J1, 1):
        body += pin(i, name, etype(i, name), -6 * P, (12 - i) * P, 0)
    for i, name in enumerate(J3, 1):
        body += pin(22 + i, name, etype(22 + i, name), 6 * P, (12 - i) * P, 180)
    return symbol_lib("ESP32-S3-DevKitC-1", body + "\t\t)\n")


def conn_symbol(n):
    name = f"Conn_01x{n:02d}"
    top, bot = 1.27, -(n - 1) * P - 1.27
    body = ('\t\t(pin_names (offset 1.016) (hide yes))\n\t\t(exclude_from_sim no) (in_bom yes) (on_board yes)\n'
            + prop("Reference", "J", 0, top + P)
            + prop("Value", name, 0, bot - P)
            + prop("Footprint", "", hide=True)
            + prop("Datasheet", "", hide=True)
            + prop("Description", f"Generic connector, single row, 01x{n:02d}", hide=True)
            + f'\t\t(symbol "{name}_1_1"\n'
            f'\t\t\t(rectangle (start -1.27 {top:g}) (end 1.27 {bot:g}) (stroke (width 0.254) (type default)) (fill (type background)))\n')
    for i in range(n):
        body += pin(i + 1, f"Pin_{i + 1}", "passive", -5.08, -i * P, 0).replace(f"(length {P:g})", "(length 3.81)")
    return symbol_lib(name, body + "\t\t)\n")


def line(x1, y1, x2, y2, layer, w):
    return (f'\t(fp_line (start {x1:g} {y1:g}) (end {x2:g} {y2:g}) (stroke (width {w:g}) (type solid)) (layer "{layer}"))\n')


def rect(x1, y1, x2, y2, layer, w):
    return (line(x1, y1, x2, y1, layer, w) + line(x2, y1, x2, y2, layer, w)
            + line(x2, y2, x1, y2, layer, w) + line(x1, y2, x1, y1, layer, w))


def devkit_footprint():
    """Hai hàng rắc 1×22 cách nhau 22,86 mm. Chân 1 (3V3) ở góc trên trái, đầu ăng-ten ở phía y âm.

    Vỏ rỗng chỉ bao hai hàng rắc: khoảng giữa hai hàng (dưới DevKit, cao 8,5 mm) còn đặt được linh kiện thấp.
    Viền DevKit 25,4 × 62,87 mm và vùng ăng-ten vẽ ở F.Fab để xếp chỗ và thiết kế vỏ.
    """
    dx, last = 9 * P, 21 * P             # 22,86 và 53,34
    x0, x1, y0, y1 = -1.27, dx + 1.27, -8.0, last + 1.53   # viền DevKit
    out = ('(footprint "ESP32-S3-DevKitC-1_Socket"\n\t(version 20260206)\n\t(generator "make_parts")\n\t(layer "F.Cu")\n'
           '\t(descr "ESP32-S3-DevKitC-1 v1.1 on two 1x22 2.54mm female headers, rows 22.86mm apart")\n'
           '\t(tags "ESP32-S3 DevKitC socket")\n'
           f'\t(property "Reference" "REF**" (at {dx / 2:g} -2 0) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))\n'
           f'\t(property "Value" "ESP32-S3-DevKitC-1" (at {dx / 2:g} {y1 + 1.5:g} 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))\n'
           '\t(attr through_hole)\n')
    for cx in (0, dx):
        out += rect(cx - 1.33, -1.33, cx + 1.33, last + 1.33, "F.SilkS", 0.12)
        out += rect(cx - 1.77, -1.77, cx + 1.77, last + 1.77, "F.CrtYd", 0.05)
    out += line(-1.9, -0.6, -1.9, 0.6, "F.SilkS", 0.12)   # dấu chân 1
    out += rect(x0, y0, x1, y1, "F.Fab", 0.1)
    out += rect(x0, y0, x1, -1.5, "F.Fab", 0.1)          # vùng ăng-ten WROOM-1
    out += (f'\t(fp_text user "ANTEN" (at {dx / 2:g} -4.75 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))\n'
            f'\t(fp_text user "USB" (at {dx / 2:g} {y1 - 1.5:g} 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))\n'
            f'\t(fp_text user "${{REFERENCE}}" (at {dx / 2:g} {last / 2:g} 90) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))\n')
    for i in range(22):
        for cx, num in ((0, i + 1), (dx, i + 23)):
            shape = "rect" if num == 1 else "circle"
            out += (f'\t(pad "{num}" thru_hole {shape} (at {cx:g} {i * P:g}) (size 1.7 1.7) (drill 1) '
                    '(layers "*.Cu" "*.Mask") (remove_unused_layers no))\n')
    out += '\t(embedded_fonts no)\n'
    for cx in (0, dx):
        out += ('\t(model "${KICAD10_3DMODEL_DIR}/Connector_PinSocket_2.54mm.3dshapes/PinSocket_1x22_P2.54mm_Vertical.step"\n'
                f'\t\t(offset (xyz {cx:g} 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0)))\n')
    return out + ")\n"


if __name__ == "__main__":
    files = {
        f"{SYMDIR}/ESP32-S3-DevKitC-1.kicad_sym": devkit_symbol(),
        f"{SYMDIR}/Conn_01x07.kicad_sym": conn_symbol(7),
        f"{PRETTY}/ESP32-S3-DevKitC-1_Socket.kicad_mod": devkit_footprint(),
    }
    for path, text in files.items():
        assert text.count("(") == text.count(")"), path
        open(path, "w", encoding="utf-8").write(text)
        print("wrote", path)
    fp = files[f"{PRETTY}/ESP32-S3-DevKitC-1_Socket.kicad_mod"]
    assert fp.count('(pad "') == 44 and '(pad "44" thru_hole circle (at 22.86 53.34)' in fp
