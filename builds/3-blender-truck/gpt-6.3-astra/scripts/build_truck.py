"""Build the MERIDIAN expedition pickup in Blender 5.2. All coordinates in metres."""
import bpy, math, os, time
import numpy as np
from math import sin,cos,pi,sqrt,atan2,asin,radians
from mathutils import Vector as V, Euler, Matrix, Quaternion
start=time.monotonic()
S=bpy.context.scene
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.unit_settings.system='METRIC'
S.render.engine='BLENDER_EEVEE'
S.render.resolution_x,S.render.resolution_y,S.render.resolution_percentage=1920,1080,100
S.frame_start,S.frame_end,S.render.fps=1,336,24
S.render.use_motion_blur=False
S.eevee.taa_render_samples=64
S.eevee.use_shadows=True
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
cols={}
for n in 'BODY INTERIOR CHASSIS DRIVETRAIN FRONT_SUSPENSION REAR_SUSPENSION WHEELS RIG ROAD CAMERAS LIGHTS'.split():
    cols[n]=bpy.data.collections.new(n)
    S.collection.children.link(cols[n])
C='RIG'
P=None
def obj(n,data=None,p=False,c=None):
    o=bpy.data.objects.new(n,data)
    cols[c or C].objects.link(o)
    o.parent=P if p is False else p
    return o
def node(n,loc=(0,0,0),p=False):
    o=obj(n,None,p,'RIG')
    o.location=loc
    o.empty_display_size=.06
    return o
def mat(name,base,metal=0,rough=.45,emit=0,noise=None):
    m=bpy.data.materials.new(name)

    m.diffuse_color=(*base,1)
    m.metallic=metal
    m.roughness=rough
    nt=m.node_tree
    b=nt.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=m.diffuse_color
    b.inputs['Metallic'].default_value=metal
    b.inputs['Roughness'].default_value=rough
    if emit:
        b.inputs['Emission Color'].default_value=m.diffuse_color
        b.inputs['Emission Strength'].default_value=emit
    if noise:
        ns=nt.nodes.new('ShaderNodeTexNoise'); ns.location=(-680,160)
        ns.inputs['Scale'].default_value=noise[0]
        ns.inputs['Detail'].default_value=4
        mix=nt.nodes.new('ShaderNodeValToRGB');mix.location=(-410,220)
        for e,k,t in zip(mix.color_ramp.elements,[.29,.74],[base,noise[1]]):
            e.position=k;e.color=(*t,1)
        bump=nt.nodes.new('ShaderNodeBump');bump.location=(-280,-180)
        bump.inputs['Strength'].default_value=.2
        bump.inputs['Distance'].default_value=noise[2]
        nt.links.new(ns.outputs['Fac'],mix.inputs[0]);nt.links.new(mix.outputs[0],b.inputs[0])
        nt.links.new(ns.outputs['Fac'],bump.inputs['Height']);nt.links.new(bump.outputs[0],b.inputs['Normal'])
    return m
green=mat('01   /   Alpine pine • satin',(.047,.168,.105),.48,.32)
green.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value=.26
deep=mat('02   /   Spruce shadow',(.024,.082,.057),.36,.38)
trim=mat('03   /   Textured graphite',(.034,.045,.054),.19,.49)
black=mat('04   /   Seals & recesses',(.009,.013,.018),.08,.52)
piano=mat('05   /   Black ceramic',(.014,.021,.024),.42,.19)
steel=mat('06   /   Gunmetal',(.113,.145,.174),.72,.32)
frame=mat('07   /   Chassis • phosphate',(.052,.068,.081),.56,.42)
alloy=mat('08   /   Cut alloy',(.51,.55,.57),.82,.26)
cast=mat('09   /   Cast aluminium',(.30,.344,.36),.68,.42,noise=(66,(.42,.45,.46),.0007))
zinc=mat('10   /   Zinc fasteners',(.43,.45,.42),.72,.3)
bronze=mat('11   /   Pale bronze',(.42,.256,.116),.76,.31)
gold=mat('12   /   Damper • saffron',(.89,.335,.034),.45,.32)
red=mat('13   /   Oxide calipers',(.56,.066,.024),.32,.32)
hot=mat('14   /   Stainless • heated',(.36,.283,.203),.73,.34)
rub=mat('15   /   Basalt rubber',(.026,.029,.032),.02,.69,noise=(33,(.067,.064,.058),.001))
lug=mat('16   /   Dust in tread',(.046,.044,.04),.01,.74,noise=(52,(.107,.095,.075),.0014))
leather=mat('17   /   Saddle hide',(.245,.115,.059),0,.54)
cloth=mat('18   /   Upholstery',(.066,.075,.076),0,.69)
glass=mat('19   /   Smoked solar glass',(.052,.118,.15),.26,.145)
glass.surface_render_method='BLENDED'
glass.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=.51
glass.diffuse_color=(.058,.12,.145,.80)
white=mat('20   /   LED • ivory',(1,.804,.51),.16,.19,4.2)
tail=mat('21   /   Ruby lens',(.48,.006,.007),.25,.21,.45)
stop=mat('22   /   Brake guide',(1,.017,.007),.16,.22,2.4)
amber=mat('23   /   Amber marker',(.94,.233,.018),.16,.2,1.6)
ice=mat('24   /   Instrument light',(.16,.61,.69),.2,.26,1.1)
def finish(o,m,b=0,smooth=False):
    if m:o.data.materials.append(m)
    if smooth:
        for f in o.data.polygons:f.use_smooth=True
    if b:
        mod=o.modifiers.new('Rolled edges','BEVEL')
        mod.width=b;mod.segments=3 if b>=.008 else 2;mod.harden_normals=True
        mod.limit_method='ANGLE';mod.angle_limit=.32
        o.modifiers.new('Face normals','WEIGHTED_NORMAL')
    return o
def mesh(n,v,f,m,b=0,p=False,smooth=False):
    d=bpy.data.meshes.new(n)
    d.from_pydata(v,[],f);d.update()
    return finish(obj(n,d,p),m,b,smooth)
def loft(n,rings,m,b=0,p=False,smooth=False,flip=False):
    k=len(rings[0]);l=len(rings)
    f=[tuple(reversed(range(k))),tuple(range((l-1)*k,l*k))]
    for a in range(0,(l-1)*k,k):
        for j in range(k):
            i=a+j;h=a+(j+1)%k;f.append((i,h,h+k,i+k))
    if flip:f=[tuple(reversed(t)) for t in f]
    return mesh(n,sum(rings,[]),f,m,b,p,smooth)
def box(n,loc,d,m,b=.005,p=False,rot=None):
    x,y,z=[a/2 for a in d]
    o=loft(n,[[(-x,-y,h),(x,-y,h),(x,y,h),(-x,y,h)] for h in (-z,z)],m,b,p)
    o.location=loc
    if rot:o.rotation_euler=rot
    return o
def area(q):
    return sum(x*z1-x1*z for (x,z),(x1,z1) in zip(q,q[1:]+q[:1]))
def side(n,q,y,t,m,b=.004,p=False,slope=0,ref=1.2):
    return loft(n,[[(x,a+slope*(z-ref),z) for x,z in q] for a in (y-t/2,y+t/2)],m,b,p,flip=area(q)>0)
def face(n,q,x,t,m,b=.004,p=False):
    return loft(n,[[(a,y,z) for y,z in q] for a in (x-t/2,x+t/2)],m,b,p,flip=area(q)<0)
def plan(n,q,z,t,m,b=.004,p=False):
    return loft(n,[[(x,y,a) for x,y in q] for a in (z-t/2,z+t/2)],m,b,p,flip=area(q)<0)
def align(a,b,axis='Z'):
    return (V(b)-V(a)).to_track_quat(axis,'Y' if axis=='Z' else 'Z')
def quat(o,q):
    o.rotation_mode='QUATERNION';o.rotation_quaternion=q
    return o
def bar(n,a,b,w,h,m,r=.004,p=False):
    return quat(box(n,(V(a)+V(b))/2,((V(b)-V(a)).length,w,h),m,r,p),align(a,b,'X'))
def cyl(n,a,b,r,m,bev=.002,N=28,p=False):
    h=(V(a)-V(b)).length/2
    q=[(r*cos(i*2*pi/N),r*sin(i*2*pi/N)) for i in range(N)]
    o=loft(n,[[(x,y,z) for x,y in q] for z in (-h,h)],m,bev,p)
    o.location=(V(a)+V(b))/2
    for f in list(o.data.polygons)[2:]:f.use_smooth=N>10
    return quat(o,align(a,b))
def axle(n,loc,r,t,m,axis=1,bev=.002,N=32,p=False):
    a=V(loc);u=V();u[axis]=t/2
    return cyl(n,a-u,a+u,r,m,bev,N,p)
def nut(loc,r=.012,axis=2,m=zinc,p=False):
    return axle('Hex • M'+str(round(r*1300)),loc,r,r*1.04,m,axis,.0009,6,p)
def pipe(n,pts,r,m,p=False,soft=False,closed=False):
    d=bpy.data.curves.new(n,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=3;d.resolution_u=6;d.use_fill_caps=True
    sp=d.splines.new('BEZIER' if soft else 'POLY')
    v=sp.bezier_points if soft else sp.points;v.add(len(pts)-1)
    for a,u in zip(v,pts):
        a.co=tuple(u) if soft else (*u,1)
        if soft:a.handle_left_type=a.handle_right_type='AUTO'
    sp.use_cyclic_u=closed
    d.materials.append(m)
    return obj(n,d,p)
def ring(n,loc,R,r,m,axis=1,p=False,N=56):
    return pipe(n,[tuple(V(loc)+V([(R*cos(2*pi*i/N) if j==(axis+1)%3 else R*sin(2*pi*i/N) if j==(axis+2)%3 else 0) for j in range(3)])) for i in range(N)],r,m,p,closed=True)
def ellipse(n,x,y,z,rx,ry,rz,m,p=False):
    return loft(n,[[(x+rx*cos(a*pi/18)*cos(i*pi/16),y+ry*cos(a*pi/18)*sin(i*pi/16),z+rz*sin(a*pi/18)) for i in range(32)] for a in range(-9,10)],m,0,p,True)
def label(n,txt,loc,size,m,rot,p=False):
    d=bpy.data.curves.new(n,'FONT');d.body=txt;d.align_x='CENTER';d.align_y='CENTER';d.size=size;d.extrude=.0012;d.bevel_depth=.0004;d.materials.append(m)
    o=obj(n,d,p);o.location=loc;o.rotation_euler=rot;return o
root=node('CTRL • Forward travel  +X')
body=node('CTRL • Body heave | pitch | roll',p=root)
rear=node('CTRL • Rear solid axle | articulation',p=root)
P=body
C='BODY'
# Sill, cab back, shoulder and inset door skins
# Stepped floor and a pressed tunnel above the transmission.
box('Cab floor • rear',(-.45,0,.7),(1.146,1.65,.053),deep,.012)
section=[(-.825,.675),(-.229,.675),(-.18,.771),(.18,.771),(.229,.675),(.825,.675),(.825,.726),(.25,.726),(.202,.807),(-.202,.807),(-.25,.726),(-.825,.726)]
face('Cab floor • transmission tunnel',section,.581,.928,deep,.009)
for s in [-1,1]:
    box('Door gasket',(.023,s*.868,.91),(2.105,.032,.54),black,.014)
    for j in range(4):
        box('Floor pressing',(-.342+.353*j,s*.615,.672),(.296,.052,.015),deep,.007)
    box('Cab floor • sill seam',(.012,s*.754,.646),(2.04,.03,.076),deep,.007)
    bar('Roof drip moulding',(-.92,s*.737,1.779),(.58,s*.737,1.779),.022,.022,piano,.007)
    # Wrap the rear corner of the cab from the backlight edge into the C pillar.
    loft('Backlight surround',[[(-1.078+d,s*y,1.182) for d,y in [(-.02,.715),(-.02,.862),(.034,.862),(.034,.715)]],
                               [(-1.005+d,s*y,1.746) for d,y in [(-.02,.706),(-.02,.745),(.034,.745),(.034,.706)]]],green,.009,flip=s>0)
    box('Blackout • box separation',(-1.054,s*.874,.849),(.036,.032,.598),black,.006)
    for x in [-.68,.33]:
        box('Rack crossbar foot',(x,s*.624,1.888),(.092,.083,.047),trim,.013)
        box('Rack cap',(x,s*.769,1.909),(.076,.039,.046),piano,.012)
for x in [-.68,.33]:
    box('Load crossbar',(x,0,1.907),(.071,1.537,.038),steel,.013)
    box('Anti-slip insert',(x,0,1.927),(.037,1.446,.006),rub,.002)
def skin(n,x0,x1,s):
    profile=[(.55,.845),(.55,.888),(.616,.922),(.68,.926),(.715,.917),(.985,.926),(1.098,.944),(1.128,.945),(1.183,.905),(1.194,.875),(1.194,.845)]
    return face(n,[(s*y,z) for z,y in profile],(x0+x1)/2,x1-x0,green,.006)
for s in (-1,1):
    for a,b in [(-1.035,-.087),(-.078,1.046)]:
        skin('Rear door • pressed skin' if a<-.1 else 'Front door • pressed skin',a,b,s)
        x=a+.171
        box('Recess • keyless pull',(x,s*.941,1.047),(.215,.018,.054),deep,.009)
        box('Bridge handle',(x,s*.966,1.051),(.169,.045,.029),trim,.012)
        for j in [-1,1]:box('Handle stand',(x+j*.07,s*.95,1.05),(.021,.047,.027),trim)
        box('Belt moulding',((a+b)/2,s*.893,1.192),(b-a,.048,.033),piano,.006)
        box('Stone guard',((a+b)/2,s*.916,.608),(b-a-.023,.028,.073),trim,.008)
    box('Tubular step tread',(0,s*.963,.488),(2.04,.154,.052),trim,.019)
    for i in range(25):box('Grip flute',(-.933+i*.078,s*.973,.517),(.036,.108,.008),steel,.003)
    for x in [-.73,.71]:bar('Step outrigger',(x,s*.425,.47),(x,s*.974,.465),.055,.048,frame)
    # Continuous raked window apertures. Offset glass and channels from garnish.
    rearwin=[(-.971,1.248),(-.934,1.596),(-.872,1.718),(-.148,1.718),(-.148,1.227),(-.90,1.227)]
    frontwin=[(-.021,1.227),(-.021,1.718),(.542,1.718),(.635,1.662),(1.026,1.258),(.988,1.227)]
    def garnish(n,q,y,t,m,b=.005):
        return side(n,q,s*y,t,m,b,slope=-s*.269)
    for q in [rearwin,frontwin]:
        garnish('Laminated side glass • 9 mm',q,.86,.009,glass,.004)
        for y,r,m in [(.871,.027,black),(.889,.009,steel)]:
            pipe('Window rebate',[(x,s*(y-.269*(z-1.2)),z) for x,z in q],r,m,closed=True)
    garnish('Rear quarter post',[(-1.087,1.174),(-1.014,1.696),(-.946,1.775),(-.846,1.775),(-.922,1.585),(-.952,1.178)],.855,.069,green,.014)
    garnish('B pillar',[(-.145,1.19),(-.145,1.755),(-.019,1.755),(-.019,1.19)],.866,.051,piano)
    garnish('Front pillar',[(.526,1.745),(.63,1.766),(1.176,1.196),(1.032,1.19)],.851,.08,green,.009)
    garnish('Vent divider',[(-.798,1.215),(-.798,1.73),(-.774,1.73),(-.774,1.215)],.863,.026,piano)
    garnish('Mirror sail',[(.828,1.205),(.858,1.406),(1.053,1.205)],.88,.038,trim)
    bar('Mirror arm',(.93,s*.858,1.246),(.89,s*1.042,1.298),.046,.063,piano,.012)
    box('Mirror housing',(.879,s*1.067,1.344),(.144,.222,.138),trim,.046)
    box('Mirror cap',(.916,s*1.067,1.373),(.092,.215,.091),green,.033)
    box('Mirror silver',(.805,s*1.067,1.346),(.011,.178,.095),alloy,.005)
    box('Turn repeater',(.959,s*1.094,1.345),(.009,.14,.012),white,.003)
    bar('Roof rail',(-.932,s*.626,1.863),(.525,s*.626,1.863),.048,.047,trim,.019)
    for x in [-.84,.423]:box('Rail foot',(x,s*.626,1.829),(.166,.069,.062),trim,.016)
    box('Trim badge',(.802,s*.921,.798),(.284,.009,.05),deep,.004)
    label('Series inlay','T R A I L   /   4',(.802,s*.926,.798),.034,alloy,(pi/2,0,pi/2+s*pi/2))
box('Cab • floating roof',(-.183,0,1.778),(1.67,1.493,.101),green,.048)
box('Headliner',(-.19,0,1.735),(1.51,1.422,.05),cloth,.022)
box('Cab back',(-1.048,0,.951),(.083,1.728,.528),green,.025)
box('Privacy backlight',(-1.037,0,1.472),(.016,1.473,.562),glass,.007,rot=(0,.143,0))
for y in [-.258,.258]:bar('Slider channel',(-1.08,y,1.193),(-1.004,y,1.746),.021,.021,piano)
box('High stop strip',(-1.025,0,1.776),(.022,.46,.032),stop)
def screen(n,rows,m,t):
    return loft(n,[[(x-d,-y,z),(x+d,-y,z),(x+d,y,z),(x-d,y,z)] for x,y,z,d in [(x,y,z,t) for x,y,z in rows]],m,.004)
screen('Windshield • laminated',[(1.125,.862,1.208),(.612,.714,1.756)],glass,.008)
box('Cowl intake',(1.153,0,1.232),(.122,1.648,.061),trim,.023)
for s in [-1,1]:
    bar('Wiper arm',(1.108,s*.328,1.246),(1.055,s*.412-.26,1.313),.014,.012,trim)
    bar('Wiper blade',(1.051,s*.42-.339,1.316),(1.08,s*.42+.252,1.289),.018,.015,black)
# Arches are swept over the actual openings, with inner returns.
arch=[(-.527,.487),(-.502,.655),(-.39,.817),(-.232,.915),(.232,.915),(.39,.817),(.502,.655),(.527,.487)]
outer=[(-.571,.487),(-.561,.681),(-.433,.869),(-.249,.975),(.249,.975),(.433,.869),(.561,.681),(.571,.487)]
for s in [-1,1]:
    for c in [-1.6,1.6]:
        L,R=(-2.551,-1.071) if c<0 else (1.055,2.51)
        boundary=[(L,.53)]+[(c+x,max(.53,z)) for x,z in arch]+[(R,.53)]
        # shoulder lines continue forward and rearward
        rings=[]
        for x,z in boundary:
            h=1.19 if c<0 else 1.201-.065*max(0,x-1.86)
            rings.append([(x,s*y,k) for y,k in [(.792,z),(.923,z),(.944,1.095),(.945,1.125),(.897,h),(.792,h)]])
        loft('Box flank' if c<0 else 'Front wing',rings,green,.009,flip=s<0)
        rings=[]
        for (x,z),(u,h) in zip(arch,outer):
            rings.append([(c+a,s*y,k) for a,y,k in [(x,.898,z),(x,.996,z),(u,1.001,h-.014),(u,.971,h),(u,.905,h)]])
        loft('Octagonal overfender',rings,trim,.009,flip=s<0)
        pipe('Flare highlight',[(c+(u+x)/2,s*1.0,(h+z)/2) for (x,z),(u,h) in zip(arch[1:-1],outer[1:-1])],.004,steel)
        for (x,z),(u,h) in zip(arch[1:-1],outer[1:-1]):
            nut((c+(u+x)/2,s*1.003,(h+z)/2),.008,1,steel)
        loft('Wheelhouse liner',[[(c+x,s*y,z+k) for y,k in [(.616,0),(.94,0),(.94,.019),(.616,.019)]] for x,z in arch],black,.005,flip=s<0)
        box('Mud shield',(c-.504,s*.815,.416),(.023,.292,.201),trim,.009,rot=(0,.14,0))
    if s>0:
        side('Filler recess',[(-2.442,.872),(-2.251,.872),(-2.251,1.042),(-2.442,1.042)],.938,.014,black,.006,slope=.038,ref=.958)
        side('Fuel door',[(-2.435,.88),(-2.258,.88),(-2.258,1.034),(-2.435,1.034)],.943,.012,green,.005,slope=.038,ref=.958)
    box('Box rail protector',(-1.847,s*.85,1.205),(1.467,.15,.045),trim,.012)
    box('Box side liner',(-1.824,s*.78,1.079),(1.337,.034,.23),trim,.015)
    # Sectioned liner over the rear wheel housing. The bed floor stops
    # at the tub walls, giving the tire room to move inside the box.
    tub=[(-2.149,.723),(-2.032,.886),(-1.831,.971),(-1.369,.971),(-1.183,.886),(-1.159,.843)]
    side('Inner tub wall',tub+[(-1.159,.723)],s*.558,.041,trim,.009)
    loft('Crowned wheel tub',[[(x,s*y,z+h) for y,h in [(.541,0),(.811,0),(.811,.026),(.541,.026)]] for x,z in tub],trim,.009,flip=s<0)
    box('Outboard liner',(-2.344,s*.68,.775),(.414,.251,.076),trim,.013)
    box('Rocker box',(.014,s*.809,.569),(2.072,.177,.105),deep,.029)
    for x in [-2.38,-1.291]:
        ring('Lashing ring',(x,s*.749,1.098),.037,.007,zinc)
        box('Cleat',(x,s*.766,1.069),(.08,.044,.038),steel)
    box('Rear lamp pocket',(-2.536,s*.814,.918),(.112,.221,.475),piano,.038)
    box('Rear lamp lens',(-2.578,s*.814,.924),(.062,.192,.434),tail,.025)
    for y in [.766,.876]:
        box('Tail guide',(-2.611,s*y,.945),(.015,.019,.344),stop,.007)
    for z in [.797,1.092]:box('Tail bridge',(-2.61,s*.821,z),(.015,.119,.018),stop,.006)
    box('Reverse lamp',(-2.613,s*.82,.875),(.013,.071,.039),white)
box('Spray liner',(-1.848,0,.777),(1.41,1.123,.067),trim,.021)
for j in range(-6,7):box('Bed corrugation',(-1.848,j*.078,.817),(1.283,.047,.021),frame,.009)
box('Bed bulkhead',(-1.161,0,.975),(.064,1.703,.43),green,.018)
box('Tailgate gap',(-2.521,0,.958),(.081,1.472,.493),black,.017)
box('Tailgate',(-2.559,0,.958),(.078,1.39,.477),green,.023)
box('Tailgate cap',(-2.56,0,1.199),(.11,1.423,.04),trim,.012)
box('Gate inset',(-2.6,0,.955),(.012,1.217,.151),deep,.006)
label('Pressed lettering','M E R I D I A N',(-2.611,0,.951),.111,zinc,(pi/2,0,-pi/2))
box('Tail release',(-2.613,0,1.121),(.041,.297,.056),piano,.015)
box('Rear step bumper',(-2.542,0,.621),(.235,1.888,.182),trim,.046)
box('Step plate',(-2.641,0,.683),(.112,.916,.063),steel,.011)
for s in [-1,1]:
    box('Bumper reflector',(-2.663,s*.723,.619),(.015,.189,.036),tail)
    box('Corner step',(-2.604,s*.75,.71),(.105,.274,.022),black)
box('Receiver cross tube',(-2.424,0,.474),(.111,1.061,.083),frame,.011)
box('Tow receiver',(-2.557,0,.44),(.293,.11,.109),steel,.009)
box('Receiver mouth',(-2.706,0,.44),(.009,.077,.074),black)
axle('Lock pin',(-2.63,0,.438),.014,.157,zinc)
# Nose
loft('Clamshell bonnet',[[(x,y*w,z+h) for y,h in [(-1,-.064),(1,-.064),(1,0),(.81,.033),(.61,.042),(.48,.019),(-.48,.019),(-.61,.042),(-.81,.033),(-1,0)]] for x,w,z in [(1.197,.898,1.23),(1.66,.895,1.228),(2.347,.884,1.184),(2.51,.84,1.137)]],green,.014)
for s in [-1,1]:
    pipe('Hood shut',[(1.185,s*.9,1.204),(1.66,s*.9,1.201),(2.36,s*.884,1.166),(2.51,s*.843,1.133)],.006,black)
    box('Hood vent',(1.468,s*.589,1.27),(.251,.142,.019),trim,.008)
    for i in range(5):box('Vent fin',(1.382+.043*i,s*.589,1.282),(.014,.105,.006),steel,.002)
box('Radiator carriage',(2.404,0,.867),(.184,1.739,.537),trim,.04)
def octagon(w,z,h,k):
    return [(-w+k,z-h),(w-k,z-h),(w,z-h+k),(w,z+h-k),(w-k,z+h),(-w+k,z+h),(-w,z+h-k),(-w,z-h+k)]
for x,w,h,m in [(2.504,.577,.266,green),(2.527,.551,.247,steel),(2.54,.535,.233,black)]:
    face('Shield grille',octagon(w,.892,h,.093),x,.043,m,.012)
for j in range(-4,5):
    w=.514-max(0,abs(j)-2)*.043
    box('Radiator louver',(2.568,0,.89+j*.048),(.041,w*2,.019),frame,.005)
for j in range(-10,11):
    box('Grille web',(2.566,.046*j,.895),(.025,.011,.411-.04*max(0,abs(j)-8)),trim,.002)
box('Grille escutcheon',(2.592,0,.906),(.026,.643,.088),piano,.008)
label('Wordmark','M E R I D I A N',(2.61,0,.908),.057,alloy,(pi/2,0,pi/2))
for s in [-1,1]:
    box('Light surround',(2.485,s*.735,.987),(.151,.393,.283),green,.036)
    box('Light well',(2.545,s*.735,.987),(.073,.366,.239),piano,.031)
    for y in [.651,.785]:
        axle('Projector chrome',(2.582,s*y,.99),.056,.03,steel,0,.004)
        axle('Projector lens',(2.6,s*y,.99),.041,.018,white,0,.005)
    for z in [.901,1.076]:
        box('Daylight blade',(2.591,s*.736,z),(.026,.293,.022),white,.009)
    box('Signature return',(2.589,s*.878,.991),(.025,.024,.19),white,.009)
    box('Amber • side',(2.436,s*.939,.99),(.126,.012,.046),amber)
    box('Valance corner',(2.501,s*.736,.754),(.158,.347,.183),green,.024)
    box('Fog recess',(2.59,s*.747,.751),(.036,.255,.108),trim,.015)
    box('Fog optic',(2.61,s*.751,.753),(.019,.159,.029),white,.007)
plan('Armoured front bumper',[(2.331,-.953),(2.508,-.952),(2.658,-.716),(2.658,.716),(2.508,.952),(2.331,.953)],.567,.17,trim,.032)
face('Lower air inlet',octagon(.467,.58,.057,.036),2.655,.016,black)
for s in [-1,1]:
    box('Tow recess',(2.655,s*.571,.553),(.03,.135,.107),black,.014)
    ring('Recovery eye',(2.68,s*.574,.554),.042,.013,red,0)
# Cabin
C='INTERIOR'
for x in [-.604,.271]:
    for s in [-1,1]:
        y=s*.443
        box('Seat base',(x,y,.804),(.516,.561,.201),cloth,.067)
        box('Cushion',(x+.012,y,.909),(.469,.451,.081),leather,.035)
        box('Seat back',(x-.211,y,1.139),(.141,.51,.557),leather,.059,rot=(0,-.145,0))
        for j in [-1,1]:
            box('Bolster',(x-.166,y+j*.216,1.137),(.176,.112,.546),cloth,.048,rot=(0,-.149,0))
            axle('Headrest post',(x-.256,y+j*.092,1.436),.011,.129,zinc,2)
        box('Head restraint',(x-.267,y,1.524),(.157,.313,.196),cloth,.048)
        for j in range(5):box('Quilt',(x-.134-.012*j,y,1.019+j*.072),(.031,.325,.055),leather,.014,rot=(0,-.15,0))
box('Centre tunnel',(.426,0,.922),(.915,.291,.234),trim,.048)
box('Console foundation',(.036,0,.768),(.16,.231,.1),trim,.015)
for s in [-1,1]:
    box('Door card',(.018,s*.833,.939),(2.036,.039,.468),cloth,.017)
    for x in [-.542,.514]:
        box('Elbow rest',(x,s*.786,.976),(.422,.098,.059),leather,.018)
        box('Release surround',(x+.145,s*.808,1.083),(.152,.016,.054),black)
        box('Door latch',(x+.138,s*.794,1.087),(.089,.017,.019),zinc)
        axle('Woofer grille',(x+.19,s*.808,.808),.084,.017,trim,1,.003,40)
        ring('Speaker rim',(x+.19,s*.794,.808),.076,.004,steel)
    bar('Belt webbing',(-.102,s*.793,1.595),(-.203,s*.725,.833),.043,.009,black)
    box('Belt anchor',(-.111,s*.803,1.599),(.061,.097,.074),trim,.009)
    for x in [-.63,.245]:
        box('Belt clasp',(x,s*.155,.911),(.063,.044,.085),trim,.01)
        box('Belt release',(x,s*.155,.954),(.041,.03,.009),red)
bar('Cab mirror stem',(.736,0,1.649),(.644,0,1.59),.024,.021,piano)
box('Rearview mirror',(.64,0,1.589),(.05,.258,.084),trim,.018)
box('Rearview silver',(.613,0,1.589),(.007,.235,.067),alloy,.003)
box('Instrument binnacle',(.748,.437,1.241),(.165,.362,.116),trim,.04)
for y in [.352,.522]:
    axle('Dial',(.662,y,1.234),.059,.013,black,0)
    ring('Dial bezel',(.654,y,1.234),.052,.003,alloy,0)
    bar('Dial needle',(.65,y,1.234),(.65,y+.024,1.26),.004,.004,ice)
box('Armrest',(.161,0,1.046),(.39,.28,.071),leather,.03)
bar('Selector',(.542,0,1.017),(.506,0,1.137),.041,.039,steel)
box('Gear knob',(.503,0,1.138),(.069,.07,.047),leather,.018)
box('Dash top',(.912,0,1.156),(.427,1.637,.159),trim,.048)
box('Dash fascia',(.844,0,1.069),(.229,1.575,.183),cloth,.019)
box('Dash accent',(.72,0,1.128),(.018,1.506,.018),bronze)
box('Centre display',(.706,0,1.216),(.047,.33,.211),piano,.014)
box('Navigation',(.681,0,1.222),(.006,.293,.167),glass)
for j in range(3):box('Status bars',(.676,.067,1.258-.019*j),(.006,.075,.005),ice,.001)
for y in [.63,-.63,.236,-.236]:
    for j in range(4):box('Air register',(.694,y,1.157+j*.014),(.029,.109,.008),black,.002)
cyl('Column',(.762,.437,1.096),(.521,.437,1.23),.036,trim)
steer=node('CTRL • Steering wheel',(.521,.437,1.23))
ring('Leather wheel',(0,0,0),.176,.018,black,0,steer)
for a in [0,pi,pi*1.5]:bar('Spoke',(0,0,0),(0,.17*cos(a),.17*sin(a)),.032,.031,steel,.007,steer)
box('Airbag',(0,0,0),(.069,.151,.116),trim,.025,steer)
# Wheel modules. Laterally crowned tread, center rolling radius 397 mm.
C='WHEELS'
R=.397
Y=.81
W={}
rear_input={}
def lathe(n,profile,m,p,N=96):
    v=[];f=[];k=len(profile)
    for i in range(N):
        a=2*pi*i/N
        for j,(r,y) in enumerate(profile):
            v.append((r*cos(a),y,r*sin(a)))
            u=i*k;j1=(j+1)%k;w=(i+1)%N*k
            f.append((u+j,u+j1,w+j1,w+j))
    return mesh(n,v,f,m,0,p,True)
def blocks(n,p):
    v=[];faces=[]
    for i in range(60):
        for row in [-2,-1,0,1,2]:
            a=(i+.21*(abs(row)%2)+.11*(i%2))*pi/30
            y=row*.052
            for side_half in [-1,1]:
                start=len(v)
                poly=[(-.016,-.024),(.01,-.024),(.016,-.017),(.016,.021),(-.012,.024),(-.016,.017)]
                for rad in [.368,R]:
                    for x,h in poly:
                        yy=y+(h*.469+.0124*side_half)
                        angle=a+(x+(.31 if row<0 else -.31)*h*(-1 if i%2 else 1))/R
                        rho=rad-.68*yy**2-(.002 if abs(row)==2 and i%2 else 0)
                        v.append((rho*cos(angle),yy,rho*sin(angle)))
                faces.extend([tuple(range(start,start+6)),tuple(reversed(range(start+6,start+12)))])
                for j in range(6):
                    a1=start+j;a2=start+(j+1)%6
                    faces.append((a1,a1+6,a2+6,a2))
    mesh(n,v,faces,lug,.0015,p)
def pierced_disc(k,s):
    # Build two annular rows of pierced sectors. Every hole is open from
    # the hub side to the wheel side and has its own cylindrical wall.
    count=32;vs=[];fs=[];index={}
    def add(x,y,z):
        key=tuple(round(v,7) for v in (x,y,z))
        if key not in index:
            index[key]=len(vs);vs.append(key)
        return index[key]
    for row,(ri,ro) in enumerate([(.09,.144),(.144,.176)]):
        for sector in range(count):
            t=2*pi*sector/count;d=pi/count
            # Eight perimeter vertices around each cell and matching bore.
            xy=[(ri,t-d),((ri+ro)/2,t-d),(ro,t-d),(ro,t),(ro,t+d),((ri+ro)/2,t+d),(ri,t+d),(ri,t)]
            out=[];bore=[]
            for y in (-s*.076-.012,-s*.076+.012):
                out.append([add(r*cos(a),y,r*sin(a)) for r,a in xy])
                center=.129 if not row else .159
                bore.append([add(center*cos(t)+.0039*cos(t+(i-3)*pi/4),y,center*sin(t)+.0039*sin(t+(i-3)*pi/4)) for i in range(8)])
            for i in range(8):
                j=(i+1)%8
                fs.append((out[0][i],out[0][j],bore[0][j],bore[0][i]))
                fs.append((out[1][j],out[1][i],bore[1][i],bore[1][j]))
                fs.append((bore[0][i],bore[0][j],bore[1][j],bore[1][i]))
                if (row==1 and i in (2,3)) or (row==0 and i in (6,7)):
                    fs.append((out[0][j],out[0][i],out[1][i],out[1][j]))
    mesh('Rotor '+k,vs,fs,alloy,.0005)
for F in [True,False]:
    for s in [-1,1]:
        k=('F' if F else 'R')+('R' if s<0 else 'L')
        if F:
            hub=node('CTRL • Travel '+k,(1.6,s*Y,R),root)
        else:
            rear_input[k]=node('CTRL • Travel '+k,(-1.6,s*Y,R),root)
            hub=node('Hub socket '+k,(0,s*Y,0),rear)
        yaw=node('CTRL • Steer '+k,p=hub) if F else hub
        spin=node('CTRL • Spin '+k,p=yaw)
        W[k]=(hub,yaw,spin)
        P=spin
        lathe('A/T carcass '+k,[(.217,-.091),(.22,-.115),(.237,-.128),(.29,-.14),(.336,-.137),(.372,-.123),(.376,-.094),(.377,-.018),(.397,0),(.377,.018),(.376,.094),(.372,.123),(.336,.137),(.29,.14),(.237,.128),(.22,.115),(.217,.091)],rub,P,192)
        blocks('Siped tread '+k,P)
        for j in [-1,1]:
            for radius,y,t in [(.246,.131,.004),(.265,.137,.002),(.326,.138,.003),(.342,.135,.004),(.35,.133,.002)]:
                ring('Raised bead',(0,j*y,0),radius,t,rub)
        for i in range(40):
            a=i*pi/20
            box('Shoulder lug',(.357*cos(a),s*.131,.357*sin(a)),(.041,.018,.032),rub,.005,rot=(0,-a,.17*s))
        for j,t in [(1,'R A N G E   /   A T'),(-1,'2 6 5   •   6 5   R 1 8')]:
            for i,ch in enumerate(t):
                if ch==' ':continue
                a=-s*(i-(len(t)-1)/2)*.064+(0 if j>0 else pi)
                o=label('Raised type',ch,(.296*sin(a),s*.1398,.296*cos(a)),.026,steel,(0,0,0))
                quat(o,Quaternion((0,1,0),a)@Euler((pi/2,0,pi/2+s*pi/2)).to_quaternion())
        lathe('Wheel barrel '+k,[(.207,-.113),(.219,-.115),(.229,-.106),(.229,.106),(.219,.115),(.207,.113)],steel,P)
        ring('Diamond cut lip',(0,s*.114,0),.219,.006,alloy)
        ring('Anodised lip',(0,s*.117,0),.207,.008,bronze)
        axle('Hub boss',(0,s*.068,0),.087,.089,steel,bev=.007)
        axle('Centre cap',(0,s*.12,0),.044,.024,trim,bev=.004)
        ring('Cap bevel',(0,s*.134,0),.036,.003,bronze)
        for i in range(6):
            a=i*pi/3
            def radial(r,y,t=0):
                return (r*cos(a)-t*sin(a),s*y,r*sin(a)+t*cos(a))
            for j in [-1,1]:
                bar('Forged Y branch',radial(.064,.093,.014*j),radial(.217,.087,.059*j),.045,.032,bronze,.006)
                bar('Milled ridge',radial(.091,.116,.022*j),radial(.204,.11,.055*j),.005,.013,alloy,.002)
            nut(radial(.062,.119),.012,1,alloy)
            for j in [-1,1]:nut(radial(.207,.125,j*.037),.005,1,zinc)
        pierced_disc(k,s)
        axle('Rotor hat',(0,-s*.026,0),.094,.112,frame,bev=.004)
        for r in [.104,.112,.169]:
            ring('Brake track',(0,-s*.088,0),r,.0006,zinc)
        for i in range(10):
            a=2*pi*i/10
            nut(radial(.098,-.09),.005,1,steel)
        P=yaw
        axle('Splash shield '+k,(0,-s*.103,0),.105,.007,steel)
        axle('Bearing carrier',(0,-s*.135,0),.08,.084,cast,bev=.004)
        for i in range(6):
            a=i*pi/3
            nut(radial(.071,-.18),.009,1)
        # Opposed jaws joined above the disc edge leave an open rotor slot.
        a=.43
        for j in [-1,1]:
            pad_y=-.076+j*.017
            box('Brake pad '+k,radial(.149,pad_y),(.05,.006,.088),trim,.002,rot=(0,-a,0))
            box(('Caliper ' if j<0 else 'Outer jaw ')+k,radial(.15,-.076+j*.034),(.069,.03,.102),red,.01,rot=(0,-a,0))
        for t in [-.036,.036]:
            box('Caliper bridge '+k,radial(.185,-.076,t),(.014,.079,.022),red,.004,rot=(0,-a,0))
            axle('Caliper piston cap',radial(.148,-.126,t*.73),.019,.015,red)
            nut(radial(.148,-.137,t*.73),.009,1)
        bar('Caliper bracket '+k,radial(.065,-.142),radial(.149,-.126),.018,.023,steel)
        axle('Banjo '+k,radial(.15,-.141),.011,.04,bronze)
        nut(radial(.15,-.164),.01,1)
# Frame with upswept rear rails
C='CHASSIS';P=body
for s in [-1,1]:
    y=.421*s
    path=[(-2.524,.559),(-2.274,.578),(-2.02,.656),(-1.221,.656),(-.844,.519),(-.623,.48),(.788,.48),(1.24,.563),(2.028,.563),(2.45,.578)]
    loft('Boxed ladder rail '+str(s),[[(x,y+a,z+h) for a,h in [(-.053,-.074),(.053,-.074),(.053,.074),(-.053,.074)]] for x,z in path],frame,.012)
    for (x,z),(u,h) in zip(path,path[1:]):
        bar('Flange weld',(x,y,z-.073),(u,y,h-.073),.114,.013,steel,.003)
    for x,z in [(-2.317,.57),(-1.902,.653),(-1.314,.653),(-.787,.5),(.023,.48),(.75,.48),(1.234,.564),(2.16,.562)]:
        box('Rail doubler',(x,y,z-.075),(.161,.113,.017),frame,.004)
        for a in [-.051,.051]:nut((x+a,y,z-.088))
    for x,z,t in [(-2.478,.632,.742),(-1.124,.682,.763),(-.782,.537,.679),(.701,.525,.679),(2.26,.597,.672)]:
        box('Body outrigger',(x,s*.561,z),(.124,.301,.068),frame,.011)
        axle('Isolation puck',(x,s*.67,(z+t)/2),.046,t-z,black,2)
        axle('Mount collar',(x,s*.67,z-.037),.042,.011,zinc,2)
        nut((x,s*.67,z-.048),.018)
    for x in [-2.484,2.404]:
        box('Bumper horn',(x,y,.522),(.134,.129,.167),frame,.012)
for x,z in [(-2.344,.585),(-1.927,.664),(-.931,.619),(.141,.649),(1.996,.537),(2.339,.569)]:
    box('Crossmember',(x,0,z),(.096,.806,.084),frame,.01)
    for s in [-1,1]:
        plan('Gusset',[(x-.13,s*.39),(x+.13,s*.39),(x,s*.211)],z-.042,.013,steel)
        nut((x,s*.324,z-.054))
# Powertrain
C='DRIVETRAIN'
box('Crankcase',(1.479,-.041,.719),(.795,.533,.392),cast,.064)
box('Sump flange',(1.377,-.086,.533),(.63,.489,.048),steel,.016)
box('Engine oil pan',(1.345,-.093,.465),(.527,.391,.129),frame,.039)
nut((1.231,-.21,.394),.02)
for j in range(8):
    x=1.132+j*.061
    box('Oil cooling rib',(x,-.084,.399),(.018,.303,.017),steel,.005)
    for s in [-1,1]:nut((x,-.087+s*.212,.504),.011)
def turned(n,sections,y,z,m):
    return loft(n,[[(x,y+r*cos(i*pi/20),z+r*sin(i*pi/20)) for i in range(40)] for x,r in sections],m,.003)
turned('Eight speed • bell to output',[(.136,.109),(.282,.13),(.325,.156),(.774,.163),(.871,.192),(.967,.216),(1.094,.216)],0,.534,cast)
for x,r in [(.239,.126),(.349,.163),(.471,.165),(.654,.166),(.794,.175),(.951,.22),(1.062,.222)]:
    axle('Gearbox band',(x,0,.534),r,.021,steel,0)
for j in range(10):
    a=j*pi/5
    bar('Web',(.327,.153*cos(a),.534+.153*sin(a)),(.832,.168*cos(a),.534+.168*sin(a)),.021,.024,cast)
    nut((.932,.194*cos(a),.534+.194*sin(a)),.013,0)
box('ATF pan',(.565,0,.38),(.419,.262,.056),steel,.018)
box('Transfer • low range',(.047,.088,.461),(.328,.451,.266),cast,.083)
axle('Transfer cover',(-.112,0,.441),.125,.078,steel,0,.01)
axle('Chain idler',(-.115,.23,.451),.088,.051,cast,0)
for i in range(12):nut((-.155,.103*cos(i*pi/6),.441+.103*sin(i*pi/6)),.011,0)
# Engine and bellhousing supports from the rail webs.
for s in [-1,1]:
    box('Engine cradle foot',(1.545,s*.345,.613),(.144,.128,.045),frame,.008)
    axle('Hydraulic engine mount',(1.545,s*.319,.663),.042,.065,black,2)
    box('Engine ear',(1.545,s*.273,.7),(.108,.176,.028),cast,.007)
    nut((1.545,s*.319,.721),.013)
    box('Transmission stay',(.261,s*.255,.504),(.071,.309,.039),steel,.007)
    axle('Transmission isolator',(.261,s*.153,.538),.034,.043,black,2)
    nut((.261,s*.255,.478),.011)
# Right side tank
box('Long-range fuel cell',(-.638,-.223,.435),(.836,.263,.237),trim,.055)
for y in [-.294,-.218,-.142]:box('Tank ribs',(-.638,y,.316),(.706,.042,.022),frame,.008)
for x in [-.937,-.407]:
    for y in [-.36,-.088]:box('Strap return',(x,y,.433),(.047,.012,.248),zinc)
    box('Tank strap',(x,-.224,.302),(.048,.277,.014),zinc)
    box('Tank cradle',(x,-.236,.559),(.05,.308,.022),frame)
    nut((x,-.353,.292))
for s in [-1,1]:
    # Clipped rigid plumbing runs along the outboard face of each web.
    points=[(-1.055,.506),(-.885,.466),(-.68,.427),(-.258,.427),(.304,.427),(.744,.427),(1.096,.526)]
    pipe('Hard line',[(x,s*.489,z) for x,z in points],.005,bronze,soft=True)
    for x,z in points:
        box('Line saddle',(x,s*.481,z),(.027,.032,.014),frame,.005)
        nut((x,s*.5,z),.006,1)
# Left exhaust# Left exhaust — outside front drive, rise over left axle, exit aft
pipe('Downpipe',[(1.697,.271,.769),(1.399,.296,.613),(1.103,.307,.365),(.927,.323,.302),(.718,.321,.298)],.032,hot,soft=True)
turned('Catalyst',[(.286,.034),(.365,.069),(.665,.069),(.737,.033)],.315,.298,hot)
for x in [.38,.648]:ring('Catalyst weld',(x,.315,.298),.069,.005,zinc,0)
pipe('Midpipe',[(.303,.315,.298),(.14,.324,.292),(-.117,.328,.293),(-.235,.29,.33),(-.38,.23,.391)],.031,hot,soft=True)
box('Absorption muffler',(-.753,.226,.393),(.772,.236,.188),hot,.078)
for x in [-1.054,-.449]:
    box('Muffler band',(x,.226,.393),(.033,.244,.194),zinc,.016)
    target=.598 if x<-.9 else .48
    bar('Exhaust hanger',(x,.316,.41),(x,.365,.455),.021,.022,steel)
    bar('Hanger bracket',(x,.367,.46),(x,.408,target),.024,.021,steel)
    axle('Hanger isolator',(x,.361,.456),.029,.028,black,0)
pipe('Over-axle swan neck',[(-1.073,.224,.395),(-1.201,.218,.446),(-1.326,.224,.589),(-1.61,.244,.633),(-1.837,.253,.567),(-2.059,.261,.4),(-2.28,.306,.364),(-2.514,.625,.373)],.034,hot,soft=True)
cyl('Tailpipe finisher',(-2.43,.513,.37),(-2.615,.763,.372),.046,alloy)
cyl('Exhaust bore',(-2.61,.758,.372),(-2.619,.769,.372),.038,black)
for x in [-1.056,-.754,-.45]:
    box('Embossed heat shield',(x,.218,.515),(.303,.285,.015),alloy)
    for a in [-.104,.104]:
        box('Shield tab',(x+a,.355,.517),(.041,.065,.018),alloy)
        nut((x+a,.351,.501),.01)
    for j in range(-3,4):box('Shield bead',(x+j*.041,.217,.504),(.009,.282,.012),alloy)
# Crimped shield flanks. The lower edges are visible from the inspection lane.
for sign in [-1,1]:
    y=.226+sign*.138
    box('Thermal skirt',(-.76,y,.452),(.74,.007,.114),alloy,.003)
    bar('Shield return',(-1.125,y,.395),(-.395,y,.395),.018,.013,steel)
    for x in [-1.085,-.94,-.795,-.65,-.505]:
        box('Shield emboss',(x,y,.452),(.013,.014,.102),zinc,.005)
# Secondary support and clamp for the outlet section
ring('Tailpipe hanger',(-2.28,.306,.364),.037,.006,steel,0)
bar('Hanger hook',(-2.28,.306,.395),(-2.296,.38,.522),.015,.015,zinc)
axle('Exhaust isolator',(-2.296,.38,.522),.028,.046,black,0)
# Compact guards across the nose & transfer case
for x,z,d,w in [(2.183,.355,.482,.878),(.052,.238,.341,.844)]:
    if x>1:
        plan('Folded bash plate',[(x-d/2,-w*.39),(x-d*.31,-w/2),(x+d/2,-w/2),(x+d/2,w/2),(x-d*.31,w/2),(x-d/2,w*.39)],z,.021,steel,.008)
        for j in [-2,-1,0,1,2]:
            box('Skid rib',(x,j*w*.135,z-.014),(d*.641,.027,.018),zinc,.006)
    else:
        for sign in [-1,1]:
            box('Transfer • side skid',(x,sign*.292,z),(d,.257,.022),steel,.01)
            box('Transfer • bridge',(x+sign*.145,0,z),(.05,.346,.022),steel,.007)
            for u in [.201,.268,.335]:
                box('Stamped skid rib',(x,sign*u,z-.014),(.23,.021,.016),zinc,.005)
            box('Rolled lip',(x,sign*.167,z+.02),(d,.014,.042),steel,.005)
    for s in [-1,1]:
        for j in [-1,1]:
            nut((x+j*d*.324,s*w*.395,z-.018),.014)
            bar('Guard stay',(x+j*d*.324,s*.398,z),(x+j*d*.324,s*.411,.477),.03,.026,frame)
bar('Leading ramp',(2.415,0,.35),(2.609,0,.493),.878,.025,steel,.009)
# Motion graph. Anchors are coordinates in body, axle or upright space.
links=[];leaves=[];propellers=[]
def anchor(p,a):return (p,V(a))
def linked(n,a,b,r,m,shape='round',fixed=False):
    o=node(n,p=root)
    links.append((o,a,b,fixed))
    if r:
        if shape=='round':axle(n+' • tube',(0,0,.5),r,1,m,2,.002,p=o)
        else:box(n+' • blade',(0,0,.5),(r,r*.62,1),m,.009,p=o)
    return o
def diff(p,x,y,z,size):
    ellipse('Differential • carrier',x,y,z,.163*size,.152*size,.158*size,frame,p)
    axle('Split flange',(x-.091*size,y,z),.145*size,.034,steel,0,.005,48,p)
    ellipse('Ribbed cover',x-.113*size,y,z,.066*size,.131*size,.131*size,steel,p)
    for i in range(12):
        a=pi*i/6
        nut((x-.117*size,y+.13*size*cos(a),z+.13*size*sin(a)),.01*size,0,zinc,p)
    for j in [-1,0,1]:box('Carrier rib',(x-.165*size,y+.048*j,z),(.025,.016,.163*size),steel,.006,p)
    nut((x-.188*size,y,z+.029),.018,0,bronze,p)
def shaft(name,a,b,r):
    o=linked(name,a,b,0,None)
    propellers.append(o)
    axle('Prop shaft',(0,0,.5),r,.877,steel,2,.004,36,o)
    for j in [-1,1]:
        z=.5+j*.38
        for offset in [-.02,.019]:axle('Slip spline',(0,0,z+offset),r+.009,.026,alloy,2,p=o)
        z=.5+j*.456
        axle('Spider',(0,0,z),r*.449,.117,zinc,0,p=o)
        axle('Spider',(0,0,z),r*.45,.114,zinc,1,p=o)
        for h in [-1,1]:
            box('Yoke ear',(h*.039,0,z-j*.025),(.022,.044,.067),cast,.007,o)
            box('Fork',(0,h*.039,z+j*.021),(.044,.022,.058),steel,.007,o)
        axle('Companion flange',(0,0,.5+j*.49),r*1.71,.019,steel,2,p=o)
rearIn=anchor(rear,(.205,0,0))
shaft('Rear prop • articulation',anchor(body,(-.163,0,.441)),rearIn,.041)
shaft('Front prop',anchor(body,(.177,.221,.418)),anchor(body,(1.592,.221,.372)),.032)
diff(body,1.738,.221,.372,.764)
axle('Front pinion',(1.618,.221,.372),.066,.146,frame,0)
P=rear
diff(rear,0,0,0,1)
axle('Rear pinion',(.142,0,0),.076,.144,frame,0)
axle('Live axle tube',(0,0,0),.057,1.398,frame,bev=.006)
for s in [-1,1]:
    for y in [.162,.583,.656]:axle('Axle collar',(0,s*y,0),.07,.048,steel,bev=.004)
    # Go around the rear of the perch, clear of the clamp and U bolts.
    pipe('Axle brake line',[(-.098,s*.628,.061),(-.104,s*.577,.051),(-.104,s*.473,.051),(-.101,s*.406,.049),(-.104,s*.209,.048),(-.188,s*.084,.07),(-.188,0,.078)],.005,bronze,soft=True)
    for u in [.244,.443,.624]:
        bar('Brake line tab',(-.032,s*u,.025),(-.104,s*u,.049),.019,.013,steel,.003)
        axle('P clip',(-.103,s*u,.05),.009,.014,black)
    box('Rear union',(-.098,s*.628,.062),(.032,.035,.032),zinc)
    pipe('Banjo hose R'+('R' if s<0 else 'L'),[(.136,s*.653,.062),(.13,s*.637,.125),(.033,s*.628,.147),(-.058,s*.628,.122),(-.098,s*.628,.064)],.006,black,soft=True)
box('Axle tee',(-.186,0,.078),(.042,.064,.037),zinc)
bar('Tee support',(-.126,0,.069),(-.19,0,.077),.042,.016,frame)
C='REAR_SUSPENSION'
for s in [-1,1]:
    k='R'+('R' if s<0 else 'L')
    y=s*.535
    P=rear
    box('Welded spring perch',(0,y,.057),(.159,.102,.034),steel,.006)
    for j in range(4):
        box('Leaf isolator '+k,(0,y,.113-j*.01),(.146,.075,.0014),black,.0003)
    box('Clamp plate',(0,y,-.069),(.185,.135,.021),steel,.005)
    for j in [-1,1]:
        x=j*.069
        pipe('U bolt • '+k,[(x,y-.052,-.094),(x,y-.052,.11),(x,y-.041,.129),(x,y+.041,.129),(x,y+.052,.11),(x,y+.052,-.094)],.008,zinc)
        for t in [-1,1]:nut((x,y+t*.052,-.088),.014)
    for j in [-1,1]:
        ring('Perch weld',(0,y+j*.045,0),.057,.0035,steel)
        box('Clamp stiffener',(j*.044,y,-.081),(.016,.108,.012),zinc,.003)
    box('Lower damper clevis',(.071,s*.278,-.054),(.143,.086,.104),steel,.009)
    bottom=anchor(rear,(.105,s*.275,-.077))
    top=anchor(body,(-1.292,s*.352,.688))
    barrel=linked('Shock barrel '+k,bottom,top,0,None,fixed=True)
    rod=linked('Shock piston '+k,top,bottom,0,None,fixed=True)
    axle('Gas damper • '+k,(0,0,.136),.036,.211,gold,2,.006,40,barrel)
    for z in [.047,.219,.239]:axle('Seal collar',(0,0,z),.042,.015,steel,2,p=barrel)
    axle('Polished piston',(0,0,.13),.017,.217,alloy,2,.002,32,rod)
    for z in [.071,.08,.178]:
        axle('Anodized ring',(0,0,z),.0364,.004,bronze,2,.0006,p=barrel)
    axle('Wiper lip',(0,0,.247),.023,.007,black,2,.001,p=barrel)
    axle('Top cap',(0,0,.048),.034,.038,steel,2,p=rod)
    for p,pt in [bottom,top]:
        axle('Shock eye',pt,.042,.094,frame,p=p)
        axle('Damper bush',pt,.027,.108,black,p=p)
        axle('Pivot',pt,.014,.133,zinc,p=p)
        nut(pt+V((0,-s*.071,0)),.021,1,zinc,p)
    P=body
    # Gusseted damper bracket behind the upper eye.
    side('Damper gusset',[(-1.423,.602),(-1.314,.693),(-1.241,.612)],s*.382,.02,steel,.006)
    box('Upper mount',(-1.292,s*.405,.671),(.118,.097,.112),frame,.012)
    box('Strike tower',(-1.6,s*.496,.686),(.155,.149,.081),steel,.012)
    for i in range(3):axle('Jounce bumper',(-1.6,y,.653-.021*i),.051-i*.006,.024,black,2,.005)
    # Leaf pack on top of the axle. Three anchor deltas give exact
    # piecewise parabolic flex with a common tangent at the saddle.
    # Open fork hangers leave the flexing blade and rear shackle free.
    for n,(x,z) in enumerate([(-.889,.611),(-2.31,.694)]):
        box('Hanger web',(x,s*.46,z-.017),(.121,.05,.129),frame,.007)
        box('Hanger crown',(x,s*.531,z+.047),(.11,.139,.012),steel,.003)
        for j in [-1,1]:
            box('Hanger cheek',(x,y+j*.054,z+.014),(.089,.012,.073),frame,.006)
            nut((x,y+j*.053,z+.058),.011)
    sh=node('Shackle eye '+k,p=root)
    fwd=anchor(body,(-.889,y,.611))
    aft=anchor(sh,(0,0,0))
    pivot=anchor(body,(-2.31,y,.694))
    seat=anchor(rear,(0,y,.118))
    for p,pt in [fwd,aft,pivot]:
        axle('Rolled spring eye',pt,.032,.087,frame,p=p)
        axle('Bonded bush',pt,.023,.101,black,p=p)
        axle('Pivot bolt',pt,.016,.156,zinc,p=p)
        for t in [-1,1]:nut(pt+V((0,t*.081,0)),.018,1,zinc,p)
    for j in [-1,1]:
        shift=V((0,j*.064,0))
        # The small link rotates in the XZ plane. Its plate thickness is along Y.
        arm=linked('Shackle strap '+k,anchor(body,pivot[1]+shift),anchor(sh,shift),0,None)
        box('Shackle plate '+k,(0,0,.5),(.039,.011,1),steel,.004,arm)
    def leafshape(i):
        seg=36;length=[1,.852,.703,.555,.391][i]
        rings=[];weights=[]
        for j in range(seg+1):
            t=(j/seg*2-1)*length
            x=-1.6+(.741 if t<0 else .711)*t
            q=math.copysign(max(0,(abs(t)-.112)/.888),t)
            z=.515+(.095 if t<0 else .096)*q*q-i*.010
            rings.append([(x,y+a,z+d) for a,d in [(-.042,-.0044),(.042,-.0044),(.042,.0044),(-.042,.0044)]])
            weights.append((q,max(q,0)**2,min(q,0)**2))
        leaf=loft('Leaf '+k+' • '+str(i+1),rings,steel if i%2==0 else frame,.0016,root)
        base=leaf.shape_key_add(name='Ride')
        keys=[]
        for j in range(3):
            for axis in range(3):
                key=leaf.shape_key_add(name=['Front eye','Shackle','Saddle'][j]+' '+'XYZ'[axis],from_mix=False)
                key.slider_min=-2
                for l,(t,fw,aw) in enumerate(weights):
                    weight=[fw,aw,1-t*t][j] if axis==2 else [max(t,0),max(-t,0),1-abs(t)][j]
                    for h in range(4):key.data[l*4+h].co[axis]+=.1*weight
                keys.append(key)
        tilt=leaf.shape_key_add(name='Seat roll',from_mix=False)
        tilt.slider_min=-2
        for l,(t,fw,aw) in enumerate(weights):
            for h,sign in enumerate([-1,1,1,-1]):
                tilt.data[l*4+h].co.z+=sign*.0042*(1-t*t)
                tilt.data[l*4+h].co.y+=i*.001*(1-t*t)
        keys.append(tilt)
        return keys
    leaves.append((s,sh,fwd,pivot,seat,[leafshape(i) for i in range(5)]))
# Independent front suspension
C='FRONT_SUSPENSION';P=body
axle('Steering rack',(1.936,0,.448),.04,.899,steel)
axle('Rack housing',(1.936,0,.448),.058,.543,cast)
pipe('Anti-roll bar',[(1.793,-.596,.332),(2.035,-.548,.408),(2.071,-.375,.423),(2.071,.375,.423),(2.035,.548,.408),(1.793,.596,.332)],.018,red,soft=True)
for s in [-1,1]:
    k='F'+('R' if s<0 else 'L')
    hub,yaw,_=W[k]
    P=body
    box('Sway bushing',(2.072,s*.414,.449),(.076,.079,.095),black,.009)
    for j in range(7):axle('Rack gaiter',(1.936,s*(.331+.016*j),.448),.048-j*.002,.012,black)
    linked('Tie rod '+k,anchor(body,(1.936,s*.436,.448)),anchor(yaw,(.134,-s*.176,.012)),.014,zinc)
    drop=anchor(hub,(.069,-s*.258,-.115))
    bar('Link saddle '+k,(.05,-s*.26,-.12),drop[1],.044,.046,steel,.006,hub)
    linked('Sway link '+k,anchor(body,(1.793,s*.596,.332)),drop,.012,alloy)
    for owner,pt in [(hub,drop[1]),(body,(1.793,s*.596,.332))]:
        axle('Sway joint '+k,pt,.023,.048,black,1,p=owner)
        nut(V(pt)+V((0,-s*.025,0)),.012,1,zinc,owner)
    inner=anchor(body,(1.738,s*.311,.372))
    outer=anchor(yaw,(0,-s*.146,0))
    cv=linked('CV shaft '+k,inner,outer,.024,steel)
    for t in [-1,1]:
        for j in range(6):axle('CV bellows',(0,0,.5+t*(.421-.03*j)),.056-.003*j,.027,black,2,.002,24,cv)
    axle('Output flange',inner[1],.069,.062,steel)
    if s<0:axle('Transaxle extension',(1.738,-.104,.372),.047,.448,frame)
    bar('Upright '+k,(-.008,-s*.18,-.129),(-.015,-s*.196,.136),.071,.062,cast,.01,yaw)
    bar('Steering arm',(.026,-s*.182,.089),(.138,-s*.177,.013),.034,.036,cast,.006,yaw)
    axle('Tie rod joint',(.136,-s*.176,.012),.023,.046,frame,2,p=yaw)
    nut((.136,-s*.176,.039),.014,2,zinc,yaw)
    for high in [True,False]:
        z=.524 if high else .266
        d=.165 if high else .222
        tip=anchor(hub,(-.015,-s*(.196 if high else .18),z-R))
        for j in [-1,1]:
            pos=(1.305 if high and j<0 else 1.585+j*d,s*.389,z+.034)
            box('Pivot bracket',(pos[0],s*.421,(pos[2]+.505)/2),(.085,.099,abs(pos[2]-.505)+.09),frame,.012)
            axle('Arm bushing',pos,.046,.105,black,0)
            axle('Control pin',pos,.021,.14,zinc,0)
            if high and j<0:
                elbow=anchor(hub,(-.197,-s*.158,z-R))
                linked('Upper swept arm '+k,anchor(body,pos),elbow,.054,steel,'box')
                bar('Upper return '+k,elbow[1],tip[1],.037,.032,steel,.009,hub)
            else:
                linked(('Upper' if high else 'Lower')+' A-arm '+k,anchor(body,pos),tip,.058 if high else .072,steel,'box')
        ellipse('Ball joint',*tip[1],.045,.046,.044,cast,hub)
        nut(tip[1]+V((0,0,.042 if high else -.042)),.018,2,zinc,hub)
    a=anchor(hub,(-.119,-s*.271,-.12))
    b=anchor(body,(1.49,s*.54,.763))
    axle('Coilover clevis',a[1],.031,.068,steel,1,p=hub)
    nut(a[1]+V((0,-s*.038,0)),.014,1,zinc,hub)
    box('Strut tower',(1.45,s*.523,.704),(.203,.226,.146),frame,.027)
    spring=linked('Coil spring '+k,a,b,0,None)
    pipe('Progressive coil '+k,[(.047*cos(i*pi/12),.047*sin(i*pi/12),.188+.708*i/168) for i in range(169)],.009,gold,spring)
    for z in [.182,.905]:axle('Spring pan',(0,0,z),.061,.035,steel,2,p=spring)
    o=linked('Front damper '+k,a,b,0,None,fixed=True)
    axle('Damper casing',(0,0,.137),.035,.269,steel,2,p=o)
    o=linked('Front piston '+k,b,a,0,None,fixed=True)
    axle('Damper shaft',(0,0,.136),.016,.26,alloy,2,p=o)
# Flexible hose sections. The outer ferrules follow the calipers or axle.
# The other ends follow frame-mounted bulkhead unions.
flex=[]
def hose(k,anchors):
    o=pipe('Flex hose '+k,[pt for parent,pt in anchors],.0065,black,root,soft=True)
    for pt in o.data.splines[0].bezier_points:pt.handle_left_type=pt.handle_right_type='FREE'
    flex.append((o,anchors))
    for parent,pt in [anchors[0],anchors[-1]]:
        axle('Ferrule '+k,pt,.01,.017,zinc,p=parent)
for s in [-1,1]:
    k='F'+('R' if s<0 else 'L')
    upright=W[k][1]
    box('Hose union '+k,(1.918,s*.491,.578),(.058,.047,.045),zinc,.007,body)
    pipe('Union feed',[(1.096,s*.489,.526),(1.128,s*.49,.654),(1.261,s*.372,.67),(1.733,s*.368,.679),(1.852,s*.49,.66),(1.918,s*.49,.578)],.005,bronze,body)
    for x in [1.281,1.702]:
        bar('Pipe support',(x,s*.415,.621),(x,s*.37,.672),.016,.015,steel,.003,body)
    hose(k,[(upright,(.136,-s*.157,.062)),(upright,(.186,-s*.202,.111)),(upright,(.248,-s*.214,.191)),(body,(1.96,s*.56,.641)),(body,(1.918,s*.496,.578))])
C='REAR_SUSPENSION'
box('Rear hose union',(-2.097,-.355,.574),(.079,.064,.057),zinc,.008,body)
bar('Union bracket',(-2.097,-.421,.6),(-2.097,-.353,.583),.037,.026,frame,.005,body)
pipe('Rear feed',[(-1.055,-.489,.506),(-1.109,-.386,.501),(-1.162,-.223,.531),(-1.461,-.208,.605),(-1.716,-.202,.607),(-1.924,-.263,.566),(-2.097,-.35,.574)],.005,bronze,body,soft=True)
hose('rear',[(rear,(-.19,0,.079)),(rear,(-.25,-.045,.056)),(rear,(-.32,-.161,.049)),(body,(-2.042,-.276,.487)),(body,(-2.097,-.355,.574))])
# Test lane. Longitudinal cross sections are piecewise linear at 20 mm.
C='ROAD';P=None
asphalt=mat('Circuit • aggregate',(.132,.148,.159),0,.84,noise=(470,(.211,.217,.21),.0025))
concrete=mat('Precast',(.374,.405,.408),.07,.77)
paint=mat('Thermoplastic',(.766,.764,.69),0,.69)
sand=mat('Dry apron',(.241,.255,.225),0,.9)
yellow=mat('Lane ochre',(.84,.46,.079),0,.58)
step=.02
speed=2.5/24
peak=249*speed-1.6
def rise(x,mid,width):
    return (.5+.5*cos(pi*(x-mid)/width)) if abs(x-mid)<width else 0.
def height(x,s):
    return .044*rise(x,3.51,1.37)+.031*rise(x,8.12+s*.42,1.32)+.033*rise(x,16.44,1.63)+(.096*rise(x,peak,1.96) if s<0 else 0)+.038*rise(x,32.75,1.5)
def depth(x):
    u=min(1,max(0,min(x-10,30.5-x)/1.48))
    return -.467*u*u*(3-2*u)
xs=[-110]+[i*step for i in range(-200,2051)]+[152]
for s in [-1,1]:
    q=[]
    for x in xs:
        h=height(x,s)
        q.append([(x,s*y,z) for y,z in [(0,depth(x)),(.455,depth(x)),(.512,0),(.554,h),(1.088,h),(1.487,0),(8,0)]])
    f=[]
    for j in range(len(xs)-1):
        for i in range(6):
            u=j*7+i
            a=(u,u+7,u+8,u+1);f.append(a if s>0 else a[::-1])
    road=mesh('TRACK '+('R' if s<0 else 'L'),sum(q,[]),f,asphalt)
    road.data.materials.append(concrete)
    for i,poly in enumerate(road.data.polygons):
        if i%6<2 and depth(q[i//6][0][0])<-.001:poly.material_index=1
    box('Edge stripe',(19,s*2.96,.002),(246,.094,.004),paint,.001)
    box('Apron',(0,s*40,-.061),(308,64,.11),sand)
    for j in range(-15,31):
        x=j*4
        box('Station dash',(x,s*1.936,.002),(1.559,.069,.004),paint,.001)
        box('Channel block',(x,s*10.98,.089),(3.986,.341,.182),concrete,.022)
        box('Toe stripe',(x,s*10.858,.187),(3.978,.053,.008),yellow,.002)
        if j%2==0:
            box('Delineator',(x,s*11.1,.472),(.082,.112,.843),steel)
            box('Reflector',(x,s*11.1,.831),(.091,.124,.112),paint)
    for z in [.393,.592]:box('Perimeter barrier',(18,s*10.999,z),(215,.088,.126),zinc,.021)
    for j in range(7):
        x=-52+26*j
        h=2.86+(j%3)*.883
        box('Testing hall',(x,s*43,h/2),(23.6,12,h),concrete,.08)
        box('Clerestory',(x,s*36.98,h*.741),(22.8,.084,.561),steel)
        box('Parapet',(x,s*43,h),(24,12.4,.152),trim)
# Directional daylight, broad sky and soft bounce
C='LIGHTS'
world=bpy.data.worlds.new('High overcast • daylight');S.world=world
if world.node_tree is None:world.use_nodes=True
nt=world.node_tree
bg=nt.nodes.get('Background');bg.inputs[1].default_value=.64
tc=nt.nodes.new('ShaderNodeTexCoord');tc.location=(-840,0)
sp=nt.nodes.new('ShaderNodeSeparateXYZ');sp.location=(-612,0)
sky=nt.nodes.new('ShaderNodeValToRGB');sky.location=(-388,0)
sky.color_ramp.elements[0].color=(.887,.935,1,1)
sky.color_ramp.elements[1].color=(.237,.463,.695,1)
nt.links.new(tc.outputs['Normal'],sp.inputs[0]);nt.links.new(sp.outputs['Z'],sky.inputs[0]);nt.links.new(sky.outputs[0],bg.inputs[0])
def light(n,t,loc,aim,power,color,size,p=None):
    d=bpy.data.lights.new(n,t);d.energy=power;d.color=color
    o=obj(n,d,p);o.location=loc;quat(o,(V(aim)-V(loc)).to_track_quat('-Z','Y'))
    if t=='SUN':d.angle=size
    if t=='AREA':d.shape='DISK';d.size=size
    return o
light('Late morning','SUN',(5,-5,9),(0,0,0),2.05,(1,.902,.772),.24)
light('Sky • key','AREA',(3,-4,7),(0,0,.78),725,(.921,.962,1),6,root)
light('Sky • rim','AREA',(-3,4,5),(0,0,1),941,(1,.948,.868),5,root)
for i in range(-2,3):
    L=light('Channel bounce','AREA',(i*.942,.021,.06),(i*.977,0,.5),8,(.845,.914,1),.721,root)
    L.data.use_shadow=False
L=light('Axle • warm return','AREA',(-1.053,-.197,.195),(-1.645,-.517,.471),5,(1,.875,.692),.401,root)
L.data.use_shadow=False
# Pose the controls analytically, then bake portable editable keys.
# Use evaluated tread vertices including the lug bevels. The track is
# laterally level under each wheel, so the contact envelope is a 1D lookup.
graph=bpy.context.evaluated_depsgraph_get()
def sample_vertices(n):
    vs=S.objects[n].evaluated_get(graph).data.vertices
    v=np.empty(len(vs)*3,dtype=np.float32)
    vs.foreach_get('co',v)
    return v.reshape(-1,3).astype(float)
tire=np.vstack([sample_vertices('A/T carcass FR'),sample_vertices('Siped tread FR')])
tire=tire[np.hypot(tire[:,0],tire[:,2])>.383]
tx,ty,tz=tire.T.copy()
tracks={s:np.array([height(u,s) for u in xs]) for s in [-1,1]}
track_x=np.asarray(xs)
def support(x,s,roll,theta):
    z=tz*cos(theta)-tx*sin(theta)
    ix=z<-.38
    along=x+tx[ix]*cos(theta)+tz[ix]*sin(theta)
    return np.max(np.interp(along,track_x,tracks[s])-z[ix]*cos(roll)-ty[ix]*sin(roll))
def contact(x,f):
    ang={k:angles[k]+(speed/R if f>1 else 0) for k in W}
    roll=0.
    for iteration in range(3):
        front=[support(x+1.6,s,0,ang[k]) for s,k in [(-1,'FR'),(1,'FL')]]
        back=[support(x-1.6,s,roll,ang[k]) for s,k in [(-1,'RR'),(1,'RL')]]
        roll=asin((back[1]-back[0])/(2*Y))
        if f>1:
            for k,h in zip(['FR','FL','RR','RL'],front+back):
                y=Y*(-1 if k[1]=='R' else 1)*(cos(roll) if k[0]=='R' else 1)
                ang[k]=angles[k]+(V((x,y,h))-last[k]).length/R
    return front,back,roll
def damp(x,s):
    return sum(height(x+i*.227-.293,s)*(10-abs(i)) for i in range(-9,10))/100
def xyz(p):
    return Matrix.LocRotScale(p.location,p.rotation_euler,None)
def key(o,f,*attrs):
    for a in attrs:o.keyframe_insert(data_path=a,frame=f)
def pose(f):
    x=(f-1)*speed
    root.location.x=x;key(root,f,'location')
    front,back,roll=contact(x,f)
    rear.location=(-1.6,0,sum(back)/2);rear.rotation_euler.x=roll
    for k,z in zip(('RR','RL'),back):
        rear_input[k].location.z=z
        key(rear_input[k],f,'location')
    fr,fl,rr,rl=[damp(x+d,s) for d in [1.6,-1.6] for s in [-1,1]]
    body.location.z=.82*(fr+fl+rr+rl)/4
    body.rotation_euler=(.43*(fl+rl-fr-rr)/(4*Y),.65*(rr+rl-fr-fl)/6.4,0)
    key(body,f,'location','rotation_euler')
    mx={body:xyz(body),rear:xyz(rear)}
    for k,(hub,yaw,spin) in W.items():
        i=int(k[1]=='L')
        if k[0]=='F':
            hub.location.z=front[i];key(hub,f,'location')
            yaw.rotation_euler.z=0
            if f in [1,336]:key(yaw,f,'rotation_euler')
            mx[hub]=xyz(hub);mx[yaw]=mx[hub]@xyz(yaw)
        # Accumulate centre-path distance, including small vertical excursions.
        pos=(x,hub.location.y,hub.location.z) if k[0]=='F' else (x,hub.location.y*cos(roll),back[i])
        if f>1:angles[k]+=(V(pos)-last[k]).length/R
        last[k]=V(pos)
        spin.rotation_euler.y=angles[k];key(spin,f,'rotation_euler')
    def point(a):return mx[a[0]]@V(a[1])
    for line,anchors in flex:
        path=[point(a) for a in anchors]
        for j,pt in enumerate(line.data.splines[0].bezier_points):
            before=path[max(0,j-1)]
            after=path[min(len(path)-1,j+1)]
            tangent=(after-before).normalized()
            pt.co=path[j]
            pt.handle_left=pt.co-tangent*((pt.co-before).length/3)
            pt.handle_right=pt.co+tangent*((after-pt.co).length/3)
            key(pt,f,'co','handle_left','handle_right')
    for s,sh,fw,pivot,seat,pack in leaves:
        a=point(fw);c=point(seat);t=point(pivot)
        angle=.355+2.02*(c.z-a.z+.096)
        b=t+V((-.09*sin(angle),0,-.09*cos(angle)))
        sh.location=b;key(sh,f,'location')
        mx[sh]=xyz(sh)
        offsets=[a-V((-.889,s*.535,.611)),b-V((-2.341,s*.535,.61)),c-V((-1.6,s*.535,.515))]
        for leaf in pack:
            for j,value in enumerate(sum([list(h) for h in offsets],[])+[sin(roll)]):
                leaf[j].value=value*10
                leaf[j].keyframe_insert(data_path='value',frame=f)
    for o,A,B,fixed in links:
        a,b=point(A),point(B)
        q=align(a,b)
        if o in propellers:
            q=q@Quaternion((0,0,1),.5*(angles['RL']+angles['RR'])*3.73)
        if f!=1 and q.dot(o.rotation_quaternion)<0:q.negate()
        quat(o,q);o.location=a
        if not fixed:
            o.scale.z=(b-a).length;key(o,f,'scale')
        key(o,f,'location','rotation_quaternion')
# Film is authored in tracking space. Shape-preserving cubic interpolation
# across authored stops avoids quaternion flips during the low rear pan.
def camera(n):
    d=bpy.data.cameras.new(n);d.clip_start=.012;d.clip_end=350;d.sensor_width=36
    d.dof.use_dof=False;d.display_size=.18
    return obj(n,d,root,'CAMERAS')
main=camera('MAIN_CAMERA');S.camera=main
# frame, XYZ, yaw from left, elevation, lens
stops=[
(1,-.25,-8.52,.932,-1.68,-.17,47),
(48,.023,-8.463,.882,.15,.36,47),
(84,.432,-8.422,.834,2.94,.6,47),
(93,3.479,-7.384,1.085,23,-1.14,45),
(99,5.67,-5.529,1.386,43,-3.52,41),
(106,6.251,-2.321,.927,65,.35,36),
(111,5.187,-.476,.424,82,6.5,29),
(115,3.947,-.063,.096,89,17,22),
(120,2.701,0,-.212,90,39,17),
(125,2.349,.008,-.302,90,57,15.7),
(143,1.547,.029,-.324,89,67,15.5),
(167,.443,-.026,-.301,91,66,16),
(190,-.59,-.032,-.298,91,67,16),
(205,-1.253,-.019,-.303,96,67,15.6),
(214,-1.563,-.015,-.229,116,63,15.1),
(218,-1.534,-.021,-.103,129,58,15),
(226,-1.117,-.025,.208,131,22,15.6),
(243,-1.105,-.029,.217,131.5,22,16),
(270,-1.103,-.029,.218,131.4,22.1,16),
(280,-1.109,-.029,.212,131.8,22.3,15.9),
(288,-1.22,-.034,.149,151,27,15.5),
(295,-1.756,-.02,.041,207,37,15.5),
(301,-2.657,-.084,.129,255,27,16.7),
(305,-3.327,-.395,.37,278,17,20),
(311,-4.323,-1.716,.867,296,1,27),
(319,-5.253,-3.766,1.522,311,-6,34),
(327,-6.287,-4.871,1.886,312,-7.3,39),
(336,-7.91,-5.486,2.041,306,-6.3,42)]
def interp(f,j):
    i=next(i for i in range(len(stops)-1) if stops[i+1][0]>=f)
    def slope(a):
        return (stops[a+1][j]-stops[a][j])/(stops[a+1][0]-stops[a][0])
    def tangent(a):
        if a in (0,len(stops)-1):return slope(max(a-1,0))
        l,r=slope(a-1),slope(a)
        return 0 if l*r<=0 else 2*l*r/(l+r)
    h=stops[i+1][0]-stops[i][0]
    t=(f-stops[i][0])/h
    return stops[i][j]+t*t*(3-2*t)*(stops[i+1][j]-stops[i][j])+h*t*(1-t)*((1-t)*tangent(i)-t*tangent(i+1))
def aim(o,params):
    x,y,z,a,e,l=params
    o.location=x,y,z
    o.rotation_euler=(radians(90+e),0,radians(a))
    o.data.lens=l
for n,param in [('SIDE_PROFILE',(0,-8.52,.95,0,0,47)),('FRONT_3Q',(6.01,-6.76,3.02,37.2,-12.85,48)),('UNDERSIDE',(.45,0,-.311,90,73,15)),('REAR_SUSP_INSIDE',(-1.105,-.029,.217,131.5,22,16)),('REAR_3Q',(-6.76,-5.67,2.21,314,-8.34,45))]:
    inspection=camera('CAM_'+n)
    aim(inspection,param)
    if n=='UNDERSIDE':
        for frame_no in range(1,337):
            extra=-depth((frame_no-1)*speed+param[0])
            inspection.location.z=.108-.897*extra
            inspection.data.lens=10.8+9*extra
            key(inspection,frame_no,'location')
            key(inspection.data,frame_no,'lens')
for f,n in [(1,'01  /  Profile'),(85,'02  /  Nose'),(121,'03  /  Chassis'),(217,'04  /  Articulation'),(250,'RR  /  Crest'),(289,'05  /  Departure')]:
    S.timeline_markers.new(n,frame=f)
last={};angles={k:0 for k in W}
for f in range(1,337):
    pose(f)
    aim(main,[interp(f,j) for j in range(1,7)])
    key(main,f,'location','rotation_euler')
    key(main.data,f,'lens')
# Two independently editable hub height inputs drive the one rigid axle.
for channel,index,expr in [('location',2,'(RL+RR)*0.5'),('rotation_euler',0,'asin((RL-RR)/1.62)')]:
    curve=rear.driver_add(channel,index)
    # Remove the default mapping's auto-snap near zero to retain tiny roll angles.
    curve.keyframe_points.clear()
    d=curve.driver
    d.type='SCRIPTED'
    for k in ('RR','RL'):
        var=d.variables.new();var.name=k;var.type='SINGLE_PROP'
        var.targets[0].id=rear_input[k];var.targets[0].data_path='location[2]'
    d.expression=expr
# Both front swivel controls drive the visual steering wheel.
driver=steer.driver_add('rotation_euler',0).driver
driver.type='SCRIPTED'
for side_code in ('FL','FR'):
    var=driver.variables.new();var.name=side_code;var.type='SINGLE_PROP'
    var.targets[0].id=W[side_code][1]
    var.targets[0].data_path='rotation_euler[2]'
driver.expression='-7.5*(FL+FR)'
for act in bpy.data.actions:
    for layer in act.layers:
        for strip in layer.strips:
            for bag in strip.channelbags:
                for curve in bag.fcurves:
                    for kf in curve.keyframe_points:kf.interpolation='LINEAR'
S.frame_set(1)
# A clean perspective studio viewport on opening, with MAIN_CAMERA active.
for screen in bpy.data.screens:
    for a in screen.areas:
        if a.type=='VIEW_3D':
            view=a.spaces.active
            view.overlay.show_overlays=False
            view.shading.type='SOLID'
            view.shading.color_type='MATERIAL'
            view.shading.light='STUDIO'
            view.shading.studio_light='paint.sl'
            view.shading.show_cavity=True
            view.shading.cavity_type='WORLD'
            view.shading.curvature_ridge_factor=1.25
            view.shading.show_shadows=True
            view.shading.show_specular_highlight=True
            view.lens=56
            v=view.region_3d
            v.view_location=(0,0,.88)
            v.view_distance=6.39
            v.view_rotation=V((-5.48,6.87,-2.366)).to_track_quat('-Z','Y')
            v.view_perspective='PERSP'
bpy.context.preferences.filepaths.save_version=0
path=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),'pickup_truck.blend')
bpy.ops.wm.save_as_mainfile(filepath=path,compress=True)
print('Built',len(S.objects),'objects in %.3f seconds'%(time.monotonic()-start))
