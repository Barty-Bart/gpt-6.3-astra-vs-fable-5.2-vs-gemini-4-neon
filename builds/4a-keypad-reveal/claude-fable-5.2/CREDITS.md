# Credits

K3 Dial is a fictional product. Picture is 100% code-generated (procedural Blender/Cycles geometry, materials, lights and animation; HTML Canvas typography). No AI video generators and no stock footage were used.

## Sound effects

All sounds are real recordings/designs published on Freesound under **Creative Commons 0 (CC0 1.0, public domain)**. The license shown on each sound page was checked at download time (`creativecommons.org/publicdomain/zero/1.0`). Files were fetched as Freesound's HQ MP3 previews, then trimmed, faded, filtered, re-pitched and level-balanced in `src/mix.py`; a short algorithmic room tail was added. No synthesized sound sources.

| # | Sound | Author | Used for | Sound page | File downloaded |
|---|---|---|---|---|---|
| 1 | Keyboard_Tactile_8 | StavSounds | Key switch press + release (every key press) | https://freesound.org/people/StavSounds/sounds/766639/ | https://cdn.freesound.org/previews/766/766639_7862587-hq.mp3 |
| 2 | mechanical key hard.wav | bigmonmulgrew | Low 'clack' body layered under key presses and the USB-C plug seating | https://freesound.org/people/bigmonmulgrew/sounds/378085/ | https://cdn.freesound.org/previews/378/378085_6260145-hq.mp3 |
| 3 | Camera Dial | Jesus2345 | Encoder detent ticks (six single clicks cut from this recording) | https://freesound.org/people/Jesus2345/sounds/689003/ | https://cdn.freesound.org/previews/689/689003_14766718-hq.mp3 |
| 4 | Metal tick 2 | kubawolanin | Metallic ring layered under each encoder tick | https://freesound.org/people/kubawolanin/sounds/185610/ | https://cdn.freesound.org/previews/185/185610_349289-hq.mp3 |
| 5 | Metal click | alexdarek | USB-C latch click | https://freesound.org/people/alexdarek/sounds/698136/ | https://cdn.freesound.org/previews/698/698136_10586310-hq.mp3 |
| 6 | Cinematic impact.wav | Wax_vibe | Impact on the two big hits (3.0 s, 10.8 s) | https://freesound.org/people/Wax_vibe/sounds/546622/ | https://cdn.freesound.org/previews/546/546622_12197619-hq.mp3 |
| 7 | BD0075 huge bass.wav | uzerx | Sub bass hit on the big hits and, quieter, on the cuts at 5.2 s / 7.8 s | https://freesound.org/people/uzerx/sounds/60814/ | https://cdn.freesound.org/previews/60/60814_704648-hq.mp3 |
| 8 | TGN Boom FX 01.wav | TGN.LiveOrganism | Boom tail under the hero hit (10.8 s) | https://freesound.org/people/TGN.LiveOrganism/sounds/608429/ | https://cdn.freesound.org/previews/608/608429_3242538-hq.mp3 |
| 9 | Sub Drop Smooth.wav | newagesoup | Sub drop under the hero hit (10.8 s) | https://freesound.org/people/newagesoup/sounds/428073/ | https://cdn.freesound.org/previews/428/428073_4067257-hq.mp3 |
| 10 | cymbal-reversed-glassy-resonance.wav | burnttoys | Reverse-cymbal swells into both hits | https://freesound.org/people/burnttoys/sounds/9523/ | https://cdn.freesound.org/previews/9/9523_24197-hq.mp3 |
| 11 | Cinematic Woosh SFX-015.wav | AudioPapkin | Riser whoosh across the opening macro shot, peaking on the first cut | https://freesound.org/people/AudioPapkin/sounds/649445/ | https://cdn.freesound.org/previews/649/649445_8698658-hq.mp3 |
| 12 | Riser Hit sfx 031.wav | AudioPapkin | Short riser into the hero hit | https://freesound.org/people/AudioPapkin/sounds/511874/ | https://cdn.freesound.org/previews/511/511874_8698658-hq.mp3 |
| 13 | Whoosh.wav | deleted_user_2104797 | Airy whoosh: light sweep (shot 1), plug travel, chamfer glint | https://freesound.org/people/deleted_user_2104797/sounds/325261/ | https://cdn.freesound.org/previews/325/325261_2104797-hq.mp3 |
| 14 | Whoosh | qubodup | Quick swish on the cuts and under the title reveal | https://freesound.org/people/qubodup/sounds/60013/ | https://cdn.freesound.org/previews/60/60013_71257-hq.mp3 |
| 15 | woosh.wav | freakinbehemoth | Low whoosh swell into the cuts at 5.2 s / 7.8 s | https://freesound.org/people/freakinbehemoth/sounds/243400/ | https://cdn.freesound.org/previews/243/243400_4146245-hq.mp3 |
| 16 | Shine Chime | Qvantor | Chime: lights wake after plug-in (4.1 s) and chamfer glint (13.25 s) | https://freesound.org/people/Qvantor/sounds/879797/ | https://cdn.freesound.org/previews/879/879797_19512113-hq.mp3 |
| 17 | Dark Ambient Loop | goulven | Ambient bed under the whole film | https://freesound.org/people/goulven/sounds/371277/ | https://cdn.freesound.org/previews/371/371277_6909831-hq.mp3 |
| 18 | spacedrone3.wav | Elektrocell | Airy pad under the hero shot | https://freesound.org/people/Elektrocell/sounds/20705/ | https://cdn.freesound.org/previews/20/20705_53896-hq.mp3 |

## Fonts

| Font | License | Source |
|---|---|---|
| Inter Tight (400/500/600) - The Inter Project Authors | SIL Open Font License 1.1 | https://cdn.jsdelivr.net/fontsource/fonts/inter-tight@latest/latin-600-normal.ttf (also `latin-500-normal.ttf`, `latin-400-normal.ttf`) - project: https://github.com/rsms/inter |
| JetBrains Mono (400/500) - JetBrains | SIL Open Font License 1.1 | https://cdn.jsdelivr.net/fontsource/fonts/jetbrains-mono@latest/latin-400-normal.ttf (also `latin-500-normal.ttf`) - project: https://github.com/JetBrains/JetBrainsMono |

## Tools

- Blender 5.2 LTS (Cycles, Metal GPU) driven entirely by Python: `src/scene.py`, `src/motion.py`, `src/timeline.py`
- Headless Chromium via playwright-core for the HTML Canvas typography overlay: `tools/overlay.js`, `tools/render_overlay.mjs`
- FFmpeg for compositing, grain, encoding and audio decoding; NumPy for the sample-accurate mix: `src/mix.py`, `src/assemble.sh`
