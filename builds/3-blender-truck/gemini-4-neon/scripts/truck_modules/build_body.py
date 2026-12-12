"""Build BODY (contemporary midsize 4WD crew-cab expedition pickup with real 3D panels,
panel gaps, recessed windows with glass thickness, side mirrors, door handles, grille,
bumpers, warm LED headlights, red LED taillights, fender flares, ribbed bed liner, tailgate)
and INTERIOR (visible 3D dashboard, steering wheel, console, front bucket seats, rear bench)."""

import math
import bpy
import bmesh
from mathutils import Euler, Matrix, Vector

from . import config as C
from .geometry_utils import (
    bm_add_box,
    bm_add_cylinder_between,
    bm_add_hex_bolt,
    bm_add_tube_path,
    mesh_from_bm,
)


def _add_lofted_panel(bm, sections, close_u=False, cap_ends=True):
    """Loft a quad surface through a list of cross-section point lists (each same length)."""
    rings = [[bm.verts.new(Vector(p)) for p in sec] for sec in sections]
    n_u = len(rings[0])
    for i in range(len(rings) - 1):
        rA, rB = rings[i], rings[i + 1]
        for j in range(n_u - 1):
            bm.faces.new((rA[j], rA[j + 1], rB[j + 1], rB[j]))
        if close_u:
            bm.faces.new((rA[-1], rA[0], rB[0], rB[-1]))
    if cap_ends and close_u:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    return rings


def _build_fender_panel_bm(side, y_min, y_max, wheel_y, arch_r=0.495, arch_z=0.435, top_z_front=1.20, top_z_rear=1.24, bot_z=0.50, x_outer=0.895, x_tumble=0.865):
    """
    Build a sculpted 3D outer fender/bedside panel with a clean semicircular wheel-arch cutout
    and inner return flange (real solid panel thickness via inner shell!).
    """
    bm = bmesh.new()
    # Sample longitudinal Y stations densely around wheel arch
    ys = []
    n_pts = 34
    for i in range(n_pts + 1):
        u = i / float(n_pts)
        ys.append(y_min + u * (y_max - y_min))

    # Build lower-to-upper vertical strips along Y; bottom edge follows max(bot_z, arch_curve(y))
    n_z = 5
    outer_grid = []
    inner_grid = []
    thick = 0.022

    for y in ys:
        u_y = (y - y_min) / max(1e-6, (y_max - y_min))
        z_top = top_z_rear + u_y * (top_z_front - top_z_rear)
        dy = y - wheel_y
        if abs(dy) < arch_r:
            z_arch = arch_z + math.sqrt(max(0.0, arch_r * arch_r - dy * dy))
            z_bot = max(bot_z, z_arch)
        else:
            z_bot = bot_z

        col_out = []
        col_in = []
        for k in range(n_z):
            v = k / float(n_z - 1)
            z = z_bot + v * (z_top - z_bot)
            # Crisp automotive shoulder crease & slight lower tuck-in!
            if v < 0.25:
                x_prof = x_outer - 0.022 * (1.0 - v / 0.25)
            elif v < 0.72:
                x_prof = x_outer
            else:
                # Upper shoulder tumblehome toward hood/bed rail
                t_up = (v - 0.72) / 0.28
                x_prof = x_outer - (x_outer - x_tumble) * (t_up * t_up)
            # Subtle front nose taper for front fenders
            if y > 2.05:
                nose_t = (y - 2.05) / max(0.01, (y_max - 2.05))
                x_prof -= 0.042 * (nose_t * nose_t)
            col_out.append(bm.verts.new((side * x_prof, y, z)))
            col_in.append(bm.verts.new((side * (x_prof - thick), y, z)))
        outer_grid.append(col_out)
        inner_grid.append(col_in)

    # Outer & inner faces
    for i in range(len(ys) - 1):
        for k in range(n_z - 1):
            if side == 1:
                bm.faces.new((outer_grid[i][k], outer_grid[i + 1][k], outer_grid[i + 1][k + 1], outer_grid[i][k + 1]))
                bm.faces.new((inner_grid[i][k + 1], inner_grid[i + 1][k + 1], inner_grid[i + 1][k], inner_grid[i][k]))
            else:
                bm.faces.new((outer_grid[i][k + 1], outer_grid[i + 1][k + 1], outer_grid[i + 1][k], outer_grid[i][k]))
                bm.faces.new((inner_grid[i][k], inner_grid[i + 1][k], inner_grid[i + 1][k + 1], inner_grid[i][k + 1]))

    # Perimeter edge thickness faces (bottom arch edge, top shoulder edge, front & rear panel-gap edges!)
    for i in range(len(ys) - 1):
        # Bottom edge
        bm.faces.new((outer_grid[i][0], inner_grid[i][0], inner_grid[i + 1][0], outer_grid[i + 1][0]))
        # Top edge
        bm.faces.new((outer_grid[i][-1], outer_grid[i + 1][-1], inner_grid[i + 1][-1], inner_grid[i][-1]))
    for k in range(n_z - 1):
        # Rear & Front vertical edges
        bm.faces.new((outer_grid[0][k], outer_grid[0][k + 1], inner_grid[0][k + 1], inner_grid[0][k]))
        bm.faces.new((outer_grid[-1][k], inner_grid[-1][k], inner_grid[-1][k + 1], outer_grid[-1][k + 1]))

    return bm


def _build_fender_flare_bm(side, wheel_y, arch_r=0.492, arch_z=0.435, x_base=0.885, x_flare=0.950):
    """Build bold dark-matte expedition fender flare arch (outer width = +/-0.950 m -> 1.90 m exact!)."""
    bm = bmesh.new()
    n_seg = 24
    rings = []
    # Sweep from angle 12 deg to 168 deg around wheel arch
    for i in range(n_seg + 1):
        ang = math.radians(12.0 + 156.0 * i / n_seg)
        cy = wheel_y + math.cos(ang) * arch_r
        cz = arch_z + math.sin(ang) * arch_r
        # Radial unit vector in Y-Z
        ry = math.cos(ang)
        rz = math.sin(ang)
        # 6-point sculpted flare cross-section
        pts_local = [
            (side * (x_base - 0.015), cy + ry * 0.000, cz + rz * 0.000),
            (side * (x_flare - 0.008), cy + ry * 0.005, cz + rz * 0.005),
            (side * x_flare, cy + ry * 0.025, cz + rz * 0.025),
            (side * (x_flare - 0.018), cy + ry * 0.068, cz + rz * 0.068),
            (side * (x_base + 0.004), cy + ry * 0.088, cz + rz * 0.088),
            (side * (x_base - 0.015), cy + ry * 0.072, cz + rz * 0.072),
        ]
        rings.append([bm.verts.new(Vector(p)) for p in pts_local])

    n_p = 6
    for i in range(len(rings) - 1):
        rA, rB = rings[i], rings[i + 1]
        for s in range(n_p):
            sn = (s + 1) % n_p
            bm.faces.new((rA[s], rA[sn], rB[sn], rB[s]))
    bm.faces.new(list(reversed(rings[0])))
    bm.faces.new(rings[-1])
    return bm


def build_body_and_interior(col_body, col_interior, mats, parent_body):
    """Build complete editable 3D expedition crew-cab body & visible interior."""
    objs = {}

    # ==========================================================================
    # PART A: BODY PANELS (Satin Forest-Green, real panel gaps & recessed glass)
    # ==========================================================================

    # 1. SCULPTED HOOD (Y = +1.18 to +2.49, crisp 12mm air gap to front fenders!)
    bm_hood = bmesh.new()
    hood_sections = []
    hood_stations = [
        (1.18, 0.818, 1.245, 1.270, 0.026),
        (1.55, 0.818, 1.235, 1.265, 0.028),
        (1.98, 0.808, 1.215, 1.245, 0.025),
        (2.32, 0.778, 1.185, 1.208, 0.016),
        (2.48, 0.748, 1.135, 1.150, 0.008),
        (2.50, 0.740, 1.095, 1.102, 0.004),
    ]
    for y, hw, z_edge, z_mid, dome in hood_stations:
        # 10-point top-and-bottom closed cross section for solid hood thickness
        top_pts = [
            (-hw, y, z_edge),
            (-hw * 0.68, y, z_mid),
            (-hw * 0.36, y, z_mid + dome),
            (0.0, y, z_mid + dome + 0.006),
            (+hw * 0.36, y, z_mid + dome),
            (+hw * 0.68, y, z_mid),
            (+hw, y, z_edge),
        ]
        bot_pts = [(x * 0.985, y, z - 0.026) for (x, _, z) in reversed(top_pts)]
        hood_sections.append(top_pts + bot_pts)
    _add_lofted_panel(bm_hood, hood_sections, close_u=True, cap_ends=True)
    objs["HOOD"] = mesh_from_bm("BODY_Hood", bm_hood, col_body, mats["BODY_PAINT"], parent=parent_body)

    # 2. FRONT FENDERS (Left & Right, Y = +1.155 to +2.495, crisp gap behind hood & ahead of doors!)
    for side, tag in ((-1, "L"), (1, "R")):
        bm_ff = _build_fender_panel_bm(
            side, y_min=1.155, y_max=2.495, wheel_y=C.Y_FRONT,
            arch_r=0.495, arch_z=0.435, top_z_front=1.14, top_z_rear=1.24, bot_z=0.49, x_outer=0.895, x_tumble=0.855
        )
        objs[f"FRONT_FENDER_{tag}"] = mesh_from_bm(
            f"BODY_FrontFender_{tag}", bm_ff, col_body, mats["BODY_PAINT"], parent=parent_body
        )

    # 3. FOUR SEPARATE CREW-CAB DOORS (Crisp 24 mm 3D panel gaps + recessed window frames!)
    door_specs = [
        ("FL", -1, 0.264, 1.136, True),
        ("FR", +1, 0.264, 1.136, True),
        ("RL", -1, -0.556, 0.236, False),
        ("RR", +1, -0.556, 0.236, False),
    ]
    for dname, side, y0, y1, is_front in door_specs:
        bm_d = bmesh.new()
        # Lower sculpted door skin (Z = 0.50 to 1.24)
        ys_d = [y0, y0 + 0.04, 0.5 * (y0 + y1), y1 - 0.04, y1]
        secs = []
        for y in ys_d:
            # Crisp mid-door character crease at Z = 0.72 and shoulder line at Z = 1.24
            pts_out = [
                (side * 0.865, y, 0.505),
                (side * 0.892, y, 0.640),
                (side * 0.898, y, 0.740),
                (side * 0.895, y, 1.080),
                (side * 0.865, y, 1.238),
            ]
            pts_in = [(side * (abs(x) - 0.032), y, z) for (x, _, z) in reversed(pts_out)]
            secs.append(pts_out + pts_in)
        _add_lofted_panel(bm_d, secs, close_u=True, cap_ends=True)

        # Upper window frame pillars (real hollow window opening — NO painted flat windows!)
        # Top door header bar curving cleanly to roof rail (Z = 1.78, X = +/-0.745)
        y_top_rear = y0 + (0.015 if not is_front else 0.01)
        y_top_front = (y1 - 0.38) if is_front else (y1 - 0.01)
        # Front pillar of door (raked A-pillar for front door, straight B-pillar for rear door)
        bm_add_tube_path(
            bm_d,
            [(side * 0.862, y1 - 0.025, 1.235), (side * 0.748, y_top_front, 1.785)],
            0.022,
            segments=10,
        )
        # Rear vertical pillar of door
        bm_add_tube_path(
            bm_d,
            [(side * 0.862, y0 + 0.025, 1.235), (side * 0.748, y_top_rear, 1.785)],
            0.022,
            segments=10,
        )
        # Top window frame rail
        bm_add_tube_path(
            bm_d,
            [(side * 0.748, y_top_rear, 1.785), (side * 0.748, y_top_front, 1.785)],
            0.022,
            segments=10,
        )
        objs[f"DOOR_{dname}"] = mesh_from_bm(f"BODY_Door_{dname}", bm_d, col_body, mats["BODY_PAINT"], parent=parent_body)

    # 4. CAB SHELL (Roof, A/B/C Pillars, Back Cab Wall, Cowl, Rocker Sills & Dark Door Jamb Backing)
    bm_cab = bmesh.new()
    # Sculpted Cab Roof (Y = -0.58 to +0.76, crowning smoothly to Z = 1.825!)
    roof_secs = []
    for y, hw, z_edge, z_crown in [
        (-0.58, 0.745, 1.775, 1.815),
        (-0.20, 0.748, 1.785, 1.825),
        (+0.30, 0.745, 1.785, 1.825),
        (+0.75, 0.735, 1.768, 1.802),
    ]:
        top_p = [
            (-hw, y, z_edge),
            (-hw * 0.55, y, z_crown),
            (0.0, y, z_crown + 0.008),
            (+hw * 0.55, y, z_crown),
            (+hw, y, z_edge),
        ]
        bot_p = [(x * 0.96, y, z - 0.042) for (x, _, z) in reversed(top_p)]
        roof_secs.append(top_p + bot_p)
    _add_lofted_panel(bm_cab, roof_secs, close_u=True, cap_ends=True)

    # Cab Rear Wall (Y = -0.59, cleanly seated atop cab floor pan Z >= 0.65 -> clears frame rail!)
    bm_add_box(bm_cab, (0.0, -0.59, 0.96), (1.70, 0.052, 0.61), bevel_width=0.010)
    # Left & Right C-pillar cab corners framing rear window
    for side in (-1, 1):
        bm_add_box(bm_cab, (side * 0.69, -0.58, 1.51), (0.24, 0.085, 0.56), rot_euler=Euler((0, side * math.radians(-12), 0)), bevel_width=0.010)
        # A-pillar outer structure connecting cowl to roof front corners
        bm_add_cylinder_between(bm_cab, (side * 0.835, 1.155, 1.235), (side * 0.732, 0.745, 1.775), 0.036, 0.030, segments=12)
        # B-pillar structural post behind door seam
        bm_add_box(bm_cab, (side * 0.80, 0.248, 1.50), (0.045, 0.075, 0.56), rot_euler=Euler((0, side * math.radians(-12), 0)), bevel_width=0.006)
        # Lower painted rocker sill running beneath doors (Z = 0.46 to 0.505)
        bm_add_box(bm_cab, (side * 0.835, 0.28, 0.482), (0.11, 1.74, 0.052), bevel_width=0.008)

    # Cab floor pan & firewall (clean closed under-cab floor at Z = 0.625..0.655 -> completely above mid frame rails Z<=0.57!)
    bm_add_box(bm_cab, (0.0, 0.29, 0.640), (1.62, 1.66, 0.032), bevel_width=0.006)
    # Firewall separating engine bay from cab interior (Y = +1.14, cleanly above frame rails!)
    bm_add_box(bm_cab, (0.0, 1.14, 0.945), (1.62, 0.048, 0.59), bevel_width=0.008)
    # Cowl panel at base of windshield (Y = +1.15..+1.24, Z = 1.24)
    bm_add_box(bm_cab, (0.0, 1.16, 1.235), (1.66, 0.14, 0.040), bevel_width=0.006)
    objs["CAB_SHELL"] = mesh_from_bm("BODY_CabShell", bm_cab, col_body, mats["BODY_PAINT"], parent=parent_body)

    # Dark Recessed Panel-Gap Backing (behind door seams, hood perimeter & cab-to-bed reveal so gaps look sharp!)
    bm_gaps = bmesh.new()
    for side in (-1, 1):
        bm_add_box(bm_gaps, (side * 0.845, 0.28, 0.86), (0.025, 1.72, 0.72))
        # Dark B-pillar blackout applique
        bm_add_box(bm_gaps, (side * 0.815, 0.248, 1.51), (0.022, 0.088, 0.54), rot_euler=Euler((0, side * math.radians(-12), 0)), bevel_width=0.003)
    # Dark inner wheel well liners (front & rear — clean arched dark liners well clear of tires!)
    for wy in (C.Y_FRONT, C.Y_REAR):
        for side in (-1, 1):
            for k in range(12):
                a0 = math.radians(15.0 + 150.0 * k / 12.0)
                a1 = math.radians(15.0 + 150.0 * (k + 1) / 12.0)
                am = 0.5 * (a0 + a1)
                r_lin = 0.515
                ym = wy + r_lin * math.cos(am)
                zm = 0.435 + r_lin * math.sin(am)
                seg_l = r_lin * (a1 - a0) + 0.01
                # Keep rear liner strictly outboard of X = 0.62 so rear leaf spring, shock & frame stay 100% exposed!
                x_lin = side * (0.765 if wy < 0 else 0.755)
                w_lin = 0.24 if wy < 0 else 0.26
                bm_add_box(bm_gaps, (x_lin, ym, zm), (w_lin, seg_l, 0.014), rot_euler=Euler((am - math.pi / 2.0, 0, 0)))
    objs["PANEL_GAPS_LINERS"] = mesh_from_bm("BODY_GapBacking_WheelLiners", bm_gaps, col_body, mats["GAP_SHADOW"], parent=parent_body)

    # 5. RECESSED WINDOWS WITH REAL GLASS THICKNESS (Windshield, 4 Side Windows, Rear Cab Glass)
    bm_gl = bmesh.new()
    # Front Windshield (recessed 15 mm inside A-pillars, real 8 mm thickness!)
    ws_pts_out = [
        (-0.77, 1.155, 1.245), (+0.77, 1.155, 1.245),
        (+0.69, 0.745, 1.765), (-0.69, 0.745, 1.765),
    ]
    ws_n = Vector((0, 0.78, 0.62)).normalized() * 0.008
    v_o = [bm_gl.verts.new(Vector(p)) for p in ws_pts_out]
    v_i = [bm_gl.verts.new(Vector(p) - ws_n) for p in ws_pts_out]
    bm_gl.faces.new((v_o[0], v_o[1], v_o[2], v_o[3]))
    bm_gl.faces.new((v_i[3], v_i[2], v_i[1], v_i[0]))
    for k in range(4):
        kn = (k + 1) % 4
        bm_gl.faces.new((v_o[k], v_i[k], v_i[kn], v_o[kn]))

    # Rear Cab Window (recessed inside C-pillars!)
    bm_add_box(bm_gl, (0.0, -0.585, 1.50), (1.14, 0.009, 0.44))

    # 4 Recessed Side Door Windows (tumblehome-angled glass panes cleanly inset inside door window frames -> 0 clipping!)
    for side in (-1, 1):
        # Front door glass (strictly inside Y in [0.31, 1.04], Z in [1.26, 1.74])
        fg_out = [
            (side * 0.832, 0.315, 1.262), (side * 0.832, 1.040, 1.262),
            (side * 0.728, 0.750, 1.742), (side * 0.728, 0.315, 1.742),
        ]
        # Rear door glass (strictly inside Y in [-0.50, 0.19], Z in [1.26, 1.74])
        rg_out = [
            (side * 0.832, -0.500, 1.262), (side * 0.832, 0.190, 1.262),
            (side * 0.728, 0.190, 1.742), (side * 0.728, -0.495, 1.742),
        ]
        for pane in (fg_out, rg_out):
            gn = Vector((side * 0.007, 0, 0))
            vo = [bm_gl.verts.new(Vector(p)) for p in pane]
            vi = [bm_gl.verts.new(Vector(p) - gn) for p in pane]
            if side == 1:
                bm_gl.faces.new((vo[0], vo[1], vo[2], vo[3]))
                bm_gl.faces.new((vi[3], vi[2], vi[1], vi[0]))
            else:
                bm_gl.faces.new((vo[3], vo[2], vo[1], vo[0]))
                bm_gl.faces.new((vi[0], vi[1], vi[2], vi[3]))
            for k in range(4):
                kn = (k + 1) % 4
                bm_gl.faces.new((vo[k], vi[k], vi[kn], vo[kn]))
    objs["GLASS"] = mesh_from_bm("BODY_Windows_Glass", bm_gl, col_body, mats["GLASS"], smooth=False, edge_split_deg=None, parent=parent_body)

    # 6. PICKUP BED SIDES (Y = -2.55 to -0.64 -> crisp 45 mm cab-to-bed gap!)
    for side, tag in ((-1, "L"), (1, "R")):
        bm_bs = _build_fender_panel_bm(
            side, y_min=-2.555, y_max=-0.640, wheel_y=C.Y_REAR,
            arch_r=0.495, arch_z=0.435, top_z_front=1.245, top_z_rear=1.240, bot_z=0.51, x_outer=0.895, x_tumble=0.865
        )
        objs[f"BEDSIDE_{tag}"] = mesh_from_bm(
            f"BODY_Bedside_{tag}", bm_bs, col_body, mats["BODY_PAINT"], parent=parent_body
        )

    # 7. RIBBED 3D BED LINER (Zero Tire Clipping even at +95mm bump peak, zero bedside overlap!)
    #    - Center bed floor spans X in [-0.56, +0.56] at Z = 0.815 (strictly inboard of rear tires X >= 0.6625!)
    #    - Front & rear floor wings extend to X = +/-0.76 strictly OUTSIDE wheel-arch Y range [-2.08, -1.02]!
    #    - Raised wheel-well tubs arch cleanly ABOVE Z = 0.965 (peak tire top at f250 = 0.915 -> 50 mm clearance!)
    bm_bl = bmesh.new()
    # Center continuous corrugated bed floor (strictly between wheel wells: X in [-0.56, +0.56])
    bm_add_box(bm_bl, (0.0, -1.60, 0.815), (1.12, 1.84, 0.026), bevel_width=0.004)
    # Front-of-wheel and rear-of-wheel full-width floor extensions (Y in [-1.00, -0.68] and [-2.52, -2.10])
    bm_add_box(bm_bl, (0.0, -0.84, 0.815), (1.52, 0.32, 0.026), bevel_width=0.004)
    bm_add_box(bm_bl, (0.0, -2.31, 0.815), (1.52, 0.42, 0.026), bevel_width=0.004)
    # 9 real 3D longitudinal corrugation ribs along center bed floor
    for i in range(-4, 5):
        bm_add_box(bm_bl, (i * 0.120, -1.60, 0.836), (0.046, 1.76, 0.016), bevel_width=0.004)
    # Bed front bulkhead wall (Y = -0.675)
    bm_add_box(bm_bl, (0.0, -0.675, 1.03), (1.52, 0.036, 0.42), bevel_width=0.006)
    # Inner bed side walls & raised wheel-well tubs (strictly inboard of Bedside inner face X=0.843!)
    for side in (-1, 1):
        # Upper inner side wall cleanly above wheel arch (Z = 0.975..1.235)
        bm_add_box(bm_bl, (side * 0.755, -1.60, 1.105), (0.032, 1.84, 0.26), bevel_width=0.004)
        # Front & rear lower inner walls (strictly clear of wheel arch!)
        bm_add_box(bm_bl, (side * 0.755, -0.84, 0.90), (0.032, 0.32, 0.18), bevel_width=0.004)
        bm_add_box(bm_bl, (side * 0.755, -2.31, 0.90), (0.032, 0.42, 0.18), bevel_width=0.004)
        # Top dark matte bed rail cap sitting cleanly ATOP bedside (Z = 1.248..1.268 > bedside top 1.245!)
        bm_add_box(bm_bl, (side * 0.815, -1.60, 1.258), (0.115, 1.90, 0.020), bevel_width=0.005)
        # Inner wheel-well tub housing inside bed:
        # Vertical inboard wall at X = +/-0.575 (completely clear of tire X >= 0.6625!) + top cover at Z = 0.985 (50 mm above bump-peak tire!)
        bm_add_box(bm_bl, (side * 0.575, C.Y_REAR, 0.905), (0.030, 1.06, 0.175), bevel_width=0.006)
        bm_add_box(bm_bl, (side * 0.665, C.Y_REAR, 0.985), (0.205, 1.06, 0.030), bevel_width=0.008)
        # Front & rear end caps of wheel-well tub (at Y = -1.02 & -2.08 -> > 110 mm fore/aft of tire!)
        bm_add_box(bm_bl, (side * 0.665, -1.02, 0.905), (0.205, 0.028, 0.175), bevel_width=0.006)
        bm_add_box(bm_bl, (side * 0.665, -2.08, 0.905), (0.205, 0.028, 0.175), bevel_width=0.006)
    objs["BED_LINER"] = mesh_from_bm("BODY_BedLiner", bm_bl, col_body, mats["BED_LINER"], parent=parent_body)

    # 8. SEPARATE TAILGATE (Y = -2.555, crisp gap on left/right/bottom + sculpted styling crease + handle)
    bm_tg = bmesh.new()
    bm_add_box(bm_tg, (0.0, -2.550, 0.995), (1.54, 0.068, 0.475), bevel_width=0.010)
    # Sculpted horizontal indentation / expedition tailgate crease
    bm_add_box(bm_tg, (0.0, -2.582, 1.145), (1.44, 0.018, 0.075), bevel_width=0.005)
    objs["TAILGATE"] = mesh_from_bm("BODY_Tailgate", bm_tg, col_body, mats["BODY_PAINT"], parent=parent_body)

    # 9. FRONT GRILLE, EXPEDITION FRONT & REAR BUMPERS, FENDER FLARES, ROCK SLIDERS, HANDLES, MIRRORS, ROOF RAILS
    bm_trim = bmesh.new()
    # Front Grille surround (Y = +2.49 to +2.56, Z = 0.78 to 1.10)
    bm_add_box(bm_trim, (0.0, 2.515, 0.94), (1.04, 0.075, 0.30), bevel_width=0.010)
    # Horizontal slatted grille bars (real 3D bars, NO manufacturer badges!)
    for gz in (0.83, 0.885, 0.94, 0.995, 1.05):
        bm_add_box(bm_trim, (0.0, 2.558, gz), (0.96, 0.032, 0.022), bevel_width=0.004)
    # Vertical inner grille fins
    for gx in (-0.32, -0.16, 0.0, 0.16, 0.32):
        bm_add_box(bm_trim, (gx, 2.548, 0.94), (0.018, 0.025, 0.25), bevel_width=0.003)

    # Front Expedition Steel-Style Bumper (Y = +2.50 to +2.65 -> exact front tip Y=+2.65, bottom Z=0.46!)
    bm_add_box(bm_trim, (0.0, 2.585, 0.605), (1.76, 0.135, 0.255), bevel_width=0.018, bevel_segs=2)
    # Tapered front bumper corner wings wrapping smoothly to fender flares
    for side in (-1, 1):
        bm_add_box(
            bm_trim,
            (side * 0.82, 2.47, 0.61),
            (0.18, 0.22, 0.23),
            rot_euler=Euler((0, 0, side * math.radians(-18))),
            bevel_width=0.014,
        )
        # Integrated front recovery tow hooks protruding cleanly from bumper slots
        bm_add_box(bm_trim, (side * 0.38, 2.64, 0.525), (0.036, 0.095, 0.052), bevel_width=0.006)
        # Fog light bezels
        bm_add_cylinder_between(bm_trim, (side * 0.66, 2.61, 0.60), (side * 0.66, 2.655, 0.60), 0.045, 0.042, segments=16)

    # Rear Expedition Step Bumper (Y = -2.65 to -2.50 -> exact rear tip Y=-2.65, bottom Z=0.47!)
    bm_add_box(bm_trim, (0.0, -2.590, 0.575), (1.82, 0.125, 0.195), bevel_width=0.016, bevel_segs=2)
    # Center license plate recess & top step pad
    bm_add_box(bm_trim, (0.0, -2.595, 0.678), (1.66, 0.110, 0.018), bevel_width=0.004)
    for side in (-1, 1):
        bm_add_box(bm_trim, (side * 0.84, -2.49, 0.58), (0.14, 0.16, 0.185), bevel_width=0.012)

    # Side Rock Sliders / Step Bars (mounting struts terminate cleanly at frame outer face X=0.465!)
    for side in (-1, 1):
        bm_add_cylinder_between(bm_trim, (side * 0.895, -0.52, 0.435), (side * 0.895, 1.06, 0.435), 0.026, 0.026, segments=14)
        for sy in (-0.32, 0.28, 0.88):
            x_fr_out = C.frame_rail_x(sy) + 0.5 * C.FRAME_W + 0.005
            bm_add_cylinder_between(bm_trim, (side * x_fr_out, sy, 0.475), (side * 0.895, sy, 0.435), 0.018, 0.018, segments=10)

    # Four Pulled 3D Door Handles + Tailgate Handle
    for side in (-1, 1):
        for hy in (0.40, -0.40):
            bm_add_box(bm_trim, (side * 0.910, hy, 1.075), (0.032, 0.145, 0.036), bevel_width=0.006)
    bm_add_box(bm_trim, (0.0, -2.595, 1.150), (0.19, 0.030, 0.050), bevel_width=0.006)

    # Side Mirrors on twin aerodynamic stalks (Y = +0.96, Z = 1.29, extending cleanly to +/-1.04 m)
    for side in (-1, 1):
        bm_add_cylinder_between(bm_trim, (side * 0.855, 0.98, 1.265), (side * 0.945, 0.96, 1.300), 0.022, 0.018, segments=12)
        bm_add_box(bm_trim, (side * 1.005, 0.955, 1.335), (0.165, 0.115, 0.145), bevel_width=0.020, bevel_segs=2)

    # Low-Profile Expedition Roof Rack Side Rails (tops at exact Z = 1.850 m -> 1.85 m vehicle height!)
    for side in (-1, 1):
        bm_add_cylinder_between(bm_trim, (side * 0.62, -0.48, 1.836), (side * 0.62, 0.64, 1.836), 0.014, 0.014, segments=12)
        for ry in (-0.44, 0.08, 0.60):
            bm_add_box(bm_trim, (side * 0.62, ry, 1.815), (0.036, 0.065, 0.038), bevel_width=0.005)
    # 2 low crossbars
    for ry in (-0.34, 0.44):
        bm_add_box(bm_trim, (0.0, ry, 1.838), (1.24, 0.048, 0.020), bevel_width=0.005)

    # 3D Windshield Wipers resting at cowl
    for wx in (-0.36, 0.18):
        bm_add_cylinder_between(bm_trim, (wx, 1.16, 1.255), (wx + 0.42, 1.13, 1.295), 0.007, 0.006, segments=8)

    # Top tailgate cap & cowl grille louver
    bm_add_box(bm_trim, (0.0, -2.550, 1.242), (1.54, 0.078, 0.024), bevel_width=0.005)
    bm_add_box(bm_trim, (0.0, 1.17, 1.255), (1.56, 0.095, 0.016), bevel_width=0.004)

    objs["TRIM_BUMPERS_GRILLE"] = mesh_from_bm("BODY_Trim_Bumpers_Grille_Mirrors", bm_trim, col_body, mats["TRIM_DARK"], parent=parent_body)

    # Separate editable Fender Flares object
    bm_flares = bmesh.new()
    for wy in (C.Y_FRONT, C.Y_REAR):
        for side in (-1, 1):
            # Build flare directly into bm_flares
            n_seg = 24
            rings = []
            for i in range(n_seg + 1):
                ang = math.radians(12.0 + 156.0 * i / n_seg)
                cy = wy + math.cos(ang) * 0.492
                cz = 0.435 + math.sin(ang) * 0.492
                ry, rz = math.cos(ang), math.sin(ang)
                pts = [
                    (side * 0.870, cy, cz),
                    (side * 0.942, cy + ry * 0.005, cz + rz * 0.005),
                    (side * 0.950, cy + ry * 0.025, cz + rz * 0.025),
                    (side * 0.932, cy + ry * 0.068, cz + rz * 0.068),
                    (side * 0.892, cy + ry * 0.088, cz + rz * 0.088),
                    (side * 0.870, cy + ry * 0.072, cz + rz * 0.072),
                ]
                rings.append([bm_flares.verts.new(Vector(p)) for p in pts])
            for i in range(len(rings) - 1):
                rA, rB = rings[i], rings[i + 1]
                for s in range(6):
                    sn = (s + 1) % 6
                    bm_flares.faces.new((rA[s], rA[sn], rB[sn], rB[s]))
            bm_flares.faces.new(list(reversed(rings[0])))
            bm_flares.faces.new(rings[-1])
    objs["FENDER_FLARES"] = mesh_from_bm("BODY_FenderFlares", bm_flares, col_body, mats["TRIM_DARK"], parent=parent_body)

    # Brushed Aluminum Accents (Grille crossbar accent, bed tie-down D-rings, mirror reflective glass)
    bm_acc = bmesh.new()
    bm_add_box(bm_acc, (0.0, 2.570, 0.940), (0.98, 0.022, 0.032), bevel_width=0.004)
    for side in (-1, 1):
        for dy in (-2.38, -0.82):
            bm_add_box(bm_acc, (side * 0.72, dy, 0.835), (0.026, 0.048, 0.036), bevel_width=0.004)
    objs["BODY_ACCENTS"] = mesh_from_bm("BODY_BrushedAccents", bm_acc, col_body, mats["BRUSHED_ALUMINUM"], parent=parent_body)

    # 10. WARM 3D LED HEADLIGHTS & RED 3D LED TAILLIGHTS (Recessed housings + LED projectors/bars + clear lenses!)
    bm_hl_housing = bmesh.new()
    bm_hl_led = bmesh.new()
    bm_hl_amber = bmesh.new()
    bm_tl_red = bmesh.new()
    bm_lens = bmesh.new()

    for side in (-1, 1):
        # Front Headlight recess at X = +/-0.68, Y = +2.49, Z = 0.955
        bm_add_box(bm_hl_housing, (side * 0.675, 2.475, 0.955), (0.31, 0.11, 0.22), bevel_width=0.010)
        # Twin round LED projector lenses inside housing
        for dx_p in (-0.055, +0.055):
            bm_add_cylinder_between(bm_hl_led, (side * 0.675 + dx_p, 2.49, 0.955), (side * 0.675 + dx_p, 2.530, 0.955), 0.042, 0.036, segments=18)
        # Signature warm C-clamp DRL LED light bars
        bm_add_box(bm_hl_led, (side * 0.675, 2.532, 1.032), (0.27, 0.018, 0.018), bevel_width=0.004)
        bm_add_box(bm_hl_amber, (side * 0.805, 2.518, 0.955), (0.024, 0.045, 0.165), bevel_width=0.005)
        # Warm LED bumper fog light
        bm_add_cylinder_between(bm_hl_led, (side * 0.66, 2.638, 0.60), (side * 0.66, 2.652, 0.60), 0.032, 0.030, segments=16)
        # Clear outer headlight lens cover
        bm_add_box(bm_lens, (side * 0.68, 2.546, 0.955), (0.31, 0.016, 0.22), bevel_width=0.008)

        # Rear Taillight assembly at X = +/-0.825, Y = -2.53, Z = 0.985
        bm_add_box(bm_hl_housing, (side * 0.825, -2.515, 0.985), (0.12, 0.10, 0.36), bevel_width=0.010)
        # Twin vertical red LED light blades + horizontal brake segment
        bm_add_box(bm_tl_red, (side * 0.842, -2.558, 1.055), (0.075, 0.024, 0.135), bevel_width=0.006)
        bm_add_box(bm_tl_red, (side * 0.842, -2.558, 0.895), (0.075, 0.024, 0.125), bevel_width=0.006)
        bm_add_box(bm_hl_amber, (side * 0.842, -2.558, 0.975), (0.068, 0.022, 0.032), bevel_width=0.004)
        # Clear outer taillight cover
        bm_add_box(bm_lens, (side * 0.835, -2.570, 0.985), (0.125, 0.014, 0.36), bevel_width=0.008)

    # High-mounted 3rd red LED brake light on rear cab roof edge
    bm_add_box(bm_tl_red, (0.0, -0.592, 1.775), (0.28, 0.022, 0.030), bevel_width=0.005)

    objs["LIGHT_HOUSINGS"] = mesh_from_bm("BODY_LightHousings", bm_hl_housing, col_body, mats["TRIM_DARK"], parent=parent_body)
    objs["LED_HEADLIGHTS"] = mesh_from_bm("BODY_LED_Headlights", bm_hl_led, col_body, mats["LED_HEADLIGHT"], parent=parent_body)
    objs["LED_AMBER"] = mesh_from_bm("BODY_LED_AmberMarkers", bm_hl_amber, col_body, mats["LED_AMBER"], parent=parent_body)
    objs["LED_TAILLIGHTS"] = mesh_from_bm("BODY_LED_Taillights", bm_tl_red, col_body, mats["LED_TAILLIGHT"], parent=parent_body)
    objs["LIGHT_LENSES"] = mesh_from_bm("BODY_LightLenses", bm_lens, col_body, mats["LENS_CLEAR"], smooth=False, edge_split_deg=None, parent=parent_body)

    # ==========================================================================
    # PART B: VISIBLE 3D INTERIOR (in INTERIOR collection!)
    # ==========================================================================
    # 1. Dashboard, Instrument Binnacle, Infotainment Screen & Center Console
    bm_dash = bmesh.new()
    # Main dashboard beam spanning cab width (cleanly behind firewall Y<=1.09, inside cab width 1.52!)
    bm_add_box(bm_dash, (0.0, 0.92, 1.105), (1.52, 0.34, 0.20), bevel_width=0.022, bevel_segs=2)
    # Driver instrument cluster hood (left-hand drive at X = -0.40)
    bm_add_box(bm_dash, (-0.40, 0.87, 1.225), (0.38, 0.22, 0.088), bevel_width=0.018, bevel_segs=2)
    # Center rugged infotainment display
    bm_add_box(bm_dash, (0.0, 0.76, 1.180), (0.28, 0.032, 0.170), bevel_width=0.008)
    # Center console tunnel & storage armrest (strictly above cab floor Z=0.656!)
    bm_add_box(bm_dash, (0.0, 0.36, 0.815), (0.28, 0.94, 0.29), bevel_width=0.020, bevel_segs=2)
    # Gear shifter stalk & 4WD selector knob
    bm_add_cylinder_between(bm_dash, (-0.04, 0.56, 0.92), (-0.04, 0.52, 1.06), 0.014, 0.018, segments=12)
    bm_add_box(bm_dash, (-0.04, 0.52, 1.07), (0.068, 0.048, 0.045), bevel_width=0.008)
    bm_add_cylinder_between(bm_dash, (0.07, 0.62, 0.94), (0.07, 0.62, 0.97), 0.022, 0.020, segments=14)
    # Steering column + 3-spoke Steering Wheel (X = -0.40, Y = +0.62, Z = 1.14)
    bm_add_cylinder_between(bm_dash, (-0.40, 0.92, 1.08), (-0.40, 0.65, 1.15), 0.042, 0.038, segments=16)
    # Steering wheel rim (torus-like segmented ring tilted toward driver!)
    sw_c = Vector((-0.40, 0.635, 1.155))
    sw_tilt = Euler((math.radians(22), 0, 0)).to_matrix()
    ring_pts = []
    n_sw = 24
    for k in range(n_sw + 1):
        a = 2.0 * math.pi * k / n_sw
        p_loc = Vector((0.175 * math.cos(a), 0.0, 0.175 * math.sin(a)))
        ring_pts.append(sw_c + sw_tilt @ p_loc)
    bm_add_tube_path(bm_dash, ring_pts, 0.018, segments=10, cap_ends=False)
    # Center airbag hub & 3 spokes
    bm_add_cylinder_between(bm_dash, sw_c + sw_tilt @ Vector((0, 0.025, 0)), sw_c + sw_tilt @ Vector((0, -0.025, 0)), 0.068, 0.062, segments=16)
    for sa_deg in (0, 180, 270):
        a = math.radians(sa_deg)
        p_end = sw_c + sw_tilt @ Vector((0.17 * math.cos(a), 0.0, 0.17 * math.sin(a)))
        bm_add_cylinder_between(bm_dash, sw_c, p_end, 0.015, 0.013, segments=8)
    # Interior door trim cards (cleanly inside cab Y in [-0.52, 1.08], Z in [0.68, 1.18])
    for side in (-1, 1):
        bm_add_box(bm_dash, (side * 0.775, 0.28, 0.93), (0.044, 1.56, 0.48), bevel_width=0.010)
    objs["INT_DASH_STEERING"] = mesh_from_bm("INTERIOR_Dash_Console_SteeringWheel", bm_dash, col_interior, mats["INTERIOR_DASH"], parent=parent_body)

    # 2. Front Bolstered Bucket Seats (L & R) + Rear 3-Place Crew Bench Seat (strictly clear of rear cab wall!)
    bm_seats = bmesh.new()
    for sx in (-0.42, +0.42):
        bm_add_box(bm_seats, (sx, 0.30, 0.82), (0.48, 0.48, 0.13), bevel_width=0.032, bevel_segs=2)
        for bx in (-0.21, +0.21):
            bm_add_box(bm_seats, (sx + bx, 0.30, 0.88), (0.090, 0.44, 0.090), bevel_width=0.022, bevel_segs=2)
        bm_add_box(bm_seats, (sx, 0.05, 1.18), (0.46, 0.14, 0.60), rot_euler=Euler((math.radians(-14), 0, 0)), bevel_width=0.035, bevel_segs=2)
        bm_add_box(bm_seats, (sx, -0.03, 1.565), (0.24, 0.110, 0.18), rot_euler=Euler((math.radians(-8), 0, 0)), bevel_width=0.028, bevel_segs=2)
        for px in (-0.06, +0.06):
            bm_add_cylinder_between(bm_seats, (sx + px, -0.01, 1.44), (sx + px, -0.025, 1.50), 0.008, 0.008, segments=8)

    # Rear Crew-Cab Bench Seat (cleanly forward of rear cab wall Y=-0.562!)
    bm_add_box(bm_seats, (0.0, -0.22, 0.83), (1.36, 0.44, 0.14), bevel_width=0.032, bevel_segs=2)
    bm_add_box(bm_seats, (0.0, -0.44, 1.19), (1.36, 0.13, 0.56), rot_euler=Euler((math.radians(-8), 0, 0)), bevel_width=0.032, bevel_segs=2)
    for hx in (-0.44, 0.0, +0.44):
        bm_add_box(bm_seats, (hx, -0.47, 1.545), (0.22, 0.105, 0.170), bevel_width=0.024, bevel_segs=2)
    objs["INT_SEATS"] = mesh_from_bm("INTERIOR_Seats", bm_seats, col_interior, mats["INTERIOR_SEAT"], parent=parent_body)

    return objs
