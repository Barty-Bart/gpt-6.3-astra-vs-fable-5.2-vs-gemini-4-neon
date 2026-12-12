#!/bin/bash
set -euo pipefail
# Two-pass loudness measurement on our synthesis only.
ffmpeg -nostats -hide_banner -i cache/sound.wav -af loudnorm=I=-13.4:TP=-1.3:LRA=7:print_format=json -f null - 2>cache/volume.log
params=$(python3 - <<'PY'
import json
s=open('cache/volume.log').read()
a=json.loads(s[s.index('{'):s.rindex('}')+1])
print(':'.join('measured_'+b+'='+a['input_'+b.lower()] for b in ('I','TP','LRA','thresh'))+':offset='+a['target_offset'])
PY
)
ffmpeg -y -loglevel error -i cache/sound.wav -af "loudnorm=I=-13.4:TP=-1.3:LRA=7:linear=true:$params,aresample=48000,apad=whole_len=1080000,atrim=end_sample=1080000" -c:a aac -b:a 192k -ar 48000 -ac 2 cache/master.m4a
ffmpeg -y -loglevel warning -framerate 24 -start_number 0 -t 22.5 -i frames/%04d.png -i cache/master.m4a \
 -t 22.5 -map 0:v:0 -map 1:a:0 -vf "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p" \
 -colorspace bt709 -color_trc bt709 -color_primaries bt709 -color_range tv \
 -c:v libx264 -preset fast -crf 18 -profile:v high -threads 12 -c:a copy -movflags +faststart cache/new.mp4
mv cache/new.mp4 out.mp4
