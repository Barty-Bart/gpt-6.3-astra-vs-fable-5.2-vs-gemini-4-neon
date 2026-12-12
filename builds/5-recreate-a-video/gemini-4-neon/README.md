# Reverse-Engineered Recreation: First 22.5 Seconds (`out.mp4`)

A clean, deterministic, from-scratch recreation of the opening **22.50 seconds (540 frames @ 1920×1080, 24 fps)** of `reference.mp4` — progressing from the twin stars and Milky Way dust lane down to night-side Earth with golden city lights and rising sun flare (`"Introducing GPT-6.3 Astra"`), through the diagonal scanline transformation into a rotating silver-white geodesic wireframe globe (`"Everything you are seeing / was created by GPT-6.3 Astra"`), and culminating in the orbital dive toward sunlit cloud-covered daylight Earth right before the clouds.

---

## Anti-Cheat Verification
- **Zero frames from `reference.mp4` were used in `out.mp4`:** Every single pixel of `out.mp4` is freshly rendered frame-by-frame by our procedural Three.js WebGL2 + GLSL + Canvas 2D pipeline (`src/scenes/act1_space.js` via `src/render_three.mjs`).
- **Zero audio from `reference.mp4` was used in `out.mp4`:** Every sound — cosmic sub-bass, evolving chord pads, crystalline arpeggiated melody, scanline shimmer SFX, orbital dive whoosh, and British neural voiceover — was freshly synthesized from scratch by `src/audio/build_audio.py` and mastered with FFmpeg `loudnorm`.
- **No paid tools or AI video generators were used.**

---

## Output Specifications (`out.mp4`)
- **Resolution:** `1920 × 1080` (progressive, BT.709, `yuv420p`)
- **Frame Rate:** `24.000 fps` (`540` frames)
- **Duration:** `22.500 s`
- **Video Codec:** H.264 High (`libx264`, CRF 14)
- **Audio Codec:** AAC-LC Stereo, 48,000 Hz, 192 kbps (`loudnorm` mastered)

---

## Reproducible Build Pipeline
1. **Install dependency (Three.js):**
   ```bash
   npm install
   ```
2. **Render 540 deterministic 1920×1080 PNG frames and encode video clip:**
   ```bash
   node src/render_three.mjs --scene act1_space --start 0 --end 540 --fps 24 --clipOut build/clips/act1_space.mp4
   ```
3. **Synthesize score, SFX, and British narration + mix stereo audio:**
   ```bash
   /Applications/Blender.app/Contents/Resources/5.2/python/bin/python3.13 src/audio/build_audio.py
   ```
4. **Mux final `out.mp4`:**
   ```bash
   ffmpeg -y -i build/clips/act1_space.mp4 -i build/audio/act1_mix.m4a \
     -map 0:v:0 -map 1:a:0 -c:v copy -c:a copy -movflags +faststart out.mp4
   ```

---

## Project Files
- [out.mp4](out.mp4) — Final rendered 22.5s recreation (1920×1080, 24 fps, H.264 + AAC stereo)
- [ANALYSIS.md](ANALYSIS.md) — Shot-by-shot technical & creative analysis of `reference.mp4`
- [CREDITS.md](CREDITS.md) — Tool, library, and audio synthesis credits
- [src/render_three.mjs](src/render_three.mjs) — Deterministic Three.js headless Chrome PNG capture & FFmpeg encoder
- [src/scenes/act1_space.js](src/scenes/act1_space.js) — Layered Three.js + GLSL + Canvas 2D space-to-Earth recreation
- [src/common/utils.js](src/common/utils.js) — Deterministic PRNG, FBM noise, easing curves, and UI helpers
- [src/audio/build_audio.py](src/audio/build_audio.py) — Procedural NumPy score/SFX synthesis, `edge-tts` narration, and FFmpeg loudness mixing
