"""Read-only dependency-graph audit. Run in background with pickup_truck.blend."""
import bpy, math, time, numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view
start=time.monotonic()
S=bpy.context.scene
G=bpy.context.evaluated_depsgraph_get()
O=S.objects
assert S.camera.name=='MAIN_CAMERA'
assert (S.frame_start,S.frame_end,S.render.fps,S.render.resolution_x,S.render.resolution_y,S.render.resolution_percentage)==(1,336,24,1920,1080,100)
assert S.render.engine=='BLENDER_EEVEE'
for k in ['SIDE_PROFILE','FRONT_3Q','REAR_SUSP_INSIDE','REAR_3Q','UNDERSIDE']:assert 'CAM_'+k in O
def ev(n):return O[n].evaluated_get(G)
def m(n):return ev(n).matrix_world
def pos(n):return m(n).translation
def verts(me):
    v=np.empty(len(me.vertices)*3,dtype=np.float32)
    me.vertices.foreach_get('co',v)
    return v.reshape(-1,3).astype(float)
def world(me,mat):
    a=np.array(mat)
    return me@a[:3,:3].T+a[:3,3]
def nearest(c,dist=.65):
    best=(dist,'no surface within search range')
    for name,o,center,radius,dynamic in objs:
        e=o.evaluated_get(G)
        mat=e.matrix_world
        # broad phase includes shape-key deflection and nonuniform link scale
        if (mat@center-c).length>radius+best[0]:continue
        inv=mat.inverted_safe()
        scale=min(abs(i) for i in mat.to_scale())
        if scale<1.e-7:continue
        if dynamic or name not in trees:
            tree=BVHTree.FromObject(o,G)
            if not dynamic:trees[name]=tree
        else:tree=trees[name]
        hit,normal,i,d=tree.find_nearest(inv@c,best[0]/scale)
        if hit is not None:
            # minimum singular value gives conservative distance even for
            # nonuniform telescopic scales; use world triangles for those.
            if max(mat.to_scale())-scale>1e-4:
                me=e.to_mesh();vs=[mat@v.co for v in me.vertices]
                tree=BVHTree.FromPolygons(vs,[tuple(f.vertices) for f in me.polygons])
                e.to_mesh_clear()
                _,_,_,d=tree.find_nearest(c,best[0])
                if d is None:continue
            else:d*=scale
            if d<best[0]:best=(d,name)
    return best
def check_fit():
    # Use evaluated world-space triangles, including tread bevels and pipe walls.
    cache={}
    def tree(n):
        if n not in cache:
            o=ev(n);me=o.to_mesh()
            cache[n]=BVHTree.FromPolygons([o.matrix_world@v.co for v in me.vertices],
                                          [tuple(poly.vertices) for poly in me.polygons])
            o.to_mesh_clear()
        return cache[n]
    def separate(names,others):
        for n in names:
            for h in others:
                assert not tree(n).overlap(tree(h)), (S.frame_current,n,h)
    separate(['Siped tread '+k for k in wheels]+['A/T carcass '+k for k in wheels],
        [o.name for o in O if o.type in ('MESH','CURVE') and o.name.startswith(('Box side liner','Body outrigger','Spray liner','Crowned wheel tub','Inner tub wall','Wheelhouse liner','Octagonal overfender'))])
    separate(['Downpipe','Catalyst','Midpipe','Absorption muffler','Over-axle swan neck','Tailpipe finisher'],
        [o.name for o in O if o.type in ('MESH','CURVE') and o.name.startswith(('Live axle tube','Long-range fuel cell','Guard stay','Differential • carrier','Boxed ladder rail','Arm bushing','Transfer • low range'))])
    separate(['Progressive coil FR','Progressive coil FL'],
        [o.name for o in O if o.type in ('MESH','CURVE') and o.name.startswith(('CV bellows','Upper A-arm','Upper swept arm','Upper return','Boxed ladder rail','Upright'))])
    def names(*parts):
        return [o.name for o in O if o.type in ('MESH','CURVE') and o.name.startswith(parts)]
    separate(names('Seat back','Head restraint','Bolster'),['Privacy backlight'])
    separate(names('Cab floor'),names('Eight speed','Gearbox band','Crankcase'))
    separate(names('Leaf RR •','Leaf RL •'),names('Cab floor','Wheelhouse liner','Body outrigger','Hanger cheek','Hanger web','Hanger crown','Hard line','Line saddle','Shackle plate','Jounce bumper'))
    separate(names('Rotor F','Rotor R'),names('Brake pad','Outer jaw','Caliper ','Splash shield','Bearing carrier'))
    separate(names('Banjo hose','Flex hose','Axle brake line','Hard line','Rear feed','Union feed'),
             names('Live axle tube','U bolt','A/T carcass','Siped tread','Transfer • low range','Long-range fuel cell','Tie rod','Steering arm','Progressive coil','Upper A-arm','Upper swept arm','Gas damper','Polished piston','Boxed ladder rail','Strut tower'))
    for k in ('FL','FR'):
        link=tree('Sway link '+k+' • tube')
        assert link.overlap(tree('Link saddle '+k)) and link.overlap(tree('Anti-roll bar'))
    for k in ('RR','RL'):
        eyes=names('Rolled spring eye')
        i=0 if k=='RR' else 3
        assert not tree(eyes[i+1]).overlap(tree(eyes[i+2]))
        assert tree('Leaf '+k+' • 5').overlap(tree('Welded spring perch'+('' if k=='RR' else '.001')))
trees={};objs=[]
for o in O:
    if o.type not in ['MESH','CURVE','FONT']:continue
    e=o.evaluated_get(G)
    vs=[V(a) for a in e.bound_box]
    center=(vs[0]+vs[6])*.5
    dynamic=o.name.startswith(('Leaf ','Flex hose'))
    radius=(vs[0]-center).length*max(e.matrix_world.to_scale())
    if dynamic:radius+=.2
    if o.parent and o.parent.animation_data:radius+=.15
    objs.append((o.name,o,center,radius,dynamic))
tracks={}
for s in 'RL':
    v=verts(ev('TRACK '+s).data).reshape(-1,7,3)
    tracks[s]=(v[:,3,0],v[:,3,2])
wheels={};last={};dists={};mins=[];maxs=[];contacts=[];rot=[];travel=[]
rr={};checks=[1,48,96,150,195,225,250,275,315,336]
for k in ['RR','RL','FR','FL']:
    wheels[k]=np.vstack([verts(ev(n+k).data) for n in ['A/T carcass ','Siped tread ']])
    dists[k]=0
# Check corner framing without using the oversized bounds of beveled curves.
# Markers are in the moving body frame. Use the actual hub transforms for tires.
extremes=[V((x,y,z)) for x,w,z in [(2.658,.716,.49),(-2.659,.907,.55),(2.607,.85,1.1),(-2.602,.85,1.18),(-.68,.766,1.93),(.33,.766,1.93)] for y in (-w,w)]
framing=[];subclear=[];access=[];shaft=[];wheel_error=[]
ranges=[1,85,121,217,289,337];clear=[(10,'',0)]*5
print('Frames • advance / clearance / RR hub / saddle arch / shock length (m)',flush=True)
for f in range(1,337):
    S.frame_set(f);G.update()
    cam=ev('MAIN_CAMERA')
    p=cam.matrix_world.translation
    a=next(i for i in range(5) if f<ranges[i+1])
    dist,part=nearest(p)
    clear[a]=min(clear[a],(dist,part,f))
    x=pos('CTRL • Forward travel  +X').x
    assert abs(x-(f-1)*2.5/24)<.00001
    # The inspection camera must also remain above the road outside the channel.
    aux=pos('CAM_UNDERSIDE')
    ok,h,_,_,ob,_=S.ray_cast(G,aux,V((0,0,-1)),distance=.8)
    assert ok and ob.name.startswith('TRACK') and aux.z-h.z>.07, ('aux',f)
    access.append((aux.z-h.z,f))
    for k,v in wheels.items():
        spin=ev('CTRL • Spin '+k);M=spin.matrix_world
        u=M.translation.copy()
        if f>1:dists[k]+=(u-last[k]).length
        last[k]=u
        wheel_error.append(abs(pos('CTRL • Travel '+k).z-u.z))
        rot.append((abs(spin.rotation_euler.y*.397-dists[k]),f,k))
        w=world(v,M)
        low=w[w[:,2]<u.z-.36]
        assert np.min(np.abs(low[:,1]))>.554 and np.max(np.abs(low[:,1]))<1.088
        gap=np.min(low[:,2]-np.interp(low[:,0],*tracks[k[1]]))
        contacts.append((gap,f,k))
        travel.append((abs((m('CTRL • Body heave | pitch | roll').inverted()@u).z-.397),f,k))
    if f<=105 or f>=319:
        markers=[m('CTRL • Body heave | pitch | roll')@v for v in extremes]
        markers.extend([u+V((0,0,-.397)) for u in last.values()])
        for v in markers:
            projected=world_to_camera_view(S,cam,v)
            framing.append((min(projected.x,projected.y,1-projected.x,1-projected.y),f))
            if f<=84:
                ok,hit,_,_,ob,_=S.ray_cast(G,p,(v-p).normalized(),distance=(v-p).length-.006)
                if ok:assert not ob.name.startswith(('Reflector','Delineator','Perimeter barrier')),('obstruction',f,ob.name)
    A=m('CTRL • Rear solid axle | articulation')
    assert abs((last['RR']-last['RL']).length-1.62)<.00001
    assert (pos('Live axle tube')-A.translation).length<.00001
    # Differential casing uses axle-space vertices, parent matrix must agree too.
    assert (m('Differential • carrier.001').translation-A.translation).length<.00001
    prop=m('Rear prop • articulation')
    assert (prop@V((0,0,1))-A@V((.205,0,0))).length<.00001
    shaft.append(math.degrees(math.asin((prop.to_3x3()@V((0,0,1))).normalized().z)))
    b=pos('Shock barrel RR');t=pos('Shock piston RR')
    shock=(t-b).length
    leaf=ev('Leaf RR • 1')
    # World-space arch from the chord of the evaluated, bevelled main leaf.
    v=world(verts(leaf.data),leaf.matrix_world)
    local=v[:,0]-x
    end1=v[local<local.min()+.004].mean(axis=0)
    end2=v[local>local.max()-.004].mean(axis=0)
    mid=v[abs(local+1.6)<.006].mean(axis=0)
    arch=(end1[2]+end2[2])/2-mid[2]
    rr[f]=(last['RR'].z,arch,shock,mid[2])
    if f in checks:print('%3d  %.4f   %.4f   %.4f   %.4f   %.4f'%(f,x,dist,*rr[f][:3]),part,flush=True)
    if f in checks or f==219:check_fit()
    if 225<=f<=280:
        rotor=A@V((0,-.734,-.148))
        ok,hit,_,_,ob,_=S.ray_cast(G,p,(rotor-p).normalized())
        assert ok and ob.name=='Rotor RR',('rotor sightline',f,ob.name if ok else '')
        rod=b.lerp(t,.72)
        ok,hit,_,_,ob,_=S.ray_cast(G,p,(rod-p).normalized())
        assert ok and ob.name.startswith('Polished piston'),('piston sightline',f)
        for point in (rod,rotor,V(mid),A@V((.205,0,0)),pos('Caliper RR')):
            c=world_to_camera_view(S,cam,point)
            assert 0<c.x<1 and 0<c.y<1 and c.z>0,('framing',f,c)
    if f in (225,250,275):
        for n,pt in [('Axle',m('CTRL • Rear solid axle | articulation')@V((0,-.466,0))),('Hub',last['RR']),('Leaf',V(mid)),('Barrel',b.lerp(t,.34)),('Piston',b.lerp(t,.72)),('Caliper',pos('Caliper RR')),('U-joint',m('CTRL • Rear solid axle | articulation')@V((.205,0,0)))]:
            ndc=world_to_camera_view(S,cam,pt)
            success,hit,_,_,ob,_=S.ray_cast(G,p,(pt-p).normalized(),distance=(pt-p).length)
            assert 0<ndc.x<1 and 0<ndc.y<1 and ndc.z>0
            if n=='Piston':assert ob and ob.name.startswith('Polished piston')
            print('  ',n,tuple(round(e,3) for e in ndc),'first surface',ob.name if success else '-',flush=True)
# Sample the in-between positions too. No changes are made to saved animation.
for f in range(1,336):
    S.frame_set(f,subframe=.5)
    subclear.append((*nearest(pos('MAIN_CAMERA')),f+.5))
print('Half-frame clearance',min(subclear),'auxiliary road margin',min(access),'screen margin',min(framing))
print('Prop angle at 225/250/275',[round(shaft[i-1],3) for i in [225,250,275]],'hub input error',max(wheel_error))
assert min(subclear)[0]>.045 and min(framing)[0]>.01
assert max(wheel_error)<.000002 and shaft[249]-shaft[224]>1
print('Clearance minima by shot:',clear)
print('Spin error in m:',max(rot),'tire gap extrema in m:',min(contacts),max(contacts),'suspension max m:',max(travel))
print('Rest to peak:',np.array(rr[250])-rr[225],'return vs rest:',np.array(rr[275])-rr[225])
print('Verification runtime %.3f seconds'%(time.monotonic()-start),flush=True)
assert min(clear)[0]>.045, '45 mm camera sphere'
assert max(rot)[0]<.0001
assert max(travel)[0]<.0801
assert rr[250][0]-rr[225][0]>.075 and rr[250][0]-rr[275][0]>.075
for i in [1,2]:assert min(rr[225][i],rr[275][i])-rr[250][i]>.024
assert min(contacts)[0]>-.0002 and max(contacts)[0]<.0002,'contact envelope'
print('PASS • evaluated all 336 frames')
