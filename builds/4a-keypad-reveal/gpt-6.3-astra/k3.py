import bpy, math, sys, os, time
from math import sin, cos, pi, radians as rad, exp, sqrt
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from timing import KEY_FRAMES, LANDING, dial_steps, DEGREES_PER_TICK

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices_for_type("METAL")
for d in prefs.devices:
    d.use = d.type == "METAL"
scene.cycles.device = "GPU"
print("devices", [(d.name, d.use) for d in prefs.devices], flush=True)
scene.cycles.denoiser = "OPENIMAGEDENOISE"
scene.cycles.denoising_use_gpu = True
scene.cycles.use_light_tree = False
scene.cycles.samples = 10
scene.cycles.max_bounces = 4
scene.cycles.diffuse_bounces = 1
scene.cycles.glossy_bounces = 3
scene.cycles.use_denoising = True
scene.cycles.use_adaptive_sampling = False
scene.cycles.sample_clamp_indirect = 4
scene.render.use_persistent_data = True
scene.render.resolution_x = 1920
scene.render.resolution_y = 1080
scene.render.fps = 30
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.compression = 12
scene.render.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
world = bpy.data.worlds.new("Void")
scene.world = world
world.use_nodes = True
ws = world.node_tree.nodes.get("Background")
ws.inputs[0].default_value = (0.15, 0.16, 0.19, 1)
ws.inputs[1].default_value = 0.21


def mat(name, color, metal=0, rough=0.4, texture=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if texture:
        n = m.node_tree.nodes
        l = m.node_tree.links
        noise = n.new("ShaderNodeTexNoise")
        noise.inputs["Scale"].default_value = texture
        noise.inputs["Detail"].default_value = 2
        uv = n.new("ShaderNodeTexCoord")
        l.new(uv.outputs["Object"], noise.inputs["Vector"])
        bump = n.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = 0.22
        bump.inputs["Distance"].default_value = 0.0026
        l.new(noise.outputs["Fac"], bump.inputs["Height"])
        l.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


alu = mat("Graphite • bead blasted", (0.105, 0.115, 0.128), 0.78, 0.335, 145)
bright = mat("Milled edge", (0.34, 0.355, 0.37), 0.92, 0.235)
graphite = mat("Base plate", (0.052, 0.055, 0.059), 0.79, 0.31, 110)
rubber = mat("Elastomer", (0.008, 0.009, 0.011), 0.1, 0.57)
dark = mat("Socket", (0.007, 0.008, 0.01), 0.37, 0.34)
porcelain = mat("Ivory PBT", (0.76, 0.728, 0.64), 0.02, 0.335, 100)
ink = mat("Legends", (0.025, 0.022, 0.018), 0, 0.48)
brass = mat("Champagne brass", (0.79, 0.46, 0.176), 0.95, 0.30)
polish = mat("Burnished", (0.95, 0.61, 0.24), 1, 0.185)
face = mat("Turned brass", (0.72, 0.378, 0.116), 0.97, 0.395)
# fine concentric lathe finish
N = face.node_tree.nodes
L = face.node_tree.links
wave = N.new("ShaderNodeTexWave")
wave.wave_type = "RINGS"
wave.rings_direction = "Z"
wave.inputs["Scale"].default_value = 27
L.new(N.new("ShaderNodeTexCoord").outputs["Object"], wave.inputs["Vector"])
b = N.new("ShaderNodeBump")
b.inputs["Strength"].default_value = 0.17
b.inputs["Distance"].default_value = 0.001
L.new(wave.outputs[0], b.inputs["Height"])
L.new(b.outputs[0], N["Principled BSDF"].inputs["Normal"])
# The cutting tool travels in circles, so the brushed reflection is tangent
# to the face at every point. This keeps the index visible through the sweep.
lathe = N.new("ShaderNodeTangent")
lathe.direction_type = "RADIAL"
lathe.axis = "Z"
L.new(lathe.outputs["Tangent"], N["Principled BSDF"].inputs["Tangent"])
N["Principled BSDF"].inputs["Anisotropic"].default_value = 0.83
etch = mat("Laser mark", (0.62, 0.595, 0.514), 0.43, 0.31)
led = mat("Amber", (0.93, 0.278, 0.023), 0.15, 0.3)
emit = led.node_tree.nodes["Principled BSDF"].inputs
emit["Emission Color"].default_value = (1, 0.237, 0.017, 1)
emit["Emission Strength"].default_value = 3


def link(o):
    scene.collection.objects.link(o)
    return o


def empty(name, loc=(0, 0, 0), parent=None):
    o = link(bpy.data.objects.new(name, None))
    o.parent = parent
    o.location = loc
    return o


rig = empty("K3 Dial")


def mesh(name, verts, faces, m, loc=(0, 0, 0), parent=rig, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    o = link(bpy.data.objects.new(name, data))
    o.parent = parent
    o.location = loc
    o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def bevel(o, width, segments=4):
    mod = o.modifiers.new("Edge radius", "BEVEL")
    mod.width = width
    mod.segments = segments
    mod.limit_method = "ANGLE"
    mod.angle_limit = 0.4
    mod.harden_normals = True
    mod = o.modifiers.new("Plane normals", "WEIGHTED_NORMAL")
    mod.keep_sharp = True
    return o


def loop(w, d, r, z, n=12):
    a = []
    for j in range(4):
        for k in range(n + 1):
            t = pi * 0.5 * (j + k / n)
            a.append(
                (
                    (w * 0.5 - r) * (1 if j in [0, 3] else -1) + r * cos(t),
                    (d * 0.5 - r) * (1 if j < 2 else -1) + r * sin(t),
                    z,
                )
            )
    return a


def loft(name, loops, m, loc=(0, 0, 0), parent=rig, smooth=True, cap=True):
    n = len(loops[0])
    v = sum(loops, [])
    faces = []
    for j in range(len(loops) - 1):
        for i in range(n):
            a = j * n + i
            b = j * n + (i + 1) % n
            faces.append((a, b, b + n, a + n))
    if cap:
        faces.extend([tuple(range(n - 1, -1, -1)), tuple(range(len(v) - n, len(v)))])
    return mesh(name, v, faces, m, loc, parent, smooth)


def box(name, loc, w, d, h, r, m, edge=0, parent=rig):
    o = loft(name, [loop(w, d, r, z) for z in [-h / 2, h / 2]], m, loc, parent)
    if edge:
        bevel(o, edge)
    else:
        for p in o.data.polygons[-2:]:
            p.use_smooth = False
    return o


def cyl(name, loc, r, h, m, edge=0, parent=rig, n=144):
    return turned(name, loc, [(r, -h / 2), (r, h / 2)], m, edge, parent, n)


def turned(name, loc, rings, m, edge=0, parent=rig, n=192):
    o = loft(
        name,
        [
            [(r * cos(i * 2 * pi / n), r * sin(i * 2 * pi / n), z) for i in range(n)]
            for r, z in rings
        ],
        m,
        loc,
        parent,
    )
    for p in o.data.polygons[-2:]:
        p.use_smooth = False
    if edge:
        bevel(o, edge, 3)
    return o


def diff(o, cutter):
    m = o.modifiers.new("Milled pocket", "BOOLEAN")
    m.operation = "DIFFERENCE"
    m.solver = "EXACT"
    m.object = cutter
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def thread(name, pts, r, m, parent=rig, closed=False):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = 3
    c.use_fill_caps = True
    s = c.splines.new("POLY")
    s.points.add(len(pts) - 1)
    s.use_cyclic_u = closed
    for p, q in zip(s.points, pts):
        p.co = (*q, 1)
    o = link(bpy.data.objects.new(name, c))
    o.parent = parent
    o.data.materials.append(m)
    return o


W, D = 9.6, 3.48
for x in [-3.9, 3.9]:
    for y in [-1.15, 1.15]:
        cyl("Foot", (x, y, 0.051), 0.256, 0.102, rubber, 0.028)
box("Undercut", (0, 0, 0.208), 9.48, 3.37, 0.232, 0.46, graphite, 0.064)
box("Gasket", (0, 0, 0.325), 9.45, 3.34, 0.066, 0.455, dark, 0.016)
body = box("CNC shell", (0, 0, 0.755), W, D, 0.82, 0.51, alu)
dx = 2.974
keys = [-3.35, -1.407, 0.536]
diff(body, box("Tool", (-1.407, 0, 1.28), 5.86, 1.985, 1.11, 0.28, dark))
diff(body, cyl("Tool", (dx, 0, 1.34), 1.304, 1.02, dark))


def port(name, y, w, h, th, r, m, e=0):
    o = box(name, (0, y, 0.744), w, h, th, r, m, e)
    o.rotation_euler.x = -pi / 2
    return o


diff(body, port("Tool", 1.77, 1.096, 0.454, 0.79, 0.22, dark))
bevel(body, 0.045, 5)
body.data.materials.append(bright)
body.modifiers[0].material = 1
body.modifiers[0].width = 0.031
port("Socket back", 1.401, 1.087, 0.448, 0.047, 0.218, rubber, 0.006)


def liner(name, profile, material):
    shell = loft(
        name,
        [loop(w, h, r, depth) for depth, w, h, r in profile],
        material,
        (0, 0, 0.744),
        cap=False,
    )
    shell.rotation_euler.x = -pi / 2
    return shell


liner(
    "Socket inset",
    [
        (1.39, 1.09, 0.449, 0.219),
        (1.638, 1.09, 0.449, 0.219),
        (1.653, 1.064, 0.428, 0.205),
        (1.653, 0.964, 0.371, 0.181),
        (1.642, 0.947, 0.356, 0.176),
        (1.418, 0.947, 0.356, 0.176),
    ],
    dark,
)
steel = mat("Satin nickel", (0.48, 0.51, 0.54), 0.86, 0.29)
liner(
    "Rolled steel",
    [
        (1.411, 0.951, 0.362, 0.177),
        (1.677, 0.951, 0.362, 0.177),
        (1.686, 0.945, 0.356, 0.174),
        (1.690, 0.929, 0.34, 0.167),
        (1.690, 0.894, 0.305, 0.15),
        (1.685, 0.882, 0.293, 0.145),
        (1.671, 0.875, 0.286, 0.141),
        (1.41, 0.875, 0.286, 0.141),
    ],
    steel,
)
port("Recessed tongue", 1.538, 0.661, 0.073, 0.251, 0.035, graphite, 0.011)
for i in range(12):
    for side in [-1, 1]:
        box(
            "Gold contact",
            ((i - 5.5) * 0.049, 1.561, 0.744 + side * 0.037),
            0.026,
            0.181,
            0.006,
            0.012,
            polish,
            0.001,
        )
box("Switch plate", (-1.407, 0, 0.817), 5.853, 1.97, 0.16, 0.274, dark, 0.027)
# custom front monogram and illuminated slot
for pts in [
    [(0, 0), (0, 0.218)],
    [(0.145, 0.218), (0.007, 0.086)],
    [(0.057, 0.13), (0.157, 0)],
    [
        (0.209, 0.218),
        (0.344, 0.218),
        (0.252, 0.122),
        (0.303, 0.122),
        (0.346, 0.092),
        (0.346, 0.034),
        (0.309, 0),
        (0.205, 0),
    ],
]:
    thread("K3", [(x - 3.965, -1.739, z + 0.642) for x, z in pts], 0.014, etch)
for w, h, y, m in [(0.416, 0.089, -1.737, dark), (0.36, 0.042, -1.746, led)]:
    o = box("Status", (dx, y, 0.749), w, h, 0.015, h * 0.49, m, 0.005)
    o.rotation_euler.x = pi / 2
# sculpted, dished keycaps
caps = []


def dish(x, y):
    return 0.829 + 0.047 * (x * x + y * y)


for j, x in enumerate(keys):
    key = empty("Key " + str(j + 1), (x, 0, 1.165), rig)
    caps.append(key)
    box("Housing", (x, 0, 1.01), 1.48, 1.48, 0.21, 0.1, graphite, 0.052)
    box("Slider", (0, 0, 0.003), 0.67, 0.67, 0.38, 0.085, dark, 0.03, key)
    loops = []
    for w, r, z, mix in [
        (1.742, 0.174, -0.043, 0),
        (1.794, 0.194, -0.026, 0),
        (1.812, 0.2, 0.005, 0),
        (1.813, 0.202, 0.048, 0),
        (1.612, 0.198, 0.69, 0.75),
        (1.578, 0.2, 0.762, 0.9),
        (1.549, 0.206, 0.797, 1),
        (1.494, 0.216, 0.82, 1),
        (1.424, 0.22, 0.83, 1),
        (1.37, 0.212, 0.829, 1),
    ]:
        a = loop(w, w, r, z)
        pts = []
        for i, p in enumerate(a):
            q = a[(i + 1) % len(a)]
            for s in range(20 if (i + 1) % 13 == 0 else 1):
                xx = p[0] + (q[0] - p[0]) * s / 20
                yy = p[1] + (q[1] - p[1]) * s / 20
                pts.append((xx, yy, z + (dish(xx, yy) - 0.829) * mix))
        loops.append(pts)
    for k in range(1, 24):
        f = 1 - k / 24
        loops.append([(a * f, b * f, dish(a * f, b * f)) for a, b, c in loops[9]])
    loft("Sculpted PBT", loops, porcelain, parent=key)
    if j == 0:
        xy = [(0.208 * cos(i * pi / 40), 0.208 * sin(i * pi / 40)) for i in range(80)]
    if j == 1:
        xy = [
            (
                0.252 * cos(pi / 2 + i * 2 * pi / 3),
                0.252 * sin(pi / 2 + i * 2 * pi / 3) - 0.04,
            )
            for i in range(3)
        ]
    if j == 2:
        xy = [(a, b) for a, b, c in loop(0.365, 0.365, 0.031, 0)]
    contour = []
    for i, (a, b) in enumerate(xy):
        c, d = xy[(i + 1) % len(xy)]
        n = max(1, int(math.hypot(c - a, d - b) * 50))
        for k in range(n):
            u = a + (c - a) * k / n
            v = b + (d - b) * k / n
            contour.append((u, v, dish(u, v) - 0.012))
    thread("Glyph", contour, 0.024, ink, key, True)
cyl("Recess", (dx, 0, 0.982), 1.3, 0.27, dark, 0.018)
cyl("Collar", (dx, 0, 1.139), 1.241, 0.083, graphite, 0.022)
for i in range(-12, 13):
    a = rad(i * DEGREES_PER_TICK)
    R = 1.436
    o = box(
        "Scale",
        (dx + R * sin(a), R * cos(a), 1.1655),
        0.019 if i % 3 else 0.028,
        0.072 if i % 3 else 0.153,
        0.002,
        0.009,
        etch if i else brass,
    )
    o.rotation_euler.z = -a
dial = empty("Encoder", (dx, 0, 1.17), rig)
turned(
    "Hub",
    (0, 0, 0),
    [
        (1.055, -0.112),
        (1.055, 0.032),
        (1.123, 0.074),
        (1.123, 0.145),
        (1.103, 0.157),
        (1.103, 0.91),
        (1.137, 0.931),
        (1.137, 0.978),
        (1.085, 1.033),
    ],
    brass,
    0.008,
    dial,
)
turned(
    "Chamfer",
    (0, 0, 0),
    [(1.1375, 0.972), (1.1375, 0.98), (1.08, 1.035)],
    polish,
    0.003,
    dial,
)
cyl("Sunburst", (0, 0, 1.033), 1.08, 0.009, face, 0.004, dial, 256)
# diamond knurl, four ground facets and a flat crest on each tooth
v = []
fs = []
count = 76
for j in range(-1, 14):
    for i in range(count):
        a = (i + 0.5 * (j % 2)) * 2 * pi / count
        z = 0.145 + j * 0.063

        def pt(t, k, r):
            return (
                r * cos(a + t * pi / count),
                r * sin(a + t * pi / count),
                max(0.146, min(0.931, z + k * 0.063)),
            )

        start = len(v)
        for scale, r in [(1, 1.099), (0.82, 1.114), (0.21, 1.153)]:
            for u, h in [(1, 0), (0, 1), (-1, 0), (0, -1)]:
                v.append(pt(u * scale, h * scale, r))
        for l in [0, 4]:
            for k in range(4):
                m = start + l + k
                n = start + l + (k + 1) % 4
                fs.append((m, n, n + 4, m + 4))
        fs.append(tuple(range(start + 8, start + 12)))
mesh("Cut knurl", v, fs, brass, parent=dial)
box("Witness mark", (0, 0.824, 1.037), 0.056, 0.362, 0.008, 0.027, ink, 0.003, dial)
# smoky sweep
floor = mat("Studio floor", (0.048, 0.05, 0.058), 0.2, 0.5, 28)
mesh(
    "Sweep",
    [(-400, -400, 0), (400, -400, 0), (400, 400, 0), (-400, 400, 0)],
    [(0, 1, 2, 3)],
    floor,
    parent=None,
)
cam = link(bpy.data.objects.new("Camera", bpy.data.cameras.new("Lens")))
scene.camera = cam


def light(name, color):
    d = bpy.data.lights.new(name, "AREA")
    d.color = color
    d.shape = "RECTANGLE"
    o = link(bpy.data.objects.new(name, d))
    return o


keylight = light("Silk", (1, 0.94, 0.85))
strip = light("Rim", (0.78, 0.868, 1))
edge = light("Edge", (1, 0.815, 0.579))
fill = light("Book", (0.82, 0.9, 1))
pool = light("Sweep", (0.87, 0.91, 1))


def aim(o, pos, target):
    o.location = pos
    o.rotation_euler = (
        (Vector(target) - Vector(pos)).to_track_quat("-Z", "Y").to_euler()
    )


def soft(o, pos, target, w, h, energy):
    aim(o, pos, target)
    o.data.size = w
    o.data.size_y = h
    o.data.energy = energy


def view(
    theta, pitch, width, target, roll=0, lens=75, focus=None, fstop=4, shift=(0, 0)
):
    a = rad(theta)
    b = rad(pitch)
    r = lens * width / 36
    pos = Vector(target) + Vector((sin(a) * cos(b), -cos(a) * cos(b), sin(b))) * r
    aim(cam, pos, target)
    cam.rotation_euler.rotate_axis("Z", rad(roll))
    cam.data.lens = lens
    cam.data.shift_x, cam.data.shift_y = shift
    cam.data.dof.use_dof = True
    cam.data.dof.aperture_fstop = fstop
    cam.data.dof.focus_distance = (
        r
        if focus == None
        else (pos - Vector(focus)).dot(cam.rotation_euler.to_matrix().col[2])
    )


def sat(k):
    return min(1, max(0, k))


def S(k):
    x = sat(k)
    return x * x * (3 - 2 * x)


def E(k):
    x = sat(k)
    return x * x * x * (10 - 15 * x + 6 * x * x)


glows = []
for i in keys:
    d = bpy.data.lights.new("Key light", "POINT")
    d.color = (1, 0.2, 0.016)
    d.shadow_soft_size = 0.24
    o = link(bpy.data.objects.new("Glow", d))
    o.location = (i, -0.95, 1.218)
    glows.append(d)


def animate(f):
    t = f / 30
    rig.location = (0, 0, 0)
    rig.rotation_euler = (0, 0, 0)
    ws.inputs[1].default_value = 0.19
    soft(keylight, (-5, -4, 9), (0, 0, 1), 6, 5, 1060)
    soft(strip, (1, 5, 4), (0, 0, 1), 10, 1.6, 1060)
    soft(edge, (8, -1, 3), (2, 0, 1), 1.5, 6, 490)
    soft(fill, (-2, -8, 2), (0, 0, 1), 7, 2, 270)
    soft(pool, (-3, 3, 7), (-3, 4, 0), 3, 3, 0)
    dial.rotation_euler.z = rad((3 - dial_steps(f)) * DEGREES_PER_TICK)
    pulse = 0
    for k, key in enumerate(caps):
        dt = f - KEY_FRAMES[k]
        push = E((dt + 3) / 3) - S((dt - 4) / 3.5)
        if dt > 7.5:
            push -= 0.095 * exp(-(dt - 7.5) * 0.57) * sin((dt - 7.5) * 1.5)
        key.location.z = 1.165 - 0.32 * push
        pulse += push
        glows[k].energy = 6.4 * S((dt + 3) / 3) * exp(-max(dt, 0) * 0.155)
    emit["Emission Strength"].default_value = 2 + 5 * pulse
    if f < 60:
        u = f / 60
        q = 0.45 * u + 0.55 * S(u)
        view(
            21 - 13 * q,
            6 + 8 * q,
            6.35 - 1.33 * q,
            (0.55 + 2.17 * q, 0, 1.52),
            -7,
            86,
            (1.55 + 1.43 * q, -0.81, 1.74),
            0.55,
        )
        ws.inputs[1].default_value = 0.012
        soft(keylight, (-6 + 12 * q, -3, 6), (2, 0, 1), 2.3, 6, 205 * S(u * 1.45))
        soft(
            strip,
            (-4.6 + 11.5 * q, 4.7, 3.45),
            (0, 0, 1),
            4.5,
            0.38,
            138 + 110 * S(u * 2),
        )
        soft(fill, (-3 + 9 * q, -6, 1), (1, 0, 1), 2, 3, 37 * S(u * 2))
        soft(edge, (7, 1, 2.6), (3, 0, 1), 1, 4, 85 + 330 * S(u * 2.3))
        emit["Emission Strength"].default_value = 0.02 + 3 * S((f - 13) / 3)
    elif f < 150:
        u = (f - 60) / 90
        q = 0.55 * u + 0.45 * S(u)
        view(
            -23 + 21 * q,
            39 + 17 * q,
            8.37 - 1.08 * q,
            (-2.21 + 1.87 * q, 0, 1.42),
            -7,
            74,
            (-2 + 1.6 * q, 0, 1.92),
            1.32,
        )
        soft(strip, (1, 5, 4), (0, 0, 1), 10, 1.6, 510)
        soft(keylight, (-5 + 4 * q, -4, 8), (-2, 0, 1), 4, 4, 737)
    elif f < 240:
        u = (f - 150) / 90
        q = 0.35 * u + 0.65 * S(u)
        view(
            20 + 43 * q,
            34 + 29 * q,
            5.78 - 0.69 * q,
            (2.97, 0, 1.67),
            6 - 7 * q,
            80,
            (2.94, -0.45, 1.99),
            1.3,
            (-0.154, 0),
        )
        soft(keylight, (-3 + 9 * q, -5, 7), (3, 0, 2), 3.1, 6, 555)
        soft(edge, (7, 2, 4), (3, 0, 1), 2, 3, 430)
        soft(strip, (2, 4, 4), (3, 0, 1), 4.2, 0.85, 203)
    elif f < 309:
        u = (f - 240) / 69
        q = 0.4 * u + 0.6 * S(u)
        view(
            147 + 37 * q,
            19 - 10 * q,
            4.25 + 2.67 * q,
            (0.61 - 1.13 * q, 1.7, 0.81),
            5 - 4 * q,
            78,
            (0, 1.7, 0.74),
            0.68,
            (0, -0.055),
        )
        soft(keylight, (-3, 4, 7), (0, 0, 1), 5, 4, 560)
        soft(strip, (2, -5, 4), (0, 0, 1), 9, 1, 890)
        soft(fill, (-4.7 + 9 * q, 7, 1.25), (0, 0, 0.7), 2.85, 1.7, 184)
        soft(pool, (0, 5.5, 2.7), (0, 1.6, 0.75), 4, 0.48, 86)
        soft(edge, (3.7, 5, 1.3), (0, 1.6, 0.75), 1.1, 2.4, 59)
    else:
        # Match the rear angle on the cut, then accelerate into a half orbit.
        u = sat((f - 309) / 140)
        q = E((f - 305) / 53)
        drift = 1 - (1 - u) ** 2
        t = f - LANDING
        # Edge clearance is independent of the tilt. The last part of the
        # descent accelerates into a short, damped compression of the feet.
        tilt = rad(-13 * sin(pi * q))
        clearance = 1.06 + 0.68 * sin(pi * q) - 0.36 * q
        if t >= -13:
            clearance *= 1 - sat((t + 13) / 13) ** 2
        if t >= 0:
            clearance = -0.046 * exp(-0.41 * t) * sin(1.11 * t)
        h = clearance + 4.17 * abs(sin(tilt))
        rig.location.z = h
        rig.rotation_euler.y = tilt
        view(
            184 - 158 * q - 12 * drift,
            10 + 19 * q + 9 * drift,
            11.6 + 1.65 * q + 1.24 * drift,
            (0, 0, 1.025 + h - (0.29 + 0.42 * S((f - 335) / 12)) * clearance),
            -1 - 9 * sin(pi * q) + q,
            70,
            None,
            4.5,
            (0, -0.092 * S((f - 327) / 36)),
        )
        soft(keylight, (-6 + 2 * drift, -5, 9), (0, 0, 1), 5.5, 5, 1060)
        soft(edge, (8, -2, 4), (2, 0, 1), 2, 5, 420)
        soft(strip, (-3, 5, 4), (0, 0, 1), 8, 1.15, 670)
        soft(fill, (-4 + 7 * drift, -8, 2), (0, 0, 1), 5, 2, 248)


# Short shutter. Bake moving transforms on either side of each frame.
scene.render.use_motion_blur = True
scene.render.motion_blur_shutter = 0.36
scene.frame_start = 0
scene.frame_end = 449
moving = [cam, rig, dial] + caps
for f in range(-1, 451):
    animate(f)
    if f >= 240 and cam.rotation_euler.z < -pi / 2:
        cam.rotation_euler.z += 2 * pi
    for o in moving:
        for k in ["location", "rotation_euler"]:
            o.keyframe_insert(data_path=k, frame=f)
    for k in ["lens", "shift_x", "shift_y"]:
        cam.data.keyframe_insert(data_path=k, frame=f)
args = sys.argv[sys.argv.index("--") + 1 :]
scene.render.resolution_percentage = int(args[0])
scene.cycles.samples = int(args[1])
for f in [
    i
    for a in args[3:]
    for i in (range(*map(int, a.split(":"))) if ":" in a else [int(a)])
]:
    st = time.time()
    animate(f)
    scene.frame_set(f)
    scene.render.use_motion_blur = f not in [59, 60, 149, 150, 239, 240, 308, 309]
    bpy.context.view_layer.update()
    scene.render.filepath = os.path.abspath(f"{args[2]}/{f:03d}.png")
    bpy.ops.render.render(write_still=True)
    print("TIMING", f, time.time() - st, flush=True)
