"""All-terrain tyres, alloy rims, brake rotors (the spinning assemblies)."""
import math

from mathutils import Matrix, Vector

from . import meshkit as K
from . import params as P
from .materials import M
from .rig import WHEELS, WHEEL_POS

pi = math.pi
GROOVE = 0.011


def crown_r(y):
    """Tread surface radius across the tyre (crowned, rounded shoulders)."""
    ay = abs(y)
    r = P.R_TIRE - 0.0067 * (min(ay, 0.105) / 0.11) ** 2
    if ay > 0.105:
        r -= (ay - 0.105) * 1.2
    return r


def _carcass_profile():
    half = [
        (0.095, 0.222), (0.106, 0.218), (0.119, 0.226), (0.129, 0.258),
        (0.1335, 0.283), (0.1365, 0.287), (0.1365, 0.293), (0.1345, 0.297),
        (0.135, 0.312), (0.1335, 0.338), (0.130, 0.352), (0.128, 0.357),
    ]
    tread = []
    for i in range(13):
        y = 0.122 - 0.244 * i / 12
        tread.append((y, crown_r(y) - GROOVE))
    right = half + tread                       # +y side then across to -y
    left = [(-y, r) for (y, r) in reversed(half)]
    prof = right + left
    return [(r, y) for (y, r) in prof]         # lathe wants (radius, height)


def _block(mb, ys, a0, a1, skew, nk=3, sink=0.003):
    """Curved tread block spanning lateral stations ys and angles a0..a1."""
    verts = []
    ny = len(ys)
    for k in range(nk):
        for j, y in enumerate(ys):
            a = K.lerp(a0, a1, k / (nk - 1)) + skew * y
            rt = crown_r(y)
            rb = rt - GROOVE - sink
            for r in (rb, rt):
                verts.append((r * math.sin(a), y, r * math.cos(a)))

    def vid(k, j, top):
        return (k * ny + j) * 2 + (1 if top else 0)

    faces = []
    for k in range(nk - 1):
        for j in range(ny - 1):
            faces.append((vid(k, j, 1), vid(k + 1, j, 1), vid(k + 1, j + 1, 1), vid(k, j + 1, 1)))
            faces.append((vid(k, j, 0), vid(k, j + 1, 0), vid(k + 1, j + 1, 0), vid(k + 1, j, 0)))
        for j in (0, ny - 1):
            faces.append((vid(k, j, 0), vid(k + 1, j, 0), vid(k + 1, j, 1), vid(k, j, 1)))
    for k in (0, nk - 1):
        for j in range(ny - 1):
            faces.append((vid(k, j, 0), vid(k, j + 1, 0), vid(k, j + 1, 1), vid(k, j, 1)))
    mb.add(verts, faces, 0)


def tire_mesh():
    mb = K.MB()
    mb.lathe(_carcass_profile(), (0, 0, 0), (0, 1, 0), n=96, closed=True)
    npitch = 36
    da = 2 * pi / npitch
    for i in range(npitch):
        a = i * da
        # centre rib: two staggered zig-zag blocks
        _block(mb, [-0.021, -0.002], a + 0.06 * da, a + 0.86 * da, 1.6)
        _block(mb, [0.002, 0.021], a + 0.56 * da, a + 1.36 * da, 1.6)
        # intermediate blocks
        _block(mb, [0.031, 0.050, 0.069], a + 0.02 * da, a + 0.64 * da, -2.2)
        _block(mb, [-0.069, -0.050, -0.031], a + 0.52 * da, a + 1.14 * da, 2.2)
        # shoulder lugs wrapping onto the sidewall (alternating length)
        ext = 0.129 if i % 2 == 0 else 0.123
        _block(mb, [0.079, 0.100, 0.114, ext], a + 0.20 * da, a + 0.86 * da, 0.9)
        _block(mb, [-ext, -0.114, -0.100, -0.079], a + 0.70 * da, a + 1.36 * da, -0.9)
    # sidewall protector lugs
    for i in range(npitch):
        for s in (1, -1):
            a = i * da + (0.0 if s > 0 else 0.5 * da)
            r0, r1 = 0.318, 0.348
            verts = []
            for aa in (a + 0.18 * da, a + 0.72 * da):
                for r in (r0, r1):
                    for off in (0.128, 0.139):
                        yy = s * (off if r == r0 else off - 0.004)
                        verts.append((r * math.sin(aa), yy, r * math.cos(aa)))
            faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6),
                     (0, 2, 6, 4), (1, 5, 7, 3)]
            mb.add(verts, faces, 0)
    return mb


def rim_mesh():
    mb = K.MB()
    outer = [(0.232, -0.118), (0.223, -0.112), (0.218, -0.098), (0.214, -0.070),
             (0.197, -0.050), (0.197, 0.020), (0.214, 0.050), (0.218, 0.098),
             (0.223, 0.112), (0.232, 0.118)]
    inner = [(0.227, 0.123), (0.211, 0.104), (0.207, 0.052), (0.189, 0.022),
             (0.189, -0.052), (0.207, -0.072), (0.211, -0.098), (0.215, -0.113),
             (0.227, -0.123)]
    mb.lathe(outer + inner, (0, 0, 0), (0, 1, 0), n=64, closed=True)
    # outer machined lip ring
    mb.lathe([(0.2335, 0.112), (0.2335, 0.1245), (0.222, 0.1245), (0.222, 0.112)],
             (0, 0, 0), (0, 1, 0), n=64, closed=True, mat=1)
    # hub centre + mounting pad
    mb.lathe([(0.0, 0.020), (0.082, 0.020), (0.082, 0.052), (0.074, 0.066),
              (0.046, 0.072), (0.040, 0.082), (0.0, 0.084)], (0, 0, 0), (0, 1, 0), n=32)
    mb.lathe([(0.0, 0.082), (0.036, 0.082), (0.034, 0.091), (0.0, 0.093)],
             (0, 0, 0), (0, 1, 0), n=24, mat=1)           # centre cap
    # six twin spokes
    for i in range(6):
        a = i * pi / 3
        for off in (-0.21, 0.21):
            a_in = a + off * 0.45
            a_out = a + off
            p_in = Vector((0.062 * math.sin(a_in), 0.058, 0.062 * math.cos(a_in)))
            p_out = Vector((0.203 * math.sin(a_out), 0.078, 0.203 * math.cos(a_out)))
            d = (p_out - p_in)
            mid = (p_in + p_out) / 2
            m = K.orient_y(mid, d, up=(0, 1, 0)).to_3x3()
            mb.box(mid, (0.024, d.length + 0.012, 0.034), ch=0.006, rot=m)
        # lug nuts
        al = a + pi / 6
        c = (0.057 * math.sin(al), 0.070, 0.057 * math.cos(al))
        mb.cyl(c, (c[0], 0.088, c[2]), 0.0105, n=6, mat=1)
    # valve stem
    mb.cyl((0.0, 0.03, 0.196), (0.0, 0.06, 0.176), 0.004, n=8, mat=2)
    return mb


def rotor_mesh():
    mb = K.MB()
    prof = [(0.090, -0.074), (0.166, -0.074), (0.166, -0.064), (0.150, -0.064),
            (0.150, -0.056), (0.166, -0.056), (0.166, -0.046), (0.090, -0.046)]
    mb.lathe(prof, (0, 0, 0), (0, 1, 0), n=56, closed=True)
    # cooling vanes between the friction rings
    for i in range(28):
        a = 2 * pi * i / 28
        c = Vector((0.158 * math.sin(a), -0.060, 0.158 * math.cos(a)))
        mb.box(c, (0.004, 0.009, 0.018), rot=Matrix.Rotation(a, 3, 'Y'))
    # hat + hub flange + bearing nut
    mb.lathe([(0.0, -0.050), (0.092, -0.050), (0.088, 0.020), (0.0, 0.020)],
             (0, 0, 0), (0, 1, 0), n=40, mat=1)
    return mb


def build(R):
    WH = K.collection('WHEELS')
    tire = tire_mesh()
    rim = rim_mesh()
    rotor = rotor_mesh()
    out = {}
    for w in WHEELS:
        x, y = WHEEL_POS[w]
        s = 1 if y > 0 else -1
        world = Matrix.Translation((x, y, P.ZW))
        if s < 0:
            world = world @ Matrix.Rotation(pi, 4, 'Z')
        sp = R['spin_' + w]
        t = tire.to_object(w + '_TIRE', WH, [M['TIRE_RUBBER']], parent=sp, world=world,
                           smooth_angle=38)
        r = rim.to_object(w + '_RIM', WH, [M['ALLOY_WHEEL'], M['ALLOY_MACHINED'],
                                           M['RUBBER_BLACK']], parent=sp, world=world)
        d = rotor.to_object(w + '_BRAKE_DISC', WH, [M['BRAKE_DISC'], M['CAST_IRON']],
                            parent=sp, world=world)
        out[w] = (t, r, d)
    R['wheel_objs'] = out
    return out
