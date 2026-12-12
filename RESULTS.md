# Results

Bart ranked every test without knowing which model made what. The letters A, B and C were shuffled for each test, and the names, costs and times stayed hidden until every test was ranked. 1st place is 3 points, 2nd is 2, 3rd is 1.

## Totals

| |GPT-6.3 Astra|Claude Fable 5.2|Gemini 4 Neon|
|---|---:|---:|---:|
| **Points** | **27** | **22** | **11** |
| First places | 7 of 10 | 3 of 10 | 0 of 10 |
| Rounds won | 3 of 5 | 2 of 5 | 0 of 5 |
| API cost (estimate) | $57.81 | $258.56 | $29.57 |
| Build time | 4h 52m | 13h 32m | 7h 25m |
| Tokens written | 434K | 3.3M | 1.0M |

## Ranking by test

| Test |GPT-6.3 Astra|Claude Fable 5.2|Gemini 4 Neon|
|---|---:|---:|---:|
| Un-slop a website | 🥇 1st | 2nd | 3rd |
| Un-slop a pitch deck | 🥇 1st | 2nd | 3rd |
| Un-slop a dashboard | 🥇 1st | 3rd | 2nd |
| 3D city destruction game | 2nd | 🥇 1st | 3rd |
| Blender pickup truck | 🥇 1st | 2nd | 3rd |
| Keypad product reveal | 2nd | 🥇 1st | 3rd |
| Backend explainer | 🥇 1st | 2nd | 3rd |
| Undersea cables documentary | 🥇 1st | 2nd | 3rd |
| Stick figure Short | 🥇 1st | 2nd | 3rd |
| Recreate a video | 2nd | 🥇 1st | 3rd |

## Points by round

| Round |GPT-6.3 Astra|Claude Fable 5.2|Gemini 4 Neon|
|---|---:|---:|---:|
| 1 | **9** | 5 | 4 |
| 2 | 2 | **3** | 1 |
| 3 | **3** | 2 | 1 |
| 4 | **11** | 9 | 4 |
| 5 | 2 | **3** | 1 |

## Cost by test

Estimated at API prices. The runs used subscriptions, so nobody was charged these amounts.

| Test |GPT-6.3 Astra|Claude Fable 5.2|Gemini 4 Neon|
|---|---:|---:|---:|
| Un-slop a website | $1.86 | $4.97 | $1.05 |
| Un-slop a pitch deck | $1.88 | $6.82 | $1.21 |
| Un-slop a dashboard | $1.74 | $3.76 | $0.69 |
| 3D city destruction game | $6.09 | $35.16 | $3.17 |
| Blender pickup truck | $4.86 | $35.92 | $4.38 |
| Keypad product reveal | $5.85 | $18.89 | $4.04 |
| Backend explainer | $10.16 | $21.23 | $4.74 |
| Undersea cables documentary | $8.42 | $32.26 | $4.90 |
| Stick figure Short | $6.50 | $25.30 | $3.20 |
| Recreate a video | $10.45 | $74.25 | $2.19 |

## Time by test

| Test |GPT-6.3 Astra|Claude Fable 5.2|Gemini 4 Neon|
|---|---:|---:|---:|
| Un-slop a website | 12m | 11m | 11m |
| Un-slop a pitch deck | 10m | 18m | 10m |
| Un-slop a dashboard | 11m | 9m | 4m |
| 3D city destruction game | 26m | 2h 17m | 20m |
| Blender pickup truck | 28m | 1h 56m | 25m |
| Keypad product reveal | 27m | 1h 52m | 1h 40m |
| Backend explainer | 46m | 1h 39m | 1h 20m |
| Undersea cables documentary | 44m | 2h 09m | 1h 12m |
| Stick figure Short | 33m | 1h 56m | 40m |
| Recreate a video | 56m | 1h 04m | 1h 23m |

## Tokens written by test

| Test |GPT-6.3 Astra|Claude Fable 5.2|Gemini 4 Neon|
|---|---:|---:|---:|
| Un-slop a website | 22K | 64K | 37K |
| Un-slop a pitch deck | 18K | 90K | 41K |
| Un-slop a dashboard | 23K | 48K | 27K |
| 3D city destruction game | 55K | 445K | 129K |
| Blender pickup truck | 53K | 540K | 188K |
| Keypad product reveal | 34K | 210K | 113K |
| Backend explainer | 52K | 262K | 118K |
| Undersea cables documentary | 54K | 402K | 155K |
| Stick figure Short | 49K | 321K | 115K |
| Recreate a video | 73K | 879K | 81K |

Tokens read, cached tokens and the blind letters are in [results.json](results.json).

## Read this before quoting the numbers

- **Times:** only the three un-slop tests are a fair speed comparison. After those, several tests ran at once, and the Mac slept or restarted.
- **Interruption:** the internet dropped and the Mac restarted part way through. Six runs were cut off, and each was resumed in its own session with the same message, [`continue.txt`](prompts/continue.txt). Their times and costs are less reliable.
- **Recreate a video:** do not compare its cost or time. The test started as the full 2:09 film and was cut to the first 22.5 seconds. Astra had already finished a full-length version and started its review by then.
- **Cost method:** Claude's cost is the figure Claude Code reports. Astra and Neon are worked out from their token counts. Per million tokens (new input / cached input / output): Astra $8 / $0.40 / $40, Neon $3 / $0.15 / $15.
- **One judge:** these are one person's blind rankings on one run of each test.
