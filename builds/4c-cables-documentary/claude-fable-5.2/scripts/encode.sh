#!/bin/bash
# PNG frames + mix.wav -> out.mp4 (H.264 High, yuv420p, BT.709, 30 fps, AAC stereo)
set -euo pipefail
cd "$(dirname "$0")/.."
FPS=$(node -e "console.log(require('./build/timeline.json').fps)")
ffmpeg -y -v error -nostats -framerate "$FPS" -i build/frames/f_%05d.png -i audio/mix.wav \
  -vf "scale=in_range=full:out_range=tv:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p" \
  -c:v libx264 -preset slow -crf 19 -profile:v high -level 4.2 -bf 2 -g 60 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv \
  -c:a aac -b:a 256k -ar 48000 -ac 2 -movflags +faststart -shortest out.mp4
ffprobe -v error -show_entries format=duration,size:stream=codec_name,width,height,r_frame_rate,pix_fmt,channels,sample_rate -of default=nw=1 out.mp4
