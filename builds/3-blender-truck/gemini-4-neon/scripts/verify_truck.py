"""
Read-only independent verification script for pickup_truck.blend.
Opens pickup_truck.blend in a clean background Blender process and verifies:
  - Collections, editable meshes, cameras, Eevee 1920x1080 24fps 14s setup
  - Metric dimensions & wheelbase
  - Wheel rotation vs forward travel distance across required frames
  - Zero tire floating/sinking via world-space mesh vertex vs road raycast
  - Camera bounding-sphere clearance from EVERY road & vehicle mesh (especially frames 121-288)
  - Measurable rear-right wheel hub, leaf-spring flex, shackle swing, shock compression,
    solid axle roll, driveshaft angle, and soft body motion at bump peak (f250) vs rest (f225)

NEVER calls bpy.ops.render.render or modifies/saves the .blend file.

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup pickup_truck.blend --python scripts/verify_truck.py
"""

import math
import sys
import time
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree

VERIFY_FRAMES = [1, 48, 96, 150, 195, 225, 250, 275, 315, 336]
R_TIRE = 0.410
SPEED_MPS = 2.50
FPS = 24.0
MIN_CAM_CLEARANCE_M = 0.080  # 80 mm minimum camera bounding-sphere radius!


def eval_world_bvh(obj, depsgraph):
    """Build a world-space BVHTree for an evaluated mesh object."""
    obj_eval = obj.evaluated_get(depsgraph)
    mesh = obj_eval.to_mesh()
    if not mesh or len(mesh.polygons) == 0:
        obj_eval.to_mesh_clear()
        return None
    mw = obj_eval.matrix_world
    verts = [mw @ v.co for v in mesh.vertices]
    polys = [tuple(p.vertices) for p in mesh.polygons]
    obj_eval.to_mesh_clear()
    return BVHTree.FromPolygons(verts, polys, all_triangles=False)


def eval_world_min_max(obj, depsgraph):
    """Return (min_vec, max_vec) world-space AABB of an evaluated mesh."""
    obj_eval = obj.evaluated_get(depsgraph)
    mesh = obj_eval.to_mesh()
    mw = obj_eval.matrix_world
    xs, ys, zs = [], [], []
    for v in mesh.vertices:
        w = mw @ v.co
        xs.append(w.x)
        ys.append(w.y)
        zs.append(w.z)
    obj_eval.to_mesh_clear()
    return Vector((min(xs), min(ys), min(zs))), Vector((max(xs), max(ys), max(zs)))


def eval_leaf_mid_z_in_chassis(leaf_obj, body_obj, depsgraph):
    """Measure average Z of rear-right leaf spring vertices near the axle center in chassis-local space."""
    leaf_eval = leaf_obj.evaluated_get(depsgraph)
    body_eval = body_obj.evaluated_get(depsgraph)
    mesh = leaf_eval.to_mesh()
    inv_body = body_eval.matrix_world.inverted()
    mw = leaf_eval.matrix_world
    mid_zs = []
    for v in mesh.vertices:
        p_body = inv_body @ (mw @ v.co)
        # Axle center is Y = -1.55
        if abs(p_body.y - (-1.55)) < 0.08:
            mid_zs.append(p_body.z)
    leaf_eval.to_mesh_clear()
    return sum(mid_zs) / max(1, len(mid_zs))


def run_verification():
    t0 = time.perf_counter()
    scene = bpy.context.scene
    failures = []

    def check(cond, msg):
        status = "PASS" if cond else "FAIL"
        print(f"[{status}] {msg}")
        if not cond:
            failures.append(msg)

    print("=" * 78)
    print("PICKUP TRUCK INDEPENDENT VERIFICATION REPORT (READ-ONLY)")
    print("=" * 78)

    # ------------------------------------------------------------------
    # 1. COLLECTIONS, CAMERAS, RENDER & TIMELINE SETTINGS
    # ------------------------------------------------------------------
    req_cols = [
        "BODY", "INTERIOR", "CHASSIS", "DRIVETRAIN",
        "FRONT_SUSPENSION", "REAR_SUSPENSION", "WHEELS",
        "RIG", "ROAD", "CAMERAS", "LIGHTS",
    ]
    missing_cols = [c for c in req_cols if c not in bpy.data.collections or len(bpy.data.collections[c].all_objects) == 0]
    check(len(missing_cols) == 0, f"All 11 required collections present and populated (missing/empty: {missing_cols})")

    mesh_objs = [o for o in bpy.data.objects if o.type == "MESH"]
    check(len(mesh_objs) >= 40, f"Editable non-flattened scene structure ({len(mesh_objs)} separate mesh objects)")

    req_cams = [
        "MAIN_CAMERA", "CAM_SIDE_PROFILE", "CAM_FRONT_3Q",
        "CAM_UNDERSIDE", "CAM_REAR_SUSP_INSIDE", "CAM_REAR_3Q",
    ]
    missing_cams = [c for c in req_cams if c not in bpy.data.objects or bpy.data.objects[c].type != "CAMERA"]
    check(len(missing_cams) == 0, f"All 6 required cameras present (missing: {missing_cams})")

    check(scene.camera and scene.camera.name == "MAIN_CAMERA", f"Active scene camera is MAIN_CAMERA ({scene.camera.name if scene.camera else None})")
    check(scene.render.engine == "BLENDER_EEVEE", f"Render engine is BLENDER_EEVEE ({scene.render.engine})")
    check(scene.render.resolution_x == 1920 and scene.render.resolution_y == 1080, f"Resolution is 1920x1080 ({scene.render.resolution_x}x{scene.render.resolution_y})")
    check(scene.render.fps == 24 and scene.frame_start == 1 and scene.frame_end == 336, f"Timeline is 24fps, frames 1-336 ({scene.render.fps}fps, {scene.frame_start}-{scene.frame_end})")

    # Verify NO decorative coil-over inside REAR_SUSPENSION
    rear_col = bpy.data.collections["REAR_SUSPENSION"]
    rear_coils = [o.name for o in rear_col.all_objects if "coil" in o.name.lower()]
    check(len(rear_coils) == 0, f"No decorative coil-over in REAR_SUSPENSION (found: {rear_coils})")

    # ------------------------------------------------------------------
    # 2. VEHICLE DIMENSIONS AT FRAME 1
    # ------------------------------------------------------------------
    scene.frame_set(1)
    deps = bpy.context.evaluated_depsgraph_get()
    truck_cols = {"BODY", "INTERIOR", "CHASSIS", "DRIVETRAIN", "FRONT_SUSPENSION", "REAR_SUSPENSION", "WHEELS"}
    truck_meshes = [o for o in mesh_objs if any(c.name in truck_cols for c in o.users_collection)]

    gmin = Vector((1e9, 1e9, 1e9))
    gmax = Vector((-1e9, -1e9, -1e9))
    for o in truck_meshes:
        mn, mx = eval_world_min_max(o, deps)
        for i in range(3):
            gmin[i] = min(gmin[i], mn[i])
            gmax[i] = max(gmax[i], mx[i])
    veh_len = gmax.y - gmin.y
    veh_wid = gmax.x - gmin.x
    veh_hgt = gmax.z - gmin.z
    # Measure width excluding mirrors (using fender flares)
    fl_mn, fl_mx = eval_world_min_max(bpy.data.objects["BODY_FenderFlares"], deps)
    flare_wid = fl_mx.x - fl_mn.x
    w_fl = bpy.data.objects["CTRL_WHEEL_FL"].evaluated_get(deps).matrix_world.translation
    w_rl = bpy.data.objects["CTRL_WHEEL_RL"].evaluated_get(deps).matrix_world.translation
    wheelbase = abs(w_fl.y - w_rl.y)

    check(5.15 <= veh_len <= 5.45, f"Vehicle length = {veh_len:.3f} m (target ~5.30 m)")
    check(1.80 <= flare_wid <= 2.00, f"Vehicle body/flare width = {flare_wid:.3f} m (with mirrors {veh_wid:.3f} m, target ~1.90 m)")
    check(1.78 <= veh_hgt <= 1.92, f"Vehicle height = {veh_hgt:.3f} m (target ~1.85 m)")
    check(abs(wheelbase - 3.20) < 0.02, f"Wheelbase = {wheelbase:.3f} m (target 3.20 m)")

    # ------------------------------------------------------------------
    # 3. ROAD BVH (static mesh) + EVALUATED FRAME SWEEP
    # ------------------------------------------------------------------
    road_obj = bpy.data.objects["ROAD_TestTrackSurface"]
    road_bvh = eval_world_bvh(road_obj, deps)
    road_extra_bvhs = [
        (o.name, eval_world_bvh(o, deps))
        for o in bpy.data.collections["ROAD"].all_objects
        if o.type == "MESH" and o.name != "ROAD_TestTrackSurface"
    ]

    root_obj = bpy.data.objects["CTRL_VEHICLE_ROOT"]
    body_obj = bpy.data.objects["CTRL_CHASSIS_BODY"]
    rear_axle_obj = bpy.data.objects["CTRL_REAR_AXLE"]
    main_cam = bpy.data.objects["MAIN_CAMERA"]

    max_rot_err = 0.0
    max_tire_gap = 0.0
    min_cam_clear_req = 1e9
    min_cam_clear_info = ""

    print("\n--- Per-Frame Evaluated Dependency-Graph Metrics ---")
    for f in VERIFY_FRAMES:
        scene.frame_set(f)
        deps = bpy.context.evaluated_depsgraph_get()

        # A) Forward travel distance
        dist_actual = root_obj.evaluated_get(deps).matrix_world.translation.y
        dist_expected = SPEED_MPS * (f - 1.0) / FPS
        rot_expected = -dist_expected / R_TIRE

        # B) Wheel rotation accuracy across all 4 wheels
        frame_rot_err = 0.0
        for tag in ("FL", "FR", "RL", "RR"):
            ws_eval = bpy.data.objects[f"CTRL_WHEEL_SPIN_{tag}"].evaluated_get(deps)
            rot_actual = ws_eval.rotation_euler.x
            frame_rot_err = max(frame_rot_err, abs(rot_actual - rot_expected))
        max_rot_err = max(max_rot_err, frame_rot_err)

        # C) Tire-to-road contact accuracy (world mesh min Z vs exact road raycast Z!)
        frame_tire_gap = 0.0
        for tag in ("FL", "FR", "RL", "RR"):
            tire_obj = bpy.data.objects[f"WHEEL_Tire_{tag}"]
            hub_pos = bpy.data.objects[f"CTRL_WHEEL_SPIN_{tag}"].evaluated_get(deps).matrix_world.translation
            mn, _ = eval_world_min_max(tire_obj, deps)
            hit_loc, _, _, _ = road_bvh.ray_cast(Vector((hub_pos.x, hub_pos.y, hub_pos.z + 0.5)), Vector((0, 0, -1)), 2.0)
            road_z = hit_loc.z if hit_loc is not None else 0.0
            gap = mn.z - road_z
            frame_tire_gap = max(frame_tire_gap, abs(gap))
        max_tire_gap = max(max_tire_gap, frame_tire_gap)

        # D) Camera bounding-sphere clearance from road + all truck meshes!
        cam_pos = main_cam.evaluated_get(deps).matrix_world.translation
        best_d = 1e9
        best_name = ""
        # Check road surface
        _, _, _, d_road = road_bvh.find_nearest(cam_pos)
        if d_road is not None and d_road < best_d:
            best_d, best_name = d_road, "ROAD_TestTrackSurface"
        for rname, rbvh in road_extra_bvhs:
            if rbvh is None:
                continue
            _, _, _, dr = rbvh.find_nearest(cam_pos)
            if dr is not None and dr < best_d:
                best_d, best_name = dr, rname
        # Check all truck meshes
        for o in truck_meshes:
            # Fast AABB pre-filter before exact triangle BVH!
            mn, mx = eval_world_min_max(o, deps)
            dx = max(mn.x - cam_pos.x, 0.0, cam_pos.x - mx.x)
            dy = max(mn.y - cam_pos.y, 0.0, cam_pos.y - mx.y)
            dz = max(mn.z - cam_pos.z, 0.0, cam_pos.z - mx.z)
            aabb_d = math.sqrt(dx * dx + dy * dy + dz * dz)
            if aabb_d < best_d:
                obvh = eval_world_bvh(o, deps)
                if obvh is not None:
                    _, _, _, d_obj = obvh.find_nearest(cam_pos)
                    if d_obj is not None and d_obj < best_d:
                        best_d, best_name = d_obj, o.name

        if best_d < min_cam_clear_req:
            min_cam_clear_req = best_d
            min_cam_clear_info = f"frame {f} -> {best_name} ({best_d*1000:.1f} mm)"

        print(
            f"  f={f:3d} | Y={dist_actual:6.2f}m | rot_err={frame_rot_err:.5f}rad "
            f"| tire_gap={frame_tire_gap*1000:4.2f}mm | cam_clear={best_d*1000:6.1f}mm ({best_name})"
        )

    check(max_rot_err < 0.003, f"Wheel rotation matches forward travel across all frames (max err = {max_rot_err:.6f} rad)")
    check(max_tire_gap < 0.008, f"Zero tire floating/sinking across all frames (max |gap| = {max_tire_gap*1000:.2f} mm)")

    # ------------------------------------------------------------------
    # 4. DENSE CAMERA CLEARANCE SWEEP ACROSS UNDERBODY & EXIT (Frames 105..310, step 3!)
    # ------------------------------------------------------------------
    print("\n--- Dense Underbody & Exit Camera Clearance Sweep (Frames 105-310) ---")
    dense_min_d = 1e9
    dense_min_info = ""
    for f in range(105, 311, 3):
        scene.frame_set(f)
        deps = bpy.context.evaluated_depsgraph_get()
        cam_pos = main_cam.evaluated_get(deps).matrix_world.translation
        best_d = 1e9
        best_name = ""
        _, _, _, d_road = road_bvh.find_nearest(cam_pos)
        if d_road is not None and d_road < best_d:
            best_d, best_name = d_road, "ROAD_TestTrackSurface"
        for o in truck_meshes:
            mn, mx = eval_world_min_max(o, deps)
            dx = max(mn.x - cam_pos.x, 0.0, cam_pos.x - mx.x)
            dy = max(mn.y - cam_pos.y, 0.0, cam_pos.y - mx.y)
            dz = max(mn.z - cam_pos.z, 0.0, cam_pos.z - mx.z)
            if math.sqrt(dx * dx + dy * dy + dz * dz) < best_d:
                obvh = eval_world_bvh(o, deps)
                if obvh is not None:
                    _, _, _, d_obj = obvh.find_nearest(cam_pos)
                    if d_obj is not None and d_obj < best_d:
                        best_d, best_name = d_obj, o.name
        if best_d < dense_min_d:
            dense_min_d = best_d
            dense_min_info = f"frame {f} -> {best_name} ({best_d*1000:.1f} mm)"

    global_min_clear = min(min_cam_clear_req, dense_min_d)
    print(f"  Minimum required-frame clearance: {min_cam_clear_info}")
    print(f"  Minimum dense underbody clearance: {dense_min_info}")
    check(
        global_min_clear >= MIN_CAM_CLEARANCE_M,
        f"Camera bounding-sphere clearance >= {MIN_CAM_CLEARANCE_M*1000:.0f} mm everywhere (min = {global_min_clear*1000:.1f} mm at {dense_min_info})",
    )

    # ------------------------------------------------------------------
    # 5. HERO REAR-RIGHT BUMP EVENT VERIFICATION (f225 rest vs f250 peak vs f275 post)
    # ------------------------------------------------------------------
    print("\n--- Hero Rear-Right Suspension Bump Event (f225 rest vs f250 peak vs f275 rebound) ---")
    metrics = {}
    for f in (225, 250, 275):
        scene.frame_set(f)
        deps = bpy.context.evaluated_depsgraph_get()
        hub_rr = bpy.data.objects["CTRL_WHEEL_SPIN_RR"].evaluated_get(deps).matrix_world.translation
        body_z = body_obj.evaluated_get(deps).matrix_world.translation.z
        axle_roll_deg = math.degrees(rear_axle_obj.evaluated_get(deps).rotation_euler.y)
        leaf_mid_z = eval_leaf_mid_z_in_chassis(bpy.data.objects["REAR_LeafSpring_R"], body_obj, deps)
        shk_rx_deg = math.degrees(bpy.data.objects["REAR_LeafShackle_R"].evaluated_get(deps).rotation_euler.x)

        p_up = bpy.data.objects["REAR_ShockUpperPivot_R"].evaluated_get(deps).matrix_world.translation
        p_lo = bpy.data.objects["REAR_ShockLowerPivot_R"].evaluated_get(deps).matrix_world.translation
        shock_len = (p_up - p_lo).length

        # Verify zero faked scaling on shock absorber & leaf spring
        sc_su = bpy.data.objects["REAR_ShockBody_Upper_R"].evaluated_get(deps).scale
        sc_sl = bpy.data.objects["REAR_ShockPiston_Lower_R"].evaluated_get(deps).scale
        sc_lf = bpy.data.objects["REAR_LeafSpring_R"].evaluated_get(deps).scale
        max_scale_dev = max(
            abs(c - 1.0) for s in (sc_su, sc_sl, sc_lf) for c in (s.x, s.y, s.z)
        )

        # Driveshaft elevation angle (local +Y axis in world space)
        rds_mat = bpy.data.objects["DRIVETRAIN_RearDriveshaft_Tube"].evaluated_get(deps).matrix_world.to_3x3()
        rds_dir = (rds_mat @ Vector((0, 1, 0))).normalized()
        rds_pitch_deg = math.degrees(math.asin(max(-1.0, min(1.0, rds_dir.z))))

        metrics[f] = {
            "hub_z": hub_rr.z,
            "body_z": body_z,
            "axle_roll_deg": axle_roll_deg,
            "leaf_mid_z": leaf_mid_z,
            "shk_rx_deg": shk_rx_deg,
            "shock_len": shock_len,
            "rds_pitch_deg": rds_pitch_deg,
            "max_scale_dev": max_scale_dev,
        }
        print(
            f"  f={f} | hub_RR_z={hub_rr.z:.4f}m | body_heave={body_z*1000:+5.1f}mm "
            f"| axle_roll={axle_roll_deg:+5.2f}deg | leaf_mid_z={leaf_mid_z:.4f}m "
            f"| shackle={shk_rx_deg:+5.2f}deg | shock_len={shock_len:.4f}m | rds_pitch={rds_pitch_deg:+5.2f}deg"
        )

    dhub = metrics[250]["hub_z"] - metrics[225]["hub_z"]
    dleaf = metrics[250]["leaf_mid_z"] - metrics[225]["leaf_mid_z"]
    dshock = metrics[225]["shock_len"] - metrics[250]["shock_len"]  # positive = compressed
    dshk = abs(metrics[250]["shk_rx_deg"] - metrics[225]["shk_rx_deg"])
    daxle = abs(metrics[250]["axle_roll_deg"] - metrics[225]["axle_roll_deg"])
    drds = abs(metrics[250]["rds_pitch_deg"] - metrics[225]["rds_pitch_deg"])
    dbody = abs(metrics[250]["body_z"] - metrics[225]["body_z"])
    rebound_hub = metrics[250]["hub_z"] - metrics[275]["hub_z"]

    check(dhub >= 0.065, f"Rear-right hub upward travel at bump peak = {dhub*1000:.1f} mm (>= 65 mm)")
    check(rebound_hub >= 0.065, f"Rear-right hub full rebound after bump = {rebound_hub*1000:.1f} mm (>= 65 mm)")
    check(dleaf >= 0.055, f"Rear-right leaf spring visible arch flex = {dleaf*1000:.1f} mm (>= 55 mm)")
    check(dshock >= 0.050, f"Rear-right shock absorber piston compression = {dshock*1000:.1f} mm (>= 50 mm)")
    check(dshk >= 2.0, f"Rear-right leaf shackle swing = {dshk:.2f} deg (>= 2.0 deg)")
    check(daxle >= 2.0, f"Solid rear axle roll tilt = {daxle:.2f} deg (>= 2.0 deg)")
    check(drds >= 1.5, f"Rear driveshaft articulation angle change = {drds:.2f} deg (>= 1.5 deg)")
    check(dbody < 0.35 * dhub, f"Body heave ({dbody*1000:.1f} mm) noticeably softer than wheel travel ({dhub*1000:.1f} mm)")
    check(metrics[250]["max_scale_dev"] < 1e-5, f"Zero faked suspension scaling (max scale deviation = {metrics[250]['max_scale_dev']:.2e})")

    # ------------------------------------------------------------------
    # 6. ZERO MECHANICAL / BODY CLIPPING AUDIT (Frame 1 rest & Frame 250 bump peak!)
    # ------------------------------------------------------------------
    print("\n--- Mechanical & Body Zero-Clipping Audit (f1 & f250) ---")
    no_clip_pairs = [
        ("DRIVETRAIN_ExhaustSystem", "DRIVETRAIN_FuelTank"),
        ("DRIVETRAIN_ExhaustSystem", "REAR_SolidAxle_And_Diff"),
        ("DRIVETRAIN_ExhaustSystem", "CHASSIS_FrameRail_R"),
        ("DRIVETRAIN_ExhaustSystem", "CHASSIS_Crossmembers_And_Hitch"),
        ("DRIVETRAIN_ExhaustSystem", "DRIVETRAIN_RearDriveshaft_Tube"),
        ("DRIVETRAIN_ExhaustSystem", "BODY_BedLiner"),
        ("DRIVETRAIN_EngineLowerBlock_OilPan", "DRIVETRAIN_FrontDifferential"),
        ("DRIVETRAIN_EngineLowerBlock_OilPan", "CHASSIS_Crossmembers_And_Hitch"),
        ("DRIVETRAIN_Transmission", "CHASSIS_Crossmembers_And_Hitch"),
        ("WHEEL_Tire_RR", "BODY_BedLiner"),
        ("WHEEL_Tire_RR", "BODY_Bedside_R"),
        ("WHEEL_Tire_RR", "BODY_FenderFlares"),
        ("WHEEL_Tire_RR", "REAR_LeafSpring_R"),
        ("WHEEL_Tire_FR", "BODY_FrontFender_R"),
        ("WHEEL_Tire_FR", "BODY_FenderFlares"),
        ("REAR_LeafSpring_R", "CHASSIS_FrameRail_R"),
        ("REAR_LeafSpring_R", "REAR_UBolts_Clamps_R"),
        ("REAR_ShockBody_Upper_R", "CHASSIS_FrameRail_R"),
        ("REAR_ShockBody_Upper_R", "REAR_LeafSpring_R"),
        ("REAR_BrakeRotor_R", "REAR_BrakeCaliper_R"),
        ("FRONT_BrakeRotor_R", "FRONT_BrakeCaliper_R"),
        ("FRONT_LowerControlArm_R", "CHASSIS_Crossmembers_And_Hitch"),
        ("FRONT_UpperControlArm_R", "CHASSIS_FrameRail_R"),
        ("FRONT_CoilSpring_R", "CHASSIS_FrameRail_R"),
        ("FRONT_SteeringRack", "CHASSIS_Crossmembers_And_Hitch"),
        ("BODY_Hood", "BODY_FrontFender_R"),
        ("BODY_Door_FR", "BODY_Door_RR"),
        ("BODY_Windows_Glass", "BODY_Door_FR"),
        ("BODY_CabShell", "CHASSIS_FrameRail_R"),
        ("BODY_CabShell", "INTERIOR_Seats"),
        ("BODY_BedLiner", "BODY_Bedside_R"),
    ]
    clip_violations = []
    for f_chk in (1, 250):
        scene.frame_set(f_chk)
        deps = bpy.context.evaluated_depsgraph_get()
        bvh_cache = {}
        for a, b in no_clip_pairs:
            if a not in bvh_cache:
                bvh_cache[a] = eval_world_bvh(bpy.data.objects[a], deps)
            if b not in bvh_cache:
                bvh_cache[b] = eval_world_bvh(bpy.data.objects[b], deps)
            ov = bvh_cache[a].overlap(bvh_cache[b])
            if ov:
                clip_violations.append(f"f{f_chk}: {a} <-> {b} ({len(ov)} tri pairs)")
    check(len(clip_violations) == 0, f"Zero clipping across {len(no_clip_pairs)} critical pairs at f1 & f250 (violations: {clip_violations})")

    # ------------------------------------------------------------------
    # 7. INSIDE-OUT HERO SHOT FRAMING AUDIT (Frame 250 — ALL 6 hero parts visible in 16:9!)
    # ------------------------------------------------------------------
    print("\n--- Inside-Out Rear-Right Hero Shot 16:9 Framing Audit (f250) ---")
    scene.frame_set(250)
    deps = bpy.context.evaluated_depsgraph_get()
    cam_e = main_cam.evaluated_get(deps)
    hero_parts = [
        "REAR_LeafSpring_R",
        "REAR_ShockBody_Upper_R",
        "REAR_ShockPiston_Lower_R",
        "REAR_BrakeRotor_R",
        "REAR_BrakeCaliper_R",
        "WHEEL_AlloyRim_RR",
        "REAR_SolidAxle_And_Diff",
        "DRIVETRAIN_RearDriveshaft_Tube",
    ]
    missing_from_frame = []
    for pname in hero_parts:
        oe = bpy.data.objects[pname].evaluated_get(deps)
        mesh = oe.to_mesh()
        mw = oe.matrix_world
        step = max(1, len(mesh.vertices) // 60)
        vis = 0
        tot = 0
        for idx in range(0, len(mesh.vertices), step):
            tot += 1
            q = world_to_camera_view(scene, cam_e, mw @ mesh.vertices[idx].co)
            if 0.0 <= q.x <= 1.0 and 0.0 <= q.y <= 1.0 and q.z > 0.04:
                vis += 1
        oe.to_mesh_clear()
        pct = 100.0 * vis / max(1, tot)
        print(f"  {pname:32s}: {vis:2d}/{tot:2d} sampled verts in 16:9 frame ({pct:5.1f}%)")
        if vis == 0:
            missing_from_frame.append(pname)
    check(len(missing_from_frame) == 0, f"All hero rear-right suspension & driveshaft parts framed at f250 (missing: {missing_from_frame})")

    elapsed = time.perf_counter() - t0
    print("=" * 78)
    if len(failures) == 0:
        print(f"ALL VERIFICATION CHECKS PASSED! (Wall time: {elapsed:.2f} s)")
        print("=" * 78)
    else:
        print(f"VERIFICATION FAILED WITH {len(failures)} ISSUE(S) (Wall time: {elapsed:.2f} s):")
        for msg in failures:
            print("  - " + msg)
        print("=" * 78)
        sys.exit(1)


if __name__ == "__main__":
    run_verification()
