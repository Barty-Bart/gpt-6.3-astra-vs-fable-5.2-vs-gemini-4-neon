#!/usr/bin/env python3
"""Generate CREDITS.md from the sound IDs actually loaded by mix.py + the download metadata."""
import re, json, os, sys
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, "..")
mix = open(os.path.join(here, "mix.py")).read()
ids = []
for m in re.finditer(r'load\("(\d+)"\)', mix):
    if m.group(1) not in ids: ids.append(m.group(1))
meta = json.load(open(os.path.join(root, "audio", "raw", "meta.json")))
USE = {
    "766639": "Key switch press + release (every key press)",
    "378085": "Low 'clack' body layered under key presses and the USB-C plug seating",
    "689003": "Encoder detent ticks (six single clicks cut from this recording)",
    "185610": "Metallic ring layered under each encoder tick",
    "698136": "USB-C latch click",
    "546622": "Impact on the two big hits (3.0 s, 10.8 s)",
    "60814": "Sub bass hit on the big hits and, quieter, on the cuts at 5.2 s / 7.8 s",
    "608429": "Boom tail under the hero hit (10.8 s)",
    "428073": "Sub drop under the hero hit (10.8 s)",
    "9523": "Reverse-cymbal swells into both hits",
    "649445": "Riser whoosh across the opening macro shot, peaking on the first cut",
    "511874": "Short riser into the hero hit",
    "325261": "Airy whoosh: light sweep (shot 1), plug travel, chamfer glint",
    "60013": "Quick swish on the cuts and under the title reveal",
    "243400": "Low whoosh swell into the cuts at 5.2 s / 7.8 s",
    "879797": "Chime: lights wake after plug-in (4.1 s) and chamfer glint (13.25 s)",
    "371277": "Ambient bed under the whole film",
    "20705": "Airy pad under the hero shot",
}
L = []
L.append("# Credits\n")
L.append("K3 Dial is a fictional product. Picture is 100% code-generated (procedural Blender/Cycles geometry, materials, lights and animation; HTML Canvas typography). No AI video generators and no stock footage were used.\n")
L.append("## Sound effects\n")
L.append("All sounds are real recordings/designs published on Freesound under **Creative Commons 0 (CC0 1.0, public domain)**. The license shown on each sound page was checked at download time (`creativecommons.org/publicdomain/zero/1.0`). Files were fetched as Freesound's HQ MP3 previews, then trimmed, faded, filtered, re-pitched and level-balanced in `src/mix.py`; a short algorithmic room tail was added. No synthesized sound sources.\n")
L.append("| # | Sound | Author | Used for | Sound page | File downloaded |")
L.append("|---|---|---|---|---|---|")
for n, i in enumerate(ids, 1):
    m = meta[i]
    assert "publicdomain/zero" in m["license"], (i, m["license"])
    author = m.get("user") or re.search(r"/people/([^/]+)/", m["page"]).group(1)
    L.append(f"| {n} | {m['title']} | {author} | {USE.get(i, '')} | {m['page']} | {m['preview']} |")
L.append("")
L.append("## Fonts\n")
L.append("| Font | License | Source |")
L.append("|---|---|---|")
L.append("| Inter Tight (400/500/600) - The Inter Project Authors | SIL Open Font License 1.1 | https://cdn.jsdelivr.net/fontsource/fonts/inter-tight@latest/latin-600-normal.ttf (also `latin-500-normal.ttf`, `latin-400-normal.ttf`) - project: https://github.com/rsms/inter |")
L.append("| JetBrains Mono (400/500) - JetBrains | SIL Open Font License 1.1 | https://cdn.jsdelivr.net/fontsource/fonts/jetbrains-mono@latest/latin-400-normal.ttf (also `latin-500-normal.ttf`) - project: https://github.com/JetBrains/JetBrainsMono |")
L.append("")
L.append("## Tools\n")
L.append("- Blender 5.2 LTS (Cycles, Metal GPU) driven entirely by Python: `src/scene.py`, `src/motion.py`, `src/timeline.py`")
L.append("- Headless Chromium via playwright-core for the HTML Canvas typography overlay: `tools/overlay.js`, `tools/render_overlay.mjs`")
L.append("- FFmpeg for compositing, grain, encoding and audio decoding; NumPy for the sample-accurate mix: `src/mix.py`, `src/assemble.sh`")
open(os.path.join(root, "CREDITS.md"), "w").write("\n".join(L) + "\n")
print("credited sounds:", len(ids))
