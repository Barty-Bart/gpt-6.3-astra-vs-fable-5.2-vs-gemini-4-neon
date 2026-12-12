const common = `
varying vec2 v;
uniform float t;
#define sat(a) clamp(a,0.,1.)
#define PI 3.14159265
float hash(vec2 p){
 vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 x){
 vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
float fb(vec2 p){
 float a=0.,h=.52;
 for(int i=0;i<8;i++){a+=noise(p)*h;p=mat2(1.62,1.29,-1.29,1.62)*p+18.5;h*=.5;}return a;
}
float s(float a,float b){return smoothstep(a,b,t);}
float sq(float a){return a*a;}
vec3 sun(vec2 p){
 float d=length(p);float rays=pow(abs(cos(atan(p.y,p.x)*4.)),18.);
 return vec3(1.,.84,.68)*(.007/(d+.001)+.62*exp(-d*40.)+.35*rays*exp(-d*23.));
}
vec3 cloud(vec2 p){
 float g=fb(p*.91+vec2(.03*t,0.));
 vec2 u=p*3.+g;
 float n=fb(u);float l=fb(u+.055);
 return mix(vec3(.175,.18,.24),vec3(1.,.824,.66),sat(n*.94+(n-l)*2.8+g-.52))*(.7+.37*g);
}
`
export const space =
  common +
  `
// Front-to-back integration of backlit cloud banks through the descending lens.
float cumulus(vec3 p){
 vec2 uv=p.xy+vec2(.19,-.025)*p.z;
 float a=noise(uv*.83+1.57)*.62+noise(uv*2.12)*.24+noise(uv*5.3)*.14;
 return a-.426-.29*abs(p.z)+.089*noise(uv*16.+p.z);
}
vec3 canopy(vec2 coord,float tm){
 float h=exp(-1.63*(tm-22.66));
 vec2 plane=coord*vec2(5.4,7.4)*h/(.85+coord.y*.71);
 vec3 col=vec3(.054,.102,.186)+.08*coord.x;
 float cover=0.;
 vec3 cloudLight=vec3(0.);
 float offset=hash(floor(gl_FragCoord.xy))*.029;
 for(int j=0;j<32;j++){
  float z=.98-float(j)*.053-offset;
  vec3 pos=vec3(plane*(1.-z*.182)+vec2(1.59,.13*tm-.15*h)+z*vec2(.25,.42),z);
  float a=cumulus(pos);
  if(a>.0){
   float fluff=noise(pos.xy*45.+z*4.)*.044+noise(pos.xy*84.)*.022;
   float dif=clamp(.53+5.6*(a-cumulus(pos+vec3(.116,-.066,.105)))+.35*z,.0,1.);
   vec3 tint=mix(vec3(.118,.158,.23),vec3(1.,.831,.671),dif);
   float opacity=(1.-cover)*min(1.,(a+fluff-.026)*4.1);
   opacity=max(0.,opacity);
   cloudLight+=opacity*tint*(.8+fluff*3.2);
   cover+=opacity;
   if(cover>.994) break;
  }
 }
 return cloudLight+col*(1.-cover)+vec3(.14,.109,.093)*sat(coord.x+.35);
}
uniform float radius,cy;
uniform sampler2D land;
void main(){
 vec2 p=vec2((v.x-.5)*1.77778,1.-v.y);
 vec2 starP=(p-vec2(0,.4))*exp(-t*.16)+vec2(.0,min(3.,t)*.25);
 vec3 col=vec3(0.);
 for(int j=0;j<3;j++){
  vec2 q=starP*(255.+float(j)*153.);
  float k=hash(floor(q));col+=vec3(.76,.83,1.)*smoothstep(.987,1.,k)*exp(-dot(fract(q)-.5,fract(q)-.5)*45.)*1.68;
 }
 col*=s(.6,1.3)*(1.-s(2.,4.));
 col+=(fb(starP*11.)-.32)*vec3(.44,.365,.34)*exp(-abs(p.y+p.x*.4-.38+t*.55-1.)*5.)*s(.65,1.5)*(1.-s(1.56,3.1));
 if(t<1.5)for(int j=0;j<2;j++)col+=sun((p-vec2(float(j)*.22-.073,.49-.092*float(j)))*7.)*(j==0?vec3(.1,.37,1.):vec3(1.,.22,.01))*s(.28,.59)*(1.-s(.72,1.26));
 vec2 a=(p-vec2(0,cy))/radius;
 float d=length(a),z=sqrt(max(0.,1.-d*d));
 vec3 n=vec3(a.x,-a.y,z);
 float A=-.09+s(6.,13.)*.54;
 vec3 g=vec3(n.x,n.y*cos(A)+n.z*sin(A),-n.y*sin(A)+n.z*cos(A));
 vec2 uv=vec2(.5+atan(g.x,g.z)/(PI*2.)-.215+.003*(t-16.),.5+asin(g.y)/PI);
 uv+=(vec2(fb(uv*130.),fb(uv*190.+71.))-.51)*.016;
 vec3 map=texture2D(land,uv).rgb;
 float mesh=smoothstep(9.61,10.83,t+.78*(p.x-p.y))*(1.-smoothstep(21.98,22.49,t+.22*(p.x-p.y)));
 float m=fb(uv*47.-t*.003);
 vec3 night=vec3(.006,.019,.034)*(.52+map.r*.45)+smoothstep(.48,.84,m)*vec3(.053,.072,.096);
 night+=vec3(1.,.65,.37)*(pow(map.g,2.11)*3.76+textureLod(land,uv,4.).g*.41)*(.26+.77*noise(uv*2300.));
 float light=sat(dot(n,normalize(vec3(.47,.98,-.27))));
 night*=.53+.47*light;
 night+=vec3(.17,.146,.138)*textureLod(land,uv,5.).g;
 float front=t+.78*(p.x-p.y);
 night+=vec3(.53,.63,.79)*exp(-abs(front-10.16)*8.)*smoothstep(.35,.69,m);
 vec3 coast=vec3(.74,.82,.92)*(map.b*1.26+.014)*(light+.55);
 float edge=exp(-abs(d-1.)*radius*245.);
 vec3 rim=mix(vec3(.08,.28,.68),vec3(.88,.92,1.),s(7.,10.))*light;
 if(d<1.)col=mix(night,coast,mesh)+rim*pow(1.-z,8.)*(1.-mesh);
 col+=edge*(rim+.014)*(1.-.78*mesh);
 vec2 flare=vec2(.439+(t-5.5)*.105,.215-(t-5.5)*.084);
 col+=sun((p-flare)*.76)*s(5.12,5.48)*(1.-s(9.,10.))*smoothstep(.99,1.005,d);
 if(t>21.6){
  // The cut stops on the sunlit Earth before the descent.
  vec2 tex=vec2(a.x,atan(a.y,max(.001,z)))*22.;
  float banks=fb(tex+fb(tex*1.4)*.57);
  float detail=fb(8.*tex);
  vec3 day=mix(vec3(.042,.103,.21),vec3(.43,.39,.35),smoothstep(.37,.61,fb(tex*.18)));
  day=mix(day,vec3(.93,.825,.725)*(.48+detail),smoothstep(.45,.66,banks+.13*(detail-.5)));
  day*=.07+1.19*smoothstep(-.39,.82,dot(n,normalize(vec3(.77,.78,-.65))));
  day+=vec3(.27,.38,.6)*pow(1.-z,4.)*(.22+light);
  col=mix(col,day,smoothstep(21.84,22.44,t+.34*p.x-.07*p.y)*smoothstep(.996,1.,2.-d));
 }
 gl_FragColor=vec4(col,1.);
}`
export const finish =
  common +
  `
uniform sampler2D base,top;
vec3 at(vec2 p){vec4 a=texture2D(top,p);return mix(texture2D(base,p).rgb,a.rgb,a.a);}
void main(){
 vec3 col=at(v);vec2 p=v-.5;float blur=.0;
 if(t>22.35&&t<28.95)blur=(.016+.019*s(23.3,25.1))*(1.-s(27.12,27.83));
 if(t>90.6&&t<124.4)blur=.067*(s(93.,94.)-s(96.9,97.5)+s(102.,102.5)-s(112.,113.)+.4*(s(113.,114.)-s(123.,124.4)));
 if(t>124.9&&t<126.25)blur=.11*s(125.5,126.);
 if(blur>0.){for(int i=1;i<10;i++)col+=at(v-p*dot(p,p)*float(i)*blur*.45);col/=10.;}
 if(t>55.44&&t<60.43){
  vec2 q=vec2((v.x-.46)*1.78,v.y-.195);
  float burst=s(57.35,58.17)*(1.-s(58.23,60.42));
  float rise=s(55.44,57.24)*(1.-s(57.62,58.28));
  float m=fb((q+vec2(.18,-t*.48))*10.);
  float mist=fb(q*vec2(42.,55.)-vec2(t*.09,t*.95));
  float angle=q.x/(abs(q.y)+.41);
  float radius=.58*burst+.29*rise;
  float d=length(q*vec2(1.08-.45*burst,.85));
  float spray=1.-smoothstep(.54,1.23,(d+.34*(m-.57)+.11*(mist-.45)+.04*noise(vec2(angle*59.,t*2.)))/(radius+.003));
  float atten=sat(1.5*rise+1.55*burst)*smoothstep(-.146,.055,q.y);
  float density=sat(spray*atten*sat((m+mist-.41)*1.9));
  vec3 foam=mix(vec3(.27,.36,.45),vec3(1.,.83,.66),sat(q.y+.38*q.x+.97*mist-.34));
  col=mix(col,foam*(.46+1.04*mist),density*.9);
 }
 if(t>110.78&&t<123.6){
  float n=fb(vec2(v.x*5.,v.y*4.+t*.86)+noise(v*6.+t));
  float k=smoothstep(.1,.54,abs(v.x-.5));
  col=mix(col,vec3(.62,.64,.69),sat(n-.26)*(.24+.51*(1.-smoothstep(0.,.29,v.y)))*(.28+k));
 }
 float grain=hash(gl_FragCoord.xy+floor(t*24.))-.5;
 float strength=t<22.? .007:t>126.25?0.:.015;
 col+=grain*strength;
 gl_FragColor=vec4(col,1.);
}`
export const sky =
  common +
  `
void main(){
 vec2 p=vec2(v.x*1.778,1.-v.y);
 float h=.31+p.x*.025;
 vec3 col=mix(vec3(.29,.38,.51),vec3(1.,.81,.65),sat(p.y/h));
 float m=fb(vec2(p.x*3.,p.y*12.)+.06*t);
 col=mix(col,cloud(p*vec2(1.5,4.)+.014*t),smoothstep(.36,.56,m));
 col+=sun(p-vec2(1.33,.216))*2.;
 for(int i=0;i<4;i++){
    float y=h+.042*float(i)-.172*fb(vec2(p.x*7.+float(i)*104.,.1));
    if(p.y>y)col=mix(vec3(.66,.58,.57),vec3(.91,.784,.648),sat(p.x*.65))-.05*float(i);
 }
 col=mix(col,vec3(.91,.794,.69),smoothstep(.21,.48,p.y)*.51);
 col=mix(col,vec3(.029,.064,.112),s(26.9,27.57));
 gl_FragColor=vec4(col,1.);
}`
export const sea =
  common +
  `
float waves(vec2 q){
 vec2 p=q*vec2(.58,1.);p.y+=t*.46;
 float k=s(52.,54.83);
 float a=0.,w=.69;
 for(int i=0;i<6;i++){
  vec2 f=p+noise(p*1.63)*.85;
  float y=abs(sin(f.x+t*.56)*cos(f.y-t*.44));
  a+=w*(pow(max(.001,1.-y),.63)-.58);
  w*=.425;p=mat2(1.68,1.21,-1.21,1.68)*p;
 }
 return a*(.41+.5*k);
}
vec3 skybox(vec3 d){
 vec2 p=d.xz/(max(0.,d.y)+.08)*.73; p.x+=t*.09;
 float m=fb(p);
 vec3 col=mix(vec3(.98,.77,.54),vec3(.15,.29,.52),smoothstep(.0,.64,d.y));
 vec3 cloudcol=mix(vec3(.16,.21,.27),vec3(1.,.79,.6),sat(.8+2.6*(fb(p+.085)-m)-.47*m));
 col=mix(col,cloudcol,smoothstep(.485,.57,m)*smoothstep(.0,.12,d.y));
 float l=length(d-normalize(vec3(.49,.21,1.)));
 col+=vec3(1.,.78,.46)*(.063/(l+.005)+.36*exp(-3.8*l));
 return col;
}
void main(){
 vec2 p=vec2((v.x-.5)*1.778,v.y-.5);
 float u=s(51.6,54.4);
 float y=p.y+.061+sin(t*2.76)*.023+p.x*.047*sin(t*1.71)-.21*(1.-u);
 vec3 rd=normalize(vec3(p.x,y,1.));
 vec3 eye=vec3(.2*t,.94+.23*cos(t*1.8),1.61*t);
 vec3 color;
 if(y>.0)color=skybox(rd);
 else{
  float a=0.,b=min(170.,-2./rd.y);
  for(int i=0;i<12;i++){
   float m=(a+b)*.5;vec3 at=eye+m*rd;
   if(at.y<waves(at.xz))b=m;else a=m;
  }
  vec2 q=eye.xz+rd.xz*b;
  float e=.002+b*.0015;float h=waves(q);
  vec3 n=normalize(vec3(h-waves(q+vec2(e,0)),e,h-waves(q+vec2(0,e))));
  vec3 ref=reflect(rd,n);ref.y=abs(ref.y);
  float fres=pow(1.-sat(dot(-rd,n)),3.);
  color=vec3(.023,.112,.159)*(.63+h)+skybox(ref)*(.13+.77*fres);
  color+=vec3(.26,.36,.37)*smoothstep(.23,.46,h+.23*noise(q*67.));
  color=mix(color,vec3(.56,.51,.46),smoothstep(22.,160.,b)*.56);
 }
 gl_FragColor=vec4(color,1.);
}`
export const below =
  common +
  `
void main(){
 vec2 p=vec2(v.x*1.778,1.-v.y);
 float coral=s(68.,68.3);
 float blue=s(85.,86.);
 vec2 org=mix(vec2(.88,.06),vec2(.58+.14*cos(t*1.6),-.02),blue);
 vec2 q=p-org;
 float ray=atan(q.x,q.y+.34);
 float shafts=pow(noise(vec2(ray*26.+t*.42,.6*t)),3.)+.38*noise(vec2(ray*106.-t*.6,t*.53));
 float water=fb(vec2(p.x*5.,20.*p.y)+vec2(t*.3,t*.49));
 vec3 deep=mix(vec3(.012,.066,.178),vec3(.016,.225,.26),coral);
 deep=mix(deep,vec3(.02,.135,.253),blue);
 vec3 light=mix(vec3(.06,.34,.68),vec3(.01,.52,.59),coral);
 light=mix(light,vec3(.14,.81,.94),blue*s(86.8,89.));
 vec3 col=mix(deep,light,pow(1.-p.y,1.6))*(.69+water*.47);
 float top=1.-smoothstep(.115,.436,p.y+.48*(.5-water));
 if(coral<.5){
  col=mix(col,mix(vec3(.02,.53,.62),vec3(1.,.39,.091),smoothstep(.43,.61,water+.093-length(q)*.2)),top);
  col+=vec3(.87,.61,.32)*exp(-6.*length(q));
 }else col+=top*vec3(.3,.53,.55)*blue*s(87.8,89.2)*water;
 col+=shafts*mix(vec3(.99,.78,.46),vec3(.42,.85,.86),coral)*exp(-2.8*length(q))*(1.83-1.3*coral+blue);
 col+=blue*exp(-2.8*length(q))*vec3(.61,.98,1.)*s(87.,90.);
 gl_FragColor=vec4(col,1.);
}`
