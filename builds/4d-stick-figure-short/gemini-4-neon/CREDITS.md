# Credits & Licenses

All tools, voices, fonts, graphics, and sound effects used to produce `out.mp4` (**The 2-Minute Rule for Beating Procrastination**) are 100% free and open-source / royalty-free.

## Voiceover Narration
- **Engine:** [`edge-tts`](https://github.com/rany2/edge-tts) (free Python client for Microsoft Edge Neural TTS, LGPL-3.0)
- **Voice:** `en-US-AndrewNeural` (rate `+7%`, pitch `+2Hz`)
- **Script:** Original 66-word educational script (`script.txt`), released under CC0 1.0.

## Sound Effects & Music Bed (Procedural Audio)
- **Source:** 100% original procedural whiteboard/cartoon Foley SFX (`audio/sfx.wav`) and subtle 118 BPM upbeat acoustic-marimba / pizzicato & soft-snap rhythmic bed (`audio/bed.wav`), synthesized deterministically in Python (`generate_sfx.py`) using NumPy and SciPy signal processing.
- **License:** CC0 1.0 Universal (Public Domain Dedication) — freely reusable without restriction.
- **Included Custom SFX:**
  - Dry-erase / felt-tip marker scribbles (bandpass-filtered textured noise bursts)
  - Cartoon rubber pops & bounces (exponential pitch-swept sine/transient synthesis)
  - Mechanical whiteboard clock tick-tock & comedic droop slide whistle
  - Camera whip-pan air whooshes & uphill boulder strain/friction rumble
  - Lightbulb *DING!* glassy harmonic bell chime (`D6` partials)
  - Mountain slice *SHING-SWIPE*, marker strikethrough *ZIP*, ascending checkmark plinks
  - Sparkly friction-vanish *POOF*, accelerating rolling snowball rumble, and major-9th victory flourish

## 3D & Graphics Engine
- **Three.js (r170):** [threejs.org](https://threejs.org/) — downloaded from jsDelivr (`https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js`), **MIT License**.
- **Hand-Drawn Stick-Figure & Whiteboard Artwork:** Original procedural HTML5 Canvas / Three.js code (`web/sketch.js`, `web/scenes.js`, `web/main.js`), CC0 1.0.

## Typography (Google Fonts)
- **Permanent Marker** (by Font Diner): [Google Fonts](https://fonts.google.com/specimen/Permanent+Marker) / [GitHub](https://github.com/google/fonts/tree/main/apache/permanentmarker) — **Apache License 2.0**
- **Kalam Bold** (by Indian Type Foundry): [Google Fonts](https://fonts.google.com/specimen/Kalam) / [GitHub](https://github.com/google/fonts/tree/main/ofl/kalam) — **SIL Open Font License 1.1**
- **Patrick Hand** (by Patrick Wagesreiter): [Google Fonts](https://fonts.google.com/specimen/Patrick+Hand) / [GitHub](https://github.com/google/fonts/tree/main/ofl/patrickhand) — **SIL Open Font License 1.1**

## Build & Encoding Toolchain
- **Playwright (Python):** [playwright.dev](https://playwright.dev/) — **Apache License 2.0**
- **FFmpeg:** [ffmpeg.org](https://ffmpeg.org/) — **LGPL / GPL** (used for audio mixing, EBU R128 `-14 LUFS` loudness normalization via `loudnorm`, and H.264/AAC MP4 encoding)
- **NumPy & SciPy:** [numpy.org](https://numpy.org/), [scipy.org](https://scipy.org/) — **BSD-3-Clause License**
