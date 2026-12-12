"""Probe downloaded sounds: duration, level, brightness, onsets. Run with a numpy-capable python (-I)."""
import sys, subprocess, json, os
import numpy as np
SR = 48000
def load(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()
def onsets(x, thresh_db=-18, min_gap=0.04):
    m = np.abs(x).max(axis=1)
    win = int(SR * 0.002)
    env = np.convolve(m, np.ones(win) / win, mode="same")
    pk = env.max() + 1e-9
    th = pk * 10 ** (thresh_db / 20)
    out, last = [], -1e9
    i = 0
    n = len(env)
    while i < n:
        if env[i] > th and (i - last) > min_gap * SR:
            j = min(n, i + int(0.03 * SR))
            k = i + int(np.argmax(env[i:j]))
            out.append((k / SR, 20 * np.log10(env[k] / pk + 1e-9)))
            last = k
            i = k + int(min_gap * SR)
        else:
            i += 1
    return out
def centroid(x):
    m = x.mean(axis=1)
    if len(m) < 256: return 0
    sp = np.abs(np.fft.rfft(m * np.hanning(len(m))))
    f = np.fft.rfftfreq(len(m), 1 / SR)
    return float((sp * f).sum() / (sp.sum() + 1e-9))
def band_energy(x, lo, hi):
    m = x.mean(axis=1); sp = np.abs(np.fft.rfft(m)) ** 2; f = np.fft.rfftfreq(len(m), 1 / SR)
    return float(sp[(f >= lo) & (f < hi)].sum() / (sp.sum() + 1e-12))
if __name__ == "__main__":
    raw_dir = sys.argv[1]
    meta = json.load(open(os.path.join(raw_dir, "meta.json")))
    for sid, m in meta.items():
        x = load(os.path.join(raw_dir, sid + ".mp3"))
        dur = len(x) / SR
        peak = 20 * np.log10(np.abs(x).max() + 1e-9)
        rms = 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
        on = onsets(x)
        print(f"{sid:>7} {dur:6.2f}s pk{peak:6.1f} rms{rms:6.1f} cen{centroid(x):6.0f}Hz sub<80:{band_energy(x,0,80):.2f} low<250:{band_energy(x,0,250):.2f} hi>4k:{band_energy(x,4000,24000):.2f} n_on={len(on):2d} | {m['title'][:38]}")
        if "-v" in sys.argv and len(on) <= 40:
            print("         onsets:", " ".join(f"{t:.3f}({d:.0f})" for t, d in on))
