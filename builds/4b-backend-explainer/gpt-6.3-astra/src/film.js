import {expose} from './lens.js'
import {renderer,scene,camera,light,v,pi,ease,clamp,mix,smooth,surface} from './studio.js'
import {animate,cue as c,returnTag,beltX} from './models.js'
const {ctx:o}=surface(1920,1080),frame=o.canvas
const dark='#102f36',red='#e74916',green='#006f68'
// Camera rail in time, focal point, frame height, azimuth, elevation, screen shift.
const [release,api]=c.readback
const arrive=c.price-.206
const keys=[
 [0,0,1.79,.29,6.81,-18,15,.221,.003],
 [c.dns-1.31,0,1.834,.29,6.469,-12,12,.223,.002],
 [c.dns+.01,3.023,1.864,-.164,7.885,-6,20,0,.076],
 [c.dns+.98,3.392,1.814,-.067,7.623,-2,19,0,.076],
 [c.dns+1.85,3.29,1.788,-.067,7.843,-5,23,0,.076],
 [c.dns+2.53,6.848,1.413,.037,8.926,-13,32,0,.102],
 [c.cdn+.47,14.947,1.645,.142,6.957,-9,24,0,.094],
 [c.edge+.11,15.484,1.659,0,6.129,-2,17,0,.103],
 [c.lb+.018,23.97,1.179,0,6.418,-21,32,0,.107],
 [c.pick-.53,24.73,1.104,0,6.79,-27,37,0,.103],
 [c.pick+.62,27.584,1.621,.211,8.947,-24,22,0,.063],
 [c.check-.785,27.953,1.491,.196,8.552,-22,19,0,.075],
 [c.check+.46,41.963,1.512,.247,7.463,15,34,0,.086],
 [c.miss-.362,42.772,1.577,.177,6.279,-4,24,0,.104],
 [c.miss+.218,41.478,1.589,.214,7.55,9,23,0,.097],
 [c.miss+.734,38.697,1.26,.65,13.492,-3,38,0,.098],
 [c.read+.751,52.319,1.862,.182,7.877,-11,21,0,.095],
 [release,52.202,2.02,.013,7.343,-3,14,0,.103],
 [release+.565,42.841,1.698,1.209,11.21,-5,30,0,.09],
 [api,30.881,2.129,.32,9.674,-21,19,0,.079],
 [c.fly,30.824,2.066,.379,9.615,-22,17,0,.078],
 [c.fly+.813,21.28,1.42,1.67,11.389,-6,33,0,.096],
 [arrive,0,1.869,.24,7.324,11,15,0,.085],
 [c.merge-.13,0,1.801,.305,7.261,5,12,0,.098],
 [c.close+.236,0,1.782,.266,6.754,-9,14,0,.094],
 [30,0,1.79,.303,6.792,16,15,0,.092]
]
function split(t){return ease(t,c.split,c.split+.639)-ease(t,c.merge,c.merge+.704)}
function shoot(x,y,z,h,az,el,dx,dy,t,main){
 az*=pi/180;el*=pi/180
 let dist=h/(2*Math.tan(camera.fov*pi/360))
 camera.position.copy(v(x,y,z).addScaledVector(v(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el)),dist))
 camera.lookAt(x,y,z)
 camera.setViewOffset(1920,1080,-1920*dx,-1080*dy,1920,1080)
 camera.updateMatrixWorld()
 light(x)
 if(main)returnTag(t,x,az,el)
 expose(dist,dx,dy)
}
// A monotone cubic rail avoids speed discontinuities when gliding between
// stations. Reversals have a horizontal tangent to prevent camera overshoot.
function rail(t){
 let j=keys.findIndex(k=>k[0]>t)
 if(j===-1)j=keys.length-1
 const a=keys[j-1],b=keys[j],dt=b[0]-a[0],u=clamp((t-a[0])/dt)
 function slope(i,k){
  if(i<=0||i>=keys.length-1)return 0
  const [p,q,r]=keys.slice(i-1,i+2)
  const l=(q[k]-p[k])/(q[0]-p[0]),h=(r[k]-q[k])/(r[0]-q[0])
  return l*h>0?2*l*h/(l+h):0
 }
 return a.map((value,i)=>mix(value,b[i],smooth(u))+u*(1-u)*dt*((1-u)*slope(j-1,i)-u*slope(j,i)))
}
function move(t){
 let [,x,y,z,h,az,el,dx,dy]=rail(t)
 if(t>=release&&t<api)x=mix(52.202,30.881,ease(t,release,api))
 if(t>=c.fly&&t<arrive)x=30.824*(1-ease(t,c.fly,arrive))
 shoot(x,y,z,h,az+.61*Math.sin(t*2),el,dx-split(t)*.25,dy,t,true)
}
function job(t){
 const follow=ease(t,c.drop+.27,c.worker-.09)
 shoot(beltX+1.319+.107*follow,1.642,.018,8.923-.521*follow,
       9-18*follow,26-9*follow, .75-split(t)*.5,.095,t,false)
}
function text(str,x,y,size,col=dark,align='left',font='Manrope',spacing=-.038){
 o.wordSpacing='5px';o.fillStyle=col;o.textAlign=align;o.textBaseline='alphabetic';o.font='800 '+size+'px '+font;o.letterSpacing=(size*spacing)+'px';o.fillText(str,x,y)
}
function stripe(x,y,w){
 o.fillStyle=red
 for(let i=0;i<3;i++){
  o.save();o.translate(x+i*w*.46,y);o.transform(1,0,-.33,1,0,0);o.fillRect(0,-w*.84,w*.31,w*.84);o.restore()
 }
}
const cards=[
 [c.dns-.527,'01   /   ADDRESS LOOKUP','DNS',' returns an IP address'],
 [c.cdn-.61,'02   /   CDN EDGE','The CDN',' forwards the request'],
 [c.lb-.41,'03   /   ROUTING','The load balancer',' picks a server'],
 [c.pick+.177,'03   /   ROUTING','One API server',' takes over'],
 [c.check-.378,'04   /   PRICE LOOKUP','Check the cache',' first'],
 [c.miss-.248,'04   /   PRICE LOOKUP','Cache miss',''],
 [c.read-.302,'04   /   PRICE LOOKUP','The API',' reads the database'],
 [c.queue-.284,'05   /   ASYNC QUEUE','Queue a job',' to log the view'],
 [c.reply-.989,'06   /   RESPONSE','The price',' comes back first'],
 [c.close-.221,'SYSTEMS DESIGN','Respond now','. Log later']
]
function headline(t){
 if(t<c.dns-.67){
  o.save();let exit=ease(t,c.dns-1.181,c.dns-.67);o.globalAlpha=1-exit
  o.translate(118-exit*157,0)
  stripe(0,313,39);text('SYSTEMS DESIGN',80,312,34,dark,'left','Plex',.091)
  text('How a modern',-7,474,112)
  text('backend',-7,619,159,red)
  text('works.',-7,765,159)
  o.restore()
 }
 for(let i=0;i<cards.length;i++){
  let [a,k,s,d]=cards[i],b=cards[i+1]?.[0]??31
  if(t<a||t>=b)continue
  let intro=ease(t,a,a+.225),exit=ease(t,b-.155,b)
  o.save();o.globalAlpha=intro*(1-exit);o.translate(0,41*(1-intro)-33*exit)
  o.wordSpacing='5px';o.font='800 28px Plex';o.letterSpacing='2.24px'
  let w=o.measureText(k).width
  stripe(960-w*.5-36,97,31);text(k,960+34,96,28,dark,'center','Plex',.08)
  let size=i===9?113:(s+d).length>27?88:100
  o.font='800 '+size+'px Manrope';o.letterSpacing=(-.038*size)+'px'
  if(o.measureText(s+d+'.').width>1750)throw Error('Title outside safe margins: '+s+d)
  // Give the two clauses of the closing thought their own voice cue.
  if(i===cards.length-1){
   const reveal=ease(t,c.logLater-.32,c.logLater+.026)
   const firstWidth=o.measureText(s+'.').width
   const lastWidth=o.measureText(' Log later.').width
   const left=960-(firstWidth+lastWidth*reveal)/2
   text(s+'.',left,213,size,green)
   const x=left+firstWidth
   o.globalAlpha*=reveal
   text(' Log later',x,213+27*(1-reveal),size,dark)
   text('.',x+o.measureText(' Log later').width,213+27*(1-reveal),size,red)
   o.restore()
   continue
  }
  let left=960-o.measureText(s+d+'.').width/2
  text(s,left,213,size,i===5?red:green)
  let x=left+o.measureText(s).width
  text(d,x,213,size,dark)
  text('.',x+o.measureText(d).width,213,size,red)
  o.restore()
 }
}
function render(n){
 const t=n/30
 // A short, centered shutter. Only the 3D exposure is integrated so lettering stays crisp.
 const fast=[c.dns-.61,c.cdn-.14,c.lb-.827,c.pick,c.check-.22,c.miss+.61,c.read+.21,release+.53,c.merge+.31]
 const samples=t>c.fly&&t<arrive?7:fast.some(mark=>Math.abs(mark-t)<.52)?6:2
 for(let k=0;k<samples;k++){
  const time=Math.max(0,t+((k+.5)/samples-.5)*.365/30)
  animate(time);move(time)
  o.globalAlpha=1/(k+1)
  const slice=split(time),cut=Math.round(1920-960*slice)
  const draw=(start,width)=>o.drawImage(renderer.domElement,start*4/3,0,width*4/3,1440,start,0,width,1080)
  draw(0,cut)
  if(cut<1920){
   job(time)
   draw(cut,1920-cut)
  }
 }
 o.globalAlpha=1
 let wash=o.createLinearGradient(0,0,0,377)
 wash.addColorStop(0,'rgba(247,243,232,.99)');wash.addColorStop(.59,'rgba(247,243,232,.99)');wash.addColorStop(1,'rgba(247,243,232,0)')
 o.globalAlpha=ease(t,c.dns-1.12,c.dns-.46);o.fillStyle=wash;o.fillRect(0,0,1920,410);o.globalAlpha=1
 const s=split(t)
 if(s>0){
  o.save()
  const left=Math.round(1920-960*s)
  const edge=o.createLinearGradient(0,257,0,1021)
  edge.addColorStop(0,'rgba(22,68,61,0)');edge.addColorStop(.21,'rgba(22,68,61,.32)');edge.addColorStop(.77,'rgba(22,68,61,.32)');edge.addColorStop(1,'rgba(22,68,61,0)')
  o.fillStyle=edge;o.fillRect(left-2,257,4,764)
  o.restore()
 }
 headline(t)
}
window.paint=async list=>{
 let jobs=[]
 for(let n of list){
  render(n)
  jobs.push(new Promise(ok=>frame.toBlob(ok,'image/png')).then(async blob=>{
   if(!blob)throw Error('PNG encoding failed at '+n)
   const result=await fetch('/frame/'+n,{method:'POST',body:await blob.arrayBuffer()})
   if(!result.ok) throw Error('Frame write failed at '+n)
  }))
  if(jobs.length>2)await jobs.shift()
 }
 await Promise.all(jobs)
}
