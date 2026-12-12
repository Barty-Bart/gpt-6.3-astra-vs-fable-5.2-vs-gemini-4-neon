#!/usr/bin/env python3
"""Encode deterministic PNG frame sequence + mastered audio into studio-grade out.mp4."""

import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BUILD = ROOT / "build"
FRAMES = BUILD / "frames"
AUDIO = BUILD / "audio_master.wav"
OUT_MP4 = ROOT / "out.mp4"


def main():
    timeline = json.loads((BUILD / "timeline.json").read_text())
    fps = int(timeline["fps"])
    total_frames = int(timeline["total_frames"])

    existing = sorted(FRAMES.glob("frame_*.png"))
    if len(existing) < total_frames:
        raise RuntimeError(f"Expected {total_frames} frames in {FRAMES}, found {len(existing)}")

    print(f"Encoding {len(existing)} PNG frames @ {fps} fps + {AUDIO.name} -> {OUT_MP4.name}...")
    subprocess.run(
        [
            "ffmpeg",
            "-y",
            "-framerate",
            str(fps),
            "-i",
            str(FRAMES / "frame_%04d.png"),
            "-i",
            str(AUDIO),
            "-c:v",
            "libx264",
            "-profile:v",
            "high",
            "-level",
            "4.2",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "16",
            "-preset",
            "slow",
            "-movflags",
            "+faststart",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-shortest",
            str(OUT_MP4),
        ],
        check=True,
    )

    # Probe final output
    probe = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_format",
            "-show_streams",
            "-of",
            "json",
            str(OUT_MP4),
        ],
        text=True,
    )
    info = json.loads(probe)
    fmt = info["format"]
    print(f"Encoded {OUT_MP4.name}: duration={float(fmt['duration']):.3f}s, size={int(fmt['size'])/1e6:.2f} MB")
    for s in info["streams"]:
        if s["codec_type"] == "video":
            print(f"  Video: {s['codec_name']} {s['width']}x{s['height']} @ {s['r_frame_rate']} fps, pix_fmt={s['pix_fmt']}")
        elif s["codec_type"] == "audio":
            print(f"  Audio: {s['codec_name']} {s['sample_rate']}Hz {s['channels']}ch {int(s.get('bit_rate', 0))/1000:.0f}kbps")


if __name__ == "__main__":
    main()
