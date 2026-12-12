# The 2-Minute Rule for Beating Procrastination

[Play the finished Short](out.mp4) · [Narration](script.txt) · [Sources and licenses](CREDITS.md)

25.000 seconds, 750 frames at 30 fps. The file is a 1080 × 1920 H.264 High Profile MP4 with BT.709 color, 4:2:0 chroma, fast start and 48 kHz stereo AAC audio.

## Rebuild

Use Node.js 24 with npm, Python 3.14 and FFmpeg with libx264, AAC, loudnorm and ffprobe on the executable path. The production run used macOS arm64, FFmpeg 9.0.2 and Python 3.14.7. Allow about 2 GB of temporary space. From this directory, run the following commands in a POSIX shell.

```sh
npm ci
python3.14 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
sh render.sh
```

If using uv, the equivalent Python setup is `uv venv --python 3.14 .venv` followed by `uv pip install -r requirements.txt`. An existing environment can be selected with `PYTHON=/path/to/python sh render.sh`. Set `JOBS=2` for a lower concurrency render. The default is five workers.

All visual assets, the recorded voice and the original word boundaries are included. After dependency installation the standard build runs offline. It checks the safe area, regenerates the stereo mix, writes 750 numbered PNGs under `build/frames`, replaces `out.mp4` and decodes it for verification. The frame number determines all camera moves and drawing variations. The audio generator uses a fixed random seed. Different codec builds or platforms can vary slightly.

## Edit or inspect

- `src/ink.mjs` creates a Three.js scene of layered planes, a perspective camera, paper texture and drawing tools. The CPU renderer projects three corners of each camera-parallel plane to obtain the exact Canvas transform. Skia rasterizes the paths directly at delivery resolution.
- `src/hero.mjs` animates the poses, hands, facial expressions and headband. `src/props.mjs` draws the boulder, mountain, pages, light bulb, stone and snowball.
- `src/timing.mjs` reads the words, start times and durations in `assets/words.json`. It maps the voice to the movie clock with a 32 ms offset for MP3 decoding. The narration plays at its original speed. `src/titles.mjs` animates individual words. `src/timeline.mjs` drives the seven scenes, the cuts and the camera. The opening “10×” travels from the boulder to the title on “ten.”
- `node src/safe.mjs` rasterizes the protected foreground on transparency for every frame. It checks that the figure, captions and marked props stay within x = 135–944 and y = 240–1679, inclusive. Ground lines, moving scenery, loose paper and decorative bursts can extend farther. The report in `build/safe.json` gives the frame number and the left, top, right and bottom occupied pixel coordinates. The test exits with an error if a frame falls outside the safe area.
- `node src/render.mjs build/sample 286 287` renders just frame 286. The last two arguments are the first frame and the exclusive end. A fourth argument sets the stride.
- `src/audio.py` processes the voice, synthesizes stereo Foley and applies two-pass FFmpeg loudnorm targeting −15 LUFS and −1.6 dBTP. The dialogue, Foley, premix, normalized mix and measurement log are saved in `build`.
- `src/verify.py` probes the streams, decodes every frame, flags marks near the top or bottom, writes `build/review.jpg` and measures the encoded audio. The input measurements in `build/output-levels.json` describe the delivered file.

## Optional voice regeneration

Run `.venv/bin/python src/voice.py` to send the text of `script.txt` to Microsoft Edge Read Aloud and replace `assets/voice.mp3` and `assets/words.json`. This optional step needs network access. Keep the supplied take for the original timing. A new take or a different script may require editing the word indices, animation offsets and sound cues. Rerun `sh render.sh` after making changes.
