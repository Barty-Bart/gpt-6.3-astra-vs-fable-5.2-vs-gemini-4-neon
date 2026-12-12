#!/bin/bash
set -e
mkdir -p tests frames
bash render.sh 100 14 frames 0:450 > tests/render.log 2>&1
