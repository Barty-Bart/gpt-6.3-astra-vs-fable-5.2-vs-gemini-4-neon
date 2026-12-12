# Credits for The 2-Minute Rule

## Story and drawings

The habit-building idea comes from James Clear’s [How to Stop Procrastinating by Using the “2-Minute Rule”](https://jamesclear.com/how-to-stop-procrastinating). The script, red-headband character, props, drawn transitions and layouts were created for this short. “Ten times harder” is a rhetorical way of describing how starting can feel.

The lettering uses [Permanent Marker by Font Diner](https://github.com/google/fonts/tree/main/apache/permanentmarker). Copyright © 2010 by Font Diner, Inc. Distributed unmodified under [Apache License 2.0](assets/LICENSE.txt) with [font metadata](assets/METADATA.pb). The paper, ink marks, dot grid, shadows and all other art are drawn procedurally.

## Narrator

Microsoft Edge Read Aloud, **en-US-AndrewMultilingualNeural**, generated from [script.txt](script.txt) using [edge-tts](https://github.com/rany2/edge-tts) 7.4.2. The client is licensed under LGPL-3.0-only and MIT. The online voice belongs to Microsoft and is subject to [Microsoft’s service terms](https://www.microsoft.com/servicesagreement). The client’s software license covers the client. No voice model is bundled.

## Original sound effects

All effects were synthesized specifically for this film in [src/audio.py](src/audio.py) from oscillators, filtered noise and envelopes. No third-party samples or music were used. There are no external sample URLs. The following original sound effects are released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). This dedication covers the effects alone.

| Sound | Source function |
| --- | --- |
| Cartoon pops, word punches | `pop` |
| Heavy impacts, step landing | `thump` |
| Marker squeaks, underlines, cross-out, slicing stroke | `marker` |
| Camera whooshes, paper flutters, slicing air | `sweep` |
| Paper stack taps, keyboard clicks, confetti ticks | `key` |
| Spring up onto the step | `boing` |
| Checklist boulder and growing snowball | `roll`, `key` |
| Light bulb, checkmark, rising victory chime | `bell` |

## Production tools

[Three.js](https://github.com/mrdoob/three.js) and [@napi-rs/canvas](https://github.com/Brooooooklyn/canvas) are MIT licensed. [FFmpeg](https://ffmpeg.org/legal.html) with libx264 encoded the film and normalized the mix. NumPy, SciPy, SoundFile and Pillow handle signal processing and validation. No paid stock, paid API or generative video service was used.
