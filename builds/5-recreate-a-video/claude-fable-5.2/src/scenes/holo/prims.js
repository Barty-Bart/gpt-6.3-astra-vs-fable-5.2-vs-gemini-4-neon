// Hologram-world primitives for the `holo` scene: wireframe line buffers, screen-space fat ribbons with
// draw-on reveal + travelling light pulses, glint points, grid-surface ("solid wireframe") material, hull loft,
// and canvas text sprites. Everything is static geometry animated purely through a uTime uniform.
import * as THREE from 'three';
import { GLSL } from '../../core/util.js';

export const lin = (hex) => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };

// ------------------------------------------------------------------------------------------- lines
export class LineBuf {
  constructor() { this.p = []; this.c = []; this.m = null; }
  setMatrix(m) { this.m = m; return this; }
  _v(v) { if (!this.m) return v; const q = new THREE.Vector3(v[0], v[1], v[2]).applyMatrix4(this.m); return [q.x, q.y, q.z]; }
  seg(a, b, col = 1) {
    a = this._v(a); b = this._v(b);
    const c = typeof col === 'number' ? [col, col, col] : col;
    this.p.push(a[0], a[1], a[2], b[0], b[1], b[2]); this.c.push(c[0], c[1], c[2], c[0], c[1], c[2]);
  }
  poly(pts, col = 1, closed = false) { for (let i = 0; i + 1 < pts.length; i++) this.seg(pts[i], pts[i + 1], col); if (closed) this.seg(pts[pts.length - 1], pts[0], col); }
  box(cx, cy, cz, sx, sy, sz, col = 1) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const P = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
    [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([a, b]) => this.seg(P[a], P[b], col));
  }
  /** rectangular tube beam between two points (4 parallel chords) — reads as lattice steel */
  beam(a, b, w = 0.5, col = 1) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    const u = Math.abs(d.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const s = new THREE.Vector3().crossVectors(d, u).normalize().multiplyScalar(w), t = new THREE.Vector3().crossVectors(d, s).normalize().multiplyScalar(w);
    for (const [i, j] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) {
      const o = [s.x * i + t.x * j, s.y * i + t.y * j, s.z * i + t.z * j];
      this.seg([a[0] + o[0], a[1] + o[1], a[2] + o[2]], [b[0] + o[0], b[1] + o[1], b[2] + o[2]], col);
    }
  }
  build(opts = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const mat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: opts.depthTest ?? true,
      uniforms: { uOpacity: { value: 1 }, uColor: { value: opts.color || lin(0x6fa8dc) }, uFog: { value: opts.fog ?? 0.0012 }, uExplode: { value: 0 }, uNear: { value: opts.nearBoost ?? 0 } },
      vertexShader: /* glsl */ `attribute vec3 color; varying vec3 vC; varying float vF; uniform float uFog; uniform float uExplode; uniform float uNear;
        ${GLSL.hash}
        void main(){ vec3 p = position;
          if(uExplode > 0.0){ vec3 h = hash33(floor(position*0.35)+3.0)-0.5; p += (h*vec3(1.0,0.2,1.0) + vec3(0.0,0.55,0.0)) * uExplode * 26.0; }
          vec4 mv = modelViewMatrix*vec4(p,1.0); gl_Position = projectionMatrix*mv; float d = -mv.z;
          vF = exp(-d*uFog) * (1.0 + uNear*smoothstep(160.0, 20.0, d)); vC = color; }`,
      fragmentShader: /* glsl */ `varying vec3 vC; varying float vF; uniform vec3 uColor; uniform float uOpacity; void main(){ gl_FragColor = vec4(uColor*vC*vF*uOpacity, 1.0); }`,
    });
    const mesh = new THREE.LineSegments(g, mat); mesh.frustumCulled = false; return mesh;
  }
}

// ------------------------------------------------------------------------------------------- ribbons
// Polylines expanded in screen space. Per-ribbon: width(px), colour, reveal window [t0,t1] (draw-on along its length),
// fade-out window [o0,o1], travelling pulses.
export class RibbonBatch {
  constructor() { this.pos = []; this.prev = []; this.next = []; this.side = []; this.u = []; this.col = []; this.tt = []; this.misc = []; this.idx = []; this.n = 0; }
  add(pts, { width = 2, color = [1, 1, 1], t0 = -1, t1 = -0.5, o0 = 1e6, o1 = 1e6 + 1, seed = 0, pulses = 0, glow = 1 } = {}) {
    const n = pts.length; if (n < 2) return;
    const len = [0]; for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
    const L = len[n - 1] || 1;
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      for (const s of [-1, 1]) {
        this.pos.push(p[0], p[1], p[2]); this.prev.push(a[0], a[1], a[2]); this.next.push(b[0], b[1], b[2]);
        this.side.push(s, width); this.u.push(len[i] / L, L); this.col.push(color[0], color[1], color[2], glow); this.tt.push(t0, t1, o0, o1); this.misc.push(seed, pulses);
      }
      if (i < n - 1) { const k = this.n + i * 2; this.idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    this.n += n * 2;
  }
  build({ atten = 0, refDist = 100, depthTest = false } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aPrev', new THREE.Float32BufferAttribute(this.prev, 3));
    g.setAttribute('aNext', new THREE.Float32BufferAttribute(this.next, 3));
    g.setAttribute('aSide', new THREE.Float32BufferAttribute(this.side, 2));
    g.setAttribute('aU', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 4));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(this.tt, 4));
    g.setAttribute('aMisc', new THREE.Float32BufferAttribute(this.misc, 2));
    g.setIndex(this.idx);
    const mat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uRes: { value: new THREE.Vector2(1920, 1080) }, uAtten: { value: atten }, uRefDist: { value: refDist }, uPulse: { value: 1 }, uYScale: { value: 1 }, uWidth: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute vec3 aPrev; attribute vec3 aNext; attribute vec2 aSide; attribute vec2 aU; attribute vec4 aCol; attribute vec4 aT; attribute vec2 aMisc;
        uniform vec2 uRes; uniform float uAtten; uniform float uRefDist; uniform float uYScale; uniform float uWidth;
        varying float vSide; varying vec2 vU; varying vec4 vCol; varying vec4 vT; varying vec2 vMisc; varying float vW;
        void main(){
          vec3 s = vec3(1.0, uYScale, 1.0);
          vec4 c = projectionMatrix*modelViewMatrix*vec4(position*s,1.0);
          vec4 p = projectionMatrix*modelViewMatrix*vec4(aPrev*s,1.0);
          vec4 n = projectionMatrix*modelViewMatrix*vec4(aNext*s,1.0);
          if(c.w < 0.5){ gl_Position = vec4(0.0,0.0,2.0,1.0); return; }
          vec2 sc = c.xy/c.w*uRes*0.5; vec2 sp = p.w > 0.5 ? p.xy/p.w*uRes*0.5 : sc; vec2 sn = n.w > 0.5 ? n.xy/n.w*uRes*0.5 : sc;
          vec2 d = sn - sp; float l = length(d); vec2 dir = l > 1e-4 ? d/l : vec2(1.0,0.0); vec2 nrm = vec2(-dir.y, dir.x);
          float w = aSide.y * uWidth * mix(1.0, clamp(uRefDist/c.w, 0.25, 5.0), uAtten);
          w = max(w, 1.2);
          c.xy += nrm*aSide.x*w/uRes*2.0*c.w;
          gl_Position = c; vSide = aSide.x; vU = aU; vCol = aCol; vT = aT; vMisc = aMisc; vW = w;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uOpacity; uniform float uPulse;
        varying float vSide; varying vec2 vU; varying vec4 vCol; varying vec4 vT; varying vec2 vMisc; varying float vW;
        void main(){
          float prog = clamp((uTime - vT.x)/max(vT.y - vT.x, 1e-4), 0.0, 1.0);
          if(vU.x > prog) discard;
          float fade = 1.0 - smoothstep(vT.z, vT.w, uTime);
          if(fade <= 0.0) discard;
          float d = abs(vSide);
          float core = smoothstep(0.42, 0.12, d);
          float glow = exp(-d*d*5.0)*0.30*vCol.a;
          float L = vU.y;
          float head = prog < 0.999 ? exp(-pow((prog - vU.x)*L/ (0.012*L + 1.5), 2.0)) : 0.0;
          float pulse = 0.0;
          if(vMisc.y > 0.0){ float np = vMisc.y; float ph = fract(vU.x*np - uTime*0.22*np/max(L*0.01,0.4)*0.35 + vMisc.x);
            float w = 0.035*np; pulse = exp(-pow((ph-0.5)/w, 2.0)); }
          float ends = smoothstep(0.0, 0.015, vU.x) * (prog >= 0.999 ? smoothstep(1.0, 0.985, vU.x) : 1.0);
          vec3 col = vCol.rgb * (core + glow) * (1.0 + head*2.5 + pulse*2.2*uPulse) * ends;
          col += vec3(1.0)* head * core * 0.6;
          gl_FragColor = vec4(col*fade*uOpacity, 1.0);
        }`,
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
  }
}

// ------------------------------------------------------------------------------------------- glints
export class PointBatch {
  constructor() { this.pos = []; this.a = []; this.col = []; this.tt = []; }
  /** size in px at refDist; star: 0 soft dot, 1 four-ray glint */
  add(p, { size = 20, color = [1, 1, 1], star = 0, t0 = -1, t1 = -0.5, o0 = 1e6, o1 = 1e6 + 1, phase = 0, twinkle = 0.25 } = {}) {
    this.pos.push(p[0], p[1], p[2]); this.a.push(size, star, phase, twinkle); this.col.push(color[0], color[1], color[2]); this.tt.push(t0, t1, o0, o1);
  }
  build({ atten = 1, refDist = 200, maxSize = 220 } = {}) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('aA', new THREE.Float32BufferAttribute(this.a, 4));
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(this.tt, 4));
    const mat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
      uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uAtten: { value: atten }, uRefDist: { value: refDist }, uMax: { value: maxSize }, uYScale: { value: 1 } },
      vertexShader: /* glsl */ `attribute vec4 aA; attribute vec3 aCol; attribute vec4 aT; uniform float uTime; uniform float uAtten; uniform float uRefDist; uniform float uMax; uniform float uYScale;
        varying vec3 vCol; varying float vStar; varying float vI;
        void main(){ vec4 mv = modelViewMatrix*vec4(position*vec3(1.0,uYScale,1.0),1.0); gl_Position = projectionMatrix*mv;
          float a = smoothstep(aT.x, aT.y, uTime) * (1.0 - smoothstep(aT.z, aT.w, uTime));
          float pop = 1.0 + 0.8*exp(-max(uTime - aT.y, 0.0)*6.0)*step(aT.x, uTime);
          float tw = 1.0 + aA.w*sin(uTime*(2.2+fract(aA.z*7.13)*2.5) + aA.z*40.0);
          gl_PointSize = min(uMax, aA.x * mix(1.0, uRefDist/max(-mv.z,1.0), uAtten) * pop);
          vCol = aCol; vStar = aA.y; vI = a*tw; if(a <= 0.0) gl_Position = vec4(0.0,0.0,2.0,1.0); }`,
      fragmentShader: /* glsl */ `varying vec3 vCol; varying float vStar; varying float vI; uniform float uOpacity;
        void main(){ vec2 q = gl_PointCoord*2.0-1.0; float r = length(q); if(r > 1.0) discard;
          float core = exp(-r*r*90.0)*2.6; float halo = exp(-r*r*9.0)*0.45 + exp(-r*3.2)*0.10;
          float rays = (exp(-abs(q.x)*38.0)*exp(-abs(q.y)*3.4) + exp(-abs(q.y)*38.0)*exp(-abs(q.x)*3.4))*0.9
                     + (exp(-abs(q.x+q.y)*30.0) + exp(-abs(q.x-q.y)*30.0))*exp(-r*5.5)*0.35;
          float i = core + halo*mix(0.55,1.0,vStar) + rays*vStar; i *= smoothstep(1.0, 0.7, r);
          gl_FragColor = vec4(mix(vCol, vec3(1.0), clamp(core*0.35,0.0,0.8))*i*vI*uOpacity, 1.0); }`,
    });
    const m = new THREE.Points(g, mat); m.frustumCulled = false; return m;
  }
}

// ------------------------------------------------------------------------------------------- grid surfaces
// "Solid wireframe": surfaces whose only visible shading is anti-aliased grid lines at integer cell coordinates
// plus a faint translucent fill. Drawn after a depth pre-pass so hidden lines are removed.
const GRID_FRAG = /* glsl */ `
  varying vec2 vUvc; varying vec3 vCol; varying float vFill; varying float vFog; varying float vTop;
  uniform float uOpacity; uniform float uLine;
  void main(){
    vec2 fw = fwidth(vUvc); vec2 d = abs(fract(vUvc - 0.5) - 0.5)/max(fw, 1e-5);
    float line = 1.0 - smoothstep(0.35, 1.25, min(d.x, d.y));
    float dens = max(fw.x, fw.y);
    line = mix(line, 0.33, smoothstep(0.25, 0.7, dens));
    float i = line*uLine + vFill*(1.0 + vTop*1.4);
    gl_FragColor = vec4(vCol*i*vFog*uOpacity, 1.0);
  }`;
const GRID_VERT_COMMON = /* glsl */ `
  varying vec2 vUvc; varying vec3 vCol; varying float vFill; varying float vFog; varying float vTop;
  uniform float uFog; uniform float uExplode; uniform float uNear;
  ${GLSL.hash}
`;
export function gridBoxMaterial({ depthOnly = false, fog = 0.0012, depthTest = true } = {}) {
  return new THREE.ShaderMaterial({
    transparent: !depthOnly, blending: depthOnly ? THREE.NoBlending : THREE.AdditiveBlending, depthWrite: depthOnly, depthTest, colorWrite: !depthOnly,
    depthFunc: THREE.LessEqualDepth, polygonOffset: depthOnly, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    uniforms: { uOpacity: { value: 1 }, uLine: { value: 1 }, uFog: { value: fog }, uExplode: { value: 0 }, uNear: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; attribute vec3 aGrid;
      ${GRID_VERT_COMMON}
      void main(){
        vec3 an = abs(normal);
        vUvc = an.x > 0.5 ? uv*aGrid.zy : (an.y > 0.5 ? uv*aGrid.xz : uv*aGrid.xy);
        vec4 wp = modelMatrix*instanceMatrix*vec4(position,1.0);
        if(uExplode > 0.0){ vec3 c = (modelMatrix*instanceMatrix*vec4(0.0,0.0,0.0,1.0)).xyz; vec3 h = hash33(c*0.37+1.7)-0.5;
          wp.xyz += (h*vec3(1.4,0.3,1.4) + vec3(0.0,0.6,0.0)) * uExplode * 30.0 * (0.4+hash13(c*0.11)); }
        vec4 mv = viewMatrix*wp; gl_Position = projectionMatrix*mv; float dd = -mv.z;
        vCol = aCol.rgb; vFill = aCol.a; vFog = exp(-dd*uFog) * (1.0 + uNear*smoothstep(160.0, 20.0, dd)); vTop = step(0.5, normal.y);
      }`,
    fragmentShader: depthOnly ? `void main(){ gl_FragColor = vec4(0.0); }` : GRID_FRAG,
  });
}
/** non-instanced variant: geometry carries uv already in cell units; uniform colour */
export function gridMeshMaterial({ depthOnly = false, fog = 0.0012, color = lin(0x7fb4e6), fill = 0.04 } = {}) {
  return new THREE.ShaderMaterial({
    transparent: !depthOnly, blending: depthOnly ? THREE.NoBlending : THREE.AdditiveBlending, depthWrite: depthOnly, depthTest: true, colorWrite: !depthOnly, side: THREE.DoubleSide,
    depthFunc: THREE.LessEqualDepth, polygonOffset: depthOnly, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    uniforms: { uOpacity: { value: 1 }, uLine: { value: 1 }, uFog: { value: fog }, uExplode: { value: 0 }, uNear: { value: 0 }, uColor: { value: color }, uFill: { value: fill } },
    vertexShader: /* glsl */ `
      uniform vec3 uColor; uniform float uFill;
      ${GRID_VERT_COMMON}
      void main(){ vUvc = uv; vec4 wp = modelMatrix*vec4(position,1.0);
        if(uExplode > 0.0){ vec3 h = hash33(floor(wp.xyz*0.2)+5.0)-0.5; wp.xyz += (h*vec3(1.2,0.3,1.2) + vec3(0.0,0.5,0.0))*uExplode*24.0; }
        vec4 mv = viewMatrix*wp; gl_Position = projectionMatrix*mv; float dd = -mv.z;
        vCol = uColor; vFill = uFill; vFog = exp(-dd*uFog) * (1.0 + uNear*smoothstep(160.0, 20.0, dd)); vTop = 0.0; }`,
    fragmentShader: depthOnly ? `void main(){ gl_FragColor = vec4(0.0); }` : GRID_FRAG,
  });
}

/** Accumulates instanced grid boxes. */
export class BoxBatch {
  constructor() { this.m = []; this.col = []; this.grid = []; this.n = 0; this._mat = new THREE.Matrix4(); }
  add(cx, cy, cz, sx, sy, sz, { color = [0.45, 0.68, 0.95], fill = 0.05, grid = [1, 1, 1], rotY = 0, parent = null } = {}) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(cx, cy, cz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotY), new THREE.Vector3(sx, sy, sz));
    if (parent) m.premultiply(parent);
    this.m.push(m); this.col.push(color[0], color[1], color[2], fill); this.grid.push(grid[0], grid[1], grid[2]); this.n++;
  }
  build(opts = {}) {
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(this.col), 4));
    geo.setAttribute('aGrid', new THREE.InstancedBufferAttribute(new Float32Array(this.grid), 3));
    const mk = (mat) => { const im = new THREE.InstancedMesh(geo, mat, this.n); this.m.forEach((m, i) => im.setMatrixAt(i, m)); im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; return im; };
    const color = mk(gridBoxMaterial({ fog: opts.fog, depthTest: opts.depthTest ?? true }));
    const depth = opts.noDepth ? null : mk(gridBoxMaterial({ depthOnly: true }));
    return { color, depth };
  }
}

/** Lofted ship hull (length L along +x from stern to bow, beam B, depth D). UVs are in grid-cell units. */
export function hullGeometry(L, B, D, cell = 1.6, matrices = [new THREE.Matrix4()]) {
  const ns = 40, nl = 6, pos = [], uv = [], idx = [];
  const half = (s, y) => {
    let k = 1;
    if (s < 0.10) k = 0.72 + 0.28 * Math.sin((s / 0.10) * Math.PI / 2);
    if (s > 0.74) k = Math.pow(Math.max(0, Math.cos(((s - 0.74) / 0.26) * Math.PI / 2)), 0.62) * 0.98 + 0.02;
    const flare = 0.80 + 0.20 * (y / D) + (s > 0.74 ? 0.18 * (y / D) * (s - 0.74) / 0.26 : 0);
    return (B / 2) * k * Math.min(1, flare);
  };
  for (const M of matrices) {
    const base0 = pos.length / 3;
    const push = (x, y, z, u, v) => { const q = new THREE.Vector3(x, y, z).applyMatrix4(M); pos.push(q.x, q.y, q.z); uv.push(u, v); };
    for (const sgn of [-1, 1]) {
      const base = pos.length / 3;
      for (let i = 0; i <= ns; i++) for (let j = 0; j <= nl; j++) { const s = i / ns, y = (j / nl) * D; push(s * L, y, sgn * half(s, y), (s * L) / cell, y / cell); }
      for (let i = 0; i < ns; i++) for (let j = 0; j < nl; j++) { const a = base + i * (nl + 1) + j, b = a + nl + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    // deck
    const base = pos.length / 3;
    for (let i = 0; i <= ns; i++) { const s = i / ns, h = half(s, D); push(s * L, D, -h, (s * L) / cell, -h / cell); push(s * L, D, h, (s * L) / cell, h / cell); }
    for (let i = 0; i < ns; i++) { const a = base + i * 2; idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
    // transom
    const bt = pos.length / 3; const h0 = half(0, 0), h1 = half(0, D);
    push(0, 0, -h0, -h0 / cell, 0); push(0, 0, h0, h0 / cell, 0); push(0, D, -h1, -h1 / cell, D / cell); push(0, D, h1, h1 / cell, D / cell);
    idx.push(bt, bt + 1, bt + 2, bt + 1, bt + 3, bt + 2);
    void base0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}

// ------------------------------------------------------------------------------------------- text sprites
/** lines: [{text, font, color, ls(letter-spacing px), gap}] drawn left-aligned (or 'center'); returns Sprite sized so 1 canvas px = pxWorld units */
export function textSprite(lines, { pxWorld = 0.05, align = 'left', pad = 8, glow = 0.0 } = {}) {
  const c = document.createElement('canvas'); const x = c.getContext('2d');
  let w = 0, h = pad; const lay = [];
  for (const l of lines) { x.font = l.font; if ('letterSpacing' in x) x.letterSpacing = (l.ls || 0) + 'px'; const m = x.measureText(l.text); const size = parseFloat(l.font.match(/(\d+(\.\d+)?)px/)[1]);
    lay.push({ ...l, w: m.width, y: h + size * 0.82, size }); w = Math.max(w, m.width); h += size * 1.05 + (l.gap || 0); }
  c.width = Math.ceil(w + pad * 2); c.height = Math.ceil(h + pad);
  for (const l of lay) { x.font = l.font; if ('letterSpacing' in x) x.letterSpacing = (l.ls || 0) + 'px'; x.fillStyle = l.color; x.textBaseline = 'alphabetic';
    if (glow > 0) { x.shadowColor = l.color; x.shadowBlur = glow; }
    x.fillText(l.text, align === 'center' ? (c.width - l.w) / 2 : pad, l.y); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sp = new THREE.Sprite(mat); sp.scale.set(c.width * pxWorld, c.height * pxWorld, 1);
  sp.center.set(align === 'center' ? 0.5 : 0, 0.5); sp.userData.px = [c.width, c.height]; sp.frustumCulled = false; sp.renderOrder = 50;
  return sp;
}
