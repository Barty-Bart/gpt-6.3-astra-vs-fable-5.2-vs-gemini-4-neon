# Astra opening

[out.mp4](out.mp4) contains the opening 22.500 seconds, frames 0–539 at 24 fps, 1920 × 1080, H.264 with stereo AAC at 48 kHz. It ends on the daylit Earth before the cloud dive.

**Zero reference frames and zero reference audio samples were used in the output.** The existing Three.js globe, procedural shaders, Canvas lettering and original synthesized mix supply the entire edit. The reference informed appearance, timing and wording. No Blender objects from the later shots are needed for this opening.

For a fresh build on macOS with Node, uv and FFmpeg, run `./setup.sh` followed by `./build.sh`. The renderer writes only frames 0000–0539. The encoder takes 1,080,000 samples per channel from the original project mix. If that mix is absent the build regenerates it locally using Kokoro, NumPy and SciPy. The archived project code retains later scene definitions, which the opening never calls.

See [ANALYSIS.md](ANALYSIS.md) for the original shot analysis and [CREDITS.md](CREDITS.md) for sources. The globe geography, typography, camera curves, voice and score are approximations. Direct audio preview was unavailable. The quick check decodes the output and measures audio levels.
