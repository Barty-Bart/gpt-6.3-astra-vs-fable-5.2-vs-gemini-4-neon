#!/usr/bin/env python3
"""
Procedural tactile documentary SFX & warm editorial music bed generator + broadcast mix.
Synthesizes 48kHz stereo WAV layers synced to audio/timing.json and mixes under audio/vo.wav
with sidechain ducking and EBU R128 loudness normalization (loudnorm).
"""
import json
import os
import subprocess
import numpy as np
from scipy import signal
from scipy.io import wavfile

ROOT = os.path.dirname(os.path.abspath(__file__))
AUDIO_DIR = os.path.join(ROOT, "audio")
SR = 48000


def bandpass(x, lo, hi, order=3):
    sos = signal.butter(order, [lo / (SR / 2), hi / (SR / 2)], btype="band", output="sos")
    return signal.sosfilt(sos, x)


def lowpass(x, cutoff, order=3):
    sos = signal.butter(order, cutoff / (SR / 2), btype="low", output="sos")
    return signal.sosfilt(sos, x)


def highpass(x, cutoff, order=3):
    sos = signal.butter(order, cutoff / (SR / 2), btype="high", output="sos")
    return signal.sosfilt(sos, x)


def add_stereo(buf, start_s, sig_l, sig_r=None, gain=1.0, pan=0.0):
    if sig_r is None:
        # Equal-power pan (-1 left .. +1 right)
        angle = (pan + 1.0) * 0.25 * np.pi
        sig_r = sig_l * np.sin(angle)
        sig_l = sig_l * np.cos(angle)
    i0 = int(round(start_s * SR))
    n = len(sig_l)
    if i0 < 0:
        sig_l = sig_l[-i0:]
        sig_r = sig_r[-i0:]
        n = len(sig_l)
        i0 = 0
    i1 = min(buf.shape[0], i0 + n)
    m = i1 - i0
    if m > 0:
        buf[i0:i1, 0] += sig_l[:m] * gain
        buf[i0:i1, 1] += sig_r[:m] * gain


def synth_pencil_slash(dur=0.38, rng=None):
    """Tactile grease-pencil / chalk slash across textured rag paper."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    # Multi-band papery grit
    s1 = bandpass(noise, 1400, 3800, 3)
    s2 = bandpass(noise, 4200, 7500, 2) * 0.45
    # Slight pitch-friction body
    body = np.sin(2 * np.pi * (420 + 260 * (t / dur)) * t) * 0.14
    env = np.sin(np.pi * (t / dur)) ** 0.75 * np.exp(-t * 2.2)
    # Micro paper texture modulation
    mod = 0.72 + 0.28 * np.sin(2 * np.pi * 68 * t)
    return (s1 + s2 + body) * env * mod


def synth_paper_rustle(dur=0.48, rng=None, bright=1.0):
    """Warm, tactile archival cotton-rag cardstock slide (zero harsh high-frequency hiss)."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    # Warm parchment frequency band (700-3100Hz) + gentle low woody body (260-750Hz)
    hi = bandpass(noise, 750 * bright, min(3600, 2900 * bright), 3) * 0.72
    mid = bandpass(noise, 240, 820, 2) * 0.58
    env = np.exp(-((t - dur * 0.42) / (dur * 0.28)) ** 2)
    env *= np.minimum(1.0, t / 0.045) * np.minimum(1.0, (dur - t) / 0.10)
    return (hi + mid) * env


def synth_ocean_plunge(dur=2.1, rng=None):
    """Smooth dive through layered ocean sheets + deep resonant sub-bass."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    # Time-varying lowpass sweep approximated via crossfading high/mid/low filtered noise
    n_hi = bandpass(noise, 900, 3200, 2)
    n_mid = bandpass(noise, 240, 950, 2)
    n_lo = lowpass(noise, 260, 3)
    w_hi = np.exp(-t * 2.8)
    w_mid = np.sin(np.pi * np.clip(t / (dur * 0.85), 0, 1))
    w_lo = np.clip(t / 0.6, 0, 1) * np.exp(-np.maximum(0, t - 0.7) * 1.1)
    whoosh = n_hi * w_hi * 0.35 + n_mid * w_mid * 0.55 + n_lo * w_lo * 0.9

    # Sub-bass plunge tone 115Hz -> 46Hz
    freq = 46.0 + 69.0 * np.exp(-t * 1.8)
    phase = 2 * np.pi * np.cumsum(freq) / SR
    sub = np.sin(phase) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 0.7
    return whoosh * 0.65 + sub * 0.48


def synth_sonar_ping(freq=784.0, dur=1.6):
    """Warm muffled underwater sonar / optical depth ping."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    sig = (
        np.sin(2 * np.pi * freq * t) * np.exp(-t * 3.1)
        + 0.32 * np.sin(2 * np.pi * freq * 1.5 * t) * np.exp(-t * 4.5)
    )
    attack = np.minimum(1.0, t / 0.012)
    return sig * attack


def synth_optical_tick(freq=1174.66, dur=0.22):
    """Clean, delicate optical pulse marimba/glass tick for map cables."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    sig = (
        np.sin(2 * np.pi * freq * t)
        + 0.28 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 18)
    )
    env = np.minimum(1.0, t / 0.004) * np.exp(-t * 14.0)
    return sig * env


def synth_metallic_slide(dur=0.55, base_f=520.0, rng=None):
    """Precision steel/copper cutaway telescopic slide + mechanical detent click."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    scrape = bandpass(noise, 1800, 5400, 3) * np.exp(-((t - dur * 0.4) / 0.16) ** 2) * 0.4
    ring = (
        np.sin(2 * np.pi * base_f * t) * 0.35
        + np.sin(2 * np.pi * base_f * 2.41 * t) * 0.22
    ) * np.exp(-t * 7.5) * np.minimum(1.0, t / 0.015)
    # Crisp detent click near end
    click_t = np.maximum(0, t - dur * 0.62)
    click = np.where(t >= dur * 0.62, np.sin(2 * np.pi * 2400 * click_t) * np.exp(-click_t * 95), 0.0)
    return scrape + ring + click * 0.45


def synth_glass_shimmer(dur=1.9):
    """Delicate crystalline light shimmer for hair-thin glass fibers."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    freqs = [1174.66, 1760.0, 2349.32, 2959.96]  # D6, A6, D7, F#7
    sig = np.zeros(n)
    for idx, f in enumerate(freqs):
        delay = idx * 0.09
        lt = np.maximum(0, t - delay)
        active = t >= delay
        env = np.where(active, np.minimum(1.0, lt / 0.04) * np.exp(-lt * (2.2 + idx * 0.35)), 0.0)
        sig += np.sin(2 * np.pi * f * lt) * env * (0.35 / (1 + idx * 0.3))
    return sig


def synth_anchor_drag(dur=1.85, rng=None):
    """Muffled underwater anchor drag across sandy seabed + dull iron chain clinks."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    rumble = lowpass(noise, 240, 3) * 0.9
    grit = bandpass(noise, 320, 1100, 2) * 0.35
    env = np.minimum(1.0, t / 0.22) * np.minimum(1.0, (dur - t) / 0.15)
    # Intermittent muffled metallic clinks
    clinks = np.zeros(n)
    for ct in [0.25, 0.72, 1.18, 1.56]:
        lt = np.maximum(0, t - ct)
        active = t >= ct
        c = (np.sin(2 * np.pi * 310 * lt) + 0.5 * np.sin(2 * np.pi * 495 * lt)) * np.exp(-lt * 22)
        clinks += np.where(active, c, 0.0) * 0.35
    return (rumble + grit + clinks) * env


def synth_cable_snap(dur=1.1, rng=None):
    """Dramatic underwater taut steel cable twang + crisp snap + signal-loss drop."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    # Crisp underwater snap transient (filtered smoothly so zero harsh clip)
    crack = bandpass(noise, 650, 3400, 2) * np.exp(-t * 24.0) * 1.10
    # Taut steel cable elastic recoil twang (260Hz -> 88Hz)
    twang_f = 88 + 175 * np.exp(-t * 14.0)
    twang = np.sin(2 * np.pi * np.cumsum(twang_f) / SR) * np.exp(-t * 7.0) * 0.65
    # Deep impact sub-thump
    thump_f = 44 + 110 * np.exp(-t * 22.0)
    thump = np.sin(2 * np.pi * np.cumsum(thump_f) / SR) * np.exp(-t * 7.5) * 0.85
    # Signal carrier power-down drop (500Hz -> 115Hz)
    drop_f = 115 + 385 * np.exp(-t * 4.2)
    drop = np.sin(2 * np.pi * np.cumsum(drop_f) / SR) * np.exp(-t * 3.6) * 0.28
    return crack + twang + thump + drop


def synth_winch_haul(dur=1.9, rng=None):
    """Subtle deep-sea repair ship hydraulic winch hum + soft surface wave lap."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    noise = rng.standard_normal(n)
    waves = bandpass(noise, 180, 750, 2) * (0.55 + 0.35 * np.sin(2 * np.pi * 0.7 * t)) * 0.4
    # Gentle mechanical cable-winch whirr (rising slightly as cable lifts)
    wf = 148.0 + 36.0 * (t / dur)
    whirr = (np.sin(2 * np.pi * np.cumsum(wf) / SR) * 0.3 + np.sin(2 * np.pi * np.cumsum(wf * 2) / SR) * 0.12)
    whirr *= 0.7 + 0.3 * np.sin(2 * np.pi * 12 * t)
    env = np.minimum(1.0, t / 0.25) * np.minimum(1.0, (dur - t) / 0.25)
    return (waves + whirr * 0.55) * env


def synth_splice_restore(dur=1.8):
    """Warm, luminous optical splice restoration chime."""
    n = int(dur * SR)
    t = np.linspace(0, dur, n, endpoint=False)
    # Warm D major 9th restoration chord (D5, A5, E6, F#6)
    notes = [(587.33, 0.0, 0.50), (880.0, 0.05, 0.38), (1318.51, 0.11, 0.24), (1479.98, 0.16, 0.20)]
    sig = np.zeros(n)
    for f, d, g in notes:
        lt = np.maximum(0, t - d)
        active = t >= d
        env = np.where(active, np.minimum(1.0, lt / 0.018) * np.exp(-lt * 2.1), 0.0)
        sig += np.sin(2 * np.pi * f * lt) * env * g
    return sig


def build_music_bed(total_dur, rng):
    """
    Warm, subtle editorial documentary underscore (low analog cello-pad in D,
    delicate rhythmic felt-pulse during exploration beats, dramatic dip at anchor snap,
    warm harmonic resolution at the 24-30s finale).
    """
    n = int(round(total_dur * SR))
    t = np.linspace(0, total_dur, n, endpoint=False)

    # Warm analog drone (D2=73.42Hz, A2=110Hz, D3=146.83Hz) with gentle LFO breath
    breath = 0.85 + 0.15 * np.sin(2 * np.pi * 0.18 * t)
    d2 = np.sin(2 * np.pi * 73.42 * t) + 0.25 * np.sin(2 * np.pi * 146.83 * t)
    a2 = np.sin(2 * np.pi * 110.0 * t + 0.4) * 0.55
    f3 = np.sin(2 * np.pi * 185.0 * t + 1.1) * 0.32  # F#3 warm third

    # Sculpt dynamic intensity envelope across the 5 documentary beats:
    # Quiet intro -> warm ocean swell -> steady exploration -> tense dip on anchor snap -> warm finale swell -> clean fade out
    bed_env = np.ones(n)
    bed_env *= np.clip(t / 1.0, 0, 1)  # Gentle 1s fade in
    # Dip dramatically during anchor snag/snap (18.4 - 20.4s) for tension!
    dip = 1.0 - 0.65 * np.exp(-((t - 19.3) / 0.9) ** 2)
    bed_env *= dip
    # Warm harmonic lift in finale (24.0 - 29.8s)
    finale_lift = 1.0 + 0.55 * np.clip((t - 23.8) / 1.4, 0, 1)
    bed_env *= finale_lift
    # Clean fade out at 28.6 -> 29.95s
    bed_env *= np.clip((29.92 - t) / 1.4, 0, 1)

    # F#3 blooms gently in Beat 2 and Beat 5 for emotional warmth
    third_env = (
        0.35 * np.exp(-((t - 8.2) / 3.0) ** 2)
        + 0.95 * np.clip((t - 24.0) / 1.2, 0, 1) * np.clip((29.9 - t) / 1.4, 0, 1)
    )
    pad_l = lowpass((d2 * 0.55 + a2 * 0.48 + f3 * third_env) * breath * bed_env, 420, 3)
    pad_r = lowpass((d2 * 0.52 + a2 * 0.54 + f3 * third_env * 1.05) * (0.85 + 0.15 * np.cos(2 * np.pi * 0.17 * t)) * bed_env, 440, 3)

    # Subtle editorial documentary felt-mallet pulse (100 BPM = 0.60s per beat) during Beats 2 & 3 & 5
    pulse_l = np.zeros(n)
    pulse_r = np.zeros(n)
    beat_step = 0.60
    notes_seq = [146.83, 220.0, 164.81, 220.0, 185.0, 220.0, 146.83, 293.66]
    idx = 0
    bt = 2.4
    while bt < 28.5:
        # Pause the pulse right during the anchor snag/snap tension (18.4 - 22.0s)
        if not (18.4 <= bt <= 22.0):
            f = notes_seq[idx % len(notes_seq)]
            amp = 0.16 if bt < 5.2 else (0.24 if bt < 17.0 else 0.20)
            if bt >= 24.0:
                amp = 0.25 * max(0.0, (28.8 - bt) / 4.8)
            dur = 0.42
            m = int(dur * SR)
            lt = np.linspace(0, dur, m, endpoint=False)
            note = (np.sin(2 * np.pi * f * lt) + 0.18 * np.sin(2 * np.pi * f * 2 * lt)) * np.minimum(1.0, lt / 0.015) * np.exp(-lt * 6.5)
            i0 = int(bt * SR)
            i1 = min(n, i0 + m)
            pan = -0.25 if (idx % 2 == 0) else 0.25
            pulse_l[i0:i1] += note[: i1 - i0] * amp * (0.7 - pan * 0.3)
            pulse_r[i0:i1] += note[: i1 - i0] * amp * (0.7 + pan * 0.3)
        bt += beat_step
        idx += 1

    bed = np.stack([pad_l * 0.24 + pulse_l * 0.48, pad_r * 0.24 + pulse_r * 0.48], axis=1)
    return bed


def main():
    with open(os.path.join(AUDIO_DIR, "timing.json"), "r", encoding="utf-8") as f:
        timing = json.load(f)

    total_dur = float(timing["total_duration"])
    n_samples = int(round(total_dur * SR))
    rng = np.random.default_rng(20261212)

    sfx_buf = np.zeros((n_samples, 2), dtype=np.float64)

    # --- BEAT 1 SFX (0.00 - 5.20s) ---
    # Two crimson grease-pencil X slashes over satellite
    add_stereo(sfx_buf, 0.50, synth_pencil_slash(0.38, rng), gain=0.42, pan=-0.15)
    add_stereo(sfx_buf, 0.86, synth_pencil_slash(0.38, rng), gain=0.46, pan=0.15)
    # Plunge down through paper-cut ocean waves into seabed
    add_stereo(sfx_buf, 1.45, synth_ocean_plunge(2.15, rng), gain=0.45, pan=0.0)
    add_stereo(sfx_buf, 1.55, synth_paper_rustle(0.45, rng, 0.9), gain=0.22, pan=-0.2)
    add_stereo(sfx_buf, 2.25, synth_paper_rustle(0.42, rng, 0.75), gain=0.18, pan=0.2)
    # Soft underwater sonar ping when reaching ocean floor
    add_stereo(sfx_buf, 3.15, synth_sonar_ping(698.46, 1.65), gain=0.16, pan=0.1)

    # --- BEAT 2 SFX (5.20 - 10.85s) ---
    # Tactile archival map open rustle
    add_stereo(sfx_buf, 5.18, synth_paper_rustle(0.55, rng, 1.15), gain=0.34, pan=0.0)
    # Delicate ascending crystalline optical ticks as subsea routes draw across oceans
    scale_notes = [587.33, 659.25, 739.99, 880.0, 987.77, 1174.66, 1318.51, 1479.98]
    for i, t_tick in enumerate([5.75, 6.28, 6.85, 7.42, 7.95, 8.48, 9.02, 9.58]):
        add_stereo(
            sfx_buf,
            t_tick,
            synth_optical_tick(scale_notes[i % len(scale_notes)], 0.24),
            gain=0.14,
            pan=-0.45 + (i / 7.0) * 0.9,
        )

    # --- BEAT 3 SFX (10.85 - 17.00s) ---
    # Drafting paper slide into cutaway table
    add_stereo(sfx_buf, 10.82, synth_paper_rustle(0.50, rng, 1.25), gain=0.32, pan=-0.1)
    # Caliper subtle mechanical click on Ø 21mm
    add_stereo(sfx_buf, 11.45, synth_metallic_slide(0.26, 880.0, rng), gain=0.18, pan=-0.35)
    # Steel armor helical sleeve reveal
    add_stereo(sfx_buf, 12.68, synth_metallic_slide(0.55, 620.0, rng), gain=0.26, pan=-0.1)
    # Copper power sleeve reveal
    add_stereo(sfx_buf, 13.68, synth_metallic_slide(0.52, 340.0, rng), gain=0.28, pan=0.15)
    # Hair-thin glass fibers crystalline light shimmer
    add_stereo(sfx_buf, 14.55, synth_glass_shimmer(2.1), gain=0.24, pan=0.25)
    add_stereo(sfx_buf, 15.75, synth_glass_shimmer(1.35), gain=0.20, pan=0.1)

    # --- BEAT 4 SFX (17.00 - 24.15s) ---
    # Transition paper-diorama wave plunge
    add_stereo(sfx_buf, 16.95, synth_paper_rustle(0.42, rng, 0.85), gain=0.24, pan=0.0)
    # Anchor dragging across sandy seabed
    add_stereo(sfx_buf, 17.10, synth_anchor_drag(1.85, rng), gain=0.40, pan=-0.32)
    # DRAMATIC CABLE SNAP right on "snap" (18.88s)!
    add_stereo(sfx_buf, 18.86, synth_cable_snap(0.95, rng), gain=0.58, pan=-0.2)
    # Repair ship arrival + hydraulic winch hauling cable up to bow sheave
    add_stereo(sfx_buf, 20.30, synth_winch_haul(1.95, rng), gain=0.34, pan=0.25)
    # Warm optical splice chime right on "splice" (22.18s)!
    add_stereo(sfx_buf, 22.16, synth_splice_restore(1.90), gain=0.34, pan=0.2)

    # --- BEAT 5 SFX (24.15 - 30.00s) ---
    # Majestic pullback paper-whoosh + warm harmonic global pulse
    add_stereo(sfx_buf, 24.12, synth_paper_rustle(0.55, rng, 0.8), gain=0.25, pan=0.0)
    add_stereo(sfx_buf, 24.25, synth_sonar_ping(587.33, 2.4), gain=0.14, pan=0.0)
    add_stereo(sfx_buf, 26.20, synth_splice_restore(2.8), gain=0.16, pan=0.0)

    # Layer subtle warm editorial music bed underneath SFX
    music_bed = build_music_bed(total_dur, rng)
    combined_bg = sfx_buf * 0.72 + music_bed * 0.62

    # Soft peak safety limit before saving WAV
    peak = np.max(np.abs(combined_bg)) + 1e-9
    if peak > 0.92:
        combined_bg *= 0.92 / peak

    bg_wav = os.path.join(AUDIO_DIR, "sfx_bed.wav")
    wavfile.write(bg_wav, SR, np.int16(np.clip(combined_bg, -1.0, 1.0) * 32767))
    print(f"Wrote {bg_wav} ({total_dur:.2f}s)")

    # Final Broadcast Mix via ffmpeg:
    # Sidechain-duck the SFX/music bed subtly under voiceover so narration is crystal clear,
    # mix together, and apply EBU R128 loudness normalization (-16 LUFS, -1.5 dBTP).
    vo_wav = os.path.join(AUDIO_DIR, "vo.wav")
    mix_wav = os.path.join(AUDIO_DIR, "mix.wav")

    filter_complex = (
        "[0:a]volume=1.05,asplit=2[vo_main][vo_sc];"
        "[1:a]volume=0.82[bg_raw];"
        "[bg_raw][vo_sc]sidechaincompress=threshold=0.03:ratio=3.2:attack=15:release=260:makeup=1.0[bg_ducked];"
        "[vo_main][bg_ducked]amix=inputs=2:duration=first:normalize=0,"
        "loudnorm=I=-16:TP=-1.5:LRA=11[out]"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            vo_wav,
            "-i",
            bg_wav,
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
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    print(f"Wrote broadcast-normalized mix: {mix_wav}")


if __name__ == "__main__":
    main()
