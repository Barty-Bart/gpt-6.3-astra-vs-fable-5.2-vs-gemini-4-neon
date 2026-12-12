#!/bin/bash
# Review sheets: a still every STEP seconds across the whole film.
#   scripts/sheets.sh [step=0.5] [cols=4] [width=480]
set -e
cd "$(dirname "$0")/.."
STEP=${1:-0.5}; COLS=${2:-4}; WIDTH=${3:-480}
rm -rf build/review && mkdir -p build/review
TIMES=$(node -e "const d=require('./build/timeline.json').duration;const o=[];for(let t=0.1;t<d;t+=$STEP)o.push(t.toFixed(2));console.log(o.join(','))")
node scripts/render.mjs --time "$TIMES" --out build/review --jpg --workers ${WORKERS:-4} | tail -1
ffmpeg -y -v error -pattern_type glob -i 'build/review/*.jpg' -vf "scale=${WIDTH}:-1,tile=${COLS}x5:padding=4:color=black" -q:v 3 build/review/sheet_%02d.jpg
ls build/review/sheet_*.jpg
