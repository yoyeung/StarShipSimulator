#!/bin/sh
# Rebuilds data/trajectory.json from the physics model. Needs Python 3 with the packages in requirements.txt.
# Usage: sh tools/trajectory/run.sh [output.json]
set -e
out=${1:-"$(dirname "$0")/../../data/trajectory.json"}
case $out in /*) ;; *) out="$PWD/$out" ;; esac
cd "$(dirname "$0")"
python3 -W ignore solve2.py          # ascent, booster return      -> stage1.pkl
python3 -W ignore entry3.py          # orbit, deorbit, re-entry    -> stage2.pkl
python3 -W ignore build.py           # attitude, landing, sampling -> stage3.json
python3 fix_heading.py stage3.json "$out"
