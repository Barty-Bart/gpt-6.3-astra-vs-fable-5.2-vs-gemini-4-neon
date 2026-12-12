# GPT-6.3 Astra vs Claude Fable 5.2 vs Gemini 4 Neon

**Watch the video:** [I Made GPT-6.3, Fable 5.2 and Gemini 4 Build the Same App (RAW RESULTS)](https://youtu.be/Ik-qFyGGBN4)

Ten builds, the same prompts for all three models, ranked blind. This repo has every finished build, every video, the exact prompts and the full results.

## Who won

| |GPT-6.3 Astra|Claude Fable 5.2|Gemini 4 Neon|
|---|---:|---:|---:|
| **Points** | **27** | **22** | **11** |
| First places | 7 of 10 | 3 of 10 | 0 of 10 |
| Rounds won | 3 of 5 | 2 of 5 | 0 of 5 |
| API cost (estimate) | $57.81 | $258.56 | $29.57 |
| Build time | 4h 52m | 13h 32m | 7h 25m |
| Tokens written | 434K | 3.3M | 1.0M |

## Results by test

| # | Test | 🥇 1st | 🥈 2nd | 🥉 3rd |
|---|---|---|---|---|
| 1A | Un-slop a website | **GPT-6.3 Astra** | Claude Fable 5.2 | Gemini 4 Neon |
| 1B | Un-slop a pitch deck | **GPT-6.3 Astra** | Claude Fable 5.2 | Gemini 4 Neon |
| 1C | Un-slop a dashboard | **GPT-6.3 Astra** | Gemini 4 Neon | Claude Fable 5.2 |
| 2 | 3D city destruction game | **Claude Fable 5.2** | GPT-6.3 Astra | Gemini 4 Neon |
| 3 | Blender pickup truck | **GPT-6.3 Astra** | Claude Fable 5.2 | Gemini 4 Neon |
| 4A | Keypad product reveal | **Claude Fable 5.2** | GPT-6.3 Astra | Gemini 4 Neon |
| 4B | Backend explainer | **GPT-6.3 Astra** | Claude Fable 5.2 | Gemini 4 Neon |
| 4C | Undersea cables documentary | **GPT-6.3 Astra** | Claude Fable 5.2 | Gemini 4 Neon |
| 4D | Stick figure Short | **GPT-6.3 Astra** | Claude Fable 5.2 | Gemini 4 Neon |
| 5 | Recreate a video | **Claude Fable 5.2** | GPT-6.3 Astra | Gemini 4 Neon |

Cost, time and tokens for each test, and what not to read into them: [RESULTS.md](RESULTS.md).

## Open the builds

| # | Test | What to open | Prompt | Builds |
|---|---|---|---|---|
| 1A | Un-slop a website | open `index.html` | [unslop.txt](prompts/unslop.txt) | [Astra](builds/1a-unslop-website/gpt-6.3-astra) · [Fable](builds/1a-unslop-website/claude-fable-5.2) · [Neon](builds/1a-unslop-website/gemini-4-neon) |
| 1B | Un-slop a pitch deck | open `index.html` | [unslop.txt](prompts/unslop.txt) | [Astra](builds/1b-unslop-deck/gpt-6.3-astra) · [Fable](builds/1b-unslop-deck/claude-fable-5.2) · [Neon](builds/1b-unslop-deck/gemini-4-neon) |
| 1C | Un-slop a dashboard | open `index.html` | [unslop.txt](prompts/unslop.txt) | [Astra](builds/1c-unslop-dashboard/gpt-6.3-astra) · [Fable](builds/1c-unslop-dashboard/claude-fable-5.2) · [Neon](builds/1c-unslop-dashboard/gemini-4-neon) |
| 2 | 3D city destruction game | open `index.html` | [destruction-game.txt](prompts/destruction-game.txt) | [Astra](builds/2-destruction-game/gpt-6.3-astra) · [Fable](builds/2-destruction-game/claude-fable-5.2) · [Neon](builds/2-destruction-game/gemini-4-neon) |
| 3 | Blender pickup truck | `render.mp4`, `pickup_truck.blend` | [blender-truck-PROMPT.md](prompts/blender-truck-PROMPT.md) | [Astra](builds/3-blender-truck/gpt-6.3-astra) · [Fable](builds/3-blender-truck/claude-fable-5.2) · [Neon](builds/3-blender-truck/gemini-4-neon) |
| 4A | Keypad product reveal | `out.mp4` | [motion-graphics.txt](prompts/motion-graphics.txt) | [Astra](builds/4a-keypad-reveal/gpt-6.3-astra) · [Fable](builds/4a-keypad-reveal/claude-fable-5.2) · [Neon](builds/4a-keypad-reveal/gemini-4-neon) |
| 4B | Backend explainer | `out.mp4` | [backend-explainer.txt](prompts/backend-explainer.txt) | [Astra](builds/4b-backend-explainer/gpt-6.3-astra) · [Fable](builds/4b-backend-explainer/claude-fable-5.2) · [Neon](builds/4b-backend-explainer/gemini-4-neon) |
| 4C | Undersea cables documentary | `out.mp4` | [cables-documentary.txt](prompts/cables-documentary.txt) | [Astra](builds/4c-cables-documentary/gpt-6.3-astra) · [Fable](builds/4c-cables-documentary/claude-fable-5.2) · [Neon](builds/4c-cables-documentary/gemini-4-neon) |
| 4D | Stick figure Short | `out.mp4` | [stick-figure-short.txt](prompts/stick-figure-short.txt) | [Astra](builds/4d-stick-figure-short/gpt-6.3-astra) · [Fable](builds/4d-stick-figure-short/claude-fable-5.2) · [Neon](builds/4d-stick-figure-short/gemini-4-neon) |
| 5 | Recreate a video | `out.mp4` | [reverse-engineer.txt](prompts/reverse-engineer.txt) | [Astra](builds/5-recreate-a-video/gpt-6.3-astra) · [Fable](builds/5-recreate-a-video/claude-fable-5.2) · [Neon](builds/5-recreate-a-video/gemini-4-neon) |

## See a build

1. Click the green **Code** button, then **Download ZIP**, and unzip it. It is about 750 MB.
2. Open `builds`, pick a test, then pick a model.
3. **Websites, deck, dashboard and game:** double-click `index.html`. The controls for each game are in its README.
4. **Videos:** play `out.mp4`, or `render.mp4` for the truck.
5. **Truck:** open `pickup_truck.blend` in Blender 5.2 to look around it.

## How it was tested

- **Tools:** each model ran in its own command-line app: Codex CLI for Astra, Claude Code for Fable, Antigravity CLI for Neon. All three were on high effort.
- **Clean start:** every test was a new session in its own folder, with no personal instructions, memory or skills.
- **One shot:** the three un-slop tests got one go. Their starting files are in [starting-files](starting-files).
- **One review:** tests 2 to 4 got a build, then one identical message: [`review.txt`](prompts/review.txt).
- **Recreate a video:** the models got the build prompt, then [`wrap.txt`](prompts/wrap.txt), which cut the job to the first 22.5 seconds. There was no planned review, though Astra had already started one before the cut.
- **Trucks:** all three were rendered with the same settings.

The scripts that ran the tests and the blind scoring page are in [how-it-was-run](how-it-was-run). They are there to read, and expect the original folder layout.

## Previews

Left to right: Astra, Fable, Neon.

**1A. Un-slop a website**

![Un-slop a website: Astra, Fable and Neon side by side](previews/1a-unslop-website.jpg)

**1B. Un-slop a pitch deck**

![Un-slop a pitch deck: Astra, Fable and Neon side by side](previews/1b-unslop-deck.jpg)

**1C. Un-slop a dashboard**

![Un-slop a dashboard: Astra, Fable and Neon side by side](previews/1c-unslop-dashboard.jpg)

**2. 3D city destruction game**

![3D city destruction game: Astra, Fable and Neon side by side](previews/2-destruction-game.jpg)

**3. Blender pickup truck**

![Blender pickup truck: Astra, Fable and Neon side by side](previews/3-blender-truck.jpg)

**4A. Keypad product reveal**

![Keypad product reveal: Astra, Fable and Neon side by side](previews/4a-keypad-reveal.jpg)

**4B. Backend explainer**

![Backend explainer: Astra, Fable and Neon side by side](previews/4b-backend-explainer.jpg)

**4C. Undersea cables documentary**

![Undersea cables documentary: Astra, Fable and Neon side by side](previews/4c-cables-documentary.jpg)

**4D. Stick figure Short**

![Stick figure Short: Astra, Fable and Neon side by side](previews/4d-stick-figure-short.jpg)

**5. Recreate a video**

![Recreate a video: Astra, Fable and Neon side by side](previews/5-recreate-a-video.jpg)

## Licences

The bundled code and fonts are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## What is not here

- **The original video for test 5.** It is OpenAI's GPT-6.3 Astra launch film, so watch it on their X account.
- **Separate sound files.** The finished videos have their sound, but the loose effects and voice clips are left out because some licences do not allow re-sharing. Each build's `CREDITS.md` lists its sources.
- **Working files:** test frames, downloaded packages, speech models and the models' full session logs. Because of this, re-rendering a video means installing its packages and fetching its sounds again.
