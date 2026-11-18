from cad import kicad_sch
sch = kicad_sch.read("node.kicad_sch")
nets = {}
for pin in sch.pins:
    if pin.ref.startswith("#"):
        continue
    nets.setdefault(pin.net, []).append(f"{pin.ref}.{pin.number}")
for n in sorted(nets, key=str):
    ps = nets[n]
    if n is None or len(ps) < 2 or n.startswith("unconnected"):
        print("SINGLE/NC", n, ps)
print(len(nets), "nets")
for n in ["/SDA", "/SCL", "+3V3", "+5V", "/USB_D+", "/SMK_PD_K", "/SMK_TIA", "/VSIREN", "/IR_C"]:
    print(n, sorted(nets.get(n, [])))
