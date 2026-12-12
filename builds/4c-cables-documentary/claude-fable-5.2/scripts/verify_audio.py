#!/usr/bin/env python3
"""Optional QA: transcribe the *final mix* with a local Whisper model and compare
word timings with the cue sheet. Confirms the narration stays intelligible under
the effects and that it sits where the picture expects it.

  uv pip install --python .venv/bin/python faster-whisper
  .venv/bin/python scripts/verify_audio.py [out.mp4|audio/mix.wav]
"""
import json
import re
import sys
from pathlib import Path

from faster_whisper import WhisperModel

ROOT = Path(__file__).resolve().parent.parent
src = sys.argv[1] if len(sys.argv) > 1 else str(ROOT / "audio" / "mix.wav")
tl = json.loads((ROOT / "build" / "timeline.json").read_text())
words_ref = json.loads((ROOT / "build" / "words.json").read_text())

model = WhisperModel("base.en", device="cpu", compute_type="int8")
# decode with ffmpeg to 16 kHz mono float (works for .wav and .mp4 alike)
import subprocess, tempfile
import soundfile as sf
with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
    subprocess.check_call(["ffmpeg", "-y", "-v", "error", "-i", src, "-ar", "16000", "-ac", "1", tmp.name])
    audio, _sr = sf.read(tmp.name, dtype="float32")
segs, _ = model.transcribe(audio, word_timestamps=True, beam_size=5)
heard = [(w.word.strip(), w.start) for s in segs for w in s.words]
print("HEARD:", " ".join(w for w, _ in heard))

norm = lambda s: re.sub(r"[^a-z0-9]", "", s.lower())
ref = []
for b, v in zip(words_ref["beats"], tl["vo"]):
    for w in b["words"]:
        sg = [x for x in v["segs"] if x["ss"] <= w["t"] < x["to"]][0]
        ref.append((w["w"], sg["at"] + w["t"] - sg["ss"]))
# greedy alignment on normalised tokens
j = 0
diffs = []
missing = []
for w, t in ref:
    k = next((i for i in range(j, min(j + 6, len(heard))) if norm(heard[i][0]) == norm(w)), None)
    if k is None:
        missing.append(w)
        continue
    diffs.append(heard[k][1] - t)
    j = k + 1
print(f"matched {len(diffs)}/{len(ref)} words; not matched verbatim: {missing}")
if diffs:
    import statistics
    print(f"timing offset vs cue sheet: median {statistics.median(diffs)*1000:+.0f} ms, max |{max(abs(d) for d in diffs)*1000:.0f}| ms")
