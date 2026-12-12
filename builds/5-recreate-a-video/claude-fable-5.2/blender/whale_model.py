# Humpback whale model, built procedurally with bpy/bmesh and exported as GLB for the Three.js `whale` scene.
#   /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python blender/whale_model.py
# Output: assets/whale/humpback.glb  (objects: WhaleBody [body + flukes + dorsal fin + tubercles], PecL, PecR)
# Conventions (Blender space): body axis = X (rostrum tip at x=+0.5, fluke notch at x=-0.5, i.e. length 1),
# Y = lateral, Z = up.  UV0 = (s along body 0..1 head→tail, angle around /2π, 0 = dorsal midline),
# UV1 = (throat-groove coordinate, groove mask).  Fins: UV0 = (span 0..1 root→tip, chord 0..1 leading→trailing).
import bpy, bmesh, math, os, sys
import numpy as np
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'whale', 'humpback.glb')
PREVIEW = '--preview' in sys.argv

bpy.ops.wm.read_factory_settings(use_empty=True)

def interp(keys, s):
    xs = [k[0] for k in keys]; ys = [k[1] for k in keys]
    # smooth (monotone-ish) interpolation: Catmull-Rom through keys
    s = min(max(s, xs[0]), xs[-1])
    i = max(1, next(i for i, x in enumerate(xs) if x >= s)) if s > xs[0] else 1
    x0, x1 = xs[i - 1], xs[i]; u = (s - x0) / (x1 - x0)
    p0 = ys[max(0, i - 2)]; p1 = ys[i - 1]; p2 = ys[i]; p3 = ys[min(len(ys) - 1, i + 1)]
    return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)

# ---- body profiles (fractions of body length) ----
W_KEYS = [(0, 0.004), (0.015, 0.040), (0.05, 0.066), (0.12, 0.088), (0.22, 0.103), (0.32, 0.108), (0.44, 0.100), (0.56, 0.082), (0.68, 0.056), (0.79, 0.031), (0.88, 0.017), (0.95, 0.011), (1.0, 0.008)]
TOP_KEYS = [(0, 0.002), (0.015, 0.014), (0.05, 0.026), (0.12, 0.044), (0.22, 0.066), (0.32, 0.080), (0.44, 0.084), (0.56, 0.078), (0.68, 0.066), (0.79, 0.048), (0.88, 0.031), (0.95, 0.019), (1.0, 0.010)]
BOT_KEYS = [(0, 0.004), (0.015, 0.036), (0.05, 0.068), (0.12, 0.100), (0.22, 0.122), (0.32, 0.126), (0.44, 0.114), (0.56, 0.090), (0.68, 0.062), (0.79, 0.038), (0.88, 0.024), (0.95, 0.015), (1.0, 0.008)]
# gentle S-curve of the body centreline (head slightly dropped, peduncle slightly raised)
ZC_KEYS = [(0, -0.012), (0.1, -0.006), (0.3, 0.0), (0.6, 0.004), (0.85, 0.010), (1.0, 0.012)]
N_GROOVE = 13  # grooves per side of the ventral midline

def body_point(s, th):
    """th: angle around, 0 = dorsal midline. returns (x,y,z), groove coord, groove mask"""
    w = interp(W_KEYS, s); top = interp(TOP_KEYS, s); bot = interp(BOT_KEYS, s); zc = interp(ZC_KEYS, s)
    c, sn = math.cos(th), math.sin(th)
    # superellipse: boxier rostrum, rounder mid-body
    n = 2.0 + 0.7 * math.exp(-((s - 0.08) / 0.12) ** 2)
    e = 2.0 / n
    y = w * math.copysign(abs(sn) ** e, sn)
    h = top if c >= 0 else bot
    z = h * math.copysign(abs(c) ** e, c)
    # flat-topped rostrum with a median ridge; jaw line crease
    if c > 0:
        z *= 1.0 - 0.18 * math.exp(-((s - 0.06) / 0.09) ** 2) * (1 - abs(sn) ** 3)
        z += 0.004 * math.exp(-(sn / 0.12) ** 2) * math.exp(-((s - 0.07) / 0.10) ** 2)
    # dorsal hump + small falcate fin at ~2/3 length is added as separate geometry; subtle hump here
    if c > 0:
        z += 0.006 * math.exp(-((s - 0.63) / 0.05) ** 2) * math.exp(-(sn / 0.5) ** 2)
    # peduncle keel: laterally compressed, tall
    keel = max(0.0, (s - 0.78) / 0.22)
    y *= 1.0 - 0.25 * keel
    # throat grooves (ventral pleats) from chin to navel
    gmask = 0.0; g = 0.0
    if c < 0.25:
        ang = math.atan2(sn, -c)  # 0 at ventral midline, ±π/2 at the flanks
        g = ang / (math.pi * 0.62) * N_GROOVE
        lat = max(0.0, 1.0 - (abs(ang) / (math.pi * 0.60)) ** 6)
        lon = max(0.0, min(1.0, (s - 0.015) / 0.04)) * max(0.0, min(1.0, (0.56 - s) / 0.10))
        gmask = lat * lon
        cut = (0.5 + 0.5 * math.cos(2 * math.pi * g)) ** 5  # narrow furrows between broad ridges
        d = 0.0036 * gmask * cut - 0.0012 * gmask
        r = math.hypot(y, z) + 1e-9
        y -= y / r * d; z -= z / r * d
    return (0.5 - s, y, z + zc), g, gmask

def make_body():
    RINGS, SEGS = 170, 360
    # denser rings at the head and tail
    ss = [0.5 - 0.5 * math.cos(math.pi * (i / (RINGS - 1)) ** 0.92) for i in range(RINGS)]
    ss[0] = 0.0; ss[-1] = 1.0
    verts = []; uv0 = []; uv1 = []
    for s in ss:
        for j in range(SEGS):
            th = 2 * math.pi * j / SEGS
            p, g, gm = body_point(max(s, 0.0015), th)
            if s <= 0.0: p = (0.5, 0.0, interp(ZC_KEYS, 0))
            verts.append(p); uv0.append((s, j / SEGS)); uv1.append((g, gm))
    faces = []
    for i in range(RINGS - 1):
        for j in range(SEGS):
            a = i * SEGS + j; b = i * SEGS + (j + 1) % SEGS; c = (i + 1) * SEGS + (j + 1) % SEGS; d = (i + 1) * SEGS + j
            faces.append((a, d, c, b))
    # tail cap
    tip = len(verts); verts.append((-0.5, 0, interp(ZC_KEYS, 1))); uv0.append((1, 0.5)); uv1.append((0, 0))
    base = (RINGS - 1) * SEGS
    for j in range(SEGS): faces.append((base + j, tip, base + (j + 1) % SEGS))
    return verts, faces, uv0, uv1, SEGS

def loft(sections, uvs_span, close_tip=True):
    """sections: list of rings (each a list of (x,y,z)), returns verts, faces, uv (span, around)"""
    n = len(sections[0]); verts = []; uv = []; faces = []
    for i, ring in enumerate(sections):
        for j, p in enumerate(ring): verts.append(p); uv.append((uvs_span[i], j / n))
    for i in range(len(sections) - 1):
        for j in range(n):
            a = i * n + j; b = i * n + (j + 1) % n; c = (i + 1) * n + (j + 1) % n; d = (i + 1) * n + j
            faces.append((a, b, c, d))
    return verts, faces, uv

def airfoil(chord, thick, n=28, round_te=0.25):
    """closed foil outline in (c, t) plane: c from 0 (leading) to chord (trailing); returns list of (c, t, chordFrac)"""
    pts = []
    for j in range(n):
        a = 2 * math.pi * j / n
        u = 0.5 - 0.5 * math.cos(a)             # 0 at LE, 1 at TE
        tt = thick * (math.sin(math.pi * u ** 0.55)) * (1 - (1 - round_te) * u ** 3) * (1 if a < math.pi else -1)
        pts.append((u * chord, tt, u))
    return pts

def make_pectoral(side):
    """Long knobby humpback flipper. Local frame: origin at shoulder, span along -Z (hanging down) * and outwards,
    leading edge towards +X. side=+1 → left (+Y)."""
    SPAN = 0.305; NS = 60
    secs = []; spans = []
    for i in range(NS):
        t = i / (NS - 1)
        # chord: narrow root, widest at 20–35% span, long taper, rounded tip
        chord = 0.078 * (0.62 + 0.38 * math.sin(math.pi * min(1, t / 0.55) * 0.5)) * (1 - 0.62 * t ** 2.2)
        if t > 0.9: chord *= math.sqrt(max(0.02, 1 - ((t - 0.9) / 0.1) ** 2))
        # tubercle knobs on the leading edge (bigger toward the tip third)
        knob = 0.0065 * (0.35 + 0.65 * t) * max(0.0, math.sin(math.pi * (t * 9.0 + 0.3))) ** 1.5 * (1 if t < 0.97 else 0)
        knob_te = 0.0035 * max(0.0, math.sin(math.pi * (t * 6.0 + 0.6))) ** 2 * (t > 0.45)
        thick = 0.0085 * (1 - 0.72 * t) + 0.0012
        sweep = -0.045 * t ** 1.7      # tip trails backward
        droop = 0.02 * math.sin(math.pi * t) # slight camber of the whole blade
        ring = []
        for (c, th, u) in airfoil(chord + knob + knob_te, thick):
            x = knob - c + sweep + 0.028      # leading edge forward (+X)
            y = side * (th + droop * 0.2)
            z = -t * SPAN
            ring.append((x, y, z))
        secs.append(ring); spans.append(t)
    v, f, uv = loft(secs, spans)
    # caps
    n = len(secs[0])
    c0 = len(v); v.append(tuple(np.mean(np.array(secs[0]), axis=0))); uv.append((0, 0.5))
    c1 = len(v); v.append(tuple(np.mean(np.array(secs[-1]), axis=0))); uv.append((1, 0.5))
    for j in range(n):
        f.append((c0, (j + 1) % n, j)); f.append((c1, (NS - 1) * n + j, (NS - 1) * n + (j + 1) % n))
    if side < 0: f = [tuple(reversed(q)) for q in f]
    # uv: (span, chordFrac)
    uv2 = []
    foil = airfoil(1, 1)
    for i in range(NS):
        for j in range(n): uv2.append((spans[i], foil[j][2]))
    uv2 += [(0, 0.5), (1, 0.5)]
    return v, f, uv2

def make_fluke(side):
    """One fluke lobe, attached at the peduncle tip (x=-0.5). Span along Y (side), chord along X."""
    SPAN = 0.168; NS = 44; zc = interp(ZC_KEYS, 1)
    secs = []; spans = []
    for i in range(NS):
        t = i / (NS - 1)
        chord = 0.118 * (1 - t) ** 0.72 * (1 - 0.25 * math.exp(-(t / 0.08) ** 2)) + 0.004
        le = 0.035 - 0.115 * t ** 1.25                      # leading edge sweeps back
        scallop = 0.004 * max(0.0, math.sin(math.pi * (t * 7 + 0.2))) ** 2 * (1 - t)
        thick = 0.0075 * (1 - t) ** 0.8 + 0.0008
        ring = []
        for (c, th, u) in airfoil(chord + scallop, thick, n=24):
            ring.append((-0.5 + le - c, side * (t * SPAN + 0.002), zc + th + 0.012 * t * t))
        secs.append(ring); spans.append(t)
    v, f, _ = loft(secs, spans)
    n = len(secs[0])
    c1 = len(v); v.append(tuple(np.mean(np.array(secs[-1]), axis=0)))
    for j in range(n): f.append((c1, (NS - 1) * n + j, (NS - 1) * n + (j + 1) % n))
    if side > 0: f = [tuple(reversed(q)) for q in f]
    # uv0: s≈1 (so it bends with the tail), around coordinate 0.25 (flank) ; uv1 = (0,0)
    uv0 = [(1.0 + 0.0 * p[0], 0.25 + 0.5 * (p[2] < zc)) for p in v]
    return v, f, uv0

def make_dorsal():
    """small falcate dorsal fin on a hump at s≈0.64"""
    NS = 14; secs = []; spans = []
    s0 = 0.64; base_x = 0.5 - s0
    for i in range(NS):
        t = i / (NS - 1)
        chord = 0.075 * (1 - t) ** 0.9 + 0.002
        h = 0.026 * t
        back = 0.035 * t ** 1.4
        thick = 0.007 * (1 - t) + 0.0006
        zbase = interp(TOP_KEYS, s0) + interp(ZC_KEYS, s0) - 0.004
        ring = []
        for (c, th, u) in airfoil(chord, thick, n=16):
            ring.append((base_x + 0.035 - back - c, th, zbase + h - 0.006 * (u - 0.5) ** 2))
        secs.append(ring); spans.append(t)
    v, f, _ = loft(secs, spans)
    n = len(secs[0]); c1 = len(v); v.append(tuple(np.mean(np.array(secs[-1]), axis=0)))
    for j in range(n): f.append((c1, (NS - 1) * n + (j + 1) % n, (NS - 1) * n + j))
    f = [tuple(reversed(q)) for q in f]
    uv0 = [(s0, 0.0) for _ in v]
    return v, f, uv0

def make_tubercles():
    """knobs on the rostrum, jaw rim and chin (each a squashed sphere)"""
    rnd = np.random.RandomState(7)
    spots = []
    for k in range(9): spots.append((0.012 + 0.016 * k, 0.0, 1.0))                        # median row
    for side in (-1, 1):
        for k in range(10): spots.append((0.02 + 0.017 * k + rnd.rand() * 0.004, side * (0.42 + 0.03 * rnd.randn()), 0.9))   # rows left/right of the ridge
        for k in range(9): spots.append((0.03 + 0.022 * k + rnd.rand() * 0.005, side * (1.05 + 0.04 * rnd.randn()), 0.85))  # upper lip
        for k in range(7): spots.append((0.02 + 0.02 * k + rnd.rand() * 0.005, side * (2.2 + 0.1 * rnd.randn()), 1.0))      # lower jaw / chin
    V = []; F = []; U = []
    for (s, th, sc) in spots:
        p, _, _ = body_point(s, th); p2, _, _ = body_point(s, th + 0.01); p3, _, _ = body_point(s + 0.004, th)
        P = Vector(p); tu = (Vector(p2) - P).normalized(); tv = (Vector(p3) - P).normalized(); nrm = tu.cross(tv).normalized()
        if nrm.dot(P - Vector((p[0], 0, interp(ZC_KEYS, s)))) < 0: nrm = -nrm
        r = (0.0048 + 0.0018 * rnd.rand()) * sc
        base = len(V); NU, NV = 10, 6
        for a in range(NV + 1):
            la = (a / NV) * math.pi * 0.5     # hemisphere
            for b in range(NU):
                lo = 2 * math.pi * b / NU
                q = P + (tu * math.cos(lo) + tv * math.sin(lo)) * (r * math.cos(la)) + nrm * (r * 0.62 * math.sin(la) - 0.0006)
                V.append(tuple(q)); U.append((s, th / (2 * math.pi) % 1.0))
        for a in range(NV):
            for b in range(NU):
                i0 = base + a * NU + b; i1 = base + a * NU + (b + 1) % NU; i2 = base + (a + 1) * NU + (b + 1) % NU; i3 = base + (a + 1) * NU + b
                F.append((i0, i1, i2, i3))
    return V, F, U

def build_mesh(name, verts, faces, uv0, uv1=None, smooth=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces); me.update()
    l0 = me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        for li in poly.loop_indices: l0.data[li].uv = uv0[me.loops[li].vertex_index]
    if uv1 is not None:
        l1 = me.uv_layers.new(name='UVGroove')
        for poly in me.polygons:
            for li in poly.loop_indices: l1.data[li].uv = uv1[me.loops[li].vertex_index]
    for p in me.polygons: p.use_smooth = smooth
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob)
    return ob

scene = bpy.context.scene
bv, bf, buv0, buv1, SEGS = make_body()
def merge(V, F, U0, U1, v, f, u0, u1=None):
    off = len(V); V += v; F += [tuple(i + off for i in q) for q in f]; U0 += u0; U1 += (u1 if u1 is not None else [(0.0, 0.0)] * len(v))
for side in (1, -1):
    v, f, u = make_fluke(side); merge(bv, bf, buv0, buv1, v, f, u)
v, f, u = make_dorsal(); merge(bv, bf, buv0, buv1, v, f, u)
v, f, u = make_tubercles(); merge(bv, bf, buv0, buv1, v, f, u)
body = build_mesh('WhaleBody', bv, bf, buv0, buv1)

SHOULDER_S, SHOULDER_TH = 0.285, 1.92   # behind the jaw hinge, low on the flank
sp, _, _ = body_point(SHOULDER_S, SHOULDER_TH)
for name, side in (('PecL', 1), ('PecR', -1)):
    v, f, u = make_pectoral(side)
    ob = build_mesh(name, v, f, u)
    ob.location = (sp[0], side * abs(sp[1]) * 0.93, sp[2])
    # rest pose: flipper swept back and angled outward/down
    ob.rotation_euler = (side * math.radians(38), math.radians(-28), 0)

# fix normals to point outward
for ob in scene.objects:
    bpy.context.view_layer.objects.active = ob
    bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(ob.data); bm.free()
    ob.data.update()

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_texcoords=True, export_normals=True, export_yup=True, export_apply=False, export_materials='NONE', use_selection=True)
print('exported', OUT, 'verts:', sum(len(o.data.vertices) for o in scene.objects))

if PREVIEW:
    # quick clay preview renders for shape checking (not used by the film)
    import mathutils
    cam_d = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', cam_d); scene.collection.objects.link(cam); scene.camera = cam
    sun_d = bpy.data.lights.new('sun', 'SUN'); sun = bpy.data.objects.new('sun', sun_d); scene.collection.objects.link(sun); sun.rotation_euler = (math.radians(50), 0, math.radians(30)); sun_d.energy = 3
    scene.render.engine = 'BLENDER_WORKBENCH'; scene.display.shading.light = 'MATCAP'; scene.display.shading.show_cavity = True
    scene.render.resolution_x = 1400; scene.render.resolution_y = 700; cam_d.lens = 60
    views = {'side': ((0, -1.9, 0.05), (0, 0, 0)), 'top': ((0, -0.2, 1.9), (0, 0, 0)), 'front34': ((1.3, -1.0, -0.5), (0.1, 0, -0.03)), 'below': ((0.3, -0.6, -1.6), (0.05, 0, 0))}
    for nm, (pos, tgt) in views.items():
        cam.location = pos
        d = Vector(tgt) - Vector(pos); cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(ROOT, 'analysis', 'whale', f'model_{nm}.png'); bpy.ops.render.render(write_still=True)
