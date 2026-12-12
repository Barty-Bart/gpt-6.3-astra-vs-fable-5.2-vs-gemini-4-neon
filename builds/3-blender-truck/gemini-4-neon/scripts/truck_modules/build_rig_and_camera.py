"""Build RIG controls, live Blender Drivers/Constraints, 14-second vehicle & suspension animation,
MAIN_CAMERA smooth 5-segment choreography, 5 named inspection cameras, and Eevee render setup."""

import math
import bpy
from mathutils import Euler, Vector

from . import config as C
from .geometry_utils import link_to_collection


def _set_action_bezier_auto(obj):
    """Set smooth Bezier AUTO_CLAMPED handles on all fcurves of an object in Blender 5.2."""
    if not obj.animation_data or not obj.animation_data.action:
        return
    act = obj.animation_data.action
    slot = obj.animation_data.action_slot
    if not act.layers or not act.layers[0].strips:
        return
    cb = act.layers[0].strips[0].channelbag(slot)
    if cb is None:
        return
    for fc in cb.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"


def _set_action_linear(obj):
    """Set LINEAR interpolation on an object's action fcurves (for exact constant-speed travel)."""
    if not obj.animation_data or not obj.animation_data.action:
        return
    act = obj.animation_data.action
    slot = obj.animation_data.action_slot
    if not act.layers or not act.layers[0].strips:
        return
    cb = act.layers[0].strips[0].channelbag(slot)
    if cb is None:
        return
    for fc in cb.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"


def create_rig_controls(col_rig):
    """Create clearly named rig controls in RIG collection BEFORE parenting vehicle meshes."""
    rig = {}

    def make_ctrl(name, disp_type, disp_size, parent=None, location=(0, 0, 0)):
        obj = bpy.data.objects.new(name, None)
        obj.empty_display_type = disp_type
        obj.empty_display_size = disp_size
        link_to_collection(obj, col_rig)
        if parent is not None:
            obj.parent = parent
        obj.location = location
        return obj

    # 1. Master vehicle forward travel control
    root = make_ctrl("CTRL_VEHICLE_ROOT", "ARROWS", 0.65)
    root["speed_mps"] = C.SPEED_MPS
    root["wheel_radius_m"] = C.R_TIRE
    root["wheelbase_m"] = C.WHEELBASE
    rig["ROOT"] = root

    # 2. Sprung body & chassis heave/pitch/roll control
    body = make_ctrl("CTRL_CHASSIS_BODY", "CUBE", 0.35, parent=root, location=(0, 0, 0))
    rig["BODY"] = body

    # 3. Front steering control (rotation_z steers both front knuckles)
    steer = make_ctrl("CTRL_STEERING", "CIRCLE", 0.30, parent=root, location=(0, C.Y_FRONT, 0.85))
    rig["STEERING"] = steer

    # 4. Individual wheel suspension travel controls (location.z = road_height + R_TIRE)
    wheel_ctrls = {}
    wheel_spins = {}
    corners = [
        ("FL", -C.HALF_TRACK, C.Y_FRONT),
        ("FR", +C.HALF_TRACK, C.Y_FRONT),
        ("RL", -C.HALF_TRACK, C.Y_REAR),
        ("RR", +C.HALF_TRACK, C.Y_REAR),
    ]
    for tag, wx, wy in corners:
        wc = make_ctrl(f"CTRL_WHEEL_{tag}", "PLAIN_AXES", 0.22, parent=root, location=(wx, wy, C.R_TIRE))
        # Custom properties storing net relative wheel suspension travel & exact axle-perch leaf travel
        wc["susp_travel_m"] = 0.0
        wc["leaf_travel_m"] = 0.0
        wheel_ctrls[tag] = wc

    # 5. Solid Rear Axle control (heaves & rolls rigidly from CTRL_WHEEL_RL & CTRL_WHEEL_RR!)
    rear_axle = make_ctrl("CTRL_REAR_AXLE", "SINGLE_ARROW", 0.35, parent=root, location=(0, C.Y_REAR, C.R_TIRE))
    rig["REAR_AXLE"] = rear_axle

    # 6. Wheel Spin controls (live Blender Driver: rotation_euler.x = -CTRL_VEHICLE_ROOT.location.y / R_TIRE!)
    for tag, wx, wy in corners:
        parent_for_spin = rear_axle if tag.startswith("R") else wheel_ctrls[tag]
        loc_for_spin = (wx, 0.0, 0.0) if tag.startswith("R") else (0.0, 0.0, 0.0)
        ws = make_ctrl(f"CTRL_WHEEL_SPIN_{tag}", "CIRCLE", 0.25, parent=parent_for_spin, location=loc_for_spin)
        # Live simple-expression driver for exact wheel rotation without slipping!
        drv = ws.driver_add("rotation_euler", 0).driver
        drv.type = "SCRIPTED"
        var = drv.variables.new()
        var.name = "dist"
        var.type = "SINGLE_PROP"
        var.targets[0].id = root
        var.targets[0].data_path = "location.y"
        drv.expression = f"-dist / {C.R_TIRE:.6f}"
        wheel_spins[tag] = ws

    rig["WHEELS"] = wheel_ctrls
    rig["WHEEL_SPINS"] = wheel_spins
    return rig


def wire_drivetrain_and_suspension_rig(rig, drive_objs, front_objs, rear_objs):
    """Connect live constraints & simple-expression drivers for rear driveshaft,
    flexing leaf springs, pivoting shackles, and front helical coil springs."""
    rear_axle = rig["REAR_AXLE"]
    wheel_ctrls = rig["WHEELS"]

    # ------------------------------------------------------------------
    # 1. REAR DRIVESHAFT ARTICULATION (Zero-Cycle Pivot Empty Pattern!)
    #    Two target empties prevent SlipYoke <-> Tube dependency cycles!
    # ------------------------------------------------------------------
    rds_slip = drive_objs["REAR_DRIVESHAFT_SLIP"]
    rds_tube = drive_objs["REAR_DRIVESHAFT_TUBE"]
    col_drive = bpy.data.collections["DRIVETRAIN"]

    tcase_piv = bpy.data.objects.new("DRIVETRAIN_TcaseYokePivot", None)
    tcase_piv.empty_display_size = 0.03
    link_to_collection(tcase_piv, col_drive)
    tcase_piv.parent = rig["BODY"]
    tcase_piv.location = C.TCASE_REAR_YOKE

    pinion_piv = bpy.data.objects.new("DRIVETRAIN_RearPinionPivot", None)
    pinion_piv.empty_display_size = 0.03
    link_to_collection(pinion_piv, col_drive)
    pinion_piv.parent = rear_axle
    pinion_piv.location = (
        C.REAR_DIFF_PINION[0],
        C.REAR_DIFF_PINION[1] - C.Y_REAR,
        C.REAR_DIFF_PINION[2] - C.R_TIRE,
    )

    # Parent each driveshaft half to its respective stationary pivot empty
    rds_slip.parent = tcase_piv
    rds_slip.location = (0, 0, 0)
    rds_tube.parent = pinion_piv
    rds_tube.location = (0, 0, 0)

    # Slip yoke tracks rear pinion pivot (-Y), main tube tracks transfer-case pivot (+Y) -> 0 cycles!
    c_slip = rds_slip.constraints.new("DAMPED_TRACK")
    c_slip.target = pinion_piv
    c_slip.track_axis = "TRACK_NEGATIVE_Y"

    c_tube = rds_tube.constraints.new("DAMPED_TRACK")
    c_tube.target = tcase_piv
    c_tube.track_axis = "TRACK_Y"

    # ------------------------------------------------------------------
    # 2. LIVE DRIVERS FOR REAR LEAF SPRING FLEX & PIVOTING REAR SHACKLES
    #    Simple arithmetic expressions -> guaranteed safe & live in headless Blender!
    # ------------------------------------------------------------------
    for tag in ("L", "R"):
        wc = wheel_ctrls[f"R{tag}"]
        leaf_obj = rear_objs[f"REAR_LEAF_{tag}"]
        shk_obj = rear_objs[f"REAR_SHACKLE_{tag}"]

        # Shape key Flex_Compress: activates for dz > 0 driven by exact axle-perch travel at X = +/-LEAF_X!
        sk_comp = leaf_obj.data.shape_keys.key_blocks["Flex_Compress"]
        d_c = sk_comp.driver_add("value").driver
        d_c.type = "SCRIPTED"
        v_c = d_c.variables.new()
        v_c.name = "dz"
        v_c.type = "SINGLE_PROP"
        v_c.targets[0].id = wc
        v_c.targets[0].data_path = '["leaf_travel_m"]'
        d_c.expression = f"max(0.0, min(1.0, dz / {C.LEAF_FLEX_RANGE:.6f}))"

        # Shape key Flex_Droop: activates for dz < 0 (rebound droop -> deepens leaf arch!)
        sk_drp = leaf_obj.data.shape_keys.key_blocks["Flex_Droop"]
        d_d = sk_drp.driver_add("value").driver
        d_d.type = "SCRIPTED"
        v_d = d_d.variables.new()
        v_d.name = "dz"
        v_d.type = "SINGLE_PROP"
        v_d.targets[0].id = wc
        v_d.targets[0].data_path = '["leaf_travel_m"]'
        d_d.expression = f"max(0.0, min(1.0, -dz / {C.LEAF_FLEX_RANGE:.6f}))"

        # Rear shackle swing rotation_euler.x matching exact arc-length conservation of main leaf!
        h0 = C.LEAF_Z_FRONT - C.LEAF_Z_MID_REST  # 0.067 m
        span0 = abs(C.LEAF_Y_FRONT - C.LEAF_Y_REAR)  # 1.20 m
        k_shk = -(8.0 / 3.0) / (span0 * C.LEAF_SHACKLE_LEN)
        d_s = shk_obj.driver_add("rotation_euler", 0).driver
        d_s.type = "SCRIPTED"
        v_s = d_s.variables.new()
        v_s.name = "dz"
        v_s.type = "SINGLE_PROP"
        v_s.targets[0].id = wc
        v_s.targets[0].data_path = '["leaf_travel_m"]'
        d_s.expression = f"{k_shk:.6f} * ({h0*h0:.6f} - ({h0:.6f} - dz) * ({h0:.6f} - dz))"

    # ------------------------------------------------------------------
    # 3. LIVE DRIVERS FOR FRONT HELICAL COIL SPRING COMPRESSION
    # ------------------------------------------------------------------
    for tag in ("L", "R"):
        wc = wheel_ctrls[f"F{tag}"]
        cs_obj = front_objs[f"FRONT_COIL_SPRING_{tag}"]

        sk_c = cs_obj.data.shape_keys.key_blocks["Compress"]
        dc = sk_c.driver_add("value").driver
        dc.type = "SCRIPTED"
        vc = dc.variables.new()
        vc.name = "dz"
        vc.type = "SINGLE_PROP"
        vc.targets[0].id = wc
        vc.targets[0].data_path = '["susp_travel_m"]'
        dc.expression = "max(0.0, min(1.0, dz / 0.080))"

        sk_d = cs_obj.data.shape_keys.key_blocks["Droop"]
        dd = sk_d.driver_add("value").driver
        dd.type = "SCRIPTED"
        vd = dd.variables.new()
        vd.name = "dz"
        vd.type = "SINGLE_PROP"
        vd.targets[0].id = wc
        vd.targets[0].data_path = '["susp_travel_m"]'
        dd.expression = "max(0.0, min(1.0, -dz / 0.075))"


def animate_vehicle_and_suspension(rig):
    """Animate vehicle forward motion (2.5 m/s), 4-wheel exact road contact,
    solid rear axle articulation, and soft damped sprung-body heave/pitch/roll across frames 1..336."""
    sim = C.simulate_chassis_motion(C.FRAME_START, C.FRAME_END)

    root = rig["ROOT"]
    body = rig["BODY"]
    rear_axle = rig["REAR_AXLE"]
    wheels = rig["WHEELS"]
    steer = rig["STEERING"]

    # Constant smooth forward motion: 2 linear keyframes on CTRL_VEHICLE_ROOT.location.y -> exact 2.5 m/s!
    root.location = (0.0, C.truck_y_at_frame(C.FRAME_START), 0.0)
    root.keyframe_insert("location", frame=C.FRAME_START)
    root.location = (0.0, C.truck_y_at_frame(C.FRAME_END), 0.0)
    root.keyframe_insert("location", frame=C.FRAME_END)
    _set_action_linear(root)

    # Straight tracking on industrial test road (ready for animator steering overrides)
    steer.rotation_euler = (0.0, 0.0, 0.0)
    steer.keyframe_insert("rotation_euler", frame=C.FRAME_START)
    steer.keyframe_insert("rotation_euler", frame=C.FRAME_END)

    # Per-frame exact physical simulation keyframes for wheels, solid rear axle & damped body!
    for f in range(C.FRAME_START, C.FRAME_END + 1):
        st = sim[f]
        w = st["wheels"]
        srel = st["susp_rel"]

        # Sprung body heave, pitch, roll (soft & slow compared to wheel hubs!)
        body.location = (0.0, 0.0, st["heave"])
        body.rotation_euler = (st["pitch"], st["roll"], 0.0)
        body.keyframe_insert("location", frame=f)
        body.keyframe_insert("rotation_euler", frame=f)

        # Solid rear axle center height & solid-axle roll angle
        rear_axle.location = (0.0, C.Y_REAR, st["rear_axle_z"])
        rear_axle.rotation_euler = (0.0, st["rear_axle_roll"], 0.0)
        rear_axle.keyframe_insert("location", frame=f)
        rear_axle.keyframe_insert("rotation_euler", frame=f)

        # Individual wheel hub heights (exact road_height + R_TIRE!) & relative travel custom properties
        lrel = st["leaf_rel"]
        for tag, wx, wy in (
            ("FL", -C.HALF_TRACK, C.Y_FRONT),
            ("FR", +C.HALF_TRACK, C.Y_FRONT),
            ("RL", -C.HALF_TRACK, C.Y_REAR),
            ("RR", +C.HALF_TRACK, C.Y_REAR),
        ):
            wc = wheels[tag]
            wc.location = (wx, wy, w[tag] + C.R_TIRE)
            wc["susp_travel_m"] = float(srel[tag])
            wc["leaf_travel_m"] = float(lrel[tag]) if tag in lrel else float(srel[tag])
            wc.keyframe_insert("location", index=2, frame=f)
            wc.keyframe_insert('["susp_travel_m"]', frame=f)
            wc.keyframe_insert('["leaf_travel_m"]', frame=f)

    return sim


# ==============================================================================
# CONTINUOUS 14-SECOND CAMERA CHOREOGRAPHY (Frames 1..336)
# ==============================================================================
def _catmull_rom(p0, p1, p2, p3, t):
    """Centripetal-style smooth cubic spline evaluation for silky camera curves."""
    t2 = t * t
    t3 = t2 * t
    return 0.5 * (
        (2.0 * p1)
        + (-p0 + p2) * t
        + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
        + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
    )


def _eval_waypoint_curve(waypoints, frame):
    """
    Evaluate smooth C1/C2 piecewise Hermite/Catmull-Rom curve defined by
    list of (frame_num, Vector_pos, Vector_target, focal_mm).
    Uses monotone-safe local tangents so camera NEVER overshoots into road or chassis!
    """
    if frame <= waypoints[0][0]:
        _, p, t, fl = waypoints[0]
        return p.copy(), t.copy(), fl
    if frame >= waypoints[-1][0]:
        _, p, t, fl = waypoints[-1]
        return p.copy(), t.copy(), fl

    # Find enclosing segment [i, i+1]
    idx = 0
    for i in range(len(waypoints) - 1):
        if waypoints[i][0] <= frame <= waypoints[i + 1][0]:
            idx = i
            break

    f0, p0, t0, fl0 = waypoints[idx]
    f1, p1, t1, fl1 = waypoints[idx + 1]
    dt_seg = max(1e-6, float(f1 - f0))
    u = (frame - f0) / dt_seg

    # Compute Fritsch-Carlson / safe clamped Hermite tangents per component so Z never overshoots!
    def safe_hermite_vec(idx_i, get_val):
        vals = [get_val(w) for w in waypoints]
        frames = [float(w[0]) for w in waypoints]
        n = len(waypoints)

        def tangent_at(k):
            if k == 0 or k == n - 1:
                return Vector((0.0, 0.0, 0.0)) if isinstance(vals[0], Vector) else 0.0
            d_prev = (vals[k] - vals[k - 1]) / (frames[k] - frames[k - 1])
            d_next = (vals[k + 1] - vals[k]) / (frames[k + 1] - frames[k])
            if isinstance(vals[0], Vector):
                res = Vector((0.0, 0.0, 0.0))
                for c in range(3):
                    a, b = d_prev[c], d_next[c]
                    if a * b <= 0.0:
                        res[c] = 0.0
                    else:
                        # Harmonic mean tangent (monotone Hermite — guarantees ZERO overshoot!)
                        res[c] = 2.0 * a * b / (a + b)
                return res
            else:
                if d_prev * d_next <= 0.0:
                    return 0.0
                return 2.0 * d_prev * d_next / (d_prev + d_next)

        m0 = tangent_at(idx_i) * dt_seg
        m1 = tangent_at(idx_i + 1) * dt_seg
        u2 = u * u
        u3 = u2 * u
        h00 = 2.0 * u3 - 3.0 * u2 + 1.0
        h10 = u3 - 2.0 * u2 + u
        h01 = -2.0 * u3 + 3.0 * u2
        h11 = u3 - u2
        return vals[idx_i] * h00 + m0 * h10 + vals[idx_i + 1] * h01 + m1 * h11

    pos = safe_hermite_vec(idx, lambda w: w[1])
    tgt = safe_hermite_vec(idx, lambda w: w[2])
    fl = safe_hermite_vec(idx, lambda w: w[3])
    return pos, tgt, fl


def get_main_camera_waypoints():
    """
    Truck-relative waypoints: (frame, pos_rel_to_truck, target_rel_to_truck, focal_mm).
    Monotone Hermite interpolation guarantees silky smooth cinema curves with ZERO Z-overshoot
    into the road or chassis!

    Segments (14 seconds, 24 fps, frames 1..336):
      1) 0.0-3.5s (1-84):    Extended Side-Profile Tracking Shot
      2) 3.5-5.0s (85-120):  Front Three-Quarter Arc & Underbody Entry
      3) 5.0-9.0s (121-216): Slow Undercarriage Inspection Glide (4 full seconds!)
      4) 9.0-12.0s (217-288):Inside-Out Pan Onto Rear-Right Suspension (bump peak f250!)
      5) 12.0-14.0s (289-336):Clean Pull-Out to Rear Three-Quarter (truck continues into frame)
    """
    return [
        # --- SEGMENT 1: Extended Side-Profile Tracking Shot (Frames 1-84) ---
        (1,   Vector((6.85, -0.35, 1.04)), Vector((0.00, -0.10, 0.90)), 42.0),
        (48,  Vector((6.75,  0.00, 1.06)), Vector((0.00,  0.05, 0.91)), 42.0),
        (84,  Vector((6.45,  0.55, 1.09)), Vector((0.00,  0.20, 0.92)), 40.0),

        # --- SEGMENT 2: Front 3/4 Arc & Clean Underbody Entry (Frames 85-120) ---
        (96,  Vector((3.85,  4.45, 1.24)), Vector((0.00,  0.45, 0.86)), 38.0),
        (106, Vector((1.60,  4.25, 0.56)), Vector((0.00,  1.65, 0.50)), 28.0),
        (114, Vector((0.22,  3.35, 0.14)), Vector((0.00,  1.65, 0.43)), 23.0),
        (120, Vector((0.00,  2.65, 0.06)), Vector((0.00,  1.65, 0.42)), 21.0),

        # --- SEGMENT 3: Slow Undercarriage Inspection Glide (Frames 121-216, 4.0s!) ---
        # Front IFS double wishbones, coil-overs, steering rack & front diff cleanly inside frame (f130!)
        (134, Vector((0.00,  2.35, 0.06)), Vector((0.00,  1.50, 0.43)), 21.0),
        # Engine rear-sump oil pan, bellhousing, transmission & transfer case centered cleanly (f150-158!)
        (158, Vector((0.00,  1.58, 0.07)), Vector((0.00,  0.55, 0.46)), 21.0),
        # Twin boxed frame rails, driveshaft, fuel tank (L) & exhaust/cat/muffler/heat shields (R) (f185-195!)
        (188, Vector((0.00,  0.32, 0.08)), Vector((0.00, -0.68, 0.46)), 21.0),
        (204, Vector((-0.03, -0.35, 0.11)), Vector((0.12, -1.25, 0.46)), 21.5),
        # Smooth rise into open rear underbody chassis bay ahead of driveshaft/diff/rear-right suspension
        (216, Vector((-0.05, -0.74, 0.22)), Vector((0.34, -1.52, 0.47)), 22.0),

        # --- SEGMENT 4: Inside-Out Pan Onto Rear-Right Suspension (Frames 217-288, 3.0s!) ---
        # Positioned inside chassis bay (-0.06, -0.78, 0.24) looking OUTWARD (+X) at rear-right
        # suspension so ALL 6 hero elements (leaf spring, full shock, brake disc/caliper, wheel hub,
        # solid axle tube, AND rear driveshaft pinion U-joint!) sit cleanly inside the 16:9 frame!
        (225, Vector((-0.06, -0.78, 0.24)), Vector((0.36, -1.54, 0.48)), 22.0),
        (250, Vector((-0.05, -0.82, 0.25)), Vector((0.38, -1.54, 0.50)), 22.0),  # HERO BUMP PEAK!
        (275, Vector((-0.04, -0.86, 0.24)), Vector((0.36, -1.54, 0.48)), 22.0),
        (282, Vector(( 0.08, -1.04, 0.20)), Vector((0.35, -1.58, 0.45)), 23.0),
        # Drop smoothly into the 505 mm tall under-axle exit corridor (X=+0.24, Z=0.09)
        (288, Vector(( 0.22, -1.24, 0.10)), Vector((0.30, -1.65, 0.42)), 25.0),

        # --- SEGMENT 5: Clean Pull-Out to Rear Three-Quarter (Frames 289-336, 2.0s!) ---
        # Glide cleanly under rear axle tube (X=+0.25, Z=0.09 -> 240 mm above channel, 270 mm below axle!)
        (296, Vector(( 0.25, -1.85, 0.09)), Vector((0.15, -1.70, 0.45)), 27.0),
        (304, Vector(( 0.42, -2.90, 0.18)), Vector((0.05, -1.40, 0.65)), 30.0),
        # Sweep smoothly out & up into wide Rear 3/4 Hero View as truck continues down test road!
        (315, Vector(( 2.20, -4.65, 0.92)), Vector((0.00, -0.55, 0.88)), 35.0),
        (336, Vector(( 4.25, -7.90, 1.52)), Vector((0.00,  0.15, 0.92)), 40.0),
    ]


def build_cameras_and_render_setup(col_cameras, rig):
    """Build MAIN_CAMERA (14-second continuous shot) + 5 named inspection cameras
    and configure Blender 5.2 Eevee 1920x1080 24fps settings."""
    scene = bpy.context.scene
    root = rig["ROOT"]

    # ------------------------------------------------------------------
    # 1. MAIN_CAMERA + CAM_LOOK_TARGET (Animated across frames 1..336)
    # ------------------------------------------------------------------
    cam_target = bpy.data.objects.new("CAM_LOOK_TARGET", None)
    cam_target.empty_display_type = "SPHERE"
    cam_target.empty_display_size = 0.08
    link_to_collection(cam_target, col_cameras)

    cam_data = bpy.data.cameras.new("MAIN_CAMERA_Data")
    cam_data.lens = 42.0
    cam_data.clip_start = 0.04   # Crisp close-up underbody clearance without near-plane clipping
    cam_data.clip_end = 300.0
    cam_data.sensor_width = 36.0
    # Subtle depth of field focused live on CAM_LOOK_TARGET so mechanical parts stay razor-sharp!
    cam_data.dof.use_dof = True
    cam_data.dof.focus_object = cam_target
    cam_data.dof.aperture_fstop = 8.0

    main_cam = bpy.data.objects.new("MAIN_CAMERA", cam_data)
    link_to_collection(main_cam, col_cameras)

    # Track-to constraint ensures silky level horizon and zero gimbal lock
    trk = main_cam.constraints.new("TRACK_TO")
    trk.target = cam_target
    trk.track_axis = "TRACK_NEGATIVE_Z"
    trk.up_axis = "UP_Y"

    # Keyframe MAIN_CAMERA & CAM_LOOK_TARGET in world space for every frame (1..336)
    waypoints = get_main_camera_waypoints()
    for f in range(C.FRAME_START, C.FRAME_END + 1):
        ty = C.truck_y_at_frame(f)
        p_rel, t_rel, fl = _eval_waypoint_curve(waypoints, f)

        main_cam.location = (p_rel.x, ty + p_rel.y, p_rel.z)
        main_cam.keyframe_insert("location", frame=f)

        cam_target.location = (t_rel.x, ty + t_rel.y, t_rel.z)
        cam_target.keyframe_insert("location", frame=f)

        cam_data.lens = fl
        cam_data.keyframe_insert("lens", frame=f)

    scene.camera = main_cam

    # ------------------------------------------------------------------
    # 2. FIVE NAMED INSPECTION CAMERAS (Parented to CTRL_VEHICLE_ROOT for instant inspection on any frame!)
    # ------------------------------------------------------------------
    insp_specs = [
        ("CAM_SIDE_PROFILE",     ( 6.85,  0.00, 1.06), (0.00,  0.00, 0.90), 42.0),
        ("CAM_FRONT_3Q",         ( 3.95,  4.50, 1.32), (0.00,  0.25, 0.88), 38.0),
        ("CAM_UNDERSIDE",        ( 0.00,  2.30, 0.06), (0.00, -0.35, 0.45), 21.0),
        ("CAM_REAR_SUSP_INSIDE", (-0.05, -0.82, 0.25), (0.38, -1.54, 0.49), 22.0),
        ("CAM_REAR_3Q",          ( 3.95, -4.90, 1.35), (0.00, -0.35, 0.90), 38.0),
    ]
    insp_cams = {}
    for cname, loc, look_at, lens_mm in insp_specs:
        cd = bpy.data.cameras.new(cname + "_Data")
        cd.lens = lens_mm
        cd.clip_start = 0.04
        cd.clip_end = 300.0
        cd.sensor_width = 36.0
        co = bpy.data.objects.new(cname, cd)
        link_to_collection(co, col_cameras)
        co.parent = root
        co.location = loc
        direction = (Vector(look_at) - Vector(loc)).normalized()
        co.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        insp_cams[cname] = co

    # ------------------------------------------------------------------
    # 3. RENDER, TIMELINE & EEVEE 5.2 CONFIGURATION (DO NOT CALL RENDER!)
    # ------------------------------------------------------------------
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100
    scene.render.fps = C.FPS
    scene.render.fps_base = 1.0
    scene.frame_start = C.FRAME_START
    scene.frame_end = C.FRAME_END
    scene.frame_set(C.FRAME_START)

    # Subtle motion blur so mechanical components stay razor-sharp
    scene.render.use_motion_blur = True
    scene.render.motion_blur_shutter = 0.25

    # Eevee 5.2 quality & crisp shadows
    eevee = scene.eevee
    eevee.taa_render_samples = 64
    eevee.taa_samples = 32
    eevee.use_shadows = True
    eevee.shadow_resolution_scale = 1.0
    eevee.use_raytracing = True
    eevee.use_overscan = True
    eevee.overscan_size = 3.0

    # Color management (AgX natural filmic contrast)
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = 0.0

    return {"MAIN_CAMERA": main_cam, "CAM_LOOK_TARGET": cam_target, **insp_cams}
