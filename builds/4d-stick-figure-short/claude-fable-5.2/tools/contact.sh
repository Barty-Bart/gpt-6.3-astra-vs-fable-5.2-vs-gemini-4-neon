#!/bin/bash
# Render a list of frames and tile them into contact sheets for quick review.
#   tools/contact.sh name "0,30,60,..." [cols] [thumbWidth]
set -e
cd "$(dirname "$0")/.."
NAME=$1; FRAMES=$2; COLS=${3:-6}; TW=${4:-300}
DIR=build/stills/$NAME
rm -rf "$DIR"; mkdir -p "$DIR"
node tools/render.mjs --frames "$FRAMES" --out "$DIR" --workers 6 | tail -1
N=$(ls "$DIR"/f_*.png | wc -l | tr -d ' ')
ROWS=$(( (N + COLS - 1) / COLS ))
ffmpeg -v error -y -pattern_type glob -i "$DIR/f_*.png" -vf "scale=$TW:-1,tile=${COLS}x${ROWS}:padding=6:color=0x333333" -frames:v 1 "build/stills/$NAME.png"
echo "build/stills/$NAME.png ($N frames)"
