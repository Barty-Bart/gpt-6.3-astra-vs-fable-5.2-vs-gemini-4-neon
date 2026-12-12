// Humpback (GLB modelled in Blender, see blender/whale_model.py) + its two looks (wet photoreal / engraved
// illustration) + pose choreography, plus the small leaping fish.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLSL, clamp, lerp, smoothstep, ease, track, rng } from '../../core/util.js';
import { SKY_GLSL, waveHeight } from './sea.js';
import { DEG, L, B, SUN } from './consts.js';

const BEND_GLSL = /* glsl */ `
uniform vec3 uBend; // x: tail vertical curl, y: head curl, z: lateral (yaw) curl
vec3 bendPos(vec3 p, inout vec3 n){
  float s = 0.5 - p.x;
  float dt = max(s - 0.38, 0.0), dh = max(0.30 - s, 0.0), df = max(s - 0.86, 0.0);
  float fy = uBend.x*dt*dt + uBend.y*dh*dh + uBend.x*2.2*df*df;
  float dfy = 2.0*uBend.x*dt - 2.0*uBend.y*dh + 4.4*uBend.x*df;     // d/ds
  float fz = uBend.z*dt*dt; float dfz = 2.0*uBend.z*dt;
  p.y += fy; p.z += fz;
  n = normalize(vec3(n.x + dfy*n.y + dfz*n.z, n.y, n.z));
  return p;
}`;

// ------------------------------------------------------------------ photoreal wet whale ---------------
function surfaceMaterial(shared, isFin) {
  return new THREE.ShaderMaterial({
    side: isFin ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: { ...shared, uBend: { value: new THREE.Vector3() }, uWet: { value: 0 }, uFin: { value: isFin ? 1 : 0 }, uSubmerge: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec2 uv1; varying vec2 vUv; varying vec2 vUv2; varying vec3 vW; varying vec3 vN; varying vec3 vL;
      ${BEND_GLSL}
      void main(){ vUv = uv; vUv2 = uv1; vec3 n = normal; vec3 p = bendPos(position, n); vL = p;
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec2 vUv2; varying vec3 vW; varying vec3 vN; varying vec3 vL;
      uniform float uWet; uniform float uFin; uniform float uSubmerge;
      ${SKY_GLSL}
      void main(){
        vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vW);
        float s = vUv.x; float th = vUv.y*6.28318;
        // ---- albedo: slate-black back, pale pleated throat, blotchy boundary, pale mottled flippers ----
        vec3 dark = vec3(0.010, 0.012, 0.016), pale = vec3(0.36, 0.40, 0.46);
        vec3 alb; float furrow = 0.0;
        if(uFin < 0.5){
          float n1 = fbmL(vec2(s*22.0, vUv.y*9.0)), n2 = fbmL(vec2(s*70.0, vUv.y*30.0) + 3.0);
          float vent = smoothstep(0.05, -0.30, cos(th) + (n1-0.5)*0.9 + (n2-0.5)*0.3);
          vent *= smoothstep(0.66, 0.50, s + (n1-0.5)*0.2);                           // dark rear half
          vent = max(vent, smoothstep(0.62, 0.70, n1)*smoothstep(0.3,-0.1,cos(th))*0.7); // stray pale patches low on the flank
          float patch2 = smoothstep(0.52, 0.60, fbmL(vec2(s*9.0, vUv.y*5.0)+8.0)) * smoothstep(0.18, 0.40, s) ; // dark saddle patches reaching down
          vent *= 1.0 - 0.75*patch2*smoothstep(-0.75, -0.2, cos(th));
          alb = mix(dark, pale, vent);
          furrow = pow(0.5 + 0.5*cos(6.28318*vUv2.x), 5.0) * vUv2.y;
          alb *= 1.0 - 0.72*furrow;
          // barnacle / scar speckle on chin and lips
          float sp = smoothstep(0.80, 0.86, vnoise(vec2(s*260.0, vUv.y*110.0))) * smoothstep(0.20, 0.02, s);
          alb = mix(alb, vec3(0.50,0.50,0.48), sp*0.8);
          alb = mix(alb, pale*1.1, smoothstep(0.985, 1.0, s) * 0.0);
        } else {
          float n1 = fbmL(vUv*vec2(10.0, 4.0) + 2.0), n2 = fbmL(vUv*vec2(46.0, 18.0));
          float pl = smoothstep(0.30, 0.55, n1 + (n2-0.5)*0.4 + vUv.y*0.25);
          alb = mix(dark*2.0, pale*1.12, pl);
          alb = mix(alb, vec3(0.5), smoothstep(0.72,0.80,n2)*0.5);
        }
        // ---- lighting: low warm sun behind + sky dome, wet specular ----
        float nl = dot(N, uSunDir);
        vec3 sunC = vec3(1.0, 0.70, 0.40)*3.0;
        vec3 amb = skyColor(normalize(N*vec3(1.0,0.6,1.0) + vec3(0.0,0.55,0.0)), 0.0) * 0.55;
        vec3 col = alb * (amb + sunC*smoothstep(-0.05, 0.6, nl)*max(nl,0.0));
        vec3 R = reflect(-V, N); float F = 0.035 + 0.965*pow(1.0 - max(dot(N,V),0.0), 5.0);
        vec3 Rr = R; Rr.y = abs(Rr.y)*0.9 + 0.04;
        col += skyColor(normalize(Rr), 0.0) * F * (0.75 - 0.45*furrow);
        col += vec3(1.0,0.82,0.6) * pow(max(dot(R, uSunDir),0.0), 180.0) * 6.0;
        col += vec3(1.0,0.72,0.45) * pow(1.0 - max(dot(N,V),0.0), 3.0) * smoothstep(-0.3, 0.5, nl) * 0.55;  // back-lit rim
        // ---- white water sheeting down the body ----
        if(uWet > 0.001){
          float fall = uTime*5.5;
          float st = vnoise(vec2(vUv.y*70.0 + s*8.0, vW.y*1.1 + fall)) * 0.6 + vnoise(vec2(vUv.y*210.0, vW.y*3.0 + fall*1.6))*0.4;
          float low = exp(-max(vW.y, 0.0)*0.42);                  // most water near the surface line
          float sheet = smoothstep(0.62 - 0.45*low*uWet, 0.82 - 0.3*low*uWet, st) * uWet * (0.35 + 0.65*low);
          vec3 wc = vec3(0.50,0.57,0.68) + vec3(1.0,0.74,0.48)*smoothstep(-0.2,0.7,nl)*0.75 + vec3(0.6,0.5,0.4)*pow(1.0-max(dot(N,V),0.0),2.0)*0.6;
          col = mix(col, wc, sheet*0.85);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// ------------------------------------------------------------------ engraved-illustration whale -------
export function illusMaterial(isFin) {
  return new THREE.ShaderMaterial({
    side: isFin ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uBend: { value: new THREE.Vector3() }, uFin: { value: isFin ? 1 : 0 }, uHaze: { value: 0 }, uHazeCol: { value: new THREE.Color(0x1a4d99) },
      uSoft: { value: 0 }, uLightDir: { value: new THREE.Vector3(0.25, 1, 0.35).normalize() }, uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec2 uv1; varying vec2 vUv; varying vec2 vUv2; varying vec3 vW; varying vec3 vN; varying vec3 vVN;
      ${BEND_GLSL}
      void main(){ vUv = uv; vUv2 = uv1; vec3 n = normal; vec3 p = bendPos(position, n);
        vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * n); vVN = normalize(mat3(viewMatrix) * vN);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; varying vec2 vUv2; varying vec3 vW; varying vec3 vN; varying vec3 vVN;
      uniform float uFin; uniform float uHaze; uniform vec3 uHazeCol; uniform float uSoft; uniform vec3 uLightDir; uniform float uTime;
      ${GLSL.hash}
      ${GLSL.noise}
      void main(){
        vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
        vec3 V = normalize(cameraPosition - vW);
        float s = vUv.x; float th = vUv.y*6.28318;
        vec3 ink = vec3(0.004, 0.014, 0.060), navy = vec3(0.016, 0.048, 0.175), blue = vec3(0.045, 0.125, 0.36), cream = vec3(0.87, 0.70, 0.40), cream2 = vec3(0.95, 0.83, 0.56);
        float lit = dot(N, uLightDir);
        vec2 sp = gl_FragCoord.xy;
        float stip = hash12(floor(sp/2.0));                               // print stipple
        float hatch = 0.5 + 0.5*sin((sp.x*0.35 + sp.y)*1.15);              // diagonal engraving hatch
        vec3 col;
        if(uFin < 0.5){
          float n1 = fbm(vec2(s*16.0, vUv.y*7.0)), n2 = vnoise(vec2(s*90.0, vUv.y*36.0));
          // cream underside with ragged, blotchy edge (hard, posterised)
          float edge = cos(th) + (n1-0.5)*1.15 + (n2-0.5)*0.35;
          float vent = step(edge, -0.34) * step(s + (n1-0.5)*0.25, 0.60);
          vent = max(vent, step(0.69, n1) * step(cos(th), 0.15) * step(0.5, s) * step(s, 0.93));   // pale islands toward the tail stock
          vent = max(vent, step(0.985, s) * step(n1, 0.62));                                    // fluke blades mostly pale
          // ink blots eating into the cream
          vent *= 1.0 - step(0.80, n2 + (n1-0.5)*0.6) * step(-0.75, cos(th));
          // two-tone back
          float tone = lit + (stip-0.5)*0.5*(1.0-uSoft) + (n1-0.5)*0.35;
          vec3 back = mix(ink, navy, step(-0.35, tone));
          back = mix(back, blue, step(0.42, tone) * mix(step(0.35, hatch), 1.0, uSoft));
          back = mix(back, ink, step(0.86, n2) * (1.0-uSoft) * 0.8);                             // speckle
          // throat-groove engraving on the cream
          float gl = abs(fract(vUv2.x) - 0.5)*2.0;
          float line = step(gl, 0.30) * step(0.25, vUv2.y);
          vec3 belly = mix(cream, cream2, step(0.2, lit + (stip-0.5)*0.3));
          belly = mix(belly, navy, line);
          belly = mix(belly, navy, step(vUv2.y, 0.25) * step(0.45, hatch) * step(lit, -0.55) * 0.0);
          col = mix(back, belly, vent);
          // tubercle knobs & chin: pale rimmed dots
          float knob = step(0.83, vnoise(vec2(s*300.0, vUv.y*120.0))) * step(s, 0.16) * (1.0-vent);
          col = mix(col, cream, knob*step(0.1, lit)*0.9);
        } else {
          float n1 = fbm(vUv*vec2(9.0, 3.0) + 4.0), n2 = vnoise(vUv*vec2(60.0, 16.0));
          float dk = step(0.60, n1*0.6 + n2*0.5 + (1.0-vUv.y)*0.22 - 0.05) * step(vUv.y, 0.55);   // dark dots along the leading edge
          col = mix(mix(cream, cream2, step(0.0, lit)), navy, dk);
          col = mix(col, navy, step(vUv.x, 0.06 + n1*0.06));
        }
        // top rim light (cream) — strong in the soft painted variant
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5) * smoothstep(0.1, 0.7, N.y);
        col = mix(col, mix(blue*1.6, cream2, uSoft), step(0.55 - 0.25*uSoft, rim) * mix(0.55, 0.95, uSoft));
        col = mix(col, uHazeCol, uHaze);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// ------------------------------------------------------------------ pose tracks (surface) -------------
const aAlpha = track([[55.25, 8], [55.6, 9, ease.linear], [56.0, 12, ease.linear], [56.5, 18, ease.linear], [56.9, 28, ease.linear], [57.2, 45, ease.linear], [57.4, 58, ease.linear], [57.6, 75, ease.linear], [57.75, 86, ease.linear], [57.9, 95, ease.linear], [58.2, 100, ease.linear], [58.6, 100, ease.linear]]);
const aD = track([[55.25, -7.6], [55.6, -4.2, ease.linear], [56.0, -1.1, ease.outQuad], [56.5, 1.7, ease.outQuad], [56.9, 2.5, ease.outQuad], [57.2, 2.3, ease.linear], [57.4, 2.2, ease.linear], [57.6, 2.0, ease.linear], [57.75, 1.8, ease.linear], [57.9, 1.6, ease.linear], [58.2, 1.4, ease.linear], [58.6, 1.2, ease.linear]]);
const aBx = track([[55.25, 1.1], [56.5, 1.05, ease.linear], [56.9, 0.9, ease.linear], [57.2, 0.5, ease.linear], [57.4, -0.3, ease.linear], [57.6, -1.2, ease.linear], [57.75, -2.0, ease.linear], [57.9, -2.4, ease.linear], [58.2, -2.8, ease.linear], [58.6, -3.0, ease.linear]]);
const aYoff = track([[57.2, 0], [57.4, -0.2, ease.linear], [57.6, -0.3, ease.linear], [57.75, -0.5, ease.linear], [57.9, -1.0, ease.linear], [58.2, -2.2, ease.linear], [58.6, -4.2, ease.linear]]);
const aRho = track([[55.25, 55], [56.5, 42, ease.linear], [57.2, 22, ease.linear], [57.6, 4, ease.linear], [58.2, -6, ease.linear]]);
const aSpread = track([[55.25, 12], [56.5, 22, ease.inQuad], [56.9, 68, ease.inOutQuad], [57.15, 96, ease.outQuad], [57.6, 104], [58.0, 92], [58.5, 60]]);
const smooth3 = (f, t, h = 0.05) => (f(t - h) + 2 * f(t) + f(t + h)) / 4;
const T_LOG = 58.7;       // from here the whale is "logging" at the surface (shot D)
const logY = track([[58.7, -3.0], [59.0, -1.5], [59.5, -0.38, ease.outCubic], [60.6, -0.30], [61.0, -0.55], [61.4, -1.4]]);

const _a = new THREE.Vector3(), _e = new THREE.Vector3(), _d = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3(0, 1, 0);
const H_FALL = new THREE.Vector3(-1, 0, 0.16).normalize();

/** world pose of the whale on the surface half of the scene: {pos, quat, spread(deg), bend:[tail,head,yaw]} */
export function surfacePose(t, out = {}) {
  out.pos = out.pos || new THREE.Vector3(); out.quat = out.quat || new THREE.Quaternion();
  if (t < T_LOG) {
    const al = smooth3(aAlpha, t) * DEG, d = smooth3(aD, t), rho = aRho(t) * DEG;
    _a.copy(_up).multiplyScalar(Math.cos(al)).addScaledVector(H_FALL, Math.sin(al)).normalize();
    out.pos.set(smooth3(aBx, t), aYoff(t), B.z).addScaledVector(_a, d);
    _e.set(0, 0, -1).addScaledVector(_a, -_a.z * -1 * -1); // (0,0,-1) minus its projection on a
    _e.set(0, 0, -1); _e.addScaledVector(_a, -_e.dot(_a)).normalize();
    _d.copy(_e).applyAxisAngle(_a, rho);
    _z.crossVectors(_a, _d).normalize();
    _m.makeBasis(_a, _d, _z); out.quat.setFromRotationMatrix(_m);
    out.spread = aSpread(t);
    out.bend = [0.9 * smoothstep(55.3, 56.6, t) - 2.2 * smoothstep(56.9, 57.7, t) , -0.6 * smoothstep(56.8, 57.6, t), 0];
    out.wet = smoothstep(55.3, 55.6, t) * (1 - 0.55 * smoothstep(57.0, 57.9, t));
  } else {
    _a.set(-0.80, 0.035, -0.60).normalize();
    const roll = (4 * Math.sin((t - 59) * 1.3) + 5) * DEG;
    _e.copy(_up).addScaledVector(_a, -_up.dot(_a)).normalize();
    _d.copy(_e).applyAxisAngle(_a, roll);
    _z.crossVectors(_a, _d).normalize();
    _m.makeBasis(_a, _d, _z); out.quat.setFromRotationMatrix(_m);
    out.pos.set(2.6, logY(t), 2.2).addScaledVector(_a, 1.1 * (t - 59.5));
    out.pos.y += 0.5 * waveHeight(out.pos.x, out.pos.z, t);
    out.spread = 20;
    out.bend = [0.5 * Math.sin((t - 59) * 1.1), 0.1, 0];
    out.wet = 0.25;
  }
  return out;
}
/** blowhole world position at time t (for the spout) */
export function blowholeAt(t, v = new THREE.Vector3()) {
  const p = surfacePose(t);
  return v.set(0.335, 0.052, 0).multiplyScalar(L).applyQuaternion(p.quat).add(p.pos);
}

export async function loadWhale(ctx, shared) {
  const gltf = await new GLTFLoader().loadAsync('/assets/whale/humpback.glb');
  const geo = {};
  const rest = {};
  gltf.scene.traverse((o) => { if (o.isMesh) { geo[o.name] = o.geometry; rest[o.name] = o.position.clone(); } });
  for (const g of Object.values(geo)) { if (!g.attributes.uv1 && g.attributes.uv) g.setAttribute('uv1', g.attributes.uv); }

  /** build one whale instance with a given material factory */
  function instance(makeMat) {
    const root = new THREE.Group();
    const body = new THREE.Mesh(geo.WhaleBody, makeMat(false)); body.frustumCulled = false; root.add(body);
    const fins = ['PecL', 'PecR'].map((n) => {
      const pivot = new THREE.Group(); pivot.position.copy(rest[n]);
      const m = new THREE.Mesh(geo[n], makeMat(true)); m.frustumCulled = false; pivot.add(m); root.add(pivot);
      return { pivot, mesh: m, side: Math.sign(rest[n].z) };
    });
    root.scale.setScalar(L);
    const inst = {
      root, body, fins,
      mats: [body.material, fins[0].mesh.material, fins[1].mesh.material],
      /** spread: deg outwards from hanging straight down; sweep: deg back toward the tail; twist: deg about span */
      setFins(spreadL, spreadR, sweep = 20, twist = 0) {
        for (const f of fins) {
          const sp = (f.side < 0 ? spreadL : spreadR) * DEG;
          // Rx(±spread) * Rz(-sweep) * Ry(twist)
          f.pivot.rotation.order = 'XZY';
          f.pivot.rotation.set(f.side < 0 ? sp : -sp, twist * DEG * (f.side < 0 ? 1 : -1), -sweep * DEG);
        }
      },
      setBend(tail, head = 0, yaw = 0) { inst.body.material.uniforms.uBend.value.set(tail, head, yaw); },
    };
    return inst;
  }

  const surf = instance((isFin) => surfaceMaterial(shared, isFin));
  const pose = {};
  const api = {
    root: surf.root, pos: surf.root.position, surf, instance, geo, rest,
    poseSurface(t) {
      surfacePose(t, pose);
      surf.root.position.copy(pose.pos); surf.root.quaternion.copy(pose.quat);
      surf.setFins(pose.spread, pose.spread, lerp(35, 8, smoothstep(20, 80, pose.spread)), 0);
      surf.setBend(pose.bend[0], pose.bend[1], pose.bend[2]);
      for (const m of surf.mats) m.uniforms.uWet.value = pose.wet;
      surf.root.updateMatrixWorld(true);
    },
  };
  return api;
}

// ------------------------------------------------------------------ leaping fish ----------------------
// [t0, x0, z0, vx, vy, vz, length]  (ballistic arcs; they leap roughly along the camera's heading)
export const FISH = [
  [54.42, -3.6, 37.2, 4.6, 5.9, -12.5, 1.15],   // the big one that crosses right in front of the lens
  [54.28, -5.5, 30.0, 2.2, 4.6, -6.0, 0.8],
  [54.50, -1.5, 22.0, 1.8, 4.2, -4.0, 0.75],
  [54.60, -9.0, 20.0, 2.6, 4.9, -3.0, 0.8],
  [54.95, 1.5, 14.0, 2.4, 4.4, -2.0, 0.7],
  [55.05, -7.0, 12.0, 1.6, 4.3, -2.5, 0.75],
  [54.20, -3.0, 40.5, 1.0, 3.6, -9.0, 0.6],
];
export function fishState(f, t) {
  const tau = t - f[0]; const air = (2 * f[4]) / 9.81;
  if (tau < -0.02 || tau > air + 0.02) return null;
  return { x: f[1] + f[3] * tau, y: f[4] * tau - 4.905 * tau * tau - 0.05, z: f[2] + f[5] * tau, vx: f[3], vy: f[4] - 9.81 * tau, vz: f[5], tau, air };
}
export function makeFish(ctx, shared) {
  // spindle body + forked tail + fins, built procedurally
  const N = 24, M = 14; const pos = [], idx = [];
  const rad = (u) => 0.105 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.72)), 0.85) * (1 - 0.35 * u) + 0.004;
  for (let i = 0; i <= N; i++) { const u = i / N; for (let j = 0; j < M; j++) { const a = (j / M) * Math.PI * 2; pos.push(0.5 - u, Math.cos(a) * rad(u) * 1.15, Math.sin(a) * rad(u) * 0.72); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M, c = (i + 1) * M + (j + 1) % M, d = (i + 1) * M + j; idx.push(a, b, c, a, c, d); }
  const tri = (p) => { const b = pos.length / 3; pos.push(...p); idx.push(b, b + 1, b + 2, b, b + 2, b + 1); };
  tri([-0.47, 0, 0, -0.66, 0.17, 0, -0.56, 0, 0]); tri([-0.47, 0, 0, -0.56, 0, 0, -0.66, -0.17, 0]);   // tail fork
  tri([0.08, 0.10, 0, -0.10, 0.20, 0, -0.14, 0.09, 0]);                                                // dorsal
  tri([0.16, -0.05, 0.06, -0.02, -0.10, 0.20, 0.02, -0.06, 0.06]); tri([0.16, -0.05, -0.06, 0.02, -0.06, -0.06, -0.02, -0.10, -0.20]); // pectorals
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared },
    vertexShader: `varying vec3 vN; varying vec3 vW; varying vec3 vL; void main(){ vL = position; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */ `varying vec3 vN; varying vec3 vW; varying vec3 vL;
      ${SKY_GLSL}
      void main(){ vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N; vec3 V = normalize(cameraPosition - vW);
        vec3 alb = mix(vec3(0.42,0.50,0.56), vec3(0.03,0.07,0.12), smoothstep(0.0, 0.07, vL.y));        // silver belly, steel-blue back
        float nl = max(dot(N, uSunDir), 0.0);
        vec3 col = alb*(skyColor(normalize(N+vec3(0.0,0.6,0.0)),0.0)*0.7 + vec3(1.0,0.7,0.4)*2.4*nl);
        float F = 0.06 + 0.94*pow(1.0-max(dot(N,V),0.0), 4.0); vec3 R = reflect(-V,N); R.y = abs(R.y);
        col += skyColor(R, 0.0)*F*0.8 + vec3(1.0,0.85,0.6)*pow(max(dot(R,uSunDir),0.0), 60.0)*3.0;
        gl_FragColor = vec4(col, 1.0); }`,
  });
  const root = new THREE.Group();
  const meshes = FISH.map((f) => { const m = new THREE.Mesh(g, mat); m.scale.setScalar(f[6]); m.frustumCulled = false; root.add(m); return m; });
  const dir = new THREE.Vector3(), xAxis = new THREE.Vector3(1, 0, 0);
  return {
    root,
    update(t) {
      FISH.forEach((f, i) => {
        const st = fishState(f, t); const m = meshes[i];
        if (!st) { m.visible = false; return; }
        m.visible = true; m.position.set(st.x, st.y + waveHeight(f[1], f[2], f[0]) * 0.6, st.z);
        dir.set(st.vx, st.vy, st.vz).normalize(); m.quaternion.setFromUnitVectors(xAxis, dir);
        m.rotateX(0.5 * Math.sin(i * 2.1) + 0.35);                    // body roll, flashing the silver flank
        m.rotateY(0.25 * Math.sin(t * 38 + i));                       // tail wriggle
      });
    },
  };
}
