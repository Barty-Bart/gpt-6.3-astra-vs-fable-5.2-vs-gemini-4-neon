import {createCanvas, GlobalFonts} from '@napi-rs/canvas'
import * as THREE from 'three'
import {writeFileSync} from 'node:fs'
GlobalFonts.registerFromPath('assets/PermanentMarker-Regular.ttf','Marker')
export const W=1080,H=1920, ink='#17191d',red='#ed3827',paper='#fffef8',shade='#e2e0d8',pencil='#999993'
export const {sin,cos,PI,sqrt,max,min,abs,pow}=Math, TAU=PI*2
export const sat=x=>min(1,max(0,x)), mix=(a,b,t)=>a+(b-a)*t, lin=(t,a,b)=>sat((t-a)/(b-a)), ease=u=>u*u*(3-2*u), sm=(t,a,b)=>ease(lin(t,a,b)), out=(t,a,b)=>1-(1-lin(t,a,b))**3
export function pop(t,a,d=.26,k=1.6){let u=lin(t,a,a+d)-1;return 1+(k+1)*u**3+k*u*u}
export function hash(n){let r=sin(n*78.233+21.713)*43758.545;return r-Math.floor(r)}
const canvas=createCanvas(W,H)
export const c=canvas.getContext('2d')
export function at(x,y,s,r,draw,sy=s){
 if(!s||!sy) return
 c.save(); c.translate(x,y); c.rotate(r);c.scale(s,sy); draw(); c.restore()
}
export function fade(u,draw){if(u<=0)return;c.save(); c.globalAlpha*=sat(u); draw();c.restore()}

let boil=0,pass=0
function rnd(){return hash(++pass*1.153+boil*31)-.5}
export function line(p,w=9,color=ink,fill=null,reveal=1){
 if(reveal<=0)return
 const n=p.length, a=Math.min(w*.15,1.65)
 c.beginPath()
 let x=p[0],y=p[1]; c.moveTo(x+rnd()*a,y+rnd()*a)
 let length=0
 for(let j=2;j<n;j+=2){
    let X=p[j],Y=p[j+1],dx=X-x,dy=Y-y,L=Math.hypot(dx,dy)
    length+=L
    const wig=a*min(1,L/80)
    c.bezierCurveTo(x+dx*.29+rnd()*wig*3,y+dy*.29+rnd()*wig*3,x+dx*.72+rnd()*wig*3,y+dy*.72+rnd()*wig*3,X+rnd()*a,Y+rnd()*a)
    x=X;y=Y
 }
 if(fill){c.closePath();c.fillStyle=fill;c.fill()}
 if(w){c.lineWidth=w*(1+rnd()*.048); c.strokeStyle=color
 if(reveal<1)c.setLineDash([length*reveal,1e5])
 c.stroke();if(reveal<1)c.setLineDash([])}
}
export function path(p,w=9,color=ink,fill=null){
 const a=min(w*.19,1.7)
 c.beginPath();c.moveTo(p[0]+rnd()*a,p[1]+rnd()*a)
 for(let j=2;j<p.length;j+=6)c.bezierCurveTo(...p.slice(j,j+6).map(x=>x+rnd()*a*1.7))
 if(fill){c.fillStyle=fill;c.closePath();c.fill()}
 if(w){c.lineWidth=w*(1+rnd()*.05);c.strokeStyle=color;c.stroke()}
}
export function oval(x,y,rx,ry,fill=ink,w=0,color=ink,rot=0){
 c.beginPath()
 c.ellipse(x+rnd()*.8,y+rnd()*.8,rx*(1+rnd()*.011),ry*(1+rnd()*.011),rot,0,TAU)
 if(fill){c.fillStyle=fill;c.fill()}
 if(w){c.strokeStyle=color;c.lineWidth=w;c.stroke()}
}
export function arc(x,y,r,start,end,w=6,col=ink,ry=r){
 c.beginPath(); c.ellipse(x,y,r,ry,0,start,end);c.lineWidth=w;c.strokeStyle=col;c.stroke()
}
export function label(str,x,y,width,height,col=ink,angle=0){
 at(x,y,1,angle,()=>{
 c.font='160px Marker';c.textAlign='left';c.textBaseline='alphabetic'
 let m=c.measureText(str),b=m.actualBoundingBoxLeft+m.actualBoundingBoxRight,h=m.actualBoundingBoxAscent+m.actualBoundingBoxDescent
 c.scale(width/b,height/h)
 c.fillStyle=col;c.fillText(str,m.actualBoundingBoxLeft-b/2,m.actualBoundingBoxAscent-h/2)
 })
}
export function mark(x,y,w,h,u=1,col=red,rot=-.04){
 if(u<=0)return
 at(x,y,1,rot,()=>{
 let l=-w*.5,r=l+w*sat(u)
 line([l,0,l+12,-h*.45,r-3,-h*.51,r+3,-h*.34,r-11,0,r+3,h*.36,l+6,h*.5,l-3,h*.38,l+5,h*.16],0,col,col)
 for(let i=0;i<6;i++){
 let z=(hash(i)*.16+.395)*(i%2?1:-1)*h
 line([l+hash(i+4)*28,z,r-hash(i+3)*25,z-2],1+hash(i+11)*4,col)
 }
 })
}
export function check(x,y,s=1,u=1,col=red){
 at(x,y,s,-.1,()=>line([-45,-1,-15,31,53,-45],18,col,null,u))
}
export function burst(x,y,r,n=9,col=red,u=1,len=32,angle=0){
 for(let i=0;i<n;i++){
 const a=TAU*i/n+angle,b=r+len*(.55+hash(i)*.7)*u
 line([x+r*cos(a),y+r*sin(a),x+b*cos(a),y+b*sin(a)],i%3?7:11,col)
 }
}
export function glint(x,y,s,col=red,angle=0){
 at(x,y,s,angle,()=>line([0,-34,6,-8,24,0,6,7,0,34,-7,7,-24,0,-6,-8],3,col,col))
}
export function shadow(x,y,r){
 oval(x,y,r,r*.096,'#20212919')
 for(let i=0;i<9;i++){
 let z=hash(i+5)*20-10,half=r*(.44+hash(i+15)*.52)
 line([x-half,z+y,x+half,z+y-4],2.3,'#28292b66')
 }
}
// Static tooth of the paper and a light dot grid. All moving ink sits on
// separate, parallel Three planes, which are projected directly to Skia.
const sheet=createCanvas(W,H),ctx=sheet.getContext('2d')
let bits=ctx.createImageData(W,H),seed=19
function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
 let i=4*(y*W+x),grain=(rand()+rand()-1)*7-2*((x-540)**2/540**2+(y-960)**2/960**2)+sin(y*.037+sin(x*.016))*.6
 bits.data.set([251+grain,249+grain,241+grain,255],i)
}
ctx.putImageData(bits,0,0)
for(let y=20;y<H;y+=48)for(let x=12;x<W;x+=48){
 ctx.fillStyle='#58504124';ctx.beginPath();ctx.arc(x,y,1.55,0,TAU);ctx.fill()
}
for(let i=0;i<6300;i++){let x=rand()*W,y=rand()*H;ctx.strokeStyle='#6a604c12';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+rand()*7-3,y+rand()*5-2);ctx.stroke()}
const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(2*Math.atan(H/4000)*180/PI,W/H,10,5000)
const plane=new THREE.PlaneGeometry(W,H),mat=new THREE.MeshBasicMaterial()
export function layer(z,draw,shiftX=0,shiftY=0,roll=0){
 const obj=new THREE.Mesh(plane,mat)
 let s=(2000-z)/2000
 obj.position.set(shiftX*s,-shiftY*s,z);obj.scale.setScalar(s);obj.rotation.z=-roll
 obj.userData.draw=draw
 scene.add(obj)
}
export function begin(frame){
 boil=Math.floor(frame/3);pass=1;scene.clear()
 if(auditing){frameId=frame;c.clearRect(0,0,W,H);c.globalAlpha=0}else c.drawImage(sheet,0,0)
 c.lineCap='round';c.lineJoin='round'
}
export function finish(file,{zoom=1,dx=0,dy=0,roll=0}={}){
 camera.position.set(dx,-dy,2000/zoom);camera.rotation.z=roll;camera.updateMatrixWorld()
 scene.updateMatrixWorld()
 // Parallel planes project affinely. Mapping three corners preserves vector
 // resolution even during a dolly and avoids a browser/GPU dependency.
 for(const m of scene.children.sort((a,b)=>a.position.z-b.position.z)){
 const corner=(x,y)=>{
 let p=new THREE.Vector3(x-W/2,H/2-y,0).applyMatrix4(m.matrixWorld).project(camera)
 return [(1+p.x)*W/2,(1-p.y)*H/2]
 }
 const [x,y]=corner(0,0),[a,b]=corner(W,0),[d,e]=corner(0,H)
 c.save();c.transform((a-x)/W,(b-y)/W,(d-x)/H,(e-y)/H,x,y);m.userData.draw();c.restore()
 }
 if(auditing)return safety()
 writeFileSync(file,canvas.toBuffer('image/png'))
}
export function offsetLayers(x,roll){
 // Tuck the hero toward the vanishing point during whips. The distant
 // tree line travels the full width while the action stays in the safe area.
 for(let m of scene.children){
   let z=m.position.z,s=1-z/2000,u=abs(x)/848
   if(z===-500){m.position.x+=x;m.rotation.z+=roll;continue}
   m.position.x+=x*.155*s
   m.position.y-=95*u*s
   m.scale.multiplyScalar(1-.46*u)
   m.rotation.z+=roll*.64
 }
}

// During the safety pass, only the selected foreground drawings leave ink.
// Read the alpha of the actual transformed paths, including the stroke ends.
const auditing=process.env.SAFE_PASS==='1'
let group='',frameId
export function protect(name,draw){
 if(!auditing||group)return draw()
 group=name
 c.save();c.globalAlpha=1
 draw()
 c.restore()
 group=''
}
export function safety(){

 const pixels=c.getImageData(0,0,W,H).data
 let l=W,t=H,r=0,b=0
 for(let y=0;y<H;y++)for(let x=0,i=4*W*y+3;x<W;x++,i+=4){
  if(pixels[i]>64){
    if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y
  }
 }
 return [frameId,l,t,r,b]
}
