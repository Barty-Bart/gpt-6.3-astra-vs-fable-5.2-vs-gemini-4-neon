#!/usr/bin/env python3
"""Build the soundtrack stems, timed from web/timeline.json (the same cue sheet the visuals use).

  audio/stems/vo.wav   – edge-tts narration, each beat placed on the master clock
  audio/stems/sfx.wav  – Kenney CC0 samples + procedural notes / whooshes on every on-screen event
  audio/stems/bed.wav  – very quiet procedural ambient pad
The stems are then mixed, ducked and loudness-normalised by ffmpeg (tools/mix.sh).
"""
import json, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent
SR = 48000
TL = json.loads((ROOT / "web/timeline.json").read_text())
ev, DUR = TL["ev"], TL["duration"]
N = int(round(DUR * SR))
K = ROOT / "assets/sfx_src"
IF, UI, IM = K / "interface-sounds/Audio", K / "ui-audio/Audio", K / "impact-sounds/Audio"
rng = np.random.default_rng(7)
used = {}


def load(path):
    x, sr = sf.read(str(path), always_2d=True)
    x = x.mean(axis=1)
    if sr != SR:
        g = np.gcd(sr, SR)
        x = signal.resample_poly(x, SR // g, sr // g)
    idx = np.where(np.abs(x) > 1e-3)[0]
    x = x[idx[0]:] if len(idx) else x
    pk = np.max(np.abs(x)) or 1.0
    used[str(path.relative_to(K))] = used.get(str(path.relative_to(K)), 0) + 1
    return x / pk


def place(buf, x, t, db=0.0, pan=0.0, rate=1.0, fade=0.0):
    """Add mono clip x to stereo buf at time t (s). pan -1..1 (equal power). rate resamples (pitch)."""
    if rate != 1.0:
        x = signal.resample(x, max(8, int(len(x) / rate)))
    if fade:
        n = min(len(x), int(fade * SR)); x = x.copy(); x[-n:] *= np.linspace(1, 0, n)
    i = int(round(t * SR))
    if i >= N or i < 0:
        return
    x = x[: N - i] * 10 ** (db / 20)
    a = (pan + 1) * np.pi / 4
    buf[i:i + len(x), 0] += x * np.cos(a)
    buf[i:i + len(x), 1] += x * np.sin(a)


# ---------------------------------------------------------------- procedural voices
def note(freq, dur=0.9, bright=0.35, decay=5.0):
    """Soft mallet / marimba-ish tone."""
    t = np.arange(int(dur * SR)) / SR
    env = np.exp(-decay * t) * np.minimum(1, t / 0.004)
    x = np.sin(2 * np.pi * freq * t) + bright * np.exp(-9 * t) * np.sin(2 * np.pi * freq * 4 * t) + 0.12 * np.sin(2 * np.pi * freq * 2 * t)
    return x * env / 1.4


def whoosh(dur, f0, f1, f2, q=1.4):
    """Band-passed noise sweep f0→f1→f2 with a smooth swell (state-variable filter)."""
    n = int(dur * SR)
    noise = rng.standard_normal(n)
    u = np.linspace(0, 1, n)
    fc = np.where(u < 0.55, f0 + (f1 - f0) * (u / 0.55) ** 1.5, f1 + (f2 - f1) * ((u - 0.55) / 0.45))
    f = 2 * np.sin(np.pi * fc / SR)
    lo = bp = 0.0
    out = np.empty(n)
    for i in range(n):
        hi = noise[i] - lo - bp / q
        bp += f[i] * hi
        lo += f[i] * bp
        out[i] = bp
    env = np.sin(np.pi * u ** 0.8) ** 2.2
    out *= env
    return out / (np.max(np.abs(out)) or 1)


def thump(dur=0.5, f0=95, f1=42):
    t = np.arange(int(dur * SR)) / SR
    f = f1 + (f0 - f1) * np.exp(-18 * t)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-9 * t)


def pan_x(x):  # stage position → stereo pan (camera follows the action, so keep it gentle)
    return float(np.clip(x, -0.5, 0.5))


# ================================================================ VO stem
vo = np.zeros((N, 2))
for b in TL["beats"]:
    x, sr = sf.read(str(ROOT / f"audio/vo/beat_{b['n']}.wav"))
    assert sr == SR
    i = int(round(b["start"] * SR))
    vo[i:i + len(x), 0] += x
    vo[i:i + len(x), 1] += x

# ================================================================ SFX stem
sfx = np.zeros((N, 2))
S = lambda name: load(IF / f"{name}.ogg")
# D major pentatonic ladder: one step up per station the request reaches
D, E, Fs, A, B = 293.66, 329.63, 369.99, 440.0, 493.88
ladder = [D, E, Fs, A, B, D * 2, E * 2, Fs * 2]

# 1 · the click
place(sfx, load(UI / "mouseclick1.ogg"), ev["click"] - 0.02, -5)
place(sfx, load(UI / "mouserelease1.ogg"), ev["click"] + 0.10, -9)
place(sfx, S("click_002"), ev["click"], -12)
place(sfx, S("pluck_001"), ev["launch"], -11, 0.1)
place(sfx, note(D / 2, 1.2, 0.2, 3.5), ev["launch"], -15)
# title → model reveal
place(sfx, whoosh(1.5, 180, 900, 300), ev["title2"] - 0.25, -21, -0.2)
place(sfx, whoosh(1.1, 300, 1500, 500), ev["dns_arrive"] - 1.15, -22, 0.2)       # packet accelerates to DNS

# 2 · DNS: arrival, sign spinning down, resolve
place(sfx, S("select_001"), ev["dns_arrive"], -13)
place(sfx, note(ladder[0], 0.8), ev["dns_arrive"], -15)
spin = np.linspace(0, 1, 9) ** 0.6
for k, u in enumerate(spin[:-1]):
    place(sfx, S("tick_002"), ev["dns_arrive"] + 0.1 + u * (ev["dns_resolve"] - ev["dns_arrive"] - 0.15), -20 + k * 0.4, 0.1, rate=1.0 + 0.03 * k)
place(sfx, S("select_006"), ev["dns_resolve"], -11, 0.05)
place(sfx, note(ladder[1], 0.9), ev["dns_resolve"], -14)
# 3 · CDN: arrival + three static files popping off the edge
place(sfx, whoosh(0.6, 400, 1600, 700), ev["dns_leave"], -25, 0.1)
place(sfx, S("select_002"), ev["cdn_arrive"], -13)
place(sfx, note(ladder[2], 0.9), ev["cdn_arrive"], -14)
for k in range(3):
    place(sfx, S("drop_002"), ev["cdn_files"] + k * 0.26, -15, -0.15 - 0.1 * k, rate=1.0 + 0.08 * k)
    place(sfx, note(ladder[4] * [1, 1.125, 1.25][k], 0.5, 0.2, 9), ev["cdn_files"] + k * 0.26, -21, -0.2)
place(sfx, whoosh(1.2, 500, 1400, 400), ev["cdn_files"] + 0.1, -26, -0.3)
# 4 · load balancer: arrive, reject the down server, swing to the healthy one
place(sfx, whoosh(0.7, 400, 1600, 700), ev["cdn_leave"], -25, 0.1)
place(sfx, S("select_003"), ev["lb_arrive"], -16)
place(sfx, note(ladder[3], 0.9), ev["lb_arrive"], -14)
place(sfx, S("error_004"), ev["lb_arrive"] + 0.14, -19, 0.15)
place(sfx, S("switch_002"), ev["lb_swing"], -12, 0.1)
place(sfx, S("toggle_002"), ev["lb_pick"], -16, 0.1)
place(sfx, note(ladder[3] * 1.5, 0.7, 0.25, 7), ev["lb_pick"], -17)
# 5 · API server: enter, crunch
place(sfx, whoosh(0.8, 400, 1700, 700), ev["lb_leave"], -25, 0.1)
place(sfx, load(IM / "impactSoft_medium_001.ogg"), ev["api_arrive"], -13)
place(sfx, note(ladder[4], 0.9), ev["api_arrive"], -14)
for k in range(9):
    place(sfx, S("tick_001"), ev["api_arrive"] + 0.22 + k * 0.17 + 0.03 * np.sin(k * 2.3), -21, 0.1 * np.sin(k), rate=[1.0, 1.12, 0.94, 1.2, 1.06][k % 5])
# 6 · cache: lookup, HIT
place(sfx, whoosh(0.7, 500, 1800, 800), ev["q1_leave"], -26, 0.1)
place(sfx, S("select_004"), ev["q1_arrive"], -14)
for k in range(5):
    place(sfx, S("tick_004"), ev["q1_arrive"] + 0.08 + k * 0.075, -22, rate=1.0 + 0.05 * k)
place(sfx, S("confirmation_001"), ev["hit"], -10)
place(sfx, note(ladder[5], 1.0), ev["hit"], -14)
place(sfx, note(ladder[5] * 1.25, 1.0), ev["hit"] + 0.07, -16)
place(sfx, whoosh(0.5, 700, 2200, 900), ev["q1_return"], -26)
# 7 · cache MISS → database
place(sfx, whoosh(0.7, 500, 1800, 800), ev["q2_leave"], -26, 0.1)
place(sfx, S("error_006"), ev["miss"], -12)
place(sfx, note(ladder[1] / 2, 0.7, 0.15, 6), ev["miss"], -13)
place(sfx, note(ladder[1] / 2 * 0.94, 0.7, 0.15, 6), ev["miss"] + 0.13, -14)
place(sfx, whoosh(0.65, 400, 1600, 600), ev["db_leave"], -25, 0.1)
place(sfx, load(IM / "impactSoft_heavy_002.ogg"), ev["db_arrive"], -11)
place(sfx, thump(), ev["db_arrive"], -11)
for k in range(7):                                   # platters turning
    place(sfx, S("tick_002"), ev["db_arrive"] + 0.12 + k * 0.115, -21, rate=0.8 + 0.02 * k)
place(sfx, S("confirmation_003"), ev["db_found"], -15)
place(sfx, note(ladder[6], 1.0), ev["db_found"], -14)
place(sfx, whoosh(0.7, 600, 2000, 800), ev["db_return"], -26, -0.1)
place(sfx, S("drop_004"), ev["cache_fill"], -12, -0.1)
place(sfx, note(ladder[5], 0.6, 0.2, 8), ev["cache_fill"], -18)
# 8 · queue + worker
place(sfx, S("maximize_003"), ev["job_emit"], -15, 0.0)
place(sfx, load(IM / "impactPlank_medium_001.ogg"), ev["job_belt"], -13, 0.1)
place(sfx, note(ladder[7], 0.9), ev["job_belt"], -15)
for w in (ev["work1"], ev["work2"]):
    place(sfx, S("switch_005"), w, -14, 0.25)
    for k in range(6):
        place(sfx, S("tick_001"), w + 0.3 + k * 0.14, -21, 0.3, rate=0.7)
    place(sfx, S("toggle_001"), w + 1.1, -17, 0.3)
# 9 · response races back: big whoosh, descending run, arrival + confirmation chord
place(sfx, S("minimize_004"), ev["resp_leave"], -15)
place(sfx, whoosh(ev["resp_arrive"] - ev["resp_leave"] + 0.15, 220, 2200, 320, q=1.1), ev["resp_leave"] - 0.1, -17, 0.0)
run = [ladder[7], ladder[6], ladder[5], ladder[4], ladder[3], ladder[2], ladder[1], ladder[0]]
for k, f in enumerate(run):
    u = (k + 1) / (len(run) + 1)
    place(sfx, note(f, 0.5, 0.25, 9), ev["resp_leave"] + 0.2 + u * (ev["resp_arrive"] - ev["resp_leave"] - 0.2), -19, 0.4 - 0.8 * u)
place(sfx, thump(0.45, 110, 50), ev["resp_arrive"] - 0.04, -13, fade=0.2)
place(sfx, S("confirmation_002"), ev["screen_update"], -11)
for k, f in enumerate([D, Fs, A, D * 2, Fs * 2]):   # D major bloom on "updates"
    place(sfx, note(f, 2.2, 0.3, 2.2), ev["screen_update"] + 0.045 * k, -15 - k * 0.6, -0.3 + 0.15 * k)
# 10 · closing pull-back
place(sfx, whoosh(2.0, 150, 700, 250, q=1.0), ev["outro"] - 0.6, -22)
place(sfx, note(D / 2, 2.4, 0.15, 1.6), ev["outro"], -14)
place(sfx, note(A, 2.0, 0.25, 2.2), ev["outro"], -19)
place(sfx, note(D, 2.6, 0.2, 1.5), ev["outro2"], -15)
place(sfx, note(Fs * 2, 2.4, 0.3, 1.8), ev["outro2"] + 0.05, -19)
place(sfx, S("select_005"), ev["outro2"] + 0.42, -17)

# ================================================================ ambient bed
t = np.arange(N) / SR
bed = np.zeros((N, 2))
for k, (f, a) in enumerate([(D / 4, 0.18), (D / 2, 0.7), (A / 2, 0.6), (Fs, 0.35), (E * 2, 0.16), (A * 2, 0.10)]):
    lfo = 0.72 + 0.28 * np.sin(2 * np.pi * (0.07 + 0.023 * k) * t + k * 1.3)
    for ch, det in enumerate((-0.35, 0.35)):
        bed[:, ch] += a * lfo * (np.sin(2 * np.pi * (f + det) * t + k) + 0.25 * np.sin(2 * np.pi * (2 * f + det * 2) * t))
air = signal.lfilter(*signal.butter(2, [300, 1800], btype="band", fs=SR), rng.standard_normal((N, 2)), axis=0)
bed += 0.5 * air
bed /= np.max(np.abs(bed))
swell = 0.75 + 0.25 * np.clip((t - ev["outro"] + 0.5) / 1.5, 0, 1)        # lifts slightly under the takeaway
fade = np.minimum(np.clip(t / 1.2, 0, 1), np.clip((DUR - t) / 1.1, 0, 1)) ** 1.5
bed *= (swell * fade)[:, None]

# ---------------------------------------------------------------- stems out
sfx *= np.clip((DUR - t) / 0.35, 0, 1)[:, None]
pk = np.max(np.abs(sfx))
if pk > 0.89:
    sfx *= 0.89 / pk
out = ROOT / "audio/stems"
out.mkdir(parents=True, exist_ok=True)
sf.write(out / "vo.wav", vo, SR, subtype="PCM_24")
sf.write(out / "sfx.wav", sfx, SR, subtype="PCM_24")
sf.write(out / "bed.wav", bed * 0.25, SR, subtype="PCM_24")
# one 6-channel file (vo L/R, sfx L/R, bed L/R): a single ffmpeg input keeps the sidechain mix bit-reproducible
sf.write(out / "all.wav", np.concatenate([vo, sfx, bed * 0.25], axis=1), SR, subtype="PCM_24")
(out / "sfx_used.json").write_text(json.dumps(sorted(used), indent=1))
rms = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
print(f"stems written ({DUR:.2f}s)  vo rms {rms(vo):.1f} dB  sfx rms {rms(sfx):.1f} dB (peak {20*np.log10(np.max(np.abs(sfx))):.1f})  bed rms {rms(bed*0.25):.1f} dB")
print("samples used:", ", ".join(sorted(used)))
