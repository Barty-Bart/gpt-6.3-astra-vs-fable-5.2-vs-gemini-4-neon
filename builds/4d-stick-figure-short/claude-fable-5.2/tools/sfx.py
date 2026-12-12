"""Procedural sound effects + music bed (100% synthesized here, no samples).

Reads build/sfx_events.json (written by tools/cues.mjs from the same timeline
the renderer uses) and writes:
    audio/sfx.wav     every timed effect, stereo, 48 kHz
    audio/music.wav   light plucky bed that follows the three acts

usage: uv run --with numpy --with scipy python tools/sfx.py
"""
import json, pathlib, wave
import numpy as np
from scipy.signal import butter, sosfilt

ROOT = pathlib.Path(__file__).resolve().parent.parent
SR = 48000
ev = json.loads((ROOT / "build" / "sfx_events.json").read_text())
DUR = ev["duration"]
N = int(SR * (DUR + 0.5))


def rng(seed):
    return np.random.default_rng(seed)


def tt(d):
    return np.arange(int(SR * d)) / SR


def bp(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], btype="band", fs=SR, output="sos"), x)


def lp(x, f, order=2):
    return sosfilt(butter(order, f, btype="low", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return sosfilt(butter(order, f, btype="high", fs=SR, output="sos"), x)


def fade(x, a=0.004, r=0.01):
    na, nr = max(1, int(SR * a)), max(1, int(SR * r))
    x = x.copy()
    x[:na] *= np.linspace(0, 1, na)
    x[-nr:] *= np.linspace(1, 0, nr)
    return x


def sweep(f0, f1, d, curve=1.0):
    """phase of an exponential-ish pitch glide"""
    t = tt(d)
    k = (t / d) ** curve
    f = f0 * (f1 / f0) ** k
    return 2 * np.pi * np.cumsum(f) / SR


def norm(x, peak=0.9):
    m = np.max(np.abs(x)) or 1
    return x * (peak / m)


# ------------------------------------------------------------------ effects
def s_pop(pitch=1.0, **_):
    d = 0.11
    t = tt(d)
    x = np.sin(sweep(980 * pitch, 300 * pitch, d, 0.5)) * np.exp(-t * 38)
    x += 0.25 * hp(rng(1).standard_normal(len(t)), 2500) * np.exp(-t * 240)
    return norm(fade(x, 0.001), 0.8)


def s_tick(pitch=1.0, **_):
    d = 0.05
    t = tt(d)
    x = np.sin(2 * np.pi * 2300 * pitch * t) * np.exp(-t * 170) + 0.6 * np.sin(2 * np.pi * 4100 * pitch * t) * np.exp(-t * 260)
    x += 0.4 * hp(rng(2).standard_normal(len(t)), 5000) * np.exp(-t * 500)
    return norm(fade(x, 0.0005), 0.55)


def s_slam(pitch=1.0, **_):
    d = 0.42
    t = tt(d)
    x = np.sin(sweep(150 * pitch, 42 * pitch, d, 0.35)) * np.exp(-t * 11)
    x += 0.5 * lp(rng(3).standard_normal(len(t)), 420) * np.exp(-t * 26)
    x += 0.35 * bp(rng(4).standard_normal(len(t)), 1200, 4500) * np.exp(-t * 120)  # slap
    return norm(fade(np.tanh(x * 1.6), 0.001, 0.05), 0.95)


def s_thud(pitch=1.0, **_):
    d = 0.28
    t = tt(d)
    x = np.sin(sweep(190 * pitch, 62 * pitch, d, 0.4)) * np.exp(-t * 19)
    x += 0.45 * lp(rng(5).standard_normal(len(t)), 700) * np.exp(-t * 45)
    return norm(fade(x, 0.001, 0.04), 0.85)


def s_bonk(**_):
    d = 0.3
    t = tt(d)
    x = np.sin(2 * np.pi * 196 * t) * np.exp(-t * 16) + 0.6 * np.sin(2 * np.pi * 147 * t) * np.exp(-t * 12)
    x += 0.5 * np.sin(2 * np.pi * 523 * t) * np.exp(-t * 55)
    x += 0.3 * bp(rng(6).standard_normal(len(t)), 800, 3000) * np.exp(-t * 150)
    return norm(fade(np.tanh(x * 1.3), 0.001, 0.04), 0.9)


def s_scribble(dur=0.5, **_):
    """marker squeaking over paper: band-passed noise chopped into strokes"""
    d = max(0.12, dur)
    t = tt(d)
    r = rng(int(dur * 1000) + 7)
    noise = bp(r.standard_normal(len(t)), 1400, 6500) + 0.5 * bp(r.standard_normal(len(t)), 300, 1100)
    env = np.zeros(len(t))
    pos = 0.0
    while pos < d:
        ln = r.uniform(0.055, 0.12)
        a, b = int(pos * SR), min(len(t), int((pos + ln) * SR))
        if b > a:
            env[a:b] += np.sin(np.linspace(0, np.pi, b - a)) ** 0.7 * r.uniform(0.6, 1.0)
        pos += ln * r.uniform(0.85, 1.15)
    squeak = 0.12 * np.sin(2 * np.pi * (2600 + 500 * np.sin(2 * np.pi * 9 * t)) * t) * env
    return norm(fade((noise * env + squeak), 0.005, 0.03), 0.5)


def s_whoosh(dur=0.35, sweep=0, **_):
    d = max(0.1, dur)
    t = tt(d)
    r = rng(int(dur * 997) + 11)
    n = r.standard_normal(len(t))
    k = t / d
    env = np.sin(np.pi * k) ** 1.6
    # crude swept band: crossfade three bands low → high → mid
    lo, mid, hi = bp(n, 250, 900), bp(n, 900, 3200), bp(n, 3000, 9000)
    a = np.clip(1 - k * 2.2, 0, 1)
    c = np.clip(1 - np.abs(k - 0.55) * 3.0, 0, 1)
    x = (lo * (0.35 + a) + mid * (0.5 + c * 0.6) + hi * c * 1.1) * env
    return norm(fade(x, 0.01, 0.03), 0.75)


def s_slash(pitch=1.0, **_):
    d = 0.2
    t = tt(d)
    n = rng(13).standard_normal(len(t))
    k = t / d
    x = (bp(n, 1800 * pitch, 5200 * pitch) * (1 - k) + hp(n, 5000) * k * 1.3) * np.sin(np.pi * k ** 0.6) ** 1.4
    x += 0.2 * np.sin(sweep(1400 * pitch, 3400 * pitch, d, 0.7)) * np.exp(-t * 22)
    return norm(fade(x, 0.003, 0.03), 0.75)


def s_shing(**_):
    """bright blade ring"""
    d = 0.6
    t = tt(d)
    n = rng(14).standard_normal(len(t))
    x = hp(n, 4200) * np.exp(-t * 26) * 0.7
    for f, a, dec in [(3120, 0.5, 7), (5230, 0.42, 9), (7880, 0.3, 11), (9900, 0.18, 13)]:
        x += a * np.sin(2 * np.pi * f * t + 0.6 * np.sin(2 * np.pi * 11 * t)) * np.exp(-t * dec)
    x *= np.clip(t / 0.012, 0, 1)
    return norm(fade(x, 0.002, 0.08), 0.7)


def bell(f0, d, partials=((1, 1, 5.5), (2.76, 0.42, 8), (5.4, 0.22, 11), (8.93, 0.1, 15)), seed=0):
    t = tt(d)
    x = np.zeros(len(t))
    for ratio, a, dec in partials:
        x += a * np.sin(2 * np.pi * f0 * ratio * t) * np.exp(-t * dec)
    x += 0.12 * hp(rng(20 + seed).standard_normal(len(t)), 6000) * np.exp(-t * 300)  # mallet tick
    return x


def s_ding(pitch=1.0, **_):
    return norm(fade(bell(1318.5 * pitch, 1.1), 0.001, 0.2), 0.75)


def s_collect(pitch=1.0, **_):
    d = 0.32
    t = tt(d)
    f = 783.99 * pitch
    x = (np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * 2 * f * t) + 0.15 * np.sin(2 * np.pi * 3 * f * t)) * np.exp(-t * 14)
    pop_ = s_pop(1.3) * 0.35
    x[: len(pop_)] += pop_
    return norm(fade(x, 0.001, 0.05), 0.7)


def s_chime(**_):
    """little victory arpeggio C–E–G–C"""
    d = 1.9
    x = np.zeros(int(SR * d))
    for i, f in enumerate([1046.5, 1318.5, 1568.0, 2093.0]):
        b = bell(f, 1.5, seed=i) * (0.75 if i < 3 else 1.0)
        a = int(i * 0.075 * SR)
        x[a:a + len(b)] += b[: len(x) - a]
    return norm(fade(x, 0.001, 0.3), 0.8)


def s_sparkle(**_):
    d = 0.9
    x = np.zeros(int(SR * d))
    r = rng(31)
    for i in range(9):
        f = r.choice([2093, 2637, 3136, 3951, 4186, 5274])
        b = bell(f, 0.35, partials=((1, 1, 16), (2.01, 0.3, 22))) * r.uniform(0.3, 0.7)
        a = int(r.uniform(0, 0.55) * SR)
        x[a:a + len(b)] += b[: len(x) - a]
    return norm(fade(x, 0.001, 0.1), 0.45)


def s_squish(**_):
    d = 0.24
    t = tt(d)
    ph = sweep(520, 150, d, 0.7) + 2.2 * np.sin(2 * np.pi * 26 * t)
    x = np.sin(ph) * np.sin(np.pi * (t / d) ** 0.5) ** 1.2
    x += 0.2 * bp(rng(33).standard_normal(len(t)), 500, 1800) * np.exp(-t * 30)
    return norm(fade(x, 0.004, 0.03), 0.6)


def s_boing(**_):
    d = 0.42
    t = tt(d)
    ph = sweep(210, 520, d, 0.6) + 3.0 * np.sin(2 * np.pi * 21 * t) * np.exp(-t * 4)
    x = (np.sin(ph) + 0.3 * np.sin(2 * ph)) * np.exp(-t * 7)
    return norm(fade(x, 0.003, 0.05), 0.6)


def s_sigh(**_):
    d = 0.55
    t = tt(d)
    n = rng(35).standard_normal(len(t))
    k = t / d
    x = (bp(n, 500, 1800) * (1 - k) + bp(n, 250, 800) * k) * np.sin(np.pi * k ** 0.7) ** 1.3
    return norm(fade(x, 0.03, 0.08), 0.35)


def s_rumble(dur=1.4, **_):
    d = max(0.4, dur)
    t = tt(d)
    n = rng(37).standard_normal(len(t))
    k = t / d
    x = lp(hp(n, 28), 140, 4) * 3.0
    x += 0.5 * np.sin(2 * np.pi * 47 * t + 1.5 * np.sin(2 * np.pi * 5 * t))
    x += 0.25 * bp(n, 200, 500) * (0.5 + 0.5 * np.sin(2 * np.pi * 13 * t))
    env = np.clip(k * 2.2, 0, 1) ** 1.3 * np.clip((1 - k) * 4, 0, 1) * (0.75 + 0.25 * np.sin(2 * np.pi * 9 * t))
    return norm(fade(x * env, 0.05, 0.12), 0.8)


def s_freeze(**_):
    """ice forming: glassy shimmer + crackles"""
    d = 0.75
    t = tt(d)
    r = rng(39)
    x = np.zeros(len(t))
    for f, a, dec in [(3520, 0.5, 6), (4699, 0.4, 7), (6272, 0.3, 8), (7902, 0.2, 10), (2637, 0.35, 9)]:
        x += a * np.sin(2 * np.pi * f * t * (1 + 0.012 * t)) * np.exp(-t * dec) * (0.6 + 0.4 * np.sin(2 * np.pi * r.uniform(17, 31) * t))
    crack = np.zeros(len(t))
    for i in range(26):
        a = int(r.uniform(0, 0.45) ** 1.4 * SR)
        ln = int(r.uniform(0.002, 0.007) * SR)
        crack[a:a + ln] += r.standard_normal(ln) * np.linspace(1, 0, ln) * r.uniform(0.3, 1.0)
    x += hp(crack, 2500) * 1.3
    x *= np.clip(t / 0.02, 0, 1)
    return norm(fade(x, 0.002, 0.15), 0.6)


def s_shatter(**_):
    d = 0.55
    t = tt(d)
    r = rng(41)
    x = hp(r.standard_normal(len(t)), 3000) * np.exp(-t * 28) * 0.9
    for i in range(14):
        f = r.uniform(2200, 7600)
        a = int(r.uniform(0, 0.28) * SR)
        b = np.sin(2 * np.pi * f * tt(0.16)) * np.exp(-tt(0.16) * r.uniform(25, 50)) * r.uniform(0.2, 0.55)
        x[a:a + len(b)] += b[: len(x) - a]
    x[: int(0.03 * SR)] += lp(r.standard_normal(int(0.03 * SR)), 900) * np.linspace(1, 0, int(0.03 * SR)) * 0.8
    return norm(fade(x, 0.001, 0.1), 0.7)


def s_roll(dur=3.0, **_):
    """snowball: low rumble with bumps that speed up and swell as it grows"""
    d = max(0.6, dur)
    t = tt(d)
    k = t / d
    n = rng(43).standard_normal(len(t))
    low = lp(hp(n, 30), 170, 4) * 3.2
    mid = bp(n, 180, 620) * 0.9          # crunchy snow
    crunch = bp(n, 1500, 5000) * 0.25
    rate = 5 + 15 * k ** 1.2
    ph = 2 * np.pi * np.cumsum(rate) / SR
    bumps = 0.55 + 0.45 * np.maximum(0, np.sin(ph)) ** 2
    swell = (0.12 + 0.88 * k ** 1.5) * np.clip((1 - k) * 5.0, 0, 1) ** 1.2
    x = (low + mid * (0.4 + 0.6 * k) + crunch * k) * bumps * swell
    x += 0.4 * np.sin(2 * np.pi * (38 + 26 * k) * t) * swell
    return norm(fade(x, 0.03, 0.2), 0.85)


FX = dict(pop=s_pop, tick=s_tick, slam=s_slam, thud=s_thud, bonk=s_bonk, scribble=s_scribble, whoosh=s_whoosh,
          slash=s_slash, shing=s_shing, ding=s_ding, collect=s_collect, chime=s_chime, sparkle=s_sparkle,
          squish=s_squish, boing=s_boing, sigh=s_sigh, rumble=s_rumble, freeze=s_freeze, shatter=s_shatter, roll=s_roll)

# per-effect trim so the bus sits well under the voice (linear gain)
TRIM = dict(pop=0.5, tick=0.45, slam=0.62, thud=0.62, bonk=0.55, scribble=0.45, whoosh=0.55, slash=0.48, shing=0.34, ding=0.38,
            collect=0.36, chime=0.6, sparkle=0.45, squish=0.42, boing=0.45, sigh=0.5, rumble=0.4, freeze=0.45, shatter=0.5, roll=0.36)


def place(buf, x, t0, gain=1.0, pan=0.0, pan_to=None):
    a = int(round(t0 * SR))
    if a < 0:
        x = x[-a:]; a = 0
    x = x[: max(0, N - a)]
    if pan_to is None:
        th = (np.clip(pan, -1, 1) + 1) * np.pi / 4
        l, r = np.cos(th), np.sin(th)
    else:  # moving source
        th = (np.linspace(pan, pan_to, len(x)) + 1) * np.pi / 4
        l, r = np.cos(th), np.sin(th)
    buf[a:a + len(x), 0] += x * l * gain * 1.414
    buf[a:a + len(x), 1] += x * r * gain * 1.414


def write(path, buf):
    buf = np.clip(buf, -1, 1)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes((buf * 32767).astype("<i2").tobytes())


# ------------------------------------------------------------------ sfx bus
sfx = np.zeros((N, 2))
for e in ev["events"]:
    fn = FX[e["name"]]
    x = fn(**{k: v for k, v in e.items() if k in ("pitch", "dur", "sweep")})
    pan_to = None
    if e["name"] == "whoosh" and e.get("sweep"):
        pan_to = 0.7; e["pan"] = -0.7
    if e["name"] == "roll":
        pan_to = 0.45; e["pan"] = -0.25
    place(sfx, x, e["t"], e["gain"] * TRIM[e["name"]], e.get("pan", 0), pan_to)
peak = np.max(np.abs(sfx))
sfx *= min(1.0, 0.89 / peak)
write(ROOT / "audio" / "sfx.wav", sfx)
print(f"sfx.wav   {len(ev['events'])} events, peak {peak:.2f} → normalised")

# ------------------------------------------------------------------ music bed
# Three acts, each restarts its bar on a story beat:
#   A  (0 → "So…")        uneasy: sparse A-minor pulse
#   B  ("So…" → hill)      the idea: light C-major pluck groove
#   C  (hill → "Start now") momentum: same groove, driving, rising
t_so = next(e["t"] for e in ev["events"] if e["name"] == "shatter")
t_hill = [e["t"] for e in ev["events"] if e["name"] == "whoosh" and e.get("sweep")][1] + 0.3
t_end = next(e["t"] for e in ev["events"] if e["name"] == "chime")
NOTE = {n: 440 * 2 ** ((i - 9) / 12) for i, n in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}


def hz(name):
    return NOTE[name[:-1]] * 2 ** (int(name[-1]) - 4)


def pluck(f, d=0.5, bright=0.35):
    t = tt(d)
    x = np.sin(2 * np.pi * f * t) * np.exp(-t * 7) + bright * np.sin(2 * np.pi * f * 4 * t) * np.exp(-t * 26) + 0.2 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t * 11)
    return fade(x * np.clip(t / 0.003, 0, 1), 0.001, 0.05)


def bass(f, d=0.4):
    t = tt(d)
    x = (np.sin(2 * np.pi * f * t) + 0.3 * np.sin(2 * np.pi * 2 * f * t)) * np.exp(-t * 6)
    return fade(x * np.clip(t / 0.006, 0, 1), 0.002, 0.06)


def shaker(d=0.06, seed=0):
    t = tt(d)
    return hp(rng(50 + seed).standard_normal(len(t)), 6500) * np.exp(-t * 70)


music = np.zeros((N, 2))
BPM = 116
beat = 60 / BPM
# act A — uneasy pulse
tA = 0.0
i = 0
while tA < t_so - 0.15:
    place(music, bass(hz("A2")), tA, 0.5 if i % 2 == 0 else 0.3, 0)
    if i % 4 == 3:
        place(music, pluck(hz("E4"), 0.5, 0.15), tA + beat / 2, 0.22, -0.3)
    if i % 4 == 1:
        place(music, pluck(hz("C4"), 0.5, 0.15), tA + beat / 2, 0.2, 0.3)
    tA += beat
    i += 1
# acts B + C — plucky groove (C  Am  F  G), one chord per bar of 4 eighth-notes
prog = [("C3", ["C4", "E4", "G4", "E4"]), ("A2", ["A3", "C4", "E4", "C4"]), ("F2", ["F3", "A3", "C4", "A3"]), ("G2", ["G3", "B3", "D4", "B3"])]
t0 = t_so
bar = 0
while t0 < t_end - 0.05:
    act_c = t0 >= t_hill - 0.2
    root, arp = prog[bar % 4]
    for j in range(4):
        tn = t0 + j * beat / 2
        if tn >= t_end - 0.02:
            break
        up = 2 if act_c else 1
        place(music, pluck(hz(arp[j]) * up, 0.45), tn, 0.3, -0.35 if j % 2 else 0.35)
        if act_c:
            place(music, pluck(hz(arp[(j + 2) % 4]), 0.3, 0.2), tn + beat / 4, 0.16, 0.0)
            place(music, shaker(seed=j), tn + beat / 4, 0.09, 0.2)
        place(music, shaker(seed=j + 4), tn, 0.07 if j % 2 == 0 else 0.11, -0.2)
        if j % 2 == 0 or act_c:
            place(music, bass(hz(root), 0.35), tn, 0.42 if j == 0 else 0.26, 0)
    t0 += 2 * beat
    bar += 1
# final button: C major stab under the chime
for n_, g_ in [("C3", 0.5), ("C4", 0.3), ("E4", 0.26), ("G4", 0.26), ("C5", 0.3)]:
    place(music, pluck(hz(n_), 1.6, 0.3) if n_ != "C3" else bass(hz(n_), 1.2), t_end, g_, 0)
music *= 0.55 / np.max(np.abs(music))
write(ROOT / "audio" / "music.wav", music)
print(f"music.wav acts at 0 / {t_so:.2f} / {t_hill:.2f}, button at {t_end:.2f}")
