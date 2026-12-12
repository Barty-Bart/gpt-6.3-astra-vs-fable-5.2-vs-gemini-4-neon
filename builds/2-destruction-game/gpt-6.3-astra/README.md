# Wreck City

Drive an armored six-wheel rig through a waterfront downtown. Knock out supports with the demolition cannon or boost through a storefront to bring down the floors above it.

## Play locally

Open [index.html](index.html) in a desktop browser with WebGL 2 and hardware acceleration. Keep the other files and the `vendor` folder alongside it. The game starts in Free Roam. Sound starts on the first keypress or click.

For a local web server, run this command from the game folder and visit [localhost:8000](http://localhost:8000).

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

No package install, build step or internet connection is required.

## Controls

| Input | Action |
| --- | --- |
| W / ↑ | Accelerate |
| S / ↓ | Brake, then reverse |
| A and D / ← and → | Steer or pivot in place |
| Mouse | Aim the rotating turret |
| Left click | Fire once, or hold for repeated shots. The reticle ring refills between shots |
| Space | Hold to boost forward and ram. Release to recharge the meter. Orange means boost is cooling down |
| C | Switch between chase and cinematic wide views |
| R | Restore the city and restart the current mode |
| M or speaker button | Mute or unmute |
| Esc or pause button | Pause or resume |
| Top-center mode selector | Start Free Roam or a two-minute Rush round |

## Scoring and tactics

- In **Free Roam**, level the district at your own pace. In **2 Min Rush**, try for the highest damage value before time expires. Starting a mode resets the city.
- **Destruction** counts all 7,216 structural pieces in the 16 playable buildings. A brown footprint on the radar marks a building whose ground floor has failed.
- **Damage** includes buildings, traffic and street props. Chain hits and floor collapses within roughly three seconds to keep the **combo** alive. The bar under the multiplier shows the remaining time. The multiplier tops out at 9.9×. Repeatedly hitting the same prop moves it without earning extra damage.
- Aim at the lower corners or sweep across a row of pillars. A high shot can shear off the upper storeys and leave the lower floors standing. Move the reticle to intact supports if a shot passes through an opening.

## Simulation

Each floor has separate slabs, columns, facade panels, beams and trim. The support layout matters. Removing adjacent columns can bring down a bay with fewer hits than spreading the damage around the perimeter. The missing supports influence which way the tower falls. Floors track their own rotation, acceleration and breakage, and the leading edge fractures on contact with the ground or a surviving lower section. Follow-up shots can tear pieces off a falling facade.

The game checks each stretch of a shell’s path against the moving city. Cars can intercept a shot and a nearby wall can stop it immediately. The camera temporarily hides objects that would cover the rig, including bridge decks and tree crowns.

The simulation pools up to 420 debris bodies, 280 sparks and flashes, and 185 dust and smoke sprites. Fragments bounce off the ground and intact building pieces, then sleep or get recycled. The physics is an arcade approximation. Prop contacts use simplified shapes, and loose fragments do not collide with one another. Settled rubble, bridges, the fountain and the distant skyline are scenery.

## Verified checks

Tested in headless Google Chrome with Playwright and hardware-accelerated WebGL on an Apple M5 Max at 1440 × 900.

- Loaded the game from disk and a loopback HTTP server with no console errors or uncaught page errors.
- Used browser mouse clicks to demolish three buildings in one run, then tested sustained fire on upper floors and confirmed that the base stayed up.
- Checked steering, driving, reverse, boost, impact launches, both camera modes, audio toggling, pause, reset and both game modes. Checked a real countdown and advanced it to the final fraction of a second for the results and replay checks.
- Tested follow-up hits on rotating glass, interception by a car, a fragment rebounding from a wall, a second launch of a settled car, and restoration of a tree after it leaves the camera’s sight line.
- Separately triggered all 16 base failures in the simulation. All 7,216 structural pieces registered, the HUD reached 100%, and reset restored the city. The three-second stress test averaged about 60 FPS on the test machine. Software WebGL can be much slower.

### Repeat the checks

The optional [browser regression suite](tests/browser.cjs) uses Node.js, Google Chrome and the Playwright package (tested with 1.58.2). These are development tools. The game runs independently of them.

In an environment with Playwright available to Node, run either command from the game folder. The second assumes the server above is running.

```sh
node tests/browser.cjs
node tests/browser.cjs http://127.0.0.1:8000/
```

## Files and credits

- `art.js` generates the rig, texture atlas, sky and shared instanced geometry.
- `city.js` builds the district, structural assemblies, vehicles and street props.
- `effects.js` handles debris, particles and procedural Web Audio.
- `game.js` runs driving, aiming, structural damage, cameras, scoring and the game loop.
- `index.html` and `style.css` provide the interface.
- `vendor/` contains a local Three.js r180 browser bundle (MIT), Barlow and Barlow Condensed fonts (SIL Open Font License), and their licenses. All models, street graphics and sound effects are generated locally.
