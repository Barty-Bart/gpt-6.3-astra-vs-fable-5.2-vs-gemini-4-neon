# Credits & Licenses

All visuals, narration, typography, and sound effects used to produce `out.mp4` were created with **100% free, open-source, or CC0 / Public Domain tools and assets**.

---

## 1. Voiceover Narration (TTS)
- **Tool:** [`edge-tts`](https://github.com/rany2/edge-tts) (Python, LGPL-3.0) — free neural text-to-speech client accessing Microsoft Edge Read Aloud neural voices
- **Voice:** `en-US-AndrewMultilingualNeural` (rate `+0%`, polished at `1.06x` via FFmpeg `atempo`, EQ/compression & EBU R128 `-16 LUFS` loudness normalization)
- **Script:** Original 77-word script written for this project (`script.txt`)

---

## 2. Sound Effects & Audio Design
### Kenney Interface Sounds (CC0 1.0 Universal — Public Domain)
- **Creator:** Kenney (Kenney.nl)
- **Official Asset Page:** https://kenney.nl/assets/interface-sounds
- **Archive Mirror Used:** https://github.com/Calinou/kenney-interface-sounds/archive/refs/heads/master.zip
- **License:** [CC0 1.0 Universal (Public Domain Dedication)](https://creativecommons.org/publicdomain/zero/1.0/)
- **Specific Clips Used in Mix (`scripts/mix_audio.py`):**
  - `click_002.wav` — 3D mouse click on browser button
  - `switch_006.wav` — Tactile button detent
  - `open_001.wav` — Outgoing request packet launch
  - `glass_001.wav` — Cloudflare CDN edge hit
  - `select_004.wav` — NGINX load balancer arrival
  - `tick_001.wav` — Load balancer round-robin traffic split accents
  - `pluck_001.wav` — API server request handoff
  - `glass_006.wav` — Redis in-memory cache lookup
  - `confirmation_001.wav` — Sub-millisecond cache pulse & final resolve chime
  - `drop_002.wav` — PostgreSQL cylinder query engagement
  - `bong_001.wav` — Database vault resonant read
  - `toggle_002.wav` / `toggle_003.wav` — Async message queue enqueue ticks
  - `drop_004.wav` — Background worker task pickup
  - `maximize_006.wav` — `200 OK` return packet launch
  - `confirmation_002.wav` — Browser UI update (`Order Confirmed`)
  - `glass_004.wav` — Clean UI confirmation sparkle
  - `tick_002.wav` — Closing cadence beats (`One click.`, `Seven layers.`)

### Procedural Studio Foley & Ambient Bed (Original — CC0 / MIT)
- Generated deterministically in Python (`NumPy` + `SciPy`) inside `scripts/mix_audio.py`:
  - Swept bandpass stereo air-whooshes synchronized to 3D camera transitions
  - Minimal warm harmonic chord pad (low-passed sine/overtone progression, sidechain-ducked beneath the voiceover)

---

## 3. 3D Engine & Open-Source Libraries
- **Three.js (r170):** https://threejs.org/ (`three.module.js`, `SVGLoader.js`, `RoomEnvironment.js`, `RoundedBoxGeometry.js`) — **MIT License**
  - CDN Source: `https://cdn.jsdelivr.net/npm/three@0.170.0/`
- **Playwright (Python):** https://playwright.dev/python/ — **Apache-2.0 License**
- **FFmpeg / FFprobe:** https://ffmpeg.org/ — **LGPL / GPL**
- **NumPy & SciPy:** https://numpy.org/ / https://scipy.org/ — **BSD-3-Clause License**

---

## 4. 3D-Extruded Technology Brand Icons (Simple Icons)
- **Source:** [Simple Icons](https://simpleicons.org/) (`https://cdn.simpleicons.org/<slug>`)
- **Icon SVG License:** **CC0 1.0 Universal** (Note: brand marks and trademarks remain the property of their respective owners; used here strictly for educational architecture illustration.)
- **Icons Used (extruded in 3D via Three.js `SVGLoader` + `ExtrudeGeometry`):**
  - Cloudflare — `https://cdn.simpleicons.org/cloudflare`
  - NGINX — `https://cdn.simpleicons.org/nginx`
  - Node.js — `https://cdn.simpleicons.org/nodedotjs`
  - Docker — `https://cdn.simpleicons.org/docker`
  - Redis — `https://cdn.simpleicons.org/redis`
  - PostgreSQL — `https://cdn.simpleicons.org/postgresql`
  - RabbitMQ — `https://cdn.simpleicons.org/rabbitmq`

---

## 5. Typography
- **Plus Jakarta Sans** (Weights 500, 700, 800) via Fontsource (`@fontsource/plus-jakarta-sans@5.1.0`) — **SIL Open Font License 1.1 (OFL-1.1)**
- **JetBrains Mono** (Weights 500, 700) via Fontsource (`@fontsource/jetbrains-mono@5.1.0`) — **SIL Open Font License 1.1 (OFL-1.1)**
