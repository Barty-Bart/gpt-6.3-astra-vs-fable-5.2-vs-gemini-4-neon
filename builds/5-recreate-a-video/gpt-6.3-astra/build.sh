#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p assets cache frames
case "${1:-all}" in
  all|frames) ./render.sh ;;
  audio|encode) ;;
  *) echo "Usage: ./build.sh [all|frames|audio|encode]" >&2; exit 2;;
esac
if [[ ${1:-all} == audio || ( ${1:-all} == all && ! -s cache/sound.wav ) ]]; then
 .speech/bin/python voice.py
 .venv/bin/python score.py
fi
if [[ ${1:-all} == all || ${1:-all} == encode ]]; then
 ./encode.sh
fi
