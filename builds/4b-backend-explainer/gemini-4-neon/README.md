# Systems Design: How a Modern Backend Works (3D Explainer Video)

A studio-grade, deterministic **30-second 1920×1080 @ 30 fps** 3D architectural explainer video (`out.mp4`) tracing a single user click from the browser through **DNS/CDN (Cloudflare)**, **Load Balancer (NGINX)**, **API Cluster (Node.js / Docker)**, **In-Memory Cache (Redis)**, **Relational Database (PostgreSQL)**, **Async Message Queue & Worker (RabbitMQ)**, and back to the screen as a `200 OK` response.

Built entirely with **free, open-source tools**: Three.js (WebGL), Playwright + headless Chrome (deterministic frame-by-frame capture), `edge-tts` neural narration, Kenney CC0 Interface Sounds, SciPy/NumPy audio mastering, and FFmpeg.

---

## Visual Direction
- **Warm Architectural Studio Theme:** Inspired by Dieter Rams / Braun industrial design and architectural scale models — warm alabaster drafting sweep (`#F3EFE6`), matte ceramic plinths, anodized aluminum, slate-and-brass architectural busways with machined socket collars, frosted glass vaults, and soft PCF studio shadows.
- **3D-Extruded Open-Source Tech Logos:** Official Simple Icons SVGs extruded cleanly in Three.js (`SVGLoader` + `ExtrudeGeometry`) with beveled edges and physical studio lighting.
- **Word-Accurate Audio-Locked Choreography:** Every camera glide, 3-way load balancer fan-out, arched Redis cache hit/miss bridge pulse, cursor click/retraction, database platter rotation, queue conveyor step, and two-part kinetic caption is driven deterministically by sample-accurate `edge-tts` `WordBoundary` timestamps in `build/timeline.json`.

---

## Project Structure
```text
.
├── out.mp4                  # Final 1920x1080 @ 30fps H.264 + AAC stereo explainer (30.0s)
├── script.txt               # 77-word voiceover script broken into 6 beats
├── CREDITS.md               # Full attribution & license manifest (TTS, CC0 SFX, SVGs, fonts)
├── README.md                # This guide
├── render.sh                # One-command full reproducible build pipeline
├── scene/
│   ├── index.html           # Editorial HUD overlay, local OFL fonts, Three.js import map
│   └── main.js              # Pure deterministic Three.js 3D architectural world & animation
├── scripts/
│   ├── fetch_assets.py      # Downloads Three.js r170, Simple Icons SVGs, OFL fonts, Kenney CC0 SFX
│   ├── generate_vo.py       # Generates neural TTS beats via edge-tts + builds build/timeline.json
│   ├── mix_audio.py         # Mixes VO + timed Kenney SFX + procedural whooshes + ducked bed + loudnorm
│   ├── render_frames.py     # Renders deterministic 1920x1080 PNG frames via headless Chrome
│   └── encode_video.py      # Encodes PNG sequence + mastered audio into out.mp4
└── assets/                  # Locally cached vendor JS, SVGs, fonts, and CC0 SFX
```

---

## How to Reproduce `out.mp4`

### Prerequisites
- macOS with Google Chrome installed at `/Applications/Google Chrome.app`
- Python 3.11+ and `ffmpeg` / `ffprobe`

### One-Command Full Build
```bash
./render.sh
```

### Step-by-Step Pipeline
```bash
# 1. Create virtualenv and install free Python dependencies
python3 -m venv .venv
.venv/bin/pip install edge-tts playwright numpy scipy pillow

# 2. Download local offline copies of Three.js, Simple Icons SVGs, OFL fonts & Kenney CC0 SFX
python3 scripts/fetch_assets.py

# 3. Synthesize neural voiceover beats and generate frame-accurate build/timeline.json
.venv/bin/python scripts/generate_vo.py

# 4. Mix narration, 27 timed SFX events, ducked ambient bed, and EBU R128 loudnorm (-16 LUFS)
.venv/bin/python scripts/mix_audio.py

# 5. (Optional) Fast 11-frame preview across all beats
.venv/bin/python scripts/render_frames.py --preview

# 6. Render all 900 deterministic 1080p frames (supports --start / --end for parallel shards)
.venv/bin/python scripts/render_frames.py

# 7. Encode H.264 + AAC stereo out.mp4
.venv/bin/python scripts/encode_video.py
```
