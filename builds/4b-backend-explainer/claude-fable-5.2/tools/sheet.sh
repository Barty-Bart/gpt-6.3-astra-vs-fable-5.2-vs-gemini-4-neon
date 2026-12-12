#!/bin/sh
# contact sheets of stills for quick review: tools/sheet.sh <dir> <cols> <rows>
dir=${1:-stills}; cols=${2:-2}; rows=${3:-3}
rm -f "$dir"/sheet_*.jpg
ffmpeg -y -loglevel error -pattern_type glob -i "$dir/t_*.png" -vf "scale=960:540,tile=${cols}x${rows}:padding=6:color=black" -q:v 3 "$dir/sheet_%02d.jpg"
ls "$dir"/sheet_*.jpg
