# How Undersea Internet Cables Power 99% of Global Traffic

A 30-second, 1920×1080 @ 30 fps tactile editorial documentary explainer built with **Three.js**, **Natural Earth 110m** real-world geometry, **layered SVG archival motion graphics**, **neural voiceover (`edge-tts`)**, and **procedural foley & documentary underscore**.

## Deliverables
- `out.mp4` — Final 30.0s video (`1920×1080`, `30 fps`, H.264 High Profile `yuv420p`, AAC stereo 192k, EBU R128 loudness normalized)
- `script.txt` — 5-beat documentary narration script (69 words)
- `CREDITS.md` — Complete voice, SFX, dataset, font, and library attributions & licenses
- `scene/` — Deterministic Three.js + SVG tactile paper-cut 3D documentary engine (`index.html`, `styles.css`, `app.js`, `world_data.json`)
- `audio/` — Generated voiceover (`vo.wav`), word-level timestamps (`timing.json`), procedural SFX/score (`sfx_bed.wav`), and final broadcast mix (`mix.wav`)

## Storytelling Structure (30 Seconds)
1. **The Hook (`0.0s–5.2s`):** 3D paper-cut orbital satellite crossed out with textured crimson grease-pencil strokes -> vertical plunge through 4 layered paper-cut ocean wave sheets onto the seabed (`99%` of intercontinental data runs undersea).
2. **The Scale (`5.2s–10.85s`):** 3D extruded paper-cut world map built from 254 real Natural Earth polygons casting studio shadows onto bathymetric slate, dynamically tracing 19 real subsea cable corridors (`500+` cables, `1.4M km`) and coastal landing hubs.
3. **The Cross-Section (`10.85s–17.0s`):** Sunlit architectural drafting table showcasing a telescoping 3D subsea cable cutaway (`Ø 21 mm` garden-hose scale, 18 twisted helical steel armor wires, burnished copper power sleeve, and 12 hair-thin glass fibers pulsing laser light) with 3D-projected ink callout leaders.
4. **Real Danger (`17.0s–24.15s`):** Tactile 3D paper-cut ocean diorama where a dragging ship anchor snags and severs a subsea lifeline, followed by a rust-crimson & cream cable repair ship hauling the fiber catenary over its bow sheave to splice and restore global traffic.
5. **The Takeaway (`24.15s–30.0s`):** Grand pullback over the pulsing 3D paper-cut Earth and closing archival punch: *"The cloud isn't in the sky. It sleeps on the ocean floor."*

## Reproducing the Full Build
```bash
# 1. Create Python virtual environment and install free dependencies
python3 -m venv .venv
.venv/bin/pip install playwright edge-tts numpy scipy pillow

# 2. Fetch local copies of Three.js, Natural Earth 110m GeoJSON, and SIL OFL fonts
.venv/bin/python fetch_assets.py
.venv/bin/python build_map_data.py

# 3. Generate neural voiceover & exact word-level timing manifest
.venv/bin/python generate_voiceover.py

# 4. Synthesize timed procedural documentary SFX & broadcast-normalized audio mix
.venv/bin/python generate_sfx_and_mix.py

# 5. (Optional) Render 17 diagnostic keyframes across all 5 beats to preview_frames/
.venv/bin/python render.py --preview

# 6. Render all 900 deterministic frames (1920x1080 @ 30fps) & encode out.mp4
.venv/bin/python render.py
```
