"""K3 Dial product reveal - procedural Blender (Cycles) scene.

Everything is built from code: geometry (bmesh), materials, lights, camera and animation.
Usage:
  Blender -b --factory-startup -P src/scene.py -- --shot B --out frames/3d [--frames 100,120 | --range 90-167]
                                                  [--samples 160] [--scale 100] [--save scene.blend]
Each shot is baked and rendered in its own run so motion blur never smears across a cut.
"""
import bpy, bmesh, math, sys, os
from math import sin, cos, pi, radians, exp, sqrt
from mathutils import Vector, Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import timeline as TL
import motion as MO

MM = 0.001
FPS = TL.FPS

# ----------------------------------------------------------------------------- args
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
SHOT = arg("--shot", "E")
OUT = os.path.abspath(arg("--out", os.path.join(HERE, "..", "frames", "3d")))
SAMPLES = int(arg("--samples", "160"))
SCALE = int(arg("--scale", "100"))
SAVE = arg("--save")
PREFIX = arg("--prefix", "")
LSCALE = float(arg("--lscale", "1.0"))
frames_arg, range_arg = arg("--frames"), arg("--range")
f0, f1 = TL.SHOTS[SHOT]
if frames_arg:
    RENDER_FRAMES = [int(x) for x in frames_arg.split(",")]
elif range_arg:
    a, b = range_arg.split("-"); RENDER_FRAMES = list(range(int(a), int(b) + 1))
else:
    RENDER_FRAMES = list(range(f0, f1))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
COLL = scene.collection

# ----------------------------------------------------------------------------- product dimensions (mm)
W, D = 118.0, 42.0
HX, HY = W / 2, D / 2
Z0, Z1 = 1.0, 13.0                 # chassis bottom / top plate
CORNER, CHAMFER = 7.0, 0.9
KEY_X = [-41.8, -22.75, -3.7]
KEY_HALF, KEY_R, KEY_TOP, KEY_TRAVEL = 8.8, 2.4, 4.5, 2.0
POCKET_HALF, POCKET_R, POCKET_DEPTH = 9.25, 2.85, 5.8
DIAL_X, DIAL_R = 35.0, 14.0
RECESS_R, RECESS_DEPTH = 14.7, 1.6
LED_N, LED_RING_R = 21, 17.3
USB_Z = 5.6
DETENT = radians(15.0)

# ----------------------------------------------------------------------------- geometry helpers
def rrect(hx, hy, r, seg=12, side_div=1):
    """Rounded rectangle outline, CCW, constant vertex count for a given seg/side_div."""
    r = max(min(r, hx, hy), 1e-5)
    corners = ((hx - r, hy - r, 0), (-(hx - r), hy - r, 90), (-(hx - r), -(hy - r), 180), (hx - r, -(hy - r), 270))
    pts = []
    for ci, (cx, cy, a0) in enumerate(corners):
        arc = [(cx + r * cos(radians(a0 + 90 * i / seg)), cy + r * sin(radians(a0 + 90 * i / seg))) for i in range(seg + 1)]
        pts += arc
        if side_div > 1:
            nx, ny, na = corners[(ci + 1) % 4]
            q = (nx + r * cos(radians(na)), ny + r * sin(radians(na)))
            p = arc[-1]
            for k in range(1, side_div):
                u = k / side_div
                pts.append((p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u))
    return pts

def circle(r, n=96, phase=0.0):
    return [(r * cos(2 * pi * i / n + phase), r * sin(2 * pi * i / n + phase)) for i in range(n)]

def at_z(pts, z, ox=0.0, oy=0.0):
    return [(x + ox, y + oy, z) for x, y in pts]

def at_y(pts, y, ox=0.0, oz=0.0):
    """Outline in the XZ plane (for parts extruded along Y)."""
    return [(x + ox, y, z + oz) for x, z in pts]

def loft(bm, rings, cap_start=True, cap_end=True, mats=None, cap_mats=(0, 0)):
    vr = [[bm.verts.new(Vector(p) * MM) for p in ring] for ring in rings]
    n = len(vr[0])
    for k in range(len(vr) - 1):
        a, b = vr[k], vr[k + 1]
        for j in range(n):
            f = bm.faces.new((a[j], a[(j + 1) % n], b[(j + 1) % n], b[j]))
            if mats: f.material_index = mats[k]
    if cap_start:
        bm.faces.new(list(reversed(vr[0]))).material_index = cap_mats[0]
    if cap_end:
        bm.faces.new(vr[-1]).material_index = cap_mats[1]
    return vr

def make_obj(name, bm, mats=(), sharp_angle=35.0, parent=None, recalc=True, loc=None):
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    for m in mats: me.materials.append(m)
    if sharp_angle is not None:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=radians(sharp_angle))
    ob = bpy.data.objects.new(name, me)
    COLL.objects.link(ob)
    if parent is not None: ob.parent = parent
    if loc is not None: ob.location = Vector(loc) * MM
    return ob

def empty(name, loc=(0, 0, 0), parent=None):
    ob = bpy.data.objects.new(name, None)
    COLL.objects.link(ob)
    ob.location = Vector(loc) * MM
    if parent is not None: ob.parent = parent
    return ob

# ----------------------------------------------------------------------------- materials
def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    return m, nt, nt.nodes["Principled BSDF"]

def set_in(node, **kw):
    for k, v in kw.items():
        node.inputs[k.replace("_", " ")].default_value = v

def add_micro_bump(nt, bsdf, scale, strength, distance=2e-5, detail=2.0, rough_var=0.0, base_rough=0.4):
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = scale
    noise.inputs["Detail"].default_value = detail
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = strength
    bump.inputs["Distance"].default_value = distance
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    if rough_var:
        n2 = nt.nodes.new("ShaderNodeTexNoise")
        n2.inputs["Scale"].default_value = scale * 0.02
        n2.inputs["Detail"].default_value = 3.0
        nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
        mr = nt.nodes.new("ShaderNodeMapRange")
        mr.inputs["From Min"].default_value = 0.25; mr.inputs["From Max"].default_value = 0.75
        mr.inputs["To Min"].default_value = base_rough - rough_var; mr.inputs["To Max"].default_value = base_rough + rough_var
        nt.links.new(n2.outputs["Fac"], mr.inputs["Value"])
        nt.links.new(mr.outputs["Result"], bsdf.inputs["Roughness"])

def build_materials():
    M = {}
    # bead-blasted, graphite-anodized aluminium
    m, nt, b = new_mat("AnodizedAlu")
    set_in(b, Base_Color=(0.165, 0.172, 0.185, 1), Metallic=1.0, Roughness=0.40)
    add_micro_bump(nt, b, scale=9000.0, strength=0.10, rough_var=0.015, base_rough=0.40)
    M["alu"] = m
    # diamond-cut polished chamfer
    m, nt, b = new_mat("PolishedChamfer")
    set_in(b, Base_Color=(0.80, 0.81, 0.83, 1), Metallic=1.0, Roughness=0.13)
    M["chamfer"] = m
    # natural (silver) anodized aluminium for the cable plug
    m, nt, b = new_mat("AnodizedAluNatural")
    set_in(b, Base_Color=(0.60, 0.61, 0.63, 1), Metallic=1.0, Roughness=0.34)
    add_micro_bump(nt, b, scale=9000.0, strength=0.08, rough_var=0.015, base_rough=0.34)
    M["alu_light"] = m
    # brass (knurl + turned faces)
    m, nt, b = new_mat("Brass")
    set_in(b, Base_Color=(0.90, 0.69, 0.33, 1), Metallic=1.0, Roughness=0.24)
    add_micro_bump(nt, b, scale=5000.0, strength=0.05, rough_var=0.04, base_rough=0.24)
    M["brass"] = m
    # spun brass top: radial anisotropy + fine concentric lathe marks
    m, nt, b = new_mat("BrassSpun")
    set_in(b, Base_Color=(0.90, 0.69, 0.33, 1), Metallic=1.0, Roughness=0.30, Anisotropic=0.88)
    tan = nt.nodes.new("ShaderNodeTangent"); tan.direction_type = 'RADIAL'; tan.axis = 'Z'
    nt.links.new(tan.outputs["Tangent"], b.inputs["Tangent"])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Object"], sep.inputs[0])
    hyp = nt.nodes.new("ShaderNodeVectorMath"); hyp.operation = 'LENGTH'
    cmb = nt.nodes.new("ShaderNodeCombineXYZ")
    nt.links.new(sep.outputs["X"], cmb.inputs["X"]); nt.links.new(sep.outputs["Y"], cmb.inputs["Y"])
    nt.links.new(cmb.outputs[0], hyp.inputs[0])
    noise = nt.nodes.new("ShaderNodeTexNoise"); noise.noise_dimensions = '1D'
    noise.inputs["Scale"].default_value = 14000.0; noise.inputs["Detail"].default_value = 3.0
    nt.links.new(hyp.outputs["Value"], noise.inputs["W"])
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.22; bump.inputs["Distance"].default_value = 1.5e-5
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    M["brass_spun"] = m
    # keycaps: matte charcoal PBT
    m, nt, b = new_mat("KeycapPBT")
    set_in(b, Base_Color=(0.022, 0.023, 0.026, 1), Metallic=0.0, Roughness=0.46)
    b.inputs["Specular IOR Level"].default_value = 0.55
    add_micro_bump(nt, b, scale=7000.0, strength=0.12, rough_var=0.04, base_rough=0.46)
    M["keycap"] = m
    m, nt, b = new_mat("BlackMatte")
    set_in(b, Base_Color=(0.006, 0.006, 0.007, 1), Roughness=0.7)
    M["black"] = m
    m, nt, b = new_mat("Enamel")
    set_in(b, Base_Color=(0.008, 0.008, 0.010, 1), Roughness=0.25)
    M["enamel"] = m
    m, nt, b = new_mat("Steel")
    set_in(b, Base_Color=(0.62, 0.63, 0.65, 1), Metallic=1.0, Roughness=0.22)
    M["steel"] = m
    m, nt, b = new_mat("Rubber")
    set_in(b, Base_Color=(0.012, 0.012, 0.013, 1), Roughness=0.62)
    M["rubber"] = m
    # laser etch
    m, nt, b = new_mat("LaserEtch")
    set_in(b, Base_Color=(0.78, 0.79, 0.80, 1), Metallic=0.2, Roughness=0.6)
    M["etch"] = m
    # LED light guide: brightness driven by per-object colour (animated)
    m, nt, b = new_mat("LightGuide")
    set_in(b, Base_Color=(0.012, 0.011, 0.010, 1), Roughness=0.28)
    oi = nt.nodes.new("ShaderNodeObjectInfo")
    sepc = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(oi.outputs["Color"], sepc.inputs[0])
    mul = nt.nodes.new("ShaderNodeMath"); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 30.0
    nt.links.new(sepc.outputs["Red"], mul.inputs[0])
    b.inputs["Emission Color"].default_value = (1.0, 0.70, 0.40, 1)
    nt.links.new(mul.outputs[0], b.inputs["Emission Strength"])
    M["led"] = m
    # braided cable
    m, nt, b = new_mat("Braid")
    set_in(b, Base_Color=(0.030, 0.031, 0.034, 1), Roughness=0.62)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    mp = nt.nodes.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (420.0, 9.0, 1.0)
    nt.links.new(tc.outputs["UV"], mp.inputs["Vector"])
    w1 = nt.nodes.new("ShaderNodeTexWave"); w1.wave_type = 'BANDS'; w1.bands_direction = 'DIAGONAL'; w1.inputs["Scale"].default_value = 1.0
    nt.links.new(mp.outputs[0], w1.inputs["Vector"])
    mp2 = nt.nodes.new("ShaderNodeMapping"); mp2.inputs["Scale"].default_value = (420.0, -9.0, 1.0)
    nt.links.new(tc.outputs["UV"], mp2.inputs["Vector"])
    w2 = nt.nodes.new("ShaderNodeTexWave"); w2.wave_type = 'BANDS'; w2.bands_direction = 'DIAGONAL'; w2.inputs["Scale"].default_value = 1.0
    nt.links.new(mp2.outputs[0], w2.inputs["Vector"])
    mx = nt.nodes.new("ShaderNodeMath"); mx.operation = 'MAXIMUM'
    nt.links.new(w1.outputs["Fac"], mx.inputs[0]); nt.links.new(w2.outputs["Fac"], mx.inputs[1])
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.6; bump.inputs["Distance"].default_value = 1.5e-4
    nt.links.new(mx.outputs[0], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    M["braid"] = m
    # studio floor: dark, softly glossy sweep
    m, nt, b = new_mat("Floor")
    set_in(b, Base_Color=(0.020, 0.0205, 0.022, 1), Roughness=0.5)
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 9.0; n2.inputs["Detail"].default_value = 3.0
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.3; mr.inputs["From Max"].default_value = 0.7
    mr.inputs["To Min"].default_value = 0.47; mr.inputs["To Max"].default_value = 0.53
    nt.links.new(n2.outputs["Fac"], mr.inputs["Value"]); nt.links.new(mr.outputs["Result"], b.inputs["Roughness"])
    n3 = nt.nodes.new("ShaderNodeTexNoise"); n3.inputs["Scale"].default_value = 6000.0; n3.inputs["Detail"].default_value = 2.0
    nt.links.new(tc.outputs["Object"], n3.inputs["Vector"])
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.06; bump.inputs["Distance"].default_value = 2e-5
    nt.links.new(n3.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    M["floor"] = m
    # reflection card: only seen by glossy rays (a bounce card lying on the sweep), soft-edged
    m, nt, b = new_mat("Card")
    out = nt.nodes["Material Output"]
    em = nt.nodes.new("ShaderNodeEmission")
    oi = nt.nodes.new("ShaderNodeObjectInfo")
    sepc = nt.nodes.new("ShaderNodeSeparateColor"); nt.links.new(oi.outputs["Color"], sepc.inputs[0])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sx = nt.nodes.new("ShaderNodeSeparateXYZ"); nt.links.new(tc.outputs["Generated"], sx.inputs[0])
    def edge(sock):
        a = nt.nodes.new("ShaderNodeMath"); a.operation = 'SUBTRACT'; a.inputs[1].default_value = 0.5; nt.links.new(sock, a.inputs[0])
        ab = nt.nodes.new("ShaderNodeMath"); ab.operation = 'ABSOLUTE'; nt.links.new(a.outputs[0], ab.inputs[0])
        mr = nt.nodes.new("ShaderNodeMapRange"); mr.interpolation_type = 'SMOOTHERSTEP'
        mr.inputs["From Min"].default_value = 0.5; mr.inputs["From Max"].default_value = 0.05
        mr.inputs["To Min"].default_value = 0.0; mr.inputs["To Max"].default_value = 1.0
        nt.links.new(ab.outputs[0], mr.inputs["Value"])
        return mr.outputs["Result"]
    m1 = nt.nodes.new("ShaderNodeMath"); m1.operation = 'MULTIPLY'
    nt.links.new(edge(sx.outputs["X"]), m1.inputs[0]); nt.links.new(edge(sx.outputs["Y"]), m1.inputs[1])
    m2 = nt.nodes.new("ShaderNodeMath"); m2.operation = 'MULTIPLY'
    nt.links.new(m1.outputs[0], m2.inputs[0]); nt.links.new(sepc.outputs["Red"], m2.inputs[1])
    nt.links.new(m2.outputs[0], em.inputs["Strength"])
    nt.links.new(em.outputs[0], out.inputs["Surface"])
    M["card"] = m
    return M

# ----------------------------------------------------------------------------- product
def build_chassis(M, root):
    bm = bmesh.new()
    f = 0.7
    loft(bm, [
        at_z(rrect(HX - f, HY - f, CORNER - f, 16), Z0),
        at_z(rrect(HX, HY, CORNER, 16), Z0 + f),
        at_z(rrect(HX, HY, CORNER, 16), Z1 - CHAMFER),
        at_z(rrect(HX - CHAMFER, HY - CHAMFER, CORNER - CHAMFER, 16), Z1),
    ], mats=[0, 0, 1])
    body = make_obj("Chassis", bm, [M["alu"], M["chamfer"]], parent=root)

    cb = bmesh.new()
    for kx in KEY_X:
        loft(cb, [at_z(rrect(POCKET_HALF, POCKET_HALF, POCKET_R, 12), Z1 - POCKET_DEPTH, kx),
                  at_z(rrect(POCKET_HALF, POCKET_HALF, POCKET_R, 12), Z1 + 2.0, kx)])
    loft(cb, [at_z(circle(RECESS_R, 128), Z1 - RECESS_DEPTH, DIAL_X), at_z(circle(RECESS_R, 128), Z1 + 2.0, DIAL_X)])
    loft(cb, [at_z(circle(4.0, 48), Z1 - 6.0, DIAL_X), at_z(circle(4.0, 48), Z1 - RECESS_DEPTH + 0.5, DIAL_X)])
    usb = rrect(4.46, 1.64, 1.63, 10)
    loft(cb, [at_y(usb, HY - 8.0, 0, USB_Z), at_y(usb, HY + 2.0, 0, USB_Z)])
    cutter = make_obj("Cutter", cb, [M["alu"]], parent=root)
    cutter.hide_render = True

    mod = body.modifiers.new("cut", 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.solver = 'EXACT'; mod.object = cutter
    bev = body.modifiers.new("bevel", 'BEVEL')
    bev.width = 0.16 * MM; bev.segments = 3; bev.limit_method = 'ANGLE'; bev.angle_limit = radians(38); bev.harden_normals = False
    wn = body.modifiers.new("wn", 'WEIGHTED_NORMAL'); wn.keep_sharp = False; wn.weight = 60; wn.mode = 'FACE_AREA'
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(body.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = body.data
    body.modifiers.clear()
    body.data = me
    bpy.data.meshes.remove(old)
    bpy.data.objects.remove(cutter)
    print("chassis verts", len(me.vertices), "faces", len(me.polygons))

    # black pocket floors
    fb = bmesh.new()
    for kx in KEY_X:
        loft(fb, [at_z(rrect(POCKET_HALF - 0.02, POCKET_HALF - 0.02, POCKET_R, 8), Z1 - POCKET_DEPTH + 0.03, kx)], cap_start=False)
    make_obj("PocketFloors", fb, [M["black"]], parent=root, recalc=False)

    # rubber feet
    for sx in (-1, 1):
        for sy in (-1, 1):
            b2 = bmesh.new()
            loft(b2, [at_z(circle(3.2, 32), 0.0), at_z(circle(3.4, 32), 0.3), at_z(circle(3.4, 32), Z0 + 0.3)])
            make_obj("Foot", b2, [M["rubber"]], parent=root, loc=(sx * (HX - 11), sy * (HY - 9), 0))
    return body

def build_keys(M, root):
    keys, rings = [], []
    for i, kx in enumerate(KEY_X):
        bm = bmesh.new()
        seg, sd = 8, 8
        rs = [at_z(rrect(KEY_HALF, KEY_HALF, KEY_R, seg, sd), -3.4),
              at_z(rrect(KEY_HALF, KEY_HALF, KEY_R, seg, sd), 0.8)]
        top_half, fil = 8.3, 0.75
        for k in range(0, 7):
            ph = radians(90 * k / 6)
            h = top_half - fil * (1 - cos(ph))
            rs.append(at_z(rrect(h, h, KEY_R - (KEY_HALF - h), seg, sd), KEY_TOP - fil + fil * sin(ph)))
        inner = top_half - fil
        base = rrect(inner, inner, KEY_R - (KEY_HALF - inner), seg, sd)
        dish = 0.42
        for s in (0.93, 0.84, 0.72, 0.58, 0.44, 0.30, 0.17, 0.07):
            rs.append([(x * s, y * s, KEY_TOP - dish * max(0.0, 1 - (x * x + y * y) * s * s / (inner * inner)) ** 1.5) for x, y in base])
        loft(bm, rs)
        key = make_obj(f"Key{i}", bm, [M["keycap"]], sharp_angle=50, parent=root, loc=(kx, 0, Z1))
        keys.append(key)
        # hairline light-guide ring flush with the plate around each key
        rb = bmesh.new()
        a, b = POCKET_HALF + 0.6, POCKET_HALF + 0.92
        loft(rb, [at_z(rrect(a, a, POCKET_R + 0.6, 12, 4), Z1 + 0.012, kx), at_z(rrect(b, b, POCKET_R + 0.92, 12, 4), Z1 + 0.012, kx)],
             cap_start=False, cap_end=False)
        ring = make_obj(f"KeyRing{i}", rb, [M["led"]], parent=root, recalc=False)
        ring.color = (0, 0, 0, 1)
        rings.append(ring)
    return keys, rings

def build_knob(M, root):
    piv = empty("KnobPivot", (DIAL_X, 0, Z1), root)
    bm = bmesh.new()
    N, ROWS = 160, 16
    R_HI, R_LO = DIAL_R, DIAL_R - 0.36
    dth = 2 * pi / N
    dz = DIAL_R * dth
    zk0 = 1.5
    zk1 = zk0 + ROWS * dz

    def ring(r, z, mat=0):
        return [bm.verts.new(Vector((r * cos(dth * i), r * sin(dth * i), z)) * MM) for i in range(N)]

    def bridge(a, b, mat=0, smooth=True):
        for j in range(N):
            f = bm.faces.new((a[j], a[(j + 1) % N], b[(j + 1) % N], b[j]))
            f.material_index = mat; f.smooth = smooth

    def cyl(r, th, z):
        return bm.verts.new(Vector((r * cos(th), r * sin(th), z)) * MM)

    # lower smooth skirt (sits in the recess)
    prof_low = [(12.0, -1.2), (13.55, -1.2), (13.75, -1.0), (13.75, 0.75), (R_LO - 0.05, zk0 - 0.05)]
    prev = None
    low_rings = []
    for r, z in prof_low:
        cur = ring(r, z)
        if prev: bridge(prev, cur)
        prev = cur; low_rings.append(cur)
    bm.faces.new(list(reversed(low_rings[0])))
    # knurl lattice: truncated diamond pyramids, cut along both helices.
    # lattice point (i, j): (i + j) even -> groove crossing (low); odd -> diamond centre (high, flat-topped)
    rows = [[cyl(R_LO, dth * i, zk0 + j * dz) for i in range(N)] for j in range(ROWS + 1)]
    bridge(prev, rows[0], smooth=False)
    E_TOP = 0.24
    def flat(vs):
        f = bm.faces.new(vs); f.smooth = False
    for j in range(ROWS + 1):
        for i in range(N):
            if (i + j) % 2 == 0: continue
            Lf, Rt = rows[j][(i - 1) % N], rows[j][(i + 1) % N]
            Dn = rows[j - 1][i] if j > 0 else None
            Up = rows[j + 1][i] if j < ROWS else None
            if Dn is None or Up is None:          # half diamonds at the band ends stay low: knurl runs out into the chamfer
                V = rows[j][i]
                if Up is not None: flat((V, Rt, Up)); flat((V, Up, Lf))
                if Dn is not None: flat((V, Lf, Dn)); flat((V, Dn, Rt))
                continue
            th, z = dth * i, zk0 + j * dz
            pD = cyl(R_HI, th, z - E_TOP * dz); pU = cyl(R_HI, th, z + E_TOP * dz)
            pR = cyl(R_HI, th + E_TOP * dth, z); pL = cyl(R_HI, th - E_TOP * dth, z)
            flat((Dn, Rt, pR, pD)); flat((Rt, Up, pU, pR)); flat((Up, Lf, pL, pU)); flat((Lf, Dn, pD, pL))
            flat((pD, pR, pU, pL))
    # interior high lattice verts were replaced by the flat tops; drop the unused ones
    for j in range(1, ROWS):
        for i in range(N):
            if (i + j) % 2 == 1: bm.verts.remove(rows[j][i])
    for i in range(N):
        pass
    # upper shoulder, polished chamfer, top land, step, spun dish
    prof_top = [(R_LO - 0.05, zk1 + 0.05, 0), (13.75, zk1 + 0.75, 0), (13.75, zk1 + 1.15, 0), (13.0, zk1 + 1.9, 0), (11.9, zk1 + 1.9, 0),
                (11.72, zk1 + 1.82, 0), (11.66, zk1 + 1.55, 0), (11.5, zk1 + 1.46, 1)]
    prev = rows[-1]
    first = True
    for r, z, mat in prof_top:
        cur = ring(r, z)
        bridge(prev, cur, mat=mat, smooth=not first)
        first = False
        prev = cur
    ztop = zk1 + 1.46
    for s in (0.86, 0.70, 0.54, 0.38, 0.22, 0.09):
        cur = ring(11.5 * s, ztop - 0.16 * (1 - s * s))
        bridge(prev, cur, mat=1)
        prev = cur
    fcap = bm.faces.new(prev); fcap.material_index = 1; fcap.smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new("Knob")
    bm.to_mesh(me); bm.free()
    me.materials.append(M["brass"]); me.materials.append(M["brass_spun"])
    me.set_sharp_from_angle(angle=radians(32))
    knob = bpy.data.objects.new("Knob", me); COLL.objects.link(knob); knob.parent = piv
    # indicator: black enamel inlay dot
    ib = bmesh.new()
    loft(ib, [at_z(circle(0.85, 32), ztop - 0.1), at_z(circle(0.85, 32), ztop - 0.045)])
    make_obj("KnobDot", ib, [M["enamel"]], parent=piv, loc=(0, 8.4, 0))
    # LED dots around the encoder (270 degree arc, open towards the user)
    leds = []
    for i in range(LED_N):
        a = radians(225.0 - 270.0 * i / (LED_N - 1))
        lb = bmesh.new()
        loft(lb, [at_z(circle(0.5, 20), Z1 + 0.012)], cap_start=False)
        led = make_obj(f"Led{i:02d}", lb, [M["led"]], parent=root, recalc=False,
                       loc=(DIAL_X + LED_RING_R * cos(a), LED_RING_R * sin(a), 0))
        led.color = (0, 0, 0, 1)
        leds.append(led)
    return piv, leds

def build_usb(M, root):
    bm = bmesh.new()
    inner = rrect(4.17, 1.28, 1.27, 10); outer = rrect(4.43, 1.61, 1.60, 10)
    loft(bm, [at_y(inner, HY - 7.6, 0, USB_Z), at_y(inner, HY - 0.45, 0, USB_Z), at_y(outer, HY - 0.3, 0, USB_Z), at_y(outer, HY - 0.9, 0, USB_Z)],
         cap_start=False, cap_end=False)
    make_obj("UsbShell", bm, [M["steel"]], parent=root)
    b2 = bmesh.new()
    loft(b2, [at_y(inner, HY - 7.55, 0, USB_Z)], cap_start=False)
    make_obj("UsbBack", b2, [M["black"]], parent=root, recalc=False)
    b3 = bmesh.new()
    tongue = rrect(3.35, 0.35, 0.12, 4)
    loft(b3, [at_y(tongue, HY - 7.5, 0, USB_Z), at_y(tongue, HY - 1.6, 0, USB_Z)])
    make_obj("UsbTongue", b3, [M["black"]], parent=root)

def build_plug(M):
    piv = empty("PlugPivot", (0, 0, 0))
    bm = bmesh.new()
    so = rrect(4.12, 1.20, 1.19, 10); si = rrect(3.85, 0.93, 0.92, 10); st = rrect(3.98, 1.06, 1.05, 10)
    loft(bm, [at_y(so, 6.8), at_y(so, 0.22), at_y(st, 0.0), at_y(si, 0.1), at_y(si, 5.5)], cap_start=False, mats=[0, 0, 0, 1], cap_mats=(0, 1))
    make_obj("PlugShell", bm, [M["steel"], M["black"]], parent=piv)
    b2 = bmesh.new()
    def body(h, y): return at_y(rrect(6.1 - h, 3.3 - h, 3.05 - h, 12), y)
    loft(b2, [body(0.5, 6.7), body(0.0, 7.2), body(0.0, 21.6), body(0.5, 22.1)], mats=[1, 0, 1])
    make_obj("PlugBody", b2, [M["alu_light"], M["chamfer"]], parent=piv)
    b3 = bmesh.new()
    rs = []
    for k in range(0, 13):
        u = k / 12
        r = 2.95 - 0.75 * u + (0.12 if k % 2 == 1 else 0.0)
        rs.append(at_y(circle(r, 32), 22.0 + 9.0 * u))
    loft(b3, rs)
    make_obj("PlugRelief", b3, [M["rubber"]], parent=piv, sharp_angle=60)
    # braided cable: droops to the desk and trails away
    cu = bpy.data.curves.new("Cable", 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.9 * MM; cu.bevel_resolution = 6; cu.resolution_u = 48
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER')
    pts = [((0, 29.0, 0), (0, 12, 0)), ((6, 62, -3.2), (9, 16, -1.2)), ((48, 118, -3.7), (26, 18, 0)), ((170, 150, -3.7), (50, 0, 0)), ((420, 80, -3.7), (60, -30, 0))]
    sp.bezier_points.add(len(pts) - 1)
    for bp, (p, h) in zip(sp.bezier_points, pts):
        bp.co = Vector(p) * MM
        bp.handle_left = (Vector(p) - Vector(h)) * MM
        bp.handle_right = (Vector(p) + Vector(h)) * MM
    cab = bpy.data.objects.new("Cable", cu); COLL.objects.link(cab); cab.parent = piv
    cu.materials.append(M["braid"])
    return piv

def build_etch(M, root):
    font_path = os.path.join(HERE, "..", "fonts", "inter-tight-500.ttf")
    cu = bpy.data.curves.new("Etch", 'FONT')
    cu.body = "K3"
    if os.path.exists(font_path):
        cu.font = bpy.data.fonts.load(font_path)
    cu.size = 3.3 * MM
    cu.align_x = 'LEFT'
    ob = bpy.data.objects.new("Etch", cu); COLL.objects.link(ob); ob.parent = root
    ob.location = Vector((-HX + 8.6, -HY + 4.3, Z1 + 0.012)) * MM
    cu.materials.append(M["etch"])
    return ob

def build_floor(M):
    bm = bmesh.new()
    s = 4000.0
    loft(bm, [[(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)]], cap_start=False)
    return make_obj("Floor", bm, [M["floor"]], recalc=False, sharp_angle=None)

# ----------------------------------------------------------------------------- build
M = build_materials()
PROD = bpy.data.collections.new("Product"); scene.collection.children.link(PROD)
ENV = bpy.data.collections.new("Env"); scene.collection.children.link(ENV)
COLL = PROD
root = empty("K3")
build_chassis(M, root)
keys, key_rings = build_keys(M, root)
knob_piv, leds = build_knob(M, root)
build_usb(M, root)
build_etch(M, root)
plug = build_plug(M)
COLL = ENV
build_floor(M)
COLL = scene.collection

CARDS = []
for i in range(MO.N_CARDS):
    cbm = bmesh.new()
    loft(cbm, [[(-0.5, -0.5, 0), (0.5, -0.5, 0), (0.5, 0.5, 0), (-0.5, 0.5, 0)]], cap_start=False)
    card = make_obj(f"Card{i}", cbm, [M["card"]], recalc=False, sharp_angle=None)
    card.visible_camera = False; card.visible_diffuse = False; card.visible_shadow = False
    card.visible_transmission = False; card.visible_volume_scatter = False
    card.color = (0, 0, 0, 1)
    card.rotation_mode = 'QUATERNION'
    CARDS.append(card)

# lights (pool) + camera
LIGHTS = []
for i in range(MO.N_LIGHTS):
    ld = bpy.data.lights.new(f"L{i}", 'AREA'); ld.shape = 'RECTANGLE'
    lo = bpy.data.objects.new(f"L{i}", ld); COLL.objects.link(lo)
    lo.rotation_mode = 'QUATERNION'
    LIGHTS.append(lo)
cam_data = bpy.data.cameras.new("Cam")
cam = bpy.data.objects.new("Cam", cam_data); COLL.objects.link(cam)
cam.rotation_mode = 'QUATERNION'
cam_data.sensor_width = 36.0
cam_data.clip_start = 0.002; cam_data.clip_end = 20.0
cam_data.dof.use_dof = True
cam_data.dof.aperture_blades = 9
scene.camera = cam

world = bpy.data.worlds.new("World"); scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.02, 0.022, 0.026, 1)
bg.inputs["Strength"].default_value = 0.06

# ----------------------------------------------------------------------------- bake animation for this shot
def look_quat(pos, tgt, roll=0.0):
    d = (Vector(tgt) - Vector(pos)).normalized()
    q = d.to_track_quat('-Z', 'Y')
    if roll:
        q = q @ Quaternion((0, 0, 1), roll)
    return q

_prev_q = {}
def set_quat(ob, q, f):
    p = _prev_q.get(ob.name)
    if p is not None and p.dot(q) < 0:
        q = -q
    _prev_q[ob.name] = q.copy()
    ob.rotation_quaternion = q
    ob.keyframe_insert("rotation_quaternion", frame=f)

bpy.context.preferences.edit.keyframe_new_interpolation_type = 'LINEAR'
knob_piv.rotation_mode = 'XYZ'
shot_fn = MO.SHOT_FUNCS[SHOT]
for f in range(f0 - 2, f1 + 2):
    t = f / FPS
    st = shot_fn(t)
    # mechanics
    for i, key in enumerate(keys):
        key.location.z = (Z1 - st["key_depth"][i]) * MM
        key.keyframe_insert("location", frame=f)
        g = st["key_glow"][i]
        key_rings[i].color = (g, g, g, 1); key_rings[i].keyframe_insert("color", frame=f)
    knob_piv.rotation_euler = (0, 0, st["dial_angle"])
    knob_piv.keyframe_insert("rotation_euler", frame=f)
    for i, led in enumerate(leds):
        g = st["leds"][i]
        led.color = (g, g, g, 1); led.keyframe_insert("color", frame=f)
    root.location = Vector(st.get("device_off", (0, 0, 0))) * MM
    root.keyframe_insert("location", frame=f)
    py = st.get("plug")
    plug.location = Vector(py if py is not None else (0, 0, -500.0)) * MM
    plug.keyframe_insert("location", frame=f)
    # camera
    c = st["cam"]
    cam.location = Vector(c["pos"]) * MM; cam.keyframe_insert("location", frame=f)
    set_quat(cam, look_quat(c["pos"], c["tgt"], c.get("roll", 0.0)), f)
    cam_data.lens = c["lens"]; cam_data.keyframe_insert("lens", frame=f)
    cam_data.shift_y = c.get("shift_y", 0.0); cam_data.keyframe_insert("shift_y", frame=f)
    cam_data.shift_x = c.get("shift_x", 0.0); cam_data.keyframe_insert("shift_x", frame=f)
    focus = c.get("focus", c["tgt"])
    view = (Vector(c["tgt"]) - Vector(c["pos"])).normalized()
    cam_data.dof.focus_distance = max(0.01, (Vector(focus) - Vector(c["pos"])).dot(view) * MM)
    cam_data.dof.keyframe_insert("focus_distance", frame=f)
    cam_data.dof.aperture_fstop = c.get("fstop", 8.0); cam_data.dof.keyframe_insert("aperture_fstop", frame=f)
    # reflection cards
    for i, card in enumerate(CARDS):
        C = st["cards"][i] if i < len(st.get("cards", [])) else None
        if C is None:
            card.color = (0, 0, 0, 1); card.scale = (0.001, 0.001, 0.001); card.location = (0, 0, -1.0)
        else:
            card.location = Vector(C["pos"]) * MM
            card.scale = (C["size"][0], C["size"][1], 1.0)
            card.rotation_quaternion = look_quat(C["pos"], C["tgt"]) if "tgt" in C else Quaternion()
            card.color = (C["power"], C["power"], C["power"], 1)
        for prop in ("location", "scale", "rotation_quaternion", "color"):
            card.keyframe_insert(prop, frame=f)
    # lights
    for i, lo in enumerate(LIGHTS):
        L = st["lights"][i] if i < len(st["lights"]) else None
        if L is None:
            lo.data.energy = 0.0
        else:
            lo.location = Vector(L["pos"]) * MM
            set_quat(lo, look_quat(L["pos"], L["tgt"], L.get("roll", 0.0)), f)
            lo.data.size = L["size"][0] * MM; lo.data.size_y = L["size"][1] * MM
            lo.data.energy = L["power"] * LSCALE * MO.LIGHT_SCALE
            lo.data.color = L.get("color", (1, 1, 1))
            lo.data.spread = radians(L.get("spread", 180.0))
            link = L.get("link")
            lo.light_linking.receiver_collection = PROD if link == "product" else ENV if link == "floor" else None
            lo.keyframe_insert("location", frame=f)
            lo.data.keyframe_insert("size", frame=f); lo.data.keyframe_insert("size_y", frame=f)
            lo.data.keyframe_insert("color", frame=f)
        lo.data.keyframe_insert("energy", frame=f)

# ----------------------------------------------------------------------------- render settings
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for d in prefs.devices:
    d.use = (d.type == 'METAL')
cy = scene.cycles
cy.device = 'GPU'
cy.samples = SAMPLES
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.012
cy.use_denoising = True
cy.denoiser = 'OPENIMAGEDENOISE'
cy.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
try: cy.denoising_prefilter = 'ACCURATE'
except Exception as e: print(e)
try: cy.denoising_use_gpu = True
except Exception as e: print(e)
cy.max_bounces = 8; cy.diffuse_bounces = 3; cy.glossy_bounces = 6; cy.transmission_bounces = 2
cy.caustics_reflective = False; cy.caustics_refractive = False
cy.sample_clamp_indirect = 6.0
cy.filter_width = 1.5
scene.render.use_motion_blur = True
scene.render.motion_blur_shutter = 0.5
scene.render.use_persistent_data = True
scene.render.resolution_x = 1920; scene.render.resolution_y = 1080; scene.render.resolution_percentage = SCALE
scene.render.fps = FPS
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'
scene.render.image_settings.color_depth = '16'
scene.render.image_settings.compression = 15
scene.render.film_transparent = False
try:
    scene.view_settings.view_transform = 'AgX'
except Exception as e:
    print("view transform:", e)
for look in ('AgX - Medium High Contrast', 'Medium High Contrast'):
    try:
        scene.view_settings.look = look; break
    except Exception as e:
        pass
print("VIEW", scene.view_settings.view_transform, "| LOOK", scene.view_settings.look)
scene.view_settings.exposure = MO.EXPOSURE.get(SHOT, 0.0)

# compositor: restrained bloom on speculars/LEDs only (no lens distortion / dispersion: no 2D warps)
try:
    tree = bpy.data.node_groups.new("Comp", "CompositorNodeTree")
    tree.interface.new_socket(name="Image", in_out='OUTPUT', socket_type='NodeSocketColor')
    rl = tree.nodes.new("CompositorNodeRLayers"); rl.scene = scene
    gl = tree.nodes.new("CompositorNodeGlare")
    gl.inputs["Type"].default_value = 'Bloom'
    gl.inputs["Threshold"].default_value = 2.4
    gl.inputs["Smoothness"].default_value = 0.6
    gl.inputs["Strength"].default_value = 0.30
    gl.inputs["Size"].default_value = 0.52
    out = tree.nodes.new("NodeGroupOutput")
    tree.links.new(rl.outputs["Image"], gl.inputs["Image"])
    tree.links.new(gl.outputs["Image"], out.inputs["Image"])
    scene.compositing_node_group = tree
    scene.render.use_compositing = True
except Exception as e:
    print("COMPOSITOR SETUP FAILED:", repr(e))

if SAVE:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(SAVE))

os.makedirs(OUT, exist_ok=True)
import time
for f in RENDER_FRAMES:
    path = os.path.join(OUT, f"{PREFIX}{f:04d}.png")
    if os.path.exists(path) and "--force" not in argv:
        continue
    t0 = time.time()
    scene.frame_set(f)
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print(f"RENDERED {f} in {time.time() - t0:.1f}s", flush=True)
