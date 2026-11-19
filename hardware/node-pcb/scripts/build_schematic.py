"""Dựng sơ đồ nguyên lý hai bản bo mẹ cụm cảm biến từ đặc tả README.md.

Chạy: cad run scripts/build_schematic.py full   -> node.kicad_sch   (150x100: ampli TPA3251, PCM5102A, nguồn 36/12/5 V, RF433)
      cad run scripts/build_schematic.py sensor -> node_s.kicad_sch (100x70: cảm biến, nguồn 5 V)

Dựng lại từ đầu mỗi lần. Mỗi chân nối bằng một đoạn dây ngắn tới nhãn mạng (hoặc ký hiệu nguồn); chân bỏ trống có
dấu không nối. Linh kiện có variant="full"/"sensor" chỉ vào bản đó; None vào cả hai. Chân module ESP32 mà mạng của nó
không còn linh kiện nào khác trong bản đang dựng thì thành chân bỏ trống.
"""
import os
import re
import sys
from cad import kicad_sch
from kicode.geometry import Vector2
import kicode.schematic_types as st

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from boards import pick  # noqa: E402

BOARD = pick()
VARIANT = BOARD["key"]
SCH = BOARD["sch"]
G = 2.54  # lưới

FP = {
    "R": "parts:R_0805_2012Metric_Pad1.20x1.40mm_HandSolder",
    "C": "parts:C_0805_2012Metric_Pad1.18x1.45mm_HandSolder",
    "C1206": "parts:C_1206_3216Metric_Pad1.33x1.80mm_HandSolder",
    "C1210": "parts:C_1210_3225Metric_Pad1.33x2.70mm_HandSolder",
    "CP8": "parts:CP_Radial_D8.0mm_P3.50mm", "CP10": "parts:CP_Radial_D10.0mm_P5.00mm",
    "CP12": "parts:CP_Radial_D12.5mm_P5.00mm", "CP5": "parts:CP_Radial_D5.0mm_P2.00mm",
    "CP6": "parts:CP_Radial_D6.3mm_P2.50mm", "FILM": "parts:C_Rect_L7.2mm_W5.5mm_P5.00mm_FKS2_FKP2_MKS2_MKP2",
    "SOT235": "parts:SOT-23-5",
    "LED5": "parts:LED_D5.0mm",
    "SOT23": "parts:SOT-23", "SOIC8": "parts:SOIC-8_3.9x4.9mm_P1.27mm", "SMA": "parts:D_SMA", "SMC": "parts:D_SMC",
    "SOD123": "parts:D_SOD-123", "DPAK": "parts:TO-252-2", "D2PAK5": "parts:TO-263-5_TabPin3",
    "TSSOP20": "parts:TSSOP-20_4.4x6.5mm_P0.65mm", "HTSSOP44": "parts:HTSSOP-44_6.1x14mm_P0.635mm_TopEP4.14x7.01mm",
    "FUSE": "parts:Fuse_1812_4532Metric_Pad1.30x3.40mm_HandSolder", "NANO2": "parts:Fuse_Littelfuse-NANO2-451_453",
    "L17": "parts:L_Bourns_SRP1770TA_16.9x16.9mm", "L12": "parts:L_Bourns_SRR1260",
    "TB2": "parts:TerminalBlock_Phoenix_MKDS-1,5-2-5.08_1x02_P5.08mm_Horizontal",
    "TB4": "parts:TerminalBlock_Phoenix_MKDS-1,5-4-5.08_1x04_P5.08mm_Horizontal",
    "SOCK4": "parts:PinSocket_1x04_P2.54mm_Vertical", "SOCK6": "parts:PinSocket_1x06_P2.54mm_Vertical",
    "HDR6": "parts:PinHeader_1x06_P2.54mm_Vertical", "HDR8": "parts:PinHeader_1x08_P2.54mm_Vertical", "PMS": "parts:PinHeader_2x05_P1.27mm_Vertical",
    "JST4": "parts:JST_PH_B4B-PH-K_1x04_P2.00mm_Vertical", "JACK": "parts:Jack_3.5mm_CUI_SJ1-3523N_Horizontal",
    "TRIM": "parts:Potentiometer_Bourns_3296W_Vertical",
    "JP3": "parts:SolderJumper-3_P1.3mm_Bridged12_RoundedPad1.0x1.5mm", "MH": "parts:MountingHole_3.2mm_M3",
    "IRRX": "parts:Vishay_MOLD-3Pin", "ESP": "parts:ESP32-S3-WROOM-1", "USBC": "parts:USB_C_Receptacle_HRO_TYPE-C-31-M-12",
    "SOT236": "parts:SOT-23-6", "IND": "parts:L_Taiyo-Yuden_NR-40xx_HandSoldering", "BTN": "parts:SW_Push_1P1T_XKB_TS-1187A",
    "TQFN16": "parts:TQFN-16-1EP_3x3mm_P0.5mm_EP1.23x1.23mm",
    "WSOF6": "parts:ROHM_WSOF6I", "JST2": "parts:JST_PH_B2B-PH-K_1x02_P2.00mm_Vertical",
    "SRX": "parts:RF433_SRX882S_Vertical", "STX": "parts:RF433_STX882_Vertical",
}
POWER = {"GND", "+5V", "+3V3", "+12V", "+36V"}
F, S = "full", "sensor"


def P(ref, lib, x, y, value, fp, pins, unit=1, variant=None):
    return dict(ref=ref, lib=lib, x=x, y=y, value=value, fp=FP.get(fp, fp) if fp else "", pins=pins, unit=unit, variant=variant)


def R(ref, x, y, value, a, b, variant=None):
    return P(ref, "R", x, y, value, "R", {"1": a, "2": b}, variant=variant)


def C(ref, x, y, value, a, b, fp="C", variant=None):
    return P(ref, "C", x, y, value, fp, {"1": a, "2": b}, variant=variant)


def CP(ref, x, y, value, a, b, fp, variant=None):
    return P(ref, "C_Polarized", x, y, value, fp, {"1": a, "2": b}, variant=variant)


# ESP32-S3-WROOM-1-N16R8 hàn trên bo: số chân module (ký hiệu parts:ESP32-S3-WROOM-1). GPIO giữ như bản DevKit (README).
esp = {str(n): None for n in range(1, 42)}
esp.update({
    "1": "GND", "40": "GND", "41": "GND", "2": "+3V3", "3": "EN", "27": "BOOT",    # 27 = IO0
    "13": "USB_DNEG", "14": "USB_DPOS",                                     # IO19 IO20: USB sẵn trong S3
    "4": "IR_IN", "5": "IR_OUT", "6": "RF_RX", "7": "RF_TX",                # IO4 IO5 IO6 IO7
    "8": "SMOKE_LED", "9": "SIREN_ON", "10": "PMS_TX", "11": "PMS_RX",      # IO15 IO16 IO17 (nhận TX cảm biến) IO18
    "12": "SDA", "17": "SCL",                                               # IO8 IO9
    "18": "I2S0_BCK", "19": "I2S0_LRCK", "20": "I2S0_DIN",                  # IO10 IO11 IO12: media -> PCM5102A
    "21": "I2S1_BCLK", "22": "I2S1_WS",                                     # IO13 IO14: micro + loa trong
    "39": "SMOKE_ADC", "38": "AMP_RESET", "35": "EXP_RX", "34": "EXP_TX",   # IO1 IO2 IO42 IO41
    "33": "SPK_DIN", "32": "SPK_SD", "24": "AMP_FAULT", "23": "MIC_SD",     # IO40 IO39 IO47 IO21
    "31": "EXP_IO38", "25": "EXP_IO48", "15": "EXP_IO3",                    # ra header dự phòng J17 (IO3: ADC1, chân strapping)
})

PARTS = [
    # --- Nguồn vào. Bản cảm biến: 5 V từ HLK-10M05. Bản đầy đủ: 36 V từ bộ nguồn đóng hộp, hạ 12 V và 5 V trên bo.
    P("J1", "Conn_01x02", 25, 40, "5V in (HLK-10M05)", "TB2", {"1": "VIN_RAW", "2": "GND"}, variant=S),
    P("F1", "Polyfuse", 50, 40, "2A hold (1812)", "FUSE", {"1": "VIN_RAW", "2": "VIN_F"}, variant=S),
    P("Q1", "AO3401A", 75, 40, "AO3401A reverse protect", "SOT23", {"1": "GND", "2": "+5V", "3": "VIN_F"}, variant=S),
    P("J1", "Conn_01x02", 25, 40, "36V in (enclosed PSU)", "TB2", {"1": "VIN_RAW", "2": "GND"}, variant=F),
    P("F1", "Fuse", 50, 40, "10A NANO2 0451010", "NANO2", {"1": "VIN_RAW", "2": "VIN_F"}, variant=F),
    P("Q1", "Q_PMOS_GDS", 75, 40, "SQD50P06-15L -60V", "DPAK", {"1": "Q1_G", "2": "VIN_F", "3": "+36V"}, variant=F),
    P("D4", "D_Zener", 95, 60, "BZT52C15", "SOD123", {"1": "+36V", "2": "Q1_G"}, variant=F),
    R("R16", 110, 60, "47k", "Q1_G", "GND", variant=F),
    C("C1", 100, 40, "22uF 10V", "+5V", "GND", "C1206"),
    C("C2", 115, 40, "100nF", "+5V", "GND"),
    P("#FLG01", "PWR_FLAG", 140, 35, "PWR_FLAG", "", {"1": "+5V"}),
    P("#FLG02", "PWR_FLAG", 155, 35, "PWR_FLAG", "", {"1": "GND"}),
    P("#FLG03", "PWR_FLAG", 170, 35, "PWR_FLAG", "", {"1": "IR_VCC"}),   # nguồn mắt thu lọc qua R4
    P("#FLG04", "PWR_FLAG", 185, 35, "PWR_FLAG", "", {"1": "+12V"}, variant=F),
    P("#FLG05", "PWR_FLAG", 200, 35, "PWR_FLAG", "", {"1": "+36V"}, variant=F),
    # GVDD_AB, VDD, GVDD_CD của TPA3251 nuôi từ +12V qua RC 3,3 Ω (TI SLASE40D)
    P("#FLG06", "PWR_FLAG", 215, 35, "PWR_FLAG", "", {"1": "GVDD_AB"}, variant=F),
    P("#FLG07", "PWR_FLAG", 230, 35, "PWR_FLAG", "", {"1": "AMP_VDD"}, variant=F),
    P("#FLG08", "PWR_FLAG", 245, 35, "PWR_FLAG", "", {"1": "GVDD_CD"}, variant=F),
    P("#FLG09", "PWR_FLAG", 260, 35, "PWR_FLAG", "", {"1": "OPA_V"}, variant=F),   # nguồn op-amp lọc RC từ +12V
    # ESP32-S3-WROOM-1-N16R8 hàn trên bo; nút RESET (EN) và BOOT (IO0); EN trễ RC 10k/1uF theo Espressif
    P("U1", "ESP32-S3-WROOM-1", 340, 160, "ESP32-S3-WROOM-1-N16R8", "ESP", esp),
    C("C63", 430, 130, "10uF 10V", "+3V3", "GND"),
    C("C64", 445, 130, "100nF", "+3V3", "GND"),
    R("R37", 400, 125, "10k", "+3V3", "EN"),
    C("C65", 415, 130, "1uF", "EN", "GND"),
    P("SW1", "SW_Push", 400, 150, "RESET", "BTN", {"1": "EN", "2": "GND"}),
    P("SW2", "SW_Push", 400, 175, "BOOT", "BTN", {"1": "BOOT", "2": "GND"}),
    # USB-C: nạp và xem log qua USB sẵn trong S3; CC 5,1k để sạc C-C cấp 5 V; USBLC6 chống tĩnh điện
    P("J16", "USB_C_Receptacle_USB2.0_16P", 320, 75, "USB-C", "USBC",
      {"A1": "GND", "A12": "GND", "B1": "GND", "B12": "GND", "SH": "GND",
       "A4": "VBUS", "A9": "VBUS", "B4": "VBUS", "B9": "VBUS", "A5": "CC1", "B5": "CC2",
       "A6": "USB_DPOS", "B6": "USB_DPOS", "A7": "USB_DNEG", "B7": "USB_DNEG", "A8": None, "B8": None}),
    R("R38", 355, 65, "5.1k", "CC1", "GND"),
    R("R39", 370, 65, "5.1k", "CC2", "GND"),
    P("U11", "USBLC6-2SC6", 395, 75, "USBLC6-2SC6", "SOT236",
      {"1": "USB_DPOS", "6": "USB_DPOS", "3": "USB_DNEG", "4": "USB_DNEG", "2": "GND", "5": "VBUS"}),
    # 3V3: buck TLV62569 (FB 0,6 V: 100k/22k -> 3,33 V). Vào qua hai diode: từ 5 V của bo hoặc từ USB, nên cắm USB
    # chỉ nuôi phần 3,3 V, không đẩy ngược vào mạch 5 V (LM2596, HLK).
    P("D7", "SS14", 425, 60, "SS14", "SMA", {"1": "V3IN", "2": "VBUS"}),
    P("D8", "SS14", 440, 60, "SS14", "SMA", {"1": "V3IN", "2": "+5V"}),
    C("C66", 455, 60, "10uF 10V", "V3IN", "GND"),
    P("U12", "TLV62569DBV", 480, 75, "TLV62569DBV", "SOT235",
      {"1": "V3IN", "2": "GND", "3": "SW_3V3", "4": "V3IN", "5": "FB_3V3"}),
    P("L1", "L", 510, 60, "2.2uH 2.6A 4x4", "IND", {"1": "SW_3V3", "2": "+3V3"}),
    R("R40", 525, 60, "100k", "+3V3", "FB_3V3"),
    R("R41", 540, 60, "22k", "FB_3V3", "GND"),
    C("C67", 555, 60, "22uF 10V", "+3V3", "GND", "C1206"),
    C("C68", 570, 60, "22uF 10V", "+3V3", "GND", "C1206"),
    P("#FLG10", "PWR_FLAG", 275, 35, "PWR_FLAG", "", {"1": "+3V3"}),
    P("#FLG11", "PWR_FLAG", 290, 35, "PWR_FLAG", "", {"1": "V3IN"}),
    P("#FLG12", "PWR_FLAG", 305, 35, "PWR_FLAG", "", {"1": "VBUS"}),
    # BH1750 (ánh sáng) hàn trên bo; SCD41 (CO2, nhiệt, ẩm) và SGP41 là bảng cắm đứng (chủ nhà chọn SCD41 cắm rời)
    P("U14", "BH1750FVI", 480, 205, "BH1750FVI", "WSOF6",
      {"1": "+3V3", "2": "GND", "3": "GND", "4": "SDA", "5": "BH_DVI", "6": "SCL"}),     # ADDR thấp: 0x23
    R("R42", 510, 200, "1k", "+3V3", "BH_DVI"),                 # DVI trễ RC: thấp lúc cấp nguồn rồi lên (đặt lại chip)
    C("C71", 525, 200, "1uF", "BH_DVI", "GND"),
    C("C72", 540, 200, "100nF", "+3V3", "GND"),
    R("R1", 150, 100, "4.7k", "+3V3", "SDA"),
    R("R2", 165, 100, "4.7k", "+3V3", "SCL"),
    C("C4", 180, 100, "100nF", "+3V3", "GND"),
    C("C5", 195, 100, "10uF 10V", "+3V3", "GND"),
    P("J2", "Conn_01x04", 155, 140, "SCD41 board (upright)", "SOCK4", {"1": "+3V3", "2": "GND", "3": "SCL", "4": "SDA"}),
    P("J3", "Conn_01x04", 180, 140, "SGP41 board (upright)", "SOCK4", {"1": "+3V3", "2": "GND", "3": "SCL", "4": "SDA"}),
    P("J5", "Conn_02x05_Odd_Even", 240, 140, "PMS7003", "PMS",
      {"1": "+5V", "2": "+5V", "3": "GND", "4": "GND", "5": None, "6": None, "7": "PMS_RX", "8": None, "9": "PMS_TX", "10": None}),
    P("J6", "Conn_01x06", 280, 140, "Expansion (LD2410C)", "HDR6",
      {"1": "+5V", "2": "GND", "3": "EXP_TX", "4": "EXP_RX", "5": "SDA", "6": "SCL"}),
    # Header dự phòng cho cảm biến rời sau này (HCHO, khí...): nguồn, I2C chung, 3 GPIO tự do (IO3 đọc analog được)
    P("J17", "Conn_01x08", 560, 150, "Spare sensors 5V 3V3 GND SDA SCL IO38 IO48 IO3", "HDR8",
      {"1": "+5V", "2": "+3V3", "3": "GND", "4": "SDA", "5": "SCL", "6": "EXP_IO38", "7": "EXP_IO48", "8": "EXP_IO3"}),
    # Giọng nói (mọi bộ): micro INMP441 (bảng cắm) và MAX98357A hàn trên bo, chung I2S1. SD_MODE do GPIO kéo lên 3,3 V
    # (> 1,4 V: kênh trái), R3 giữ tắt lúc khởi động; GAIN_SLOT để trống: 9 dB.
    P("J7", "Conn_01x06", 155, 200, "Mic INMP441 (upright)", "SOCK6",
      {"1": "I2S1_BCLK", "2": "I2S1_WS", "3": "GND", "4": "MIC_SD", "5": "+3V3", "6": "GND"}),
    P("U15", "MAX98357A", 140, 372, "MAX98357A", "TQFN16",
      {"1": "SPK_DIN", "2": None, "3": "GND", "4": "SPK_SD", "5": None, "6": None, "7": "+5V", "8": "+5V", "9": "SPK_HI",
       "10": "SPK_LO", "11": "GND", "12": None, "13": None, "14": "I2S1_WS", "15": "GND", "16": "I2S1_BCLK", "17": "GND"}),
    C("C73", 100, 372, "10uF 10V", "+5V", "GND"),
    C("C74", 115, 372, "100nF", "+5V", "GND"),
    P("J8", "Conn_01x02", 185, 372, "Speaker 4-8ohm 3W", "JST2", {"1": "SPK_HI", "2": "SPK_LO"}),
    R("R3", 205, 195, "10k", "SPK_SD", "GND"),                          # tắt loa lúc ESP khởi động
    C("C3", 220, 195, "22uF 10V", "+5V", "GND", "C1206"),               # bù dòng xung của loa
    # Hồng ngoại
    P("U2", "TSOP382xx", 25, 270, "VS1838B (raised)", "IRRX", {"1": "IR_IN", "2": "GND", "3": "IR_VCC"}),
    R("R4", 50, 245, "100", "+3V3", "IR_VCC"),
    C("C6", 65, 245, "4.7uF", "IR_VCC", "GND"),
    R("R5", 85, 270, "1k", "IR_OUT", "IR_B"),
    P("Q2", "SS8050", 105, 280, "SS8050", "SOT23", {"1": "IR_B", "2": "GND", "3": "IR_C"}),
    P("D1", "LED", 130, 245, "IR LED 940nm (raised)", "LED5", {"2": "+5V", "1": "IR_MID"}),
    P("D2", "LED", 130, 265, "IR LED 940nm (raised)", "LED5", {"2": "IR_MID", "1": "IR_R"}),
    R("R6", 150, 270, "10", "IR_R", "IR_C"),
    R("R7", 170, 245, "47", "+5V", "IRX_A"),
    P("J10", "AudioJack3", 190, 270, "IR blaster jack", "JACK", {"T": "IRX_A", "S": "IR_C", "R": None}),
    # RF433 (bản đầy đủ): SRX882S, STX882 hàn đứng
    P("J11", "Conn_01x06", 225, 270, "SRX882S (upright)", "SRX",
      {"1": "GND", "2": "RF_RX", "3": "+3V3", "4": "+3V3", "5": "GND", "6": None}, variant=F),
    P("J12", "Conn_01x03", 255, 270, "STX882 (upright)", "STX", {"1": "RF_TX", "2": "+3V3", "3": "GND"}, variant=F),
    C("C7", 240, 300, "100nF", "+3V3", "GND", variant=F),
    # Khói: buồng quang CBX (chân phải đo lại), xung LED + khuếch đại dòng photodiode
    P("J13", "Conn_01x04", 290, 270, "Smoke chamber CBX", "JST4",
      {"1": "SMK_LED_A", "2": "SMK_LED_K", "3": "GND", "4": "SMK_PD_K"}),
    R("R8", 310, 245, "47", "+5V", "SMK_LED_A"),
    C("C8", 325, 245, "22uF 10V", "+5V", "GND", "C1206"),
    R("R9", 295, 305, "100", "SMOKE_LED", "SMK_G"),
    P("Q3", "AO3400A", 315, 300, "AO3400A", "SOT23", {"1": "SMK_G", "2": "GND", "3": "SMK_LED_K"}),
    R("R10", 335, 310, "100k", "SMK_G", "GND"),
    P("U3", "MCP6002-xSN", 370, 280, "MCP6002", "SOIC8", {"1": "SMK_TIA", "2": "SMK_PD_K", "3": "GND"}, unit=1),
    R("R11", 360, 245, "1M", "SMK_PD_K", "SMK_TIA"),
    C("C9", 375, 245, "10pF C0G", "SMK_PD_K", "SMK_TIA"),
    P("U3", "MCP6002-xSN", 415, 280, "MCP6002", "SOIC8", {"5": "SMK_TIA", "6": "SMK_FB", "7": "SMK_AMP"}, unit=2),
    R("R12", 400, 310, "10k", "SMK_FB", "GND"),
    P("RV1", "R_Potentiometer_Trim", 430, 245, "100k sensitivity", "TRIM", {"1": "SMK_AMP", "2": "SMK_FB", "3": "SMK_FB"}),
    R("R13", 445, 280, "1k", "SMK_AMP", "SMOKE_ADC"),
    C("C10", 460, 290, "10nF", "SMOKE_ADC", "GND"),
    P("U3", "MCP6002-xSN", 380, 320, "MCP6002", "SOIC8", {"8": "+3V3", "4": "GND"}, unit=3),
    C("C11", 400, 335, "100nF", "+3V3", "GND"),
    # Còi: MOSFET đóng cắt; nguồn còi chọn bằng cầu hàn 1-2 = 5 V, 2-3 = 12 V (bản cảm biến: 12 V từ J15)
    P("J14", "Conn_01x02", 485, 275, "Siren (12V max, 1A)", "TB2", {"1": "VSIREN", "2": "SIREN_K"}),
    P("D3", "SS14", 505, 250, "SS14", "SMA", {"1": "VSIREN", "2": "SIREN_K"}),
    R("R14", 490, 310, "100", "SIREN_ON", "SIREN_G"),
    P("Q4", "AO3400A", 510, 300, "AO3400A", "SOT23", {"1": "SIREN_G", "2": "GND", "3": "SIREN_K"}),
    R("R15", 530, 310, "100k", "SIREN_G", "GND"),
    P("JP1", "SolderJumper_3_Bridged12", 535, 250, "Siren supply 1-2=5V 2-3=12V", "JP3", {"1": "+5V", "2": "VSIREN", "3": "VEXT"}, variant=S),
    P("JP1", "SolderJumper_3_Bridged12", 535, 250, "Siren supply 1-2=5V 2-3=12V", "JP3", {"1": "+5V", "2": "VSIREN", "3": "+12V"}, variant=F),
    P("J15", "Conn_01x02", 555, 280, "12V siren in (optional)", "TB2", {"1": "VEXT", "2": "GND"}, variant=S),
    # Lỗ bắt vít ở 4 góc
    P("H1", "MountingHole", 25, 350, "M3", "MH", {}),
    P("H2", "MountingHole", 40, 350, "M3", "MH", {}),
    P("H3", "MountingHole", 55, 350, "M3", "MH", {}),
    P("H4", "MountingHole", 70, 350, "M3", "MH", {}),

    # --- Bản đầy đủ: hạ áp 36 -> 12 V (cho TPA3251) và 12 -> 5 V (LM2596, hàn mỏ được, 40 V vào tối đa)
    CP("C12", 245, 400, "470uF 50V", "+36V", "GND", "CP12", variant=F),   # tụ PVDD lớn, mỗi phía ampli một cái
    CP("C13", 260, 400, "470uF 50V", "+36V", "GND", "CP12", variant=F),
    CP("C14", 40, 400, "100uF 50V", "+36V", "GND", "CP8", variant=F),
    C("C15", 55, 400, "100nF 50V", "+36V", "GND", variant=F),
    P("U6", "LM2596S-12", 90, 410, "LM2596S-12", "D2PAK5",
      {"1": "+36V", "2": "SW12", "3": "GND", "4": "+12V", "5": "GND"}, variant=F),
    P("D5", "D_Schottky", 125, 400, "SS510 100V 5A", "SMC", {"1": "SW12", "2": "GND"}, variant=F),
    P("L2", "L", 140, 400, "47uH 3A SRR1260", "L12", {"1": "SW12", "2": "+12V"}, variant=F),
    CP("C16", 160, 400, "220uF 25V", "+12V", "GND", "CP8", variant=F),
    CP("C17", 40, 460, "100uF 25V", "+12V", "GND", "CP8", variant=F),
    P("U7", "LM2596S-5", 90, 470, "LM2596S-5", "D2PAK5",
      {"1": "+12V", "2": "SW5", "3": "GND", "4": "+5V", "5": "GND"}, variant=F),
    P("D6", "D_Schottky", 125, 460, "SS54 40V 5A", "SMC", {"1": "SW5", "2": "GND"}, variant=F),
    P("L3", "L", 140, 460, "33uH 3A SRR1260", "L12", {"1": "SW5", "2": "+5V"}, variant=F),
    CP("C18", 160, 460, "220uF 10V", "+5V", "GND", "CP8", variant=F),

    # --- Bản đầy đủ: ampli TPA3251 stereo BTL (mạch mẫu TI SLASE40D hình 25): 20 dB, 600 kHz, OC 16,3 A
    P("U4", "TPA3251", 330, 480, "TPA3251D2DDV", "HTSSOP44",
      {"1": "GVDD_AB", "2": "AMP_VDD", "5": "AMP_INA", "6": "AMP_INB", "7": "AMP_OC", "8": "AMP_FREQ", "9": None,
       "10": None, "11": "AMP_DVDD", "12": "GND", "13": "GND", "14": "AMP_AVDD", "15": "AMP_CSTART", "20": "AMP_VBG",
       "25": "GND", "26": "GND", "33": "GND", "34": "GND", "35": "OUT_B", "36": "+36V", "37": "+36V", "38": "+36V",
       "39": "OUT_A", "40": "OUT_A", "41": "GND", "42": "GND", "43": "BST_B", "44": "BST_A"}, unit=1, variant=F),
    P("U4", "TPA3251", 330, 545, "TPA3251D2DDV", "HTSSOP44",
      {"3": "GND", "4": "GND", "16": "AMP_INC", "17": "AMP_IND", "18": "AMP_RESET", "19": "AMP_FAULT", "21": "AMP_CLIP",
       "22": "GVDD_CD", "23": "BST_D", "24": "BST_C", "27": "OUT_D", "28": "OUT_D", "29": "+36V", "30": "+36V",
       "31": "+36V", "32": "OUT_C"}, unit=2, variant=F),
    R("R17", 200, 390, "3.3", "+12V", "GVDD_AB", variant=F),
    C("C20", 215, 390, "100nF", "GVDD_AB", "GND", variant=F),
    R("R18", 200, 420, "3.3", "+12V", "AMP_VDD", variant=F),
    C("C21", 215, 420, "10uF 25V", "AMP_VDD", "GND", "C1206", variant=F),
    C("C22", 230, 420, "100nF", "AMP_VDD", "GND", variant=F),
    R("R24", 200, 450, "3.3", "+12V", "GVDD_CD", variant=F),
    C("C31", 215, 450, "100nF", "GVDD_CD", "GND", variant=F),
    C("C23", 200, 480, "10uF 25V bipolar audio", "AMP_L_HI", "AMP_INA", "CP5", variant=F),
    C("C24", 215, 480, "10uF 25V bipolar audio", "AMP_L_LO", "AMP_INB", "CP5", variant=F),
    C("C28", 200, 510, "10uF 25V bipolar audio", "AMP_R_HI", "AMP_INC", "CP5", variant=F),
    C("C29", 215, 510, "10uF 25V bipolar audio", "AMP_R_LO", "AMP_IND", "CP5", variant=F),
    R("R19", 230, 480, "22k", "AMP_OC", "GND", variant=F),
    R("R20", 245, 480, "10k 1%", "AMP_FREQ", "GND", variant=F),
    C("C25", 230, 510, "1uF", "AMP_DVDD", "GND", variant=F),
    C("C26", 245, 510, "1uF", "AMP_AVDD", "GND", variant=F),
    C("C27", 260, 510, "10nF", "AMP_CSTART", "GND", variant=F),
    C("C30", 275, 510, "100nF", "AMP_VBG", "GND", variant=F),
    R("R21", 200, 545, "100k", "AMP_RESET", "GND", variant=F),     # ampli tắt khi ESP khởi động
    R("R22", 215, 545, "10k", "+3V3", "AMP_FAULT", variant=F),
    R("R23", 230, 545, "10k", "+3V3", "AMP_CLIP", variant=F),
    C("C32", 400, 420, "33nF", "BST_D", "OUT_D", variant=F),
    C("C33", 415, 420, "33nF", "BST_C", "OUT_C", variant=F),
    C("C34", 430, 420, "33nF", "BST_B", "OUT_B", variant=F),
    C("C35", 445, 420, "33nF", "BST_A", "OUT_A", variant=F),
    C("C36", 460, 420, "1uF 100V", "+36V", "GND", "C1210", variant=F),   # sát PVDD_AB
    C("C37", 475, 420, "1uF 100V", "+36V", "GND", "C1210", variant=F),   # sát PVDD_CD
    C("C38", 490, 420, "10nF 100V", "+36V", "GND", variant=F),
    C("C39", 505, 420, "10nF 100V", "+36V", "GND", variant=F),
    P("L4", "L", 400, 470, "10uH SRP1770TA", "L17", {"1": "OUT_A", "2": "SPK_L_HI"}, variant=F),
    P("L5", "L", 420, 470, "10uH SRP1770TA", "L17", {"1": "OUT_B", "2": "SPK_L_LO"}, variant=F),
    P("L6", "L", 440, 470, "10uH SRP1770TA", "L17", {"1": "OUT_C", "2": "SPK_R_HI"}, variant=F),
    P("L7", "L", 460, 470, "10uH SRP1770TA", "L17", {"1": "OUT_D", "2": "SPK_R_LO"}, variant=F),
    C("C40", 400, 505, "1uF 100V film MKP", "SPK_L_HI", "GND", "FILM", variant=F),
    C("C41", 420, 505, "1uF 100V film MKP", "SPK_L_LO", "GND", "FILM", variant=F),
    C("C42", 440, 505, "1uF 100V film MKP", "SPK_R_HI", "GND", "FILM", variant=F),
    C("C43", 460, 505, "1uF 100V film MKP", "SPK_R_LO", "GND", "FILM", variant=F),
    P("J9", "Conn_01x04", 490, 480, "Speakers R- R+ L- L+ (4-8 ohm)", "TB4",       # thứ tự theo cột cuộn cảm trên bo
      {"1": "SPK_R_LO", "2": "SPK_R_HI", "3": "SPK_L_LO", "4": "SPK_L_HI"}, variant=F),

    # --- Bản đầy đủ: DAC PCM5102A (I2S0) ra thẳng ngõ vào ampli
    P("U5", "PCM5102A", 580, 480, "PCM5102A", "TSSOP20",
      {"1": "DAC_3V3", "2": "CAPP", "3": "GND", "4": "CAPM", "5": "VNEG", "6": "OUTL", "7": "OUTR", "8": "DAC_3V3", "9": "GND",
       "10": "GND", "11": "GND", "12": "GND", "13": "I2S0_BCK", "14": "I2S0_DIN", "15": "I2S0_LRCK", "16": "GND",
       "17": "DAC_XSMT", "18": "LDOO", "19": "GND", "20": "+3V3"}, variant=F),
    C("C45", 545, 400, "2.2uF", "CAPP", "CAPM", variant=F),
    C("C46", 560, 400, "2.2uF", "VNEG", "GND", variant=F),
    C("C47", 575, 400, "1uF", "LDOO", "GND", variant=F),
    C("C48", 590, 400, "10uF 10V", "DAC_3V3", "GND", variant=F),
    C("C49", 605, 400, "100nF", "DAC_3V3", "GND", variant=F),
    C("C50", 620, 400, "100nF", "+3V3", "GND", variant=F),
    R("R25", 545, 545, "10k", "+3V3", "DAC_XSMT", variant=F),      # luôn bỏ câm; ampli tắt bằng RESET
    R("R26", 640, 465, "470", "OUTL", "AUD_L", variant=F),
    R("R27", 640, 495, "470", "OUTR", "AUD_R", variant=F),
    C("C51", 660, 465, "2.2nF C0G", "AUD_L", "GND", variant=F),
    C("C52", 660, 495, "2.2nF C0G", "AUD_R", "GND", variant=F),
    P("U10", "LP5907MFX-3.3", 560, 545, "LP5907MFX-3.3 low noise", "SOT235",
      {"1": "+5V", "2": "GND", "3": "+3V3", "4": None, "5": "DAC_3V3"}, variant=F),   # EN > 1,2 V: lấy +3V3
    C("C61", 585, 545, "1uF", "+5V", "GND", variant=F),
    C("C62", 600, 545, "1uF", "DAC_3V3", "GND", variant=F),

    # --- Bản đầy đủ: tạo tín hiệu vi sai cho TPA3251 (ngõ vào vi sai chống ù tốt hơn): mỗi kênh một op-amp kép (OPA1656: cùng chân OPA1678, OPA1678 hết hàng JLC 2026-11-19),
    # nửa A đệm (+), nửa B đảo dấu (-), nguồn đơn 12 V, phân cực giữa nguồn VREF = 6 V
    C("C53", 690, 400, "10uF 25V bipolar audio", "AUD_L", "OPA_L_IN", "CP5", variant=F),
    R("R28", 705, 400, "100k", "OPA_L_IN", "VREF", variant=F),
    P("U8", "OPA1678", 700, 440, "OPA1656", "SOIC8", {"3": "OPA_L_IN", "2": "AMP_L_HI", "1": "AMP_L_HI"}, unit=1, variant=F),
    P("U8", "OPA1678", 745, 440, "OPA1656", "SOIC8", {"5": "VREF", "6": "OPA_L_FB", "7": "AMP_L_LO"}, unit=2, variant=F),
    P("U8", "OPA1678", 790, 440, "OPA1656", "SOIC8", {"8": "OPA_V", "4": "GND"}, unit=3, variant=F),
    R("R30", 725, 470, "10k 0.1%", "AMP_L_HI", "OPA_L_FB", variant=F),
    R("R31", 740, 470, "10k 0.1%", "OPA_L_FB", "AMP_L_LO", variant=F),
    C("C54", 690, 500, "10uF 25V bipolar audio", "AUD_R", "OPA_R_IN", "CP5", variant=F),
    R("R29", 705, 500, "100k", "OPA_R_IN", "VREF", variant=F),
    P("U9", "OPA1678", 700, 535, "OPA1656", "SOIC8", {"3": "OPA_R_IN", "2": "AMP_R_HI", "1": "AMP_R_HI"}, unit=1, variant=F),
    P("U9", "OPA1678", 745, 535, "OPA1656", "SOIC8", {"5": "VREF", "6": "OPA_R_FB", "7": "AMP_R_LO"}, unit=2, variant=F),
    P("U9", "OPA1678", 790, 535, "OPA1656", "SOIC8", {"8": "OPA_V", "4": "GND"}, unit=3, variant=F),
    R("R32", 725, 565, "10k 0.1%", "AMP_R_HI", "OPA_R_FB", variant=F),
    R("R33", 740, 565, "10k 0.1%", "OPA_R_FB", "AMP_R_LO", variant=F),
    R("R34", 770, 400, "10k", "OPA_V", "VREF", variant=F),
    R("R35", 785, 400, "10k", "VREF", "GND", variant=F),
    C("C55", 800, 400, "10uF 25V", "VREF", "GND", "C1206", variant=F),
    C("C56", 815, 400, "100nF", "VREF", "GND", variant=F),
    R("R36", 770, 490, "10", "+12V", "OPA_V", variant=F),
    CP("C57", 785, 490, "100uF 25V", "OPA_V", "GND", "CP6", variant=F),
    C("C58", 800, 490, "100nF", "OPA_V", "GND", variant=F),
    C("C59", 815, 470, "100nF", "OPA_V", "GND", variant=F),
    C("C60", 815, 510, "100nF", "OPA_V", "GND", variant=F),
]

PARTS = [p for p in PARTS if p["variant"] in (None, VARIANT)]
uses = {}
for p in PARTS:
    if p["ref"] == "U1":
        continue
    for net in p["pins"].values():
        if net:
            uses[net] = uses.get(net, 0) + 1
for p in PARTS:
    if p["ref"] == "U1":
        p["pins"] = {k: (v if v in POWER or uses.get(v) else None) for k, v in p["pins"].items()}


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
    items = []
    for part in PARTS:
        x, y = snap(part["x"]), snap(part["y"])
        kw = {"reference": part["ref"]}
        if part["unit"] != 1:
            kw["unit"] = part["unit"]
        sym = s.place_symbol_from_library(f"parts:{part['lib']}", Vector2.from_xy_mm(x, y), **kw)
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
print(VARIANT, "placed", len(PARTS), "parts,", pwr_n, "power symbols")


# Giá trị, chân đế: ghi thẳng vào file đã lưu (update_items qua IPC bị quá giờ trên bản nightly).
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


def setprop(blk, name, val):
    val = val.replace("\\", "\\\\").replace('"', '\\"')
    return re.sub(rf'(\(property "{name}" )"[^"]*"', lambda m: f'{m.group(1)}"{val}"', blk, count=1)


want = {p["ref"]: p for p in PARTS if not p["ref"].startswith("#")}
text = open(SCH, encoding="utf-8").read()
pieces, last = [], 0
for a, b in blocks(text, "(symbol"):
    blk = text[a:b]
    m = re.search(r'\(property "Reference" "([^"]+)"', blk)
    part = want.get(m.group(1)) if m else None
    if part:
        blk = setprop(blk, "Value", part["value"])
        blk = setprop(blk, "Footprint", part["fp"])
    pieces.append(text[last:a] + blk)
    last = b
pieces.append(text[last:])
paper = "A1" if VARIANT == F else "A2"
out = "".join(pieces).replace('(paper "A4")', f'(paper "{paper}")', 1)
out = re.sub(r'\(title_block.*?\n\t\)\n', '', out, count=1, flags=re.S)
out = out.replace(f'(paper "{paper}")', f'(paper "{paper}")\n\t(title_block\n\t\t(title "{BOARD["title"]}")\n'
                  '\t\t(rev "B")\n\t\t(comment 1 "Spec: hardware/node-pcb/README.md")\n\t)', 1)
open(SCH, "w", encoding="utf-8").write(out)
print("values and footprints written to", SCH)
