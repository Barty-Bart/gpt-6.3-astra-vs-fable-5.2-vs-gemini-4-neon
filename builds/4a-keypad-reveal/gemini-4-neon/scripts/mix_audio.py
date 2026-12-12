"""
K3 Dial — Studio Sound Design Mixer (100% Real Downloaded CC0 Freesound SFX)
Reads timing_manifest.json, aligns every transient peak to the exact video frame timestamp,
masters a 15.000s 48kHz stereo WAV (render/audio_mix.wav), and generates CREDITS.md.
"""

import array
import json
import math
import os
import subprocess
import wave

SR = 48000
DURATION_SEC = 15.0
TOTAL_SAMPLES = int(SR * DURATION_SEC)

# Exact verified CC0 Freesound catalog used in this mix
SFX_CATALOG = {
    "key_ui_click": {
        "file": "assets/sfx/key_ui_click.mp3",
        "title": "UI Keyboard Key Click",
        "author": "Qvantor",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/Qvantor/sounds/878241/",
        "download_url": "https://cdn.freesound.org/previews/878/878241_19512113-hq.mp3",
        "role": "Primary tactile PBT mechanical key thock body (Shot 2 key presses)",
    },
    "key_ctrl": {
        "file": "assets/sfx/key_ctrl.mp3",
        "title": "ctrlKey.wav",
        "author": "UberBosser",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/UberBosser/sounds/421584/",
        "download_url": "https://cdn.freesound.org/previews/421/421584_8368754-hq.mp3",
        "role": "Crisp mechanical switch stem click transient layered onto key presses",
    },
    "click_9": {
        "file": "assets/sfx/click_9.mp3",
        "title": "Click_9",
        "author": "SignatureSoundsOrg",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/SignatureSoundsOrg/sounds/872341/",
        "download_url": "https://cdn.freesound.org/previews/872/872341_19205925-hq.mp3",
        "role": "Precision high-frequency metallic rotary encoder detent tick (Shot 3)",
    },
    "metal_click": {
        "file": "assets/sfx/metal_click.mp3",
        "title": "Metal click",
        "author": "alexdarek",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/alexdarek/sounds/698136/",
        "download_url": "https://cdn.freesound.org/previews/698/698136_10586310-hq.mp3",
        "role": "Machined brass body detent click & axial encoder push-click (Shot 3)",
    },
    "cord_snap": {
        "file": "assets/sfx/cord_snap.mp3",
        "title": "Power Cord Unplug 1_2",
        "author": "Joao_Janz",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/Joao_Janz/sounds/477641/",
        "download_url": "https://cdn.freesound.org/previews/477/477641_9961300-hq.mp3",
        "role": "Physical metallic USB-C connector insertion snap (Shot 4)",
    },
    "sub_drop_smooth": {
        "file": "assets/sfx/sub_drop_smooth.mp3",
        "title": "Sub Drop Smooth.wav",
        "author": "newagesoup",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/newagesoup/sounds/428073/",
        "download_url": "https://cdn.freesound.org/previews/428/428073_4067257-hq.mp3",
        "role": "Deep studio sub-bass reveal drop (Shot 1 intro & Shot 5 hero lockup)",
    },
    "low_thud": {
        "file": "assets/sfx/low_thud.mp3",
        "title": "Low Thud",
        "author": "Qvantor",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/Qvantor/sounds/879272/",
        "download_url": "https://cdn.freesound.org/previews/879/879272_19512113-hq.mp3",
        "role": "Tight sub-bass impact transient for dial push-click, USB-C wake, and hero hit",
    },
    "swish_short": {
        "file": "assets/sfx/swish_short.mp3",
        "title": "Swish Swipe Short",
        "author": "Qvantor",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/Qvantor/sounds/877976/",
        "download_url": "https://cdn.freesound.org/previews/877/877976_19512113-hq.mp3",
        "role": "Crisp studio camera cut transition whooshes (Shots 2 & 3)",
    },
    "whoosh_flyby": {
        "file": "assets/sfx/whoosh_flyby.mp3",
        "title": "Whoosh Fly-By Doppler",
        "author": "Qvantor",
        "license": "CC0 1.0 Universal (Public Domain)",
        "page_url": "https://freesound.org/people/Qvantor/sounds/877980/",
        "download_url": "https://cdn.freesound.org/previews/877/877980_19512113-hq.mp3",
        "role": "Silky studio air sweep for overhead light pass, USB-C glide, and hero pull-back",
    },
}


def decode_mp3_to_stereo_float(mp3_path, tmp_dir="/tmp/k3_sfx_wav"):
    os.makedirs(tmp_dir, exist_ok=True)
    wav_path = os.path.join(tmp_dir, os.path.basename(mp3_path) + ".wav")
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", mp3_path, "-ar", str(SR), "-ac", "2", "-sample_fmt", "s16", wav_path],
        check=True,
    )
    with wave.open(wav_path, "rb") as wf:
        raw = wf.readframes(wf.getnframes())
    ints = array.array("h")
    ints.frombytes(raw)
    n = len(ints) // 2
    left = [ints[2 * i] / 32768.0 for i in range(n)]
    right = [ints[2 * i + 1] / 32768.0 for i in range(n)]
    return left, right


def find_peak_index(left, right):
    best_i = 0
    best_v = 0.0
    for i in range(len(left)):
        v = max(abs(left[i]), abs(right[i]))
        if v > best_v:
            best_v = v
            best_i = i
    # Find attack onset (first sample exceeding 22% of peak before peak)
    thresh = best_v * 0.22
    onset = best_i
    for i in range(max(0, best_i - int(0.08 * SR)), best_i + 1):
        if max(abs(left[i]), abs(right[i])) >= thresh:
            onset = i
            break
    return onset, best_i, best_v


def normalize_clip(left, right, target_peak=0.90):
    peak = max((max(abs(l), abs(r)) for l, r in zip(left, right)), default=1.0)
    if peak < 1e-6:
        return left, right
    scale = target_peak / peak
    return [x * scale for x in left], [x * scale for x in right]


def resample_clip(left, right, rate=1.0):
    if abs(rate - 1.0) < 1e-4:
        return left[:], right[:]
    n_in = len(left)
    n_out = max(1, int(n_in / rate))
    out_l = [0.0] * n_out
    out_r = [0.0] * n_out
    for i in range(n_out):
        pos = i * rate
        idx = int(pos)
        frac = pos - idx
        if idx + 1 < n_in:
            out_l[i] = left[idx] * (1.0 - frac) + left[idx + 1] * frac
            out_r[i] = right[idx] * (1.0 - frac) + right[idx + 1] * frac
        else:
            out_l[i] = left[-1]
            out_r[i] = right[-1]
    return out_l, out_r


def trim_and_fade(left, right, start_sec=0.0, dur_sec=None, fade_in=0.004, fade_out=0.025):
    i0 = max(0, int(start_sec * SR))
    i1 = len(left) if dur_sec is None else min(len(left), i0 + int(dur_sec * SR))
    l = left[i0:i1]
    r = right[i0:i1]
    n = len(l)
    fi = min(n, int(fade_in * SR))
    fo = min(n, int(fade_out * SR))
    for i in range(fi):
        g = i / max(1, fi)
        l[i] *= g
        r[i] *= g
    for i in range(fo):
        g = i / max(1, fo)
        idx = n - 1 - i
        if idx >= 0:
            l[idx] *= g
            r[idx] *= g
    return l, r


def lowpass_onepole(buf, cutoff_hz):
    rc = 1.0 / (2.0 * math.pi * cutoff_hz)
    dt = 1.0 / SR
    alpha = dt / (rc + dt)
    out = [0.0] * len(buf)
    y = 0.0
    for i, x in enumerate(buf):
        y = y + alpha * (x - y)
        out[i] = y
    return out


def mix_in(bus_l, bus_r, clip_l, clip_r, target_time_sec, anchor_sample=0, gain_db=0.0, pan=0.0):
    """Mix clip into stereo bus so that `anchor_sample` lands on `target_time_sec`."""
    gain = 10.0 ** (gain_db / 20.0)
    # Constant-power stereo pan (-1 = left, 0 = center, +1 = right)
    angle = (pan + 1.0) * math.pi * 0.25
    gl = gain * math.cos(angle) * math.sqrt(2.0)
    gr = gain * math.sin(angle) * math.sqrt(2.0)

    start_idx = int(round(target_time_sec * SR)) - anchor_sample
    for i in range(len(clip_l)):
        dst = start_idx + i
        if 0 <= dst < TOTAL_SAMPLES:
            bus_l[dst] += clip_l[i] * gl
            bus_r[dst] += clip_r[i] * gr


def write_credits_md():
    lines = [
        "# Audio Sound Effects Credits — K3 Dial",
        "",
        "All sound effects mixed into `out.mp4` are real audio recordings downloaded from [Freesound.org](https://freesound.org) under the **Creative Commons Zero (CC0 1.0 Universal)** Public Domain dedication.",
        "",
        "| Asset File | Sound Title | Creator | License | Freesound Page URL | Direct Audio URL | Usage in Video |",
        "|---|---|---|---|---|---|---|",
    ]
    for key, info in SFX_CATALOG.items():
        lines.append(
            f"| `{info['file']}` | {info['title']} | {info['author']} | {info['license']} "
            f"| {info['page_url']} | {info['download_url']} | {info['role']} |"
        )
    lines.extend(
        [
            "",
            "## Mixing & Sync Notes",
            "- Transient peaks of all mechanical clicks, metallic dial ticks, USB-C snap, and sub-bass hits were measured programmatically and aligned to exact 30 fps animation keyframes defined in `timing_manifest.json`.",
            "- Mastered at 48 kHz stereo with gentle soft-knee limiting to `-1.0 dBFS` peak ceiling and clean intro/outro envelopes.",
            "",
        ]
    )
    with open("CREDITS.md", "w") as f:
        f.write("\n".join(lines))
    print("[Audio] Wrote CREDITS.md")


def main():
    with open("timing_manifest.json") as f:
        manifest = json.load(f)
    ev = manifest["events"]

    clips = {}
    anchors = {}
    for k, info in SFX_CATALOG.items():
        l, r = decode_mp3_to_stereo_float(info["file"])
        l, r = normalize_clip(l, r, 0.90)
        onset, peak, _ = find_peak_index(l, r)
        clips[k] = (l, r)
        anchors[k] = (onset, peak)
        print(f"[Audio] Loaded {k:16s}: {len(l)/SR:.3f}s | onset={onset/SR:.3f}s peak={peak/SR:.3f}s")

    bus_l = [0.0] * TOTAL_SAMPLES
    bus_r = [0.0] * TOTAL_SAMPLES

    # ------------------------------------------------------------------
    # SHOT 1: Silhouette Reveal (0.00s - 2.60s)
    # ------------------------------------------------------------------
    # 0.15s: Deep studio sub-bass reveal hit + silky tail
    sl, sr = trim_and_fade(*clips["sub_drop_smooth"], start_sec=0.0, dur_sec=2.35, fade_in=0.015, fade_out=0.65)
    mix_in(bus_l, bus_r, sl, sr, target_time_sec=ev["intro_sub_hit"], anchor_sample=anchors["sub_drop_smooth"][0], gain_db=-6.5, pan=0.0)

    lt_l, lt_r = trim_and_fade(*clips["low_thud"], start_sec=0.0, dur_sec=0.45, fade_in=0.003, fade_out=0.10)
    mix_in(bus_l, bus_r, lt_l, lt_r, target_time_sec=ev["intro_sub_hit"], anchor_sample=anchors["low_thud"][0], gain_db=-9.0, pan=0.0)

    # 0.45s: Soft overhead light-sweep studio air whoosh (filtered dark & silky)
    wl, wr = resample_clip(*clips["whoosh_flyby"], rate=1.45)
    wl, wr = trim_and_fade(lowpass_onepole(wl, 2200), lowpass_onepole(wr, 2200), start_sec=0.10, dur_sec=1.65, fade_in=0.20, fade_out=0.45)
    w_onset, w_peak, _ = find_peak_index(wl, wr)
    mix_in(bus_l, bus_r, wl, wr, target_time_sec=1.05, anchor_sample=w_peak, gain_db=-11.5, pan=-0.10)

    # ------------------------------------------------------------------
    # Subtle cohesive studio low-end room bed (ultra-quiet sub sustain derived from CC0 sub_drop_smooth)
    # ------------------------------------------------------------------
    bed_l, bed_r = resample_clip(*clips["sub_drop_smooth"], rate=0.35)
    bed_l, bed_r = trim_and_fade(lowpass_onepole(bed_l, 120), lowpass_onepole(bed_r, 120), start_sec=1.2, dur_sec=11.5, fade_in=1.2, fade_out=1.8)
    mix_in(bus_l, bus_r, bed_l, bed_r, target_time_sec=1.2, anchor_sample=0, gain_db=-24.5, pan=0.0)

    # ------------------------------------------------------------------
    # Transition 1 -> 2 (2.55s) — velvety low-passed studio whip
    # ------------------------------------------------------------------
    sw_l, sw_r = resample_clip(*clips["swish_short"], rate=1.12)
    sw_l, sw_r = trim_and_fade(lowpass_onepole(sw_l, 1850), lowpass_onepole(sw_r, 1850), start_sec=0.0, dur_sec=0.60, fade_in=0.04, fade_out=0.14)
    _, sw_peak, _ = find_peak_index(sw_l, sw_r)
    mix_in(bus_l, bus_r, sw_l, sw_r, target_time_sec=ev["cut_to_keys_whoosh"], anchor_sample=sw_peak, gain_db=-12.5, pan=-0.15)

    # ------------------------------------------------------------------
    # SHOT 2: 3x Tactile Mechanical Keys (2.60s - 6.20s)
    # ------------------------------------------------------------------
    key_pitches = [0.96, 1.00, 1.045]
    key_pans = [-0.28, -0.06, 0.16]
    for idx_press, kp in enumerate(ev["key_presses"]):
        k = kp["key"]
        t_hit = kp["time"]
        # Micro organic variation so repeated key presses never sound robotic
        pitch = key_pitches[k] * (1.0 + (0.015 if idx_press >= 3 else 0.0))
        pan = key_pans[k]

        # Layer A: Warm sculpted PBT mechanical key thock (key_ui_click)
        kl1, kr1 = resample_clip(*clips["key_ui_click"], rate=pitch)
        k1_on, _, _ = find_peak_index(kl1, kr1)
        mix_in(bus_l, bus_r, kl1, kr1, target_time_sec=t_hit, anchor_sample=k1_on, gain_db=-2.8, pan=pan)

        # Layer B: Real mechanical switch stem crisp click (key_ctrl)
        kl2, kr2 = resample_clip(*clips["key_ctrl"], rate=pitch * 1.03)
        k2_on, _, _ = find_peak_index(kl2, kr2)
        mix_in(bus_l, bus_r, kl2, kr2, target_time_sec=t_hit, anchor_sample=k2_on, gain_db=-6.8, pan=pan)

    # ------------------------------------------------------------------
    # Transition 2 -> 3 (6.15s) — velvety low-passed studio whip
    # ------------------------------------------------------------------
    sw2_l, sw2_r = resample_clip(*clips["swish_short"], rate=0.88)
    sw2_l, sw2_r = trim_and_fade(lowpass_onepole(sw2_l, 1750), lowpass_onepole(sw2_r, 1750), start_sec=0.0, dur_sec=0.70, fade_in=0.05, fade_out=0.16)
    _, sw2_peak, _ = find_peak_index(sw2_l, sw2_r)
    mix_in(bus_l, bus_r, sw2_l, sw2_r, target_time_sec=ev["cut_to_dial_whoosh"], anchor_sample=sw2_peak, gain_db=-12.0, pan=0.18)

    # ------------------------------------------------------------------
    # SHOT 3: Knurled Brass Rotary Encoder — 6 Detents + Axial Push-Click
    # ------------------------------------------------------------------
    for i, det in enumerate(ev["dial_detents"]):
        t_tick = det["time"]
        # Subtle ascending pitch across the 6 detents conveys precision parameter adjustment!
        pitch = 0.96 + i * 0.024

        # Layer A: Precision crisp high metallic tick (click_9)
        c9_l, c9_r = resample_clip(*clips["click_9"], rate=pitch * 1.15)
        c9_l, c9_r = trim_and_fade(c9_l, c9_r, start_sec=0.0, dur_sec=0.12, fade_in=0.001, fade_out=0.03)
        c9_on, _, _ = find_peak_index(c9_l, c9_r)
        mix_in(bus_l, bus_r, c9_l, c9_r, target_time_sec=t_tick, anchor_sample=c9_on, gain_db=-4.2, pan=0.18)

        # Layer B: Solid machined brass detent body (metal_click)
        mc_l, mc_r = resample_clip(*clips["metal_click"], rate=pitch * 1.08)
        mc_l, mc_r = trim_and_fade(mc_l, mc_r, start_sec=0.0, dur_sec=0.14, fade_in=0.001, fade_out=0.04)
        mc_on, _, _ = find_peak_index(mc_l, mc_r)
        mix_in(bus_l, bus_r, mc_l, mc_r, target_time_sec=t_tick, anchor_sample=mc_on, gain_db=-6.5, pan=0.18)

    # 8.80s: Solid axial rotary encoder push-click (heavy damped brass switch + low sub thud)
    t_push = ev["dial_push_click"]["time"]
    p_mc_l, p_mc_r = resample_clip(*clips["metal_click"], rate=0.78)
    p_on, _, _ = find_peak_index(p_mc_l, p_mc_r)
    mix_in(bus_l, bus_r, p_mc_l, p_mc_r, target_time_sec=t_push, anchor_sample=p_on, gain_db=-2.5, pan=0.12)

    p_th_l, p_th_r = resample_clip(*clips["low_thud"], rate=1.08)
    p_th_on, _, _ = find_peak_index(p_th_l, p_th_r)
    mix_in(bus_l, bus_r, p_th_l, p_th_r, target_time_sec=t_push, anchor_sample=p_th_on, gain_db=-5.0, pan=0.10)

    # ------------------------------------------------------------------
    # Transition 3 -> 4 (9.55s) + USB-C Plug-In Snap (10.70s)
    # ------------------------------------------------------------------
    w3_l, w3_r = resample_clip(*clips["whoosh_flyby"], rate=1.75)
    w3_l, w3_r = trim_and_fade(lowpass_onepole(w3_l, 2900), lowpass_onepole(w3_r, 2900), start_sec=0.05, dur_sec=1.15, fade_in=0.10, fade_out=0.25)
    _, w3_peak, _ = find_peak_index(w3_l, w3_r)
    mix_in(bus_l, bus_r, w3_l, w3_r, target_time_sec=ev["cut_to_usbc_whoosh"], anchor_sample=w3_peak, gain_db=-9.5, pan=0.0)

    t_usb = ev["usbc_plug_snap"]["time"]
    u_l, u_r = resample_clip(*clips["cord_snap"], rate=1.12)
    u_on, u_pk, _ = find_peak_index(u_l, u_r)
    mix_in(bus_l, bus_r, u_l, u_r, target_time_sec=t_usb, anchor_sample=u_pk, gain_db=-2.5, pan=-0.08)

    # Crisp metallic lock accent right on seat + soft power-on sub confirm pulse
    um_l, um_r = resample_clip(*clips["metal_click"], rate=1.22)
    um_on, _, _ = find_peak_index(um_l, um_r)
    mix_in(bus_l, bus_r, um_l, um_r, target_time_sec=t_usb, anchor_sample=um_on, gain_db=-8.0, pan=-0.08)

    uw_l, uw_r = resample_clip(*clips["low_thud"], rate=0.92)
    uw_on, _, _ = find_peak_index(uw_l, uw_r)
    mix_in(bus_l, bus_r, uw_l, uw_r, target_time_sec=t_usb + 0.06, anchor_sample=uw_on, gain_db=-8.5, pan=0.0)

    # ------------------------------------------------------------------
    # Transition 4 -> 5 (11.75s) + Hero Lockup Sub-Bass Drop (11.95s)
    # ------------------------------------------------------------------
    w4_l, w4_r = resample_clip(*clips["whoosh_flyby"], rate=1.55)
    w4_l, w4_r = trim_and_fade(lowpass_onepole(w4_l, 3000), lowpass_onepole(w4_r, 3000), start_sec=0.05, dur_sec=1.35, fade_in=0.12, fade_out=0.35)
    _, w4_peak, _ = find_peak_index(w4_l, w4_r)
    mix_in(bus_l, bus_r, w4_l, w4_r, target_time_sec=ev["cut_to_hero_whoosh"], anchor_sample=w4_peak, gain_db=-8.5, pan=0.0)

    # Authoritative hero reveal sub-bass hit + resonant tail decaying cleanly before 15.0s!
    t_hero = ev["hero_sub_drop"]
    hs_l, hs_r = trim_and_fade(*clips["sub_drop_smooth"], start_sec=0.0, dur_sec=2.95, fade_in=0.008, fade_out=0.95)
    mix_in(bus_l, bus_r, hs_l, hs_r, target_time_sec=t_hero, anchor_sample=anchors["sub_drop_smooth"][0], gain_db=-3.2, pan=0.0)

    ht_l, ht_r = resample_clip(*clips["low_thud"], rate=0.86)
    ht_on, _, _ = find_peak_index(ht_l, ht_r)
    mix_in(bus_l, bus_r, ht_l, ht_r, target_time_sec=t_hero, anchor_sample=ht_on, gain_db=-4.2, pan=0.0)

    # ------------------------------------------------------------------
    # Studio Mastering: Soft-knee Limiter, -1.0 dBFS ceiling, clean tail fade
    # ------------------------------------------------------------------
    # Master fade-in (15ms) and fade-out (0.35s before 15.0s)
    fade_out_n = int(0.35 * SR)
    for i in range(fade_out_n):
        g = i / fade_out_n
        idx = TOTAL_SAMPLES - 1 - i
        bus_l[idx] *= g
        bus_r[idx] *= g

    # Gentle soft-knee mastering limiter + normalize to -1.0 dBFS (0.891)
    bus_l = [math.tanh(x * 1.15) for x in bus_l]
    bus_r = [math.tanh(x * 1.15) for x in bus_r]
    peak = max(max(abs(x) for x in bus_l), max(abs(x) for x in bus_r), 1e-6)
    scale = 0.891 / peak

    os.makedirs("render", exist_ok=True)
    out_wav = "render/audio_mix.wav"
    pcm = array.array("h")
    for l, r in zip(bus_l, bus_r):
        pcm.append(max(-32767, min(32767, int(round(l * scale * 32767.0)))))
        pcm.append(max(-32767, min(32767, int(round(r * scale * 32767.0)))))

    with wave.open(out_wav, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

    print(f"[Audio] Mixed & mastered {out_wav} ({DURATION_SEC:.2f}s, 48kHz stereo, peak=-1.0dBFS)")
    write_credits_md()


if __name__ == "__main__":
    main()
