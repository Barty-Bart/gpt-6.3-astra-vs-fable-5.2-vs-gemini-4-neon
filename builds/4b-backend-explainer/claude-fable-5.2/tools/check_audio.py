#!/usr/bin/env python3
"""Is the narration always clearly on top?  Measures voice-over-background margins on the real, post-ducking signals
(audio/stems/check_vo.wav and check_bg.wav, written by tools/mix.sh), per narration beat:

  overall     – broadband RMS of voice vs. everything else across the beat
  1-4 kHz     – the same in the band where consonants (intelligibility) live
  least clear – the single word (edge-tts word timings) with the smallest 1–4 kHz margin

Exits non-zero if any spoken word's consonant-band margin falls under MIN_DB.
"""
import json, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent
MIN_DB = 6.0
TL = json.loads((ROOT / "web/timeline.json").read_text())
vo, sr = sf.read(str(ROOT / "audio/stems/check_vo.wav")); bg, _ = sf.read(str(ROOT / "audio/stems/check_bg.wav"))
n = min(len(vo), len(bg)); vo, bg = vo[:n].mean(axis=1), bg[:n].mean(axis=1)
sos = signal.butter(4, [1000, 4000], btype="band", fs=sr, output="sos")
vo_c, bg_c = signal.sosfiltfilt(sos, vo), signal.sosfiltfilt(sos, bg)
db = lambda x: 10 * np.log10(np.mean(x ** 2) + 1e-14)
F = int(0.01 * sr)                                                          # 10 ms frames of voice level
lvl = np.array([db(vo[i:i + F]) for i in range(0, n, F)])
gate = db(vo[np.abs(vo) > 1e-4]) - 25
ok, rows = True, []
print(f"{'beat':<14}{'overall':>9}{'1-4 kHz':>9}   least clear word (1-4 kHz)")
for b in TL["beats"]:
    i0, i1 = int(b["start"] * sr), int(b["end"] * sr)
    ws = []
    for w in b["words"]:
        j0, j1 = int(w["t0"] * sr), int(max(w["t1"], w["t0"] + 0.06) * sr)
        act = np.repeat(lvl[j0 // F:j1 // F + 1] > gate, F)[: j1 - j0]      # only while the voice is actually sounding
        if act.sum() < 3 * F:                                               # (TTS word marks lead the audio a little)
            continue
        ws.append((db(vo_c[j0:j1][act]) - db(bg_c[j0:j1][act]), w["w"], w["t0"]))
    m, word, at = min(ws)
    rows += ws
    flag = "" if m >= MIN_DB else "   <-- below %.0f dB" % MIN_DB
    ok &= m >= MIN_DB
    print(f"{b['n']} {b['id']:<12}{db(vo[i0:i1]) - db(bg[i0:i1]):>+8.1f} {db(vo_c[i0:i1]) - db(bg_c[i0:i1]):>+8.1f}   {m:+5.1f} dB  \"{word}\" @ {at:.2f} s{flag}")
ms = sorted(r[0] for r in rows)
print(f"{len(ms)} words: median {ms[len(ms) // 2]:+.1f} dB, minimum {ms[0]:+.1f} dB, under 10 dB: {sum(m < 10 for m in ms)}")
sys.exit(0 if ok else 1)
