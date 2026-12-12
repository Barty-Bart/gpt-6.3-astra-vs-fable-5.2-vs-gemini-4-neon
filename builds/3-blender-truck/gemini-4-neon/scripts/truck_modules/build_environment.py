"""Build ROAD (neutral industrial test road with exact heightfield bumps & recessed
central inspection channel, curbs, markings, uncluttered industrial apron) and
LIGHTS (soft daylight sky + sun + subtle truck-mounted underbody bounce/fill lights)."""

import math
import bpy
import bmesh
from mathutils import Euler, Vector

from . import config as C
from .geometry_utils import (
    assign_material,
    bm_add_box,
    bm_add_cylinder_between,
    link_to_collection,
    mesh_from_bm,
)


def build_road_environment(col_road, mats):
    """Build exact-heightfield industrial test road & clean uncluttered proving-ground surroundings."""
    objs = {}

    # ------------------------------------------------------------------
    # 1. MAIN TEST ROAD MESH (Strictly evaluated from config.road_height(x, y)!)
    #    Dense X sampling around inspection channel edges & tire tracks,
    #    dense Y sampling around bumps so tire contact is mathematically exact!
    # ------------------------------------------------------------------
    xs = [
        -5.50, -3.50, -2.40, -1.80, -1.35, -1.05, -0.94, -0.80, -0.66, -0.54,
        -0.46, -0.42, -0.38, -0.35, -0.18, 0.00, 0.18, 0.35, 0.38, 0.42, 0.46,
        0.50, 0.56, 0.60, 0.66, 0.80, 0.94, 1.08, 1.25, 1.35, 1.45, 1.80, 2.40, 3.50, 5.50,
    ]
    # Dense Y grid (every 0.12 m across bumps & active driving zone, 0.50 m beyond)
    ys = []
    y = C.ROAD_Y_MIN
    while y <= C.ROAD_Y_MAX + 1e-6:
        ys.append(round(y, 4))
        in_detail = (
            (abs(y - C.BUMP1_Y) < C.BUMP1_HALF_W + 0.5)
            or (abs(y - C.BUMP2_Y) < C.BUMP2_HALF_W + 0.5)
            or (abs(y - C.BUMP_HERO_Y) < C.BUMP_HERO_HALF_W + 0.8)
            or (C.CHANNEL_Y_START - 0.5 <= y <= C.CHANNEL_Y_START + 2.5)
            or (C.CHANNEL_Y_END - 0.5 <= y <= C.CHANNEL_Y_END + 2.5)
        )
        y += 0.10 if in_detail else 0.35

    bm_road = bmesh.new()
    grid = []
    for yv in ys:
        row = []
        for xv in xs:
            zv = C.road_height(xv, yv)
            row.append(bm_road.verts.new((xv, yv, zv)))
        grid.append(row)

    # Create quad faces; assign material index 1 (HERO_BUMP) strictly on the hero rear-right bump faces
    # so the bump reads crisply in the inside-out rear suspension shot!
    for iy in range(len(ys) - 1):
        ym = 0.5 * (ys[iy] + ys[iy + 1])
        for ix in range(len(xs) - 1):
            xm = 0.5 * (xs[ix] + xs[ix + 1])
            f = bm_road.faces.new((grid[iy][ix], grid[iy][ix + 1], grid[iy + 1][ix + 1], grid[iy + 1][ix]))
            if (
                abs(ym - C.BUMP_HERO_Y) < C.BUMP_HERO_HALF_W * 0.92
                and C.BUMP_HERO_X_MIN + 0.04 < xm < C.BUMP_HERO_X_MAX - 0.04
            ):
                f.material_index = 1
            elif abs(xm) < C.CHANNEL_HALF_OUTER and C.CHANNEL_Y_START + 0.3 < ym < C.CHANNEL_Y_END + 1.5:
                f.material_index = 2  # Clean dark concrete inspection trench floor

    obj_road = mesh_from_bm(
        "ROAD_TestTrackSurface", bm_road, col_road, mats["ROAD_SURFACE"], smooth=True, edge_split_deg=45.0
    )
    obj_road.data.materials.append(mats["HERO_BUMP"])
    obj_road.data.materials.append(mats["CONCRETE"])
    objs["ROAD_SURFACE"] = obj_road

    # ------------------------------------------------------------------
    # 2. INSPECTION CHANNEL STEEL EDGE GUARDS & CONCRETE CURBS
    # ------------------------------------------------------------------
    bm_curb = bmesh.new()
    # Low industrial outer road curbs at X = +/-5.65 m
    for side in (-1, 1):
        bm_add_box(
            bm_curb,
            (side * 5.65, 0.5 * (C.ROAD_Y_MIN + C.ROAD_Y_MAX), 0.06),
            (0.32, C.ROAD_Y_MAX - C.ROAD_Y_MIN, 0.14),
            bevel_width=0.015,
        )
    # Wide flat uncluttered concrete industrial test apron extending out to horizon (+/-75 m)
    # Kept strictly outside road width X in [-5.5, +5.5] so it never interferes with channel!
    for side in (-1, 1):
        bm_add_box(
            bm_curb,
            (side * 42.0, 22.0, -0.04),
            (72.0, 140.0, 0.08),
        )
    # Far front & rear horizon apron extensions
    bm_add_box(bm_curb, (0.0, C.ROAD_Y_MAX + 35.0, -0.04), (160.0, 70.0, 0.08))
    bm_add_box(bm_curb, (0.0, C.ROAD_Y_MIN - 35.0, -0.04), (160.0, 70.0, 0.08))
    objs["CONCRETE_APRON"] = mesh_from_bm("ROAD_ConcreteApron_Curbs", bm_curb, col_road, mats["CONCRETE"], smooth=False, edge_split_deg=None)

    # Steel angle-iron edge guards along the recessed inspection channel lips (X = +/-0.47, flush at Z=0!)
    bm_steel = bmesh.new()
    ch_len = (C.CHANNEL_Y_END - C.CHANNEL_Y_START) - 1.0
    ch_ymid = 0.5 * (C.CHANNEL_Y_START + C.CHANNEL_Y_END) + 0.5
    for side in (-1, 1):
        bm_add_box(bm_steel, (side * 0.475, ch_ymid, -0.004), (0.035, ch_len, 0.008))
    objs["CHANNEL_GUARDS"] = mesh_from_bm("ROAD_InspectionChannelGuards", bm_steel, col_road, mats["CHASSIS_STEEL"], smooth=False, edge_split_deg=None)

    # ------------------------------------------------------------------
    # 3. PAINTED TEST-TRACK LANE LINES & DISTANCE MARKERS (gives clear speed sense!)
    # ------------------------------------------------------------------
    bm_paint = bmesh.new()
    # Continuous side boundary stripes at X = +/-2.60 m (raised 2 mm above Z=0)
    for side in (-1, 1):
        bm_add_box(bm_paint, (side * 2.60, 0.5 * (C.ROAD_Y_MIN + C.ROAD_Y_MAX), 0.0015), (0.12, C.ROAD_Y_MAX - C.ROAD_Y_MIN, 0.003))
    # Subtle transverse proving-ground station ticks every 4 meters along road shoulders
    for sy in range(-8, 52, 4):
        for side in (-1, 1):
            bm_add_box(bm_paint, (side * 2.15, float(sy), 0.0015), (0.55, 0.08, 0.003))
    objs["ROAD_MARKINGS"] = mesh_from_bm("ROAD_LaneMarkings", bm_paint, col_road, mats["ROAD_PAINT"], smooth=False, edge_split_deg=None)

    # Subtle distant industrial perimeter bollards (12 m off road edge -> completely uncluttered horizon!)
    bm_bol = bmesh.new()
    for sy in range(-8, 56, 12):
        for side in (-1, 1):
            bm_add_cylinder_between(bm_bol, (side * 8.5, float(sy), 0.0), (side * 8.5, float(sy), 0.95), 0.065, 0.065, segments=12)
    objs["PERIMETER_BOLLARDS"] = mesh_from_bm("ROAD_DistantBollards", bm_bol, col_road, mats["CHASSIS_STEEL"])

    return objs


def build_lighting_and_world(col_lights, vehicle_root):
    """Configure soft overcast/daylight sky world, soft key sun, sky fill, and
    subtle truck-parented underbody bounce/fill lights so undercarriage detail stays crisp."""
    scene = bpy.context.scene
    world = scene.world
    if world is None:
        world = bpy.data.worlds.new("World")
        scene.world = world

    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputWorld")
    out.location = (420, 0)
    bg = nt.nodes.new("ShaderNodeBackground")
    bg.location = (180, 0)
    bg.inputs["Strength"].default_value = 0.42

    # Blender 5.2 physical Multiple-Scattering Daylight Sky (soft overcast-bright proving ground)
    sky = nt.nodes.new("ShaderNodeTexSky")
    sky.location = (-160, 0)
    sky.sky_type = "MULTIPLE_SCATTERING"
    sky.sun_disc = False               # Dedicated SUN object gives crisper Eevee shadow control
    sky.sun_elevation = math.radians(38.0)
    sky.sun_rotation = math.radians(135.0)
    sky.air_density = 1.2
    sky.aerosol_density = 2.4          # Soft diffused overcast-daylight sky dome
    sky.ozone_density = 1.0
    nt.links.new(sky.outputs["Color"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])

    lights = {}

    # 1. Primary Soft Daylight SUN Light (angled from front-right high above so right side & front 3/4 gleam!)
    sun_data = bpy.data.lights.new("SUN_DaylightKey_Data", type="SUN")
    sun_data.energy = 3.4
    sun_data.color = (1.0, 0.975, 0.935)
    sun_data.angle = math.radians(4.2)  # Soft realistic outdoor daylight shadow penumbra
    sun_obj = bpy.data.objects.new("LIGHT_DaylightKey_Sun", sun_data)
    sun_obj.location = (12.0, 18.0, 22.0)
    sun_obj.rotation_euler = Euler((math.radians(48.0), math.radians(12.0), math.radians(-140.0)), "XYZ")
    link_to_collection(sun_obj, col_lights)
    lights["SUN_KEY"] = sun_obj

    # 2. Gentle Sky-Dome Overhead Rim/Fill AREA Light (follows truck root for consistent satin paint sheen!)
    sky_fill_data = bpy.data.lights.new("LIGHT_SkyFill_Data", type="AREA")
    sky_fill_data.shape = "RECTANGLE"
    sky_fill_data.size = 7.0
    sky_fill_data.size_y = 9.0
    sky_fill_data.energy = 260.0
    sky_fill_data.color = (0.86, 0.92, 1.0)
    sky_fill_obj = bpy.data.objects.new("LIGHT_SkyFill_Overhead", sky_fill_data)
    sky_fill_obj.parent = vehicle_root
    sky_fill_obj.location = (-2.5, 0.5, 6.5)
    sky_fill_obj.rotation_euler = Euler((math.radians(8.0), math.radians(-22.0), 0.0), "XYZ")
    link_to_collection(sky_fill_obj, col_lights)
    lights["SKY_FILL"] = sky_fill_obj

    # 3. Subtle Underbody Concrete-Bounce Fill Lights (parented to CTRL_VEHICLE_ROOT!)
    #    Placed slightly inside the inspection channel aiming UPWARD so every frame rail,
    #    driveshaft, U-joint, exhaust pipe, skid plate & bolt stays crisp and readable — NEVER black shadow!
    ub_specs = [
        ("LIGHT_UnderbodyBounce_Front", (0.0, 1.35, -0.06), (math.radians(180.0), 0.0, 0.0), 1.35, 2.20, 42.0, (0.94, 0.96, 1.0)),
        ("LIGHT_UnderbodyBounce_Mid", (0.0, -0.25, -0.06), (math.radians(180.0), 0.0, 0.0), 1.35, 2.20, 44.0, (0.95, 0.97, 1.0)),
        # Dedicated soft side-bounce fill inside rear chassis bay aiming gently toward rear-right leaf spring & shock!
        ("LIGHT_RearSusp_InspectionFill", (0.02, -1.20, 0.16), (math.radians(108.0), math.radians(15.0), math.radians(-68.0)), 0.85, 0.65, 22.0, (0.96, 0.98, 1.0)),
    ]
    for name, loc, rot, sx, sy, energy, color in ub_specs:
        ldata = bpy.data.lights.new(name + "_Data", type="AREA")
        ldata.shape = "RECTANGLE"
        ldata.size = sx
        ldata.size_y = sy
        ldata.energy = energy
        ldata.color = color
        ldata.spread = math.radians(135.0)
        lobj = bpy.data.objects.new(name, ldata)
        lobj.parent = vehicle_root
        lobj.location = loc
        lobj.rotation_euler = Euler(rot, "XYZ")
        link_to_collection(lobj, col_lights)
        lights[name] = lobj

    return lights
