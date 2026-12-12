// Layered paper-cut ocean diorama used by the hook (dive) and danger (repair
// ship) beats: sky backdrop, scalloped wave bands, canyon walls that frame
// the water column, seabed ridges and drifting "marine snow".
import * as THREE from 'three';
import { PAL, col, rng, fbm1, clamp, lerp, glow } from './util.js';
import { cutout, shapeFromPoints, paperMat, cloudShape } from './paper.js';

const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function buildOcean(o = {}) {
  const seaY = o.seaY ?? 0;
  const depth = o.depth ?? 24;
  const bottomY = seaY - depth;
  const seed = o.seed ?? 11;
  const W = o.width ?? 64;
  const group = new THREE.Group();
  const anim = [];

  // ---- backdrop: sky above, water column gradient below -------------------
  {
    const top = seaY + 26, bot = bottomY - 10;
    const geo = new THREE.PlaneGeometry(W + 30, top - bot, 1, 160);
    geo.translate(0, (top + bot) / 2, 0);
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const cSkyTop = col(o.skyTop ?? '#f6efdd'), cSky = col(o.sky ?? '#eee4cc');
    const w0 = col('#b9cac9'), w1 = col('#7d98a0'), w2 = col('#4a6975'), w3 = col('#34505b');
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > seaY) c.copy(cSky).lerp(cSkyTop, smooth(seaY, seaY + 9, y));
      else {
        const d = (seaY - y) / depth;
        if (d < 0.22) c.copy(w0).lerp(w1, smooth(0, 0.22, d));
        else if (d < 0.6) c.copy(w1).lerp(w2, smooth(0.22, 0.6, d));
        else c.copy(w2).lerp(w3, smooth(0.6, 1.0, d));
      }
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const m = new THREE.Mesh(geo, paperMat('#ffffff', { vertexColors: true }));
    m.position.z = -9;
    m.receiveShadow = true;
    group.add(m);
  }

  // ---- wave bands ----------------------------------------------------------
  const bandCols = ['#aabcbe', '#8da5ac', '#6f8993', '#587480', '#44606b', '#324c57'];
  const bandZ = [-6.4, -4.8, -3.2, -1.6, 0.0, 1.6];
  const bands = [];
  for (let i = 0; i < 6; i++) {
    const lam = 1.9 + i * 0.42, amp = 0.26 + i * 0.045, ph = i * 1.37 + seed;
    const nz = fbm1(seed * 13 + i * 7, 2);
    const top = seaY + 0.55 - i * 0.4;
    const pts = [];
    for (let x = -W / 2; x <= W / 2 + 1e-6; x += 0.06) {
      const s = Math.pow(Math.abs(Math.sin((Math.PI * x) / lam + ph)), 0.8);
      pts.push([x, top + amp * s * (0.78 + 0.22 * nz(x * 0.35))]);
    }
    const h = i === 5 ? 2.5 : 3.2;
    for (let x = W / 2; x >= -W / 2 - 1e-6; x -= 0.25) pts.push([x, top - h + 0.32 * nz(x * 0.22 + 40)]);
    const m = cutout(shapeFromPoints(pts), { color: bandCols[i], z: bandZ[i], depth: 0.06 });
    group.add(m);
    bands.push(m);
    const dir = i % 2 ? 1 : -1;
    anim.push((t) => {
      m.position.x = dir * (0.38 * Math.sin(t * 0.9 + i * 1.1) + 0.12 * t);
      m.position.y = 0.07 * Math.sin(t * 1.3 + i * 0.8);
    });
  }

  // ---- canyon walls --------------------------------------------------------
  const wallSpec = [
    { z: 2.3, open: 7.5, amp: 1.0, top: '#2b424c', bot: '#121d23' },
    { z: 0.7, open: 7.9, amp: 1.25, top: '#36505b', bot: '#18272f' },
    { z: -1.3, open: 8.4, amp: 1.5, top: '#456069', bot: '#1f323b' },
    { z: -3.4, open: 9.0, amp: 1.8, top: '#56717a', bot: '#283e47' },
  ];
  if (o.walls !== false) {
    wallSpec.forEach((s, j) => {
      for (const side of [-1, 1]) {
        const nz = fbm1(seed * 31 + j * 17 + (side > 0 ? 5 : 0), 3);
        const top = seaY - 2.2 - j * 0.3, bot = bottomY - 9;
        const pts = [];
        for (let y = top; y >= bot; y -= 0.09) {
          const taper = 7 * (1 - smooth(top - 4.5, top, y)) ;
          const x = s.open + s.amp * nz(y * 0.28) + 0.25 * nz(y * 1.1 + 9) + 7 * smooth(top - 4.5, top, y) + 0 * taper;
          pts.push([side * x, y]);
        }
        pts.push([side * (W / 2 + 6), bot]);
        pts.push([side * (W / 2 + 6), top]);
        const cTop = col(s.top), cBot = col(s.bot);
        const m = cutout(shapeFromPoints(pts), {
          z: s.z, depth: 0.07,
          colorFn: (x, y, c) => c.copy(cTop).lerp(cBot, smooth(0.0, 0.85, (seaY - y) / depth)),
        });
        group.add(m);
      }
    });
  }

  // ---- seabed ridges -------------------------------------------------------
  const ridgeSpec = [
    { z: -4.6, base: 3.0, amp: 1.1, f: 0.16, color: '#3b5661' },
    { z: -1.0, base: 1.7, amp: 0.7, f: 0.21, color: '#263b44' },
    { z: 2.9, base: 0.2, amp: 0.8, f: 0.3, color: '#10191e' },
  ];
  const ridgeFns = [];
  ridgeSpec.forEach((s, j) => {
    const nz = fbm1(seed * 53 + j * 23, 3);
    const fn = (x) => bottomY + s.base + s.amp * nz(x * s.f) + 0.12 * nz(x * 0.9 + 3);
    ridgeFns.push(fn);
    const pts = [];
    for (let x = -W / 2 - 4; x <= W / 2 + 4; x += 0.1) pts.push([x, fn(x)]);
    pts.push([W / 2 + 4, bottomY - 10]);
    pts.push([-W / 2 - 4, bottomY - 10]);
    const m = cutout(shapeFromPoints(pts), { color: s.color, z: s.z, depth: 0.08 });
    group.add(m);
  });

  // ---- marine snow ---------------------------------------------------------
  {
    const r = rng(seed * 97);
    const N = o.snow ?? 300;
    const geo = new THREE.CircleGeometry(1, 8);
    const mat = new THREE.MeshBasicMaterial({ color: col('#e8e2cf'), transparent: true, opacity: 0.34, depthWrite: false });
    const inst = new THREE.InstancedMesh(geo, mat, N);
    const P = Array.from({ length: N }, () => ({
      x: (r() - 0.5) * 30, y: seaY - 1.5 - r() * (depth + 1), z: -7.5 + r() * 11, s: 0.015 + r() * 0.035, ph: r() * 6.28, sp: 0.1 + r() * 0.2,
    }));
    const m4 = new THREE.Matrix4();
    anim.push((t) => {
      for (let i = 0; i < N; i++) {
        const p = P[i];
        m4.makeScale(p.s, p.s, p.s);
        m4.setPosition(p.x + 0.25 * Math.sin(t * 0.5 + p.ph), p.y + t * p.sp * 0.6, p.z);
        inst.setMatrixAt(i, m4);
      }
      inst.instanceMatrix.needsUpdate = true;
    });
    inst.frustumCulled = false;
    group.add(inst);
  }

  // ---- translucent light shafts below the surface --------------------------
  {
    const r = rng(seed * 7 + 3);
    const tex = (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 256;
      const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
      const gx = g.createLinearGradient(0, 0, 64, 0);
      gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.3, 'rgba(0,0,0,0)'); gx.addColorStop(0.7, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, 64, 256);
      return new THREE.CanvasTexture(c);
    })();
    for (let i = 0; i < 5; i++) {
      const w = 1.2 + r() * 1.8, h = Math.min(depth * 0.62, 12) * (0.7 + r() * 0.3);
      const geo = new THREE.PlaneGeometry(w, h);
      geo.translate(0, -h / 2, 0);
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.1, depthWrite: false, color: col('#e9f0e6'), blending: THREE.AdditiveBlending });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(-7 + i * 3.6 + r() * 1.5, seaY - 1.2, -7 + r() * 3);
      const base = 0.16 + r() * 0.12;
      m.rotation.z = base;
      anim.push((t) => { m.rotation.z = base + 0.03 * Math.sin(t * 0.6 + i); mat.opacity = 0.085 + 0.03 * Math.sin(t * 0.9 + i * 2.0); });
      group.add(m);
    }
  }

  return {
    group, seaY, bottomY, depth, bands,
    ridge: ridgeFns, ridgeZ: ridgeSpec.map((s) => s.z + 0.08),
    update(t) { for (const f of anim) f(t); },
  };
}

// thread a paper mobile hangs from
export function thread(x, yTop, yBot, z, color = '#5b564d', rad = 0.012) {
  const geo = new THREE.CylinderGeometry(rad, rad, yTop - yBot, 5);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col(color) }));
  m.position.set(x, (yTop + yBot) / 2, z);
  return m;
}

// a cloud cut-out hanging on a thread; returns a group pivoting at the top
export function hangingCloud(x, y, z, w, h, seed, color = '#fbf6ea', threadRad = 0.012) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y + 30, z);
  const c = cutout(cloudShape(w, h, seed), { color, depth: 0.06 });
  c.position.set(0, -30, 0);
  pivot.add(c);
  pivot.add(thread(-w * 0.22, 0, -30 + h * 0.55, 0.03, '#5b564d', threadRad));
  pivot.add(thread(w * 0.2, 0, -30 + h * 0.5, 0.03, '#5b564d', threadRad));
  pivot.userData.sway = (t, k = 1) => { pivot.rotation.z = 0.0035 * k * Math.sin(t * 0.9 + seed * 1.7); };
  return pivot;
}

// Glowing data cable: dark jacket + an emissive strand with travelling pulses.
// uv.x runs along the tube; uHead reveals it; pulses are HDR so they bloom.
export function fibreMaterial(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uHead: { value: 1 }, uTail: { value: 0 }, uLen: { value: o.len ?? 10 },
      uBase: { value: glow(o.base ?? '#f0a63a', o.baseK ?? 1.5) }, uHot: { value: glow(o.hot ?? '#ffd58a', o.hotK ?? 7) },
      uSpeed: { value: o.speed ?? 6 }, uSpacing: { value: o.spacing ?? 5 }, uPulseLen: { value: o.pulseLen ?? 0.9 },
      uGain: { value: 1 }, uPhase: { value: o.phase ?? 0 }, uCut: { value: 2.0 }, uHeadGlow: { value: o.headGlow ?? 1 },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uHead, uTail, uLen, uSpeed, uSpacing, uPulseLen, uGain, uPhase, uCut, uHeadGlow;
      uniform vec3 uBase, uHot; varying vec2 vUv;
      void main(){
        if (vUv.x > uHead || vUv.x < uTail || vUv.x > uCut) discard;
        float s = vUv.x * uLen;
        float ph = fract((s - uTime * uSpeed) / uSpacing + uPhase);
        float pulse = smoothstep(1.0 - uPulseLen / uSpacing, 1.0, ph) ;
        pulse = pulse * pulse;
        float head = uHeadGlow * smoothstep(uHead - 0.9 / uLen, uHead, vUv.x) * step(uHead, 0.9999);
        vec3 c = uBase + uHot * max(pulse, head);
        gl_FragColor = vec4(c * uGain, 1.0);
      }`,
    transparent: false,
  });
}
