# Credits

Everything in `out.mp4` was made with free tools and free / open assets. No paid APIs, no stock footage,
no AI image or video generators.

## Voiceover

| | |
|---|---|
| Tool | [`edge-tts`](https://github.com/rany2/edge-tts) 7.4 (Python, LGPL-3.0) — free client for the Microsoft Edge online neural text-to-speech service |
| Voice | `en-US-AndrewMultilingualNeural`, rate `+6%` |
| Script | `script.txt` (78 words, written for this video) |
| Processing | each beat synthesised separately, edge silence trimmed, word-boundary timings saved to `audio/vo/vo_raw.json` (`tools/tts.py`) |

## Sound effects

All recorded samples are by **Kenney** (<https://kenney.nl>), licence **Creative Commons Zero (CC0 1.0)**
<https://creativecommons.org/publicdomain/zero/1.0/>. Each pack's own `License.txt` is kept next to the files
in `assets/sfx_src/`.

| Pack | Source URL | Files used |
|---|---|---|
| Interface Sounds | <https://kenney.nl/assets/interface-sounds> | `click_002` `pluck_001` `select_001…006` `tick_001` `tick_002` `tick_004` `drop_002` `drop_004` `switch_002` `switch_005` `toggle_001` `toggle_002` `error_004` `error_006` `confirmation_001…003` `maximize_003` `minimize_004` |
| UI Audio | <https://kenney.nl/assets/ui-audio> | `mouseclick1` `mouserelease1` |
| Impact Sounds | <https://kenney.nl/assets/impact-sounds> | `impactSoft_medium_001` `impactSoft_heavy_002` `impactPlank_medium_001` |

Procedural layers (synthesised in `tools/build_audio.py` with NumPy/SciPy, no samples, nothing to license):
camera / packet whooshes (band-passed noise sweeps), the mallet notes that climb one pentatonic step per backend
layer, low thumps, and the very quiet ambient pad.

Mix: `tools/mix.sh` — ffmpeg only. Voice high-passed and gently compressed; SFX and bed side-chain ducked under
the voice; two-pass EBU R128 `loudnorm` to −16 LUFS / −1.5 dBTP. `tools/check_audio.py` then measures, word by
word, how far the voice sits above everything else and fails the build if any word is under 6 dB.

## Logos and icons

Brand marks are the single-path SVGs and brand colours from **Simple Icons** 16.40
(<https://simpleicons.org>, <https://github.com/simple-icons/simple-icons>, icon data CC0 1.0), extruded to 3D in
Three.js without redrawing:

| Mark | Colour | Where |
|---|---|---|
| Cloudflare | `#F38020` | CDN edge |
| NGINX | `#009639` | load balancer |
| Node.js | `#5FA04E` | API servers |
| Docker | `#6172FF` | roof of each API server (they are containers) |
| Redis | `#FF4438` | cache |
| PostgreSQL | `#4169E1` | database |
| RabbitMQ | `#FF6600` | queue |

All names and logos are trademarks of their respective owners. They are used here only to identify the
technologies in an educational explainer; no affiliation or endorsement is implied.

## Fonts (SIL Open Font License 1.1, via the `@fontsource` npm packages)

- **Bricolage Grotesque** — headlines, screen UI and the extruded 3D lettering — <https://github.com/ateliertriay/bricolage>
- **Instrument Serif** (italic) — the word “backend” in the title — <https://github.com/Instrument/instrument-serif>
- **JetBrains Mono** — kickers, timer, callouts — <https://github.com/JetBrains/JetBrainsMono>

## Software

- [three.js](https://threejs.org) r187 (MIT) — all 3D, including its `RoundedBoxGeometry`, `SVGLoader`, `GTAOPass`, `OutputPass`, `RoomEnvironment` add-ons
- [Playwright](https://playwright.dev) 1.66 + Chromium (Apache-2.0 / BSD) — headless frame capture
- [opentype.js](https://opentype.js.org) 1.3.4 (MIT) — font → 3D glyph outlines
- [FFmpeg](https://ffmpeg.org) — audio mix, loudness normalisation, H.264/AAC encode
- Python: NumPy, SciPy, soundfile (BSD)

The 3D model, animation, screen UI, script and sound design were written for this project; there is no
third-party 3D model, texture or music in the video.
