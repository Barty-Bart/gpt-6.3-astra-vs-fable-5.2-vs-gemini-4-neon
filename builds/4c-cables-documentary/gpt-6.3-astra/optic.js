import * as T from 'three'
const {sin,cos,PI}=Math
const tau=2*PI
const ease=(a,b,t)=>{const f=T.MathUtils.clamp((t-a)/(b-a),0,1);return f*f*(3-2*f)}
export function cableSetup(){
 const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 renderer.setSize(1920,1080)
 const scene=new T.Scene(),camera=new T.OrthographicCamera(-960,960,540,-540,10,6800)
 camera.position.z=3000
 const joint=new T.Group()
 scene.add(joint)
 function light(x,y,z,intensity,col){let l=new T.DirectionalLight(col,intensity);l.position.set(x,y,z);scene.add(l)}
 scene.add(new T.HemisphereLight(0xfff7e5,0x827466,1.14))
 light(-1,2,1.35,2.25,0xfff4df);light(1,-.7,.5,.47,0x9bdeff);light(0,1,-1,1.7,0xffe5ad)
 const mat=(color,specular=0x343334,shininess=28)=>new T.MeshPhongMaterial({color,specular,shininess})
 const tar=mat(0x263e44,0x161719,18),steel=mat(0x9aabae,0xb9ced1,42),oil=mat(0x111f22,0x262225),cu=mat(0xd96630,0xffc48e,22),trim=mat(0xffb462,0xffecda)
 function cyl(parent,a,b,r,material,n=128){
 let m=new T.Mesh(new T.CylinderGeometry(r,r,b-a,n),material)
 m.rotation.z=-PI/2;m.position.x=(a+b)/2;parent.add(m);return m
 }
 function group(){let g=new T.Group();joint.add(g);return g}
 const shell=group(),wire=group(),copper=group(),core=group()
 cyl(shell,-2200,0,210,tar)
 for(let x of [-338,-315,-100,-62,-23])cyl(shell,x-5,x,211,x==-315||x==-338?cu:oil)
 cyl(shell,0,7,204,oil);cyl(shell,7,13,186,mat(0xd2bd94))
 for(let i=0;i<68;i++){
 let th=tau*i/68
 let m=cyl(shell,-1520,-1,1.3,i%2?tar:oil,6)
 m.position.set(m.position.x,210*cos(th),210*sin(th))
 }
 cyl(wire,-600,0,146,oil)
 for(let i=0;i<34;i++){
 const theta=tau*i/34
 let pts=[]
 for(let j=0;j<=26;j++){let x=-570+j*570/26,a=theta+x*.0026;pts.push(new T.Vector3(x,163*cos(a),163*sin(a)))}
 const rod=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),36,14.7,14,false),i%3?steel:mat(0x899799,0xa6a6a6,34));wire.add(rod)
 let cap=cyl(wire,-4,.4,14.7,steel,24);cap.position.y=163*cos(theta);cap.position.z=163*sin(theta)
 }
 cyl(wire,0,15,143,tar);cyl(wire,15,28,135,oil)
 cyl(copper,-450,0,124,cu)
 for(let i=0;i<7;i++)cyl(copper,-9-i*4,-8.1-i*4,124.5,trim)
 cyl(copper,0,5,120,trim);cyl(copper,5,11,104,oil);cyl(copper,11,16,91,mat(0xe0d0ae))
 cyl(core,-270,0,77,steel);cyl(core,0,9,76,oil);cyl(core,9,14,65,mat(0x386574))
 const ends=[],strands=[]
 for(let i=0;i<13;i++){
 let a=i*2.39996,r=Math.sqrt(i/13)*52,o=new T.Vector3(20,cos(a)*r,sin(a)*r)
 ends.push(o);let m=cyl(core,13,22,7.8,i%2?trim:cu,16);m.position.copy(o)
 // Each strand is a separate tube in world space and emerges from its own bore.
 const palette=[0xd4532b,0x2f7178,0xe8a044,0xcd4930,0x488283]
 let glass=mat(i===0?0xffc051:palette[i%5],0xffebcb,51)
 let strand=new T.Mesh(new T.BufferGeometry(),glass)
 strands.push(strand);scene.add(strand)
 }
 function pos(object,x,y,z){
 let p=object.localToWorld(new T.Vector3(x,y,z)).project(camera)
 return {x:(p.x+1)*960,y:(1-p.y)*540}
 }
 return t=>{
 let open=ease(10.66,13.43,t),close=ease(14.27,16.97,t),pull=ease(9.78,11.9,t)
 joint.rotation.order='ZYX'
 joint.rotation.set(-.29+(t-10)*.17,-.71+.23*pull+.065*close,-.26+.085*open+.035*close)
 joint.scale.setScalar(1.23-.24*pull+.10*close)
 joint.position.set(-290-244*open-179*close+14*sin(t),65+54*open-32*close,0)
 wire.position.x=43+344*ease(10.72,12.31,t)
 copper.position.x=wire.position.x+54+239*ease(11.12,12.88,t)
 core.position.x=copper.position.x+42+117*ease(11.59,13.35,t)
 let u=ease(12.22,13.72,t),focus=ease(13.9,14.89,t)
 let screenPaths=[]
 camera.updateMatrixWorld()
 for(let i=0;i<ends.length;i++){
  let strand=strands[i]
  strand.visible=u>0 && focus<1
  if(!strand.visible)continue
  let origin=core.localToWorld(ends[i].clone())
  let v=i===0?0:((i+1)>>1)*(i%2===1?-1:1)/6
  let end=new T.Vector3(1350,-143-v*455-27*sin(2*t+i),origin.z+206+90*sin(i))
  let curve=new T.CubicBezierCurve3(origin, origin.clone().add(new T.Vector3(304,-43,187)),
    end.clone().add(new T.Vector3(-516,140*sin(i*.67+t*.8),-35)),end)
  let shape=new T.CatmullRomCurve3(Array.from({length:23},(_,j)=>curve.getPoint(u*j/22)))
  strand.geometry.dispose()
  strand.geometry=new T.TubeGeometry(shape,52,i===0?8.9:6.7,12,false)
  screenPaths.push(s=>{
   let v=curve.getPoint(s*u).project(camera)
   return new T.Vector2(960*(v.x+1),540*(1-v.y))
  })
 }
 renderer.render(scene,camera)
 return {paths:screenPaths,img:renderer.domElement,steel:pos(wire,-145,-110,105),copper:pos(copper,-124,-79,77),shell:pos(shell,-145,166,100),center:pos(core,17,0,0),fibers:ends.map(v=>pos(core,...v.toArray()))}
 }
}
