"""
Main reproducible construction script for Blender Benchmark v2:
Working Pickup Truck & Slow Mechanical Inspection Film.

Usage:
    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python scripts/build_truck.py
"""

import os
import sys
import time
import bpy
from mathutils import Vector

# Ensure local modules directory is importable regardless of working directory
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(SCRIPT_DIR)
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from truck_modules import config as C
from truck_modules.geometry_utils import ensure_collection
from truck_modules.materials import create_all_materials
from truck_modules.build_chassis import build_chassis, build_drivetrain
from truck_modules.build_suspension import build_front_suspension, build_rear_suspension
from truck_modules.build_wheels import build_all_wheels
from truck_modules.build_body import build_body_and_interior
from truck_modules.build_environment import build_road_environment, build_lighting_and_world
from truck_modules.build_rig_and_camera import (
    animate_vehicle_and_suspension,
    build_cameras_and_render_setup,
    create_rig_controls,
    wire_drivetrain_and_suspension_rig,
)


def clear_default_scene():
    """Reset the default factory scene cleanly without leaving stray cubes/lights/cameras."""
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for mesh in list(bpy.data.meshes):
        bpy.data.meshes.remove(mesh, do_unlink=True)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat, do_unlink=True)
    for cam in list(bpy.data.cameras):
        bpy.data.cameras.remove(cam, do_unlink=True)
    for light in list(bpy.data.lights):
        bpy.data.lights.remove(light, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)


def configure_viewport_front_3q():
    """Set saved 3D viewport camera to open in a clean full-truck front three-quarter view."""
    view_pos = Vector((4.60, 5.10, 1.65))
    view_target = Vector((0.00, 0.15, 0.88))
    direction = (view_target - view_pos).normalized()
    view_quat = direction.to_track_quat("-Z", "Y")
    view_dist = (view_target - view_pos).length

    for window in bpy.context.window_manager.windows:
        for area in window.screen.areas:
            if area.type == "VIEW_3D":
                for space in area.spaces:
                    if space.type == "VIEW_3D":
                        space.clip_start = 0.05
                        space.clip_end = 500.0
                        r3d = space.region_3d
                        r3d.view_perspective = "PERSP"
                        r3d.view_location = view_target
                        r3d.view_rotation = view_quat
                        r3d.view_distance = view_dist


def build_all():
    t0 = time.perf_counter()
    clear_default_scene()

    # Metric units (1.0 m)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0

    # Create all 11 required collections
    col_names = [
        "BODY",
        "INTERIOR",
        "CHASSIS",
        "DRIVETRAIN",
        "FRONT_SUSPENSION",
        "REAR_SUSPENSION",
        "WHEELS",
        "RIG",
        "ROAD",
        "CAMERAS",
        "LIGHTS",
    ]
    cols = {name: ensure_collection(name) for name in col_names}

    # 1. Procedural PBR Materials
    mats = create_all_materials()

    # 2. Rig Controls (created first so every subsystem parents cleanly to live rig controls)
    rig = create_rig_controls(cols["RIG"])

    # 3. Body-on-Frame Chassis & Drivetrain (Priority Detail Area)
    build_chassis(cols["CHASSIS"], mats, rig["BODY"])
    drive_objs = build_drivetrain(cols["DRIVETRAIN"], mats, rig["BODY"])

    # 4. Front Double-Wishbone Suspension & Hero Solid-Axle Multi-Leaf Rear Suspension
    front_objs = build_front_suspension(
        cols["FRONT_SUSPENSION"], mats, rig["BODY"], rig["WHEELS"], rig["WHEEL_SPINS"], rig["STEERING"]
    )
    rear_objs = build_rear_suspension(
        cols["REAR_SUSPENSION"], mats, rig["BODY"], rig["REAR_AXLE"], rig["WHEEL_SPINS"]
    )

    # 5. Four Detailed Alloy Wheels & Chunky All-Terrain Tires
    build_all_wheels(cols["WHEELS"], mats, rig["WHEEL_SPINS"])

    # 6. Crew-Cab Expedition Body & Visible 3D Interior
    build_body_and_interior(cols["BODY"], cols["INTERIOR"], mats, rig["BODY"])

    # 7. Industrial Test Road Environment & Daylight + Underbody Fill Lighting
    build_road_environment(cols["ROAD"], mats)
    build_lighting_and_world(cols["LIGHTS"], rig["ROOT"])

    # 8. Wire Live Mechanical Constraints/Drivers & Animate 14-Second Drive + Suspension
    wire_drivetrain_and_suspension_rig(rig, drive_objs, front_objs, rear_objs)
    animate_vehicle_and_suspension(rig)

    # 9. Continuous 14s MAIN_CAMERA Choreography + 5 Named Inspection Cameras + Eevee Setup
    build_cameras_and_render_setup(cols["CAMERAS"], rig)

    # 10. Set initial frame, update depsgraph, pack any external resources, set front-3/4 viewport
    scene.frame_set(C.FRAME_START)
    bpy.context.view_layer.update()
    try:
        bpy.ops.file.pack_all()
    except Exception:
        pass
    configure_viewport_front_3q()

    # Save pickup_truck.blend in workspace root
    blend_path = os.path.join(PROJECT_ROOT, "pickup_truck.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    elapsed = time.perf_counter() - t0
    mesh_count = sum(1 for o in bpy.data.objects if o.type == "MESH")
    poly_count = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    print("=" * 72)
    print(f"BUILD COMPLETE: {blend_path}")
    print(f"Wall time:      {elapsed:.2f} s")
    print(f"Objects:        {len(bpy.data.objects)} total ({mesh_count} editable meshes, {poly_count:,} polygons)")
    print(f"Collections:    {list(cols.keys())}")
    print(f"Timeline:       Frames {scene.frame_start}-{scene.frame_end} @ {scene.render.fps} fps (14.0s)")
    print(f"Render Engine:  {scene.render.engine} ({scene.render.resolution_x}x{scene.render.resolution_y})")
    print("=" * 72)


if __name__ == "__main__":
    build_all()
