# TITAN-9 // 3D City Destruction

A self-contained, playable 3D downtown city destruction game built with **Three.js** and procedural Web Audio API sound effects. Zero external paid assets, zero build step, and works offline either by opening `index.html` directly or serving via any local static HTTP server.

## How to Run

- **Option 1 (Direct File):** Double-click or open `index.html` directly in any modern browser.
- **Option 2 (Local Static Server):**
  ```bash
  python3 -m http.server 8080
  ```
  Then open `http://localhost:8080` in your browser.

## Controls

| Input | Action |
| --- | --- |
| `W A S D` / `Arrow Keys` | Drive & steer TITAN-9 Armored Demolition Rig (ram directly through pillars, storefronts & traffic) |
| `Mouse Aim` + `Left-Click` (click or hold) | Aim 360° turret & fire Armor-Piercing Demolition Cannon |
| `Right-Click` / `E` / `Q` | Fire heavy Bunker-Buster Siege Mortar (large blast radius, 2s cooldown) |
| `Space` | Nitro Ram Boost + Kinetic Ground-Slam Shockwave |
| `C` | Switch Camera (`Chase Cam` / `Cinematic Wide Cam` / `Action Low Cam`) |
| `R` | Reset City (rebuilds all structures, props & scores) |
| `M` | Mute / Unmute Procedural Web Audio |
| `T` | Toggle Mode (`Free-Roam` / `2:00 Blitz` timed challenge) |

## Key Features

- **Stylized Golden-Hour 3D Downtown:** Multi-story segmented towers (Apex Skyscraper with helipad, Obsidian Corporate Tower, stepped Terracotta Art-Deco Tower, Twin Skybridge Towers, Metro Galleria glass storefronts, Civic Glass Pavilion, Plaza Reflecting Pool & Fountain Monument, and an Elevated Highway Overpass), surrounded by moving & parked traffic, streetlamps, stylized trees, billboards, and geyser-bursting fire hydrants.
- **Real Structural Destruction Physics:** 721 breakable structural pieces (load-bearing corner pillars, interior skyscraper cores, floor slabs, curtain-wall glass facades, cross-building skybridge spans, overpass piers/decks). Destroying lower-floor supports triggers asymmetric cantilever toppling clusters that lean, groan, shear apart mid-fall (and can be blasted apart mid-air!), shatter into tumbling concrete debris and glass shards, bounce on a 2D rubble heightfield, and launch nearby cars and props. Multi-span bridges collapse locally span-by-span, and knocking down either Twin Skybridge Tower tears down the skybridge while leaving the other tower standing.
- **60 FPS Performance Management:** Structural blocks and FX pools (debris chunks, glass shards, dust plumes, fireballs/sparks, scorch decals) use batched `THREE.InstancedMesh` rendering with velocity-based physics sleeping, ring-buffered debris caps, and full GPU resource disposal on city reset so frame rates stay smooth even after collapsing multiple skyscrapers.
- **Tactile Game Feel & Procedural Audio:** Dynamic vehicle hull suspension pitch/roll, muzzle flash & laser aiming sightline with smart target-lock reticle, live corner **City Radar**, animated reflecting-pool water waves, trauma-based screen shake, brief heavy-impact hit-stop, collapse milestone banners, combo multiplier, and a zero-asset Web Audio API synthesizer (engine rumble, cannon punch, explosions, bending-steel structural groans, rolling concrete collapses, glass shatters, and metal crunches).

## File Structure

- `index.html` — Game viewport, translucent HUD, overlays, and script loader
- `vendor/three.min.js` — Local Three.js (r147, MIT) bundle for zero-network self-contained execution
- `js/textures.js` — Procedural architectural & urban `CanvasTexture` generator
- `js/audio.js` — Procedural Web Audio API sound engine with dynamics compressor & mute control
- `js/physics.js` — Structural support graph, cantilever toppling solver, OBB rigid-body physics, rubble heightfield, and instanced FX pools
- `js/city.js` — Downtown city layout, modular segmented towers, overpass, plaza, traffic routes, and street props
- `js/vehicle.js` — TITAN-9 6x6 armored rig mesh, hydraulic spiked ram, 360° aiming cannon, nitro boost, and projectiles
- `js/main.js` — Sunset sky dome shader, lighting/shadows, camera controller, game loop, HUD, and Blitz/Free-Roam modes

## Verified Checks

Tested end-to-end in headless Google Chrome (1280x760) over both `http://127.0.0.1` and direct `file://` URL:
- **Zero console or runtime errors** across startup, gameplay, collapses, 3 camera modes, mode toggle, and 3x consecutive city resets.
- **Structural physics verified:** 721 structural pieces loaded; verified local span-only collapse on Eastbay Overpass (`24/33` intact after knocking out one bent), independent Twin Skybridge Tower collapse (`WEST SKYBRIDGE` dropped `0/4` when North Tower fell while South Tower stayed `45/45` intact), mid-topple explosion shearing, and solid vehicle-vs-pillar body collision resolution.
- **Performance verified:** Maintained **60 FPS** during active multi-tower collapses and repeated resets.
- **Reset & Mode toggle verified:** Switching modes / resetting (`R`) cleanly disposed static city GPU resources and restored all 721 pieces, `0.0%` destruction, `$0.0M` damage, and rig spawn position with zero errors.
