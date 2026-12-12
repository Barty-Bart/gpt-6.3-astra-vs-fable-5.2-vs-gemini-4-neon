"""Sanity-check the mix without ears: per-second voice-vs-bed margin in the
speech band (300 Hz – 4 kHz), measured on post-ducking stems.

usage: tools/audio_report.sh   (wrapper renders the stems, then calls this)
"""
import sys, wave
import numpy as np
from scipy.signal import butter, sosfilt


def load(p):
    w = wave.open(p)
    x = np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(float) / 32768
    return x.reshape(-1, w.getnchannels()).mean(axis=1)


vo, sfx, mus = [load(f"build/stem_{n}.wav") for n in ("vo", "sfx", "mus")]
sos = butter(4, [300, 4000], btype="band", fs=48000, output="sos")
db = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
vb, sb, mb = [sosfilt(sos, x) for x in (vo, sfx, mus)]
print("speech band RMS   voice %.1f   sfx %.1f   music %.1f dBFS" % (db(vb), db(sb), db(mb)))
# margin only while someone is actually talking (50 ms windows where the voice is active)
win = 2400
margins = []
for a in range(0, len(vb) - win, win):
    v = db(vb[a:a + win])
    if v > -38:
        margins.append((a / 48000, v - db(sb[a:a + win] + mb[a:a + win])))
m = np.array([x[1] for x in margins])
print("while speaking: median margin %.1f dB, 10th percentile %.1f dB, windows under 3 dB: %d of %d" % (np.median(m), np.percentile(m, 10), (m < 3).sum(), len(m)))
for t, x in margins:
    if x < 3:
        print("   %.2fs  %.1f dB" % (t, x))
