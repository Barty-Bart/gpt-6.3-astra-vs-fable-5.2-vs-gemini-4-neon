"""Reproducible construction script for pickup_truck.blend.

    /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup \
        --python scripts/build_truck.py

Builds the whole scene from code (no external assets) and saves
pickup_truck.blend next to the scripts/ folder. Never renders.
"""
import os
import sys
import time

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from truck import meshkit as K                      # noqa: E402
from truck import materials, rig, wheels, body, chassis, drivetrain, suspension   # noqa: E402

OUT = os.path.join(os.path.dirname(HERE), 'pickup_truck.blend')
STAGES = os.environ.get('TRUCK_STAGES', 'all')


def reset_scene():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in list(bpy.data.collections):
        bpy.data.collections.remove(coll)
    for blocks in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights,
                   bpy.data.curves, bpy.data.images, bpy.data.actions):
        for b in list(blocks):
            blocks.remove(b)


def main():
    t0 = time.time()
    reset_scene()
    # collections in the requested order
    for name in ('BODY', 'INTERIOR', 'CHASSIS', 'DRIVETRAIN', 'FRONT_SUSPENSION', 'REAR_SUSPENSION',
                 'WHEELS', 'RIG', 'ROAD', 'CAMERAS', 'LIGHTS'):
        K.collection(name)
    materials.build()
    R = rig.build_controls()
    wheels.build(R)
    body.build(R)
    chassis.build(R)
    drivetrain.build(R)
    suspension.build_front(R)
    suspension.build_rear(R)
    if STAGES == 'all':
        from truck import environment, film
        environment.build(R)
        rig.animate(R)
        film.build(R)
    else:
        rig.animate(R)
    bpy.context.scene.frame_set(1)
    bpy.context.preferences.filepaths.save_version = 0      # no .blend1 backup next to the deliverable
    bpy.ops.wm.save_as_mainfile(filepath=OUT, compress=True)
    nobj = len(bpy.data.objects)
    ntri = sum(len(o.data.loop_triangles) or sum(len(p.vertices) - 2 for p in o.data.polygons)
               for o in bpy.data.objects if o.type == 'MESH')
    print('[build] saved %s  objects=%d  triangles~%d  wall=%.1fs' % (OUT, nobj, ntri, time.time() - t0))


if __name__ == '__main__':
    main()
