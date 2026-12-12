#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

if [ ! -d ".venv" ]; then
  python3 -m venv .venv
  .venv/bin/pip install --no-cache-dir edge-tts playwright numpy scipy pillow
fi

echo "==> 1/5 Fetching offline assets (Three.js, Simple Icons, OFL fonts, Kenney CC0 SFX)"
python3 scripts/fetch_assets.py

echo "==> 2/5 Generating neural voiceover and beat timeline"
.venv/bin/python scripts/generate_vo.py

echo "==> 3/5 Mixing voiceover, CC0 SFX, studio ambient bed, and loudnorm (-16 LUFS)"
.venv/bin/python scripts/mix_audio.py

echo "==> 4/5 Rendering 900 deterministic 1920x1080 frames (3 parallel GPU shards)"
.venv/bin/python scripts/render_frames.py --start 0   --end 300 &
PID1=$!
.venv/bin/python scripts/render_frames.py --start 300 --end 600 &
PID2=$!
.venv/bin/python scripts/render_frames.py --start 600 --end 900 &
PID3=$!
wait "$PID1" "$PID2" "$PID3"

echo "==> 5/5 Encoding out.mp4 (H.264 High @ 30fps + AAC 192k)"
.venv/bin/python scripts/encode_video.py

echo "Done! Output ready at $ROOT_DIR/out.mp4"
