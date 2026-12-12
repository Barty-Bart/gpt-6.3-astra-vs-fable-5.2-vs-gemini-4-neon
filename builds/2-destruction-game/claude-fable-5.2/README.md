# RUBBLE RIG — Downtown Demolition

A 3D city-destruction sandbox for the browser. You drive the **MAULER**, an armoured
monster-truck demolition rig with a ram plow, a turret cannon, a wrecking-ball launcher and
rocket boost, through a sunset downtown built from about 6,400 individually breakable
structural pieces. Knock out the supports and the floors above tilt, snap, topple and shatter.

Built with Three.js (rendering) and Rapier (rigid-body physics). Everything is generated in
code: no models, textures or sound files are downloaded, and nothing is fetched at runtime.

## Run it

- **Double-click `index.html`.** It loads the single bundled script `dist/game.js` and works
  straight from `file://`.
- Or serve the folder: `npm start` and open <http://127.0.0.1:8080/> (any static server works;
  `PORT=9000 npm start` to change the port).

`node_modules/` is only needed to rebuild or run the tests. The game itself is just
`index.html` + `dist/game.js`.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` / arrow keys | Drive and steer (`S` brakes, then reverses) |
| Mouse | Aim the turret; the chase camera swings a little toward the cursor |
| Left click (hold) | Fire the demolition cannon |
| Right click or `F` | Launch the wrecking ball (3.2 s reload) |
| `Space` | Rocket boost: rams through walls and pillars. Tap again in mid-air for a ground slam |
| `R` | Reset the city |
| `C` | Switch camera: chase / cinematic wide |
| `T` | Toggle Timed Run (2:00) / Free Roam |
| `M` | Mute / unmute |
| `G` | Cycle graphics quality (ultra, high, medium, low, potato) |
| `P` or `Esc` | Pause |
| `H` | Dim the help panel |
| `Enter` | Start a timed run from the menu or results screen |

The HUD buttons for mode, camera and sound are clickable too.

## How to play

- **Cannon** shells are the precision tool: a few into the ground-floor pillars on one side of
  a tower and it leans over and goes down.
- **Wrecking ball** punches through several walls and pillars in a row before it loses momentum.
- **Boost** makes the rig a battering ram. At normal speed it bounces off concrete pillars;
  boosting, it goes through them.
- **Ramps** (hazard-striped wedges) launch the rig over the canal and the fountain. Slam on
  the way down for a shockwave.
- The train on the viaduct derails if you take out the pillars ahead of it. Cars explode and
  chain. Hydrants geyser.
- **Timed Run** gives two minutes for maximum damage and ends with a rank
  (S ≥ 85 %, A ≥ 65 %, B ≥ 45 %, C ≥ 25 %). Level the whole city early and the clock stops
  with the time to spare shown. **Free Roam** has no clock.
- Hit a tower half-way up and the top drops onto the floors below, which buckle storey by
  storey all the way down. A tower that topples onto a smaller neighbour can flatten it too.

HUD: destruction % with bar, damage value in $M, combo multiplier (up to x10; chain hits within
3.6 s), FPS with current quality level, timer with mode toggle, and cannon / wrecker / boost
meters. The HUD scales with the window size.

## How the destruction works

Buildings are not boxes with a "destroyed" state. Each one is assembled from pillars, floor
slabs, glass panes, wall panels, steel members and rooftop details, joined by a graph of
structural links (`src/structures.js`).

1. **Damage** comes from explosions, contact impulses reported by the physics engine, the
   wrecking ball and the rig's ram. Each piece type has its own strength.
2. **Load check.** When pillars on a storey are lost, the remaining ones are checked for
   overload. Past the failure ratio the storey buckles, with the pillars nearest the damage
   failing first so the building leans toward the hole.
3. **Support solve.** A flood fill from the ground finds everything still supported. Slabs
   that cantilever too far from a pillar are cut loose as well.
4. **Collapse.** Unsupported sections detach as *compound rigid bodies*: many pieces moving
   as one chunk, so whole upper halves tilt and topple. When a chunk hits something hard it
   snaps along storey lines, sheds its glass, spalls pieces off, and crushes what it lands on.
5. **Progressive collapse.** A heavy chunk (about two storeys' worth) that has dropped onto a
   standing structure overloads the storey it lands on. That storey buckles, the load drops
   one more floor, and the failure walks down the building: a pancake collapse.
6. **Debris.** Broken pieces become individual rigid bodies, which fracture again into
   fragments on hard impacts, with dust, smoke, sparks, glass shards and scorch marks.

Props (cars, vans, the train, lamp posts, trees, traffic lights, hydrants, benches, bins,
cones) are rigid bodies that get launched by the rig, blasts and falling masonry.

### Keeping it at 60 fps

- Physics runs at a fixed 60 Hz with interpolated rendering, at most 3 steps per frame.
- Standing structure costs nothing: pieces are static colliders until they come loose.
- Debris bodies are capped (soft cap 650, hard cap 950). Above the soft cap, debris that has
  gone to sleep or is older than 14 s is recycled; under load, new fractures are skipped and
  small fragments become cheap ballistic "crumbs" with no physics body.
- Everything breakable is drawn with a handful of instanced meshes.
- If the frame rate stays under 53 fps for 2.5 s, the quality level steps down automatically
  (resolution, then bloom and shadow size). Choosing a level with `G` disables this.

## Verified checks

Two scripts drive the shipped build in headless Chrome through the real input path (keyboard
and mouse events) and assert on live game state. Last runs, on the final minified build:
`npm test` **50 / 50**, `npm run soak` **8 / 8** (Chrome 159 headless with GPU, 1440×810,
macOS, Node 24).

### `npm test` (about a minute)

| Area | What was checked | Result |
| --- | --- | --- |
| Console | Errors and warnings across all runs (http, timed, `file://`) | **0** |
| Boot | Start menu shown; city built | 6,367 pieces, 29 structures, 291 props |
| Stability | City left idle | 0.00 % destruction, $0 damage |
| Driving | `W` forward, `A` steer, arrow keys brake/reverse | 17 m in 1.2 s, 88 km/h; yaw changes |
| Boost | `Space` on a straight | 166 km/h (normal top speed 97) |
| Aiming | Mouse left ↔ right | turret yaw +1.03 ↔ −0.99 rad |
| Cannon | Hold left click on a tower base | 10 shells in 3.4 s, damage and combo register on the HUD |
| Wrecking ball | `F` | ball spawned |
| Toggles | `C` camera, `M` mute, `P` pause (state frozen), `T` mode both ways | all pass |
| Resize | Window shrunk to 900×600 and back | canvas and camera follow, HUD scales to 0.70, nothing off-screen |
| Jump | Boost up the canal ramp | 4.1 m peak, lands 36 m past the lip, clears the canal |
| Slam | `Space` in mid-air | 39 m/s landing with shockwave |
| Canal | Drive in one side and out the other | pass |
| Reset | `R`, and three resets in a row | destruction, damage, debris back to 0; 124 geometries, 292 bodies (no growth) |
| Base collapse | Four shell-sized blasts on one face of a 12-storey tower | upper 239 pieces stay pieces and move as one chunk, tilt and topple, tower ends demolished, $562M, combo x9 |
| Real cannon | Park in front of a 10-storey tower, sweep the base with the mouse | down in 6–7 shells |
| Pancake collapse | Five blasts half-way up an 11-storey tower | lower floors intact after the blast (111 pieces), then all 11 storeys fail top-down, 0 pieces standing after 3–4 s |
| Collapse performance | Base-collapse sequence | min 60 fps, worst frame 17 ms, physics peak 2.5 ms/step |
| Stress | 60 % of the ground pillars removed on all 7 skyscrapers at once | min 60 fps, worst frame 17 ms, physics peak 8.7 ms/step, 53 % destruction, quality stayed "ultra" |
| Debris management | Same stress run | peak 938 (hard cap 950), back to 650 within 12 s |
| Numeric safety | Render buffers after each collapse | no NaN |
| Timed run | Start button, countdown, results screen with rank, "Run it back" | pass (5 s run via `?time=5`) |
| `file://` | `index.html` opened with no server | plays at 60 fps |

Audio is measured, not listened to: the test taps the final output node with an analyser.

| Sound | Result |
| --- | --- |
| Engine at idle | audible (rms 0.035), 97 % of its energy below 200 Hz |
| Cannon / wrecking-ball launch | peak 0.91 / 0.92, centred near 680 Hz / 130 Hz |
| Explosion / concrete impact | peak 0.70 / 0.48, centred near 385 Hz / 206 Hz |
| Metal crunch / glass shatter | peak 0.35 / 0.41, centred near 1.1 kHz / 11.6 kHz |
| Pause in the middle of a boost | output drops to silence (rms 0.0000) |
| Mute | peak 0.0001 |
| Seven towers collapsing at once | loud (rms 0.20) but peak 0.90 of 1.0: no clipping |

### `npm run soak` (a full timed run played by a bot)

The bot drives at the nearest standing structure, shells its ground-floor pillars with the
mouse, fires the wrecking ball when it is loaded, boosts down straights and backs out if it
gets stuck. Three runs after the last gameplay changes (the final one on the shipped minified build):

| Check | Result |
| --- | --- |
| Reaches the results screen | yes: 98.7–100 % destroyed, rank S, combo x10 |
| Console errors / warnings | 0 |
| Frame rate over the whole run | min 60 fps; 0 of ~5,100–6,500 frames over 34 ms in each run |
| Physics cost | peak 5.2–8.3 ms per step |
| Debris | peaks at the 950 cap, never above |
| Rig | drove 1.2–1.4 km, never left the map, never wedged (longest push against an obstacle 0.3 s) |
| NaN in render or vehicle state | none |

The bot levels the city in about 85–110 seconds, at which point the clock stops early. The timed run length and rank thresholds are
set from that: the bot is close to a ceiling (it never misses and never hesitates), so a
two-minute run should leave a human player short of 100 %.

Also checked by eye from headless screenshots: the start menu, HUD at 800×560 and 1440×810
(2560×1300 by script, for overlap and off-screen panels only), chase and wide camera framing at eight spots around the map, the rig model, base
and pancake collapses frame by frame, the viaduct coming down with the train derailing into
the gap, a bridge deck being blown out, cannon and explosion flashes, the results screens.
At 2× device pixel ratio every quality level held 60 fps through the seven-tower collapse.

### What is not verified

- **Nobody has listened to the sound.** The measurements show each effect is present, in a
  sensible frequency band, at a sensible level, and silent when it should be. They do not
  show that it sounds good.
- **No human has played it.** Controls are exercised by scripts; feel, difficulty and the
  rank thresholds are judged from the bot's numbers.
- **One machine.** Frame rates come from one Mac with a GPU. Slower hardware will lean on
  the automatic quality step-down.
- **One unreproduced NaN.** An early bot run flagged a non-finite value in a render buffer
  once, before the scan reported which buffer. Six later full runs were clean. The likely
  paths (quaternion blending of fast-spinning debris, particle spawns, debris clean-up) now
  have guards, but the original cause was never pinned down.

### Known rough edges

- Trees and props close to the chase camera dissolve to a stipple instead of fading
  smoothly; walls do the same when the camera is pushed into them.
- After a jump with boost held, release and press `Space` again to slam (the HUD says so
  while airborne).
- The cinematic wide camera goes steeply top-down when towers block the lower angles.
- The damage figure is a score: destroyed value multiplied by the combo, so it runs well
  past the city's actual worth.

## Project layout

```
index.html          HUD markup + CSS, loads dist/game.js
dist/game.js        the bundled, minified game (Three.js + Rapier WASM inlined, ~5 MB)
src/main.js         loop, input, cameras, scoring, quality scaling
src/structures.js   breakable-structure engine: pieces, links, support solver, compounds, debris
src/city.js         city generator: buildings, bridges, viaduct, fountain, ground, water, skyline
src/props.js        cars, train, lamps, trees, traffic and other knock-about props
src/vehicle.js      the rig: model, arcade driving, ramming, turret
src/weapons.js      cannon shells, wrecking ball, explosions
src/fx.js           particles, crumbs, shockwaves, scorch marks, lights, screen shake, hit-stop
src/audio.js        procedural Web Audio: engine, cannon, crunches, glass, rumble, explosions
src/sky.js          sunset sky, sun light, shadows, environment map
src/hud.js          HUD updates, toasts, results
src/physics.js      Rapier setup, collision groups, ground colliders
src/util.js         shared maths and world constants
tools/serve.mjs     zero-dependency static server (npm start)
tools/smoke-test.mjs  headless self-check (npm test)
tools/soak-test.mjs   bot that plays a whole timed run (npm run soak)
tools/probe.mjs     dev helper: run a scripted scenario and save screenshots
```

## Rebuilding

```
npm install      # three, rapier, esbuild, playwright-core (dev only)
npm run build    # bundle src/ into dist/game.js (minified)
npm run dev      # rebuild on change, with source map
npm test         # headless self-check; needs Google Chrome installed
npm run soak     # a bot plays a full timed run (about 2 minutes)
```

URL options for testing: `?auto=free` or `?auto=timed` skips the menu, `?mute=1` starts muted,
`?time=30` sets the timed-run length in seconds (default 120), `?q=0..4` fixes the quality level,
`?seed=123` varies the generated details (shop fronts, rooftop kit, props, traffic colours);
the street plan and building positions stay the same.

On displays with a device pixel ratio above 1.5 the game starts at "high" instead of "ultra".

## Credits

Three.js r187 (MIT) and Rapier 0.21 (Apache-2.0), bundled into `dist/game.js`. All geometry,
textures, shaders and sounds are generated procedurally by the code in `src/`.
