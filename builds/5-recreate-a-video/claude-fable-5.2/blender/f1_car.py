# Procedural open-wheel race car ("Astra" car) built entirely with bpy/bmesh and exported as GLB.
# Run:  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python blender/f1_car.py
# Output: assets/f1/car.glb   (one mesh per material + 4 wheel nodes; lettering/decals are added in Three.js)
#
# Blender axes while modelling: X = lateral, Y = longitudinal (front of the car at -Y), Z = up, units = metres.
# After glTF export (+Y up) the car's nose points to +Z in Three.js.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'f1', 'car.glb')

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
coll = scene.collection

# ----------------------------------------------------------------------------- materials (names matter: Three.js re-shades by name)
def mat(name, color, metallic=0.0, rough=0.5, emit=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    if emit:
        b.inputs['Emission Color'].default_value = (*emit, 1)
        b.inputs['Emission Strength'].default_value = 5.0
    return m

M = {
    'paint':  mat('paint',  (0.83, 0.16, 0.02), 0.0, 0.25),
    'carbon': mat('carbon', (0.015, 0.015, 0.018), 0.2, 0.45),
    'rubber': mat('rubber', (0.012, 0.012, 0.013), 0.0, 0.85),
    'rim':    mat('rim',    (0.02, 0.02, 0.022), 0.6, 0.35),
    'accent': mat('accent', (0.95, 0.70, 0.05), 0.0, 0.35),       # yellow pinstripes / T-cam
    'tyreband': mat('tyreband', (0.05, 0.30, 0.85), 0.0, 0.6),    # blue wet-tyre sidewall ring
    'rimring': mat('rimring', (0.85, 0.05, 0.04), 0.0, 0.5),
    'led':    mat('led',    (1.0, 0.05, 0.03), 0.0, 0.4, emit=(1.0, 0.05, 0.03)),
    'metal':  mat('metal',  (0.25, 0.25, 0.27), 1.0, 0.3),
    'helmet': mat('helmet', (0.9, 0.9, 0.9), 0.0, 0.2),
    'visor':  mat('visor',  (0.02, 0.02, 0.03), 0.8, 0.1),
}

objs = []  # (object) everything created

def new_obj(name, bm, material, smooth=True, subsurf=0, wheel=None):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me)
    ob.data.materials.append(M[material])
    coll.objects.link(ob)
    if subsurf:
        mod = ob.modifiers.new('subd', 'SUBSURF'); mod.levels = subsurf; mod.render_levels = subsurf
    ob['wheel'] = wheel or ''
    objs.append(ob)
    return ob

def sgnpow(v, e):
    return math.copysign(abs(v) ** e, v)

def ring(xc, zc, w, h, n=3.0, N=24, bottom_flat=0.0, top_n=None):
    """superellipse cross-section in the XZ plane; n = exponent (2 = ellipse, bigger = boxier)"""
    pts = []
    for i in range(N):
        a = 2 * math.pi * i / N
        c, s = math.cos(a), math.sin(a)
        nn = top_n if (top_n and s > 0) else n
        x = xc + w * sgnpow(c, 2.0 / nn)
        z = zc + h * sgnpow(s, 2.0 / nn)
        if s < 0 and bottom_flat: z = max(z, zc - h * (1 - bottom_flat))
        pts.append((x, z))
    return pts

def loft(name, sections, material, subsurf=2, cap=True, N=24):
    """sections: list of (y, ring_points)"""
    bm = bmesh.new()
    rows = []
    for (y, pts) in sections:
        rows.append([bm.verts.new((x, y, z)) for (x, z) in pts])
    for a, b in zip(rows[:-1], rows[1:]):
        n = len(a)
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    if cap:
        bm.faces.new(rows[0]); bm.faces.new(list(reversed(rows[-1])))
    return new_obj(name, bm, material, True, subsurf)

def box(name, size, loc, material, rot=(0, 0, 0), bevel=0.0, smooth=False, taper=None, wheel=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2]))
        if taper:  # taper = (axis_index 'y'=1, scale_at_plus) simple wedge scaling of x,z along y
            k = (v.co.y / size[1] + 0.5)
            v.co.x *= 1 + (taper[0] - 1) * k; v.co.z *= 1 + (taper[1] - 1) * k
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES')
    R = Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X')
    bmesh.ops.transform(bm, matrix=Matrix.Translation(loc) @ R, verts=bm.verts)
    return new_obj(name, bm, material, smooth, 0, wheel)

def tube(name, pts, radius, material, seg=10, flat=1.0, closed_ends=True, smooth_path=True, wheel=None):
    """swept circle along a polyline (Catmull-Rom smoothed). flat<1 squashes the profile vertically (aero arms)."""
    P = [Vector(p) for p in pts]
    if smooth_path and len(P) > 2:
        Q = []
        for i in range(len(P) - 1):
            p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
            for k in range(6):
                u = k / 6
                Q.append(0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3))
        Q.append(P[-1]); P = Q
    bm = bmesh.new(); rows = []
    for i, p in enumerate(P):
        t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        up = Vector((0, 0, 1)) if abs(t.z) < 0.95 else Vector((1, 0, 0))
        side = t.cross(up).normalized(); upv = side.cross(t).normalized()
        rows.append([bm.verts.new(p + side * (math.cos(2 * math.pi * k / seg) * radius) + upv * (math.sin(2 * math.pi * k / seg) * radius * flat)) for k in range(seg)])
    for a, b in zip(rows[:-1], rows[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    if closed_ends:
        bm.faces.new(rows[0]); bm.faces.new(list(reversed(rows[-1])))
    return new_obj(name, bm, material, True, 0, wheel)

def airfoil(chord, thick, camber, N=10):
    """closed airfoil-ish profile in (c, t) coordinates, c from 0 (leading) to chord (trailing)"""
    top, bot = [], []
    for i in range(N + 1):
        u = i / N
        c = chord * u
        th = thick * 2.6 * (math.sqrt(max(u, 0)) * (1 - u)) + thick * 0.08
        cam = camber * math.sin(math.pi * u)
        top.append((c, cam + th * 0.5)); bot.append((c, cam - th * 0.5))
    return top + list(reversed(bot))

def wing(name, span_pts, chord, thick, camber, angle, material, zfun=None, chordfun=None, yfun=None, anglefun=None):
    """extrude an airfoil along X. span_pts: list of x stations. angle = angle of attack (rad, trailing edge up = positive).
       leading edge at (y0 + yfun(x), z0 + zfun(x)); chord runs towards +Y (rear)."""
    bm = bmesh.new(); rows = []
    for x in span_pts:
        ch = chord * (chordfun(x) if chordfun else 1.0)
        prof = airfoil(ch, thick, camber)
        a = anglefun(x) if anglefun else angle
        ca, sa = math.cos(a), math.sin(a)
        y0 = yfun(x) if yfun else 0.0; z0 = zfun(x) if zfun else 0.0
        rows.append([bm.verts.new((x, y0 + c * ca - t * sa, z0 + c * sa + t * ca)) for (c, t) in prof])
    for a_, b_ in zip(rows[:-1], rows[1:]):
        n = len(a_)
        for i in range(n):
            bm.faces.new((a_[i], a_[(i + 1) % n], b_[(i + 1) % n], b_[i]))
    bm.faces.new(rows[0]); bm.faces.new(list(reversed(rows[-1])))
    return new_obj(name, bm, material, True, 0)

def plate(name, outline_yz, x, thickness, material, bevel=0.004):
    """flat plate lying in a YZ plane at lateral position x (endplates, fins)"""
    bm = bmesh.new()
    a = [bm.verts.new((x - thickness / 2, y, z)) for (y, z) in outline_yz]
    b = [bm.verts.new((x + thickness / 2, y, z)) for (y, z) in outline_yz]
    n = len(a)
    bm.faces.new(a); bm.faces.new(list(reversed(b)))
    for i in range(n):
        bm.faces.new((a[i], b[i], b[(i + 1) % n], a[(i + 1) % n]))
    return new_obj(name, bm, material, False, 0)

def lathe_x(name, profile, material, xc, yc, zc, seg=48, wheel=None, flip=1):
    """revolve (axial, radius) profile around the X axis through (yc, zc)"""
    bm = bmesh.new(); rows = []
    for (ax, r) in profile:
        rows.append([bm.verts.new((xc + flip * ax, yc + r * math.cos(2 * math.pi * k / seg), zc + r * math.sin(2 * math.pi * k / seg))) for k in range(seg)])
    for a, b in zip(rows[:-1], rows[1:]):
        for k in range(seg):
            bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
    return new_obj(name, bm, material, True, 0, wheel)

def mirror_x(ob):
    """duplicate an object mirrored across X=0"""
    me = ob.data.copy()
    o2 = bpy.data.objects.new(ob.name + '_R', me)
    coll.objects.link(o2)
    bm = bmesh.new(); bm.from_mesh(me)
    for v in bm.verts: v.co.x = -v.co.x
    bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(me); bm.free()
    for m_ in ob.modifiers:
        mm = o2.modifiers.new(m_.name, m_.type); mm.levels = m_.levels; mm.render_levels = m_.render_levels
    o2['wheel'] = ob.get('wheel', '').replace('L', 'R') if ob.get('wheel') else ''
    objs.append(o2)
    return o2

# ============================================================================= dimensions
FA, RA = -1.80, 1.80          # axle Y positions (wheelbase 3.6 m)
WR = 0.36                     # wheel radius
FTX, RTX = 0.83, 0.795        # wheel centre lateral positions
FTW, RTW = 0.33, 0.42         # tyre widths

# ----------------------------------------------------------------------------- central body: nose → monocoque → airbox → engine cover → tail
body = loft('body', [
    (-3.10, ring(0, 0.20, 0.060, 0.035, 2.5)),
    (-2.95, ring(0, 0.215, 0.095, 0.050, 2.6)),
    (-2.50, ring(0, 0.285, 0.130, 0.080, 2.8)),
    (-1.80, ring(0, 0.400, 0.185, 0.130, 3.0)),
    (-1.20, ring(0, 0.445, 0.250, 0.185, 3.2)),
    (-0.75, ring(0, 0.455, 0.300, 0.215, 3.4)),
    (-0.30, ring(0, 0.470, 0.315, 0.250, 3.2)),
    (0.05,  ring(0, 0.560, 0.290, 0.330, 2.6, top_n=2.0)),
    (0.45,  ring(0, 0.570, 0.250, 0.335, 2.5, top_n=1.8)),
    (1.00,  ring(0, 0.520, 0.200, 0.290, 2.4, top_n=1.7)),
    (1.55,  ring(0, 0.450, 0.150, 0.220, 2.3, top_n=1.7)),
    (2.05,  ring(0, 0.390, 0.095, 0.130, 2.2)),
    (2.30,  ring(0, 0.370, 0.060, 0.075, 2.2)),
], 'paint', subsurf=2)

# shark fin on the engine cover spine
plate('fin', [(0.35, 0.86), (0.70, 0.90), (1.95, 0.60), (2.00, 0.50), (0.60, 0.70)], 0.0, 0.012, 'paint')
# airbox intake + T-camera
loft('intake', [(-0.02, ring(0, 0.80, 0.085, 0.065, 2.2, N=16)), (0.03, ring(0, 0.80, 0.075, 0.055, 2.2, N=16))], 'carbon', subsurf=0, N=16)
box('tcam', (0.20, 0.10, 0.05), (0, 0.22, 0.935), 'accent', bevel=0.012)
box('tcam_stalk', (0.03, 0.08, 0.06), (0, 0.22, 0.895), 'carbon')
# cockpit opening (dark insert), headrest, helmet
loft('cockpit', [(-1.10, ring(0, 0.615, 0.12, 0.03, 2.5, N=16)), (-0.85, ring(0, 0.655, 0.20, 0.035, 3.0, N=16)), (-0.35, ring(0, 0.70, 0.215, 0.035, 3.0, N=16)), (-0.10, ring(0, 0.72, 0.17, 0.03, 2.5, N=16))], 'carbon', subsurf=1, N=16)
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=0.135)
bmesh.ops.transform(bm, matrix=Matrix.Translation((0, -0.42, 0.76)) @ Matrix.Diagonal((1.0, 1.15, 1.0, 1)), verts=bm.verts); new_obj('helmet', bm, 'helmet')
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=20, v_segments=10, radius=0.118)
bmesh.ops.transform(bm, matrix=Matrix.Translation((0, -0.475, 0.775)) @ Matrix.Diagonal((1.0, 1.0, 0.42, 1)), verts=bm.verts); new_obj('visor', bm, 'visor')
# halo: centre pylon + hoop around the cockpit
tube('halo_hoop', [(-0.285, -0.02, 0.735), (-0.30, -0.45, 0.80), (-0.22, -0.90, 0.80), (0.0, -1.12, 0.775), (0.22, -0.90, 0.80), (0.30, -0.45, 0.80), (0.285, -0.02, 0.735)], 0.034, 'carbon', seg=12, flat=0.8)
tube('halo_pylon', [(0, -1.12, 0.775), (0, -1.22, 0.70), (0, -1.30, 0.60)], 0.030, 'carbon', seg=10)
# mirrors
for sx in (-1, 1):
    box('mirror', (0.15, 0.06, 0.075), (sx * 0.50, -0.92, 0.665), 'paint', bevel=0.015)
    tube('mirror_stalk', [(sx * 0.30, -0.90, 0.60), (sx * 0.47, -0.92, 0.64)], 0.010, 'carbon', seg=6, smooth_path=False)

# ----------------------------------------------------------------------------- sidepods (upper painted shell + black undercut), engine-cover louvres
def sidepod(sign):
    s = sign
    loft('sidepod', [
        (-0.80, ring(s * 0.560, 0.430, 0.200, 0.120, 3.2)),
        (-0.72, ring(s * 0.565, 0.430, 0.225, 0.150, 3.4)),
        (-0.30, ring(s * 0.580, 0.410, 0.260, 0.185, 3.2)),
        (0.35,  ring(s * 0.560, 0.380, 0.265, 0.175, 3.0)),
        (1.00,  ring(s * 0.450, 0.330, 0.220, 0.140, 2.8)),
        (1.55,  ring(s * 0.300, 0.300, 0.150, 0.100, 2.6)),
        (1.95,  ring(s * 0.170, 0.290, 0.080, 0.060, 2.4)),
    ], 'paint', subsurf=2)
    # inlet mouth (dark)
    loft('inlet', [(-0.815, ring(s * 0.560, 0.435, 0.165, 0.085, 3.0, N=16)), (-0.78, ring(s * 0.560, 0.435, 0.175, 0.095, 3.0, N=16))], 'carbon', subsurf=0, N=16)
    # undercut / lower body in carbon
    loft('undercut', [
        (-0.70, ring(s * 0.50, 0.200, 0.190, 0.095, 3.0)),
        (0.30,  ring(s * 0.52, 0.185, 0.240, 0.090, 3.0)),
        (1.10,  ring(s * 0.42, 0.175, 0.210, 0.080, 3.0)),
        (1.90,  ring(s * 0.24, 0.170, 0.120, 0.070, 3.0)),
    ], 'carbon', subsurf=1)
    # yellow pinstripe along the shoulder between paint and carbon
    tube('stripe', [(s * 0.77, -0.70, 0.290), (s * 0.835, -0.25, 0.262), (s * 0.82, 0.40, 0.240), (s * 0.665, 1.05, 0.222), (s * 0.44, 1.60, 0.225), (s * 0.25, 1.95, 0.245)], 0.011, 'accent', seg=6)
    # cooling louvres on the engine cover flank (slanted dark gills)
    for k in range(5):
        y = 0.28 + k * 0.105
        box('gill', (0.012, 0.035, 0.15), (s * (0.262 - k * 0.012), y, 0.66 - k * 0.022), 'carbon', rot=(math.radians(-22), 0, math.radians(-s * 8)))
sidepod(1); sidepod(-1)

# ----------------------------------------------------------------------------- floor, plank, diffuser
bm = bmesh.new()
out = [(-0.30, -1.55), (-0.62, -1.30), (-0.80, -0.75), (-0.82, 1.30), (-0.74, 1.95), (0.74, 1.95), (0.82, 1.30), (0.80, -0.75), (0.62, -1.30), (0.30, -1.55)]
lo = [bm.verts.new((x, y, 0.055)) for (x, y) in out]; hi = [bm.verts.new((x, y, 0.095)) for (x, y) in out]
bm.faces.new(lo); bm.faces.new(list(reversed(hi)))
for i in range(len(out)): bm.faces.new((lo[i], hi[i], hi[(i + 1) % len(out)], lo[(i + 1) % len(out)]))
new_obj('floor', bm, 'carbon', False)
# raised floor edge wings
for sx in (-1, 1):
    wing('floor_edge', [sx * 0.80, sx * 0.86], 1.4, 0.012, 0.0, 0.0, 'carbon', zfun=lambda x: 0.11, yfun=lambda x: -0.2)
# diffuser: upswept roof + vertical strakes
bm = bmesh.new()
d0 = [bm.verts.new((x, 1.80, 0.07)) for x in (-0.70, 0.70)]; d1 = [bm.verts.new((x, 2.42, 0.36)) for x in (-0.66, 0.66)]
d0b = [bm.verts.new((x, 1.80, 0.10)) for x in (-0.70, 0.70)]; d1b = [bm.verts.new((x, 2.42, 0.39)) for x in (-0.66, 0.66)]
bm.faces.new((d0[0], d0[1], d1[1], d1[0])); bm.faces.new((d0b[0], d1b[0], d1b[1], d0b[1]))
bm.faces.new((d0[0], d1[0], d1b[0], d0b[0])); bm.faces.new((d0[1], d0b[1], d1b[1], d1[1])); bm.faces.new((d1[0], d1[1], d1b[1], d1b[0]))
new_obj('diffuser', bm, 'carbon', False)
for x in (-0.66, -0.44, -0.22, 0.22, 0.44, 0.66):
    plate('strake', [(1.75, 0.055), (2.44, 0.045), (2.44, 0.37), (1.80, 0.085)], x, 0.012, 'carbon')

# ----------------------------------------------------------------------------- front wing (3 cascaded elements + endplates) and nose pylons
def fw_z(x): return 0.085 + 0.055 * math.exp(-(x / 0.28) ** 2)          # lifts towards the nose
stations = [i / 20 * 1.9 - 0.95 for i in range(21)]
wing('fw_main', stations, 0.30, 0.020, 0.012, math.radians(6), 'carbon', zfun=fw_z, yfun=lambda x: -3.12 + 0.20 * (abs(x) / 0.95) ** 1.6)
wing('fw_flap1', stations, 0.20, 0.016, 0.018, math.radians(17), 'paint', zfun=lambda x: fw_z(x) + 0.055, yfun=lambda x: -2.90 + 0.20 * (abs(x) / 0.95) ** 1.6, chordfun=lambda x: 1.0 if abs(x) > 0.16 else 0.0001)
wing('fw_flap2', stations, 0.17, 0.014, 0.020, math.radians(28), 'paint', zfun=lambda x: fw_z(x) + 0.125, yfun=lambda x: -2.76 + 0.20 * (abs(x) / 0.95) ** 1.6, chordfun=lambda x: 1.0 if abs(x) > 0.16 else 0.0001)
for sx in (-1, 1):
    plate('fw_endplate', [(-2.96, 0.05), (-2.42, 0.05), (-2.38, 0.30), (-2.62, 0.30), (-2.92, 0.16)], sx * 0.955, 0.012, 'paint')

# ----------------------------------------------------------------------------- rear wing: tall "billboard" (spoon main plane + flap), endplates, beam wing, pylon
RWX = 0.705
def rw_z(x): return 0.685 + 0.060 * (abs(x) / RWX) ** 2.0                # spoon: lower in the middle
def rw_top(x): return 0.035 * math.cos(x / RWX * math.pi * 1.5) * 0.6     # gentle wave on the top edge
rst = [i / 28 * 2 * RWX - RWX for i in range(29)]
wing('rw_main', rst, 0.40, 0.030, 0.035, math.radians(27), 'paint', zfun=rw_z, yfun=lambda x: 2.02)
wing('rw_flap', rst, 0.24, 0.018, 0.022, math.radians(58), 'paint', zfun=lambda x: rw_z(x) + 0.170, yfun=lambda x: 2.385, chordfun=lambda x: 1.0 + rw_top(x))
wing('rw_gurney', rst, 0.022, 0.010, 0.0, math.radians(58), 'accent', zfun=lambda x: rw_z(x) + 0.170 + 0.24 * (1.0 + rw_top(x)) * math.sin(math.radians(58)), yfun=lambda x: 2.385 + 0.24 * (1.0 + rw_top(x)) * math.cos(math.radians(58)))
wing('rw_beam', [i / 10 * 1.0 - 0.5 for i in range(11)], 0.20, 0.016, 0.02, math.radians(20), 'carbon', zfun=lambda x: 0.47, yfun=lambda x: 2.20)
for sx in (-1, 1):
    plate('rw_endplate', [(1.86, 0.36), (2.02, 0.30), (2.56, 0.30), (2.62, 0.62), (2.62, 1.00), (2.30, 1.00), (1.98, 0.86), (1.86, 0.60)], sx * (RWX + 0.008), 0.016, 'paint')
    # black lower half of the endplate
    plate('rw_endplate_low', [(1.855, 0.355), (2.02, 0.295), (2.565, 0.295), (2.60, 0.50), (1.86, 0.50)], sx * (RWX + 0.008), 0.019, 'carbon')
    # tail-light LED strips on the trailing edge of each endplate
    for k in range(6):
        box('led_strip', (0.034, 0.020, 0.024), (sx * (RWX + 0.008), 2.628, 0.635 + k * 0.034), 'led')
    box('led_strip_back', (0.046, 0.016, 0.215), (sx * (RWX + 0.008), 2.615, 0.72), 'carbon')
tube('rw_pylon', [(0, 2.05, 0.42), (0, 2.18, 0.60), (0, 2.22, 0.74)], 0.022, 'carbon', seg=8, flat=1.0)

# ----------------------------------------------------------------------------- rear crash structure, rain light, exhaust
loft('crash', [(2.20, ring(0, 0.335, 0.075, 0.065, 3.0, N=16)), (2.50, ring(0, 0.33, 0.062, 0.058, 3.0, N=16)), (2.60, ring(0, 0.33, 0.058, 0.055, 3.0, N=16))], 'carbon', subsurf=0, N=16)
box('rain_back', (0.130, 0.02, 0.150), (0, 2.605, 0.33), 'carbon')
for i in range(3):
    for j in range(5):
        box('led_rain', (0.030, 0.014, 0.019), ((i - 1) * 0.038, 2.618, 0.276 + j * 0.027), 'led')
lathe = []
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=False, segments=24, radius1=0.062, radius2=0.068, depth=0.22)
bmesh.ops.transform(bm, matrix=Matrix.Translation((0, 2.27, 0.49)) @ Matrix.Rotation(math.radians(90), 4, 'X'), verts=bm.verts); new_obj('exhaust', bm, 'metal')
bm = bmesh.new()
bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=0.055, radius2=0.055, depth=0.02)
bmesh.ops.transform(bm, matrix=Matrix.Translation((0, 2.30, 0.49)) @ Matrix.Rotation(math.radians(90), 4, 'X'), verts=bm.verts); new_obj('exhaust_in', bm, 'carbon')

# ----------------------------------------------------------------------------- suspension
def arms(sign, axle_y, hub_x, inner_x, zlo, zhi, spread, r=0.016):
    s = sign
    for (z_in, z_out) in ((zlo, 0.24), (zhi, 0.47)):
        tube('wishbone', [(s * inner_x, axle_y - spread, z_in), (s * hub_x, axle_y, z_out)], r, 'carbon', seg=6, flat=0.45, smooth_path=False)
        tube('wishbone', [(s * inner_x, axle_y + spread, z_in), (s * hub_x, axle_y, z_out)], r, 'carbon', seg=6, flat=0.45, smooth_path=False)
    tube('pushrod', [(s * inner_x, axle_y + 0.05, zhi + 0.06), (s * hub_x, axle_y, 0.26)], r * 0.9, 'carbon', seg=6, smooth_path=False)
for s in (-1, 1):
    arms(s, FA, FTX - 0.19, 0.17, 0.30, 0.47, 0.34)
    tube('trackrod', [(s * 0.17, FA - 0.16, 0.42), (s * (FTX - 0.19), FA - 0.10, 0.42)], 0.012, 'carbon', seg=6, smooth_path=False)
    arms(s, RA, RTX - 0.24, 0.11, 0.27, 0.44, 0.36)
    tube('driveshaft', [(s * 0.10, RA, 0.36), (s * (RTX - 0.2), RA, 0.36)], 0.028, 'metal', seg=10, smooth_path=False)
    # brake ducts / uprights
    box('upright', (0.06, 0.26, 0.42), (s * (FTX - 0.185), FA, 0.36), 'carbon', bevel=0.02)
    box('upright', (0.06, 0.30, 0.44), (s * (RTX - 0.235), RA, 0.36), 'carbon', bevel=0.02)

# ----------------------------------------------------------------------------- wheels (each wheel = its own node so Three.js can spin it)
def wheel(tag, sign, axle_y, xc, width):
    hw = width / 2
    # tyre: rounded-shoulder lathe profile (axial, radius)
    prof = [(-hw * 0.96, 0.235), (-hw, 0.285), (-hw * 0.985, 0.325), (-hw * 0.86, 0.352), (-hw * 0.55, WR), (0, WR + 0.002), (hw * 0.55, WR), (hw * 0.86, 0.352), (hw * 0.985, 0.325), (hw, 0.285), (hw * 0.96, 0.235)]
    lathe_x('tyre', prof, 'rubber', sign * xc, axle_y, WR, wheel=tag, flip=sign)
    # blue wet-compound band on the outer sidewall
    lathe_x('band', [(hw * 1.004, 0.296), (hw * 0.998, 0.318)], 'tyreband', sign * xc, axle_y, WR, wheel=tag, flip=sign)
    # wheel cover (flat disc), red accent ring, hub nut
    lathe_x('cover', [(hw * 0.90, 0.238), (hw * 0.93, 0.225), (hw * 0.95, 0.06), (hw * 0.95, 0.0001)], 'rim', sign * xc, axle_y, WR, wheel=tag, flip=sign)
    lathe_x('ring', [(hw * 0.945, 0.196), (hw * 0.958, 0.201), (hw * 0.945, 0.206)], 'rimring', sign * xc, axle_y, WR, wheel=tag, flip=sign)
    lathe_x('nut', [(hw * 0.95, 0.045), (hw * 1.03, 0.040), (hw * 1.03, 0.0001)], 'metal', sign * xc, axle_y, WR, wheel=tag, flip=sign)
    # inner face / brake drum
    lathe_x('inner', [(-hw * 0.96, 0.235), (-hw * 0.70, 0.225), (-hw * 0.70, 0.0001)], 'carbon', sign * xc, axle_y, WR, wheel=tag, flip=sign)
for tag, sign, ay, xc, w in (('FL', 1, FA, FTX, FTW), ('FR', -1, FA, FTX, FTW), ('RL', 1, RA, RTX, RTW), ('RR', -1, RA, RTX, RTW)):
    wheel(tag, sign, ay, xc, w)

# ============================================================================= apply modifiers, join per material (+ per wheel), export
bpy.context.view_layer.update()
deps = bpy.context.evaluated_depsgraph_get()
groups = {}
for ob in objs:
    key = (ob.get('wheel') or 'car') + ':' + ob.data.materials[0].name
    groups.setdefault(key, []).append(ob)

final = []
for key, obs in groups.items():
    wtag, mname = key.split(':')
    bm = bmesh.new()
    for ob in obs:
        ev = ob.evaluated_get(deps)
        me = bpy.data.meshes.new_from_object(ev)
        tmp = bmesh.new(); tmp.from_mesh(me)
        me2 = bpy.data.meshes.new('tmp'); tmp.to_mesh(me2); tmp.free()
        bm.from_mesh(me2)
        bpy.data.meshes.remove(me); bpy.data.meshes.remove(me2)
    me = bpy.data.meshes.new(key)
    if wtag != 'car':   # re-centre wheel geometry on its hub so the node can spin about its origin
        ay = FA if wtag[0] == 'F' else RA
        xc = (FTX if wtag[0] == 'F' else RTX) * (1 if wtag[1] == 'L' else -1)
        bmesh.ops.translate(bm, verts=bm.verts, vec=(-xc, -ay, -WR))
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(('wheel_' + wtag + '_' + mname) if wtag != 'car' else ('car_' + mname), me)
    ob.data.materials.append(M[mname])
    if wtag != 'car': ob.location = (xc, ay, WR)
    final.append(ob)

for ob in objs:
    bpy.data.objects.remove(ob, do_unlink=True)
root = bpy.data.objects.new('AstraCar', None); coll.objects.link(root)
hubs = {}
for ob in final:
    coll.objects.link(ob)
    if ob.name.startswith('wheel_'):
        tag = ob.name.split('_')[1]
        if tag not in hubs:
            h = bpy.data.objects.new('hub_' + tag, None); coll.objects.link(h); h.location = ob.location; h.parent = root; hubs[tag] = h
        ob.location = (0, 0, 0); ob.parent = hubs[tag]
    else:
        ob.parent = root
    # auto-smooth-ish: split sharp edges by angle so plates stay crisp while lofts stay smooth
    ob.select_set(True)
bpy.context.view_layer.objects.active = final[0]
try:
    bpy.ops.object.shade_auto_smooth(angle=math.radians(40))
except Exception as e:
    try: bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    except Exception as e2: print('auto smooth unavailable', e, e2)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_apply=True, export_yup=True, export_materials='EXPORT', use_selection=False)
tris = sum(len(o.data.polygons) for o in final)
print('EXPORTED', OUT, 'objects', len(final), 'polys', tris)

# quick lookdev preview (not used by the film): a clay render for sanity checking the shape
if os.environ.get('F1_PREVIEW'):
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x, scene.render.resolution_y = 1600, 900
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.52, 0.56, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 3.0; so = bpy.data.objects.new('sun', sun); coll.objects.link(so); so.rotation_euler = (math.radians(50), 0, math.radians(30))
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=30); gm = bpy.data.meshes.new('g'); bm.to_mesh(gm); go = bpy.data.objects.new('g', gm); coll.objects.link(go)
    cam = bpy.data.cameras.new('c'); cam.lens = 35; co = bpy.data.objects.new('c', cam); coll.objects.link(co); scene.camera = co
    views = {'rear': ((0.0, 6.0, 1.0), (0, 0, 0.5)), 'side': ((7.0, 0.5, 1.2), (0, 0, 0.45)), 'q34': ((4.5, 5.0, 2.2), (0, 0, 0.4)), 'front34': ((4.0, -6.0, 2.0), (0, -0.5, 0.4)), 'top': ((0.01, 0.0, 10.0), (0, 0, 0))}
    for name, (p, tgt) in views.items():
        co.location = p
        d = Vector(tgt) - Vector(p); co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(ROOT, 'analysis', 'f1', 'car_preview_' + name + '.png')
        bpy.ops.render.render(write_still=True)
