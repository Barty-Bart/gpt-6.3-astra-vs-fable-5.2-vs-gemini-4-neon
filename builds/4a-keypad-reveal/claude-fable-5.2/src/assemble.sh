#!/bin/zsh
# Composite 3D frames + typography overlay, add fine grain, mux the mix.  usage: assemble.sh out.mp4 [start_frame] [n_frames]
cd "$(dirname "$0")/.."
out=${1:-out.mp4}; start=${2:-0}; n=${3:-450}
ss=$(printf "%.6f" $((start / 30.0)))
ffmpeg -v error -stats -y \
  -framerate 30 -start_number $start -i frames/3d/%04d.png \
  -framerate 30 -start_number $start -i frames/ov/%04d.png \
  -ss $ss -i audio/out/mix.wav \
  -filter_complex "[0:v]scale=in_range=pc:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv444p10le[b];\
[1:v]scale=in_range=pc:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuva444p10le[o];\
[b][o]overlay=format=yuv444p10:alpha=straight[c];\
[c]scale=sws_dither=ed:flags=accurate_rnd+full_chroma_int,format=yuv420p,noise=c0s=3:c0f=t+u[v]" \
  -map "[v]" -map 2:a -frames:v $n -r 30 \
  -c:v libx264 -preset slow -crf 13 -profile:v high -pix_fmt yuv420p \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -c:a aac -b:a 256k -ar 48000 -shortest -movflags +faststart "$out"
