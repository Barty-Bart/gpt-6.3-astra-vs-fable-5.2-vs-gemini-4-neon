# ANALYSIS — reference.mp4, first 22.5 s (frames 0–539)

Scope was reduced to the opening section: starfield → night Earth → wireframe globe → daylit Earth, ending just before the cloud dive.

## Container

| | Reference (whole file) | Section recreated |
|---|---|---|
| Resolution / aspect | 1920×1080, 16:9 | same |
| Frame rate | 24 fps | same |
| Length | 3106 frames, 129.417 s | 540 frames, 22.5 s |
| Video | H.264 High, yuv420p, bt709, ~7 Mbps | H.264 High, yuv420p, bt709 |
| Audio | AAC LC stereo 48 kHz, −13.3 LUFS | AAC LC stereo 48 kHz, −13.8 LUFS |

## Palette, type, light

- Near-black space (#000–#05070b), cool blue limb line (~#2a57ff), warm amber city lights (#ffb060 → #ffe0a8 cores), warm white sun, steel-blue wireframe (#8a97b5), peach low-sun cloud tops over navy ocean.
- Typography: a neutral grotesque, regular weight, off-white (#f4f4f2), centred. Recreated with Inter 400.
  - "Introducing GPT-6.3 Astra": one line, 915 px wide, cap-centre near y = 540.
  - "Everything you are seeing / was created by GPT-6.3 Astra": two lines, second line 730 px wide.
- Lighting: the night Earth is lit only by city lights and a thin rim; the sun rises behind the upper-right limb; the day Earth is lit by a low sun from the top, with the terminator crossing the frame.

## Timeline (seconds)

| Time | Picture | Camera |
|---|---|---|
| 0.0–0.4 | Black; two lead stars appear (one blue, one red) | static |
| 0.4–1.7 | Starfield and Milky Way band fade in | slow drift |
| 1.7–3.3 | Earth's limb rises from the bottom edge | fast tilt down, eases out (limb centre y 2320 → 1487 px, R ≈ 1215 px) |
| 2.6–3.3 | Title fades in | — |
| 3.3–9.8 | Night side of the Americas with city lights; stars dim | slow pull-back, R 1223 → 735 px |
| 5.3–5.6 | Sun appears at upper right with flare and spikes; thin crescent grows on the right limb | — |
| 8.85–9.5 | Title fades out | — |
| 9.85–11.5 | Diagonal wipe (upper-left to lower-right across the globe) turns it into a geodesic wireframe with coastlines; sun fades | pull-back continues, globe turns north-up |
| 11.5–17 | Full wireframe globe settles in the centre, R ≈ 459 px at 17 s | ease-out |
| 14.8–15.2 | Second caption fades in | — |
| 17–21.9 | Globe grows again and rotates east | accelerating push-in |
| 21.5–21.85 | Caption fades out | — |
| 21.9–22.3 | Golden-edged wipe replaces the wireframe with the daylit, cloudy Earth | R 883 → 1403 px |
| 22.3–22.5 | Push toward the cloud tops, heavy motion blur | R → 1853 px |

The globe position and radius were measured by least-squares circle fits to the limb on 60+ reference frames (`tools/fit_limb.py`) and keyed linearly between them.

## Layers, back to front

1. Starfield (hash stars in three sizes, two lead stars, Milky Way band with dust lanes)
2. Sun core, glow and diffraction spikes, occluded by the planet
3. Atmosphere halo outside the limb
4. Planet surface: night look, wireframe look, day look, mixed by two travelling wipe fronts
5. Coastline vectors (wireframe section only)
6. Bloom, vignette, film grain
7. Caption text

## Audio

- Narration (three lines, female voice):
  - 1.02–9.16 s: "Today, we're launching GPT 6.3 Astra, built for your hardest projects across professional work and coding."
  - 11.32–13.26 s: "It's our best visual model ever."
  - 14.96–21.8 s: "In fact, everything you'll see was created by GPT 6.3 Astra using code and animation software."
- Music: a soft pulsing eighth-note ostinato at about 114 BPM (slot 0.263 s, first note at 0.2365 s) over a slow bass line moving F → G → B♭, with a pad underneath.
- Effects (as recreated in the cue sheet of `audio/build_audio.py`): a low boom at 0.0 s over a continuous deep rumble, a soft whoosh as the title arrives (~2.95 s), a high shimmer on the sunrise (~5.1 s), a whoosh on the wireframe wipe (~9.3 s), and a noise riser from 21.7 s into the push-in. The riser is still climbing when this section ends, so `out.mp4` closes on a 0.3 s fade.
