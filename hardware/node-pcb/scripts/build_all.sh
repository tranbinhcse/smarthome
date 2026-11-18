#!/bin/bash
# Dựng lại một bo từ đầu (sơ đồ, bo, đi dây, đồng, in lụa, kiểm): bash scripts/build_all.sh full|sensor
set -e
cd "$(dirname "$0")/.."
C=~/.local/bin/cad
B=$1; N=$([ "$B" = full ] && echo node || echo node_s)
$C run scripts/build_schematic.py $B | tail -1
$C kicad_sch erc $N.kicad_sch | tail -1
rm -f $N.kicad_pcb $N.kicad_prl
for s in board_setup place rules_zones route power_pours stitch silk; do $C run scripts/$s.py $B 2>&1 | grep -v '^routed\|^Processing\|^Added\|^Changed\|^Updated\|^Connected' | tail -1 | cut -c1-120; done
$C kicad_pcb drc $N.kicad_pcb > tmp/drc_$B.txt 2>&1 || true
tail -1 tmp/drc_$B.txt
grep '^error' tmp/drc_$B.txt | cut -c1-180 || true
$C run scripts/gnd_islands.py $B | tail -1
$C run scripts/check_board.py $B | grep -v 'HẸP' | tail -2
