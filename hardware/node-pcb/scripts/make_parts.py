"""Sinh ký hiệu và chân đế riêng của bo mẹ: BH1750FVI (vỏ WSOF6I), Conn_01x07 và Conn_01x08.

Chạy: python3 scripts/make_parts.py (từ hardware/node-pcb). Ghi đè file cũ, chạy lại không đổi gì.
BH1750FVI: chân theo ROHM (1 VCC, 2 ADDR, 3 GND, 4 SDA, 5 DVI, 6 SCL); pad theo chân đế WSOF-6 của LCSC/EasyEDA cho
mã C78960: hai hàng cách tâm 2,855 mm, bước 0,5 mm, pad 0,505 × 0,28 mm; pad tản nhiệt giữa 1,5 × 1,2 mm không nối mạng.
Các ký hiệu và chân đế khác chép từ thư viện KiCad (kicad-symbols, kicad-footprints).
"""
SYMDIR, PRETTY = "parts.kicad_symdir", "parts.pretty"
P = 2.54
BH1750 = [("VCC", "power_in"), ("ADDR", "input"), ("GND", "power_in"), ("SDA", "bidirectional"), ("DVI", "input"),
          ("SCL", "input")]


def font(size=1.27):
    return f"(effects (font (size {size} {size})))"


def prop(name, val, x=0, y=0, hide=False):
    h = " (hide yes)" if hide else ""
    return f'\t\t(property "{name}" "{val}" (at {x:g} {y:g} 0){h} {font()})\n'


def pin(num, name, kind, x, y, angle, length=P):
    return (f'\t\t\t(pin {kind} line (at {x:g} {y:g} {angle}) (length {length:g})\n'
            f'\t\t\t\t(name "{name}" {font()}) (number "{num}" {font()}))\n')


def symbol_lib(name, body):
    return ('(kicad_symbol_lib\n\t(version 20251024)\n\t(generator "make_parts")\n'
            f'\t(symbol "{name}"\n{body}\t\t(embedded_fonts no)\n\t)\n)\n')


def bh1750_symbol():
    top, bot = 2 * P, -2 * P
    body = ('\t\t(exclude_from_sim no) (in_bom yes) (on_board yes)\n'
            + prop("Reference", "U", 0, top + P)
            + prop("Value", "BH1750FVI", 0, bot - P)
            + prop("Footprint", "parts:ROHM_WSOF6I", hide=True)
            + prop("Datasheet", "https://www.mouser.com/datasheet/2/348/bh1750fvi-e-186247.pdf", hide=True)
            + prop("Description", "Digital ambient light sensor, I2C, WSOF6I", hide=True)
            + '\t\t(symbol "BH1750FVI_0_1"\n'
            f'\t\t\t(rectangle (start {-3 * P:g} {top:g}) (end {3 * P:g} {bot:g}) (stroke (width 0.254) (type default)) (fill (type background)))\n'
            '\t\t)\n\t\t(symbol "BH1750FVI_1_1"\n')
    for i, (name, kind) in enumerate(BH1750, 1):          # 1-3 bên trái từ trên xuống, 4-6 bên phải từ dưới lên
        x, angle, y = (-4 * P, 0, (2 - i) * P) if i <= 3 else (4 * P, 180, (i - 5) * P)
        body += pin(i, name, kind, x, y, angle)
    return symbol_lib("BH1750FVI", body + "\t\t)\n")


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
        body += pin(i + 1, f"Pin_{i + 1}", "passive", -5.08, -i * P, 0, 3.81)
    return symbol_lib(name, body + "\t\t)\n")


def line(x1, y1, x2, y2, layer, w):
    return (f'\t(fp_line (start {x1:g} {y1:g}) (end {x2:g} {y2:g}) (stroke (width {w:g}) (type solid)) (layer "{layer}"))\n')


def rect(x1, y1, x2, y2, layer, w):
    return (line(x1, y1, x2, y1, layer, w) + line(x2, y1, x2, y2, layer, w)
            + line(x2, y2, x1, y2, layer, w) + line(x1, y2, x1, y1, layer, w))


def bh1750_footprint():
    out = ('(footprint "ROHM_WSOF6I"\n\t(version 20260206)\n\t(generator "make_parts")\n\t(layer "F.Cu")\n'
           '\t(descr "ROHM WSOF6I 3.0x1.6mm, pitch 0.5mm (BH1750FVI), land pattern from LCSC C78960")\n'
           '\t(tags "WSOF6I BH1750")\n'
           '\t(property "Reference" "REF**" (at 0 -2.2 0) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))\n'
           '\t(property "Value" "BH1750FVI" (at 0 2.2 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))\n'
           '\t(attr smd)\n')
    out += rect(-0.8, -1.5, 0.8, 1.5, "F.Fab", 0.1)
    out += rect(-1.95, -1.1, 1.95, 1.1, "F.CrtYd", 0.05)
    out += line(-1.9, -1.0, -1.4, -1.0, "F.SilkS", 0.12)   # dấu chân 1
    for i in range(6):
        x, y = (-1.4275, (i - 1) * 0.5) if i < 3 else (1.4275, (4 - i) * 0.5)
        out += (f'\t(pad "{i + 1}" smd rect (at {x:g} {y:g}) (size 0.505 0.28) '
                '(layers "F.Cu" "F.Paste" "F.Mask"))\n')
    out += '\t(pad "7" smd rect (at 0 0) (size 1.5 1.2) (layers "F.Cu" "F.Paste" "F.Mask"))\n'
    return out + '\t(embedded_fonts no)\n)\n'


if __name__ == "__main__":
    files = {
        f"{SYMDIR}/BH1750FVI.kicad_sym": bh1750_symbol(),
        f"{SYMDIR}/Conn_01x07.kicad_sym": conn_symbol(7),
        f"{SYMDIR}/Conn_01x08.kicad_sym": conn_symbol(8),
        f"{PRETTY}/ROHM_WSOF6I.kicad_mod": bh1750_footprint(),
    }
    for path, text in files.items():
        assert text.count("(") == text.count(")"), path
        open(path, "w", encoding="utf-8").write(text)
        print("wrote", path)
    fp = files[f"{PRETTY}/ROHM_WSOF6I.kicad_mod"]
    assert fp.count('(pad "') == 7 and '(pad "1" smd rect (at -1.4275 -0.5)' in fp and '(pad "6" smd rect (at 1.4275 -0.5)' in fp
