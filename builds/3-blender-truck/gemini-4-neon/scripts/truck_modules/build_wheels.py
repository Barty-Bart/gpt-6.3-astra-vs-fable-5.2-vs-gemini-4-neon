"""Build WHEELS collection: 4 realistic 6-spoke alloy rims + all-terrain rubber tires
with true 3D chunky staggered tread blocks, sidewall lugs, lug nuts & valve stems.
Exact outer tread radius = config.R_TIRE (0.410 m)."""

import math
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

from . import config as C
from .geometry_utils import (
    bm_add_box,
    bm_add_cylinder_between,
    bm_add_hex_bolt,
    bm_add_revolved_profile,
    mesh_from_bm,
)


def _create_single_wheel_meshes(side, corner_name, col_wheels, mats, parent_spin):
    """
    Create editable Alloy Rim, Hardware (lugs/valve), and All-Terrain Rubber Tire meshes
    centered at (0,0,0) in parent_spin local space (axle along X, +side is outboard face).
    Outer tread radius is EXACTLY C.R_TIRE = 0.410 m!
    """
    hw = 0.5 * C.W_TIRE       # 0.1375 m
    r_rim = C.R_RIM           # 0.220 m
    r_carcass = C.R_TIRE - 0.0155  # 0.3945 m base carcass; tread blocks protrude +0.0155 -> EXACT 0.4100 m!

    # ------------------------------------------------------------------
    # 1. ALL-TERRAIN TIRE CARCASS + 3D STAGGERED TREAD BLOCKS + SIDEWALL BITERS
    # ------------------------------------------------------------------
    bm_tire = bmesh.new()

    # Smooth revolved tire cross-section profile (radius, axial X)
    # Slightly bulged realistic 70-series expedition A/T sidewall!
    prof = [
        (r_rim - 0.004, -hw * 0.84),
        (r_rim + 0.018, -hw * 0.90),
        (r_rim + 0.060, -hw * 1.00),
        (r_rim + 0.115, -hw * 1.01),
        (r_carcass - 0.022, -hw * 0.94),
        (r_carcass - 0.005, -hw * 0.82),
        (r_carcass, -hw * 0.65),
        (r_carcass + 0.002, 0.0),
        (r_carcass, +hw * 0.65),
        (r_carcass - 0.005, +hw * 0.82),
        (r_carcass - 0.022, +hw * 0.94),
        (r_rim + 0.115, +hw * 1.01),
        (r_rim + 0.060, +hw * 1.00),
        (r_rim + 0.018, +hw * 0.90),
        (r_rim - 0.004, +hw * 0.84),
    ]
    bm_add_revolved_profile(bm_tire, prof, segments=48, axis="X", cap_ends=False)

    # Chunky 3D Staggered All-Terrain Tread Blocks (36 pitches around 360 deg!)
    # Placed so outer top face touches EXACTLY R_TIRE = 0.4100 m (zero float / zero sink!)
    n_pitches = 36
    tread_h = 0.0165
    r_tread_center = C.R_TIRE - 0.5 * tread_h  # Top of box at C.R_TIRE = 0.4100 m!

    for i in range(n_pitches):
        ang = 2.0 * math.pi * i / n_pitches
        ang_half = ang + math.pi / n_pitches
        stagger = 0.008 if (i % 2 == 0) else -0.008

        # Row 1 & Row 4: Outer & Inner Shoulder Lugs (naturally crowned 5 mm below center tread
        # so solid-axle camber tilt over bumps never digs shoulder edges into the road!)
        r_shoulder_center = (C.R_TIRE - 0.0055) - 0.5 * tread_h
        for s_x in (-1, 1):
            a_lug = ang if s_x == 1 else ang_half
            ca, sa = math.cos(a_lug), math.sin(a_lug)
            pos = Vector((s_x * (hw * 0.66 + stagger * 0.3), r_shoulder_center * ca, r_shoulder_center * sa))
            rx = math.atan2(-ca, sa)
            rot = Euler((rx, 0.0, s_x * 0.18), "XYZ")
            bm_add_box(bm_tire, pos, (0.064, 0.036, tread_h), rot_euler=rot, bevel_width=0.003)

            # Sidewall reinforcement biter block wrapping down upper shoulder
            r_sw = r_carcass - 0.022
            pos_sw = Vector((s_x * (hw * 0.94), r_sw * ca, r_sw * sa))
            bm_add_box(bm_tire, pos_sw, (0.016, 0.028, 0.042), rot_euler=Euler((rx, 0, 0)), bevel_width=0.002)

        # Row 2 & Row 3: Dual Staggered Center Interlocking Tread Blocks
        for row_idx, x_off in enumerate((-0.028, +0.028)):
            a_c = ang + (0.04 if row_idx == 0 else (math.pi / n_pitches - 0.04))
            ca, sa = math.cos(a_c), math.sin(a_c)
            rx = math.atan2(-ca, sa)
            pos = Vector((x_off, r_tread_center * ca, r_tread_center * sa))
            rot = Euler((rx, 0.0, 0.22 if row_idx == 0 else -0.22), "XYZ")
            bm_add_box(bm_tire, pos, (0.044, 0.040, tread_h), rot_euler=rot, bevel_width=0.003)

    obj_tire = mesh_from_bm(
        f"WHEEL_Tire_{corner_name}", bm_tire, col_wheels, mats["TIRE_RUBBER"],
        smooth=True, edge_split_deg=38.0, parent=parent_spin
    )

    # ------------------------------------------------------------------
    # 2. 6-SPOKE EXPEDITION ALLOY WHEEL RIM (machined lip + deep barrel + sculpted spokes)
    # ------------------------------------------------------------------
    bm_rim = bmesh.new()
    # Outer & inner rim barrel revolved profile
    rim_prof = [
        (r_rim - 0.008, -hw * 0.88),
        (r_rim + 0.006, -hw * 0.85),
        (r_rim + 0.006, -hw * 0.78),
        (r_rim - 0.016, -hw * 0.74),
        (r_rim - 0.020, +hw * 0.56),
        (r_rim - 0.012, +hw * 0.72),
        (r_rim + 0.006, +hw * 0.78),
        (r_rim + 0.006, +hw * 0.86),
        (r_rim - 0.012, +hw * 0.88),
        (r_rim - 0.026, +hw * 0.76),
        (r_rim - 0.026, -hw * 0.76),
        (r_rim - 0.008, -hw * 0.88),
    ]
    # Flip axial direction for left side so outboard face (+side) always faces outward!
    rim_prof_oriented = [(r, side * ax) for (r, ax) in rim_prof]
    bm_add_revolved_profile(bm_rim, rim_prof_oriented, segments=36, axis="X", cap_ends=False)

    # Central wheel hub face (recessed slightly inward from outer rim lip for rugged deep-dish look)
    hub_x_out = side * (hw * 0.42)
    hub_x_in = side * (-hw * 0.12)
    bm_add_cylinder_between(bm_rim, (hub_x_in, 0, 0), (hub_x_out, 0, 0), 0.088, 0.082, segments=24)
    # Raised expedition center cap (clean, unbranded)
    bm_add_cylinder_between(bm_rim, (hub_x_out, 0, 0), (hub_x_out + side * 0.022, 0, 0), 0.042, 0.036, segments=20)

    # 6 Split/Sculpted Alloy Spokes radiating from hub to outer rim barrel
    n_spokes = 6
    for k in range(n_spokes):
        ang = 2.0 * math.pi * k / n_spokes
        ca, sa = math.cos(ang), math.sin(ang)
        rx = math.atan2(-ca, sa)
        # Main spoke tapering subtly outward with slight dish angle
        p_in = Vector((side * (hw * 0.34), 0.068 * ca, 0.068 * sa))
        p_out = Vector((side * (hw * 0.64), (r_rim - 0.020) * ca, (r_rim - 0.020) * sa))
        mid = 0.5 * (p_in + p_out)
        spoke_len = (p_out - p_in).length
        # Compute local tilt for dish angle
        dish = math.atan2(p_out.x - p_in.x, (r_rim - 0.020) - 0.068)
        # Twin angled spoke ribs for crisp contemporary off-road wheel design
        for s_off in (-0.018, +0.018):
            t_vec = Vector((0.0, -sa, ca)) * s_off
            bm_add_cylinder_between(
                bm_rim,
                p_in + t_vec * 0.55,
                p_out + t_vec * 1.15,
                0.015,
                0.013,
                segments=10,
            )
        # Simulated beadlock-style outer lip bolts (18 around perimeter)
        for j in range(3):
            ab = ang + (2.0 * math.pi / 18.0) * j
            bm_add_cylinder_between(
                bm_rim,
                (side * (hw * 0.78), (r_rim - 0.008) * math.cos(ab), (r_rim - 0.008) * math.sin(ab)),
                (side * (hw * 0.87), (r_rim - 0.008) * math.cos(ab), (r_rim - 0.008) * math.sin(ab)),
                0.0045,
                0.0045,
                segments=6,
            )

    obj_rim = mesh_from_bm(
        f"WHEEL_AlloyRim_{corner_name}", bm_rim, col_wheels, mats["WHEEL_ALLOY"],
        smooth=True, edge_split_deg=35.0, parent=parent_spin
    )

    # ------------------------------------------------------------------
    # 3. CHROME LUG NUTS (6) + VALVE STEM + MACHINED OUTER RIM RING
    # ------------------------------------------------------------------
    bm_hw = bmesh.new()
    for k in range(6):
        ang = 2.0 * math.pi * k / 6.0 + math.pi / 6.0
        bm_add_hex_bolt(
            bm_hw,
            (hub_x_out + side * 0.004, 0.058 * math.cos(ang), 0.058 * math.sin(ang)),
            axis=(side, 0, 0),
            head_r=0.011,
            head_h=0.014,
            shank_r=0.008,
            shank_l=0.015,
        )
    # Valve stem
    bm_add_cylinder_between(
        bm_hw,
        (side * (hw * 0.72), r_rim - 0.020, 0.0),
        (side * (hw * 0.80), r_rim - 0.044, 0.0),
        0.0045,
        0.0040,
        segments=8,
    )
    obj_hw = mesh_from_bm(
        f"WHEEL_LugNuts_{corner_name}", bm_hw, col_wheels, mats["BRUSHED_ALUMINUM"],
        smooth=True, edge_split_deg=35.0, parent=parent_spin
    )

    return {"TIRE": obj_tire, "RIM": obj_rim, "HW": obj_hw}


def build_all_wheels(col_wheels, mats, wheel_spins):
    """Build all four detailed wheel-and-tire assemblies in WHEELS collection."""
    objs = {}
    corners = [
        ("FL", -1),
        ("FR", +1),
        ("RL", -1),
        ("RR", +1),
    ]
    for name, side in corners:
        objs[name] = _create_single_wheel_meshes(side, name, col_wheels, mats, wheel_spins[name])
    return objs
