"""Check the exported movie and the sync of the mechanical sounds."""

import json
import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy import signal

from timing import KEY_FRAMES, LANDING, TICKS, DEGREES_PER_TICK, dial_steps


def inspect_movie():
    info = json.loads(
        subprocess.check_output(
            [
                "ffprobe",
                "-v",
                "error",
                "-show_streams",
                "-show_format",
                "-of",
                "json",
                "out.mp4",
            ]
        )
    )
    video, audio = info["streams"]
    assert video["codec_name"] == "h264" and audio["codec_name"] == "aac"
    assert (
        video["width"],
        video["height"],
        video["r_frame_rate"],
        video["nb_frames"],
    ) == (1920, 1080, "30/1", "450")
    assert float(video["duration"]) == float(audio["duration"]) == 15
    assert float(video["start_time"]) == float(audio["start_time"]) == 0
    assert audio["channels"] == 2 and int(audio["sample_rate"]) == 48000
    print("15.000 s | 1920 × 1080 | 30 fps | H.264 | 48 kHz stereo AAC")
    raw = subprocess.check_output(
        [
            "ffmpeg",
            "-v",
            "error",
            "-xerror",
            "-i",
            "out.mp4",
            "-vf",
            "scale=320:180:flags=area",
            "-an",
            "-pix_fmt",
            "gray",
            "-f",
            "rawvideo",
            "-",
        ]
    )
    frames = np.frombuffer(raw, dtype="uint8").reshape(450, 180, 320)
    delta = np.abs(np.diff(frames.astype(np.int16), axis=0)).mean(axis=(1, 2))
    cuts = sorted((np.argsort(delta)[-4:] + 1).tolist())
    assert cuts == [60, 150, 240, 309], cuts
    assert delta.min() > 0, "Repeated frame"
    print("450 decoded frames, no identical neighbors. Cut frames", cuts)


def inspect_audio():
    raw = subprocess.check_output(
        ["ffmpeg", "-v", "error", "-xerror", "-i", "out.mp4", "-vn", "-f", "f32le", "-"]
    )
    mixed, sr = sf.read("tests/mix.wav")
    assert mixed.shape == (15 * 48000, 2) and sr == 48000
    x = mixed.mean(axis=1)
    y = np.frombuffer(raw, dtype="<f4").reshape(-1, 2)[: len(x)].mean(axis=1)
    lag = signal.correlation_lags(len(y), len(x))[
        signal.correlate(y, x, method="fft").argmax()
    ]
    assert abs(lag) < 16
    print("Delay from PCM to decoded AAC in samples", lag)
    top = signal.sosfilt(
        signal.butter(4, 1500, fs=sr, btype="highpass", output="sos"), y
    )
    for label, events in [
        ("Key presses", KEY_FRAMES),
        ("Encoder detents", TICKS),
        ("Worktop contact", [LANDING]),
    ]:
        offsets = []
        for f in events:
            t = f * (sr // 30)
            attack = np.abs(top[t - 800 : t + 800])
            offset = (attack.argmax() - 800) / 48
            assert attack.max() > 0.075 and abs(offset) < 6, (f, offset, attack.max())
            offsets.append(offset)
        print(
            label,
            "| largest absolute transient offset %.2f ms" % max(map(abs, offsets)),
        )
    for i, f in enumerate(TICKS):
        assert dial_steps(f) - dial_steps(f - 3) == (1 if i < 10 else -1)
        assert (3 - dial_steps(f)) * DEGREES_PER_TICK % 12 == 0
    sources = set(re.findall(r"/sfx/(\d+)/", Path("CREDITS.md").read_text()))
    assets = set(re.findall(r"sounds/(\d+).wav", Path("sounds.sha256").read_text()))
    assert sources == assets
    print(len(assets), "credited recordings match the asset manifest.")


if __name__ == "__main__":
    inspect_movie()
    inspect_audio()
