"""Synthesize crisp whiteboard & cartoon Foley SFX timed to timing.json and mix with voiceover."""
import json
import os
import subprocess
import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR = os.path.join(BASE_DIR, "audio")
SR = 48000
RNG = np.random.default_rng(20261212)


def bandpass(sig, low, high, order=4):
    sos = butter(order, [low, high], btype="bandpass", fs=SR, output="sos")
    return sosfilt(sos, sig)


def lowpass(sig, cutoff, order=4):
    sos = butter(order, cutoff, btype="lowpass", fs=SR, output="sos")
    return sosfilt(sos, sig)


def highpass(sig, cutoff, order=4):
    sos = butter(order, cutoff, btype="highpass", fs=SR, output="sos")
    return sosfilt(sos, sig)


def env_ad(n, attack_s=0.008, decay_pow=2.0):
    a = max(1, int(attack_s * SR))
    env = np.ones(n, dtype=np.float64)
    if a < n:
        env[:a] = np.linspace(0, 1, a)
        env[a:] = np.linspace(1, 0, n - a) ** decay_pow
    return env


def sfx_marker_scribble(dur=0.28, strokes=3, pitch_mul=1.0):
    """Tactile dry-erase / felt marker squeak-scribble on paper."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = RNG.standard_normal(n)
    # Paper grain friction band + subtle felt squeak band
    grain = bandpass(noise, 1400 * pitch_mul, 4200 * pitch_mul, order=3)
    squeak = bandpass(noise, 2400 * pitch_mul, 3100 * pitch_mul, order=4) * 0.45
    # Rhythmic back-and-forth stroke modulation
    mod = np.abs(np.sin(np.pi * strokes * t / dur)) ** 0.65
    fade = np.minimum(1.0, t / 0.015) * np.minimum(1.0, (dur - t) / 0.03)
    sig = (grain * 0.7 + squeak) * mod * fade
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.42


def sfx_pop(dur=0.14, f0=220, f1=680):
    """Bouncy cartoon rubber pop."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    # Exponential upward pitch sweep
    freq = f0 * (f1 / f0) ** (1.0 - np.exp(-t / (dur * 0.28)))
    phase = 2 * np.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * env_ad(n, 0.004, 2.4)
    # Subtle crisp transient click
    click_n = min(n, int(0.012 * SR))
    click = np.zeros(n)
    click[:click_n] = highpass(RNG.standard_normal(click_n), 1800) * np.linspace(1, 0, click_n) ** 3 * 0.25
    sig = body + click
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.65


def sfx_thump(dur=0.24, f0=155, f1=48):
    """Soft heavy sketch-object landing thud."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    freq = f1 + (f0 - f1) * np.exp(-t / 0.045)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sub = np.sin(phase) * env_ad(n, 0.005, 2.5)
    paper = bandpass(RNG.standard_normal(n), 300, 1200) * env_ad(n, 0.004, 5.0) * 0.25
    sig = sub + paper
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.72


def sfx_clock_ticks(count=3, interval=0.26):
    """Crisp mechanical whiteboard clock tick-tock."""
    dur = count * interval + 0.12
    n = int(dur * SR)
    out = np.zeros(n)
    for i in range(count):
        start = int(i * interval * SR)
        m = int(0.05 * SR)
        t = np.linspace(0, 0.05, m, endpoint=False)
        f = 1850 if i % 2 == 0 else 1420
        tick = (
            np.sin(2 * np.pi * f * t) * 0.6
            + np.sin(2 * np.pi * f * 2.13 * t) * 0.25
            + bandpass(RNG.standard_normal(m), 2500, 6000) * 0.35
        ) * np.exp(-t / 0.007)
        end = min(n, start + m)
        out[start:end] += tick[: end - start]
    out /= max(1e-6, np.max(np.abs(out)))
    return out * 0.45


def sfx_droop(dur=0.38, f0=420, f1=185):
    """Comedic descending whistle droop for procrastination slump."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    freq = f0 * (f1 / f0) ** (t / dur) ** 1.25
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sig = (np.sin(phase) * 0.78 + np.sin(2 * phase) * 0.18) * env_ad(n, 0.02, 1.5)
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.42


def sfx_whoosh(dur=0.26, f_start=320, f_peak=1900, f_end=260):
    """Dynamic camera whip-pan air whoosh."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    x = t / dur
    # Layered swept noise (3 overlapping resonant bands)
    noise = RNG.standard_normal(n)
    low_band = bandpass(noise, 220, 750, order=3)
    mid_band = bandpass(noise, 700, 2000, order=3)
    hi_band = bandpass(noise, 1800, 4800, order=3)
    env_main = np.sin(np.pi * x) ** 1.35
    env_hi = np.sin(np.pi * np.clip((x - 0.15) / 0.7, 0, 1)) ** 2.0
    # Subtle tonal air core
    freq = f_start + (f_peak - f_start) * np.sin(np.pi * x) ** 1.4
    tone = np.sin(2 * np.pi * np.cumsum(freq * 0.18) / SR) * 0.15
    sig = (low_band * 0.5 + mid_band * 0.65 + hi_band * 0.45 * env_hi + tone) * env_main
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.56


def sfx_strain(dur=0.45):
    """Gritty uphill friction scrape + low strain rumble."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = RNG.standard_normal(n)
    rumble = lowpass(noise, 260, order=3) * 0.75
    grit = bandpass(noise, 600, 1500, order=3) * (0.5 + 0.5 * np.sin(2 * np.pi * 11 * t)) * 0.38
    creak = np.sin(2 * np.pi * (120 + 25 * np.sin(2 * np.pi * 6 * t)) * t) * 0.25
    env = np.sin(np.pi * t / dur) ** 0.7
    sig = (rumble + grit + creak) * env
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.44


def sfx_ding(dur=0.85, base_f=1174.66):
    """Sparkling lightbulb DING! glassy bell harmonic chime (D6)."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    partials = [
        (1.0, 1.0, 0.28),
        (2.0, 0.48, 0.18),
        (2.998, 0.26, 0.12),
        (4.02, 0.14, 0.08),
        (5.43, 0.08, 0.045),
    ]
    sig = np.zeros(n)
    for mult, amp, tau in partials:
        sig += amp * np.sin(2 * np.pi * base_f * mult * t) * np.exp(-t / tau)
    # Subtle glass striker ping
    atk = np.minimum(1.0, t / 0.002)
    sig *= atk
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.68


def sfx_slice(dur=0.22):
    """Crisp comedic paper/mountain chop SHING-SWIPE."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    # Metallic/marker high sweep + crisp tear
    freq = 2800 * (950 / 2800) ** (t / dur)
    shing = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t / 0.065) * 0.45
    shing += np.sin(2 * np.pi * np.cumsum(freq * 1.48) / SR) * np.exp(-t / 0.04) * 0.25
    swipe = bandpass(RNG.standard_normal(n), 1800, 6800, order=3) * env_ad(n, 0.005, 2.2) * 0.85
    sig = shing + swipe
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.64


def sfx_zip_strike(dur=0.16):
    """Fast red-marker strikethrough ZIP."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    freq = 1200 * (380 / 1200) ** (t / dur)
    tone = np.sin(2 * np.pi * np.cumsum(freq) / SR) * 0.35
    felt = bandpass(RNG.standard_normal(n), 1200, 4800, order=3) * 0.75
    sig = (tone + felt) * env_ad(n, 0.006, 1.8)
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.52


def sfx_check_plink(dur=0.32, root_f=783.99):
    """Cheerful two-note ascending checkmark POP-CHIME (G5 -> B5 or A5 -> C#6)."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    out = np.zeros(n)
    # Note 1
    out += (np.sin(2 * np.pi * root_f * t) + 0.3 * np.sin(4 * np.pi * root_f * t)) * np.exp(-t / 0.055)
    # Note 2 delayed by 65ms (major third up)
    d2 = int(0.065 * SR)
    t2 = np.linspace(0, dur - 0.065, n - d2, endpoint=False)
    f2 = root_f * 1.2599  # major third
    n2 = (np.sin(2 * np.pi * f2 * t2) + 0.28 * np.sin(4 * np.pi * f2 * t2)) * np.exp(-t2 / 0.11)
    out[d2:] += n2 * 1.1
    out *= np.minimum(1.0, t / 0.003)
    out /= max(1e-6, np.max(np.abs(out)))
    return out * 0.60


def sfx_poof(dur=0.28):
    """Airy sparkly dissolve POOF when friction vanishes."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    puff = bandpass(RNG.standard_normal(n), 600, 3200, order=3) * env_ad(n, 0.008, 2.5) * 0.65
    sparkle = (
        np.sin(2 * np.pi * 1568 * t) * np.exp(-t / 0.08)
        + np.sin(2 * np.pi * 2093 * t) * np.exp(-np.maximum(0, t - 0.04) / 0.08) * (t >= 0.04)
        + np.sin(2 * np.pi * 2637 * t) * np.exp(-np.maximum(0, t - 0.08) / 0.10) * (t >= 0.08)
    ) * 0.28
    sig = puff + sparkle
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.56


def sfx_snowball_roll(dur=1.75):
    """Smooth playful rolling snowball momentum glide (warm rumble + subtle snow whoosh)."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    x = t / dur
    noise = RNG.standard_normal(n)
    low = bandpass(noise, 95, 360, order=3)
    snow = bandpass(noise, 550, 1850, order=3)
    rot_phase = 2 * np.pi * (3.2 * t + 3.4 * (t ** 2) / dur)
    pulse = 0.68 + 0.32 * np.sin(rot_phase)
    rise_f = 165 + 360 * (x ** 1.55)
    rise = np.sin(2 * np.pi * np.cumsum(rise_f) / SR) * 0.22 * (x ** 1.0)
    env = (0.18 + 0.82 * (x ** 0.85)) * np.minimum(1.0, (dur - t) / 0.16)
    sig = (low * 0.72 + snow * 0.30 + rise) * pulse * env
    sig /= max(1e-6, np.max(np.abs(sig)))
    return sig * 0.54


def generate_music_bed(total_dur, twist_t=7.36, victory_t=22.95):
    """Subtle, upbeat CC0 procedural pizzicato/marimba + soft snap rhythm bed (118 BPM)."""
    n = int(round(total_dur * SR)) + SR // 4
    buf = np.zeros((n, 2), dtype=np.float64)
    bpm = 118.0
    beat_s = 60.0 / bpm
    step_s = beat_s / 2.0  # eighth-note grid

    # Warm uplifting progression: Cmaj - G/B - Am7 - Fmaj (classic bright explainer feel)
    chords = [
        [261.63, 329.63, 392.00, 523.25],  # C
        [246.94, 293.66, 392.00, 493.88],  # G/B
        [220.00, 261.63, 329.63, 392.00],  # Am7
        [174.61, 261.63, 349.23, 440.00],  # F
    ]
    arp_pattern = [0, 2, 1, 3, 2, 1, 3, 2]

    def pluck_note(freq, dur_s=0.28, bright=0.32):
        m = int(dur_s * SR)
        tt = np.linspace(0, dur_s, m, endpoint=False)
        sig = (
            np.sin(2 * np.pi * freq * tt) * np.exp(-tt / 0.085)
            + bright * np.sin(4 * np.pi * freq * tt) * np.exp(-tt / 0.032)
            + 0.08 * np.sin(6 * np.pi * freq * tt) * np.exp(-tt / 0.015)
        ) * np.minimum(1.0, tt / 0.004)
        return sig

    def soft_snap():
        m = int(0.055 * SR)
        tt = np.linspace(0, 0.055, m, endpoint=False)
        noise = bandpass(RNG.standard_normal(m), 1100, 2900, order=3)
        return noise * np.exp(-tt / 0.011) * 0.48

    def warm_kick():
        m = int(0.11 * SR)
        tt = np.linspace(0, 0.11, m, endpoint=False)
        f = 55 + 75 * np.exp(-tt / 0.022)
        return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt / 0.042) * 0.62

    step_idx = 0
    while True:
        t0 = 0.06 + step_idx * step_s
        if t0 >= victory_t - 0.15:
            break
        bar = (step_idx // 8) % len(chords)
        in_bar = step_idx % 8
        chord = chords[bar]
        # Energy lifts subtly after the lightbulb twist ("The Two-Minute Rule")!
        energy = 0.72 if t0 < twist_t else 1.0

        # Bouncy marimba/pizzicato eighth-note pulse (skip step 3 & 7 lightly for groove)
        if in_bar in (0, 1, 2, 4, 5, 6):
            freq = chord[arp_pattern[in_bar]]
            amp = (0.36 if in_bar in (0, 4) else 0.22) * energy
            pan = -0.25 if in_bar % 2 == 0 else 0.25
            add_stereo(buf, pluck_note(freq), t0, gain=amp, pan=pan)

        # Warm bass root on downbeat & beat 3
        if in_bar in (0, 4):
            add_stereo(buf, pluck_note(chord[0] * 0.5, 0.34, bright=0.14), t0, gain=0.34 * energy, pan=0.0)
            add_stereo(buf, warm_kick(), t0, gain=0.32 * energy, pan=0.0)

        # Soft crisp finger-snap on beats 2 & 4 (after twist, or light on beat 2 before)
        if (t0 >= twist_t and in_bar in (2, 6)) or (t0 < twist_t and in_bar == 6):
            add_stereo(buf, soft_snap(), t0, gain=0.28 * energy, pan=0.12)

        step_idx += 1

    # Soft top-end roll-off so voiceover consonants cut through effortlessly
    buf[:, 0] = lowpass(buf[:, 0], 2900, order=3)
    buf[:, 1] = lowpass(buf[:, 1], 2900, order=3)
    target_n = int(round(total_dur * SR))
    buf = buf[:target_n]
    peak = max(1e-6, np.max(np.abs(buf)))
    return (buf / peak) * 0.65


def sfx_victory_chord(dur=1.25):
    """Warm crisp acoustic-marimba/bell major-9th victory flourish + confetti pop."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    out = np.zeros(n)
    # Arpeggiated C5 - E5 - G5 - B5 - D6 (bright uplifting major 9)
    notes = [
        (0.00, 523.25, 0.36),
        (0.055, 659.25, 0.34),
        (0.11, 783.99, 0.36),
        (0.165, 1046.50, 0.42),
        (0.22, 1174.66, 0.30),
    ]
    for onset, freq, amp in notes:
        s = int(onset * SR)
        tt = np.linspace(0, dur - onset, n - s, endpoint=False)
        tone = (
            np.sin(2 * np.pi * freq * tt) * np.exp(-tt / 0.42)
            + 0.35 * np.sin(4 * np.pi * freq * tt) * np.exp(-tt / 0.18)
            + 0.12 * np.sin(6 * np.pi * freq * tt) * np.exp(-tt / 0.08)
        ) * np.minimum(1.0, tt / 0.004)
        out[s:] += amp * tone
    # Tiny crisp confetti pop burst right at onset
    pop = sfx_pop(0.11, 320, 920) * 0.35
    out[: len(pop)] += pop
    out *= np.minimum(1.0, (dur - t) / 0.12)
    out /= max(1e-6, np.max(np.abs(out)))
    return out * 0.66


def add_stereo(buf, mono_sfx, start_s, gain=1.0, pan=0.0):
    """Mix mono_sfx into stereo buffer at start_s with pan (-1 left .. +1 right)."""
    idx = int(round(start_s * SR))
    if idx < 0:
        mono_sfx = mono_sfx[-idx:]
        idx = 0
    end = min(len(buf), idx + len(mono_sfx))
    if idx >= len(buf) or end <= idx:
        return
    seg = mono_sfx[: end - idx] * gain
    left_g = np.cos((pan + 1.0) * np.pi / 4.0)
    right_g = np.sin((pan + 1.0) * np.pi / 4.0)
    buf[idx:end, 0] += seg * left_g
    buf[idx:end, 1] += seg * right_g


def main():
    with open(os.path.join(AUDIO_DIR, "timing.json")) as f:
        timing = json.load(f)

    total_dur = timing["total_duration"]
    total_samples = int(round(total_dur * SR)) + SR // 4
    sfx_buf = np.zeros((total_samples, 2), dtype=np.float64)

    # Helper to lookup first occurrence of a word within a beat
    def word_t(beat_id, word_sub, fallback):
        for w in timing["words"]:
            if w["beat"] == beat_id and word_sub.lower() in w["word"].lower():
                return w["start"]
        return fallback

    beat_map = {b["id"]: b for b in timing["beats"]}

    # --- BEAT 1: HOOK (staring at giant task mountain) ---
    add_stereo(sfx_buf, sfx_marker_scribble(0.32, 3, 1.0), 0.04, gain=0.65, pan=-0.15)
    add_stereo(sfx_buf, sfx_thump(0.24, 150, 46), word_t("hook", "task", 1.20) - 0.04, gain=0.72, pan=0.1)
    add_stereo(sfx_buf, sfx_clock_ticks(3, 0.24), word_t("hook", "hours", 1.63), gain=0.55, pan=0.25)
    add_stereo(sfx_buf, sfx_droop(0.38, 410, 185), word_t("hook", "without", 2.25), gain=0.45, pan=-0.1)

    # --- BEAT 2: FRICTION (10x energy pushing boulder uphill) ---
    t_fric = beat_map["friction"]["start"]
    add_stereo(sfx_buf, sfx_whoosh(0.24), t_fric - 0.06, gain=0.62, pan=0.0)
    add_stereo(sfx_buf, sfx_strain(0.45), word_t("friction", "starting", 3.72), gain=0.52, pan=-0.2)
    add_stereo(sfx_buf, sfx_pop(0.14, 240, 760), word_t("friction", "ten", 4.23), gain=0.78, pan=0.0)
    add_stereo(sfx_buf, sfx_marker_scribble(0.24, 2, 1.15), word_t("friction", "energy", 5.00), gain=0.50, pan=0.15)
    add_stereo(sfx_buf, sfx_whoosh(0.22, 420, 1400, 320), word_t("friction", "continuing", 5.43), gain=0.42, pan=0.25)

    # --- BEAT 3: TWIST (lightbulb ding + The Two-Minute Rule!) ---
    t_twist = beat_map["twist"]["start"]
    add_stereo(sfx_buf, sfx_whoosh(0.22), t_twist - 0.06, gain=0.58, pan=0.0)
    add_stereo(sfx_buf, sfx_pop(0.13, 280, 680), word_t("twist", "fix", 6.65), gain=0.62, pan=-0.1)
    t_rule = word_t("twist", "two-minute", 7.61)
    add_stereo(sfx_buf, sfx_ding(0.92, 1174.66), t_rule - 0.14, gain=0.88, pan=0.0)
    add_stereo(sfx_buf, sfx_marker_scribble(0.26, 2, 1.2), t_rule + 0.18, gain=0.55, pan=0.1)

    # --- BEAT 4: SLICE (chopping mountain -> tiny 2-min stepping stone) ---
    t_slice = beat_map["slice"]["start"]
    add_stereo(sfx_buf, sfx_whoosh(0.22), t_slice - 0.06, gain=0.55, pan=0.0)
    add_stereo(sfx_buf, sfx_marker_scribble(0.26, 3, 0.95), word_t("slice", "mountain", 9.74) - 0.15, gain=0.50, pan=-0.15)
    add_stereo(sfx_buf, sfx_slice(0.24), word_t("slice", "down", 10.04) - 0.02, gain=0.86, pan=0.05)
    add_stereo(sfx_buf, sfx_pop(0.15, 310, 860), word_t("slice", "two-minute", 10.50), gain=0.78, pan=0.1)
    add_stereo(sfx_buf, sfx_pop(0.12, 380, 960), word_t("slice", "step", 11.25), gain=0.55, pan=0.2)

    # --- BEAT 5: EXAMPLES (write report -> open doc; run 5 miles -> tie shoes) ---
    t_ex = beat_map["examples"]["start"]
    add_stereo(sfx_buf, sfx_whoosh(0.22), t_ex - 0.06, gain=0.55, pan=0.0)
    add_stereo(sfx_buf, sfx_marker_scribble(0.22, 2, 1.05), word_t("examples", "write", 12.28), gain=0.45, pan=-0.2)
    add_stereo(sfx_buf, sfx_zip_strike(0.16), word_t("examples", "report", 12.58) + 0.18, gain=0.68, pan=-0.15)
    add_stereo(sfx_buf, sfx_check_plink(0.32, 783.99), word_t("examples", "open", 13.27), gain=0.78, pan=0.2)

    add_stereo(sfx_buf, sfx_marker_scribble(0.22, 2, 1.10), word_t("examples", "run", 14.52), gain=0.45, pan=-0.2)
    add_stereo(sfx_buf, sfx_zip_strike(0.16), word_t("examples", "miles", 15.00) + 0.12, gain=0.68, pan=-0.15)
    add_stereo(sfx_buf, sfx_check_plink(0.34, 880.00), word_t("examples", "tie", 15.48), gain=0.82, pan=0.2)

    # --- BEAT 6: SNOWBALL (cross 2 mins, friction vanishes, momentum snowballs downhill) ---
    t_snow = beat_map["snowball"]["start"]
    add_stereo(sfx_buf, sfx_whoosh(0.24), t_snow - 0.06, gain=0.60, pan=0.0)
    add_stereo(sfx_buf, sfx_pop(0.13, 300, 740), word_t("snowball", "two", 17.12), gain=0.65, pan=-0.2)
    add_stereo(sfx_buf, sfx_poof(0.30), word_t("snowball", "vanishes", 18.14), gain=0.75, pan=0.0)
    add_stereo(sfx_buf, sfx_snowball_roll(1.75), 18.65, gain=0.64, pan=0.15)
    # Playful pebble-smash pops right as snowball crushes "DOUBT" & "EXCUSES"!
    add_stereo(sfx_buf, sfx_pop(0.10, 260, 620), 19.72, gain=0.48, pan=0.15)
    add_stereo(sfx_buf, sfx_pop(0.10, 310, 740), 20.18, gain=0.52, pan=0.22)

    # --- BEAT 7: PUNCHLINE (Stop waiting for motivation. Just start for two minutes.) ---
    t_end = beat_map["punchline"]["start"]
    add_stereo(sfx_buf, sfx_whoosh(0.25), t_end - 0.06, gain=0.65, pan=0.0)
    add_stereo(sfx_buf, sfx_zip_strike(0.18), t_end + 0.36, gain=0.62, pan=0.0)
    add_stereo(sfx_buf, sfx_zip_strike(0.18), t_end + 0.58, gain=0.62, pan=0.05)
    add_stereo(sfx_buf, sfx_marker_scribble(0.28, 2, 1.15), word_t("punchline", "just", 22.40), gain=0.55, pan=-0.1)
    add_stereo(sfx_buf, sfx_victory_chord(1.30), word_t("punchline", "two", 22.99), gain=0.88, pan=0.0)

    # Trim to exact VO duration and soft-clip safety
    target_n = int(round(total_dur * SR))
    sfx_buf = np.tanh(sfx_buf[:target_n] * 0.92) * 0.85

    sfx_wav = os.path.join(AUDIO_DIR, "sfx.wav")
    wavfile.write(sfx_wav, SR, (sfx_buf * 32767).astype(np.int16))
    print(f"Generated {sfx_wav} ({total_dur:.2f}s)")

    # Generate subtle upbeat procedural music bed
    bed_buf = generate_music_bed(total_dur, twist_t=7.36, victory_t=22.95)
    bed_wav = os.path.join(AUDIO_DIR, "bed.wav")
    wavfile.write(bed_wav, SR, (bed_buf * 32767).astype(np.int16))
    print(f"Generated {bed_wav} ({total_dur:.2f}s)")

    # Mix VO + SFX + gentle music bed with broadcast-crisp EQ/compression and -14 LUFS loudnorm
    vo_wav = os.path.join(AUDIO_DIR, "vo.wav")
    mix_wav = os.path.join(AUDIO_DIR, "mix.wav")

    filter_complex = (
        "[0:a]highpass=f=85,equalizer=f=3200:t=q:w=1.2:g=2.4,"
        "acompressor=threshold=-18dB:ratio=3:attack=5:release=60:makeup=2dB[vo];"
        "[1:a]volume=0.32[sfx];"
        "[2:a]volume=0.095[bed];"
        "[vo][sfx][bed]amix=inputs=3:duration=first:dropout_transition=0:normalize=0,"
        "loudnorm=I=-14:TP=-1.0:LRA=7[out]"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            vo_wav,
            "-i",
            sfx_wav,
            "-i",
            bed_wav,
            "-filter_complex",
            filter_complex,
            "-map",
            "[out]",
            "-ar",
            "48000",
            "-ac",
            "2",
            mix_wav,
        ],
        check=True,
    )
    print(f"Mixed final audio track: {mix_wav}")


if __name__ == "__main__":
    main()
