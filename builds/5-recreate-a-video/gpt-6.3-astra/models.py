"""Blender 5.2.1 procedural models and transparent pose sequences."""

import bpy as b, math, os, sys, random
from math import sin, cos, pi
from mathutils import Vector

s = b.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 5
s.cycles.use_denoising = True
s.cycles.max_bounces = 3
s.render.film_transparent = True
s.render.resolution_percentage = 100
s.render.image_settings.color_mode = "RGBA"
s.render.image_settings.compression = 20
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.world.color = (0.11, 0.14, 0.2)
s.render.resolution_x = s.render.resolution_y = 900
op = b.ops


def clear():
    op.object.select_all(action="SELECT")
    op.object.delete(use_global=False)


def mat(name, c, rough=0.4, metal=0, emit=0, bump=0):
    m = b.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    p = t.nodes.get("Principled BSDF")
    inp = p.inputs
    inp["Base Color"].default_value = (*c, 1)
    inp["Roughness"].default_value = rough
    inp["Metallic"].default_value = metal
    if emit:
        inp["Emission Color"].default_value = (*c, 1)
        inp["Emission Strength"].default_value = emit
    if bump:
        n = t.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = 62
        n.inputs["Detail"].default_value = 5
        h = t.nodes.new("ShaderNodeBump")
        h.inputs["Strength"].default_value = 0.34
        h.inputs["Distance"].default_value = bump
        t.links.new(n.outputs["Fac"], h.inputs["Height"])
        t.links.new(h.outputs["Normal"], inp["Normal"])
    return m


def obj(m, sm=True):
    o = b.context.object
    o.data.materials.append(m)
    if sm:
        for p in o.data.polygons:
            p.use_smooth = True
    return o


def ell(p, r, m, rot=(0, 0, 0)):
    op.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, location=p, rotation=rot)
    o = obj(m)
    o.scale = r
    return o


def box(p, r, m, d=0.02, rot=(0, 0, 0)):
    op.mesh.primitive_cube_add(location=p, rotation=rot)
    o = obj(m, False)
    o.dimensions = r
    op.object.transform_apply(location=False, rotation=False, scale=True)
    if d:
        v = o.modifiers.new("rolled edges", "BEVEL")
        v.width = d
        v.segments = 4
    return o


def line(points, m, r=0.01):
    c = b.data.curves.new("path", "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = 3
    q = c.splines.new("POLY")
    q.points.add(len(points) - 1)
    for v, p in zip(q.points, points):
        v.co = (*p, 1)
    o = b.data.objects.new("path", c)
    s.collection.objects.link(o)
    c.materials.append(m)
    return o


def mesh(v, f, m):
    a = b.data.meshes.new("surface")
    a.from_pydata(v, [], f)
    a.materials.append(m)
    for p in a.polygons:
        p.use_smooth = True
    o = b.data.objects.new("surface", a)
    s.collection.objects.link(o)
    return o


def grid(a, n, m, closed=False):
    return mesh(
        a,
        [
            (i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j)
            for i in range(len(a) // n - 1)
            for j in range(n if closed else n - 1)
        ],
        m,
    )


def aim(o, p):
    o.rotation_euler = (Vector(p) - o.location).to_track_quat("-Z", "Y").to_euler()


def rig(tint=(1, 0.76, 0.55), power=1):
    for p, e, c, size in [
        ((-4, -5, 6), 570, tint, 4),
        ((3, 2, 4), 950, (0.65, 0.81, 1), 3),
        ((-3, 3, 2), 680, tint, 2),
        ((4, -3, 0), 130, (0.69, 0.79, 1), 3),
    ]:
        op.object.light_add(type="AREA", location=p)
        l = b.context.object
        l.data.energy = e * power
        l.data.color = c
        l.data.size = size
        aim(l, (0, 0, 0))
    op.object.camera_add()
    s.camera = b.context.object


def shoot(name, i, p, look, width, h=1, lens=75):
    file = os.path.abspath("assets/%s%02d.png" % (name, i))
    if name!="motor" and os.path.exists(file) and not os.getenv("REBUILD"):
        return
    s.frame_set(i + 1)
    cam = s.camera
    cam.location = p
    aim(cam, look)
    cam.data.lens = lens
    cam.data.sensor_width = width * lens / (Vector(p) - Vector(look)).length
    cam.data.sensor_fit = "HORIZONTAL"
    s.render.resolution_y = int(s.render.resolution_x * h)
    s.render.filepath = file
    cam.keyframe_insert(data_path="location", frame=i + 1)
    cam.keyframe_insert(data_path="rotation_euler", frame=i + 1)
    op.render.render(write_still=True)


black = mat("carbon", (0.009, 0.012, 0.017), 0.29, 0.42)
rub = mat("rubber", (0.017, 0.019, 0.024), 0.43, 0.07, bump=0.002)
chrome = mat("metal", (0.24, 0.28, 0.32), 0.19, 0.86)
white = mat("ivory", (0.94, 0.93, 0.87))
orange = mat("papaya", (0.9, 0.083, 0.007), 0.22, 0.38)
red = mat("led", (1, 0.012, 0.002), emit=14)


def car():
    clear()
    rig((1,.81,.66),power=.47)
    for j in (-1,1):
        op.object.light_add(type="AREA",location=(j*2.76,-.44,3.9))
        lamp=b.context.object
        lamp.data.energy=237
        lamp.data.shape='RECTANGLE';lamp.data.size=5;lamp.data.size_y=.16
        aim(lamp,(0,0,.32))
    s.render.resolution_x = 1200
    box((0, 0, 0.15), (1.6, 4.3, 0.12), black, 0.055)
    ell((0, 0.18, 0.43), (0.48, 2.18, 0.33), orange)
    ell((0, -.67, .62), (.25, 1.11, .37), orange, (.27,0,0))
    # Tapered cowling, induction scoop and two channels along the engine cover.
    def panel(u,a):
        return ((.105+.151*sin(u*pi)**.74)*cos(a), -1.66+1.92*u,
                .476+.27*u+(.175+.294*u)*sin(a))
    grid([panel(i/44, j*pi/24) for i in range(45) for j in range(48)],48,orange,True)
    ell((0,.223,1.042),(.163,.182,.168),orange)
    ell((0,.34,1.057),(.13,.098,.107),black)
    for k in [-1,1]:
        line([(k*.066,-1.57+1.76*u,.67+.545*u) for u in [i/50 for i in range(51)]],black,.013)
        for j in range(9):
            x=k*(.154+.0037*j)
            line([(x,-.93+.092*j,.848+.023*j),(x*1.25,-.81+.092*j,.664)],rub,.021)
        ell((.863*k,-.284,.229),(.028,1.23,.141),black)
        line([(k*.851,-1.52,.211),(k*.902,.116,.226),(k*.865,.795,.31)],orange,.016)
        box((.502*k,.691,.714),(.093,.24,.072),black)
        line([(.238*k,.685,.55),(.516*k,.668,.706)],black,.014)
    ell((0, 0.46, 0.69), (0.28, 0.56, 0.23), black)
    ell((0, 0.46, 0.78), (0.175, 0.18, 0.195), chrome)
    ell((0, 0.5, 0.8), (0.179, 0.18, 0.09), black)
    line(
        [(0.31 * sin(j * 0.1), 0.42 - 0.5 * cos(j * 0.1), 0.84 + 0.04 * cos(j * 0.1)) for j in range(64)],
        black,
        0.038,
    )
    line([(0, 0.92, 0.6), (0, 0.92, 0.81)], black, 0.036)
    box((0, 1.8, 0.47), (0.36, 1.6, 0.26), orange, 0.125)
    for k in [-1, 1]:
        ell((k * 0.5, -0.32, 0.39), (0.35, 1.07, 0.27), orange)
        ell((k * 0.52, -0.39, 0.288), (0.36, 1.2, 0.14), black)
        for j in range(8):
            ell((k * 0.195, -0.32 + j * 0.064, 0.86), (0.02, 0.017, 0.124), black, (-0.4, 0, 0))
        for y, w in [(-1.53, 0.44), (1.66, 0.36)]:
            x = 0.93 * k

            def wheel(x, r, d, m, bevel):
                op.mesh.primitive_cylinder_add(
                    vertices=72, radius=r, depth=d, location=(x, y, 0.404), rotation=(0, pi / 2, 0)
                )
                o = obj(m)
                v = o.modifiers.new("lip", "BEVEL")
                v.width = bevel
                v.segments = 5

            wheel(x, 0.404, w, rub, 0.064)
            wheel(x, 0.278, w + 0.01, black, 0.01)
            wheel(x, 0.18, w + 0.025, chrome, 0.01)
            wheel(x, 0.16, w + 0.03, black, 0.01)
            wheel(x, 0.05, w + 0.05, chrome, 0.01)
            for j in range(7):
                op.mesh.primitive_torus_add(major_radius=.402,minor_radius=.003,location=(x+w*(j-3)*.093,y,.404),rotation=(0,pi/2,0))
                obj(rub)
            for r, m in [(0.32, chrome), (.313,orange),(.285,chrome), (.219,rub),(.196,black), (0.143, rub)]:
                op.mesh.primitive_torus_add(
                    major_radius=r,
                    minor_radius=0.005,
                    location=(x + k * (w / 2 + 0.009), y, 0.404),
                    rotation=(0, pi / 2, 0),
                )
                obj(m)
            for z in [0.27, 0.49]:
                for j in [-1, 1]:
                    line([(x, y, 0.4), (0.05 * k, y + j * 0.43, z)], black, 0.035)
            line([(x, y, 0.4), (0.12 * k, y, 0.58)], chrome, 0.024)
        box((k * 0.785, -2.04, 0.879), (0.046, 0.554, 0.49), black)
        box((k * 0.81, -2.04, 0.92), (0.012, 0.55, 0.38), orange, 0.006)
        for j in range(5):
            line([(.24*k,-1.95,.25+j*.036),(.86*k,-1.54,.23+j*.037)],chrome if j==3 else black,.013)
        box((k*.756,-2.155,.752),(.061,.359,.306),rub,.028)
        for j in range(9):
            box((k * 0.783, -2.329, 0.8 + j * 0.024), (0.027, 0.012, 0.016), red, 0.003)
        box((k * 0.19, -1.905, 0.56), (0.04, 0.2, 0.72), black, 0.02, (-0.26, 0, 0))
    for j in range(4):
        box(
            (0, 2.39 + j * 0.105, 0.24 - j * 0.04),
            (2.02, 0.124, 0.039),
            orange if j == 0 else black,
            0.016,
            (0.25, 0, 0),
        )
    for j in range(9):
        box((0.13 * (j - 4), -1.952, 0.167), (0.025, 0.55, 0.23), black, 0.01, (-0.18, 0, 0))
    box((0, -1.9, 0.355), (0.32, 0.51, 0.39), black)
    for j in range(2):
        box((0, -2.09, 0.73 + j * 0.078), (1.57, 0.41, 0.057), black, 0.02, (-0.14, 0, 0))
    box((0, -2.128, 0.965), (1.56, 0.328, 0.283), orange, 0.04, (-0.2, 0, 0))
    for z in [0.82, 1.106]:
        box((0, -2.296, z), (1.54, 0.023, 0.022), black, 0.01)
    op.object.text_add(location=(0, -2.309, 0.947), rotation=(pi / 2 - 0.19, 0, 0))
    o = b.context.object
    o.data.body = "Astra"
    o.data.align_x = "CENTER"
    o.data.align_y = "CENTER"
    o.data.size = 0.205
    o.data.offset = 0.003
    o.data.materials.append(white)
    for j in range(5):
        for k in range(4):
            box((0.029 * (k - 1.5), -2.174, 0.231 + j * 0.03), (0.022, 0.03, 0.021), red, 0.005)
    for j in range(2):
        op.mesh.primitive_cylinder_add(
            radius=0.098 - j * 0.02,
            depth=0.19 + j * 0.01,
            location=(0, -2.137, 0.536),
            rotation=(pi / 2, 0, 0),
        )
        obj(black if j else chrome)
    # A continuous orbit in the corner. Export wheel and rear light projections
    # from the exact camera used to render each transparent pass.
    from bpy_extras.object_utils import world_to_camera_view
    import json
    contacts=[]
    for i in range(65):
        if i<16:
            a=0; h=.044+i*.024
        elif i<50:
            a=(i-16)*.029
            h=.092+.083*sin(pi*(i-16)/33)
        else:
            a=.05+(i-50)*.064
            h=.109+(i-50)*.042
        width=3.78+2.69*sin(a)
        target=(0,-.15*sin(a)-.51*(1-sin(a)),.51)
        shoot("motor",i,(-8.3*sin(a),-8.3*cos(a),.4+8.3*h),target,width,.84)
        def project(x,y,z):
            q=world_to_camera_view(s,s.camera,Vector((x,y,z)))
            return [float(q.x-.5),float((.5-q.y)*.84)]
        contacts.append([project(x,y,0) for x in (-.93,.93) for y in (-1.53,1.66)]
                        +[project(0,-2.175,.294),project(-.78,-2.33,.89),project(.78,-2.33,.89)])
    with open("assets/contact.json","w") as f:json.dump(contacts,f)

def blend(a, b, x):
    p = min(1, max(0, (x-a)/(b-a)))
    return p*p*(3-2*p)


def fish():
    clear()
    rig((1,0.72,0.41),power=0.86)
    s.render.resolution_x = 805
    clay = mat("carrot clay",(1,.108,.006),.55,bump=.036)
    gold = mat("marigold",(.98,.25,.019),.51,bump=.022)
    lip = mat("mouth",(.23,.018,.002))
    dark = mat("inside",(.065,.004,.002))
    cream=mat("eyes",(1,.8,.46),.32)
    ell((0,0,0),(1,.54,.7),clay)
    for j in range(7):
        ell((j*.155-.61,0,.586+.105*sin(.52*j)),(.172,.109,.145),clay,(0,.43,0))
    moving=set(s.objects)
    for i in range(79):
        t=(1784+2*i)/24
        angle=.026+1.29*blend(75.39,76.21,t)*(1-blend(76.49,77.55,t))+.182*sin(t*4.1)
        flap=.7*sin(13*t)
        blink=max(0,1-abs(76.04-t)*8,1-abs(78.02-t)*8)
        for k in [-1,1]:
            ell((-1.07,.25*flap,k*.204),(.33,.174,.324),clay,(0,k*.41,-flap))
            ell((-.21,k*(.55+.148*flap),.023+.079*flap),(.435,.15,.24),gold,(0,flap*.44,-k*(.43+flap*.6)))
            ell((.629,k*.369,.159),(.287,.173,.31),lip)
            ell((.664,k*.385,.159),(.275,.187,.282),clay)
            z=.261*(1-.88*blink)
            ell((.677,k*.411,.151),(.26,.173,z),cream)
            if blink<.62:
                ell((.835,k*.49,.139-.034*sin(t*6)),(.118,.105,z*.49),black)
                ell((.914,k*.558,.186-.034*sin(t*6)),(.034,.028,.034),white)
            else:
                ell((.689,k*.428,.143),(.263,.172,.034),lip)
            ell((.558,k*.35,.459+sin(7*t)*.033),(.2,.083,.057),lip,(0,.25+.14*cos(t*3),k*.26))
        op.mesh.primitive_torus_add(major_radius=.136,minor_radius=.057,location=(.992,0,-.088),rotation=(0,pi/2,0))
        mouth=obj(clay)
        mouth.scale.x=1+.22*sin(t*13)
        ell((.999,0,-.088),(.022,.143,.14*mouth.scale.x),dark)
        shoot("clay",i,(7*sin(angle),-7*cos(angle),.65),(-.129,0,0),3.08,.74)
        for o in set(s.objects)-moving:b.data.objects.remove(o,do_unlink=True)


def whale():
    clear()
    rig((1,.81,.54),.86)
    s.render.resolution_x=1090
    skin=mat("wet slate",(.018,.036,.057),.26,bump=.026)
    pale=mat("pleats",(.66,.62,.51),.41,bump=.03)
    spots=mat("scar",(.37,.33,.24),.43)
    # Broken pigmentation on the dorsum
    tree=skin.node_tree
    n=tree.nodes.new("ShaderNodeTexNoise")
    n.inputs["Scale"].default_value=27
    n.inputs["Detail"].default_value=5
    ramp=tree.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position=.51
    ramp.color_ramp.elements[0].color=(.009,.017,.028,1)
    ramp.color_ramp.elements[1].position=.76
    ramp.color_ramp.elements[1].color=(.097,.136,.164,1)
    tree.links.new(n.outputs["Fac"],ramp.inputs[0])
    tree.links.new(ramp.outputs[0],tree.nodes.get('Principled BSDF').inputs['Base Color'])
    def spine(t):
        return (.05*cos(7*t)+.058*sin(t*pi)+.06*t
            +(1-t)**2*(.63*sin(phase-5*t)-.07))
    def point(t,a):
        r=(.49+.19*t)*sin(pi*t)**.42*(.105+1.15*t**.71)
        r+=.009*sin(51*a)*blend(.35,.64,t)*blend(1,.92,t)*blend(-.23,-.48,sin(a))
        return (5*t-2.46,r*cos(a),r*sin(a)+spine(t))
    def fin(k,u,a):
        # Long scalloped pectorals sweep through the water on their own arc.
        span=sin(pi*u)**.54
        length=u*1.64
        theta=.36+.36*sin(phase*.87+k*.4)
        if breach: theta=(.52 if k<0 else -.94)+.29*cos(phase+k*.26)
        rib=(.255-.107*u)*span*(1+.063*sin(62*u))
        return (.86-.58*u-.46*u*u+rib*cos(a),
                k*(.345+length*cos(theta)+.039*sin(a)*span),
                spine(.672)-.127-length*sin(theta)+.086*sin(a)*span+.12*u*u)
    static=set(s.objects)
    for i in range(91):
        breach=i<43
        u=i/42
        phase=2.4+u*4 if breach else (i-43)*pi/24
        whale=grid([point(j/128,a*pi/96) for j in range(129) for a in range(192)],192,skin,True)
        whale.data.materials.append(pale)
        for p in whale.data.polygons:
            j,a=divmod(p.index,192)
            axial=j/128
            if sin(a*pi/96)<-.27-.093*sin(j*.21)-.067*sin(a*2+j*.95) and axial>.33+.068*cos(a*1.71):
                p.material_index=1
        random.seed(87)
        for k in [-1,1]:
            flipper=grid([fin(k,j/76,a*pi/20) for j in range(77) for a in range(40)],40,skin,True)
            flipper.data.materials.append(pale)
            for p in flipper.data.polygons:
                if p.index%40>21 or (p.index%40<4 and p.index//40>33):p.material_index=1
            def fluke(j,a):
                return (-2.32-.54*j+(.31-.24*j)*cos(a)*(1-j)**.29,
                    k*1.085*j,spine(.027)+.12*j+.084*sin(a)*(1-j)**.52+.27*(1-cos(phase))*(.22*cos(a)-.47*j))
            grid([fluke(j/35,a*pi/14) for j in range(36) for a in range(28)],28,skin,True)
            # Eye, lips and two rows of rostral tubercles
            A=0 if k==1 else pi
            ell(point(.798,A-.178*k),(.049,.035,.039),black)
            line([point(.81+.189*j/34,A-k*(.06+.19*sin(j/34*pi))) for j in range(35)],black,.012)
            for j in range(21):
                t=.766+random.random()*.223
                a=A+k*(.07+.74*random.random())
                r=random.uniform(.011,.029)
                ell(point(t,a),(r,r,r),spots if j%4==0 else skin)
        ell((-1.03,0,spine(.283)+.287),(.167,.031,.138),skin,(0,-.7,0))
        a= -.23+.41*blend(0,.66,u) if breach else .56+.13*sin(phase)
        shoot("baleen",i,(1.53,-10*cos(a),-10*sin(a)),(-.1,0,0),6.46,.701)
        for o in set(s.objects)-static: b.data.objects.remove(o,do_unlink=True)


def pilot(run):
    clear()
    rig(power=0.69)
    s.render.resolution_x = 790 if run else 918
    suit = mat("nylon", (0.91, 0.101, 0.009), 0.58, bump=0.036)
    ell((0, 0, 0.394), (0.302, 0.191, 0.514), suit)
    ell((0, 0, 0.981), (0.19, 0.193, 0.213), orange)
    ell((0, 0.011, 0.985), (0.194, 0.199, 0.094), black)
    ell((0, -0.021, 1.058), (0.178, 0.186, 0.026), white)
    ell((0, 0, 0.04), (0.28, 0.183, 0.223), suit)
    web=mat('straps',(.046,.054,.065),.61,bump=.014)
    piping=mat('stitching',(.43,.043,.004),.77)
    for k in [-1,1]:
        for j in range(3):
            line([(k*(.029+j*.028),-.181,.91),(k*(.031+j*.027),-.2,1.016),
                  (k*.084,-.093,1.164)],web,.008)
        box((k*.181,-.05,.96),(.027,.103,.116),web,.012)
        for z in [.105,.31,.63]:
            line([(k*.083,-.23,z),(k*.172,-.222,z),(k*.264,-.152,z+.02)],web,.027)
            box((k*.191,-.245,z),(.061,.014,.062),chrome,.005)
            box((k*.191,-.257,z),(.043,.015,.038),rub,.005)
        line([(k*.258,-.094,.64),(k*.298,-.078,.38),(k*.26,-.091,.097)],piping,.013)
        line([(k*.266,-.13,.153),(k*.105,-.198,.053),(k*.091,-.18,-.082)],black,.032)
    for k in [-1, 1]:
        if not run:

            def surf(t, u):
                w = 0.334 + 0.79 * t
                return (
                    k * w * u,
                    0.105*u*u - 0.057*abs(sin(u*11*pi+.21*sin(t*6))) - 0.108 + .005*sin(t*60+u*18)+.003*cos(u*42-t*37),
                    -1.02 + 1.78 * t - 0.39 * u**2 * t**4 + 0.144 * (1 - t) ** 4 * (1 - u),
                )

            grid([surf(i / 40, j / 128) for i in range(41) for j in range(129)], 129, suit)
            for j in range(12):
                line([surf(i / 40, j / 11) for i in range(41)], piping, 0.005)
            for j in range(2,11):
                for idx in range(6):
                    line([surf((idx*6+i)/40,j/11+.012) for i in range(6)],piping,.0015)
            for t in [0, 0.032, 0.92, 0.947, 1]:
                line([surf(t, j / 36) for j in range(37)], black, 0.009)
            line([surf(i / 40, 1) for i in range(41)], black, 0.022)
            line([(.208*k,-.021,.683),(.644*k,-.014,.543),(1.05*k,-.012,.344)], suit,.116)
            for j in [.16,.2,.51,.8,.84,.88]:
                line([((.208+.842*j)*k,-.022,.683-.339*j),((.217+.842*j)*k,-.022,.68-.339*j)],black if j!=.84 else white,.118)
            ell((1.005 * k, 0, 0.337), (0.094, 0.086, 0.1), black)
        line(
            [(k * 0.212, -0.115, 0.772), (k * 0.147, -0.207, 0.293), (k * 0.22, -0.137, 0.073)],
            black,
            0.044,
        )
        box((k * 0.162, -0.24, 0.474), (0.078, 0.038, 0.056), chrome)
    box((0, -0.183, 0.492), (0.332, 0.178, 0.64), black, 0.075)
    box((0, -0.274, 0.496), (0.246, 0.052, 0.546), rub, 0.053)
    box((0,-.31,.47),(.043,.018,.54),suit)
    for k in [-1,1]:
        box((k*.112,-.306,.452),(.035,.021,.53),black,.008)
        line([(k*.112,-.311,.65),(k*.164,-.264,.406),(k*.077,-.308,.264)],web,.014)
        for j in range(3):
            box((k*.104,-.326,.254+j*.185),(.042,.015,.024),chrome,.004)
        box((k*.112,-.331,.294),(.058,.015,.11),web,.011)
    box((0,-.32,.596),(.146,.028,.089),rub,.018)
    line([(-.034,-.335,.59),(0,-.336,.618),(.034,-.335,.59)],white,.005)
    box((0, -0.104, 0.068), (0.508, 0.196, 0.079), black)
    for i in range(18 if run else 25):
        parts = []
        for k in [-1, 1]:
            a = k * sin(i * pi / 9) if run else 0

            def limb(p, q, r, m):
                v = Vector(q) - Vector(p)
                parts.append(
                    ell(
                        (Vector(p) + Vector(q)) * 0.5,
                        (r, r, v.length * 0.63),
                        m,
                        v.to_track_quat("Z", "Y").to_euler(),
                    )
                )

            hip = (k * 0.132, 0, 0.03)
            knee = (k * 0.197, 0.364 * a, -0.46 + 0.158 * a * a)
            ank = (k * (0.172 if run else .291), 0.299 * a - 0.482 * max(0, -a), knee[2] - 0.52 + 0.29 * abs(a))
            limb(hip, knee, 0.151, suit)
            limb(knee, ank, 0.108, suit)
            parts.append(ell(ank, (0.113, 0.173, 0.105), black))
            parts.append(ell((ank[0],ank[1]-.093,ank[2]-.015),(.107,.103,.128),rub))
            def band(p,q,f,r,m):
                P=Vector(p).lerp(Vector(q),f);D=Vector(q)-Vector(p)
                parts.append(ell(P,(r,r,.039),m,D.to_track_quat("Z","Y").to_euler()))
            band(hip,knee,.304,.158,web)
            band(knee,ank,.725,.114,black)
            band(knee,ank,.78,.107,white)
            if run:
                elbow = (k * 0.386, -0.279 * a, 0.39)
                hand = (k * 0.335, 0.19 - 0.396 * a, 0.228 - 0.23 * a)
                limb((k * 0.2, 0, 0.697), elbow, 0.124, suit)
                limb(elbow, hand, 0.104, suit)
                band((k*.2,0,.697),elbow,.44,.129,black)
                band(elbow,hand,.66,.11,web)
                parts.append(ell(hand, (0.079, 0.106, 0.093), black))
        a = -0.47 + 0.079 * i if not run else -0.06
        shoot(
            "sprint" if run else "flight",
            i,
            (0, -7 * cos(a), 7 * sin(a)),
            (0, 0, 0),
            1.55 if run else 2.6,
            1.73 if run else 1.09,
        )
        for o in parts:
            b.data.objects.remove(o, do_unlink=True)


for tag in sys.argv[sys.argv.index("--") + 1 :]:
    {"fish": fish, "whale": whale, "pilot": lambda: pilot(False), "run": lambda: pilot(True), "car": car}[
        tag
    ]()
