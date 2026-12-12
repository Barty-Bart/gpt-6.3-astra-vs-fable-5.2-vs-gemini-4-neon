# The Cloud Runs Undersea

Original 30-second explainer. All drawings, animation, lighting, paper textures, music and effects were built for this film. No stock footage, sampled music, downloaded sound effects or generated video was used.

## Reporting and visual interpretation

- The [ITU Global Connectivity Report 2025, chapter 3](https://www.itu.int/itu-d/reports/statistics/2025/11/17/gcr-2025-chapter-3/) gives the network length used here. The [report, p. 58](https://www.itu.int/dms_pub/itu-d/opb/ind/D-IND-ICT_MDD.GCR-2025-4-PDF-E.pdf#page=69) describes over 1.4 million km. The caption rounds that dated estimate. Other inventories differ. For example, [ITU in February 2026](https://www.itu.int/hub/2026/02/the-world-is-coming-together-to-strengthen-submarine-cable-resilience/) reported over 1.7 million km.
- The [International Advisory Body on Submarine Cable Resilience, working group 2](https://www.itu.int/digital-resilience/submarine-cables/wp-content/uploads/sites/2/2026/07/IAB-Publication-2026.pdf#page=69) reports a share above 99% for intercontinental data traffic and discusses anchor damage. The film rounds this to 99%. The opening question concerns the dominant route across oceans. Satellites carry some traffic too.
- [Microsoft's Marea landing announcement](https://news.microsoft.com/es-es/2017/06/13/microsoft-facebook-y-telxius-inician-marea-en-espana/) identifies Virginia Beach and Sopelana. The chart uses approximate locality centres at 36.85° N, 75.98° W and 43.38° N, 3.00° W. Longitude and latitude pairs in [film.js](film.js) locate representative coastal connections. The offshore splines are illustrative. Neither the drawn tracks nor the pulsing dots represent surveyed cable alignments or live traffic.
- [UNEP-WCMC and ICPC, Submarine cables and the oceans, figure 2.4](https://digitallibrary.un.org/nanna/record/681380/files/ICPC_UNEP_Cables.pdf?registerDownload=1&version=1&withMetadata=0&withWatermark=0#page=21) describes deep-water cable diameters, optical fibres, strength members and the copper conductor. The 20 mm comparison describes a lightweight deep-water cable. The enlarged cutaway combines common components to illustrate their functions. Armoured shore sections can be thicker. Warm pulses make the normally invisible optical signal visible.
- [ICPC guidance for fishing vessels](https://www.iscpc.org//documents/?id=142) and [Le Monde's reporting aboard a repair ship](https://www.lemonde.fr/en/international/article/2025/04/27/cable-ships-guardian-angels-of-the-global-internet-network_6740665_4.html) informed the retrieval and splicing illustration. Atlas is a fictional composite vessel. The film compresses a multi-step recovery into a single lift and splice.

## Voice

The narration uses the British English [bm_george voice](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md) with Hexgrad's [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), under the model repository's [Apache 2.0 licence](licenses/Apache-2.0.txt). Audio was synthesised locally using [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) by thewh1teagle (MIT). The [ONNX model and voice bank](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0) are fetched and checked by [fetch_models.py](fetch_models.py). A local working copy of the graph exposes a duration output for editing. The delivered narration master is [voice.wav](assets/voice.wav).

## Sound

All effects and the score are original procedural audio, released here under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). The links below point to the local source. There are no third-party effect URLs or sample licences.

| Cue | Source | Licence |
| --- | --- | --- |
| Wax-pencil cross, paper edges, rustle | [mix.py](mix.py) — paper | CC0 1.0 |
| Dives, cut transitions and air sweeps | [mix.py](mix.py) — wash | CC0 1.0 |
| Underwater bed, low pulses and sonar echoes | [mix.py](mix.py) — noise, sub, sonar | CC0 1.0 |
| Map pings and light travelling along fibres | [mix.py](mix.py) — sonar and wash | CC0 1.0 |
| Cutaway clicks, chain rattle and scrape | [mix.py](mix.py) — tick, note and filtered noise | CC0 1.0 |
| Cable fracture and fading fragments | [mix.py](mix.py) — transient at 18.57 s | CC0 1.0 |
| Recovery winch and splice contact | [mix.py](mix.py) — motor sweep, ticks and resolved pulse | CC0 1.0 |
| Bowed chords, felt keys and ending | [mix.py](mix.py) — additive synthesis | CC0 1.0 |

## Cartography, type and rendering

- [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) public-domain geography via Michael Bostock's [world-atlas](https://github.com/topojson/world-atlas), 1:50m countries, [ISC](licenses/world-atlas.txt). [TopoJSON Client](https://github.com/topojson/topojson-client) and [D3 Geo](https://github.com/d3/d3-geo) use ISC licences.
- [DM Serif Display](https://fontsource.org/fonts/dm-serif-display), [Barlow Condensed](https://fontsource.org/fonts/barlow-condensed) and [IBM Plex Mono](https://fontsource.org/fonts/ibm-plex-mono) via Fontsource. Each uses SIL OFL 1.1. The [licences directory](licenses/) includes the copyright notices.
- [Three.js](https://github.com/mrdoob/three.js) (MIT), [Playwright](https://github.com/microsoft/playwright) (Apache 2.0), [Chromium](https://www.chromium.org/chromium-projects/) and [FFmpeg](https://ffmpeg.org/legal.html) with libx264 and AAC. Python audio processing uses NumPy, SciPy and SoundFile. Pillow makes verification sheets.

## Optical transmission and independent review

The magnification sequence illustrates wavelength-division multiplexing. Simultaneous optical channels share one glass fibre. The three drawn traces use illustrative colours, exaggerated wave spacing and vertical separation for legibility. This is a diagram of signals that overlap within the same core. The [ITU optical fibre handbook](https://www.itu.int/dms_pub/itu-t/opb/hdb/t-hdb-out.10-2009-1-pdf-e.pdf#page=157) and [Ciena's explanation of wavelength multiplexing](https://www.ciena.com/insights/what-is/What-Is-WDM.html) informed the diagram.

The spoken-word review uses [faster-whisper](https://github.com/SYSTRAN/faster-whisper) with the [small.en English speech recognition model](https://huggingface.co/Systran/faster-whisper-small.en), both MIT licensed. The recogniser runs locally on the decoded soundtrack and contributes no audio to the film.
