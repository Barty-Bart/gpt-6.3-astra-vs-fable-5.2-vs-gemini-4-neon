// FINALE (124.2 → end): firework rocket climbs a rainy night sky, bursts, camera flies through the sparks,
// hard cut to black: "OpenAI" wordmark pops in letter by letter, deletes itself, and the knot logo twists open.
import * as THREE from 'three';
import { GLSL, clamp, lerp, rng, smoothstep, ease, tween, track } from '../core/util.js';
import { rocketScreenPos, ROCKET_BURST_T } from '../lib/shared.js';

const FPS = 24;
const T_CUT = 3025 / FPS; // first black frame
const N_TRAIL = 2600, N_BURST = 2600, N_RAIN = 420, N_SMOKE = 260;

let bgMat, pts, ptsMat, scene, cam;
let cvs, c2d, letters, logoPolys;

// ---------------------------------------------------------------- knot logo (procedural) -------------
// Six identical links, rotated 60° apart. Each link = lobe arc (140°) + long tangent line + 120° corner + inner line.
// Units: outer radius = 1. Derived from hex-lattice constraints (see ANALYSIS.md §Finale).
const LG = { D1: 0.560, D2: 0.272, r: 0.438, ya: -0.484, w: 0.122, gap: 0.030 };
function linkParts() {
  const { D1, D2, r, ya } = LG;
  const yc = -(D1 * 0.5 - D2) / 0.8660254; // corner height so the inner line sits D2 from the centre
  const P = [-D1 + r, ya];
  const arc = (a0, a1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = (lerp(a0, a1, i / n) * Math.PI) / 180; return [P[0] + r * Math.sin(a), P[1] - r * Math.cos(a)]; });
  const seg = (p, d, t0, t1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(t0, t1, i / n); return [p[0] + d[0] * t, p[1] + d[1] * t]; });
  const L2len = 0.648, tailFrom = 0.50;
  const corner = [-D1, yc], d2 = [0.8660254, 0.5];
  return {
    tails: [arc(50.5, 24, 14), seg(corner, d2, tailFrom, L2len, 8)],
    main: [...arc(24, -90, 48), ...seg([-D1, ya], [0, 1], 0, yc - ya, 12).slice(1), ...seg(corner, d2, 0, tailFrom, 20).slice(1)],
  };
}
function buildLogo() {
  const base = linkParts();
  const rot = (pts, k) => { const a = (k * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a); return pts.map(([x, y]) => [x * c - y * s, x * s + y * c]); };
  logoPolys = { tails: [], mains: [] };
  for (let k = 0; k < 6; k++) { base.tails.forEach((p) => logoPolys.tails.push(rot(p, k))); logoPolys.mains.push(rot(base.main, k)); }
}
function drawLogo(ctx2, cx, cy, R, rotation, twist, alpha) {
  // swirl deformation: inner points rotate more than outer → spokes curl like a pinwheel while "unwinding"
  const tf = ([x, y]) => { const rr = Math.hypot(x, y); const a = rotation + twist * (1.15 - rr); const c = Math.cos(a), s = Math.sin(a); return [cx + (x * c - y * s) * R, cy + (x * s + y * c) * R]; };
  const path = (pts) => { ctx2.beginPath(); pts.forEach((p, i) => { const q = tf(p); i ? ctx2.lineTo(q[0], q[1]) : ctx2.moveTo(q[0], q[1]); }); };
  ctx2.save(); ctx2.globalAlpha = alpha; ctx2.lineJoin = 'round'; ctx2.lineCap = 'butt';
  ctx2.strokeStyle = '#fff'; ctx2.lineWidth = LG.w * R;
  for (const p of logoPolys.tails) { path(p); ctx2.stroke(); }
  for (const p of logoPolys.mains) {
    ctx2.strokeStyle = '#000'; ctx2.lineWidth = (LG.w + 2 * LG.gap) * R; path(p); ctx2.stroke();
    ctx2.strokeStyle = '#fff'; ctx2.lineWidth = LG.w * R; path(p); ctx2.stroke();
  }
  ctx2.restore();
}

// ---------------------------------------------------------------- wordmark --------------------------
const WORD = 'OpenAI';
const FONT_PX = 138, WORD_LEFT = 729, BASELINE = 581;
const APPEAR = [3025, 3027, 3030, 3028, 3031, 3033];      // O p e n A I  ('n' lands before 'e')
const VANISH = [3064, 3063, 3061, 3059, 3058, 3056];      // deleted right-to-left
const SLIDE = track([[3054, 0], [3055, 12, ease.linear], [3056, 19, ease.linear], [3057, 28, ease.linear], [3058, 37, ease.linear], [3059, 49, ease.linear],
  [3060, 65, ease.linear], [3061, 83, ease.linear], [3062, 108, ease.linear], [3063, 145, ease.linear]]);

export default {
  msaa: 0,
  init(ctx) {
    buildLogo();
    // --- sky background + flash + smoke (full-screen) ---
    bgMat = ctx.fsMaterial(/* glsl */ `
      uniform float uT; uniform vec2 uHead; uniform float uFlash; uniform float uBurst; uniform float uBlack; uniform float uPush;
      varying vec2 vUv;
      ${GLSL.hash} ${GLSL.noise} ${GLSL.color}
      void main(){
        vec2 p = (vUv-0.5)*vec2(16.0/9.0,1.0);
        vec2 h = (uHead-0.5)*vec2(16.0/9.0,-1.0);
        // deep navy night sky with faint drifting cloud structure
        float n = fbm(p*1.6 + vec2(0.0, uT*0.35)) ;
        float n2 = fbm(p*4.0 + vec2(3.0, uT*0.6));
        vec3 sky = srgb2lin(vec3(0.030,0.043,0.066)) * (0.55 + 0.9*n) + srgb2lin(vec3(0.05,0.065,0.09))*smoothstep(0.45,0.8,n2)*0.35;
        float d = length(p-h);
        // burst flash: whole frame washes warm
        vec3 warm = vec3(1.0,0.78,0.50);
        sky += warm * uFlash * (0.42*exp(-d*1.6) + 2.4*exp(-d*9.0) + 0.10);
        // lingering lit smoke around the burst centre
        float sm = fbm(p*3.0/(0.4+uPush*2.0) + vec2(7.0,uT*0.2));
        sky += vec3(0.55,0.33,0.17) * uBurst * exp(-d*d/(0.02+uPush*uPush*1.2)) * (0.25+0.9*sm) * 0.55;
        sky *= 1.0 - uBlack;
        gl_FragColor = vec4(sky, 1.0);
      }`, { uT: { value: 0 }, uHead: { value: new THREE.Vector2(0.5, 0.5) }, uFlash: { value: 0 }, uBurst: { value: 0 }, uBlack: { value: 0 }, uPush: { value: 0 } });

    // --- one instanced streak-particle system: rocket trail, burst sparks, wind-driven rain/embers, smoke puffs ---
    const N = N_TRAIL + N_BURST + N_RAIN + N_SMOKE;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const aA = new Float32Array(N * 4), aB = new Float32Array(N * 4), aC = new Float32Array(N * 4);
    const R = rng(77);
    let i = 0;
    for (let k = 0; k < N_TRAIL; k++, i++) { // kind 0: trail sparks. A = (emitTime, vx, vy, kind) B = (life, size, heat, seed)
      aA.set([124.0 + (ROCKET_BURST_T - 124.0) * Math.pow(R(), 0.8), R.gauss() * 0.035, R.gauss() * 0.03, 0], i * 4);
      aB.set([0.25 + R() * 0.75, 0.6 + R() * 1.4, R(), R()], i * 4);
      aC.set([R(), R(), R(), R()], i * 4);
    }
    for (let k = 0; k < N_BURST; k++, i++) { // kind 1: burst. A = (dir.xyz, kind) B = (speed, size, heat, seed) C = (life, drag, late, flicker)
      const u = R() * 2 - 1, ph = R() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      aA.set([s * Math.cos(ph), u, s * Math.sin(ph), 1], i * 4);
      const fast = R() < 0.3;
      aB.set([fast ? 0.75 + R() * 0.45 : 0.15 + Math.pow(R(), 1.5) * 0.7, 0.7 + R() * 1.6, R(), R()], i * 4);
      aC.set([0.55 + R() * 0.75, 2.2 + R() * 1.6, R(), R()], i * 4);
    }
    for (let k = 0; k < N_RAIN; k++, i++) { // kind 2: rain / embers streaking past. A = (x, y, depth, kind) B = (speed, size, heat, seed)
      aA.set([R(), R(), 0.3 + R() * 0.7, 2], i * 4);
      aB.set([0.6 + R() * 0.8, 0.5 + R(), R(), R()], i * 4);
      aC.set([R(), R(), R(), R()], i * 4);
    }
    for (let k = 0; k < N_SMOKE; k++, i++) { // kind 3: soft smoke puffs along trail. A = (emitTime, vx, vy, kind)
      aA.set([124.0 + (ROCKET_BURST_T - 124.0) * R(), R.gauss() * 0.012, R.gauss() * 0.01, 3], i * 4);
      aB.set([0.9 + R() * 0.8, 1 + R() * 1.5, R(), R()], i * 4);
      aC.set([R(), R(), R(), R()], i * 4);
    }
    g.setAttribute('aA', new THREE.InstancedBufferAttribute(aA, 4));
    g.setAttribute('aB', new THREE.InstancedBufferAttribute(aB, 4));
    g.setAttribute('aC', new THREE.InstancedBufferAttribute(aC, 4));
    g.instanceCount = N;
    ptsMat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uHeadKeys: { value: [] }, uBurstC: { value: new THREE.Vector2() }, uCamZ: { value: 100 }, uRainV: { value: new THREE.Vector2() }, uRainAmt: { value: 0 }, uDrift: { value: new THREE.Vector2() } },
      vertexShader: /* glsl */ `
        attribute vec4 aA; attribute vec4 aB; attribute vec4 aC;
        uniform float uT; uniform vec3 uHeadKeys[11]; uniform vec2 uBurstC; uniform float uCamZ; uniform vec2 uRainV; uniform float uRainAmt; uniform vec2 uDrift;
        varying vec2 vQ; varying vec4 vCol; varying float vSoft;
        const float ASP = 16.0/9.0;
        vec2 headAt(float t){ // piecewise-linear rocket path (x, y-from-top) → centred coords, y up
          vec2 r = uHeadKeys[0].yz;
          for(int i=0;i<10;i++){ float a = uHeadKeys[i].x, b = uHeadKeys[i+1].x; if(t>=a){ r = mix(uHeadKeys[i].yz, uHeadKeys[i+1].yz, clamp((t-a)/(b-a),0.0,1.0)); } }
          return vec2((r.x-0.5)*ASP, 0.5-r.y);
        }
        vec3 heatColor(float h, float age){ // white-hot → gold → orange → deep red ember
          vec3 c = mix(vec3(1.0,0.93,0.80), vec3(1.0,0.66,0.28), smoothstep(0.0,0.45,age));
          c = mix(c, vec3(1.0,0.30,0.08), smoothstep(0.45,0.85,age+h*0.25));
          return mix(c, vec3(0.75,0.10,0.04), smoothstep(0.85,1.0,age+h*0.2));
        }
        void main(){
          float kind = aA.w; vec2 p0, p1; float width = 0.0015; vec4 col = vec4(0.0); vSoft = 0.0;
          if(kind < 0.5){ // rocket trail sparks: born at the head, left behind as the camera climbs
            float age = uT - aA.x; float life = aB.x;
            if(age < 0.0 || age > life || uT > ${ROCKET_BURST_T.toFixed(3)} + 0.35){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
            vec2 hp = headAt(aA.x);
            vec2 v = uDrift + aA.yz*vec2(1.0,1.0)*3.0;
            vec2 wob = vec2(sin(aA.x*23.0+aC.x*2.0)*0.012 + sin(aA.x*9.0)*0.02, 0.0);
            p1 = hp + v*age + wob*age*4.0 + vec2(0.0,-0.25)*age*age;
            float dt = 0.022; float a2 = max(age-dt,0.0);
            p0 = hp + v*a2 + wob*a2*4.0 + vec2(0.0,-0.25)*a2*a2;
            float k = age/life; float fl = 0.55+0.45*sin(uT*90.0+aC.y*40.0);
            col = vec4(heatColor(aB.z, k), 1.0) * (1.0-k)*(1.0-k) * fl * 3.2 * smoothstep(0.0,0.02,age);
            width = 0.0011*aB.y;
          } else if(kind < 1.5){ // burst sparks in 3D, camera pushing in
            float tau = uT - ${ROCKET_BURST_T.toFixed(3)}; float life = aC.x;
            if(tau < 0.0 || tau > life*1.6){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
            float kd = aC.y; float sp = aB.x*52.0;
            float t1 = tau, t0 = max(tau - 0.045 - 0.03*aB.x, 0.0);
            vec3 q1 = aA.xyz*sp*(1.0-exp(-kd*t1))/kd + vec3(0.0,-5.5,0.0)*t1*t1;
            vec3 q0 = aA.xyz*sp*(1.0-exp(-kd*t0))/kd + vec3(0.0,-5.5,0.0)*t0*t0;
            float z1 = uCamZ - q1.z, z0 = uCamZ - q0.z;
            if(z1 < 0.6 || z0 < 0.6){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
            float f = 1.9;
            p1 = uBurstC + q1.xy*f/z1; p0 = uBurstC + q0.xy*f/z0;
            float k = tau/life; float fl = 0.6+0.4*sin(uT*70.0+aC.w*50.0);
            float fade = (1.0 - smoothstep(0.55,1.6,k));
            col = vec4(heatColor(aB.z, clamp(k*0.9,0.0,1.0)), 1.0) * fade * fl * 4.0;
            width = 0.0012*aB.y * clamp(42.0/z1, 0.8, 9.0);
            vSoft = clamp((9.0/z1 - 0.3), 0.0, 1.0); // near-camera sparks go soft / out of focus
            col *= mix(1.0, 0.45, vSoft);
          } else if(kind < 2.5){ // rain & stray embers streaking as the camera whips upward
            if(uRainAmt <= 0.001){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
            vec2 v = uRainV * aB.x * (0.5+aA.z);
            vec2 base = vec2(aA.x*ASP*1.3 - ASP*0.65, aA.y*1.4 - 0.7) + v*(uT-124.0);
            base = vec2(mod(base.x + ASP*0.65, ASP*1.3) - ASP*0.65, mod(base.y + 0.7, 1.4) - 0.7);
            p1 = base; p0 = base - v*0.03;
            float ember = step(0.86, aB.z);
            col = mix(vec4(0.55,0.62,0.72,1.0)*0.28, vec4(1.0,0.45,0.12,1.0)*1.6, ember) * uRainAmt * aA.z;
            width = 0.0009*aB.y*(0.6+aA.z);
          } else { // smoke puffs
            float age = uT - aA.x; float life = aB.x*1.3;
            if(age < 0.0 || age > life){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
            vec2 hp = headAt(aA.x); vec2 v = uDrift + aA.yz*2.0;
            vec2 wob = vec2(sin(aA.x*23.0)*0.012 + sin(aA.x*9.0)*0.02, 0.0);
            p1 = hp + v*age + wob*age*4.0; p0 = p1 - vec2(0.0,0.001);
            float k = age/life;
            col = vec4(0.62,0.44,0.36,1.0) * 0.085 * sin(3.14159*sqrt(k)) ;
            width = (0.008 + 0.03*k)*aB.y; vSoft = 1.0;
          }
          vec2 d = p1 - p0; float len = length(d); vec2 dir = len > 1e-6 ? d/len : vec2(0.0,1.0); vec2 nrm = vec2(-dir.y, dir.x);
          vec2 pos = mix(p0, p1, position.x*0.5+0.5) + dir*position.x*width + nrm*position.y*width;
          vQ = vec2(position.x*(len*0.5+width)/width, position.y); vCol = col; vQ.x = position.x;
          gl_Position = vec4(pos.x/ASP*2.0, pos.y*2.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying vec4 vCol; varying float vSoft;
        void main(){
          float across = 1.0 - abs(vQ.y); float along = smoothstep(-1.0, 0.6, vQ.x) * smoothstep(1.0, 0.85, vQ.x); // bright head, fading tail
          float a = mix(pow(across, 1.5), across*across*(3.0-2.0*across), vSoft);
          if(vSoft > 0.99){ float r = length(vQ); a = exp(-r*r*3.0)*step(r,1.0); along = 1.0; }
          gl_FragColor = vec4(vCol.rgb * a * along, 1.0);
        }`,
    });
    ptsMat.uniforms.uHeadKeys.value = [124.0, 124.08, 124.21, 124.29, 124.42, 124.50, 124.58, 124.71, 124.79, 124.92, 125.04].map((tt) => { const p = rocketScreenPos(tt); return new THREE.Vector3(tt, p[0], p[1]); });
    pts = new THREE.Mesh(g, ptsMat); pts.frustumCulled = false;
    // rocket head glow sprite
    scene = new THREE.Scene(); scene.add(pts);
    cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // --- overlay canvas for wordmark + logo (crisp vector drawing) ---
    cvs = document.createElement('canvas'); cvs.width = ctx.W; cvs.height = ctx.H; cvs.style.cssText = 'position:absolute;left:0;top:0;';
    ctx.overlay.appendChild(cvs); c2d = cvs.getContext('2d');
    c2d.font = `700 ${FONT_PX}px Manrope`;
    letters = []; let x = 0;
    for (let k = 0; k < WORD.length; k++) { const wPrev = c2d.measureText(WORD.slice(0, k)).width; letters.push({ ch: WORD[k], x: wPrev }); }
    this._wordW = c2d.measureText(WORD).width;
  },

  update(ctx, t, frame) {
    c2d.clearRect(0, 0, ctx.W, ctx.H);
    if (frame < 3025) return;
    c2d.fillStyle = '#000'; c2d.fillRect(0, 0, ctx.W, ctx.H);
    if (frame < 3064) {
      c2d.font = `700 ${FONT_PX}px Manrope`; c2d.fillStyle = '#fff'; c2d.textBaseline = 'alphabetic';
      c2d.letterSpacing = '-3.5px';
      const off = SLIDE(frame);
      for (let k = 0; k < letters.length; k++) if (frame >= APPEAR[k] && frame < VANISH[k]) c2d.fillText(letters[k].ch, WORD_LEFT + off + letters[k].x - 3.5 * k, BASELINE);
    } else {
      const s = (frame - 3064) / FPS;
      const scale = 0.50 + 0.38 * (1 - Math.exp(-s * 13)) + 0.12 * ease.outCubic(clamp(s / 0.9));
      const twist = -1.9 * Math.exp(-s * 9.5);
      const rot = -0.75 * Math.exp(-s * 6.0);
      drawLogo(c2d, 960, 529, 106.5 * scale, rot, twist, 1);
    }
  },

  render(ctx, t, target) {
    const u = bgMat.uniforms, pu = ptsMat.uniforms;
    const tau = t - ROCKET_BURST_T;
    const head = rocketScreenPos(Math.min(t, ROCKET_BURST_T));
    // after the burst the camera re-centres on the bloom and pushes through it
    const bc = [lerp(head[0], 0.5, smoothstep(0, 0.5, tau)), lerp(head[1], 0.5, smoothstep(0, 0.5, tau))];
    u.uT.value = t; u.uHead.value.set(tau > 0 ? bc[0] : head[0], tau > 0 ? bc[1] : head[1]);
    u.uFlash.value = tau < 0 ? 0.04 * smoothstep(-0.9, 0, tau) : Math.exp(-tau * 11) * 1.25;
    u.uBurst.value = tau < 0 ? 0 : smoothstep(0, 0.12, tau) * (1 - smoothstep(0.75, 1.05, tau));
    u.uPush.value = tau < 0 ? 0 : ease.inQuad(clamp(tau / 1.0));
    u.uBlack.value = t >= T_CUT ? 1 : 0;
    ctx.pass(bgMat, target);
    if (t >= T_CUT) return;
    pu.uT.value = t;
    pu.uBurstC.value.set((bc[0] - 0.5) * 16 / 9, 0.5 - bc[1]);
    pu.uCamZ.value = tau < 0 ? 120 : lerp(120, -6, Math.pow(clamp(tau / 1.02), 1.35));
    // sparks left behind fall away below the head: camera climb speed decays as the rocket slows
    const climb = tween(t, 124.0, 125.0, 0.95, 0.32, ease.outQuad);
    pu.uDrift.value.set(-0.035, -climb);
    const whip = 1 - smoothstep(124.15, 124.95, t);
    pu.uRainV.value.set(-0.55 - 1.2 * whip, -0.9 - 3.4 * whip);
    pu.uRainAmt.value = (0.25 + 0.75 * whip) * (1 - smoothstep(125.0, 125.15, t));
    const r = ctx.renderer; const pa = r.autoClear; r.autoClear = false; r.setRenderTarget(target); r.render(scene, cam); r.autoClear = pa;
    // rocket head: tiny hot core (bloom does the rest)
    if (tau < 0) { /* drawn by trail particles' youngest sparks + flash term */ }
  },

  mblur(t) { return t < T_CUT ? { samples: t > ROCKET_BURST_T ? 10 : 6, shutter: 0.6 } : null; },
  post(t) {
    if (t >= T_CUT) return {};
    return { bloom: { strength: 0.9, threshold: 0.75, radius: 0.72, knee: 0.4 }, tonemap: 'acesfast', exposure: 1.0, vignette: 0.35, grain: 0.035 };
  },
};
