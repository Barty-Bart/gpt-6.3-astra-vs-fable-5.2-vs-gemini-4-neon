#!/bin/sh
# Mix stems in ffmpeg: polish VO, duck SFX + bed under the voice, two-pass EBU R128 loudnorm → audio/mix.wav
# The three stems go in as ONE 6-channel file (audio/stems/all.wav). With three separate inputs ffmpeg's demuxer
# threads deliver frames in a varying order and the sidechain output differs from run to run; one input is bit-exact.
set -e
cd "$(dirname "$0")/.."
IN=audio/stems/all.wav
GRAPH="[0:a]asplit=3[i0][i1][i2];\
[i0]pan=stereo|c0=c0|c1=c1,highpass=f=75,acompressor=threshold=-20dB:ratio=2.2:attack=6:release=140:makeup=2.5dB,asplit=4[vo][sc1][sc2][vochk];\
[i1]pan=stereo|c0=c2|c1=c3,volume=-5dB[sfx];[sfx][sc1]sidechaincompress=threshold=0.02:ratio=6:attack=10:release=200[sfxd];\
[i2]pan=stereo|c0=c4|c1=c5,volume=-12dB[bed];[bed][sc2]sidechaincompress=threshold=0.03:ratio=4:attack=20:release=400[bedd];\
[sfxd][bedd]amix=inputs=2:normalize=0:duration=longest,asplit=2[bg][bgchk];\
[vo][bg]amix=inputs=2:normalize=0:duration=longest[m]"
TARGET="I=-16:TP=-1.5:LRA=11"
FF="ffmpeg -hide_banner -fflags +bitexact"
# pass 1: measure; also keep the processed voice and the ducked background for tools/check_audio.py
STATS=$($FF -y -nostats -i $IN -filter_complex "$GRAPH;[m]loudnorm=$TARGET:print_format=json[o]" \
  -map "[o]" -f null - -map "[vochk]" -c:a pcm_s24le -bitexact audio/stems/check_vo.wav -map "[bgchk]" -c:a pcm_s24le -bitexact audio/stems/check_bg.wav 2>&1 | sed -n '/^{/,/^}/p')
get() { echo "$STATS" | sed -n "s/.*\"$1\" *: *\"\([^\"]*\)\".*/\1/p"; }
echo "pass 1: I=$(get input_i) LUFS  TP=$(get input_tp) dBTP  LRA=$(get input_lra)"
$FF -y -loglevel error -i $IN -filter_complex \
"$GRAPH;[m]loudnorm=$TARGET:measured_I=$(get input_i):measured_TP=$(get input_tp):measured_LRA=$(get input_lra):measured_thresh=$(get input_thresh):offset=$(get target_offset):linear=true,alimiter=limit=0.84:level=false[o];[vochk]anullsink;[bgchk]anullsink" \
-map "[o]" -ar 48000 -ac 2 -c:a pcm_s24le -bitexact audio/mix.wav
ffmpeg -hide_banner -nostats -i audio/mix.wav -af ebur128=peak=true -f null - 2>&1 | grep -E "I:|LRA:|Peak:" | tail -3
