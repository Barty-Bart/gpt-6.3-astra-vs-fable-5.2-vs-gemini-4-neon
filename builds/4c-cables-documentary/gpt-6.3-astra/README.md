# The Cloud Runs Undersea

[Watch the film](out.mp4) · [Review and changes](REVIEW.md) · [Key frames](checks/storyboard.jpg) · [Narration](script.txt) · [Optional subtitles](out.srt) · [Sources and licences](CREDITS.md)

The master is 30.000 seconds, 900 progressive frames at 1920 × 1080 and 30 fps. It uses H.264 High, 8-bit 4:2:0, Rec. 709 and 48 kHz stereo AAC. The SRT is separate so it can be turned off. Both streams start at zero.

## Rebuild

The supplied voice master lets the full render run offline after the dependencies are installed. The original workstation used macOS arm64, Node 24, Python 3.12, FFmpeg 9 with libx264, and the Playwright 1.58.2 headless Chromium build. Put ffmpeg and ffprobe on PATH. Allow about 2 GB of working space for the intermediate images, audio and encode, plus tools and optional speech weights.

From this directory, install the dependencies once.

```sh
npm ci
./node_modules/.bin/playwright-core install chromium --only-shell
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

Then run the build.

```sh
sh make.sh
```

The build writes a fresh out.mp4, intermediate media under build/ and decoded contact sheets and metrics in checks/. It opens a temporary loopback server so the browser can read local modules, fonts and map data. The headless browser needs permission to create subprocesses. No hosted rendering or speech services are involved.

To recreate the spoken takes from script.txt as well, use the following command. This downloads about 354 MB with curl if the verified weights are absent.

```sh
VOICE=regenerate sh make.sh
```

[voice.py](voice.py) reads one take per line and extracts Kokoro's per-phoneme durations. The nine recording windows, voice, silence trimming and speaking rates are in that file. [assets/cues.json](assets/cues.json) contains the resulting timestamps. The cut points and effects use those recordings. If you change the script, update the windows, visual timing and sidecar subtitles to match.

## Edit and inspect

| Time | Picture | Narration and sound cues |
| --- | --- | --- |
| 0–4.83 s | Satellite cutout, dive and cable | The plunge follows “Look down” at 1.13 s. The large percentage settles as “ninety-nine” starts at 3.58 s. |
| 4.83–10 s | Atlantic crossing to global chart | The line reaches Spain at 6.17 s as the voice finishes “intercontinental data”. The distance arrives with “one point four” at 7.52 s. |
| 10–17 s | Rotating cutaway, wire layers, magnified fibre | The core opens for “one glass fibre” at 12.54 s. Three signals appear during the magnification from 14.04 to 14.98 s. |
| 17–24 s | Anchor strike, recovery and splice | “Snap” begins at 18.52 s. The fracture follows at 18.57 s. The ship enters as “repair” starts at 19.90 s. The splice closes at 23.13 s, then light returns. |
| 24–30 s | Match cut from splice detail to Earth | The globe turns and recedes. The closing line appears with the last sentence at 26.65 s. |

- [film.js](film.js) draws original cutouts, paper grain, sea layers, ship, geographic tracks and typography. The ocean and seabed use a perspective camera. A separate WebGL camera tilts the map across textured planes, with route vertices and landing captions projected from geographic positions. The globe uses a textured Three.js sphere with projected route vertices. [optic.js](optic.js) builds the cable from lit cylinders, helical tubes and moving assemblies. Thirteen animated tube meshes originate in the rotating 3D core. The magnified diagram separates wavelengths vertically for clarity.
- [render.mjs](render.mjs) advances the scene by frame index in Playwright. Time and pseudorandom seeds are explicit. Browser, driver, font rasteriser and codec versions can affect pixel-level output. Each frame is exported at full size as a high-quality JPEG.
- [mix.py](mix.py) synthesises the entire score and effects, ducks the music under speech and applies two-pass FFmpeg loudnorm. [encode.sh](encode.sh) writes the fast-start MP4.
- [verify.py](verify.py) probes the final streams, decodes all 900 frames, checks contrast and adjacent-frame differences, measures loudness and compares each spoken take to the master by cross-correlation. [Delivery metrics](checks/metrics.json) and [transition frames](checks/transitions.jpg) come from the encoded video.

Useful commands after setup follow.

```sh
# Preview individual times in seconds. Files in checks/ use frame numbers.
node render.mjs 0 3.4 5.6 8.4 12.3 15.8 18.7 21.6 23.3 29.9
# Render the whole sequence with fewer concurrent pages.
JOBS=2 node render.mjs
# Rebuild a range after a local edit. Both endpoints are inclusive.
RANGE=510-719 node render.mjs
# Finish a render interrupted before all 900 images were written.
RESUME=1 node render.mjs
# Reuse existing images to remix, encode and check.
.venv/bin/python mix.py
sh encode.sh
.venv/bin/python verify.py
```

Use a full render after changing any shared drawing routines. Resume mode trusts existing images.

## Optional independent speech check

The delivery includes the [decoded report](checks/report.txt) and [recognised words](checks/transcript.json). The extra test uses an English speech recogniser without a prompt. It normalises punctuation, the two numeric expressions and regional spellings before comparing words to script.txt. Small model or platform variations can change the transcript. The ASR package and model are only needed to repeat this test.

```sh
.venv/bin/python -m pip install faster-whisper==1.2.1
ASR_DOWNLOAD=1 .venv/bin/python speechcheck.py
```

With small.en already cached, omit ASR_DOWNLOAD for a fully local check. To repackage the source after regenerating the checks and report, run `.venv/bin/python bundle.py`. The resulting archive excludes the MP4, installed dependencies, model weights and render cache.
