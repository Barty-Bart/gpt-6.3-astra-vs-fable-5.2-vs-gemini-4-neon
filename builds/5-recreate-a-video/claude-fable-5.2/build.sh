#!/bin/zsh
# Rebuilds out.mp4 (first 22.5 s / 540 frames) from scratch. Nothing here reads reference.mp4.
set -e
cd "$(dirname "$0")"
# 1. Earth assets (coastline segments, land mask, synthetic city lights) from Natural Earth vector data
[ -f assets/space/lights.png ] || .venv/bin/python tools/build_earth_assets.py
# 2. Soundtrack: procedural synthesis + Kokoro TTS narration -> audio/out/mix.wav
[ -f audio/out/mix.wav ] || .venv/bin/python audio/build_audio.py
# 3. Picture: deterministic frame-by-frame Three.js render in headless Chrome -> frames/f_%05d.png
rm -rf frames && mkdir frames
node tools/render.mjs --from 0 --to 22.5 --only space --out frames --workers 2
# 4. Encode + mix (H.264 High yuv420p 24 fps, AAC stereo 48 kHz, loudness-normalised)
ffmpeg -y -v error -framerate 24 -start_number 0 -i frames/f_%05d.png -t 22.5 -i audio/out/mix.wav \
  -filter:a "afade=t=out:st=22.2:d=0.3,loudnorm=I=-14:TP=-1.5:LRA=7,aresample=48000" \
  -c:v libx264 -profile:v high -pix_fmt yuv420p -crf 15 -preset slow -r 24 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -c:a aac -b:a 192k -ac 2 -ar 48000 -t 22.5 -movflags +faststart out.mp4
ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate,nb_frames,duration -of compact out.mp4
