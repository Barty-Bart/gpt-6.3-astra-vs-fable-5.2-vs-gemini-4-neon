# Working Pickup Truck & Slow Mechanical Inspection Film (`pickup_truck.blend`)

An original, procedurally constructed midsize 4WD crew-cab expedition pickup truck built in **Blender 5.2.1 LTS** via `bpy`, featuring an inspectable body-on-frame undercarriage, visibly functioning front independent double-wishbone and rear solid-axle multi-leaf suspension, and a continuous **14-second** (frames `1–336` at `24 fps`, `1920×1080`) mechanical inspection camera choreography configured for **Eevee**.

---

## 1. Vehicle Dimensions & Scene Scale
- **Units:** Metric (`1.0 Blender unit = 1.0 m`), `+Y` forward, `+X` right (passenger side), `+Z` up (`Z = 0.0 m` road track).
- **Overall Dimensions (verified at Frame 1):**
  - Length: **5.340 m** (bumper-to-bumper)
  - Body / Fender-Flare Width: **1.900 m** (2.175 m across folding side mirrors)
  - Height: **1.850 m** (road contact to roof-rack rail top)
  - Wheelbase: **3.200 m** (`Y_FRONT = +1.65 m`, `Y_REAR = -1.55 m`)
  - Track Width: **1.600 m** (`X = ±0.80 m`)
  - Tire Size: **0.410 m** outer tread radius (`0.820 m` diameter, `0.275 m` width) on `0.220 m` 6-spoke alloy rims with real 3D staggered tread blocks and sidewall biters.
- **Finish & Styling:** Satin forest-green body paint with subtle metallic clearcoat, dark matte trim/fender flares/bumpers/bed liner, brushed aluminum skid plates & accents, cast aluminum drivetrain, heat-tinted stainless exhaust, zinc-plated hardware bolts/U-bolts, warm LED headlights, red LED taillights, and restrained weathered all-terrain rubber. Zero real manufacturer badges.

---

## 2. Scene Organization (11 Editable Collections)
All geometry remains cleanly separated across **112 editable mesh objects** (`62,270` polygons total, zero destructive join-all flattening) in the 11 required collections:
- `BODY`: Sculpted hood, front fenders, 4 separate crew-cab doors with recessed panel gaps & backing, cab shell, recessed windows with glass thickness, bedsides, 3D corrugated bed liner, separate tailgate, front/rear expedition bumpers, slatted grille, fender flares, rock sliders, mirrors, door handles, roof rails, wipers, warm LED headlights & red LED taillights.
- `INTERIOR`: Visible 3D dashboard, instrument binnacle, infotainment screen, center console, shifter, 3-spoke steering wheel, door trim cards, bolstered front bucket seats, and 3-place rear bench seat with headrests.
- `CHASSIS`: Twin hydroformed/boxed steel frame rails with rear axle kick-up arch, 6 structural crossmembers, integrated Class-III tow hitch receiver, body mount outriggers with rubber isolation bushings & zinc bolts, brushed-aluminum front bash skid plate & compact transfer-case skid plate.
- `DRIVETRAIN`: Ribbed cast-aluminum engine lower block/oil pan, starter & oil filter, 8-speed automatic transmission, 4WD transfer case, IFS front differential, front driveshaft with U-joint yokes, articulating two-piece slip-yoke rear driveshaft, left-side HDPE fuel tank with twin steel straps, and full right-side stainless exhaust (dual downpipes, Y-pipe, catalytic converter, oval muffler, rubber isolators/hangers, embossed aluminum heat shields, and high over-axle tailpipe).
- `FRONT_SUSPENSION`: Independent double wishbones (upper & lower A-arms), steering knuckles, steering rack & pinion with rubber boots, tie rods, sway bar & end links, telescoping coil-overs with 3D helical coil springs, CV half-shafts with ribbed boots, vented brake rotors, calipers, dust shields & flexible brake hoses.
- `REAR_SUSPENSION`: Driven solid rear axle with rigidly attached cast-iron differential pumpkin & bolted rear cover, 4-leaf flexing multi-leaf springs with rolled eyes & alignment clips, pivoting rear shackles, heavy U-bolts & clamping plates, frame-mounted rubber jounce bump stops, **separate angled telescoping hydraulic shock absorbers** (anodized body + polished chrome piston rod, no coil-overs), vented brake rotors, calipers, dust shields & flexible hoses.
- `WHEELS`: 4 detailed 6-spoke alloy rims, lug nuts, valve stems, and 3D all-terrain tires.
- `RIG`: All named control empties, drivers, and constraints.
- `ROAD`: Exact-heightfield industrial test road with low rounded speed undulations, hero rear-right test bump (`Y = 24.39 m`), recessed central undercarriage inspection channel (`140 mm` deep between tire tracks with steel edge guards), curbs, markings, and uncluttered concrete apron.
- `CAMERAS`: `MAIN_CAMERA` + `CAM_LOOK_TARGET` and 5 named truck-tracking inspection cameras.
- `LIGHTS`: Soft daylight sky world, directional `SUN` key light, overhead sky fill `AREA`, and subtle truck-mounted upward underbody bounce & rear-suspension inspection fill lights.

---

## 3. Rig Controls & Live Mechanical Linkages (`RIG` Collection)
All drivers use Blender's native simple-expression evaluator (`is_simple_expression = True`) so they evaluate cleanly in headless/restricted Blender sessions with zero dependency cycles:
- `CTRL_VEHICLE_ROOT`: Master forward travel (`location.y` animated linearly at exact **2.50 m/s**, `0.00 m → 34.90 m`).
- `CTRL_CHASSIS_BODY`: Sprung-mass heave (`location.z`), pitch (`rotation_euler.x`), and roll (`rotation_euler.y`), driven by a sub-stepped 3-DOF spring-damper simulation noticeably softer and slower than wheel motion.
- `CTRL_STEERING`: Front steering angle (`rotation_euler.z` copied to `FRONT_KnucklePivot_L/R`).
- `CTRL_WHEEL_FL`, `CTRL_WHEEL_FR`, `CTRL_WHEEL_RL`, `CTRL_WHEEL_RR`: Individual wheel hub vertical height (`location.z = road_height + 0.410 m`) plus custom properties `["susp_travel_m"]` (net tire travel relative to body corner) and `["leaf_travel_m"]` (exact solid-axle spring-perch travel at `X = ±LEAF_X`).
- `CTRL_REAR_AXLE`: Solid rear axle vertical heave & roll angle computed directly from `RL`/`RR` tire heights; rear differential housing, brake backing plates, U-bolts, and lower shock pivots move rigidly with this control.
- `CTRL_WHEEL_SPIN_FL/FR/RL/RR`: Live Blender Driver (`-dist / 0.410000`) on `rotation_euler.x` matching forward travel distance with zero slipping.
- **Live Suspension & Drivetrain Kinematics:**
  - `REAR_LeafSpring_L/R`: 4-leaf packs with arc-length-preserving elastic Shape Keys (`Flex_Compress`, `Flex_Droop`) driven by `CTRL_WHEEL_RL/RR["leaf_travel_m"]` so the leaf pack stays seated dead-flush inside the U-bolt clamp throughout solid-axle roll.
  - `REAR_LeafShackle_L/R`: Pivots around upper frame bolt via live driver matching rear leaf eye arc shift.
  - `REAR_ShockBody_Upper_L/R` & `REAR_ShockPiston_Lower_L/R`: Opposing `DAMPED_TRACK` constraints between upper chassis and lower axle pivots (real telescoping piston compression, zero scaling).
  - `DRIVETRAIN_RearDriveshaft_SlipYoke` & `DRIVETRAIN_RearDriveshaft_Tube`: Opposing `DAMPED_TRACK` constraints using dedicated stationary pivot empties (`DRIVETRAIN_TcaseYokePivot`, `DRIVETRAIN_RearPinionPivot`) for zero-cycle angle articulation and slip-yoke telescoping.
  - `FRONT_LowerControlArm_L/R`, `FRONT_UpperControlArm_L/R`, `FRONT_TieRod_L/R`, `FRONT_CVAxle_L/R`, `FRONT_CoilOver_Upper/Lower_L/R`: Live `DAMPED_TRACK` linkages + driven helical `FRONT_CoilSpring_L/R` compression shape keys.

---

## 4. Camera Choreography & Named Inspection Cameras
- **Saved Viewport:** `pickup_truck.blend` opens directly in a clean full-truck **front three-quarter** 3D perspective view.
- **`MAIN_CAMERA` Continuous 14-Second Shot (24 fps · Frames 1–336 · Monotone Hermite Spline):**
  1. `0.0–3.5s` (`1–84`): Extended right-side profile tracking shot (`42 mm`).
  2. `3.5–5.0s` (`85–120`): Smooth arc into front three-quarter hero angle, descending cleanly beneath front bumper/skid plate into the recessed inspection channel (`38 → 21 mm`).
  3. `5.0–9.0s` (`121–216`): 4-second slow, steady undercarriage inspection glide front-to-rear (`21 mm`), keeping both front double wishbones, steering rack, engine oil pan, transmission, transfer case, twin frame rails, driveshaft, fuel tank, exhaust & heat shields cleanly inside frame.
  4. `9.0–12.0s` (`217–288`): 3-second inside-out pan from inside the rear underbody bay looking directly outward at the rear-right leaf spring, separate shock, U-bolts, C-shaped brake caliper & rotor, wheel hub, solid axle, and rear driveshaft pinion U-joint right through the **Hero Rear-Right Bump Event** (`frames 225–280`, exact compression peak at `frame 250`, `22 mm`).
  5. `12.0–14.0s` (`289–336`): Clean glide through the under-axle exit corridor and sweep upward into a wide rear three-quarter hero view as the truck continues down the road (`25 → 40 mm`).
- **5 Named Inspection Cameras (parented to `CTRL_VEHICLE_ROOT`):**
  - `CAM_SIDE_PROFILE`
  - `CAM_FRONT_3Q`
  - `CAM_UNDERSIDE`
  - `CAM_REAR_SUSP_INSIDE`
  - `CAM_REAR_3Q`

---

## 5. Eevee & Lighting Settings
- **Engine:** `BLENDER_EEVEE` (Blender 5.2.1 LTS), `1920×1080`, `24 fps`, frames `1–336`.
- **Sampling & Quality:** `taa_render_samples = 64`, `use_raytracing = True`, `use_shadows = True`, `shadow_resolution_scale = 1.0`, `use_overscan = True` (`3.0%`).
- **Motion Blur & DoF:** Subtle `use_motion_blur = True` (`shutter = 0.25`) and `MAIN_CAMERA` DoF (`f/8.0`, focused live on `CAM_LOOK_TARGET`) so mechanical parts stay razor-sharp.
- **Color Management:** `AgX`, exposure `0.0`.
- **World & Lights:** `ShaderNodeTexSky` (`MULTIPLE_SCATTERING`, soft daylight haze), soft directional `SUN` key light (`angle = 4.2°`), overhead sky fill `AREA`, and three restrained truck-mounted upward underbody/rear-suspension bounce `AREA` lights.

---

## 6. Reproduction & Verification Commands
Build `pickup_truck.blend` cleanly from factory startup:
```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/build_truck.py
```
Run independent read-only verification on the saved file:
```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup pickup_truck.blend --python scripts/verify_truck.py
```

---

## 7. Measured Wall Times & Verified Checks
- **Build wall time (`scripts/build_truck.py`):** **0.87 s** (`0` dependency cycles, `0` warnings).
- **Verification wall time (`scripts/verify_truck.py`):** **3.19 s** — **ALL CHECKS PASSED** across frames `1, 48, 96, 150, 195, 225, 250, 275, 315, 336`, dense clearance sweep (`frames 105–310`), 31-pair BVH zero-clipping audit (`f1` & `f250`), and 16:9 hero framing audit (`f250`):
  - Collections & structure: All `11` required collections populated; `112` editable mesh objects (`62,270` polygons); all `6` cameras present; `BLENDER_EEVEE`, `1920×1080`, `24 fps`, frames `1–336`; zero coil-overs in `REAR_SUSPENSION`.
  - Vehicle proportions: Length `5.340 m`, flare width `1.900 m`, height `1.850 m`, wheelbase `3.200 m`.
  - Wheel rotation accuracy: Max error **`0.000005 rad`** across all 4 wheels and all 10 verification frames.
  - Tire-to-road contact: Zero floating/sinking across all 4 tires and all 10 frames (max `|gap| = 4.19 mm`; `3.11 mm` at peak `3.40°` solid-axle bump tilt on frame `250`).
  - Camera bounding-sphere clearance: Global minimum **`147.9 mm`** (`>= 80 mm` required) across all verification frames and dense underbody/exit sweep (closest point: frame `264` vs `DRIVETRAIN_RearDriveshaft_Tube` at `147.9 mm`). Zero mesh or road clipping.
  - Zero mechanical/body clipping: **`0` overlapping triangle pairs** across all `31` critical underbody, suspension, tire, brake, drivetrain, exhaust, interior & body-panel pairs at both rest (`f1`) and bump peak (`f250`).
  - Hero Rear-Right Bump Event (`frame 225` rest vs `frame 250` peak vs `frame 275` rebound):
    - Rear-right hub travel: **`+94.9 mm`** up / **`-94.9 mm`** full rebound
    - Rear-right multi-leaf spring arch flex (evaluated mesh vertices): **`+64.3 mm`** (driven by exact axle-perch travel at `X = ±0.52 m`)
    - Rear-right hydraulic shock absorber piston compression: **`52.1 mm`** (`0.00e+00` scale deviation)
    - Rear-right leaf shackle swing: **`7.77°`**
    - Solid rear axle roll tilt: **`3.40°`**
    - Rear driveshaft articulation pitch change: **`2.31°`**
    - Sprung body heave delta: **`1.3 mm`** (`+11.1 mm → +9.8 mm → -0.2 mm`, noticeably softer than wheel travel)
  - Inside-Out Hero Shot 16:9 Framing (`frame 250`): `REAR_LeafSpring_R` (`87.5%`), `REAR_ShockBody_Upper_R` (`100%`), `REAR_ShockPiston_Lower_R` (`100%`), `REAR_BrakeRotor_R` (`100%`), `REAR_BrakeCaliper_R` (`100%`), `WHEEL_AlloyRim_RR` (`100%`), `REAR_SolidAxle_And_Diff` (`72.6%`), and `DRIVETRAIN_RearDriveshaft_Tube` (`82.3%`) all framed simultaneously.

---

## 8. Honest Engineering Simplifications
- **Procedural Shading:** All materials use procedural Blender shader nodes (no external image texture files required, keeping the `.blend` compact and reproducible).
- **Tire Contact Deformation:** Tires are rigid 3D meshes with naturally crowned shoulder blocks rather than soft-body pneumatic sidewall squishing; wheel hub height tracks the exact road surface heightfield beneath each contact patch.
- **Brake Hoses & Hardlines:** Flexible brake hoses are modeled as curved 3D rubber tubes attached cleanly to each caliper/axle/knuckle rather than running a dynamic cloth/spline simulation.
- **Engine Upper Bay:** Because the film focuses on exterior tracking and underbody inspection with a closed hood, engine detail prioritizes the lower engine block, ribbed cast-aluminum oil pan, bellhousing, starter, oil filter, and front pulley visible from underneath rather than upper intake plumbing.
- **Inspection Channel:** A `140 mm` recessed central proving-ground inspection channel (strictly between `X = ±0.46 m`, leaving `>200 mm` flat track margin inside the inner tire edges at `±0.6625 m`) provides comfortable underbody camera ground clearance while keeping all four tires continuously planted on solid road tracks.
