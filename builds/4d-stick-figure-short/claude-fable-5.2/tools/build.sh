#!/bin/bash
# One command: script.txt → out.mp4
#   tools/build.sh            re-use audio/vo.mp3 if it exists
#   tools/build.sh --tts      regenerate the narration with edge-tts first (needs internet)
set -euo pipefail
cd "$(dirname "$0")/.."
VOICE=${VOICE:-en-US-AndrewNeural}; RATE=${RATE:-+3%}

if [[ "${1:-}" == "--tts" || ! -f audio/vo.mp3 ]]; then
  echo "▸ narration (edge-tts, $VOICE $RATE)"
  uv run -q --with edge-tts python tools/tts.py "$VOICE" "$RATE" vo
fi
echo "▸ cue sheet + sound-effect schedule";  node tools/cues.mjs --quiet
echo "▸ synthesize sound effects + music";    uv run -q --with numpy --with scipy python tools/sfx.py
echo "▸ mix";                                 tools/mix.sh
echo "▸ render frames (Three.js in headless Chromium)"
rm -rf build/frames; node tools/render.mjs --workers "${WORKERS:-8}"
echo "▸ encode"
# RGB → BT.709 limited-range YUV (converted *and* tagged, so the marker red stays the same red everywhere)
ffmpeg -hide_banner -loglevel error -y -framerate 30 -i build/frames/f_%05d.png -i audio/mix.wav \
  -vf "scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p" \
  -c:v libx264 -preset slow -crf 18 -profile:v high -level 4.2 -r 30 \
  -bsf:v h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1:video_full_range_flag=0 \
  -c:a aac -b:a 192k -ar 48000 -ac 2 -shortest -movflags +faststart out.mp4
[[ "${KEEP_FRAMES:-0}" == "1" ]] || rm -rf build/frames   # ~2 GB of PNGs; re-rendering takes seconds
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,channels,sample_rate:format=duration,size -of default=nw=1 out.mp4
echo "✔ out.mp4"
