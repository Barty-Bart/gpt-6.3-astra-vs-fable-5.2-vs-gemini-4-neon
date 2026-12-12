# The 2-Minute Rule — Stick-Figure Whiteboard YouTube Short

A punchy **24.6-second vertical YouTube Short (`1080×1920`, `30 fps`)** rendered in a tactile **Hand-Drawn Stick-Figure / Whiteboard Explainer** style using **Three.js**, deterministic headless Chromium frame capture, free neural TTS (`edge-tts`), procedural whiteboard Foley SFX, and `ffmpeg`.

## Deliverables
- **`out.mp4`** — Final rendered Short (`1080×1920`, 30 fps, H.264 `yuv420p`, AAC stereo 192 kbps, `-14 LUFS`).
- **`script.txt`** — 66-word voiceover script.
- **`CREDITS.md`** — Attribution and licenses for all free voices, fonts, libraries, and procedural SFX.
- **Reproducible Pipeline:**
  - `fetch_assets.py` — Downloads Three.js r170 and free Google Fonts (`Permanent Marker`, `Kalam Bold`, `Patrick Hand`) locally into `assets/`.
  - `generate_vo.py` — Synthesizes energetic neural voiceover (`en-US-AndrewNeural`) with exact word-level timestamps (`audio/timing.json`).
  - `generate_sfx.py` — Synthesizes timed whiteboard/cartoon Foley SFX synced to `audio/timing.json` and mixes with voiceover (`loudnorm` `-14 LUFS`) into `audio/mix.wav`.
  - `web/` — Three.js 3D-layered sketchbook world (`index.html`, `main.js`, `sketch.js`, `scenes.js`) featuring 10 Hz hand-drawn line-boil, articulated expressive stick-figure animation, 3D-tilted floating sketchbook cards with drop shadows, camera whip-pans & bounce-zooms, and camera-locked Shorts safe-zone kinetic captions.
  - `render.py` — Deterministically renders all 738 frames in parallel via Playwright and encodes `out.mp4` with FFmpeg.

## How to Reproduce From Scratch

```bash
# 1. Create Python virtual environment and install free dependencies
python3 -m venv .venv
.venv/bin/pip install edge-tts playwright numpy scipy pillow

# 2. Download local Three.js and Google Font assets
.venv/bin/python fetch_assets.py

# 3. Generate neural voiceover + exact word timestamps (audio/vo.wav & audio/timing.json)
.venv/bin/python generate_vo.py

# 4. Synthesize timed whiteboard SFX and mix master audio track (audio/mix.wav)
.venv/bin/python generate_sfx.py

# 5. (Optional) Fast 12-keyframe visual inspection across all 7 beats
.venv/bin/python render.py --preview

# 6. Full deterministic 738-frame render and H.264/AAC MP4 encode -> out.mp4
.venv/bin/python render.py --workers 4
```

## Visual & Shorts Safe-Zone Design
- **Format:** `1080×1920` (9:16 vertical), `30 fps`, `24.59s`.
- **Safe Middle 75%:** All characters, 3D sketchbook cards, whiteboard callouts, and kinetic word-for-beat captions stay inside `x: 85–915px` and `y: 285–1520px`, keeping generous clearance from YouTube Shorts top navigation, right-side action buttons, and bottom title/caption overlays.
- **Strict 3-Ink Palette:** Warm cold-press sketchbook paper (`#FAF7F0`), expressive charcoal marker ink (`#1A1C22`), and a single vibrant crimson accent marker (`#E63946`).
