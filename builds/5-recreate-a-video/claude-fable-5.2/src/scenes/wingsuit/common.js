// Shared procedural building blocks for the wingsuit worlds: night sky dome, instanced window-lit towers,
// far hillside city lights, small utility geometry helpers. Everything is generated in code.
import * as THREE from 'three';
import { GLSL, rng } from '../../core/util.js';

export const FOG = new THREE.Color(0x0b1526);

// ---------------------------------------------------------------- sky dome (moonlit night clouds)
export function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { uT: { value: 0 }, uWarm: { value: 1 }, uBright: { value: 1 } },
    vertexShader: `varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      varying vec3 vD; uniform float uT; uniform float uWarm; uniform float uBright;
      ${GLSL.hash} ${GLSL.noise}
      void main(){
        vec3 d = normalize(vD);
        float el = d.y;
        // planar cloud deck projection
        vec2 p = d.xz/(abs(d.y)+0.22)*1.4 + vec2(uT*0.006, 0.0);
        float n = fbm(p*1.3); float n2 = fbm(p*3.1 + 7.0);
        float cl = smoothstep(0.38, 0.75, n*0.75 + n2*0.35);
        float lit = smoothstep(0.45, 0.9, fbm(p*0.8 + 3.0)); // moonlit patches
        vec3 base = mix(vec3(0.010,0.018,0.036), vec3(0.004,0.008,0.018), smoothstep(0.0,0.7,el));
        vec3 cloud = mix(vec3(0.018,0.030,0.055), vec3(0.16,0.25,0.42), lit*lit) * (0.6+0.6*n2);
        vec3 col = mix(base, cloud, cl*smoothstep(-0.02,0.12,el));
        // warm city glow near the horizon on one side
        float az = atan(d.x, -d.z);
        col += vec3(0.10,0.050,0.022)*uWarm*exp(-abs(el)*5.0)*(0.35+0.65*smoothstep(0.2,-1.4,az));
        col += vec3(0.02,0.035,0.06)*exp(-abs(el)*9.0);
        gl_FragColor = vec4(col*uBright, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat); m.frustumCulled = false; m.renderOrder = -10;
  return m;
}

// ---------------------------------------------------------------- instanced towers with procedural lit windows
export function makeTowerMaterial({ cellW = 3.4, cellH = 3.8, lit = 0.42, warm = 0.35, gain = 1.6, roof = [0.035, 0.04, 0.05], wall = [0.012, 0.016, 0.024], fogDensity = 0.0009, terracotta = 0 } = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { uCell: { value: new THREE.Vector2(cellW, cellH) }, uLit: { value: lit }, uWarm: { value: warm }, uGain: { value: gain }, uRoof: { value: new THREE.Vector3(...roof) }, uWall: { value: new THREE.Vector3(...wall) },
      uFog: { value: new THREE.Vector3(FOG.r, FOG.g, FOG.b) }, uFogD: { value: fogDensity }, uTerra: { value: terracotta }, uAmb: { value: 1 } },
    vertexShader: `
      attribute float aSeed;
      varying vec3 vPos; varying vec3 vN; varying vec3 vWN; varying vec3 vW; varying float vSeed; varying vec3 vSize;
      void main(){
        vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vPos = position*sc; vSize = sc; vN = normal; vSeed = aSeed;
        vWN = normalize(mat3(instanceMatrix)*normal);
        vec4 w = modelMatrix*instanceMatrix*vec4(position,1.0); vW = w.xyz;
        gl_Position = projectionMatrix*viewMatrix*w;
      }`,
    fragmentShader: `
      uniform vec2 uCell; uniform float uLit; uniform float uWarm; uniform float uGain; uniform vec3 uRoof; uniform vec3 uWall; uniform vec3 uFog; uniform float uFogD; uniform float uTerra; uniform float uAmb;
      varying vec3 vPos; varying vec3 vN; varying vec3 vWN; varying vec3 vW; varying float vSeed; varying vec3 vSize;
      ${GLSL.hash}
      void main(){
        vec3 col; float dist = length(vW - cameraPosition);
        if(vN.y > 0.5){ // roof
          vec2 q = vPos.xz; vec2 c = floor(q/7.0); float h = hash12(c + vSeed*17.0);
          vec2 f = fract(q/7.0);
          float blk = step(0.72, h)*step(0.15,f.x)*step(f.x,0.85)*step(0.15,f.y)*step(f.y,0.85);
          col = uRoof*(0.7+0.6*hash12(c+3.0)) + blk*vec3(0.03,0.035,0.04);
          vec2 e = (vSize.xz*0.5 - abs(q)); float edge = 1.0 - smoothstep(0.0, 1.2, min(e.x,e.y));
          col += edge*vec3(0.02,0.025,0.03);
          col = mix(col, vec3(0.20,0.075,0.045)*(0.6+0.5*h), uTerra*step(fract(vSeed*7.3),0.75));
          col += step(0.985, hash12(c+vSeed))*vec3(1.2,0.1,0.05)*step(length(f-0.5),0.12); // red beacon
        } else {
          float face = abs(vN.x) > 0.5 ? 1.0 : 0.0;
          vec2 uv = face > 0.5 ? vec2(vPos.z, vPos.y) : vec2(vPos.x, vPos.y);
          uv.y += vSize.y*0.5; uv.x += 100.0;
          vec2 g = uv/uCell; vec2 cell = floor(g); vec2 f = fract(g);
          float h = hash12(cell + vSeed*37.0 + face*13.0 + sign(vN.x+vN.z)*5.0);
          float floorOn = step(hash11(cell.y*1.31 + vSeed*91.0), 0.10);
          float on = max(step(1.0-uLit, h), floorOn*step(0.25,h));
          float win = smoothstep(0.08,0.14,f.x)*smoothstep(0.92,0.86,f.x)*smoothstep(0.16,0.22,f.y)*smoothstep(0.88,0.82,f.y);
          float hw = hash11(h*91.7+vSeed);
          vec3 wc = mix(vec3(1.0,0.70,0.38), vec3(0.72,0.86,1.0), step(uWarm, hw));
          wc = mix(wc, vec3(1.0,0.86,0.66), step(0.8,hash11(h*33.1)));
          float inten = 0.35 + 1.3*hash11(h*17.3);
          vec3 detail = uWall*(0.6+0.8*f.y) + win*(on*wc*inten*uGain + (1.0-on)*vec3(0.012,0.02,0.035)*(0.5+f.y));
          vec3 avg = uWall + 0.55*(uLit+0.07)*mix(vec3(1.0,0.70,0.38), vec3(0.72,0.86,1.0), 1.0-uWarm)*uGain*0.9;
          vec2 fw = fwidth(g); float aa = clamp(1.3 - max(fw.x,fw.y)*1.6, 0.0, 1.0);
          col = mix(avg, detail, aa);
          float nl = max(dot(vWN, normalize(vec3(-0.4,0.5,0.75))),0.0);
          col += uWall*nl*1.5;
        }
        col *= uAmb;
        float fg = 1.0 - exp(-dist*uFogD);
        col = mix(col, uFog, fg);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

/** list = [{x,y,z,w,h,d,rot,seed}] with (x,z) centre, y = base height */
export function makeTowers(list, material) {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const seeds = new Float32Array(list.length);
  const mesh = new THREE.InstancedMesh(geo, material, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  list.forEach((b, i) => {
    e.set(0, b.rot || 0, 0); q.setFromEuler(e); s.set(b.w, b.h, b.d); p.set(b.x, (b.y || 0) + b.h / 2, b.z);
    m.compose(p, q, s); mesh.setMatrixAt(i, m); seeds[i] = b.seed ?? (i * 0.6180339) % 1;
  });
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));
  mesh.instanceMatrix.needsUpdate = true; mesh.frustumCulled = false;
  return mesh;
}

// ---------------------------------------------------------------- point lights field (far city / bokeh dots)
export function makeLightPoints(pts, { size = 3.0, gain = 1.0, attenuate = false } = {}) {
  // pts: Float32Array [x,y,z, r,g,b, size] * n
  const n = pts.length / 7; const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set(pts.subarray(i * 7, i * 7 + 3), i * 3); col.set(pts.subarray(i * 7 + 3, i * 7 + 6), i * 3); sz[i] = pts[i * 7 + 6]; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uSize: { value: size }, uGain: { value: gain }, uAtt: { value: attenuate ? 1 : 0 }, uFogD: { value: 0.00012 }, uT: { value: 0 } },
    vertexShader: `attribute float aSize; attribute vec3 color; varying vec3 vC; uniform float uSize; uniform float uAtt; uniform float uGain; uniform float uFogD; uniform float uT;
      void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*mv; float d = -mv.z;
        float s = uSize*aSize; if(uAtt>0.5) s = max(s*600.0/d, 1.2);
        float tw = 0.8+0.2*sin(uT*3.0+position.x*0.37+position.z*0.21);
        gl_PointSize = s; vC = color*uGain*tw*exp(-d*uFogD); }`,
    fragmentShader: `varying vec3 vC; void main(){ vec2 q = gl_PointCoord-0.5; float r = length(q)*2.0; float a = smoothstep(1.0,0.2,r); gl_FragColor = vec4(vC*a, 1.0); }`,
  });
  const p = new THREE.Points(g, mat); p.frustumCulled = false; return p;
}

/** distant hills ring + scattered warm city lights on their slopes */
export function makeHills({ radius = 3600, seed = 5, height = 520, lights = 5000, arc = [0, Math.PI * 2], lightColor = [1.0, 0.78, 0.5] } = {}) {
  const R = rng(seed); const group = new THREE.Group();
  const seg = 160; const pos = [], idx = [];
  const hAt = (a) => height * (0.35 + 0.35 * Math.sin(a * 3.0 + 1.0) + 0.2 * Math.sin(a * 7.0 + 2.3) + 0.12 * Math.sin(a * 17.0)) ;
  for (let i = 0; i <= seg; i++) {
    const a = arc[0] + (arc[1] - arc[0]) * i / seg; const h = Math.max(40, hAt(a));
    const x = Math.sin(a) * radius, z = -Math.cos(a) * radius;
    pos.push(x, -5, z, x * 1.08, h, z * 1.08);
    if (i < seg) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const hill = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x070c16, side: THREE.DoubleSide, fog: false })); hill.frustumCulled = false; group.add(hill);
  const arr = new Float32Array(lights * 7);
  for (let i = 0; i < lights; i++) {
    const a = arc[0] + (arc[1] - arc[0]) * R(); const h = Math.max(40, hAt(a));
    const up = Math.pow(R(), 1.7); const rr = radius * (1 - 0.25 * R() * (1 - up)) * (1 + 0.08 * up);
    const cl = R(); const c = cl < 0.7 ? lightColor : cl < 0.9 ? [0.85, 0.9, 1.0] : [1.0, 0.4, 0.2];
    const b = 0.4 + 1.2 * R();
    arr.set([Math.sin(a) * rr, 4 + up * h * 0.8, -Math.cos(a) * rr, c[0] * b, c[1] * b, c[2] * b, 0.6 + R() * 1.2], i * 7);
  }
  group.add(makeLightPoints(arr, { size: 3.2, gain: 1.0 }));
  return group;
}

// thin emissive ribbon through a list of points (camera-independent, two crossed quads so it is visible from any side)
export function ribbonGeometry(paths, width) {
  const pos = [], idx = []; let base = 0;
  const up = new THREE.Vector3(), t = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3();
  for (const pts of paths) {
    for (let cross = 0; cross < 2; cross++) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        t.subVectors(b, a).normalize(); up.set(0, 1, 0); if (Math.abs(t.y) > 0.9) up.set(1, 0, 0);
        n1.crossVectors(t, up).normalize(); n2.crossVectors(t, n1).normalize();
        const n = cross ? n2 : n1; const p = pts[i];
        pos.push(p.x + n.x * width / 2, p.y + n.y * width / 2, p.z + n.z * width / 2, p.x - n.x * width / 2, p.y - n.y * width / 2, p.z - n.z * width / 2);
        if (i < pts.length - 1) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      base += pts.length * 2;
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}

export function emissive(color, gain = 1, opts = {}) {
  const c = new THREE.Color(color); c.multiplyScalar(gain);
  return new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, fog: true, ...opts });
}
