#!/bin/sh
set -eu
cd "$(dirname "$0")"
python=.venv/bin/python
"$python" src/audio.py
"$python" src/mix.py
node src/render.mjs 0:900
sh src/encode.sh
"$python" src/verify.py
"$python" src/proof.py keyframes/*s.png
"$python" src/package.py
