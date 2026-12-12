#!/bin/bash
# Mix narration + sound effects + music bed → audio/mix.wav (48 kHz stereo, -14 LUFS).
#   * narration: gentle EQ + compression so it stays loud and crisp
#   * effects and music duck under the voice (side-chain compression)
#   * two-pass EBU R128 loudnorm (measure, then apply linearly — no pumping)
set -euo pipefail
cd "$(dirname "$0")/.."
OFFSET_MS=$(node -e "import('./src/timeline.js').then(m=>console.log(Math.round(m.VO_OFFSET*1000)))")
DUR=$(node -e "import('./src/timeline.js').then(m=>console.log(m.DURATION))")
MUSIC_GAIN=${MUSIC_GAIN:-0.5}     # set MUSIC_GAIN=0 for narration + effects only
SFX_GAIN=${SFX_GAIN:-0.85}
WEIGHTS=${WEIGHTS:-1 1 1}        # e.g. WEIGHTS='1 0 0' OUT=build/stem_vo.wav for a (post-ducking) stem
OUT=${OUT:-audio/mix.wav}

GRAPH="
[0:a]aresample=48000,adelay=${OFFSET_MS}:all=1,highpass=f=75,equalizer=f=220:t=q:w=1.2:g=-1.5,equalizer=f=3600:t=q:w=1.0:g=2.5,equalizer=f=9000:t=h:w=4000:g=1.5,
     acompressor=threshold=-20dB:ratio=3:attack=6:release=120:makeup=3dB,pan=stereo|c0=c0|c1=c0,apad,atrim=0:${DUR},asplit=3[vo][sc1][sc2];
[1:a]volume=${SFX_GAIN}[sfx0];
[sfx0][sc1]sidechaincompress=threshold=0.03:ratio=3.5:attack=6:release=180[sfx];
[2:a]volume=${MUSIC_GAIN}[mus0];
[mus0][sc2]sidechaincompress=threshold=0.03:ratio=6:attack=10:release=320[mus];
[vo][sfx][mus]amix=inputs=3:normalize=0:duration=first:weights='${WEIGHTS}',alimiter=limit=0.94:attack=3:release=60[pre]"

if [[ "$WEIGHTS" != "1 1 1" ]]; then
  # stem export: same chain, no loudness normalisation, so stems stay comparable
  ffmpeg -hide_banner -loglevel error -y -i audio/vo.mp3 -i audio/sfx.wav -i audio/music.wav \
    -filter_complex "${GRAPH}" -map "[pre]" -ar 48000 -ac 2 -c:a pcm_s16le "$OUT"
  echo "$OUT written (stem)"; exit 0
fi
# pass 1 — measure
STATS=$(ffmpeg -hide_banner -nostats -y -i audio/vo.mp3 -i audio/sfx.wav -i audio/music.wav \
  -filter_complex "${GRAPH};[pre]loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json[out]" -map "[out]" -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { echo "$STATS" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
echo "measured: I=$(get input_i) LUFS  TP=$(get input_tp) dBTP  LRA=$(get input_lra)"
# pass 2 — apply
ffmpeg -hide_banner -loglevel error -y -i audio/vo.mp3 -i audio/sfx.wav -i audio/music.wav \
  -filter_complex "${GRAPH};[pre]loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true,afade=t=out:st=$(python3 -c "print(${DUR}-0.25)"):d=0.25[out]" \
  -map "[out]" -ar 48000 -ac 2 -c:a pcm_s16le "$OUT"
echo "$OUT written"
