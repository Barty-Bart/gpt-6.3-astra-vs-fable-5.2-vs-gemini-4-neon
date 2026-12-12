"""Build FRONT_SUSPENSION (double wishbones, coil-overs, sway bar, steering rack, tie rods,
knuckles, CV shafts, front brakes) and REAR_SUSPENSION (solid rear axle + differential,
flexing multi-leaf springs with Shape Keys, pivoting shackles, U-bolts, bump stops,
separate angled telescoping shock absorbers, rear brakes & flexible brake hoses)."""

import math
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

from . import config as C
from .geometry_utils import (
    assign_material,
    bm_add_box,
    bm_add_cylinder_between,
    bm_add_hex_bolt,
    bm_add_tube_path,
    mesh_from_bm,
)


def _create_brake_rotor_bm(radius=0.165, thickness=0.028, hat_r=0.082):
    """Build a realistic vented brake rotor disc centered at local origin (axis along X)."""
    bm = bmesh.new()
    # Outer & inner friction rings with central ventilation gap
    bm_add_cylinder_between(bm, (-0.5 * thickness, 0, 0), (-0.15 * thickness, 0, 0), radius, radius, segments=32)
    bm_add_cylinder_between(bm, (0.15 * thickness, 0, 0), (0.5 * thickness, 0, 0), radius, radius, segments=32)
    # Internal cooling vanes (16 radial vanes visible at rotor edge)
    for i in range(16):
        ang = 2.0 * math.pi * i / 16.0
        p0 = Vector((0.0, (hat_r + 0.005) * math.cos(ang), (hat_r + 0.005) * math.sin(ang)))
        p1 = Vector((0.0, (radius - 0.004) * math.cos(ang), (radius - 0.004) * math.sin(ang)))
        bm_add_cylinder_between(bm, p0, p1, 0.0045, 0.0045, segments=6)
    # Central hub hat
    bm_add_cylinder_between(bm, (-0.025, 0, 0), (0.032, 0, 0), hat_r, hat_r * 0.94, segments=24)
    # 6 wheel lug studs around bolt circle
    for i in range(6):
        ang = 2.0 * math.pi * i / 6.0
        sy = 0.058 * math.cos(ang)
        sz = 0.058 * math.sin(ang)
        bm_add_cylinder_between(bm, (0.0, sy, sz), (0.044, sy, sz), 0.006, 0.006, segments=8)
    return bm


def _create_brake_caliper_and_shield_bm(side, rotor_r=0.165, y_angle_deg=-25.0):
    """Build a true 3D C-shaped multi-piston brake caliper (with open rotor slot -> zero clipping!)
    and inboard dust shield around local origin (wheel hub center)."""
    bm_cal = bmesh.new()
    bm_sh = bmesh.new()
    ang = math.radians(y_angle_deg)
    ca, sa = math.cos(ang), math.sin(ang)
    rot_e = Euler((ang, 0, 0))
    # Radial center of caliper cheeks straddling rotor (rotor thickness = 0.028 -> +/-0.014; slot = +/-0.018!)
    r_pad = rotor_r - 0.028
    r_bridge = rotor_r + 0.016  # Bridge arches cleanly OUTSIDE rotor outer diameter!
    # Inboard piston housing (x in [-0.056, -0.019] for side=+1)
    bm_add_box(bm_cal, (-side * 0.038, r_pad * ca, r_pad * sa), (0.036, 0.068, 0.118), rot_euler=rot_e, bevel_width=0.006)
    # Outboard caliper jaw (x in [+0.019, +0.045] for side=+1)
    bm_add_box(bm_cal, (+side * 0.032, r_pad * ca, r_pad * sa), (0.024, 0.062, 0.106), rot_euler=rot_e, bevel_width=0.005)
    # Outer caliper bridge arching cleanly OVER the rotor outer edge (r_bridge > rotor_r + 0.004!)
    bm_add_box(bm_cal, (-side * 0.004, r_bridge * ca, r_bridge * sa), (0.094, 0.024, 0.116), rot_euler=rot_e, bevel_width=0.005)
    # Stamped steel dust shield strictly inboard of rotor (rotor inner face = -0.014 -> shield at -0.028..-0.023)
    bm_add_cylinder_between(bm_sh, (-side * 0.030, 0, 0), (-side * 0.024, 0, 0), rotor_r + 0.008, rotor_r + 0.008, segments=28)
    return bm_cal, bm_sh


def _build_helical_spring_mesh(name, col, mat, radius=0.054, wire_r=0.0085, rest_len=0.255, turns=7.5, parent=None, location=(0, 0, 0)):
    """Build a true 3D helical coil spring along local -Z with a Compress shape key (zero wire thickness distortion!)."""
    n_steps = int(turns * 18)
    n_seg = 10

    def sample_helix_verts(length):
        pts = []
        for i in range(n_steps + 1):
            u = i / float(n_steps)
            ang = 2.0 * math.pi * turns * u
            # Flatten end coils slightly for realistic spring seats
            z_u = u * u * (3.0 - 2.0 * u) * 0.12 + u * 0.88
            z = -0.025 - z_u * length
            pts.append(Vector((radius * math.cos(ang), radius * math.sin(ang), z)))
        verts_pos = []
        for i, p in enumerate(pts):
            if i == 0:
                t = (pts[1] - pts[0]).normalized()
            elif i == len(pts) - 1:
                t = (pts[-1] - pts[-2]).normalized()
            else:
                t = (pts[i + 1] - pts[i - 1]).normalized()
            n = Vector((p.x, p.y, 0.0))
            if n.length < 1e-6:
                n = Vector((1, 0, 0))
            else:
                n.normalize()
            b = t.cross(n).normalized()
            n = b.cross(t).normalized()
            for s in range(n_seg):
                a = 2.0 * math.pi * s / n_seg
                verts_pos.append(p + (math.cos(a) * n + math.sin(a) * b) * wire_r)
        return verts_pos

    # Build topology in bmesh at rest length
    bm = bmesh.new()
    base_pos = sample_helix_verts(rest_len)
    rings = []
    for i in range(n_steps + 1):
        ring = [bm.verts.new(base_pos[i * n_seg + s]) for s in range(n_seg)]
        rings.append(ring)
    for i in range(n_steps):
        rA, rB = rings[i], rings[i + 1]
        for s in range(n_seg):
            sn = (s + 1) % n_seg
            bm.faces.new((rA[s], rA[sn], rB[sn], rB[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])

    obj = mesh_from_bm(name, bm, col, mat, smooth=True, edge_split_deg=None, parent=parent, location=location)

    # Add Basis + Compress + Droop shape keys
    sk_basis = obj.shape_key_add(name="Basis", from_mix=False)
    sk_comp = obj.shape_key_add(name="Compress", from_mix=False)
    comp_pos = sample_helix_verts(rest_len - 0.080)
    for idx, co in enumerate(comp_pos):
        sk_comp.data[idx].co = co
    sk_droop = obj.shape_key_add(name="Droop", from_mix=False)
    droop_pos = sample_helix_verts(rest_len + 0.075)
    for idx, co in enumerate(droop_pos):
        sk_droop.data[idx].co = co

    return obj


def _build_leaf_spring_mesh(name, side, col, mat_leaf, mat_clip, parent_body):
    """
    Build a hero-detail 4-leaf progressive multi-leaf spring pack (with rolled front/rear eyes,
    rubber bushings, and rebound clips) + exact arc-length-preserving elastic Shape Keys!
    Built in CTRL_CHASSIS_BODY local space at X = side * LEAF_X.
    """
    x_center = side * C.LEAF_X
    y_front = C.LEAF_Y_FRONT    # -0.95 (fixed front eye)
    y_rear0 = C.LEAF_Y_REAR     # -2.15 (rear shackle eye at rest)
    y_mid = C.Y_REAR            # -1.55 (center over axle)
    z_front = C.LEAF_Z_FRONT    # 0.525
    z_rear0 = C.LEAF_Z_REAR_PIVOT - C.LEAF_SHACKLE_LEN  # 0.445
    z_mid0 = C.LEAF_Z_MID_REST  # 0.458
    width = 0.064
    thick = 0.0105              # 10.5 mm thick tempered steel leaf blade
    step = thick + 0.0012
    n_seg_y = 26

    # Main leaf is at z_off = 0 (rolled eyes sit DEAD CENTER on front hanger bolt & lower shackle bolt!).
    # The 3 progressively shorter graduated leaves stack cleanly underneath main leaf down to the axle perch!
    # Main leaf center height at rest = LEAF_Z_MID_REST + 3*step (~0.493 m), bottom of leaf 4 sits on axle perch (0.458 m).
    z_mid_main0 = z_mid0 + 3.0 * step
    leaves_spec = [
        (1.00, 0.0, True),          # Main leaf (full length + rolled eyes aligned to bolts!)
        (0.84, -1.0 * step, False), # 2nd leaf
        (0.64, -2.0 * step, False), # 3rd leaf
        (0.42, -3.0 * step, False), # 4th bottom overload/helper leaf
    ]

    def eval_leaf_centerline(u, dz):
        """
        Evaluate (y, z) along the main leaf for parameter u in [0, 1] (0 = front eye, 0.5 = axle, 1 = rear eye)
        for vertical center deflection dz (m, positive = bump compression upward!).
        Front eye (u=0) stays strictly pinned at (y_front, z_front).
        Rear eye (u=1) moves along the exact rear shackle arc!
        """
        sh_ang = C.leaf_spring_shackle_angle(dz)
        # Rear eye position on shackle arc (pivot at y_rear0, LEAF_Z_REAR_PIVOT)
        y_rear = y_rear0 + C.LEAF_SHACKLE_LEN * math.sin(sh_ang)
        z_rear = C.LEAF_Z_REAR_PIVOT - C.LEAF_SHACKLE_LEN * math.cos(sh_ang)

        # Center point over axle moves by +dz
        z_mid = z_mid_main0 + dz

        # Linear chord interpolation from front eye to rear eye
        y = y_front + u * (y_rear - y_front)
        z_chord = z_front + u * (z_rear - z_front)

        # Parabolic arch sag relative to chord: at u=0.5, z_mid_chord = 0.5*(z_front + z_rear)
        z_chord_mid = 0.5 * (z_front + z_rear)
        sag = z_mid - z_chord_mid  # slight downward arch at rest, visibly flattens/inverts at +dz!
        arch = 4.0 * u * (1.0 - u)
        z = z_chord + sag * arch
        return y, z

    def eval_leaf_tangent_normal(u, dz):
        eps = 0.004
        u0 = max(0.0, u - eps)
        u1 = min(1.0, u + eps)
        y0, z0 = eval_leaf_centerline(u0, dz)
        y1, z1 = eval_leaf_centerline(u1, dz)
        t = Vector((0.0, y1 - y0, z1 - z0)).normalized()
        # Normal pointing generally +Z
        n = Vector((0.0, t.z, -t.y))
        if n.z < 0:
            n = -n
        return t, n

    # Build vertices systematically and record vertex generators for exact Shape Keys!
    bm = bmesh.new()
    vert_specs = []  # List of callbacks/tuples to recompute exact position for any dz!

    hw = 0.5 * width
    # Build each of the 4 leaves
    for leaf_idx, (span_frac, z_off, has_eyes) in enumerate(leaves_spec):
        u_start = 0.5 - 0.5 * span_frac
        u_end = 0.5 + 0.5 * span_frac
        n_steps = max(10, int(n_seg_y * span_frac))
        rings = []
        for i in range(n_steps + 1):
            u = u_start + (u_end - u_start) * (i / float(n_steps))
            # Slight taper at ends of lower leaves for realistic forged tips
            taper = 1.0
            if not has_eyes and (i == 0 or i == n_steps):
                taper = 0.55
            y0, z0 = eval_leaf_centerline(u, 0.0)
            _, n0 = eval_leaf_tangent_normal(u, 0.0)
            ring = []
            for sx, sz_local in ((-hw, 0.0), (hw, 0.0), (hw, thick * taper), (-hw, thick * taper)):
                p = Vector((x_center + sx, y0, z0)) + n0 * (z_off + sz_local)
                v = bm.verts.new(p)
                ring.append(v)
                vert_specs.append(("leaf", u, sx, z_off + sz_local))
            rings.append(ring)

        for i in range(len(rings) - 1):
            rA, rB = rings[i], rings[i + 1]
            for s in range(4):
                sn = (s + 1) % 4
                bm.faces.new((rA[s], rA[sn], rB[sn], rB[s]))
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

        # Rolled spring eyes at u=0 (front) and u=1 (rear) on main leaf
        if has_eyes:
            eye_r_out = 0.028
            eye_r_in = 0.015
            n_eye = 16
            for eye_u in (0.0, 1.0):
                yc, zc = eval_leaf_centerline(eye_u, 0.0)
                center_eye_off = 0.0  # Dead-centered on hanger & shackle pivot bolts!
                # Build outer + inner cylinder rings along X
                r_rings = []
                for sx in (-hw, hw):
                    ring_o = []
                    ring_i = []
                    for s in range(n_eye):
                        ang = 2.0 * math.pi * s / n_eye
                        dy_e = math.cos(ang)
                        dz_e = math.sin(ang)
                        po = Vector((x_center + sx, yc + eye_r_out * dy_e, zc + center_eye_off + eye_r_out * dz_e))
                        pi = Vector((x_center + sx, yc + eye_r_in * dy_e, zc + center_eye_off + eye_r_in * dz_e))
                        ring_o.append(bm.verts.new(po))
                        vert_specs.append(("eye", eye_u, sx, eye_r_out * dy_e, center_eye_off + eye_r_out * dz_e))
                        ring_i.append(bm.verts.new(pi))
                        vert_specs.append(("eye", eye_u, sx, eye_r_in * dy_e, center_eye_off + eye_r_in * dz_e))
                    r_rings.append((ring_o, ring_i))
                # Connect outer, inner, and side faces
                ro0, ri0 = r_rings[0]
                ro1, ri1 = r_rings[1]
                for s in range(n_eye):
                    sn = (s + 1) % n_eye
                    bm.faces.new((ro0[s], ro0[sn], ro1[sn], ro1[s]))
                    bm.faces.new((ri1[s], ri1[sn], ri0[sn], ri0[s]))
                    bm.faces.new((ro0[s], ri0[s], ri0[sn], ro0[sn]))
                    bm.faces.new((ro1[sn], ri1[sn], ri1[s], ro1[s]))

    # Add 2 steel rebound alignment clips straddling the leaf pack at u = 0.25 and u = 0.75
    clip_hw = hw + 0.008
    clip_hl = 0.016
    clip_z_bot = -2.2 * step
    clip_z_top = thick + 0.008
    clip_faces_start = len(bm.faces)
    for clip_u in (0.25, 0.75):
        yc, zc = eval_leaf_centerline(clip_u, 0.0)
        tc, nc = eval_leaf_tangent_normal(clip_u, 0.0)
        # Rectangular U-strap clip around leaf pack
        corners = [
            (-clip_hw, -clip_hl, clip_z_bot),
            (clip_hw, -clip_hl, clip_z_bot),
            (clip_hw, -clip_hl, clip_z_top),
            (-clip_hw, -clip_hl, clip_z_top),
            (-clip_hw, clip_hl, clip_z_bot),
            (clip_hw, clip_hl, clip_z_bot),
            (clip_hw, clip_hl, clip_z_top),
            (-clip_hw, clip_hl, clip_z_top),
        ]
        cv = []
        for sx, sl, sn_off in corners:
            p = Vector((x_center + sx, yc, zc)) + tc * sl + nc * sn_off
            cv.append(bm.verts.new(p))
            vert_specs.append(("clip", clip_u, sx, sl, sn_off))
        for f_idx in (
            (0, 1, 2, 3), (7, 6, 5, 4),
            (0, 4, 5, 1), (1, 5, 6, 2),
            (2, 6, 7, 3), (3, 7, 4, 0),
        ):
            f = bm.faces.new(tuple(cv[k] for k in f_idx))
            f.material_index = 1

    # Convert to mesh with 2 material slots (0=LEAF_SPRING, 1=HARDWARE_ZINC for clips)
    obj = mesh_from_bm(name, bm, col, mat_leaf, smooth=True, edge_split_deg=35.0, parent=parent_body)
    obj.data.materials.append(mat_clip)

    def eval_all_verts(dz):
        coords = []
        for spec in vert_specs:
            kind = spec[0]
            if kind == "leaf":
                _, u, sx, n_off = spec
                y, z = eval_leaf_centerline(u, dz)
                _, n = eval_leaf_tangent_normal(u, dz)
                coords.append(Vector((x_center + sx, y, z)) + n * n_off)
            elif kind == "eye":
                _, eu, sx, dy_e, dz_e = spec
                y, z = eval_leaf_centerline(eu, dz)
                coords.append(Vector((x_center + sx, y + dy_e, z + dz_e)))
            else:  # clip
                _, cu, sx, sl, sn_off = spec
                y, z = eval_leaf_centerline(cu, dz)
                t, n = eval_leaf_tangent_normal(cu, dz)
                coords.append(Vector((x_center + sx, y, z)) + t * sl + n * sn_off)
        return coords

    # Shape Keys: Basis (dz=0), Flex_Compress (dz=+LEAF_FLEX_RANGE), Flex_Droop (dz=-LEAF_FLEX_RANGE)
    obj.shape_key_add(name="Basis", from_mix=False)
    sk_comp = obj.shape_key_add(name="Flex_Compress", from_mix=False)
    for idx, co in enumerate(eval_all_verts(+C.LEAF_FLEX_RANGE)):
        sk_comp.data[idx].co = co
    sk_droop = obj.shape_key_add(name="Flex_Droop", from_mix=False)
    for idx, co in enumerate(eval_all_verts(-C.LEAF_FLEX_RANGE)):
        sk_droop.data[idx].co = co

    return obj


def build_front_suspension(col_front, mats, parent_body, wheel_ctrls, wheel_spins, steering_ctrl):
    """Build complete independent double-wishbone front suspension, steering, coil-overs, CV axles & brakes."""
    objs = {}

    # ------------------------------------------------------------------
    # 1. STEERING RACK & PINION + SWAY BAR (Chassis-mounted, cleanly ahead of CM2 & LCA cradles!)
    # ------------------------------------------------------------------
    bm_rack = bmesh.new()
    # Main aluminum rack tube at Y = +1.895, Z = 0.365 (cleanly forward of LCA front cradle Y=1.854!)
    bm_add_cylinder_between(bm_rack, (-0.33, 1.895, 0.365), (0.33, 1.895, 0.365), 0.025, 0.025, segments=18)
    # Pinion gear housing on left-of-center + steering input shaft heading up toward firewall
    bm_add_cylinder_between(bm_rack, (-0.18, 1.895, 0.365), (-0.24, 1.68, 0.58), 0.032, 0.022, segments=16)
    bm_add_cylinder_between(bm_rack, (-0.24, 1.68, 0.58), (-0.34, 1.25, 0.92), 0.014, 0.014, segments=12)
    # Mounting clamps cleanly ahead of CM2
    for sx in (-0.22, 0.22):
        bm_add_box(bm_rack, (sx, 1.882, 0.365), (0.042, 0.048, 0.058), bevel_width=0.004)
    objs["STEERING_RACK"] = mesh_from_bm("FRONT_SteeringRack", bm_rack, col_front, mats["CAST_ALUMINUM"], parent=parent_body)

    # Rubber rack bellows boots
    bm_boots = bmesh.new()
    for side in (-1, 1):
        for k in range(5):
            x0 = side * (0.32 + k * 0.020)
            x1 = side * (0.32 + (k + 1) * 0.020)
            r = 0.026 if k % 2 == 0 else 0.019
            bm_add_cylinder_between(bm_boots, (x0, 1.895, 0.365), (x1, 1.895, 0.365), r, 0.022, segments=14)
    objs["STEERING_BOOTS"] = mesh_from_bm("FRONT_SteeringRackBoots", bm_boots, col_front, mats["RUBBER_BLACK"], parent=parent_body)

    # Front Sway Bar (Anti-Roll Bar) + rubber frame bushings + vertical end links
    bm_sway = bmesh.new()
    sway_pts = [
        (-0.56, 1.74, 0.345),
        (-0.52, 1.94, 0.375),
        (-0.34, 1.96, 0.375),
        (0.34, 1.96, 0.375),
        (0.52, 1.94, 0.375),
        (0.56, 1.74, 0.345),
    ]
    bm_add_tube_path(bm_sway, sway_pts, 0.015, segments=12)
    # Sway bar end-links down toward LCAs
    for side in (-1, 1):
        bm_add_cylinder_between(bm_sway, (side * 0.56, 1.74, 0.345), (side * 0.55, 1.74, 0.315), 0.008, 0.008, segments=10)
    objs["SWAY_BAR"] = mesh_from_bm("FRONT_SwayBar", bm_sway, col_front, mats["CHASSIS_STEEL"], parent=parent_body)

    # ------------------------------------------------------------------
    # 2. PER-SIDE DOUBLE WISHBONES, KNUCKLES, COIL-OVERS, TIE RODS, CV & BRAKES
    # ------------------------------------------------------------------
    for side, tag in ((-1, "L"), (1, "R")):
        w_ctrl = wheel_ctrls[f"F{tag}"]
        w_spin = wheel_spins[f"F{tag}"]

        # Steering Knuckle parented to w_ctrl (at local origin of wheel hub: (+/-0.80, Y_FRONT, R_TIRE))
        knuckle_pivot = bpy.data.objects.new(f"FRONT_KnucklePivot_{tag}", None)
        knuckle_pivot.empty_display_type = "PLAIN_AXES"
        knuckle_pivot.empty_display_size = 0.08
        col_front.objects.link(knuckle_pivot)
        knuckle_pivot.parent = w_ctrl
        knuckle_pivot.location = (0, 0, 0)
        # Copy Z steering rotation from CTRL_STEERING
        c_st = knuckle_pivot.constraints.new("COPY_ROTATION")
        c_st.target = steering_ctrl
        c_st.use_x = False
        c_st.use_y = False
        c_st.use_z = True
        c_st.target_space = "LOCAL"
        c_st.owner_space = "LOCAL"
        objs[f"KNUCKLE_PIVOT_{tag}"] = knuckle_pivot

        # Re-parent wheel spin to knuckle_pivot so steering steers the front wheel cleanly!
        w_spin.parent = knuckle_pivot
        w_spin.location = (0, 0, 0)

        # Steering Knuckle / Upright 3D mesh (in knuckle_pivot local space, hub at 0,0,0)
        # Hub is at X = side*0.80, so inboard ball joints sit around X_local = -side*0.16..-0.18
        bm_kn = bmesh.new()
        bm_add_cylinder_between(bm_kn, (-side * 0.16, 0, 0), (-side * 0.06, 0, 0), 0.068, 0.064, segments=18)
        # Lower upright arm down to lower ball joint (-side*0.16, 0, -0.105)
        bm_add_cylinder_between(bm_kn, (-side * 0.13, 0, -0.02), (-side * 0.16, 0, -0.105), 0.032, 0.026, segments=14)
        bm_add_cylinder_between(bm_kn, (-side * 0.16, 0, -0.120), (-side * 0.16, 0, -0.090), 0.024, 0.024, segments=14)
        # Upper upright arm curving up to upper ball joint (-side*0.18, 0, +0.135)
        bm_add_tube_path(
            bm_kn,
            [(-side * 0.13, 0, 0.02), (-side * 0.17, 0, 0.08), (-side * 0.18, 0, 0.135)],
            0.024,
            segments=12,
        )
        # Steering arm projecting forward to tie-rod end (-side*0.17, +0.15, -0.045)
        bm_add_cylinder_between(bm_kn, (-side * 0.13, 0.02, -0.025), (-side * 0.17, 0.155, -0.045), 0.018, 0.015, segments=12)
        objs[f"KNUCKLE_{tag}"] = mesh_from_bm(f"FRONT_SteeringKnuckle_{tag}", bm_kn, col_front, mats["CAST_ALUMINUM"], parent=knuckle_pivot)

        # Ball-joint & tie-rod target empties on knuckle_pivot for exact linkage tracking!
        lca_target = bpy.data.objects.new(f"FRONT_LCA_Target_{tag}", None)
        lca_target.empty_display_size = 0.03
        col_front.objects.link(lca_target)
        lca_target.parent = knuckle_pivot
        lca_target.location = (-side * 0.16, 0.0, -0.105)

        uca_target = bpy.data.objects.new(f"FRONT_UCA_Target_{tag}", None)
        uca_target.empty_display_size = 0.03
        col_front.objects.link(uca_target)
        uca_target.parent = knuckle_pivot
        uca_target.location = (-side * 0.18, 0.0, 0.135)

        tie_target = bpy.data.objects.new(f"FRONT_TieRod_Target_{tag}", None)
        tie_target.empty_display_size = 0.03
        col_front.objects.link(tie_target)
        tie_target.parent = knuckle_pivot
        tie_target.location = (-side * 0.17, 0.155, -0.045)

        # Front Brake Rotor (spinning with wheel!) at X_local = -side * 0.145
        bm_rot = _create_brake_rotor_bm(radius=0.168, thickness=0.028)
        objs[f"FRONT_ROTOR_{tag}"] = mesh_from_bm(
            f"FRONT_BrakeRotor_{tag}", bm_rot, col_front, mats["BRAKE_DISC"], parent=w_spin, location=(-side * 0.145, 0, 0)
        )

        # Front Brake Caliper & Dust Shield (non-spinning, on knuckle_pivot!)
        bm_cal, bm_sh = _create_brake_caliper_and_shield_bm(side, rotor_r=0.168, y_angle_deg=-155.0)
        objs[f"FRONT_CALIPER_{tag}"] = mesh_from_bm(
            f"FRONT_BrakeCaliper_{tag}", bm_cal, col_front, mats["CALIPER"], parent=knuckle_pivot, location=(-side * 0.145, 0, 0)
        )
        objs[f"FRONT_SHIELD_{tag}"] = mesh_from_bm(
            f"FRONT_BrakeDustShield_{tag}", bm_sh, col_front, mats["CHASSIS_STEEL"], parent=knuckle_pivot, location=(-side * 0.145, 0, 0)
        )

        # Flexible Rubber Brake Hose (routed cleanly from frame bracket to caliper)
        bm_bh = bmesh.new()
        bh_pts = [
            (-side * 0.17, -0.14, 0.05),
            (-side * 0.24, -0.18, 0.09),
            (-side * 0.31, -0.16, 0.15),
            (-side * 0.37, -0.14, 0.19),
        ]
        bm_add_tube_path(bm_bh, bh_pts, 0.0065, segments=10)
        objs[f"FRONT_BRAKE_HOSE_{tag}"] = mesh_from_bm(
            f"FRONT_BrakeHose_{tag}", bm_bh, col_front, mats["RUBBER_BLACK"], parent=knuckle_pivot
        )

        # Lower Control Arm (A-arm wishbone) pivoted cleanly outboard of CM2 cradle at (side*0.355, Y_FRONT, 0.345)
        lca_origin = Vector((side * 0.355, C.Y_FRONT, 0.345))
        lca_span = (Vector((side * 0.64, C.Y_FRONT, 0.305)) - lca_origin).length
        bm_lca = bmesh.new()
        bm_add_cylinder_between(bm_lca, (0, -0.17, 0), (side * lca_span, 0, 0), 0.022, 0.020, segments=12)
        bm_add_cylinder_between(bm_lca, (0, +0.17, 0), (side * lca_span, 0, 0), 0.022, 0.020, segments=12)
        bm_add_cylinder_between(bm_lca, (0, -0.20, 0), (0, -0.14, 0), 0.025, 0.025, segments=14)
        bm_add_cylinder_between(bm_lca, (0, +0.14, 0), (0, +0.20, 0), 0.025, 0.025, segments=14)
        bm_add_box(bm_lca, (side * lca_span * 0.56, 0.0, 0.005), (0.10, 0.10, 0.020), bevel_width=0.004)
        bm_add_box(bm_lca, (side * lca_span * 0.60, 0.0, 0.032), (0.042, 0.052, 0.032), bevel_width=0.003)
        obj_lca = mesh_from_bm(
            f"FRONT_LowerControlArm_{tag}", bm_lca, col_front, mats["CHASSIS_STEEL"], parent=parent_body, location=lca_origin
        )
        c_lca = obj_lca.constraints.new("DAMPED_TRACK")
        c_lca.target = lca_target
        c_lca.track_axis = "TRACK_X" if side == 1 else "TRACK_NEGATIVE_X"
        objs[f"FRONT_LCA_{tag}"] = obj_lca

        # Coil-over lower mount empty attached directly to LCA!
        co_lower_piv = bpy.data.objects.new(f"FRONT_CoilOver_LowerPivot_{tag}", None)
        co_lower_piv.empty_display_size = 0.03
        col_front.objects.link(co_lower_piv)
        co_lower_piv.parent = obj_lca
        co_lower_piv.location = (side * lca_span * 0.60, 0.0, 0.032)

        # Upper Control Arm (tubular wishbone) pivoted cleanly outboard of frame rail at (side*0.440, Y_FRONT, 0.565)
        uca_origin = Vector((side * 0.440, C.Y_FRONT, 0.565))
        uca_span = (Vector((side * 0.62, C.Y_FRONT, 0.545)) - uca_origin).length
        bm_uca = bmesh.new()
        bm_add_tube_path(bm_uca, [(0, -0.145, 0), (side * uca_span * 0.72, -0.07, 0), (side * uca_span, 0, 0)], 0.014, segments=12)
        bm_add_tube_path(bm_uca, [(0, +0.145, 0), (side * uca_span * 0.72, +0.07, 0), (side * uca_span, 0, 0)], 0.014, segments=12)
        bm_add_cylinder_between(bm_uca, (0, -0.175, 0), (0, -0.120, 0), 0.020, 0.020, segments=12)
        bm_add_cylinder_between(bm_uca, (0, +0.120, 0), (0, +0.175, 0), 0.020, 0.020, segments=12)
        bm_add_cylinder_between(bm_uca, (side * uca_span, 0, -0.018), (side * uca_span, 0, 0.018), 0.020, 0.020, segments=14)
        obj_uca = mesh_from_bm(
            f"FRONT_UpperControlArm_{tag}", bm_uca, col_front, mats["CHASSIS_STEEL"], parent=parent_body, location=uca_origin
        )
        c_uca = obj_uca.constraints.new("DAMPED_TRACK")
        c_uca.target = uca_target
        c_uca.track_axis = "TRACK_X" if side == 1 else "TRACK_NEGATIVE_X"
        objs[f"FRONT_UCA_{tag}"] = obj_uca

        # Front Coil-Over Damper cleanly outboard of frame rail at X = side*0.490, Z = 0.700!
        co_upper_pos = Vector((side * 0.490, C.Y_FRONT, 0.700))
        co_upper_piv = bpy.data.objects.new(f"FRONT_CoilOver_UpperPivot_{tag}", None)
        co_upper_piv.empty_display_size = 0.03
        col_front.objects.link(co_upper_piv)
        co_upper_piv.parent = parent_body
        co_upper_piv.location = co_upper_pos

        # Upper coil-over cylinder (built along local -Z)
        bm_cou = bmesh.new()
        bm_add_cylinder_between(bm_cou, (0, 0, 0.015), (0, 0, -0.020), 0.064, 0.064, segments=20)  # Top hat
        bm_add_cylinder_between(bm_cou, (0, 0, -0.015), (0, 0, -0.215), 0.028, 0.028, segments=18)  # Damper tube
        bm_add_cylinder_between(bm_cou, (0, 0, -0.215), (0, 0, -0.230), 0.032, 0.024, segments=18)  # Seal collar
        obj_cou = mesh_from_bm(
            f"FRONT_CoilOver_Upper_{tag}", bm_cou, col_front, mats["SHOCK_BODY"], parent=co_upper_piv
        )
        c_cou = obj_cou.constraints.new("DAMPED_TRACK")
        c_cou.target = co_lower_piv
        c_cou.track_axis = "TRACK_NEGATIVE_Z"
        objs[f"FRONT_COILOVER_UPPER_{tag}"] = obj_cou

        # True 3D Helical Coil Spring (child of obj_cou so it stays coaxial with damper!)
        obj_cs = _build_helical_spring_mesh(
            f"FRONT_CoilSpring_{tag}",
            col_front,
            mats["COIL_SPRING"],
            radius=0.052,
            wire_r=0.0085,
            rest_len=0.255,
            turns=7.5,
            parent=obj_cou,
            location=(0, 0, 0),
        )
        objs[f"FRONT_COIL_SPRING_{tag}"] = obj_cs

        # Lower chrome piston rod + lower spring perch (built along local +Z, tracks upper pivot!)
        bm_col = bmesh.new()
        bm_add_cylinder_between(bm_col, (0, 0, 0.0), (0, 0, 0.215), 0.011, 0.011, segments=14)
        bm_add_cylinder_between(bm_col, (0, 0, 0.045), (0, 0, 0.065), 0.060, 0.054, segments=20)  # Lower spring seat
        obj_col = mesh_from_bm(
            f"FRONT_CoilOver_LowerRod_{tag}", bm_col, col_front, mats["CHROME"], parent=co_lower_piv
        )
        c_col = obj_col.constraints.new("DAMPED_TRACK")
        c_col.target = co_upper_piv
        c_col.track_axis = "TRACK_Z"
        objs[f"FRONT_COILOVER_LOWER_{tag}"] = obj_col

        # Steering Tie Rod (pivoted at rack end Y=1.895, tracks steering knuckle arm!)
        tr_origin = Vector((side * 0.33, 1.895, 0.365))
        tr_len = (Vector((side * 0.63, 1.805, 0.365)) - tr_origin).length
        bm_tr = bmesh.new()
        bm_add_cylinder_between(bm_tr, (0, 0, 0), (side * tr_len, 0, 0), 0.010, 0.010, segments=12)
        bm_add_cylinder_between(bm_tr, (side * (tr_len - 0.03), 0, 0), (side * tr_len, 0, 0), 0.018, 0.018, segments=12)
        obj_tr = mesh_from_bm(
            f"FRONT_TieRod_{tag}", bm_tr, col_front, mats["HARDWARE_ZINC"], parent=parent_body, location=tr_origin
        )
        c_tr = obj_tr.constraints.new("DAMPED_TRACK")
        c_tr.target = tie_target
        c_tr.track_axis = "TRACK_X" if side == 1 else "TRACK_NEGATIVE_X"
        objs[f"FRONT_TIEROD_{tag}"] = obj_tr

        # Front CV Half-Shaft with ribbed rubber CV boots (pivoted at front diff output, tracks wheel hub!)
        cv_origin = Vector((side * 0.24, 1.64, 0.405))
        cv_len = (Vector((side * 0.68, C.Y_FRONT, C.R_TIRE)) - cv_origin).length
        bm_cv = bmesh.new()
        bm_add_cylinder_between(bm_cv, (0, 0, 0), (side * cv_len, 0, 0), 0.017, 0.017, segments=14)
        # Inner & outer CV boot bellows
        for bx_start in (0.02, cv_len - 0.11):
            for k in range(4):
                x0 = side * (bx_start + k * 0.022)
                x1 = side * (bx_start + (k + 1) * 0.022)
                r0 = 0.044 - k * 0.004 if bx_start < 0.1 else 0.026 + k * 0.005
                bm_add_cylinder_between(bm_cv, (x0, 0, 0), (x1, 0, 0), r0, r0 * 0.82, segments=14)
        obj_cv = mesh_from_bm(
            f"FRONT_CVAxle_{tag}", bm_cv, col_front, mats["RUBBER_BLACK"], parent=parent_body, location=cv_origin
        )
        c_cv = obj_cv.constraints.new("DAMPED_TRACK")
        c_cv.target = w_ctrl
        c_cv.track_axis = "TRACK_X" if side == 1 else "TRACK_NEGATIVE_X"
        objs[f"FRONT_CV_{tag}"] = obj_cv

    return objs


def build_rear_suspension(col_rear, mats, parent_body, rear_axle_ctrl, wheel_spins):
    """
    Build the HERO Rear Suspension Mechanism in REAR_SUSPENSION collection:
    - Driven solid rear axle with rigidly attached differential pumpkin & bolted cover
    - Flexing 4-leaf multi-leaf springs with arc-length-preserving Shape Keys
    - Pivoting rear shackles, U-bolts & clamping plates, chassis bump stops
    - Separate angled telescoping hydraulic shock absorbers (NO decorative coil-over!)
    - Rear vented brake discs, calipers, dust shields & flexible brake hoses
    """
    objs = {}

    # ------------------------------------------------------------------
    # 1. DRIVEN SOLID REAR AXLE + DIFFERENTIAL PUMPKIN (Rigidly on CTRL_REAR_AXLE)
    #    Local origin of rear_axle_ctrl = (0, Y_REAR, R_TIRE)
    # ------------------------------------------------------------------
    bm_ax = bmesh.new()
    # Heavy solid steel axle tubes from X = -0.62 to +0.62 (radius 0.044 m)
    bm_add_cylinder_between(bm_ax, (-0.62, 0.0, 0.0), (0.62, 0.0, 0.0), 0.044, 0.044, segments=24)
    # Hub bearing end housings & brake backing flanges at X = +/-0.61
    for side in (-1, 1):
        bm_add_cylinder_between(bm_ax, (side * 0.58, 0.0, 0.0), (side * 0.64, 0.0, 0.0), 0.056, 0.068, segments=20)
        bm_add_cylinder_between(bm_ax, (side * 0.62, 0.0, 0.0), (side * 0.64, 0.0, 0.0), 0.088, 0.088, segments=20)
        # Welded spring perch saddle atop axle tube at X = side * LEAF_X (0.52)
        bm_add_box(bm_ax, (side * C.LEAF_X, 0.0, 0.040), (0.074, 0.125, 0.022), bevel_width=0.003)
        # Welded bump-stop striker pad atop axle tube at X = side * 0.42
        bm_add_box(bm_ax, (side * 0.42, 0.0, 0.048), (0.068, 0.082, 0.016), bevel_width=0.003)
        # Welded lower shock absorber clevis bracket (inboard/forward of axle tube!)
        sx = side * C.REAR_SHOCK_LOWER[0]
        sy = C.REAR_SHOCK_LOWER[1] - C.Y_REAR     # +0.10 forward of axle centerline
        sz = C.REAR_SHOCK_LOWER[2] - C.R_TIRE     # -0.065 below axle center
        bm_add_box(bm_ax, (sx, sy * 0.55, sz * 0.65), (0.052, 0.11, 0.068), bevel_width=0.004)
        for dx_c in (-0.026, 0.026):
            bm_add_box(bm_ax, (sx + dx_c, sy, sz), (0.010, 0.055, 0.055), bevel_width=0.002)

    # Center Cast-Iron Differential Pumpkin (radius 0.132 m -> bottom at Z = 0.410 - 0.132 = 0.278 m)
    bmesh.ops.create_uvsphere(bm_ax, u_segments=24, v_segments=16, radius=0.132, matrix=Matrix.Diagonal((1.05, 1.0, 0.98, 1.0)))
    # Cast tapered necks into axle tubes
    bm_add_cylinder_between(bm_ax, (-0.19, 0.0, 0.0), (-0.11, 0.0, 0.0), 0.056, 0.088, segments=20)
    bm_add_cylinder_between(bm_ax, (0.11, 0.0, 0.0), (0.19, 0.0, 0.0), 0.088, 0.056, segments=20)
    # Front pinion nose pointing +Y toward transfer case (Y_local = 0 -> +0.23)
    bm_add_cylinder_between(bm_ax, (0.0, 0.08, 0.0), (0.0, 0.23, 0.0), 0.082, 0.048, segments=20)
    # Rear stamped differential cover flange facing -Y
    bm_add_cylinder_between(bm_ax, (0.0, -0.105, 0.0), (0.0, -0.128, 0.0), 0.125, 0.118, segments=20)
    bm_add_cylinder_between(bm_ax, (0.0, -0.128, 0.0), (0.0, -0.155, 0.0), 0.102, 0.072, segments=20)
    objs["REAR_AXLE"] = mesh_from_bm("REAR_SolidAxle_And_Diff", bm_ax, col_rear, mats["CAST_IRON"], parent=rear_axle_ctrl)

    # Zinc bolts around rear differential cover + lower shock pivot bolts
    bm_ax_bolts = bmesh.new()
    for i in range(10):
        ang = 2.0 * math.pi * i / 10.0
        bm_add_hex_bolt(
            bm_ax_bolts,
            (0.114 * math.cos(ang), -0.128, 0.114 * math.sin(ang)),
            axis=(0, -1, 0),
            head_r=0.0085,
            head_h=0.007,
            shank_l=0.015,
        )
    for side in (-1, 1):
        sx = side * C.REAR_SHOCK_LOWER[0]
        sy = C.REAR_SHOCK_LOWER[1] - C.Y_REAR
        sz = C.REAR_SHOCK_LOWER[2] - C.R_TIRE
        bm_add_hex_bolt(bm_ax_bolts, (sx + side * 0.032, sy, sz), axis=(side, 0, 0), head_r=0.012, head_h=0.009, shank_l=0.065)
    objs["REAR_AXLE_BOLTS"] = mesh_from_bm("REAR_DiffCoverBolts", bm_ax_bolts, col_rear, mats["HARDWARE_ZINC"], parent=rear_axle_ctrl)

    # ------------------------------------------------------------------
    # 2. PER-SIDE HERO REAR MECHANISMS:
    #    Leaf Springs, Shackles, U-Bolts, Bump Stops, Separate Angled Shocks, Brakes
    # ------------------------------------------------------------------
    for side, tag in ((-1, "L"), (1, "R")):
        # A) Multi-Leaf Spring Pack (parented to CTRL_CHASSIS_BODY, with Shape Keys!)
        obj_leaf = _build_leaf_spring_mesh(
            f"REAR_LeafSpring_{tag}", side, col_rear, mats["LEAF_SPRING"], mats["HARDWARE_ZINC"], parent_body
        )
        objs[f"REAR_LEAF_{tag}"] = obj_leaf

        # B) Pivoting Rear Shackle (parented to CTRL_CHASSIS_BODY at upper shackle pivot!)
        sh_piv_loc = (side * C.LEAF_X, C.LEAF_Y_REAR, C.LEAF_Z_REAR_PIVOT)
        bm_shk = bmesh.new()
        # Twin forged side plates hanging down LEAF_SHACKLE_LEN along -Z
        for dx_p in (-0.038, 0.038):
            bm_add_box(bm_shk, (dx_p, 0.0, -0.5 * C.LEAF_SHACKLE_LEN), (0.009, 0.034, C.LEAF_SHACKLE_LEN + 0.032), bevel_width=0.003)
        # Upper & lower cross bolts + rubber eye bushing
        bm_add_cylinder_between(bm_shk, (-0.048, 0, 0), (0.048, 0, 0), 0.010, 0.010, segments=12)
        bm_add_cylinder_between(bm_shk, (-0.048, 0, -C.LEAF_SHACKLE_LEN), (0.048, 0, -C.LEAF_SHACKLE_LEN), 0.010, 0.010, segments=12)
        bm_add_hex_bolt(bm_shk, (side * 0.048, 0, -C.LEAF_SHACKLE_LEN), axis=(side, 0, 0), head_r=0.012, head_h=0.009, shank_l=0.02)
        obj_shk = mesh_from_bm(
            f"REAR_LeafShackle_{tag}", bm_shk, col_rear, mats["HARDWARE_ZINC"], parent=parent_body, location=sh_piv_loc
        )
        objs[f"REAR_SHACKLE_{tag}"] = obj_shk

        # C) Heavy Twin U-Bolts, Top Saddle Plate & Bottom Clamping Plate (rigidly on CTRL_REAR_AXLE!)
        #    Clean 5 mm side clearance around leaf pack (leaf +/-0.032, U-bolt legs at +/-0.044 w/ r=0.007 -> inner 0.037!)
        #    Top saddle plate sits cleanly atop main leaf (main leaf top = +0.094 -> plate bottom at +0.099!)
        bm_ub = bmesh.new()
        ux = side * C.LEAF_X
        bm_add_box(bm_ub, (ux, 0.0, 0.106), (0.096, 0.132, 0.013), bevel_width=0.003)
        bm_add_box(bm_ub, (ux, 0.0, -0.052), (0.114, 0.136, 0.014), bevel_width=0.003)
        for dy_u in (-0.048, 0.048):
            u_pts = [
                (ux - 0.044, dy_u, -0.072),
                (ux - 0.044, dy_u, 0.110),
                (ux - 0.036, dy_u, 0.122),
                (ux + 0.036, dy_u, 0.122),
                (ux + 0.044, dy_u, 0.110),
                (ux + 0.044, dy_u, -0.072),
            ]
            bm_add_tube_path(bm_ub, u_pts, 0.0070, segments=10)
            for dx_n in (-0.044, 0.044):
                bm_add_hex_bolt(bm_ub, (ux + dx_n, dy_u, -0.062), axis=(0, 0, -1), head_r=0.011, head_h=0.011, shank_l=0.01)
        objs[f"REAR_UBOLTS_{tag}"] = mesh_from_bm(
            f"REAR_UBolts_Clamps_{tag}", bm_ub, col_rear, mats["HARDWARE_ZINC"], parent=rear_axle_ctrl
        )

        # D) Rubber Jounce Bump Stop mounted under arched frame rail (Z = 0.615 down to 0.542)
        bm_bs = bmesh.new()
        bx = side * 0.42
        bm_add_box(bm_bs, (bx, C.Y_REAR, 0.610), (0.066, 0.086, 0.014), bevel_width=0.003)
        bm_add_cylinder_between(bm_bs, (bx, C.Y_REAR, 0.604), (bx, C.Y_REAR, 0.542), 0.032, 0.020, segments=16)
        objs[f"REAR_BUMPSTOP_{tag}"] = mesh_from_bm(
            f"REAR_BumpStop_{tag}", bm_bs, col_rear, mats["RUBBER_BLACK"], parent=parent_body
        )

        # E) SEPARATE ANGLED TELESCOPING HYDRAULIC SHOCK ABSORBER (NO COIL-OVER!)
        up_pos = Vector((side * C.REAR_SHOCK_UPPER[0], C.REAR_SHOCK_UPPER[1], C.REAR_SHOCK_UPPER[2]))
        lo_pos_local_axle = Vector((
            side * C.REAR_SHOCK_LOWER[0],
            C.REAR_SHOCK_LOWER[1] - C.Y_REAR,
            C.REAR_SHOCK_LOWER[2] - C.R_TIRE,
        ))

        sh_up_piv = bpy.data.objects.new(f"REAR_ShockUpperPivot_{tag}", None)
        sh_up_piv.empty_display_size = 0.035
        col_rear.objects.link(sh_up_piv)
        sh_up_piv.parent = parent_body
        sh_up_piv.location = up_pos
        objs[f"REAR_SHOCK_UP_PIV_{tag}"] = sh_up_piv

        sh_lo_piv = bpy.data.objects.new(f"REAR_ShockLowerPivot_{tag}", None)
        sh_lo_piv.empty_display_size = 0.035
        col_rear.objects.link(sh_lo_piv)
        sh_lo_piv.parent = rear_axle_ctrl
        sh_lo_piv.location = lo_pos_local_axle
        objs[f"REAR_SHOCK_LO_PIV_{tag}"] = sh_lo_piv

        # Upper Shock Cylinder Body (built along local -Z from upper pivot, length = 0.225 m;
        # rest distance between pivots = 0.379 m, bump peak distance ~ 0.308 m -> zero bottoming!)
        bm_su = bmesh.new()
        # Upper mounting eyelet + rubber bushing ring
        bm_add_cylinder_between(bm_su, (-0.022, 0, 0), (0.022, 0, 0), 0.022, 0.022, segments=16)
        bm_add_cylinder_between(bm_su, (0, 0, -0.022), (0, 0, -0.042), 0.016, 0.030, segments=18)
        # Main anodized twin-tube shock cylinder
        bm_add_cylinder_between(bm_su, (0, 0, -0.042), (0, 0, -0.215), 0.030, 0.030, segments=22)
        # Machined seal-head collar at bottom of cylinder
        bm_add_cylinder_between(bm_su, (0, 0, -0.215), (0, 0, -0.232), 0.033, 0.024, segments=22)
        obj_su = mesh_from_bm(f"REAR_ShockBody_Upper_{tag}", bm_su, col_rear, mats["SHOCK_BODY"], parent=sh_up_piv)
        c_su = obj_su.constraints.new("DAMPED_TRACK")
        c_su.target = sh_lo_piv
        c_su.track_axis = "TRACK_NEGATIVE_Z"
        objs[f"REAR_SHOCK_UPPER_{tag}"] = obj_su

        # Lower Polished Chrome Shock Piston Rod (built along local +Z from lower axle pivot, length = 0.255 m!)
        # Telescopes smoothly right inside the upper cylinder!
        bm_sl = bmesh.new()
        bm_add_cylinder_between(bm_sl, (-0.020, 0, 0), (0.020, 0, 0), 0.020, 0.020, segments=16)
        bm_add_cylinder_between(bm_sl, (0, 0, 0.018), (0, 0, 0.042), 0.018, 0.013, segments=16)
        # Polished chrome shaft sliding inside upper tube
        bm_add_cylinder_between(bm_sl, (0, 0, 0.040), (0, 0, 0.265), 0.0115, 0.0115, segments=16)
        obj_sl = mesh_from_bm(f"REAR_ShockPiston_Lower_{tag}", bm_sl, col_rear, mats["CHROME"], parent=sh_lo_piv)
        c_sl = obj_sl.constraints.new("DAMPED_TRACK")
        c_sl.target = sh_up_piv
        c_sl.track_axis = "TRACK_Z"
        objs[f"REAR_SHOCK_LOWER_{tag}"] = obj_sl

        # F) Rear Brake Rotor (spins with rear wheel!), Caliper, Dust Shield & Flexible Brake Hose
        w_spin = wheel_spins[f"R{tag}"]
        bm_rot = _create_brake_rotor_bm(radius=0.162, thickness=0.024)
        objs[f"REAR_ROTOR_{tag}"] = mesh_from_bm(
            f"REAR_BrakeRotor_{tag}", bm_rot, col_rear, mats["BRAKE_DISC"], parent=w_spin, location=(-side * 0.148, 0, 0)
        )

        # Rear Brake Caliper & Backing Shield mounted rigidly on rear_axle_ctrl at X = side * 0.652
        bm_cal, bm_sh = _create_brake_caliper_and_shield_bm(side, rotor_r=0.162, y_angle_deg=25.0)
        objs[f"REAR_CALIPER_{tag}"] = mesh_from_bm(
            f"REAR_BrakeCaliper_{tag}", bm_cal, col_rear, mats["CALIPER"], parent=rear_axle_ctrl, location=(side * 0.652, 0, 0)
        )
        objs[f"REAR_SHIELD_{tag}"] = mesh_from_bm(
            f"REAR_BrakeDustShield_{tag}", bm_sh, col_rear, mats["CHASSIS_STEEL"], parent=rear_axle_ctrl, location=(side * 0.652, 0, 0)
        )

        # Flexible Rubber Rear Brake Hose + Steel Hardline along axle tube to caliper!
        bm_bh = bmesh.new()
        bh_pts = [
            (side * 0.14, 0.02, 0.055),
            (side * 0.34, 0.03, 0.050),
            (side * 0.56, 0.04, 0.048),
            (side * 0.63, 0.11, 0.068),
            (side * 0.65, 0.14, 0.062),
        ]
        bm_add_tube_path(bm_bh, bh_pts, 0.0055, segments=10)
        objs[f"REAR_BRAKE_HOSE_{tag}"] = mesh_from_bm(
            f"REAR_BrakeHose_{tag}", bm_bh, col_rear, mats["RUBBER_BLACK"], parent=rear_axle_ctrl
        )

    # Central flexible brake hose drop from frame down to rear axle T-junction
    bm_ch = bmesh.new()
    bm_add_tube_path(
        bm_ch,
        [(-0.08, -0.02, 0.06), (-0.12, 0.05, 0.15), (-0.16, 0.12, 0.24), (-0.20, 0.14, 0.29)],
        0.006,
        segments=10,
    )
    objs["REAR_CENTER_BRAKE_HOSE"] = mesh_from_bm(
        "REAR_CenterFlexBrakeHose", bm_ch, col_rear, mats["RUBBER_BLACK"], parent=rear_axle_ctrl
    )

    return objs
