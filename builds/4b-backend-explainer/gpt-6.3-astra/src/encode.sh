#!/bin/sh
set -eu
ffmpeg -hide_banner -loglevel warning -stats -y -framerate 30 -start_number 0 -i build/frames/%04d.png -i build/master.wav \
  -map 0:v -map 1:a -t 30 -vf 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p' \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -fps_mode cfr \
  -c:v libx264 -crf 15 -preset slow -profile:v high -level 4.1 -g 60 -threads 12 \
  -c:a aac -b:a 256k -ar 48000 -ac 2 -movflags +faststart \
  -metadata title="Systems Design — How a Modern Backend Works" out.mp4
