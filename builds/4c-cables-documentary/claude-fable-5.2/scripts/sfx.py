#!/usr/bin/env python3
"""Procedural sound design (no samples, nothing downloaded).

Every sound is synthesised with numpy/scipy from seeded noise and sine
partials, and placed on the timeline using the same build/timeline.json cue
sheet the renderer uses, so picture and sound stay locked together.

Outputs (48 kHz stereo):
  audio/sfx.wav  - spot effects (paper, whooshes, clicks, pings, snap ...)
  audio/bed.wav  - ambiences + a quiet tonal drone
"""
import json
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

ROOT = Path(__file__).resolve().parent.parent
TL = json.loads((ROOT / "build" / "timeline.json").read_text())
SR = 48000
DUR = TL["duration"] + 0.25
N = int(SR * DUR)
C = TL["cues"]
S = {s["id"]: s for s in TL["scenes"]}
TR = [t["at"] for t in TL["transitions"]]
rng = np.random.default_rng(20261212)

sfx = np.zeros((N, 2))
bed = np.zeros((N, 2))


# ---------------------------------------------------------------- helpers ----
def t_axis(d):
    return np.arange(int(SR * d)) / SR


def env_ad(d, a=0.005, curve=4.0):
    """fast attack, exponential decay"""
    t = t_axis(d)
    e = np.exp(-curve * t / d)
    e *= np.minimum(1, t / max(a, 1e-4))
    return e


def fade(x, a=0.01, r=0.05):
    n = len(x)
    e = np.ones(n)
    na, nr = int(a * SR), int(r * SR)
    if na:
        e[:na] = np.linspace(0, 1, na) ** 2
    if nr:
        e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return x * e


def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], btype="band", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype="low", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype="high", fs=SR, output="sos"), x)


def noise(d):
    return rng.standard_normal(int(SR * d))


def brown(d):
    x = np.cumsum(noise(d))
    x = hp(x, 20)
    return x / (np.max(np.abs(x)) + 1e-9)


def svf_sweep(x, f0, f1, q=2.0, shape=1.0, mode="bp"):
    """state-variable filter with a moving cutoff (for whooshes)"""
    n = len(x)
    u = np.linspace(0, 1, n) ** shape
    fc = f0 * (f1 / f0) ** u
    f = 2 * np.sin(np.pi * np.minimum(fc, SR / 6.5) / SR)
    low = band = 0.0
    out = np.empty(n)
    damp = 1.0 / q
    for i in range(n):
        low += f[i] * band
        high = x[i] - low - damp * band
        band += f[i] * high
        out[i] = band if mode == "bp" else low
    return out


def reverb_ir(d=1.6, bright=5000, seed=1):
    r = np.random.default_rng(seed)
    t = t_axis(d)
    ir = np.stack([r.standard_normal(len(t)), r.standard_normal(len(t))], 1)
    ir *= np.exp(-5.5 * t / d)[:, None]
    ir[:, 0] = lp(ir[:, 0], bright)
    ir[:, 1] = lp(ir[:, 1], bright)
    return ir / np.sqrt(np.sum(ir ** 2, axis=0)).max()


IR_HALL = reverb_ir(2.2, 4200, 3)
IR_ROOM = reverb_ir(0.7, 6500, 5)


def pan(x, p=0.0):
    """mono -> stereo, p in [-1, 1]"""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1)


def place(buf, x, t, gain=1.0, p=0.0, wet=0.0, ir=None):
    """mix x (mono or stereo) into buf at time t, with optional reverb send"""
    if x.ndim == 1:
        x = pan(x, p)
    if wet > 0:
        ir = IR_ROOM if ir is None else ir
        w = np.stack([signal.fftconvolve(x[:, 0], ir[:, 0]), signal.fftconvolve(x[:, 1], ir[:, 1])], 1)
        y = np.zeros((len(w), 2))
        y[: len(x)] = x
        x = y + w * wet
    i = int(round(t * SR))
    if i < 0:
        x = x[-i:]
        i = 0
    n = min(len(x), len(buf) - i)
    if n > 0:
        buf[i : i + n] += x[:n] * gain


def db(v):
    return 10 ** (v / 20)


# ------------------------------------------------------------- instruments ----
def paper_rustle(d=0.45, seed_gain=1.0):
    """crinkly paper: sparse crackles through a band-pass with a soft body"""
    n = int(SR * d)
    x = noise(d) * (rng.random(n) < 0.06) * 3.0
    x = bp(x, 1800, 9000) + 0.35 * bp(noise(d), 700, 3500)
    t = np.linspace(0, 1, n)
    e = np.sin(np.pi * t) ** 1.5 * (0.6 + 0.4 * np.sin(2 * np.pi * (3 + 4 * rng.random()) * t + rng.random() * 6) ** 2)
    return fade(x * e, 0.01, 0.08) * seed_gain


def paper_slide(d=0.6):
    """a sheet sliding over another: airy swish with fine grain"""
    x = svf_sweep(noise(d), 900, 5200, q=1.2, shape=0.7)
    x += 0.5 * bp(noise(d) * (rng.random(int(SR * d)) < 0.12) * 2.5, 2500, 10000)
    t = np.linspace(0, 1, len(x))
    return fade(x * np.sin(np.pi * t) ** 1.2, 0.02, 0.1)


def slap(d=0.12):
    x = bp(noise(d), 500, 5200) * env_ad(d, 0.001, 9)
    t = t_axis(d)
    x += 0.8 * np.sin(2 * np.pi * 150 * t) * np.exp(-40 * t)
    return x


def scratch(d=0.22):
    x = bp(noise(d), 2200, 7500)
    t = np.linspace(0, 1, len(x))
    return fade(x * (0.5 + 0.5 * np.sin(2 * np.pi * 38 * t) ** 2) * np.sin(np.pi * t) ** 0.7, 0.01, 0.04)


def whoosh(d, f0, f1, q=1.6, shape=1.0, bell=1.4):
    x = svf_sweep(noise(d), f0, f1, q=q, shape=shape)
    t = np.linspace(0, 1, len(x))
    return fade(x * np.sin(np.pi * t) ** bell, 0.03, 0.12)


def thud(f=62, d=0.5, drop=0.6):
    t = t_axis(d)
    ph = 2 * np.pi * np.cumsum(f * (1 + drop * np.exp(-30 * t))) / SR
    return np.sin(ph) * np.exp(-7 * t / d * 1.2) * np.minimum(1, t / 0.004)


def click(f=2600, d=0.03):
    t = t_axis(d)
    x = np.sin(2 * np.pi * f * t) * np.exp(-200 * t) + 0.5 * bp(noise(d), 1500, 8000) * np.exp(-320 * t)
    return x


def mech_click():
    """two-part mechanical switch click"""
    x = np.zeros(int(SR * 0.09))
    a = click(3100, 0.03)
    b = click(1900, 0.04) * 0.8
    x[: len(a)] += a
    o = int(0.028 * SR)
    x[o : o + len(b)] += b
    return x


def ping(f=880, d=1.4, partials=((1, 1.0), (2.01, 0.25), (3.02, 0.08)), decay=4.5):
    t = t_axis(d)
    x = sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-decay * m ** 0.6 * t) for m, a in partials)
    return x * np.minimum(1, t / 0.003)


def metal_ting(f=1250, d=0.9):
    return ping(f, d, partials=((1, 1.0), (2.76, 0.5), (5.4, 0.3), (8.93, 0.14)), decay=6.5)


def glass_ping(f=2350, d=1.6):
    return ping(f, d, partials=((1, 1.0), (2.0, 0.3), (3.01, 0.16), (4.2, 0.07)), decay=3.2)


def bubbles(d=0.9, n=26, f_lo=350, f_hi=1500):
    x = np.zeros(int(SR * d))
    for _ in range(n):
        bd = 0.03 + 0.06 * rng.random()
        t = t_axis(bd)
        f = f_lo + (f_hi - f_lo) * rng.random() ** 1.5
        b = np.sin(2 * np.pi * np.cumsum(f * (1 + 1.4 * t / bd)) / SR) * np.sin(np.pi * t / bd) ** 2
        i = int(rng.random() * (len(x) - len(b)))
        x[i : i + len(b)] += b * (0.3 + 0.7 * rng.random())
    return x


def splash(d=0.9):
    x = svf_sweep(noise(d), 4200, 500, q=0.9, shape=0.6, mode="lp")
    t = t_axis(d)
    x = x * np.exp(-3.8 * t / d) * np.minimum(1, t / 0.012)
    return x + 0.5 * bubbles(d, 30)


def chain_rattle(d):
    n = int(SR * d)
    t = np.arange(n) / SR
    x = np.zeros(n)
    k = 0.0
    while k < d - 0.05:
        c = metal_ting(900 + 1500 * rng.random(), 0.08) * (0.4 + 0.6 * rng.random())
        i = int(k * SR)
        m = min(len(c), n - i)
        x[i : i + m] += c[:m]
        k += 0.035 + 0.06 * rng.random()
    x = bp(x, 700, 6000)
    scrape = bp(brown(d), 70, 420) * (0.6 + 0.4 * np.sin(2 * np.pi * 5.3 * t) ** 2) * 1.8
    return x * 0.55 + scrape


def snap_crack():
    d = 0.7
    t = t_axis(d)
    x = bp(noise(d), 900, 9000) * np.exp(-55 * t) * 1.6
    x += np.sin(2 * np.pi * np.cumsum(190 * np.exp(-9 * t) + 45) / SR) * np.exp(-9 * t) * 1.2
    # the light dying: a short falling tone
    zap = np.sin(2 * np.pi * np.cumsum(1500 * np.exp(-7 * t) + 70) / SR) * np.exp(-6.5 * t) * 0.35
    zap *= 0.6 + 0.4 * signal.square(2 * np.pi * 47 * t)
    return x + lp(zap, 3500)


def shimmer(d, base=1760, seed=0):
    """airy, glassy light texture"""
    r = np.random.default_rng(seed)
    t = t_axis(d)
    x = np.zeros(len(t))
    for m in (1, 1.5, 2, 2.5, 3, 4):
        f = base * m * (1 + 0.003 * r.standard_normal())
        x += np.sin(2 * np.pi * f * t + r.random() * 6) * (0.5 + 0.5 * np.sin(2 * np.pi * (2.5 + 5 * r.random()) * t + r.random() * 6)) / m
    return x / 3


def pulse_blips(d, rate=11, f=1900):
    n = int(SR * d)
    x = np.zeros(n)
    k = 0.0
    i = 0
    while k < d - 0.06:
        b = ping(f * (1 + 0.5 * ((i * 7) % 5) / 5), 0.07, partials=((1, 1.0),), decay=40) * 0.6
        j = int(k * SR)
        x[j : j + len(b)] += b[: n - j]
        k += 1.0 / rate * (0.75 + 0.5 * rng.random())
        i += 1
    return x


def pad(d, freqs, cutoff=900, seed=0):
    r = np.random.default_rng(seed)
    t = t_axis(d)
    out = np.zeros((len(t), 2))
    for f in freqs:
        for ch in (0, 1):
            det = 1 + 0.0025 * r.standard_normal()
            lfo = 0.75 + 0.25 * np.sin(2 * np.pi * (0.07 + 0.1 * r.random()) * t + r.random() * 6)
            x = np.sin(2 * np.pi * f * det * t + r.random() * 6) + 0.3 * np.sin(2 * np.pi * 2 * f * det * t + r.random() * 6)
            out[:, ch] += x * lfo / len(freqs)
    out[:, 0] = lp(out[:, 0], cutoff)
    out[:, 1] = lp(out[:, 1], cutoff)
    return out


def ramp(t0, t1, t2, t3, n=N):
    """trapezoid envelope over the whole timeline"""
    t = np.arange(n) / SR
    e = np.clip((t - t0) / max(t1 - t0, 1e-3), 0, 1) * np.clip((t3 - t) / max(t3 - t2, 1e-3), 0, 1)
    return e ** 1.5


# ------------------------------------------------------------------- beds ----
tt = np.arange(N) / SR
# tonal drone (D), slightly brighter for the map and the ending
D = 73.42
drone = pad(DUR, [D, D * 1.5, D * 2], cutoff=520, seed=11)
bed += drone * db(-19) * (0.75 + 0.25 * ramp(0, 1.0, DUR - 1.2, DUR - 0.05))[:, None] * ramp(0, 1.2, DUR - 1.0, DUR - 0.02)[:, None]
air = pad(DUR, [D * 4, D * 6, D * 8 * 0.9983], cutoff=2600, seed=12)
bright = ramp(S["scale"]["start"] - 0.2, S["scale"]["start"] + 1.5, S["scale"]["end"] - 0.6, S["scale"]["end"] + 0.3) * 0.7 + ramp(S["takeaway"]["start"], C["its"], DUR - 0.9, DUR - 0.05)
bed += air * db(-27) * bright[:, None]

# open-air tone for the sky shots
wind = np.stack([lp(hp(noise(DUR), 250), 1400), lp(hp(noise(DUR), 250), 1400)], 1)
wind *= (0.7 + 0.3 * np.sin(2 * np.pi * 0.23 * tt + 1))[:, None]
t_under1 = C["dive"] + 0.62
t_surf4 = C["snap"] + 0.06 + 0.95 + 1.02
sky_env = ramp(-0.5, 0.2, t_under1 - 0.15, t_under1 + 0.1) + ramp(t_surf4 - 0.1, t_surf4 + 0.3, DUR - 0.8, DUR - 0.05) * 0.8
bed += wind * db(-33) * sky_env[:, None]

# underwater rumble for the seabed shots
uw = np.stack([lp(brown(DUR), 240), lp(brown(DUR), 240)], 1)
uw *= (0.75 + 0.25 * np.sin(2 * np.pi * 0.31 * tt))[:, None]
uw_env = ramp(t_under1 - 0.1, t_under1 + 0.5, TR[0] - 0.25, TR[0] + 0.2) + ramp(TR[2] - 0.2, TR[2] + 0.3, t_surf4 - 0.25, t_surf4 + 0.15)
bed += uw * db(-17) * uw_env[:, None]

# gentle surf for the ship shot
surf = np.stack([bp(noise(DUR), 400, 3000), bp(noise(DUR), 400, 3000)], 1)
surf *= (0.35 + 0.65 * np.sin(2 * np.pi * 0.42 * tt + 2) ** 2)[:, None]
bed += surf * db(-30) * ramp(t_surf4 - 0.05, t_surf4 + 0.4, TR[3] - 0.1, TR[3] + 0.4)[:, None]

# ------------------------------------------------------------------ beat 1 ----
place(sfx, paper_rustle(0.5), 0.02, db(-17), -0.2, wet=0.15)
for i, t0 in enumerate((0.42, 0.66, 0.9)):
    place(sfx, ping(2093, 0.25, partials=((1, 1.0),), decay=14), t0, db(-27), 0.35, wet=0.3)
place(sfx, slap(), C["strike"], db(-10), 0.3, wet=0.12)
place(sfx, slap() * 0.9, C["strike"] + 0.12, db(-11), 0.4, wet=0.12)
place(sfx, scratch(0.22), C["strike"] + 0.0, db(-17), -0.5)
place(sfx, whoosh(1.5, 2600, 220, q=1.3, shape=0.8), C["dive"] + 0.05, db(-13), 0.0, wet=0.2)
place(sfx, splash(1.0), t_under1 - 0.08, db(-13), 0.0, wet=0.25)
place(sfx, lp(bubbles(1.4, 40, 250, 1100), 2400), t_under1 + 0.15, db(-21), -0.2, wet=0.4, ir=IR_HALL)
place(sfx, thud(58, 0.7), C["ninetyNine"] + 0.22, db(-12), 0, wet=0.2)
place(sfx, lp(ping(740, 2.0), 3000), C["dive"] + 1.7, db(-20), 0.25, wet=0.9, ir=IR_HALL)   # sonar, cable in view
place(sfx, lp(ping(740, 2.0), 3000), C["undersea"] + 0.1, db(-22), -0.3, wet=0.9, ir=IR_HALL)

# ---------------------------------------------------------- transition 1>2 ----
place(sfx, pan(paper_slide(0.62), 0.0) * np.stack([np.linspace(0.3, 1, int(SR * 0.62)), np.linspace(1, 0.3, int(SR * 0.62))], 1), TR[0] - 0.3, db(-12))

# ------------------------------------------------------------------ beat 2 ----
s2 = S["scale"]["start"]
cnt = np.zeros(int(SR * 1.0))
for k in range(17):  # counter ticking up to 1.4
    u = k / 16
    j = int((1 - (1 - u) ** 2) * 0.95 * SR)
    c = click(2400 + 40 * k, 0.02) * 0.7
    cnt[j : j + len(c)] += c[: len(cnt) - j]
place(sfx, cnt, C["km"] + 0.02, db(-23), -0.4)
trace = shimmer(1.5, 1318, 2) * np.linspace(0.25, 1, int(SR * 1.5)) ** 1.5
place(sfx, fade(trace, 0.1, 0.25), s2 + 0.3, db(-27), 0.0, wet=0.5, ir=IR_HALL)
place(sfx, whoosh(1.5, 500, 2600, q=2.2, shape=1.3, bell=0.9), s2 + 0.3, db(-27), 0.0)
place(sfx, glass_ping(1568, 1.2), s2 + 0.3 + 1.45, db(-21), 0.4, wet=0.6, ir=IR_HALL)           # MAREA lands in Bilbao
place(sfx, mech_click(), s2 + 0.3, db(-22), -0.5)
r2 = np.random.default_rng(4)
for k in range(15):  # landing stations lighting up around the world
    tk = s2 + 1.85 + k * 0.15 + 0.05 * r2.random()
    place(sfx, glass_ping(1175 * [1, 1.125, 1.25, 1.5, 1.667][k % 5], 0.7), tk, db(-30), -0.8 + 1.6 * r2.random(), wet=0.5, ir=IR_HALL)
place(sfx, whoosh(1.8, 300, 1400, q=1.1, shape=1.0, bell=1.2), s2 + 2.3, db(-22), 0.0, wet=0.2)   # pull-out
place(sfx, thud(70, 0.6), C["thirtyFive"] + 0.05, db(-15), 0, wet=0.2)
place(sfx, glass_ping(1175, 1.6) + glass_ping(1760, 1.6) * 0.6, C["thirtyFive"] + 0.05, db(-25), 0.0, wet=0.7, ir=IR_HALL)

# ---------------------------------------------------------- transition 2>3 ----
place(sfx, whoosh(0.7, 350, 4200, q=1.4, shape=1.8, bell=0.8), TR[1] - 0.42, db(-13), 0.0, wet=0.15)
place(sfx, thud(52, 0.5, drop=1.2), TR[1] + 0.02, db(-13), 0)

# ------------------------------------------------------------------ beat 3 ----
s3 = S["cable"]["start"]
place(sfx, mech_click(), s3 + 0.5, db(-21), -0.3)
place(sfx, mech_click(), s3 + 0.68, db(-21), 0.1)
place(sfx, scratch(0.32), C["hose"] - 0.08, db(-19), 0.35)                                       # caption underline moment
place(sfx, paper_rustle(0.35), C["hose"] + 0.3, db(-24), 0.3, wet=0.2)
place(sfx, whoosh(3.2, 300, 1300, q=1.0, shape=1.0, bell=1.0), s3 + 1.9, db(-27), 0.0, wet=0.2)   # camera glides along the cable
place(sfx, mech_click(), C["steel"] - 0.05, db(-18), -0.2)
place(sfx, metal_ting(1180, 1.0), C["steel"] - 0.02, db(-21), -0.2, wet=0.45)
place(sfx, mech_click(), C["copper"] - 0.05, db(-18), 0.0)
place(sfx, metal_ting(660, 1.1), C["copper"] - 0.02, db(-20), 0.0, wet=0.45)
place(sfx, mech_click(), C["glass"] - 0.02, db(-18), 0.25)
place(sfx, glass_ping(2637, 1.8), C["glass"] + 0.0, db(-22), 0.3, wet=0.7, ir=IR_HALL)
dsh = S["cable"]["end"] - C["pulsing"] + 0.5
sh = shimmer(dsh, 2093, 5) * np.minimum(1, t_axis(dsh) / (dsh * 0.75)) ** 2   # swells fully only once the sentence is over
place(sfx, fade(sh, 0.05, 0.4), C["pulsing"] - 0.3, db(-27), 0.0, wet=0.6, ir=IR_HALL)
place(sfx, fade(pulse_blips(dsh, 13, 2400), 0.2, 0.3), C["pulsing"] - 0.3, db(-31), 0.2, wet=0.5, ir=IR_HALL)

# ---------------------------------------------------------- transition 3>4 ----
place(sfx, paper_slide(0.5), TR[2] - 0.13, db(-12), 0.0)   # starts after the last word ("light") has landed
place(sfx, lp(splash(0.8), 1800), TR[2] + 0.02, db(-19), 0, wet=0.3)

# ------------------------------------------------------------------ beat 4 ----
s4 = S["danger"]["start"]
t_snap = C["snap"] + 0.06
place(sfx, lp(ping(740, 2.0), 3000), C["fragile"] - 0.15, db(-21), 0.3, wet=0.9, ir=IR_HALL)
d_drag = t_snap - (s4 + 0.9)
drag = chain_rattle(d_drag) * np.linspace(0.25, 1.0, int(SR * d_drag)) ** 1.2
place(sfx, lp(fade(drag, 0.2, 0.02), 4200), s4 + 0.9, db(-20), -0.25, wet=0.3)
place(sfx, snap_crack(), t_snap, db(-7), 0.0, wet=0.25)
place(sfx, thud(48, 0.9, drop=1.5), t_snap, db(-9), 0)
place(sfx, thud(62, 0.45), C["twoHundred"] + 0.02, db(-17), 0, wet=0.1)
place(sfx, lp(metal_ting(820, 0.7), 3800), t_snap + 0.95, db(-23), 0.1, wet=0.4)                 # grapnel bites
place(sfx, whoosh(1.5, 240, 1900, q=1.3, shape=1.4, bell=1.0), t_snap + 0.9, db(-19), 0.0, wet=0.2)
place(sfx, lp(bubbles(1.3, 45, 300, 1300), 2600), t_snap + 0.95, db(-23), 0.2, wet=0.3)
place(sfx, splash(0.9), t_surf4 - 0.1, db(-17), 0.0, wet=0.2)
dw = TR[3] - t_surf4 + 0.1
tw = t_axis(dw)
winch = lp(signal.sawtooth(2 * np.pi * 58 * tw) * (0.6 + 0.4 * np.sin(2 * np.pi * 9 * tw)), 380)
ratchet = np.zeros(len(tw))
for k in range(int(dw * 11)):
    c = click(1500, 0.02) * 0.6
    j = int(k / 11 * SR)
    ratchet[j : j + len(c)] += c[: len(ratchet) - j]
place(sfx, fade(winch, 0.25, 0.3), t_surf4 - 0.05, db(-28), -0.3)
place(sfx, fade(ratchet, 0.25, 0.3), t_surf4 - 0.05, db(-37), -0.3, wet=0.2)
place(sfx, mech_click(), C["splice"] - 0.02, db(-17), 0.2)                                       # the splice clamps shut
place(sfx, metal_ting(990, 0.9), C["splice"] + 0.0, db(-20), 0.2, wet=0.45)

# ---------------------------------------------------------- transition 4>5 ----
place(sfx, whoosh(1.0, 3400, 320, q=1.2, shape=0.9, bell=0.9), TR[3] - 0.42, db(-13), 0.0, wet=0.2)   # pull back to the globe
place(sfx, thud(52, 0.5, drop=1.0), TR[3] + 0.3, db(-15), 0)

# ------------------------------------------------------------------ beat 5 ----
for k in range(4):  # paper clouds hoisted away
    place(sfx, paper_rustle(0.4), C["cloud"] - 0.1 + k * 0.17, db(-22), -0.6 + 0.4 * k, wet=0.2)
place(sfx, whoosh(0.8, 700, 2400, q=1.0, bell=1.2), C["cloud"] - 0.05, db(-24), 0, wet=0.2)
for k, tk in enumerate((C["its"] - 0.05, C["bottom"] + 0.25)):  # the "global pulse"
    place(sfx, thud(55, 0.5, drop=0.4), tk, db(-19), 0)
    place(sfx, thud(55, 0.4, drop=0.4) * 0.6, tk + 0.21, db(-19), 0)
swell_d = DUR - C["ocean"]
tsw = t_axis(swell_d)
chord = pad(swell_d, [D * 2, D * 3, D * 4, D * 5, D * 6], cutoff=3000, seed=21)   # D major, open voicing
chord *= (np.minimum(1, tsw / 0.35) ** 1.5 * np.exp(-1.1 * np.maximum(0, tsw - 0.5)))[:, None]
place(sfx, chord, C["ocean"] + 0.02, db(-13), wet=0.5, ir=IR_HALL)
place(sfx, thud(46, 1.1, drop=0.8), C["ocean"] + 0.15, db(-10), 0, wet=0.25)
place(sfx, fade(shimmer(swell_d - 0.2, 2349, 8), 0.3, 0.9), C["ocean"] + 0.1, db(-29), 0, wet=0.6, ir=IR_HALL)
place(sfx, thud(46, 0.9, drop=0.8), C["ocean"] + 1.07, db(-15), 0, wet=0.25)                      # second ring of the pulse
place(sfx, glass_ping(1175, 1.4) + glass_ping(1760, 1.4) * 0.6, C["ocean"] + 1.07, db(-26), 0.0, wet=0.7, ir=IR_HALL)

# ------------------------------------------------------------------ output ----
end = ramp(-1, -0.5, DUR - 0.75, DUR - 0.05)[:, None]
for name, buf in (("sfx", sfx), ("bed", bed)):
    buf *= end
    peak = np.max(np.abs(buf))
    print(f"{name}: peak {20 * np.log10(peak + 1e-9):.1f} dBFS")
    if peak > 0.98:
        buf *= 0.98 / peak
    sf.write(ROOT / "audio" / f"{name}.wav", buf.astype(np.float32), SR, subtype="PCM_24")
print("wrote audio/sfx.wav, audio/bed.wav")
