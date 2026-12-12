#!/bin/bash
# Run from the source directory on macOS.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p sounds frames tests
export PYTHONPATH="$PWD/.deps${PYTHONPATH:+:$PYTHONPATH}"
if ! python3 -c 'import numpy, scipy, PIL, soundfile' 2>/dev/null; then
  python3 -m pip install --target .deps -r requirements.txt
fi
for id in 2182 2533 2542 2857 1131 2858 2299 2300 1486 1489 1492; do
  if ! test -s "sounds/$id.wav"; then
    curl -fLSs --retry 3 "https://assets.mixkit.co/active_storage/sfx/$id/$id.wav" -o "sounds/$id.part"
    mv "sounds/$id.part" "sounds/$id.wav"
  fi
done
shasum -a 256 -c sounds.sha256
python3 sound.py
if [[ "${1:-}" != "--finish-only" ]]; then
  bash build.sh
fi
python3 finish.py
ffprobe -v error -show_entries stream=codec_name,width,height,nb_frames,r_frame_rate,sample_rate,duration out.mp4
