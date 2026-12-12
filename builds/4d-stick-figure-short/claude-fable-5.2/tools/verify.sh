#!/bin/bash
# Check the finished out.mp4 and the renderer behind it. Exits non-zero if a hard check fails.
#   1 container facts      2 loudness + voice margin     3 A/V start offsets
#   4 safe zone + word count on all frames (measured, not eyeballed)
#   5 determinism (sampled frames rendered twice, byte-compared)
#   6 review sheets pulled from the encoded file → review/
set -uo pipefail
cd "$(dirname "$0")/.."
mkdir -p review
FAIL=0
echo "── streams";  ffprobe -v error -show_entries stream=codec_name,profile,width,height,r_frame_rate,pix_fmt,nb_frames,sample_rate,channel_layout,start_time:format=duration,size -of default=nw=1 out.mp4
W=$(ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,nb_frames -of csv=p=0 out.mp4)
[[ "$W" == "1080,1920,30/1,720" ]] && echo "✔ 1080×1920, 30 fps, 720 frames" || { echo "✘ unexpected video stream: $W"; FAIL=1; }
echo "── loudness"; ffmpeg -hide_banner -nostats -i out.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "^ +(I|LRA|Peak):" | tail -3
echo "── voice vs. effects/music"; tools/audio_report.sh | head -2
echo "── safe zone + words on screen (all frames)"; node tools/safezone.mjs || FAIL=1
echo "── determinism"; node tools/determinism.mjs 72 || FAIL=1
# one frame every 0.5 s → overview sheet; plus the audio spectrogram
ffmpeg -v error -y -i out.mp4 -vf "fps=2,scale=216:-1,tile=12x4:padding=4:color=0x333333" -frames:v 1 review/overview_every_0.5s.png
ffmpeg -v error -y -i out.mp4 -filter_complex "showspectrumpic=s=1800x500:legend=0:scale=log:fscale=log:start=40:stop=16000" review/audio_spectrogram.png
# full-size key frames, one per beat, with the Shorts safe zone drawn on top (middle 75 %)
node tools/cues.mjs --quiet
i=0
for f in 8 70 128 162 204 226 247 298 318 376 432 476 516 572 600 640 705; do
  ffmpeg -v error -y -i out.mp4 -vf "select='eq(n\,$f)',drawbox=x=135:y=240:w=810:h=1440:color=0x00a0ff@0.55:t=3" -frames:v 1 "review/beat_$(printf %02d $i)_f$f.png"; i=$((i+1))
done
ffmpeg -v error -y -pattern_type glob -i 'review/beat_*.png' -vf "scale=270:-1,tile=9x2:padding=4:color=0x333333" -frames:v 1 review/beats_with_safe_zone.png
rm -f review/beat_*.png
echo "review/ sheets written"
[[ $FAIL == 0 ]] && echo "✔ all hard checks passed" || echo "✘ at least one check failed"
exit $FAIL
