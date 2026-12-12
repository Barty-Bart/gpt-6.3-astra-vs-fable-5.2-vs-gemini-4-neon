"""Pickup bed, tailgate, rear bumper, tail lights, arch flares, wheel houses."""
import math

from mathutils import Vector

from . import meshkit as K
from . import params as P
from .materials import M
from .body import ARCH_R, ARCH_Z, arch_z, flare, side_y

BED_X0, BED_X1 = -1.02, -2.60
RAIL_Z = 1.30
FLOOR_Z = 0.82
INNER_Y = 0.74


def _bed_zb(x):
    low = 0.50 if x > P.XR else 0.56
    if -2.10 < x < -1.10:
        return max(arch_z(x, P.XR), low)
    return low


def _arc_shell(mb, xc, y0, y1, th0, th1, s, r=0.505, thick=0.008, n=28, mat=0):
    Pg = []
    for i in range(n):
        th = math.radians(K.lerp(th0, th1, i / (n - 1)))
        x, z = xc + r * math.cos(th), ARCH_Z + r * math.sin(th)
        Pg.append([(x, s * y0, z), (x, s * y1, z)])
    mb.grid_solid(Pg, thick, lambda p: Vector((p.x - xc, 0, p.z - ARCH_Z)), mat=mat)


def build(R, BODY):
    body = R['body']
    paint, trim, gloss = M['PAINT_FOREST_GREEN'], M['TRIM_MATTE_BLACK'], M['TRIM_GLOSS_BLACK']

    xs = [-1.02, -1.06, -1.106]
    for i in range(1, 22):
        th = math.radians(K.lerp(9.2, 163.7, i / 21))
        xs.append(P.XR + ARCH_R * math.cos(th))
    xs += K.linspace(-2.08, BED_X1, 6)[1:]

    for s, tag in ((1, 'L'), (-1, 'R')):
        # ---- outer bed side ----
        Pg = []
        for x in xs:
            zb = _bed_zb(x)
            Pg.append([(x, s * side_y(x, z), z) for z in K.linspace(zb, RAIL_Z, 9)])
        mb = K.MB()
        mb.grid_solid(Pg, 0.012, (0, -s, 0))
        # rear corner post + front return
        yp = side_y(-2.59, 1.0)
        mb.box2((-2.622, s * 0.765, 0.56), (-2.585, s * (yp - 0.001), RAIL_Z), ch=0.008)
        mb.to_object('BODY_BED_SIDE_' + tag, BODY, [paint], parent=body, smooth_angle=50)

        # ---- rail cap ----
        mb = K.MB()
        mb.box2((-2.624, s * (INNER_Y - 0.006), RAIL_Z - 0.004), (-1.018, s * 0.890, RAIL_Z + 0.022),
                ch=0.008)
        mb.to_object('BODY_BED_RAIL_' + tag, BODY, [trim], parent=body)

        # ---- tail light (wraps the corner, real lens + lit elements) ----
        mb = K.MB()
        mb.box2((-2.634, s * 0.772, 0.94), (-2.548, s * 0.893, 1.24), ch=0.010, mat=0)
        for z in (1.00, 1.09, 1.18):
            mb.box2((-2.640, s * 0.790, z - 0.022), (-2.628, s * 0.875, z + 0.022), ch=0.004, mat=1)
            mb.box2((-2.610, s * 0.889, z - 0.022), (-2.560, s * 0.897, z + 0.022), ch=0.003, mat=1)
        mb.to_object('BODY_TAILLIGHT_' + tag, BODY, [M['LENS_RED'], M['EMIT_TAIL']], parent=body)

        # ---- arch flares ----
        for xc, wtag in ((P.XF, 'F'), (P.XR, 'R')):
            mb = K.MB()
            flare(mb, xc, s)
            mb.to_object('BODY_FLARE_%s%s' % (wtag, tag), BODY, [trim], parent=body, smooth_angle=45)

        # ---- wheel house liners ----
        mb = K.MB()
        _arc_shell(mb, P.XF, 0.50, 0.885, 8, 172, s)
        _arc_shell(mb, P.XF, 0.372, 0.50, 35, 145, s)
        mb.to_object('BODY_WHEELHOUSE_F' + tag, BODY, [trim], parent=body)
        mb = K.MB()
        _arc_shell(mb, P.XR, 0.62, 0.885, 8, 172, s)
        poly = K.arc(P.XR, ARCH_Z, 0.505, 37, 143, 20)
        mb.prism(poly, s * 0.612, s * 0.622, plane='XZ')
        mb.to_object('BODY_WHEELHOUSE_R' + tag, BODY, [trim], parent=body)

    # ---- bed tub / liner ----
    mb = K.MB()
    mb.box2((-2.562, -0.575, FLOOR_Z - 0.012), (-1.062, 0.575, FLOOR_Z))
    for s in (1, -1):                                     # floor outboard of the wheel houses
        mb.box2((-1.115, s * 0.575, FLOOR_Z - 0.012), (-1.062, s * INNER_Y, FLOOR_Z))
        mb.box2((-2.562, s * 0.575, FLOOR_Z - 0.012), (-2.085, s * INNER_Y, FLOOR_Z))
    for i in range(11):                                   # floor corrugations
        y = -0.52 + 1.04 * i / 10
        mb.box2((-2.54, y - 0.024, FLOOR_Z - 0.002), (-1.09, y + 0.024, FLOOR_Z + 0.012), ch=0.008)
    for s in (1, -1):
        # inner side wall (starts above the wheel house so the tyre has room)
        mb.box2((-2.562, s * INNER_Y, 1.018), (-1.062, s * (INNER_Y + 0.012), RAIL_Z))
        mb.box2((-1.11, s * INNER_Y, FLOOR_Z - 0.012), (-1.062, s * (INNER_Y + 0.012), 1.018))
        mb.box2((-2.562, s * INNER_Y, FLOOR_Z - 0.012), (-2.09, s * (INNER_Y + 0.012), 1.018))
        # wheel house box: open underneath so the tyre can travel up inside it
        mb.box2((-2.09, s * 0.565, FLOOR_Z - 0.012), (-1.11, s * 0.577, 1.03))
        mb.box2((-2.09, s * 0.565, 1.018), (-1.11, s * (INNER_Y + 0.005), 1.03))
        mb.box2((-2.09, s * 0.565, FLOOR_Z - 0.012), (-2.078, s * (INNER_Y + 0.005), 1.03))
        mb.box2((-1.122, s * 0.565, FLOOR_Z - 0.012), (-1.11, s * (INNER_Y + 0.005), 1.03))
        for x in (-1.25, -2.40):                          # tie-down cleats
            mb.box((x, s * (INNER_Y - 0.012), 1.20), (0.10, 0.02, 0.04), ch=0.006, mat=1)
    mb.box2((-1.074, -INNER_Y, FLOOR_Z - 0.012), (-1.062, INNER_Y, RAIL_Z))
    mb.to_object('BODY_BED_LINER', BODY, [M['BEDLINER'], M['BRUSHED_ALU']], parent=body)

    # ---- bed front bulkhead (painted, seen in the cab gap) ----
    mb = K.MB()
    mb.box2((-1.060, -0.886, 0.79), (-1.022, 0.886, RAIL_Z), ch=0.006)
    mb.to_object('BODY_BED_BULKHEAD', BODY, [paint], parent=body)

    # ---- bed floor structure (cross sills seen from underneath) ----
    mb = K.MB()
    mb.box2((-2.562, -0.575, 0.796), (-1.062, 0.575, 0.808))
    for x in (-1.16, -1.50, -1.86, -2.20, -2.50):
        hw = 0.74 if (x > -1.10 or x < -2.12) else 0.575
        mb.box2((x - 0.035, -hw, 0.762), (x + 0.035, hw, 0.797), ch=0.008)
    for s in (1, -1):
        mb.box2((-2.56, s * 0.30, 0.776), (-1.07, s * 0.34, 0.797), ch=0.005)
    mb.to_object('BODY_BED_FLOOR_STRUCTURE', BODY, [M['CHASSIS_GREY']], parent=body)

    # ---- tailgate ----
    mb = K.MB()
    mb.box2((-2.626, -0.758, 0.835), (-2.568, 0.758, 1.298), ch=0.012, mat=0)
    mb.box2((-2.633, -0.74, 1.235), (-2.620, 0.74, 1.288), ch=0.005, mat=0)
    mb.box2((-2.633, -0.74, 0.846), (-2.620, 0.74, 0.905), ch=0.005, mat=0)
    for s in (1, -1):
        mb.box2((-2.633, s * 0.685, 0.905), (-2.620, s * 0.74, 1.235), ch=0.005, mat=0)
    mb.box2((-2.640, -0.11, 1.175), (-2.624, 0.11, 1.228), ch=0.006, mat=1)       # handle
    mb.box2((-2.626, -0.758, 1.298), (-2.568, 0.758, 1.322), ch=0.006, mat=2)     # top cap
    mb.to_object('BODY_TAILGATE', BODY, [paint, gloss, trim], parent=body, smooth_angle=40)

    # ---- rear step bumper ----
    path = K.fillet([(-2.44, 0.875, 0), (-2.665, 0.875, 0), (-2.665, -0.875, 0), (-2.44, -0.875, 0)],
                    0.11, 7)
    sec = [(0.575, -0.030), (0.560, 0.030), (0.600, 0.064), (0.745, 0.064), (0.785, 0.048),
           (0.800, 0.0), (0.800, -0.030)]
    mb = K.MB()
    mb.sweep(sec, path, mat=0, lock_up=True)
    mb.box2((-2.722, -0.52, 0.799), (-2.64, 0.52, 0.806), ch=0.002, mat=1)        # step pad
    mb.box2((-2.737, -0.17, 0.615), (-2.728, 0.17, 0.725), ch=0.002, mat=2)       # blank plate
    for s in (1, -1):
        mb.box2((-2.733, s * 0.56, 0.64), (-2.727, s * 0.74, 0.70), ch=0.002, mat=3)
    mb.to_object('BODY_REAR_BUMPER', BODY,
                 [trim, M['RUBBER_BLACK'], M['PAINT_WHITE'], M['LENS_RED']], parent=body,
                 smooth_angle=40)
