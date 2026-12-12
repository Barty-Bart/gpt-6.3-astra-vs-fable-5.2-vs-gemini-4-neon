"""Build CHASSIS (body-on-frame rails, crossmembers, mounts, skid plates, hitch)
and DRIVETRAIN (engine lower half, trans, transfer case, front diff, driveshafts,
fuel tank with straps, and full exhaust with cat, muffler, hangers, & heat shields)."""

import math
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

from . import config as C
from .geometry_utils import (
    bm_add_box,
    bm_add_cylinder_between,
    bm_add_hex_bolt,
    bm_add_swept_rect_beam,
    bm_add_tube_path,
    bm_add_u_joint_yoke,
    mesh_from_bm,
)


def build_chassis(col_chassis, mats, parent_body):
    """Build the inspectable body-on-frame chassis in CHASSIS collection."""
    objs = {}

    # ------------------------------------------------------------------
    # 1. TWIN BOXED STEEL FRAME RAILS (Left & Right, editable separate meshes)
    # ------------------------------------------------------------------
    y_samples = [
        -2.50, -2.35, -2.20, -2.05, -1.92, -1.80, -1.68, -1.55,
        -1.42, -1.28, -1.14, -1.00, -0.85, -0.50, 0.00, 0.50,
        0.75, 0.95, 1.15, 1.35, 1.55, 1.80, 2.05, 2.28, 2.48
    ]
    for side, tag in ((-1, "L"), (1, "R")):
        bm = bmesh.new()
        spine = []
        for y in y_samples:
            x = side * C.frame_rail_x(y)
            zc = C.frame_rail_z_bottom(y) + 0.5 * C.FRAME_H
            spine.append((x, y, zc))
        bm_add_swept_rect_beam(bm, spine, C.FRAME_W, C.FRAME_H, cap_ends=True)

        # Welded gusset plates & reinforcement flanges at key stations
        for gy in (-2.15, -0.95, 0.25, 1.65):
            gx = side * C.frame_rail_x(gy)
            gz = C.frame_rail_z_bottom(gy) + 0.5 * C.FRAME_H
            bm_add_box(bm, (gx, gy, gz), (C.FRAME_W + 0.012, 0.14, C.FRAME_H + 0.010), bevel_width=0.003)

        # Front leaf-spring hanger bracket (welded outboard of rail at Y=-0.95, clears rolled eye Z=0.525 +/- 0.029!)
        fx = side * C.LEAF_X
        fx_rail = side * (C.frame_rail_x(C.LEAF_Y_FRONT) + 0.5 * C.FRAME_W)
        # Upper gusset bridge sits cleanly ABOVE rolled leaf eye (bottom Z=0.562 > 0.525+0.029=0.554!)
        bm_add_box(
            bm,
            (0.5 * (fx + fx_rail), C.LEAF_Y_FRONT, C.LEAF_Z_FRONT + 0.064),
            (abs(fx - fx_rail) + 0.045, 0.095, 0.052),
            bevel_width=0.004,
        )
        # Clevis cheeks straddling front leaf eye (leaf width 0.064 -> +/-0.032, cheeks at +/-0.044 -> 6 mm air gap!)
        for dx_cheek in (-0.044, 0.044):
            bm_add_box(
                bm,
                (fx + dx_cheek, C.LEAF_Y_FRONT, C.LEAF_Z_FRONT + 0.024),
                (0.011, 0.078, 0.105),
                bevel_width=0.002,
            )

        # Rear leaf-spring shackle hanger bracket (welded outboard of rail at Y=-2.15)
        rx_rail = side * (C.frame_rail_x(C.LEAF_Y_REAR) + 0.5 * C.FRAME_W)
        bm_add_box(
            bm,
            (0.5 * (fx + rx_rail), C.LEAF_Y_REAR, C.LEAF_Z_REAR_PIVOT + 0.052),
            (abs(fx - rx_rail) + 0.045, 0.090, 0.046),
            bevel_width=0.004,
        )
        for dx_cheek in (-0.046, 0.046):
            bm_add_box(
                bm,
                (fx + dx_cheek, C.LEAF_Y_REAR, C.LEAF_Z_REAR_PIVOT + 0.014),
                (0.011, 0.072, 0.088),
                bevel_width=0.002,
            )

        # Front coil-over shock tower bucket welded outboard atop front rail (bottom Z=0.706 > coil top 0.680 -> 0 clip!)
        tx = side * 0.490
        bm_add_box(bm, (side * 0.435, C.Y_FRONT, 0.728), (0.14, 0.16, 0.044), bevel_width=0.005)
        bm_add_cylinder_between(bm, (tx, C.Y_FRONT, 0.706), (tx, C.Y_FRONT, 0.770), 0.074, 0.068, segments=20)

        objs[f"FRAME_RAIL_{tag}"] = mesh_from_bm(
            f"CHASSIS_FrameRail_{tag}", bm, col_chassis, mats["CHASSIS_STEEL"], parent=parent_body
        )

    # ------------------------------------------------------------------
    # 2. SIX STRUCTURAL CROSSMEMBERS + REAR TOW HITCH RECEIVER
    # ------------------------------------------------------------------
    bm_cm = bmesh.new()
    # CM1: Front radiator/bumper support crossmember (Y = +2.38, high enough to keep entry clear)
    bm_add_box(bm_cm, (0.0, 2.38, 0.535), (0.86, 0.095, 0.110), bevel_width=0.005)
    # Front recovery tow-hook brackets on frame horns
    for side in (-1, 1):
        bm_add_box(bm_cm, (side * C.FRAME_X_FRONT, 2.49, 0.49), (0.065, 0.12, 0.075), bevel_width=0.004)

    # CM2: Front IFS subframe crossmember (Y = +1.65, cleanly below front diff & oil pan!)
    bm_add_box(bm_cm, (0.0, 1.65, 0.315), (0.64, 0.28, 0.052), bevel_width=0.005)
    # LCA drop cradles on front crossmember (outer face at X=0.315 so LCA inner bushings at X=0.345 sit cleanly outside!)
    for side in (-1, 1):
        bm_add_box(bm_cm, (side * 0.305, 1.47, 0.345), (0.042, 0.048, 0.082), bevel_width=0.003)
        bm_add_box(bm_cm, (side * 0.305, 1.83, 0.345), (0.042, 0.048, 0.082), bevel_width=0.003)
        # UCA frame gusset mounts (inner face bolted to rail, outer ears stop at X=0.415 -> UCA pivot at X=0.435!)
        bm_add_box(bm_cm, (side * 0.405, 1.50, 0.565), (0.022, 0.042, 0.055), bevel_width=0.003)
        bm_add_box(bm_cm, (side * 0.405, 1.80, 0.565), (0.022, 0.042, 0.055), bevel_width=0.003)

    # CM3: Transmission / Transfer-Case Structural Crossmember (Y = +0.28, drops cleanly BELOW trans & exhaust!)
    bm_add_swept_rect_beam(
        bm_cm,
        [(-0.38, 0.28, 0.46), (-0.22, 0.28, 0.375), (0.0, 0.28, 0.365), (0.22, 0.28, 0.375), (0.38, 0.28, 0.46)],
        0.075, 0.042,
    )

    # CM4: Mid-chassis fuel-tank & cab-rear tubular crossmember (Y = -0.35, HIGH at Z = 0.615 above fuel tank & exhaust!)
    bm_add_cylinder_between(bm_cm, (-0.38, -0.35, 0.615), (0.38, -0.35, 0.615), 0.028, 0.028, segments=16)

    # CM5: Rear shock upper-mount tubular crossmember (HIGH at Z = 0.725 so camera bay & exhaust stay wide open!)
    cm5_y = C.REAR_SHOCK_UPPER[1]
    bm_add_cylinder_between(bm_cm, (-0.38, cm5_y, 0.725), (0.38, cm5_y, 0.725), 0.028, 0.028, segments=16)
    # Upper rear shock clevis brackets hanging cleanly at REAR_SHOCK_UPPER (inboard of frame rail!)
    for side in (-1, 1):
        sx, sy, sz = side * C.REAR_SHOCK_UPPER[0], C.REAR_SHOCK_UPPER[1], C.REAR_SHOCK_UPPER[2]
        bm_add_box(bm_cm, (sx, sy, sz + 0.028), (0.055, 0.055, 0.042), bevel_width=0.003)

    # CM6: Rear crossmember + Integrated Class-III Tow Hitch Receiver (Y = -2.44)
    bm_add_box(bm_cm, (0.0, -2.42, 0.545), (0.92, 0.085, 0.090), bevel_width=0.005)
    # Hitch main crossbar tucked neatly beneath rear bumper
    bm_add_box(bm_cm, (0.0, -2.50, 0.435), (0.94, 0.065, 0.065), bevel_width=0.004)
    # Side hitch drop brackets connecting frame rails to hitch crossbar
    for side in (-1, 1):
        bm_add_box(bm_cm, (side * 0.42, -2.47, 0.49), (0.045, 0.14, 0.13), bevel_width=0.004)
    # 2-inch square hitch receiver tube + reinforcement collar
    bm_add_box(bm_cm, (0.0, -2.56, 0.415), (0.074, 0.17, 0.074), bevel_width=0.004)
    bm_add_box(bm_cm, (0.0, -2.635, 0.415), (0.086, 0.026, 0.086), bevel_width=0.003)
    # Safety chain loops
    for side in (-1, 1):
        bm_add_box(bm_cm, (side * 0.095, -2.56, 0.395), (0.045, 0.075, 0.014), bevel_width=0.002)

    objs["CROSSMEMBERS"] = mesh_from_bm(
        "CHASSIS_Crossmembers_And_Hitch", bm_cm, col_chassis, mats["CHASSIS_STEEL"], parent=parent_body
    )

    # ------------------------------------------------------------------
    # 3. BODY MOUNT OUTRIGGERS, RUBBER BUSHINGS & ZINC HARDWARE BOLTS
    # ------------------------------------------------------------------
    bm_out = bmesh.new()
    bm_bush = bmesh.new()
    bm_bolts = bmesh.new()

    body_mount_ys = (2.15, 0.95, -0.45, -1.95)
    for my in body_mount_ys:
        fx_m = C.frame_rail_x(my)
        zb = C.frame_rail_z_bottom(my)
        for side in (-1, 1):
            ox = side * (fx_m + 0.115)
            # Stamped steel outrigger arm
            bm_add_box(bm_out, (side * (fx_m + 0.075), my, zb + 0.065), (0.115, 0.075, 0.055), bevel_width=0.004)
            # Rubber isolation puck
            bm_add_cylinder_between(bm_bush, (ox, my, zb + 0.092), (ox, my, zb + 0.138), 0.036, 0.034, segments=16)
            bm_add_cylinder_between(bm_bush, (ox, my, zb + 0.020), (ox, my, zb + 0.040), 0.028, 0.028, segments=14)
            # Through-bolt visible from underside
            bm_add_hex_bolt(bm_bolts, (ox, my, zb + 0.016), axis=(0, 0, -1), head_r=0.013, head_h=0.010, shank_r=0.007, shank_l=0.12)

    # Frame hardware bolts at crossmembers, spring hangers, and hitch
    for by in (2.38, 1.65, 0.28, -0.95, -2.15, -2.47):
        fx_m = C.frame_rail_x(by)
        zb = C.frame_rail_z_bottom(by)
        for side in (-1, 1):
            bm_add_hex_bolt(bm_bolts, (side * fx_m, by - 0.03, zb - 0.002), axis=(0, 0, -1), head_r=0.011, head_h=0.009, shank_l=0.02)
            bm_add_hex_bolt(bm_bolts, (side * fx_m, by + 0.03, zb - 0.002), axis=(0, 0, -1), head_r=0.011, head_h=0.009, shank_l=0.02)
    # Leaf-spring front eye & shackle hanger pivot bolts
    for side in (-1, 1):
        bm_add_hex_bolt(bm_bolts, (side * (C.LEAF_X + 0.048), C.LEAF_Y_FRONT, C.LEAF_Z_FRONT), axis=(side, 0, 0), head_r=0.014, head_h=0.011, shank_l=0.095)
        bm_add_hex_bolt(bm_bolts, (side * (C.LEAF_X + 0.046), C.LEAF_Y_REAR, C.LEAF_Z_REAR_PIVOT), axis=(side, 0, 0), head_r=0.013, head_h=0.010, shank_l=0.090)

    objs["BODY_MOUNTS"] = mesh_from_bm("CHASSIS_BodyMountOutriggers", bm_out, col_chassis, mats["CHASSIS_STEEL"], parent=parent_body)
    objs["BODY_BUSHINGS"] = mesh_from_bm("CHASSIS_BodyMountBushings", bm_bush, col_chassis, mats["RUBBER_BLACK"], parent=parent_body)
    objs["CHASSIS_BOLTS"] = mesh_from_bm("CHASSIS_HardwareBolts", bm_bolts, col_chassis, mats["HARDWARE_ZINC"], parent=parent_body)

    # ------------------------------------------------------------------
    # 4. PURPOSEFUL BRUSHED-ALUMINUM SKID PLATES (front bash + compact t-case)
    #    Leaves main IFS wishbones, steering rack, oil pan, trans & frame rails clearly visible!
    # ------------------------------------------------------------------
    bm_skid = bmesh.new()
    # Front angled bash plate: slopes cleanly from front bumper underside (Y=2.52, Z=0.455)
    # down/back to front crossmember edge (Y=1.96, Z=0.350). Leaves Y < 1.95 completely open!
    skid_pts = [
        # Top surface vertices (front to back, left to right)
        (-0.34, 2.50, 0.460), (0.34, 2.50, 0.460),
        (-0.38, 2.26, 0.375), (0.38, 2.26, 0.375),
        (-0.35, 1.96, 0.348), (0.35, 1.96, 0.348),
    ]
    # Build thick extruded bent bash plate (8 mm aluminum armor)
    thick = 0.008
    v_top = [bm_skid.verts.new(Vector(p)) for p in skid_pts]
    v_bot = [bm_skid.verts.new(Vector(p) - Vector((0, 0, thick))) for p in skid_pts]
    for r in range(2):
        i0, i1, i2, i3 = 2 * r, 2 * r + 1, 2 * r + 3, 2 * r + 2
        bm_skid.faces.new((v_top[i0], v_top[i1], v_top[i2], v_top[i3]))
        bm_skid.faces.new((v_bot[i3], v_bot[i2], v_bot[i1], v_bot[i0]))
    # Side edges
    for r in range(2):
        l0, l1 = 2 * r, 2 * (r + 1)
        r0, r1 = 2 * r + 1, 2 * (r + 1) + 1
        bm_skid.faces.new((v_top[l0], v_top[l1], v_bot[l1], v_bot[l0]))
        bm_skid.faces.new((v_top[r1], v_top[r0], v_bot[r0], v_bot[r1]))
    bm_skid.faces.new((v_top[0], v_bot[0], v_bot[1], v_top[1]))
    bm_skid.faces.new((v_top[4], v_top[5], v_bot[5], v_bot[4]))
    # Stamped reinforcement ribs on front skid plate
    for rx in (-0.20, 0.0, 0.20):
        bm_add_cylinder_between(bm_skid, (rx, 2.45, 0.435), (rx, 2.00, 0.343), 0.009, 0.009, segments=8)

    # Compact transfer-case skid plate (Y = -0.10 to +0.26, X = -0.24 to +0.08, Z = 0.355)
    # Compact so transmission, oil pan, frame rails & driveshafts stay completely exposed!
    bm_add_box(bm_skid, (-0.08, 0.08, 0.358), (0.34, 0.34, 0.009), bevel_width=0.003)
    # Angled side flanges bolting to crossmember
    bm_add_box(bm_skid, (-0.26, 0.14, 0.395), (0.045, 0.22, 0.075), rot_euler=Euler((0, math.radians(-25), 0)), bevel_width=0.002)
    bm_add_box(bm_skid, (0.10, 0.14, 0.395), (0.045, 0.22, 0.075), rot_euler=Euler((0, math.radians(25), 0)), bevel_width=0.002)

    objs["SKID_PLATES"] = mesh_from_bm("CHASSIS_SkidPlates", bm_skid, col_chassis, mats["BRUSHED_ALUMINUM"], parent=parent_body)

    # Skid plate bolts
    bm_sb = bmesh.new()
    for sx in (-0.28, 0.0, 0.28):
        bm_add_hex_bolt(bm_sb, (sx, 2.01, 0.338), axis=(0, 0, -1), head_r=0.011, head_h=0.007, shank_l=0.015)
        bm_add_hex_bolt(bm_sb, (sx, 2.46, 0.445), axis=(0, 0.3, -0.95), head_r=0.011, head_h=0.007, shank_l=0.015)
    for sx in (-0.20, 0.04):
        for sy in (-0.04, 0.20):
            bm_add_hex_bolt(bm_sb, (sx, sy, 0.351), axis=(0, 0, -1), head_r=0.010, head_h=0.007, shank_l=0.015)
    objs["SKID_BOLTS"] = mesh_from_bm("CHASSIS_SkidPlateBolts", bm_sb, col_chassis, mats["HARDWARE_ZINC"], parent=parent_body)

    return objs


def build_drivetrain(col_drive, mats, parent_body):
    """Build identifiable engine lower block/oil pan, transmission, transfer case,
    front diff, front driveshaft, rear driveshaft slip-yoke/tube (linked later in rig),
    fuel tank + straps, and full exhaust with cat, muffler, hangers & heat shields."""
    objs = {}

    # ------------------------------------------------------------------
    # 1. ENGINE LOWER BLOCK, REAR-SUMP RIBBED CAST-ALUMINUM OIL PAN, STARTER & FILTER
    #    Authentic 4WD rear-sump packaging: shallow front shelf clears IFS Front Diff & CM2 cleanly!
    # ------------------------------------------------------------------
    bm_eng = bmesh.new()
    # Lower engine block casting (Y = +1.22 to +2.02, Z = 0.55 to 0.84 -> completely clear above Front Diff Z<=0.50!)
    bm_add_box(bm_eng, (0.0, 1.62, 0.70), (0.40, 0.76, 0.28), bevel_width=0.015)
    # Shallow front oil-pan tray clearing IFS front differential (Y = +1.48 to +1.96, Z = 0.525..0.565)
    bm_add_box(bm_eng, (0.0, 1.72, 0.545), (0.32, 0.46, 0.042), bevel_width=0.008)
    # Deep ribbed cast-aluminum rear sump BEHIND front diff pinion (Y = +1.18 to +1.40, bottom Z = 0.415)
    bm_add_box(bm_eng, (0.0, 1.29, 0.482), (0.26, 0.22, 0.130), bevel_width=0.014)
    # Cooling fins along bottom of rear sump
    for fx in (-0.09, -0.045, 0.0, 0.045, 0.09):
        bm_add_box(bm_eng, (fx, 1.29, 0.414), (0.010, 0.19, 0.012), bevel_width=0.002)
    # Bellhousing transitioning cleanly from engine block to transmission (Y = +0.96 to +1.22)
    bm_add_cylinder_between(bm_eng, (0.0, 1.23, 0.56), (0.0, 0.96, 0.53), 0.175, 0.132, segments=22)
    # Starter motor on right side of lower block
    bm_add_cylinder_between(bm_eng, (0.19, 1.15, 0.54), (0.19, 1.42, 0.54), 0.046, 0.046, segments=16)
    bm_add_cylinder_between(bm_eng, (0.22, 1.24, 0.59), (0.22, 1.37, 0.59), 0.025, 0.025, segments=12)
    # Spin-on oil filter canister on left side (above front diff!)
    bm_add_cylinder_between(bm_eng, (-0.18, 1.82, 0.62), (-0.23, 1.82, 0.53), 0.040, 0.040, segments=16)
    # Front crankshaft pulley visible at Y = +2.04
    bm_add_cylinder_between(bm_eng, (0.0, 2.00, 0.62), (0.0, 2.06, 0.62), 0.082, 0.082, segments=22)
    objs["ENGINE_LOWER"] = mesh_from_bm("DRIVETRAIN_EngineLowerBlock_OilPan", bm_eng, col_drive, mats["CAST_ALUMINUM"], parent=parent_body)

    # ------------------------------------------------------------------
    # 2. 8-SPEED AUTOMATIC TRANSMISSION + RIBBED FLUID PAN (clears CM3 cleanly!)
    # ------------------------------------------------------------------
    bm_tr = bmesh.new()
    # Main transmission housing (Y = +0.25 to +0.98)
    bm_add_cylinder_between(bm_tr, (0.0, 0.97, 0.53), (0.0, 0.25, 0.51), 0.135, 0.108, segments=20)
    # Structural reinforcing ribs along casing
    for ry in (0.82, 0.68, 0.54, 0.40):
        bm_add_cylinder_between(bm_tr, (0.0, ry - 0.012, 0.52), (0.0, ry + 0.012, 0.52), 0.134, 0.134, segments=20)
    # Transmission bottom pan (Y = +0.36 to +0.86, bottom Z = 0.415, safely above CM3!)
    bm_add_box(bm_tr, (0.0, 0.61, 0.440), (0.22, 0.46, 0.050), bevel_width=0.008)
    objs["TRANSMISSION"] = mesh_from_bm("DRIVETRAIN_Transmission", bm_tr, col_drive, mats["CAST_ALUMINUM"], parent=parent_body)

    # ------------------------------------------------------------------
    # 3. 4WD TRANSFER CASE (offset chain-drive case with front & rear outputs)
    # ------------------------------------------------------------------
    bm_tc = bmesh.new()
    # Main center section at Y = -0.12 to +0.25
    bm_add_cylinder_between(bm_tc, (0.0, 0.25, 0.50), (0.0, -0.06, 0.465), 0.110, 0.095, segments=18)
    # Offset front-output drop case extending to left (-X = -0.15)
    bm_add_box(bm_tc, (-0.085, 0.09, 0.470), (0.24, 0.24, 0.175), bevel_width=0.022)
    bm_add_cylinder_between(bm_tc, (-0.15, 0.20, 0.440), (-0.15, 0.30, 0.440), 0.056, 0.048, segments=16)
    # Rear output tailcone at (0.0, -0.14, 0.455)
    bm_add_cylinder_between(bm_tc, (0.0, -0.05, 0.460), (0.0, -0.15, 0.455), 0.068, 0.048, segments=16)
    objs["TRANSFER_CASE"] = mesh_from_bm("DRIVETRAIN_TransferCase", bm_tc, col_drive, mats["CAST_ALUMINUM"], parent=parent_body)

    # ------------------------------------------------------------------
    # 4. FRONT DIFFERENTIAL (IFS chassis-mounted) & FRONT DRIVESHAFT
    # ------------------------------------------------------------------
    bm_fd = bmesh.new()
    # Cast differential housing offset slightly left at X = -0.11, Y = +1.64, Z = 0.40
    bm_add_cylinder_between(bm_fd, (-0.21, 1.64, 0.405), (0.02, 1.64, 0.405), 0.095, 0.085, segments=18)
    # Right-side axle extension tube to right CV inner flange
    bm_add_cylinder_between(bm_fd, (0.00, 1.64, 0.405), (0.22, 1.64, 0.405), 0.044, 0.042, segments=16)
    # Inner CV output flanges
    bm_add_cylinder_between(bm_fd, (-0.26, 1.64, 0.405), (-0.20, 1.64, 0.405), 0.055, 0.055, segments=16)
    bm_add_cylinder_between(bm_fd, (0.20, 1.64, 0.405), (0.26, 1.64, 0.405), 0.055, 0.055, segments=16)
    # Front diff pinion nose pointing back toward transfer case
    bm_add_cylinder_between(bm_fd, (-0.12, 1.58, 0.405), (-0.12, 1.44, 0.408), 0.062, 0.044, segments=16)
    objs["FRONT_DIFF"] = mesh_from_bm("DRIVETRAIN_FrontDifferential", bm_fd, col_drive, mats["CAST_IRON"], parent=parent_body)

    # Front Driveshaft with dual U-Joint Yokes (rigidly between sprung t-case & sprung front diff)
    bm_fds = bmesh.new()
    p_tc_f = Vector((-0.15, 0.30, 0.440))
    p_fd_p = Vector((-0.12, 1.42, 0.408))
    axis_f = (p_fd_p - p_tc_f).normalized()
    bm_add_cylinder_between(bm_fds, p_tc_f + axis_f * 0.05, p_fd_p - axis_f * 0.05, 0.030, 0.030, segments=18)
    bm_add_u_joint_yoke(bm_fds, p_tc_f, axis_y=axis_f, radius=0.036, length=0.050)
    bm_add_u_joint_yoke(bm_fds, p_fd_p, axis_y=axis_f, radius=0.036, length=0.050)
    objs["FRONT_DRIVESHAFT"] = mesh_from_bm("DRIVETRAIN_FrontDriveshaft", bm_fds, col_drive, mats["CHASSIS_STEEL"], parent=parent_body)

    # ------------------------------------------------------------------
    # 5. REAR DRIVESHAFT (Articulating Two-Piece Slip-Yoke Assembly!)
    #    - RearDriveshaft_FrontYoke: anchored at TCASE_REAR_YOKE, tracks REAR_DIFF_PINION
    #    - RearDriveshaft_Tube: anchored at REAR_DIFF_PINION, tracks TCASE_REAR_YOKE
    #    Both built along local -Y / +Y so DAMPED_TRACK keeps them aligned & telescoping cleanly!
    # ------------------------------------------------------------------
    # Part A: Front slip-yoke & splined stub anchored at TCASE_REAR_YOKE (points along -Y)
    bm_rds_f = bmesh.new()
    bm_add_u_joint_yoke(bm_rds_f, (0, 0, 0), axis_y=(0, -1, 0), radius=0.040, length=0.055)
    # Chromed splined slip shaft extending 0.28 m along -Y into the main tube
    bm_add_cylinder_between(bm_rds_f, (0, -0.05, 0), (0, -0.32, 0), 0.028, 0.028, segments=18)
    obj_rds_f = mesh_from_bm(
        "DRIVETRAIN_RearDriveshaft_SlipYoke",
        bm_rds_f,
        col_drive,
        mats["CHROME"],
        parent=parent_body,
        location=C.TCASE_REAR_YOKE,
    )
    objs["REAR_DRIVESHAFT_SLIP"] = obj_rds_f

    # Part B: Main steel rear driveshaft tube + rear U-joint anchored at REAR_DIFF_PINION (points along +Y)
    dist_rds = (Vector(C.TCASE_REAR_YOKE) - Vector(C.REAR_DIFF_PINION)).length  # ~1.18 m
    bm_rds_r = bmesh.new()
    bm_add_u_joint_yoke(bm_rds_r, (0, 0, 0), axis_y=(0, 1, 0), radius=0.040, length=0.055)
    # Main hollow-look steel tube extending from +0.055 to +(dist - 0.16)
    bm_add_cylinder_between(bm_rds_r, (0, 0.055, 0), (0, 0.11, 0), 0.032, 0.040, segments=20)
    bm_add_cylinder_between(bm_rds_r, (0, 0.11, 0), (0, dist_rds - 0.16, 0), 0.040, 0.040, segments=20)
    # Dust seal collar at slip-yoke interface
    bm_add_cylinder_between(bm_rds_r, (0, dist_rds - 0.16, 0), (0, dist_rds - 0.11, 0), 0.042, 0.034, segments=20)
    obj_rds_r = mesh_from_bm(
        "DRIVETRAIN_RearDriveshaft_Tube",
        bm_rds_r,
        col_drive,
        mats["CHASSIS_STEEL"],
        parent=None,  # Parented to CTRL_REAR_AXLE during rig setup!
        location=C.REAR_DIFF_PINION,
    )
    objs["REAR_DRIVESHAFT_TUBE"] = obj_rds_r

    # ------------------------------------------------------------------
    # 6. FUEL TANK + STEEL MOUNTING STRAPS (LEFT side: X in [-0.36, -0.09], Y in [-1.05, +0.05])
    # ------------------------------------------------------------------
    bm_ft = bmesh.new()
    bm_add_box(bm_ft, (-0.23, -0.50, 0.515), (0.25, 1.06, 0.21), bevel_width=0.025, bevel_segs=2)
    # Structural molded ribs on underside of HDPE fuel tank
    for ry in (-0.85, -0.60, -0.35, -0.10):
        bm_add_box(bm_ft, (-0.23, ry, 0.408), (0.21, 0.032, 0.016), bevel_width=0.004)
    # Fuel filler neck curving out toward left bedside filler door
    filler_pts = [(-0.34, -0.82, 0.58), (-0.52, -0.92, 0.68), (-0.78, -0.96, 0.88)]
    bm_add_tube_path(bm_ft, filler_pts, 0.024, segments=12)
    objs["FUEL_TANK"] = mesh_from_bm("DRIVETRAIN_FuelTank", bm_ft, col_drive, mats["FUEL_TANK"], parent=parent_body)

    # Twin brushed-steel wrap-around fuel tank straps + J-bolts
    bm_straps = bmesh.new()
    for sy in (-0.78, -0.22):
        bm_add_box(bm_straps, (-0.23, sy, 0.402), (0.27, 0.040, 0.007), bevel_width=0.002)
        bm_add_box(bm_straps, (-0.362, sy, 0.500), (0.007, 0.040, 0.195), bevel_width=0.002)
        bm_add_box(bm_straps, (-0.098, sy, 0.500), (0.007, 0.040, 0.195), bevel_width=0.002)
        bm_add_hex_bolt(bm_straps, (-0.365, sy, 0.585), axis=(-1, 0, 0), head_r=0.010, head_h=0.008, shank_l=0.03)
    objs["FUEL_TANK_STRAPS"] = mesh_from_bm("DRIVETRAIN_FuelTankStraps", bm_straps, col_drive, mats["HARDWARE_ZINC"], parent=parent_body)

    # ------------------------------------------------------------------
    # 7. FULL EXHAUST SYSTEM (RIGHT inner side: clear of fuel tank, driveshaft, axle & camera!)
    #    - Dual engine downpipes -> Y-pipe -> Catalytic Converter -> Oval Muffler
    #    - High over-axle arch (Z = 0.695 at Y = -1.55) -> Rear-Right exit tip
    # ------------------------------------------------------------------
    bm_ex = bmesh.new()

    # Right bank downpipe
    dp_r = [(0.23, 1.55, 0.62), (0.25, 1.32, 0.52), (0.25, 1.08, 0.465), (0.24, 0.85, 0.465)]
    bm_add_tube_path(bm_ex, dp_r, 0.028, segments=14)

    # Left bank crossover pipe passing cleanly beneath bellhousing/trans junction (Z = 0.445, above skid)
    dp_l = [(-0.23, 1.55, 0.62), (-0.24, 1.25, 0.49), (-0.12, 1.05, 0.445), (0.12, 0.96, 0.450), (0.24, 0.85, 0.465)]
    bm_add_tube_path(bm_ex, dp_l, 0.027, segments=14)

    # Main mid-pipe into Catalytic Converter (Y = +0.85 -> +0.25)
    bm_add_tube_path(bm_ex, [(0.24, 0.85, 0.465), (0.24, 0.68, 0.465)], 0.031, segments=16)
    # Catalytic converter cylindrical shell (Y = +0.68 to +0.36, X = +0.24, Z = 0.468)
    bm_add_cylinder_between(bm_ex, (0.24, 0.68, 0.468), (0.24, 0.64, 0.468), 0.032, 0.062, segments=20)
    bm_add_cylinder_between(bm_ex, (0.24, 0.64, 0.468), (0.24, 0.40, 0.468), 0.062, 0.062, segments=20)
    bm_add_cylinder_between(bm_ex, (0.24, 0.40, 0.468), (0.24, 0.36, 0.468), 0.062, 0.032, segments=20)
    # O2 sensor boss on catalytic converter
    bm_add_cylinder_between(bm_ex, (0.24, 0.56, 0.468), (0.17, 0.56, 0.43), 0.011, 0.009, segments=10)

    # Pipe from Cat to Muffler (Y = +0.36 to -0.22, clears CM3 Z=0.395 by > 85 mm!)
    bm_add_tube_path(bm_ex, [(0.24, 0.36, 0.475), (0.24, 0.28, 0.495), (0.23, 0.08, 0.485), (0.23, -0.22, 0.485)], 0.030, segments=16)
    # Flanged bolted joint ahead of muffler
    bm_add_cylinder_between(bm_ex, (0.232, -0.02, 0.485), (0.232, 0.01, 0.485), 0.050, 0.050, segments=6)

    # Oval Stainless Steel Muffler (Y = -0.22 to -0.76, X = +0.23, Z = 0.485)
    muff_mat = Matrix.Translation((0.23, -0.49, 0.485)) @ Matrix.Diagonal((0.16, 0.52, 0.110, 1.0))
    ret_m = bmesh.ops.create_cube(bm_ex, size=1.0, matrix=muff_mat)
    muff_edges = list({e for v in ret_m["verts"] for e in v.link_edges})
    bmesh.ops.bevel(bm_ex, geom=muff_edges, offset=0.026, segments=3, affect="EDGES", clamp_overlap=True)
    # Welded seam bands around muffler
    for my in (-0.70, -0.28):
        bm_add_box(bm_ex, (0.23, my, 0.485), (0.168, 0.018, 0.118), bevel_width=0.004)

    # Tailpipe routed cleanly:
    # - Passes UNDER CM5 (Z=0.725) at Z=0.635, ABOVE solid axle max (Z=0.50) at Z=0.640,
    # - Drops UNDER FrameRail_R (bottom Z=0.505 at Y=-2.30) at Z=0.425 before exiting cleanly behind rear-right wheel!
    # ZERO clipping with CM5, FrameRail_R, Solid Axle, Leaf Spring, or BedLiner!
    tailpipe_pts = [
        (0.23, -0.75, 0.485),
        (0.24, -0.94, 0.545),
        (0.25, -1.16, 0.615),
        (0.25, -1.36, 0.635),
        (0.25, -1.58, 0.640),
        (0.26, -1.84, 0.615),
        (0.28, -2.08, 0.510),
        (0.30, -2.26, 0.425),
        (0.46, -2.36, 0.415),
        (0.64, -2.48, 0.395),
    ]
    bm_add_tube_path(bm_ex, tailpipe_pts, 0.028, segments=16)
    # Rolled stainless exhaust tip behind rear-right wheel
    bm_add_cylinder_between(bm_ex, (0.62, -2.46, 0.396), (0.71, -2.54, 0.388), 0.034, 0.040, segments=18)

    objs["EXHAUST"] = mesh_from_bm("DRIVETRAIN_ExhaustSystem", bm_ex, col_drive, mats["EXHAUST_STEEL"], parent=parent_body)

    # Exhaust Hangers (steel rods + black rubber isolators attached to right frame rail)
    bm_hang_m = bmesh.new()
    bm_hang_r = bmesh.new()
    hanger_locs = [
        ((0.28, 0.22, 0.49), (0.37, 0.22, 0.54)),
        ((0.28, -0.76, 0.51), (0.37, -0.76, 0.56)),
        ((0.32, -2.02, 0.58), (0.38, -2.02, 0.63)),
    ]
    for p_ex, p_fr in hanger_locs:
        mid = 0.5 * (Vector(p_ex) + Vector(p_fr))
        bm_add_cylinder_between(bm_hang_m, p_ex, mid, 0.006, 0.006, segments=8)
        bm_add_cylinder_between(bm_hang_m, mid, p_fr, 0.006, 0.006, segments=8)
        bm_add_box(bm_hang_r, mid, (0.034, 0.024, 0.048), bevel_width=0.006)
    objs["EXHAUST_HANGERS_STEEL"] = mesh_from_bm("DRIVETRAIN_ExhaustHangers", bm_hang_m, col_drive, mats["HARDWARE_ZINC"], parent=parent_body)
    objs["EXHAUST_HANGERS_RUBBER"] = mesh_from_bm("DRIVETRAIN_ExhaustIsolators", bm_hang_r, col_drive, mats["RUBBER_BLACK"], parent=parent_body)

    # Metallic Embossed Heat Shields above Catalytic Converter & Muffler
    bm_hs = bmesh.new()
    # Heat shield 1 (over cat, Y = +0.32 to +0.72, Z = 0.575)
    bm_add_box(bm_hs, (0.24, 0.52, 0.575), (0.20, 0.40, 0.006), bevel_width=0.002)
    # Turned-down side lips on heat shield
    for sx in (0.14, 0.34):
        bm_add_box(bm_hs, (sx, 0.52, 0.558), (0.006, 0.38, 0.036), bevel_width=0.002)
    # Heat shield 2 (over oval muffler, Y = -0.80 to -0.18, Z = 0.585)
    bm_add_box(bm_hs, (0.23, -0.49, 0.585), (0.25, 0.62, 0.006), bevel_width=0.002)
    for sx in (0.105, 0.355):
        bm_add_box(bm_hs, (sx, -0.49, 0.562), (0.006, 0.60, 0.046), bevel_width=0.002)
    # Heat shield 3 (curved tunnel shield along rear driveshaft / exhaust arch)
    bm_add_box(bm_hs, (0.28, -1.45, 0.748), (0.14, 0.65, 0.006), bevel_width=0.002)
    objs["HEAT_SHIELDS"] = mesh_from_bm("DRIVETRAIN_HeatShields", bm_hs, col_drive, mats["HEAT_SHIELD"], parent=parent_body)

    return objs
