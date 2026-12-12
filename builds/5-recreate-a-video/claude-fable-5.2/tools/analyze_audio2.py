# ANALYSIS ONLY — measures the reference audio (tempo, pitch content, band energies, events).
# Nothing here is used by audio/build_audio.py except hand-copied numbers.
import sys, os, json, numpy as np, librosa, scipy.signal as sg
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'analysis/ref_audio_analysis_only.wav')
tag = sys.argv[2] if len(sys.argv) > 2 else 'ref'
OUT = os.path.join(ROOT, 'analysis/audio'); os.makedirs(OUT, exist_ok=True)
y, sr = librosa.load(src, sr=22050, mono=True)
print('dur', len(y) / sr)
hop = 256
# --- tempo ---
oenv = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
ac = librosa.autocorrelate(oenv, max_size=int(4 * sr / hop))
lags = np.arange(len(ac)) * hop / sr
cand = []
for i in range(2, len(ac) - 2):
    if ac[i] > ac[i - 1] and ac[i] > ac[i + 1] and lags[i] > 0.15: cand.append((ac[i] / ac[0], lags[i]))
cand.sort(reverse=True)
print('autocorr peaks (strength, lag s, bpm):', [(round(a, 3), round(l, 3), round(60 / l, 1)) for a, l in cand[:14]])
for start in (56, 75, 90, 112, 120, 150):
    tempo, beats = librosa.beat.beat_track(onset_envelope=oenv, sr=sr, hop_length=hop, start_bpm=start, tightness=100)
    bt = librosa.frames_to_time(beats, sr=sr, hop_length=hop)
    d = np.diff(bt)
    print(f'start {start}: tempo {float(np.atleast_1d(tempo)[0]):.2f} n={len(bt)} ibi med {np.median(d):.4f} std {np.std(d):.4f} first {np.round(bt[:6], 3)}')
# windowed tempo
for t0 in range(0, 125, 10):
    seg = oenv[int(t0 * sr / hop):int((t0 + 12) * sr / hop)]
    a = librosa.autocorrelate(seg, max_size=int(1.5 * sr / hop)); l = np.arange(len(a)) * hop / sr
    m = (l > 0.25) & (l < 1.2); i = np.argmax(a[m]); ll = l[m][i]
    # top 3
    idx = np.argsort(a[m])[::-1][:400]; pk = []
    for j in idx:
        if all(abs(l[m][j] - p) > 0.04 for p in pk): pk.append(l[m][j])
        if len(pk) == 4: break
    print(f'{t0:3d}-{t0+12:3d}s best lag {ll:.3f}s -> {60/ll:.1f} bpm; peaks {np.round(pk,3)}')
# --- band energies per 0.1s ---
S = np.abs(librosa.stft(y, n_fft=2048, hop_length=hop)) ** 2
f = librosa.fft_frequencies(sr=sr, n_fft=2048)
bands = {'sub': (20, 70), 'bass': (70, 200), 'lowmid': (200, 500), 'mid': (500, 2000), 'high': (2000, 6000), 'air': (6000, 11000)}
step = int(0.1 * sr / hop)
be = {}
for k, (a, b) in bands.items():
    e = S[(f >= a) & (f < b)].sum(axis=0)
    be[k] = [float(10 * np.log10(e[i:i + step].mean() + 1e-9)) for i in range(0, len(e) - step, step)]
json.dump(be, open(os.path.join(OUT, f'{tag}_bands.json'), 'w'))
print('per-second band dB (sub,bass,lowmid,mid,high,air):')
for s in range(0, int(len(y) / sr)):
    print(s, ' '.join(f"{np.mean(be[k][s*10:(s+1)*10]):6.1f}" for k in bands))
