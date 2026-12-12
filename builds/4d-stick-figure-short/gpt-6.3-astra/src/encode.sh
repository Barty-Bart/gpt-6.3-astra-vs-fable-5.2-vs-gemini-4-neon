#!/bin/sh
set -eu
ffmpeg -hide_banner -loglevel warning -y -framerate 30 -i build/frames/%04d.png -i build/mix.wav \
 -map 0:v -map 1:a -vf 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1' \
 -c:v libx264 -preset medium -crf 16 -threads 8 -profile:v high -level:v 4.1 -g 60 -fps_mode cfr \
 -colorspace bt709 -color_primaries bt709 -color_trc bt709 -c:a aac -ar 48000 -ac 2 -b:a 192k \
 -movflags +faststart -metadata title="The 2-Minute Rule for Beating Procrastination" -t 25 out.mp4
