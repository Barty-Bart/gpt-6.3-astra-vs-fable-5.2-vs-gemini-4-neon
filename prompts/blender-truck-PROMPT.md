# Blender Benchmark v2 — Working Pickup Truck & Slow Mechanical Inspection Film

Build an original, highly detailed pickup truck in Blender, with an inspectable body-on-frame undercarriage and visibly functioning suspension. Deliver the editable `pickup_truck.blend` scene with a fully prepared **14-second** continuous camera animation. Do not render images, video, or frame sequences in this iteration.

Work autonomously: make sensible engineering and visual decisions, document them, and proceed without asking creative questions. Use local Blender Python scripts through `bpy` as detailed below. Do not use paid generation, downloaded vehicle models, external asset packs, paid add-ons, or public hosting.

---

## 1. Vehicle & Visual Direction
- Create a fictional contemporary midsize 4WD crew-cab expedition pickup: approximately **5.3 m long, 1.9 m wide, 1.85 m tall, 3.2 m wheelbase** (metric units, believable proportions).
- **Finish:** Satin forest-green body paint, dark matte trim, brushed aluminum/steel hardware, warm LED headlights and red taillights, realistic weathered all-terrain rubber tires. No real manufacturer badges. Keep weathering restrained so every mechanical part stays crisp and readable.
- **Model real 3D geometry** (no flat cards or painted-on textures for key parts): cab, hood, doors with visible panel gaps, recessed windows with glass thickness, side mirrors, door handles, front/rear bumpers, grille, headlights/taillights, fender flares, bed liner, tailgate, tow hitch, visible interior (seats, dashboard, steering wheel), alloy wheels, chunky tread blocks, and sidewalls.

---

## 2. Inspectable Undercarriage (Priority Detail Area)
Because the camera spends an extended slow pass underneath the truck, prioritize clean, dense, mechanically believable underbody geometry:
- **Body-on-frame chassis:** Twin boxed steel frame rails, crossmembers, body mounts, and visible bracketry/bolts/bushings.
- **Drivetrain & Exhaust:** Identifiable engine oil pan/block lower half, transmission, transfer case, front and rear driveshafts with U-joint yokes, front and rear differential housings, fuel tank with straps, full exhaust routing with catalytic converter, muffler, hangers, and metallic heat shields.
- **Skid plates:** Purposeful front/transfer-case skid plates that leave the main drivetrain, frame rails, and suspension clearly visible.
- **Brakes & Steering:** Brake discs, calipers, dust shields, plausible flexible brake hoses, steering rack, tie rods, and steering knuckles.
- **Front Suspension:** Independent double wishbones (upper & lower control arms) with coil-over springs/dampers and sway bar.
- **Rear Suspension (Hero Close-Up Mechanism):** Driven solid rear axle with multi-leaf springs, shackles, U-bolts, bump stops, and separate angled shock absorbers. The rear differential moves rigidly with the solid axle. Make the rear-right leaf spring visibly flatten/flex and the shock piston visibly compress/extend during wheel travel. Do NOT place a decorative coil-over beside a leaf-spring setup.
- Avoid floating parts, clipping meshes, or exhaust pipes passing through the fuel tank or axle. State simplifications honestly in `README.md`.

---

## 3. Rig & Motion
- Provide clearly named rig controls for: vehicle forward travel, steering, wheel rotation, body heave/pitch/roll, and individual wheel suspension travel (via constraints, drivers, armatures, or clean scripted keyframes).
- Animate the truck driving forward smoothly at **~2.5 m/s** along a neutral industrial test road with low rounded speed undulations/bumps.
- Wheels must rotate accurately for distance travelled and tire radius, staying planted on the road surface without floating, sliding, or sinking through the ground.
- Maintain realistic suspension travel (**±80 mm** around normal ride height) while keeping body motion noticeably softer and slower than wheel motion.
- **Rear-Right Bump Event (frames 225–280):** Time a clear rounded road bump specifically under the rear-right tire during the inside-out rear suspension shot so viewers see an unmistakable full compression and rebound cycle across the tire, hub, solid axle, leaf spring, shock absorber, and driveshaft angle. Never fake this by scaling the whole suspension.

---

## 4. Exact Film Deliverable & Camera Choreography (14 Seconds · 24 fps · Frames 1–336 · 1920×1080)
Prepare one continuous, unbroken 14-second shot at **24 fps (frames 1–336)** configured for **1920×1080** in **Eevee** (sensible daylight lighting + subtle underbody bounce/fill lights so undercarriage detail never falls into black shadow). Do NOT execute rendering. No narration, captions, music, or overlays.

**Camera Choreography (Smooth Curves, Zero Mesh/Road Clipping):**
1. **`0.0–3.5s` (Frames 1–84) — Extended Side-Profile Tracking Shot:**
   Hold a crisp, slightly low full-side profile tracking alongside the moving truck. Give viewers time to take in the full proportions, panel gaps, spinning wheels/tread, cab/bed silhouette, and light body motion over the road.
2. **`3.5–5.0s` (Frames 85–120) — Front Three-Quarter Arc & Underbody Entry:**
   Smoothly arc forward into a front three-quarter hero angle, then descend cleanly toward the road surface and slide underneath the front bumper/skid plate through a clear, unobstructed path.
3. **`5.0–9.0s` (Frames 121–216) — Slow Undercarriage Inspection Glide (4 Full Seconds):**
   Travel **slowly and steadily** beneath the full length of the chassis from front to rear so every component can be read clearly: front double wishbones & steering rack -> engine/transmission/transfer case -> twin frame rails, driveshafts, fuel tank, exhaust & heat shields -> rear differential and solid axle. Use a subtle locally recessed inspection channel beneath the camera path if needed for ground clearance (while keeping all four tires on solid continuous road tracks).
4. **`9.0–12.0s` (Frames 217–288) — Inside-Out Pan Onto Rear-Right Suspension (3 Full Seconds):**
   Position the camera **inside the underbody/chassis bay** (between the center chassis/differential area and the rear wheel well) and pan/track **outward from the inside looking directly at the rear-right suspension** — framing the flexing leaf spring, separate shock absorber, brake disc/caliper, wheel hub, solid axle tube, and driveshaft joint in tight detail. Hold steady right as the rear-right tire hits the road bump (frames 225–280) so the compression and rebound cycle is unmistakable.
5. **`12.0–14.0s` (Frames 289–336) — Clean Pull-Out to Rear Three-Quarter:**
   Glide smoothly out from beneath the rear quarter into a wide rear three-quarter hero view and let the truck continue down the test road into the frame.

Keep motion blur and depth of field subtle so mechanical parts stay razor-sharp. If any transition risks clipping a solid part or road surface, adjust the camera clearance path or inspection trench rather than passing through geometry.

---

## 5. Scene Organization, Deliverables & Verification
- **Environment:** Clean outdoor industrial test road, soft overcast/daylight HDRI or sky lighting, grounded shadows, subtle underbody inspection fill light, uncluttered horizon.
- **Collections:** `BODY`, `INTERIOR`, `CHASSIS`, `DRIVETRAIN`, `FRONT_SUSPENSION`, `REAR_SUSPENSION`, `WHEELS`, `RIG`, `ROAD`, `CAMERAS`, `LIGHTS`. Keep geometry editable (no destructive join-all flattening). Pack any generated textures into `.blend`.
- **Deliver:**
  1. `pickup_truck.blend` (opens in a clean full-truck front three-quarter view)
  2. Complete animated camera (`MAIN_CAMERA`) + vehicle rig saved inside `.blend`
  3. Five named inspection cameras: `CAM_SIDE_PROFILE`, `CAM_FRONT_3Q`, `CAM_UNDERSIDE`, `CAM_REAR_SUSP_INSIDE`, `CAM_REAR_3Q`
  4. `README.md` (rig controls, scene scale, Eevee settings, reproduction command, verification checks passed, honest simplifications)
  5. Reproducible construction script (`scripts/build_truck.py`) + read-only verification script (`scripts/verify_truck.py`)

## 6. Local Blender Execution (Blender 5.2.1 LTS)
Run `bpy` scripts inside Blender's bundled Python (no Blender MCP needed):
```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/build_truck.py
```
Verify by reopening `pickup_truck.blend` in a separate background Blender process and checking evaluated dependency-graph transforms across frames `1, 48, 96, 150, 195, 225, 250, 275, 315, 336`:
- Wheel rotation matches forward travel distance
- Zero tire floating/sinking
- Camera bounding-sphere clearance from chassis/road on every segment (especially frames `121–288`)
- Measurable rear-right wheel hub, leaf-spring flex, and shock-length travel at bump peak vs rest
- Do NOT call `bpy.ops.render.render` or CLI render flags. Fix any verification failure once, re-save, and report measured wall time & verified checks honestly.
