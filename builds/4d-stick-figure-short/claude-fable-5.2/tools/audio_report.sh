#!/bin/bash
# Render post-ducking stems (voice / effects / music) and report how far the voice sits above the bed.
set -euo pipefail
cd "$(dirname "$0")/.."
WEIGHTS='1 0 0' OUT=build/stem_vo.wav  tools/mix.sh >/dev/null
WEIGHTS='0 1 0' OUT=build/stem_sfx.wav tools/mix.sh >/dev/null
WEIGHTS='0 0 1' OUT=build/stem_mus.wav tools/mix.sh >/dev/null
uv run -q --with numpy --with scipy python tools/audio_report.py
