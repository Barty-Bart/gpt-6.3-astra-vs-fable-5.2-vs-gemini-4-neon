"""K3 Dial - sound design mix. Places real CC0 recordings (see CREDITS.md) sample-accurately on the shared timeline.

Run with a numpy-capable python:  python -I src/mix.py audio/raw audio/out
Sources are only trimmed / faded / filtered / re-pitched / level-set; a short synthetic room tail is added to the
dry mechanical sounds so they sit in the same space. No synthesized sound sources.
"""
import sys, os, subprocess, json, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import timeline as TL

SR = 48000
RAW, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
N = int(SR * TL.DUR)
rng = np.random.default_rng(3)

# ----------------------------------------------------------------------------- helpers
_cache = {}
def load(sid):
    if sid not in _cache:
        raw = subprocess.run(["ffmpeg", "-v", "error", "-i", os.path.join(RAW, f"{sid}.mp3"), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
                             capture_output=True, check=True).stdout
        _cache[sid] = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    return _cache[sid].copy()

def db(x): return 10 ** (x / 20)
def norm(x): return x / (np.abs(x).max() + 1e-12)
def cut(x, a, b=None): return x[int(a * SR): (int(b * SR) if b is not None else None)].copy()

def fade(x, fin=0.002, fout=0.01, curve=1.0):
    x = x.copy(); n = len(x)
    a = min(n, int(fin * SR)); b = min(n, int(fout * SR))
    if a > 0: x[:a] *= (np.linspace(0, 1, a) ** curve)[:, None]
    if b > 0: x[-b:] *= (np.linspace(1, 0, b) ** curve)[:, None]
    return x

def repitch(x, ratio):
    """Varispeed (tape-style) resample: ratio > 1 = higher + shorter."""
    n = int(len(x) / ratio)
    idx = np.arange(n) * ratio
    return np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in range(2)], axis=1)

def eq(x, hp=None, lp=None, order=2, shelf=None):
    """Zero-phase FFT filtering with Butterworth-shaped magnitude; shelf=(freq, gain_db) high shelf."""
    n = len(x); f = np.fft.rfftfreq(n, 1 / SR); g = np.ones_like(f)
    if hp: g *= 1 / np.sqrt(1 + (hp / np.maximum(f, 1e-6)) ** (2 * order))
    if lp: g *= 1 / np.sqrt(1 + (f / lp) ** (2 * order))
    if shelf: g *= 1 + (db(shelf[1]) - 1) / (1 + (shelf[0] / np.maximum(f, 1e-6)) ** 2)
    return np.stack([np.fft.irfft(np.fft.rfft(x[:, c]) * g, n) for c in range(2)], axis=1)

def onset_index(x, frac=0.30):
    m = np.abs(x).max(axis=1)
    return int(np.argmax(m > frac * m.max()))

def pan(x, p):
    """p in [-1, 1], equal-power-ish balance."""
    l = np.cos((p + 1) * np.pi / 4) * np.sqrt(2); r = np.sin((p + 1) * np.pi / 4) * np.sqrt(2)
    return x * np.array([l, r])[None, :]

class Bus:
    def __init__(self, name): self.name = name; self.buf = np.zeros((N + SR * 4, 2))
    def add(self, x, t, gain_db=0.0, align=None):
        """Place clip so that sample `align` (default 0) lands exactly at time t."""
        i = int(round(t * SR)) - (align or 0)
        if i < 0: x = x[-i:]; i = 0
        j = min(len(self.buf), i + len(x))
        self.buf[i:j] += x[: j - i] * db(gain_db)
    def out(self): return self.buf[:N]

def room_ir(decay=0.42, pre=0.008, bright=5200.0):
    n = int(SR * decay * 2.2)
    t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-t / (decay / 6.9))[:, None]     # -60 dB at `decay`
    ir = eq(ir, hp=220, lp=bright)
    ir = np.concatenate([np.zeros((int(pre * SR), 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(axis=0)).max()

def convolve(x, ir):
    n = len(x) + len(ir) - 1
    nf = 1 << (n - 1).bit_length()
    return np.stack([np.fft.irfft(np.fft.rfft(x[:, c], nf) * np.fft.rfft(ir[:, c], nf), nf)[:n] for c in range(2)], axis=1)

# ----------------------------------------------------------------------------- source clips
# key switch: tactile press (bottom-out) + release (top-out) from one recording, plus a harder "clack" for body
k_src = load("766639")
K_PRESS = fade(norm(cut(k_src, 0.035 - 0.004, 0.035 + 0.105)), 0.001, 0.03)
K_REL = fade(norm(cut(k_src, 0.181 - 0.004, None)), 0.001, 0.02)
K_BODY = fade(norm(eq(cut(load("378085"), 0.105 - 0.004, 0.105 + 0.16), lp=3500)), 0.001, 0.05)
# encoder detents: six different clean single clicks from one camera-dial recording + a metallic tick for ring
d_src = load("689003")
D_TICKS = [fade(norm(cut(d_src, t0 - 0.003, t0 + 0.070)), 0.0008, 0.03) for t0 in (1.323, 1.843, 2.913, 3.425, 4.306, 4.826)]
D_RING = fade(norm(eq(cut(load("185610"), 0.068 - 0.003, 0.068 + 0.15), hp=1500)), 0.0008, 0.06)
# USB-C latch: metallic click + low clack
P_CLICK = fade(norm(cut(load("698136"), 0.075 - 0.003, 0.075 + 0.075)), 0.0008, 0.03)
# impacts / subs
IMPACT = norm(load("546622"))
BASS_HIT = fade(norm(load("60814")), 0.0, 0.4)
BOOM = fade(norm(load("608429")), 0.0, 1.5)
SUB_DROP = fade(norm(load("428073")), 0.004, 1.2)
# whooshes / risers
REV_CYM = norm(load("9523"))
RISER = norm(load("649445"))
RISER_HIT = norm(load("511874"))
AIR = norm(eq(load("325261"), hp=300))
SWISH = norm(load("60013"))
LOW_WOOSH = norm(load("243400"))
CHIME = norm(load("879797"))
BED = load("371277")
PAD = load("20705")

for name, clip in (("K_PRESS", K_PRESS), ("K_REL", K_REL), ("K_BODY", K_BODY), ("P_CLICK", P_CLICK), ("D_RING", D_RING)):
    print(f"{name}: len {len(clip)/SR*1000:.0f} ms, onset at {onset_index(clip)/SR*1000:.1f} ms")

mech = Bus("mech")      # keys, detents, latch (dry)
low = Bus("low")        # sub hits
air = Bus("air")        # whooshes, risers, chime
bed = Bus("bed")

# ----------------------------------------------------------------------------- bed
b = cut(BED, 4.0, 4.0 + TL.DUR + 0.5)
b = eq(b, hp=38, lp=6500)
b = b / (np.sqrt((b ** 2).mean()) + 1e-12)
env = np.ones(len(b))
t = np.arange(len(b)) / SR
env *= np.clip(t / 1.4, 0, 1) ** 1.5
env *= 1 - 0.45 * np.exp(-np.maximum(t - TL.HIT_1, 0) / 0.5) * (t >= TL.HIT_1)       # make room for the hits
env *= 1 - 0.45 * np.exp(-np.maximum(t - TL.HIT_2, 0) / 0.6) * (t >= TL.HIT_2)
bed.add(b * env[:, None], 0.0, -28.5)
p = cut(PAD, 20.0, 20.0 + 5.2)
p = eq(p, hp=180, lp=7000)
p = p / (np.sqrt((p ** 2).mean()) + 1e-12)
p = fade(p, 1.4, 1.6, 1.4)
bed.add(p, TL.HIT_2 - 0.2, -34.0)                                                   # airy pad opens under the hero shot

# ----------------------------------------------------------------------------- shot A: dark macro
rc = fade(cut(REV_CYM, len(REV_CYM) / SR - 2.7), 1.2, 0.012, 1.6)
air.add(rc, TL.HIT_1 - len(rc) / SR + 0.012, -15.0)                                  # reverse cymbal swells into the first hit
rz = fade(cut(RISER, 0.3, 2.509 + 0.9), 1.0, 0.75)
air.add(eq(rz, hp=120), TL.HIT_1 - (2.509 - 0.3), -13.0)                             # riser: peak lands on the cut
a1 = fade(cut(AIR, 0.25, 1.45), 0.25, 0.4)
air.add(pan(eq(a1, lp=5000), -0.25), 1.55 - (0.77 - 0.25), -21.0)                    # light strip passes the knurl

# ----------------------------------------------------------------------------- hits
def hit(tm, big):
    i0 = onset_index(IMPACT, 0.2)
    low.add(fade(IMPACT, 0.0, 2.0), tm, -4.0 if big else -7.0, align=i0)
    low.add(BASS_HIT, tm, -9.0 if big else -8.0, align=onset_index(BASS_HIT, 0.2))
    if big:
        low.add(fade(cut(BOOM, 0, 3.2), 0.0, 2.4, 1.6), tm, -11.0, align=onset_index(BOOM, 0.2))
        low.add(fade(cut(SUB_DROP, 0, 2.6), 0.004, 2.0, 1.5), tm + 0.02, -14.5)
hit(TL.HIT_1, False)
hit(TL.HIT_2, True)
def late_swell(x, db_per_s=36.0, hold=0.03):
    """Steepen a swell so it stays under the last two encoder ticks (0.38 s / 0.24 s before the hit) and blooms after them."""
    to_end = (len(x) - np.arange(len(x))) / SR
    return x * (10 ** (-np.clip((to_end - hold) * db_per_s, 0, 40) / 20))[:, None]
rc2 = late_swell(fade(cut(REV_CYM, len(REV_CYM) / SR - 1.9), 1.0, 0.012, 1.6))
air.add(rc2, TL.HIT_2 - len(rc2) / SR + 0.012, -14.0)
rh = fade(cut(RISER_HIT, 0.25, 1.02), 0.45, 0.03)
air.add(late_swell(eq(rh, hp=90)), TL.HIT_2 - len(rh) / SR + 0.01, -15.0)

# interior cuts: quick swish + soft low thump (lights punch on each cut)
for tm, pn in zip(TL.CUTS, (0.2, -0.2)):
    sw = fade(cut(SWISH, 0.0, 0.40), 0.01, 0.12)
    air.add(pan(sw, pn), tm, -15.0, align=onset_index(SWISH, 0.5) + int(0.03 * SR))
    lw = fade(cut(LOW_WOOSH, 0.30, 1.25), 0.2, 0.3)
    air.add(lw, tm - (0.713 - 0.30), -17.0)
    low.add(fade(cut(BASS_HIT, 0, 1.1), 0.0, 0.7), tm, -15.0, align=onset_index(BASS_HIT, 0.2))

# ----------------------------------------------------------------------------- keys
KEY_PAN = [-0.32, 0.0, 0.32]
KEY_PITCH = [0.955, 1.0, 1.05]
KEY_T = [t_ for t_, _ in TL.KEYS]
for n_ev, (tb, k) in enumerate(TL.KEYS):
    fast = min(abs(tb - o) for o in KEY_T if o != tb) < 0.2          # rolls are lighter than single presses
    jit = 1.0 + rng.uniform(-0.012, 0.012)
    pr = repitch(K_PRESS, KEY_PITCH[k] * jit)
    rl = repitch(K_REL, KEY_PITCH[k] * jit)
    g = -8.5 if not fast else -10.5
    mech.add(pan(pr, KEY_PAN[k]), tb, g, align=onset_index(pr))
    mech.add(pan(rl, KEY_PAN[k]), tb + 0.095, g - 5.0, align=onset_index(rl))
    bd = repitch(K_BODY, KEY_PITCH[k] * 0.9)
    mech.add(pan(bd, KEY_PAN[k]), tb, g - (5.0 if not fast else 9.0), align=onset_index(bd))

# ----------------------------------------------------------------------------- encoder detents
prev_t = -9
for n_ev, (tk, direction) in enumerate(TL.TICKS):
    slow = tk < 3.0
    gap = tk - prev_t; prev_t = tk
    clip = D_TICKS[(n_ev * 5 + 1) % len(D_TICKS)]
    ratio = (0.86 if slow else 0.97) * (1.0 + rng.uniform(-0.02, 0.02)) * (1.06 if direction < 0 else 1.0)
    c = repitch(clip, ratio)
    g = -7.0 if slow else (-11.5 + 2.5 * np.clip((gap - 0.09) / 0.15, 0, 1) + rng.uniform(-0.6, 0.6))
    if tk > 11: g = -10.0
    pn = 0.0 if slow else 0.22
    mech.add(pan(c, pn), tk, g, align=onset_index(c))
    rg = repitch(D_RING, 0.8 if slow else 1.0)
    mech.add(pan(rg, pn), tk, g - (7.0 if slow else 13.0), align=onset_index(rg))

# ----------------------------------------------------------------------------- USB-C
a2 = fade(cut(AIR, 0.30, 1.30), 0.2, 0.3)
air.add(pan(eq(a2, lp=4200), 0.3), TL.PLUG - 0.50 - (0.77 - 0.30), -22.0)                      # plug travels in
pc = repitch(P_CLICK, 0.92)
mech.add(pc, TL.PLUG, -9.0, align=onset_index(pc))
kb = repitch(K_BODY, 0.72)
mech.add(kb, TL.PLUG, -11.0, align=onset_index(kb))                                   # low clack as the plug seats
ch = fade(cut(CHIME, 0.0, 2.3), 0.004, 1.2)
air.add(eq(ch, hp=400), TL.WAKE, -20.0, align=onset_index(CHIME, 0.3))               # lights wake

# ----------------------------------------------------------------------------- hero: title + glint
sw = fade(repitch(cut(SWISH, 0.0, 0.42), 0.7), 0.02, 0.25)
air.add(sw, TL.TITLE_IN + 0.10, -22.0, align=onset_index(sw, 0.5))                   # title rises
a3 = fade(cut(AIR, 0.30, 1.35), 0.3, 0.45)
air.add(pan(eq(a3, hp=700), 0.0), TL.GLINT - (0.77 - 0.30), -22.0)                   # glint travels the chamfer
ch2 = fade(repitch(cut(CHIME, 0.0, 2.2), 1.335), 0.004, 1.0)
air.add(eq(ch2, hp=900), TL.GLINT - 0.05, -22.5, align=onset_index(ch2, 0.3))

# ----------------------------------------------------------------------------- sum + space + master
m = mech.out()
wet = convolve(m, room_ir())[:N]
LOW_TRIM_DB = float(os.environ.get("LOW_TRIM_DB", "-2.5"))    # keeps the limiter working on hit transients only
buses = {"mech": m + wet * db(-15.0), "low": low.out() * db(LOW_TRIM_DB), "air": air.out(), "bed": bed.out()}
air_wet = convolve(buses["air"], room_ir(0.9, 0.012, 4200))[:N]
buses["air"] = buses["air"] + air_wet * db(-19.0)
mix = sum(buses.values())
# keep the sub region mono-compatible and tame rumble below 28 Hz
mix = eq(mix, hp=28, order=3)
# tail: everything dies with the picture
tt = np.arange(N) / SR
tail = 1 - np.clip((tt - (TL.FADE_OUT + 0.02)) / 0.6, 0, 1) ** 1.3
head = np.clip(tt / 0.05, 0, 1)
mix *= (tail * head)[:, None]
for k_ in buses: buses[k_] = buses[k_] * (tail * head)[:, None]

def limiter(x, ceiling=db(-1.5), look=0.005, release=0.090):
    """Look-ahead peak limiter: linked-stereo gain, sliding-min hold over the look-ahead window,
    exponential release, then a moving average as long as the window, so the gain is already down
    when the peak arrives and never changes abruptly. No waveshaping: below the ceiling it is exactly unity."""
    from numpy.lib.stride_tricks import sliding_window_view
    L = int(look * SR)
    need = np.minimum(1.0, ceiling / np.maximum(np.abs(x).max(axis=1), 1e-9))
    hold = sliding_window_view(np.concatenate([need, np.ones(L)]), L + 1).min(axis=1)
    a = 1.0 - np.exp(-1.0 / (release * SR))
    g = np.empty_like(hold); cur = 1.0
    for i, h in enumerate(hold.tolist()):
        cur = min(h, cur + (1.0 - cur) * a); g[i] = cur
    g = np.convolve(np.concatenate([np.ones(L), g]), np.ones(L + 1) / (L + 1), mode="valid")
    return x * g[:, None], g

MASTER_GAIN_DB = float(os.environ.get("MASTER_GAIN_DB", "3.0"))
mix, GR = limiter(mix * db(MASTER_GAIN_DB))
gr_db = -20 * np.log10(GR)
print(f"limiter: max GR {gr_db.max():.2f} dB, active (>0.1 dB) {100 * (gr_db > 0.1).mean():.2f}% of the time, "
      f">1 dB {100 * (gr_db > 1).mean():.2f}%")
ev_gr = max(gr_db[int(t_ * SR):int((t_ + 0.05) * SR)].max() for t_ in [k_[0] for k_ in TL.KEYS] + [k_[0] for k_ in TL.TICKS] + [TL.PLUG])
print(f"  worst GR while a key/tick/plug transient plays: {ev_gr:.2f} dB")
for a_, b_ in ((0, 3), (3, 5.2), (5.2, 7.8), (7.8, 10.8), (10.8, 12.5), (12.5, 15)):
    seg = gr_db[int(a_ * SR):int(b_ * SR)]
    print(f"  {a_:5.1f}-{b_:5.1f}s  max GR {seg.max():5.2f} dB   active {100 * (seg > 0.1).mean():5.2f}%")

def write_wav(path, x):
    x = np.clip(x, -1, 1)
    d = (x * (2 ** 23 - 1)).astype(np.int32)
    raw = bytearray()
    b3 = d.astype("<i4").tobytes()
    arr = np.frombuffer(b3, dtype=np.uint8).reshape(-1, 4)[:, :3]
    with wave.open(path, "wb") as w:
        w.setnchannels(2); w.setsampwidth(3); w.setframerate(SR)
        w.writeframes(arr.tobytes())

write_wav(os.path.join(OUT, "mix.wav"), mix)
for k_, v in buses.items():
    write_wav(os.path.join(OUT, f"stem_{k_}.wav"), np.clip(v, -1, 1))
    print(f"stem {k_:5s} peak {20*np.log10(np.abs(v).max()+1e-12):6.1f} dBFS  rms {20*np.log10(np.sqrt((v**2).mean())+1e-12):6.1f}")
print(f"mix peak {20*np.log10(np.abs(mix).max()+1e-12):.1f} dBFS")

# ----------------------------------------------------------------------------- sync report: measured onsets in the dry mechanical bus vs timeline
events = [(tb, f"key{k}") for tb, k in TL.KEYS] + [(tk, "tick") for tk, _ in TL.TICKS] + [(TL.PLUG, "plug")]
mm = np.abs(m).max(axis=1)
worst = 0.0
for te, label in sorted(events):
    a, b_ = int((te - 0.02) * SR), int((te + 0.03) * SR)
    seg = mm[a:b_]
    i = int(np.argmax(seg > 0.3 * seg.max()))
    err = (a + i) / SR - te
    worst = max(worst, abs(err))
print(f"sync check: {len(events)} mechanical events, worst onset error {worst*1000:.2f} ms")
json.dump({"events": sorted(events)}, open(os.path.join(OUT, "events.json"), "w"))
