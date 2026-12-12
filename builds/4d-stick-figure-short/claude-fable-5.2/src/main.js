// Three.js compositor.
//
// The world is a stack of real 3D planes in front of a procedural paper wall:
//
//     paper (shader)  z = -300
//     back   layer    z = -230   pencil scenery           ┐ "BG" pass
//     ground layer    z =    0   floor lines, scenery     ┘
//     main   layer    z =    0   characters + props       ┐ "FG" pass
//     front  layer    z = +170   sparks, dust, pop-ups    ┘
//     HUD                        captions (screen space)
//
// Each layer is a Canvas2D "window" that follows the camera; the hand-drawn
// ink is re-drawn into it every frame (that is what makes the lines boil) and
// uploaded as a texture. A perspective camera dollies / whip-pans / leans, so
// the planes slide against each other with true parallax. A post pass adds
// camera-motion blur (separately for BG and FG), paper grain and a soft vignette.

import * as THREE from 'three';
import { FPS, FRAMES, T, initTimeline } from './timeline.js';
import { cameraRig, fgBlur, ST } from './camera.js';
import { setBoil, STATS } from './lib/ink.js';
import { drawA } from './sceneA.js';
import { drawB } from './sceneB.js';
import { drawC } from './sceneC.js';
import { drawHUD } from './hud.js';

const W = 1080, H = 1920;
const D = 2000;                 // camera distance at zoom 1
const SS = 1.5;                 // layer supersampling (keeps ink crisp when the camera pushes in)
const MARG = 200;               // extra world px around the frame inside each layer window
const WINW = W + MARG * 2, WINH = H + MARG * 2;
const SHUTTER = 0.5;

THREE.ColorManagement.enabled = false; // we composite marker colours as-is (sRGB in → sRGB out)

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.autoClear = false;

const camera = new THREE.PerspectiveCamera((2 * Math.atan(H / 2 / D) * 180) / Math.PI, W / H, 20, 8000);
const camPrev = camera.clone();

// ---------------------------------------------------------------- paper wall
const paperMat = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  vertexShader: /* glsl */ `
    varying vec2 vW;
    void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xy; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec2 vW;
    float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
    float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=0.5; } return s; }
    void main(){
      vec2 p = vW;
      vec3 col = vec3(0.973, 0.953, 0.906);                       // warm sketchbook off-white
      col *= 1.0 + (fbm(p*0.0016) - 0.47) * 0.045;                // soft blotchy tone
      float fib = noise(vec2(p.x*0.012, p.y*0.22)) * noise(p*0.05 + 7.0);
      col -= fib * 0.028;                                          // paper fibres
      col += (noise(p*0.9) - 0.5) * 0.022;                         // tooth
      // faint dot grid, like a dotted sketchbook page
      vec2 g = (fract(p/72.0) - 0.5) * 72.0;
      float d = smoothstep(3.6, 1.6, length(g));
      col = mix(col, vec3(0.60, 0.63, 0.70), d * 0.42);
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const paper = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), paperMat);
paper.scale.set(9000, 12000, 1);

// ---------------------------------------------------------------- ink layers
const sceneBG = new THREE.Scene(), sceneFG = new THREE.Scene();
sceneBG.add(paper);
const LAYERS = [
  { name: 'back', z: -230, scene: sceneBG },
  { name: 'ground', z: 0, scene: sceneBG },
  { name: 'main', z: 0, scene: sceneFG },
  { name: 'front', z: 170, scene: sceneFG },
].map((L, i) => {
  const cv = document.createElement('canvas');
  cv.width = Math.round(WINW * SS); cv.height = Math.round(WINH * SS);
  const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace; tex.premultiplyAlpha = true;
  tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
  const s = (D - L.z) / D; // closer planes are scaled down so every layer is authored in the same px units
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WINW * s, WINH * s),
    // canvas pixels arrive premultiplied, so blend ONE / ONE_MINUS_SRC_ALPHA ourselves
    new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  mesh.renderOrder = i + 1;
  L.scene.add(mesh);
  return { ...L, cv, ctx, tex, mesh, s };
});

// g.<layer> are the 2D contexts scenes draw into; g.use(station) points them at a station's local frame
const g = { t: 0, f: 0, cam: null, heroAt: null };
// scenes report where the hero is, so tools/safezone.mjs can check it against the Shorts safe zone
g.hero = (station, J) => { g.heroAt = { station, J }; };
for (const L of LAYERS) g[L.name] = L.ctx;
g.use = (name) => {
  const O = ST[name], ax = O[0] + W / 2, ay = O[1] + H / 2, c = g.cam;
  for (const L of LAYERS) {
    L.ctx.setTransform(SS, 0, 0, SS,
      SS * (O[0] - ax + (ax - c.x) / L.s + WINW / 2),
      SS * (O[1] - ay + (ay - c.y) / L.s + WINH / 2));
  }
};

// ---------------------------------------------------------------- HUD + post
const hudCv = document.createElement('canvas'); hudCv.width = W; hudCv.height = H;
const hudCtx = hudCv.getContext('2d');
const hudTex = new THREE.CanvasTexture(hudCv);
hudTex.colorSpace = THREE.NoColorSpace; hudTex.premultiplyAlpha = true; hudTex.generateMipmaps = false;
hudTex.minFilter = THREE.LinearFilter; hudTex.magFilter = THREE.LinearFilter;

const rtOpts = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false };
const rtBG = new THREE.WebGLRenderTarget(W, H, rtOpts), rtFG = new THREE.WebGLRenderTarget(W, H, rtOpts);

const postMat = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: {
    tBG: { value: rtBG.texture }, tFG: { value: rtFG.texture }, tHUD: { value: hudTex },
    uPivot: { value: new THREE.Vector2(0.5, 0.5) }, uShift: { value: new THREE.Vector2() }, uScale: { value: 1 },
    uBlurFG: { value: 1 }, uFrame: { value: 0 },
  },
  vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: /* glsl */ `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D tBG, tFG, tHUD;
    uniform vec2 uPivot, uShift; uniform float uScale, uBlurFG, uFrame;
    float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
    const int N = 18;
    void main(){
      vec2 uv = vUv;
      // where was this pixel's world point when the shutter opened?
      vec2 d = (uPivot + (uv - uPivot) * uScale + uShift) - uv;
      float jit = hash(uv * 913.0 + uFrame) - 0.5;
      vec3 bg = vec3(0.0); vec4 fg = vec4(0.0);
      for (int i = 0; i < N; i++) {
        float f = (float(i) + 0.5 + jit) / float(N) - 0.5;
        bg += texture2D(tBG, uv + d * f).rgb;
        fg += texture2D(tFG, uv + d * f * uBlurFG);
      }
      bg /= float(N); fg /= float(N);
      vec3 col = bg * (1.0 - fg.a) + fg.rgb;
      vec4 hud = texture2D(tHUD, uv);
      col = col * (1.0 - hud.a) + hud.rgb;
      // paper grain rides on top of everything (ink included) + soft vignette
      float gr = hash(floor(uv * vec2(1080.0, 1920.0)) + floor(uFrame / 3.0) * 17.0) - 0.5;
      col += gr * 0.011;
      vec2 q = uv - 0.5;
      col *= 1.0 - 0.16 * smoothstep(0.35, 0.95, length(q * vec2(1.0, 1.25)));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const postScene = new THREE.Scene();
const postQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat);
postQuad.frustumCulled = false;
postScene.add(postQuad);
const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

function placeCamera(cam, c) {
  cam.position.set(c.x + c.ox, -(c.y + c.oy), D / c.zoom);
  cam.up.set(0, 1, 0);
  cam.lookAt(c.x, -c.y, 0);
  cam.rotateZ((c.roll * Math.PI) / 180);
  cam.updateMatrixWorld(true);
}
const v3 = new THREE.Vector3();
const proj = (cam, x, y) => { v3.set(x, -y, 0).project(cam); return [v3.x * 0.5 + 0.5, v3.y * 0.5 + 0.5]; };

// ---------------------------------------------------------------- frame
// Every frame starts from a factory-fresh 2D context (cleared, no transform, no
// left-over line caps / alpha / font / unbalanced save()s), so a frame's pixels
// depend on its frame number only — never on which frame was drawn before it.
function freshContext(ctx) {
  ctx.reset();
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
}
function renderFrame(f) {
  const t = f / FPS;
  setBoil(Math.floor(f / 3)); // line boil at 10 fps ("on threes")
  const c = cameraRig(t);
  g.t = t; g.f = f; g.cam = c; g.heroAt = null; STATS.words = 0;

  for (const L of LAYERS) {
    freshContext(L.ctx);
    L.mesh.position.set(c.x, -c.y, L.z);
    L.tex.needsUpdate = true;
  }
  paper.position.set(c.x, -c.y, -300);
  drawA(g, t, f); drawB(g, t, f); drawC(g, t, f);

  freshContext(hudCtx);
  drawHUD(hudCtx, t, f);
  hudTex.needsUpdate = true;

  placeCamera(camera, c);
  // motion vector: compare with the camera a fraction of a frame earlier
  placeCamera(camPrev, cameraRig(t - SHUTTER / FPS));
  const a0 = proj(camera, c.x, c.y), a1 = proj(camera, c.x + 300, c.y + 300);
  const b0 = proj(camPrev, c.x, c.y), b1 = proj(camPrev, c.x + 300, c.y + 300);
  const sc = Math.hypot(b1[0] - b0[0], b1[1] - b0[1]) / Math.hypot(a1[0] - a0[0], a1[1] - a0[1]);
  postMat.uniforms.uPivot.value.set(a0[0], a0[1]);
  postMat.uniforms.uShift.value.set(b0[0] - a0[0], b0[1] - a0[1]);
  postMat.uniforms.uScale.value = sc;
  postMat.uniforms.uBlurFG.value = fgBlur(t);
  postMat.uniforms.uFrame.value = f;

  renderer.setRenderTarget(rtBG); renderer.setClearColor(0xf8f3e7, 1); renderer.clear(); renderer.render(sceneBG, camera);
  renderer.setRenderTarget(rtFG); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.render(sceneFG, camera);
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}

// ---------------------------------------------------------------- boot
async function boot() {
  const words = (await (await fetch('../audio/vo.words.json')).json()).words;
  initTimeline(words);
  await Promise.all(['Permanent Marker', 'Patrick Hand'].map((f) => document.fonts.load(`80px "${f}"`)));
  await document.fonts.ready;
  window.FRAMES = FRAMES; window.FPS = FPS; window.T = T;
  window.renderFrame = renderFrame;
  window.grab = (f) => { renderFrame(f); return canvas.toDataURL('image/png').slice(22); };
  // measurement hook: caption pixel bounds + hero bounds (screen px) for one frame
  window.probe = (f) => {
    renderFrame(f);
    const d = hudCtx.getImageData(0, 0, W, H).data;
    let x0 = W, y0 = H, x1 = -1, y1 = -1;
    // visible ink only (green < 175): the paper-coloured halo is invisible on paper
    for (let y = 0; y < H; y++) for (let x = 0, i = y * W * 4 + 3; x < W; x++, i += 4) if (d[i] > 40 && d[i - 2] < 175) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    let hero = null;
    if (g.heroAt) {
      const { station, J } = g.heroAt, O = ST[station], r = J.headR;
      const pts = [[J.head[0] - r, J.head[1]], [J.head[0] + r, J.head[1]], [J.head[0], J.head[1] - r], J.hip, J.footF, J.footB, J.handF, J.handB]
        .map(([x, y]) => { const p = proj(camera, O[0] + x, O[1] + y); return [p[0] * W, (1 - p[1]) * H]; });
      hero = [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    }
    return { hud: x1 < 0 ? null : [x0, y0, x1, y1], hero, words: STATS.words };
  };
  window.READY = true;
  // live preview when opened in a normal browser: ?play or ?f=123
  const q = new URLSearchParams(location.search);
  if (q.has('f')) renderFrame(+q.get('f'));
  else if (q.has('play')) {
    const t0 = performance.now() - (+q.get('play') || 0) * 1000;
    const loop = () => { renderFrame(Math.floor(((performance.now() - t0) / 1000) * FPS) % FRAMES); requestAnimationFrame(loop); };
    loop();
  }
}
boot().catch((e) => { console.error(e); window.BOOT_ERROR = String(e && e.stack || e); });
