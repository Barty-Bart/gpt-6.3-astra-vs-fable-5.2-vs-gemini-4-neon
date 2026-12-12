"""48 kHz original synthesis. Run voice.py first. No movie inputs."""

import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io.wavfile import write
from scipy.ndimage import maximum_filter1d, gaussian_filter1d

R = 48000
N = 6212592
rng = np.random.default_rng(742)
tau = 2 * np.pi


def clock(d):
    return np.arange(round(d * R), dtype="f") / R


def band(x, lo, hi, n=2):
    return sosfilt(butter(n, [lo, hi], btype="bandpass", fs=R, output="sos"), x).astype("f")


def hiss(t, lo, hi):
    x = band(rng.standard_normal(t.size, dtype="f"), lo, hi)
    return x / (x.std() + 1e-8)


def curve(t, *pairs):
    return np.interp(t, pairs[::2], pairs[1::2]).astype("f")


def osc(t, f, phase=0):
    if np.isscalar(f):
        return np.sin(t * tau * f + phase)
    return np.sin(tau / R * np.cumsum(f, dtype="d") + phase).astype("f")


def env(t, a=0.055, b=0.25):
    return np.minimum(1, t / a) * np.minimum(1, (t[-1] - t) / b)


def put(layer, start, x, gain=1, pan=0):
    i = round(R * start)
    n = min(len(x), N - i)
    if n <= 0:
        return
    for k in [0, 1]:
        layer[i : i + n, k] += gain * x[:n] * np.sqrt(1 + pan * (2 * k - 1))


music = np.zeros((N, 2), "f")
fx = music.copy()
# Bowed synth choir with detuned partials and a slow moving upper voice.
chords = [
    (0, 87.307, [261.63, 349.23, 440, 523.25, 698.46]),
    (8.95, 98, [293.66, 392, 523.25, 659.25, 784]),
    (12.55, 116.54, [293.66, 349.23, 523.25, 698.46]),
    (14.0, 87.307, [261.63, 349.23, 440, 523.25]),
    (16.0, 98, [293.66, 392, 523.25, 659.25]),
    (21.3, 116.54, [293.66, 349.23, 659.25, 784]),
    (25, 87.307, [261.63, 349.23, 440, 698.46]),
    (32.87, 98, [293.66, 392, 523.25, 659.25]),
    (37.1, 116.54, [293.66, 349.23, 523.25, 784]),
    (41.98, 87.307, [220, 349.23, 440, 523.25, 698.46]),
    (52.83, 116.54, [293.66, 440, 523.25]),
    (54, 87.307, [261.63, 349.23, 440, 698.46]),
    (63.92, 98, [293.66, 392, 523.25, 698.46]),
    (67.25, 116.54, [261.63, 293.66, 349.23, 784]),
    (72.25, 87.307, [261.63, 349.23, 440, 523.25, 698.46]),
    (83, 98, [293.66, 392, 523.25, 659.25]),
    (87.68, 116.54, [293.66, 349.23, 523.25, 784]),
    (90.94, 87.307, [261.63, 349.23, 440, 523.25, 698.46]),
    (99.92, 98, [293.66, 392, 523.25, 659.25, 784]),
    (104.06, 116.54, [293.66, 349.23, 523.25, 784]),
    (107.67, 87.307, [261.63, 349.23, 440, 523.25, 698.46]),
    (117, 98, [293.66, 392, 523.25, 659.25, 784]),
    (121, 116.54, [293.66, 349.23, 523.25, 698.46, 784]),
    (129.43, 0, []),
]
for j, (s, f, notes) in enumerate(chords[:-1]):
    dur = chords[j + 1][0] - s
    t = clock(dur + 0.84)
    g = env(t, 0.71, 1.04)
    gain = curve(
        t + s,
        0,
        0.16,
        1.5,
        0.65,
        10,
        1,
        24,
        0.83,
        27,
        0.63,
        47,
        0.81,
        55,
        1,
        58,
        0.47,
        62,
        0.8,
        72,
        0.7,
        78,
        1,
        91,
        0.75,
        100,
        1.18,
        112,
        0.75,
        123,
        0.68,
        126,
        1.23,
        129.4,
        0,
    )
    put(music, s, (osc(t, f) + 0.48 * osc(t, f / 2) + 0.15 * osc(t, f * 2)) * g * gain, 0.072)
    for h, n in enumerate(notes):
        for q in [-1, 1]:
            vibrato = osc(t, 4.31 + h * 0.34, 1.3 * j) * 0.00135
            amp = 0.88 + 0.13 * osc(t, 0.42 + 0.04 * h, 2.8 * h)
            wave = (
                osc(t, n * (1 + q * 0.0019 + vibrato), q * 0.68)
                + 0.17 * osc(t, n * 2.002)
                + 0.077 * osc(t, n * 3.01)
            )
            put(music, s, g * gain * amp * wave, 0.0099, q * 0.61)


# Glass and felt mallet counterpoint
def strike(s, f, amp, pan=0, decay=1.45):
    t = clock(decay * 3.8)
    x = (
        osc(t, f)
        + 0.36 * osc(t, 2.001 * f) * np.exp(-t * 2.3)
        + 0.13 * osc(t, 3.008 * f) * np.exp(-t * 4)
        + 0.045 * osc(t, 4.13 * f)
    )
    put(music, s, x * np.exp(-t / decay) * env(t, 0.016, 0.3), amp, pan)


for j, (s, f, notes) in enumerate(chords[:-1]):
    dur = chords[j + 1][0] - s
    rate = 0.61 if s < 24 or 54 <= s < 72 else 0.414
    for k in range(round(dur / rate)):
        n = notes[[2, 3, 2, 1, 0, 2, 1, 3][k % 8] % len(notes)]
        strike(
            s + rate * k,
            n * (2 if k % 4 == 1 or s > 96 else 1),
            (0.018 if k % 4 else 0.032) * (0.55 if s < 9 else 1),
            0.46 * np.sin(j + k),
            1.24,
        )
for s, n in [
    (5.4, 698.46),
    (9.06, 784),
    (10.28, 659.25),
    (42.74, 1046.5),
    (50.49, 1046.5),
    (61.17, 698.46),
    (68.44, 1046.5),
    (74.76, 784),
    (99.61, 1174.65),
    (101.41, 1318.51),
    (126.4, 784),
    (126.45, 1046.5),
    (126.53, 1174.66),
]:
    strike(s, n, 0.045, 0, 1.55)
# Diffuse stereo tail
for ch in range(2):
    t = clock(2.7)
    impulse = hiss(t, 135, 5500) * env(t, 0.048, 0.34) * np.exp(-2.91 * t)
    impulse /= np.linalg.norm(impulse)
    music[:, ch] += 0.44 * fftconvolve(music[:, ch], impulse)[:N]


def thud(s, amp, root=39, d=1.5):
    t = clock(d)
    tone = osc(t, root + 66 * np.exp(-t * 35) - 9 * t / d)
    put(
        fx,
        s,
        env(t, 0.012, 0.22)
        * np.exp(-3.7 * t / d)
        * (tone + 0.47 * hiss(t, 22, 74) + 0.19 * hiss(t, 71, 870) * np.exp(-t * 11)),
        amp,
    )


def rush(start, peak, end, vol, lo, hi):
    t = clock(end - start)
    p = peak - start
    a = curve(t, 0, 0, p, 1, end - start, 0)
    for side in [-1, 1]:
        m = hiss(t, lo, hi)
        l = hiss(t, lo * 0.58, lo * 2)
        put(fx, start, (m * a + 0.63 * l) * a**1.67, vol, side * 0.69)


for s, v, d in [
    (0, 0.39, 2.2),
    (5.4, 0.145, 1.9),
    (9.71, 0.15, 2),
    (22.1, 0.12, 1.4),
    (27.26, 0.12, 1.6),
    (42.74, 0.106, 0.91),
    (49.04, 0.086, 1.03),
    (57.96, 0.38, 3.1),
    (58.67, 0.22, 2.4),
    (61.16, 0.17, 1.8),
    (74.69, 0.086, 1.21),
    (80.39, 0.079, 1.42),
    (85.23, 0.13, 1.65),
    (89.69, 0.26, 2.46),
    (94, 0.135, 1.52),
    (102.35, 0.16, 1.34),
    (107.24, 0.34, 1.22),
    (110.75, 0.14, 0.91),
    (114.23, 0.12, 0.89),
    (125.127, 0.57, 3.6),
]:
    thud(s, v, 47 if s == 57.96 else 39, d)
for s in [
    2.21,
    5.54,
    10.2,
    15,
    21.9,
    24.23,
    27.31,
    28.94,
    31.72,
    35.32,
    39.16,
    42.77,
    46.43,
    49.07,
    50.31,
    51.88,
    54.44,
    61.2,
    67.82,
    74.68,
    80.35,
    85.25,
    91.24,
    94.17,
    97.48,
    102.42,
    104.21,
    107.36,
    110.55,
    114.25,
    117.36,
    122.35,
    124.12,
]:
    rush(s - 0.75, s, s + 0.94, 0.027 if s < 89 else 0.048, 72, 2830)
for start, end in [
    (27.94, 28.94),
    (31.77, 32.75),
    (35.44, 36.81),
    (44.21, 46.04),
    (47.7, 48.87),
    (71.72, 74.13),
    (76.96, 79.68),
]:
    for s in np.arange(start, end, 0.081):
        t = clock(0.064)
        put(
            fx,
            s + rng.uniform(0, 0.029),
            (0.52 * hiss(t, 819, 8124) + osc(t, rng.uniform(550, 1150)))
            * np.exp(-122 * t)
            * env(t, 0.001, 0.014),
            rng.uniform(0.012, 0.027),
            rng.uniform(-0.41, 0.41),
        )
    strike(end + 0.05, 1046, 0.017, 0.04, 0.19)
# Breaking sea, turbulent wash and subdued underwater calls
for args in [
    (52, 55.2, 60, 0.016, 205, 3606),
    (55, 56.73, 58.56, 0.037, 391, 4991),
    (56.93, 58.18, 61.48, 0.093, 145, 1809),
    (57.65, 58.41, 61.2, 0.045, 1240, 9400),
    (57.75, 58.68, 61.02, 0.081, 40, 173),
    (60.41, 61.3, 64.7, 0.052, 61, 610),
    (65.46, 67.79, 69.35, 0.044, 107, 1289),
    (86.7, 89.37, 91.67, 0.055, 51, 461),
    (90.5, 94.46, 98.42, 0.036, 186, 2904),
    (99.65, 104.63, 111.4, 0.052, 126, 2452),
    (107.22, 110.88, 114.08, 0.04, 202, 3492),
]:
    rush(*args)
for s, fr in [(61.71, 418), (64.08, 266), (65.82, 299)]:
    t = clock(2.5)
    f = fr * (1 + 0.14 * osc(t, 0.45) + 0.012 * osc(t, 6.2))
    put(fx, s, env(t, 0.67, 0.93) * (osc(t, f) + 0.29 * osc(t, f * 2)), 0.027, 0.31)
for s in rng.uniform(61.18, 80.27, 156):
    t = clock(0.111)
    f = rng.uniform(376, 1745)
    put(
        fx,
        s,
        env(t, 0.003, 0.075) * osc(t, f * (1 + t * 4.15)) * np.exp(-t * 42),
        0.017,
        rng.uniform(-0.81, 0.81),
    )
for i in range(10):
    for j, f in enumerate([987.77, 1318.51]):
        t = clock(0.126)
        x = osc(t, f)
        put(
            fx,
            80.68 + 0.462 * i + 0.067 * j,
            env(t, 0.003, 0.077) * (x + 0.24 * np.sign(x)),
            0.031,
            -0.19 + 0.04 * i,
        )
# Distant fans, rain, high revs, pitched exhaust harmonics and fly-bys.
t = clock(14.44)
f = curve(
    t,
    0,
    189,
    1.4,
    302,
    2.1,
    385,
    2.78,
    406,
    3.26,
    394,
    3.63,
    326,
    4.16,
    264,
    4.7,
    275,
    5.93,
    337,
    6.5,
    311,
    7.54,
    252,
    8.58,
    289,
    9.83,
    348,
    10.7,
    332,
    11.5,
    383,
    12.4,
    437,
    12.9,
    492,
    13.5,
    357,
    14.4,
    163,
)
f *= 1 + 0.006 * osc(t, 6) + 0.004 * hiss(t, 10, 34)
amp = curve(
    t,
    0,
    0,
    1,
    0.59,
    2.6,
    0.94,
    3.49,
    0.78,
    4.1,
    1,
    6.2,
    1,
    6.8,
    0.29,
    9.4,
    0.41,
    10.5,
    0.8,
    10.94,
    0.46,
    12.65,
    1,
    13.66,
    0.73,
    14.4,
    0,
)
x = (
    0.49 * osc(t, f * 0.5)
    + osc(t, f)
    + 0.61 * osc(t, 2 * f)
    + 0.19 * osc(t, 3 * f)
    + 0.24 * osc(t, 6 * f)
    + 0.11 * osc(t, 4 * f)
    + 0.28 * hiss(t, 123, 650)
)
put(fx, 110.78, amp * np.tanh(x) * 0.159)
for s in [111.35, 111.94, 112.43, 114.42, 116.14, 123.66]:
    t = clock(0.99)
    put(
        fx,
        s - 0.52,
        osc(t, curve(t, 0, 505, 0.42, 557, 0.625, 398, 0.98, 324)) * env(t, 0.5, 0.48) ** 2,
        0.053,
        rng.choice([0.75, -0.75]),
    )
for s in [110.27, 113.09, 114.72, 117.12, 121.49, 123.41]:
    rush(s - 1, s + 0.22, s + 2.21, 0.026, 1880, 8102)
rush(122.3, 123.98, 125.58, 0.042, 411, 1550)
t = clock(1.08)
put(
    fx,
    124.08,
    env(t, 0.09, 0.25) * (osc(t, curve(t, 0, 921, 1.08, 1442)) + 0.59 * hiss(t, 1907, 8040)),
    0.028,
)
rush(125.085, 125.19, 126.43, 0.135, 56, 497)
rush(125.1, 125.24, 126.78, 0.052, 511, 5830)
for s in rng.uniform(125.17, 126.57, 176):
    t = clock(0.09)
    put(
        fx,
        s,
        hiss(t, 709, 8653) * env(t, 0.0008, 0.06) * np.exp(-t * 94),
        rng.uniform(0.014, 0.073),
        rng.uniform(-0.91, 0.91),
    )
# Narration gets a low-cut, a touch of presence and a soft duck in the accompaniment.
v = band(np.load("cache/voice.npy"), 73, 11000, 3)
v += 0.12 * band(v, 1850, 4230)
chunks = np.pad(v, (0, (-len(v)) % 480)).reshape(-1, 480)
active = gaussian_filter1d(maximum_filter1d((chunks.std(1) > 0.029).astype(float), size=21), 5)
duck = np.repeat(active, 480)[:N, None]
out = music * (1 - 0.24 * duck) + fx * (1 - 0.34 * duck) + 1.41 * v[:, None]
out[-66000:] *= np.linspace(1, 0, 66000)[:, None]
out = np.tanh(out * 1.65) * 0.87
write("cache/sound.wav", R, out.astype("f"))
