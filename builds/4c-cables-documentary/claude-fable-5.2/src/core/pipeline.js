// Post pipeline: 2x supersampled scene render -> depth-of-field -> scene
// transition (paper sheet slide / zoom dissolve) -> bloom for the HDR fibre
// glow -> print-style grade (soft clip, vignette, paper tooth, film grain).
import * as THREE from 'three';
import { grainCanvas } from './paper.js';

const VERT = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const DOF_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tColor; uniform sampler2D tDepth;
uniform vec2 uPx;            // 1 / output resolution
uniform float uNear, uFar, uFocus, uAperture, uMaxBlur, uOrtho;
varying vec2 vUv;
float dist(vec2 uv){
  float d = texture2D(tDepth, uv).x;
  float vz = uOrtho > 0.5 ? orthographicDepthToViewZ(d, uNear, uFar) : perspectiveDepthToViewZ(d, uNear, uFar);
  return -vz;
}
float coc(float d){ return clamp(uAperture * (1.0 - uFocus / max(d, 0.001)), -uMaxBlur, uMaxBlur); }
void main(){
  float cd = dist(vUv);
  float cs = abs(coc(cd));
  vec3 acc = texture2D(tColor, vUv).rgb;
  float tot = 1.0;
  if (uAperture > 0.01) {
    float rad = 0.9;
    for (float ang = 0.0; rad < uMaxBlur; ang += 2.39996323) {
      vec2 tc = vUv + vec2(cos(ang), sin(ang)) * uPx * rad;
      vec3 sc = texture2D(tColor, tc).rgb;
      float sd = dist(tc);
      float ss = abs(coc(sd));
      if (sd > cd) ss = clamp(ss, 0.0, cs * 2.0);
      float m = smoothstep(rad - 0.5, rad + 0.5, ss);
      acc += mix(acc / tot, sc, m);
      tot += 1.0;
      rad += 0.9 / rad;
    }
  }
  gl_FragColor = vec4(acc / tot, 1.0);
}`;

const MBLUR_FRAG = /* glsl */ `
uniform sampler2D tColor; uniform vec2 uVec;   // blur vector in uv units (shutter-scaled screen velocity)
varying vec2 vUv;
float hash12m(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main(){
  vec3 acc = vec3(0.0);
  float j = hash12m(gl_FragCoord.xy);
  for (int i = 0; i < 20; i++) {
    float k = (float(i) + j) / 20.0 - 0.5;
    acc += texture2D(tColor, clamp(vUv + uVec * k, 0.0, 1.0)).rgb;
  }
  gl_FragColor = vec4(acc / 20.0, 1.0);
}`;

const MIX_FRAG = /* glsl */ `
uniform sampler2D tA; uniform sampler2D tB;
uniform float uP;        // 0..1 transition progress (already eased)
uniform int uType;       // 0 none, 1 sheet slide, 2 zoom dissolve, 3 fade, 4 zoom-out dissolve
uniform vec2 uDir;       // sheet travel direction
uniform float uAspect;
varying vec2 vUv;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 radial(sampler2D t, vec2 uv, float amt, float scale){
  vec2 c = uv - 0.5;
  vec3 acc = vec3(0.0);
  float j = hash12(gl_FragCoord.xy);
  for (int i = 0; i < 32; i++) {
    float k = (float(i) + j) / 32.0;
    acc += texture2D(t, 0.5 + c * scale * (1.0 - amt * k)).rgb;
  }
  return acc / 32.0;
}
void main(){
  vec3 c;
  if (uType == 0) {
    c = texture2D(tA, vUv).rgb;
  } else if (uType == 1) {
    // a new sheet of paper slides over the old one
    vec2 n = normalize(uDir + vec2(-uDir.y, uDir.x) * 0.10);
    vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
    float s = dot(q, n);
    float ext = 0.5 * (abs(n.x) * uAspect + abs(n.y)) + 0.02;
    float edge = mix(-ext, ext + 0.12, uP);   // sheet covers s < edge
    if (s < edge) {
      vec2 off = n / vec2(uAspect, 1.0) * (1.0 - uP) * 0.22;
      c = texture2D(tB, vUv + off).rgb;
      c = mix(c, c * 1.05 + 0.02, smoothstep(0.004, 0.0, edge - s)); // lit paper edge
    } else {
      vec2 off = n / vec2(uAspect, 1.0) * uP * 0.05;
      c = texture2D(tA, vUv - off).rgb;
      float d = s - edge;
      float sh = 0.55 * exp(-d / 0.028) + 0.22 * exp(-d / 0.11);
      c *= 1.0 - sh * smoothstep(0.0, 0.05, uP);
    }
  } else if (uType == 2) {
    float bell = sin(uP * 3.14159);
    vec3 a = radial(tA, vUv, 0.20 * bell + 0.25 * uP, 1.0 - 0.30 * uP * uP);
    vec3 b = radial(tB, vUv, 0.20 * bell + 0.25 * (1.0 - uP), 1.0 + 0.0 * (1.0 - uP));
    c = mix(a, b, smoothstep(0.25, 0.75, uP));
  } else if (uType == 4) {
    // pull-back: the old shot streaks outwards, the new one arrives magnified
    // and settles (its own camera keeps pulling back underneath)
    float bell = sin(uP * 3.14159);
    float q = 1.0 - uP;
    vec3 a = radial(tA, vUv, 0.22 * bell + 0.18 * uP, 1.0);
    vec3 b = radial(tB, vUv, 0.22 * bell + 0.20 * q, 1.0 - 0.22 * q * q);
    c = mix(a, b, smoothstep(0.2, 0.7, uP));
  } else {
    c = mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, uP);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tColor; uniform vec2 uPx; uniform float uThreshold;
varying vec2 vUv;
vec3 pre(vec2 uv){ vec3 c = texture2D(tColor, uv).rgb; float l = max(c.r, max(c.g, c.b)); return c * max(l - uThreshold, 0.0) / max(l, 1e-4); }
void main(){
  vec3 c = pre(vUv + uPx * vec2(-0.5, -0.5)) + pre(vUv + uPx * vec2(0.5, -0.5)) + pre(vUv + uPx * vec2(-0.5, 0.5)) + pre(vUv + uPx * vec2(0.5, 0.5));
  gl_FragColor = vec4(min(c * 0.25, vec3(12.0)), 1.0);
}`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D tColor; uniform vec2 uStep;
varying vec2 vUv;
void main(){
  vec3 c = texture2D(tColor, vUv).rgb * 0.227027;
  c += (texture2D(tColor, vUv + uStep * 1.3846).rgb + texture2D(tColor, vUv - uStep * 1.3846).rgb) * 0.316216;
  c += (texture2D(tColor, vUv + uStep * 3.2308).rgb + texture2D(tColor, vUv - uStep * 3.2308).rgb) * 0.070270;
  gl_FragColor = vec4(c, 1.0);
}`;

const FINAL_FRAG = /* glsl */ `
uniform sampler2D tColor; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3; uniform sampler2D tGrain;
uniform float uFrame; uniform vec2 uRes; uniform float uBloom; uniform float uFade;
varying vec2 vUv;
float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
vec3 softclip(vec3 x){ vec3 k = max(x - 0.86, 0.0); return min(x, 0.86) + 0.14 * (1.0 - exp(-k / 0.14)); }
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 c = texture2D(tColor, vUv).rgb;
  vec3 bloom = texture2D(tB1, vUv).rgb * 0.55 + texture2D(tB2, vUv).rgb * 0.45 + texture2D(tB3, vUv).rgb * 0.35;
  c += bloom * uBloom;
  c = softclip(c);
  // vignette (warm, gentle)
  vec2 q = (vUv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  float v = smoothstep(0.45, 1.15, length(q));
  c *= mix(vec3(1.0), vec3(0.80, 0.77, 0.72), v);
  c = toSRGB(c);
  // paper tooth across the whole print + fine film grain
  float g = texture2D(tGrain, vUv * uRes / 1024.0).r;
  c *= 1.0 + (g - 0.925) * 0.42;
  float n = hash(gl_FragCoord.xy + vec2(uFrame * 37.0, uFrame * 91.0)) - 0.5;
  c += n * 0.022;
  c *= uFade;
  gl_FragColor = vec4(c, 1.0);
}`;

function pass(frag, uniforms) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });
}

export class Pipeline {
  constructor(renderer, W, H, SS = 2) {
    this.r = renderer; this.W = W; this.H = H; this.SS = SS;
    const hdr = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
    const mkScene = () => {
      const rt = new THREE.WebGLRenderTarget(W * SS, H * SS, { ...hdr, depthBuffer: true });
      rt.depthTexture = new THREE.DepthTexture(W * SS, H * SS);
      rt.depthTexture.type = THREE.UnsignedIntType;
      rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
      return rt;
    };
    this.rtScene = mkScene();
    this.rtDof = [new THREE.WebGLRenderTarget(W, H, hdr), new THREE.WebGLRenderTarget(W, H, hdr)];
    this.rtMix = new THREE.WebGLRenderTarget(W, H, hdr);
    this.rtBright = new THREE.WebGLRenderTarget(W / 2, H / 2, hdr);
    this.bl = [4, 8, 16].map((d) => [new THREE.WebGLRenderTarget(W / d, H / d, hdr), new THREE.WebGLRenderTarget(W / d, H / d, hdr)]);

    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    const grain = new THREE.CanvasTexture(grainCanvas());
    grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
    grain.colorSpace = THREE.NoColorSpace;

    this.mDof = pass(DOF_FRAG, {
      tColor: { value: null }, tDepth: { value: null }, uPx: { value: new THREE.Vector2(1 / W, 1 / H) },
      uNear: { value: 0.1 }, uFar: { value: 100 }, uFocus: { value: 10 }, uAperture: { value: 0 }, uMaxBlur: { value: 18 }, uOrtho: { value: 0 },
    });
    this.mMblur = pass(MBLUR_FRAG, { tColor: { value: null }, uVec: { value: new THREE.Vector2() } });
    this.rtTmp = new THREE.WebGLRenderTarget(W, H, hdr);
    this.mMix = pass(MIX_FRAG, { tA: { value: null }, tB: { value: null }, uP: { value: 0 }, uType: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) }, uAspect: { value: W / H } });
    this.mBright = pass(BRIGHT_FRAG, { tColor: { value: null }, uPx: { value: new THREE.Vector2(1 / W, 1 / H) }, uThreshold: { value: 1.15 } });
    this.mBlur = pass(BLUR_FRAG, { tColor: { value: null }, uStep: { value: new THREE.Vector2() } });
    this.mFinal = pass(FINAL_FRAG, {
      tColor: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null }, tGrain: { value: grain },
      uFrame: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) }, uBloom: { value: 1 }, uFade: { value: 1 },
    });
  }

  _draw(mat, target) {
    this.quad.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.quadScene, this.quadCam);
  }

  // render one scene (with its own DOF settings) into rtDof[slot]
  renderScene(slot, sc) {
    const r = this.r;
    r.setRenderTarget(this.rtScene);
    r.setClearColor(sc.bg ?? '#efe6d2', 1);
    r.clear(true, true, true);
    r.render(sc.scene, sc.camera);
    const u = this.mDof.uniforms;
    u.tColor.value = this.rtScene.texture;
    u.tDepth.value = this.rtScene.depthTexture;
    u.uNear.value = sc.camera.near; u.uFar.value = sc.camera.far;
    u.uOrtho.value = sc.camera.isOrthographicCamera ? 1 : 0;
    const d = sc.dof || {};
    u.uFocus.value = d.focus ?? 10;
    u.uAperture.value = d.aperture ?? 0;
    u.uMaxBlur.value = d.max ?? 16;
    this._draw(this.mDof, this.rtDof[slot]);
    // camera motion blur (scene supplies screen-space velocity in px/frame)
    const mv = sc.motion;
    if (mv && Math.hypot(mv[0], mv[1]) > 1.0) {
      this.mMblur.uniforms.tColor.value = this.rtDof[slot].texture;
      this.mMblur.uniforms.uVec.value.set(mv[0] / this.W, mv[1] / this.H);
      this._draw(this.mMblur, this.rtTmp);
      const t = this.rtDof[slot]; this.rtDof[slot] = this.rtTmp; this.rtTmp = t;
    }
  }

  // composite: a (and optionally b with a transition) -> screen
  compose({ transition, frame, fade = 1, bloom = 1 }) {
    const m = this.mMix.uniforms;
    m.tA.value = this.rtDof[0].texture;
    m.tB.value = this.rtDof[1].texture;
    if (transition) {
      m.uType.value = { sheet: 1, zoom: 2, fade: 3, zoomout: 4 }[transition.type];
      m.uP.value = transition.p;
      m.uDir.value.set(...(transition.dir || [1, 0]));
    } else {
      m.uType.value = 0;
    }
    this._draw(this.mMix, this.rtMix);
    // bloom chain
    this.mBright.uniforms.tColor.value = this.rtMix.texture;
    this._draw(this.mBright, this.rtBright);
    let src = this.rtBright;
    for (const [a, b] of this.bl) {
      const w = a.width, h = a.height;
      this.mBlur.uniforms.tColor.value = src.texture;
      this.mBlur.uniforms.uStep.value.set(1 / w, 0);
      this._draw(this.mBlur, b);
      this.mBlur.uniforms.tColor.value = b.texture;
      this.mBlur.uniforms.uStep.value.set(0, 1 / h);
      this._draw(this.mBlur, a);
      // second iteration for a rounder falloff
      this.mBlur.uniforms.tColor.value = a.texture;
      this.mBlur.uniforms.uStep.value.set(1 / w, 0);
      this._draw(this.mBlur, b);
      this.mBlur.uniforms.tColor.value = b.texture;
      this.mBlur.uniforms.uStep.value.set(0, 1 / h);
      this._draw(this.mBlur, a);
      src = a;
    }
    const f = this.mFinal.uniforms;
    f.tColor.value = this.rtMix.texture;
    f.tB1.value = this.bl[0][0].texture; f.tB2.value = this.bl[1][0].texture; f.tB3.value = this.bl[2][0].texture;
    f.uFrame.value = frame; f.uFade.value = fade; f.uBloom.value = bloom;
    this._draw(this.mFinal, null);
  }
}
