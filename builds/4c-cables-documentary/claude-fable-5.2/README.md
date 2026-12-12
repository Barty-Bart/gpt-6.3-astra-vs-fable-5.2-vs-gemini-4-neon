# How Undersea Internet Cables Power 99% of Global Traffic

A 30-second documentary-style explainer (`out.mp4`, 1920×1080, 30 fps, H.264 + AAC
stereo) built as layered paper-cut dioramas in **Three.js**, rendered frame by
frame in headless Chromium and encoded with FFmpeg. Narration is free neural TTS
(`edge-tts`); every sound effect is synthesised in code.

| Beat | Time | What happens |
|---|---|---|
| 1 · Hook | 0.0 – 4.4 s | A paper satellite mobile is taped out; the camera dives through wave layers to a glowing cable on the seabed — **99%** |
| 2 · Scale | 4.4 – 10.3 s | Paper world map (Equal Earth, real coordinates): MAREA traces Virginia Beach → Bilbao, then 42 routes light up — **1.4 million km** |
| 3 · Cross-section | 10.3 – 17.0 s | 3-D cutaway beside a garden hose: steel armour, copper sheath, glass fibres pulsing with light |
| 4 · Real danger | 17.0 – 24.2 s | An anchor snags and snaps the cable; a grapnel hauls it up to a cut-open repair ship (cable tanks, cable engine, bow sheave) |
| 5 · Takeaway | 24.2 – 30.0 s | The camera pulls back from the Atlantic to the whole paper globe, the clouds are hoisted away and every cable pulses — *"The cloud isn't in the sky. It's at the bottom of the ocean."* |

Cuts sit in the breath between sentences, so they land within about 0.4 s of
the brief's 4 / 10 / 17 / 24 s marks; total length is 30.0 s (900 frames).

## Rebuild

Requirements: Node 20+, FFmpeg, Python 3.10+ with [`uv`](https://github.com/astral-sh/uv)
(or any venv at `.venv`), and a Chromium for Playwright
(`npx playwright install chromium`, or set `CHROMIUM_PATH`).

```bash
npm install
./make.sh          # timeline → sound → bundle → render 900 frames → out.mp4
./make.sh --tts    # same, but re-synthesise the narration first (needs network)
```

A full render takes roughly 4–5 minutes on an Apple-silicon laptop (4 parallel
pages, GPU via ANGLE/Metal; more pages than that was slower here — override with
`WORKERS=n ./make.sh`). Individual steps:

| Step | Command | Output |
|---|---|---|
| Narration + word timestamps | `.venv/bin/python scripts/tts.py` | `audio/vo/beat*.wav`, `build/words.json` |
| Cue sheet from spoken words | `node scripts/timeline.mjs` | `build/timeline.json` |
| Sound effects + ambience | `.venv/bin/python scripts/sfx.py` | `audio/sfx.wav`, `audio/bed.wav` |
| Mix + loudness normalisation | `scripts/mix.sh` | `audio/mix.wav` |
| Bundle the app | `node scripts/build.mjs` | `build/app.js`, `build/index.html` |
| Render frames | `node scripts/render.mjs --workers 4` | `build/frames/f_*.png` |
| Encode | `scripts/encode.sh` | `out.mp4` |

Useful while iterating:

```bash
node scripts/render.mjs --time 3.4,9.6,17.6 --out build/preview --jpg   # stills at given seconds
scripts/sheets.sh 0.5                                                    # contact sheets of the whole film
node scripts/check_routes.mjs                                            # cable routes vs. coastline
.venv/bin/python scripts/verify_audio.py out.mp4                         # Whisper transcript of the final mix (optional)
```

Re-running TTS can shift word timings by a few milliseconds; because picture
and sound both read `build/timeline.json`, they stay in sync automatically.
The narration clips used for the delivered film are kept in `audio/vo/`.

## How it works

**One cue sheet.** `scripts/timeline.mjs` places the five narration clips and
derives scene boundaries and named cues (`strike`, `snap`, `steel`, `copper`, …)
from the word timestamps returned by the TTS service. It can also open up a
pause inside a clip (the closing line gets an extra 0.45 s before "It's at the
bottom…"). `src/main.js`, `scripts/sfx.py` and `scripts/mix.sh` all consume it.

**Deterministic frames.** `window.renderFrame(n)` is a pure function of the
frame number: no clocks, seeded noise only. `scripts/render.mjs` drives several
headless pages in parallel and screenshots each frame (WebGL canvas plus the
HTML caption layer).

**Look.** (`src/core/`)

- `paper.js` — procedural paper-grain texture used as colour and bump map;
  every element is an extruded cut-out with a lighter cut edge, lit by one key
  light with real shadow maps so layers shade each other.
- `ocean.js` — the water-column diorama (wave bands, canyon walls, seabed
  ridges, marine snow, light shafts) shared by beats 1 and 4.
- `geo.js`, `strand.js` — projection, coastlines, and the cable strands: thin
  tubes whose shader draws the reveal head and travelling light pulses in HDR.
- `pipeline.js` — 2× supersampled HDR render → depth-of-field → scene
  transition (a new sheet of paper sliding over the old one, a zoom-in
  dissolve, or a zoom-out dissolve) → bloom on HDR values only → soft-clip, vignette, paper tooth,
  film grain.
- `captions.js` — HTML/CSS captions (Fraunces + IBM Plex Mono) animated per
  frame; callouts are projected from 3-D anchors; captions are clipped to their
  own sheet during paper-slide transitions.

**Scenes.** `src/scenes/s1_hook.js` … `s5_takeaway.js`, one module per beat.

**Sound.** `scripts/sfx.py` synthesises every effect and ambience bed and
places them on the cue sheet; `scripts/mix.sh` ducks the effects lightly and
the ambience firmly under the voice, then normalises to −16 LUFS. Effect and
bed levels can be trimmed with `SFX_DB=… BED_DB=… scripts/mix.sh`.

## Layout

```
out.mp4            final film
script.txt         narration script
CREDITS.md         voice, sound, data, fonts, sources
make.sh            full build
scripts/           tts, timeline, sfx, mix, build, render, encode, QA helpers
src/               Three.js app (core/, scenes/, data/)
audio/             narration clips, stems and final mix
build/             generated: cue sheet, bundle, frames
```

## Notes on accuracy

- Cable routes are schematic: real landing stations joined by hand-placed
  waypoints, not surveyed paths. Coastlines are Natural Earth 1:50m.
- The cross-section follows the standard published layer order but is
  stylised; proportions are not to scale (fibres are drawn thicker than a hair
  so they can be seen).
- Figures were checked against TeleGeography's cable FAQ (details in
  `CREDITS.md`). Caveats: "99%" is a widely quoted approximation that the FAQ
  itself does not state, and it refers to international traffic — the
  narration says "of data" for pace, the on-screen caption says "of
  international data". The ~200 faults a year are all causes combined (about
  two-thirds are fishing gear and anchors). TeleGeography now puts cable in
  service at over 1.5 million km; the film uses the brief's 1.4.
- The repair ship is a stylised side cutaway: tank, cable engine and bow
  sheave are where a real ship has them, but proportions are toy-like.
