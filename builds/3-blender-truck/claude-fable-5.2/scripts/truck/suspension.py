"""Front double-wishbone coil-over suspension + steering, and the rear
leaf-sprung solid axle with separate angled shock absorbers."""
import math

from mathutils import Matrix, Vector

from . import meshkit as K
from . import params as P
from .materials import M
from . import drivetrain as D

pi = math.pi
COIL_TOP = (1.67, 0.50, 0.83)
COIL_LOW = (1.69, 0.58, 0.29)
SWAY_AXIS = (2.06, 0.455)             # x, z of the sway bar torsion axis
SWAY_TIP = (1.90, 0.56, 0.455)
SWAY_LOW = (1.85, 0.58, 0.30)
RACK = (1.86, 0.41)                   # x, z of the steering rack
TIE_OUT = (P.XF + P.STEER_ARM, 0.69, 0.345)
SHOCK_LOW = {'RR': (P.XR + 0.065, -0.40, 0.300), 'RL': (P.XR - 0.065, 0.40, 0.300)}
FLEX = P.TRAVEL                       # shape key value 1.0 == +80 mm


def arc_block(mb, xc, zc, r0, r1, y0, y1, a0, a1, n=8, mat=0):
    """Solid ring sector around a wheel axis (axis along Y)."""
    verts = []
    for i in range(n + 1):
        a = math.radians(K.lerp(a0, a1, i / n))
        for r in (r0, r1):
            for y in (y0, y1):
                verts.append((xc + r * math.cos(a), y, zc + r * math.sin(a)))
    faces = []
    for i in range(n):
        b, c = i * 4, (i + 1) * 4
        faces += [(b, c, c + 1, b + 1), (b + 2, b + 3, c + 3, c + 2),
                  (b, b + 2, c + 2, c), (b + 1, c + 1, c + 3, b + 3)]
    faces += [(0, 1, 3, 2), (n * 4, n * 4 + 2, n * 4 + 3, n * 4 + 1)]
    mb.add(verts, faces, mat)


def flex_hose(name, pts, radius, coll, mat, parent, hook_obj, n_sec=8):
    """Flexible hose: tube mesh whose far end follows `hook_obj` (Hook
    modifier with a smooth weight ramp) while the near end stays on `parent`."""
    path = K.resample(K.fillet(pts, 0.05, 6), 28)
    mb = K.MB()
    mb.tube(path, radius, n=n_sec)
    ob = mb.to_object(name, coll, [mat], parent=parent, smooth_angle=60)
    vg = ob.vertex_groups.new(name='HOOK')
    n = len(path)
    for i in range(n):
        w = K.smooth(i / (n - 1))
        if w > 0:
            vg.add([i * n_sec + j for j in range(n_sec)], w, 'REPLACE')
    md = ob.modifiers.new('FlexHook', 'HOOK')
    md.object = hook_obj
    md.vertex_group = 'HOOK'
    md.falloff_type = 'NONE'
    md.strength = 1.0
    md.matrix_inverse = K.WM[hook_obj.name].inverted() @ K.WM[ob.name]
    return ob


def telescopic(name_a, name_b, mb_a, mb_b, a_pos, b_target, parent_a, coll, mats, up=(0, 0, 1)):
    """Two-part telescoping link. Part A sits at a_pos (child of parent_a) and
    aims its +Y at b_target; part B is a child of A pinned onto b_target."""
    b_pos = K.rest_pos(b_target)
    d = b_pos - Vector(a_pos)
    wa = K.orient_y(a_pos, d, up)
    A = mb_a.to_object(name_a, coll, mats, parent=parent_a, world=wa)
    K.damped_track(A, b_target)
    B = mb_b.to_object(name_b, coll, mats, parent=A, world=wa @ Matrix.Translation((0, d.length, 0)))
    K.copy_location(B, b_target)
    return A, B, d.length


# ============================================================================ FRONT
def build_front(R):
    FS = K.collection('FRONT_SUSPENSION')
    RIG = K.collection('RIG')
    body = R['body']
    frame, iron, zinc, rubber = M['FRAME_BLACK'], M['CAST_IRON'], M['BOLT_ZINC'], M['RUBBER_BLACK']
    steel, chrome = M['BRUSHED_STEEL'], M['CHROME']

    # ---- steering rack housing (sprung) ----
    mb = K.MB()
    mb.cyl((RACK[0], -0.29, RACK[1]), (RACK[0], 0.29, RACK[1]), 0.032, n=20, mat=0)
    mb.cyl((RACK[0], 0.16, RACK[1]), (RACK[0], 0.27, RACK[1]), 0.042, n=20, mat=0)       # valve body
    ptop = Vector((1.80, 0.30, 0.52))
    mb.cyl((RACK[0], 0.24, RACK[1]), ptop, 0.026, n=14, mat=0)                           # pinion tower
    fw = Vector((1.10, 0.325, 0.82))
    mb.cyl(ptop, fw, 0.009, n=10, mat=1)                                                 # intermediate shaft
    mb.sphere(ptop, 0.022, mat=1)
    mb.sphere(fw, 0.024, mat=2)
    for y in (-0.20, 0.08):                                                              # clamps to crossmember
        mb.box((RACK[0] - 0.02, y, RACK[1] - 0.03), (0.09, 0.05, 0.075), ch=0.008, mat=3)
        mb.bolt((RACK[0], y, RACK[1] + 0.008), (0, 0, 1), 0.008, 0.03, mat=1)
    mb.to_object('FRONT_STEERING_RACK', FS, [M['CAST_ALU'], steel, rubber, frame], parent=body)

    mb = K.MB()
    mb.cyl((RACK[0], -0.37, RACK[1]), (RACK[0], 0.37, RACK[1]), 0.012, n=12, mat=0)
    for s in (1, -1):
        for i in range(6):                                                               # bellows
            mb.torus((RACK[0], s * (0.285 + i * 0.014), RACK[1]), (0, 1, 0), 0.024 - i * 0.0015,
                     0.008, n=16, m=6, mat=1)
    rack_bar = mb.to_object('FRONT_STEERING_RACK_BAR', FS, [chrome, rubber], parent=body,
                            origin=(RACK[0], 0, RACK[1]))
    K.add_driver(rack_bar, 'location', 1, '%.3f*sin(s)' % P.STEER_ARM,
                 {'s': ('xf', R['steer'], 'ROT_Z', 'LOCAL_SPACE')})

    # ---- sway bar (rotates with mean front deflection) ----
    mb = K.MB()
    path = K.fillet([(SWAY_TIP[0], SWAY_TIP[1], SWAY_TIP[2]), (SWAY_AXIS[0], SWAY_TIP[1], SWAY_AXIS[1]),
                     (SWAY_AXIS[0], -SWAY_TIP[1], SWAY_AXIS[1]), (SWAY_TIP[0], -SWAY_TIP[1], SWAY_TIP[2])],
                    0.05, 6)
    mb.tube(path, 0.013, n=12)
    for s in (1, -1):
        mb.cyl((SWAY_TIP[0], s * (SWAY_TIP[1] - 0.012), SWAY_TIP[2]),
               (SWAY_TIP[0], s * (SWAY_TIP[1] + 0.012), SWAY_TIP[2]), 0.02, n=12)
    sway = mb.to_object('FRONT_SWAY_BAR', FS, [M['SPRING_STEEL']], parent=body,
                        origin=(SWAY_AXIS[0], 0, SWAY_AXIS[1]))
    lever = (SWAY_LOW[1] - P.LCA_PIVOT[1]) / (P.LBJ[1] - P.LCA_PIVOT[1])
    K.add_driver(sway, 'rotation_euler', 1, '%.4f*(dl + dr)/2' % (lever / (SWAY_AXIS[0] - SWAY_TIP[0])), {
        'dl': ('prop', R['deflect_FL'], 'location[2]'),
        'dr': ('prop', R['deflect_FR'], 'location[2]')})

    for w, s, tag in (('FL', 1, 'L'), ('FR', -1, 'R')):
        kn = R['knuckle_' + w]
        piv = Vector((P.LCA_PIVOT[0], s * P.LCA_PIVOT[1], P.LCA_PIVOT[2]))
        bj = Vector((P.LBJ[0], s * P.LBJ[1], P.LBJ[2]))
        ub = Vector((P.UBJ[0], s * P.UBJ[1], P.UBJ[2]))

        # ---------------- lower control arm ----------------
        Wl = K.orient_y(piv, bj - piv)
        Wi = Wl.inverted()
        L = (bj - piv).length
        cl = Wi @ Vector((COIL_LOW[0], s * COIL_LOW[1], COIL_LOW[2]))
        sl = Wi @ Vector((SWAY_LOW[0], s * SWAY_LOW[1], SWAY_LOW[2]))
        mb = K.MB()
        for dxw in (-0.18, 0.18):
            lx = dxw * s
            mb.cyl((lx - 0.034, 0, 0), (lx + 0.034, 0, 0), 0.027, n=16, mat=0)
            mb.cyl((lx - 0.039, 0, 0), (lx + 0.039, 0, 0), 0.016, n=12, mat=1)
            p0, p1 = Vector((lx, 0.015, 0)), Vector((lx * 0.14, L - 0.04, 0))
            dd = p1 - p0
            mb.box((p0 + p1) / 2, (0.046, dd.length, 0.032), ch=0.008,
                   rot=K.orient_y((0, 0, 0), dd).to_3x3(), mat=0)
        mb.prism([(-0.105, 0.15), (0.105, 0.15), (0.035, L - 0.04), (-0.035, L - 0.04)], -0.006, 0.006,
                 plane='XY', mat=0)
        mb.cyl((0, L, -0.024), (0, L, 0.022), 0.038, n=18, mat=0)                        # ball joint boss
        mb.sphere((0, L, 0.030), 0.022, mat=2)
        for e in (-0.024, 0.024):                                                        # coil-over clevis
            mb.box((cl.x + e, cl.y, cl.z + 0.004), (0.006, 0.055, 0.058), ch=0.003, mat=0)
        mb.cyl((cl.x - 0.03, cl.y, cl.z), (cl.x + 0.03, cl.y, cl.z), 0.007, n=8, mat=1)
        mb.box((sl.x * 0.70, sl.y, 0.0), (abs(sl.x) * 0.62, 0.034, 0.012), ch=0.004, mat=0)   # sway link tab
        lca = mb.to_object('FRONT_LCA_' + tag, FS, [frame, zinc, rubber], parent=body, world=Wl)
        K.locked_track(lca, kn, 'TRACK_Y', 'LOCK_X')
        coil_low = K.empty('RIG_COIL_LOW_' + w, (COIL_LOW[0], s * COIL_LOW[1], COIL_LOW[2]), lca, RIG, 0.02)
        sway_low = K.empty('RIG_SWAYLINK_LOW_' + w, (SWAY_LOW[0], s * SWAY_LOW[1], SWAY_LOW[2]), lca, RIG, 0.02)

        # ---------------- upper control arm ----------------
        up_piv = Vector((P.UBJ[0], s * P.UCA_PIVOT[1], P.UCA_PIVOT[2]))
        Wu = K.orient_y(up_piv, ub - up_piv)
        Lu = (ub - up_piv).length
        mb = K.MB()
        lx_r = (P.UCA_PIVOT[0] - 0.22 - P.UBJ[0]) * s
        lx_f = (P.UCA_PIVOT[0] + 0.22 - P.UBJ[0]) * s
        for lx in (lx_r, lx_f):
            mb.cyl((lx - 0.028, 0, 0), (lx + 0.028, 0, 0), 0.024, n=14, mat=0)
            mb.cyl((lx - 0.032, 0, 0), (lx + 0.032, 0, 0), 0.014, n=10, mat=1)
        legs = [[(lx_r, 0.012, 0), (-0.02 * s, Lu - 0.02, 0)],
                [(lx_f, 0.012, 0), (lx_f * 0.94, 0.150, 0), (0.03 * s, Lu - 0.006, 0)]]
        for leg in legs:
            mb.sweep(K.rrect_sec(0.026, 0.034, 0.007, 2), K.fillet(leg, 0.04, 5), up=(0, 0, 1),
                     lock_up=True, mat=0)
        mb.cyl((0, Lu, -0.018), (0, Lu, 0.020), 0.036, n=16, mat=0)
        mb.sphere((0, Lu, -0.026), 0.020, mat=2)
        uca = mb.to_object('FRONT_UCA_' + tag, FS, [frame, zinc, rubber], parent=body, world=Wu)
        ubj_t = K.empty('RIG_UBJ_' + w, ub, kn, RIG, 0.02)
        K.locked_track(uca, ubj_t, 'TRACK_Y', 'LOCK_X')

        # ---------------- steering knuckle ----------------
        mb = K.MB()
        mb.cyl((P.XF, s * 0.652, P.ZW), (P.XF, s * 0.724, P.ZW), 0.072, n=24)
        mb.box((P.XF, s * 0.690, 0.337), (0.062, 0.050, 0.085), ch=0.012)
        mb.cyl((P.XF, s * P.LBJ[1], 0.292), (P.XF, s * P.LBJ[1], 0.345), 0.012, n=8)     # LBJ stud
        path = [(P.XF, s * 0.700, 0.44), (P.XF, s * 0.694, 0.535), (P.XF, s * 0.650, 0.598),
                (P.XF, s * 0.628, 0.642)]
        mb.sweep(K.rrect_sec(0.052, 0.034, 0.008, 2), K.fillet(path, 0.04, 5), up=(1, 0, 0), lock_up=True)
        mb.cyl((ub.x, ub.y, 0.628), (ub.x, ub.y, 0.660), 0.027, n=14)
        mb.box((P.XF + 0.075, s * 0.697, 0.352), (0.15, 0.034, 0.03), ch=0.008)          # steering arm
        mb.cyl((TIE_OUT[0], s * TIE_OUT[1], 0.328), (TIE_OUT[0], s * TIE_OUT[1], 0.362), 0.021, n=12)
        arc_block(mb, P.XF, P.ZW, 0.070, 0.108, s * 0.700, s * 0.724, 150, 210, 6)       # caliper bracket
        mb.to_object('FRONT_KNUCKLE_' + tag, FS, [iron], parent=kn, origin=bj)

        mb = K.MB()
        arc_block(mb, P.XF, P.ZW, 0.104, 0.184, s * 0.700, s * 0.7345, 152, 208, 8)
        arc_block(mb, P.XF, P.ZW, 0.104, 0.184, s * 0.7655, s * 0.788, 152, 208, 8)
        arc_block(mb, P.XF, P.ZW, 0.170, 0.184, s * 0.700, s * 0.788, 152, 208, 8)
        for a in (162, 198):                                                             # slider pins
            c = Vector((P.XF + 0.150 * math.cos(math.radians(a)), s * 0.69, P.ZW + 0.150 * math.sin(math.radians(a))))
            mb.cyl(c, c + Vector((0, s * 0.02, 0)), 0.009, n=8, mat=1)
        mb.to_object('FRONT_CALIPER_' + tag, FS, [M['CALIPER'], zinc], parent=kn, origin=bj,
                     smooth_angle=30)
        mb = K.MB()
        arc_block(mb, P.XF, P.ZW, 0.074, 0.172, s * 0.7270, s * 0.7305, 215, 505, 40)
        mb.to_object('FRONT_DUST_SHIELD_' + tag, FS, [M['CHASSIS_GREY']], parent=kn, origin=bj,
                     smooth_angle=30)

        # ---------------- coil-over (telescoping damper + compressing spring) ----------
        top = Vector((COIL_TOP[0], s * COIL_TOP[1], COIL_TOP[2]))
        ma, mbb = K.MB(), K.MB()
        ma.cyl((0, -0.018, 0), (0, 0.020, 0), 0.046, n=20, mat=3)                        # top mount
        ma.cyl((0, 0.020, 0), (0, 0.032, 0), 0.070, n=24, mat=0)                         # upper seat
        ma.cyl((0, 0.032, 0), (0, 0.085, 0), 0.022, n=12, mat=3)                         # bump stop
        ma.cyl((0, 0.0, 0), (0, 0.31, 0), 0.009, n=12, mat=2)                            # piston rod
        mbb.cyl((0, 0, -0.026), (0, 0, 0.026), 0.022, n=14, mat=0)                       # lower eye
        mbb.cyl((0, -0.015, 0), (0, -0.36, 0), 0.027, n=20, mat=1)                       # damper body
        mbb.cyl((0, -0.36, 0), (0, -0.372, 0), 0.030, n=20, mat=0)
        mbb.cyl((0, -0.221, 0), (0, -0.233, 0), 0.070, n=24, mat=0)                      # lower perch
        mbb.cyl((0, -0.16, 0), (0, -0.221, 0), 0.034, n=20, mat=0)                       # threaded collar
        A, B, D0 = telescopic('FRONT_COILOVER_TOP_' + tag, 'FRONT_COILOVER_BODY_' + tag, ma, mbb, top,
                              coil_low, body, FS,
                              [M['COIL_GRAPHITE'], M['SHOCK_GOLD'], chrome, rubber], up=(1, 0, 0))
        perch = K.empty('RIG_COIL_PERCH_' + w, K.WM[B.name] @ Matrix.Translation((0, -0.233, 0)), B, RIG, 0.02)
        rest = D0 - 0.233 - 0.032
        ms = K.MB()
        ms.helix((0, 0, 0), (0, rest, 0), 0.052, 0.0078, 6.5, n_per_turn=22, n_sec=8)
        spring = ms.to_object('FRONT_COIL_SPRING_' + tag, FS, [M['COIL_GRAPHITE']], parent=A,
                              world=K.WM[A.name] @ Matrix.Translation((0, 0.032, 0)), smooth_angle=60)
        K.stretch_to(spring, perch, rest)

        # ---------------- sway bar end link ----------------
        tip = Vector((SWAY_TIP[0], s * SWAY_TIP[1], SWAY_TIP[2]))
        ma, mbb = K.MB(), K.MB()
        ma.sphere((0, 0, 0), 0.016, mat=1)
        ma.cyl((0, 0, 0), (0, 0.115, 0), 0.006, n=8, mat=0)
        mbb.sphere((0, 0, 0), 0.016, mat=1)
        mbb.cyl((0, 0, 0), (0, -0.105, 0), 0.0095, n=10, mat=0)
        telescopic('FRONT_SWAY_LINK_' + tag, 'FRONT_SWAY_LINK_END_' + tag, ma, mbb, tip, sway_low,
                   sway, FS, [steel, rubber], up=(1, 0, 0))

        # ---------------- tie rod ----------------
        tie_t = K.empty('RIG_TIEROD_OUT_' + w, (TIE_OUT[0], s * TIE_OUT[1], TIE_OUT[2]), kn, RIG, 0.02)
        inner = Vector((RACK[0], s * 0.37, RACK[1]))
        ma, mbb = K.MB(), K.MB()
        ma.sphere((0, 0, 0), 0.017, mat=0)
        ma.cyl((0, 0, 0), (0, 0.27, 0), 0.008, n=10, mat=0)
        mbb.sphere((0, 0, 0), 0.019, mat=1)
        mbb.cyl((0, -0.01, 0), (0, -0.15, 0), 0.0115, n=10, mat=0)
        mbb.cyl((0, -0.15, 0), (0, -0.165, 0), 0.015, n=6, mat=0)
        mbb.cyl((0, 0, 0.0), (0, 0, -0.03), 0.008, n=8, mat=0)
        telescopic('FRONT_TIE_ROD_' + tag, 'FRONT_TIE_ROD_END_' + tag, ma, mbb, inner, tie_t,
                   rack_bar, FS, [steel, rubber])

        # ---------------- flexible brake hose ----------------
        pts = [(1.50, s * 0.458, 0.565), (1.50, s * 0.52, 0.60), (1.485, s * 0.60, 0.565),
               (1.47, s * 0.655, 0.50), (1.468, s * 0.698, 0.445)]
        flex_hose('FRONT_BRAKE_HOSE_' + tag, pts, 0.006, FS, rubber, body, kn)
        mb = K.MB()
        mb.box((1.50, s * 0.462, 0.565), (0.03, 0.014, 0.03), ch=0.003)
        mb.to_object('FRONT_BRAKE_HOSE_BRACKET_' + tag, FS, [zinc], parent=body)


# ============================================================================ REAR
def _leaf_pack(s):
    """Multi-leaf pack mesh + per-vertex flex displacement for the shape key."""
    mb = K.MB()
    y0 = s * P.LEAF_Y
    t, wd = P.LEAF_T, P.LEAF_W
    C = P.LEAF_CAMBER - 0.021
    halfs = [P.LEAF_HALF, 0.53, 0.40, 0.27]
    for i, a in enumerate(halfs):
        n = 32 if i == 0 else 22
        zc = P.LEAF_ZC - i * t
        verts = []
        for k in range(n + 1):
            x = P.XR - a + 2 * a * k / n
            u = (x - P.XR) / P.LEAF_HALF
            z = zc + C * u * u
            tt = t
            if i > 0:                                         # tapered tips
                e = min(k, n - k) / 3.0
                tt = t * (0.45 + 0.55 * min(1.0, e))
            for (dy, dz) in ((-wd / 2, -t / 2), (wd / 2, -t / 2), (wd / 2, -t / 2 + tt), (-wd / 2, -t / 2 + tt)):
                verts.append((x, y0 + dy, z + dz))
        faces = []
        for k in range(n):
            b, c = k * 4, (k + 1) * 4
            for j in range(4):
                j2 = (j + 1) % 4
                faces.append((b + j, b + j2, c + j2, c + j))
        faces.append((0, 3, 2, 1))
        faces.append((n * 4, n * 4 + 1, n * 4 + 2, n * 4 + 3))
        mb.add(verts, faces, 0)
    ze = P.LEAF_ZC + P.LEAF_CAMBER
    for sx in (1, -1):                                        # spring eyes with bushings
        xe = P.XR + sx * P.LEAF_HALF
        mb.ring((xe, y0 - wd / 2, ze), (xe, y0 + wd / 2, ze), 0.027, 0.016, n=20, mat=0)
        mb.ring((xe, y0 - wd / 2 - 0.003, ze), (xe, y0 + wd / 2 + 0.003, ze), 0.016, 0.0085, n=14, mat=1)
    for sx in (1, -1):                                        # rebound clips
        x = P.XR + sx * 0.33
        zc = P.LEAF_ZC + C * 0.25
        mb.box((x, y0, zc - 0.011), (0.026, wd + 0.012, 0.040), ch=0.003, mat=2)
    return mb


def _flex_offset(x):
    """Displacement of a leaf vertex at rest x for +80 mm axle travel."""
    u = max(-1.0, min(1.0, (x - P.XR) / P.LEAF_HALF))
    dz = FLEX * (1 - u * u)
    dx = 0.0
    if u < 0:
        dx = -P.LEAF_EYE_SHIFT * u * u
        dz += 0.0039 * u * u
    return dx, dz


def build_rear(R):
    RS = K.collection('REAR_SUSPENSION')
    RIG = K.collection('RIG')
    body, axle = R['body'], R['axle']
    frame, iron, zinc, rubber = M['FRAME_BLACK'], M['CAST_IRON'], M['BOLT_ZINC'], M['RUBBER_BLACK']
    steel, chrome, black = M['BRUSHED_STEEL'], M['CHROME'], M['AXLE_BLACK']
    c_axle = (P.XR, 0, P.ZW)
    ze = P.LEAF_ZC + P.LEAF_CAMBER

    hw = K.MB()                                               # hardware bolted to the axle
    for w, s, tag in (('RL', 1, 'L'), ('RR', -1, 'R')):
        y0 = s * P.LEAF_Y
        # ---------------- leaf pack with driven flex shape key ----------------
        mb = _leaf_pack(s)
        leaf = mb.to_object('REAR_LEAF_SPRING_' + tag, RS, [M['SPRING_STEEL'], rubber, black],
                            parent=body, smooth_angle=40)
        leaf.shape_key_add(name='Basis')
        kb = leaf.shape_key_add(name='FLEX')
        kb.slider_min, kb.slider_max = -2.0, 2.0
        for v in leaf.data.vertices:
            dx, dz = _flex_offset(v.co.x)
            kb.data[v.index].co = (v.co.x + dx, v.co.y, v.co.z + dz)
        perch = K.empty('RIG_PERCH_' + w, (P.XR, y0, P.ZW + 0.06), axle, RIG, 0.02)
        perch_ref = K.empty('RIG_PERCHREF_' + w, (P.XR, y0, P.ZW + 0.06), body, RIG, 0.02)
        flex_vars = lambda: {'zp': ('xf', perch, 'LOC_Z', 'WORLD_SPACE'),
                             'zr': ('xf', perch_ref, 'LOC_Z', 'WORLD_SPACE')}
        flex_expr = '(zp - zr)/%.4f' % FLEX
        K.add_driver(kb, 'value', None, flex_expr, flex_vars())
        R['leaf_' + w] = leaf

        # ---------------- rear eye + swinging shackle ----------------
        eye = K.empty('RIG_LEAF_EYE_' + w, (P.XR - P.LEAF_HALF, y0, ze), body, RIG, 0.02)
        eye.delta_location = eye.location.copy()
        eye.location = (0, 0, 0)
        K.add_driver(eye, 'location', 0, '-%.4f*%s' % (P.LEAF_EYE_SHIFT, flex_expr), flex_vars())
        K.add_driver(eye, 'location', 2, '0.0039*%s' % flex_expr, flex_vars())
        pivot = Vector((P.XR - P.LEAF_HALF + 0.01, y0, ze + 0.105))
        d = K.rest_pos(eye) - pivot
        Ls = d.length
        mb = K.MB()
        for e in (-0.050, 0.050):
            mb.box((0, Ls / 2, e), (0.038, Ls + 0.05, 0.006), ch=0.003, mat=0)
            for yy in (0.0, Ls):
                mb.bolt((0, yy, e + math.copysign(0.003, e)), (0, 0, math.copysign(1, e)), 0.011, 0.007, mat=1)
        mb.cyl((0, Ls, -0.05), (0, Ls, 0.05), 0.008, n=8, mat=1)
        sh = mb.to_object('REAR_SHACKLE_' + tag, RS, [frame, zinc], parent=body,
                          world=K.orient_y(pivot, d, up=(0, 1, 0)))
        K.locked_track(sh, eye, 'TRACK_Y', 'LOCK_Z')

        # ---------------- axle hardware: perch, U-bolts, plate, shock bracket ----------------
        hw.box((P.XR, y0, P.ZW + 0.0475), (0.12, 0.076, 0.025), ch=0.006, mat=0)          # perch
        hw.box((P.XR, y0, P.LEAF_ZC + 0.011), (0.135, 0.118, 0.012), ch=0.003, mat=0)     # top plate
        for e in (-0.045, 0.045):
            yy = y0 + e
            arcp = K.arc(P.XR, P.ZW, 0.0525, 180, 360, 11)
            path = [(P.XR - 0.0525, yy, P.LEAF_ZC + 0.034)] + [(a, yy, b) for (a, b) in arcp] + \
                   [(P.XR + 0.0525, yy, P.LEAF_ZC + 0.034)]
            hw.tube(path, 0.0065, n=8, mat=1, up=(0, 1, 0))
            for sx in (-1, 1):
                hw.cyl((P.XR + sx * 0.0525, yy, P.LEAF_ZC + 0.017), (P.XR + sx * 0.0525, yy, P.LEAF_ZC + 0.030),
                       0.0115, n=6, mat=1)
        hw.bolt((P.XR, y0, P.LEAF_ZC + 0.017), (0, 0, 1), 0.009, 0.006, mat=1)            # centre bolt
        hw.box((P.XR, s * 0.47, P.ZW + 0.040), (0.07, 0.06, 0.026), ch=0.002, mat=0)      # bump stop pad (saddle)
        lo = Vector(SHOCK_LOW[w])
        sx = 1 if w == 'RR' else -1                                                      # bracket side of tube
        for e in (-0.027, 0.027):
            hw.prism([(P.XR + sx * 0.02, P.ZW - 0.04), (P.XR + sx * 0.02, P.ZW + 0.03),
                      (lo.x + sx * 0.03, lo.z + 0.03), (lo.x + sx * 0.03, lo.z - 0.03)],
                     lo.y + e - 0.003, lo.y + e + 0.003, plane='XZ', mat=0)
        hw.cyl((lo.x, lo.y - 0.036, lo.z), (lo.x, lo.y + 0.036, lo.z), 0.007, n=8, mat=1)
        hw.bolt((lo.x, lo.y + s * 0.030, lo.z), (0, s, 0), 0.011, 0.008, mat=1)

        # ---------------- shock absorber (separate, angled, telescoping) ----------------
        low_t = K.empty('RIG_SHOCK_LOW_' + w, lo, axle, RIG, 0.03, 'SPHERE')
        top = Vector(R['shock_top'][w])
        top_e = K.empty('RIG_SHOCK_TOP_' + w, top, body, RIG, 0.03, 'SPHERE')
        ma, mbb = K.MB(), K.MB()
        ma.cyl((0, 0, -0.022), (0, 0, 0.022), 0.020, n=14, mat=3)                        # upper eye bushing
        ma.cyl((0, 0.012, 0), (0, 0.030, 0), 0.016, n=12, mat=0)
        ma.cyl((0, 0.030, 0), (0, 0.062, 0), 0.031, n=20, mat=0)                         # dust cap
        ma.cyl((0, 0.030, 0), (0, 0.27, 0), 0.0095, n=14, mat=2)                         # chrome piston rod
        mbb.cyl((0, 0, -0.022), (0, 0, 0.022), 0.020, n=14, mat=3)                       # lower eye bushing
        mbb.cyl((0, -0.016, 0), (0, -0.285, 0), 0.027, n=22, mat=1)                      # damper body
        mbb.cyl((0, -0.285, 0), (0, -0.300, 0), 0.0295, n=22, mat=0)                     # seal cap
        mbb.cyl((0, -0.300, 0), (0, -0.306, 0), 0.016, n=14, mat=3)                      # wiper seal
        A, B, D0 = telescopic('REAR_SHOCK_ROD_' + tag, 'REAR_SHOCK_BODY_' + tag, ma, mbb, top, low_t,
                              body, RS, [black, M['SHOCK_GOLD'], chrome, rubber], up=(0, 1, 0))
        R['shock_' + w] = (top_e, low_t, D0)

        # ---------------- brakes on the axle ends ----------------
        mb = K.MB()
        arc_block(mb, P.XR, P.ZW, 0.104, 0.184, s * 0.700, s * 0.7345, -4, 52, 8)
        arc_block(mb, P.XR, P.ZW, 0.104, 0.184, s * 0.7655, s * 0.788, -4, 52, 8)
        arc_block(mb, P.XR, P.ZW, 0.170, 0.184, s * 0.700, s * 0.788, -4, 52, 8)
        arc_block(mb, P.XR, P.ZW, 0.070, 0.108, s * 0.700, s * 0.722, -6, 54, 6, mat=1)
        for a in (6, 42):
            c = Vector((P.XR + 0.150 * math.cos(math.radians(a)), s * 0.69, P.ZW + 0.150 * math.sin(math.radians(a))))
            mb.cyl(c, c + Vector((0, s * 0.02, 0)), 0.009, n=8, mat=2)
        mb.to_object('REAR_CALIPER_' + tag, RS, [M['CALIPER'], iron, zinc], parent=axle, origin=c_axle,
                     smooth_angle=30)
        mb = K.MB()
        arc_block(mb, P.XR, P.ZW, 0.076, 0.172, s * 0.7270, s * 0.7305, 95, 265, 28)
        arc_block(mb, P.XR, P.ZW, 0.050, 0.094, s * 0.7100, s * 0.7275, 0, 360, 32)       # backing plate on the axle flange
        mb.to_object('REAR_DUST_SHIELD_' + tag, RS, [M['CHASSIS_GREY']], parent=axle, origin=c_axle,
                     smooth_angle=30)

    # hard brake lines on the axle + junction block
    tee = Vector((P.XR + 0.048, -0.25, P.ZW + 0.03))
    hw.box(tee, (0.03, 0.03, 0.022), ch=0.004, mat=1)
    for s in (1, -1):
        cal = (P.XR + 0.135, s * 0.697, P.ZW + 0.075)
        path = K.fillet([tuple(tee), (P.XR + 0.05, s * 0.20 if s > 0 else -0.30, P.ZW + 0.032),
                         (P.XR + 0.05, s * 0.64, P.ZW + 0.032), (P.XR + 0.10, s * 0.685, P.ZW + 0.06), cal],
                        0.03, 4)
        hw.tube(path, 0.0032, n=6, mat=2)
        for yy in (0.33, 0.62):
            hw.box((P.XR + 0.05, s * yy, P.ZW + 0.03), (0.016, 0.012, 0.014), mat=1)
    hw.to_object('REAR_AXLE_HARDWARE', RS, [black, zinc, M['COPPER_LINE']], parent=axle, origin=c_axle,
                 smooth_angle=40)

    # flexible hose frame -> axle junction block
    pts = [(-1.25, -0.20, 0.688), (-1.30, -0.21, 0.60), (-1.40, -0.235, 0.53), (-1.50, -0.25, 0.50),
           (tee.x, tee.y, tee.z + 0.012)]
    flex_hose('REAR_BRAKE_HOSE', pts, 0.006, RS, rubber, body, axle)
