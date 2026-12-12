# Systems Design — How a Modern Backend Works

[Play out.mp4](out.mp4) · [Read the script](script.txt) · [Timed subtitles](narration.srt) · [Credits](CREDITS.md) · [Review and revisions](REVIEW.md)

A shopper clicks **Check price**. The film follows a lookup for a pair of headphones from the browser through the CDN and the origin stack. A cache miss leads to a database read. The $129 price lands on screen while a worker is still waiting to log the product view.

The tabletop tracks show logical steps in one example architecture. DNS returns an address to the browser, which makes the request to the CDN edge. The API talks separately to the cache and database. The screen splits to follow the response and the logging job concurrently. Orange marks the current job, and teal marks earlier jobs in the queue. Screen time is illustrative. The shop domain and IP are documentation examples.

## Rebuild

Use Node.js with npm, Python via uv, and FFmpeg with ffprobe, libx264, AAC and loudnorm available on PATH. The original machine used macOS on Apple Silicon, Node 24, Python 3.14 and FFmpeg 9.0.2. Reserve about 4 GB for the generated PNGs, environment and intermediates. Run from the project root.

```sh
npm ci
npx playwright-core install chromium
uv venv --python 3.14 .venv
uv pip install --python .venv/bin/python -r requirements.txt
sh render.sh
```

The project includes the original dry voice takes and Kenney samples. With dependencies installed, the render works offline. It writes the intermediate files under `build/` and replaces the MP4, SRT and keyframes. Headless Chromium needs WebGL 2 and permission to start a local browser process. On macOS the renderer selects ANGLE Metal. The web server listens only on loopback and closes when rendering finishes.

To synthesize the nine takes again, run the following before the render. This optional step fetches the free model and voices, checks their hashes and replaces the WAVs in `assets/voice/`.

```sh
sh src/get-model.sh
.venv/bin/python src/voice.py
```

## How the shot is built

| File | Role |
| --- | --- |
| src/timing.py | Measure the WAVs, reserve the pauses, and write shared cue times to build/cues.json. |
| src/audio.py, src/mix.py | Fit each take into its slot, generate effects and music, mix in stereo, and run two-pass FFmpeg loudnorm at −16 LUFS. |
| src/models.js | Build and animate the physical stations, load the icon paths, and send the price tag back to the browser. |
| src/studio.js, src/lens.js | Set up the materials, area-light shadow approximation, depth-based occlusion and selective focus. |
| src/film.js | Drive the main and worker cameras, shutter samples and kinetic type from the measured cue times. |
| src/render.mjs | Start Playwright and save frames 0000 through 0899 as individual PNGs. The renderer renews the page every 120 frames. |
| src/encode.sh | Encode the numbered PNGs at 30 fps in BT.709, H.264 High, yuv420p with 48 kHz stereo AAC and fast start. |
| src/verify.py, src/proof.py | Probe streams, check decoded frames and audio, extract full-size keyframes and create a contact sheet. |

The clock is the frame number divided by 30. Each 2560×1440 WebGL exposure uses four-sample antialiasing, with two to seven temporal samples per output frame. The renderer downsamples to 1920×1080 before adding type. Timing and animation are deterministic. Different GPU drivers and encoders can vary slightly in their pixels and output bytes.

For an edit, regenerate only the affected frames. Ranges end before the last index. This example renders seconds 23 through 26 using the existing audio and cue file.

```sh
node src/render.mjs 690:780
sh src/encode.sh
.venv/bin/python src/verify.py
.venv/bin/python src/proof.py keyframes/*s.png
```

## Optional transcription check

For an independent check of the final AAC, install the speech recognizer in a separate environment. The film render itself uses only the tools above.

```sh
uv venv --python 3.12 build/check
uv pip install --python build/check/bin/python pywhispercpp==1.5.1
curl -fLsS -o build/ggml-tiny.en.bin 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin?download=true'
build/check/bin/python src/transcribe.py
```

The script compares the local transcription against `script.txt` with punctuation and case ignored. It records the result in `build/transcript.txt`. Recognition can vary with model versions.

## Delivery checks

The supplied master runs **30.000 seconds**. Both streams start at zero. FFprobe reports 900 H.264 frames at 1920×1080, 30/1 fps, with stereo AAC at 48 kHz. Every frame timestamp is checked against its frame number divided by 30. The encoded audio is checked against the speech stem and against the left-minus-right signal from the effects stem around all 64 sample triggers. This checks the timing of each window and does not independently isolate simultaneous sounds.

The revised master measured **−15.98 LUFS integrated** with a **−1.65 dBTP** true peak. Local transcription of the AAC matched the 74 words in the script, ignoring punctuation and case.

The [keyframes](keyframes/) directory contains the seven requested frames extracted from the MP4 at 0, 5, 10, 15, 20, 25 and 29 seconds, plus seven additional frames for the other stations and worker completion. After a rebuild, `build/verification.json` contains stream metadata, timing checks and loudness. The contact sheet is in `build/proof.jpg`.
