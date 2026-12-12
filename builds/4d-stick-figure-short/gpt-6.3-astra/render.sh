#!/bin/sh
set -eu
cd "$(dirname "$0")"
PYTHON=${PYTHON:-.venv/bin/python}
mkdir -p build
node src/safe.mjs
"$PYTHON" src/audio.py
sh src/frames.sh
sh src/encode.sh
"$PYTHON" src/verify.py
