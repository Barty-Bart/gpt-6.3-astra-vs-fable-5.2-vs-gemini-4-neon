#!/bin/sh
set -eu
ffmpeg -hide_banner -loglevel warning -y -framerate 30 -start_number 0 -i build/frames/%04d.jpg -i build/mix.wav \
 -vf "scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int,format=yuv420p,setsar=1" \
 -color_primaries bt709 -colorspace bt709 -color_trc bt709 -color_range tv \
 -c:v libx264 -profile:v high -level:v 4.1 -crf 17 -preset slow -g 60 -pix_fmt yuv420p \
 -c:a aac -b:a 224k -ar 48000 -ac 2 -movflags +faststart -t 30 \
 -metadata title="The Cloud Runs Undersea" -metadata comment="How undersea cables carry 99% of intercontinental data" out.mp4
