# Meridian • Trail 4

Open **pickup_truck.blend** in Blender 5.2.1 LTS. The saved perspective shows the truck from the front right in Solid mode with material colors. Press **Numpad 0** for the active shot and **Space** for playback. Scrub **225 → 250 → 275** to compare the rear-right suspension before, during and after the bump. The film uses a single camera throughout. No images, sequences or video were rendered.

## Scene and film

One Blender unit equals one metre. The axle centers are 3.20 m apart. The bumpers span approximately 5.32 m, the body is about 1.90 m wide before flares and mirrors, and the roof is 1.83 m high with rails reaching 1.89 m and the removable load crossbars reaching 1.93 m. Forward is +X, driver left is +Y, up is +Z. The right tires run on the negative Y track.

The scene uses Eevee at 1920 × 1080, 100%, 24 fps, frames 1–336 inclusive, 64 render samples and AgX Medium High Contrast. Depth of field and motion blur are off to keep the moving hardware sharp. The daylight rig combines a procedural sky gradient, a broad sun, large soft lights and low-output inspection fill. All geometry and procedural materials are local. There are no image dependencies or add-ons.

| Frames | MAIN_CAMERA | Matching inspection camera |
| --- | --- | --- |
| 1–84 | Side tracking with a slight lead change | CAM_SIDE_PROFILE |
| 85–120 | Front arc and low entry | CAM_FRONT_3Q |
| 121–216 | Upward inspection along the center channel | CAM_UNDERSIDE |
| 217–288 | Pan toward the right wheel from inside the chassis, then hold through the bump | CAM_REAR_SUSP_INSIDE |
| 289–336 | Rear exit and widening departure | CAM_REAR_3Q |

All five inspection cameras follow the truck. CAM_UNDERSIDE adapts its height and focal length to the recessed center channel. It rides at least 108 mm above the road on flat pavement. Frame 167 gives a wide inspection view through the open transfer guard. Use CAM_REAR_SUSP_INSIDE around frame 250. The timeline markers contain no camera cuts.

## Editing the vehicle

The **RIG** collection holds the transform controls and connecting pivots. Enable overlays if you want to see the empties. FL, FR, RL and RR identify the corners as seen from the cab. Mechanical parts remain separately editable in the named assembly collections.

| Control | Effect |
| --- | --- |
| CTRL • Forward travel  +X | Moves the vehicle, tracking cameras and local lights at 2.5 m/s. The road stays fixed. |
| CTRL • Body heave \| pitch \| roll | Local Z translation, Y pitch and X roll move the sprung assembly. |
| CTRL • Travel FL / FR | Independent front hub heights in tracking space. |
| CTRL • Rear solid axle \| articulation | Two drivers convert the individual rear height controls into the mean height and X roll of the rigid axle, housing and differential. |
| CTRL • Travel RL / RR | Edit local Z in metres to change either rear wheel height. The two hub sockets follow the axle and maintain a fixed 1.62 m separation. |
| CTRL • Spin FL / FR / RL / RR | Local Y rotation drives tire, alloy wheel and rotor together. Calipers stay on the carriers. |
| CTRL • Steer FL / FR | Local Z swivels the front wheels. A driver turns CTRL • Steering wheel from the mean steering angle. The test run is straight. |
| Shock barrel RR / Shock piston RR | Separate rigid parts aligned to the lower and upper mounts. Compare the distance between their origins. |
| Leaf RR • 1 through 5 | Shape keys move the eyes and saddle of each progressively shorter leaf. Shackle eye RR moves along an arc. The left pack uses the same construction. |

The animation uses Blender keys and native drivers, so no Python playback handler is required. The script fits the rotated tire and lug vertices to the sampled road profile and integrates hub path length using a 397 mm rolling radius. Filtered, delayed road heights drive body motion. The rear wheel height inputs solve for a common rigid axle pose. The three flexible brake hoses use animated endpoints and tangent handles. Each rotor has 64 open holes, and the opposed caliper jaws bridge across its rim. The angled shocks telescope, the leaf packs flex and the prop shaft follows the pinion. Each arm or shaft has its own end points. To change the road, speed or travel and keep all dependent keys synchronized, edit `height`, `speed` or `pose` in the builder and rebuild. Editing a rear height key updates the axle, wheels, brakes and differential. The shock mounts, arm angles, shaft and leaf keys are baked separately. Rebuild to synchronize them after travel changes. The `stops` table controls camera position, yaw, elevation and focal length.

## Rebuild and verify

Run these commands from the project directory. Building replaces the generated blend file. Save any manual edits separately first. Verification opens the scene in another process, evaluates it in memory and exits without saving.

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python scripts/build_truck.py
/Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup pickup_truck.blend --python-exit-code 1 --python scripts/verify_truck.py
```

### Recorded checks

The final build saved 2,371 objects. On the local Blender 5.2.1 LTS installation the final build process took **5.78 s** and the separate verification process took **10.27 s** wall time, including application startup. Internal script times were 5.247 s and 9.699 s. These timings cover the final runs only.

The audit passed all 336 integer frames. It prints detailed samples for frames 1, 48, 96, 150, 195, 225, 250, 275, 315 and 336.

- Forward travel was 34.8958 m between the first and last frame centers. The greatest difference between tracked hub path length and rotation times radius was 0.003 mm.
- All four evaluated tire contact gaps stayed within ±0.00016 mm of the road at the lowest sampled tire or tread vertex. The test tolerance is ±0.2 mm.
- Maximum wheel movement relative to the sprung body was 67.52 mm. The world-space wheel rise also includes body movement.
- Camera clearance was tested at the 336 frames and the 335 intervening half frames. The main camera center stayed at least 143 mm from evaluated surfaces, leaving 98 mm beyond the tested 45 mm sphere. The five segment minima were ≥650, 255, 143, 151.6 and 184.5 mm. The nearest-surface search stops at 650 mm.
- Mesh intersection checks at the listed samples plus frame 219 covered tires against the wheel housings, liner, flares and outriggers, exhaust against the tank, axle, differentials, rails and selected mounts, and front coils against the upper arms, uprights, rails and CV boots. The same samples check the seat backs and headrests against the backlight, the transmission and engine against the cab floor, leaf packs against nearby bodywork and hangers, caliper jaws and pads against the discs, brake lines against selected running gear, separated shackle pivots, contact at the spring perches and both ends of each sway link.
- Rays to exterior landmarks check for intruding reflectors, posts and guardrails throughout the 84-frame profile. The selected corners and tire contact markers stay in frame through frame 105 and from frame 319 onward. The tight nose and rear transitions intentionally move closer.
- In every frame from 225 through 280 the main camera has a clear ray to both the piston and the lower friction track on the rear-right disc. The caliper, leaf center, disc, piston and rear universal joint landmarks project into the frame throughout that interval. The auxiliary underside camera is checked against the road on every integer frame.
- At frames 225, 250 and 275, seven rear assembly landmarks projected inside the main camera frame. Rays to the piston reached the polished rod directly. The audit also prints the first visible surfaces on the other sight lines.

| Rear-right measurement | Frame 225 | Frame 250 | Frame 275 |
| --- | ---: | ---: | ---: |
| Hub height above datum | 397.0 mm | 493.5 mm | 397.0 mm |
| Main-leaf arch below eye chord | 102.6 mm | 43.9 mm | 99.3 mm |
| Shock eye separation | 431.5 mm | 392.3 mm | 430.7 mm |
| Rear driveshaft angle | −2.60° | −0.43° | −2.15° |

From frame 225 to 250, the hub rises 96.5 mm, the main leaf flattens by 58.7 mm, the eye separation shortens by 39.2 mm and the rear shaft changes angle by 2.17°. The audit checks axle width, driven hub heights, differential position and the rear shaft endpoint on every frame.

## Review and changes

The first audit concentrated on wheel motion and the main camera. A second review found several places where static geometry obstructed the shot or overlapped moving parts.

- Roadside posts crossed the side view. The barriers now sit outside the camera path. Both three-quarter compositions have been adjusted, and the underside inspection camera rises out of the channel.
- The original flat floor overlapped the transmission and the rear seat backs entered the glass. A formed tunnel, moved seats and a backlight surround give the cabin and powertrain room.
- The spring eyes and hanger blocks overlapped, and the leaf ends entered the liner. Open hangers, longer shackle links, revised wheelhouse returns, a flat clamped section and axle roll at the saddle address those contacts.
- The old single-block calipers intersected the brake discs. The revised brakes use pierced discs, individual pads and connected caliper jaws. The brake pipes follow the rails and axle, flexible hoses span moving joints and the sway links have lower saddles.
- The transfer shield covered the housing from below. The revised guard has a central inspection opening. Additional supports attach the drivetrain and exhaust, and formed heat shields flank the muffler.

## Scope and simplifications

This is a kinematic inspection model. The tires are rigid, suspension response is prescribed, and spring stress, contact-patch deformation, steering geometry under load and damper forces are not simulated. The leaf curves approximate bending and the linkage lengths accommodate the keyed endpoints. The drivetrain uses a representative propeller ratio and simplified yokes, castings and joints. The engine, transmission and differentials have exterior housings only. Hoses, fasteners, welds, glazing, cabin fittings and material wear are simplified. Some assembled parts intentionally overlap at their mounts.

Verification samples frames and selected mesh pairs. It does not certify every possible subframe contact, every part-to-part clearance or the appearance of a finished render. The camera and lighting were prepared without rendering, as requested.
