import {ink,red,paper,at,hash,sin,cos,line,mark,label,sm,out,pop,min,max,c} from './ink.mjs'
import {cue} from './timing.mjs'

// The baseline of a phrase stays fixed as each word is struck in. Only the
// first word of the opening hook is already on the paper at frame zero.
export function phrase(t,n,text,x,y,w,h,style='plain',angle=-.04){
 const words=text.split(' ')
 const on=i=>n+i===0?-1:cue(n+i)-.074
 if(t<on(0))return
 c.font='160px Marker'
 const widths=words.map(s=>c.measureText(s).width)
 const gap=h*.265,unit=(w-(words.length-1)*gap)/widths.reduce((s,n)=>s+n,0)
 const ul=style==='under',bg=style==='swipe'
 const col=bg?paper:style==='red'||ul?red:ink
 at(x,y,1,angle+.008*sin(4*t+n),()=>{
   let l=-w*.5
   for(let i=0;i<words.length;i++){
     const k=on(i),width=widths[i]*unit
     if(t>=k){
       let b=pop(t,k,.195,1.26),a=.58+.42*b
       if(bg){
         const right=l+width+(i===words.length-1?21:gap*.77)
         const left=l-(i===0?23:gap*.64)
         mark((left+right)/2,0,right-left,h+36,.32+.68*out(t,k,k+.083),red,.005)
       }
       at(l+width/2,18*(1-b),a,.035*(1-b),()=>{
         label(words[i],0,0,width,h,col,.011*(hash(n+i)-.5))
       })
       if(ul){
         let start=l-3,stop=l+width+(i===words.length-1?3:gap),v=out(t,k+.056,k+.242)
         line([start,h/2+25,stop,h/2+18],11,red,null,v)
         line([start+width*.16,h/2+37,stop-9,h/2+23],4,red,null,v)
       }
     }
     l+=width+gap
   }
 })
}
export function factor(x,y,s,rot){
 at(x,y,s,rot,()=>{
  label('10',-69,0,259,194,red)
  line([94,-49,190,56],34,red);line([94,57,194,-51],34,red)
 })
}
export function caption(t){
 const until=n=>t<cue(n)-.074
 const head=(n,str,w,h,style='plain',y=382)=>phrase(t,n,str,537,y,w,h,style)
 const foot=(n,str,w,h,style='under',y=566)=>head(n,str,w,h,style,y)
 if(until(2)){
   head(0,'STARTING',700,154,'swipe',403)
   foot(1,'FEELS',428,125,'plain',615)
 }else if(until(5)){
   let f=out(t,cue(2)-.074,cue(2)+.185)
   factor(699-164*f,1251-834*f,.73+.57*pop(t,cue(2)-.074,.336,1.1),-.2+.14*f)
   if(f>.91){
    for(let d of [-1,1])for(let j=-1;j<=1;j++)
      line([537+d*302,408+38*j,537+d*(j?344:374),408+62*j],10,ink,null,out(t,cue(2)+.084,cue(3)))
   }
   foot(4,'HARDER.',633,148,'plain',658)
 }else if(until(6)){
   head(5,'WHY?',587,252,'under',472)
 }else if(until(11)){
   head(6,'YOU PICTURE',646,100,'plain',338)
   foot(8,'THE WHOLE',575,110,'plain',481)
   foot(10,'MOUNTAIN.',678,127,'swipe',647)
 }else if(until(14)){
   head(11,"ONCE YOU'RE",640,110)
   foot(13,'MOVING...',675,149,'under')
 }else if(until(20)){
   head(14,'YOU ONLY NEED',673,101,'plain',378)
   foot(17,'THE NEXT STEP.',688,119,'swipe')
 }else if(until(24)){
   head(20,'TRY THE',401,90,'plain',337)
   foot(22,'2-MINUTE',698,148,'red',494)
   foot(23,'RULE',375,112,'swipe',668)
 }else if(until(28)){
   head(24,'SHRINK',590,157,'red')
   foot(25,'THE TASK',572,128,'plain')
   line([220,682,516,656,849,662],12,red,null,out(t,cue(26),cue(26)+.23))
 }else if(until(32)){
   head(28,'SOMETHING',667,114,'plain',345)
   foot(29,'YOU CAN FINISH',701,117,'under',507)
 }else if(until(35)){
   head(32,'IN',158,96,'plain',347)
   foot(33,'2 MINUTES',685,153,'swipe',535)
 }else if(until(39)){
   head(35,'WRITE AN',527,110)
   foot(37,'ENTIRE ESSAY?',712,121)
 }else if(until(40)){
   head(39,'NOPE.',630,227,'under',476)
 }else if(until(42)){
   head(40,'TYPE ONE',651,152,'plain',478)
 }else if(until(44)){
   head(42,'MESSY',491,129,'red')
   foot(43,'SENTENCE.',674,148,'plain')
 }else if(until(48)){
   head(44,'YOU CAN',505,115)
   foot(46,'STOP.',473,153,'under')
 }else if(until(53)){
   head(49,"NOW YOU'RE",636,108,'plain',338)
   foot(51,'ROLLING...',634,133,'swipe',530)
 }else if(until(55)){
   head(53,'SENTENCE',644,128,'plain',351)
   foot(54,'TWO',403,169,'red',542)
 }else if(until(57)){
   head(55,'COMES',421,108,'plain',328)
   foot(56,'EASIER.',572,157,'swipe',526)
 }else if(until(60)){
   head(57,'SHRINK',545,131,'red',349)
   foot(58,'THE START.',672,132,'plain',522)
 }else{
   head(60,'KEEP',423,125,'plain',336)
   foot(61,'THE GOAL.',658,145,'swipe',530)
 }
}
