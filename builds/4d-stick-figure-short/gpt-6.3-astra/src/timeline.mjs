import {c,protect,offsetLayers,layer,begin,finish,at,fade,hash,ink,paper,pencil,red,shade,lin,pop,sm,out,sin,cos,PI,abs,min,max,mix,line,path,oval,arc,label,glint,mark,check,shadow,burst} from './ink.mjs'
import {hero,sweat} from './hero.mjs'
import {baseline,bulb,pile,slip,stone,flag,snow,motion,confetti} from './props.mjs'
import {clock,words,cue,cuts} from './timing.mjs'
import {caption,factor} from './titles.mjs'
const after=(t,i,d=.22,lead=.08)=>sm(t,cue(i)-lead,cue(i)-lead+d)
function opener(t){
 const f=3*sin(21*t),effort=sin(t*7.4),recoil=after(t,4,.41),surprise=after(t,5,.21,.135)
 const X=691+f+10*effort+29*recoil,Y=1261+18*recoil,rot=-.1+(X-691)/188
 layer(-300,()=>{baseline(1470);shadow(X,1472,207);shadow(325,1470,170)})
 layer(0,()=>{
 protect('boulder',()=>at(X,Y,.956-.074*recoil,rot,()=>{
   oval(0,0,217,217,paper,14,ink)
   arc(1,1,192,.2,2.62,28,shade)
   arc(-1,0,228,3.54,5.11,3)
   arc(-2,-1,227,.08,1.17,4)
   for(let i=0;i<20;i++){
    let a=.19+i*.113
    line([206*cos(a),206*sin(a),181*cos(a)+13,181*sin(a)-3],3.6)
   }
   if(t<cue(2)-.074)factor(4,-6,.73,-.065)
   else slip(4,-4,1.59*pop(t,cue(2)-.018,.25,1.11),-.09)
 }))
 if(surprise<1){
   for(let j=0;j<4;j++){
    const u=(t*2.4+j*.25)%1
    fade(sin(PI*u),()=>line([163-78*u,1231+j*45,210-60*u,1229+j*45],j%2?4:7))
   }
   for(let i=0;i<3;i++)line([809+34*i,1020+i*8,834+i*47,960+i*16],9,red)
   if(t<cue(2)-.075)at(675,862,1+.05*sin(7*t),.08,()=>label('?',0,0,103,155,red))
   if(recoil>0)fade(1-surprise,()=>burst(X,Y,230,14,red,recoil,49,rot))
 }
 })
 layer(115,()=>{
 const s=1.06+.045*surprise
 hero(t,284+effort*7+f+29*surprise,1470,s,'push',surprise>.4?'panic':'push',effort,0,['slump',.24,surprise])
 sweat(t,251,1069,1.05)
 fade(1-surprise,()=>{for(let j=0;j<3;j++)line([102+j*21,1408-j*11,129+j*17,1416-j*7],6)})
 if(surprise>.2)glint(458,889,surprise,red,.29)
 })
}
function mountain(t){
 let rise=lin(t,cue(6)-.13,cue(10)+.23),walk=after(t,13,.58,.16)
 let step=after(t,18,.47,.17),show=pop(t,cue(13)-.07,.34)
 layer(-230,()=>{baseline(1512);shadow(620,1516,306)})
 layer(-25,()=>{
  // Ghost the summit while the tip of the arrow draws down to the step.
  protect('mountain',()=>fade(1-.66*walk,()=>pile(t,664,1504,.897,rise)))
  if(show>0)protect('stone',()=>stone(524,1503,.817*show,false))
 })
 layer(75,()=>{
  shadow(294+walk*31,1512,136)
  hero(t,290+walk*18+21*step,1510,1.005,'slump',walk>.51?'focus':t<cue(10)?'panic':'sad',after(t,9,.47),0,['stride',step,walk])
  if(walk<.62)sweat(t,238,1126,.94)
  if(t<cue(11)){
   let a=pop(t,cue(7),.34)
   at(293,906,a,-.17,()=>{
    for(let j=0;j<6;j++)oval(0,0,57+hash(j)*19,18+hash(j+10)*15,null,6,ink,j*.52+t*.3)
   })
  }else{
   let q=out(t,cue(13),cue(15))
   let pts=[]
   for(let j=0;j<=24;j++){let u=j/24;pts.push(500+105*sin(u*PI)+46*u,1047+278*u)}
   line(pts,29,paper,null,q);line(pts,15,red,null,q)
   line([531,1267,545,1326,606,1302],15,red,null,after(t,15,.155,.107))
   if(step>0)protect('check',()=>check(497,1470,.59,step))
  }
 })
}
function idea(t){
 const s=pop(t,cue(22)-.14,.41,1.39)
 layer(-90,()=>{shadow(469,1530,227);baseline(1535)})
 layer(70,()=>{
  hero(t,452,1533,1.294,'idea',t<cue(22)-.04?'panic':'awe')
  protect('light',()=>bulb(t,734,966+sin(t*9)*4,.983*s))
  glint(206,1062,.89*s,red,t*.43)
  glint(801,1194,.72*s,ink,-.15)
  glint(281,884,.56*s)
 })
}
function chop(t){
 let hit=cue(26),k=sm(t,hit-.28,hit+.035),fly=sm(t,hit+.045,hit+.69)
 let take=cue(29)-.19,land=cue(33)+.05,leap=lin(t,take,land),h=4*leap*(1-leap)
 let grow=sm(t,hit+.23,land),sx=669-105*grow,sy=1498,scale=.88+.45*grow
 layer(-230,()=>{baseline(1514);shadow(sx,1513,236)})
 layer(-45,()=>{
  fade(1-fly,()=>protect('cut',()=>at(659+78*fly,1423-333*fly,1-.58*fly,.24*fly,()=>{
    pile(t,0,0,.84,1,fly)
  })))
  protect('step',()=>stone(sx,sy,scale,'2:00',after(t,28,.29,.19)))
  for(let j=0;j<7;j++){
   let r=hash(j),z=lin(t,hit+.052,hit+.94+r*.36)
   if(z>0&&z<1)slip(652+z*(r-.52)*1310,1393-4*z*(1-z)*(415+hash(j+10)*355),.64*(1-z),j+z*9)
  }
 })
 layer(115,()=>{
  let x=mix(334,537,sm(t,take,land)),y=1508-172*sm(t,take,land)-146*h
  let crouch=sin(PI*sm(t,take-.21,take+.035))
  let settle=sin(PI*sm(t,land,land+.23))
  let s=.938+.121*sm(t,take,land)-.083*crouch-.085*settle
  const prep=sm(t,take-.11,take+.18),planted=sm(t,land-.204,land+.028)
  if(t<take+.21)hero(t,x,y,s,'cut',prep>.53?'grin':'focus',k,0,['hop',0,prep])
  else hero(t,x,y,s,'hop',planted>.4?'glee':'grin',0,0,['win',0,planted])
  fade(sm(t,hit-.17,hit-.03)*(1-sm(t,hit+.24,hit+.56)),()=>{
   line([510,1404,598,1384,926,1307],29,red,null,out(t,hit-.04,hit+.155))
   line([529,1418,864,1344],6,paper,null,out(t,hit+.015,hit+.145))
   if(t>hit+.022)for(let j=0;j<5;j++)line([850+11*j,1322,895+j*21,1208+52*j],8,red,null,out(t,hit+.022,hit+.175))
  })
  if(t>land-.06){
   let u=out(t,land-.06,land+.2)
   glint(229,1016,1.32*u,red,.28);glint(822,1074,1.1*u,red,-.22)
   glint(303,1226,.65*u,ink,.2);glint(735,772,.68*u,ink,-.24)
  }
 })
}
function typed(text,x,y,width,height,fraction){
 const n=Math.floor(fraction*text.length)
 if(n){
  c.save();c.font='160px Marker'
  const ratio=c.measureText(text.slice(0,n)).width/c.measureText(text).width
  label(text.slice(0,n),x+width*(ratio-1)/2,y,width*ratio,height,ink)
  c.restore()
 }
}
function page(t,x,y,s,r){
 protect('first sentence',()=>at(x,y,s,r,()=>{
  line([-183,-121,130,-121,182,-70,182,121,-182,121,-183,-121],8,ink,paper)
  line([131,-119,131,-71,181,-71],7,ink,shade)
  const f=lin(t,cue(40)-.024,cue(42)+.038),g=lin(t,cue(42)+.025,cue(43)+.414)
  typed('I HATE',-17,-49,218,56,f);typed('ESSAYS.',0,35,290,66,g)
  if(g===1){
   line([-137,87,105,83],8,red,null,out(t,cue(43)+.407,cue(43)+.55))
   check(140,87,.47,sm(t,cue(43)+.47,cue(43)+.69))
  }else if(f===1)line([-148+g*286,1,-148+g*286,62],6,red)
 }))
}
function desk(t){
 let sitBack=after(t,46,.324,.29),no=after(t,39,.31,.065),typing=after(t,40,.27,.23)
 layer(-220,()=>{
  baseline(1507)
  shadow(546,1511,330)
  line([208,1497,252,1315,220,1145],16)
  line([427,1500,376,1310],16)
  line([206,1302,429,1301,425,1329,206,1329],8,ink,shade)
  line([203,1310,178,1119,210,1115,229,1308],8,ink,paper)
 })
 layer(-25,()=>{
  if(no<1){
   for(let j=0;j<5;j++){
    let q=pop(t,cue(35)-.065+j*.148,.31,1.14)
    protect('essay stack',()=>slip(603+46*j+no*53,902+15*abs(j-2)-no*105-53*sin(j*.9),q*(1.32-.2*abs(j-2))*(1-no),-.54+j*.27+no*3))
   }
  }
  if(typing>0)page(t,729,922,.967*pop(t,cue(40)-.205,.236,.95),-.042)
 })
 layer(15,()=>{
  let mood=t<cue(39)-.11?'panic':typing<.63?'sad':sitBack>.4?'glee':t<cue(43)+.39?'focus':'grin'
  const x=329+83*sitBack
  if(typing<1)hero(t,x,1502,1.223,'worry',mood,0,0,['sit',1,typing])
  else hero(t,x,1502,1.223,'sit',mood,1,0,['sit',0,sitBack])
  if(!typing)sweat(t,219,1010,.86)
  if(sitBack>.3){glint(183,939,sitBack);glint(490,777,.7*sitBack)}
 })
 layer(110,()=>{
  line([557,1251,541,1504,566,1504,584,1253],7,ink,shade)
  line([855,1248,886,1505,858,1505,821,1244],7,ink,shade)
  line([466,1231,921,1226,921,1258,464,1263,466,1231],8,ink,paper)
  protect('laptop',()=>{
   line([504,1203,679,1201,724,1078,881,1075,833,1225,504,1227,504,1203],9,ink,paper)
   line([661,1222,706,1078,878,1076,831,1220,661,1222],9,ink,shade)
   line([721,1092,848,1091],4,paper)
   oval(771,1150,34,32,paper)
   if(t<cue(43)+.5)oval(771,1150,11,11)
   else check(771,1152,.5,lin(t,cue(43)+.5,cue(43)+.685))
   for(let j=0;j<4;j++)line([533+j*31,1199,553+j*31,1199],8)
  })
  if(t>cue(40)&&t<cue(43)+.48)for(let j=0;j<3;j++){
   let a=4+j*.65,r=60+14*sin(34.9*t+j)
   line([582+34*cos(a),1185+34*sin(a),582+r*cos(a),1185+r*sin(a)],7,red)
  }
  if(t>cue(39)-.125&&typing<.2){
   line([594,817,835,1026],36,red,null,out(t,cue(39)-.125,cue(39)+.067))
   line([850,795,572,1032],35,red,null,out(t,cue(39)-.022,cue(39)+.172))
  }
 })
}
function fir(x,y,s){
 at(x,y,s,0,()=>{
 line([0,0,0,-42],8,pencil)
 line([-58,-42,-21,-94,-41,-91,-13,-134,-29,-129,0,-190,31,-132,16,-134,46,-90,24,-90,57,-44,-58,-42],6,pencil,paper)
 })
}
const run=cue(48)-.06,end=cue(57)-.06
const snowMotion=t=>{
 const age=max(t-run,0),u=lin(t,run,end)
 let g=sm(t,run,end-.61)
 // Distances are along the sloping surface. The camera tracks most of
 // the horizontal travel. Integrate angular speed as the sphere grows.
 let r=117+95*g,dist=380*age+198*age*age,x=417+174*sm(t,run,end)+19*sin(4*age)
 return {r,x,g,age,dist}
}
function rolling(t){
 const {r,x,g,age,dist}=snowMotion(t)
 const slope=.244,unit=Math.hypot(1,slope)
 let y=1471+(x-533)*slope-unit*r-3
 let theta=0
 for(let i=0;i<96;i++){
  const z=age*(i+.5)/96
  theta+=(380+396*z)*age/(96*snowMotion(run+z).r)
 }
 const travel=dist/unit-(x-417)
 layer(-500,()=>{
 fade(.53,()=>{
 for(let j=0;j<7;j++){
 let p=(j*267+2450-travel*.36)%1869-292
 fir(p,1299+(p-533)*.24,.52+hash(j)*.93)
 }
 })
 for(let i=0;i<4;i++){
 let p=(i*445+3680-travel*.68)%1780-300
 path([p,1131,p+36,1118,p+35,1048,p+110,1087,p+158,1031,p+208,1087,p+211,1125],5,'#aaa99d')
 }
 })
 layer(-160,()=>{
 line([-1800,902,348,1426,857,1550,2700,2000,2840,3500,-1842,3500],11,ink,'#fffef9')
 for(let j=0;j<26;j++){
 let p=(j*71+3680-travel)%1846-288,h=1486+(p-533)*.244+hash(j)*50
 line([p,h,p+31+hash(j+4)*50,h+14],4,'#797977')
 }
 for(let j=0;j<20;j++){
 let q=(age*1.76+j*.13)%1
 oval(x-r*.5-460*q,y+r-271*q*hash(j),3+14*(1-q),3+14*(1-q),paper,3)
 }
 })
 layer(50,()=>{
 for(let j=0;j<7;j++){
 let a=(j*.19+age*1.9)%1,X=x-r-93-a*420,Y=y-105+hash(j)*273
 line([X,Y,X+44+90*hash(j+12),Y+17],j%2?4:7,j%3?ink:red)
 }
 protect('snowball',()=>{
  let on=cue(54)-.21
  at(x,y,1,theta,()=>snow(t,r,0,1-sm(t,on-.15,on+.04)))
  if(t>=on)at(x,y,pop(t,on,.29,1.12),-.113,()=>{
    line([-151,-91,116,-91,151,-57,151,93,-151,93,-151,-91],8,ink,paper)
    line([116,-91,116,-56,149,-56],6,ink,shade)
    typed("HERE'S",-7,-39,219,53,lin(t,on+.08,on+.424))
    typed('WHY.',-18,34,162,58,lin(t,on+.407,on+.626))
    check(108,49,.58,lin(t,on+.64,on+.87))
  })
 })
 let sc=.83-.199*g
 hero(t,x-1,y-r,sc,'surf','grin',r/sc,0)
 glint(x+r+56,y-119,.89,red,age)
 glint(x+r+29,y-176,.54,ink,age*.45)
 })
}
function finishPose(t){
 const k=after(t,60,.49,.165),b=cue(60)
 layer(-140,()=>{shadow(541,1498,270);baseline(1502);protect('stone',()=>stone(544,1491,1.38,'2:00',1))})
 layer(-70,()=>{
 protect('flag',()=>{
  flag(t,744,1458-234*k,1.07*pop(t,b-.123,.36))
  if(k>0)line([744,1433,744,1460-262*k],10)
 })
 })
 layer(15,()=>{
 let h=sin(PI*sm(t,b-.23,b+.38)),s=1.102-.09*h
 hero(t,525,1321-76*h,s,'win',t<b-.04?'grin':'glee',0,.032*sin(t*5))
 glint(246,1003,1.3,red,t*.75)
 glint(797,828,1,red,-.18)
 glint(274,1245,.72,ink,.15)
 })
 layer(150,()=>{
 if(t>=b)confetti(t,.31+.69*out(t,b,b+1.23))
 })
}
const scenes=[opener,mountain,idea,chop,desk,rolling,finishPose]
export function render(frame,file){
 const t=clock(frame)
 begin(frame)
 let i=max(0,cuts.findLastIndex(x=>t>=x)),a=t-cuts[i],b=cuts[i+1]-t
 let dx=0,dy=0,roll=0,zoom=1
 let whip=0
 if(i&&a<.158)whip=1-out(t,cuts[i],cuts[i]+.158)
 if(b<.125)whip=-(1-sm(b,0,.125))
 let shift=whip*848,w=.068*whip,pulse=0
 for(let j of [2,4,5,10,13,18,22,26,33,38,39,41,43,46,51,54,56,57,62]){
  let d=t-cue(j)+.072
  if(d>0&&d<.4)pulse+=sin(d*PI/.4)*(1-d/.4)**2
 }
 zoom=1+.009*sin(t*3.45)+.055*pulse-.037*abs(whip)
 roll=.004*sin(t*3.7)
 if(i===0)zoom-=.035*(1-sm(t,0,.4))
 if(i===4)zoom-=.047*(1-sm(t,cuts[4],cue(38)))
 if(i===5)zoom-=.045*(1-sm(t,cuts[5],cue(53)))
 if(i===3){let q=1-sm(t,cue(26)+.08,cue(26)+.31);dx+=q*after(t,26,.12,.04)*sin(t*95)*10;dy+=q*after(t,26,.12,.04)*cos(t*86)*9}
 scenes[i](t)
 offsetLayers(shift,w)
 if(abs(whip)>.12)layer(241,()=>fade(abs(whip),()=>motion(t,14)))
 layer(300,()=>protect('captions',()=>caption(t)))
 return finish(file,{zoom,roll,dx,dy})
}
