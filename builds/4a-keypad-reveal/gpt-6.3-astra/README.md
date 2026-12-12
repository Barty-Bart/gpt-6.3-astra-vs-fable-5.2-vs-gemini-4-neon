# K3 Dial

The film runs for 450 frames at 30 fps. The master is a 1920 × 1080 H.264 MP4 with 48 kHz stereo AAC audio and Rec. 709 color.

## Rebuild

The revised render used Blender 5.2.1 with Cycles on an Apple Silicon Mac, Python 3.12, the macOS Helvetica Neue font collection and FFmpeg with libx264. Blender is expected in Applications. FFmpeg, ffprobe, curl and Python must be on the command path.

Run `bash make.sh` in this directory. This downloads the eleven WAVs listed in [CREDITS.md](CREDITS.md), verifies their checksums and builds the score, images and movie. The first Metal shader compilation can take several minutes. The per-frame times are in `tests/render.log`. Once all the rendered images exist, `bash make.sh --finish-only` rebuilds the audio, titles, grade and encode without rendering the 3D scene again.

## Shot timing

| Frames | Action |
| --- | --- |
| 0–59 | A strip light sweeps the knurl. The amber indicator switches on at frame 15. |
| 60–149 | Keycaps bottom out at 81, 104 and 127. The legends above the title respond to each press. |
| 150–239 | Ten clockwise clicks and three reverse clicks move the index one engraved mark per step. |
| 240–308 | The camera tracks past the recessed USB-C socket. A stereo air sweep follows the reflection. |
| 309–449 | The camera orbits the chassis, which lands on frame 361 and settles on its rubber feet. |

## Source

- `timing.py` defines the key strikes, 12° encoder steps and landing frame shared by the picture, titles and sound.
- `k3.py` generates the geometry, procedural surface finishes, lights, camera moves and physical animation. Coordinates are in centimeters. The camera shutter spans 0.36 frame outside cut boundaries.
- `sound.py` cuts, resamples and layers the recordings, synthesizes the musical accents and mixes the 24-bit intermediate.
- `finish.py` draws the title animation, applies the final grade and streams native-resolution RGB frames into FFmpeg.
- `bash render.sh 50 5 tests 81 175 265 410` previews individual frames at half size and five samples per pixel. Create the tests directory first if starting from a fresh copy.

## Verification

Run `PYTHONPATH=.deps python3 verify.py` after encoding. This checks the stream formats, decodes all 450 frames, locates the four cuts, compares the encoded audio against the mix and checks the attack times for the three key presses, thirteen encoder detents and chassis landing. The source package references the original sounds through their download links in [CREDITS.md](CREDITS.md).
