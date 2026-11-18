"""Dựng sơ đồ nguyên lý cụm cảm biến từ đặc tả (README.md). Chạy: cad run scripts/build_schematic.py

Dựng lại từ đầu mỗi lần (xoá node.kicad_sch trước). Mỗi chân nối bằng một đoạn dây ngắn tới nhãn mạng
(hoặc ký hiệu nguồn cho GND/+5V/+3V3); chân bỏ trống có dấu không nối. Linh kiện chỉ có ở bản đầy đủ
mang trường "Variant" = "Đầy đủ" (bản cảm biến để trống chúng).
"""
import os
from cad import kicad_sch
from kicode.geometry import Vector2
import kicode.schematic_types as st

SCH = "node.kicad_sch"
G = 2.54  # lưới

FP = {
    "R": "parts:R_0805_2012Metric_Pad1.20x1.40mm_HandSolder",
    "C": "parts:C_0805_2012Metric_Pad1.18x1.45mm_HandSolder",
    "C1206": "parts:C_1206_3216Metric_Pad1.33x1.80mm_HandSolder",
    "LED0805": "parts:LED_0805_2012Metric_Pad1.15x1.40mm_HandSolder",
    "LED5": "parts:LED_D5.0mm",
    "SOT23": "parts:SOT-23", "SOT235": "parts:SOT-23-5", "SOT236": "parts:SOT-23-6",
    "SOIC8": "parts:SOIC-8_3.9x4.9mm_P1.27mm", "TSSOP20": "parts:TSSOP-20_4.4x6.5mm_P0.65mm",
    "SMA": "parts:D_SMA", "IND": "parts:L_Taiyo-Yuden_NR-40xx_HandSoldering",
    "FUSE": "parts:Fuse_1812_4532Metric_Pad1.30x3.40mm_HandSolder",
    "USBC": "parts:USB_C_Receptacle_HRO_TYPE-C-31-M-12",
    "TB2": "parts:TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
    "SOCK4": "parts:PinSocket_1x04_P2.54mm_Vertical", "SOCK5": "parts:PinSocket_1x05_P2.54mm_Vertical",
    "HDR6": "parts:PinHeader_1x06_P2.54mm_Vertical", "PMS": "parts:PinHeader_2x05_P1.27mm_Vertical",
    "JST4": "parts:JST_PH_B4B-PH-K_1x04_P2.00mm_Vertical", "JACK": "parts:Jack_3.5mm_CUI_SJ1-3523N_Horizontal",
    "BTN": "parts:SW_PUSH_6mm", "TRIM": "parts:Potentiometer_Bourns_3296W_Vertical",
    "JP3": "parts:SolderJumper-3_P1.3mm_Bridged12_RoundedPad1.0x1.5mm", "MH": "parts:MountingHole_3.2mm_M3",
    "IRRX": "parts:Vishay_MOLD-3Pin", "ESP": "parts:ESP32-S3-WROOM-1",
    "SRX": "parts:RF433_SRX882S_Vertical", "STX": "parts:RF433_STX882_Vertical",
}
POWER = {"GND", "+5V", "+3V3", "VBUS"}
FULL = "Đầy đủ"


def P(ref, lib, x, y, value, fp, pins, unit=1, variant=None):
    return dict(ref=ref, lib=lib, x=x, y=y, value=value, fp=FP.get(fp, fp) if fp else "", pins=pins, unit=unit, variant=variant)


def R(ref, x, y, value, a, b, variant=None):
    return P(ref, "R", x, y, value, "R", {"1": a, "2": b}, variant=variant)


def C(ref, x, y, value, a, b, fp="C", variant=None):
    return P(ref, "C", x, y, value, fp, {"1": a, "2": b}, variant=variant)


esp_nc = ["15", "16", "24", "25", "26", "28", "29", "30", "31", "32", "33", "34", "35", "36", "37"]
esp = {"1": "GND", "40": "GND", "41": "GND", "2": "+3V3", "3": "EN", "27": "BOOT",
       "13": "USB_D-", "14": "USB_D+", "12": "SDA", "17": "SCL",
       "10": "PMS_TX", "11": "PMS_RX",          # IO17 nhận TX cảm biến, IO18 phát sang RX cảm biến
       "4": "IR_IN", "5": "IR_OUT", "6": "RF_RX", "7": "RF_TX",
       "8": "SMOKE_LED", "39": "SMOKE_ADC", "9": "SIREN_ON",
       "18": "I2S_BCK", "19": "I2S_LRCK", "20": "I2S_DIN", "21": "DAC_XSMT",
       "38": "LED_STAT", "22": "EXP_TX", "23": "EXP_RX"}
esp.update({n: None for n in esp_nc})

PARTS = [
    # Nguồn vào 5 V
    P("J1", "Conn_01x02", 30, 50, "5V vào (HLK-10M05)", "TB2", {"1": "VIN_RAW", "2": "GND"}),
    P("F1", "Polyfuse", 55, 50, "2A giữ (1812)", "FUSE", {"1": "VIN_RAW", "2": "VIN_F"}),
    P("Q1", "AO3401A", 80, 50, "AO3401A chống ngược", "SOT23", {"1": "GND", "2": "+5V", "3": "VIN_F"}),
    C("C1", 105, 50, "22uF 10V", "+5V", "GND", "C1206"),
    C("C2", 120, 50, "100nF", "+5V", "GND"),
    C("C27", 135, 50, "22uF 10V", "+5V", "GND", "C1206"),
    # USB-C (nạp, nuôi khi nạp)
    P("J2", "USB_C_Receptacle_USB2.0_16P", 175, 65, "USB-C (JLC hàn)", "USBC",
      {"A1": "GND", "A12": "GND", "B1": "GND", "B12": "GND", "SH": "GND",
       "A4": "VBUS", "A9": "VBUS", "B4": "VBUS", "B9": "VBUS", "A5": "CC1", "B5": "CC2",
       "A6": "USB_D+", "B6": "USB_D+", "A7": "USB_D-", "B7": "USB_D-", "A8": None, "B8": None}),
    R("R2", 215, 50, "5.1k", "CC1", "GND"),
    R("R3", 230, 50, "5.1k", "CC2", "GND"),
    P("U1", "USBLC6-2SC6", 255, 65, "USBLC6-2SC6", "SOT236",
      {"1": "USB_D+", "6": "USB_D+", "3": "USB_D-", "4": "USB_D-", "2": "GND", "5": "VBUS"}),
    P("D1", "SS14", 285, 50, "SS14", "SMA", {"1": "+5V", "2": "VBUS"}),
    # 3V3: buck TLV62569, FB 0,6 V: 100k/22,1k -> 3,31 V
    C("C3", 315, 50, "10uF 10V", "+5V", "GND"),
    P("U2", "TLV62569DBV", 340, 65, "TLV62569DBV", "SOT235",
      {"1": "+5V", "2": "GND", "3": "SW_3V3", "4": "+5V", "5": "FB_3V3"}),
    P("L1", "L", 370, 50, "2.2uH ≥2.5A", "IND", {"1": "SW_3V3", "2": "+3V3"}),
    R("R4", 390, 50, "100k 1%", "+3V3", "FB_3V3"),
    R("R5", 405, 50, "22.1k 1%", "FB_3V3", "GND"),
    C("C4", 420, 50, "22uF 6.3V", "+3V3", "GND"),
    C("C5", 435, 50, "22uF 6.3V", "+3V3", "GND"),
    P("#FLG01", "PWR_FLAG", 460, 45, "PWR_FLAG", "", {"1": "+5V"}),
    P("#FLG02", "PWR_FLAG", 475, 45, "PWR_FLAG", "", {"1": "+3V3"}),
    P("#FLG03", "PWR_FLAG", 490, 45, "PWR_FLAG", "", {"1": "GND"}),
    P("#FLG04", "PWR_FLAG", 505, 45, "PWR_FLAG", "", {"1": "VBUS"}),
    P("#FLG05", "PWR_FLAG", 520, 45, "PWR_FLAG", "", {"1": "IR_VCC"}),   # nguồn mắt thu lọc qua R9
    # ESP32-S3
    P("U3", "ESP32-S3-WROOM-1", 120, 170, "ESP32-S3-WROOM-1-N16R8", "ESP", esp),
    R("R6", 40, 135, "10k", "+3V3", "EN"),
    C("C6", 55, 135, "1uF", "EN", "GND"),
    P("SW1", "SW_Push", 40, 165, "EN", "BTN", {"1": "EN", "2": "GND"}),
    P("SW2", "SW_Push", 40, 190, "BOOT", "BTN", {"1": "BOOT", "2": "GND"}),
    C("C7", 175, 135, "10uF 10V", "+3V3", "GND"),
    C("C8", 190, 135, "100nF", "+3V3", "GND"),
    R("R24", 175, 205, "1k", "LED_STAT", "LED_A"),
    P("D5", "LED", 195, 215, "LED xanh", "LED0805", {"2": "LED_A", "1": "GND"}),
    # Cảm biến không khí: bảng cắm (thứ tự chân mặc định VCC GND SCL SDA, đối chiếu bảng thật)
    R("R7", 230, 135, "4.7k", "+3V3", "SDA"),
    R("R8", 245, 135, "4.7k", "+3V3", "SCL"),
    C("C25", 260, 135, "100nF", "+3V3", "GND"),
    C("C26", 275, 135, "10uF 10V", "+3V3", "GND"),
    P("J3", "Conn_01x04", 235, 175, "SCD40 (bảng cắm đứng)", "SOCK4", {"1": "+3V3", "2": "GND", "3": "SCL", "4": "SDA"}),
    P("J4", "Conn_01x04", 265, 175, "SGP41 (bảng cắm đứng)", "SOCK4", {"1": "+3V3", "2": "GND", "3": "SCL", "4": "SDA"}),
    P("J5", "Conn_01x05", 295, 175, "BH1750 GY-30 (cắm nằm)", "SOCK5", {"1": "+3V3", "2": "GND", "3": "SCL", "4": "SDA", "5": "GND"}),
    P("J6", "Conn_02x05_Odd_Even", 335, 175, "PMS7003", "PMS",
      {"1": "+5V", "2": "+5V", "3": "GND", "4": "GND", "5": None, "6": None, "7": "PMS_RX", "8": None, "9": "PMS_TX", "10": None}),
    P("J14", "Conn_01x06", 375, 175, "Mở rộng (LD2410C)", "HDR6",
      {"1": "+5V", "2": "GND", "3": "EXP_TX", "4": "EXP_RX", "5": "SDA", "6": "SCL"}),
    # Âm thanh (chỉ bản đầy đủ): PCM5102A ra jack sang ZK-TB21
    C("C16", 415, 135, "2.2uF", "CAPP", "CAPM", variant=FULL),
    C("C17", 430, 135, "2.2uF", "VNEG", "GND", variant=FULL),
    C("C22", 445, 135, "1uF", "LDOO", "GND", variant=FULL),
    C("C20", 460, 135, "10uF 10V", "+3V3", "GND", variant=FULL),
    C("C23", 475, 135, "100nF", "+3V3", "GND", variant=FULL),
    C("C24", 490, 135, "100nF", "+3V3", "GND", variant=FULL),
    P("U6", "PCM5102A", 450, 185, "PCM5102A", "TSSOP20",
      {"1": "+3V3", "2": "CAPP", "3": "GND", "4": "CAPM", "5": "VNEG", "6": "OUTL", "7": "OUTR", "8": "+3V3", "9": "GND",
       "10": "GND", "11": "GND", "12": "GND", "13": "I2S_BCK", "14": "I2S_DIN", "15": "I2S_LRCK", "16": "GND",
       "17": "DAC_XSMT", "18": "LDOO", "19": "GND", "20": "+3V3"}, variant=FULL),
    R("R23", 410, 215, "10k", "DAC_XSMT", "GND", variant=FULL),
    R("R21", 500, 170, "470", "OUTL", "AUD_L", variant=FULL),
    R("R22", 500, 200, "470", "OUTR", "AUD_R", variant=FULL),
    C("C18", 515, 170, "2.2nF C0G", "AUD_L", "GND", variant=FULL),
    C("C19", 515, 200, "2.2nF C0G", "AUD_R", "GND", variant=FULL),
    P("J13", "AudioJack3", 545, 185, "Ra ZK-TB21", "JACK", {"T": "AUD_L", "R": "AUD_R", "S": "GND"}, variant=FULL),
    # Hồng ngoại
    P("U4", "TSOP382xx", 35, 285, "VS1838B (nhô lên)", "IRRX", {"1": "IR_IN", "2": "GND", "3": "IR_VCC"}),
    R("R9", 60, 255, "100", "+3V3", "IR_VCC"),
    C("C9", 75, 255, "4.7uF", "IR_VCC", "GND"),
    R("R10", 95, 285, "1k", "IR_OUT", "IR_B"),
    P("Q2", "SS8050", 115, 295, "SS8050", "SOT23", {"1": "IR_B", "2": "GND", "3": "IR_C"}),
    P("D2", "LED", 140, 255, "LED IR 940nm (nhô lên)", "LED5", {"2": "+5V", "1": "IR_MID"}),
    P("D3", "LED", 140, 275, "LED IR 940nm (nhô lên)", "LED5", {"2": "IR_MID", "1": "IR_R"}),
    R("R11", 160, 285, "10", "IR_R", "IR_C"),
    R("R12", 180, 255, "47", "+5V", "IRX_A"),
    P("J7", "AudioJack3", 200, 285, "Dây LED IR phụ", "JACK", {"T": "IRX_A", "S": "IR_C", "R": None}),
    # RF433 (chỉ bản đầy đủ): SRX882S, STX882 hàn đứng
    P("J8", "Conn_01x06", 235, 285, "SRX882S (hàn đứng)", "SRX",
      {"1": "GND", "2": "RF_RX", "3": "+3V3", "4": "+3V3", "5": "GND", "6": None}, variant=FULL),
    P("J9", "Conn_01x03", 265, 285, "STX882 (hàn đứng)", "STX", {"1": "RF_TX", "2": "+3V3", "3": "GND"}, variant=FULL),
    C("C10", 250, 315, "100nF", "+3V3", "GND", variant=FULL),
    # Khói: buồng quang CBX (chân phải đo lại), xung LED + khuếch đại dòng photodiode
    P("J10", "Conn_01x04", 300, 285, "Buồng khói CBX", "JST4",
      {"1": "SMK_LED_A", "2": "SMK_LED_K", "3": "GND", "4": "SMK_PD_K"}),
    R("R13", 320, 255, "47", "+5V", "SMK_LED_A"),
    C("C11", 335, 255, "22uF 10V", "+5V", "GND", "C1206"),
    R("R14", 305, 315, "100", "SMOKE_LED", "SMK_G"),
    P("Q3", "AO3400A", 325, 310, "AO3400A", "SOT23", {"1": "SMK_G", "2": "GND", "3": "SMK_LED_K"}),
    R("R15", 345, 320, "100k", "SMK_G", "GND"),
    P("U5", "MCP6002-xSN", 380, 290, "MCP6002", "SOIC8", {"1": "SMK_TIA", "2": "SMK_PD_K", "3": "GND"}, unit=1),
    R("R16", 370, 255, "1M", "SMK_PD_K", "SMK_TIA"),
    C("C12", 385, 255, "10pF C0G", "SMK_PD_K", "SMK_TIA"),
    P("U5", "MCP6002-xSN", 425, 290, "MCP6002", "SOIC8", {"5": "SMK_TIA", "6": "SMK_FB", "7": "SMK_AMP"}, unit=2),
    R("R17", 410, 320, "10k", "SMK_FB", "GND"),
    P("RV1", "R_Potentiometer_Trim", 440, 255, "100k chỉnh độ nhạy", "TRIM", {"1": "SMK_AMP", "2": "SMK_FB", "3": "SMK_FB"}),
    R("R18", 455, 290, "1k", "SMK_AMP", "SMOKE_ADC"),
    C("C13", 470, 300, "10nF", "SMOKE_ADC", "GND"),
    P("U5", "MCP6002-xSN", 390, 330, "MCP6002", "SOIC8", {"8": "+3V3", "4": "GND"}, unit=3),
    C("C14", 410, 345, "100nF", "+3V3", "GND"),
    # Còi: MOSFET đóng cắt, nguồn còi chọn bằng cầu hàn (1-2: 5 V; 2-3: 12 V từ J12)
    P("J11", "Conn_01x02", 495, 285, "Còi (≤12V 1A)", "TB2", {"1": "VSIREN", "2": "SIREN_K"}),
    P("D4", "SS14", 515, 260, "SS14", "SMA", {"1": "VSIREN", "2": "SIREN_K"}),
    R("R19", 500, 320, "100", "SIREN_ON", "SIREN_G"),
    P("Q4", "AO3400A", 520, 310, "AO3400A", "SOT23", {"1": "SIREN_G", "2": "GND", "3": "SIREN_K"}),
    R("R20", 540, 320, "100k", "SIREN_G", "GND"),
    P("JP1", "SolderJumper_3_Bridged12", 545, 260, "Nguồn còi 1-2=5V 2-3=12V", "JP3", {"1": "+5V", "2": "VSIREN", "3": "VEXT"}),
    P("J12", "Conn_01x02", 565, 290, "12V cho còi (tuỳ chọn)", "TB2", {"1": "VEXT", "2": "GND"}),
    # Lỗ bắt vít
    P("H1", "MountingHole", 30, 360, "M3", "MH", {}),
    P("H2", "MountingHole", 45, 360, "M3", "MH", {}),
    P("H3", "MountingHole", 60, 360, "M3", "MH", {}),
]


def snap(v):
    return round(v / G) * G


def stub_dir(orientation):
    # hướng kéo dây ra khỏi đầu chân: 1 chân hướng phải (đầu ở trái) -> kéo trái; 2 -> phải; 3 -> xuống; 4 -> lên
    return {1: (-1, 0), 2: (1, 0), 3: (0, 1), 4: (0, -1)}.get(int(orientation), (0, -1))


def mm(v):
    return v / 1e6


if os.path.exists(SCH):
    os.remove(SCH)

pwr_n = 0
with kicad_sch.edit(SCH) as s:
    try:
        ps = s.get_page_settings()
        for attr in ("paper_size", "size", "paper"):
            if hasattr(ps, attr):
                print("page attr", attr, getattr(ps, attr))
    except Exception as e:  # trang mặc định nếu API không đổi được
        print("page settings:", e)
    items = []
    for part in PARTS:
        x, y = snap(part["x"]), snap(part["y"])
        kw = {"reference": part["ref"]}
        if part["unit"] != 1:
            kw["unit"] = part["unit"]
        sym = s.place_symbol_from_library(f"parts:{part['lib']}", Vector2.from_xy_mm(x, y), **kw)
        print(part["ref"], end=" ", flush=True)
        pins = {p.number: p for p in sym.definition.pins}
        for num, net in part["pins"].items():
            pin = pins[num]
            px, py = x + mm(pin.position.x), y + mm(pin.position.y)
            if net is None:
                nc = st.NoConnectMarker()
                nc.position = Vector2.from_xy_mm(px, py)
                items.append(nc)
                continue
            dx, dy = stub_dir(pin.orientation)
            ex, ey = px + dx * G, py + dy * G
            w = st.SchematicLine()
            w.type = st.SchematicLineType.SLT_WIRE
            w.start, w.end = Vector2.from_xy_mm(px, py), Vector2.from_xy_mm(ex, ey)
            items.append(w)
            if net in POWER:
                pwr_n += 1
                s.place_symbol_from_library(f"parts:{net}", Vector2.from_xy_mm(ex, ey), reference=f"#PWR{pwr_n:03d}")
            else:
                lab = st.LocalLabel()
                lab.text.value = net
                lab.position = Vector2.from_xy_mm(ex, ey)
                items.append(lab)
    s.create_items(items)
print("\nplaced", len(PARTS), "parts,", pwr_n, "power symbols")

# Giá trị, chân đế, biến thể: ghi thẳng vào file đã lưu (update_items qua IPC bị quá giờ trên bản nightly).
import re


def blocks(text, head):
    """Vị trí (đầu, cuối) của mỗi khối '(symbol' cấp một (con trực tiếp của kicad_sch)."""
    out, depth, i = [], 0, 0
    while i < len(text):
        ch = text[i]
        if ch == '"':
            j = i + 1
            while text[j] != '"':
                j += 2 if text[j] == "\\" else 1
            i = j + 1
            continue
        if ch == "(":
            if depth == 1 and text.startswith(head, i):
                start, d, k = i, 0, i
                while True:
                    c = text[k]
                    if c == '"':
                        k += 1
                        while text[k] != '"':
                            k += 2 if text[k] == "\\" else 1
                    elif c == "(":
                        d += 1
                    elif c == ")":
                        d -= 1
                        if d == 0:
                            break
                    k += 1
                out.append((start, k + 1))
                i = k + 1
                continue
            depth += 1
        elif ch == ")":
            depth -= 1
        i += 1
    return out


want = {}
for part in PARTS:
    if part["ref"].startswith("#"):
        continue
    want[part["ref"]] = part
text = open(SCH, encoding="utf-8").read()
pieces, last = [], 0
for a, b in blocks(text, "(symbol"):
    blk = text[a:b]
    m = re.search(r'\(property "Reference" "([^"]+)"', blk)
    part = want.get(m.group(1)) if m else None
    if part:
        def setprop(blk, name, val):
            val = val.replace("\\", "\\\\").replace('"', '\\"')
            return re.sub(rf'(\(property "{name}" )"[^"]*"', lambda mm_: f'{mm_.group(1)}"{val}"', blk, count=1)
        blk = setprop(blk, "Value", part["value"])
        blk = setprop(blk, "Footprint", part["fp"])
        if part["variant"] and '(property "Variant"' not in blk:
            fp_prop = re.search(r'\(property "Footprint" .*?\n\t\t\)', blk, re.S)
            if fp_prop:
                extra = (f'\n\t\t(property "Variant" "{part["variant"]}"\n\t\t\t(at 0 0 0)\n\t\t\t(hide yes)\n'
                         f'\t\t\t(effects (font (size 1.27 1.27)))\n\t\t)')
                blk = blk[:fp_prop.end()] + extra + blk[fp_prop.end():]
    pieces.append(text[last:a] + blk)
    last = b
pieces.append(text[last:])
out = "".join(pieces).replace('(paper "A4")', '(paper "A2")', 1)   # nội dung rộng ~560 mm
out = re.sub(r'\(title_block.*?\n\t\)\n', '', out, count=1, flags=re.S)
out = out.replace('(paper "A2")', '(paper "A2")\n\t(title_block\n\t\t(title "Cụm cảm biến iNIX Smart")\n'
                  '\t\t(rev "A")\n\t\t(comment 1 "Một PCB, hai cách hàn: Variant=Đầy đủ chỉ hàn ở bản đầy đủ")\n'
                  '\t\t(comment 2 "Đặc tả: hardware/node-pcb/README.md")\n\t)', 1)
open(SCH, "w", encoding="utf-8").write(out)
print("values, footprints, variants written")
