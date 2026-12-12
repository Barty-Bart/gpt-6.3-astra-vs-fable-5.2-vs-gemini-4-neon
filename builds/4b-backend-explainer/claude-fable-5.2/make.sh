#!/bin/sh
# One-shot rebuild of out.mp4 from scratch.   ./make.sh           (everything)
#                                             ./make.sh video     (re-render + encode only, keeps existing audio)
set -e
cd "$(dirname "$0")"
VOICE=${VOICE:-en-US-AndrewMultilingualNeural}
RATE=${RATE:-+6%}

[ -d node_modules ] || npm ci
[ -d "$HOME/Library/Caches/ms-playwright" ] || [ -d "$HOME/.cache/ms-playwright" ] || npx playwright install chromium
if [ ! -x .venv/bin/python ]; then
  (command -v uv >/dev/null && uv venv .venv -q && uv pip install -q --python .venv/bin/python -r requirements.txt) \
    || (python3 -m venv .venv && .venv/bin/pip install -q -r requirements.txt)
fi

if [ "$1" != "video" ]; then
  echo "== 1/6 voiceover (edge-tts: $VOICE $RATE)"; .venv/bin/python tools/tts.py "$VOICE" "$RATE"
  echo "== 2/6 timeline from spoken word timings";   .venv/bin/python tools/timeline.py
  echo "== 3/6 logos + 3D font";                      node tools/build_assets.mjs
  echo "== 4/6 sound effects";                        sh tools/fetch_sfx.sh; .venv/bin/python tools/build_audio.py
  echo "== 5/6 mix + loudnorm";                       sh tools/mix.sh; .venv/bin/python tools/check_audio.py
fi
echo "== 6/6 render 1920x1080@30 + encode";           node render.mjs --workers=${WORKERS:-4}
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,channels:format=duration -of default=nw=1 out.mp4
