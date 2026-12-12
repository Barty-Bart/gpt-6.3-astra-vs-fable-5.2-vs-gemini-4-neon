# Credits & Audio/Visual Sources

All visual frames and audio tracks in `out.mp4` were **created 100% from scratch** using free, open-source, and local tools. Zero frames, sprites, textures, or audio samples were lifted from `reference.mp4`.

## Visual Engine & Libraries
- **Three.js** (MIT License) — WebGL2 3D rendering, custom GLSL atmospheric/earth/scan-wipe shaders, procedural starfield, geodesic wireframe globe, and vector coastlines (`src/scenes/act1_space.js`).
- **HTML5 Canvas 2D** — Procedural equirectangular Earth night/day/cloud textures, optical sun lens flares, and crisp neo-grotesque typography overlays.
- **Google Chrome (Headless Metal WebGL2)** + **Node.js** (`src/render_three.mjs`) — Deterministic 1920×1080 @ 24 fps frame-by-frame PNG capture pipeline.
- **FFmpeg** (GPL/LGPL) — Video encoding (H.264 High, BT.709, `yuv420p`) and stereo audio mixing/loudness normalization (`loudnorm`).

## Audio, Score, SFX & Narration
- **Cinematic Score & Procedural SFX** (`src/audio/build_audio.py`) — 100% procedurally synthesized from scratch in Python + NumPy (48 kHz stereo PCM):
  - Opening cosmic sub-bass drone and harmonic bloom
  - Arpeggiated felt-piano / glass-pluck progression over stereo analog synth pads
  - Solar lens-flare harmonic shimmer, digital wireframe scanline sweep, and orbital dive whoosh
  - Multi-tap Schroeder stereo reverb
- **Spoken Narration** — Synthesized from freshly written matching-timing script via **`edge-tts`** (free Microsoft Edge neural TTS voice `en-GB-RyanNeural`), with offline fallback support to macOS `say` (`Daniel`).
- **Audio Mixing & Mastering** — Mixed via FFmpeg `amix`, vocal presence EQ, and EBU R128 loudness normalization (`loudnorm=I=-16:TP=-1.5:LRA=11`) encoded to AAC-LC stereo at 48 kHz / 192 kbps.
