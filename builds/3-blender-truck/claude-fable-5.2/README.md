# Working Pickup Truck & Slow Mechanical Inspection Film

An original, fictional midsize 4WD crew-cab expedition pickup, built entirely from code in
Blender 5.2.1 LTS, with a working drivetrain/suspension rig and one continuous 14-second
inspection shot. **Nothing has been rendered** (no stills, no video, no frame sequences), as the
brief requires. That also means nobody, including the author, has looked at a rendered pixel of
this scene: every claim below is a numeric measurement, not a visual judgement.

| Deliverable | What it is |
|---|---|
| `pickup_truck.blend` | The scene. Opens at frame 1 in a solid-shaded front three-quarter view of the whole truck. |
| `scripts/build_truck.py` | Rebuilds the `.blend` from nothing (modules in `scripts/truck/`). |
| `scripts/verify_truck.py` | Read-only checks on the saved file in a separate Blender process. |
| `README.md` | This file. |

## Reproduce

```sh
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/build_truck.py
/Applications/Blender.app/Contents/MacOS/Blender --background pickup_truck.blend --python-exit-code 1 --python scripts/verify_truck.py
```

Add `-- --report` to the second command for a per-frame list of what is in front of the lens.
No downloads, add-ons, asset packs or image files are used. All 48 materials are procedural node
trees, so there are no generated textures to pack (0 image datablocks).

Measured wall time (Apple Silicon, final run): **build 1.4 s** (0.8 s inside the script),
**verify 7.0 s** (6.4 s inside the script). Authoring took about 1 h 15 min for the first
version plus about 40 min for the review round described under "Review round" below.

## Scene scale

Metric, 1 Blender unit = 1 m, unit scale 1.0. Truck frame: **+X forward, +Y left, +Z up**, road
surface at z = 0, so the right-hand side is −Y and the rear-right wheel sits at (−1.6, −0.81).

| | Brief | Measured |
|---|---|---|
| Length | ~5.3 m | 5.332 m |
| Width | ~1.9 m | 1.898 m body and flares (2.143 m across the mirrors) |
| Height | ~1.85 m | 1.852 m |
| Wheelbase | 3.2 m | 3.200 m |
| Tyre radius | — | 0.400 m (mesh and rig agree) |
| Speed | ~2.5 m/s | 2.500 m/s, 34.9 m travelled, 13.885 wheel revolutions |

216 objects, about 185 k triangles in the vehicle (250 k with road and props). Everything is
plain editable mesh; the only modifiers are Hooks on the three flexible brake hoses. Shut lines
are 9 mm (doors, door to fender, door to sill), 7 mm (tailgate) and 5.5 mm (hood).

Collections: `BODY` 58, `INTERIOR` 7, `CHASSIS` 13, `DRIVETRAIN` 13, `FRONT_SUSPENSION` 31,
`REAR_SUSPENSION` 14, `WHEELS` 12, `RIG` 51, `ROAD` 5, `CAMERAS` 7, `LIGHTS` 5.

## Rig controls

All controls are empties in `RIG` named `CTRL_*`; other channels are locked. They are visible
and labelled by name in the opening viewport. Helpers are named `RIG_*`, are tiny (2-6 cm) and
are driven, so leave them alone. Every driver is a simple expression, so the rig works with
Python auto-execution disabled.

| Control | Channel | Does |
|---|---|---|
| `CTRL_VEHICLE_ROOT` | Location X | Forward travel in metres. Wheel and driveline spin are driven from it. |
| `CTRL_BODY` | Location Z | Body heave (m). |
| `CTRL_BODY` | Rotation X / Y | Body roll / pitch (rad), about a pivot at axle height. |
| `CTRL_STEERING` | Rotation Z | Road-wheel steer angle, limited to ±32°. Ackermann split on the knuckles, rack bar slides, steering wheel turns 15:1. |
| `CTRL_WHEEL_SPIN` | `auto_from_travel` | 1 = wheels roll exactly with travel, 0 = disconnect. |
| `CTRL_WHEEL_SPIN` | `manual_spin_deg` | Extra rotation added to all four wheels. |
| `CTRL_WHEEL_SPIN` | `tire_radius` | Rolling radius used for travel-to-spin. |
| `CTRL_SUSP_FL` `_FR` `_RL` `_RR` | Location Z | That wheel centre's height above flat-road ride height (m), ±0.08. |

`RIG_DEFLECT_FL/FR/RL/RR` are read-outs: location Z is the net spring deflection (wheel minus
body) at that corner.

What follows the controls:

- **Front**: lower and upper wishbones hinge on the frame and follow the knuckle; coil-over body
  and rod telescope, the coil spring shortens along its own axis; sway bar twists with links;
  tie rods and CV half-shafts follow steering and travel; brake hoses flex.
- **Rear**: the solid axle rises and tilts as one rigid piece from the two rear wheel controls.
  Leaf packs flatten (shape key `FLEX`) and their shackles swing; the separate shock absorbers
  telescope between frame and axle mounts; the driveshaft re-angles and its slip yoke plunges.
- **Driveline**: both driveshafts, the pinion yoke and the CV shafts spin at 3.73 × wheel speed.

## Animation and film

Frames 1–336 at 24 fps (14.0 s), 1920×1080, scene camera `MAIN_CAMERA`, one continuous move
with no cuts. The camera and its look-at target `MAIN_CAMERA_AIM` are keyed in the truck's frame.

| Frames | Beat |
|---|---|
| 1–84 | Side-profile tracking from the right, 28 mm, lens 0.84 m above the road, whole truck in frame. |
| 85–120 | Arc to the front three-quarter, descend, slide under the front bumper and skid plate. |
| 121–216 | Slow undercarriage glide front to rear, 18 mm, lens 150 mm below road level inside the inspection channel. |
| 217–288 | Pan onto the rear-right suspension; **locked-off hold 225–281** at 26 mm while the wheel takes the bump (peak at frame 250). |
| 289–336 | Out under the sill, round the rear wheel to the rear three-quarter; the camera settles and the truck drives away. |

Road: neutral asphalt test strip, 600 m long so its ends never show, with five low
raised-cosine bumps (30–80 mm), three full-width and two single-track. The rear-right event is
an 80 mm, 1.6 m long cushion on the right track.

Inspection cameras (children of `CTRL_VEHICLE_ROOT`, so they travel with the truck):
`CAM_SIDE_PROFILE`, `CAM_FRONT_3Q`, `CAM_UNDERSIDE` (in the channel, looking up and aft),
`CAM_REAR_SUSP_INSIDE` (same pose as the hold), `CAM_REAR_3Q`.

## Eevee settings

| Setting | Value |
|---|---|
| Engine | `BLENDER_EEVEE` |
| Samples | 64 render / 16 viewport |
| Ray tracing | On, screen-space, half resolution; fast GI on |
| Shadows | On, 2 rays, 6 steps |
| Motion blur | On, shutter 0.18, 4 steps |
| Depth of field | On, f/11, keyed focus distance, 7 blades |
| Colour | AgX, "Medium High Contrast" look, exposure 0 |
| Output | PNG path `//render/frame_` is set but never written |

Lights: `LIGHT_SUN` (3.4 W/m², 9° soft, from the camera side so the flank is lit in both hero
angles), a procedural gradient sky, `LIGHT_CHANNEL_STRIP` (150 W along 64 m of the channel
floor), `LIGHT_UNDERBODY_FILL` (9 W, travels with the truck), `LIGHT_REAR_SUSP_FILL` (2.5 W)
and `LIGHT_CAMERA_INSPECTION` (3 W, keyed on only while the camera is underneath).

## Verification

`verify_truck.py` reopens the saved file in its own background process and measures the
evaluated dependency graph. Final run: **121 checks, 121 passed.** It also passes with
auto-execution disabled (`-Y`).

| Area | Result |
|---|---|
| Wheel rotation vs travel | Every frame 1–336, all four wheels: worst error 0.22 mm of tread. |
| Tyre contact at the 10 frames | Worst floating +0.15 mm, worst sinking 0.56 mm (tolerance 3 mm). |
| Ground clearance | Lowest non-tyre part stays 161 mm above the road. |
| Floating parts | All 2712 mesh islands form one connected assembly at frames 1 and 250. |
| Clipping, all pairs | 3693 near pairs over the 10 frames: independently moving parts meet only at 34 listed joint interfaces. |
| Clipping, critical list | 9080 pair tests (tyres, exhaust, axle, springs, shocks against their neighbours): 0 intersections. |
| Body shell | 1 open 2 cm cell in the cab side; 2 of 5000 upward rays escape through the floor. |
| Suspension travel | All wheels within ±80 mm on every frame; largest +63 mm (rear right). |
| Body vs wheel | Wheel +80 mm at 0.39 m/s, body corner +29 mm at 0.17 m/s, peaking 3 frames later. |
| Camera clearance, every frame | Minimum 158 mm (frame 115, road); 370 mm in the glide; 172 mm in segments 4–5 (fuel tank). Required 80 mm. |
| Inspection cameras | All five at least 211 mm clear at the 10 frames. |
| Continuity | Max 0.27 m and 4.8° per frame; hold drift 0.00 mm, 0.000° over frames 225–280. |
| Glide coverage | All 16 assemblies named in the brief reach their minimum share of the frame; skid plates plus floor pans peak at 43 %. |
| Hold framing | Tyre 20–22 %, axle 20 %, driveshaft 7–9 %, leaf spring 4.4 %, brake 3.7 %, shock 3.0 % of the frame. |
| Sharpness at frame 250 | Depth-of-field blur at most 1.3 px on the suspension; motion smear of the rising hub 3.5 px. |
| Lighting reach | At frames 150, 195 and 250 at most 0.5 % of visible undercarriage samples get no direct light. |
| Parts | 116 required parts present; 288 raised tread and sidewall blocks per tyre; glass 5.2 mm thick. |

Rear-right bump, frame 225 vs peak frame 250 vs frame 275:

| | 225 | 250 | 275 |
|---|---|---|---|
| Hub height | 400.0 mm | 480.0 mm | 400.0 mm |
| Spring deflection | −7.8 mm | +61.5 mm | −0.8 mm |
| Leaf arc height | 123.5 mm | 67.2 mm | 119.6 mm |
| Shock eye-to-eye | 454.3 mm | 415.8 mm | 452.2 mm |
| Driveshaft angle | 5.07° | 3.90° | 5.10° |
| Axle roll | 0.00° | −2.83° | 0.00° |

Nothing in the rear suspension, wheels, axle or driveshaft is scaled (largest deviation from
scale 1 is 2.4e-7). After the bump the spring rebounds 13.4 mm into extension and settles.

### First version: failures and fixes

1. `CAM_UNDERSIDE` failed its framing check (64 % of the frame was channel wall). The camera
   was raised and re-aimed.
2. A re-timing of the pull-out, done to slow the pans, made the camera reverse at 2.9 m/s at
   the end and failed "truck drives away". The last four keys were eased.

So camera keys were revised twice, not once.

### Review round

The first version passed its own 81 checks but those checks were too narrow. New audits found
real defects, which were fixed and turned into permanent checks:

| Found | Fix |
|---|---|
| 28 floating parts or groups: grille mesh, radiator, both rear dust shields, bump-stop pads, dash screen, trailer socket, a heat shield, skid and bell-housing bolts, front seat cushions and head rests | Mounts, stand-offs and brackets added; seats sit on rails. |
| A see-through slit at the B pillar above the belt line, thin slits along the A pillars, an open window ahead of each front wheel | Upper B pillars, dark shut-line returns and splash closures added. |
| Door shut lines 25 mm wide, door to fender 12 mm, doors touching the sills | Tightened to 9 mm with a 9 mm sill gap. |
| Hero hold framed loosely: leaf spring, shock and brake together under 8 % of the frame, 12–14 % road | Lens 21 → 26 mm and re-aimed: mechanicals now half the frame, no road. |
| Solid skid plates hid the transfer case and filled up to 39 % of the frame | Both plates slotted; the transfer-case guard is a skeleton. |
| Fill levels had been set from a formula that underestimated them; the audit showed the underside as bright as, or brighter than, the sunlit body | Fills cut to between a half and a fifth and checked by shadow-ray audit. |
| Sun came mostly from the front, so the flank was weakly lit in the final rear three-quarter frame | Sun moved to the camera side: the flank is in full sun in both hero angles. The tailgate is still lit by sky only. |
| Depth of field f/8 and shutter 0.30 softened the near driveshaft and the spinning tread | f/11 and shutter 0.18. |
| Road and channel ended 5–27 m ahead of the truck in the last frame | Road and channel extended to 600 m; yellow channel edging replaced by steel. |
| Rig controls hidden when the file opens | Controls shown and labelled. |
| One verifier check was hard-coded to pass | Replaced by an informational line. |

## Honest simplifications and limits

**Not checked**

- Appearance. Light levels, exposure, material look, motion blur and depth of field were set by
  calculation and have never been seen in a render. Expect to tune exposure and fill strengths.
- Fill brightness is known only to within a factor of four. Blender's area-light watt convention
  could not be confirmed without rendering, so the audit brackets it: the visible undercarriage
  receives 21–72 % of the direct light on the sunlit flank. Sky light is not in that estimate.
- The framing checks say which objects are in front of the lens and how much of the frame they
  cover. They do not judge whether the shot looks good.
- Parts deliberately interpenetrate at 34 joint interfaces (bushings in brackets, yokes over
  shafts, ball joints in knuckles, springs on their seats) instead of having modelled
  clearances. Parts welded to the same rigid body (seats into the floor, mounts into the frame)
  also overlap and are not tested against each other.
- The floating-part check treats anything within 4 mm of a neighbour as attached.
- Steering is rigged but keyed at 0 because the road is straight. A separate probe (not part of
  `verify_truck.py`) found no tyre or rim clipping at ±32° with ±80 mm travel.

**Motion**

- The ride is a 3-degree-of-freedom spring-damper model (heave, pitch, roll) integrated in the
  build script and baked to per-frame keys; it is not a live simulation. Body motion is then
  halved (`body_gain = 0.5`) as an art-direction choice so the body reads as softer than the
  wheels. Without that, the model lifted the body corner by 50–60 mm for the 80 mm bump.
- The rear-right wheel is on the bump only for roughly frames 240–262. The rest of the 225–280
  window is lead-in and body settle.
- The front-right wheel crosses the same bump around frame 219, so the body is already slightly
  disturbed when the hold begins (rear-right spring at −7.8 mm at frame 225).
- Tyres are rigid: no contact-patch flattening or sidewall bulge. Wheel centres follow the
  road's rolling envelope.
- The move from side profile to under the bumper covers about 7 m in 36 frames, as the brief's
  timing dictates. It is the fastest part of an otherwise slow film.

**Mechanism**

- Front upper wishbone aims at the upper ball joint rather than being solved as a true
  four-bar: up to about 7 mm mismatch at full travel, and no camber gain. Lower arm tip error is
  under 1 mm.
- Leaf springs flex by a linear shape key between free and flattened arcs, so leaf length is
  not exactly conserved; the shackle swings to follow the rear eye. The axle has no wind-up or
  lateral shift.
- Tie rods, sway links, CV shafts and the rear driveshaft are two-piece telescopic parts. The
  sway bar rotates as a rigid piece. U-joint yokes and crosses are modelled, but the crosses are
  not separately articulated; shafts pivot about the joint centres.
- Doors and tailgate are separate objects with panel gaps but have no hinges or open controls.

**Model**

- The engine is the block's lower half and oil pan only; the engine bay is a simple shell.
  The interior has seats, dashboard, console, door cards, steering wheel and column, no pedals
  or switchgear. There is no spare wheel.
- Bolts are merged into one object (`CHASSIS_BOLTS`) rather than being individual parts.
- Weathering is a procedural dust gradient on the lower body, tyres and chassis. There are no
  decals and no badges.
- The inspection channel runs the whole road (0.9 m wide, 0.55 m deep) rather than being a
  short local pit, so the under-truck fill light and `CAM_UNDERSIDE` work at every frame. Both
  wheel tracks are solid, continuous road.
- During the glide the cab floor pans still take 24–31 % of the frame between frames 164 and
  200; that is what a centre-line camera looking up sees.
- Props are placed only on the left of the road, because the camera always works from the right.
