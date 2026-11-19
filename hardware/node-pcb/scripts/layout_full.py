"""Bố trí bo đầy đủ 150 × 100 mm (x 50..200, y 50..150), mặt linh kiện quay xuống phòng.

Chủ nhà: tách âm thanh một bên, cảm biến một bên, vỏ có vách ngăn nhiệt. Dải x 104..110 để trống cho vách (chỉ có
đường mạch). Bên trái (x 50..104): module ESP32-S3-WROOM-1 ở mép trên (ăng-ten sát mép), USB-C và buck 3,3 V bên trái module, nút
RESET/BOOT ở mép trái, header dự phòng J17 giữa module và vách; dưới module: micro, MAX98357A, đế SCD41, BH1750; mép trái và dưới: hồng ngoại, RF433, khói, còi.
Bên phải (x 110..200): TPA3251 giữa, chân tín hiệu quay trái (DAC, op-amp vi sai), chân công suất quay phải (tụ PVDD,
bootstrap) -> cột 4 cuộn 10 µH -> tụ film -> cọc loa mép phải; hàng dưới: hạ áp 36->12 V, 12->5 V, cọc 36 V.
"""
POS = {
    # ---- bên cảm biến
    "U1": (88.0, 62.75, 0),         # thân 79..97 × 50..75,5; ăng-ten y 50..56,75 sát mép trên
    "H1": (54.0, 54.0, 0), "H2": (196.0, 54.0, 0), "H3": (54.0, 146.0, 0), "H4": (196.0, 146.0, 0),
    # USB-C (miệng sát mép trên), chống tĩnh điện, diode nạp, buck 3,3 V; tụ, EN cạnh cột chân trái module
    "J16": (65.0, 53.5, 180), "R39": (60.5, 62.0, 90), "R38": (69.5, 61.5, 90), "U11": (65.0, 62.5, 0),
    "D7": (65.0, 67.5, 0), "D8": (65.0, 71.5, 0), "C66": (59.5, 69.5, 90),
    "U12": (71.5, 69.5, 0), "L1": (72.0, 75.2, 0), "R40": (71.0, 65.0, 0), "R41": (75.5, 69.5, 90),
    "C67": (65.0, 79.5, 0), "C68": (71.0, 79.5, 0),
    "C63": (76.2, 58.5, 180), "C64": (76.2, 60.8, 180),      # +3V3 sát chân 2, GND quay ra ngoài, via xuống mảng GND
    "R37": (54.5, 79.5, 0), "C65": (54.5, 82.0, 0),          # RC của EN cạnh nút RESET ở mép trái
    "SW1": (54.5, 64.5, 90), "SW2": (54.5, 73.0, 90),       # mép trái, dưới lỗ H1
    # dưới module: micro và SCD41 cắm đứng, MAX98357A, đầu loa, BH1750; kéo I2C, tụ 3V3, 5V
    "J7": (80.0, 80.0, 0), "U15": (88.0, 83.0, 0), "C74": (87.0, 86.3, 180), "C73": (87.0, 88.6, 180),
    "J8": (92.0, 89.0, 0), "R3": (84.0, 86.5, 90), "C3": (99.0, 84.0, 90),
    "J2": (90.0, 100.0, 0),           # SCD41 cắm đứng (bảng của chủ nhà)
    "J17": (101.3, 59.5, 0),          # header dự phòng 1x8 giữa module và vách, sát chân IO38/48
    "U14": (80.0, 104.0, 0), "R42": (85.0, 104.0, 180), "C71": (84.06, 107.3, 270), "C72": (80.0, 100.5, 0),
    "R1": (85.5, 92.0, 0), "R2": (85.5, 94.5, 0), "C4": (82.0, 113.5, 0), "C5": (95.5, 110.0, 90),
    "C1": (71.5, 110.5, 90), "C2": (71.5, 115.5, 90),
    "J3": (70.0, 86.0, 0),
    "J10": (53.1, 100.0, 270), "D2": (52.5, 110.0, 0), "D1": (52.5, 131.0, 0),
    "Q2": (63.0, 109.0, 0), "R5": (63.0, 113.0, 0), "R6": (59.0, 116.0, 90), "R7": (62.0, 104.0, 90),
    "U2": (97.0, 98.0, 0), "R4": (99.0, 104.5, 0), "C6": (99.0, 107.0, 0),   # mắt thu IR: xa RF433 phát ~22 mm, xa LED IR ~47 mm
    "J11": (54.0, 120.0, 0), "J12": (92.5, 120.0, 0), "C7": (103.0, 117.5, 90),
    "J13": (62.0, 145.5, 0), "U3": (71.0, 136.0, 0), "RV1": (83.0, 141.0, 0),
    "R11": (65.8, 135.3, 90), "C9": (63.3, 135.3, 90), "R12": (77.5, 137.2, 0), "R13": (77.5, 134.4, 0),
    "C11": (75.5, 131.2, 0), "C10": (81.2, 134.4, 270),
    "Q3": (65.0, 141.0, 0), "R9": (61.5, 140.0, 90), "R10": (69.5, 141.5, 0), "R8": (73.5, 144.8, 0), "C8": (74.0, 148.0, 0),
    "J14": (93.0, 144.8, 0), "JP1": (89.0, 133.0, 180), "D3": (97.5, 133.0, 0),
    "Q4": (90.0, 137.0, 0), "R14": (94.0, 137.0, 0), "R15": (98.0, 137.0, 0),
    "J6": (61.0, 126.5, 90), "J5": (79.0, 124.5, 0),
    # ---- bên âm thanh: ampli
    "U4": (148.0, 86.0, 0),
    "C12": (147.5, 67.0, 0), "C13": (147.5, 105.0, 0),                       # tụ PVDD lớn trên/dưới chip
    "C36": (157.8, 84.4, 0), "C38": (162.5, 84.4, 0), "C37": (157.8, 88.85, 0), "C39": (162.5, 88.85, 0),
    "C35": (154.0, 80.6, 270), "C34": (157.8, 80.2, 0), "C33": (157.8, 92.5, 0), "C32": (154.0, 91.4, 90),
    "C20": (139.5, 76.8, 0), "C22": (139.5, 79.0, 0), "R19": (139.5, 81.2, 0), "R20": (139.5, 83.4, 0),
    "C25": (139.5, 85.6, 0), "C26": (139.5, 87.8, 0), "C27": (139.5, 90.0, 0), "C30": (139.5, 92.2, 0), "C31": (139.5, 94.4, 0),
    "R17": (134.5, 76.8, 0), "R18": (134.5, 79.0, 0), "C21": (134.5, 81.5, 0),
    "R21": (134.5, 88.0, 0), "R22": (134.5, 90.2, 0), "R23": (134.5, 92.4, 0), "R24": (134.5, 94.6, 0),
    "C23": (127.0, 74.5, 0), "C24": (127.0, 80.5, 0), "C28": (127.0, 89.5, 0), "C29": (127.0, 95.5, 0),
    # cuộn lọc ra, tụ film, cọc loa
    "L4": (174.5, 62.0, 0), "L5": (174.5, 80.5, 0), "L6": (174.5, 99.0, 0), "L7": (174.5, 117.5, 0),
    "C40": (187.2, 64.5, 90), "C41": (187.2, 83.0, 90), "C42": (187.2, 101.5, 90), "C43": (187.2, 120.0, 90),
    "J9": (196.2, 101.0, 90),
    # op-amp vi sai, VREF, lọc nguồn op-amp
    "U8": (118.5, 76.0, 0), "C53": (112.6, 70.0, 0), "R28": (112.6, 74.0, 0), "R30": (123.6, 71.5, 90), "R31": (123.6, 79.5, 90),
    "C59": (118.5, 70.8, 0),
    "U9": (118.5, 100.0, 0), "C54": (113.0, 108.0, 0), "R29": (114.0, 94.5, 0), "R32": (123.6, 104.0, 90), "R33": (123.6, 96.0, 90),
    "C60": (119.0, 105.5, 0),
    "R34": (113.0, 82.0, 0), "R35": (113.0, 84.2, 0), "C55": (113.5, 87.0, 0), "C56": (113.0, 89.6, 0),
    "R36": (124.0, 84.5, 0), "C57": (118.0, 117.0, 0), "C58": (125.0, 117.0, 0),
    # DAC, ổn áp DAC
    "U5": (122.0, 58.0, 180), "C45": (127.6, 63.2, 90), "C46": (130.2, 63.2, 90), "C47": (114.5, 61.5, 0),
    "C48": (128.6, 53.1, 0), "C49": (128.6, 55.4, 0), "C50": (114.5, 65.9, 0), "R25": (114.5, 63.7, 0),
    "R26": (129.0, 59.8, 0), "R27": (129.0, 57.6, 0), "C51": (133.0, 59.8, 0), "C52": (133.0, 57.6, 0),
    "U10": (136.5, 54.0, 0), "C61": (140.5, 54.0, 90), "C62": (133.0, 54.0, 90),
    # hàng dưới: hạ áp và nguồn vào 36 V
    "U6": (122.0, 133.0, 0), "L2": (137.0, 133.0, 0), "D5": (122.0, 144.0, 0),
    "C14": (130.0, 145.0, 0), "C15": (113.0, 125.0, 0), "C16": (139.5, 145.0, 0),
    "U7": (158.0, 133.0, 0), "L3": (173.0, 133.0, 0), "D6": (158.0, 144.0, 0),
    "C17": (166.0, 145.0, 0), "C18": (175.5, 145.0, 0),
    "J1": (196.2, 117.0, 90), "F1": (191.0, 124.0, 0), "Q1": (189.0, 133.0, 0), "D4": (184.0, 139.5, 0), "R16": (188.0, 142.5, 0),
}

ENVELOPE = {
    "J2": ("SCD41 upright", 21.0, -3.0, 3.0, False),
    "J3": ("SGP41 upright", 16.0, -3.0, 3.0, False),
    "J7": ("INMP441 upright", 14.0, -3.0, 3.0, False),
}
ELEVATED = {"TPA3251 heatsink": (142.0, 75.0, 154.0, 97.0)}   # tản nhiệt dán lưng chip, đế 12 × 22 mm
PARTITION = (104.0, 50.0, 110.0, 150.0)                         # dải để trống cho vách ngăn nhiệt của vỏ
ANT_KEEPOUT = (72.0, 50.0, 103.5, 56.5)    # dưới ăng-ten WROOM-1, 7 mm bên trái, tới sát vách bên phải
TRACK_KEEPOUTS = [(147.4, 79.0, 150.6, 93.0),   # dưới thân TPA3251 giữa hai hàng chân: dành cho GND và via tản nhiệt
                  (120.2, 54.6, 123.8, 61.4)]  # dưới thân PCM5102A: GND nối các chân GND từ phía trong
GND_PAIRS = [("C15.2", "U6.3"), ("C22.2", "C20.2"), ("R20.2", "R19.2"), ("C25.2", "C26.2"), ("J7.3", "J7.6"), ("C27.2", "C30.2"), ("C30.2", "C31.2"), ("R21.2", "C27.2"), ("C49.2", "C48.2"),
             ("U15.3", "U15.17"), ("U15.11", "U15.17"), ("U15.15", "U15.17"),   # chân GND MAX98357A vào pad giữa
             ("C71.2", "C1.2"), ("C2.2", "C1.2"),
             ("C36.2", "C38.2"), ("C37.2", "C39.2")]       # tụ PVDD: pad GND nằm giữa mảng +36V, không đặt via vào pad
STITCH_EXTRA = [(73.8, 59.65), (149.0, 81.0), (149.0, 84.0), (149.0, 88.0), (149.0, 91.0), (122.0, 58.0)]   # via GND + tản nhiệt dưới thân TPA3251

# đi trước mạng chung: vòng GND vào buck 3,3 V; chân nguồn, chân loa, pad giữa MAX98357A (bước 0,5 mm) bằng dây mảnh
FIRST_PLAN = [
    # cầu GND trước bó dây dài từ module (bó dây đi hai mặt vây kín các vùng này): pad giữa module lên chân GND góc,
    # cụm SCD41/BH1750 sang chân GND đế micro, đế micro sang tụ ra buck (mảng GND chính)
    {"pads": ("U1.41", "U1.40"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.5},
    {"pads": ("C64.2", "C63.2"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.4},
    {"pads": ("J2.2", "J7.6"), "layers": {"F.Cu": 1, "B.Cu": 1.3}, "width": 0.4},
    {"pads": ("J7.3", "C68.2"), "layers": {"F.Cu": 1, "B.Cu": 1.3}, "width": 0.5},        # cụm trên sang GND buck
    {"pads": ("U14.3", "C72.2"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.4},
    {"pads": ("C72.2", "J2.2"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.4},
    {"pads": ("U12.2", "C66.2"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.6},
    {"pads": ("R38.2", "J16.A1"), "layers": {"F.Cu": 1}, "vias": 0},          # GND điện trở CC1 ra chân GND USB-C
    {"pads": ("U14.6", "R2.2"), "layers": {"F.Cu": 1, "B.Cu": 1.3}},         # SCL vào BH1750 trước dây DVI
    *[{"net": n, "layers": {"F.Cu": 1, "B.Cu": 1.3}} for n in ("/EXP_IO48", "/EXP_IO38")],   # hai đường ngắn ra J17
    {"pads": ("R41.2", "U12.2"), "layers": {"F.Cu": 1}, "vias": 0},            # GND phân áp hồi tiếp về chân GND buck
    {"pads": ("U15.17", "C74.2"), "layers": {"F.Cu": 1.3, "B.Cu": 1}},
    {"pads": ("U15.7", "U15.8"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.25},
    {"pads": ("U15.8", "C74.1"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.3},
    {"pads": ("U15.10", "J8.2"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.3},
    {"pads": ("U15.9", "J8.1"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.3},
    # tín hiệu từ module đi xa (sang DAC qua vách, xuống header mở rộng) và I2S giọng nói: trước dây nguồn rộng
    *[{"net": n, "layers": {"F.Cu": 1.3, "B.Cu": 1}} for n in (
        "/I2S0_DIN", "/I2S0_LRCK", "/I2S0_BCK", "/I2S1_BCLK", "/I2S1_WS", "/SPK_DIN", "/EXP_TX", "/EXP_RX",
        "/PMS_RX", "/PMS_TX", "/SMOKE_ADC")],
]

# Cụm ampli đi trước, mạch dòng lớn: đoạn ra chân TPA3251 hẹp (bước chân 0,635 mm), xa chân mới rộng.
_T = {"F.Cu": 1}
_B = {"F.Cu": 1, "B.Cu": 1.5}
AMP_PLAN = [
    *[{"pads": p, "layers": _T, "width": 0.3} for p in (
        ("U10.2", "C61.2"), ("U10.1", "C61.1"), ("U5.20", "C50.1"), ("C50.1", "R25.1"), ("U5.18", "C47.1"), ("U5.17", "R25.2"))],
    *[{"net": n, "layers": _B} for n in ("/I2S0_BCK", "/I2S0_LRCK", "/I2S0_DIN")],   # vào DAC trước khi quanh chân kín
    *[{"net": n, "layers": _B} for n in ("/OUTL", "/OUTR", "/CAPP", "/CAPM", "/VNEG", "/LDOO", "/DAC_XSMT", "/DAC_3V3")],
    *[{"pads": p, "layers": _T, "width": 0.4, "vias": 0} for p in (
        ("U4.39", "U4.40"), ("U4.27", "U4.28"), ("U4.36", "U4.37"), ("U4.37", "U4.38"),
        ("U4.29", "U4.30"), ("U4.30", "U4.31"))],
    *[{"pads": p, "layers": _T, "width": 0.6, "vias": 0} for p in (
        ("U4.37", "C36.1"), ("C36.1", "C38.1"), ("U4.30", "C37.1"), ("C37.1", "C39.1"))],
    *[{"pads": p, "layers": _T, "width": 0.4, "vias": 0} for p in (
        ("U4.44", "C35.1"), ("U4.40", "C35.2"), ("U4.23", "C32.1"), ("U4.28", "C32.2"))],
    *[{"pads": p, "layers": _B, "width": 0.4} for p in (
        ("U4.43", "C34.1"), ("U4.35", "C34.2"), ("U4.24", "C33.1"), ("U4.32", "C33.2"))],
    *[{"pads": p, "layers": _B, "width": 1.0} for p in (
        ("C35.2", "L4.1"), ("C34.2", "L5.1"), ("C33.2", "L6.1"), ("C32.2", "L7.1"))],
    *[{"net": n, "layers": _B, "width": 1.5} for n in (
        "/SPK_L_HI", "/SPK_L_LO", "/SPK_R_HI", "/SPK_R_LO", "/VIN_RAW", "/VIN_F", "+36V")],
    *[{"net": n, "layers": _B, "width": 1.0} for n in ("/SW12", "/SW5")],
    # chân tín hiệu TPA3251 từ hai đầu hàng vào giữa (1, 22, 2, 21...): dây toả ra lần lượt, không quây nhau
    *[{"net": n, "layers": _B} for n in (
        "/GVDD_AB", "/GVDD_CD", "/AMP_VDD", "/AMP_CLIP", "/AMP_VBG", "/AMP_INA", "/AMP_FAULT", "/AMP_INB",
        "/AMP_RESET", "/AMP_OC", "/AMP_IND", "/AMP_FREQ", "/AMP_INC", "/AMP_DVDD", "/AMP_CSTART", "/AMP_AVDD")],
    *[{"net": n, "layers": _B} for n in (
        "/AMP_L_HI", "/AMP_L_LO", "/AMP_R_HI", "/AMP_R_LO",
        "/OPA_L_IN", "/OPA_R_IN", "/OPA_L_FB", "/OPA_R_FB", "/VREF", "/OPA_V", "/AUD_L", "/AUD_R", "/Q1_G")],
    # nguồn phân phối và các đường hay bị vây, trước tín hiệu thường
    *[{"net": n, "layers": _B} for n in ("+12V", "+5V", "+3V3", "/SIREN_ON", "/SDA", "/SCL")],
]

# Mảng đồng bám đường dòng lớn (scripts/power_pours.py): mạch -> phần rộng thêm mỗi bên, mm
POWER_POURS = {
    "+36V": 2.0, "/VIN_RAW": 2.0, "/VIN_F": 2.0,
    "/OUT_A": 1.5, "/OUT_B": 1.5, "/OUT_C": 1.5, "/OUT_D": 1.5,
    "/SPK_L_HI": 2.0, "/SPK_L_LO": 2.0, "/SPK_R_HI": 2.0, "/SPK_R_LO": 2.0,
    "/SW12": 1.0, "/SW5": 1.0,
}
POUR_AVOID = [(144.0, 77.5, 156.0, 94.5)]      # hàng chân TPA3251 (bước 0,635 mm) và tụ bootstrap sát chân

# In lụa (scripts/silk.py): (neo: linh kiện, "REF.PAD" hoặc (x, y); chữ; dx; dy; cỡ; góc)
LOGO = (133.0, 103.0)
LABELS = [
    ((139.0, 113.5), "SENSOR NODE  FULL  REV C", 0, 0, 1.2),
]
SILK_LINES = []                                # chủ nhà: chỉ in logo và tên bo
BACK = None                                    # in lụa một mặt (chủ nhà chọn)
