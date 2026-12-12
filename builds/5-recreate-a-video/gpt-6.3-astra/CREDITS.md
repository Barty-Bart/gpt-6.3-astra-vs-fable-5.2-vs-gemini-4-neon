# Credits

## Direction and text

The user-supplied reference supplied the creative brief, timing, visible copy, brand identities and spoken words. OpenAI, GPT-6.3 Astra and Meridian appear as in the supplied film. The titles and end symbol are newly typeset or drawn in code. This is a recreation of a supplied clip and makes no independent claim about a product release.

## Visual work

All geometry, pose renders, line work, illustrated scenery, procedural materials, particles, water, lights, UI and pixel graphics were built for this project. No stock photographs, stock 3D models, third-party sprites, video plates or generated video services were used. Typography uses installed Arial, Georgia and the browser's monospace fallback. No font binaries are distributed in the source package.

Rendering uses [Three.js](https://threejs.org/), [Blender and Cycles](https://www.blender.org/), Chromium via [Playwright](https://playwright.dev/), Canvas 2D and handwritten GLSL. Encoding and measurement use [FFmpeg](https://ffmpeg.org/) including libx264 and the native AAC encoder.

## Audio

The performance was generated locally with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), stock US voice `af_kore`, via [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx). The two resources acquired for synthesis were the [ONNX model](https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx) and [voice styles](https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin). Their SHA-256 values are in `models.sha256`. No voice cloning or training on the reference was used.

The score, instrument tones, impulse responses, engine, wind, water, interface, game and firework sounds are original synthesis in `score.py` using [NumPy](https://numpy.org/) and [SciPy](https://scipy.org/). No music recordings, audio clips or sound libraries were sampled.

[Whisper](https://github.com/openai/whisper) via [faster-whisper](https://github.com/SYSTRAN/faster-whisper) was used for analysis and intelligibility checks. [Pillow](https://python-pillow.org/) was used for viewing and comparison. Neither analysis operation contributes pixels or audio samples to the render.
