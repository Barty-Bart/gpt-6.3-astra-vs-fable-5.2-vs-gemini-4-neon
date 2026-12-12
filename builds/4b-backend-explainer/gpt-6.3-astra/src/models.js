import * as T from 'three'
import {pi,v,mix,smooth,ease,ink,black,mint,teal,orange,paper,silver,amber,scene,group,mat,chrome,glaze,flat,mesh,box,disk,faceDisk,ball,tube,ring,print,type,label,logo,ao} from './studio.js'

export const cue=await (await fetch('/build/cues.json')).json()
const c=cue, animations=[]
export function animate(t){animations.forEach(f=>f(t))}
const lime=flat(0xb6fbc0),hot=flat(0xff752c),white=flat(0xfffdf6),creme='#fff9e9'
function led(p,x,y,z,r=.04,col=lime){
 faceDisk(p,black,x,y,z,r*1.5,.024)
 return faceDisk(p,col,x,y,z+.014,r,.024)
}
function vent(p,x,y,z,n,dy=.13){
 for(let i=0;i<n;i++)box(p,black,x+(i-(n-1)/2)*.111,y,z,.052,dy,.028,.018)
}
function plinth(x,w,d,name,z=0){
 const p=group(scene,x,0,z)
 ao(p,0,.006,0,w*1.8,d*1.8,.45)
 box(p,black,0,.105,0,w-.21,.18,d-.21,.08)
 box(p,ink,0,.31,0,w,.39,d,.15)
 box(p,0x517779,0,.489,0,w-.07,.08,d-.08,.04)
 box(p,paper,0,.575,0,w-.045,.155,d-.045,.075)
 label(p,name,0,.302,d/2+.006,w*.81,.304,creme)
 for(let j of [-1,1])for(let k of [-1,1])disk(p,chrome,j*(w/2-.18),.653,k*(d/2-.18),.052,.016)
 ao(p,0,.659,0,w*1.12,d*1.1,.33)
 return p
}
function headphones(p){
 const g=group(p,-1.1,-.08,1.122)
 // Padded headband with an inset metal spine and articulated ear cups
 for(let [r,b,col,angle] of [[.755,.083,ink,3.48],[.80,.079,orange,2.8],[.817,.024,amber,2.28]]){
  let arc=mesh(g,new T.TorusGeometry(r,b,20,96,angle),col,0,0,0)
  arc.rotation.z=(pi-angle)/2
 }
 for(let s of [-1,1]){
  let a=group(g,s*.757,-.14,0);a.rotation.z=-s*.2
  box(a,chrome,0,.02,0,.127,.49,.148,.04)
  box(a,orange,0,.10,0,.136,.21,.18,.04)
  for(let [x,r,d,col] of [[-.145,.395,.22,ink],[0,.413,.125,glaze],[.1,.378,.12,orange],[.166,.289,.032,amber],[.191,.248,.06,orange]]){
   disk(a,col,s*x,-.29,0,r,d,.085).rotation.z=pi/2
  }
  ring(a,black,-s*.23,-.29,0,.257,.107).rotation.y=pi/2
 }
 animations.push(t=>{g.scale.setScalar(.91);g.rotation.y=-.46+.19*Math.sin(t*1.8);g.rotation.z=-.15+.055*Math.cos(t*2.3);g.position.y=-.09+.065*Math.sin(t*3)})
}
function browser(){
 const g=group(scene,0,0,0)
 ao(g,0,.006,.46,7,4,.42)
 box(g,ink,0,.10,0,2.54,.19,1.45,.093)
 box(g,teal,0,.197,0,2.48,.09,1.38,.04)
 box(g,ink,0,.61,-.15,.88,.94,.59,.138)
 const p=group(g,0,2.17,0);p.rotation.x=-.105
 box(p,teal,0,0,-.11,4.99,3.18,.65,.28)
 box(p,ink,0,0,.108,5.01,3.16,.39,.195)
 box(p,paper,0,0,.26,4.80,2.94,.176,.088)
 box(p,0xe0f1e7,0,-.205,.34,4.62,2.34,.07,.035)
 for(let j=0;j<3;j++)faceDisk(p,[glaze,amber,teal][j],-2.115+j*.20,1.185,.36,.067,.045)
 box(p,0xd9dfd6,.22,1.19,.351,3.24,.266,.033)
 label(p,'shop.example',.22,1.19,.374,2,.195)
 vent(p,2.085,1.19,.358,3)
 headphones(p)
 label(p,'Studio 01',1.05,.418,.391,2.04,.442,'#11353a','Manrope')
 const button=group(p,1.05,-.303,.414)
 box(button,glaze,0,0,0,1.995,.62,.157,.078)
 label(button,'Check price',0,.001,.085,1.67,.315,creme,'Manrope')
 const loading=group(p,1.05,-.302,.412)
 box(loading,ink,0,0,0,1.995,.62,.156,.079)
 for(let j=0;j<3;j++){
  let dot=faceDisk(loading,white,(j-1)*.25,0,.083,.061,.048)
  animations.push(t=>{dot.position.y=.075*Math.sin(t*10-j*1.1)})
 }
 const result=group(p,1.05,-.33,.44)
 box(result,teal,0,0,0,2,.81,.176,.087)
 label(result,'$129',0,.012,.097,1.62,.64,creme,'Manrope')
 let shape=new T.Shape([v(0,0),v(.06,-.79),v(.25,-.578),v(.414,-.861),v(.581,-.756),v(.41,-.49),v(.695,-.455)].map(pt=>new T.Vector2(pt.x,pt.y)))
 const cursor=group(p,1.44,-.37,.563)
 for(let i=0;i<2;i++)mesh(cursor,new T.ExtrudeGeometry(shape,{depth:.048,bevelThickness:.014,bevelSize:i?.008:.061,bevelSegments:4}),i?ink:white,0,0,i*.058)
 const ripple=ring(p,glaze,1.47,-.364,.536,.5,.016)
 animations.push(t=>{
  let hit=ease(t,c.click-.105,c.click)-ease(t,c.click,c.click+.18),tap=ease(t,0,c.click-.018),wave=ease(t,c.click,c.click+.41)
  cursor.position.set(2.45-1.01*tap,-.96+.61*tap,.66-.108*hit)
  cursor.scale.setScalar(.78-.17*hit-.78*ease(t,.99,1.32))
  cursor.visible=t<1.32
  ripple.visible=wave>0&&wave<1;ripple.scale.setScalar(wave)
  ripple.material=ringMat;ringMat.opacity=1-wave
  button.position.z=.414-.04*hit;button.visible=t<c.click+.29;loading.visible=!button.visible&&t<c.price
  result.visible=t>=c.price
  result.scale.setScalar(.906+.094*ease(t,c.price,c.price+.18)+.085*Math.sin(pi*ease(t,c.price+.08,c.price+.36)))
 })
 const ringMat=new T.MeshBasicMaterial({color:orange,transparent:true})
 let keys=group(g,0,0,1.53);keys.rotation.x=-.045
 ao(g,0,.006,1.53,4.9,1.84,.37)
 box(keys,ink,0,.109,0,3.79,.16,1.01,.073)
 for(let j=0;j<4;j++)for(let i=0;i<15;i++){
  if(j==3&&i>=4&&i<=10&&i!=7)continue
  box(keys,(i===0&&j===0||i===14&&j===2)?orange:j===3?mint:paper,(i-7)*.24,.218,(j-1.5)*.219,j===3&&i===7?1.648:.208,.121,.183,.035)
 }
 ao(g,2.47,.006,1.51,.86,1.25,.41)
 const mouse=group(g,2.47,0,1.53);mouse.rotation.y=-.23
 box(mouse,teal,0,.129,0,.54,.234,.84,.116)
 box(mouse,paper,0,.203,0,.541,.26,.81,.13)
 box(mouse,orange,0,.34,-.14,.073,.06,.196,.03)
}
browser()

function resolver(){
 const p=plinth(6.87,3.39,2.62,'DNS',-.65)
 // The DNS station is outside the closing two-camera crop.
 animations.push(t=>{p.visible=t<c.price+.18})
 disk(p,ink,0,.788,0,1.07,.256,.08);disk(p,chrome,0,.953,0,.92,.115)
 const globe=group(p,0,2.085,0)
 ball(globe,mat(0x178885,.29,.25),0,0,0,1.087)
 for(let j=-2;j<=2;j++){
  let a=j*.48
  ring(globe,mint,0,1.093*Math.sin(a),0,1.093*Math.cos(a),.018).rotation.x=pi/2
 }
 for(let j=0;j<6;j++)ring(globe,mint,0,0,0,1.092,.018).rotation.y=j*pi/6
 const orbit=group(p,0,2.085,0)
 ring(orbit,glaze,0,0,0,1.418,.044)
 ball(orbit,glaze,1.418,0,0,.146)
 orbit.rotation.order='ZXY';orbit.rotation.x=1.31;orbit.rotation.z=.49
 const flip=group(p,0,1.1,1.14)
 box(flip,ink,0,0,0,2.97,.657,.32,.107)
 const domain=label(flip,'shop.example',0,0,.17,2.6,.352,creme)
 const ip=label(flip,'192.0.2.1',0,0,-.17,2.67,.41,'#aeffde')
 ip.rotation.y=pi;ip.rotation.z=pi
 animations.push(t=>{globe.rotation.y=t*.71;globe.rotation.z=-.24;orbit.rotation.y=0;orbit.children[1].position.set(1.418*Math.cos(2*t),1.418*Math.sin(2*t),0);flip.rotation.x=-.19+pi*ease(t,c.dns+.554,c.dns+1.028)})
}
resolver()
function edge(){
 const p=plinth(15.25,3.52,2.9,'CDN  /  EDGE')
 for(let i=0;i<2;i++){
  let y=.91+i*.445
  box(p,i?teal:ink,0,y,0,3.08,.411,2.21,.116)
  vent(p,-.62,y,1.103,10,.15)
  for(let j=0;j<4;j++)led(p,.53+.192*j,y,1.109,.045,j===3?hot:lime)
 }
 box(p,paper,0,2.063,0,3.08,.96,2.24,.119)
 logo(p,'cloudflare',0,2.078,1.132,1.31,'#F6821F')
 for(let i of [-1,1]){
  disk(p,ink,i*1.214,2.604,-.739,.128,.165)
  disk(p,teal,i*1.214,2.975,-.739,.069,.725)
  ball(p,glaze,i*1.214,3.36,-.739,.085)
 }
 for(let j=0;j<3;j++){
  let a=mesh(p,new T.TorusGeometry(.178+.201*j,.047,14,60,1.77),teal,0,2.704,0)
  a.rotation.z=(pi-1.77)/2
  animations.push(t=>a.material=mat(ease(t,c.cdn-.22,c.cdn+.46)>(j+.2)/3?glaze:teal))
 }
 ball(p,orange,0,2.704,0,.083)
}
edge()
function balancer(){
 const p=plinth(24.3,3.18,3.21,'LOAD BALANCER')
 disk(p,teal,0,.819,0,1.285,.336,.08)
 disk(p,ink,0,1.066,0,1.32,.156)
 disk(p,paper,0,1.46,0,1.26,.68,.09)
 disk(p,ink,0,1.85,0,1.194,.127)
 const dial=group(p,0,1.96,0)
 disk(dial,mint,0,0,0,1.141,.129)
 for(let i=0;i<24;i++){
  let j=i*pi/12
  box(dial,teal,.996*Math.cos(j),.069,.996*Math.sin(j),.106,.028,.028,.01).rotation.y=-j
 }
 box(dial,glaze,.329,.174,0,1.84,.201,.257,.09)
 disk(dial,ink,0,.211,0,.364,.232)
 disk(dial,chrome,0,.343,0,.231,.062)
 box(p,ink,0,1.397,1.216,1.22,1.239,.246,.119)
 logo(p,'nginx',0,1.397,1.346,.935,'#83ebae')
 animations.push(t=>{dial.rotation.y=.86-1.72*ease(t,c.lb+.09,c.lb+.54)+.86*ease(t,c.lb+.55,c.pick-.347)})
 for(let j of [-1,0,1]){
  let k=group(p,0,1.32,0);k.rotation.y=-j*.84
  const port=box(k,teal,1.282,0,0,.26,.377,.46,.074)
  animations.push(t=>{port.material=mat(t>c.lb&&Math.abs(dial.rotation.y+j*.84)<.32?glaze:teal)})
 }
}
balancer()
for(let i=-1;i<=1;i++){
 const p=plinth(30.8+i*.94,2.25,2.21,'API 0'+(i+2),i*2.757)
 let rack=group(p,0,0,0)
 const base=box(p,glaze,0,.716,0,1.813,.22,1.735,.084)
 base.visible=false
 for(let j=0;j<3;j++){
  let y=.90+j*.468
  box(rack,ink,0,y,0,1.919,.427,1.86,.088)
  box(rack,teal,0,y,.911,1.714,.286,.088,.035)
  vent(rack,-.346,y,.956,6,.15)
  for(let k=0;k<2;k++){
   let l=led(rack,.43+.21*k,y,.961,.051,k?lime:hot)
   animations.push(t=>{l.visible=Math.sin(t*(6+k)+j*5+i)>-.47})
  }
 }
 const cap=box(rack,paper,0,2.591,0,1.935,1.011,1.89,.139)
 logo(rack,'nodedotjs',0,2.586,.952,.795,'#0c7759')
 const slot=box(rack,silver,0,3.109,0,1.58,.065,1.42,.036)
 for(let j=-3;j<=3;j++)box(rack,ink,j*.166,3.149,0,.075,.011,.856,.005)
 animations.push(t=>{
  let active=ease(t,c.pick+.458,c.pick+.794)
  rack.position.y=(i?0:.18)*active; base.visible=i===0&&active>.373
  cap.material=mat(i===0&&active>.6?mint:paper)
  slot.material=mat(i===0&&active>.3?glaze:silver)
 })
}
function cache(){
 const p=plinth(42.25,3.612,3.393,'REDIS')
 for(let i=0;i<3;i++){
  let layer=group(p,0,0,0)
  box(layer,[0x962a26,0xd63925,0xfb4a2b][i],0,0,0,2.725,.523,2.498,.14)
  box(layer,0x591e1a,0,-.113,0,2.546,.334,2.543,.095)
  for(let j=0;j<5;j++)box(layer,amber,-.836+j*.129,-.091,1.287,.062,.126,.021,.01)
  if(i===2){
   const badge=logo(layer,'redis',0,.283,0,1.885,'#fffaed')
   badge.rotation.x=-pi/2
  }
  animations.push(t=>{
   let open=ease(t,c.check-.11+i*.127,c.check+.472+i*.127)-ease(t,c.miss+.541,c.miss+.92)
   layer.position.y=.991+i*.62+open*(i*.342+.08)
   layer.rotation.y=.12*Math.sin(t*3+i*.36)*open
  })
 }
 let response=group(p,0,1.552,1.517)
 box(response,ink,0,0,0,2.235,.727,.284,.101)
 label(response,'MISS',0,0,.156,1.78,.568,'#ff9956')
 animations.push(t=>{response.visible=t>=c.miss-.134&&t<c.found;response.scale.setScalar(.01+ease(t,c.miss-.134,c.miss+.074))})
}
cache()
let tag
function db(){
 const p=plinth(52.0,3.907,3.797,'POSTGRESQL')
 for(let j=0;j<4;j++){
  let k=group(p,0,.998+j*.639,0)
  disk(k,ink,0,-.08,0,1.505,.525,.09)
  disk(k,j===3?mint:teal,0,.035,0,1.566,.48,.106)
  disk(k,chrome,0,.226,0,1.526,.084)
  for(let i=0;i<6;i++){
   let mark=group(k,0,0,0);mark.rotation.y=i*.94+j*.4
   box(mark,j==2?orange:mint,0,0,1.564,.178,.105,.036,.016)
  }
  animations.push(t=>{
   let f=ease(t,c.read+j*.06,c.found-.13)
   k.rotation.y=f*(j%2?3.1:-3.1)
   k.position.y=.998+j*.639+.196*(ease(t,c.read+.04,c.read+.84)-ease(t,c.found-.35,c.found+.03))*j
  })
 }
 faceDisk(p,ink,0,1.91,1.51,.895,.257,.08)
 faceDisk(p,paper,0,1.91,1.658,.795,.087,.04)
 logo(p,'postgresql',0,1.91,1.714,1.19,'#28608a')
 const price=tag=group(p,0,3.274,0)
 box(price,glaze,0,0,0,2.119,.922,.319,.117)
 label(price,'$129',0,0,.172,1.84,.752,creme,'Manrope')
 animations.push(t=>{
  let f=ease(t,c.found-.456,c.found)
  price.rotation.set(0,0,0);price.visible=true;price.position.set(0,0,0);price.scale.setScalar(.001+.999*f);price.position.y=2.751+1.196*f
 })
}
db()
// The queue lives on a separate stage. Its own camera stays with the job while
// the main camera tracks the response, so the audience can compare both clocks.
export const beltX=68
function queue(){
 const p=plinth(beltX,3.96,2.37,'RABBITMQ')
 box(p,teal,0,.883,0,3.73,.416,1.92,.109)
 const start=c.drop-.643
 const moves=c.feed
 const step=t=>moves.reduce((x,b)=>x+ease(t,b,b+.724),0)
 for(let i=-6;i<=6;i++){
  let a=group(p,i*.276,1.137,0)
  disk(a,chrome,0,0,0,.133,1.941).rotation.x=pi/2
  faceDisk(a,ink,0,0,.973,.091,.027)
  box(a,silver,0,0,.99,.115,.024,.012,.004)
  animations.push(t=>a.rotation.z=-step(t)*8.76)
 }
 for(let j=0;j<3;j++){
  let parcel=group(p)
  box(parcel,j?teal:glaze,0,0,0,.963,1.031,1.031,.105)
  box(parcel,j?mint:amber,0,.512,0,.267,.029,.933,.012)
  logo(parcel,'rabbitmq',0,0,.52,.655,creme)
  animations.push(t=>{
   let drop=ease(t,start,c.drop)
   let x=-1.192+1.181*(j+step(t))
   parcel.position.set(x-(j?0:2.018*(1-drop)),1.795+(j?0:1.148*(1-drop)+.489*Math.sin(pi*drop)+.095*Math.sin(pi*ease(t,c.drop,c.drop+.224))),0)
   parcel.rotation.y=j?0:(1-drop)*1.384
   parcel.visible=x<2.32&&(j!==0||t>=start)
   parcel.scale.setScalar((j?1:ease(t,start,start+.138))*(1-ease(x,1.949,2.314)))
  })
 }
 const w=plinth(beltX+3.51,2.47,2.61,'WORKER')
 box(w,teal,0,1.74,0,2.205,2.13,2.35,.18)
 box(w,ink,0,1.78,1.14,1.868,1.605,.166,.08)
 // A recessed intake at conveyor height
 box(w,ink,-1.091,1.797,0,.154,1.383,1.56,.073)
 box(w,black,-1.17,1.797,0,.043,1.123,1.253,.02)
 for(let j=0;j<4;j++){
  let l=led(w,-.65,2.253-j*.322,1.225,.062,j===0?hot:lime)
  const bar=box(w,mint,.126,2.253-j*.322,1.239,1.04-j%2*.36,.093,.027,.013)
  animations.push(t=>{
   const live=step(t)
   l.visible=live>.1+j*.082
   bar.scale.x=.02+.98*Math.min(1,Math.max(0,live*.323-j*.043))
  })
 }
 box(w,ink,0,2.798,0,1.698,.056,.419,.026)
 const log=group(w,0,2.797,0)
 box(log,paper,0,.606,0,1.725,1.422,.049,.018)
 label(log,'VIEW',0,1.011,.035,1.35,.429)
 for(let j=0;j<3;j++)box(log,j?teal:glaze,0,.647-.182*j,.032,1.284,.075,.012,.006)
 animations.push(t=>{log.scale.y=.01+.99*ease(t,c.worker-.194,c.worker+.324);log.rotation.x=-.15*log.scale.y})
}
queue()
// The DNS lookup uses a bidirectional branch and a distinct green signal.
// Browser traffic takes the long front path straight to the CDN. The API
// has separate connections to Redis and PostgreSQL, as in cache-aside.
function rail(points,colour=teal){
 const path=new T.CatmullRomCurve3(points.map(([x,z,h=.234])=>v(x,h,z)))
 for(let i of [-1,1]){
  const line=tube(scene,i<0?colour:ink,path,.068)
  line.position.z=.108*i
  // Draw both cables back to the monitor before the split opens out.
  if(points[0][0]<1){
   const segments=line.geometry.parameters.tubularSegments
   animations.push(t=>{
    const end=1-ease(t,c.price+.19,c.worker+.69)
    line.geometry.setDrawRange(0,Math.round(segments*end)*16*6)
   })
  }
 }
 return path
}
function packet(path,key,reverse=false,kind='request'){
 const [depart,arrive]=c.hops[key]
 const parcel=group(scene),isLookup=kind==='dns',isMiss=kind==='miss'
 if(isLookup||isMiss){
  const signal=group(parcel)
  ball(signal,isMiss?ink:teal,0,0,0,.314)
  ring(signal,isMiss?glaze:lime,0,0,0,.315,.034).rotation.y=pi/2
  ring(signal,isMiss?glaze:mint,0,0,0,.311,.022).rotation.x=pi/2
 }else{
  box(parcel,glaze,0,0,0,.717,.595,.672,.141)
  box(parcel,paper,-.019,0,0,.146,.608,.684,.059)
 }
 const pos=u=>{
  const h=reverse?1-smooth(u):smooth(u)
  // The monitor face hides the first part of the rails at eye level.
  const hidden=isLookup?.387:key==='request'?.137:0
  return path.getPointAt(mix(hidden,1,h))
 }
 const trail=Array.from({length:4},(_,i)=>ball(scene,isLookup?teal:orange,0,0,0,.119-i*.022))
 animations.push(t=>{
  let u=(t-depart)/(arrive-depart)
  trail.forEach((b,j)=>{
   const h=u-(.082+j*.045)
   b.visible=h>0&&u<1
   if(b.visible){
    b.position.copy(pos(h));b.position.y+=.335+.273*Math.sin(pi*h)
    b.scale.setScalar(1-ease(u,.826,1))
   }
  })
  parcel.visible=u>0&&u<1
  if(!parcel.visible)return
  parcel.position.copy(pos(u));parcel.position.y+=.389+.313*Math.sin(pi*u)
  const d=path.getTangentAt(reverse?1-smooth(u):smooth(u))
  parcel.rotation.y=-Math.atan2(d.z,d.x);parcel.rotation.z=.14*Math.cos(pi*u)
  parcel.scale.setScalar(ease(u,0,.092)*(1-ease(u,.919,1)))
 })
}
const dnsBranch=rail([[.14,-.2],[2.324,-.398],[3.859,-.62],[5.248,-.621]],mint)
packet(dnsBranch,'lookup',false,'dns')
packet(dnsBranch,'address',true,'dns')
const direct=rail([[.162,.185],[2.09,.185],[3.309,.572],[4.34,1.526],[5.81,1.806],[9.463,1.806],[10.68,1.614],[12.71,.25],[13.66,.04]])
packet(direct,'request')
packet(rail([[16.892,0],[17.96,0],[20.8,-.107],[22.79,0]]),'forward')
for(let j of [-1,0,1]){
 let branch=rail([[25.811,0],[26.433,.109*j],[28.25,2.556*j],[29.798+.94*j,2.757*j]])
 if(j===0)packet(branch,'choose')
}
const cacheBranch=rail([[31.852,-.234],[32.924,-.234],[39.462,-.088],[40.613,-.09]],mint)
packet(cacheBranch,'cache')
packet(cacheBranch,'miss',true,'miss')
const directRead=rail([[31.811,.681],[32.99,.762],[34.633,2.441],[39.608,2.937],[47.131,2.937],[48.424,2.661],[49.48,.75],[50.18,.641]])
packet(directRead,'database')

// The orange tag rises from PostgreSQL and returns to the selected API, then
// crosses the balancer and edge while the other camera tracks the queued job.
export function returnTag(t,x,az,el){
 const [release,api]=c.readback
 if(t<release)return
 const lift=ease(t,release,release+.325)
 const bank=ease(t,api-.322,api)
 const land=ease(t,c.price-.921,c.price-.188)
 const air=lift*(1-land)
 const depart=ease(t,c.fly,c.fly+.462)
 const xx=mix(52.0,x,lift)
 const high=bank*(1-depart)
 const descent=ease(t,c.price-1.12,c.price-.631)
 // Lift above the front rack before moving into the selected tower.
 const clear=ease(t,api-.232,api)*(1-ease(t,c.fly,c.fly+.24))
 const ahead=lift*(1-clear)
 const y=2.917+1.456*high+1.037*Math.sin(pi*high)
 const front=4.824*ahead+.831*clear
 tag.position.set(mix(xx,1.05,land)-52.0,
  mix(mix(3.947,y,lift),1.887,descent),
  mix(front,.49,land))
 tag.rotation.set(-el*air-.105*land,az*air,-.103*air*(1-bank+depart),'YXZ')
 tag.scale.setScalar((1+.262*air-.045*land)*(1-.083*ease(t,c.price-.108,c.price)))
 tag.visible=t<c.price
}
