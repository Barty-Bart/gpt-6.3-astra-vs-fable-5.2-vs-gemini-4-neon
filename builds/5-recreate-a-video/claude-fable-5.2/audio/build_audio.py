#!/usr/bin/env python3
"""
Soundtrack builder — every sample is synthesised here from scratch (numpy/scipy oscillators + noise,
Kokoro open-source TTS for the narration). NO file from the reference is opened by this script: all
tempo / note / cue numbers below are hand-copied measurements (see analysis/audio/NOTES.md).

    .venv/bin/python audio/build_audio.py            # -> audio/out/{mix,music,sfx,vo}.wav
    .venv/bin/python audio/build_audio.py --no-cache # re-synthesise narration instead of using audio/cache

Output: 48 kHz stereo, exactly 3106 frames @ 24 fps = 129.416667 s = 6 212 000 samples.
"""
import os, sys, json, hashlib, subprocess, time
import numpy as np
import scipy.signal as sg
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'out'); CACHE = os.path.join(HERE, 'cache')
os.makedirs(OUT, exist_ok=True); os.makedirs(CACHE, exist_ok=True)
SR = 48000
FPS = 24
FRAMES = 3106
N = FRAMES * SR // FPS            # 6 212 000 samples
DUR = N / SR
T0 = time.time()

# =====================================================================================================
#  EDITABLE TABLES
# =====================================================================================================
# ---- tempo grid: the ostinato moves in 8th notes at 114.07 BPM (slot = 0.2630 s), first slot at 0.2365 s
SLOT = 0.2630
GRID0 = 0.2365
slot_t = lambda k: GRID0 + k * SLOT
slot_of = lambda t: int(round((t - GRID0) / SLOT))

# ---- master stem gains (linear) for quick rebalancing
GAIN = dict(vo=1.0, ostinato=1.0, bass=1.0, sub=1.0, sfx=1.0)

# ---- bass drone: (start time s, note). Long F → G → B♭ cycle (≈4+2+2 bars), stretched to picture.
BASS = [
    (7.0, 'F2'), (8.65, 'G2'), (13.1, 'A#2'), (14.2, 'F2'), (16.3, 'G2'), (21.0, 'A#2'), (24.7, 'F2'),
    (33.6, 'G2'), (37.6, 'A#2'), (42.3, 'F2'), (63.2, 'G2'), (67.0, 'A#2'), (72.9, 'F2'), (83.1, 'G2'),
    (87.8, 'A#2'), (91.5, 'F2'), (99.9, 'G2'), (104.1, 'A#2'), (108.6, 'F2'), (119.9, 'G2'), (120.95, 'A#2'),
]
BASS_END = 128.2

# ---- ostinato: 6-step interlocking dyad patterns (one chord per 8th-note slot), by section
PATTERNS = {
    'A': [('E5', 'D6'), ('A4', 'C5', 'A5'), ('E5', 'G5'), ('A4', 'F5', 'A5'), ('E5', 'C6'), ('A4', 'G5')],
    'B': [('G5',), ('C5', 'F5'), ('G5', 'C6'), ('G5',), ('G5', 'D6'), ('C5', 'C6')],
    'C': [('A4', 'G5'), ('F5',), ('A4', 'C6'), ('A5',), ('G5', 'E6'), ('C5', 'C6')],
    'D': [('D4', 'G5'), ('F5',), ('D4', 'C6'), ('A5',), ('G5', 'E6'), ('C5', 'G5')],
    'E': [('D4', 'D5'), ('F4', 'G5'), ('D4', 'C6'), ('F4', 'D5'), ('D4', 'D6'), ('F4', 'G5')],
    'F': [('A4', 'G5'), ('F5', 'G5'), ('D4', 'G5', 'C6'), ('A4', 'G5'), ('E4', 'C5', 'C6'), ('G5',)],
}
# (start s, pattern, level dB, lowpass Hz)
OSTINATO = [
    (1.55, 'A', -3.0, 3200), (4.4, 'A', 0.0, 3200), (33.6, 'B', 0.0, 3200), (42.3, 'C', 0.0, 3200),
    (57.3, 'C', -2.0, 2600), (60.3, 'C', -4.5, 1300),   # underwater: muffled
    (68.2, 'D', 0.0, 3200), (80.2, 'E', -0.5, 3200), (88.6, 'F', 0.0, 3200), (99.1, 'B', 0.5, 3200),
    (109.6, 'B', -1.5, 3000), (126.44, 'B', 7.5, 3600),  # final statement under the logo, then rings out
]
OSTINATO_END = 128.45
INTRO_ARP = [('E5', 0.2365), ('G5', 0.4995), ('A5', 0.7625), ('C6', 1.0255), ('D6', 1.2885)]  # rising run before the VO

# ---- narration: (start s, end s, text).  Kokoro TTS (voice below) is time-fitted to each window.
VOICE = 'af_heart'
NARRATION = [
    (1.50, 1.92, "Today,"),
    (2.10, 5.10, "we're launching G P T six point three Astra,"),
    (5.52, 9.16, "built for your hardest projects across professional work and coding."),
    (11.38, 13.26, "It's our best visual model ever."),
    (14.96, 15.44, "In fact,"),
    (15.80, 21.80, "everything you'll see was created by G P T six point three Astra, using code and animation software."),
    (24.40, 29.48, "G P T six point three Astra excels at solving complex problems for businesses,"),
    (29.92, 30.50, "from law,"),
    (30.92, 31.42, "to finance,"),
    (31.98, 32.82, "to data science."),
    (33.38, 36.92, "It's better at keeping track of important details over long projects"),
    (37.45, 40.06, "and connecting information across different sources."),
    (40.62, 43.12, "It's also our best coding model ever,"),
    (43.38, 46.28, "especially for code migration and front-end development,"),
    (46.85, 50.24, "creating websites and apps that are as stylistically creative"),
    (50.60, 51.66, "as they are functional."),
    (52.15, 53.80, "And for the first time ever,"),
    (54.05, 57.30, "the model is able to perceive motion and sound natively,"),
    (59.24, 60.24, "simultaneously,"),
    (61.88, 64.50, "capturing what words alone can miss."),
    (68.36, 70.30, "Its multimodal capabilities,"),
    (70.48, 73.46, "combined with advances in coding and computer use,"),
    (74.95, 79.86, "mean it can bring your ideas to life more accurately and vividly than ever before."),
    (81.05, 84.42, "G P T six point three Astra is also a better collaborator."),
    (84.98, 86.62, "It communicates clearly,"),
    (86.86, 88.62, "uses your context effectively,"),
    (88.96, 90.38, "and gets what you need."),
    (92.95, 94.68, "It's also stronger at engineering,"),
    (95.45, 99.52, "turning ideas into detailed designs that you can continue to refine."),
    (105.24, 105.78, "You see,"),
    (106.26, 111.06, "G P T six point three Astra expands what people can accomplish with A I."),
    (116.95, 118.34, "It's for the things you know,"),
    (118.78, 120.48, "the things you've always wanted to build."),
    (121.70, 122.92, "Just bring your ideas."),
]

# ---- sound-design cue sheet: (name, time s, type, gain dB, params)
#      frame = round(time*24).  Edit times/gains here and re-run (set gain to None to mute a cue).
CUES = [
    ('open_boom',        0.00, 'boom',      -5.0, dict(f0=62, f1=37, decay=1.5)),
    ('space_rumble',     0.00, 'rumble',    -15.5, dict(end=24.9, freq=39.0)),
    ('title_in',         2.95, 'whoosh',    -31.0, dict(rise=0.5, fall=0.9, lo=500, hi=5000)),
    ('sun_flare',        5.10, 'shimmer',   -33.0, dict(dur=2.6, freq=3520)),
    ('wire_morph',       9.30, 'whoosh',    -30.0, dict(rise=0.7, fall=1.2, lo=300, hi=4000)),
    ('cloud_dive',      21.70, 'riser',     -19.0, dict(end=24.32, lo=1200, hi=9500)),
    ('port_reveal',     24.32, 'whoosh',    -27.0, dict(rise=0.05, fall=1.4, lo=200, hi=3000)),
    ('xray_morph',      26.60, 'shimmer',   -32.0, dict(dur=1.2, freq=4186)),
    ('type_contracts',  27.80, 'typing',    -33.0, dict(end=29.00, n=22)),
    ('send_1',          29.15, 'blip',      -31.0, dict(f=988)),
    ('whip_to_chart',   31.00, 'whoosh',    -28.0, dict(rise=0.25, fall=0.5, lo=400, hi=6000)),
    ('type_fuel',       31.60, 'typing',    -33.0, dict(end=33.00, n=24)),
    ('send_2',          33.15, 'blip',      -31.0, dict(f=988)),
    ('whip_to_delays',  35.05, 'whoosh',    -29.0, dict(rise=0.25, fall=0.5, lo=400, hi=6000)),
    ('type_delays',     35.50, 'typing',    -33.0, dict(end=37.00, n=26)),
    ('send_3',          37.15, 'blip',      -31.0, dict(f=988)),
    ('implosion',       42.55, 'riser',     -22.0, dict(end=43.12, lo=1500, hi=11000)),
    ('white_pop',       43.14, 'whoosh',    -25.0, dict(rise=0.02, fall=0.35, lo=3000, hi=12000)),
    ('type_rebuild',    43.55, 'typing',    -32.0, dict(end=45.60, n=34)),
    ('send_4',          45.70, 'blip',      -30.0, dict(f=1175)),
    ('glyph_burst',     45.80, 'whoosh',    -24.0, dict(rise=0.08, fall=1.3, lo=600, hi=9000)),
    ('code_settle',     47.55, 'whoosh',    -29.0, dict(rise=0.3, fall=0.5, lo=500, hi=5000)),
    ('dash_reveal',     48.70, 'whoosh',    -27.0, dict(rise=0.25, fall=0.6, lo=300, hi=5000)),
    ('landing_reveal',  49.90, 'whoosh',    -28.0, dict(rise=0.25, fall=0.6, lo=300, hi=5000)),
    ('code_waves',      51.70, 'whoosh',    -27.0, dict(rise=0.5, fall=1.0, lo=250, hi=3500)),
    ('ocean_bed',       53.60, 'ocean',     -25.0, dict(end=57.5)),
    ('whale_call_1',    56.40, 'whale',     -9.5, dict(dur=1.05, f0=262, f1=306, shape='rise')),
    ('breach_crash',    57.40, 'crash',     -2.5, dict(dur=2.55)),
    ('plunge',          59.85, 'plunge',    -17.0, dict(dur=1.3)),
    ('underwater_bed',  60.00, 'underwater', -23.0, dict(end=68.3, bubbles=10)),
    ('whale_call_2',    63.20, 'whale',     -10.0, dict(dur=1.6, f0=294, f1=238, shape='fall')),
    ('whale_call_3',    64.85, 'whale',     -15.0, dict(dur=1.45, f0=255, f1=206, shape='fall')),
    ('hud_ping',        65.50, 'shimmer',   -34.0, dict(dur=0.6, freq=5920)),
    ('whale_call_4',    67.00, 'whale',     -13.0, dict(dur=1.7, f0=202, f1=292, shape='arc')),
    ('paper_wipe',      67.95, 'whoosh',    -26.0, dict(rise=0.3, fall=0.6, lo=500, hi=7000)),
    ('fish_bubbles_a',  68.40, 'bubbles',   -30.0, dict(end=73.6, n=16)),
    ('type_clay',       71.20, 'typing',    -32.0, dict(end=73.55, n=20)),
    ('send_5',          73.62, 'blip',      -30.0, dict(f=1175)),
    ('clay_morph',      73.75, 'pops',      -26.0, dict(end=74.75, n=9)),
    ('fish_bubbles_b',  74.80, 'bubbles',   -30.0, dict(end=79.6, n=14)),
    ('type_game',       76.00, 'typing',    -32.0, dict(end=79.20, n=22)),
    ('send_6',          79.30, 'blip',      -30.0, dict(f=1175)),
    ('pixelate',        79.70, 'bitcrush',  -26.0, dict(dur=0.5)),
    ('coin_1',          80.57, 'coin',      -27.0, {}),
    ('coin_2',          80.98, 'coin',      -27.0, {}),
    ('coin_3',          81.42, 'coin',      -27.0, {}),
    ('coin_4',          81.85, 'coin',      -27.0, {}),
    ('coin_5',          82.32, 'coin',      -27.0, {}),
    ('coin_6',          82.78, 'coin',      -27.0, {}),
    ('coin_7',          83.22, 'coin',      -27.0, {}),
    ('coin_8',          83.70, 'coin',      -27.0, {}),
    ('coin_9',          84.12, 'coin',      -27.0, {}),
    ('pixel_dissolve',  84.50, 'bitfall',   -27.0, dict(dur=0.45)),
    ('reef_bed',        84.90, 'underwater', -27.0, dict(end=90.2, bubbles=8)),
    ('surface_swell',   88.40, 'rumble',    -15.0, dict(end=91.0, freq=41.0, swell=True)),
    ('surface_breach',  91.03, 'splash',    -15.0, dict(dur=0.75)),
    ('wind_bed',        91.60, 'wind',      -27.5, dict(end=110.9, duck=(97.0, 101.6, 0.28))),
    ('jump',            93.70, 'whoosh',    -24.0, dict(rise=0.35, fall=0.8, lo=250, hi=4000)),
    ('blueprint_in',    97.00, 'whoosh',    -27.0, dict(rise=0.4, fall=0.5, lo=800, hi=7000)),
    ('blueprint_out',  101.55, 'whoosh',    -25.0, dict(rise=0.3, fall=0.7, lo=300, hi=5000)),
    ('tower_pass',     103.00, 'passby',    -15.0, dict(dur=0.7)),
    ('bridge_pass',    105.00, 'passby',    -20.0, dict(dur=0.6)),
    ('arch_dive',      107.25, 'passby',    -11.0, dict(dur=1.0)),
    ('engine',         110.60, 'engine',    -12.5, dict(end=124.9)),
    ('car_passby',     122.00, 'passby',    -9.0, dict(dur=0.7)),
    ('crowd',          122.90, 'crowd',     -17.5, dict(end=125.4)),
    ('rocket_whistle', 124.00, 'whistle',   -24.0, dict(end=125.02)),
    ('firework_boom',  125.04, 'firework',  -1.5, dict(crackle_end=126.5)),
    ('logo_swell',     127.62, 'shimmer',   -34.0, dict(dur=1.4, freq=2093)),
]

# engine fundamental (Hz) over time, and loudness (0..1) — a turbo V6 heard from the chase camera
ENGINE_F0 = [(110.6, 285), (111.5, 355), (112.5, 386), (113.5, 372), (114.1, 338), (114.35, 270), (114.8, 236), (115.5, 256),
             (116.5, 300), (117.3, 336), (118.6, 318), (119.6, 332), (120.5, 326), (121.5, 342), (122.0, 338), (122.35, 262),
             (122.9, 300), (123.4, 372), (124.5, 410), (124.9, 415)]
ENGINE_AMP = [(110.6, 0.0), (111.3, 0.5), (112.0, 0.95), (113.6, 1.0), (114.3, 0.8), (115.0, 0.75), (116.6, 0.9), (117.1, 0.55),
              (117.5, 0.30), (120.3, 0.30), (120.7, 0.85), (121.9, 0.95), (122.5, 0.6), (123.0, 0.8), (124.0, 0.7), (124.9, 0.0)]

# =====================================================================================================
#  DSP helpers
# =====================================================================================================
NOTE_IX = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
def hz(note):
    return 440.0 * 2 ** ((NOTE_IX[note[:-1]] + 12 * (int(note[-1]) + 1) - 69) / 12)
db = lambda x: 10 ** (x / 20)
def rng(seed): return np.random.default_rng(seed)
def tarr(n): return np.arange(n) / SR
def interp(points, t):
    xs, ys = zip(*points); return np.interp(t, xs, ys)
def sos_filt(x, kind, f, order=4):
    f = np.atleast_1d(f) / (SR / 2); f = np.clip(f, 1e-5, 0.999)
    sos = sg.butter(order, f if len(f) > 1 else f[0], kind, output='sos')
    return sg.sosfiltfilt(sos, x, axis=0)
def noise(n, seed, color='white'):
    w = rng(seed).standard_normal(n)
    if color == 'white': return w
    X = np.fft.rfft(w); f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1]
    X *= {'pink': f ** -0.5, 'brown': f ** -1.0}[color]
    y = np.fft.irfft(X, n); return y / (np.std(y) + 1e-12)
def band_noise(n, lo, hi, seed, color='white'):
    return sos_filt(noise(n, seed, color), 'band', [lo, hi])
def smooth_rand(n, rate, seed):
    """slow random control signal in [0,1] (rate = Hz of variation)"""
    m = max(4, int(n / SR * rate) + 4)
    pts = rng(seed).random(m)
    x = np.linspace(0, m - 1, n); i = np.floor(x).astype(int); fr = x - i; fr = fr * fr * (3 - 2 * fr)
    i1 = np.minimum(i + 1, m - 1)
    return pts[i] * (1 - fr) + pts[i1] * fr
def fade(n, a=0.01, r=0.01):
    e = np.ones(n); na, nr = min(n, int(a * SR)), min(n, int(r * SR))
    if na > 1: e[:na] *= 0.5 - 0.5 * np.cos(np.pi * np.arange(na) / na)
    if nr > 1: e[-nr:] *= 0.5 + 0.5 * np.cos(np.pi * np.arange(nr) / nr)
    return e
def pan2(x, p):
    """mono -> stereo, equal power, p in [-1,1]"""
    a = (p + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1)
class Bus:
    def __init__(self): self.b = np.zeros((N, 2))
    def add(self, sig, t, gain=1.0, pan=0.0):
        if sig.ndim == 1: sig = pan2(sig, pan)
        i = int(round(t * SR))
        if i < 0: sig = sig[-i:]; i = 0
        n = min(len(sig), N - i)
        if n > 0: self.b[i:i + n] += sig[:n] * gain
def reverb_ir(seconds, seed, lo=200, hi=6000, predelay=0.012):
    n = int(seconds * SR); t = tarr(n)
    ir = np.stack([band_noise(n, lo, hi, seed), band_noise(n, lo, hi, seed + 1)], axis=1)
    ir *= np.exp(-6.9 * t / seconds)[:, None]
    pd = int(predelay * SR); ir = np.concatenate([np.zeros((pd, 2)), ir])
    return ir / np.sqrt((ir ** 2).sum(axis=0)).mean()
def convolve(x, ir):
    out = np.stack([sg.fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], axis=1)
    return out

# =====================================================================================================
#  MUSIC
# =====================================================================================================
def organ_note(f, dur, vel=1.0, seed=0):
    """soft plateau 'glass organ' block: few harmonics, hard-ish on/off, tiny decay (matches the dark,
    block-shaped ostinato tones: no energy above ~3 kHz)"""
    n = int((dur + 0.045) * SR); t = tarr(n)
    ph = 2 * np.pi * f * t
    s = np.sin(ph) + 0.34 * np.sin(2 * ph + 0.3) + 0.15 * np.sin(3 * ph + 0.7) + 0.06 * np.sin(4 * ph) + 0.025 * np.sin(5 * ph)
    env = np.exp(-t / 1.1) * fade(n, 0.006, 0.045)
    # a hint of mallet 'tick' on the attack
    env = env * (1 + 0.35 * np.exp(-t / 0.012))
    return s * env * vel * (200.0 / (f + 200.0)) ** 0.25

def build_ostinato():
    dry = Bus()
    k0, k1 = slot_of(OSTINATO[0][0]), slot_of(OSTINATO_END)
    r = rng(11)
    for k in range(k0, k1 + 1):
        t = slot_t(k)
        sec = [s for s in OSTINATO if s[0] <= t + 1e-6][-1]
        _, pat, lvl, _lp = sec
        chord = PATTERNS[pat][k % 6]
        g = db(lvl)
        if t < 4.4: g *= np.interp(t, [1.5, 4.4], [0.55, 1.0])
        last = k >= k1 - 1
        for j, nname in enumerate(chord):
            f = hz(nname)
            vel = (0.9 + 0.2 * r.random()) * (0.85 if j else 1.0)
            dur = SLOT * (4.0 if last else 1.0)
            sig = organ_note(f, dur, vel, k * 7 + j)
            if last: sig *= np.exp(-tarr(len(sig)) / 0.55)
            # interlocking stereo: alternate slots lean left / right, top voice a little wider
            p = (0.34 if k % 2 else -0.34) * (1.0 if j == len(chord) - 1 else 0.55)
            dry.add(sig, t, g * 0.5, p)
    x = dry.b
    # section-dependent lowpass (underwater passage is muffled): crossfade between filtered copies
    tt = tarr(N)
    out = np.zeros_like(x)
    cuts = sorted(set(s[3] for s in OSTINATO))
    filt = {c: sos_filt(x, 'low', c, 4) for c in cuts}
    cut_t = np.array([s[0] for s in OSTINATO]); cut_v = [s[3] for s in OSTINATO]
    for c in cuts:
        w = np.zeros(N)
        for i, (st, v) in enumerate(zip(cut_t, cut_v)):
            en = cut_t[i + 1] if i + 1 < len(cut_t) else DUR
            if v == c: w += np.clip((tt - st) / 0.25 + 0.5, 0, 1) * np.clip((en - tt) / 0.25 + 0.5, 0, 1)
        out += filt[c] * np.minimum(w, 1.0)[:, None]
    # intro rising run (quiet → crescendo)
    intro = Bus()
    for i, (nm, t) in enumerate(INTRO_ARP):
        intro.add(organ_note(hz(nm), SLOT * 1.6, 1.0, 900 + i) * np.exp(-tarr(int((SLOT * 1.6 + 0.045) * SR)) / 0.35), t, 0.5 * db(-17 + 3.2 * i), (-0.3, 0.3)[i % 2])
    out += sos_filt(intro.b, 'low', 3200, 4)
    # space: short dotted-8th ping-pong echo + plate reverb
    d = int(SLOT * 1.5 * SR)
    echo = np.zeros_like(out); echo[d:, 0] = out[:-d, 1] * 0.22; echo[d:, 1] = out[:-d, 0] * 0.22
    wet = convolve(out + echo, reverb_ir(1.9, 21, 300, 4200))
    return out + echo * 0.8 + wet * 0.30

def build_bass():
    t = tarr(N)
    f = np.zeros(N)
    times = [b[0] for b in BASS]; freqs = [hz(b[1]) for b in BASS]
    idx = np.searchsorted(times, t, side='right') - 1
    f = np.array(freqs)[np.clip(idx, 0, len(freqs) - 1)]
    # 90 ms portamento between drone notes
    k = int(0.09 * SR); win = np.hanning(2 * k + 1); win /= win.sum()
    f = np.convolve(np.pad(f, k, mode='edge'), win, mode='valid')
    amp = np.clip((t - 6.55) / 0.7, 0, 1) * np.clip((BASS_END - t) / 1.6, 0, 1)
    # gentle half-bar swell (pulse period = 4 slots ≈ 1.05 s) — measured as the only bass rhythm
    pulse = 1 - 0.26 * (0.5 - 0.5 * np.cos(2 * np.pi * (t - GRID0) / (4 * SLOT)))
    out = np.zeros((N, 2))
    for c, det in enumerate((-2.5, 2.5)):
        ph = 2 * np.pi * np.cumsum(f * 2 ** (det / 1200)) / SR
        s = np.sin(ph) + 0.50 * np.sin(2 * ph) + 0.28 * np.sin(3 * ph + 0.4) + 0.14 * np.sin(4 * ph) + 0.07 * np.sin(5 * ph)
        out[:, c] = s
    mono = out.mean(axis=1, keepdims=True)
    out = 0.75 * mono + 0.25 * out
    out = sos_filt(out, 'low', 330, 4) * (amp * pulse)[:, None]
    # final low B♭1 under the logo
    tail = np.sin(2 * np.pi * hz('A#1') * t) * np.clip((t - 126.3) / 0.4, 0, 1) * np.clip((129.1 - t) / 2.2, 0, 1) ** 1.5
    out += tail[:, None] * 0.9
    return out * 0.30

# =====================================================================================================
#  NARRATION (Kokoro TTS, time-fitted per phrase)
# =====================================================================================================
def trim_silence(x, thr=0.012):
    e = np.abs(sg.sosfiltfilt(sg.butter(2, 60 / (24000 / 2), 'high', output='sos'), x))
    w = np.convolve(e, np.ones(240) / 240, mode='same')
    idx = np.where(w > thr * w.max() * 4 + 1e-4)[0]
    if len(idx) == 0: return x
    a = max(0, idx[0] - 120); b = min(len(x), idx[-1] + 480)
    return x[a:b]

def tts_phrases(use_cache=True):
    key = hashlib.sha1(json.dumps([VOICE, NARRATION], sort_keys=True).encode()).hexdigest()[:12]
    cpath = os.path.join(CACHE, f'vo_{key}.npz')
    if use_cache and os.path.exists(cpath):
        z = np.load(cpath); return [z[f'p{i}'] for i in range(len(NARRATION))]
    from kokoro_onnx import Kokoro
    k = Kokoro(os.path.join(HERE, 'assets/tts/kokoro-v1.0.onnx'), os.path.join(HERE, 'assets/tts/voices-v1.0.bin'))
    out = []
    for i, (a, b, text) in enumerate(NARRATION):
        target = b - a
        s, sr = k.create(text, voice=VOICE, speed=1.0, lang='en-us'); assert sr == 24000
        d = len(trim_silence(s)) / sr
        best = None
        speed = float(np.clip(d / target, 0.55, 1.6))
        for _ in range(3):  # refine speed until the trimmed phrase fits its window
            s, sr = k.create(text, voice=VOICE, speed=speed, lang='en-us')
            st = trim_silence(s); d = len(st) / sr
            if best is None or abs(d - target) < abs(best[1] - target): best = (st, d, speed)
            if abs(d - target) / target < 0.02: break
            speed = float(np.clip(speed * d / target, 0.5, 1.8))
        st, d, speed = best
        print(f'  vo {i:2d} [{a:6.2f}-{b:6.2f}] target {target:4.2f}s got {d:4.2f}s speed {speed:.2f}  "{text[:40]}"')
        out.append(st.astype(np.float32))
    np.savez_compressed(cpath, **{f'p{i}': p for i, p in enumerate(out)})
    return out

def build_vo(use_cache=True):
    phrases = tts_phrases(use_cache)
    bus = np.zeros(N)
    for (a, b, text), p in zip(NARRATION, phrases):
        x = sg.resample_poly(p.astype(np.float64), 2, 1)       # 24k -> 48k
        target = int((b - a) * SR)
        if abs(len(x) - target) / target > 0.015:              # residual micro-fit (≤ a few %): plain resample
            ratio = target / len(x)
            if 0.94 < ratio < 1.06: x = sg.resample(x, target)
        x *= fade(len(x), 0.004, 0.03)
        i = int(a * SR); n = min(len(x), N - i); bus[i:i + n] += x[:n]
    # voice chain: HPF, presence lift, gentle compression, tiny room
    v = sos_filt(bus, 'high', 85, 2)
    v = v + 0.25 * sos_filt(v, 'band', [2500, 6500], 2)
    env = np.sqrt(sg.sosfiltfilt(sg.butter(1, 12 / (SR / 2), 'low', output='sos'), v ** 2).clip(1e-9))
    thr = np.percentile(env[env > 1e-3], 55) if (env > 1e-3).any() else 1
    gain = np.where(env > thr, (thr / env) ** 0.45, 1.0)
    v = v * gain
    act = env > 0.15 * thr
    rms = np.sqrt((v[act] ** 2).mean()) if act.any() else 1.0
    v = v / rms * db(-17.2)
    st = np.stack([v, v], axis=1)
    room = convolve(st, reverb_ir(0.35, 31, 300, 5000, 0.004))
    return st + 0.06 * room, env / (thr + 1e-9)

# =====================================================================================================
#  SOUND DESIGN
# =====================================================================================================
def fx_boom(p, seed):
    n = int((p.get('decay', 1.5) * 2.2) * SR); t = tarr(n)
    f = p['f1'] + (p['f0'] - p['f1']) * np.exp(-t / 0.18)
    s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / p['decay'])
    th = sos_filt(noise(n, seed, 'brown'), 'low', 160, 4) * np.exp(-t / 0.35) * 0.5
    return pan2((s + th) * fade(n, 0.004, 0.2), 0)

def fx_rumble(p, t0, seed):
    n = int((p['end'] - t0) * SR); t = tarr(n)
    f = p.get('freq', 39.0)
    s = np.sin(2 * np.pi * f * t + 0.8 * np.sin(2 * np.pi * 0.13 * t)) * (0.75 + 0.25 * smooth_rand(n, 1.5, seed))
    nz = sos_filt(noise(n, seed + 1, 'brown'), 'band', [24, 64], 4); nz /= np.std(nz) + 1e-9
    x = s + 0.45 * nz
    if p.get('swell'): env = (t / t[-1]) ** 2.2 * fade(n, 0.2, 0.12)
    else: env = fade(n, 0.9, 1.2)
    w = 0.12 * smooth_rand(n, 0.4, seed + 2)
    return np.stack([x * env * (1 + w), x * env * (1 - w)], axis=1)

def fx_whoosh(p, seed):
    rise, fall = p['rise'], p['fall']; n = int((rise + fall) * SR); t = tarr(n)
    env = np.where(t < rise, (t / rise) ** 2.2, np.exp(-(t - rise) / (fall * 0.32)))
    w = noise(n, seed, 'pink')
    lo = sos_filt(w, 'band', [p['lo'], (p['lo'] * p['hi']) ** 0.5], 2)
    hi = sos_filt(w, 'band', [(p['lo'] * p['hi']) ** 0.5, p['hi']], 2)
    mixv = np.clip(t / (rise + 1e-6), 0, 1) * np.clip(1.3 - (t - rise) / fall, 0, 1)   # brightens toward the peak
    x = (lo * (1 - 0.6 * mixv) + hi * (0.25 + 0.95 * mixv)) * env
    x /= np.abs(x).max() + 1e-9
    sweep = np.linspace(-0.7, 0.7, n) * (1 if seed % 2 else -1)
    a = (sweep + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], axis=1) * fade(n, 0.003, 0.05)[:, None]

def fx_riser(p, t0, seed):
    n = int((p['end'] - t0) * SR); t = tarr(n); u = t / t[-1]
    w = np.stack([noise(n, seed), noise(n, seed + 5)], axis=1)
    air = sos_filt(w, 'band', [p['lo'], p['hi']], 2)
    body = sos_filt(w, 'band', [280, 1300], 2)
    env = (0.04 + 0.96 * u ** 2.4) * fade(n, 0.25, 0.07)
    x = air * env[:, None] + 0.5 * body * (u ** 1.6 * fade(n, 0.25, 0.09))[:, None]
    return x / (np.abs(x).max() + 1e-9)

def fx_shimmer(p, seed):
    n = int(p['dur'] * SR); t = tarr(n); f = p['freq']
    x = sum(np.sin(2 * np.pi * f * r * t + i) * a for i, (r, a) in enumerate([(1, 1), (1.4983, 0.6), (2.0, 0.4), (2.9966, 0.2)]))
    trem = 0.6 + 0.4 * np.sin(2 * np.pi * 23 * t)
    env = np.sin(np.pi * np.clip(t / t[-1], 0, 1)) ** 1.5
    return pan2(x * trem * env / 2.2, 0.25 * (1 if seed % 2 else -1))

def fx_typing(p, t0, seed):
    r = rng(seed); dur = p['end'] - t0; n = int((dur + 0.1) * SR); out = np.zeros((n, 2))
    times = np.sort(r.random(p['n'])) * dur * 0.97
    times = np.linspace(0, dur * 0.97, p['n']) * 0.65 + times * 0.35          # mostly even cadence, human jitter
    for i, tk in enumerate(times):
        m = int(0.028 * SR); tt = tarr(m)
        click = band_noise(m, 2600, 7500, seed * 131 + i) * np.exp(-tt / 0.0028)
        body = np.sin(2 * np.pi * (1050 + 380 * r.random()) * tt) * np.exp(-tt / 0.006) * 0.5
        s = (click / (np.abs(click).max() + 1e-9) + body) * (0.6 + 0.4 * r.random())
        j = int(tk * SR); out[j:j + m] += pan2(s, 0.25 * (r.random() - 0.5))
    return out

def fx_blip(p, seed):
    n = int(0.16 * SR); t = tarr(n); f = p['f']
    x = (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.5 * t) * (t > 0.045)) * np.exp(-t / 0.05) * fade(n, 0.003, 0.02)
    return pan2(x, 0.1)

def fx_ocean(p, t0, seed):
    n = int((p['end'] - t0) * SR); t = tarr(n)
    w = np.stack([noise(n, seed, 'pink'), noise(n, seed + 3, 'pink')], axis=1)
    x = sos_filt(w, 'band', [180, 3800], 2)
    surge = 0.45 + 0.55 * (0.5 + 0.5 * np.sin(2 * np.pi * t / 2.9 - 1.2)) * (0.6 + 0.4 * smooth_rand(n, 0.7, seed))
    x = x * (surge * fade(n, 1.0, 0.25))[:, None]
    return x / (np.abs(x).max() + 1e-9)

def fx_whale(p, seed):
    """humpback-like moan: gliding fundamental with pulsation, harmonics and a breathy band; long wet tail"""
    dur = p['dur']; n = int(dur * SR); t = tarr(n); u = t / t[-1]
    if p['shape'] == 'rise': f = p['f0'] + (p['f1'] - p['f0']) * u ** 1.6
    elif p['shape'] == 'fall': f = p['f0'] + (p['f1'] - p['f0']) * (1 - (1 - u) ** 1.8) + 10 * np.sin(np.pi * u)
    else: f = p['f0'] + (p['f1'] - p['f0']) * np.sin(np.pi * u * 0.62) ** 1.3 / np.sin(np.pi * 0.62) ** 1.3
    f = f * (1 + 0.006 * np.sin(2 * np.pi * 5.3 * t + seed))
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) + 0.42 * np.sin(2 * ph + 0.5) + 0.22 * np.sin(3 * ph + 1.1) + 0.10 * np.sin(4 * ph) + 0.16 * np.sin(0.5 * ph)
    pul = 1 - 0.22 * (0.5 + 0.5 * np.sin(2 * np.pi * (7.5 + 2.5 * u) * t))
    env = np.sin(np.pi * np.clip(u, 0, 1)) ** 0.55 * fade(n, 0.09, 0.22)
    breath = band_noise(n, 180, 520, seed + 9) * 0.35
    y = (x * pul + breath) * env
    st = pan2(y, 0.15 * (1 if seed % 2 else -1))
    st = np.concatenate([st, np.zeros((int(2.2 * SR), 2))])
    wet = convolve(st, reverb_ir(2.4, 41 + seed % 5, 120, 2600, 0.03))
    return st * 0.9 + wet * 0.55

def fx_crash(p, seed):
    """forty tonnes of whale hitting the sea: sub drop + low roar + white-water wash"""
    dur = p['dur']; n = int((dur + 0.9) * SR); t = tarr(n)
    f = 36 + 22 * np.exp(-t / 0.3)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(t / 0.06, 0, 1) * np.exp(-np.clip(t - 1.5, 0, None) / 0.55)
    sub *= 0.85 + 0.15 * np.sin(2 * np.pi * 2.3 * t)
    w = np.stack([noise(n, seed, 'brown'), noise(n, seed + 1, 'brown')], axis=1)
    roar = sos_filt(w, 'band', [45, 480], 2); roar /= np.std(roar) + 1e-9
    envr = np.clip(t / 0.12, 0, 1) * (0.75 + 0.25 * smooth_rand(n, 3.0, seed + 2)) * np.exp(-np.clip(t - (dur - 0.75), 0, None) / 0.22)
    wp = np.stack([noise(n, seed + 3, 'pink'), noise(n, seed + 4, 'pink')], axis=1)
    wash = sos_filt(wp, 'band', [350, 5200], 2); wash /= np.std(wash) + 1e-9
    envw = (np.clip(t / 0.25, 0, 1) ** 0.7) * (0.55 + 0.45 * np.exp(-t / 1.1)) * (0.7 + 0.3 * smooth_rand(n, 5.0, seed + 5)) * np.exp(-np.clip(t - (dur - 0.6), 0, None) / 0.16)
    x = sub[:, None] * 1.0 + roar * envr[:, None] * 0.62 + wash * envw[:, None] * 0.30
    x *= fade(n, 0.01, 0.3)[:, None]
    return x / (np.abs(x).max() + 1e-9)

def fx_plunge(p, seed):
    """surface noise swallowed by a closing lowpass as the camera goes under"""
    n = int(p['dur'] * SR); t = tarr(n); u = t / t[-1]
    w = noise(n, seed, 'pink')
    bands = [(2500, 8000), (800, 2500), (250, 800), (60, 250)]
    x = np.zeros(n)
    for i, (lo, hi) in enumerate(bands):
        x += sos_filt(w, 'band', [lo, hi], 2) * np.clip(1 - u * (4.5 - i * 1.1), 0, 1) * (1 + i * 0.5)
    x *= np.exp(-u * 2.2) * fade(n, 0.01, 0.2)
    return pan2(x / (np.abs(x).max() + 1e-9), 0)

def bubble(seed):
    r = rng(seed); d = 0.035 + 0.07 * r.random(); n = int(d * SR); t = tarr(n)
    f0 = 380 + 900 * r.random(); f = f0 * (1 + 1.1 * (t / d) ** 1.5)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * t / d) ** 0.8 * (0.4 + 0.6 * r.random())

def fx_bubbles(p, t0, seed, count=None):
    r = rng(seed); dur = p['end'] - t0; n = int((dur + 0.2) * SR); out = np.zeros((n, 2))
    for i in range(count or p['n']):
        tk = r.random() * dur
        for j in range(r.integers(1, 4)):                       # little runs of 1-3 bloops
            b = bubble(seed * 977 + i * 13 + j); k = int((tk + j * (0.05 + 0.04 * r.random())) * SR)
            if k + len(b) < n: out[k:k + len(b)] += pan2(b, 1.4 * (r.random() - 0.5))
    return out

def fx_underwater(p, t0, seed):
    n = int((p['end'] - t0) * SR)
    w = np.stack([noise(n, seed, 'brown'), noise(n, seed + 1, 'brown')], axis=1)
    x = sos_filt(w, 'band', [28, 210], 2); x /= np.std(x) + 1e-9
    x *= (0.6 + 0.4 * smooth_rand(n, 0.5, seed + 2))[:, None] * fade(n, 0.5, 0.6)[:, None]
    bub = fx_bubbles(dict(end=p['end']), t0, seed + 3, count=p.get('bubbles', 8))[:n]
    bub = sos_filt(bub, 'low', 1800, 2)
    return x * 0.5 + bub * 0.22

def fx_pops(p, t0, seed):
    r = rng(seed); dur = p['end'] - t0; n = int((dur + 0.2) * SR); out = np.zeros((n, 2))
    for i, tk in enumerate(np.linspace(0, dur, p['n'])):
        m = int(0.07 * SR); t = tarr(m); f = (330 - 12 * i) * (1 - 0.45 * t / 0.07)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.018) + 0.3 * band_noise(m, 1500, 5000, seed + i) * np.exp(-t / 0.004)
        k = int((tk + 0.015 * r.random()) * SR); out[k:k + m] += pan2(s, 0.8 * (r.random() - 0.5))
    return out

def square(f, n, duty=0.5):
    ph = (np.cumsum(np.broadcast_to(f, (n,))) / SR) % 1.0
    x = np.where(ph < duty, 1.0, -1.0)
    return sos_filt(x, 'low', 9000, 2)

def fx_coin(seed):
    """8-bit pickup: B5 → E6 on a 50 % pulse wave"""
    n1, n2 = int(0.07 * SR), int(0.30 * SR)
    a = square(hz('B5'), n1) * fade(n1, 0.002, 0.004)
    b = square(hz('E6'), n2) * np.exp(-tarr(n2) / 0.085) * fade(n2, 0.002, 0.03)
    return pan2(np.concatenate([a, b]) * 0.5, 0.2 * (1 if seed % 2 else -1))

def fx_bitcrush(p, seed):
    n = int(p['dur'] * SR); t = tarr(n); u = t / t[-1]
    steps = np.floor(u * 10); f = 180 * 2 ** (steps * 3 / 12)                 # stepped rising arpeggio
    x = square(f, n, 0.25) * fade(n, 0.004, 0.03) * (0.4 + 0.6 * u)
    return pan2(x * 0.5, 0)

def fx_bitfall(p, seed):
    n = int(p['dur'] * SR); t = tarr(n); u = t / t[-1]
    steps = np.floor(u * 9); f = 1568 * 2 ** (-steps * 2 / 12)
    x = square(f, n, 0.5) * (1 - u) ** 0.8 * fade(n, 0.003, 0.03)
    nz = band_noise(n, 3000, 9000, seed) * (1 - u) * 0.3
    return pan2((x + nz) * 0.5, 0)

def fx_splash(p, seed):
    dur = p['dur']; n = int((dur + 0.5) * SR); t = tarr(n)
    w = np.stack([noise(n, seed, 'pink'), noise(n, seed + 1, 'pink')], axis=1)
    x = sos_filt(w, 'band', [320, 9000], 2); x /= np.std(x) + 1e-9
    env = np.clip(t / 0.03, 0, 1) * np.exp(-t / (dur * 0.42)) * (0.75 + 0.25 * smooth_rand(n, 12, seed + 2))
    thump = np.sin(2 * np.pi * np.cumsum(48 + 40 * np.exp(-t / 0.08)) / SR) * np.exp(-t / 0.22)
    y = x * env[:, None] * 0.55 + thump[:, None] * 0.7
    return y / (np.abs(y).max() + 1e-9)

def fx_wind(p, t0, seed):
    n = int((p['end'] - t0) * SR); t = tarr(n) + t0
    w = np.stack([noise(n, seed, 'pink'), noise(n, seed + 1, 'pink')], axis=1)
    lo = sos_filt(w, 'band', [220, 900], 2); mid = sos_filt(w, 'band', [900, 3200], 2)
    g1 = 0.5 + 0.5 * smooth_rand(n, 0.9, seed + 2); g2 = smooth_rand(n, 1.7, seed + 3) ** 1.5
    x = lo * g1[:, None] + 0.8 * mid * g2[:, None]
    env = fade(n, 0.5, 0.5)
    if p.get('duck'):
        a, b, lvl = p['duck']; d = 1 - (1 - lvl) * np.clip((t - a) / 0.35, 0, 1) * np.clip((b - t) / 0.35, 0, 1); env = env * d
    # the dive toward the track gets louder
    env = env * (1 + 0.8 * np.clip((t - 106.0) / 3.5, 0, 1))
    x = x * env[:, None]
    return x / (np.percentile(np.abs(x), 99.9) + 1e-9)

def fx_passby(p, seed):
    """air displaced by something big going past: doppler-dropping noise band + sub thump"""
    dur = p['dur']; n = int((dur * 2.2) * SR); t = tarr(n); tc = dur * 0.9
    env = np.exp(-((t - tc) / (dur * 0.36)) ** 2)
    w = noise(n, seed, 'pink')
    hi = sos_filt(w, 'band', [700, 4200], 2); lo = sos_filt(w, 'band', [70, 420], 2)
    xf = np.clip((t - tc) / (dur * 0.5) + 0.5, 0, 1)                         # bright approaching, dark leaving
    x = (hi / (np.std(hi) + 1e-9) * (1 - xf) * 0.6 + lo / (np.std(lo) + 1e-9) * (0.5 + xf) * 1.0) * env
    sub = np.sin(2 * np.pi * np.cumsum(58 - 18 * np.clip((t - tc) / dur + 0.5, 0, 1)) / SR) * env ** 1.5 * 1.1
    y = x + sub
    pan = np.clip((t - tc) / dur, -1, 1) * 0.8 * (1 if seed % 2 else -1); a = (pan + 1) * np.pi / 4
    y = np.stack([y * np.cos(a), y * np.sin(a)], axis=1)
    return y / (np.abs(y).max() + 1e-9)

def fx_engine(p, t0, seed):
    n = int((p['end'] - t0) * SR); t = tarr(n) + t0
    f0 = interp(ENGINE_F0, t)
    # smooth the breakpoint curve and add a little rev flutter
    k = int(0.05 * SR); win = np.hanning(2 * k + 1); win /= win.sum(); f0 = np.convolve(np.pad(f0, k, mode='edge'), win, mode='valid')
    f0 = f0 * (1 + 0.004 * np.sin(2 * np.pi * 11 * t) + 0.006 * (smooth_rand(n, 6, seed) - 0.5))
    ph = 2 * np.pi * np.cumsum(f0) / SR
    x = np.zeros(n)
    r = rng(seed)
    for h in range(1, 22):
        fh = f0 * h
        # formant shaping: strong fundamental + 2nd, a nasal band near 1.3 k and a rasp band near 2.4 k
        a = (1.0 / h ** 0.85) * (1 + 1.6 * np.exp(-((fh - 700) / 260) ** 2) + 1.1 * np.exp(-((fh - 1350) / 420) ** 2) + 0.8 * np.exp(-((fh - 2400) / 600) ** 2))
        a = a * (fh < 6000)
        x += a * np.sin(h * ph + r.random() * 6.283)
    # half-order roughness (firing pulses) + exhaust noise
    x *= 1 + 0.25 * np.sin(0.5 * ph) + 0.12 * np.sin(1.5 * ph + 1.0)
    rasp = band_noise(n, 900, 5200, seed + 7) * (0.6 + 0.4 * np.sin(ph * 0.5) ** 2)
    x = x / (np.std(x) + 1e-9) + 0.42 * rasp / (np.std(rasp) + 1e-9)
    amp = interp(ENGINE_AMP, t)
    x = np.tanh(x * 0.9) * amp
    st = np.stack([x, x], axis=1)
    w = 0.10 * (smooth_rand(n, 0.8, seed + 8) - 0.5)
    st[:, 0] *= 1 + w; st[:, 1] *= 1 - w
    wet = convolve(st, reverb_ir(0.9, 53, 200, 4500, 0.01))            # street-canyon slap
    road = np.stack([band_noise(n, 150, 2200, seed + 9, 'pink'), band_noise(n, 150, 2200, seed + 10, 'pink')], axis=1)
    road = road / (np.std(road) + 1e-9) * (np.clip(amp, 0, 1) ** 0.5)[:, None] * 0.16   # tyre hiss / spray on wet tarmac
    return st * 0.8 + wet * 0.35 + road

def fx_crowd(p, t0, seed):
    n = int((p['end'] - t0) * SR); t = tarr(n); u = t / t[-1]
    out = np.zeros((n, 2))
    for i in range(14):                                                      # many 'voices': narrow vowel-ish noise bands, wobbling
        fc = 520 * 2 ** (rng(seed + i).random() * 2.3)
        b = band_noise(n, fc * 0.82, fc * 1.22, seed + 20 + i)
        b = b / (np.std(b) + 1e-9) * (0.35 + 0.65 * smooth_rand(n, 2.5, seed + 40 + i))
        out += pan2(b, 1.6 * (rng(seed + 60 + i).random() - 0.5))
    hiss = np.stack([band_noise(n, 2500, 7000, seed + 90), band_noise(n, 2500, 7000, seed + 91)], axis=1)
    out = out / 14 ** 0.5 + 0.35 * hiss / (np.std(hiss) + 1e-9)
    env = np.clip(u / 0.45, 0, 1) ** 1.4 * np.clip((1 - u) / 0.22, 0, 1)
    return out * env[:, None] / (np.percentile(np.abs(out), 99.9) + 1e-9)

def fx_whistle(p, t0, seed):
    n = int((p['end'] - t0) * SR); t = tarr(n); u = t / t[-1]
    f = 1500 + 1900 * u ** 0.7 + 40 * np.sin(2 * np.pi * 17 * t)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * (0.3 + 0.7 * u)
    fizz = band_noise(n, 4500, 12000, seed) * (0.5 + 0.5 * smooth_rand(n, 30, seed + 1)) * 0.8
    y = (x * 0.6 + fizz) * fade(n, 0.05, 0.03) * (0.5 + 0.5 * u)
    return pan2(y / (np.abs(y).max() + 1e-9), 0.05)

def fx_firework(p, t0, seed):
    tail = 4.3; n = int(tail * SR); t = tarr(n); r = rng(seed)
    f = 33 + 30 * np.exp(-t / 0.12)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(t / 0.004, 0, 1) * np.exp(-t / 0.95)
    w = np.stack([noise(n, seed, 'brown'), noise(n, seed + 1, 'brown')], axis=1)
    body = sos_filt(w, 'band', [40, 600], 2); body = body / (np.std(body) + 1e-9) * np.exp(-t / 0.42)[:, None]
    crack = np.stack([noise(n, seed + 2), noise(n, seed + 3)], axis=1) * np.exp(-t / 0.035)[:, None]
    crack = sos_filt(crack, 'band', [300, 9000], 2)
    x = sub[:, None] * 1.0 + body * 0.75 + crack / (np.abs(crack).max() + 1e-9) * 0.9
    # crackle: dozens of tiny pops thinning out
    cdur = p['crackle_end'] - t0
    npop = 130
    for i in range(npop):
        tk = 0.10 + cdur * r.random() ** 1.7
        m = int((0.003 + 0.006 * r.random()) * SR)
        pop = band_noise(max(m, 64), 1800, 9000, seed + 100 + i)[:m] * np.exp(-np.arange(m) / (m * 0.3))
        g = (0.25 + 0.75 * r.random()) * (1 - tk / (cdur + 0.3)) * 0.42
        k = int(tk * SR); x[k:k + m] += pan2(pop / (np.abs(pop).max() + 1e-9) * g, 1.6 * (r.random() - 0.5))
    wet = convolve(x, reverb_ir(2.6, 71, 80, 5000, 0.02))                  # the bang rolls around the city
    y = x + 0.5 * wet
    return y / (np.abs(y).max() + 1e-9)

def build_sfx():
    bus = Bus()
    for i, (name, t0, kind, g, p) in enumerate(CUES):
        if g is None: continue
        seed = 1000 + 37 * i
        if kind == 'boom': s = fx_boom(p, seed)
        elif kind == 'rumble': s = fx_rumble(p, t0, seed)
        elif kind == 'whoosh': s = fx_whoosh(p, seed); t0 = t0 - p['rise']        # cue time = whoosh peak
        elif kind == 'riser': s = fx_riser(p, t0, seed)
        elif kind == 'shimmer': s = fx_shimmer(p, seed)
        elif kind == 'typing': s = fx_typing(p, t0, seed)
        elif kind == 'blip': s = fx_blip(p, seed)
        elif kind == 'ocean': s = fx_ocean(p, t0, seed)
        elif kind == 'whale': s = fx_whale(p, seed)
        elif kind == 'crash': s = fx_crash(p, seed)
        elif kind == 'plunge': s = fx_plunge(p, seed)
        elif kind == 'underwater': s = fx_underwater(p, t0, seed)
        elif kind == 'bubbles': s = fx_bubbles(p, t0, seed)
        elif kind == 'pops': s = fx_pops(p, t0, seed)
        elif kind == 'coin': s = fx_coin(seed)
        elif kind == 'bitcrush': s = fx_bitcrush(p, seed)
        elif kind == 'bitfall': s = fx_bitfall(p, seed)
        elif kind == 'splash': s = fx_splash(p, seed)
        elif kind == 'wind': s = fx_wind(p, t0, seed)
        elif kind == 'passby': s = fx_passby(p, seed); t0 = t0 - p['dur'] * 0.9    # cue time = closest approach
        elif kind == 'engine': s = fx_engine(p, t0, seed)
        elif kind == 'crowd': s = fx_crowd(p, t0, seed)
        elif kind == 'whistle': s = fx_whistle(p, t0, seed)
        elif kind == 'firework': s = fx_firework(p, t0, seed)
        else: raise ValueError(kind)
        bus.add(s, t0, db(g))
    return bus.b

# =====================================================================================================
#  MIX + MASTER
# =====================================================================================================
def limiter(x, ceiling=0.89, look=0.004, rel=0.12):
    pk = np.abs(x).max(axis=1)
    k = int(look * SR)
    pk = np.maximum.reduce([np.roll(pk, s) for s in range(-k, k + 1, max(1, k // 6))])
    g = np.minimum(1.0, ceiling / (pk + 1e-9))
    # smooth: instant attack (already looked ahead), exponential release
    a = np.exp(-1 / (rel * SR)); out = np.empty_like(g); cur = 1.0
    # vectorised-ish release via minimum filter cascade
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = minimum_filter1d(g, size=2 * k + 1)
    g = uniform_filter1d(g, size=k + 1)
    return x * g[:, None]

def lufs(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'], capture_output=True, text=True)
    js = r.stderr[r.stderr.rfind('{'):r.stderr.rfind('}') + 1]
    return json.loads(js)

def main():
    use_cache = '--no-cache' not in sys.argv
    print('building narration…'); vo, vo_env = build_vo(use_cache); print(f'  {time.time() - T0:.1f}s')
    print('building music…')
    ost = build_ostinato() * GAIN['ostinato']
    bass = build_bass() * GAIN['bass']
    print(f'  {time.time() - T0:.1f}s')
    print('building sound design…'); sfx = build_sfx() * GAIN['sfx']; print(f'  {time.time() - T0:.1f}s')
    vo = vo * GAIN['vo']
    # light ducking of the music bed under the voice (≈ -1.5 dB)
    act = sg.sosfiltfilt(sg.butter(1, 3 / (SR / 2), 'low', output='sos'), (vo_env > 0.2).astype(float)).clip(0, 1)
    duck = 1 - 0.16 * act
    music = (ost * 0.42 + bass * 1.0) * duck[:, None]
    # global fades: nothing before 0, silence by the last frame
    t = tarr(N)
    endfade = np.clip((DUR - 0.03 - t) / 1.1, 0, 1) ** 1.2
    music *= endfade[:, None]; sfx *= endfade[:, None]
    mix = music + sfx + vo
    mix = sos_filt(mix, 'high', 22, 2)
    # pre-master: bring to roughly -14 LUFS by RMS proxy, then catch peaks
    rms = np.sqrt((mix ** 2).mean()); mix_g = db(-17.5) / rms
    pre = limiter(mix * mix_g, ceiling=db(-1.6))
    tmp = os.path.join(OUT, '_premaster.wav'); sf.write(tmp, pre, SR, subtype='FLOAT')
    m = lufs(tmp)
    print('  premaster:', {k: m[k] for k in ('input_i', 'input_tp', 'input_lra')})
    # final loudness: ffmpeg loudnorm, linear two-pass (measured values fed back) → -14 LUFS / -1 dBTP
    final = os.path.join(OUT, 'mix.wav')
    af = (f"loudnorm=I=-14:TP=-1:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
          f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true:print_format=summary")
    subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-y', '-i', tmp, '-af', af, '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_s24le', final], capture_output=True, text=True, check=True)
    y, sr = sf.read(final)
    # loudnorm can pad/trim by a few samples: force the exact frame-locked length
    if len(y) != N: y = np.pad(y, ((0, max(0, N - len(y))), (0, 0)))[:N]
    y[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))[:, None]
    sf.write(final, y, SR, subtype='PCM_24')
    os.remove(tmp)
    g_final = db(float(lufs(final)['input_i']) - float(m['input_i'])) * mix_g
    sf.write(os.path.join(OUT, 'music.wav'), np.clip(music * g_final, -1, 1), SR, subtype='PCM_24')
    sf.write(os.path.join(OUT, 'sfx.wav'), np.clip(sfx * g_final, -1, 1), SR, subtype='PCM_24')
    sf.write(os.path.join(OUT, 'vo.wav'), np.clip(vo * g_final, -1, 1), SR, subtype='PCM_24')
    r = lufs(final)
    print(f"mix.wav: {len(y)} samples = {len(y) / SR:.6f} s | I={r['input_i']} LUFS  TP={r['input_tp']} dBTP  LRA={r['input_lra']} | built in {time.time() - T0:.1f}s")

if __name__ == '__main__':
    main()
