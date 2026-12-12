import {c,ink,red,paper,pencil,shade,at,fade,oval,line,path,arc,mark,label,shadow,glint,check,burst,TAU,PI,lin,sat,sm,pop,out,sin,cos,mix,max,min,abs,hash} from './ink.mjs'
export function baseline(y){
 line([76,y+4,331,y,745,y-2,983,y+1],7)
 line([20,y+3,56,y+2],5);line([186,y+15,406,y+10],3)
 line([778,y+11,882,y+12],3)
}
export function slip(x,y,s,a,done=false,u=1){
 at(x,y,s,a,()=>{
 line([-65,-84,24,-84,65,-44,65,84,-65,84,-65,-84],7,ink,paper)
 line([24,-83,23,-44,62,-44],6,ink,shade)
 for(let j=0;j<3;j++){
 let h=j*39-30
 line([-47,h,-30,h,-30,h+18,-47,h+18,-47,h],4,ink)
 line([-13,h+8,40-j*5,h+7],5)
 if(done)check(-36,h+7,.26,u)
 }
 })
}
export function flag(t,x,y,s){
 at(x,y,s,0,()=>{
 line([0,10,0,-162],10)
 let f=sin(t*9)*8
 path([3,-156,50,-185,85,-126+f,147,-150+f,97,-113,47,-87,3,-77],6,red,red)
 path([19,-143,32,-147,44,-145,62,-139],4,paper)
 oval(0,-165,8,8)
 })
}
export function pile(t,x,y,s,progress=1,fly=0){
 at(x,y,s,0,()=>{
 // angular crags with scree, a snow cap, and leaning stacks of work
 let rise=pop(progress,0,.8,.85)
 at(0,0,rise,0,()=>{
 line([-278,0,-213,-186,-177,-237,-166,-303,-129,-323,-68,-486,-14,-600,18,-614,70,-522,102,-484,131,-372,167,-352,200,-210,239,-162,272,-10],11,ink,paper)
 line([9,-602,66,-505,90,-478,124,-365,159,-342,199,-195,250,-101,267,-15,6,-8,70,-181,2,-250,57,-324,-2,-403,34,-425,-5,-514],0,shade,shade)
 line([-91,-426,-57,-450,-42,-427,-5,-464,32,-431,36,-475,97,-448],8)
 line([-205,-188,-118,-320,-113,-259,-80,-291],6)
 for(let i=0;i<11;i++)line([26+i*8,-398+i*14,73+i*8,-426+i*14],4,'#353637')
 for(let i=0;i<5;i++)line([-105+i*5,-405+i*9,-128+i*6,-364+i*10],3)
 line([-26,-392,-43,-329,-22,-349],5)
 flag(t,10,-614,1)
 })
 for(let j=0;j<3;j++){
 let [X,Y,R,n,w]=[[-157,-5,.09,7,195],[136,0,-.115,9,185],[-14,-5,-.04,5,210]][j]
 at(X,Y,pop(progress,j*.1,.45,.9),R,()=>{
 for(let z=0;z<n;z++){
 let h=-z*31,dx=hash(z+22*j)*26-13,L=dx-w/2,U=dx+w/2
 line([L,h,U,h,U+7,h-33,L+3,h-35,L,h],7,ink,z%3?paper:shade)
 line([U-42,h-13,U+1,h-12],3)
 if(z%2)line([L+7,h-19,L+73,h-21],3.5)
 }
 })
 }
 slip(-90,-292,pop(progress,.23,.52)*.86,-.29+.08*fly)
 slip(106,-371,pop(progress,.33,.52)*.87,.23-.1*fly)
 slip(5,-152,pop(progress,.4,.5)*1.19,.13)
 })
}
export function stone(x,y,s,txt,u=1){
 at(x,y,s,0,()=>{
 line([-147,0,-117,-103,-71,-127,131,-127,155,-103,151,-4,114,12,-123,11,-147,0],9,ink,shade)
 line([-146,1,-128,-90,108,-91,117,12,-121,12],8,ink,paper)
 line([-130,-90,-75,-126,133,-125,111,-92,-130,-90],7,ink,paper)
 for(let i=0;i<6;i++)line([121,-74+13*i,146,-93+i*13],4)
 if(txt)at(-4,-36,pop(u,0,.85),0,()=>label(txt,0,0,174,75,red,-.02))
 })
}
export function bulb(t,x,y,s){
 at(x,y,s,sin(t*7)*.06,()=>{
 for(let i=-4;i<=4;i++){
 let a=i*.55-PI/2,d=138+13*sin(t*18+i)
 line([113*cos(a),-16+113*sin(a),d*cos(a),-16+d*sin(a)],11,red)
 }
 path([-37,64,-36,29,-88,23,-88,-38,-88,-144,87,-144,88,-38,89,21,41,28,38,64],10,ink,red)
 path([-58,-52,-56,-73,-40,-86,-18,-88],10,paper)
 line([-36,63,38,63,30,104,14,120,-12,120,-30,105,-36,63],7,ink,paper)
 line([-35,87,34,76],8);line([-26,107,29,98],8)
 line([-15,55,-26,-14,-3,3,17,-17,9,54],8,paper)
 })
}
export function snow(t,r,theta,paperScale=1){
 at(0,0,r/200,theta,()=>{
 oval(0,0,199,199,paper,12,ink)
 arc(0,1,175,.35,2.9,25,shade)
 arc(0,0,180,.42,1.48,5);arc(0,0,182,3.5,4.4,5)
 for(let i=0;i<19;i++){
 let a=i*1.72,d=101+hash(i)*68
 at(d*cos(a),d*sin(a),.5+hash(i+11)*.5,a,()=>{
  line([-4,-11,-7,-2,-2,6],4)
  oval(6,9,3,3)
 })
 }
 // a scrap of the first sentence caught in the snow
 at(0,0,.89*paperScale,.22,()=>{
 line([-88,-63,57,-63,88,-31,88,63,-88,63,-88,-63],8,ink,paper)
 line([54,-60,54,-30,86,-30],6,ink,shade)
 check(-6,2,1.1)
 })
 })
}
export function motion(t,n=12){
 for(let i=0;i<n;i++){
 let v=(t*(.7+hash(i))+.37*i)%1,x=1090-1400*v,y=812+hash(i+13)*615
 line([x,y,x+60+hash(i+31)*130,y-2],3+hash(3*i)*4,i%4?'#48484199':red)
 }
}
export function confetti(t,u){
 for(let j=0;j<36;j++){
 let a=j*2.39996,r=290+hash(j)*320,x=537+cos(a)*r*u,y=1160+sin(a)*r*.82*u+110*u*u
 if(y<716||y>1590)continue
 if(y<1003&&abs(x-530)<156)continue
 at(x,y,.5+hash(j+1)*.7,j+t*(j%5-2)*4,()=>{
 if(j%5===0)glint(0,0,.85)
 else if(j%4)line([0,0,3,17],j%2?10:6,j%3?red:ink)
 else oval(0,0,7,7,null,4)
 })
 }
}
