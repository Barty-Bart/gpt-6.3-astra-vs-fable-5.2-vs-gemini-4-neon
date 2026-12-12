"""K3 sound edit. Times use native frame numbers at 30 fps."""

import math
from timing import KEY_FRAMES, LANDING, TICKS
from functools import lru_cache
import numpy as np
from scipy import signal
import soundfile as sf

sr = 48000
mix = np.zeros((15 * sr, 2))
rng = np.random.default_rng(33)


def filt(x, freq, kind="lowpass", order=2):
    return signal.sosfilt(
        signal.butter(order, freq, btype=kind, fs=sr, output="sos"), x, axis=0
    )


def put(frame, x, level, pan=0):
    if x.ndim == 1:
        x = x[:, None]
    x = x / max(abs(x).max(), 1e-10)
    t = round(frame * sr / 30)
    a = max(0, -t)
    b = min(len(x), len(mix) - t)
    if b > a:
        mix[a + t : b + t] += x[a:b] * level * np.sqrt([1 - pan, 1 + pan])


@lru_cache(None)
def get(id):
    return sf.read(f"sounds/{id}.wav", always_2d=True)


def sfx(
    frame,
    id,
    mark,
    amp,
    rate=1,
    lo=25,
    hi=16000,
    pan=0,
    start=0,
    end=8,
    attack=0.002,
    tail=0.045,
    pan_to=None,
):
    x, s = get(id)
    x = x[int(start * s) : int(end * s)]
    x = signal.resample(x, int(len(x) * sr / s / rate))
    x = filt(filt(x, lo, "highpass"), hi)
    t = np.arange(len(x)) / sr
    x *= np.minimum(1, np.minimum(t / attack, (t[-1] - t) / tail))[:, None]
    if pan_to is not None:
        # Constant-power pan across the stereo field, centered at the accent.
        progress = (1 + np.tanh((t - (mark - start) / rate) * 5)) / 2
        p = pan + progress * (pan_to - pan)
        x *= np.sqrt(np.stack([1 - p, 1 + p], axis=1))
        pan = 0
    put(frame - (mark - start) * 30 / rate, x, amp, pan)


def tone(frame, midi, amp, duration, pan=0, attack=0.009, bell=False):
    t = np.arange(int(duration * sr)) / sr
    hz = 440 * 2 ** ((midi - 69) / 12)
    ph = 2 * math.pi * hz * t
    channels = []
    for side in [-1, 1]:
        p = ph * (1 + 0.0015 * side)
        if bell:
            x = (
                np.sin(p + 0.78 * np.exp(-t * 11) * np.sin(3.008 * p))
                + 0.22 * np.sin(p * 2.005) * np.exp(-t * 4)
                + 0.18 * np.cos(p * 5.023) * np.exp(-t * 8)
            )
        else:
            x = (
                np.sin(p)
                + 0.27 * np.sin(2 * p + 0.4)
                + 0.13 * np.sin(3.003 * p + 0.4)
                + 0.085 * np.sin(4.01 * p + 1)
            )
        channels.append(
            x
            * np.exp(-t * 4.9 / duration)
            * (1 - np.exp(-t / attack))
            * np.minimum(1, (duration - t) / 0.13)
        )
    put(frame, np.stack(channels, axis=1), amp, pan)


# D minor ninth. Soft detuned fundamentals behind the close-miked accents.
for f, root, notes, v in [
    (0, 38, [57, 64, 65, 69], 0.118),
    (60, 38, [57, 62, 64, 65], 0.157),
    (150, 34, [53, 57, 62, 65], 0.165),
    (240, 36, [55, 60, 62, 64], 0.147),
    (309, 33, [52, 57, 60, 64], 0.155),
    (359, 38, [57, 62, 64, 65, 69], 0.183),
]:
    tone(f, root, v, 4.5, 0, 0.216)
    tone(f, root + 12, v * 0.39, 3.2, 0, 0.157)
    for j, n in enumerate(notes):
        tone(f + 2 * j, n, v * 0.28, 4.3, (-1) ** j * 0.56, 0.48)
# ignition, projection of air and dial lock
sfx(5, 1486, 0.64, 0.27, 0.9, 47, 3400)
sfx(15, 2858, 0.079, 0.32, 0.78, 225, 9800, start=0.026, end=0.175)
tone(15, 81, 0.082, 1.8, -0.08, bell=True)
for f, rate, amp in [
    (16, 0.88, 0.28),
    (60, 1.2, 0.55),
    (150, 1.12, 0.48),
    (240, 0.92, 0.48),
    (309, 1.22, 0.41),
    (LANDING, 1.06, 0.55),
]:
    sfx(f, 2299, 0.062, amp, rate, 31, 1450, start=0.033, end=0.75)
for f, rate, amp in [(58, 0.86, 0.245), (238, 1.1, 0.219), (LANDING - 2, 0.85, 0.245)]:
    sfx(f, 2300, 2.1, amp, rate, 28, 260, start=0.78, end=2.66, attack=0.18, tail=0.15)
for f, rate, amp, pan in [
    (59, 0.88, 0.29, -0.13),
    (149, 1.28, 0.24, 0.23),
    (239, 0.77, 0.255, -0.16),
    (308, 1.13, 0.155, 0.12),
]:
    sfx(f, 1489, 0.705, amp, rate, 85, 6800, pan)
for f, rate, amp in [
    (60, 0.82, 0.13),
    (150, 1.26, 0.109),
    (332, 0.75, 0.116),
]:
    sfx(f, 1492, 1.066, amp, rate, 230, 7700)
# Key bottom-out and spring return
for i, (f, n) in enumerate(zip(KEY_FRAMES, (69, 72, 76))):
    p = [-0.36, 0, 0.36][i]
    r = [0.86, 0.93, 1][i]
    sfx(f, 2533, 0.004, 0.65, r, 65, 10500, p, attack=0.00025, end=0.158)
    sfx(f, 2542, 0.112, 0.42, r * 0.65, 90, 6000, p, start=0.069, end=0.207)
    sfx(f + 7.5, 2542, 0.112, 0.204, r * 1.25, 145, 11000, p, start=0.067, end=0.21)
    tone(f + 0.35, n, 0.109, 2.28, p, bell=True)
    tone(f, n - 24, 0.147, 0.265, p, 0.003)
# One cut per engraved detent. The last three turn counterclockwise.
for j, f in enumerate(TICKS):
    p = 0.24 + 0.18 * math.sin(0.4 * j)
    r = (1.12 if j < 10 else 0.91) * rng.uniform(0.95, 1.045)
    sfx(
        f,
        2857,
        0.096,
        0.4 * rng.uniform(0.8, 1.05),
        r,
        265,
        11100,
        p,
        start=0.079,
        end=0.19,
        tail=0.027,
    )
    sfx(f, 1131, 0.444, 0.29, r * 0.72, 130, 8200, p, start=0.423, end=0.5, tail=0.018)
    tone(f, 56 + j % 4, 0.09, 0.12, p, 0.003)
for f, k in [
    (163, 65),
    (181, 69),
    (207, 72),
    (228, 69),
    (274, 67),
]:
    tone(f, k, 0.066, 1.75, 0.12, 0.015, True)
# The sidewall highlight moves right to left. No cable is connected.
sfx(274, 1489, 0.705, 0.119, 0.51, 135, 4300, 0.37, pan_to=-0.37)
# The brass encoder crosses the frame left to right at peak angular speed.
sfx(332, 1486, 0.82, 0.33, 1.09, 47, 4900, -0.51, pan_to=0.51)
sfx(332, 1489, 0.705, 0.188, 0.76, 125, 7000, -0.49, pan_to=0.49)
# A close, muted contact on the worktop and a short chassis resonance.
sfx(LANDING, 2182, 0.057, 0.615, 0.665, 58, 4450, start=0.036, end=0.33)
sfx(LANDING, 2533, 0.004, 0.202, 0.54, 88, 4200, attack=0.00035, end=0.151)
tone(LANDING, 49, 0.125, 0.237, attack=0.002)
for i, k in enumerate([62, 69, 76, 81]):
    tone(LANDING + 3.2 * i, k, 0.11 - i * 0.011, 3.12, 0.18 * (-1) ** i, 0.008, True)
# Decorrelated short studio reflections and longer diffuse tail
for channel in range(2):
    x = mix[:, channel].copy()
    for t, a in [
        (0.024, 0.113),
        (0.046, 0.105),
        (0.083, 0.063),
        (0.128, 0.046),
        (0.236, 0.045),
        (0.453, 0.032),
    ]:
        d = int((t + rng.uniform(0, 0.012)) * sr)
        mix[d:, channel] += x[:-d] * a
    t = np.arange(int(sr * 1.8)) / sr
    impulse = rng.standard_normal(len(t)) * np.exp(-t * 4.1) * np.minimum(1, t / 0.075)
    impulse /= np.linalg.norm(impulse)
    mix[:, channel] += (
        0.255
        * signal.fftconvolve(filt(filt(x, 210, "highpass"), 5900), impulse)[: len(x)]
    )
mix = filt(mix, 30, "highpass")
mix = np.tanh(mix * 1.62)
mix *= 0.88 / abs(mix).max()
mix[-43200:] *= (np.cos(np.linspace(0, np.pi, 43200)) * 0.5 + 0.5)[:, None]
mix[:1600] *= np.linspace(0, 1, 1600)[:, None]
sf.write("tests/mix.wav", mix, sr, subtype="PCM_24")
