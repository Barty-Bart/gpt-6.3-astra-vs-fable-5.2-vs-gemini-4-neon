# Credits & Licenses

All tools, assets, data, typography, voiceover, and sound effects used to produce `out.mp4` are 100% free and open/publicly licensed.

## Voiceover Narration
- **Voice:** Microsoft Edge Neural TTS — `en-US-AndrewNeural` (rate `+2%`, pitch `-2Hz`)
- **Tool:** [`edge-tts`](https://github.com/rany2/edge-tts) (free Python client, GPL-3.0)
- **Script:** Original 69-word documentary narration written in `script.txt`, synced to word-level boundaries in `audio/timing.json`.

## Sound Effects & Documentary Score
- **Source:** 100% original procedural foley & editorial music underscore synthesized at 48 kHz stereo in `generate_sfx_and_mix.py` using Python (`NumPy` + `SciPy`, BSD-3-Clause).
- **License:** CC0 1.0 Universal (Public Domain Dedication — original procedural synthesis created for this project).
- **Sound Elements Synthesized:**
  - Textured grease-pencil X cross-out strokes (`0.50s`, `0.86s`)
  - Layered cardstock rustles & ocean-depth plunge sub-bass whoosh (`1.45s`–`3.15s`)
  - Muffled underwater sonar ping (`3.15s`, `24.25s`)
  - Ascending crystalline optical data ticks across subsea cable corridors (`5.75s`–`9.58s`)
  - Drafting table slide, brass caliper detent click, helical steel & burnished copper telescopic slides (`10.82s`–`13.68s`)
  - Hair-thin glass fiber harmonic light shimmer (`14.55s`, `15.75s`)
  - Benthic seabed anchor drag rumble, iron chain clinks, tension snap & signal-loss tone (`17.10s`–`18.88s`)
  - Cable-laying ship wave wash, hydraulic winch haul hum, and optical splice restoration chord (`20.30s`–`22.18s`)
  - Warm analog cello-pad documentary underscore & soft felt-mallet pulse (`0.00s`–`30.00s`)
- **Mixing & Mastering:** Sidechain-ducked under voiceover and loudness-normalized (`I=-16 LUFS`, `TP=-1.5 dBTP`, `LRA=11 LU`) via `ffmpeg`.

## 3D Engine & Geographic Data
- **Three.js (v0.170.0):** [https://threejs.org/](https://threejs.org/) — fetched from jsDelivr (`https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js`) — **MIT License**.
- **World Map Coastlines:** Natural Earth 110m Admin 0 Countries (`ne_110m_admin_0_countries.geojson`) from [Natural Earth](https://www.naturalearthdata.com/) via [nvkelso/natural-earth-vector](https://github.com/nvkelso/natural-earth-vector) — **Public Domain**.
- **Subsea Cable Corridors & Facts:** Real-world subsea cable routes (MAREA, Grace Hopper, Dunant, EllaLink, 2Africa, SEA-ME-WE 5, FASTER, Jupiter, Southern Cross, SAm-1, SJC/APG, INDIGO, SACS, SAFE) and landing hubs referenced from public submarine telecommunications statistics and [TeleGeography Submarine Cable Map](https://www.submarinecablemap.com/) geographic overview.

## Typography
Self-hosted locally from Google Fonts via `fetch_assets.py`:
- **Fraunces** by Undercase Type ([Google Fonts](https://fonts.google.com/specimen/Fraunces)) — **SIL Open Font License 1.1**.
- **IBM Plex Sans** by IBM ([Google Fonts](https://fonts.google.com/specimen/IBM+Plex+Sans)) — **SIL Open Font License 1.1**.
- **IBM Plex Mono** by IBM ([Google Fonts](https://fonts.google.com/specimen/IBM+Plex+Mono)) — **SIL Open Font License 1.1**.

## Rendering & Video Pipeline
- **Playwright for Python:** [https://playwright.dev/python/](https://playwright.dev/python/) — **Apache-2.0 License**.
- **FFmpeg:** [https://ffmpeg.org/](https://ffmpeg.org/) — **LGPL/GPL** (H.264 `libx264` High Profile `yuv420p` + AAC stereo 192 kbps).
