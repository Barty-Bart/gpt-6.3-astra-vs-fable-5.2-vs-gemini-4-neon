# Claymation reef + clay fish for scene `fisha` (film time ~74.3 s → 80.7 s).
# Everything is modelled procedurally here (no external assets) and rendered with EEVEE to
#   layers/fisha/clay/f_%05d.png   (global film frame numbers, 24 fps)
#
#   Blender --background --factory-startup --python blender/fisha_clay.py -- [--from F] [--to F] [--frames a,b,c] [--scale 1.0] [--samples 32] [--out DIR]
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Euler, noise

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
def arg(name, default=None):
    return argv[argv.index(name) + 1] if name in argv else default
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = arg('--out', os.path.join(ROOT, 'layers', 'fisha', 'clay'))
F0, F1 = int(arg('--from', 1783)), int(arg('--to', 1937))
FRAMES = [int(x) for x in arg('--frames').split(',')] if arg('--frames') else list(range(F0, F1 + 1))
SCALE = float(arg('--scale', 1.0)); SAMPLES = int(arg('--samples', 32))
FPS = 24.0
R = random.Random(4)

# ----------------------------------------------------------------------------- scene / render setup
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
for eng in ('BLENDER_EEVEE', 'BLENDER_EEVEE_NEXT'):
    try: scene.render.engine = eng; break
    except Exception: pass
scene.render.resolution_x = int(1920 * SCALE); scene.render.resolution_y = int(1080 * SCALE); scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'PNG'; scene.render.image_settings.color_mode = 'RGB'; scene.render.image_settings.compression = 30
scene.render.fps = 24
scene.view_settings.view_transform = 'Standard'
try: scene.view_settings.look = 'None'
except Exception: pass
ee = scene.eevee
for k, v in dict(taa_render_samples=SAMPLES, use_raytracing=True, use_shadows=True, use_gtao=True, bokeh_max_size=100.0, use_bokeh_jittered=False,
                 shadow_ray_count=2, shadow_step_count=6, use_volumetric_shadows=False).items():
    try: setattr(ee, k, v)
    except Exception: pass
try: ee.ray_tracing_options.resolution_scale = '2'
except Exception: pass
world = bpy.data.worlds.new('W'); scene.world = world; world.use_nodes = True
bg = world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.03, 0.26, 0.30, 1); bg.inputs[1].default_value = 0.4

WATER = (0.008, 0.160, 0.190)   # linear haze colour (teal)

def lin(hexstr):
    h = hexstr.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)

_mats = {}
def clay(name, hexcol, rough=0.62, bump=0.22, sss=0.18, mottle=0.10, haze=True, finger=26.0, emit=0.0):
    """Plasticine material: mottled albedo, fingerprint/noise bump, soft subsurface, distance haze toward water colour."""
    if name in _mats: return _mats[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N): N.remove(n)
    out = N.new('ShaderNodeOutputMaterial'); p = N.new('ShaderNodeBsdfPrincipled')
    col = lin(hexcol)
    tc = N.new('ShaderNodeTexCoord')
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 3.5; n1.inputs['Detail'].default_value = 3
    L.new(tc.outputs['Object'], n1.inputs['Vector'])
    mixc = N.new('ShaderNodeMix'); mixc.data_type = 'RGBA'; mixc.blend_type = 'MULTIPLY'
    mixc.inputs[6].default_value = (*col, 1)
    ramp = N.new('ShaderNodeValToRGB'); ramp.color_ramp.elements[0].color = (1 - mottle * 3, 1 - mottle * 3, 1 - mottle * 3.4, 1); ramp.color_ramp.elements[1].color = (1 + mottle, 1 + mottle, 1 + mottle, 1)
    L.new(n1.outputs['Fac'], ramp.inputs['Fac']); L.new(ramp.outputs['Color'], mixc.inputs[7]); mixc.inputs[0].default_value = 1.0
    L.new(mixc.outputs[2], p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough
    for key, val in (('Subsurface Weight', sss), ('Subsurface Scale', 0.25), ('Coat Weight', 0.06), ('Coat Roughness', 0.35), ('Specular IOR Level', 0.45)):
        if key in p.inputs: p.inputs[key].default_value = val
    if 'Subsurface Radius' in p.inputs: p.inputs['Subsurface Radius'].default_value = (1.0, 0.45, 0.25)
    # bump: thumb-smear waves + fine grain
    wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.inputs['Scale'].default_value = finger; wv.inputs['Distortion'].default_value = 9.0; wv.inputs['Detail'].default_value = 1.5; wv.inputs['Detail Scale'].default_value = 1.2
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 9.0; n2.inputs['Detail'].default_value = 5
    L.new(tc.outputs['Object'], wv.inputs['Vector']); L.new(tc.outputs['Object'], n2.inputs['Vector'])
    add = N.new('ShaderNodeMath'); add.operation = 'ADD'; mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = 0.35
    L.new(wv.outputs['Fac'], mul.inputs[0]); L.new(mul.outputs[0], add.inputs[0]); L.new(n2.outputs['Fac'], add.inputs[1])
    bmp = N.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = bump; bmp.inputs['Distance'].default_value = 0.05
    L.new(add.outputs[0], bmp.inputs['Height']); L.new(bmp.outputs['Normal'], p.inputs['Normal'])
    if emit > 0:
        p.inputs['Emission Color'].default_value = (*col, 1); p.inputs['Emission Strength'].default_value = emit
    if haze:
        geo = N.new('ShaderNodeNewGeometry'); sepy = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sepy.inputs[0])
        mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 2.5; mr.inputs['From Max'].default_value = 26.0
        mr.inputs['To Min'].default_value = 0.0; mr.inputs['To Max'].default_value = 0.9
        L.new(sepy.outputs['Y'], mr.inputs['Value'])
        em = N.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*WATER, 1); em.inputs['Strength'].default_value = 1.0
        ms = N.new('ShaderNodeMixShader'); L.new(mr.outputs['Result'], ms.inputs['Fac']); L.new(p.outputs['BSDF'], ms.inputs[1]); L.new(em.outputs['Emission'], ms.inputs[2])
        L.new(ms.outputs['Shader'], out.inputs['Surface'])
    else:
        L.new(p.outputs['BSDF'], out.inputs['Surface'])
    _mats[name] = m
    return m

def glossy(name, hexcol, rough=0.12):
    m = bpy.data.materials.new(name); m.use_nodes = True; p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = (*lin(hexcol), 1); p.inputs['Roughness'].default_value = rough
    if 'Coat Weight' in p.inputs: p.inputs['Coat Weight'].default_value = 0.6
    return m

col_main = bpy.data.collections.new('main'); scene.collection.children.link(col_main)
def link(o, parent=None):
    col_main.objects.link(o)
    if parent is not None: o.parent = parent
    return o

def smooth(o, levels=0):
    for poly in o.data.polygons: poly.use_smooth = True
    if levels:
        md = o.modifiers.new('sub', 'SUBSURF'); md.levels = levels; md.render_levels = levels
    return o

def blob(name, loc=(0, 0, 0), scale=(1, 1, 1), mat=None, lump=0.06, freq=1.6, subdiv=4, parent=None, rot=(0, 0, 0), seed=0.0):
    """Lumpy hand-rolled ball of clay."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        n = noise.noise(Vector(v.co) * freq + Vector((seed, seed * 1.7, seed * 0.3)))
        v.co *= 1.0 + lump * n
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); o.location = loc; o.scale = scale; o.rotation_euler = Euler(rot)
    if mat: me.materials.append(mat)
    smooth(o); return link(o, parent)

def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None); o.location = loc; return link(o, parent)

def tube(name, pts, radii, mat, parent=None, res=10, caps=True):
    """Rolled clay sausage along a polyline (Bezier-smoothed), with per-point radius."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.0; cu.bevel_resolution = 4; cu.resolution_u = res; cu.use_fill_caps = caps
    sp = cu.splines.new('NURBS'); sp.points.add(len(pts) - 1)
    for i, (p, r) in enumerate(zip(pts, radii)):
        sp.points[i].co = (p[0], p[1], p[2], 1); sp.points[i].radius = r
    sp.use_endpoint_u = True; sp.order_u = min(4, len(pts))
    o = bpy.data.objects.new(name, cu); cu.materials.append(mat); return link(o, parent)

def branch_coral(name, loc, mat, tipmat=None, height=2.2, levels=4, spread=0.75, r0=0.13, seed=1, flat=0.35, parent=None, tipr=0.0):
    rr = random.Random(seed)
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 1.0; cu.bevel_resolution = 3; cu.resolution_u = 6; cu.use_fill_caps = True
    tips = []
    def grow(p, d, length, r, lvl):
        q = p + d * length
        sp = cu.splines.new('POLY'); sp.points.add(2)
        mid = (p + q) / 2 + Vector((rr.uniform(-.08, .08), rr.uniform(-.05, .05), rr.uniform(-.05, .05))) * length
        sp.points[0].co = (*p, 1); sp.points[1].co = (*mid, 1); sp.points[2].co = (*q, 1)
        sp.points[0].radius = r; sp.points[1].radius = r * 0.88; sp.points[2].radius = r * 0.74
        if lvl >= levels: tips.append(q); return
        for k in range(2 if rr.random() < 0.75 else 3):
            ang = rr.uniform(0.35, 0.95) * spread * (1 if k % 2 == 0 else -1) + rr.uniform(-.2, .2)
            d2 = Vector((d.x * math.cos(ang) - d.z * math.sin(ang), d.y + rr.uniform(-flat, flat), d.x * math.sin(ang) + d.z * math.cos(ang))).normalized()
            d2.z = abs(d2.z) * 0.8 + 0.2; d2.normalize()
            grow(q, d2, length * rr.uniform(0.62, 0.8), r * 0.74, lvl + 1)
    grow(Vector((0, 0, 0)), Vector((rr.uniform(-.15, .15), 0, 1)).normalized(), height * 0.38, r0, 1)
    o = bpy.data.objects.new(name, cu); cu.materials.append(mat); o.location = loc; link(o, parent)
    if tipmat and tipr > 0:
        me = bpy.data.meshes.new(name + '_tips'); bm = bmesh.new()
        for q in tips:
            mtx = bmesh.ops.create_icosphere(bm, subdivisions=2, radius=tipr)
            bmesh.ops.translate(bm, verts=mtx['verts'], vec=q)
        bm.to_mesh(me); bm.free(); t = bpy.data.objects.new(name + '_tips', me); me.materials.append(tipmat); smooth(t); link(t, o)
    return o

def tube_sponge(name, loc, mat, inner, h=1.6, r=0.38, tilt=(0, 0), parent=None, seed=0):
    """Open clay tube with a rolled lip."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    segs, rings = 20, 8
    vs = []
    for j in range(rings + 1):
        v = j / rings; rad = r * (0.72 + 0.34 * v ** 1.5) * (1 + 0.04 * math.sin(v * 9 + seed))
        ring = [bm.verts.new((rad * math.cos(2 * math.pi * i / segs) * (1 + 0.06 * math.sin(i * 1.3 + seed)), rad * math.sin(2 * math.pi * i / segs), v * h + 0.05 * math.sin(i * 0.9 + seed) * v)) for i in range(segs)]
        vs.append(ring)
    inner_rings = []
    for j in range(rings, rings - 4, -1):   # inside wall going down
        v = j / rings; rad = r * (0.72 + 0.34 * v ** 1.5) * 0.74
        inner_rings.append([bm.verts.new((rad * math.cos(2 * math.pi * i / segs), rad * math.sin(2 * math.pi * i / segs), v * h - 0.03)) for i in range(segs)])
    allr = vs + inner_rings
    for a, b in zip(allr[:-1], allr[1:]):
        for i in range(segs): bm.faces.new((a[i], a[(i + 1) % segs], b[(i + 1) % segs], b[i]))
    bm.faces.new(list(reversed(inner_rings[-1]))); bm.faces.new(vs[0])
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); me.materials.append(mat); me.materials.append(inner)
    for poly in me.polygons:
        if poly.index >= segs * rings + segs * 2: poly.material_index = 1
    o.location = loc; o.rotation_euler = Euler((tilt[0], tilt[1], seed)); smooth(o, 1); return link(o, parent)

def ribbon(name, loc, mat, length=4.0, width=0.28, bend=0.9, phase=0.0, lean=0.2, parent=None, thick=0.05, twist=0.6):
    """Kelp blade: tapered, wavy clay strip."""
    me = bpy.data.meshes.new(name); bm = bmesh.new(); n = 18; rows = []
    for i in range(n + 1):
        u = i / n; w = width * (0.5 + 0.8 * math.sin(math.pi * min(1, u * 1.1))) * (1 - u ** 2.2) + 0.004
        cx = lean * u * length + bend * math.sin(u * 2.6 + phase) * u; cz = u * length; a = twist * math.sin(u * 3 + phase)
        dx, dy = math.cos(a) * w, math.sin(a) * w
        rows.append([bm.verts.new((cx - dx, -dy - thick, cz)), bm.verts.new((cx + dx, dy - thick, cz)), bm.verts.new((cx + dx, dy + thick, cz)), bm.verts.new((cx - dx, -dy + thick, cz))])
    for a, b in zip(rows[:-1], rows[1:]):
        for k in range(4): bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
    bm.faces.new(rows[0]); bm.faces.new(list(reversed(rows[-1])))
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); me.materials.append(mat); o.location = loc; smooth(o, 1); return link(o, parent)

def rock(name, loc, scale, mat, seed=0):
    return blob(name, loc, scale, mat, lump=0.28, freq=0.9, subdiv=4, seed=seed)

# ----------------------------------------------------------------------------- materials
M = dict(
    orange=clay('orange', '#F8680A', sss=0.10, mottle=0.05, rough=0.5, emit=0.10), orange_d=clay('orange_d', '#EC5408', sss=0.10, rough=0.5), fin=clay('fin', '#FF9426', sss=0.05, finger=40, bump=0.5, rough=0.5, emit=0.30, mottle=0.03),
    lip=clay('lip', '#F0541A'), white=glossy('eyewhite', '#F4EEDC', 0.25), black=glossy('black', '#120C10', 0.08), mouth=clay('mouth', '#5A1622', haze=False),
    purple=clay('purple', '#6E36B0'), purple_l=clay('purple_l', '#9458D0'), purple_d=clay('purple_d', '#4A2A6C'), magenta=clay('magenta', '#C2307E'), pinktube=clay('pinktube', '#C4409A'),
    coral_o=clay('coral_o', '#DC6218'), coral_r=clay('coral_r', '#C82C50'), cream=clay('cream', '#E9DCC8'), rock=clay('rock', '#77706B', bump=0.5, mottle=0.15), rock_d=clay('rock_d', '#585560', bump=0.5),
    kelp=clay('kelp', '#237A3E'), kelp_d=clay('kelp_d', '#17583A'), sand=clay('sand', '#B9A882', bump=0.35, finger=6, mottle=0.08), yellow=clay('yellow', '#E6AC28', sss=0.3), red=clay('red', '#E2452E'),
    jelly=clay('jelly', '#EE8FCB', sss=0.5, rough=0.5), jelly_d=clay('jelly_d', '#D774BC', sss=0.5), jelly2=clay('jelly2', '#9A6CC8', sss=0.5),
    bluefish=clay('bluefish', '#1A7CD0'), purplefish=clay('purplefish', '#5A4690'), star=clay('star', '#E87830'), pinkfish=clay('pinkfish', '#E0509A'),
)

# ----------------------------------------------------------------------------- hero fish
fish = empty('fish')
body = blob('body', (0, 0, 0), (1.22, 0.95, 0.98), M['orange'], lump=0.035, freq=1.3, subdiv=5, parent=fish)
# tail: stalk + two heart lobes on a pivot
tail = empty('tail', (-1.12, 0, 0.05), fish)
blob('stalk', (-0.08, 0, 0), (0.30, 0.20, 0.24), M['orange'], lump=0.05, parent=tail)
blob('lobeU', (-0.55, 0, 0.36), (0.50, 0.19, 0.54), M['orange_d'], lump=0.10, freq=1.8, parent=tail, rot=(0, 0.35, 0), seed=3)
blob('lobeL', (-0.52, 0, -0.38), (0.48, 0.19, 0.52), M['orange_d'], lump=0.10, freq=1.8, parent=tail, rot=(0, -0.35, 0), seed=7)
# dorsal comb: overlapping pinched lumps
for i in range(7):
    u = i / 6; ang = math.radians(118 - 86 * u)
    x, z = 1.20 * math.cos(ang), 0.96 * math.sin(ang)
    s = 0.17 + 0.15 * math.sin(math.pi * (0.15 + 0.8 * u))
    blob(f'dorsal{i}', (x - 0.10, 0, z + 0.02), (s * 1.3, 0.14, s * 1.1), M['orange_d'], lump=0.12, freq=2.2, parent=fish, rot=(0, -0.5 + 0.5 * u, 0), seed=i * 2.1)
# pelvic ridge
for i in range(4):
    blob(f'pelvic{i}', (-0.55 + i * 0.17, 0, -0.86 + 0.05 * i), (0.13, 0.10, 0.16), M['orange_d'], lump=0.1, parent=fish, seed=i)
# pectoral fins (pivot at the shoulder)
fins = []
for side in (-1, 1):
    pv = empty(f'finpivot{side}', (0.12, side * 0.90, -0.10), fish)
    blob(f'fin{side}', (-0.58, side * 0.26, -0.03), (0.66, 0.22, 0.35), M['fin'], lump=0.05, freq=2.0, parent=pv, seed=side)
    fins.append((pv, side))
# eyes
eyes = []
for side in (-1, 1):
    ev = empty(f'eye{side}', (0.70, side * 0.56, 0.20), fish)
    blob(f'socket{side}', (0.0, 0.0, 0), (0.376, 0.376, 0.376), M['black'], lump=0, parent=ev, subdiv=4)
    blob(f'white{side}', (0.035, side * 0.035, -0.008), (0.368, 0.368, 0.368), M['white'], lump=0, parent=ev, subdiv=5)
    pup = empty(f'puppivot{side}', (0.04, side * 0.04, -0.01), ev)
    blob(f'pupil{side}', (0.0, side * 0.338, 0.0), (0.105, 0.075, 0.105), M['black'], lump=0, parent=pup, subdiv=4)
    blob(f'glint{side}', (0.045, side * 0.398, 0.05), (0.028, 0.02, 0.028), M['white'], lump=0, parent=pup, subdiv=3)
    lid = blob(f'lid{side}', (0.04, side * 0.04, -0.01), (0.40, 0.40, 0.40), M['orange'], lump=0, parent=ev, subdiv=4)
    brow = tube(f'brow{side}', [(0.30, side * 0.02, 0.36), (0.16, side * 0.26, 0.47), (-0.16, side * 0.36, 0.42)], [0.055, 0.09, 0.055], M['orange_d'], parent=ev)
    eyes.append(dict(root=ev, pup=pup, lid=lid, brow=brow, side=side))
# puckered lips: two rolled rings + dark throat
mouthp = empty('mouth', (1.16, 0, -0.26), fish)
def ring(name, r, thick, mat, parent, loc=(0, 0, 0)):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); segs, tsegs = 24, 10
    for i in range(segs):
        a0 = 2 * math.pi * i / segs
        for j in range(tsegs):
            b0 = 2 * math.pi * j / tsegs; rr = r + thick * math.cos(b0)
            bm.verts.new((thick * math.sin(b0), rr * math.cos(a0), rr * math.sin(a0)))
    bm.verts.ensure_lookup_table()
    for i in range(segs):
        for j in range(tsegs):
            a = i * tsegs + j; b = i * tsegs + (j + 1) % tsegs; c = ((i + 1) % segs) * tsegs + (j + 1) % tsegs; d = ((i + 1) % segs) * tsegs + j
            bm.faces.new((bm.verts[a], bm.verts[b], bm.verts[c], bm.verts[d]))
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); me.materials.append(mat); o.location = loc; smooth(o); return link(o, parent)
lips = ring('lips', 0.16, 0.078, M['lip'], mouthp)
throat = blob('throat', (-0.05, 0, 0), (0.05, 0.16, 0.16), M['mouth'], lump=0, parent=mouthp, subdiv=3)

# ----------------------------------------------------------------------------- set dressing
# ground + backdrop
me = bpy.data.meshes.new('floor'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=60, y_segments=40, size=1.0)
for v in bm.verts:
    v.co.x = v.co.x * 46 + 6; v.co.y = v.co.y * 24 + 12
    v.co.z = -3.45 + 0.22 * noise.noise(Vector((v.co.x * 0.35, v.co.y * 0.35, 0))) + 0.012 * max(0, v.co.y - 4) ** 1.5
bm.to_mesh(me); bm.free(); floor = bpy.data.objects.new('floor', me); me.materials.append(M['sand']); smooth(floor); link(floor)

def backdrop():
    m = bpy.data.materials.new('backdrop'); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; L = nt.links
    for n in list(N): N.remove(n)
    out = N.new('ShaderNodeOutputMaterial'); em = N.new('ShaderNodeEmission')
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sep.inputs[0])
    ramp = N.new('ShaderNodeValToRGB'); e = ramp.color_ramp.elements
    e[0].position = 0.0; e[0].color = (*lin('#1F8A8C'), 1); e[1].position = 1.0; e[1].color = (*lin('#065062'), 1)
    e2 = ramp.color_ramp.elements.new(0.42); e2.color = (*lin('#0E707C'), 1)
    L.new(sep.outputs['Z'], ramp.inputs['Fac'])
    # vertical light shafts: noise stretched along Z
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (34, 1, 0.5); L.new(tc.outputs['Generated'], mp.inputs[0])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 1.0; nz.inputs['Detail'].default_value = 2; L.new(mp.outputs[0], nz.inputs['Vector'])
    r2 = N.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position = 0.42; r2.color_ramp.elements[0].color = (0.84, 0.84, 0.84, 1); r2.color_ramp.elements[1].position = 0.75; r2.color_ramp.elements[1].color = (1.22, 1.22, 1.22, 1)
    L.new(nz.outputs['Fac'], r2.inputs['Fac'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = 1.0
    L.new(ramp.outputs['Color'], mx.inputs[6]); L.new(r2.outputs['Color'], mx.inputs[7]); L.new(mx.outputs[2], em.inputs['Color']); L.new(em.outputs[0], out.inputs[0])
    me = bpy.data.meshes.new('backdrop'); bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=1.0); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('backdrop', me); me.materials.append(m); o.scale = (70, 26, 1); o.rotation_euler = Euler((math.pi / 2, 0, 0)); o.location = (6, 38, 6); link(o)
backdrop()

FLOOR = -3.3
def scatter_reef():
    rr = random.Random(11)
    # rocks (mid + far)
    for i in range(14):
        x = rr.uniform(-9, 24); y = rr.uniform(2.5, 20); s = rr.uniform(0.6, 1.3)
        rock(f'rock{i}', (x, y, FLOOR + 0.25 * s), (s * 1.5, s, s * rr.uniform(0.55, 0.9)), M['rock'] if rr.random() < 0.7 else M['rock_d'], seed=i * 3.3)
    # tall grey pillar rocks far (silhouettes)
    for i in range(7):
        x = rr.uniform(-10, 26); y = rr.uniform(16, 26); s = rr.uniform(1.2, 2.2)
        rock(f'pillar{i}', (x, y, FLOOR + 1.8 * s), (s, s, s * 2.4), M['rock_d'], seed=50 + i)
    # purple tube sponge clusters
    k = 0
    for cx, cy in [(-5.2, 2.6), (-2.2, 5.0), (2.8, 1.6), (6.4, 3.4), (9.6, 1.8), (13.5, 4.5), (17.0, 2.2), (0.6, 9.0), (8.0, 9.5), (15.0, 10.0), (20.5, 6.0), (-7.5, 8.0)]:
        for j in range(rr.randint(3, 5)):
            h = rr.uniform(0.9, 2.0); m = rr.choice([M['purple'], M['purple'], M['purple_l'], M['magenta']])
            tube_sponge(f'sponge{k}', (cx + rr.uniform(-.7, .7), cy + rr.uniform(-.5, .5), FLOOR - 0.1), m, M['purple_d'], h=h, r=rr.uniform(0.26, 0.42), tilt=(rr.uniform(-.3, .3), rr.uniform(-.35, .35)), seed=k); k += 1
    # big tilted pink tubes
    for i, (x, y, h, ty) in enumerate([(4.9, 4.2, 3.2, -0.5), (11.6, 5.2, 3.6, -0.45), (18.4, 5.0, 3.0, 0.4), (-3.5, 7.5, 3.0, 0.35), (8.4, 6.6, 2.6, 0.3)]):
        tube_sponge(f'pinktube{i}', (x, y, FLOOR - 0.2), M['pinktube'], M['purple_d'], h=h, r=0.5, tilt=(0.1, ty), seed=i + 30)
    # branching corals
    specs = [(M['coral_o'], None, 0), (M['coral_r'], M['cream'], 0.085), (M['purple'], M['cream'], 0.09), (M['coral_o'], None, 0), (M['magenta'], None, 0), (M['purple'], None, 0), (M['coral_r'], None, 0)]
    for i in range(58):
        x = rr.uniform(-9, 24); y = rr.choice([rr.uniform(0.9, 3.0), rr.uniform(3, 9), rr.uniform(3, 9), rr.uniform(9, 18)])
        mat, tipm, tipr = rr.choice(specs)
        branch_coral(f'coral{i}', (x, y, FLOOR), mat, tipm, height=rr.uniform(1.8, 3.4), levels=rr.choice([3, 4, 4]), r0=rr.uniform(0.10, 0.16), seed=100 + i, tipr=tipr)
    # yellow far corals (soft clumps)
    for i in range(5):
        x = rr.uniform(-8, 24); y = rr.uniform(14, 22)
        branch_coral(f'ycoral{i}', (x, y, FLOOR + rr.uniform(0.5, 2.5)), M['yellow'], M['yellow'], height=rr.uniform(2.5, 4), levels=4, r0=0.2, seed=300 + i, tipr=0.22)
    # kelp blades: background sprays + big foreground blades (very out of focus)
    for i in range(40):
        x = rr.uniform(-10, 24); y = rr.uniform(1.0, 14)
        ribbon(f'kelp{i}', (x, y, FLOOR - 0.1), M['kelp'] if rr.random() < 0.6 else M['kelp_d'], length=rr.uniform(2.0, 4.2), width=rr.uniform(0.10, 0.18), bend=rr.uniform(-1, 1), phase=rr.uniform(0, 6), lean=rr.uniform(-.3, .3))
    for i in range(18):
        x = rr.uniform(-9, 22); y = rr.uniform(-3.6, -1.0)
        ribbon(f'fgkelp{i}', (x, y, FLOOR - 0.6), M['kelp'], length=rr.uniform(1.3, 2.5), width=rr.uniform(0.08, 0.14), bend=rr.uniform(-1.2, 1.2), phase=rr.uniform(0, 6), lean=rr.uniform(-.5, .5))
    # foreground reef strip (bottom of frame): sponges, twig corals with pearl tips, starfish
    for i in range(22):
        x = -8.5 + i * 1.45 + rr.uniform(-.5, .5); y = rr.uniform(-3.4, -0.8)
        c = rr.random()
        if c < 0.38:
            for j in range(3): tube_sponge(f'fgsp{i}_{j}', (x + rr.uniform(-.45, .45), y + rr.uniform(-.3, .3), FLOOR - 0.5), rr.choice([M['purple'], M['purple_l'], M['magenta'], M['pinktube']]), M['purple_d'], h=rr.uniform(0.9, 1.5), r=rr.uniform(0.24, 0.36), tilt=(rr.uniform(-.3, .3), rr.uniform(-.4, .4)), seed=i * 7 + j)
        elif c < 0.8:
            mat, tipm, tipr = rr.choice(specs)
            branch_coral(f'fgcoral{i}', (x, y, FLOOR - 0.5), mat, tipm, height=rr.uniform(1.6, 2.6), levels=4, r0=0.11, seed=500 + i, tipr=tipr)
        else:
            rock(f'fgrock{i}', (x, y, FLOOR - 0.2), (1.1, 0.8, 0.6), M['rock'], seed=i)
    for i, (x, y) in enumerate([(-6.2, -1.6), (4.0, -1.2), (12.5, -1.8)]):
        st = empty(f'star{i}', (x, y, FLOOR + 0.42))
        for a in range(5):
            ang = a * 2 * math.pi / 5 + i
            blob(f'star{i}_{a}', (0.28 * math.cos(ang), 0, 0.28 * math.sin(ang)), (0.34, 0.12, 0.13), M['star'], lump=0.1, parent=st, rot=(0, -ang, 0))
        st.rotation_euler = Euler((-1.0, 0, 0.3))
scatter_reef()

def make_seahorse(name, loc, scale=1.0, face=1):
    root = empty(name, loc); root.scale = (scale * face, scale, scale)
    pts = [(0.20, 0, 1.25), (-0.02, 0, 1.0), (0.10, 0, 0.55), (0.22, 0, 0.1), (0.02, 0, -0.40), (-0.05, 0, -0.85), (-0.30, 0, -1.08), (-0.52, 0, -0.86), (-0.36, 0, -0.62), (-0.22, 0, -0.76)]
    rad = [0.19, 0.24, 0.34, 0.33, 0.22, 0.15, 0.12, 0.10, 0.085, 0.07]
    tube(name + '_body', pts, rad, M['yellow'], parent=root)
    blob(name + '_head', (0.28, 0, 1.40), (0.34, 0.27, 0.30), M['yellow'], lump=0.05, parent=root)
    tube(name + '_snout', [(0.50, 0, 1.36), (0.78, 0, 1.30), (0.98, 0, 1.28)], [0.12, 0.085, 0.08], M['yellow'], parent=root)
    blob(name + '_nose', (1.02, 0, 1.28), (0.10, 0.10, 0.10), M['red'], lump=0.05, parent=root)
    for s in (-1, 1):
        blob(name + f'_eye{s}', (0.33, s * 0.22, 1.47), (0.13, 0.09, 0.13), glossy(name + f'_eyem{s}', '#4A2060', 0.1), lump=0, parent=root)
        blob(name + f'_gl{s}', (0.37, s * 0.29, 1.52), (0.03, 0.03, 0.03), M['white'], lump=0, parent=root, subdiv=2)
    for i in range(3): blob(name + f'_crest{i}', (0.12 - i * 0.14, 0, 1.68 - i * 0.05), (0.09, 0.07, 0.12), M['yellow'], lump=0.1, parent=root)
    for i in range(8):   # pearl studs down the back
        u = i / 7; blob(name + f'_dot{i}', (-0.34 + 0.2 * u * u + 0.12 * math.sin(u * 3), -0.12, 0.85 - 1.25 * u), (0.05, 0.05, 0.05), M['cream'], lump=0, parent=root, subdiv=2)
    return root
sea_a = make_seahorse('seaA', (3.25, 0.3, -1.1), 0.78, face=-1)
sea_b = make_seahorse('seaB', (9.4, 3.0, -0.3), 0.85, face=-1)
sea_c = make_seahorse('seaC', (30, 12, 0.1), 0.9, face=-1)

def make_jelly(name, loc, mat, mat_d, s=1.0):
    root = empty(name, loc); root.scale = (s, s, s)
    bell = empty(name + '_bell', (0, 0, 0), root)
    me = bpy.data.meshes.new(name + '_dome'); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=20, radius=1.0)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.25], context='VERTS')
    for v in bm.verts:
        a = math.atan2(v.co.y, v.co.x); low = max(0.0, 0.55 - v.co.z)
        k = 1.0 + 0.16 * low * math.cos(a * 8)            # scalloped lobes
        v.co.x *= k * (1 + 0.25 * low); v.co.y *= k * (1 + 0.25 * low); v.co.z = v.co.z * 0.78
    bm.to_mesh(me); bm.free(); dome = bpy.data.objects.new(name + '_dome', me); me.materials.append(mat)
    md = dome.modifiers.new('sol', 'SOLIDIFY'); md.thickness = 0.12; smooth(dome, 1); link(dome, bell)
    for i in range(8):   # frilly skirt lumps
        a = i * math.pi / 4; blob(name + f'_fr{i}', (0.95 * math.cos(a), 0.95 * math.sin(a), -0.22), (0.33, 0.33, 0.20), mat_d, lump=0.1, parent=bell, seed=i)
    for sgn in (-1, 1):
        blob(name + f'_eye{sgn}', (0.33 * sgn, -0.93, 0.18), (0.06, 0.05, 0.07), M['black'], lump=0, parent=bell, subdiv=3)
    tents = []
    rr = random.Random(hash(name) % 1000)
    for i in range(9):
        a = i * 2 * math.pi / 9 + 0.2; rad0 = 0.55
        pts = [(rad0 * math.cos(a) * (1 - 0.3 * u) + 0.22 * math.sin(u * 7 + i), rad0 * math.sin(a) * (1 - 0.3 * u), -0.15 - u * rr.uniform(2.6, 4.0)) for u in [j / 9 for j in range(10)]]
        tents.append(tube(name + f'_t{i}', pts, [0.11 - 0.007 * j for j in range(10)], mat if i % 2 else mat_d, parent=root))
    return dict(root=root, bell=bell, tents=tents)
jelly1 = make_jelly('jelly1', (8.3, 4.4, 1.0), M['jelly'], M['jelly_d'], 1.1)
jelly2 = make_jelly('jelly2', (12.5, 9.0, 4.2), M['jelly2'], M['jelly2'], 1.5)
jelly3 = make_jelly('jelly3', (10.6, 6.5, 3.4), M['jelly'], M['jelly_d'], 1.1)

def small_fish(name, loc, mat, s=0.3, face=1):
    root = empty(name, loc); root.scale = (s * face, s, s)
    blob(name + '_b', (0, 0, 0), (1.0, 0.4, 0.62), mat, lump=0.05, parent=root, subdiv=3)
    blob(name + '_t', (-1.15, 0, 0), (0.4, 0.14, 0.62), mat, lump=0.1, parent=root, subdiv=3)
    blob(name + '_e', (0.55, -0.34, 0.14), (0.16, 0.1, 0.16), M['white'], lump=0, parent=root, subdiv=2)
    return root
bgfish = []
rr = random.Random(21)
for i in range(46):    # far purple schools (soft silhouettes), a few vivid blue ones mid-distance
    cx = rr.choice([2.0, 7.5, 12.0, 17.0, 22.0]); x = cx + rr.gauss(0, 1.6); y = rr.uniform(13, 22); z = rr.uniform(1.2, 5.0)
    bgfish.append((small_fish(f'pf{i}', (x, y, z), M['purplefish'], s=rr.uniform(0.3, 0.5), face=-1), rr.uniform(0.1, 0.3), rr.random() * 6))
for i in range(14):
    x = rr.uniform(-6, 22); y = rr.uniform(5, 11); z = rr.uniform(-0.8, 2.6)
    bgfish.append((small_fish(f'bf{i}', (x, y, z), M['bluefish'], s=rr.uniform(0.22, 0.34), face=rr.choice([-1, 1])), rr.uniform(0.15, 0.4), rr.random() * 6))
pink_fish = small_fish('pinkfish', (6.0, -0.9, -1.2), M['pinkfish'], s=0.34, face=1)
for i in range(10):    # spiky yellow puff balls drifting far back
    x = rr.uniform(-6, 24); y = rr.uniform(9, 20); z = rr.uniform(1.5, 6)
    pb = blob(f'puff{i}', (x, y, z), (0.24, 0.24, 0.24), M['yellow'], lump=0.45, freq=3.2, subdiv=3, seed=i)

# ----------------------------------------------------------------------------- lights + camera
def light(kind, name, loc, energy, color, rot=None, size=None, angle=None):
    l = bpy.data.lights.new(name, kind); l.energy = energy; l.color = color
    if size is not None: l.size = size
    if angle is not None: l.angle = angle
    o = bpy.data.objects.new(name, l); o.location = loc
    if rot: o.rotation_euler = Euler(rot)
    link(o); return o
light('SUN', 'key', (0, 0, 10), 4.2, (1.0, 0.95, 0.86), rot=(math.radians(42), math.radians(-24), 0), angle=math.radians(10))
light('SUN', 'fill2', (0, 0, 10), 0.55, (0.85, 0.95, 1.0), rot=(math.radians(80), 0, math.radians(-25)), angle=math.radians(30))
fill = light('AREA', 'fill', (-4, -9, 1.5), 260, (0.55, 0.9, 1.0), rot=(math.radians(84), 0, math.radians(-22)), size=10)
rim = light('AREA', 'rim', (3, 7, 6.5), 900, (0.8, 1.0, 0.95), rot=(math.radians(-55), 0, math.radians(8)), size=8)
camd = bpy.data.cameras.new('cam'); cam = bpy.data.objects.new('cam', camd); link(cam); scene.camera = cam
camd.lens = 50; camd.sensor_width = 36; camd.clip_start = 0.1; camd.clip_end = 200
camd.dof.use_dof = True; camd.dof.aperture_fstop = 0.2; camd.dof.aperture_blades = 0
focus = empty('focus'); camd.dof.focus_object = focus

# ----------------------------------------------------------------------------- choreography
def lerp(a, b, k): return a + (b - a) * k
def ss(a, b, x):
    k = max(0.0, min(1.0, (x - a) / (b - a))); return k * k * (3 - 2 * k)
def track(keys, t):
    if t <= keys[0][0]: return keys[0][1]
    if t >= keys[-1][0]: return keys[-1][1]
    for (t0, v0), (t1, v1) in zip(keys[:-1], keys[1:]):
        if t <= t1:
            k = (t - t0) / (t1 - t0); k = k * k * (3 - 2 * k); return v0 + (v1 - v0) * k
def pose_frame(f):
    """2-3 pulldown stop-motion cadence measured in the reference: new poses on frames ≡ 0 or 3 (mod 5)."""
    m = f % 5; return f - m + (3 if m >= 3 else 0)

YAW = [(74.3, 0), (75.40, 0), (75.62, -22), (75.83, -58), (76.0, -84), (76.9, -72), (77.08, -45), (77.29, -12), (77.5, 0), (78.2, 6), (78.75, 20), (79.2, 8), (79.6, 0), (81, 0)]
FX = [(74.3, 0.0), (75.3, 0.35), (76.0, 2.4), (77.3, 4.2), (79.3, 5.6), (81, 6.3)]          # fish swims right…
FZ = [(74.3, 0.0), (75.3, -0.05), (76.0, 0.75), (76.9, 0.65), (77.5, 0.15), (79.0, 0.0), (81, 0.1)]
# where the fish sits in frame (fraction of width / height, y down) and camera distance
SX = [(74.3, 0.50), (75.1, 0.405), (75.6, 0.40), (76.0, 0.365), (76.6, 0.36), (77.1, 0.39), (77.4, 0.425), (78.5, 0.43), (79.4, 0.425), (81, 0.42)]
SY = [(74.3, 0.48), (75.1, 0.50), (76.0, 0.44), (76.6, 0.47), (77.1, 0.54), (77.5, 0.585), (78.6, 0.575), (79.4, 0.555), (81, 0.55)]
DIST = [(74.3, 14.4), (75.4, 13.8), (76.0, 12.6), (76.9, 11.6), (77.3, 10.4), (78.2, 9.6), (79.0, 10.0), (79.6, 10.9), (81, 11.4)]
BLINKS = [(1824, 1826), (1903, 1905)]
SEAX = [(74.3, 3.25), (76.5, 3.25), (77.5, 3.4), (78.4, 4.4), (79.3, 6.3), (80.7, 7.4)]

def apply(f):
    t = f / FPS; pf = pose_frame(f); tp = pf / FPS
    yaw = math.radians(track(YAW, tp))
    fx, fz = track(FX, tp), track(FZ, tp) + 0.07 * math.sin(tp * 2.3)
    fish.location = (fx, 0, fz)
    fish.rotation_euler = Euler((0.05 * math.sin(tp * 1.7), -0.06 + 0.05 * math.sin(tp * 2.1 + 1), yaw))
    jr = random.Random(pf * 7919)
    body.scale = (1.22 * (1 + jr.uniform(-.012, .012)), 0.95 * (1 + jr.uniform(-.012, .012)), 0.98 * (1 + jr.uniform(-.012, .012)))
    body.rotation_euler = Euler((jr.uniform(-.02, .02), jr.uniform(-.02, .02), jr.uniform(-.02, .02)))
    wag = math.sin(tp * 9.5)
    tail.rotation_euler = Euler((0, 0, 0.42 * wag))
    for pv, side in fins:
        pv.rotation_euler = Euler((side * (0.35 + 0.30 * math.sin(tp * 7.0 + (0 if side < 0 else 1.2))), 0.12 * math.sin(tp * 7 + 0.5), side * (-0.42 - 0.25 * math.sin(tp * 7.0) - 0.75 * ss(-20, -70, math.degrees(yaw)))))
    blink = any(a <= f < b for a, b in BLINKS)
    front = ss(-20, -70, math.degrees(yaw))  # 0 = profile, 1 = facing camera
    for e in eyes:
        e['lid'].scale = (0.40, 0.40, 0.40) if blink else (0.001, 0.001, 0.001)
        # pupils look toward the lens, drifting a little
        e['pup'].rotation_euler = Euler((e['side'] * (-0.22 + 0.2 * front), 0, -e['side'] * (0.50 + 0.72 * front + 0.10 * math.sin(tp * 0.9))))
        e['brow'].location = (0, 0, 0.03 * math.sin(tp * 1.1) + 0.05 * front)
    # mouth: tight pucker in profile, surprised "O" while facing the camera
    o = ss(75.55, 75.9, tp) * (1 - ss(77.0, 77.3, tp))
    mouthp.scale = (lerp(2.6, 1.5, o), lerp(0.72, 1.55, o), lerp(0.95, 1.5, o))
    mouthp.location = (1.16 + 0.03 * o, 0, -0.26 - 0.04 * o)
    # supporting cast (also on the stop-motion cadence)
    sea_a.rotation_euler = Euler((0, 0.12 * math.sin(tp * 2.0), 0.25 * math.sin(tp * 1.1))); sea_a.location = (track(SEAX, tp), track([(74.3, 0.3), (76.4, 0.3), (77.2, 1.35), (81, 1.35)], tp), track([(74.3, -1.1), (76.5, -1.1), (77.5, fz - 0.75), (79.3, fz - 0.35), (81, fz - 0.3)], tp) + 0.10 * math.sin(tp * 1.6))
    sea_a.scale = (0.78 * (1 if tp > 77.0 else -1), 0.78, 0.78)
    sea_b.rotation_euler = Euler((0, 0.12 * math.sin(tp * 1.7 + 1), 0.4 + 0.2 * math.sin(tp * 0.9))); sea_b.location = (9.4, 3.0, -0.3 + 0.12 * math.sin(tp * 1.4))
    sea_c.rotation_euler = Euler((0, 0.1 * math.sin(tp * 1.9 + 2), -0.3 + 0.2 * math.sin(tp * 1.0))); sea_c.location = (30, 12, 0)
    for j, (jl, ph) in enumerate(((jelly1, 0.0), (jelly2, 1.3), (jelly3, 2.2))):
        pulse = math.sin(tp * 3.2 + ph)
        jl['bell'].scale = (1 + 0.07 * pulse, 1 + 0.07 * pulse, 1 - 0.10 * pulse)
        base = [(8.3, 4.4, 1.0), (12.5, 9.0, 4.2), (10.6, 6.5, 3.4)][j]
        jl['root'].location = (base[0] + 2.4 * (1 - ss(75.3, 76.7, tp)) + 0.3 - 0.55 * max(0.0, tp - 77.8), base[1], base[2] + 0.5 + 1.0 * max(0.0, tp - 77.8) + 0.10 * pulse)
        jl['root'].rotation_euler = Euler((0.1, 0.15 + 0.05 * pulse, 0))
    for o_, sp, ph in bgfish:
        pass
    pink_fish.location = (6.9 - 1.5 * (tp - 76.4), -0.9, -1.25 + 0.1 * math.sin(tp * 3)); pink_fish.scale = (-0.34, 0.34, 0.34)
    # camera: smooth (not stepped) tracking dolly; fish held at the measured screen position
    d = track(DIST, t); sx, sy = track(SX, t), track(SY, t)
    fxs, fzs = track(FX, t), track(FZ, t)
    fw = d * 36.0 / camd.lens; fh = fw * 9 / 16
    cam.location = (fxs - (sx - 0.5) * fw + 0.03 * math.sin(t * 0.9), -d, fzs + (sy - 0.5) * fh + 0.02 * math.sin(t * 1.3))
    cam.rotation_euler = Euler((math.radians(90), 0, 0))
    focus.location = (fxs, -0.4, fzs)
    fill.location = (fxs - 4, -9, 1.5); rim.location = (fxs + 3, 7, 6.5)

for bf, sp, ph in bgfish:
    bf['speed'] = sp

os.makedirs(OUT, exist_ok=True)
for f in FRAMES:
    apply(f)
    # distant fish drift (smooth)
    for bf, sp, ph in bgfish:
        if 'x0' not in bf: bf['x0'] = bf.location.x
        bf.location.x = bf['x0'] + (-1 if bf.scale.x < 0 else 1) * sp * (pose_frame(f) / FPS - 74.3)
    scene.frame_set(f)
    scene.render.filepath = os.path.join(OUT, f'f_{f:05d}.png')
    bpy.ops.render.render(write_still=True)
print('done', len(FRAMES))
