# Credits & licences

Everything in `out.mp4` was made with free tools. No paid APIs, no stock footage,
no AI image/video generators, no downloaded sound effects.

## Narration

| | |
|---|---|
| Voice | **`en-US-AndrewMultilingualNeural`** (Microsoft Edge online neural TTS) |
| Tool | [`edge-tts`](https://github.com/rany2/edge-tts) 7.x (LGPL-3.0), free, no API key |
| Settings | rate `+8%` for beats 1–4, `+0%` for the closing line; one clip per beat |
| Script | `script.txt` (74 words, written for this film) |

Word-level timestamps returned by the service (`build/words.json`) drive every
cut, caption and sound cue via `build/timeline.json`.

## Sound effects and ambience

**All sound effects are procedural** — synthesised in `scripts/sfx.py` with
NumPy/SciPy from seeded noise and sine partials. No samples were downloaded, so
there are no third-party SFX licences to clear.

| Sound | How it is made |
|---|---|
| Paper rustle / sheet slide (opening, transitions, clouds) | sparse crackle noise through band-pass filters, swept state-variable filter |
| Tape slap + pencil scratch (satellite crossed out) | filtered noise bursts with a 150 Hz body |
| Dive / camera whooshes | noise through a swept resonant filter |
| Splash + bubbles | low-pass-swept noise, rising sine chirps |
| Sonar pings, landing-station chimes, glass ping | decaying sine partials into a synthetic reverb |
| Counter ticks, callout clicks, winch ratchet | short sine + noise transients |
| Steel / copper "ting" | inharmonic decaying partials |
| Anchor chain + seabed scrape | randomised metallic ticks + band-passed brown noise |
| Cable snap + power-down | noise crack, pitch-dropping thump, falling gated tone |
| Splice clamp ("to splice them") | sine + noise transient with an inharmonic metal ring |
| Global pulse (closing line) | low sine thumps, glass pings and a D-major pad swell |
| Fibre "light" shimmer | amplitude-modulated high sine clusters |
| Underwater rumble, open-air tone, surf, tonal drone, closing chord | filtered noise beds and detuned sine pads |

Mix: `scripts/mix.sh` (FFmpeg) — voice EQ/compression; effects ducked lightly
and ambience firmly under the voice with `sidechaincompress`; two-pass EBU R128
`loudnorm` to −16 LUFS / −1.5 dBTP.

## Map data

| Data | Source | Licence |
|---|---|---|
| Coastlines | [Natural Earth](https://www.naturalearthdata.com/) 1:50m land, via [`world-atlas`](https://github.com/topojson/world-atlas) | Public domain (package: ISC) |
| Cable routes | Hand-authored in `src/data/cables.js`. End points are real landing-station coordinates (e.g. MAREA: Virginia Beach 36.85°N 75.98°W → Bilbao 43.40°N 2.99°W); intermediate waypoints are schematic, placed in open water and checked against the coastline with `scripts/check_routes.mjs`. They are **not** surveyed routes. | Original work |
| Projection | Equal Earth (flat map, centred 11°E) via `d3-geo`; orthographic sphere for the globe | — |

## Facts quoted

Checked on 2026-12-12 against TeleGeography's *Submarine Cable FAQs*
(https://www2.telegeography.com/submarine-cable-faqs-frequently-asked-questions).

| Claim in the film | What the source says |
|---|---|
| "1.4 million kilometres of cable" | The brief's figure, and TeleGeography's own for several years. Their current wording is "over 1.5 million kilometers of submarine cables in service" (early 2026), so the film's number is slightly conservative. |
| "enough to circle Earth thirty-five times" | 1,400,000 km ÷ 40,075 km = 34.9 |
| "Ninety-nine percent of data travels undersea" (caption: "of international data") | Widely quoted industry figure for international traffic, used here as given in the brief. The narration drops "international" for pace; the on-screen caption keeps it. **Not on the TeleGeography page**, which only says satellites carry "a very small percentage" and cites the FCC: satellites are 0.37% of U.S. international capacity. Treat 99% as approximate. |
| "no thicker than a garden hose" | "a cable is typically as wide as a garden hose" |
| "hair-thin glass fibres" | fibres are "roughly the diameter of a human hair" |
| "Anchors and fishing nets break two hundred each year" | "roughly 200 faults each year" (data: International Cable Protection Committee); "fishing vessels and ships dragging anchors account for two-thirds of all cable faults". The narration compresses this: about 200 faults in total, most of them from fishing and anchors. |
| "repair ships haul them up from the deep to splice them" | Standard repair practice as described in the same FAQ: a cable ship grapples the damaged cable, brings the ends aboard and splices in spare cable. |
| MAREA: Virginia Beach–Bilbao, ~6,600 km | Public operator announcements (Microsoft / Meta / Telxius, 2017); not re-checked for this build. |
| Cable layers (polyethylene, steel wires, aluminium water barrier, polycarbonate, copper tube, gel, optical fibres) | Standard published cross-section of a submarine cable; callout "copper powers the repeaters" reflects the copper conductor's role. |

## Software

| Tool | Use | Licence |
|---|---|---|
| [Three.js](https://threejs.org/) r187 | 3-D scenes, shadows, custom post pipeline | MIT |
| [d3-geo](https://github.com/d3/d3-geo), [topojson-client](https://github.com/topojson/topojson-client) | projection, coastline decoding | ISC |
| [esbuild](https://esbuild.github.io/) | bundling | MIT |
| [Playwright](https://playwright.dev/) (`playwright-core`) + Chromium | deterministic frame-by-frame capture | Apache-2.0 / BSD |
| [FFmpeg](https://ffmpeg.org/) | encode, audio mix, loudness normalisation | LGPL/GPL |
| NumPy, SciPy, SoundFile | sound synthesis | BSD |
| faster-whisper (optional) | QA only: transcribing the final mix | MIT |

## Fonts

| Font | Use | Licence |
|---|---|---|
| [Fraunces](https://github.com/undercasetype/Fraunces) (variable), via Fontsource | captions | SIL Open Font License 1.1 |
| [IBM Plex Mono](https://github.com/IBM/plex), via Fontsource | labels, coordinates | SIL Open Font License 1.1 |
