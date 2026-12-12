# Credits for How a Modern Backend Works

## Narration

The 74-word English script was written for this film. The nine WAV files in `assets/voice` were synthesized locally with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 by hexgrad, using the [af_heart American English voice](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) at speed 0.95. The model weights are Apache-2.0. Inference used [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) 0.6.1 (MIT), ONNX Runtime and eSpeak NG phonemization. The [ONNX and voice files](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) can be fetched by `src/get-model.sh`.

## Sound effects and music

All eight recorded samples come from Kenney's [Interface Sounds 1.0 on OpenGameArt](https://opengameart.org/content/interface-sounds). The [original ZIP](https://opengameart.org/sites/default/files/kenney_interfaceSounds.zip) contains the files under Audio. Each is [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The included pack notice is in [assets/sfx/License.txt](assets/sfx/License.txt).

| Source filename | Use | License |
| --- | --- | --- |
| click_004.ogg | Mouse press, cache, price arrival | CC0 1.0 |
| tick_002.ogg | Button release, dial, conveyor | CC0 1.0 |
| pluck_001.ogg | Click body, cache miss, closing accent | CC0 1.0 |
| select_002.ogg | Request departure and return pulses | CC0 1.0 |
| drop_002.ogg | Packet landings and the new job | CC0 1.0 |
| switch_002.ogg | DNS display and worker printer | CC0 1.0 |
| scroll_003.ogg | Spinning database disks | CC0 1.0 |
| confirmation_001.ogg | Successful read and browser reveal | CC0 1.0 |

The camera sweeps, tonal accents, reflections and 96 BPM instrumental score are original synthesis in [src/audio.py](src/audio.py). The script generates these sounds from oscillators and seeded noise. No external music or other audio samples are used.

## Models and graphics

The miniature computer, headphones, globe, edge equipment, selector dial, API servers, cache, disks, conveyor, worker, rails and packets were built for this project from geometry in Three.js. Lighting uses the Three.js RoomEnvironment and custom shaders. The shop, product and price are fictional.

Six paths come from [Simple Icons 13.21.0](https://github.com/simple-icons/simple-icons/tree/13.21.0/icons), a CC0 collection. Each SVG path is rasterized onto a transparent texture in the scene palette. The following links identify the source brands. Their respective owners retain rights to the marks. Their appearance illustrates example technologies and implies no sponsorship.

- [Cloudflare](https://www.cloudflare.com/logo/) for the CDN edge
- [NGINX](https://www.nginx.com/press/) for load balancing
- [Node.js](https://nodejs.org/en/about/branding) for API servers
- [Redis](https://redis.io/brand-guidelines) for caching
- [PostgreSQL](https://wiki.postgresql.org/wiki/Logo) for relational storage
- [RabbitMQ](https://www.rabbitmq.com/) for the queue

Typography uses [Manrope](https://github.com/googlefonts/manrope) by the Manrope Project Authors and [IBM Plex Mono](https://github.com/IBM/plex) by IBM. Both are SIL Open Font License 1.1 via Fontsource 5.3.2.

## Production tools

[Three.js](https://threejs.org/) r180 (MIT), [Playwright Core](https://playwright.dev/) 1.58.2 (Apache-2.0), Chromium, Python, NumPy, SciPy, SoundFile, Pillow and [FFmpeg](https://ffmpeg.org/) with libx264 and AAC. A separate local [Whisper tiny.en](https://huggingface.co/ggerganov/whisper.cpp) transcription was used for quality control only.
