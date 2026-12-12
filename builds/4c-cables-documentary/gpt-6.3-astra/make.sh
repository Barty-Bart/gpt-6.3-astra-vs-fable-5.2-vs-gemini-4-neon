#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p assets build checks
if [ "${VOICE:-cached}" = regenerate ] || [ ! -s assets/voice.wav ]; then
  .venv/bin/python fetch_models.py
  .venv/bin/python voice.py
fi
.venv/bin/python mix.py
node render.mjs
sh encode.sh
.venv/bin/python verify.py > checks/report.txt || { cat checks/report.txt; exit 1; }
if [ "${ASR_CHECK:-0}" = 1 ]; then
  .venv/bin/python speechcheck.py >> checks/report.txt || { cat checks/report.txt; exit 1; }
fi
cat checks/report.txt
