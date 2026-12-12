"""Industrial test road with rounded bumps, inspection channel, markings,
a few distant props, sky and sun."""
import math

import bpy
from mathutils import Vector

from . import meshkit as K
from . import params as P
from .materials import M

Y_STATIONS = [-P.ROAD_HALF_W, -3.35, -3.20, -1.24, -1.12, -0.56, -0.53, -0.4501, -0.4499,
              0.4499, 0.4501, 0.53, 0.56, 1.12, 1.24, 3.20, 3.35, P.ROAD_HALF_W]
DX = 0.05


FINE_X0, FINE_X1 = -6.0, 44.0          # bumps live here: 5 cm stations; 2 m elsewhere


def _x_stations():
    xs = set()
    x = P.ROAD_X0
    while x < FINE_X0 - 1e-6:
        xs.add(round(x, 4))
        x += 2.0
    for i in range(int(round((FINE_X1 - FINE_X0) / DX)) + 1):
        xs.add(round(FINE_X0 + i * DX, 4))
    x = FINE_X1
    while x < P.ROAD_X1 - 1e-6:
        xs.add(round(x, 4))
        x += 2.0
    for e in (P.ROAD_X1, P.TRENCH_X0, P.TRENCH_X0 + P.TRENCH_RAMP, P.TRENCH_X1 - P.TRENCH_RAMP, P.TRENCH_X1):
        xs.add(round(e, 4))
    return sorted(xs)


def _road_mesh(ROAD):
    XS = _x_stations()
    nx = len(XS)
    ny = len(Y_STATIONS)
    verts, faces, mats = [], [], []
    for i in range(nx):
        x = XS[i]
        d = P.trench_depth(x)
        for y in Y_STATIONS:
            if abs(y) < P.TRENCH_HALF_W:
                z = P.road_surface(x, math.copysign(P.TRENCH_HALF_W + 1e-4, y)) - d
            else:
                z = P.road_surface(x, y)
            verts.append((x, y, z))
    for i in range(nx - 1):
        x = 0.5 * (XS[i] + XS[i + 1])
        in_trench = P.trench_depth(x) > 1e-4
        for j in range(ny - 1):
            a = i * ny + j
            faces.append((a, a + ny, a + ny + 1, a + 1))
            y0, y1 = Y_STATIONS[j], Y_STATIONS[j + 1]
            ym = 0.5 * (y0 + y1)
            m = 0                                               # asphalt
            if abs(ym) < 0.4501:
                m = 1 if in_trench else 0                       # channel walls / floor
            elif abs(ym) < 0.53:
                m = 4 if in_trench else 0                       # steel edge angle of the channel
            elif 3.20 < abs(ym) < 3.35:
                m = 3                                           # white edge line
            elif 0.53 < abs(ym) < 1.24:
                h = P.road_surface(x, ym)
                if h > 0.004 and int(math.floor(x / 0.20)) % 2 == 0:
                    m = 2                                       # hazard stripes on the bumps
            mats.append(m)
    me = bpy.data.meshes.new('ROAD_SURFACE')
    me.from_pydata(verts, [], faces)
    for name in ('ROAD_ASPHALT', 'TRENCH_CONCRETE', 'PAINT_YELLOW', 'PAINT_WHITE', 'GALVANISED'):
        me.materials.append(M[name])
    me.polygons.foreach_set('material_index', mats)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(40))
    me.update()
    ob = bpy.data.objects.new('ROAD_SURFACE', me)
    ROAD.objects.link(ob)
    K.place(ob, None, (0, 0, 0))
    ob['about'] = 'Driving surface incl. rounded bumps and the inspection channel (|y| < 0.45 m)'
    return ob


def build(R):
    ROAD = K.collection('ROAD')
    LIGHTS = K.collection('LIGHTS')
    _road_mesh(ROAD)

    # concrete apron around the road (four slabs, leaves the road footprint open)
    mb = K.MB()
    big = 900.0
    z = -0.012
    for (x0, x1, y0, y1) in ((-big, big, P.ROAD_HALF_W, big), (-big, big, -big, -P.ROAD_HALF_W),
                             (-big, P.ROAD_X0, -P.ROAD_HALF_W, P.ROAD_HALF_W),
                             (P.ROAD_X1, big, -P.ROAD_HALF_W, P.ROAD_HALF_W)):
        mb.box2((x0, y0, z - 0.2), (x1, y1, z))
    for s in (1, -1):                                           # kerb strip hides the 12 mm step
        mb.box2((P.ROAD_X0, s * P.ROAD_HALF_W, -0.05), (P.ROAD_X1, s * (P.ROAD_HALF_W + 0.25), 0.0), mat=1)
    mb.to_object('ROAD_APRON', ROAD, [M['CONCRETE'], M['TRENCH_CONCRETE']], smooth_angle=30)

    # distance ticks every 5 m (both sides) for a clear sense of travel
    mb = K.MB()
    for i in range(-39, 80):
        x = i * 5.0
        for s in (1, -1):
            h = P.road_surface(x, s * 2.8)
            if h > 0.002:
                continue
            mb.box2((x - 0.06, s * 2.45, 0.0005), (x + 0.06, s * 3.10, 0.003), mat=0)
    # channel light strips (emissive housings on the walls)
    for i in range(44):
        x = -20.0 + i * 1.9
        for s in (1, -1):
            mb.box2((x - 0.35, s * 0.4505, -0.19), (x + 0.35, s * 0.438, -0.14), ch=0.004, mat=1)
    mb.to_object('ROAD_MARKINGS_AND_CHANNEL_LAMPS', ROAD, [M['PAINT_WHITE'], M['EMIT_TRENCH']],
                 smooth_angle=30)

    # props on the far (left) side only - the camera always works on the right
    mb = K.MB()
    for i in range(-39, 80):
        x = i * 5.0 + 2.5
        mb.cyl((x, 4.4, 0.0), (x, 4.4, 0.95), 0.045, n=12, mat=0)
        mb.cyl((x, 4.4, 0.70), (x, 4.4, 0.82), 0.047, n=12, mat=1)
    for i in range(int((P.ROAD_X1 - P.ROAD_X0) / 4.0) + 1):     # guard rail posts + beam
        x = P.ROAD_X0 + i * 4.0
        mb.box2((x - 0.04, 5.56, 0.0), (x + 0.04, 5.64, 0.72), mat=2)
    mb.box2((P.ROAD_X0, 5.50, 0.42), (P.ROAD_X1, 5.56, 0.70), ch=0.02, mat=2)
    for x in [-198.0 + 24.0 * i for i in range(25)]:            # light masts
        mb.cyl((x, 8.5, 0.0), (x, 8.5, 9.0), 0.09, r1=0.06, n=12, mat=2)
        mb.box((x, 8.1, 9.0), (0.25, 1.0, 0.10), ch=0.02, mat=2)
    mb.to_object('ROAD_ROADSIDE_PROPS', ROAD, [M['PAINT_WHITE'], M['PAINT_RED'], M['GALVANISED']],
                 smooth_angle=40)
    mb = K.MB()                                                 # distant sheds (uncluttered horizon)
    mb.box2((-40, 46, 0), (5, 70, 8.0))
    mb.box2((22, 52, 0), (75, 80, 10.5))
    mb.box2((-110, 60, 0), (-70, 85, 7.0))
    mb.to_object('ROAD_DISTANT_BUILDINGS', ROAD, [M['BUILDING']], smooth_angle=30)

    # ---- world: soft daylight gradient (procedural, nothing to pack) ----
    world = bpy.data.worlds.new('TEST_TRACK_SKY')
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    nt.links.new(tc.outputs['Generated'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    mr.inputs['From Min'].default_value = -1.0
    mr.inputs['From Max'].default_value = 1.0
    nt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (0.20, 0.20, 0.195, 1)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (0.30, 0.46, 0.72, 1)
    for pos, col in ((0.49, (0.33, 0.33, 0.32, 1)), (0.505, (0.86, 0.89, 0.92, 1)),
                     (0.60, (0.62, 0.74, 0.88, 1))):
        e = cr.elements.new(pos)
        e.color = col
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.1
    nt.links.new(bg.outputs['Background'], out.inputs['Surface'])
    bpy.context.scene.world = world

    # ---- sun (soft-edged daylight from the camera side, front-high) ----
    sun = bpy.data.lights.new('LIGHT_SUN', 'SUN')
    sun.energy = 3.4
    sun.angle = math.radians(9.0)
    sun.color = (1.0, 0.965, 0.92)
    so = bpy.data.objects.new('LIGHT_SUN', sun)
    LIGHTS.objects.link(so)
    K.place(so, None, (10.0, -12.0, 14.0))
    # from the camera (right) side, high, a touch from the front: the flank is lit in both hero angles
    so.rotation_euler = Vector((-0.15, 0.62, -0.77)).to_track_quat('-Z', 'Y').to_euler()

    # ---- inspection channel strip light (bounces up into the chassis) ----
    al = bpy.data.lights.new('LIGHT_CHANNEL_STRIP', 'AREA')
    al.shape = 'RECTANGLE'
    al.size = 64.0                                              # covers the filmed stretch
    al.size_y = 0.55
    al.energy = 150.0
    al.color = (1.0, 0.97, 0.92)
    ao = bpy.data.objects.new('LIGHT_CHANNEL_STRIP', al)
    LIGHTS.objects.link(ao)
    K.place(ao, None, (18.0, 0, -P.TRENCH_DEPTH + 0.03))
    ao.rotation_euler = (math.pi, 0, 0)                        # emit upwards
