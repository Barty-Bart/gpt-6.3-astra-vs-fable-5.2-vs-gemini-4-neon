import * as T from 'three'
import {cableSetup} from './optic.js'
const screen=document.querySelector('canvas'), W=1920,H=1080
let c=screen.getContext('2d',{alpha:false})
const tau=2*Math.PI,{sin,cos,PI,pow,abs,max,min}=Math
const ink='#172d32', dark='#10272c', paper='#f2e7cf', white='#fff6e1', red='#d84227', gold='#ffb543', blue='#38636b', pale='#92b2ac'
for(const [alias,family,weight,slope] of [['ser','dm-serif-display',400],['it','dm-serif-display',400,'italic'],['bold','barlow-condensed',700],['heavy','barlow-condensed',800],['mono','ibm-plex-mono',500]]){
 let face=new FontFace(alias,'url(node_modules/@fontsource/'+family+'/files/'+family+'-latin-'+weight+'-'+(slope||'normal')+'.woff2)')
 document.fonts.add(await face.load())
}
function seed(a){return ()=>{a=Math.imul(a,1664525)+1013904223|0; return (a>>>0)/4294967296}}
function clamp(x){return max(0,min(1,x))}
function E(a,b,t){let u=clamp((t-a)/(b-a));return u*u*(3-2*u)}
function pop(a,b,t){return 1-pow(1-clamp((t-a)/(b-a)),3)}
function lerp(a,b,t){return a+(b-a)*t}
function at(x,y,s,r,fn){c.save();c.translate(x,y);c.rotate(r);c.scale(s,s);fn();c.restore()}
function alpha(a,fn){if(a<=0)return;c.save();c.globalAlpha*=min(1,a);fn();c.restore()}
function gradient(x,y,X,Y,...colors){let g=c.createLinearGradient(x,y,X,Y);colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g}
function shadow(b,x=0,y=8,color='#111c1c77'){c.shadowColor=color;c.shadowBlur=b;c.shadowOffsetX=x;c.shadowOffsetY=y}
function clear(){c.shadowColor='transparent';c.shadowBlur=c.shadowOffsetX=c.shadowOffsetY=0}
function rect(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
function path(p,col,stroke,w=2){let d=typeof p=='string'?new Path2D(p):p;if(col){c.fillStyle=col;c.fill(d)}if(stroke){c.lineWidth=w;c.strokeStyle=stroke;c.stroke(d)}}
function circ(x,y,r,col,str,w=2){let p=new Path2D;p.arc(x,y,r,0,tau);path(p,col,str,w)}
function line(x,y,X,Y,col,w=2){c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.strokeStyle=col;c.lineWidth=w;c.stroke()}
function label(str,x,y,s,col=ink,font='ser',align='left',spacing=0){
 c.fillStyle=col;c.font=s+'px '+font;c.textAlign=align;c.letterSpacing=spacing+'px';c.fillText(str,x,y);c.letterSpacing='0px'
}
function surface(w,h,fn){let o=document.createElement('canvas');o.width=w;o.height=h;let prev=c;c=o.getContext('2d');fn(o);c=prev;return o}
function sheet(x,y,w,h,color,s,rag=1){
 let rng=seed(s),d=new Path2D;d.moveTo(x,y)
 for(let i=0;i<w;i+=4)d.lineTo(x+i,y+rag*(3*rng()+1.2*sin(i*.07)+1.8*sin(i*.011)))
 for(let i=0;i<h;i+=3)d.lineTo(x+w+rag*(rng()*5+2*sin(i*.045)),y+i)
 for(let i=w;i>=0;i-=5)d.lineTo(x+i,y+h+rag*(rng()*4+2*sin(i*.021)))
 d.closePath();path(d,color)
}
function texture(){
 let rng=seed(774)
 return surface(W,H,()=>{
  rect(0,0,W,H,'#828282')
  for(let [f,a] of [[95,.085],[33,.065],[8,.065],[3,.09],[1,.20]]){
   let w=Math.ceil(W/f),h=Math.ceil(H/f)
   let o=surface(w,h,()=>{let im=c.createImageData(w,h),v=im.data;for(let n=0;n<v.length;n+=4){v[n]=v[n+1]=v[n+2]=rng()*255;v[n+3]=255}c.putImageData(im,0,0)})
   alpha(a,()=>c.drawImage(o,0,0,W,H))
  }
  for(let i=0;i<20000;i++){let x=rng()*W,y=rng()*H,a=rng()*tau,l=pow(rng(),6)*12;line(x,y,x+cos(a)*l,y+sin(a)*l,rng()>.54?'#160e0360':'#fff7de62',rng()*1.2+.3)}
 })
}
let grain=texture()
const halftone=c.createPattern(surface(9,9,()=>{circ(2,2,1.35,'#0a262a');circ(6.5,6.5,1.35,'#0a262a')}),'repeat')
const hatch=c.createPattern(surface(7,7,()=>{for(let x of [-7,0,7])line(x,7,x+7,0,'#1a292b',1.1)}),'repeat')
function print(t){
 c.save()
 c.globalCompositeOperation='overlay';c.globalAlpha=.68
 c.drawImage(grain,0,0);c.globalAlpha=.095;c.drawImage(grain,-((t*30|0)%5)*50,-(t*30%3|0)*65,2220,1300)
 c.restore()
 let g=c.createRadialGradient(960,420,350,960,490,1220);g.addColorStop(0,'#5e3f0f00');g.addColorStop(1,'#39220725');rect(0,0,W,H,g)
}
function glow(x,y,size,col='#ff9426'){
 let g=c.createRadialGradient(x,y,0,x,y,size);g.addColorStop(0,'#fffcd7');g.addColorStop(.15,'#ffd775db');g.addColorStop(.42,col+'80');g.addColorStop(1,col+'00');rect(x-size,y-size,size*2,size*2,g)
}
function stamp(str,x,y,col=red){
 rect(x,y-20,54,6,col);label(str,x+74,y,27,col,'mono','left',3)
}
function grid(color,step,t){
 for(let x=-(t*19)%step;x<W;x+=step)line(x,0,x,H,color,1)
 for(let y=-(t*7)%step;y<H;y+=step)line(0,y,W,y,color,1)
}
function ray(x,y,r,col){at(x,y,r,0,()=>path('M0 -1Q.04 -.08 .75 0Q.06 .05 0 1Q-.06 .08 -.75 0Q-.06 -.1 0 -1',col))}
// Place parallel cut paper layers with a perspective camera. One world unit at z=0 is one design pixel.
let cam=new T.PerspectiveCamera(2*Math.atan(540/2500)*180/PI,W/H,10,6000)
function lens(x=960,y=540,mag=1){cam.position.set(x,-y,2500/mag);cam.updateMatrixWorld()}
function plane(z,fn){
 let v=new T.Vector3(0,0,z).project(cam),u=new T.Vector3(1,0,z).project(cam)
 at((v.x+1)*960,(1-v.y)*540,(u.x-v.x)*960,0,fn)
}
function edge(t,fn){if(t>=1)return fn();if(t<=0)return
 let d=new Path2D,r=seed(244),x=t*2340-175
 d.moveTo(-10,-10);for(let i=-10;i<1110;i+=4)d.lineTo(x-i*.17+sin(i/35)*7+sin(i/9)*3+r()*13,i)
 d.lineTo(-10,1110);d.closePath()
 c.save();shadow(20,10,4);path(d,paper,paper,23);clear();c.clip(d);fn();c.restore()
}
function ridge(y,h,sc,col,s,rough=1){
 let r=seed(s),p=new Path2D;p.moveTo(-700,2900)
 for(let x=-700;x<=2700;x+=4)p.lineTo(x,y+h*(.59*sin(x/sc+s)+.28*cos(x/sc*2.3+s*.78)+.13*sin(x/sc*4.9))+(r()-.5)*rough*6)
 p.lineTo(2700,2900);p.closePath();shadow(15,-2,-7,'#071b233b');path(p,col);clear()
 return p
}
function waves(y,t){
 ;['#b0c3b9','#71999a','#44737d','#294d57'].forEach((col,i)=>{
  at(sin(t*.75+i)*60,y+35*i,1,0,()=>{
   let p=ridge(0,20,65+i*4,col,1+i*7,.6)
   path(p,null,'#e8eddaaa',2)
   alpha(.17,()=>path(p,halftone))
   let r=seed(52+i)
   for(let j=0;j<65;j++){let x=r()*2200-150,y=r()*27+14;line(x,y,x+r()*70,y,'#dfeedd69',1.8)}
  })
 })
}
function bathymetry(d,tint){
 c.save();c.clip(d)
 for(let i=1;i<=6;i++)at(0,10*i+1.8*i*i,1,0,()=>path(d,null,tint,1.5))
 c.restore()
}
function seabed(y,t){
 ;['#3e686e','#284f59','#20454f','#153640'].forEach((col,i)=>{
  plane(-315+i*95,()=>at(sin(.38*t+i)*90,y-240+i*78,1,0,()=>{
   let p=ridge(0,128-12*i,210-i*17,col,16+i*58,1.2)
   alpha(.24,()=>path(p,i==1?hatch:halftone));bathymetry(p,"#b6d4bd19")
  }))
 })
}
function snow(t){
 let r=seed(722)
 for(let i=0;i<385;i++){
  let size=r()**3
  circ((r()*2200+t*(8+size*21))%2200-100,((r()*1300+1300-t*(r()*21+9))%1300+1300)%1300-85,size*3+.7,i%4?'#eef9df48':'#ffeac080')
 }
}
function shoal(x,y,s,t){
 let r=seed(729);for(let i=0;i<23;i++){
 let a=r()*440;at(x+a-t*23,y+(r()-.5)*240*(a/440+.36)+12*sin(t*1.4+i),s*(.3+r()*.8),.07*sin(t+i),()=>{
 path('M-23 0 Q-3 -13 14 -2 L25 -8L23 0L25 8L14 2Q-3 13 -23 0','#122e3980')
 })
 }
}
function water(t){
 rect(0,0,W,H,gradient(0,0,0,1080,'#6a9899','#305f6b','#193c47','#0e2a33'))
 for(let i=0;i<10;i++){
 let x=130*i+430+37*sin(t*.48+i),d=new Path2D;d.moveTo(x,0);d.lineTo(x-550,1080);d.lineTo(x-336,1080);d.lineTo(x+12+i%3*36,0)
 path(d,gradient(0,0,0,940,'#ebffe412','#c1eace00'))
 }
}
function rock(x,y,s,flip){
 at(x,y,s,0,()=>{if(flip)c.scale(-1,1)
 let p='M-45 0L-32 -17L-13 -23L7 -37L26 -29L42 -5L52 5L12 10Z'
 path(p,'#0c252c');path('M-45 0L-32 -17L-13 -23L7 -37L26 -29L3 -26L-7 -14L-16 -16','#33535a')
 })
}
const kelp=surface(680,610,()=>{
 let r=seed(4)
 for(let j=0;j<19;j++){
  let x=250+r()*170,a=(r()-.5)*1.42
  at(x,588,.48+r()*.83,a,()=>{
   let h=270+r()*172,p=new Path2D()
   p.moveTo(-10,0);p.bezierCurveTo(-32,-h*.42,29,-h*.7,0,-h)
   p.bezierCurveTo(68,-h*.64,-8,-h*.46,8,0)
   path(p,j%2?'#0b2329':'#0d272c')
  })
 }
})
function foreground(y,t){
 plane(220,()=>{
 let p=ridge(y,58,143,'#102b33',54,1.2);alpha(.38,()=>path(p,hatch))
 let r=seed(77)
 for(let i=0;i<175;i++){let x=r()*2550-250;rock(x,y+165*r()+25,.15+pow(r(),4)*1.38,i%2)}
 for(let j of [-10,77,1730,1860,1890]){
  at(j,y+73,1,0,()=>{
   let a=r()*120+60
   for(let i=0;i<9;i++){let h=a*r()+20,u=i*16-72+18*sin(t*.7+j+i)
   let leaf=new Path2D;leaf.moveTo(0,0);leaf.bezierCurveTo(u,-h*.55,u-35,-h*.74,u,-h);leaf.bezierCurveTo(u-19,-h*.6,u+32,-h*.26,10,0);path(leaf,'#0c262d')}
  })
 }
 })
 plane(370,()=>{
  for(let [x,s] of [[1690,.79],[148,.63]])at(x+19*sin(t*.7),y+130,s,.09*sin(t*.8),()=>{
   c.filter='blur(5px)';c.drawImage(kelp,-340,-600)
  })
 })
}
const satellite=surface(1120,690,()=>at(556,345,1,0,()=>{
 for(let dir of [1,-1]){
  c.save();c.scale(dir,1);rect(105,-15,390,30,ink);rect(105,-11,390,8,paper)
  for(let k=0;k<3;k++){
   let x=169+k*118
   rect(x-4,-109,122,218,paper);rect(x,-105,114,210,ink)
   for(let i=0;i<5;i++)for(let j=0;j<9;j++){
    let a=x+5+21*i,b=-99+22*j
    rect(a,b,19,20,(i+j+k)%3?'#416472':'#274858')
    rect(a,b,19,1.5,'#a5bbb6');rect(a,b,1,20,pale)
   }
   for(let j=-1;j<=1;j++)rect(x,33*j*2,114,3,paper)
   path('M'+x+' -100l40 0l72 160v40h-20Z','#fceed01b')
  }
  c.restore()
 }
 path('M-133 -119L-69 -180H118L149 -113L137 119L66 175H-88L-136 103Z',ink,paper,10)
 path('M-126 -111L-59 -168H110L80 -102Z','#f2c373')
 path('M81 -99L120 -159L141 -106L131 113L82 153Z','#825139')
 rect(-124,-101,197,212,'#d67b3d')
 for(let x=-117;x<70;x+=15)line(x,-96,x,107,'#ffe4a0',4)
 for(let i=0;i<4;i++){rect(-124,i*68-100,197,9,ink);rect(-124,i*68-100,197,3,paper)}
 rect(-38,-152,66,254,ink);rect(-28,-142,45,160,'#839492')
 for(let i=-1;i<2;i++){rect(-81+85*i/1.5,-202,12,88,ink);rect(-94+85*i/1.5,-202,38,10,red)}
 path('M-70 86L62 86L97 165H-113Z',blue,ink,8)
 at(-34,159,1,.18,()=>{
 path('M-169 17Q-30 -203 163 17Z',paper,ink,8)
 let p=new Path2D;p.ellipse(-3,19,167,55,0,0,tau);path(p,'#9fb4ab',ink,9)
 path('M-134 5Q-25 68 144 4Q4 -60 -134 5',blue)
 path('M-133 18L-10 134L132 18M-10 134L-10 13',null,ink,8)
 rect(-23,104,29,53,ink);rect(-34,128,52,21,red)
 })
}))
function scratch(x,y,X,Y,t){
 let dx=X-x,dy=Y-y,l=Math.hypot(dx,dy)*clamp(t),r=seed(952)
 if(l<=0)return
 at(x,y,1,Math.atan2(dy,dx),()=>{
 for(let i=0;i<56;i++){let a=(r()-.5)*68,b=r()*32
 line(b,a,l-r()*25,a-15+18*r(),abs(a)>28?'#dc391d91':'#d5321a',r()*7+1)}
 })
}
function sky(t){
 rect(-500,-400,3000,2600,paper)
 at(1360,410,1,0,()=>{
 circ(0,0,354,'#d7ccac');alpha(.32,()=>circ(0,0,354,halftone))
 for(let a of [387,411,710])circ(0,0,a,null,'#41585649',1.6)
 for(let i=0;i<120;i++)at(0,0,1,i*tau/120,()=>line(0,387,0,i%5?395:409,'#233f4155',1.5))
 })
 c.setLineDash([14,13]);path('M-140 730Q1010 805 2110 -260',null,'#34565eaa',3);c.setLineDash([])
 let r=seed(45);for(let i=0;i<38;i++){let x=r()*1920,y=r()*900;if(x<925&&y>180&&y<634)continue;ray(x,y,r()*14+4,blue)}
 stamp('INTERNET TRAFFIC',133,285)
 label('By',127,447,167,ink,'it');label('satellite?',120,623,174,ink,'ser','left',-6)
 at(1340+t*28,416-t*25,.965+t*.025,-.33+t*.065,()=>{shadow(24,12,20);c.drawImage(satellite,-560,-345);clear()})
 scratch(1020,127,1702,702,(t-.68)/.15);scratch(1718,105,1095,744,(t-.84)/.16)
}
function hook(t){
 let fall=E(1.07,1.95,t)
 water(t);lens(960+23*t,540,1+.029*t)
 if(t<1.95)alpha(1-E(1.64,1.95,t),()=>plane(0,()=>at(0,-1180*fall,1,0,()=>{sky(t);waves(834,t);rect(-260,970,2560,1250,gradient(0,970,0,1840,'#294d57','#183c48','#1a414b00'))})))
 if(t<1.15)return
 lens(894+59*(t-2),540-1190*(1-fall)+23*(t-2),1.03+.041*(t-2))
 plane(-205,()=>shoal(1515,337,1.13,t))
 seabed(870,t)
 plane(20,()=>{
 let cable=new T.CurvePath()
 let V=(x,y)=>new T.Vector2(x,y)
 cable.add(new T.CubicBezierCurve(V(-410,1120),V(310,768),V(952,974),V(1301,786)))
 cable.add(new T.CubicBezierCurve(V(1301,786),V(1650,598),V(1305,584),V(2260,454)))
 let pts=cable.getSpacedPoints(188),points=[],base=new Path2D()
 for(let i=0;i<pts.length;i++){
  let v=pts[i],a=cable.getTangentAt(i/188).angle(),r=3+43*(1-i/188)**1.6
  base.lineTo(v.x,v.y);points.push([v.x,v.y,-sin(a)*r,cos(a)*r])
 }
 function band(hi,lo,col){
  let d=new Path2D
  for(let [x,y,dx,dy] of points)d.lineTo(x+dx*hi,y+dy*hi)
  for(let i=points.length-1;i>=0;i--){let [x,y,dx,dy]=points[i];d.lineTo(x+dx*lo,y+dy*lo)}
  d.closePath();path(d,col)
 }
 shadow(12,2,13);band(-1,1,'#081a20');clear()
 band(-.78,.62,'#ae4925');band(-.51,.43,'#ff8636');band(-.24,.18,'#ffdc79');band(-.92,-.83,'#aabbb0')
 for(let i=0;i<2;i++){
  let u=(t*.48+.5*i+.16)%1, v=cable.getPointAt(u)
  let m=1.22-u
  at(v.x,v.y,m,cable.getTangentAt(u).angle(),()=>{
   glow(0,0,140);circ(0,0,12,white);line(-30,0,30,0,'#fffbc9',9)
  })
 }
 })
 foreground(994,t);snow(t)
 let step=pop(1.86,2.47,t),number=pop(3.07,3.74,t)
 alpha(step,()=>at(119,82+163*(1-E(2.31,3.35,t))+59*(1-step),.995+.009*(t-2)+.11*(1-E(2.31,3.35,t)),0,()=>{
  shadow(16,0,4,'#052d3948')
  label('Undersea cables carry',0,119,103,white,'ser','left',-3)
  rect(6,165,134*step,9,'#ffb557')
  alpha(number,()=>at(0,(1-number)*67,1,0,()=>{
   label('99%',-5,522,415,'#ffd187','heavy','left',-10)
   label('of intercontinental data',0,631,85,white,'ser','left',-1.6)
  }))
  clear()
 }))
}
// Coordinates in WGS84 decimal degrees, west and south negative.
// Intermediate knots are original illustrative offshore bends.
const tracks=[
 [-75.98,36.85,-61,39.5,-40,43,-16,45,-8,44.8,-3,43.38],
 [-73.9,40.56,-57,42,-40,47,-19,50,-5.5,50],
 [-71,41.5,-54,44,-38,49,-24,52,-9.7,53.2],
 [-63.6,44.6,-46,47,-28,51,-16,50,-6,49,-4.5,48.4],
 [-74,40,-60,37,-39,37,-22,39,-9.4,38.7],
 [-80,26,-60,30,-35,32,-19,35,-6,36],
 [-80,26,-70,24,-55,17,-43,6,-38.5,-3.7],
 [-80,26,-65,21,-49,8,-33,-6,-37,-20,-43,-23],
 [-74,40,-58,31,-50,17,-37,4,-35,-8],
 [-38.5,-3.7,-31,4,-28,18,-18,28,-9.4,38.7],
 [-38.5,-3.7,-24,-2,-8,-4,13.2,-8.8],
 [-35,-8,-26,-7,-6,-11,12,-16,18.4,-34],
 [-9.4,38.7,-16,29,-19,17,-17.5,14.7,-11,3,-1,2,3.4,6.4],
 [-17.5,14.7,-16,5,-6,-3,4,-6,10,-20,18.4,-34],
 [-5,50,-14,43,-21,26,-24,13,-19,2,-8,-8,4,-15,12,-26,18.4,-34],
 [-6,36,5,37,11,38,16,35,25,33,30,31.3],
 [5.3,43.3,6,40,11,37,18,34,27,32,30,31.3],
 [32.55,29.9,37,21,43,12,55,12,63,16,72.8,19],
 [43,12,54,9,69,5,79,5,86,6,95,6.5,103.8,1.3],
 [43,12,51,12,53,8,49,1,39.67,-4,42,-12,38,-23,32,-30,18.4,-34],
 [72.8,19,73,11,79,2,91,2,98,6,103.8,1.3],
 [103.8,1.3,108,7,114,16,114,22.3],
 [114,22.3,118,20,125,23,134,31,140.6,35.5],
 [121,14.5,119,18,120,21,126,24,138,32,140.6,35.5],
 [103.8,1.3,107,-4,105,-8,107,-19,115.75,-32],
 [115.75,-32,101,-21,94,-6,92,4,85,11,80.3,13.1],
 [18.4,-34,37,-37,59,-27,75,-23,92,-22,115.75,-32],
 [39.67,-4,54,-8,69,-3,78,4,80,7],
 [151.3,-33.9,155,-24,154,-10,146,3,144.8,13.5,144,25,140.6,35.5],
 [151.3,-33.9,166,-39,174.8,-36.8],
 [140.6,35.5,162,42,181,44,214,39,237.6,37.7],
 [140.6,35.5,168,38,186,41,214,34,241.55,33.8],
 [140.6,35.5,163,46,189,48,213,46,235.97,45.2],
 [144.8,13.5,170,18,202.1,21.3,219,30,237.6,37.7],
 [151.3,-33.9,167,-22,183,-12,202.1,21.3,223,28,241.55,33.8],
 [174.8,-36.8,194,-26,214,2,230,20,241.55,33.8],
 [-118.4,33.8,-116,17,-99,4,-87,-6,-77.1,-12.1,-76,-22,-71.6,-33],
 [-118.4,33.8,-122,22,-110,4,-90,-14,-80,-24,-71.6,-33],
 [-80,26,-79,17,-76,10.5],[-158,21,-174,24,-193,27,-219.4,35.5]
].map(a=>{
 let pts=[];for(let i=0;i<a.length;i+=2)pts.push(new T.Vector3(a[i],a[i+1],0))
 return new T.CatmullRomCurve3(pts).getSpacedPoints(96)
})
let topo=await (await fetch('node_modules/world-atlas/countries-50m.json')).json()
function mapPaint(k,layer){
 return surface(360*k,180*k,()=>{
 let proj=d3.geoEquirectangular().scale(k*180/PI).translate([180*k,90*k])
 let geo=d3.geoPath(proj),land=new Path2D(geo(topojson.feature(topo,topo.objects.land)))
 let borders=new Path2D(geo(topojson.mesh(topo,topo.objects.countries,(a,b)=>a!==b)))
 if(layer==='water'){
 rect(0,0,360*k,180*k,gradient(0,0,0,180*k,'#355962','#467982','#325764'))
 alpha(.16,()=>rect(0,0,360*k,180*k,halftone))
 for(let i=0;i<360;i+=10){
 line(i*k,0,i*k,180*k,'#f0ebcf38',1.3)
 if(i<=180)line(0,i*k,360*k,i*k,'#f0ebcf38',1.3)
 }
 for(let j=4;j>=1;j--)path(land,null,'#c2ded522',k*j*1.09)
 return
 }
 shadow(k*1.3,k*.46,k*.74,'#0a202baf');path(land,'#bda77f');clear()
 at(0,-k*.25,1,0,()=>{path(land,paper,'#fff3d5',1.8);alpha(.14,()=>path(land,hatch));path(borders,null,'#886f4e62',1.5)})
 })
}
const oceanLayer=mapPaint(12,'water'),landLayer=mapPaint(12,'land')
const flat=surface(4320,2160,()=>{c.drawImage(oceanLayer,0,0);c.drawImage(landLayer,0,0)})
function compass(x,y,r,angle){
 at(x,y,r/100,angle,()=>{
 for(let j of [67,75])circ(0,0,j,null,white,1.5)
 for(let i=0;i<32;i++)at(0,0,1,i*tau/32,()=>{
 line(0,-66,0,i%4?-74:-84,white,1.6)
 if(i%4==0)at(0,0,i%8?.57:1,0,()=>{path('M0 0L-13 -13L0 -96L13 -13Z',white,white,1);path('M0 0L0 -94L13 -13Z',red)})
 })
 circ(0,0,5,ink,white);label('N',0,-103,28,white,'mono','center')
 })
}
function tracer(pts,p,q,w,opacity=1){
 if(p<=0||pts.length<2)return
 let n=Math.min(pts.length,Math.ceil(p*pts.length)),d=new Path2D,prev=false
 for(let j=0;j<n;j++){let v=pts[j];if(v){if(prev)d.lineTo(v.x,v.y);else d.moveTo(v.x,v.y)}prev=v}
 alpha(opacity,()=>{
 path(d,null,'#812915bd',w*1.7);path(d,null,'#ff702b',w*1.09);path(d,null,'#ffdf7f',w*.42)
 for(let i of [0,pts.length-1]){if(!pts[i]||i>=n)continue;let {x,y}=pts[i];circ(x,y,w*1.7,red,white,w*.46);circ(x,y,w*.64,white)}
 let step=q*(pts.length-1),idx=Math.floor(step),u=pts[idx],next=pts[idx+1]
 if(u&&next)u={x:lerp(u.x,next.x,step-idx),y:lerp(u.y,next.y,step-idx)}
 if(u){glow(u.x,u.y,w*6.4);circ(u.x,u.y,w*1.14,'#fffde1')}
 })
}
let chart
function chartSetup(){
 let gl=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:true})
 gl.setSize(W,H);gl.setClearColor(0x355962)
 const focal=2170
 let cam=new T.PerspectiveCamera(2*Math.atan(H*.5/focal)*180/PI,W/H,1,5500)
 cam.position.z=focal
 let s=new T.Scene(),board=new T.Group(),sheets=[]
 s.add(board)
 let geometry=new T.PlaneGeometry(1,1)
 for(let [img,z,tint] of [[oceanLayer,-40,0xffffff],[landLayer,-9,0xb99b72],[landLayer,0,0xffffff]]){
  let map=new T.CanvasTexture(img);map.colorSpace=T.SRGBColorSpace
  map.wrapS=T.RepeatWrapping;map.repeat.x=3;map.offset.x=-1
  let mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({map,transparent:z>-40,color:tint,depthWrite:false}))
  mesh.renderOrder=z+41;board.add(mesh);sheets.push({mesh,z})
 }
 return (t,k,ky,lon,lat,z)=>{
  board.rotation.order='ZXY'
  board.rotation.set(-.425+.368*z+.024*(t-6),.062*(1-z),.065*(1-z)-.009*(t-6))
  for(let {mesh,z:depth} of sheets){
   mesh.scale.set(k*1080,ky*180,1)
   mesh.position.set(-lon*k,-lat*ky,depth*(1-.45*z))
  }
  gl.render(s,cam)
  c.drawImage(gl.domElement,0,0)
  let view=new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(board.matrixWorld)
  return ({x,y},offset=0)=>{
   let v=new T.Vector3(k*(x+offset-lon),ky*(y-lat),.5).applyMatrix4(view)
   return {x:960*(1+v.x),y:540*(1-v.y)}
  }
 }
}
function atlas(t){
 let z=E(6.15,7.93,t),k=lerp(16.44,5.47,z)+.17*(t-7.8)
 let lon=lerp(-40,0,z)+(t-6)*1.24,lat=lerp(37,9,z),ky=k+1.74*z
 chart??=chartSetup()
 let project=chart(t,k,ky,lon,lat,z)
 let show=1-E(6.10,6.72,t)
 alpha(show,()=>{
  compass(995,286,73,0)
  label('NORTH ATLANTIC',960,698,36,white,'mono','center',9)
  label('Marea',960,790,79,white,'it','center')
 })
 for(let j=0;j<tracks.length;j++){
 let a=tracks[j],p=j?E(6.12+j*.037,7.24+j*.037,t):E(4.88,6.17,t),q=p<1?p:((t-4.35)*(.43+(j%5)*.079)+j*.31)%1
 for(let offset of [-360,0,360]){
 let points=a.map(v=>project(v,offset))
 if(points.every(v=>v.x<-40||v.x>1960))continue
 tracer(points,p,q,(j?3.5:4.7)*(1+show*1.25))
 }
 }
 alpha(show,()=>{for(let [pt,s,sub,dir] of [[tracks[0][0],'Virginia Beach','36.85° N   75.98° W',1],[tracks[0][96],'Sopelana','43.38° N   3.00° W',-1]]){
 let {x:X,y:Y}=project(pt)
 circ(X,Y,16,red,white,5)
 let w=dir>0?384:338
 at(X+dir*12,Y+68,1,-.016*dir,()=>{
 shadow(11,4,7);sheet(-w/2,0,w,117,white,10,.7);clear()
 label(s,0,55,47,ink,'ser','center');label(sub,0,94,24,red,'mono','center')
 })
 }})
 let v=pop(7.17,7.73,t)
 alpha(1-E(9.54,9.76,t),()=>at(-65-(1-v)*1100,788+8*sin(t),.76,-.02,()=>{
 shadow(27,6,10);sheet(0,0,934,251,paper,744,2);clear()
 stamp('SUBSEA CABLES  /  ITU 2025',161,67)
 label('1.4 million km',151,202,141,ink,'heavy','left',-2)
 }))
 alpha(E(7,7.77,t),()=>compass(1450,929,69,0))
}
let model
function leader(title,x,y,mark,t,col=ink){
 let {x:X,y:Y}=mark
 alpha(pop(0,.31,t),()=>{
 let a=pop(.01,.41,t)
 let mid=Y>y?y+32:y-65
 let p=new Path2D;p.moveTo(X,Y);p.lineTo(X,lerp(Y,mid,a));if(a>.88)p.lineTo(x,mid)
 path(p,null,white,6);path(p,null,col,2.2);circ(X,Y,9,red,white,4)
 label(title,x,y,56,col,'ser','center')
 })
}
// Macro view of one waveguide. Colour distinguishes channels, length shows wavelength.
function wavelength(t){
 let left=-310,right=2180
 c.save()
 let centre=638
 c.translate(960,centre)
 c.rotate(-.076-.035*E(15.15,17,t))
 function axis(x){return 65*sin((x+80)/607+.26*(t-15))}
 function ribbon(top,bot,col){
   let d=new Path2D
   for(let i=0;i<=120;i++){let xx=lerp(left-960,right-960,i/120);d.lineTo(xx,axis(xx)+top)}
   for(let i=120;i>=0;i--){let xx=lerp(left-960,right-960,i/120);d.lineTo(xx,axis(xx)+bot)}
   d.closePath();path(d,col)
 }
 let R=173
 shadow(32,1,23,'#513c2761')
 ribbon(-R,R,gradient(0,-R,0,R,'#17434b','#8ab2b1','#eff2db','#859c95','#2e565b','#163639'))
 clear();ribbon(-R*.79,R*.79,gradient(0,-R,0,R,'#42656a','#254b53','#15353a','#254b51'))
 ribbon(-R*.92,-R*.88,white);ribbon(R*.82,R*.86,'#e0e2c9');ribbon(-R*.76,-R*.72,'#d5dfc079')
 {
   for(let [i,col] of ['#ff8d55','#ffe596','#8ae3d8'].entries()){
    let f=E(14.04+i*.25,14.47+i*.25,t),w=[218,130,79][i]
    let d=new Path2D
    let signal=xx=>axis(xx)+((i-1)*.44+.14*sin(tau*(xx-(t-14)*254)/w))*R
    for(let xx=-1240;xx<1240;xx+=3)d.lineTo(xx,signal(xx))
    alpha(f,()=>{
     shadow(15,0,0,col);path(d,null,col,6);clear()
     path(d,null,'#fff5d2',1.8)
     for(let j=0;j<3;j++){
      let x=-1210+((t-13.67)*645+786*j+288*i)%2358
      at(x,signal(x),1,0,()=>{glow(0,0,57,col);circ(0,0,7,white)})
     }
    })
   }
 }
 c.restore()
}
function anatomy(t){
 model??=cableSetup()
 let obj=model(t),a=E(12.38,12.88,t),focus=E(13.9,14.89,t)
 rect(0,0,W,H,paper);grid('#77553320',82,t)
 alpha(.12*(1-focus),()=>{circ(372,439,521,halftone);circ(372,439,550,null,ink,2);circ(372,439,582,null,ink,2)})
 let detail=E(12.95,14.95,t),xx=-737*detail,yy=-320*detail,scale=1+.45*detail
 alpha(1-E(14.46,14.65,t),()=>at(xx,yy,scale,0,()=>{
  shadow(30,13,32,'#3521004a');c.drawImage(obj.img,0,0);clear()
  obj.paths.forEach((fn,i)=>{
    let f=((t-12.5)*(.62+.067*(i%4))+i*.26+2)%1
    let v=fn(f),angle=fn(f+.001).sub(v).angle()
    alpha(E(12.77,13.25,t),()=>{
     glow(v.x,v.y,62+15*sin(t*3+i),'#ff751b')
     at(v.x,v.y,1,angle,()=>{shadow(12,0,0,'#ff7919');line(-23,0,23,0,'#ffffcd',6);clear();ray(0,0,15,white)})
    })
  })
 }))
 let v=pop(10,10.42,t)
 alpha(v*(1-E(12.12,12.37,t)),()=>at(1110,117+(1-v)*40-45*a,1,0,()=>{
 stamp('DEEP-OCEAN CABLE',8,0)
 label('~20 mm',-3,190,224,ink,'heavy','left',-4)
 label('About as thick as a garden hose.',6,276,51,ink,'it')
 }))
 alpha(1-E(13.16,13.48,t),()=>{
 leader('Steel armour',422,847,obj.steel,t-10.96)
 leader('Copper',890,934,obj.copper,t-11.48)
 })
 let here=obj.paths.length?obj.paths[0](.34).multiplyScalar(scale).add(new T.Vector2(xx,yy)):new T.Vector2(1350,590)
 let choose=E(13.18,13.62,t),grow=E(13.92,14.64,t)
 let x=lerp(here.x,960,grow),y=lerp(here.y,575,grow)
 let r=58+1120*grow**1.85
 alpha(a*(1-E(13.86,14.09,t)),()=>at(998,110+30*(1-a),1,0,()=>{
  stamp('HAIR-THIN GLASS',6,0);label('One glass fibre',0,136,117,ink,'ser','left',-4)
 }))
 alpha(choose,()=>{
  if(grow>0){
   c.save()
   c.beginPath();c.arc(x,y,r,0,tau);c.clip()
   rect(0,0,W,H,paper);grid('#77553320',82,t)
   alpha(.07,()=>circ(1523,598,401,halftone))
   wavelength(t)
   c.restore()
  }
  circ(x,y,r,null,white,10);circ(x,y,r,null,red,4);circ(x,y,r+11,null,red,2)
 })
 let headline=pop(14.50,14.9,t)
 alpha(headline,()=>at(960,287+40*(1-headline),1,0,()=>{
  label('One glass fibre.',-12,0,118,ink,'ser','right',-4)
  label('Many signals.',16,0,118,'#b33620','it','left',-4)
 }))
 let end=pop(15.21,15.84,t)
 alpha(end,()=>{label('Different wavelengths of light',960,966+25*(1-end),69,ink,'ser','center',-1)})
}
function timingWheel(x,y,r,a){
 at(x,y,r/40,a,()=>{
 for(let j=0;j<6;j++)at(0,0,1,j*PI/3,()=>{
  line(0,16,0,37,'#132c34',7);line(0,16,0,37,'#faeac9',3)
 })
 circ(0,0,7,red,white,2);circ(0,-36,5,'#efb34b')
 })
}
function anchorLift(t){return E(19.31,20.38,t)}
function anchor(x,y,s,r){
 at(x,y,s,r,()=>{
 for(let i=9;i>0;i--){
  let link=new Path2D;link.roundRect(i%2?-21:-9,-458-i*63,i%2?42:18,87,19)
  path(link,null,dark,19);path(link,null,'#879694',6)
 }
 let shape='M-25 -353L25 -353L33 -64Q95 -51 169 -139L134 -152L237 -217L232 -93L202 -116Q161 -34 56 -7L0 25L-56 -7Q-161 -34 -202 -116L-232 -93L-237 -217L-134 -152L-169 -139Q-95 -51 -33 -64Z'
 shadow(25,8,14);path(shape,ink,paper,10);clear()
 path('M-16 -353H17L22 -31L-12 4Z','#708487')
 path('M-17 -352L-4 -347L-9 -45L-25 -38Z',paper)
 path('M-226 -193L-211 -131Q-144 -27 0 -13Q-156 -26 -177 -143L-157 -154Z','#708487')
 path('M216 -186Q176 -49 11 -15Q150 -29 179 -142L158 -152Z','#a9b6ae')
 let bar='M-161 -343Q0 -317 161 -343L175 -304H-175Z'
 path(bar,dark,paper,7);rect(-150,-329,300,14,red)
 circ(0,-393,56,dark,paper,8);circ(0,-393,30,'#416670',pale,7)
 for(let i of [-1,1]){circ(i*169,-324,23,dark,paper,5);circ(i*169,-324,9,blue)}
 circ(0,-34,23,ink,'#b7bbb1',5);circ(0,-34,11,red)
 })
}
function rope(d,w=26,live=true){
 path(d,null,dark,w);path(d,null,live?'#de5a31':'#828887',w*.63);path(d,null,live?'#ffcf75':'#c7bda2',w*.23)
}
function strike(t){
 water(t)
 const b=E(18.54,18.84,t),u=E(16.79,18.94,t),v=E(17.24,18.55,t)
 let far=anchorLift(t)
 lens(lerp(957+40*(t-17),960,far),540,lerp(1+.031*(t-17),1+.017*(t-20),far))
 seabed(983+far*71,t);plane(-85,()=>shoal(202+398*far,520+202*far,.81,t))
 plane(20*(1-far),()=>{
 let x=1044+535*u,y=874-148*v-105*b
 // The fluke lifts clear. The fractured ends remain visible during the pullback.
 let leave=E(18.86,19.83,t)
 anchor(x+700*leave,y-275*leave,1.28-.36*leave,.27+u*.21+b*.3)
 let grit=seed(515)
 for(let i=0;i<130;i++){
  let f=clamp((t-17.11-grit()*1.22)*.84),dx=grit(),h=grit()
  if(f>0&&f<1)alpha(.52*sin(PI*f),()=>circ(811+dx*482-f*(90+139*h),847-183*sin(PI*f)*h,1+6*grit(),'#afaf94'))
  else grit()
 }
 let X=lerp(x-125-410*b,485,far),Y=lerp(y-76+247*b,905,far)
 let gap=lerp(305*b,245,far),height=lerp(49*b,19,far)
 let a=new Path2D;a.moveTo(-160,lerp(843,971,far));a.bezierCurveTo(lerp(486,439,far),lerp(731,953,far),lerp(755,485,far),lerp(903,905,far),X,Y)
 let d=new Path2D;d.moveTo(X+gap,Y+height);d.bezierCurveTo(lerp(1623,730,far),lerp(782,924,far),lerp(1930,910,far),lerp(760,953,far),2200,lerp(664,971,far))
 let thickness=lerp(37,18,far)
 rope(a,thickness);rope(d,thickness,t<18.6)
 if(t>18.53){
 alpha(1-far,()=>{
 for(let i=0;i<5;i++)for(let o of [0,1])line(X+o*gap,Y+o*height,X+o*gap+(32+5*i)*(1-2*o),Y+o*height+20*(i-2),i%2?paper:gold,3)
 })
 let r=seed(125)
 for(let i=0;i<22;i++){
 let f=t-18.54,a=r()*tau,l=(75+r()*385)*f
 alpha(1-f*1.78,()=>line(1404+l*cos(a),650+l*sin(a),1404+1.4*l*cos(a),650+1.4*l*sin(a),white,4))
 }
 alpha(1-E(18.60,18.93,t),()=>glow(1404,650,180))
 }
 })
 foreground(925+97*far,t);snow(t)
 alpha(1-E(19.16,19.61,t),()=>at(126-23*(t-17),198+90*far,1,0,()=>{
 stamp('CABLE DAMAGE',5,1,'#ffcc74')
 label('A dragging',0,160,142,white,'ser','left',-5)
 label('anchor',0,315,166,'#ffcc74','it')
 }))
}
// Broadside paper model. Hull cut open at the cable tank and winch.
const vessel=surface(1280,535,()=>at(103,416,1,0,()=>{
 const shade='#93aaa8',light='#f7ebd2',iron='#1c3237',verm='#c6412d'
 function rail(x,y,w){
  line(x,y,x+w,y,iron,3);line(x,y+12,x+w,y+12,iron,2)
  for(let i=x;i<=x+w;i+=17)line(i,y,i,y+23,iron,2)
 }
 function panes(x,y,n,w,h){
  for(let i=0;i<n;i++){let a=x+(w+6)*i;rect(a,y,w,h,iron);rect(a+2,y+3,w-5,h-6,blue);path('M'+a+' '+y+'l'+w+' 0l-'+w+' '+h+'Z','#ccd9c05e')}
 }
 // A-frame, sheave and trailing gantry
 path('M15 -78L-38 -208H-15L104 -80H79L-8 -176L31 -78Z',verm,iron,4)
 line(-30,-192,171,-107,iron,3);line(-27,-181,171,-99,iron,3)
 circ(-27,-197,14,ink,paper,3);rect(102,-145,101,60,shade);panes(110,-136,4,15,20)
 for(let x of [230,472]){
 rect(x,-225,12,146,iron);rect(x-18,-227,50,33,verm)
 path('M'+x+' -202l-96 48v-14l93 -58Z',verm,iron,3)
 line(x-90,-160,x-90,-115,ink,2)
 }
 // Funnel & radar
 path('M526 -109L514 -252H590L610 -122Z',iron,ink,3)
 rect(517,-232,77,44,red);rect(518,-219,74,10,paper)
 for(let x of [620,876]){
 rect(x,-240,7,80,iron);circ(x+2,-259,24,white,iron,3);line(x-17,-249,x+20,-249,shade,3)
 }
 path('M733 -226L756 -389L766 -389L794 -220Z',iron)
 for(let i=0;i<4;i++){
 let w=37+i*13;rect(759-w,-367+i*31,w*2,6,iron);rect(761-w,-372+i*31,w*.81,5,red)
 }
 line(756,-381,592,-135,iron,1.7);line(765,-366,942,-144,iron,1.6)
 line(762,-387,760,-404,ink,5);circ(760,-405,5,red)
 path('M769 -373L838 -366L826 -356L838 -345L769 -350Z',red)
 // Forecastle
 rect(448,-152,544,71,iron);rect(587,-196,341,109,iron)
 for(let j=0;j<3;j++){let x=491+j*60,y=-163-j*47,w=462-j*72
 rect(x,y,w,55,light);panes(x+15,y+13,j===0?12:9,23,18);rect(x-11,y+42,w+20,8,shade)
 rail(x-6,y+22,w+20)}
 path('M598 -276H933L914 -225H620Z',light,iron,5)
 panes(622,-270,11,20,27);rect(590,-283,347,9,iron)
 rect(603,-227,319,9,red)
 rect(597,-204,42,77,iron)
 for(let i=0;i<7;i++)rect(597,-201+i*11,42,5,paper)
 for(let x of [392,521]){rect(x,-183,8,86,ink);rect(x,-179,47,7,ink)}
 path('M372 -133Q425 -172 485 -133L470 -109H390Z',red,ink,3)
 rect(396,-139,68,8,paper)
 rail(12,-118,346);rail(926,-164,154)
 let hull='M-7 -101H840L902 -150H1113L1035 -6L1065 33Q1063 59 1003 65H100L46 29H27Z'
 path(hull,iron,ink,5);path(hull,halftone)
 path('M20 -20H1045L1035 -6L1065 33Q1061 61 999 62H94L41 20Z',verm)
 path('M-7 -100H843L903 -150H1113L1105 -134H906L848 -85H-1Z',paper)
 line(36,2,1035,2,'#611e1a',4)
 for(let x=799;x<1034;x+=30)circ(x,-63,7,paper)
 label('ATLAS',986,-96,23,white,'bold','center',4)
 // Tank coils, bulkheads, service winches and shafts visible through the shell
 rect(106,-80,648,119,paper);rect(112,-75,636,110,'#122126')
 for(let x of [122,265,570,733])rect(x,-77,7,113,shade)
 for(let i=0;i<9;i++){
 let d=new Path2D;d.roundRect(286,-66+i*10,260,8,4);path(d,i%2?'#f4ac50':'#d86938')
 }
 rect(407,-72,20,102,iron);rect(412,-72,6,102,shade)
 for(let x of [192,654]){
 circ(x,-21,50,ink,paper,3)
 for(let r=43;r>10;r-=7)circ(x,-21,r,null,x===192?'#dc723f':shade,4)
 circ(x,-21,12,verm,paper,3)
 }
 circ(5,-91,47,iron,light,4);circ(5,-91,30,iron,shade,6);circ(5,-91,11,red)
 for(let x of [87,135,213]){rect(x,-115,20,17,ink);rect(x-3,-116,26,5,red)}
 rect(63,27,9,61,ink);path('M15 37L61 52V61H23Z',iron)
}))
function repair(t){
 let pull=E(20.65,22.59,t),splice=E(22.55,23.13,t),zoom=1+.017*(t-20)
 let rise=E(19.49,20.37,t),offset=-542*(1-rise)
 if(rise===1){water(t);lens(960,540,zoom);seabed(1054,t);snow(t)}
 lens(960,540,zoom)
 plane(0,()=>{
 c.save();c.translate(0,offset)
 rect(-200,-120,2350,506,paper)
 alpha(.17,()=>circ(1400,260,273,halftone))
 circ(1400,260,214,'#d96845')
 for(let i=0;i<4;i++){
 let x=826+i*68+15*(t-20),y=110+i%2*34
 at(x,y,1-i*.14,.13,()=>path('M-30 -6Q-12 -10 0 5Q9 -9 28 -8',null,blue,4))
 }
 c.save();c.beginPath();c.rect(-220,225,2480,245);c.clip()
 waves(345,t);c.restore()
 rect(-200,460,2350,293,gradient(0,460,0,744,'#294d57','#2c5260ad','#2b526000'))
 let dy=6*sin(t*3.1),dx=754-7*(t-20)
 at(dx,410+dy,.855,0,()=>{
  shadow(11,8,9,'#051a1d62');c.drawImage(vessel,-103,-416);clear()
  timingWheel(5,-91,42,5.8*pull)
  timingWheel(192,-21,45,-7*pull)
  timingWheel(654,-21,44,3.5*pull)
  // Deck rail, work lights, dynamical winch markings.
  for(let j=0;j<3;j++)circ(131+j*28,-153,4,j===1?'#cb472b':white,ink,1.5)
  for(let x=311;x<539;x+=32)rect(x+32*((2*pull)%1),-61,5,4,white)
 
 })
 let X=dx-36,Y=410+dy-79
 if(rise===1)for(let j=0;j<2;j++){
 let f=E(20.49+j*.24,22.37+j*.19,t),x=lerp(485+245*j,X+j*14,f),y=lerp(905+19*j,Y,f)
 let d=new Path2D;d.moveTo(j?2090:-140,971);d.bezierCurveTo(j?910:439,953,x+((j?94:-164)*f),y+331*f,x,y)
 rope(d,18,t>=23.37||j==0)
 if(j===1&&t>=23.38){
  let curve=new T.CubicBezierCurve(...[[x,y],[x+94,y+331],[910,953],[2090,971]].map(v=>new T.Vector2(...v)))
  let lit=curve.getPointAt(E(23.38,24.15,t))
  glow(lit.x,lit.y,75)
 }
 if(f<1)alpha(E(20.37,20.49,t),()=>{line(X+j*14,Y,x,y,'#172e32',5);line(X+j*14-2,Y,x-2,y,paper,1.4);circ(x,y,13,red,white,3)})
 }
 rope('M'+(X+14)+' '+Y+' q4 -49 49 -46 q125 4 188 108',13)
 for(let i=0;i<46;i++){
 let x=dx+(((i*191-t*61)%1120)+1120)%1120-90,y=379+sin(i*94+t*3)*11+i%4*4
 line(x,y,x+30+19*sin(i),y,'#e1e9d47a',1.7)
 }
 c.restore()
 })
 if(rise===1){plane(-53,()=>shoal(600,722,.7,t));foreground(1022,t)}
 alpha(E(20.13,20.38,t)*(1-E(23.68,24.18,t)),()=>at(100-(t-20)*6,138+offset,1,0,()=>{
 stamp('AT SEA',7,-7);label('Cable repair',0,117,103,ink,'ser','left',-3)
 }))
 let m=pop(22.08,22.49,t)
 alpha(E(20.45,20.79,t)*(1-E(21.80,22.05,t)),()=>at(1144-14*(t-20),657,1,0,()=>{
 label('Lift the ends',0,0,94,white,'ser','left',-2)
 path('M-33 -33H-182l-111 76M-281 9l-12 34l37 2',null,'#ffc879',4)
 }))
 alpha(m,()=>at(1379,761,.78+.22*m,0,()=>{
 shadow(23,6,10);circ(0,0,257,paper,white,7);clear();circ(0,0,242,null,blue,2)
 c.beginPath();c.arc(0,0,241,0,tau);c.clip()
 label('Splice',0,-83,76,ink,'ser','center')
 for(let d of [-1,1]){
 let x=d*47*(1-splice)
 line(d*277,10,x+d*66,10,ink,84);line(d*277,4,x+d*66,4,blue,32)
 line(x+d*68,10,x+d*31,10,'#a54020',58)
 for(let i=-2;i<3;i++)line(x+d*46,10+i*9,x,10+i*9,i%2?ink:red,5)
 }
 alpha(E(22.95,23.12,t),()=>{rect(-35,-28,70,76,red);rect(-26,-28,52,76,ink);line(-240,10,240,10,gold,6);glow(-243+E(23.12,23.83,t)*480,10,65)})
 label('GLASS FIBRES',0,136,28,blue,'mono','center',3)
 }))
}
function incident(t){if(t<20.37)strike(t);if(t>19.49)repair(t)}
let globe
function earth(){
 const s=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.01,8)
 cam.position.z=3
 const gl=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
 gl.setSize(1500,1500)
 const map=new T.CanvasTexture(flat);map.colorSpace=T.SRGBColorSpace
 const mesh=new T.Mesh(new T.SphereGeometry(1,192,128),new T.MeshBasicMaterial({map}));s.add(mesh)
 const rad=PI/180
 let spherepaths=tracks.map(track=>track.map(({x,y})=>new T.Vector3(sin(x*rad)*cos(y*rad),sin(y*rad),cos(x*rad)*cos(y*rad))))
 return (r,t)=>{
 let center=-73+9.4*(t-24)+16*E(24,28,t)
 mesh.rotation.order='YXZ'
 // local texture meridian is on +X. Rotate that normal toward the viewer first.
 let rot=new T.Euler(15*rad,-center*rad,-.15,'ZXY')
 mesh.quaternion.setFromEuler(rot).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-PI*.5))
 gl.render(s,cam)
 shadow(48,20,26,'#11292866');circ(0,0,r+10,white);clear()
 c.drawImage(gl.domElement,-r,-r,r*2,r*2)
 for(let [j,track] of spherepaths.entries()){
 let pts=track.map(v=>{
 let p=v.clone().applyEuler(rot)
 return p.z>.015?{x:p.x*r,y:-p.y*r}:null
 })
 tracer(pts,1,((t-23)*(.39+(j%6)*.064)+j*.164)%1,Math.max(2.9,r*.0078))
 }
 let light=c.createRadialGradient(-r*.3,-r*.4,r*.12,0,0,r)
 light.addColorStop(0,'#ffffe414');light.addColorStop(.73,'#021e2f00');light.addColorStop(1,'#0b222c65')
 circ(0,0,r,light,ink,2)
 }
}
function closing(t){
 globe??=earth()
 let out=1-pow(1-clamp((t-24.52)/3.12),3),settle=E(25.98,27.53,t)
 let match=E(23.97,24.61,t)
 let r=lerp(237,347+372*(1-out)+20*(1-settle)-4*(t-28),match)
 let Y=lerp(761,532-117*settle,match),X=lerp(1379,960,match)
 c.save()
 if(match<1){c.beginPath();c.arc(X,Y,r+17+540*match*match,0,tau);c.clip()}
 rect(0,0,W,H,paper)
 at(X,Y,1,0,()=>{
 for(let a of [r+33,r+44,r+115,r+250,r+364,r+512,r+699])circ(0,0,a,null,'#42545244',1.5)
 for(let i=0;i<120;i++)at(0,0,1,i*tau/120+.03*t,()=>{
 line(0,r+33,0,r+(i%5?45:70),'#35494880',1.8)
 if(i%10===0)line(0,r+70,0,r+1200,'#35494833',1.6)
 })
 for(let i of [-1,1]){
 c.save();c.scale(i,1)
 for(let j=0;j<3;j++){
 let curve=new T.CubicBezierCurve(new T.Vector2(130,-170+j*135),new T.Vector2(448,-492+j*271),new T.Vector2(834,457-j*384),new T.Vector2(1170,-201+j*246))
 let d=new Path2D;for(let v of curve.getPoints(90))d.lineTo(v.x,v.y)
 c.setLineDash([9,11]);path(d,null,'#a63d268c',2.2);c.setLineDash([])
 let pt=curve.getPoint(((t-22.4)*.28+.28*j+.3*i)%1)
 circ(pt.x,pt.y,10,red,paper,2);circ(pt.x,pt.y,18,null,red,1.6)
 }
 c.restore()
 }
 globe(r,t)
 })
 c.restore()
 let a=pop(26.69,27.7,t)
 alpha(a,()=>at(960,973+72*(1-a),.98+.02*settle,0,()=>{
 shadow(20,1,0,paper)
 label('The cloud',-156,0,146,ink,'ser','right',-5)
 label('runs undersea.',-127,0,146,'#bc351d','it','left',-5)
 clear()
 }))
}

window.go=i=>{
 let t=i/30
 c.save();rect(0,0,W,H,paper);c.lineCap='round';c.lineJoin='round'
 if(t<5.09)hook(t)
 if(t>=4.58&&t<10)edge(E(4.58,5.09,t),()=>{
  let d=clamp((t-9.58)/.46)**3
  at(-1360*d,-708*d,1+1.76*d,-.052*d,()=>atlas(t))
 })
 if(t>=10&&t<17)anatomy(t)
 if(t>=17&&t<24.61)incident(t)
 if(t>=24)closing(t)
 c.restore()
 print(t);return screen.toDataURL('image/jpeg',.967).split(',')[1]
}
