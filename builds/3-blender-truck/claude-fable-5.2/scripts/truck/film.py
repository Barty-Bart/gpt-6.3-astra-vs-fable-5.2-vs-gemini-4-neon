"""One continuous 14 s inspection shot, five static inspection cameras,
Eevee settings and the opening viewport.  Nothing in here renders."""
import math

import bpy
from mathutils import Vector

from . import meshkit as K
from . import params as P
from .rig import fcurves_of

# --------------------------------------------------------------------------
# Choreography.  All positions are in the truck frame (children of
# CTRL_VEHICLE_ROOT: +X forward, +Y left, +Z up, ground z = 0), so the path
# stays valid wherever the truck is on the road.
#   frame: (camera position, aim point, lens mm, focus distance m)
# --------------------------------------------------------------------------
HOLD_CAM = (-0.80, 0.06, 0.20)
HOLD_AIM = (-1.552, -0.41, 0.54)
HOLD_LENS = 26.0

KEYS = [
    # 1  side-profile tracking -------------------------------------------
    (1,   (-0.30, -5.75, 0.84), (0.05, 0.0, 0.90), 28.0, 5.6),
    (54,  (0.45, -5.70, 0.84),  (0.10, 0.0, 0.90), 28.0, 5.6),
    (84,  (1.80, -5.25, 0.84),  (0.30, 0.0, 0.86), 27.0, 5.3),
    # 2  front three-quarter arc, descend, slide under the bumper ---------
    (97,  (4.30, -3.55, 0.86),  (0.90, 0.0, 0.74), 26.0, 4.8),
    (108, (4.75, -1.55, 0.50),  (1.70, 0.0, 0.60), 24.0, 3.2),
    (115, (3.95, -0.36, 0.13),  (2.00, 0.0, 0.50), 21.0, 1.9),
    (121, (2.95, 0.00, -0.14),  (2.10, 0.0, 0.36), 19.0, 0.85),
    # 3  slow undercarriage glide, front to rear (inside the channel) ------
    (145, (2.10, 0.00, -0.15),  (1.38, 0.0, 0.50), 18.0, 0.60),
    (169, (1.25, 0.00, -0.15),  (0.52, 0.0, 0.50), 18.0, 0.60),
    (193, (0.40, 0.00, -0.15),  (-0.34, 0.0, 0.50), 18.0, 0.60),
    (216, (-0.46, 0.02, -0.04), (-1.20, -0.26, 0.46), 20.0, 0.80),
    # 4  inside-out pan onto the rear-right suspension, steady hold --------
    (225, HOLD_CAM, HOLD_AIM, HOLD_LENS, 0.98),
    (281, HOLD_CAM, HOLD_AIM, HOLD_LENS, 0.98),
    # 5  pull out under the sill, orbit round the wheel to the rear 3/4 ----
    (289, (-0.75, -0.36, 0.20), (-1.52, -0.58, 0.47), 25.0, 0.90),
    (297, (-0.68, -0.80, 0.21), (-1.50, -0.58, 0.47), 24.0, 0.90),
    (305, (-0.50, -1.55, 0.34), (-1.48, -0.55, 0.50), 24.0, 1.4),
    (313, (-1.20, -2.95, 0.76), (-1.60, -0.45, 0.60), 26.0, 2.6),
    (321, (-2.85, -3.75, 1.15), (-1.20, -0.20, 0.70), 27.0, 3.9),
    (329, (-3.95, -3.80, 1.38), (-0.75, -0.05, 0.78), 28.0, 4.9),
    # from here the camera is almost stationary in the world: the truck drives away
    (336, (-4.76, -3.75, 1.45), (-0.60, 0.0, 0.80), 28.0, 5.6),
    (360, (-7.26, -3.70, 1.50), (-0.50, 0.0, 0.80), 28.0, 7.6),
]
FLAT = {225, 281}                               # keys with zero-slope handles (steady hold)

INSPECTION_CAMS = [
    # name, position, aim, lens
    ('CAM_SIDE_PROFILE',     (0.0, -9.0, 1.00),    (0.0, 0.0, 0.85),     40.0),
    ('CAM_FRONT_3Q',         (5.9, -4.3, 1.60),    (0.2, 0.0, 0.80),     35.0),
    ('CAM_UNDERSIDE',        (2.30, 0.0, -0.10),   (0.55, 0.0, 0.62),    15.0),
    ('CAM_REAR_SUSP_INSIDE', HOLD_CAM,             HOLD_AIM,             HOLD_LENS),
    ('CAM_REAR_3Q',          (-6.2, -4.1, 1.70),   (-0.3, 0.0, 0.80),    35.0),
]


def _look_quat(pos, aim):
    return (Vector(aim) - Vector(pos)).to_track_quat('-Z', 'Y')


def _camera(name, CAMS, parent, pos, lens):
    cd = bpy.data.cameras.new(name)
    cd.lens = lens
    cd.sensor_width = 36.0
    cd.clip_start = 0.03
    cd.clip_end = 600.0
    cd.display_size = 0.25                              # small gizmo: keeps the opening view clean
    ob = bpy.data.objects.new(name, cd)
    CAMS.objects.link(ob)
    K.place(ob, parent, pos)
    return ob


def _set(obj, path, value, default=None):
    """Assign a nested RNA property if this Blender version has it."""
    parts = path.split('.')
    try:
        for p in parts[:-1]:
            obj = getattr(obj, p)
        setattr(obj, parts[-1], value)
        return True
    except (AttributeError, TypeError):
        return False


def build(R):
    scene = bpy.context.scene
    root = R['root']
    CAMS = K.collection('CAMERAS')
    LIGHTS = K.collection('LIGHTS')

    # ---------------- main camera + aim target ----------------
    aim = K.empty('MAIN_CAMERA_AIM', KEYS[0][2], root, CAMS, 0.12, 'SPHERE')
    aim['about'] = 'Look-at target of MAIN_CAMERA (keyed in truck space)'
    cam = _camera('MAIN_CAMERA', CAMS, root, KEYS[0][1], KEYS[0][3])
    tr = cam.constraints.new('TRACK_TO')
    tr.name = 'Look at MAIN_CAMERA_AIM'
    tr.target = aim
    tr.track_axis = 'TRACK_NEGATIVE_Z'
    tr.up_axis = 'UP_Y'
    cd = cam.data
    cd.dof.use_dof = True
    cd.dof.aperture_fstop = 11.0
    cd.dof.aperture_blades = 7

    for f, cpos, apos, lens, focus in KEYS:
        cam.location = cpos
        cam.keyframe_insert('location', frame=f)
        aim.location = apos
        aim.keyframe_insert('location', frame=f)
        cd.lens = lens
        cd.keyframe_insert('lens', frame=f)
        cd.dof.focus_distance = focus
        cd.keyframe_insert('dof.focus_distance', frame=f)
    for idb in (cam, aim, cd):
        for fc in fcurves_of(idb):
            for kp in fc.keyframe_points:
                kp.interpolation = 'BEZIER'
                f = int(round(kp.co.x))
                if f in FLAT:
                    kp.handle_left_type = kp.handle_right_type = 'FREE'
                    kp.handle_left = (kp.co.x - 3.0, kp.co.y)
                    kp.handle_right = (kp.co.x + 3.0, kp.co.y)
                else:
                    kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
            fc.update()
    cam.location = KEYS[0][1]
    aim.location = KEYS[0][2]
    cd.lens = KEYS[0][3]
    cd.dof.focus_distance = KEYS[0][4]

    # ---------------- inspection cameras ----------------
    for name, pos, target, lens in INSPECTION_CAMS:
        ob = _camera(name, CAMS, root, pos, lens)
        ob.rotation_euler = _look_quat(pos, target).to_euler()
        ob.data.dof.use_dof = False
        if name == 'CAM_UNDERSIDE':
            ob['about'] = 'Sits in the inspection channel below the road surface, looking up and aft'
        if name == 'CAM_REAR_SUSP_INSIDE':
            ob['about'] = 'Same pose as the MAIN_CAMERA hold for the rear-right bump (frames 225-280)'

    # ---------------- lights that travel with the truck ----------------
    fill = bpy.data.lights.new('LIGHT_UNDERBODY_FILL', 'AREA')
    fill.shape = 'RECTANGLE'
    fill.size = 5.4
    fill.size_y = 0.80
    fill.energy = 9.0
    fill.color = (1.0, 0.96, 0.90)
    _set(fill, 'use_shadow', False)
    fo = bpy.data.objects.new('LIGHT_UNDERBODY_FILL', fill)
    LIGHTS.objects.link(fo)
    K.place(fo, root, (-0.1, 0.0, -0.30))
    fo.rotation_euler = (math.pi, 0, 0)                 # emits upwards into the chassis

    hero = bpy.data.lights.new('LIGHT_REAR_SUSP_FILL', 'AREA')
    hero.shape = 'RECTANGLE'
    hero.size = 0.50
    hero.size_y = 0.30
    hero.energy = 2.5
    hero.color = (1.0, 0.95, 0.88)
    ho = bpy.data.objects.new('LIGHT_REAR_SUSP_FILL', hero)
    LIGHTS.objects.link(ho)
    hp = (-0.95, 0.18, 0.06)
    K.place(ho, root, hp)
    ho.rotation_euler = _look_quat(hp, (-1.55, -0.60, 0.45)).to_euler()

    insp = bpy.data.lights.new('LIGHT_CAMERA_INSPECTION', 'POINT')
    insp.shadow_soft_size = 0.06
    insp.color = (1.0, 0.97, 0.93)
    io = bpy.data.objects.new('LIGHT_CAMERA_INSPECTION', insp)
    LIGHTS.objects.link(io)
    io.parent = cam
    io.location = (0.10, 0.08, 0.02)                    # just beside the lens
    for f, e in ((104, 0.0), (121, 3.0), (292, 3.0), (306, 0.0)):
        insp.energy = e
        insp.keyframe_insert('energy', frame=f)
    insp.energy = 0.0

    # ---------------- scene / Eevee ----------------
    r = scene.render
    try:
        r.engine = 'BLENDER_EEVEE'
    except TypeError:
        r.engine = 'BLENDER_EEVEE_NEXT'
    r.resolution_x, r.resolution_y = P.RES
    r.resolution_percentage = 100
    r.fps = P.FPS
    r.fps_base = 1.0
    scene.frame_start = P.F_START
    scene.frame_end = P.F_END
    scene.camera = cam
    r.use_motion_blur = True
    r.motion_blur_shutter = 0.18
    r.film_transparent = False
    r.image_settings.file_format = 'PNG'
    r.filepath = '//render/frame_'
    ee = scene.eevee
    _set(ee, 'taa_render_samples', 64)
    _set(ee, 'taa_samples', 16)
    _set(ee, 'use_raytracing', True)
    _set(ee, 'ray_tracing_method', 'SCREEN')
    _set(ee, 'ray_tracing_options.resolution_scale', '2')
    _set(ee, 'use_shadows', True)
    _set(ee, 'shadow_ray_count', 2)
    _set(ee, 'shadow_step_count', 6)
    _set(ee, 'use_fast_gi', True)
    _set(ee, 'fast_gi_method', 'GLOBAL_ILLUMINATION')
    _set(ee, 'motion_blur_steps', 4)
    _set(ee, 'motion_blur_depth_scale', 100.0)
    _set(ee, 'bokeh_max_size', 24.0)
    _set(ee, 'use_overscan', True)
    _set(ee, 'overscan_size', 3.0)
    vs = scene.view_settings
    try:
        vs.view_transform = 'AgX'
        vs.look = 'AgX - Medium High Contrast'
    except TypeError:
        pass
    vs.exposure = 0.0

    # timeline markers for the five beats of the shot
    for name, f in (('1_SIDE_PROFILE', 1), ('2_FRONT_3Q_DESCENT', 85), ('3_UNDERCARRIAGE_GLIDE', 121),
                    ('4_REAR_RIGHT_SUSPENSION', 217), ('RR_BUMP_START', 225), ('RR_BUMP_PEAK', 250),
                    ('RR_BUMP_END', 280), ('5_PULL_OUT', 289)):
        scene.timeline_markers.new(name, frame=f)

    for ob in bpy.data.objects:
        if ob.name.startswith('CTRL_'):
            ob.show_name = True
    _opening_view(scene)


def _opening_view(scene):
    """Every 3D viewport opens on a clean front three-quarter view of the truck."""
    eye = Vector((5.5, -4.6, 2.3))
    target = Vector((0.0, 0.0, 0.85))
    quat = (target - eye).to_track_quat('-Z', 'Y')
    n = 0
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type != 'VIEW_3D':
                continue
            for space in area.spaces:
                if space.type != 'VIEW_3D':
                    continue
                r3d = space.region_3d
                if r3d is not None:
                    r3d.view_perspective = 'PERSP'
                    r3d.view_location = target
                    r3d.view_rotation = quat
                    r3d.view_distance = (target - eye).length
                    n += 1
                space.lens = 50.0
                space.clip_start = 0.02
                space.clip_end = 1000.0
                space.shading.type = 'SOLID'
                space.shading.light = 'STUDIO'
                space.shading.color_type = 'MATERIAL'
                _set(space, 'shading.show_cavity', True)
                _set(space, 'shading.show_shadows', False)
                ov = space.overlay
                ov.show_relationship_lines = False
                ov.show_floor = False
                ov.show_axis_x = ov.show_axis_y = False
                _set(ov, 'show_extras', True)           # rig controls stay visible and selectable
                _set(ov, 'show_cursor', False)
    scene.cursor.location = (0, 0, 0)
    print('[film] opening viewport set on %d region(s)' % n)
