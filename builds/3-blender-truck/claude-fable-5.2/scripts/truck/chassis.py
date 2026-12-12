"""Body-on-frame chassis: boxed rails, crossmembers, mounts, skid plates,
fuel tank, exhaust with heat shields, tow hitch. All sprung (CTRL_BODY)."""
import math

from mathutils import Vector

from . import meshkit as K
from . import params as P
from .materials import M

RAIL_X0, RAIL_X1 = 2.38, -2.63
SHOCK_XM_R = -1.30       # crossmember carrying the right rear shock (leans forward)
SHOCK_XM_L = -1.90       # crossmember carrying the left rear shock (leans rearward)
SHOCK_TOP_Z = 0.68


def rail_yc(x):
    if x >= 1.2:
        return 0.42
    if x >= 0.8:
        return K.lerp(0.50, 0.42, K.smooth((x - 0.8) / 0.4))
    if x >= -0.6:
        return 0.50
    if x >= -0.9:
        return K.lerp(0.47, 0.50, K.smooth((x + 0.9) / 0.3))
    return 0.47


def rail_zb(x):
    if x >= -0.55:
        return 0.48
    if x >= -0.85:
        return 0.48 + 0.14 * K.smooth((-0.55 - x) / 0.30)
    return 0.62


def rail_zt(x):
    return rail_zb(x) + P.RAIL_H


def build(R):
    CH = K.collection('CHASSIS')
    body = R['body']
    frame, grey, zinc = M['FRAME_BLACK'], M['CHASSIS_GREY'], M['BOLT_ZINC']
    bolts = K.MB()            # all frame fasteners in one object

    # ------------------------------------------------------------ rails
    xs = sorted(set(K.linspace(RAIL_X0, 1.2, 8) + K.linspace(1.2, 0.8, 9) + K.linspace(0.8, -0.55, 6)
                    + K.linspace(-0.55, -0.9, 13) + K.linspace(-0.9, RAIL_X1, 10)), reverse=True)
    sec = K.rrect_sec(P.RAIL_H, P.RAIL_W, 0.012, 2)
    for s, tag in ((1, 'L'), (-1, 'R')):
        path = [(x, s * rail_yc(x), rail_zb(x) + P.RAIL_H / 2) for x in xs]
        mb = K.MB()
        mb.sweep(sec, path, lock_up=True)
        # end caps / bumper crush cans
        mb.box2((2.36, s * 0.375, 0.485), (2.39, s * 0.465, 0.625), ch=0.004)
        ob = mb.to_object('CHASSIS_FRAME_RAIL_' + tag, CH, [frame], parent=body, smooth_angle=40)
        # rivets / bolts along the outer web
        for i in range(19):
            x = 2.2 - i * 0.26
            y = rail_yc(x) + P.RAIL_W / 2
            for dz in (0.035, 0.105):
                bolts.bolt((x, s * y, rail_zb(x) + dz), (0, s, 0), 0.007, 0.005)

    # ------------------------------------------------------------ crossmembers
    mb = K.MB()
    mb.box2((2.385, -0.52, 0.50), (2.445, 0.52, 0.60), ch=0.01)                    # bumper beam
    mb.box2((2.11, -0.385, 0.485), (2.17, 0.385, 0.555), ch=0.01)                  # radiator support
    for xc in (1.78, 1.42):                                                        # front suspension
        mb.box2((xc - 0.035, -0.30, 0.265), (xc + 0.035, 0.30, 0.335), ch=0.012)
        for s in (1, -1):
            mb.box2((xc - 0.035, s * 0.385, 0.36), (xc + 0.035, s * 0.455, 0.485), ch=0.006)
            mb.box2((xc - 0.035, s * 0.29, 0.335), (xc + 0.035, s * 0.455, 0.366), ch=0.006)
            for dx in (-0.045, 0.045):                                             # LCA clevis ears
                mb.box2((xc + dx - 0.005, s * 0.29, 0.262), (xc + dx + 0.005, s * 0.378, 0.338),
                        ch=0.003)
                bolts.bolt((xc + dx + math.copysign(0.005, dx), s * 0.34, 0.30),
                           (math.copysign(1, dx), 0, 0), 0.012, 0.008)
    # longitudinal ties between the two suspension crossmembers (engine cradle)
    for s in (1, -1):
        mb.box2((1.455, s * 0.25, 0.275), (1.745, s * 0.30, 0.325), ch=0.008)
    # transmission crossmember (dropped centre)
    path = K.fillet([(0.66, -0.50, 0.455), (0.66, -0.44, 0.455), (0.66, -0.34, 0.365),
                     (0.66, 0.34, 0.365), (0.66, 0.44, 0.455), (0.66, 0.50, 0.455)], 0.03, 4)
    mb.sweep(K.rrect_sec(0.07, 0.05, 0.01, 2), path, up=(1, 0, 0), lock_up=True)
    mb.box2((0.62, -0.06, 0.388), (0.70, 0.06, 0.452), ch=0.008, mat=1)            # trans mount
    # tube crossmember behind the tank, under the kick-up
    mb.cyl((-0.80, -0.445, 0.62), (-0.80, 0.445, 0.62), 0.028, n=16)
    for s in (1, -1):
        mb.box2((-0.84, s * 0.435, 0.585), (-0.76, s * 0.447, 0.655), ch=0.004)
    # rear shock crossmembers + rear closing crossmember
    for xc in (SHOCK_XM_R, SHOCK_XM_L):
        mb.box2((xc - 0.03, -0.437, 0.705), (xc + 0.03, 0.437, 0.757), ch=0.01)
    mb.box2((-2.63, -0.437, 0.64), (-2.57, 0.437, 0.74), ch=0.01)
    mb.to_object('CHASSIS_CROSSMEMBERS', CH, [frame, M['RUBBER_BLACK']], parent=body, smooth_angle=40)

    # ------------------------------------------------------------ brackets & mounts
    mb = K.MB()
    for s in (1, -1):
        # cab mounts on outriggers (centre section) + bolts
        for x in (0.85, 0.05, -0.48):
            yo = rail_yc(x) + P.RAIL_W / 2
            mb.box2((x - 0.05, s * (yo - 0.005), 0.555), (x + 0.05, s * (yo + 0.11), 0.622), ch=0.008)
            mb.cyl((x, s * (yo + 0.06), 0.622), (x, s * (yo + 0.06), 0.640), 0.038, n=16, mat=1)
            bolts.bolt((x, s * (yo + 0.06), 0.555), (0, 0, -1), 0.011, 0.008)
        mb.cyl((-0.90, s * 0.47, 0.752), (-0.90, s * 0.47, 0.780), 0.036, n=16, mat=1)   # rear cab mount
        for x in (-1.16, -1.86, -2.50):                                               # bed mounts
            mb.cyl((x, s * 0.47, 0.757), (x, s * 0.47, 0.765), 0.034, n=16, mat=1)
        # front coil-over tower
        mb.box2((1.578, s * 0.40, 0.842), (1.762, s * 0.59, 0.854), ch=0.004)
        for xw in (1.584, 1.756):
            mb.prism([(0.41, 0.62), (0.455, 0.62), (0.585, 0.842), (0.41, 0.842)],
                     xw - 0.004, xw + 0.004, plane='YZ',
                     fn=lambda a, b, d, s=s: (d, s * a, b))
        for (bx, by) in ((1.61, 0.43), (1.73, 0.43), (1.61, 0.57), (1.73, 0.57)):
            bolts.bolt((bx, s * by, 0.854), (0, 0, 1), 0.007, 0.006)
        # upper control arm pivot brackets (on top of the rail)
        for dx in (-0.22, 0.22):
            xb = P.UCA_PIVOT[0] + dx
            for e in (-0.034, 0.034):
                mb.box2((xb + e - 0.004, s * 0.405, 0.615), (xb + e + 0.004, s * 0.475, 0.70), ch=0.003)
            bolts.bolt((xb + 0.038, s * 0.44, 0.665), (1, 0, 0), 0.010, 0.007)
        # sway bar bushing clamps under the rails
        mb.box2((2.035, s * 0.385, 0.432), (2.085, s * 0.455, 0.482), ch=0.008)
        mb.box2((2.045, s * 0.395, 0.438), (2.075, s * 0.445, 0.472), ch=0.01, mat=1)
        # leaf spring front hanger (outboard of the rail)
        yl = P.LEAF_Y
        xf = P.XR + P.LEAF_HALF
        ze = P.LEAF_ZC + P.LEAF_CAMBER
        mb.box2((xf - 0.06, s * 0.500, ze + 0.040), (xf + 0.06, s * (yl + 0.045), ze + 0.062), ch=0.004)
        for e in (-0.041, 0.041):
            mb.prism([(xf - 0.055, ze + 0.045), (xf + 0.055, ze + 0.045), (xf + 0.03, ze - 0.045),
                      (xf - 0.03, ze - 0.045)], s * (yl + e - 0.004), s * (yl + e + 0.004), plane='XZ')
        bolts.cyl((xf, s * (yl - 0.052), ze), (xf, s * (yl + 0.052), ze), 0.008, n=8)
        bolts.bolt((xf, s * (yl + 0.045), ze), (0, s, 0), 0.013, 0.009)
        # rear shackle hanger
        xs_ = P.XR - P.LEAF_HALF + 0.01
        zs_ = ze + 0.105
        mb.box2((xs_ - 0.05, s * 0.500, zs_ + 0.035), (xs_ + 0.05, s * (yl + 0.045), zs_ + 0.055), ch=0.004)
        for e in (-0.041, 0.041):
            mb.prism([(xs_ - 0.045, zs_ + 0.04), (xs_ + 0.045, zs_ + 0.04), (xs_ + 0.028, zs_ - 0.035),
                      (xs_ - 0.028, zs_ - 0.035)], s * (yl + e - 0.004), s * (yl + e + 0.004), plane='XZ')
        bolts.cyl((xs_, s * (yl - 0.052), zs_), (xs_, s * (yl + 0.052), zs_), 0.008, n=8)
        bolts.bolt((xs_, s * (yl + 0.045), zs_), (0, s, 0), 0.013, 0.009)
        # bump stop above the axle tube
        mb.box2((P.XR - 0.045, s * 0.435, 0.612), (P.XR + 0.045, s * 0.505, 0.622), ch=0.003)
        mb.lathe([(0.0, 0.0), (0.036, 0.0), (0.034, -0.03), (0.024, -0.062), (0.0, -0.066)],
                 (P.XR, s * 0.47, 0.612), (0, 0, 1), n=16, mat=1)
        # rear shock upper mount brackets (hang under the shock crossmembers)
        xm = SHOCK_XM_R if s < 0 else SHOCK_XM_L
        for e in (-0.028, 0.028):
            mb.box2((xm - 0.03, s * (0.33 + e) - 0.004, SHOCK_TOP_Z - 0.035),
                    (xm + 0.03, s * (0.33 + e) + 0.004, 0.708), ch=0.003)
        bolts.cyl((xm, s * 0.295, SHOCK_TOP_Z), (xm, s * 0.365, SHOCK_TOP_Z), 0.007, n=8)
        bolts.bolt((xm, s * 0.362, SHOCK_TOP_Z), (0, s, 0), 0.011, 0.008)
    mb.to_object('CHASSIS_BRACKETS', CH, [frame, M['RUBBER_BLACK']], parent=body, smooth_angle=40)
    R['shock_top'] = {'RR': (SHOCK_XM_R, -0.33, SHOCK_TOP_Z), 'RL': (SHOCK_XM_L, 0.33, SHOCK_TOP_Z)}

    # ------------------------------------------------------------ skid plates
    mb = K.MB()
    def skid_z(x):                                                                 # underside profile
        return 0.350 + (x - 2.10) / 0.32 * 0.118 if x >= 2.10 else 0.305 + (x - 1.88) / 0.22 * 0.045
    sx = [2.42, 2.36, 2.31, 2.21, 2.16, 2.10, 2.05, 1.96, 1.92, 1.88]
    sy = [-0.30, -0.25, -0.19, -0.13, -0.07, -0.02, 0.02, 0.07, 0.13, 0.19, 0.25, 0.30]
    # 10 mm plate with two rows of cooling / inspection slots (the rack, sway bar and
    # radiator support stay readable through it)
    mb.grid_solid([[(x, y, skid_z(x)) for y in sy] for x in sx], 0.010, (0, 0, 1),
                  holes={(i, j) for i in (2, 6) for j in (1, 3, 7, 9)})
    for y in (-0.16, 0.0, 0.16):                                                   # pressed ribs
        mb.prism([(2.36, 0.4455), (2.12, 0.357), (1.92, 0.313), (1.92, 0.302), (2.12, 0.345),
                  (2.36, 0.4335)], y - 0.022, y + 0.022, plane='XZ')
    for s in (1, -1):
        mb.box2((2.14, s * 0.29, 0.352), (2.18, s * 0.40, 0.364), ch=0.003)          # side tabs
        mb.box2((2.14, s * 0.385, 0.36), (2.18, s * 0.40, 0.486), ch=0.003)
        for (bx, bz) in ((2.38, 0.454), (2.16, 0.373), (1.91, 0.312)):
            bolts.bolt((bx, s * 0.27, bz), (0.3, 0, -1), 0.009, 0.006)
    mb.to_object('CHASSIS_SKID_FRONT', CH, [M['BRUSHED_ALU']], parent=body, smooth_angle=30)

    mb = K.MB()
    tx = [0.10, 0.15, 0.31, 0.35, 0.51, 0.56]
    ty = [-0.27, -0.235, -0.14, -0.105, -0.01, 0.025, 0.12, 0.16]
    # skeleton guard: six long slots leave the transfer case readable from below
    mb.grid_solid([[(x, y, 0.335) for y in ty] for x in tx], 0.008, (0, 0, 1),
                  holes={(i, j) for i in (1, 3) for j in (1, 3, 5)})
    mb.prism([(0.56, 0.335), (0.60, 0.352), (0.60, 0.360), (0.56, 0.343)], -0.27, 0.16, plane='XZ')
    for y in (-0.1225, 0.0075):                                                    # stiffening ribs on the bars
        mb.box2((0.14, y - 0.0175, 0.329), (0.52, y + 0.0175, 0.337), ch=0.004)
    mb.box2((0.60, -0.20, 0.352), (0.635, -0.12, 0.360), mat=1)                    # front tabs
    mb.box2((0.60, 0.02, 0.352), (0.635, 0.10, 0.360), mat=1)
    mb.box2((0.10, -0.465, 0.343), (0.14, 0.465, 0.375), ch=0.006, mat=1)          # rear carrier bar
    for s in (1, -1):
        mb.box2((0.10, s * 0.44, 0.36), (0.14, s * 0.466, 0.49), ch=0.004, mat=1)
        for (bx, by) in ((0.14, 0.13), (0.14, -0.24), (0.52, 0.13), (0.52, -0.24)):
            bolts.bolt((bx, by, 0.335), (0, 0, -1), 0.008, 0.005)
    mb.to_object('CHASSIS_SKID_TRANSFER_CASE', CH, [M['BRUSHED_ALU'], frame], parent=body,
                 smooth_angle=30)

    # ------------------------------------------------------------ fuel tank (right side)
    tx0, tx1, ty0, ty1, tz0, tz1 = -0.72, 0.08, -0.42, -0.08, 0.36, 0.56
    mb = K.MB()
    mb.box2((tx0, ty0, tz0), (tx1, ty1, tz1), ch=0.035)
    for y in (-0.33, -0.25, -0.17):
        mb.box2((tx0 + 0.07, y - 0.022, tz0 - 0.006), (tx1 - 0.07, y + 0.022, tz0 + 0.01), ch=0.006)
    mb.cyl((-0.45, -0.25, tz1 - 0.005), (-0.45, -0.25, tz1 + 0.012), 0.06, n=20, mat=1)   # pump flange
    mb.cyl((-0.45, -0.25, tz1 + 0.012), (-0.45, -0.25, tz1 + 0.03), 0.02, n=10, mat=1)
    mb.to_object('CHASSIS_FUEL_TANK', CH, [M['TANK_PLASTIC'], M['RUBBER_BLACK']], parent=body)
    mb = K.MB()
    for x in (-0.52, -0.12):
        path = K.fillet([(x, ty0 - 0.022, 0.60), (x, ty0 - 0.004, tz0 - 0.004),
                         (x, ty1 + 0.004, tz0 - 0.004), (x, ty1 + 0.022, 0.595)], 0.04, 5)
        mb.sweep([(-0.018, -0.002), (0.018, -0.002), (0.018, 0.002), (-0.018, 0.002)], path,
                 up=(1, 0, 0), lock_up=True)
        bolts.bolt((x, ty0 - 0.022, 0.60), (0, 0, 1), 0.008, 0.02)
        bolts.bolt((x, ty1 + 0.022, 0.595), (0, 0, 1), 0.008, 0.02)
        mb.box2((x - 0.03, ty0 - 0.047, 0.598), (x + 0.03, ty0 - 0.01, 0.606), mat=1)   # tab to rail
    # inner support rail + front tie bar (carry the inboard strap ends)
    mb.box2((-0.80, ty1 + 0.012, 0.588), (0.115, ty1 + 0.034, 0.612), ch=0.004, mat=1)
    mb.box2((0.085, -0.466, 0.588), (0.115, ty1 + 0.034, 0.612), ch=0.004, mat=1)
    mb.to_object('CHASSIS_FUEL_TANK_STRAPS', CH, [M['BRUSHED_STEEL'], frame], parent=body)

    # ------------------------------------------------------------ exhaust (left side)
    ex = M['EXHAUST_STEEL']
    mb = K.MB()
    down = K.fillet([(1.50, 0.25, 0.74), (1.40, 0.25, 0.62), (1.22, 0.27, 0.50), (1.10, 0.27, 0.47),
                     (1.05, 0.27, 0.47)], 0.06, 6)
    mb.tube(down, 0.030, n=14)
    mb.lathe([(0.030, 0.0), (0.066, 0.05), (0.066, 0.33), (0.030, 0.38)], (1.05, 0.27, 0.47),
             (-1, 0, 0), n=20)                                                      # catalytic converter
    for xr in (0.99, 0.74):
        mb.torus((xr, 0.27, 0.47), (1, 0, 0), 0.066, 0.005, n=20, m=6)
    mb.cyl((0.90, 0.27, 0.535), (0.90, 0.27, 0.56), 0.009, n=8, mat=1)             # O2 sensor
    mb.tube([(0.67, 0.27, 0.47), (-0.22, 0.27, 0.47)], 0.030, n=14)
    for i in range(7):                                                              # flex section
        mb.torus((0.52 - i * 0.02, 0.27, 0.47), (1, 0, 0), 0.034, 0.006, n=16, m=6, mat=1)
    for xf_ in (0.60, 0.34):                                                        # flanges
        mb.cyl((xf_ - 0.006, 0.27, 0.47), (xf_ + 0.006, 0.27, 0.47), 0.05, n=6, mat=1)
    # muffler: oval body with rolled seams
    mprof = [(0.030, 0.0), (0.100, 0.04), (0.112, 0.06), (0.112, 0.58), (0.100, 0.60), (0.030, 0.64)]
    o = len(mb.v)
    mb.lathe(mprof, (-0.22, 0.27, 0.47), (-1, 0, 0), n=28, hint=(0, 1, 0))
    for i in range(o, len(mb.v)):                                                   # squash to an oval
        x, y, z = mb.v[i]
        mb.v[i] = (x, y, 0.47 + (z - 0.47) * 0.60)
    tail = K.fillet([(-0.86, 0.27, 0.47), (-1.00, 0.27, 0.48), (-1.26, 0.23, 0.63), (-1.95, 0.23, 0.63),
                     (-2.20, 0.26, 0.545), (-2.34, 0.29, 0.535), (-2.42, 0.42, 0.53),
                     (-2.42, 0.74, 0.522)], 0.075, 7)
    mb.tube(tail, 0.028, n=14)
    mb.ring((-2.42, 0.72, 0.522), (-2.42, 0.862, 0.520), 0.035, 0.027, n=20, mat=2)   # tip
    # hangers: steel rod + rubber isolator to the frame
    for (hx, pz, rz) in ((-0.20, 0.50, 0.60), (-0.93, 0.505, 0.64), (-2.28, 0.565, 0.64)):
        mb.cyl((hx, 0.27, pz - 0.008), (hx, 0.36, rz - 0.03), 0.006, n=8, mat=1)
        mb.box((hx, 0.385, rz - 0.03), (0.035, 0.05, 0.05), ch=0.01, mat=3)
        mb.box2((hx - 0.02, 0.405, rz - 0.05), (hx + 0.02, rail_yc(hx) - 0.034, rz - 0.01), mat=1)
    mb.to_object('CHASSIS_EXHAUST', CH, [ex, M['BRUSHED_STEEL'], M['CHROME'], M['RUBBER_BLACK']],
                 parent=body, smooth_angle=45)

    # heat shields (embossed aluminium, above cat and muffler)
    mb = K.MB()
    Pg = []
    for i, x in enumerate(K.linspace(1.03, 0.70, 14)):
        row = []
        for a in K.linspace(15, 165, 13):
            r = 0.098 + (0.004 if i % 2 else 0.0)
            row.append((x, 0.27 + r * math.cos(math.radians(a)), 0.47 + r * math.sin(math.radians(a))))
        Pg.append(row)
    mb.grid_solid(Pg, 0.002, (0, 0, 1))
    Pg = []
    for i, x in enumerate(K.linspace(-0.19, -0.89, 24)):
        row = []
        for a in K.linspace(8, 172, 15):
            e = 0.004 if i % 2 else 0.0
            row.append((x, 0.27 + (0.150 + e) * math.cos(math.radians(a)),
                        0.455 + (0.105 + e) * math.sin(math.radians(a))))
        Pg.append(row)
    mb.grid_solid(Pg, 0.002, (0, 0, 1))
    for (x, y) in ((0.98, 0.27), (0.75, 0.27), (-0.25, 0.27), (-0.83, 0.27)):
        zt = 0.572 if x > 0 else 0.563
        bolts.bolt((x, y, zt), (0, 0, -1), 0.008, 0.004)
        mb.cyl((x, y, zt), (x, y, 0.646), 0.004, n=6)                              # stand-off to the floor
    mb.to_object('CHASSIS_HEAT_SHIELDS', CH, [M['HEATSHIELD']], parent=body, smooth_angle=25)

    # ------------------------------------------------------------ tow hitch
    mb = K.MB()
    zc = 0.48
    for (dy, dz, sy, sz) in ((0, 0.031, 0.070, 0.008), (0, -0.031, 0.070, 0.008),
                             (0.031, 0, 0.008, 0.070), (-0.031, 0, 0.008, 0.070)):
        mb.box((-2.632, dy, zc + dz), (0.225, sy, sz))
    for (dy, dz, sy, sz) in ((0, 0.040, 0.092, 0.010), (0, -0.040, 0.092, 0.010),
                             (0.040, 0, 0.010, 0.092), (-0.040, 0, 0.010, 0.092)):
        mb.box((-2.735, dy, zc + dz), (0.02, sy, sz), ch=0.002)                    # collar
    mb.box2((-2.595, -0.424, 0.445), (-2.525, 0.424, 0.515), ch=0.008)
    for s in (1, -1):
        mb.prism([(-2.622, 0.445), (-2.50, 0.445), (-2.48, 0.70), (-2.622, 0.70)],
                 s * 0.423, s * 0.435, plane='XZ')
        for (bx, bz) in ((-2.61, 0.66), (-2.52, 0.66)):
            bolts.bolt((bx, s * 0.423, bz), (0, -s, 0), 0.011, 0.008)
        mb.torus((-2.60, s * 0.11, 0.437), (1, 0, 0), 0.018, 0.005, n=14, m=6, mat=1)   # chain loops
    mb.cyl((-2.66, -0.05, zc), (-2.66, 0.05, zc), 0.007, n=8, mat=1)               # hitch pin
    mb.box((-2.70, 0.16, 0.535), (0.04, 0.06, 0.045), ch=0.008, mat=2)             # trailer socket
    mb.box2((-2.715, 0.138, 0.498), (-2.58, 0.182, 0.518))                         # socket bracket
    mb.to_object('CHASSIS_TOW_HITCH', CH, [frame, M['BRUSHED_STEEL'], M['TRIM_MATTE_BLACK']],
                 parent=body, smooth_angle=40)

    # ------------------------------------------------------------ lines along the rails
    mb = K.MB()
    xl = K.linspace(1.80, -1.15, 40)
    for k, (s, mat) in enumerate(((1, 0), (-1, 1))):
        for off in (0.0, 0.014):
            path = [(x, s * (rail_yc(x) - P.RAIL_W / 2 - 0.010), rail_zt(x) - 0.03 - off) for x in xl]
            mb.tube(path, 0.004, n=6, mat=mat)
        for x in K.linspace(1.75, -1.0, 9):
            mb.box((x, s * (rail_yc(x) - P.RAIL_W / 2 - 0.008), rail_zt(x) - 0.037),
                   (0.02, 0.016, 0.034), ch=0.003, mat=2)
    mb.to_object('CHASSIS_BRAKE_FUEL_LINES', CH, [M['COPPER_LINE'], M['BRUSHED_STEEL'],
                                                 M['RUBBER_BLACK']], parent=body)

    bolts.to_object('CHASSIS_BOLTS', CH, [zinc], parent=body, smooth_angle=30)
