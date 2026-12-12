"""Engine lower half, transmission, transfer case, driveshafts with U-joints,
front differential + CV shafts, driven solid rear axle with differential."""
import math

from mathutils import Matrix, Vector

from . import meshkit as K
from . import params as P
from .materials import M

pi = math.pi

# drivetrain axis: crank -> transmission -> transfer case rear output
AX0 = Vector((1.27, 0.0, 0.61))
AXD = Vector((-1.13, 0.0, -0.08)).normalized()
TC_REAR_OUT = AX0 + AXD * 1.13                       # transfer case rear output face
REAR_JOINT_A = AX0 + AXD * 1.205                     # rear driveshaft front U-joint centre
PINION_JOINT = Vector((P.XR + 0.335, 0.0, P.ZW + 0.005))   # rear U-joint centre (on axle)
FRONT_OUT = Vector((0.585, -0.19, 0.455))            # transfer case front output joint
FDIFF = Vector((P.XF, -0.19, P.ZW))                  # front differential centre
FDIFF_PINION = Vector((1.335, -0.19, P.ZW))          # front diff pinion joint
CV_IN = {'FL': Vector((P.XF, 0.31, P.ZW)), 'FR': Vector((P.XF, -0.38, P.ZW))}
CV_OUT_Y = 0.645


def _delta_rest(ob):
    ob.delta_location = ob.location.copy()
    ob.location = (0, 0, 0)
    ob.delta_rotation_euler = ob.rotation_euler.copy()
    ob.rotation_euler = (0, 0, 0)


def _spin(R, ob, ratio):
    K.add_driver(ob, 'rotation_euler', 1, '(%s)*(%.4f)' % (R['spin_expr'], ratio), R['spin_vars']())


def yoke(mb, yj, direction, ear_axis, mat=0, hub_r=0.046, ear=0.041, stub=0.0, stub_r=0.03):
    """U-joint yoke in shaft-local coords (shaft along Y). The joint centre is
    at y=yj; the yoke body extends towards `direction` (+1/-1) along Y."""
    d = direction
    for sgn in (1, -1):
        if ear_axis == 'X':
            c = (sgn * ear, yj + d * 0.018, 0)
            size = (0.012, 0.064, 0.034)
        else:
            c = (0, yj + d * 0.018, sgn * ear)
            size = (0.034, 0.064, 0.012)
        mb.box(c, size, ch=0.004, mat=mat)
        # bearing cap
        if ear_axis == 'X':
            mb.cyl((sgn * (ear - 0.004), yj, 0), (sgn * (ear + 0.010), yj, 0), 0.015, n=12, mat=mat)
        else:
            mb.cyl((0, yj, sgn * (ear - 0.004)), (0, yj, sgn * (ear + 0.010)), 0.015, n=12, mat=mat)
    mb.cyl((0, yj + d * 0.045, 0), (0, yj + d * 0.060, 0), hub_r, n=20, mat=mat)
    if stub > 0:
        mb.cyl((0, yj + d * 0.060, 0), (0, yj + d * (0.060 + stub), 0), stub_r, n=16, mat=mat)


def cross(mb, yj, mat=0):
    mb.cyl((-0.040, yj, 0), (0.040, yj, 0), 0.011, n=10, mat=mat)
    mb.cyl((0, yj, -0.040), (0, yj, 0.040), 0.011, n=10, mat=mat)
    mb.box((0, yj, 0), (0.03, 0.03, 0.03), ch=0.006, mat=mat)


def build(R):
    DT = K.collection('DRIVETRAIN')
    RIG = K.collection('RIG')
    body, axle = R['body'], R['axle']
    alu, iron, steel, zinc = M['CAST_ALU'], M['CAST_IRON'], M['BRUSHED_STEEL'], M['BOLT_ZINC']
    black = M['AXLE_BLACK']

    # ------------------------------------------------------------ engine
    mb = K.MB()
    mb.box2((1.27, -0.24, 0.56), (1.93, 0.24, 0.90), ch=0.02, mat=0)                 # block
    for x in K.linspace(1.36, 1.84, 5):                                              # webs
        for s in (1, -1):
            mb.box2((x - 0.012, s * 0.238, 0.58), (x + 0.012, s * 0.252, 0.86), ch=0.004, mat=0)
    mb.box2((1.30, -0.26, 0.90), (1.90, 0.26, 1.00), ch=0.03, mat=0)                 # head
    mb.box2((1.34, -0.21, 1.00), (1.86, 0.21, 1.04), ch=0.015, mat=3)                # cover
    mb.box2((1.36, -0.205, 0.535), (1.935, 0.205, 0.565), ch=0.008, mat=1)           # shallow pan
    mb.box2((1.265, -0.10, 0.36), (1.52, 0.18, 0.545), ch=0.03, mat=1)               # rear sump
    for y in (-0.04, 0.04, 0.12):
        mb.box2((1.30, y - 0.012, 0.352), (1.49, y + 0.012, 0.366), ch=0.004, mat=1)
    mb.bolt((1.40, 0.181, 0.40), (0, 1, 0), 0.011, 0.008, mat=2)                      # drain plug
    for i in range(7):                                                               # pan rail bolts
        for s in (1, -1):
            mb.bolt((1.40 + i * 0.08, s * 0.200, 0.545), (0, 0, -1), 0.006, 0.005, mat=2)
    # front accessory drive
    mb.cyl((1.93, 0, 0.62), (1.985, 0, 0.62), 0.085, n=28, mat=1)
    mb.cyl((1.985, 0, 0.62), (1.995, 0, 0.62), 0.03, n=12, mat=2)
    for (y, z, r) in ((0.17, 0.80, 0.05), (-0.18, 0.78, 0.055), (-0.15, 0.62, 0.04)):
        mb.cyl((1.93, y, z), (1.975, y, z), r, n=20, mat=1)
    mb.box2((1.52, 0.24, 0.72), (1.84, 0.30, 0.80), ch=0.015, mat=4)                 # exhaust manifold
    mb.cyl((1.50, 0.25, 0.74), (1.54, 0.27, 0.76), 0.034, n=12, mat=4)
    for s in (1, -1):                                                                # engine mounts
        mb.box2((1.83, s * 0.235, 0.565), (1.89, s * 0.388, 0.60), ch=0.008, mat=1)
        mb.cyl((1.86, s * 0.33, 0.552), (1.86, s * 0.33, 0.612), 0.03, n=14, mat=5)
    mb.to_object('DRIVETRAIN_ENGINE', DT, [alu, black, zinc, M['INT_DARK'], iron, M['RUBBER_BLACK']],
                 parent=body)

    # ------------------------------------------------------------ transmission + transfer case
    mb = K.MB()
    prof = [(0.215, 0.0), (0.215, 0.035), (0.184, 0.040), (0.168, 0.185), (0.138, 0.205), (0.138, 0.50),
            (0.148, 0.515), (0.148, 0.555), (0.122, 0.575), (0.122, 0.74)]
    mb.lathe(prof, AX0, AXD, n=28, mat=0)
    up = Vector((0, 0, 1)) - AXD * AXD.z
    up.normalize()
    for i in range(10):                                                              # bell housing bolts
        a = 2 * pi * i / 10 + 0.3
        e = Vector((0, 1, 0)) * math.cos(a) + up * math.sin(a)
        mb.bolt(AX0 + AXD * 0.036 + e * 0.200, AXD, 0.007, 0.007, mat=2)
    for a_deg in (30, 90, 150, 210, 330):                                            # case ribs
        a = math.radians(a_deg)
        e = Vector((0, 1, 0)) * math.cos(a) + up * math.sin(a)
        p0 = AX0 + AXD * 0.22 + e * 0.138
        p1 = AX0 + AXD * 0.49 + e * 0.138
        mb.cyl(p0, p1, 0.008, n=6, mat=0)
    pc = AX0 + AXD * 0.36
    mb.box((pc.x, 0, pc.z - 0.142), (0.27, 0.22, 0.03), ch=0.008, mat=1)             # trans oil pan
    for i in range(5):
        for s in (1, -1):
            mb.bolt((pc.x - 0.11 + i * 0.055, s * 0.105, pc.z - 0.157), (0, 0, -1), 0.005, 0.004, mat=2)
    # transfer case: main case on the axis + chain case lobe to the front output
    tprof = [(0.122, 0.735), (0.152, 0.755), (0.152, 1.03), (0.105, 1.07), (0.062, 1.10), (0.050, 1.13)]
    mb.lathe(tprof, AX0, AXD, n=28, mat=0)
    lobe0 = Vector((0.52, FRONT_OUT.y, FRONT_OUT.z))
    mb.lathe([(0.050, -0.03), (0.088, 0.0), (0.088, 0.30), (0.06, 0.33)], lobe0, (-1, 0, 0), n=24, mat=0)
    mb.box2((0.22, -0.20, 0.44), (0.50, -0.02, 0.60), ch=0.03, mat=0)                # web between lobes
    mb.box((0.36, 0.11, 0.70), (0.12, 0.08, 0.06), ch=0.012, mat=1)                  # shift actuator
    for i in range(8):
        a = 2 * pi * i / 8
        e = Vector((0, 1, 0)) * math.cos(a) + up * math.sin(a)
        mb.bolt(AX0 + AXD * 0.755 + e * 0.140, -AXD, 0.006, 0.005, mat=2)
    mb.to_object('DRIVETRAIN_TRANSMISSION_TRANSFER_CASE', DT, [alu, black, zinc], parent=body)

    # ------------------------------------------------------------ front driveshaft (both ends sprung)
    d = FDIFF_PINION - FRONT_OUT
    Lf = d.length
    world = K.orient_y(FRONT_OUT, d)
    mb = K.MB()
    yoke(mb, 0.0, -1, 'X', mat=1, stub=0.0)            # transfer case flange yoke
    cross(mb, 0.0, mat=2)
    yoke(mb, 0.0, 1, 'Z', mat=1, stub=0.03)
    mb.cyl((0, 0.09, 0), (0, Lf - 0.09, 0), 0.030, n=20, mat=0)
    mb.cyl((0, 0.30, 0), (0, 0.31, 0), 0.033, n=20, mat=1)
    yoke(mb, Lf, -1, 'Z', mat=1, stub=0.03)
    cross(mb, Lf, mat=2)
    yoke(mb, Lf, 1, 'X', mat=1, stub=0.0)              # pinion flange yoke
    fs = mb.to_object('DRIVETRAIN_DRIVESHAFT_FRONT', DT, [black, steel, zinc], parent=body, world=world)
    _delta_rest(fs)
    _spin(R, fs, P.AXLE_RATIO)

    # ------------------------------------------------------------ front differential (frame mounted)
    mb = K.MB()
    mb.lathe([(0.0, -0.135), (0.06, -0.13), (0.105, -0.105), (0.13, -0.05), (0.13, 0.05),
              (0.105, 0.105), (0.06, 0.13), (0.0, 0.135)], FDIFF, (0, 1, 0), n=28, mat=0)
    mb.lathe([(0.08, 0.0), (0.062, 0.05), (0.052, 0.09), (0.052, 0.112)],
             (FDIFF.x - 0.09, FDIFF.y, FDIFF.z), (-1, 0, 0), n=20, mat=0)             # pinion snout
    for i in range(8):                                                               # cover bolts
        a = 2 * pi * i / 8
        mb.bolt((FDIFF.x + 0.118 * math.cos(a), FDIFF.y + 0.075, FDIFF.z + 0.118 * math.sin(a)),
                (0, 1, 0), 0.006, 0.005, mat=2)
    mb.cyl((P.XF, FDIFF.y + 0.12, P.ZW), (P.XF, CV_IN['FL'].y - 0.04, P.ZW), 0.036, n=18, mat=0)   # axle tube
    mb.cyl((P.XF, FDIFF.y - 0.12, P.ZW), (P.XF, CV_IN['FR'].y + 0.04, P.ZW), 0.036, n=18, mat=0)
    mb.box2((1.57, 0.14, 0.43), (1.63, 0.20, 0.537), ch=0.006, mat=1)                # tube support to pan
    # mounts to the suspension crossmembers
    mb.box2((1.455, -0.27, 0.300), (1.50, -0.11, 0.335), ch=0.006, mat=1)
    mb.box2((1.70, -0.27, 0.300), (1.745, -0.11, 0.335), ch=0.006, mat=1)
    mb.bolt((FDIFF.x, FDIFF.y, FDIFF.z - 0.128), (0, 0, -1), 0.010, 0.007, mat=2)     # drain
    mb.to_object('DRIVETRAIN_FRONT_DIFF', DT, [alu, black, zinc], parent=body)

    # ------------------------------------------------------------ CV half shafts (telescoping, spinning)
    for w in ('FL', 'FR'):
        s = 1 if w == 'FL' else -1
        a = CV_IN[w]
        b = Vector((P.XF, s * CV_OUT_Y, P.ZW))
        L = (b - a).length
        tgt = K.empty('RIG_CV_OUT_' + w, b, R['knuckle_' + w], RIG, 0.02)
        trk = K.empty('RIG_CV_SHAFT_' + w, K.orient_y(a, b - a), body, RIG, 0.03, 'SINGLE_ARROW')
        K.damped_track(trk, tgt)
        mb = K.MB()
        mb.lathe([(0.0, -0.045), (0.046, -0.04), (0.046, 0.03), (0.04, 0.035)], (0, 0, 0), (0, 1, 0),
                 n=20, mat=0)                                                        # tripod housing
        for i in range(5):                                                           # inner boot
            r = 0.043 - i * 0.005
            mb.torus((0, 0.04 + i * 0.016, 0), (0, 1, 0), r - 0.006, 0.008, n=18, m=6, mat=1)
        mb.cyl((0, 0.03, 0), (0, L - 0.035, 0), 0.014, n=12, mat=2)
        inner = mb.to_object('DRIVETRAIN_CV_SHAFT_' + w, DT, [steel, M['RUBBER_BLACK'], black],
                             parent=trk, world=K.WM[trk.name].copy())
        _spin(R, inner, s)
        mb = K.MB()
        mb.lathe([(0.03, 0.10), (0.046, 0.03), (0.048, -0.02), (0.04, -0.035)], (0, 0, 0), (0, 1, 0),
                 n=20, mat=0)                                                        # outer CV bell + stub
        for i in range(5):                                                           # outer boot
            r = 0.045 - i * 0.005
            mb.torus((0, -0.04 - i * 0.016, 0), (0, 1, 0), r - 0.006, 0.008, n=18, m=6, mat=1)
        outer = mb.to_object('DRIVETRAIN_CV_JOINT_' + w, DT, [steel, M['RUBBER_BLACK']], parent=trk,
                             world=K.WM[trk.name] @ Matrix.Translation((0, L, 0)))
        K.copy_location(outer, tgt)
        _spin(R, outer, s)

    # ------------------------------------------------------------ rear axle housing (unsprung)
    c = Vector((P.XR, 0, P.ZW))
    mb = K.MB()
    mb.cyl((P.XR, -0.705, P.ZW), (P.XR, 0.705, P.ZW), P.AXLE_TUBE_R, n=24, mat=0)
    hprof = [(0.0, -0.118), (0.085, -0.112), (0.145, -0.085), (P.DIFF_R, -0.05), (P.DIFF_R, 0.05),
             (0.15, 0.10), (0.10, 0.16), (0.072, 0.21), (0.062, 0.285), (0.0, 0.285)]
    mb.lathe(hprof, c, (1, 0, 0), n=32, mat=0)
    mb.lathe([(0.0, -0.132), (0.07, -0.128), (0.135, -0.105), (0.168, -0.075), (0.168, -0.055),
              (0.0, -0.055)], c, (1, 0, 0), n=32, mat=1)                              # rear cover
    for i in range(10):
        a = 2 * pi * i / 10
        mb.bolt((P.XR - 0.078, 0.158 * math.cos(a), P.ZW + 0.158 * math.sin(a)), (-1, 0, 0),
                0.007, 0.006, mat=2)
    mb.bolt((P.XR - 0.128, 0.03, P.ZW + 0.02), (-1, 0, 0), 0.012, 0.007, mat=2)        # fill plug
    for s in (1, -1):
        mb.cyl((P.XR, s * 0.695, P.ZW), (P.XR, s * 0.712, P.ZW), 0.078, n=24, mat=0)   # end flange
        for i in range(4):
            a = pi / 4 + i * pi / 2
            mb.bolt((P.XR + 0.062 * math.cos(a), s * 0.695, P.ZW + 0.062 * math.sin(a)), (0, -s, 0),
                    0.007, 0.006, mat=2)
        # tapered tube roots at the centre section
        mb.cyl((P.XR, s * 0.15, P.ZW), (P.XR, s * 0.25, P.ZW), 0.075, r1=P.AXLE_TUBE_R + 0.004,
               n=24, mat=0)
    mb.cyl((P.XR, 0.30, P.ZW + 0.043), (P.XR, 0.30, P.ZW + 0.065), 0.006, n=8, mat=2)  # breather
    mb.to_object('DRIVETRAIN_REAR_AXLE_HOUSING', DT, [black, iron, zinc], parent=axle, origin=c)

    # ------------------------------------------------------------ rear driveshaft (tracks the axle)
    pin_tgt = K.empty('RIG_PINION_JOINT', PINION_JOINT, axle, RIG, 0.03, 'SPHERE')
    R['pinion_joint'] = pin_tgt
    d = PINION_JOINT - REAR_JOINT_A
    Lr = d.length
    trk = K.empty('RIG_DRIVESHAFT_REAR', K.orient_y(REAR_JOINT_A, d), body, RIG, 0.05, 'SINGLE_ARROW')
    K.damped_track(trk, pin_tgt)
    R['driveshaft_rear'] = trk
    mb = K.MB()
    cross(mb, 0.0, mat=2)
    yoke(mb, 0.0, 1, 'Z', mat=1, stub=0.03)
    mb.cyl((0, 0.09, 0), (0, Lr - 0.33, 0), 0.040, n=24, mat=0)                      # tube
    mb.cyl((0, Lr - 0.33, 0), (0, Lr - 0.30, 0), 0.040, r1=0.022, n=24, mat=0)
    mb.cyl((0, Lr - 0.30, 0), (0, Lr - 0.13, 0), 0.020, n=16, mat=1)                 # splined stub
    mb.box((0.0405, 0.40, 0), (0.004, 0.05, 0.03), mat=2)                            # balance weight
    sh = mb.to_object('DRIVETRAIN_DRIVESHAFT_REAR', DT, [black, steel, zinc], parent=trk,
                      world=K.WM[trk.name].copy())
    _spin(R, sh, P.AXLE_RATIO)
    mb = K.MB()
    cross(mb, 0.0, mat=2)
    yoke(mb, 0.0, -1, 'Z', mat=1)
    mb.ring((0, -0.275, 0), (0, -0.060, 0), 0.031, 0.021, n=20, mat=1)                # slip sleeve
    for i in range(4):
        mb.torus((0, -0.262 + i * 0.012, 0), (0, 1, 0), 0.030, 0.006, n=18, m=6, mat=3)   # dust boot
    slip = mb.to_object('DRIVETRAIN_SLIP_YOKE_REAR', DT, [black, steel, zinc, M['RUBBER_BLACK']],
                        parent=trk, world=K.WM[trk.name] @ Matrix.Translation((0, Lr, 0)))
    K.copy_location(slip, pin_tgt)
    _spin(R, slip, P.AXLE_RATIO)
    # transfer case output yoke (sprung) and pinion yoke (on the axle): both spin
    mb = K.MB()
    yoke(mb, 0.0, -1, 'X', mat=0, stub=0.02, stub_r=0.034)
    oy = mb.to_object('DRIVETRAIN_OUTPUT_YOKE_REAR', DT, [steel], parent=body,
                      world=K.orient_y(REAR_JOINT_A, AXD))
    _delta_rest(oy)
    _spin(R, oy, P.AXLE_RATIO)
    mb = K.MB()
    yoke(mb, 0.0, 1, 'X', mat=0, stub=0.012, stub_r=0.05)
    py = mb.to_object('DRIVETRAIN_PINION_YOKE', DT, [steel], parent=axle,
                      world=K.orient_y(PINION_JOINT, (-1, 0, 0)))
    _delta_rest(py)
    _spin(R, py, P.AXLE_RATIO)
