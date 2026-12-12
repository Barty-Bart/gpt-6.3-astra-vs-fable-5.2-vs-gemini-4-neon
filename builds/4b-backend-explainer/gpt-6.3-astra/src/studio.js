import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'

export const pi=Math.PI, v=(...a)=>new T.Vector3(...a), clamp=x=>Math.min(1,Math.max(0,x)), mix=(a,b,f)=>a+(b-a)*f
export const smooth=x=>(x=clamp(x),x*x*(3-2*x)), ease=(t,a,b)=>smooth((t-a)/(b-a))
export const ink=0x102f37, black=0x0a2129, mint=0x89d5bf, teal=0x087774, orange=0xff591e, paper=0xfff9e9, silver=0xb5c3bb, amber=0xffb743
export const scene=new T.Scene(), camera=new T.PerspectiveCamera(23,16/9,.2,180)
export const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})
renderer.setSize(2560,1440)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFShadowMap
const gl=renderer.getContext()
console.log(gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL))
// Variable penumbra contact shadows. First estimate the nearest occluding surface,
// then integrate a disk of area-light samples in shadow space.
const shader=T.ShaderChunk.shadowmap_pars_fragment
const start=shader.indexOf('vec2 texelSize',shader.indexOf('float getShadow('))
T.ShaderChunk.shadowmap_pars_fragment=shader.slice(0,start)+`
 float angle=6.2831853*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 vec2 q=vec2(cos(angle),sin(angle));
 mat2 rot=mat2(-.737369,.67549,-.67549,-.737369);
 float occ=0., n=0.;
 for(int j=0;j<16;j++){
   float z=unpackRGBAToDepth(texture2D(shadowMap,shadowCoord.xy+q*.011*sqrt(float(j)/16.)));
   float dz=shadowCoord.z-z;
   if(dz>0.){occ+=dz; n++;}
   q=rot*q;
 }
 float rad=clamp(.25*occ/max(n,1.),.00042,.036);
 shadow=0.;
 for(int j=0;j<40;j++){
   shadow+=texture2DCompare(shadowMap,shadowCoord.xy+q*rad*sqrt((float(j)+.5)/40.),shadowCoord.z);
   q=rot*q;
 }
 shadow/=40.;
`+shader.slice(shader.indexOf('#elif defined( SHADOWMAP_TYPE_PCF_SOFT',start))
const room=new RoomEnvironment()
scene.environment=new T.PMREMGenerator(renderer).fromScene(room,.04).texture
scene.environmentIntensity=.252
scene.background=new T.Color(0xf6f3e9)
scene.fog=new T.FogExp2(0xf6f3e9,.003)
const sun=new T.DirectionalLight(0xfff5e3,1.47)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-13,right:13,bottom:-13,top:13,near:1,far:46})
sun.shadow.mapSize.set(3072,3072);sun.shadow.normalBias=.022;sun.shadow.bias=-.00025
scene.add(sun,sun.target,new T.HemisphereLight(0xfffcf7,0xffeddc,.88))
const rim=new T.DirectionalLight(0xe8fbff,.58);rim.position.set(4,5,-7);scene.add(rim)
export function light(x){sun.position.set(x-10,18,8);sun.target.position.set(x,0,0)}
export const add=(p,obj,x=0,y=0,z=0)=>{p.add(obj);obj.position.set(x,y,z);return obj}
export const group=(p,...a)=>add(p,new T.Group(),...a)
const materials=new Map(),geos=new Map()
export function mat(c,rough=.38,metal=0) {
 if(c?.isMaterial)return c
 let k=[c,rough,metal].join()
 if(!materials.has(k))materials.set(k,new T.MeshStandardMaterial({color:c,roughness:rough,metalness:metal}))
 return materials.get(k)
}
export const chrome=mat(0xbac9c5,.26,.72), glaze=mat(orange,.24,.1)
export const flat=c=>new T.MeshBasicMaterial({color:c})
export function mesh(p,geo,c,...a){
 const m=add(p,new T.Mesh(geo,mat(c)),...a);m.castShadow=m.receiveShadow=true;return m
}
export function box(p,c,x,y,z,w,h,d,r=.08){
 let key=[w,h,d,r].join()
 if(!geos.has(key))geos.set(key,r?new RoundedBoxGeometry(w,h,d,r>.1?5:r>.035?3:2,r):new T.BoxGeometry(w,h,d))
 return mesh(p,geos.get(key),c,x,y,z)
}
export function disk(p,c,x,y,z,r,h,b=.03){
 b=Math.min(r*.5,h*.49,b)
 let pts=[], key=['d',r,h,b].join()
 if(!geos.has(key)){
  for(let j=0;j<2;j++)for(let i=0;i<=6;i++){
   let a=(i/6+j-1)*pi*.5
   pts.push(new T.Vector2(r-b+b*Math.cos(a),(h/2-b)*(2*j-1)+b*Math.sin(a)))
  }
  pts.unshift(new T.Vector2(0,-h/2),new T.Vector2(r-b,-h/2))
  pts.push(new T.Vector2(r-b,h/2),new T.Vector2(0,h/2))
  geos.set(key,new T.LatheGeometry(pts,r>.5?96:40))
 }
 return mesh(p,geos.get(key),c,x,y,z)
}
export const faceDisk=(...a)=>{let m=disk(...a);m.rotation.x=pi/2;return m}
export const ball=(p,c,x,y,z,r)=>mesh(p,new T.SphereGeometry(r,40,24),c,x,y,z)
export function tube(p,c,path,r){
 let curve=path.getPoint?path:new T.CatmullRomCurve3(path.map(a=>v(...a)))
 return mesh(p,new T.TubeGeometry(curve,Math.max(36,Math.ceil(curve.getLength()*9)),r,16,false),c)
}
export const ring=(p,c,x,y,z,r,b)=>mesh(p,new T.TorusGeometry(r,b,12,100),c,x,y,z)
export function surface(w,h){
 const cvs=document.createElement('canvas');cvs.width=w;cvs.height=h
 const ctx=cvs.getContext('2d'),map=new T.CanvasTexture(cvs)
 map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 return {ctx,map}
}
export function print(p,x,y,z,w,h,draw,density=360){
 let {ctx,map}=surface(Math.ceil(w*density),Math.ceil(h*density))
 draw(ctx,ctx.canvas.width,ctx.canvas.height)
 const m=mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,y,z)
 m.castShadow=m.receiveShadow=false
 return m
}
export function type(ctx,str,x,y,size,color='#16383a',weight=800,family='Manrope',align='center'){
 ctx.font=weight+' '+size+'px '+family;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;ctx.fillText(str,x,y)
}
export function label(p,str,x,y,z,w,h,col='#19373a',font='Plex'){
 return print(p,x,y,z,w,h,(ctx,W,H)=>{
 ctx.font='800 '+H+'px '+font
 type(ctx,str,W/2,H*.5,Math.min(H*.83,H*W/ctx.measureText(str).width*.97),col,800,font)
 })
}
const logos={}
await Promise.all([document.fonts.load('800 90px Manrope'),document.fonts.load('500 48px Plex'),
 ...['cloudflare','nginx','redis','postgresql','nodedotjs','rabbitmq'].map(async name=>{
 let src=await (await fetch('/node_modules/simple-icons/icons/'+name+'.svg')).text()
 logos[name]=new Path2D(new DOMParser().parseFromString(src,'image/svg+xml').querySelector('path').getAttribute('d'))
 })])
export function logo(p,name,x,y,z,s,col){
 return print(p,x,y,z,s,s,(ctx,W,H)=>{ctx.scale(W/24,H/24);ctx.fillStyle=col;ctx.fill(logos[name])},520)
}
// Soft contact occlusion under each plinth
const shade=surface(256,256),g=shade.ctx.createRadialGradient(128,128,5,128,128,128)
g.addColorStop(0,'#241605');g.addColorStop(.47,'rgba(50,33,15,.63)');g.addColorStop(1,'rgba(50,33,15,0)')
shade.ctx.fillStyle=g;shade.ctx.fillRect(0,0,256,256)
export function ao(p,x,y,z,w,d,o=.31){
 const m=mesh(p,new T.PlaneGeometry(w,d),new T.MeshBasicMaterial({map:shade.map,opacity:o,transparent:true,depthWrite:false}),x,y,z);m.rotation.x=-pi/2;m.castShadow=false;return m
}
const ground=mesh(scene,new T.PlaneGeometry(500,500),mat(0xe6dfd2,.9),0,0,0)
ground.rotation.x=-pi/2;ground.castShadow=false
