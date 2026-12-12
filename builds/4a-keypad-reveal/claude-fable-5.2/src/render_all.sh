#!/bin/zsh
# usage: render_all.sh outdir samples scale [shots...]
B=/Applications/Blender.app/Contents/MacOS/Blender
cd "$(dirname "$0")/.."
out=$1; samples=$2; scale=$3; shift 3
if [ $# -gt 0 ]; then shots=("$@"); else shots=(A B C D E); fi
for shot in $shots; do
  $B -b --factory-startup -P src/scene.py -- --shot $shot --out $out --samples $samples --scale $scale 2>&1 | grep -E "RENDERED|rror|FAILED|Traceback" | awk 'NR%15==1'
done
echo ALLDONE
