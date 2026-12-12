#!/bin/bash
# Mix: narration (edge-tts) + procedural SFX + ambience bed.
#   1. each narration clip is placed at its start time from build/timeline.json
#   2. the voice is cleaned (high-pass, gentle compression) and levelled
#   3. SFX (lightly) and bed (firmly) are ducked under the voice with side-chain compressors
#   4. the full mix is loudness-normalised with two-pass EBU R128 `loudnorm`
#      (-16 LUFS integrated, -1.5 dBTP) -> audio/mix.wav (48 kHz stereo)
set -euo pipefail
cd "$(dirname "$0")/.."

DUR=$(node -e "console.log(require('./build/timeline.json').duration)")
VO_INPUTS=(); VO_FILTERS=""; VO_LABELS=""
i=0
# one input per clip segment (a clip is split where the timeline inserts a pause)
while IFS=$'\t' read -r file at ss to; do
  VO_INPUTS+=(-i "$file")
  ms=$(node -e "console.log(Math.round($at*1000))")
  VO_FILTERS+="[$i:a]aresample=48000,atrim=${ss}:${to},asetpts=PTS-STARTPTS,adelay=${ms}:all=1[v$i];"
  VO_LABELS+="[v$i]"
  i=$((i+1))
done < <(node -e "for (const v of require('./build/timeline.json').vo) for (const s of v.segs) console.log([v.file, Math.max(0, s.at), s.ss, s.to].join('\t'))")

# 1+2: narration stem
ffmpeg -y -v error "${VO_INPUTS[@]}" -filter_complex \
  "${VO_FILTERS}${VO_LABELS}amix=inputs=${i}:normalize=0:dropout_transition=0,highpass=f=75,equalizer=f=220:t=q:w=1.0:g=-1.5,equalizer=f=3400:t=q:w=1.2:g=1.5,acompressor=threshold=-20dB:ratio=2.5:attack=8:release=160:makeup=2,apad=whole_dur=${DUR},atrim=0:${DUR},loudnorm=I=-17:TP=-2:LRA=7,aresample=48000,pan=stereo|c0=c0|c1=c0[vo]" \
  -map "[vo]" -c:a pcm_s24le audio/vo.wav

# 3: even out the effects (quiet clicks up, the snap down), then duck them
#    lightly under the voice so the hits still read; the ambience bed is
#    ducked harder. Levels: SFX_DB / BED_DB.
SFX_DB=${SFX_DB:-7}; BED_DB=${BED_DB:-4}
FILTER="[0:a]asplit=3[vo][sc1][sc2];
[1:a]acompressor=threshold=-26dB:ratio=2.5:attack=3:release=140:makeup=1.25,alimiter=limit=0.75:attack=2:release=60,volume=${SFX_DB}dB[sfx];
[sfx][sc1]sidechaincompress=threshold=0.05:ratio=2.4:attack=12:release=180:makeup=1[sfxd];
[2:a]volume=${BED_DB}dB[bed];
[bed][sc2]sidechaincompress=threshold=0.035:ratio=4:attack=25:release=350:makeup=1[bedd];
[vo][sfxd][bedd]amix=inputs=3:normalize=0,alimiter=limit=0.89:attack=3:release=80,atrim=0:${DUR}[mix]"

# 4: two-pass loudnorm
STATS=$(ffmpeg -hide_banner -y -i audio/vo.wav -i audio/sfx.wav -i audio/bed.wav -filter_complex \
  "${FILTER};[mix]loudnorm=I=-16:TP=-1.5:LRA=9:print_format=json[out]" -map "[out]" -f null - 2>&1 | sed -n '/^{/,/^}/p')
get() { echo "$STATS" | node -e "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.parse(s)['$1']))"; }
I=$(get input_i); TP=$(get input_tp); LRA=$(get input_lra); TH=$(get input_thresh); OFF=$(get target_offset)
echo "pass 1: I=${I} LUFS  TP=${TP} dBTP  LRA=${LRA}"
ffmpeg -hide_banner -v error -y -i audio/vo.wav -i audio/sfx.wav -i audio/bed.wav -filter_complex \
  "${FILTER};[mix]loudnorm=I=-16:TP=-1.5:LRA=9:measured_I=${I}:measured_TP=${TP}:measured_LRA=${LRA}:measured_thresh=${TH}:offset=${OFF}:linear=true,aresample=48000,afade=t=in:d=0.05,afade=t=out:st=$(node -e "console.log(${DUR}-0.35)"):d=0.35[out]" \
  -map "[out]" -c:a pcm_s24le audio/mix.wav
echo "wrote audio/mix.wav"
ffmpeg -hide_banner -nostats -i audio/mix.wav -af ebur128=peak=true -f null - 2>&1 | grep -E "^\s+(I|LRA|Peak):" | tr -s ' ' | paste -sd' ' -
