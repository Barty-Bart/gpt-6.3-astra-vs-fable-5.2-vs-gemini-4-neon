#!/bin/bash
# contact sheet of preview stills:  scripts/sheet.sh "t1,t2,..." out.jpg [cols] [width]
set -e
cd "$(dirname "$0")/.."
rm -rf build/preview && mkdir -p build/preview
node scripts/render.mjs --time "$1" --out build/preview --jpg --workers ${WORKERS:-4} | tail -2
COLS=${3:-2}; WIDTH=${4:-960}
N=$(ls build/preview/*.jpg | wc -l | tr -d ' ')
ROWS=$(( (N + COLS - 1) / COLS ))
ffmpeg -y -v error -pattern_type glob -i 'build/preview/*.jpg' -vf "scale=${WIDTH}:-1,tile=${COLS}x${ROWS}:padding=6:color=black" -frames:v 1 -q:v 3 "$2"
echo "sheet -> $2"
