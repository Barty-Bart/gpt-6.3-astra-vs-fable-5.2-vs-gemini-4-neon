# How a Modern Backend Works — 30-second 3D explainer

`out.mp4` · 1920×1080 · 30 fps · 30.3 s (910 frames) · H.264 + AAC stereo

One click on a "Buy now" button is followed through a physical scale model of a backend:
browser → DNS → CDN edge → load balancer → API server → cache (hit, then miss) → database →
queue + worker → and the response racing back to the screen.

Everything is rendered with **Three.js**, frame by frame in headless Chromium, and encoded with ffmpeg.
The narration is free neural TTS (`edge-tts`); the sound effects are Kenney CC0 samples plus a few
synthesised layers. See `CREDITS.md` for every source and licence.

## Rebuild it

Needs Node 20+, Python 3.10+, ffmpeg, and a network connection for the voiceover and the sound packs.

```sh
npm ci                 # three, playwright, simple-icons, fonts
./make.sh              # voice → timeline → assets → SFX → mix → render → out.mp4   (≈ 7 min on an M-series Mac)
./make.sh video        # re-render and re-encode only, reusing the existing audio
```

`make.sh` creates `.venv` from `requirements.txt` and installs Playwright's Chromium if they are missing.
`VOICE=… RATE=… ./make.sh` changes the narrator; `WORKERS=6 ./make.sh video` changes render parallelism.

Useful while editing:

```sh
node tools/still.mjs 5.5 12.9 24.3        # preview stills at those times → stills/
node tools/still.mjs 10 "--q=?mb=1"       # same, without motion blur (fast)
node render.mjs --from=700 --to=780 --no-encode   # re-render a frame range only
```

## How the pipeline fits together

| Step | File | What it does |
|---|---|---|
| 1 | `script.txt` | The 78-word narration, one line per beat. |
| 2 | `tools/tts.py` | Synthesises each beat with `edge-tts` (retries with a timeout if the free endpoint stalls), trims silence, records per-word timings. |
| 3 | `tools/timeline.py` | Places the beats on the master clock and derives **every animation and sound cue from the spoken word timings** (for example, the cache lights up on the word "hit"). Writes `web/timeline.json`, which both the scene and the audio mix read. |
| 4 | `tools/build_assets.mjs` | Simple Icons SVG paths → `web/assets/logos.json`; Bricolage Grotesque → three.js typeface JSON for the extruded lettering. |
| 5 | `tools/fetch_sfx.sh`, `tools/build_audio.py` | Downloads the Kenney packs, then places samples and synthesised whooshes/notes on the cues → `audio/stems/{vo,sfx,bed}.wav`. |
| 6 | `tools/mix.sh`, `tools/check_audio.py` | ffmpeg mix: voice polish, side-chain ducking of SFX and bed, two-pass `loudnorm` (−16 LUFS) → `audio/mix.wav`. The check then measures the voice-over-background margin of every spoken word in the 1–4 kHz consonant band and stops the build if any word is under 6 dB. |
| 7 | `render.mjs` | Opens `web/index.html` in headless Chromium (GPU WebGL), calls `renderFrame(n)` for each of the 910 frames, screenshots to `frames/`, then encodes with libx264 (CRF 15) and muxes the audio. |

The scene itself:

- `web/src/world.js` — the model: stations, tracks, packets, extruded logos and lettering.
- `web/src/main.js` — renderer, lighting, camera rig, motion blur, the `renderFrame(n)` entry point.
- `web/src/ui.js` — captions, request timer and callout tags (crisp DOM text over the canvas).
- `web/src/util.js` — easing helpers.

## Notes on the rendering

- **Deterministic.** Nothing reads the wall clock. Every object, the camera and every caption is a pure function
  of the frame number, so any frame can be re-rendered in isolation and frames are rendered in parallel.
- **Image quality.** 2× supersampling plus 4× MSAA, soft variance shadow maps, ground-truth ambient occlusion,
  Khronos Neutral tone mapping (it keeps the brand colours accurate).
- **Motion blur.** Each frame averages 8 shutter sub-samples (16 during the whip-pan back to the browser) in
  linear light before tone mapping — a 180° shutter. Captions are drawn once per frame so they stay sharp.
- **Camera.** One continuous move, keyed to the cue sheet and interpolated with a monotone cubic (PCHIP), so it
  never overshoots a key and drifts back. The only hard move is the whip-pan that follows the response home.
- **Reproducible audio.** The three stems are handed to ffmpeg as a single 6-channel file; with separate inputs
  the side-chain output changes from run to run. The same stems now always give a bit-identical `audio/mix.wav`.
- **Closing shot.** As the camera pulls back the standing labels fold flat (they would be too small to read), and
  the whole system keeps working: requests and responses stream along the tracks, the load balancer alternates
  between the two healthy servers, the servers keep processing.
- **Timing.** Video length follows the voice: change the script or the voice, run `./make.sh`, and the
  camera moves, captions and sound effects re-time themselves.

## Beats

| Time | Beat | Narration |
|---|---|---|
| 0.0 – 4.3 s | Title hook | You click Buy. Here's what happens in the next two hundred milliseconds. |
| 4.5 – 11.8 s | DNS · CDN · load balancer | DNS finds the address. A CDN edge serves static files from nearby. The load balancer picks a healthy server. |
| 12.0 – 17.3 s | API server · cache hit | The API runs your logic, checking the cache first. A hit answers in a millisecond. |
| 17.5 – 23.5 s | Cache miss · database · queue | A miss goes to the database, the source of truth. Slow jobs, like emails, wait in a queue. |
| 23.8 – 26.7 s | Response | The response races back, and your screen updates. |
| 27.0 – 30.3 s | Takeaway | Many layers. Each with one job. |

## What was checked on the delivered file

`out.mp4` is the output of one uninterrupted `./make.sh` run from scratch (voice → … → encode).

- `ffprobe`: H.264 High 1920×1080 yuv420p, 30/1 fps, 910 frames, 30.33 s; AAC-LC 48 kHz stereo.
- Loudness: −16.0 LUFS integrated, −1.5 dBFS peak, no silent stretch longer than 0.6 s.
- Voice clarity (`tools/check_audio.py`, measured after ducking): the narration sits 15–23 dB above SFX + bed in
  every beat. Word by word in the 1–4 kHz consonant band the median margin is +27 dB and the least clear word is
  +14 dB. 69 of the 78 words are measured; the other nine are function words shorter than 30 ms of voiced sound.
- Sync: the audio in `out.mp4` lines up with the narration stem to within 5 ms, and each beat's first voiced
  sample falls within 20 ms of its cue. Video frame *n* is rendered at exactly *n*/30 s from the same cue sheet.
- Intelligibility: a local Whisper model (`base.en`) transcribing the final mix returns the script word for word
  (it writes "200" for "two hundred" and splits "CDN"). Its word timestamps are too coarse to say more about sync
  than the measurement above.
- Frame continuity: no duplicated, frozen or black frames across all 910 (consecutive-frame difference scan,
  `blackdetect`).
- Camera (`node tools/check_camera.mjs`): every change of direction lands on a camera key; the overshoot wobbles
  an earlier version had around 7–8 s, 16 s and 20 s are gone.
- Key frames at 0 / 5 / 10 / 15 / 20 / 25 / 29 s are in `review/` and were inspected for clipped or overlapping
  text and framing.

The millisecond counter in the corner is illustrative: it shows where a ~200 ms request typically spends its
time, not a measurement.
