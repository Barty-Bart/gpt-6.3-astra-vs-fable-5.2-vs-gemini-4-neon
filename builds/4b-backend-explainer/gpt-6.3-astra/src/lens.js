import * as T from 'three'
import {scene,camera,renderer} from './studio.js'
// Render both colour and a linearizable depth buffer for the macro lens.
// Nearby surfaces occlude a small hemisphere of the diffuse skylight.
const W=2560,H=1440
const target=new T.WebGLRenderTarget(W,H,{samples:4,depthTexture:new T.DepthTexture(W,H),colorSpace:T.SRGBColorSpace})
const post=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
const pass=new T.ShaderMaterial({
 uniforms:{source:{value:target.texture},depth:{value:target.depthTexture},focus:{value:16},axis:{value:new T.Vector2()}},
 vertexShader:`varying vec2 tx;
 void main(){tx=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 uniform sampler2D source,depth;
 uniform float focus;
 uniform vec2 axis;
 varying vec2 tx;
 const vec2 stepSize=vec2(1./2560.,1./1440.);
 float dist(vec2 uv){return 36./(180.-texture2D(depth,uv).r*179.8);}
 void main(){
  vec2 uv=tx;
  float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float d=dist(uv);
  vec2 grad=vec2(dFdx(d),dFdy(d));
  float units=d*.0002825;
  grad=clamp(grad/units,-12.,12.);
  float a=6.283185*noise;
  vec2 dir=vec2(cos(a),sin(a));
  mat2 rot=mat2(-.737369,.67549,-.67549,-.737369);
  float ao=0.;
  float R=clamp(.278/units,9.,72.);
  for(int j=0;j<28;j++){
   float h=(float(j)+.5)/28.;
   float r=2.+R*h*h;
   float z=(d-dist(uv+dir*r*stepSize))/units;
   float delta=(z+dot(grad,dir)*r-1.3)/r;
   ao+=smoothstep(.03,1.1,delta)*(1.-smoothstep(.35,1.55,abs(z)/R));
   dir=rot*dir;
  }
  float radial=length((uv-axis)*vec2(1.7778,1.));
  float blur=clamp(max(41.*(abs(d-focus)/focus-.135),12.*(radial-.58)),0.,9.);
  vec3 color=texture2D(source,uv).rgb;
  if(blur>.5){
   for(int k=0;k<32;k++){
    vec2 q=dir*sqrt((float(k)+.5)/32.);
    color+=texture2D(source,uv+q*stepSize*blur).rgb;
    dir=rot*dir;
   }
   color/=33.;
  }
  color*=1.-min(.47,ao*.04*(1.-smoothstep(1.5,4.0,length(grad))));
  color*=1.-.055*dot(tx-.5,tx-.5);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
  gl_FragColor.rgb+=(noise-.5)*.008;
 }`
})
post.add(new T.Mesh(new T.PlaneGeometry(2,2),pass))
export function expose(distance,dx,dy){
 pass.uniforms.focus.value=distance
 pass.uniforms.axis.value.set(.5+dx,.5-dy)
 renderer.setRenderTarget(target)
 renderer.render(scene,camera)
 renderer.setRenderTarget(null)
 renderer.render(post,ortho)
}
