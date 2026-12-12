# Recreation of reference.mp4 — first 22.5 seconds

`out.mp4` is a from-scratch recreation of the first 22.5 s (540 frames) of `reference.mp4`: starfield, night Earth with the title, sunrise, wireframe globe with the second caption, and the wipe to the daylit Earth just before the cloud dive.

- 1920×1080, 24 fps, 540 frames, H.264 High yuv420p
- AAC stereo 48 kHz, −13.8 LUFS integrated, −1.5 dBFS peak

## Zero frames and zero audio from the reference

**No frame, crop, plate, sprite, screenshot or audio sample from `reference.mp4` is used in `out.mp4`.** Every pixel is drawn by the shader and DOM code in `src/`, and every sound is synthesised by `audio/build_audio.py`.

How that is enforced:

- The render server (`tools/serve.mjs`) returns 403 for `reference.mp4` and for everything under `analysis/`, so the page that draws the frames cannot load them.
- `src/scenes/space.js` loads only `assets/space/lights.png`, `assets/space/land.png`, `assets/space/coast.bin` (all generated from Natural Earth public-domain data) and the Inter font.
- `audio/build_audio.py` opens no reference file. Tempo, notes, cue times and the narration text are numbers and words typed into its tables.
- The reference was used only for measurement: frames and audio decoded into `analysis/` for timing, limb-circle fits, colour reading, transcription, and side-by-side comparison sheets.

## Rebuild

```sh
npm install                 # three, puppeteer-core
./build.sh                  # assets -> audio -> 540 PNG frames -> out.mp4
```

Needs Node, Google Chrome, ffmpeg, and the Python venv in `.venv` (numpy, scipy, soundfile, Pillow, kokoro-onnx; the Kokoro model files sit in `audio/assets/tts/`). The picture render takes about 30 s on an Apple-silicon Mac.

## Layout

| Path | What it is |
|---|---|
| `src/scenes/space.js` | The whole section: choreography keys, Earth shader, coastlines, captions |
| `src/core/engine.js`, `src/core/util.js`, `src/timeline.js` | Deterministic renderer, post chain, easing and keyframe helpers |
| `tools/render.mjs`, `tools/serve.mjs` | Headless-Chrome frame capture and the asset server |
| `tools/build_earth_assets.py` | Builds the Earth textures and coastline buffer |
| `audio/build_audio.py` | Music, effects and narration; writes `audio/out/mix.wav` |
| `tools/compare.py`, `tools/cmpf.py`, `tools/fit_limb.py` | Analysis only: comparison sheets and limb fitting |
| `ANALYSIS.md`, `CREDITS.md` | Breakdown of the reference section; sources and licences |

Other scene files in `src/scenes/` and the `blender/` folder are unfinished work on later parts of the film and are not used by this build.

## Check performed

`out.mp4` decodes end to end without errors, has 540 video frames at 24 fps over 22.5 s, and its audio track is present and audible (mean −15.1 dB, peak −1.5 dB). Six frames pulled from the encoded file were looked at against the reference.

## Known differences

- Cloud patterns, star positions and exact city-light placement are procedural, so they match in character but not point for point.
- The day-side Earth is brighter and has larger cloud masses than the reference.
- The narration is a different (synthetic) voice, time-fitted to the same windows.
- The music follows the reference's tempo, pulse and bass movement but is not a note-for-note transcription.
