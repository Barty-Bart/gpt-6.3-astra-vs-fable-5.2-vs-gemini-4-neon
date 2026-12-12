#!/bin/zsh
# usage: preview.sh "A:15,45,80 B:95,106" [samples] [scale]
B=/Applications/Blender.app/Contents/MacOS/Blender
cd "$(dirname "$0")/.."
for spec in ${=1}; do
  shot=${spec%%:*}; frames=${spec#*:}
  $B -b --factory-startup -P src/scene.py -- --shot $shot --frames $frames --out work/prev --prefix ${shot}_ --samples ${2:-48} --scale ${3:-50} --force 2>&1 | grep -E "RENDERED|Error|rror:|FAILED|Traceback|line "
done
