"""Decode the audio track of the final MP4 and measure where each mechanical transient actually lands vs the timeline."""
import sys, subprocess, os
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import timeline as TL
SR = 48000
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", sys.argv[1], "-vn", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
x = np.frombuffer(raw, dtype=np.float32).astype(np.float64)
# high-pass (clicks live above 2 kHz) so hits and bed do not mask the transients
X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X[f < 2500] = 0; h = np.abs(np.fft.irfft(X, len(x)))
events = [(tb, f"key{k}") for tb, k in TL.KEYS] + [(tk, "tick") for tk, _ in TL.TICKS] + [(TL.PLUG, "plug")]
errs = []
for te, label in sorted(events):
    a, b = int((te - 0.025) * SR), int((te + 0.03) * SR)
    seg = h[a:b]
    i = int(np.argmax(seg > 0.5 * seg.max()))
    errs.append(((a + i) / SR - te) * 1000)
errs = np.array(errs)
print(f"audio duration {len(x)/SR:.3f}s; {len(errs)} events; onset error vs timeline: mean {errs.mean():+.2f} ms, worst {np.abs(errs).max():.2f} ms (1 frame = 33.3 ms)")
for (te, label), e in zip(sorted(events), errs):
    if abs(e) > 3: print(f"  outlier: {label} at {te:.2f}s  {e:+.2f} ms")
