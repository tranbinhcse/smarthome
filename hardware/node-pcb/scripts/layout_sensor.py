"""Bố trí bo cảm biến 100 × 70 mm (x 50..150, y 50..120), mặt linh kiện quay xuống phòng.

Mép trên: module ESP32-S3-WROOM-1 bên phải, ăng-ten sát mép (vùng cấm đồng ANT_KEEPOUT), nút RESET/BOOT bên phải
module; giữa là USB-C, chống tĩnh điện, hai diode và buck 3,3 V; góc trái là bảng SCD41 cắm đứng, BH1750 và bảng SGP41, xa nhiệt của ESP32 và
buck. Dải giữa: logo, micro INMP441 cắm đứng, MAX98357A và đầu loa, mạch khói. Mép phải: jack và LED hồng ngoại. Mép
dưới: 3 cọc vít, header PMS và mở rộng, JST buồng khói. Mắt thu hồng ngoại ở mép trái, xa LED.
"""
POS = {
    "U1": (127.0, 62.75, 0),        # thân 118..136 × 50..75,5; ăng-ten y 50..56,75 sát mép trên
    "H1": (54.0, 54.0, 0), "H2": (146.0, 54.0, 0), "H3": (54.0, 116.0, 0), "H4": (146.0, 116.0, 0),
    "C63": (114.5, 58.5, 90), "C64": (114.5, 62.6, 90), "R37": (111.5, 58.5, 90), "C65": (111.5, 62.6, 90),
    "SW1": (142.0, 63.0, 90), "SW2": (142.0, 71.5, 90),     # bên phải module, chừa lối cho cột chân trái
    # USB-C (miệng sát mép trên), chống tĩnh điện, diode nạp, buck 3,3 V
    "J16": (90.0, 53.5, 180), "R38": (94.5, 62.0, 90), "R39": (85.5, 62.0, 90), "U11": (90.0, 62.5, 0),
    "D7": (90.0, 67.5, 0), "D8": (90.0, 71.5, 0), "C66": (96.0, 70.0, 90),
    "U12": (100.0, 70.0, 0), "L1": (106.0, 70.0, 0), "R40": (100.0, 65.5, 0), "R41": (100.0, 74.5, 0),
    "C67": (106.0, 64.5, 0), "C68": (106.0, 75.5, 0),
    # cảm biến không khí và ánh sáng (góc trái, xa nguồn nhiệt), kéo I2C
    "J2": (64.0, 63.0, 0),            # SCD41 cắm đứng (bảng của chủ nhà), góc xa module và buck
    "J17": (148.5, 59.5, 0),          # header dự phòng 1x8 ở mép phải dưới nút, sát chân IO38/48/3 của module
    "U14": (74.0, 57.0, 0), "R42": (78.5, 57.0, 90), "C71": (78.5, 61.5, 90), "C72": (74.0, 60.5, 0),
    "J3": (74.0, 66.0, 0), "R1": (79.5, 66.0, 90), "R2": (79.5, 70.5, 90), "C4": (79.5, 75.0, 90), "C5": (83.0, 75.0, 90),
    # giọng nói: micro cắm đứng, MAX98357A, đầu loa; tụ 5 V vào
    "J7": (82.0, 84.0, 0), "U15": (89.0, 90.0, 0), "C74": (88.0, 93.3, 180), "C73": (88.0, 95.6, 180),
    "J8": (93.0, 96.0, 0), "R3": (85.0, 93.5, 90), "C3": (85.5, 100.5, 90),   # x 97..103 để trống: lối đi dọc
    "C1": (69.5, 100.0, 90), "C2": (73.0, 100.0, 90),
    # hồng ngoại
    "J10": (146.9, 92.0, 90), "D1": (139.0, 104.0, 0), "D2": (132.0, 84.0, 0),
    "Q2": (130.0, 94.0, 0), "R5": (126.0, 91.0, 0), "R6": (130.0, 98.5, 0), "R7": (135.5, 92.0, 90),
    "U2": (54.5, 104.0, 90), "R4": (61.0, 99.5, 90), "C6": (64.0, 99.5, 90),
    # khói
    "J13": (126.0, 113.0, 0), "U3": (112.0, 90.0, 0), "RV1": (121.0, 102.0, 0),
    "R8": (124.5, 108.0, 0), "C8": (119.0, 108.0, 90), "Q3": (131.0, 108.0, 0), "R9": (135.5, 108.0, 90),
    "R10": (131.0, 104.5, 0), "R11": (106.5, 89.0, 90), "C9": (104.0, 89.0, 90), "R12": (118.2, 92.0, 0),
    "R13": (118.2, 89.0, 0), "C10": (121.8, 89.5, 270), "C11": (118.2, 86.0, 0),
    # nguồn, còi, header
    "J1": (62.0, 114.0, 0), "J15": (74.5, 114.0, 0), "J14": (87.0, 114.0, 0),
    "F1": (66.0, 105.5, 0), "Q1": (71.5, 105.5, 180),
    "JP1": (80.0, 105.5, 180), "D3": (89.0, 105.5, 0), "Q4": (95.0, 105.5, 0), "R14": (99.0, 105.5, 90), "R15": (95.0, 102.5, 0),
    "J5": (100.0, 112.0, 0), "J6": (105.0, 114.0, 90),
}

# Khung module (hệ toạ độ rắc, xoay 0: hàng chân dọc +y từ chân 1): (tên, dọc hàng, lệch ngang min, max, nằm?)
ENVELOPE = {
    "J2": ("SCD41 upright", 21.0, -3.0, 3.0, False),
    "J3": ("SGP41 upright", 16.0, -3.0, 3.0, False),
    "J7": ("INMP441 upright", 14.0, -3.0, 3.0, False),
}
ELEVATED = {}                                   # vùng cao khác (tản nhiệt ampli ở bo đầy đủ)
ANT_KEEPOUT = (110.0, 50.0, 142.0, 56.5)        # dưới ăng-ten WROOM-1 (y 50..56) và 7-8 mm hai bên, tới mép trên
LOGO = (66.0, 87.0)                             # tâm logo
GND_PAIRS = [("Q4.2", "R15.2"), ("U3.3", "U3.4"), ("U3.4", "C11.2"),
             ("U15.3", "U15.17"), ("U15.11", "U15.17"), ("U15.15", "U15.17")]   # chân GND MAX98357A vào pad giữa
STITCH_EXTRA = []
# đi trước mạng chung: chân nguồn và chân loa MAX98357A (bước 0,5 mm) bằng dây mảnh, ra thẳng tụ và đầu loa
FIRST_PLAN = [
    {"pads": ("U1.41", "U1.40"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.5},   # GND góc module (vùng ăng-ten chặn mép trên) về pad giữa
    {"pads": ("J5.3", "J5.4"), "layers": {"F.Cu": 1}, "vias": 0},     # hai chân GND đầu PMS: lấp mảnh GND kẹt giữa 4 chân
    {"pads": ("U12.2", "C66.2"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.6},   # vòng dòng vào buck: GND chip - tụ vào
    {"pads": ("U15.17", "C74.2"), "layers": {"F.Cu": 1.3, "B.Cu": 1}},              # pad giữa MAX98357A ra GND
    {"pads": ("U15.7", "U15.8"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.25},
    {"pads": ("U15.8", "C74.1"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.3},
    {"pads": ("U15.10", "J8.2"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.3},
    {"pads": ("U15.9", "J8.1"), "layers": {"F.Cu": 1}, "vias": 0, "width": 0.3},
]

# In lụa (scripts/silk.py): (neo: linh kiện, "REF.PAD" hoặc (x, y); chữ; dx; dy; cỡ; góc)
LABELS = [
    ((66.0, 94.6), "SENSOR NODE  REV C", 0, 0, 1.0),
]
SILK_LINES = []
BACK = None                                    # in lụa một mặt (chủ nhà chọn)
