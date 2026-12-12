import {protect,ink,red,paper,shade,at,oval,line,path,arc,TAU,sin,cos,mix,max,abs} from './ink.mjs'
// Local coordinates run from the shoes upward. Separate hips, knees, planted
// feet, elbows, wrists, neck and head are keyed for each action.
export function face(t,mood,tilt,look=1){
 at(0,0,1,tilt,()=>{
  let flap=sin(t*12)*9
  path([-88,-35,-120,-25,-151,-63,-182,-43,-153,-45,-133,4+flap,-85,-10],4,red,red)
  path([-88,-30,-123,-11,-138,18,-164,20+flap,-128,40+flap,-111,15,-78,-13],4,red,red)
  oval(-95,-25,17,17,red)
  // broken hair strokes
  path([-28,-89,-42,-112,-64,-120,-67,-117],10)
  path([-19,-90,-25,-122,-11,-132,0,-137],11)
  path([-9,-90,-5,-111,24,-118,31,-115],8)
  path([-101,-5,-104,-62,-67,-103,-7,-103,54,-104,102,-69,102,-5,104,57,62,101,5,101,-56,102,-100,65,-101,-5],12,ink,paper)
  arc(0,0,92,2.25,3.07,3,'#88877f')
  path([-102,-21,-53,-42,51,-34,101,-29,99,-42,94,-54,90,-62,44,-67,-50,-72,-94,-54,-98,-47,-102,-32,-102,-21],3,red,red)
  path([-90,-29,-55,-42,-15,-43,2,-42],2,paper)
  const blink= (t*1.12+.16)%3.18<.105
  let happy=['grin','awe','glee','calm'].includes(mood)
  const dx=look*24
  for(let i of [-1,1]){
   let x=dx+32*i,y=7
   if(mood==='push')line([x-i*10,y-12,x+i*9,y,x-i*10,y+10],9)
   else if(blink||mood==='glee'||mood==='calm') path([x-11,y+3,x-6,y-12,x+6,y-11,x+12,y+3],8)
   else {oval(x,y,8.6,mood==='awe'?20:16,ink); if(mood==='awe')oval(x+2,y-8,3.2,4,paper)}
   if(['sad','panic','awe'].includes(mood))path([x-i*17,-21,x-i*12,-13,x+i*5,-11,x+i*13,-12],6)
   if(mood==='push'||mood==='focus')line([x-i*13,-6,x+i*11,-18],7)
  }
  at(dx,0,1,0,()=>{
    if(mood==='panic') oval(5,52,15,19,ink)
    else if(mood==='sad')path([-22,60,-15,44,12,39,24,51],8)
    else if(mood==='push'){
     path([-19,38,-4,36,39,22,35,47,32,59,-11,59,-25,64,-31,57,-25,45,-19,38],6,ink,paper)
     line([-24,52,34,42],4)
    }
    else if(happy&&mood!=='calm'){
     path([-29,40,-8,45,17,42,34,33,30,78,-13,87,-29,40],7,ink,ink)
     path([-8,61,-3,56,9,54,17,58,10,66,-2,67,-8,61],1,red,red)
    }else path([-14,46,-3,55,15,54,24,40],8)
  })
 })
}
function shoe(x,y,rot){
 at(x,y,1,rot,()=>{path([-12,-8,-14,-35,30,-36,40,-9,42,0,2,0,-12,-2],6,ink,ink);line([-5,-6,31,-7],2.5,paper)})
}
function limb(p,w=18){path([p[0],p[1],mix(p[0],p[2],.5),mix(p[1],p[3],.5),p[2],p[3],p[2],p[3],p[2],p[3],mix(p[2],p[4],.45),mix(p[3],p[5],.45),p[4],p[5]],w)}
function rig(t,pose,action){
 let b=sin(t*5)*5,k=action,L=[0,-154],N=[0,-308+b],A=[-85,-237+b,-64,-172+b],B=[86,-238+b,65,-170+b],F=[-35,-86,-65,0],G=[38,-84,66,0],tilt=.05,look=.55,hx=7,hy=-104
 if(pose==='push'){
  const f=sin(t*19)
  L=[-11,-149+b-16*k];N=[63+6*f,-290+4*f+17*k];hx=18;hy=-104;tilt=.16+.12*k;look=1
  A=[118,-169+19*k,206,-172]; B=[132,-244+17*k,224,-267]
  F=[-75,-84,-100-k*4,0,-.11];G=[98,-132+b+7*k,76,0]
 }else if(pose==='slump'){
  L=[-11,-150+12*k];N=[23,-280+b+k*28];tilt=-.25+k*.44;hx=36+k*15;hy=-91+7*k;look=1.25
  A=[-26+20*k,-219+b+14*k,-40+40*k,-127+b+19*k];B=[66,-206+b+17*k,63,-129+b+17*k]
  F=[-30,-77,-52,0];G=[42,-78,47,0]
 }else if(pose==='stride'){
  let lift=sin(k*Math.PI)
  L=[-14,-149-11*lift];N=[3,-294-10*lift];hx=14;hy=-101;tilt=.06
  A=[-67,-198-17*lift,-108,-163-27*lift];B=[81,-219,135,-247-24*lift]
  F=[-36-21*k,-77,-54-40*k,0,-.14*k];G=[62+39*k,-88-48*k-34*lift,66+60*k,-81*k-37*lift,-.26*lift]
 }else if(pose==='idea'){
  N=[-6,-301+b];hx=3;tilt=-.145
  B=[94,-221,158,-328+b];A=[-99,-240,-31,-192]
 }else if(pose==='cut'){
  N=[-17+90*k,-291+46*k];hx=7+13*k;tilt=-.26+.6*k
  A=[-84,-215,-149,-198-80*k];B=[99+42*k,-356+176*k,172+47*k,-439+322*k]
  F=[-52,-93,-94,0];G=[109,-109,106,0]
 }else if(pose==='hop'){
  hx=5;tilt=-.05
  A=[-72,-296,-150,-360+b];B=[104,-329,153,-403+b]
  F=[-92,-94,-164,-133,.5];G=[96,-163,130,-75,-.3]
 }else if(pose==='sit'){
  L=[-18,-144];N=[-34+k*72,-293+b];hx=22;tilt=-.12+k*.3;look=1
  F=[66,-138,59,0]; G=[109,-125,132,0]
  let f=sin(t*34.9)
  A=[26,-213,155,-249+11*f];B=[98,-271+b,216,-251-10*f]
  if(pose==='sit'&&k===0){A=[-103,-218,-167,-316+b];B=[68,-236,131,-325+b]}
 }else if(pose==='worry'){
  L=[-18,-144];N=[16,-293+b];hx=22;tilt=.08;look=1
  F=[66,-138,59,0];G=[109,-125,132,0]
  A=[-67,-252,-52,-351+b];B=[122,-247,123,-329+b]
 }else if(pose==='surf'){
  let f=sin(t*11)
  L=[-9,-124+b+12*f];N=[-28+13*f,-266+b+18*f];hx=26;tilt=.13
  A=[-134,-264+f*32,-210,-322+f*44];B=[80,-259-f*18,145,-308-f*44]
  // Keep the sole of each foot tangent to the changing snow radius.
  function foot(px,kx,ky){
   let angle=Math.asin(px/k)
   return [kx,ky,px-14*Math.cos(angle),k*(1-Math.cos(angle))-14*Math.sin(angle)+3,angle]
  }
  F=foot(-83,-75,-110);G=foot(85,95,-133)
 }else if(pose==='win'){
  look=.12;hx=0;tilt=-.08
  A=[-106,-327,-177,-395+b];B=[107,-340+b,154,-431+b]
  F=[-45,-82,-93,0];G=[59,-87,99,0]
 }
 return {L,N,A,B,F,G,tilt,look,hx,hy}
}
function tween(a,b,t){
 const pose={}
 for(const key of Object.keys(a)){
   pose[key]=Array.isArray(a[key])?Array.from({length:Math.max(a[key].length,b[key].length)},(_,i)=>mix(a[key][i]||0,b[key][i]||0,t)):mix(a[key],b[key],t)
 }
 return pose
}
export function hero(t,x,y,s,pose,mood,action=0,rot=0,blend=null){
 protect('character',()=>at(x,y,s,rot,()=>{
 let p=rig(t,pose,action)
 if(blend)p=tween(p,rig(t,blend[0],blend[1]),blend[2])
 const {L,N,A,B,F,G,tilt,look,hx,hy}=p
 // curved backbone, two-link arms, filled mitten ends
 for(let f of [F,G]){limb([...L,...f],19);shoe(f[2],f[3],f[4]??0)}
 path([...L,L[0]-6,L[1]-35,N[0]-19,N[1]+52,...N],22)
 for(let a of [B,A]){
  limb([...N,...a],17);oval(a[2],a[3],15,17,ink,0,ink,.18)
 }
 if(pose==='idea'){
  line([B[2]+3,B[3],B[2]+4,B[3]-37],13)
  oval(B[2]+12,B[3]-3,12,8,ink)
 }
 at(N[0]+hx,N[1]+hy,1,0,()=>face(t,mood,tilt,look))
 }))
}
export function sweat(t,x,y,s=1){
 at(x,y,s,0,()=>{
 for(let j=0;j<3;j++){
 let a=(t*2.6+j*.32)%1
 at(-j*22-a*13,-j*30-a*31,.3+Math.sin(Math.PI*a)*.8,-.54,()=>{
 path([0,-20,2,-11,12,-1,12,7,12,24,-12,24,-12,6,-12,-2,-3,-12,0,-20],4,red,red)
 })
 }
 })
}
