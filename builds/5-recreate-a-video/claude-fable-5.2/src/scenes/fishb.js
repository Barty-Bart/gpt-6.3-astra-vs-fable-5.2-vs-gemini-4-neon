// FISHB (80.1 → 90.8): "make this a video game" pixel-art side-scroller → pixels dissolve into a photoreal
// clownfish over a reef → camera tilts up to a manta ray gliding overhead → rise to the sunlit surface.
import * as THREE from 'three';
import { GLSL, clamp, lerp, smoothstep, ease, track, tween } from '../core/util.js';
import { GW, GH, initGame, drawGame, fishPos, fishAnchor, zoom } from './fishb/game.js';
import { initReef, renderReef, reefPost } from './fishb/reef.js';

const T_GAME_END = 85.6;       // game layer no longer drawn after this
const T_REAL_START = 85.1;     // real layer needed from here
let gameCvs, g2d, gameTex, compMat, realRT, pill;

const L = ease.linear;
// shrinking pixel-block iris that reveals the real reef (radius in units of half-height; <0 = gone)
const irisR = track([[85.12, 2.6], [85.17, 1.9, L], [85.21, 1.32, L], [85.25, 1.02, L], [85.29, 0.80, L], [85.33, 0.66, L], [85.38, 0.55, L], [85.42, 0.42, L], [85.46, 0.10, L], [85.5, -0.2, L]]);
const pillAlpha = track([[80.58, 1], [80.62, 0.92, L], [80.67, 0.72, L], [80.71, 0.5, L], [80.75, 0.34, L], [80.83, 0.12, L], [80.88, 0.05, L], [80.96, 0, L]]);

export default {
  msaa: 0,
  async init(ctx) {
    initGame();
    gameCvs = document.createElement('canvas'); gameCvs.width = GW; gameCvs.height = GH;
    g2d = gameCvs.getContext('2d', { willReadFrequently: false });
    gameTex = new THREE.CanvasTexture(gameCvs);
    gameTex.colorSpace = THREE.SRGBColorSpace; gameTex.magFilter = THREE.LinearFilter; gameTex.minFilter = THREE.LinearFilter; gameTex.generateMipmaps = false;
    gameTex.wrapS = gameTex.wrapT = THREE.ClampToEdgeWrapping;
    realRT = ctx.makeRT(ctx.W, ctx.H);
    await initReef(ctx);

    compMat = ctx.fsMaterial(/* glsl */ `
      uniform sampler2D tGame; uniform sampler2D tReal; uniform vec2 uG; uniform vec2 uA; uniform float uZ; uniform float uIris; uniform vec2 uIrisC;
      uniform float uGameOn; uniform float uRealOn; uniform float uGlow; uniform float uT; uniform float uFishDissolve; uniform vec2 uFishC;
      varying vec2 vUv;
      ${GLSL.hash} ${GLSL.noise}
      const vec2 GS = vec2(${GW}.0, ${GH}.0);
      vec3 gameAt(vec2 p){ // p: screen, top-left origin, 0..1
        vec2 guv = uG + (p - uA)/uZ;
        vec2 px = guv*GS; vec2 seam = floor(px + 0.5); px = seam + clamp((px - seam)/fwidth(px), -0.5, 0.5); // crisp-edged nearest
        vec2 uv = px/GS; return texture2D(tGame, vec2(uv.x, 1.0-uv.y)).rgb;
      }
      void main(){
        vec2 p = vec2(vUv.x, 1.0 - vUv.y);
        vec3 real = uRealOn > 0.5 ? texture2D(tReal, vUv).rgb : vec3(0.0);
        vec3 col = real;
        if(uGameOn > 0.5){
          vec3 game = gameAt(p);
          // soft light-shaft glow + brightening while the iris closes
          vec2 q = (p-0.5)*vec2(16.0/9.0,1.0);
          float green = smoothstep(0.0, 0.12, game.g - game.r*0.9);
          game += vec3(0.20,0.22,0.05)*uGlow*green*(0.6+0.4*vnoise(vec2((p.x-p.y*0.62)*7.0, 1.0)));
          game = mix(game, game*vec3(1.12,1.10,0.80)+vec3(0.10,0.10,0.0), uGlow*0.55*green);
          float m = 1.0;
          if(uIris < 2.5){
            // blocky mask: quantise to 36 px blocks, blobby ellipse with per-block noise
            vec2 bs = vec2(36.0)/vec2(1920.0,1080.0);
            vec2 b = (floor(p/bs)+0.5)*bs; vec2 bq = (b-uIrisC)*vec2(16.0/9.0,1.0);
            float ang = atan(bq.y,bq.x);
            float d = length(bq*vec2(0.62,1.0)) * (1.0 + 0.10*sin(ang*3.0+1.3) + 0.06*sin(ang*7.0+uT*3.0));
            float n = hash12(floor(p/bs)+floor(uT*24.0)*0.0);
            m = step(d + (n-0.5)*0.10, uIris*0.5);
            // inner sub-blocks nibble the edge
            vec2 bs2 = bs*0.5; float n2 = hash12(floor(p/bs2)+3.0);
            m *= step(d + (n2-0.5)*0.07, uIris*0.5 + 0.02);
          }
          // last pixels clinging to the fish
          if(uFishDissolve > 0.0){ vec2 bs3 = vec2(22.0)/vec2(1920.0,1080.0); float n3 = hash12(floor(p/bs3)+11.0);
            float fd = length((p-uFishC)*vec2(16.0/9.0,1.0)*vec2(0.55,1.0)); m = max(m, step(n3, 1.0-uFishDissolve)*step(fd + n3*0.05, 0.19*(1.0-uFishDissolve*0.6))*0.0); }
          col = mix(real, game, m);
        }
        gl_FragColor = vec4(col, 1.0);
      }`, { tGame: { value: gameTex }, tReal: { value: realRT.texture }, uG: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector2() }, uZ: { value: 1 },
      uIris: { value: 3 }, uIrisC: { value: new THREE.Vector2(0.5, 0.47) }, uGameOn: { value: 1 }, uRealOn: { value: 0 }, uGlow: { value: 0 }, uT: { value: 0 },
      uFishDissolve: { value: 0 }, uFishC: { value: new THREE.Vector2(0.42, 0.5) } });

    // prompt pill (DOM, crisp) — same geometry as the claymation prompt so the hand-over dissolve lines up
    pill = document.createElement('div');
    pill.style.cssText = `position:absolute;left:438px;top:124px;width:1043px;height:105px;border-radius:53px;background:#f3f5f8;box-shadow:0 6px 28px rgba(10,30,40,.22),0 1px 3px rgba(10,30,40,.18);`;
    pill.innerHTML = `
      <svg style="position:absolute;left:38px;top:36px" width="32" height="32" viewBox="0 0 32 32"><path d="M16 2v28M2 16h28" stroke="#1d2433" stroke-width="2.6" stroke-linecap="round"/></svg>
      <div style="position:absolute;left:97px;top:0;height:105px;line-height:104px;font:500 45.5px/104px Inter;letter-spacing:-0.3px;color:#161b26;white-space:nowrap">make this a video game<span style="display:inline-block;width:2.5px;height:46px;background:#161b26;vertical-align:-7px;margin-left:2px"></span></div>
      <div style="position:absolute;left:954px;top:18px;width:70px;height:70px;border-radius:35px;background:#10151f"></div>
      <svg style="position:absolute;left:971px;top:35px" width="36" height="36" viewBox="0 0 36 36"><path d="M18 30V7M8 16.5L18 6.5l10 10" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    ctx.overlay.appendChild(pill);
  },

  update(ctx, t) {
    const a = t < 80.58 ? 1 : pillAlpha(t);
    pill.style.opacity = String(a);
    pill.style.display = a <= 0.001 ? 'none' : 'block';
    pill.style.filter = t > 80.6 && a > 0 ? `blur(${((1 - a) * 5).toFixed(2)}px)` : 'none';
  },

  render(ctx, t, target) {
    const u = compMat.uniforms;
    const gameOn = t < T_GAME_END, realOn = t >= T_REAL_START;
    if (realOn) renderReef(ctx, t, realRT);
    if (gameOn) {
      drawGame(g2d, t); gameTex.needsUpdate = true;
      const p = fishPos(t), a = fishAnchor(t);
      u.uG.value.set(p[0] / GW, p[1] / GH); u.uA.value.set(a[0], a[1]); u.uZ.value = zoom(t);
      u.uIris.value = irisR(t); u.uIrisC.value.set(lerp(0.5, a[0], smoothstep(85.25, 85.42, t)), lerp(0.47, a[1], smoothstep(85.25, 85.42, t)));
      u.uGlow.value = smoothstep(84.9, 85.3, t);
      u.uFishC.value.set(a[0], a[1]);
    }
    u.uGameOn.value = gameOn ? 1 : 0; u.uRealOn.value = realOn ? 1 : 0; u.uT.value = t;
    if (!gameOn) { // pass the real layer straight through
      u.uGameOn.value = 0;
    }
    ctx.pass(compMat, target);
  },

  mblur(t) { return t > 87.3 && t < 90.6 ? { samples: 4, shutter: 0.5 } : null; },
  post(t) {
    const g = 1 - smoothstep(85.1, 85.5, t); // game look → film look
    const real = reefPost(t);
    return {
      tonemap: 'none',
      bloom: { strength: lerp(real.bloom.strength, 0.16, g), threshold: lerp(real.bloom.threshold, 0.72, g), radius: lerp(real.bloom.radius, 0.55, g), knee: 0.3 },
      vignette: lerp(real.vignette, 0.0, g), grain: lerp(real.grain, 0.012, g), ca: lerp(real.ca ?? 0, 0, g),
      saturation: lerp(real.saturation ?? 1, 1.0, g), contrast: lerp(real.contrast ?? 1, 1.0, g),
      fade: real.fade ?? 0, fadeColor: real.fadeColor ?? [0, 0, 0],
    };
  },
};
