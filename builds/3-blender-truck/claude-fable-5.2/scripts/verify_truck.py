"""Read-only verification of pickup_truck.blend.

Run in a *separate* background Blender process on the saved file:

    /Applications/Blender.app/Contents/MacOS/Blender --background pickup_truck.blend \
        --python-exit-code 1 --python scripts/verify_truck.py

Everything is measured on the evaluated dependency graph (drivers,
constraints, shape keys and hooks applied).  The script never renders,
never saves and never modifies the file.  Exit code 0 = all checks passed.
Add `-- --report` for a per-frame "what is in front of the lens" tally.
"""
import math
import sys
import time

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
from mathutils.bvhtree import BVHTree

T0 = time.time()
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
REPORT = '--report' in ARGS

FRAMES = (1, 48, 96, 150, 195, 225, 250, 275, 315, 336)
F0, F1 = 1, 336
SEGMENTS = (('1 side profile', 1, 84), ('2 front 3/4 + descent', 85, 120),
            ('3 undercarriage glide', 121, 216), ('4 rear-right suspension', 217, 288),
            ('5 pull-out', 289, 336))
VEHICLE_COLLS = ('BODY', 'INTERIOR', 'CHASSIS', 'DRIVETRAIN', 'FRONT_SUSPENSION',
                 'REAR_SUSPENSION', 'WHEELS')
ALL_COLLS = VEHICLE_COLLS + ('RIG', 'ROAD', 'CAMERAS', 'LIGHTS')
WHEELS = ('FL', 'FR', 'RL', 'RR')

CAM_SPHERE_R = 0.06          # camera body bounding sphere (m)
CAM_MIN_CLEAR = 0.08         # required distance lens-centre -> nearest surface (m)
TIRE_TOL = 0.003             # allowed tyre float / sink (m)
TRAVEL_LIMIT = 0.080

scene = bpy.context.scene
D = bpy.data.objects
RESULTS = []


def check(name, ok, detail=''):
    RESULTS.append((name, bool(ok), detail))
    print('  [%s] %s%s' % ('PASS' if ok else 'FAIL', name, (' -- ' + detail) if detail else ''))


def section(title):
    print('\n== %s' % title)


def dg():
    return bpy.context.evaluated_depsgraph_get()


def go(frame):
    scene.frame_set(frame)
    return dg()


def wpos(name, g):
    return D[name].evaluated_get(g).matrix_world.translation.copy()


def world_mesh(ob, g):
    e = ob.evaluated_get(g)
    me = e.to_mesh()
    mw = e.matrix_world
    vs = [mw @ v.co for v in me.vertices]
    polys = [tuple(p.vertices) for p in me.polygons]
    e.to_mesh_clear()
    return vs, polys


def coll_objects(names, kind='MESH'):
    out = []
    for n in names:
        c = bpy.data.collections.get(n)
        if c:
            out += [o for o in c.objects if o.type == kind]
    return out


VEH = coll_objects(VEHICLE_COLLS)
ROAD_OBJS = coll_objects(('ROAD',))
MESHES = VEH + ROAD_OBJS


def is_rigid(ob):
    return not ob.modifiers and not (ob.data.shape_keys and len(ob.data.shape_keys.key_blocks) > 1)


# ---------------------------------------------------------------- road ----
_road = {}


def road_bvh():
    if 'bvh' not in _road:
        g = dg()
        vs, polys = world_mesh(D['ROAD_SURFACE'], g)
        _road['bvh'] = BVHTree.FromPolygons(vs, polys)
    return _road['bvh']


def road_z(x, y):
    hit = road_bvh().ray_cast(Vector((x, y, 5.0)), Vector((0, 0, -1)))
    return hit[0].z if hit[0] is not None else 0.0


# ------------------------------------------------- nearest-surface query ----
_local_bvh = {}


def nearest_surface(p, g, limit=3.0):
    """Distance from world point p to the closest mesh surface, and its owner."""
    best, who = limit, None
    for ob in MESHES:
        e = ob.evaluated_get(g)
        mw = e.matrix_world
        cs = [mw @ Vector(c) for c in e.bound_box]
        d2 = 0.0
        for k in range(3):
            lo = min(c[k] for c in cs)
            hi = max(c[k] for c in cs)
            if p[k] < lo:
                d2 += (lo - p[k]) ** 2
            elif p[k] > hi:
                d2 += (p[k] - hi) ** 2
        if d2 >= best * best:
            continue
        sc = mw.to_scale()
        uniform = max(abs(sc.x - 1), abs(sc.y - 1), abs(sc.z - 1)) < 1e-5
        if is_rigid(ob) and uniform:
            bvh = _local_bvh.get(ob.name)
            if bvh is None:
                me = e.to_mesh()
                bvh = BVHTree.FromPolygons([v.co.copy() for v in me.vertices],
                                           [tuple(q.vertices) for q in me.polygons])
                e.to_mesh_clear()
                _local_bvh[ob.name] = bvh
            hit = bvh.find_nearest(mw.inverted() @ p, best)
        else:
            vs, polys = world_mesh(ob, g)
            hit = BVHTree.FromPolygons(vs, polys).find_nearest(p, best)
        if hit[0] is not None and hit[3] < best:
            best, who = hit[3], ob.name
    return best, who


# ----------------------------------------------------------- lens tally ----
def lens_tally(cam, g, nx=64, ny=36):
    """Cast an nx*ny grid of rays through the camera frame; return
    {object name: fraction of frame} for the first surface hit."""
    e = cam.evaluated_get(g)
    mw = e.matrix_world
    fr = e.data.view_frame(scene=scene)          # 4 corners in camera space
    xs = [c.x for c in fr]
    ys = [c.y for c in fr]
    z = fr[0].z
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    org = mw.translation
    rot = mw.to_3x3()
    tally = {}
    for j in range(ny):
        for i in range(nx):
            d = Vector((x0 + (x1 - x0) * (i + 0.5) / nx, y0 + (y1 - y0) * (j + 0.5) / ny, z))
            d = (rot @ d).normalized()
            hit, loc, nrm, idx, ob, mat = scene.ray_cast(g, org + d * e.data.clip_start, d)
            key = ob.name if hit else '<sky>'
            tally[key] = tally.get(key, 0) + 1
    n = float(nx * ny)
    return {k: v / n for k, v in tally.items()}


def coll_of(name):
    ob = D.get(name)
    return ob.users_collection[0].name if ob else name


def frac(tally, pred):
    return sum(v for k, v in tally.items() if pred(k))


def in_frame(cam, pts, g, margin=0.0):
    e = cam.evaluated_get(g)
    n = 0
    for p in pts:
        c = world_to_camera_view(scene, e, p)
        if c.z > 0 and -margin <= c.x <= 1 + margin and -margin <= c.y <= 1 + margin:
            n += 1
    return n


def vehicle_bbox(g, colls=VEHICLE_COLLS):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for ob in coll_objects(colls):
        e = ob.evaluated_get(g)
        for c in e.bound_box:
            w = e.matrix_world @ Vector(c)
            for k in range(3):
                lo[k] = min(lo[k], w[k])
                hi[k] = max(hi[k], w[k])
    return lo, hi


def spin_angle(w, g):
    """Rotation of the wheel about its axle (rad, +ve = rolling forward)."""
    ax = D['RIG_SPIN_' + w].evaluated_get(g).matrix_world.to_3x3() @ Vector((1, 0, 0))
    return math.atan2(-ax.z, ax.x)


def body_local(p, g):
    return D['CTRL_BODY'].evaluated_get(g).matrix_world.inverted() @ p


def leaf_arc(name, g):
    """Arc height of a leaf pack in the body frame: mean eye height minus
    spring-seat height (m).  A flatter spring has a smaller arc."""
    vs, _ = world_mesh(D[name], g)
    inv = D['CTRL_BODY'].evaluated_get(g).matrix_world.inverted()
    loc = [inv @ v for v in vs]
    xa = min(v.x for v in loc)
    xb = max(v.x for v in loc)
    xm = 0.5 * (xa + xb)
    ends = [v.z for v in loc if v.x < xa + 0.05 or v.x > xb - 0.05]
    mid = [v.z for v in loc if abs(v.x - xm) < 0.04]
    return sum(ends) / len(ends) - sum(mid) / len(mid)


def axial_extent(names, a, b, g):
    """Overall length of a set of meshes measured along the a->b axis."""
    ax = (b - a).normalized()
    lo, hi = 1e9, -1e9
    for n in names:
        vs, _ = world_mesh(D[n], g)
        for v in vs:
            t = (v - a).dot(ax)
            lo = min(lo, t)
            hi = max(hi, t)
    return hi - lo


def overlap_count(a, b, g, cache):
    for n in (a, b):
        if n not in cache:
            vs, polys = world_mesh(D[n], g)
            lo = Vector([min(v[k] for v in vs) for k in range(3)])
            hi = Vector([max(v[k] for v in vs) for k in range(3)])
            cache[n] = (BVHTree.FromPolygons(vs, polys), lo, hi)
    A, B = cache[a], cache[b]
    if any(A[1][k] > B[2][k] or B[1][k] > A[2][k] for k in range(3)):
        return 0
    return len(A[0].overlap(B[0]))


# ==========================================================================
print('verify_truck.py  --  %s' % bpy.data.filepath)
print('Blender %s' % bpy.app.version_string)

# ------------------------------------------------------------- 1 scene ----
section('1. Scene, deliverables, render settings (nothing is rendered)')
r = scene.render
check('file is a saved .blend', bool(bpy.data.filepath))
missing = [c for c in ALL_COLLS if c not in bpy.data.collections]
check('collections %s' % ', '.join(ALL_COLLS), not missing, 'missing: %s' % missing if missing else
      ', '.join('%s=%d' % (c, len(bpy.data.collections[c].objects)) for c in ALL_COLLS))
cams = ('MAIN_CAMERA', 'CAM_SIDE_PROFILE', 'CAM_FRONT_3Q', 'CAM_UNDERSIDE', 'CAM_REAR_SUSP_INSIDE',
        'CAM_REAR_3Q')
missing = [c for c in cams if c not in D or D[c].type != 'CAMERA']
check('MAIN_CAMERA + five inspection cameras', not missing, 'missing: %s' % missing if missing else '')
check('scene camera is MAIN_CAMERA', scene.camera is not None and scene.camera.name == 'MAIN_CAMERA')
check('render engine is Eevee', r.engine.startswith('BLENDER_EEVEE'), r.engine)
check('1920x1080 @ 100 %, 24 fps', (r.resolution_x, r.resolution_y, r.resolution_percentage) ==
      (1920, 1080, 100) and abs(r.fps / r.fps_base - 24.0) < 1e-6,
      '%dx%d %d%% %.3f fps' % (r.resolution_x, r.resolution_y, r.resolution_percentage, r.fps / r.fps_base))
check('frame range 1-336 (14.0 s)', (scene.frame_start, scene.frame_end) == (F0, F1),
      '%d-%d' % (scene.frame_start, scene.frame_end))
check('motion blur enabled, subtle shutter', r.use_motion_blur and 0.05 <= r.motion_blur_shutter <= 0.5,
      'shutter %.2f' % r.motion_blur_shutter)
mc = D['MAIN_CAMERA'].data
check('depth of field enabled, subtle aperture', mc.dof.use_dof and mc.dof.aperture_fstop >= 4.0,
      'f/%.1f' % mc.dof.aperture_fstop)
ctrls = ('CTRL_VEHICLE_ROOT', 'CTRL_BODY', 'CTRL_STEERING', 'CTRL_WHEEL_SPIN', 'CTRL_SUSP_FL',
         'CTRL_SUSP_FR', 'CTRL_SUSP_RL', 'CTRL_SUSP_RR')
missing = [c for c in ctrls if c not in D]
check('named rig controls present', not missing, ', '.join(ctrls) if not missing else 'missing: %s' % missing)
unpacked = [i.name for i in bpy.data.images if i.source == 'FILE' and not i.packed_file]
check('no external / unpacked image textures', not unpacked,
      '%d image datablock(s), all procedural' % len(bpy.data.images) if not unpacked else str(unpacked))
check('no linked libraries (all geometry local & editable)', len(bpy.data.libraries) == 0)
non_mesh = [o.name for o in coll_objects(VEHICLE_COLLS, 'CURVE') + coll_objects(VEHICLE_COLLS, 'FONT')]
check('vehicle is real editable mesh geometry', len(VEH) > 100 and not non_mesh,
      '%d mesh objects, %d triangles' % (len(VEH), sum(sum(len(p.vertices) - 2 for p in o.data.polygons)
                                                       for o in VEH)))
cam_markers = [m.name for m in scene.timeline_markers if m.camera is not None]
check('single continuous shot (no camera-switch markers)', not cam_markers)
persp = []
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            for sp in area.spaces:
                if sp.type == 'VIEW_3D' and sp.region_3d is not None:
                    r3 = sp.region_3d
                    fwd = r3.view_rotation @ Vector((0, 0, -1))
                    eye = r3.view_location - fwd * r3.view_distance
                    persp.append((screen.name, r3.view_perspective, eye))
ok = bool(persp) and all(p[1] == 'PERSP' and p[2].x > 3.0 and p[2].y < -3.0 and 1.0 < p[2].z < 5.0
                         for p in persp)
check('file opens on a front three-quarter view of the whole truck', ok,
      '%d viewport(s); eye = (%.1f, %.1f, %.1f)' % ((len(persp),) + tuple(persp[0][2])) if persp else 'no 3D view')

# ------------------------------------------------------ 2 scale / size ----
section('2. Scene scale and vehicle dimensions (frame 1)')
g = go(1)
us = scene.unit_settings
check('metric units, scale 1.0 (1 BU = 1 m)', us.system == 'METRIC' and abs(us.scale_length - 1.0) < 1e-9)
lo, hi = vehicle_bbox(g)
L, W, H = hi.x - lo.x, hi.y - lo.y, hi.z - lo.z
check('length ~5.3 m', abs(L - 5.3) < 0.15, '%.3f m' % L)
print('     (overall width across the mirrors: %.3f m - informational, not a check)' % W)
lo2, hi2 = Vector((1e9,) * 3), Vector((-1e9,) * 3)
for ob in VEH:
    if 'MIRROR' in ob.name:
        continue
    e = ob.evaluated_get(g)
    for c in e.bound_box:
        w = e.matrix_world @ Vector(c)
        lo2.y, hi2.y = min(lo2.y, w.y), max(hi2.y, w.y)
check('body width without mirrors ~1.9 m', abs((hi2.y - lo2.y) - 1.9) < 0.06, '%.3f m' % (hi2.y - lo2.y))
check('height ~1.85 m', abs(hi.z - 1.85) < 0.06 and abs(lo.z) < 0.01, 'top %.3f m, lowest point %.4f m' % (hi.z, lo.z))
wb = wpos('RIG_SPIN_FL', g).x - wpos('RIG_SPIN_RL', g).x
check('wheelbase 3.2 m', abs(wb - 3.2) < 0.01, '%.3f m' % wb)
tire_vs, _ = world_mesh(D['RR_TIRE'], g)
hub = wpos('RIG_SPIN_RR', g)
r_meas = max(math.hypot(v.x - hub.x, v.z - hub.z) for v in tire_vs)
R_TIRE = float(D['CTRL_VEHICLE_ROOT'].get('tire_radius', r_meas))
check('tyre radius matches the rig rolling radius', abs(r_meas - R_TIRE) < 0.002,
      'mesh %.4f m, rig %.4f m' % (r_meas, R_TIRE))

# ----------------------------------------------- 3 travel + wheel spin ----
section('3. Forward travel and wheel rotation (all frames %d-%d, reported at %s)' % (F0, F1, list(FRAMES)))
xs = {}
unwrapped = {w: 0.0 for w in WHEELS}
prev = {}
spin_at = {}
rel_cam = {}
cam_clear = {}
cam_world = {}
defl = {}
lift = {}
body_corner = {}
rest = {}
for f in range(F0, F1 + 1):
    g = go(f)
    xs[f] = wpos('CTRL_VEHICLE_ROOT', g).x
    for w in WHEELS:
        a = spin_angle(w, g)
        if w in prev:
            da = a - prev[w]
            da = (da + math.pi) % (2 * math.pi) - math.pi
            unwrapped[w] += da
        prev[w] = a
    spin_at[f] = dict(unwrapped)
    cam = D['MAIN_CAMERA'].evaluated_get(g)
    root_inv = D['CTRL_VEHICLE_ROOT'].evaluated_get(g).matrix_world.inverted()
    rel_cam[f] = (root_inv @ cam.matrix_world).copy()
    cam_world[f] = cam.matrix_world.translation.copy()
    cam_clear[f] = nearest_surface(cam_world[f], g)
    lift[f] = {}
    defl[f] = {}
    for w in WHEELS:
        hubw = wpos('RIG_SPIN_' + w, g)
        lift[f][w] = hubw.z - road_z(hubw.x, hubw.y)          # hub height above the local road
        defl[f][w] = body_local(hubw, g).z
    ref = wpos('RIG_BODYREF_RR', g)
    body_corner[f] = ref.z
g = go(1)
rest_defl = {w: body_local(Vector((wpos('RIG_SPIN_' + w, g).x, wpos('RIG_SPIN_' + w, g).y, R_TIRE)), g).z
             for w in WHEELS}
speed = [(xs[f + 1] - xs[f]) * 24.0 for f in range(F0, F1)]
check('constant forward speed 2.5 m/s', max(abs(s - 2.5) for s in speed) < 0.01,
      'min %.4f max %.4f m/s, travel %.3f m' % (min(speed), max(speed), xs[F1] - xs[F0]))
worst = 0.0
for f in FRAMES:
    travel = xs[f] - xs[F0]
    row = []
    for w in WHEELS:
        arc = spin_at[f][w] * R_TIRE
        worst = max(worst, abs(arc - travel))
        row.append('%s %.4f' % (w, spin_at[f][w]))
    print('     f%-3d travel %7.4f m  expected spin %8.4f rad | %s' % (f, travel, travel / R_TIRE, '  '.join(row)))
allw = max(abs(spin_at[f][w] * R_TIRE - (xs[f] - xs[F0])) for f in range(F0, F1 + 1) for w in WHEELS)
check('wheel rotation = travel / tyre radius (no slip) at the 10 frames', worst < 0.002,
      'max rolling error %.2f mm of tread' % (worst * 1000))
check('wheel rotation matches travel on every frame', allw < 0.002, 'max %.2f mm' % (allw * 1000))
tot = spin_at[F1]['RR'] / (2 * math.pi)
check('total wheel revolutions plausible', abs(tot - (xs[F1] - xs[F0]) / (2 * math.pi * R_TIRE)) < 0.01,
      '%.3f revolutions over %.2f m' % (tot, xs[F1] - xs[F0]))

# -------------------------------------------------- 4 tyre contact ----
section('4. Tyres planted: lowest tyre surface vs road under it')
gaps = {}
for f in FRAMES:
    g = go(f)
    row = []
    for w in WHEELS:
        vs, _ = world_mesh(D[w + '_TIRE'], g)
        hubw = wpos('RIG_SPIN_' + w, g)
        gmin = min(v.z - road_z(v.x, v.y) for v in vs if v.z < hubw.z - 0.28)
        gaps[(f, w)] = gmin
        row.append('%s %+5.2f' % (w, gmin * 1000))
    print('     f%-3d tyre-road gap (mm, + floating / - sinking): %s' % (f, '  '.join(row)))
gmax = max(gaps.values())
gmin = min(gaps.values())
check('zero tyre floating (gap <= %.0f mm)' % (TIRE_TOL * 1000), gmax <= TIRE_TOL, 'max gap %+.2f mm' % (gmax * 1000))
check('zero tyre sinking (penetration <= %.0f mm)' % (TIRE_TOL * 1000), gmin >= -TIRE_TOL,
      'max penetration %.2f mm' % (-gmin * 1000))
# hub height above local road on every frame (rolling contact through the bumps)
dev = max(abs(lift[f][w] - R_TIRE) for f in range(F0, F1 + 1) for w in WHEELS)   # informative only
print('     hub height above the road point directly below it deviates by up to %.1f mm on bump flanks'
      ' (expected: the contact patch moves ahead/behind the hub there)' % (dev * 1000))

# ----------------------------------------- 5 nothing through the road ----
section('5. No vehicle geometry below the road surface / no critical part-to-part clipping')
worst_pen, worst_who = 1e9, None
for f in FRAMES:
    g = go(f)
    for ob in VEH:
        if ob.name.endswith('_TIRE'):
            continue
        e = ob.evaluated_get(g)
        if min((e.matrix_world @ Vector(c)).z for c in e.bound_box) > 0.40:
            continue
        vs, _ = world_mesh(ob, g)
        for v in vs:
            if v.z < 0.40:
                gp = v.z - road_z(v.x, v.y)
                if gp < worst_pen:
                    worst_pen, worst_who = gp, (ob.name, f)
check('ground clearance of all non-tyre parts stays positive', worst_pen > 0.02,
      'minimum %.0f mm (%s at frame %d)' % (worst_pen * 1000, worst_who[0], worst_who[1])
      if worst_who else 'nothing below 400 mm')

PAIR_SETS = []
shell = [o.name for o in coll_objects(('BODY', 'INTERIOR', 'CHASSIS', 'DRIVETRAIN'))]
for w in WHEELS:
    side = w[1]
    others = shell + ['REAR_LEAF_SPRING_L', 'REAR_LEAF_SPRING_R', 'REAR_SHACKLE_L', 'REAR_SHACKLE_R',
                      'REAR_SHOCK_BODY_L', 'REAR_SHOCK_BODY_R', 'REAR_SHOCK_ROD_L', 'REAR_SHOCK_ROD_R',
                      'FRONT_LCA_' + side, 'FRONT_UCA_' + side, 'FRONT_COIL_SPRING_' + side,
                      'FRONT_COILOVER_BODY_' + side, 'FRONT_TIE_ROD_' + side, 'FRONT_SWAY_BAR']
    PAIR_SETS.append((w + '_TIRE', others))
    PAIR_SETS.append((w + '_RIM', [n for n in others if not n.startswith('DRIVETRAIN_CV')]))
PAIR_SETS.append(('CHASSIS_EXHAUST', ['CHASSIS_FUEL_TANK', 'CHASSIS_FUEL_TANK_STRAPS', 'DRIVETRAIN_REAR_AXLE_HOUSING',
                                      'DRIVETRAIN_DRIVESHAFT_REAR', 'DRIVETRAIN_SLIP_YOKE_REAR',
                                      'DRIVETRAIN_TRANSMISSION_TRANSFER_CASE', 'REAR_AXLE_HARDWARE',
                                      'REAR_LEAF_SPRING_L', 'REAR_SHOCK_BODY_L', 'REAR_SHOCK_ROD_L', 'REAR_SHACKLE_L',
                                      'REAR_BRAKE_HOSE', 'RL_TIRE', 'BODY_BED_FLOOR_STRUCTURE', 'BODY_CAB_FLOOR',
                                      'CHASSIS_SKID_TRANSFER_CASE', 'DRIVETRAIN_DRIVESHAFT_FRONT']))
PAIR_SETS.append(('DRIVETRAIN_REAR_AXLE_HOUSING', ['CHASSIS_FRAME_RAIL_L', 'CHASSIS_FRAME_RAIL_R', 'CHASSIS_CROSSMEMBERS',
                                                   'CHASSIS_BRACKETS', 'CHASSIS_FUEL_TANK', 'BODY_BED_FLOOR_STRUCTURE',
                                                   'CHASSIS_HEAT_SHIELDS', 'CHASSIS_TOW_HITCH', 'CHASSIS_BRAKE_FUEL_LINES']))
PAIR_SETS.append(('DRIVETRAIN_DRIVESHAFT_REAR', ['CHASSIS_CROSSMEMBERS', 'CHASSIS_FUEL_TANK', 'CHASSIS_HEAT_SHIELDS',
                                                 'CHASSIS_FUEL_TANK_STRAPS', 'CHASSIS_SKID_TRANSFER_CASE',
                                                 'BODY_CAB_FLOOR', 'BODY_BED_FLOOR_STRUCTURE', 'CHASSIS_BRAKE_FUEL_LINES']))
for s in ('L', 'R'):
    PAIR_SETS.append(('REAR_LEAF_SPRING_' + s, ['CHASSIS_FRAME_RAIL_L', 'CHASSIS_FRAME_RAIL_R', 'CHASSIS_CROSSMEMBERS',
                                                'BODY_BED_FLOOR_STRUCTURE', 'BODY_BED_LINER', 'CHASSIS_FUEL_TANK',
                                                'BODY_CAB_REAR', 'BODY_BED_BULKHEAD', 'DRIVETRAIN_REAR_AXLE_HOUSING',
                                                'REAR_SHOCK_BODY_' + s, 'REAR_SHOCK_ROD_' + s, 'REAR_CALIPER_' + s]))
    PAIR_SETS.append(('REAR_SHOCK_BODY_' + s, ['CHASSIS_FRAME_RAIL_L', 'CHASSIS_FRAME_RAIL_R', 'CHASSIS_CROSSMEMBERS',
                                               'DRIVETRAIN_REAR_AXLE_HOUSING', 'BODY_BED_FLOOR_STRUCTURE',
                                               'CHASSIS_FUEL_TANK', 'CHASSIS_BRACKETS', 'REAR_BRAKE_HOSE']))
    PAIR_SETS.append(('REAR_SHOCK_ROD_' + s, ['CHASSIS_FRAME_RAIL_L', 'CHASSIS_FRAME_RAIL_R',
                                              'DRIVETRAIN_REAR_AXLE_HOUSING', 'BODY_BED_FLOOR_STRUCTURE',
                                              'CHASSIS_FUEL_TANK']))
bad = {}
npairs = 0
for f in FRAMES:
    g = go(f)
    cache = {}
    for a, others in PAIR_SETS:
        for b in others:
            if a == b or a not in D or b not in D:
                continue
            npairs += 1
            n = overlap_count(a, b, g, cache)
            if n:
                bad[(a, b)] = max(bad.get((a, b), 0), n)
check('tyres/rims clear of body, bed, frame, drivetrain; exhaust clear of tank/axle/driveshaft; '
      'axle, leaf springs and shocks clear of frame and bed', not bad,
      '%d pair tests over %d frames, 0 intersections' % (npairs, len(FRAMES)) if not bad else
      '; '.join('%s x %s (%d)' % (a, b, n) for (a, b), n in sorted(bad.items())))

# ------------------------------------------------ 6 suspension / ride ----
section('6. Suspension travel and ride (all frames)')
d_all = {w: [defl[f][w] - rest_defl[w] for f in range(F0, F1 + 1)] for w in WHEELS}
mx = max(max(abs(v) for v in d_all[w]) for w in WHEELS)
check('suspension deflection within +/-80 mm on every wheel, every frame', mx <= TRAVEL_LIMIT + 1e-4,
      ', '.join('%s %+.0f/%+.0f' % (w, min(d_all[w]) * 1000, max(d_all[w]) * 1000) for w in WHEELS) + ' mm')
check('all four wheels actually use their suspension', all(max(d_all[w]) - min(d_all[w]) > 0.02 for w in WHEELS))
hub_z = [wpos('RIG_SPIN_RR', go(f)).z for f in range(215, 290)]
wheel_rise = max(hub_z) - R_TIRE
corner = [body_corner[f] for f in range(215, 290)]
corner_rise = max(corner) - body_corner[215]
wheel_v = max(abs(hub_z[i + 1] - hub_z[i]) for i in range(len(hub_z) - 1)) * 24
body_v = max(abs(corner[i + 1] - corner[i]) for i in range(len(corner) - 1)) * 24
check('body moves less than the wheel over the rear-right bump', corner_rise < 0.6 * wheel_rise,
      'wheel +%.0f mm, body corner +%.0f mm' % (wheel_rise * 1000, corner_rise * 1000))
check('body moves slower than the wheel', body_v < 0.6 * wheel_v,
      'peak vertical speed wheel %.2f m/s, body corner %.2f m/s' % (wheel_v, body_v))
f_wheel_peak = 215 + hub_z.index(max(hub_z))
f_body_peak = 215 + corner.index(max(corner))
check('body response lags the wheel', f_body_peak > f_wheel_peak,
      'wheel peaks at frame %d, body corner at frame %d' % (f_wheel_peak, f_body_peak))

# --------------------------------------------- 7 rear-right bump event ----
section('7. Rear-right bump event (frames 225-280): rest vs peak vs rebound')
ev = {}
for f in (1, 225, 250, 275, f_wheel_peak):
    g = go(f)
    hubw = wpos('RIG_SPIN_RR', g)
    top = wpos('RIG_SHOCK_TOP_RR', g)
    low = wpos('RIG_SHOCK_LOW_RR', g)
    rod = wpos('REAR_SHOCK_ROD_R', g)
    bod = wpos('REAR_SHOCK_BODY_R', g)
    shaft = D['RIG_DRIVESHAFT_REAR'].evaluated_get(g).matrix_world.to_3x3() @ Vector((0, 1, 0))
    bx = D['CTRL_BODY'].evaluated_get(g).matrix_world.to_3x3() @ Vector((1, 0, 0))
    ang = math.degrees(math.acos(min(1.0, abs(shaft.normalized().dot(bx.normalized())))))
    axm = D['RIG_REAR_AXLE'].evaluated_get(g).matrix_world
    axle_y = axm.to_3x3() @ Vector((0, 1, 0))
    kb = D['REAR_LEAF_SPRING_R'].evaluated_get(g).data.shape_keys
    ev[f] = dict(
        hub=hubw.z, defl=defl[f]['RR'] - rest_defl['RR'], shock=(top - low).length,
        shock_mesh=axial_extent(('REAR_SHOCK_ROD_R', 'REAR_SHOCK_BODY_R'), low, top, g),
        mount_err=max((rod - top).length, (bod - low).length),
        leaf=leaf_arc('REAR_LEAF_SPRING_R', g), leaf_l=leaf_arc('REAR_LEAF_SPRING_L', g),
        shaft=ang, roll=math.degrees(math.asin(max(-1, min(1, axle_y.normalized().z)))),
        axle_z=axm.translation.z, tire_gap=None,
        key=kb.key_blocks['FLEX'].value if kb and 'FLEX' in kb.key_blocks else float('nan'))
    scales = []
    for ob in coll_objects(('REAR_SUSPENSION', 'WHEELS')) + [D['DRIVETRAIN_REAR_AXLE_HOUSING'],
                                                             D['DRIVETRAIN_DRIVESHAFT_REAR']]:
        s = ob.evaluated_get(g).matrix_world.to_scale()
        scales.append(max(abs(s.x - 1), abs(s.y - 1), abs(s.z - 1)))
    ev[f]['scale'] = max(scales)
print('     frame   hub z   susp.defl  shock len  shock mesh  leaf arc R  leaf arc L  shaft ang  axle roll  FLEX key')
for f in sorted(ev):
    e = ev[f]
    print('     f%-4d  %6.1f   %+7.1f    %7.1f    %7.1f     %7.1f     %7.1f    %6.2f deg  %+5.2f deg  %+.3f'
          % (f, e['hub'] * 1000, e['defl'] * 1000, e['shock'] * 1000, e['shock_mesh'] * 1000,
             e['leaf'] * 1000, e['leaf_l'] * 1000, e['shaft'], e['roll'], e['key']))
pk, rs = ev[250], ev[225]
check('bump peak falls inside 225-280', 225 <= f_wheel_peak <= 280, 'RR hub highest at frame %d' % f_wheel_peak)
check('RR hub rises measurably at the peak (frame 250 vs 225)', pk['hub'] - rs['hub'] > 0.05,
      '%+.1f mm (limit of travel 80 mm)' % ((pk['hub'] - rs['hub']) * 1000))
check('RR suspension compresses (hub relative to body)', pk['defl'] - rs['defl'] > 0.03,
      '%+.1f mm at 250 vs %+.1f mm at 225' % (pk['defl'] * 1000, rs['defl'] * 1000))
check('RR leaf spring visibly flattens', rs['leaf'] - pk['leaf'] > 0.025,
      'arc %.1f -> %.1f mm (%.1f mm flatter); left spring %.1f -> %.1f mm'
      % (rs['leaf'] * 1000, pk['leaf'] * 1000, (rs['leaf'] - pk['leaf']) * 1000,
         rs['leaf_l'] * 1000, pk['leaf_l'] * 1000))
check('RR shock piston compresses', rs['shock'] - pk['shock'] > 0.025,
      'eye-to-eye %.1f -> %.1f mm (stroke %.1f mm)' % (rs['shock'] * 1000, pk['shock'] * 1000,
                                                    (rs['shock'] - pk['shock']) * 1000))
check('shock meshes telescope with the mounts (rod on frame, body on axle)',
      max(e['mount_err'] for e in ev.values()) < 5e-4 and
      abs((rs['shock_mesh'] - pk['shock_mesh']) - (rs['shock'] - pk['shock'])) < 0.002,
      'mesh length change %.1f mm' % ((rs['shock_mesh'] - pk['shock_mesh']) * 1000))
check('rear driveshaft angle changes with axle travel', abs(rs['shaft'] - pk['shaft']) > 0.5,
      '%.2f deg -> %.2f deg' % (rs['shaft'], pk['shaft']))
check('solid axle tilts as one piece (right wheel up)', abs(pk['roll'] - rs['roll']) > 1.5,
      'axle roll %+.2f deg -> %+.2f deg' % (rs['roll'], pk['roll']))
check('compression is real articulation, nothing is scaled', max(e['scale'] for e in ev.values()) < 1e-5,
      'max |scale-1| over rear suspension, wheels, axle, driveshaft = %.1e' % max(e['scale'] for e in ev.values()))
rb = ev[275]
check('rebound: suspension has returned / extended by frame 275', rb['defl'] < 0.4 * pk['defl'],
      'deflection %+.1f mm at 275 (peak %+.1f mm), shock %.1f mm'
      % (rb['defl'] * 1000, pk['defl'] * 1000, rb['shock'] * 1000))
ext = min(d_all['RR'][f - F0] for f in range(250, 289))
check('rebound overshoots into extension then settles', ext < -0.002,
      'max extension %.1f mm after the bump' % (-ext * 1000))

# ------------------------------------------------- 8 camera clearance ----
section('8. MAIN_CAMERA bounding-sphere clearance (every frame 1-336; sphere r = %.0f mm, required %.0f mm)'
        % (CAM_SPHERE_R * 1000, CAM_MIN_CLEAR * 1000))
for name, a, b in SEGMENTS:
    fmin = min(range(a, b + 1), key=lambda f: cam_clear[f][0])
    dmin, who = cam_clear[fmin]
    check('segment %s (frames %d-%d)' % (name, a, b), dmin >= CAM_MIN_CLEAR,
          'min clearance %.0f mm at frame %d to %s' % (dmin * 1000, fmin, who))
for f in FRAMES:
    print('     f%-3d clearance %6.0f mm  nearest %s' % (f, cam_clear[f][0] * 1000, cam_clear[f][1]))
check('near clip plane is inside the clear sphere', mc.clip_start < CAM_MIN_CLEAR, 'clip start %.0f mm' % (mc.clip_start * 1000))
below = [f for f in range(121, 217) if cam_world[f].z < 0.0]
check('glide runs inside the inspection channel, below road level', len(below) >= 80,
      '%d of 96 glide frames below z=0; lowest lens height %.0f mm' % (len(below), min(cam_world[f].z for f in range(121, 217)) * 1000))
for cname in cams[1:]:
    worst = min((nearest_surface(wpos(cname, go(f)), dg())[0], f) for f in FRAMES)
    check('%s clear of geometry at the 10 frames' % cname, worst[0] >= CAM_MIN_CLEAR,
          'min %.0f mm (frame %d)' % (worst[0] * 1000, worst[1]))

# ----------------------------------------------- 9 continuity / holds ----
section('9. Shot continuity and choreography')
step = [(rel_cam[f + 1].translation - rel_cam[f].translation).length for f in range(F0, F1)]
turn = [math.degrees(rel_cam[f].to_quaternion().rotation_difference(rel_cam[f + 1].to_quaternion()).angle)
        for f in range(F0, F1)]
if REPORT:
    for name, a, b in SEGMENTS:
        print('     %-26s max step %.3f m/frame, max turn %.2f deg/frame' % (
            name, max(step[a - F0:b - F0]), max(turn[a - F0:b - F0])))
check('one continuous move (no cuts or jumps)', max(step) < 0.40 and max(turn) < 12.0,
      'max step %.3f m/frame, max turn %.1f deg/frame' % (max(step), max(turn)))
hold_p = max((rel_cam[f].translation - rel_cam[250].translation).length for f in range(225, 281))
hold_r = max(math.degrees(rel_cam[f].to_quaternion().rotation_difference(rel_cam[250].to_quaternion()).angle)
             for f in range(225, 281))
check('camera holds steady (truck frame) through the bump, frames 225-280', hold_p < 0.002 and hold_r < 0.1,
      'max drift %.2f mm, %.3f deg' % (hold_p * 1000, hold_r))
p1 = rel_cam[1].translation
check('frame 1: side profile (camera abeam, right side)', abs(p1.x) < 1.0 and p1.y < -4.0, 'truck-frame pos (%.2f, %.2f, %.2f)' % tuple(p1))
p = rel_cam[150].translation
check('frame 150/195: camera under the truck between the wheel tracks',
      all(abs(rel_cam[f].translation.y) < 0.3 and -2.7 < rel_cam[f].translation.x < 2.6 and
          rel_cam[f].translation.z < 0.15 for f in (150, 195)),
      'f150 (%.2f, %.2f, %.2f)  f195 (%.2f, %.2f, %.2f)' % (tuple(p) + tuple(rel_cam[195].translation)))
gl = [rel_cam[f].translation.x for f in range(121, 217)]
check('glide travels front to rear monotonically', all(gl[i + 1] < gl[i] for i in range(len(gl) - 1)),
      'x %.2f -> %.2f m in the truck frame' % (gl[0], gl[-1]))
p = rel_cam[336].translation
check('frame 336: rear three-quarter (behind, right side, above)', p.x < -3.5 and p.y < -1.5 and p.z > 0.8,
      'truck-frame pos (%.2f, %.2f, %.2f)' % tuple(p))
wv = (cam_world[336] - cam_world[330]).length / 6 * 24
check('truck drives away from the camera at the end', wv < 1.5,
      'camera world speed %.2f m/s vs truck 2.50 m/s' % wv)

# ------------------------------------------------------- 10 framing ----
section('10. Framing / line of sight (ray-cast tally through the lens, 64x36 rays; no pixels are rendered)')
cam_ob = D['MAIN_CAMERA']
tallies = {}
for f in FRAMES:
    g = go(f)
    t = lens_tally(cam_ob, g)
    tallies[f] = t
    veh = frac(t, lambda k: coll_of(k) in VEHICLE_COLLS)
    under = frac(t, lambda k: coll_of(k) in ('CHASSIS', 'DRIVETRAIN', 'FRONT_SUSPENSION', 'REAR_SUSPENSION'))
    print('     f%-3d vehicle %4.1f%% of frame (mechanicals %4.1f%%, road %4.1f%%, sky %4.1f%%)'
          % (f, veh * 100, under * 100, frac(t, lambda k: coll_of(k) == 'ROAD') * 100, t.get('<sky>', 0) * 100))
    if REPORT:
        for k, v in sorted(t.items(), key=lambda kv: -kv[1])[:28]:
            print('            %5.1f%%  %s' % (v * 100, k))
for f in (1, 48):
    g = go(f)
    lo, hi = vehicle_bbox(g)
    corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    n = in_frame(cam_ob, corners, g)
    check('frame %d: whole truck inside the frame (side profile)' % f, n == 8,
          '%d/8 bounding-box corners in frame, truck fills %.0f%% of frame' %
          (n, frac(tallies[f], lambda k: coll_of(k) in VEHICLE_COLLS) * 100))
g = go(96)
front_pts = [Vector((wpos('CTRL_VEHICLE_ROOT', g).x + 2.5, y, z)) for y in (-0.9, 0.9) for z in (0.35, 1.0)]
check('frame 96: front three-quarter, nose and grille in frame',
      in_frame(cam_ob, front_pts, g) == 4 and frac(tallies[96], lambda k: k in ('BODY_GRILLE', 'BODY_FASCIA', 'BODY_FRONT_BUMPER', 'BODY_HOOD')) > 0.02,
      'front fascia/grille/bumper/hood cover %.1f%% of frame' %
      (frac(tallies[96], lambda k: k in ('BODY_GRILLE', 'BODY_FASCIA', 'BODY_FRONT_BUMPER', 'BODY_HOOD')) * 100))
for f in (150, 195):
    t = tallies[f]
    mech = frac(t, lambda k: coll_of(k) in ('CHASSIS', 'DRIVETRAIN', 'FRONT_SUSPENSION', 'REAR_SUSPENSION'))
    kinds = sorted(k for k, v in t.items() if v >= 0.004 and coll_of(k) in ('CHASSIS', 'DRIVETRAIN', 'FRONT_SUSPENSION', 'REAR_SUSPENSION'))
    check('frame %d: undercarriage fills the frame' % f, mech > 0.40 and len(kinds) >= 6,
          'mechanicals %.0f%% of frame, %d distinct assemblies in view' % (mech * 100, len(kinds)))
groups = {
    'tyre/wheel': ('RR_TIRE', 'RR_RIM'),
    'hub/brake': ('RR_BRAKE_DISC', 'REAR_CALIPER_R', 'REAR_DUST_SHIELD_R'),
    'axle': ('DRIVETRAIN_REAR_AXLE_HOUSING', 'REAR_AXLE_HARDWARE'),
    'leaf spring': ('REAR_LEAF_SPRING_R', 'REAR_SHACKLE_R'),
    'shock': ('REAR_SHOCK_BODY_R', 'REAR_SHOCK_ROD_R'),
    'driveshaft': ('DRIVETRAIN_DRIVESHAFT_REAR', 'DRIVETRAIN_SLIP_YOKE_REAR', 'DRIVETRAIN_PINION_YOKE'),
}
for f in (225, 250, 275):
    t = tallies[f]
    cov = {k: sum(t.get(n, 0) for n in names) for k, names in groups.items()}
    need = {'tyre/wheel': 0.02, 'hub/brake': 0.0015, 'axle': 0.02, 'leaf spring': 0.008, 'shock': 0.008, 'driveshaft': 0.004}
    ok = all(cov[k] >= need[k] for k in groups)
    check('frame %d: RR tyre, hub, axle, leaf spring, shock and driveshaft all in view' % f, ok,
          ', '.join('%s %.1f%%' % (k, v * 100) for k, v in cov.items()))
g = go(250)
pts = [wpos('RIG_SPIN_RR', g), wpos('RIG_SHOCK_TOP_RR', g), wpos('RIG_SHOCK_LOW_RR', g), wpos('RIG_PERCH_RR', g),
       wpos('RIG_LEAF_EYE_RR', g), wpos('RIG_PINION_JOINT', g)]
if REPORT:
    for p_ in pts:
        c_ = world_to_camera_view(scene, cam_ob.evaluated_get(g), p_)
        print('            ndc (%.2f, %.2f) depth %.2f m' % (c_.x, c_.y, c_.z))
check('frame 250: RR hub, both shock mounts, spring seat, shackle eye and pinion joint project inside the frame',
      in_frame(cam_ob, pts, g) == len(pts), '%d/%d' % (in_frame(cam_ob, pts, g), len(pts)))
for f in (315, 336):
    g = go(f)
    veh = frac(tallies[f], lambda k: coll_of(k) in VEHICLE_COLLS)
    rear = frac(tallies[f], lambda k: k in ('BODY_TAILGATE', 'BODY_REAR_BUMPER', 'BODY_TAILLIGHT_R', 'BODY_TAILLIGHT_L'))
    lo, hi = vehicle_bbox(g)
    corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    n = in_frame(cam_ob, corners, g, margin=0.02 if f == 336 else 0.6)
    check('frame %d: rear three-quarter, truck in frame' % f, veh > 0.08 and rear > 0.004 and (n == 8 or f != 336),
          'vehicle %.0f%% of frame, tailgate/bumper/taillights %.1f%%, %d/8 bbox corners in frame' % (veh * 100, rear * 100, n))
insp = {
    'CAM_SIDE_PROFILE': lambda t: frac(t, lambda k: coll_of(k) in VEHICLE_COLLS) > 0.08,
    'CAM_FRONT_3Q': lambda t: frac(t, lambda k: k in ('BODY_GRILLE', 'BODY_FASCIA', 'BODY_FRONT_BUMPER', 'BODY_HOOD')) > 0.02,
    'CAM_UNDERSIDE': lambda t: frac(t, lambda k: coll_of(k) in ('CHASSIS', 'DRIVETRAIN', 'FRONT_SUSPENSION', 'REAR_SUSPENSION')) > 0.35,
    'CAM_REAR_SUSP_INSIDE': lambda t: sum(t.get(n, 0) for n in ('REAR_LEAF_SPRING_R', 'REAR_SHOCK_BODY_R', 'RR_TIRE')) > 0.04,
    'CAM_REAR_3Q': lambda t: frac(t, lambda k: k in ('BODY_TAILGATE', 'BODY_REAR_BUMPER', 'BODY_TAILLIGHT_R')) > 0.01,
}
g = go(1)
for cname, pred in insp.items():
    t = lens_tally(D[cname], g)
    lo, hi = vehicle_bbox(g)
    corners = [Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    extra = ''
    ok = pred(t)
    if cname in ('CAM_SIDE_PROFILE', 'CAM_FRONT_3Q', 'CAM_REAR_3Q'):
        n = in_frame(D[cname], corners, g)
        ok = ok and n == 8
        extra = ', %d/8 bbox corners in frame' % n
    check('%s frames its subject' % cname, ok,
          'vehicle %.0f%% of frame%s' % (frac(t, lambda k: coll_of(k) in VEHICLE_COLLS) * 100, extra))
    if REPORT:
        for k, v in sorted(t.items(), key=lambda kv: -kv[1])[:16]:
            print('            %5.1f%%  %s' % (v * 100, k))

# ------------------------------------------------ 11 nothing floats ----
section('11. No floating parts: every mesh island touches the rest of the truck (contact graph)')


def contact_graph(g, tol=0.004):
    """Split every vehicle mesh into connected islands and link islands that
    intersect or come within `tol`.  Returns (islands, components, bvh, poly owner)."""
    V, PL, pisl, info = [], [], [], []
    for ob in VEH:
        e = ob.evaluated_get(g)
        me = e.to_mesh()
        mw = e.matrix_world
        base = len(V)
        V += [mw @ v.co for v in me.vertices]
        par = list(range(len(me.vertices)))

        def find(a):
            while par[a] != a:
                par[a] = par[par[a]]
                a = par[a]
            return a
        polys = [tuple(p.vertices) for p in me.polygons]
        for p in polys:
            r0 = find(p[0])
            for v in p[1:]:
                rv = find(v)
                if rv != r0:
                    par[rv] = r0
        roots = {}
        for p in polys:
            r0 = find(p[0])
            if r0 not in roots:
                roots[r0] = len(info)
                info.append([ob.name, []])
            info[roots[r0]][1].append(len(PL))
            PL.append(tuple(v + base for v in p))
            pisl.append(roots[r0])
        e.to_mesh_clear()
    G = BVHTree.FromPolygons(V, PL)
    conn = [set() for _ in info]
    for i, (name, pl) in enumerate(info):
        vids = sorted({v for k in pl for v in PL[k]})
        remap = {v: j for j, v in enumerate(vids)}
        b = BVHTree.FromPolygons([V[v] for v in vids], [tuple(remap[v] for v in PL[k]) for k in pl])
        for a, k in b.overlap(G):
            j = pisl[k]
            if j != i:
                conn[i].add(j)
                conn[j].add(i)
        for v in vids[::max(1, len(vids) // 150)]:
            for pos, nrm, idx, d in G.find_nearest_range(V[v], tol):
                j = pisl[idx]
                if j != i:
                    conn[i].add(j)
                    conn[j].add(i)
    seen = [-1] * len(info)
    comps = []
    for i in range(len(info)):
        if seen[i] >= 0:
            continue
        stack, members = [i], []
        seen[i] = len(comps)
        while stack:
            a = stack.pop()
            members.append(a)
            for b_ in conn[a]:
                if seen[b_] < 0:
                    seen[b_] = len(comps)
                    stack.append(b_)
        comps.append(members)
    comps.sort(key=len, reverse=True)
    loose = []
    for m in comps[1:]:
        names = sorted({info[i][0] for i in m})
        vids = [v for i in m for k in info[i][1] for v in PL[k]]
        c = sum((V[v] for v in vids), Vector()) / len(vids)
        loose.append('%s @ (%.2f, %.2f, %.2f)' % ('+'.join(names), c.x, c.y, c.z))
    return len(info), comps, loose, G, [info[i][0] for i in pisl]


VEH_BVH = None
for f in (1, 250):
    g = go(f)
    n_isl, comps, loose, G_, owner_ = contact_graph(g)
    if f == 1:
        VEH_BVH, VEH_OWNER = G_, owner_
    check('frame %d: all %d mesh islands form one connected assembly' % (f, n_isl), len(comps) == 1,
          'no island further than 4 mm from its neighbours' if len(comps) == 1 else
          '%d loose group(s): %s' % (len(comps) - 1, '; '.join(loose[:8])))

# ---------------------------------------- 12 all-pairs intersections ----
section('12. All-pairs clipping: parts that move relative to each other may only meet at their joints')
import re                                                      # noqa: E402

JOINTS = {frozenset(p) for p in (
    ('DRIVETRAIN_DRIVESHAFT_FRONT', 'DRIVETRAIN_FRONT_DIFF'), ('REAR_AXLE_HARDWARE', 'REAR_BRAKE_HOSE'),
    ('FRONT_LCA', 'FRONT_SWAY_LINK_END'), ('INT_STEERING_COLUMN', 'INT_STEERING_WHEEL'),
    ('FRONT_SWAY_LINK', 'FRONT_SWAY_LINK_END'), ('FRONT_BRAKE_HOSE', 'FRONT_BRAKE_HOSE_BRACKET'),
    ('REAR_AXLE_HARDWARE', 'REAR_LEAF_SPRING'), ('DRIVETRAIN_DRIVESHAFT_FRONT', 'DRIVETRAIN_TRANSMISSION_TRANSFER_CASE'),
    ('DRIVETRAIN_OUTPUT_YOKE_REAR', 'DRIVETRAIN_TRANSMISSION_TRANSFER_CASE'), ('FRONT_BRAKE_HOSE', 'FRONT_CALIPER'),
    ('CHASSIS_BRACKETS', 'FRONT_COILOVER_TOP'), ('FRONT_TIE_ROD', 'FRONT_TIE_ROD_END'),
    ('CHASSIS_BRACKETS', 'REAR_SHOCK_ROD'), ('DRIVETRAIN_CV_SHAFT', 'DRIVETRAIN_FRONT_DIFF'),
    ('FRONT_COILOVER_BODY', 'FRONT_COILOVER_TOP'), ('REAR_AXLE_HARDWARE', 'REAR_SHOCK_BODY'),
    ('FRONT_KNUCKLE', 'FRONT_UCA'), ('DRIVETRAIN_DRIVESHAFT_REAR', 'DRIVETRAIN_OUTPUT_YOKE_REAR'),
    ('DRIVETRAIN_PINION_YOKE', 'DRIVETRAIN_SLIP_YOKE_REAR'), ('DRIVETRAIN_PINION_YOKE', 'DRIVETRAIN_REAR_AXLE_HOUSING'),
    ('FRONT_KNUCKLE', 'FRONT_LCA'), ('CHASSIS_BRACKETS', 'FRONT_UCA'), ('DRIVETRAIN_CV_JOINT', 'DRIVETRAIN_CV_SHAFT'),
    ('REAR_SHOCK_BODY', 'REAR_SHOCK_ROD'), ('FRONT_SWAY_BAR', 'FRONT_SWAY_LINK'),
    ('DRIVETRAIN_CV_JOINT', 'FRONT_KNUCKLE'), ('FRONT_STEERING_RACK_BAR', 'FRONT_TIE_ROD'),
    ('FRONT_KNUCKLE', 'FRONT_TIE_ROD_END'), ('FRONT_COILOVER_BODY', 'FRONT_LCA'),
    ('CHASSIS_BRACKETS', 'FRONT_SWAY_BAR'), ('FRONT_STEERING_RACK', 'FRONT_STEERING_RACK_BAR'),
    ('FRONT_COILOVER_BODY', 'FRONT_COIL_SPRING'), ('REAR_LEAF_SPRING', 'REAR_SHACKLE'),
    ('FRONT_COILOVER_TOP', 'FRONT_COIL_SPRING'),                 # spring on its upper seat
)}


def _base(name):
    return re.sub(r'_(L|R|FL|FR|RL|RR)$', '', name)


def rigid_group(o):
    """Name of the first ancestor that moves on its own (driven, constrained, deforming)."""
    p = o
    while p is not None:
        if p.constraints or (p.animation_data and p.animation_data.drivers) or \
                (p.type == 'MESH' and (p.modifiers or (p.data.shape_keys and len(p.data.shape_keys.key_blocks) > 1))):
            return p.name
        if p.parent is None or p.parent.name == 'CTRL_VEHICLE_ROOT':
            return p.name
        p = p.parent
    return o.name


GROUP = {o.name: rigid_group(o) for o in VEH}
unexpected = {}
joint_pairs = set()
n_tested = 0
for f in FRAMES:
    g = go(f)
    items = []
    for ob in VEH:
        if ob.name == 'CHASSIS_BOLTS':
            continue
        vs, polys = world_mesh(ob, g)
        lo = [min(v[k] for v in vs) for k in range(3)]
        hi = [max(v[k] for v in vs) for k in range(3)]
        items.append((ob.name, BVHTree.FromPolygons(vs, polys), lo, hi))
    for i in range(len(items)):
        a = items[i]
        for j in range(i + 1, len(items)):
            b = items[j]
            if GROUP[a[0]] == GROUP[b[0]]:
                continue                                        # welded together: same rigid body
            if any(a[2][k] > b[3][k] or b[2][k] > a[3][k] for k in range(3)):
                continue
            n_tested += 1
            n = len(a[1].overlap(b[1]))
            if not n:
                continue
            key = frozenset((_base(a[0]), _base(b[0])))
            if key in JOINTS:
                joint_pairs.add(key)
            else:
                unexpected[(a[0], b[0])] = max(unexpected.get((a[0], b[0]), 0), n)
check('no intersections between independently moving parts except at the %d listed joint interfaces' % len(JOINTS),
      not unexpected, '%d near pairs tested over %d frames; %d joint interfaces in contact' %
      (n_tested, len(FRAMES), len(joint_pairs)) if not unexpected else
      '; '.join('%s x %s (%d)' % (a, b, n) for (a, b), n in sorted(unexpected.items())[:12]))

# ------------------------------------------------- 13 body shell ----
section('13. Body shell: no see-through slits in the cab side (lateral rays through the truck, frame 1)')
g = go(1)
rx = wpos('CTRL_VEHICLE_ROOT', g).x
holes = []
xv = -0.90
while xv <= 0.95:
    col = []
    zv = 0.62
    while zv <= 1.80:
        col.append((zv, VEH_BVH.ray_cast(Vector((rx + xv, -3.0, zv)), Vector((0, 1, 0)))[0] is not None))
        zv += 0.02
    hitz = [z for z, h in col if h]
    if hitz:
        holes += [(round(xv, 2), round(z, 2)) for z, h in col if not h and z < max(hitz)]
    xv += 0.02
check('doors, pillars and glass close the cab side (<= 3 open 2 cm cells allowed)', len(holes) <= 3,
      '%d open cell(s) %s' % (len(holes), holes[:6]))
sky_cells = 0
tot_cells = 0
xv = -2.60
while xv <= 2.40:
    yv = -0.80
    while yv <= 0.80:
        tot_cells += 1
        if not (-1.06 < xv < -0.96) and VEH_BVH.ray_cast(Vector((rx + xv, yv, 0.005)), Vector((0, 0, 1)))[0] is None:
            sky_cells += 1
        yv += 0.04
    xv += 0.04
check('underbody is closed from below (no sky through the floor; cab-to-bed gap excluded)',
      sky_cells <= tot_cells * 0.005, '%d of %d upward rays escape' % (sky_cells, tot_cells))

# ------------------------------------------- 14 glide coverage ----
section('14. Undercarriage glide (frames 121-216): every assembly named in the brief gets its moment')
GLIDE = {
    'front double wishbones': (('FRONT_LCA_L', 'FRONT_LCA_R', 'FRONT_UCA_L', 'FRONT_UCA_R'), 3.0),
    'coil-overs': (('FRONT_COILOVER_BODY_L', 'FRONT_COILOVER_BODY_R', 'FRONT_COIL_SPRING_L', 'FRONT_COIL_SPRING_R',
                    'FRONT_COILOVER_TOP_L', 'FRONT_COILOVER_TOP_R'), 0.5),
    'steering rack + tie rods': (('FRONT_STEERING_RACK', 'FRONT_STEERING_RACK_BAR', 'FRONT_TIE_ROD_L', 'FRONT_TIE_ROD_R',
                                  'FRONT_TIE_ROD_END_L', 'FRONT_TIE_ROD_END_R'), 1.5),
    'sway bar': (('FRONT_SWAY_BAR', 'FRONT_SWAY_LINK_L', 'FRONT_SWAY_LINK_R'), 1.0),
    'front brakes + knuckles': (('FL_BRAKE_DISC', 'FR_BRAKE_DISC', 'FRONT_CALIPER_L', 'FRONT_CALIPER_R', 'FRONT_KNUCKLE_L',
                                 'FRONT_KNUCKLE_R', 'FRONT_DUST_SHIELD_L', 'FRONT_DUST_SHIELD_R'), 1.5),
    'front differential + CV shafts': (('DRIVETRAIN_FRONT_DIFF', 'DRIVETRAIN_CV_SHAFT_FL', 'DRIVETRAIN_CV_SHAFT_FR',
                                        'DRIVETRAIN_CV_JOINT_FL', 'DRIVETRAIN_CV_JOINT_FR'), 3.0),
    'engine / oil pan': (('DRIVETRAIN_ENGINE',), 3.0),
    'transmission + transfer case': (('DRIVETRAIN_TRANSMISSION_TRANSFER_CASE',), 3.0),
    'front driveshaft': (('DRIVETRAIN_DRIVESHAFT_FRONT',), 1.0),
    'frame rails': (('CHASSIS_FRAME_RAIL_L', 'CHASSIS_FRAME_RAIL_R'), 5.0),
    'crossmembers': (('CHASSIS_CROSSMEMBERS',), 5.0),
    'fuel tank + straps': (('CHASSIS_FUEL_TANK', 'CHASSIS_FUEL_TANK_STRAPS'), 5.0),
    'exhaust': (('CHASSIS_EXHAUST',), 4.0),
    'heat shields': (('CHASSIS_HEAT_SHIELDS',), 1.5),
    'rear driveshaft + yokes': (('DRIVETRAIN_DRIVESHAFT_REAR', 'DRIVETRAIN_SLIP_YOKE_REAR', 'DRIVETRAIN_OUTPUT_YOKE_REAR',
                                 'DRIVETRAIN_PINION_YOKE'), 2.0),
    'rear differential + axle': (('DRIVETRAIN_REAR_AXLE_HOUSING', 'REAR_AXLE_HARDWARE'), 3.0),
}
best = {k: (0.0, 0) for k in GLIDE}
plate = {}
for f in range(121, 217, 4):
    g = go(f)
    t = lens_tally(cam_ob, g, 48, 27)
    for k, (names, need) in GLIDE.items():
        c = sum(t.get(n, 0) for n in names) * 100
        if c > best[k][0]:
            best[k] = (c, f)
    plate[f] = (t.get('CHASSIS_SKID_FRONT', 0) + t.get('CHASSIS_SKID_TRANSFER_CASE', 0) +
                t.get('BODY_CAB_FLOOR', 0) + t.get('BODY_BED_FLOOR_STRUCTURE', 0)) * 100
for k, (names, need) in GLIDE.items():
    check('%s visible in the glide' % k, best[k][0] >= need,
          'peak %.1f%% of frame at frame %d (needs %.1f%%)' % (best[k][0], best[k][1], need))
worst_f = max(plate, key=plate.get)
check('skid plates and floor pans never swamp the frame', plate[worst_f] <= 45.0,
      'worst %.0f%% of frame at frame %d' % (plate[worst_f], worst_f))

# ------------------------------------------------- 15 lighting ----
section('15. Lighting reach (shadow rays from visible surfaces to every light; estimates, not a render)')
LIGHT_OBS = [o for o in scene.objects if o.type == 'LIGHT']
kinds = sorted(o.data.type for o in LIGHT_OBS)
check('LIGHTS has a sun plus fill lights', 'SUN' in kinds and len(LIGHT_OBS) >= 3 and
      all(o.users_collection[0].name == 'LIGHTS' for o in LIGHT_OBS), ', '.join('%s %s' % (o.name, o.data.type) for o in LIGHT_OBS))
check('world lighting present (sky)', scene.world is not None and scene.world.node_tree is not None)


def _unoccluded(g, p, q):
    d = q - p
    dist = d.length
    d /= dist
    return not scene.ray_cast(g, p + d * 0.002, d, distance=dist - 0.004)[0]


def direct_light(g, p, n):
    """Direct irradiance at p (W/m2) as (low, high): Blender's area-light watts are
    converted with radiance = P/(4*pi*A) (low) and P/(pi*A) (high) because the
    convention could not be confirmed without rendering.  Sun and point lights are exact."""
    lo = hi = 0.0
    for o in LIGHT_OBS:
        e = o.evaluated_get(g)
        L = e.data
        if L.energy <= 0:
            continue
        mw = e.matrix_world
        if L.type == 'SUN':
            l = (mw.to_3x3() @ Vector((0, 0, 1))).normalized()
            c = n.dot(l)
            if c > 0 and _unoccluded(g, p, p + l * 300.0):
                lo += L.energy * c
                hi += L.energy * c
        elif L.type == 'POINT':
            d = mw.translation - p
            c = n.dot(d.normalized())
            if c > 0 and _unoccluded(g, p, mw.translation):
                v = L.energy / (4 * math.pi * d.length_squared) * c
                lo += v
                hi += v
        elif L.type == 'AREA':
            sx = L.size
            sy = L.size_y if L.shape in ('RECTANGLE', 'ELLIPSE') else L.size
            ln = (mw.to_3x3() @ Vector((0, 0, -1))).normalized()
            lp = mw.inverted() @ p
            nu = max(4, min(260, int(round(sx / 0.25))))
            nv = max(2, int(round(sy / 0.25)))
            acc = 0.0
            for i in range(nu):
                u = ((i + 0.5) / nu - 0.5) * sx
                if abs(u - lp.x) > 4.0:
                    continue
                for j in range(nv):
                    q = mw @ Vector((u, ((j + 0.5) / nv - 0.5) * sy, 0))
                    d = q - p
                    r2 = d.length_squared
                    dn = d / math.sqrt(r2)
                    c1, c2 = n.dot(dn), ln.dot(-dn)
                    if c1 > 0 and c2 > 0 and _unoccluded(g, p, q):
                        acc += c1 * c2 / r2
            acc *= 1.0 / (nu * nv)                               # x area / area cancels below
            lo += acc * L.energy / (4 * math.pi)
            hi += acc * L.energy / math.pi
    return lo, hi


def lit_samples(g, cam, colls, nx=32, ny=18):
    e = cam.evaluated_get(g)
    mw = e.matrix_world
    fr = e.data.view_frame(scene=scene)
    xs = [c.x for c in fr]
    ys = [c.y for c in fr]
    x0, x1, y0, y1, zf = min(xs), max(xs), min(ys), max(ys), fr[0].z
    rot = mw.to_3x3()
    out = []
    for j in range(ny):
        for i in range(nx):
            d = (rot @ Vector((x0 + (x1 - x0) * (i + 0.5) / nx, y0 + (y1 - y0) * (j + 0.5) / ny, zf))).normalized()
            hit, loc, nrm, idx, ob, mat = scene.ray_cast(g, mw.translation + d * 0.03, d)
            if not hit or coll_of(ob.name) not in colls:
                continue
            n = nrm.normalized()
            if n.dot(d) > 0:
                n = -n
            out.append(direct_light(g, loc + n * 0.002, n))
    return out


def median(v):
    v = sorted(v)
    return v[len(v) // 2] if v else 0.0


g = go(1)
ext = lit_samples(g, cam_ob, ('BODY',))
ext_med = median([a for a, b in ext])
check('frame 1: the visible flank is in direct sun', ext_med > 1.0 and sum(1 for a, b in ext if a > 0) > 0.8 * len(ext),
      'median direct irradiance %.2f W/m2, %.0f%% of body samples sunlit' % (ext_med, 100.0 * sum(1 for a, b in ext if a > 0) / max(1, len(ext))))
MECH = ('CHASSIS', 'DRIVETRAIN', 'FRONT_SUSPENSION', 'REAR_SUSPENSION', 'WHEELS')
for f in (150, 195, 250):
    g = go(f)
    s = lit_samples(g, cam_ob, MECH)
    unlit = 100.0 * sum(1 for a, b in s if b <= 1e-6) / max(1, len(s))
    lo, hi = median([a for a, b in s]), median([b for a, b in s])
    check('frame %d: visible undercarriage never falls into unlit shadow' % f, unlit <= 3.0 and len(s) > 150,
          '%.1f%% of %d samples receive no direct light' % (unlit, len(s)))
    check('frame %d: fill stays below daylight (subtle), but well above black' % f,
          lo >= 0.08 * ext_med and hi <= 0.90 * ext_med,
          'median %.2f-%.2f W/m2 = %.0f-%.0f%% of the sunlit flank' % (lo, hi, 100 * lo / ext_med, 100 * hi / ext_med))

# ------------------------------------- 16 sharpness + control wiring ----
section('16. Sharpness budget (thin-lens / shutter arithmetic) and rig-control wiring')
g = go(250)
ce = cam_ob.evaluated_get(g)
lens = ce.data.lens
fnum = ce.data.dof.aperture_fstop
focus = ce.data.dof.focus_distance
px_per_mm = r.resolution_x / ce.data.sensor_width
subj = {'RR hub': 'RIG_SPIN_RR', 'shock lower eye': 'RIG_SHOCK_LOW_RR', 'spring seat': 'RIG_PERCH_RR',
        'shackle eye': 'RIG_LEAF_EYE_RR', 'shock upper eye': 'RIG_SHOCK_TOP_RR'}
worst_blur = 0.0
parts = []
for label, name in subj.items():
    dist = world_to_camera_view(scene, ce, wpos(name, g)).z
    coc_mm = lens * lens / fnum * abs(1.0 / (dist * 1000.0) - 1.0 / (focus * 1000.0))
    worst_blur = max(worst_blur, coc_mm * px_per_mm)
    parts.append('%s %.1f px' % (label, coc_mm * px_per_mm))
check('frame 250: depth-of-field blur on the rear-right suspension stays under 3 px', worst_blur <= 3.0,
      'f/%.0f, %.0f mm lens, focus %.2f m: %s' % (fnum, lens, focus, ', '.join(parts)))
hub_step = (wpos('RIG_SPIN_RR', go(246)) - wpos('RIG_SPIN_RR', go(245))).z
g = go(250)
ce = cam_ob.evaluated_get(g)
dist = world_to_camera_view(scene, ce, wpos('RIG_SPIN_RR', g)).z
smear = abs(hub_step) * r.motion_blur_shutter / dist * lens / ce.data.sensor_width * r.resolution_x
check('motion-blur smear of the rising hub stays under 4 px', smear <= 4.0,
      'shutter %.2f: %.1f px at the fastest part of the compression' % (r.motion_blur_shutter, smear))


def references(ctrl):
    n = 0
    for idb in list(bpy.data.objects) + list(bpy.data.shape_keys):
        ad = idb.animation_data
        if ad:
            for d in ad.drivers:
                for v in d.driver.variables:
                    n += sum(1 for tg in v.targets if tg.id is not None and tg.id.name == ctrl)
    for o in bpy.data.objects:
        n += sum(1 for c in o.constraints if getattr(c, 'target', None) is not None and c.target.name == ctrl)
        n += 1 if (o.parent is not None and o.parent.name == ctrl) else 0
    return n


wiring = {c: references(c) for c in ctrls}
check('every rig control actually drives something', all(v > 0 for v in wiring.values()),
      ', '.join('%s->%d' % (k.replace('CTRL_', ''), v) for k, v in wiring.items()))
bad_drv = []
n_drv = 0
for idb in list(bpy.data.objects) + list(bpy.data.shape_keys):
    ad = idb.animation_data
    if ad:
        for d in ad.drivers:
            n_drv += 1
            if not d.is_valid or not d.driver.is_valid or not d.driver.is_simple_expression:
                bad_drv.append('%s.%s' % (idb.name, d.data_path))
check('all drivers valid and simple (work with Python auto-execution disabled)', not bad_drv and n_drv > 20,
      '%d drivers' % n_drv if not bad_drv else str(bad_drv[:6]))
named = [o.name for o in bpy.data.objects if o.name.startswith('CTRL_') and o.show_name]
check('rig controls are labelled in the viewport and overlays show them', len(named) == len(ctrls) and all(
    sp.overlay.show_extras for scr in bpy.data.screens for ar in scr.areas if ar.type == 'VIEW_3D'
    for sp in ar.spaces if sp.type == 'VIEW_3D'), '%d labelled controls' % len(named))

# ------------------------------------------- 17 parts inventory ----
section('17. Parts inventory, shut lines, glass (frame 1)')
g = go(1)
INVENTORY = {
    'cab shell': ('BODY_ROOF', 'BODY_A_PILLAR_L', 'BODY_A_PILLAR_R', 'BODY_CAB_REAR', 'BODY_CAB_FLOOR'),
    'hood, fenders, fascia': ('BODY_HOOD', 'BODY_FENDER_L', 'BODY_FENDER_R', 'BODY_FASCIA'),
    'four doors': ('BODY_DOOR_FL', 'BODY_DOOR_FR', 'BODY_DOOR_RL', 'BODY_DOOR_RR'),
    'glazing': ('BODY_WINDSHIELD', 'BODY_GLASS_REAR', 'BODY_GLASS_DOOR_FL', 'BODY_GLASS_DOOR_FR', 'BODY_GLASS_DOOR_RL',
                'BODY_GLASS_DOOR_RR'),
    'mirrors and handles': ('BODY_MIRROR_L', 'BODY_MIRROR_R', 'BODY_HANDLE_FL', 'BODY_HANDLE_FR', 'BODY_HANDLE_RL',
                            'BODY_HANDLE_RR'),
    'bumpers and grille': ('BODY_FRONT_BUMPER', 'BODY_REAR_BUMPER', 'BODY_GRILLE'),
    'lights': ('BODY_HEADLIGHT_L', 'BODY_HEADLIGHT_R', 'BODY_HEADLIGHT_LENS_L', 'BODY_HEADLIGHT_LENS_R',
               'BODY_TAILLIGHT_L', 'BODY_TAILLIGHT_R'),
    'fender flares': ('BODY_FLARE_FL', 'BODY_FLARE_FR', 'BODY_FLARE_RL', 'BODY_FLARE_RR'),
    'bed, liner, tailgate, hitch': ('BODY_BED_SIDE_L', 'BODY_BED_SIDE_R', 'BODY_BED_LINER', 'BODY_TAILGATE',
                                    'CHASSIS_TOW_HITCH'),
    'interior': ('INT_SEAT_FRONT_L', 'INT_SEAT_FRONT_R', 'INT_SEAT_REAR', 'INT_DASHBOARD', 'INT_STEERING_WHEEL'),
    'wheels': ('FL_TIRE', 'FR_TIRE', 'RL_TIRE', 'RR_TIRE', 'FL_RIM', 'FR_RIM', 'RL_RIM', 'RR_RIM'),
    'frame': ('CHASSIS_FRAME_RAIL_L', 'CHASSIS_FRAME_RAIL_R', 'CHASSIS_CROSSMEMBERS', 'CHASSIS_BRACKETS', 'CHASSIS_BOLTS'),
    'powertrain': ('DRIVETRAIN_ENGINE', 'DRIVETRAIN_TRANSMISSION_TRANSFER_CASE', 'DRIVETRAIN_FRONT_DIFF',
                   'DRIVETRAIN_REAR_AXLE_HOUSING'),
    'driveshafts and yokes': ('DRIVETRAIN_DRIVESHAFT_FRONT', 'DRIVETRAIN_DRIVESHAFT_REAR', 'DRIVETRAIN_SLIP_YOKE_REAR',
                              'DRIVETRAIN_OUTPUT_YOKE_REAR', 'DRIVETRAIN_PINION_YOKE', 'DRIVETRAIN_CV_SHAFT_FL',
                              'DRIVETRAIN_CV_SHAFT_FR'),
    'fuel and exhaust': ('CHASSIS_FUEL_TANK', 'CHASSIS_FUEL_TANK_STRAPS', 'CHASSIS_EXHAUST', 'CHASSIS_HEAT_SHIELDS'),
    'skid plates': ('CHASSIS_SKID_FRONT', 'CHASSIS_SKID_TRANSFER_CASE'),
    'brakes': ('FL_BRAKE_DISC', 'FR_BRAKE_DISC', 'RL_BRAKE_DISC', 'RR_BRAKE_DISC', 'FRONT_CALIPER_L', 'FRONT_CALIPER_R',
               'REAR_CALIPER_L', 'REAR_CALIPER_R', 'FRONT_DUST_SHIELD_L', 'FRONT_DUST_SHIELD_R', 'REAR_DUST_SHIELD_L',
               'REAR_DUST_SHIELD_R', 'FRONT_BRAKE_HOSE_L', 'FRONT_BRAKE_HOSE_R', 'REAR_BRAKE_HOSE'),
    'steering': ('FRONT_STEERING_RACK', 'FRONT_TIE_ROD_L', 'FRONT_TIE_ROD_R', 'FRONT_KNUCKLE_L', 'FRONT_KNUCKLE_R'),
    'front suspension': ('FRONT_LCA_L', 'FRONT_LCA_R', 'FRONT_UCA_L', 'FRONT_UCA_R', 'FRONT_COILOVER_BODY_L',
                         'FRONT_COILOVER_BODY_R', 'FRONT_COIL_SPRING_L', 'FRONT_COIL_SPRING_R', 'FRONT_SWAY_BAR'),
    'rear suspension': ('REAR_LEAF_SPRING_L', 'REAR_LEAF_SPRING_R', 'REAR_SHACKLE_L', 'REAR_SHACKLE_R',
                        'REAR_AXLE_HARDWARE', 'REAR_SHOCK_BODY_L', 'REAR_SHOCK_BODY_R', 'REAR_SHOCK_ROD_L',
                        'REAR_SHOCK_ROD_R'),
}
absent = [n for names in INVENTORY.values() for n in names
          if n not in D or D[n].type != 'MESH' or len(D[n].data.polygons) < 6]
check('all %d required parts exist as real mesh geometry' % sum(len(v) for v in INVENTORY.values()), not absent,
      '%d groups: %s' % (len(INVENTORY), ', '.join(INVENTORY)) if not absent else 'missing: %s' % absent)
rear_coils = [o.name for o in coll_objects(('REAR_SUSPENSION',)) if 'COIL' in o.name]
check('no coil spring / coil-over in the rear suspension (leaf springs + separate shocks only)', not rear_coils,
      str(rear_coils) if rear_coils else '')


def part_gap(a, b):
    va, _ = world_mesh(D[a], g)
    vb, pb = world_mesh(D[b], g)
    tree = BVHTree.FromPolygons(vb, pb)
    return min(tree.find_nearest(v)[3] for v in va)


SHUT = (('BODY_DOOR_FR', 'BODY_DOOR_RR'), ('BODY_DOOR_FL', 'BODY_DOOR_RL'), ('BODY_DOOR_FR', 'BODY_FENDER_R'),
        ('BODY_DOOR_FR', 'BODY_ROCKER_R'), ('BODY_HOOD', 'BODY_FENDER_R'), ('BODY_HOOD', 'BODY_FASCIA'),
        ('BODY_TAILGATE', 'BODY_BED_SIDE_R'))
gaps_mm = {('%s|%s' % p).replace('BODY_', ''): part_gap(*p) * 1000 for p in SHUT}
check('panel gaps are real, visible and believable (4-10 mm)', all(4.0 <= v <= 10.0 for v in gaps_mm.values()),
      ', '.join('%s %.1f' % kv for kv in gaps_mm.items()) + ' mm')
vg, pg = world_mesh(D['BODY_GLASS_DOOR_FR'], g)
tg = BVHTree.FromPolygons(vg, pg)
cg = sum(vg, Vector()) / len(vg)
h1 = tg.ray_cast(cg + Vector((0, -0.3, 0)), Vector((0, 1, 0)))
h2 = tg.ray_cast(cg + Vector((0, 0.3, 0)), Vector((0, -1, 0)))
thick = (h2[0].y - h1[0].y) * 1000 if h1[0] is not None and h2[0] is not None else 0.0
vd, pd = world_mesh(D['BODY_DOOR_FR'], g)
frame_y = min(v.y for v in vd if abs(v.z - cg.z) < 0.03)       # outer face of the window frame at glass height
recess = (h1[0].y - frame_y) * 1000 if h1[0] is not None else 0.0
check('door glass has thickness and sits recessed in its frame', 3.0 <= thick <= 8.0 and recess >= 3.0,
      'glass %.1f mm thick, outer face %.1f mm behind the frame' % (thick, recess))
tv, tp = world_mesh(D['RR_TIRE'], g)
par = list(range(len(tv)))


def _find(a):
    while par[a] != a:
        par[a] = par[par[a]]
        a = par[a]
    return a


for p in tp:
    r0 = _find(p[0])
    for v in p[1:]:
        par[_find(v)] = r0
blocks = len({_find(i) for i in range(len(tv))}) - 1
check('tyres carry modelled tread blocks and sidewall lugs', blocks >= 60, '%d separate raised blocks per tyre' % blocks)

# ---------------------------------------------------------- summary ----
scene.frame_set(1)
npass = sum(1 for r_ in RESULTS if r_[1])
nfail = len(RESULTS) - npass
print('\n== SUMMARY: %d checks, %d passed, %d failed  (verify wall time %.1f s, file not modified, nothing rendered)'
      % (len(RESULTS), npass, nfail, time.time() - T0))
for name, ok, detail in RESULTS:
    if not ok:
        print('   FAILED: %s -- %s' % (name, detail))
print('VERIFY_RESULT: %s' % ('PASS' if nfail == 0 else 'FAIL'))
sys.stdout.flush()
if nfail:
    sys.exit(1)
