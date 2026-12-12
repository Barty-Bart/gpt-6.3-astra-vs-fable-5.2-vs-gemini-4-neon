"""Shared metric dimensions, road surface heightfield, suspension dynamics, and camera math."""

import math

# ==============================================================================
# VEHICLE METRIC DIMENSIONS (1 Blender unit = 1 meter, +Y forward, +X right, +Z up)
# ==============================================================================
VEHICLE_LENGTH = 5.30        # Y in [-2.65, +2.65]
VEHICLE_WIDTH = 1.90         # X in [-0.95, +0.95] at fender flares
VEHICLE_HEIGHT = 1.85        # Z in [0.00, +1.85]
WHEELBASE = 3.20             # Y_FRONT - Y_REAR = 3.20 m

Y_FRONT = 1.65               # Front axle centerline
Y_REAR = -1.55               # Rear axle centerline (1.65 - (-1.55) = 3.20 m)
HALF_TRACK = 0.80            # Track width = 1.60 m (X = +/- 0.80 m)

R_TIRE = 0.410               # Exact outer tread radius (0.820 m diameter ~32.3 in)
W_TIRE = 0.275               # Tire section width (inner edge 0.6625, outer 0.9375)
R_RIM = 0.220                # 17.3 in alloy rim radius

# Frame rail geometry
FRAME_X_MID = 0.42           # Mid/rear boxed steel rail centerline
FRAME_X_FRONT = 0.37         # Slightly narrower front section for steering clearance
FRAME_W = 0.078              # Rail box width
FRAME_H = 0.130              # Rail box height

# Leaf spring geometry (rear suspension)
LEAF_X = 0.52                # Outboard of rear frame rail (0.42 + 0.039 = 0.459)
LEAF_Y_FRONT = -0.95         # Fixed front eye Y (relative to vehicle root)
LEAF_Y_REAR = -2.15          # Rear shackle eye Y at rest
LEAF_Z_FRONT = 0.525         # Fixed front eye Z (relative to body/chassis at rest)
LEAF_Z_REAR_PIVOT = 0.535    # Upper rear shackle pivot bolted to frame
LEAF_SHACKLE_LEN = 0.090     # Shackle length
LEAF_Z_MID_REST = 0.458      # Center of main leaf resting on axle top (0.410 + 0.045)
LEAF_FLEX_RANGE = 0.090      # +/- 90 mm shape key range

# Rear shock absorber mounting points (separate angled hydraulic dampers)
# Upper mount sits cleanly INBOARD of arched rear frame rail (inner face X=0.381) on CM5 crossmember!
# Lower mount sits on axle bracket cleanly inboard of leaf spring (inner face X=0.488) -> ZERO rail/leaf clipping!
REAR_SHOCK_UPPER = (0.315, -1.36, 0.695)   # On CM5 crossmember cleanly inboard of frame rail
REAR_SHOCK_LOWER = (0.425, -1.46, 0.345)   # On solid rear axle lower bracket

# Rear driveshaft pivot points
TCASE_REAR_YOKE = (0.00, -0.14, 0.455)     # Sprung chassis transfer case rear output
REAR_DIFF_PINION = (0.00, -1.32, 0.410)    # Solid rear axle diff pinion yoke

# ==============================================================================
# ANIMATION & TIMELINE
# ==============================================================================
FPS = 24
FRAME_START = 1
FRAME_END = 336              # Exactly 14.0 seconds (336 frames at 24 fps)
SPEED_MPS = 2.50             # Smooth forward driving speed (m/s)

# Road geometry
ROAD_Y_MIN = -14.0
ROAD_Y_MAX = 56.0
ROAD_HALF_WIDTH = 5.5

# Inspection channel (centered between tire tracks, well inside inner tire wall 0.6625 m)
CHANNEL_HALF_FLAT = 0.35     # Flat channel bottom X in [-0.35, +0.35]
CHANNEL_HALF_OUTER = 0.46    # Bevel back to road Z=0 by X = +/-0.46
CHANNEL_DEPTH = 0.140        # 140 mm recessed channel depth
CHANNEL_Y_START = 4.0        # Smooth ramp down from Y=4.0 to Y=6.0
CHANNEL_Y_END = 48.0         # Smooth ramp back up from Y=48.0 to Y=50.0

# Road bumps / undulations
# 1) Mild full-width undulation during side-profile shot (frames ~28 front, ~59 rear)
BUMP1_Y = 4.50
BUMP1_HALF_W = 1.45
BUMP1_H = 0.042

# 2) Mild asymmetric roll undulation transitioning into front 3/4 (frames ~81 front, ~112 rear)
BUMP2_Y = 10.00
BUMP2_HALF_W = 1.45
BUMP2_H_L = 0.036
BUMP2_H_R = 0.016

# 3) HERO REAR-RIGHT BUMP EVENT (frames 225-280, exact peak at frame 250!)
#    At frame 250: t = 249/24 = 10.375 s -> Y_truck = 25.9375 m -> Y_rear = 24.3875 m
BUMP_HERO_Y = 24.39
BUMP_HERO_HALF_W = 1.50
BUMP_HERO_H = 0.095          # 95 mm rounded bump -> ~80 mm net suspension compression!
BUMP_HERO_X_MIN = 0.50       # Starts strictly outside inspection channel (0.46)
BUMP_HERO_X_FLAT_MIN = 0.60
BUMP_HERO_X_FLAT_MAX = 1.25
BUMP_HERO_X_MAX = 1.45


def smoothstep(edge0, edge1, x):
    if edge1 == edge0:
        return 1.0 if x >= edge1 else 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * (3.0 - 2.0 * t)


def smootherstep(edge0, edge1, x):
    if edge1 == edge0:
        return 1.0 if x >= edge1 else 0.0
    t = max(0.0, min(1.0, (x - edge0) / (edge1 - edge0)))
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def raised_cosine(val, center, half_width):
    d = abs(val - center)
    if d >= half_width:
        return 0.0
    return 0.5 * (1.0 + math.cos(math.pi * d / half_width))


def truck_y_at_frame(frame):
    """Vehicle root forward position Y(t) at a given frame (1-indexed)."""
    t = (frame - 1.0) / float(FPS)
    return SPEED_MPS * t


def road_height(x, y):
    """Exact deterministic height Z(x, y) of the industrial test road surface."""
    z = 0.0
    ax = abs(x)

    # 1. Recessed center undercarriage inspection channel (completely inside tire tracks)
    if ax < CHANNEL_HALF_OUTER and CHANNEL_Y_START < y < CHANNEL_Y_END + 2.0:
        y_ramp_in = smoothstep(CHANNEL_Y_START, CHANNEL_Y_START + 2.0, y)
        y_ramp_out = 1.0 - smoothstep(CHANNEL_Y_END, CHANNEL_Y_END + 2.0, y)
        x_profile = 1.0 - smoothstep(CHANNEL_HALF_FLAT, CHANNEL_HALF_OUTER, ax)
        z -= CHANNEL_DEPTH * y_ramp_in * y_ramp_out * x_profile

    # 2. Bump 1: full-width gentle speed undulation (only outside inspection channel)
    b1 = raised_cosine(y, BUMP1_Y, BUMP1_HALF_W)
    if b1 > 0.0:
        # Fade gently across channel if channel is active, full height on tire tracks
        ch_mask = smoothstep(CHANNEL_HALF_OUTER, CHANNEL_HALF_OUTER + 0.12, ax)
        outer_mask = 1.0 - smoothstep(2.0, 2.4, ax)
        z += BUMP1_H * b1 * ch_mask * outer_mask

    # 3. Bump 2: gentle asymmetric undulation
    b2 = raised_cosine(y, BUMP2_Y, BUMP2_HALF_W)
    if b2 > 0.0:
        ch_mask = smoothstep(CHANNEL_HALF_OUTER, CHANNEL_HALF_OUTER + 0.12, ax)
        outer_mask = 1.0 - smoothstep(2.0, 2.4, ax)
        h_side = BUMP2_H_R if x >= 0.0 else BUMP2_H_L
        z += h_side * b2 * ch_mask * outer_mask

    # 4. HERO Rear-Right Bump (right tire track only, X in [0.50, 1.45])
    if x > BUMP_HERO_X_MIN and x < BUMP_HERO_X_MAX:
        bh = raised_cosine(y, BUMP_HERO_Y, BUMP_HERO_HALF_W)
        if bh > 0.0:
            x_in = smoothstep(BUMP_HERO_X_MIN, BUMP_HERO_X_FLAT_MIN, x)
            x_out = 1.0 - smoothstep(BUMP_HERO_X_FLAT_MAX, BUMP_HERO_X_MAX, x)
            z += BUMP_HERO_H * bh * x_in * x_out

    return z


def wheel_ground_heights(frame):
    """Return dict of exact road surface heights under all 4 wheel contact patches."""
    ty = truck_y_at_frame(frame)
    return {
        "FL": road_height(-HALF_TRACK, ty + Y_FRONT),
        "FR": road_height(+HALF_TRACK, ty + Y_FRONT),
        "RL": road_height(-HALF_TRACK, ty + Y_REAR),
        "RR": road_height(+HALF_TRACK, ty + Y_REAR),
    }


def simulate_chassis_motion(frame_start=FRAME_START, frame_end=FRAME_END):
    """
    Simulate realistic soft, damped sprung-body heave, pitch, and roll over the test road
    using a sub-stepped 3-DOF spring-damper ODE (softer & slower than wheel motion).

    Returns dict[frame] -> {
        'truck_y': float,
        'wheels': {'FL', 'FR', 'RL', 'RR'},  # ground Z under each wheel
        'heave': float,                      # sprung body Z offset (m)
        'pitch': float,                      # sprung body rotation_x (rad, +pitch = nose UP)
        'roll': float,                       # sprung body rotation_y (rad, -roll = right UP)
        'rear_axle_z': float,                # solid rear axle center Z
        'rear_axle_roll': float,             # solid rear axle rotation_y
        'susp_rel': {'FL', 'FR', 'RL', 'RR'} # wheel compression relative to body corner (+ = jounce)
    }
    """
    substeps = 8
    dt = (1.0 / float(FPS)) / float(substeps)

    # Soft, well-damped expedition suspension frequencies & damping ratios
    wn_heave = 2.0 * math.pi * 1.25   # 1.25 Hz heave natural freq
    zeta_heave = 0.45
    wn_pitch = 2.0 * math.pi * 1.40   # 1.40 Hz pitch natural freq
    zeta_pitch = 0.48
    wn_roll = 2.0 * math.pi * 1.35    # 1.35 Hz roll natural freq
    zeta_roll = 0.45

    heave = 0.0
    v_heave = 0.0
    pitch = 0.0
    v_pitch = 0.0
    roll = 0.0
    v_roll = 0.0

    # Coupling gain (keeps body motion noticeably softer than single-wheel inputs)
    # In real cars, a single wheel rising lifts CG by ~0.25 of wheel travel in steady state;
    # the ODE naturally divides by 4 corners and lags dynamically!
    results = {}

    for f in range(frame_start, frame_end + 1):
        # Record state at exact frame f before stepping to f+1
        w = wheel_ground_heights(f)
        ty = truck_y_at_frame(f)

        # Solid rear axle pose
        rear_axle_z = R_TIRE + 0.5 * (w["RL"] + w["RR"])
        # +X is right, +Y is forward: rotating around +Y by phi moves (+x, 0) to z = -x*sin(phi)
        # So right side higher (w["RR"] > w["RL"]) requires negative rotation_y.
        rear_axle_roll = -math.atan2(w["RR"] - w["RL"], 2.0 * HALF_TRACK)

        # Body vertical displacement at each wheel corner:
        # Around +X (pitch): z' = y * sin(pitch) -> nose (+Y) goes UP for +pitch!
        # Around +Y (roll):  z' = -x * sin(roll) -> right (+X) goes UP for -roll!
        def body_corner_z(wx, wy):
            return heave + wy * math.sin(pitch) - wx * math.sin(roll)

        susp_rel = {
            "FL": w["FL"] - body_corner_z(-HALF_TRACK, Y_FRONT),
            "FR": w["FR"] - body_corner_z(+HALF_TRACK, Y_FRONT),
            "RL": w["RL"] - body_corner_z(-HALF_TRACK, Y_REAR),
            "RR": w["RR"] - body_corner_z(+HALF_TRACK, Y_REAR),
        }

        # Exact axle-perch travel at X = +/-LEAF_X (where the multi-leaf springs bolt to the solid axle!)
        # Axle height at lateral X is (rear_axle_z - R_TIRE) - X * sin(rear_axle_roll)
        leaf_rel = {
            "RL": ((rear_axle_z - R_TIRE) - (-LEAF_X) * math.sin(rear_axle_roll)) - body_corner_z(-LEAF_X, Y_REAR),
            "RR": ((rear_axle_z - R_TIRE) - (+LEAF_X) * math.sin(rear_axle_roll)) - body_corner_z(+LEAF_X, Y_REAR),
        }

        results[f] = {
            "truck_y": ty,
            "wheels": w,
            "heave": heave,
            "pitch": pitch,
            "roll": roll,
            "rear_axle_z": rear_axle_z,
            "rear_axle_roll": rear_axle_roll,
            "susp_rel": susp_rel,
            "leaf_rel": leaf_rel,
        }

        # Advance ODE across substeps to frame f + 1
        for s in range(substeps):
            f_sub = f + (s + 0.5) / float(substeps)
            ws = wheel_ground_heights(f_sub)

            # Target equilibrium heave, pitch, roll from 4 wheel heights
            z_avg = 0.25 * (ws["FL"] + ws["FR"] + ws["RL"] + ws["RR"])
            z_front = 0.5 * (ws["FL"] + ws["FR"])
            z_rear = 0.5 * (ws["RL"] + ws["RR"])
            z_left = 0.5 * (ws["FL"] + ws["RL"])
            z_right = 0.5 * (ws["FR"] + ws["RR"])

            # Soft coupling (keeps sprung body noticeably softer and slower than single-wheel bumps)
            target_heave = 0.45 * z_avg
            target_pitch = 0.35 * math.atan2(z_front - z_rear, WHEELBASE)
            target_roll = -0.30 * math.atan2(z_right - z_left, 2.0 * HALF_TRACK)

            # Spring-damper acceleration
            a_heave = (wn_heave ** 2) * (target_heave - heave) - 2.0 * zeta_heave * wn_heave * v_heave
            a_pitch = (wn_pitch ** 2) * (target_pitch - pitch) - 2.0 * zeta_pitch * wn_pitch * v_pitch
            a_roll = (wn_roll ** 2) * (target_roll - roll) - 2.0 * zeta_roll * wn_roll * v_roll

            v_heave += a_heave * dt
            heave += v_heave * dt
            v_pitch += a_pitch * dt
            pitch += v_pitch * dt
            v_roll += a_roll * dt
            roll += v_roll * dt

    return results


def leaf_spring_rear_eye_shift(dz):
    """
    Compute longitudinal shift (dy) of the rear leaf eye for vertical center deflection dz.
    At rest (dz=0), arch sag is h0 = 0.067 m over span L0 = 1.20 m.
    Conserving parabolic arc length L_arc ≈ L0 + (8/3) * h^2 / L0:
    When wheel compresses (dz > 0), sag h = h0 - dz decreases, so chord lengthens (dy < 0, rearward).
    """
    span0 = abs(LEAF_Y_FRONT - LEAF_Y_REAR)  # 1.20 m
    h0 = LEAF_Z_FRONT - LEAF_Z_MID_REST      # ~0.067 m
    h = h0 - dz
    # Delta span = (8/3) * (h0^2 - h^2) / span0
    d_span = (8.0 / 3.0) * (h0 * h0 - h * h) / span0
    return -d_span  # negative Y = rearward


def leaf_spring_shackle_angle(dz):
    """Return shackle swing angle (radians around +X) matching rear eye shift."""
    dy = leaf_spring_rear_eye_shift(dz)
    # Shackle hangs down from upper pivot; swinging bottom toward -Y (dy < 0)
    # Around +X: point (0, 0, -L) rotated by rx -> y' = +L * sin(rx)
    # So dy < 0 requires rx < 0: rx = asin(clamp(dy / L))
    ratio = max(-0.85, min(0.85, dy / LEAF_SHACKLE_LEN))
    return math.asin(ratio)


def frame_rail_z_bottom(y):
    """
    Smooth bottom Z coordinate of the twin boxed steel frame rails along vehicle Y.
    - Mid-section (cab/chassis): Z = 0.440 m (generous ground clearance)
    - Front section (over IFS): rises slightly to Z = 0.470 m
    - Rear section (kick-up arch over solid rear axle at Y=-1.55): rises smoothly to Z = 0.615 m
    """
    z = 0.440
    # Front rise over IFS
    front_rise = smoothstep(0.95, 1.45, y)
    z += 0.035 * front_rise
    # Rear kick-up arch over rear axle (Y = -1.55)
    rear_rise = 1.0 - smoothstep(-1.28, -0.88, y)      # 1 for y <= -1.28, 0 for y >= -0.88
    rear_drop = 1.0 - smoothstep(-2.15, -1.82, y)      # 1 for y <= -2.15, 0 for y >= -1.82
    z += 0.175 * rear_rise - 0.110 * rear_drop
    return z


def frame_rail_x(y):
    """Lateral centerline X (positive side) of frame rail along vehicle Y."""
    # Narrow slightly forward of Y=+0.90 to give wide front wheel steering clearance
    t = smoothstep(0.75, 1.30, y)
    return FRAME_X_MID * (1.0 - t) + FRAME_X_FRONT * t
