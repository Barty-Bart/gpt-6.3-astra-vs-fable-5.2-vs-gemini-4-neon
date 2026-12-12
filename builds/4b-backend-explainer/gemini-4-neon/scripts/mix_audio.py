#!/usr/bin/env python3
"""Mix voiceover narration, timed CC0 Kenney SFX, subtle air whooshes, and a ducked studio ambient bed."""

import json
import subprocess
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, filtfilt, sosfilt

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
KENNEY_DIR = ROOT / "assets" / "sfx" / "kenney-interface-sounds"
SR = 48000


def load_wav_stereo(path: Path) -> np.ndarray:
    """Load any WAV/audio file via ffmpeg to float64 stereo 48kHz [-1, 1]."""
    tmp = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(path),
            "-ar",
            str(SR),
            "-ac",
            "2",
            "-f",
            "f32le",
            "pipe:1",
        ]
    )
    arr = np.frombuffer(tmp, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    return arr


def save_wav_stereo(path: Path, data: np.ndarray) -> None:
    clipped = np.clip(data, -0.99, 0.99)
    pcm = (clipped * 32767.0).astype(np.int16)
    wavfile.write(str(path), SR, pcm)


def synth_whoosh(duration: float = 0.55, f_start: float = 280.0, f_end: float = 1150.0, pan: float = 0.0) -> np.ndarray:
    """Clean, warm studio air-whoosh using swept bandpass filtered pink-ish noise."""
    n = int(SR * duration)
    rng = np.random.default_rng(int(f_start * 10 + f_end))
    # Smooth pink-ish noise (lowpassed white noise)
    white = rng.standard_normal(n)
    b_p, a_p = butter(2, 1800 / (SR / 2), btype="low")
    noise = filtfilt(b_p, a_p, white)

    # Time-varying envelope & gentle dual-band sweep
    t = np.linspace(0.0, 1.0, n)
    env = np.sin(np.pi * t) ** 1.7

    # Crossfade between low and high bandpass versions for smooth sweep
    b1, a1 = butter(2, [max(90, f_start * 0.65) / (SR / 2), min(6000, f_start * 1.65) / (SR / 2)], btype="band")
    b2, a2 = butter(2, [max(90, f_end * 0.65) / (SR / 2), min(6000, f_end * 1.65) / (SR / 2)], btype="band")
    low_band = filtfilt(b1, a1, noise)
    high_band = filtfilt(b2, a2, noise)
    swept = low_band * (1.0 - t) + high_band * t
    swept = swept * env
    peak = np.max(np.abs(swept)) + 1e-9
    swept = swept / peak

    # Stereo width & subtle pan movement
    pan_curve = np.linspace(pan - 0.25, pan + 0.25, n)
    pan_curve = np.clip(pan_curve, -0.7, 0.7)
    left = swept * np.sqrt(0.5 * (1.0 - pan_curve))
    right = swept * np.sqrt(0.5 * (1.0 + pan_curve))
    return np.stack([left, right], axis=1)


def synth_ambient_bed(total_duration: float) -> np.ndarray:
    """Warm, ultra-subtle architectural minimalist pad (Cadd9 -> Fmaj7 -> Am9 -> Cadd9)."""
    n = int(round(total_duration * SR))
    t = np.arange(n) / SR
    out = np.zeros((n, 2), dtype=np.float64)

    # Soft harmonic chords (Hz)
    chords = [
        (0.0, total_duration * 0.27, [130.81, 196.00, 293.66, 329.63]),   # Cadd9
        (total_duration * 0.25, total_duration * 0.54, [174.61, 220.00, 261.63, 329.63]),  # Fmaj7
        (total_duration * 0.52, total_duration * 0.79, [110.00, 196.00, 246.94, 329.63]),  # Am9
        (total_duration * 0.77, total_duration, [130.81, 196.00, 261.63, 329.63, 392.00]), # Cmaj warm resolve
    ]

    for c_idx, (t0, t1, freqs) in enumerate(chords):
        i0 = int(max(0, t0 * SR))
        i1 = int(min(n, t1 * SR))
        if i1 <= i0:
            continue
        seg_t = t[i0:i1] - t0
        seg_dur = (i1 - i0) / SR
        fade_in = np.clip(seg_t / 1.4, 0.0, 1.0)
        fade_out = np.clip((seg_dur - seg_t) / 1.6, 0.0, 1.0)
        env = np.sin(0.5 * np.pi * fade_in) * np.sin(0.5 * np.pi * fade_out)

        layer_l = np.zeros(i1 - i0)
        layer_r = np.zeros(i1 - i0)
        for k, f in enumerate(freqs):
            # Subtle stereo detune for airy warmth
            detune = 0.0018 * (k - 1.5)
            osc_l = np.sin(2.0 * np.pi * f * (1.0 - detune) * seg_t)
            osc_r = np.sin(2.0 * np.pi * f * (1.0 + detune) * seg_t)
            # Soft 2nd harmonic
            osc_l += 0.14 * np.sin(2.0 * np.pi * (2.0 * f) * seg_t)
            osc_r += 0.14 * np.sin(2.0 * np.pi * (2.0 * f) * seg_t)
            amp = 1.0 / (len(freqs) * (1.0 + 0.18 * k))
            layer_l += osc_l * amp
            layer_r += osc_r * amp

        out[i0:i1, 0] += layer_l * env
        out[i0:i1, 1] += layer_r * env

    # Gentle breathing shimmer LFO + warm lowpass
    lfo = 0.88 + 0.12 * np.sin(2.0 * np.pi * 0.16 * t)
    out *= lfo[:, None]
    sos = butter(3, 620.0 / (SR / 2), btype="low", output="sos")
    out[:, 0] = sosfilt(sos, out[:, 0])
    out[:, 1] = sosfilt(sos, out[:, 1])

    # Master fade-in & fade-out
    master_in = np.clip(t / 1.2, 0.0, 1.0)
    master_out = np.clip((total_duration - t) / 1.8, 0.0, 1.0)
    out *= (master_in * master_out)[:, None]

    peak = np.max(np.abs(out)) + 1e-9
    return out / peak


def place_clip(bus: np.ndarray, clip: np.ndarray, time_sec: float, gain_db: float, pan: float = 0.0) -> None:
    gain = 10.0 ** (gain_db / 20.0)
    start = int(round(time_sec * SR))
    if start < 0:
        clip = clip[-start:]
        start = 0
    end = min(len(bus), start + len(clip))
    if end <= start:
        return
    seg = clip[: end - start] * gain
    # Apply subtle pan bias
    if pan != 0.0:
        mono = 0.5 * (seg[:, 0] + seg[:, 1])
        gl = np.sqrt(0.5 * (1.0 - np.clip(pan, -0.8, 0.8)))
        gr = np.sqrt(0.5 * (1.0 + np.clip(pan, -0.8, 0.8)))
        seg = np.stack([mono * gl, mono * gr], axis=1)
    bus[start:end] += seg


def find_word_time(beat: dict, keyword: str, fallback_frac: float) -> float:
    kw = keyword.lower()
    for w in beat.get("words", []):
        if kw in w["text"].lower():
            return beat["speak_start"] + w["offset"]
    return beat["speak_start"] + beat["duration"] * fallback_frac


def main():
    timeline_path = BUILD / "timeline.json"
    timeline = json.loads(timeline_path.read_text())
    total_duration = float(timeline["total_duration"])
    beats = {b["id"]: b for b in timeline["beats"]}

    # 1. Process voiceover with gentle studio EQ & compression
    vo_raw = BUILD / "vo_master.wav"
    vo_proc = BUILD / "vo_processed.wav"
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(vo_raw),
            "-af",
            "highpass=f=80,equalizer=f=3200:t=q:w=1.2:g=1.6,equalizer=f=220:t=q:w=1.0:g=-1.2,acompressor=threshold=-18dB:ratio=2.6:attack=8:release=110:makeup=2.5",
            "-ar",
            str(SR),
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(vo_proc),
        ],
        check=True,
    )

    vo = load_wav_stereo(vo_proc)
    n_samples = int(round(total_duration * SR))
    if len(vo) < n_samples:
        vo = np.pad(vo, ((0, n_samples - len(vo)), (0, 0)))
    else:
        vo = vo[:n_samples]

    # Normalize VO cleanly to -3 dBFS peak before mixing
    vo_peak = np.max(np.abs(vo)) + 1e-9
    vo = vo * (0.70 / vo_peak)

    # 2. Compute smooth VO speech envelope for subtle sidechain ducking of the ambient bed
    vo_mono = np.abs(0.5 * (vo[:, 0] + vo[:, 1]))
    win = int(SR * 0.18)
    kernel = np.ones(win) / win
    vo_env = np.convolve(vo_mono, kernel, mode="same")
    vo_speech_mask = np.clip(vo_env / 0.08, 0.0, 1.0)
    # Duck ambient bed smoothly by ~6 dB during narration
    bed_duck = 1.0 - 0.50 * vo_speech_mask

    # 3. Build SFX bus using Kenney CC0 Interface Sounds + clean stereo air whooshes
    sfx_bus = np.zeros((n_samples, 2), dtype=np.float64)
    sfx_cache = {}

    def ksound(name: str) -> np.ndarray:
        if name not in sfx_cache:
            sfx_cache[name] = load_wav_stereo(KENNEY_DIR / name)
        return sfx_cache[name]

    sfx_events = []

    def add_sfx(name: str, t: float, gain_db: float, pan: float = 0.0, note: str = ""):
        place_clip(sfx_bus, ksound(name), t, gain_db, pan)
        sfx_events.append({"sfx": f"kenney/{name}", "time": round(t, 3), "gain_db": gain_db, "note": note})

    def add_whoosh(t: float, dur: float, f0: float, f1: float, gain_db: float, pan: float = 0.0, note: str = ""):
        w = synth_whoosh(dur, f0, f1, pan)
        place_clip(sfx_bus, w, t, gain_db, 0.0)
        sfx_events.append({"sfx": "procedural/air_whoosh", "time": round(t, 3), "gain_db": gain_db, "note": note})

    # Beat 0: Hook & Click
    b0 = beats["hook"]
    t_click = find_word_time(b0, "click", 0.72)
    add_sfx("click_002.wav", t_click, -9.5, -0.25, "3D mouse click on browser CTA")
    add_sfx("switch_006.wav", t_click + 0.04, -15.0, -0.2, "Tactile button detent")
    add_sfx("open_001.wav", t_click + 0.25, -16.0, -0.15, "Request packet launch")

    # Beat 1: DNS / CDN & Load Balancer
    b1 = beats["cdn_lb"]
    t_cdn = find_word_time(b1, "CDN", 0.22)
    t_lb = find_word_time(b1, "load", 0.55)
    add_whoosh(b1["beat_start"], 0.55, 260, 880, -21.0, -0.1, "Camera glide to CDN & LB")
    add_sfx("glass_001.wav", t_cdn, -14.5, -0.1, "Cloudflare CDN edge hit")
    add_sfx("select_004.wav", t_lb, -14.0, 0.05, "NGINX load balancer arrival")
    add_sfx("tick_001.wav", t_lb + 0.35, -18.0, 0.1, "Traffic split tick 1")
    add_sfx("tick_001.wav", t_lb + 0.55, -19.0, 0.15, "Traffic split tick 2")
    add_sfx("tick_001.wav", t_lb + 0.75, -18.5, 0.2, "Traffic split tick 3")

    # Beat 2: API Server & Redis Cache
    b2 = beats["api_cache"]
    t_api = find_word_time(b2, "API", 0.08)
    t_redis = find_word_time(b2, "Redis", 0.42)
    t_ms = find_word_time(b2, "millisecond", 0.80)
    add_whoosh(b2["beat_start"], 0.55, 320, 960, -21.5, 0.1, "Camera orbit to API & Redis")
    add_sfx("pluck_001.wav", t_api + 0.1, -15.5, 0.05, "API server receives request")
    add_sfx("glass_006.wav", t_redis, -13.5, 0.25, "Redis in-memory lookup")
    add_sfx("confirmation_001.wav", t_ms, -15.5, 0.2, "Sub-millisecond cache pulse")

    # Beat 3: PostgreSQL & Async Queue
    b3 = beats["db_queue"]
    t_miss = find_word_time(b3, "miss", 0.08)
    t_pg = find_word_time(b3, "PostgreSQL", 0.30)
    t_queue = find_word_time(b3, "queue", 0.78)
    add_whoosh(b3["beat_start"], 0.60, 240, 760, -21.0, 0.15, "Camera move to PostgreSQL & RabbitMQ")
    add_sfx("drop_002.wav", t_pg, -13.5, -0.1, "PostgreSQL cylinder query")
    add_sfx("bong_001.wav", t_pg + 0.22, -17.5, -0.05, "Database vault resonant read")
    add_sfx("toggle_002.wav", t_queue - 0.55, -15.5, 0.25, "Async job queued 1")
    add_sfx("toggle_003.wav", t_queue - 0.25, -15.5, 0.30, "Async job queued 2")
    add_sfx("drop_004.wav", t_queue + 0.05, -15.0, 0.35, "Background worker picks up task")

    # Beat 4: Instant Response Back to Browser
    b4 = beats["response"]
    t_races = find_word_time(b4, "races", 0.22)
    t_screen = find_word_time(b4, "screen", 0.72)
    add_whoosh(t_races - 0.1, 0.75, 350, 1450, -18.5, 0.0, "High-speed response sweep back")
    add_sfx("maximize_006.wav", t_races, -15.5, 0.1, "200 OK return packet launch")
    add_sfx("confirmation_002.wav", t_screen, -12.0, -0.2, "Browser UI updated 200 OK")
    add_sfx("glass_004.wav", t_screen + 0.14, -16.0, -0.15, "Crisp glass UI sparkle")

    # Beat 5: Closing Takeaway Overview
    b5 = beats["closing"]
    t_one = find_word_time(b5, "One", 0.0)
    t_seven = find_word_time(b5, "Seven", 0.32)
    t_hundred = find_word_time(b5, "hundred", 0.66)
    add_whoosh(b5["beat_start"] - 0.1, 0.85, 220, 680, -20.5, 0.0, "Hero bird's-eye camera pull-back")
    add_sfx("tick_002.wav", t_one, -16.5, 0.0, "Beat accent: One click")
    add_sfx("tick_002.wav", t_seven, -16.5, 0.0, "Beat accent: Seven layers")
    add_sfx("confirmation_001.wav", t_hundred + 0.35, -14.5, 0.0, "Final crisp resolve chime")

    # 4. Generate subtle ambient bed (-27 dB nominal, ducked under VO)
    bed = synth_ambient_bed(total_duration)
    bed_gain = 10.0 ** (-25.5 / 20.0)
    bed_ducked = bed * bed_gain * bed_duck[:, None]

    # 5. Sum buses: VO fully dominant + subtle SFX + ultra-subtle ducked bed
    pre_master = vo + sfx_bus + bed_ducked
    pre_master_path = BUILD / "audio_premaster.wav"
    save_wav_stereo(pre_master_path, pre_master)

    # 6. Two-pass EBU R128 loudnorm via ffmpeg (-16 LUFS, -1.5 dBTP)
    master_wav = BUILD / "audio_master.wav"
    pass1 = subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-i",
            str(pre_master_path),
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json",
            "-f",
            "null",
            "-",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    # Parse loudnorm stats from stderr
    stderr = pass1.stderr
    j_start = stderr.rfind("{")
    j_end = stderr.rfind("}") + 1
    stats = json.loads(stderr[j_start:j_end])

    ln_filter = (
        f"loudnorm=I=-16:TP=-1.5:LRA=11:"
        f"measured_I={stats['input_i']}:"
        f"measured_TP={stats['input_tp']}:"
        f"measured_LRA={stats['input_lra']}:"
        f"measured_thresh={stats['input_thresh']}:"
        f"offset={stats['target_offset']}:"
        f"linear=true"
    )
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-v",
            "error",
            "-i",
            str(pre_master_path),
            "-af",
            ln_filter,
            "-ar",
            str(SR),
            "-ac",
            "2",
            "-c:a",
            "pcm_s16le",
            str(master_wav),
        ],
        check=True,
    )

    # Record exact cue markers into timeline.json so 3D animations sync to the exact millisecond!
    t_spread = find_word_time(b1, "spreading", 0.68)
    timeline["cues"] = {
        "click": round(t_click, 4),
        "cdn_hit": round(t_cdn, 4),
        "lb_hit": round(t_lb, 4),
        "lb_spread": round(t_spread, 4),
        "api_hit": round(t_api, 4),
        "redis_hit": round(t_redis, 4),
        "redis_ms": round(t_ms, 4),
        "cache_miss": round(t_miss, 4),
        "pg_hit": round(t_pg, 4),
        "queue_hit": round(t_queue, 4),
        "response_launch": round(t_races, 4),
        "screen_update": round(t_screen, 4),
        "closing_one": round(t_one, 4),
        "closing_seven": round(t_seven, 4),
        "closing_hundred": round(t_hundred, 4),
    }
    timeline["sfx_events"] = sfx_events
    timeline_path.write_text(json.dumps(timeline, indent=2))
    print(f"Mixed {len(sfx_events)} SFX events + ducked ambient bed -> {master_wav.relative_to(ROOT)}")
    print(f"Measured pre-norm I={stats['input_i']} LUFS, TP={stats['input_tp']} dBTP -> normalized to -16.0 LUFS")
    print("Cues synced to timeline.json:", json.dumps(timeline["cues"], indent=2))


if __name__ == "__main__":
    main()
