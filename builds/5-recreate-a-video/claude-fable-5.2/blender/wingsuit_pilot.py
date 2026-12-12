# Blender 5.x script: models the rigid body parts of a wingsuit pilot (helmet, torso + harness/container,
# limbs, gloves, boots) from scratch and exports them as named objects in one GLB.
# The Three.js scene (src/scenes/wingsuit/pilot.js) rigs these parts with forward kinematics and adds the
# inflatable quilted wing membranes procedurally.
#   /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python blender/wingsuit_pilot.py
# Convention (Blender): character faces -Y, up +Z, limbs hang down -Z from their pivot at the object origin.
import bpy, bmesh, math, os
from mathutils import Vector, Matrix

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'wingsuit', 'pilot_parts.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)

def mat(name, rgb, rough=0.7, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*rgb, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    return m
M = {
    'suit': mat('suit', (0.9, 0.3, 0.08), 0.75), 'suit2': mat('suit2', (0.7, 0.2, 0.05), 0.8),
    'black': mat('black', (0.02, 0.02, 0.025), 0.6), 'reflect': mat('reflect', (0.75, 0.78, 0.8), 0.35, 0.3),
    'helmet': mat('helmet', (0.9, 0.35, 0.1), 0.25), 'visor': mat('visor', (0.01, 0.012, 0.02), 0.08, 0.6),
    'metal': mat('metal', (0.6, 0.62, 0.65), 0.3, 1.0),
}

def finish(obj, subsurf=0, smooth=True, bevel=0.0):
    bpy.context.view_layer.objects.active = obj
    for o in bpy.context.selected_objects: o.select_set(False)
    obj.select_set(True)
    if bevel > 0:
        md = obj.modifiers.new('bev', 'BEVEL'); md.width = bevel; md.segments = 2; md.limit_method = 'ANGLE'
    if subsurf:
        md = obj.modifiers.new('sub', 'SUBSURF'); md.levels = subsurf; md.render_levels = subsurf
    bpy.ops.object.convert(target='MESH')
    if smooth:
        for p in obj.data.polygons: p.use_smooth = True
    return obj

def lathe(name, profile, material, segs=20, squash=(1, 1), offset=(0, 0, 0)):
    """Surface of revolution around Z. profile = [(z, radius), ...] top→bottom. squash scales x / y."""
    bm = bmesh.new(); rings = []
    for z, r in profile:
        ring = [bm.verts.new((math.cos(2 * math.pi * i / segs) * r * squash[0] + offset[0], math.sin(2 * math.pi * i / segs) * r * squash[1] + offset[1], z + offset[2])) for i in range(segs)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            bm.faces.new((a[i], a[(i + 1) % segs], b[(i + 1) % segs], b[i]))
    bm.faces.new(rings[0]); bm.faces.new(list(reversed(rings[-1])))
    bm.normal_update(); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); me.materials.append(material)
    return ob

def limb(name, length, r0, r1, material, bulge=0.012, segs=16, squash=(1, 1)):
    n = 9; prof = [(0.0 + r0 * 0.55, r0 * 0.55)]
    for i in range(n + 1):
        k = i / n; r = r0 + (r1 - r0) * k + bulge * math.sin(math.pi * k)
        prof.append((-length * k, r))
    prof.append((-length - r1 * 0.5, r1 * 0.6))
    return lathe(name, prof, material, segs, squash)

def box(name, size, loc, material, bevel=0.01, subsurf=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object; ob.name = name; ob.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(material)
    return finish(ob, subsurf=subsurf, bevel=bevel, smooth=subsurf > 0)

def join(name, objs):
    for o in bpy.context.selected_objects: o.select_set(False)
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); ob = bpy.context.active_object; ob.name = name; ob.data.name = name
    return ob

def band(name, z, r, h, material, squash=(1, 1), segs=16):
    return lathe(name, [(z + h / 2, r * 0.96), (z + h / 2, r), (z - h / 2, r), (z - h / 2, r * 0.96)], material, segs, squash)

parts = []
# ---- torso: pivot at waist, up to shoulders (0.50). Bulky suit chest; front is -Y.
torso = lathe('torso_body', [(0.56, 0.085), (0.535, 0.15), (0.49, 0.215), (0.42, 0.232), (0.30, 0.222), (0.16, 0.2), (0.05, 0.19), (-0.02, 0.185)], M['suit'], 24, squash=(1.0, 0.68))
finish(torso, subsurf=1)
# harness / container on the back (+Y)
cont = box('cont', (0.27, 0.10, 0.40), (0, 0.175, 0.30), M['suit2'], bevel=0.035, subsurf=1)
straps = [
    box('s1', (0.045, 0.035, 0.46), (-0.105, 0.215, 0.30), M['black'], 0.008),
    box('s2', (0.045, 0.035, 0.46), (0.105, 0.215, 0.30), M['black'], 0.008),
    box('s3', (0.30, 0.03, 0.05), (0, 0.222, 0.47), M['black'], 0.008),
    box('s4', (0.30, 0.03, 0.06), (0, 0.222, 0.115), M['black'], 0.008),
    box('s5', (0.035, 0.03, 0.30), (0, 0.228, 0.31), M['black'], 0.006),
    # shoulder straps wrapping over the top and chest strap in front
    box('s6', (0.05, 0.36, 0.03), (-0.105, 0.03, 0.535), M['black'], 0.008),
    box('s7', (0.05, 0.36, 0.03), (0.105, 0.03, 0.535), M['black'], 0.008),
    box('s8', (0.05, 0.03, 0.34), (-0.105, -0.158, 0.36), M['black'], 0.008),
    box('s9', (0.05, 0.03, 0.34), (0.105, -0.158, 0.36), M['black'], 0.008),
    box('s10', (0.26, 0.03, 0.04), (0, -0.165, 0.40), M['black'], 0.008),
    # waist belt
    band('belt', 0.03, 0.205, 0.06, M['black'], squash=(1.0, 0.70), segs=24),
]
buckles = [box('b%d' % i, (0.035, 0.02, 0.05), (x, 0.24, z), M['metal'], 0.006) for i, (x, z) in enumerate([(-0.105, 0.40), (0.105, 0.40), (-0.105, 0.2), (0.105, 0.2), (0, 0.33)])]
collar = band('collar', 0.555, 0.09, 0.05, M['suit2'], squash=(1, 0.9))
parts.append(join('torso', [torso, cont, collar] + straps + buckles))

# ---- pelvis: pivot at hip centre
pel = lathe('pelvis_b', [(0.07, 0.17), (0.02, 0.2), (-0.06, 0.205), (-0.14, 0.17), (-0.19, 0.09)], M['suit'], 20, squash=(1.0, 0.72)); finish(pel, subsurf=1)
leg1 = band('legstrap1', -0.11, 0.2, 0.035, M['black'], squash=(1.0, 0.72), segs=20)
parts.append(join('pelvis', [pel, leg1]))

# ---- head: pivot at neck base; helmet centre 0.15 above
shell = lathe('shell', [(0.292, 0.02), (0.28, 0.075), (0.245, 0.118), (0.19, 0.138), (0.13, 0.142), (0.07, 0.132), (0.03, 0.112), (0.01, 0.085)], M['helmet'], 24, squash=(0.94, 1.08)); finish(shell, subsurf=1)
visor = box('visor', (0.205, 0.06, 0.075), (0, -0.118, 0.145), M['visor'], bevel=0.025, subsurf=1)
ridge = box('ridge', (0.035, 0.27, 0.03), (0, 0.0, 0.285), M['black'], 0.01, 1)
rim = band('rim', 0.02, 0.118, 0.03, M['black'], squash=(0.94, 1.08), segs=24)
vent1 = box('vent1', (0.02, 0.10, 0.02), (-0.07, 0.02, 0.262), M['black'], 0.006)
vent2 = box('vent2', (0.02, 0.10, 0.02), (0.07, 0.02, 0.262), M['black'], 0.006)
neck = lathe('neck', [(0.03, 0.06), (-0.04, 0.065)], M['black'], 12)
parts.append(join('head', [shell, visor, ridge, rim, vent1, vent2, neck]))

# ---- arms
ua = limb('ua', 0.30, 0.092, 0.076, M['suit']); finish(ua, subsurf=1); ua.name = 'upperarm'; ua.data.name = 'upperarm'; parts.append(ua)
fa = limb('fa', 0.27, 0.074, 0.058, M['suit']); finish(fa, subsurf=1)
cuff = band('cuff', -0.235, 0.064, 0.03, M['reflect']); cuff2 = band('cuff2', -0.268, 0.062, 0.02, M['black'])
parts.append(join('forearm', [fa, cuff, cuff2]))
hand = lathe('hand_b', [(0.0, 0.04), (-0.03, 0.05), (-0.09, 0.048), (-0.13, 0.03)], M['black'], 12, squash=(1.0, 0.55)); finish(hand, subsurf=1); hand.name = 'hand'; hand.data.name = 'hand'; parts.append(hand)

# ---- legs
th = limb('th', 0.44, 0.118, 0.09, M['suit'], bulge=0.01); finish(th, subsurf=1); th.name = 'thigh'; th.data.name = 'thigh'; parts.append(th)
sh = limb('sh', 0.43, 0.088, 0.066, M['suit'], bulge=0.012); finish(sh, subsurf=1)
anklet = band('anklet', -0.35, 0.074, 0.035, M['reflect']); anklet2 = band('anklet2', -0.39, 0.071, 0.025, M['black'])
parts.append(join('shin', [sh, anklet, anklet2]))
boot_u = lathe('boot_u', [(0.04, 0.062), (-0.05, 0.062), (-0.085, 0.055)], M['black'], 14)
boot_s = box('boot_s', (0.105, 0.27, 0.085), (0, -0.07, -0.078), M['black'], bevel=0.03, subsurf=1)
sole = box('sole', (0.108, 0.275, 0.022), (0, -0.07, -0.118), M['black'], bevel=0.008)
parts.append(join('foot', [boot_u, boot_s, sole]))

for o in bpy.context.selected_objects: o.select_set(False)
for o in parts: o.select_set(True)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_materials='EXPORT')
print('EXPORTED', OUT, [(o.name, len(o.data.polygons)) for o in parts])
