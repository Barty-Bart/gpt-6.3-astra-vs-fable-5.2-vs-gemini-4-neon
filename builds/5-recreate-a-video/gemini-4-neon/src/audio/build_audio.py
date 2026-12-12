#!/usr/bin/env python3
"""
Procedural 22.5s cinematic soundtrack, SFX, and British neural narration builder.
100% freshly synthesized from scratch — zero audio lifted from reference.mp4.
"""

import os
import subprocess
import wave
import numpy as np

SR = 48000
DUR = 22.500
N = int(SR * DUR)

OUT_DIR = os.path.abspath("build/audio")
os.makedirs(OUT_DIR, exist_ok=True)


def midi_to_hz(m):
    return 440.0 * (2.0 ** ((m - 69) / 12.0))


def write_wav_stereo(path, left, right):
    left = np.clip(left, -0.99, 0.99)
    right = np.clip(right, -0.99, 0.99)
    interleaved = np.empty(left.size * 2, dtype=np.int16)
    interleaved[0::2] = (left * 32767.0).astype(np.int16)
    interleaved[1::2] = (right * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(interleaved.tobytes())


def add_note(buf_l, buf_r, t_start, dur, freq, amp=0.14, pan=0.0, brightness=1.0):
    i0 = int(t_start * SR)
    n_s = int(dur * SR)
    if i0 >= N or n_s <= 0:
        return
    i1 = min(N, i0 + n_s)
    k = i1 - i0
    t = np.arange(k, dtype=np.float64) / SR

    # Soft felt-piano / glass marimba harmonic envelope
    attack = np.minimum(1.0, t / 0.008)
    decay = np.exp(-t * (2.4 + 0.6 * brightness))
    env = attack * decay

    sig = (
        1.00 * np.sin(2 * np.pi * freq * t)
        + 0.32 * brightness * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 3.5)
        + 0.14 * brightness * np.sin(2 * np.pi * freq * 3.0 * t) * np.exp(-t * 5.2)
        + 0.05 * brightness * np.sin(2 * np.pi * freq * 4.0 * t) * np.exp(-t * 7.0)
    ) * env * amp

    gl = np.sqrt(0.5 * (1.0 - pan))
    gr = np.sqrt(0.5 * (1.0 + pan))
    buf_l[i0:i1] += sig * gl
    buf_r[i0:i1] += sig * gr


def add_pad_chord(buf_l, buf_r, t_start, dur, midi_notes, amp=0.065):
    i0 = int(t_start * SR)
    n_s = int(dur * SR)
    if i0 >= N or n_s <= 0:
        return
    i1 = min(N, i0 + n_s)
    k = i1 - i0
    t = np.arange(k, dtype=np.float64) / SR

    env = np.minimum(1.0, t / 0.85) * np.minimum(1.0, (dur - t) / 1.1)
    env = np.clip(env, 0.0, 1.0) ** 1.2

    l_acc = np.zeros(k, dtype=np.float64)
    r_acc = np.zeros(k, dtype=np.float64)
    for idx, m in enumerate(midi_notes):
        f = midi_to_hz(m)
        detune = 1.0022 if idx % 2 == 0 else 0.9978
        ph_l = 2 * np.pi * f * t
        ph_r = 2 * np.pi * (f * detune) * t
        # Warm analog strings + fifth shimmer
        sl = np.sin(ph_l) + 0.25 * np.sin(2 * ph_l) + 0.08 * np.sin(3 * ph_l)
        sr = np.sin(ph_r) + 0.25 * np.sin(2 * ph_r) + 0.08 * np.sin(3 * ph_r)
        l_acc += sl
        r_acc += sr

    scale = amp / max(1, len(midi_notes))
    buf_l[i0:i1] += l_acc * env * scale
    buf_r[i0:i1] += r_acc * env * scale


def simple_stereo_reverb(l, r):
    # Clean Schroeder-style multi-tap feedback delay network for spacious cinema bloom
    out_l = l.copy()
    out_r = r.copy()
    taps = [(0.043, 0.26), (0.079, 0.21), (0.127, 0.16), (0.193, 0.12), (0.281, 0.08)]
    for dt, gain in taps:
        d = int(dt * SR)
        out_l[d:] += r[:-d] * gain
        out_r[d:] += l[:-d] * gain
    return out_l, out_r


def synthesize_score_and_sfx():
    t = np.arange(N, dtype=np.float64) / SR
    left = np.zeros(N, dtype=np.float64)
    right = np.zeros(N, dtype=np.float64)
    rng = np.random.default_rng(6301)

    # 1. Opening cosmic sub-bass drone & impact pulse (0.0s - 3.5s)
    sub_env = np.exp(-((t - 0.15) / 1.4) ** 2) * 0.45 + 0.18 * np.clip(t / 1.2, 0, 1) * np.exp(-t / 16.0)
    sub_f = 36.71  # D1
    sub = (np.sin(2 * np.pi * sub_f * t) + 0.35 * np.sin(2 * np.pi * sub_f * 2 * t)) * sub_env * 0.24
    left += sub
    right += sub

    # 2. Warm evolving cinematic pad progression (D major -> Bm7 -> Gmaj7 -> Asus4 -> Dmaj9 -> F#m7 -> Gmaj9)
    chords = [
        (0.0, 4.4, [50, 57, 62, 66], 0.11),   # D major
        (3.8, 4.6, [47, 54, 59, 62], 0.12),   # Bm7
        (7.8, 4.6, [43, 50, 55, 62], 0.13),   # Gmaj7
        (11.8, 4.4, [45, 52, 57, 64], 0.14),  # A6/9
        (15.6, 4.4, [50, 57, 61, 66], 0.15),  # Dmaj7
        (19.4, 3.3, [43, 50, 57, 66], 0.18),  # Gmaj9 soaring finale
    ]
    for ts, dur, notes, amp in chords:
        add_pad_chord(left, right, ts, dur, notes, amp=amp)

    # 3. Signature shimmering crystalline arpeggio motif (starts softly at 0.3s, builds cleanly after wireframe wipe at 9.5s!)
    step = 0.265  # ~113 BPM 8th-note crystalline pulse
    arp_patterns = [
        [62, 66, 69, 74, 69, 66, 73, 69],  # D
        [59, 62, 66, 71, 66, 62, 69, 66],  # Bm
        [55, 62, 66, 71, 66, 62, 74, 69],  # Gmaj7
        [57, 61, 64, 69, 64, 61, 73, 69],  # A
    ]
    n_steps = int(DUR / step)
    for s in range(n_steps):
        ts = 0.20 + s * step
        if ts >= DUR - 0.1:
            break
        bar = (s // 8) % len(arp_patterns)
        m = arp_patterns[bar][s % 8]
        # Dynamic arc: gentle opening, blossoms at 9.5s wireframe reveal, lifts at 20.5s
        dyn = 0.45 + 0.35 * np.clip((ts - 2.0) / 7.0, 0, 1) + 0.35 * np.clip((ts - 9.4) / 1.5, 0, 1)
        pan = np.sin(s * 0.9) * 0.42
        add_note(left, right, ts, 0.95, midi_to_hz(m), amp=0.075 * dyn, pan=pan, brightness=0.85)
        # Octaved sparkling overtone after wireframe wipe (9.5s+)
        if ts >= 9.5 and s % 2 == 0:
            add_note(left, right, ts, 0.72, midi_to_hz(m + 12), amp=0.042 * dyn, pan=-pan, brightness=1.2)

    # Soft rhythmic pulse kick / warm bass throb from 10.5s onward
    beat = step * 2.0
    tb = 10.5
    while tb < DUR - 0.2:
        i0 = int(tb * SR)
        k = min(int(0.28 * SR), N - i0)
        tt = np.arange(k, dtype=np.float64) / SR
        f_env = 85.0 * np.exp(-tt * 28.0) + 42.0
        ph = 2 * np.pi * np.cumsum(f_env) / SR
        kick = np.sin(ph) * np.exp(-tt * 9.5) * 0.14
        left[i0:i0 + k] += kick
        right[i0:i0 + k] += kick
        tb += beat

    # 4. SFX: Solar lens flare warm harmonic shimmer (4.3s - 6.8s)
    sun_mask = np.exp(-((t - 5.2) / 0.85) ** 2)
    sun_sig = (np.sin(2 * np.pi * 587.33 * t) * 0.5 + np.sin(2 * np.pi * 880.0 * t) * 0.35) * sun_mask * 0.032
    left += sun_sig * 0.7
    right += sun_sig * 1.1

    # 5. SFX: Crystalline digital scanline sweep on geodesic wireframe transition (9.35s - 11.4s)
    scan_env = np.exp(-((t - 10.15) / 0.58) ** 2)
    scan_f = 420.0 + 1350.0 * np.clip((t - 9.35) / 2.0, 0, 1)
    scan_ph = 2 * np.pi * np.cumsum(scan_f) / SR
    # Band-limited noise + crystalline sweep
    raw_noise = rng.standard_normal(N)
    # Simple moving-average smoothing for silky air texture
    kernel = np.ones(18) / 18.0
    air_noise = np.convolve(raw_noise, kernel, mode="same")
    scan_sfx = (0.35 * np.sin(scan_ph) + 0.18 * np.sin(scan_ph * 1.5) + 0.45 * air_noise) * scan_env * 0.085
    left += scan_sfx * (0.65 + 0.35 * np.sin(t * 7.0))
    right += scan_sfx * (0.65 - 0.35 * np.sin(t * 7.0))

    # 6. SFX: Accelerating orbital dive whoosh toward sunlit daylight Earth (20.6s - 22.5s)
    dive_p = np.clip((t - 20.6) / 1.9, 0, 1)
    dive_env = (dive_p ** 1.8) * np.clip((DUR - t) / 0.18, 0, 1)
    dive_f = 95.0 + 340.0 * (dive_p ** 2.2)
    dive_ph = 2 * np.pi * np.cumsum(dive_f) / SR
    low_noise = np.convolve(raw_noise, np.ones(48) / 48.0, mode="same")
    dive_sfx = (0.55 * low_noise + 0.30 * np.sin(dive_ph)) * dive_env * 0.22
    left += dive_sfx
    right += dive_sfx

    # Spacious stereo cinema reverb
    left, right = simple_stereo_reverb(left, right)

    # Smooth micro fade-in/out to prevent clicks
    fade_in = np.clip(t / 0.06, 0, 1)
    fade_out = np.clip((DUR - t) / 0.15, 0, 1)
    left *= fade_in * fade_out
    right *= fade_in * fade_out

    # Normalize score peak gently to ~0.72 so narration has clear headroom
    pk = max(np.max(np.abs(left)), np.max(np.abs(right)), 1e-6)
    left = left / pk * 0.62
    right = right / pk * 0.62

    score_path = os.path.join(OUT_DIR, "act1_score_sfx.wav")
    write_wav_stereo(score_path, left, right)
    print(f"Synthesized score & SFX -> {score_path}")
    return score_path


def synthesize_narration():
    lines = [
        (1.50, "+12%", "Today, we're launching GPT-6.3 Astra."),
        (5.45, "+8%", "Built for your hardest projects across professional work and coding."),
        (11.10, "+4%", "It's our best visual model ever."),
        (14.35, "+8%", "In fact, everything you're seeing was created by GPT-6.3 Astra using code and animation software."),
    ]
    rendered = []
    for idx, (ts, rate, text) in enumerate(lines):
        mp3_path = os.path.join(OUT_DIR, f"vo_{idx}.mp3")
        wav_path = os.path.join(OUT_DIR, f"vo_{idx}.wav")
        # Try free neural British voice via edge-tts first
        cmd = [
            "uvx", "edge-tts",
            "--voice", "en-GB-RyanNeural",
            "--rate", rate,
            "--pitch", "-2Hz",
            "--text", text,
            "--write-media", mp3_path,
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode == 0 and os.path.exists(mp3_path) and os.path.getsize(mp3_path) > 1000:
            subprocess.run(
                ["ffmpeg", "-y", "-i", mp3_path, "-ar", str(SR), "-ac", "2", wav_path],
                check=True, capture_output=True,
            )
            print(f"[edge-tts en-GB-RyanNeural] Line {idx} @ {ts:.2f}s -> {wav_path}")
        else:
            # Offline fallback to macOS British voice Daniel
            aiff_path = os.path.join(OUT_DIR, f"vo_{idx}.aiff")
            subprocess.run(["say", "-v", "Daniel", "-r", "178", "-o", aiff_path, text], check=True)
            subprocess.run(
                ["ffmpeg", "-y", "-i", aiff_path, "-ar", str(SR), "-ac", "2", wav_path],
                check=True, capture_output=True,
            )
            print(f"[macOS say Daniel fallback] Line {idx} @ {ts:.2f}s -> {wav_path}")
        rendered.append((ts, wav_path))
    return rendered


def mix_all(score_path, vo_lines):
    inputs = ["-i", score_path]
    filter_parts = ["[0:a]volume=0.52[bg]"]
    vo_labels = []
    for i, (ts, wpath) in enumerate(vo_lines):
        inputs.extend(["-i", wpath])
        delay_ms = int(round(ts * 1000))
        lbl = f"v{i}"
        # Warm broadcast vocal EQ + clean presence + exact timing delay
        filter_parts.append(
            f"[{i+1}:a]highpass=f=85,equalizer=f=2800:width_type=o:width=1.4:g=2.2,adelay={delay_ms}|{delay_ms},volume=1.35[{lbl}]"
        )
        vo_labels.append(f"[{lbl}]")

    all_mix_in = "[bg]" + "".join(vo_labels)
    n_in = 1 + len(vo_lines)
    filter_parts.append(
        f"{all_mix_in}amix=inputs={n_in}:duration=first:dropout_transition=0:normalize=0,"
        f"atrim=0:{DUR:.3f},apad=whole_dur={DUR:.3f},"
        f"loudnorm=I=-16:TP=-1.5:LRA=11[out]"
    )
    fc = ";".join(filter_parts)

    mix_wav = os.path.join(OUT_DIR, "act1_mix.wav")
    mix_m4a = os.path.join(OUT_DIR, "act1_mix.m4a")
    subprocess.run(
        ["ffmpeg", "-y", *inputs, "-filter_complex", fc, "-map", "[out]", "-ar", str(SR), "-ac", "2", mix_wav],
        check=True,
    )
    subprocess.run(
        ["ffmpeg", "-y", "-i", mix_wav, "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-ac", "2", mix_m4a],
        check=True,
    )
    print(f"Final mixed 22.5s stereo audio -> {mix_m4a}")


if __name__ == "__main__":
    score = synthesize_score_and_sfx()
    vo = synthesize_narration()
    mix_all(score, vo)
