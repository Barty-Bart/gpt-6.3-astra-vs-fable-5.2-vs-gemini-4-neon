#!/bin/bash
# Full reproducible build:  ./make.sh            (re-uses existing narration clips)
#                           ./make.sh --tts      (re-synthesise narration first; needs network)
set -euo pipefail
cd "$(dirname "$0")"
PY=.venv/bin/python
if [ ! -x "$PY" ]; then
  uv venv .venv -q && uv pip install -q --python "$PY" edge-tts numpy scipy soundfile
fi
[ -d node_modules ] || npm install --no-fund --no-audit

if [ "${1:-}" = "--tts" ] || [ ! -f build/words.json ]; then
  echo "== 1/6 narration (edge-tts)"; $PY scripts/tts.py
fi
echo "== 2/6 timeline from spoken-word timestamps"; node scripts/timeline.mjs
echo "== 3/6 sound design + mix";                    $PY scripts/sfx.py; scripts/mix.sh
echo "== 4/6 bundle Three.js app";                   node scripts/build.mjs
echo "== 5/6 render frames (headless Chromium)";     rm -rf build/frames; node scripts/render.mjs --workers "${WORKERS:-4}"
echo "== 6/6 encode";                                scripts/encode.sh
