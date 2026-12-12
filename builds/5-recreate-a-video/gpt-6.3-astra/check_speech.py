"""Optional listening aid, separate from production."""

import numpy as np, sys, subprocess
from faster_whisper import WhisperModel

model = WhisperModel("medium.en", device="cpu", compute_type="int8", local_files_only=True)
for file in sys.argv[1:]:
    x = np.frombuffer(
        subprocess.check_output(
            [
                "ffmpeg",
                "-loglevel",
                "error",
                "-i",
                file,
                "-vn",
                "-ac",
                "1",
                "-ar",
                "16000",
                "-f",
                "f32le",
                "-",
            ]
        ),
        "f",
    ).copy()
    for seg in model.transcribe(x, language="en", beam_size=3, word_timestamps=True)[0]:
        print("%.2f–%.2f" % (seg.start, seg.end), seg.text, flush=True)
