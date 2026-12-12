// Procedural container terminal ("port") world. Everything is built from instanced unit boxes plus a few
// merged quad meshes (ship hulls, tanks), all drawn with ONE shader that can render either the golden-hour
// "real" look or the blue x-ray / wireframe hologram look, switched per-fragment by a travelling scan front.
//
// World frame: +X runs along the quay (direction of travel), +Y up, +Z out over the water. Quay edge at z = 0,
// terminal deck at y = 3, water at y = 0. Units are metres.
import * as THREE from 'three';
import { rng, GLSL } from '../../core/util.js';

export const DECK_Y = 3;
const SUN_AZ = (37 * Math.PI) / 180, SUN_EL = (8.5 * Math.PI) / 180;
export const SUN_DIR = new THREE.Vector3(Math.cos(SUN_EL) * Math.cos(SUN_AZ), Math.sin(SUN_EL), Math.cos(SUN_EL) * Math.sin(SUN_AZ)).normalize();

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

// ------------------------------------------------------------------------------------------------ batches
class BoxBatch {
  constructor() { this.mats = []; this.cols = []; this.info = []; this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(); }
  /** axis-aligned (optionally yawed) box. kind: 0 generic, 1 container, 2 lamp (emissive), 3 lit-window building, 5 ground */
  add(cx, cy, cz, sx, sy, sz, col, kind = 0, rotY = 0, seed = 0) {
    this._e.set(0, rotY, 0); this._q.setFromEuler(this._e);
    this._m.compose(new THREE.Vector3(cx, cy, cz), this._q, new THREE.Vector3(sx, sy, sz));
    this.mats.push(...this._m.elements); this.cols.push(col[0], col[1], col[2]); this.info.push(kind, seed, 0, 0);
  }
  /** beam of square section `th` from point a to point b */
  beam(a, b, th, col, kind = 0, th2 = th) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
    const up = Math.abs(d.y / len) > 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const z = d.clone().normalize(), x = up.clone().cross(z).normalize(), y = z.clone().cross(x);
    const R = new THREE.Matrix4().makeBasis(x, y, z);
    this._m.copy(R).scale(new THREE.Vector3(th, th2, len)).setPosition(A.clone().add(B).multiplyScalar(0.5));
    this.mats.push(...this._m.elements); this.cols.push(col[0], col[1], col[2]); this.info.push(kind, 0, 0, 0);
  }
  build(material) {
    const g = new THREE.BoxGeometry(1, 1, 1);
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(this.info), 4));
    const n = this.mats.length / 16;
    const mesh = new THREE.InstancedMesh(g, material, n);
    mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(this.mats), 16);
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cols), 3);
    mesh.frustumCulled = false;
    mesh.count = n;
    return mesh;
  }
}

// quads with their own 0..1 uv so the edge-line shader draws a grid on curved hulls / tanks
class QuadBatch {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.info = []; this.idx = []; }
  quad(a, b, c, d, col, kind = 0) { // a,b,c,d counter-clockwise seen from outside
    const i = this.pos.length / 3;
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), C = new THREE.Vector3(...c);
    const n = B.clone().sub(A).cross(C.clone().sub(A)).normalize();
    for (const p of [a, b, c, d]) { this.pos.push(...p); this.nor.push(n.x, n.y, n.z); this.col.push(...col); this.info.push(kind, 0, 0, 0); }
    this.uv.push(0, 0, 1, 0, 1, 1, 0, 1); this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  build(material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aColor', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aInfo', new THREE.Float32BufferAttribute(this.info, 4));
    g.setIndex(this.idx);
    const m = new THREE.Mesh(g, material); m.frustumCulled = false; return m;
  }
}

// ------------------------------------------------------------------------------------------------ shader
const VERT = /* glsl */ `
attribute vec4 aInfo;
#ifdef MERGED
attribute vec3 aColor;
#endif
varying vec3 vWPos; varying vec3 vN; varying vec2 vUv; varying vec3 vCol; varying vec4 vInfo; varying vec3 vLocal; varying float vLongX;
void main(){
  mat4 M = modelMatrix;
  #ifdef USE_INSTANCING
    M = modelMatrix * instanceMatrix;
  #endif
  vec4 wp = M * vec4(position, 1.0);
  vWPos = wp.xyz; vN = normalize(mat3(M) * normal); vUv = uv; vInfo = aInfo;
  vec3 sc = vec3(length(M[0].xyz), length(M[1].xyz), length(M[2].xyz));
  vLocal = position * sc; vLongX = step(sc.z, sc.x);
  #ifdef MERGED
    vCol = aColor;
  #else
    #ifdef USE_INSTANCING_COLOR
      vCol = instanceColor;
    #else
      vCol = vec3(0.5);
    #endif
  #endif
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

const FRAG = /* glsl */ `
uniform vec3 uCam; uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uSkyAmb; uniform vec3 uGroundAmb;
uniform vec3 uFogCool; uniform vec3 uFogWarm; uniform float uFogK;
uniform vec3 uFrontO; uniform vec3 uFrontD; uniform float uFront; uniform float uFlashLen; uniform float uXrAll;
uniform vec3 uXFill; uniform vec3 uXEdge; uniform vec3 uXFog; uniform float uXFogK; uniform float uTime; uniform float uDissolve; uniform float uXGain;
varying vec3 vWPos; varying vec3 vN; varying vec2 vUv; varying vec3 vCol; varying vec4 vInfo; varying vec3 vLocal; varying float vLongX;
${GLSL.hash}
${GLSL.noise}
float lineAA(float coord, float width){ float fw = fwidth(coord); float d = abs(fract(coord - 0.5) - 0.5) / max(fw, 1e-6); return 1.0 - smoothstep(width, width + 1.0, d); }
void main(){
  float kind = vInfo.x; float seed = vInfo.y;
  vec3 N = normalize(vN); if(!gl_FrontFacing) N = -N;
  vec3 V = normalize(uCam - vWPos); float dist = length(uCam - vWPos);
  vec3 alb = vCol;
  float up = N.y * 0.5 + 0.5;
  float emis = 0.0; vec3 emisCol = vec3(1.0, 0.86, 0.62);
  float specMask = 0.35;
  // ---------- surface detail ----------
  if(kind > 0.5 && kind < 1.5){ // container: corrugated sides, slightly glossy roof
    float along = vLongX > 0.5 ? vLocal.x : vLocal.z;
    float cor = sin(along * 9.0);
    if(abs(N.y) < 0.5) alb *= 1.0 + 0.10 * cor * smoothstep(260.0, 40.0, dist);
    alb *= 0.62 + 0.22 * hash11(seed * 91.7);
    alb = mix(vec3(dot(alb, vec3(0.3, 0.5, 0.2))), alb, 0.80);
    specMask = 0.45;
  } else if(kind > 1.5 && kind < 2.5){ emis = 1.0; }
  else if(kind > 2.5 && kind < 3.5){ // lit-window buildings / ship superstructure
    vec2 g = vec2((abs(N.x) > 0.5 ? vLocal.z : vLocal.x), vLocal.y) / vec2(3.2, 3.4);
    vec2 cell = floor(g); vec2 f = fract(g);
    float win = step(0.22, f.x) * step(f.x, 0.78) * step(0.3, f.y) * step(f.y, 0.75) * step(abs(N.y), 0.5);
    float lit = step(0.72, hash12(cell + seed * 13.0));
    alb = mix(alb, alb * 0.35, win); emis = win * lit * 0.35;
  } else if(kind > 4.5 && kind < 5.5){ // terminal deck: asphalt + markings (world-space)
    vec2 p = vWPos.xz;
    float asphalt = 0.85 + 0.3 * fbm(p * 0.07) - 0.1 * vnoise(p * 1.7);
    float apron = smoothstep(-74.0, -70.0, p.y);
    alb = mix(vec3(0.050, 0.055, 0.064), vec3(0.105, 0.108, 0.112), apron) * asphalt;
    // lanes between stacks (every 30 m in z) with dashed centre lines, plus cross roads every 185 m in x
    float lz = abs(mod(p.y + 90.0 + 15.0, 30.0) - 15.0); // 0 at block centre, 15 in the lane centre
    float lane = smoothstep(9.2, 9.6, lz) * (1.0 - apron);
    float fade = smoothstep(900.0, 120.0, dist);
    float dash = step(0.5, fract(p.x / 9.0));
    float cl = (1.0 - smoothstep(0.12, 0.3, abs(lz - 15.0))) * dash + (1.0 - smoothstep(0.1, 0.25, abs(lz - 9.9)));
    float xr = mod(p.x + 1400.0 - 172.5, 185.0); float cross = 1.0 - smoothstep(0.15, 0.4, abs(xr - 3.0)); cross += 1.0 - smoothstep(0.15, 0.4, abs(xr - 22.0));
    float ap = (1.0 - smoothstep(0.15, 0.35, abs(mod(p.y, 12.0) - 6.0))) * apron * step(0.3, fract(p.x / 14.0));
    alb = mix(alb, vec3(0.42, 0.42, 0.40), clamp(cl * lane + cross * (1.0 - apron) * 0.7 + ap * 0.6, 0.0, 1.0) * fade * 0.8);
    alb *= mix(0.72, 1.0, lane + apron); // under the stacks it's darker
    specMask = 0.10;
  } else if(kind > 5.5 && kind < 6.5){ // far land: muted patchwork
    vec2 p = vWPos.xz;
    alb *= 0.75 + 0.5 * fbm(p * 0.012) ;
  }
  // ---------- golden-hour shading ----------
  float ndl = max(dot(N, uSun), 0.0);
  float hgt = vWPos.y;
  float ao = mix(0.50, 1.0, smoothstep(3.0, 18.0, hgt));
  float sunVis = max(smoothstep(6.0, 26.0, hgt), 0.0);
  sunVis = max(sunVis, step(0.5, N.y) * (0.35 + 0.65 * smoothstep(5.0, 15.0, hgt)));
  if(kind > 4.5) { // deck / land: long shadows of the stacks, streaks of low sunlight through the lanes
    float lz2 = abs(mod(vWPos.z + 90.0 + 15.0, 30.0) - 15.0);
    sunVis = 0.14 + 0.22 * smoothstep(-76.0, -68.0, vWPos.z) + 0.2 * smoothstep(12.5, 14.5, lz2) * vnoise(vWPos.xz * 0.02);
    if(kind > 5.5) sunVis = 0.8;
    ao = 0.9;
  }
  vec3 amb = mix(uGroundAmb, uSkyAmb, up);
  vec3 col = alb * (amb * ao + uSunCol * ndl * sunVis);
  vec3 H = normalize(uSun + V);
  float sp = pow(max(dot(N, H), 0.0), 48.0) * (0.3 + 0.7 * sunVis);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 5.0);
  col += uSunCol * sp * specMask * 1.3 + uSkyAmb * fres * 0.25 * specMask * up;
  col += emisCol * emis * 6.0;
  // warm aerial perspective, brighter toward the sun
  float f = 1.0 - exp(-dist * uFogK);
  float sunAmt = pow(max(dot(-V, uSun), 0.0), 5.0);
  vec3 fogC = mix(uFogCool, uFogWarm, sunAmt);
  col = mix(col, fogC, f);

  // ---------- x-ray hologram ----------
  float s = dot(vWPos - uFrontO, uFrontD);
  float wob = (vnoise(vWPos.xz * 0.05) - 0.5) * 14.0 + (hash11(seed * 7.1) - 0.5) * 6.0;
  float xr = max(uXrAll, smoothstep(uFront + 2.0, uFront - 2.0, s + wob));
  if(xr > 0.0){
    vec2 fw = fwidth(vUv);
    vec2 dd = min(vUv, 1.0 - vUv) / max(fw, vec2(1e-6));
    float px = min(1.0 / max(fw.x, 1e-6), 1.0 / max(fw.y, 1e-6)); // face size in pixels
    float e = 1.0 - smoothstep(0.7, 1.9, min(dd.x, dd.y));
    e *= clamp(px / 5.0, 0.12, 1.0);
    float grid = 0.0;
    if(kind > 4.5 && kind < 5.5){ // deck: fine survey grid + lane lines
      vec2 p = vWPos.xz;
      grid = max(lineAA(p.x / 12.2, 0.5), lineAA(p.y / 7.5, 0.5)) * 0.045 * smoothstep(400.0, 30.0, dist);
      float lz = abs(mod(p.y + 90.0 + 15.0, 30.0) - 15.0);
      grid += lineAA((lz - 9.9) / 30.0 + 0.5, 0.6) * step(abs(lz - 9.9), 2.0) * 0.28 * smoothstep(1200.0, 100.0, dist);
      e = 0.0;
    } else if(kind > 5.5 && kind < 6.5){ grid = max(lineAA(vWPos.x / 60.0, 0.6), lineAA(vWPos.z / 60.0, 0.6)) * 0.12; e = 0.0; }
    else if(kind > 0.5 && kind < 1.5){ // container: door / panel lines
      float along = vLongX > 0.5 ? vLocal.x : vLocal.z;
      grid = lineAA(along / 3.05, 0.5) * 0.25 * step(abs(N.y), 0.5) * smoothstep(160.0, 30.0, dist);
    }
    float depthFade = exp(-dist * uXFogK);
    vec3 fill = uXFill * (0.45 + 0.75 * up) * (0.75 + 0.5 * hash11(seed * 3.3));
    fill += uXEdge * 0.10 * fres;
    vec3 xcol = fill + uXEdge * (e * (0.55 + 0.6 * depthFade) + grid) * uXGain;
    if(kind > 1.5 && kind < 2.5) xcol = vec3(1.0, 0.62, 0.20) * 3.2;                  // lamps glow amber
    if(kind > 2.5 && kind < 3.5) xcol += vec3(0.45, 0.75, 1.0) * emis * 1.5;
    xcol = mix(uXFog, xcol, depthFade);
    // energy flash right behind the scan front
    float behind = max(uFront - (s + wob), 0.0);
    float flash = exp(-behind / uFlashLen) * (1.0 - uXrAll);
    if(kind > 4.5) flash = exp(-behind / 9.0) * 0.35 * (1.0 - uXrAll);
    xcol += vec3(0.42, 0.80, 1.0) * flash * (0.30 + 2.0 * e + 1.0 * grid) * 1.5;
    if(kind > 4.5 && kind < 5.5) xcol += vec3(0.45, 0.85, 1.0) * exp(-behind / 2.0) * 5.0 * (1.0 - uXrAll);
    col = mix(col, xcol, xr);
  }
  // dissolve into data points when the hologram hands over to the document cloud
  if(uDissolve > 0.0){
    float n = hash12(floor(gl_FragCoord.xy / 3.0) + seed) * 0.6 + vnoise(vWPos.xz * 0.03 + vWPos.y * 0.05) * 0.6;
    if(n < uDissolve * 1.25) discard;
  }
  gl_FragColor = vec4(col, 1.0);
}`;

export function makePortMaterial(uniforms, merged = false) {
  return new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, defines: merged ? { MERGED: 1 } : {}, side: merged ? THREE.DoubleSide : THREE.FrontSide });
}

// ------------------------------------------------------------------------------------------------ pieces
const CONT_COLS = [
  ['#8c2f22', 16], ['#a2412b', 10], ['#7a2a26', 6], ['#27507f', 12], ['#1f3f66', 8], ['#3c6fa0', 4], ['#c8ccd0', 7], ['#9aa0a6', 6],
  ['#2f6b48', 7], ['#3d8a6a', 3], ['#c56a24', 7], ['#d09a2a', 5], ['#2a8a8a', 4], ['#3a3d44', 5], ['#b23a48', 3], ['#e0d8c4', 3],
].map(([h, w]) => [lin(h), w]);
const CONT_TOTAL = CONT_COLS.reduce((a, c) => a + c[1], 0);
function contColor(R) { let x = R() * CONT_TOTAL; for (const [c, w] of CONT_COLS) { if ((x -= w) <= 0) return c; } return CONT_COLS[0][0]; }

const CRANE_RED = lin('#a03a26'), CRANE_RED2 = lin('#8b3020'), HOUSE = lin('#c9cdd2'), CABLE = lin('#3b2a26'), RTG_YEL = lin('#c9a12c');

export function craneBoxes(B, x0, R, out) {
  const y0 = DECK_Y, zw = -6, zl = -36, hx = 9; // waterside / landside rails, half leg spacing along the quay
  const yP = y0 + 14, yT = y0 + 46, yApex = y0 + 82, zA = -9;
  const c = R() < 0.5 ? CRANE_RED : CRANE_RED2;
  for (const z of [zw, zl]) {
    for (const sx of [-1, 1]) {
      B.add(x0 + sx * hx, (y0 + yT) / 2, z, 1.9, yT - y0, 1.9, c);                      // legs
      B.add(x0 + sx * hx, y0 + 1.2, z, 5.5, 2.4, 2.8, lin('#d8d6cf'));                   // bogies
    }
    B.add(x0, yP, z, 2 * hx, 1.6, 1.6, c); B.add(x0, yT - 1, z, 2 * hx, 2.0, 1.8, c);    // sill + top tie beams
    B.beam([x0 - hx, yP, z], [x0 + hx, yT - 2, z], 0.9, c); B.beam([x0 + hx, yP, z], [x0 - hx, yT - 2, z], 0.9, c); // X bracing
  }
  for (const sx of [-1, 1]) { // portal beams across the gauge + diagonal
    B.add(x0 + sx * hx, yP, (zw + zl) / 2, 1.5, 1.6, zw - zl, c);
    B.beam([x0 + sx * hx, yP, zl], [x0 + sx * hx, yT - 2, (zw + zl) / 2], 0.8, c);
    B.beam([x0 + sx * hx, yP, zw], [x0 + sx * hx, yT - 2, (zw + zl) / 2], 0.8, c);
  }
  // boom: twin box girders with lattice, reaching out over the water and back over the yard
  const zF = 64, zB = -72, yB = yT + 2.2, gx = 4.6;
  for (const sx of [-1, 1]) {
    B.add(x0 + sx * gx, yB, (zF + zB) / 2, 1.3, 1.5, zF - zB, c);
    B.add(x0 + sx * gx, yB + 4.2, (zF + zB) / 2, 0.9, 0.9, zF - zB, c);
    for (let z = zB, i = 0; z < zF - 1; z += 6.8, i++) {
      B.beam([x0 + sx * gx, yB, z], [x0 + sx * gx, yB + 4.2, z + 3.4], 0.5, c);
      B.beam([x0 + sx * gx, yB + 4.2, z + 3.4], [x0 + sx * gx, yB, z + 6.8], 0.5, c);
    }
  }
  for (let z = zB; z <= zF; z += 6.8) B.add(x0, yB + 4.2, z, 2 * gx, 0.5, 0.5, c);
  for (let z = zB; z <= zF; z += 13.6) B.add(x0, yB, z, 2 * gx, 0.6, 0.6, c);
  // A-frame + stays
  for (const sx of [-1, 1]) {
    B.beam([x0 + sx * gx, yT, zw], [x0 + sx * 1.6, yApex, zA], 1.5, c);
    B.beam([x0 + sx * gx, yT, zl], [x0 + sx * 1.6, yApex, zA], 1.2, c);
    B.beam([x0 + sx * 1.6, yApex, zA], [x0 + sx * gx, yB + 4.2, 26], 0.45, c);
    B.beam([x0 + sx * 1.6, yApex, zA], [x0 + sx * gx, yB + 4.2, zF - 3], 0.45, c);
    B.beam([x0 + sx * 1.6, yApex, zA], [x0 + sx * gx, yB + 4.2, zB + 4], 0.45, c);
    B.beam([x0 + sx * 1.6, yApex - 20, zA + 3], [x0 + sx * gx, yB + 4.2, zl - 6], 0.4, c);
  }
  B.add(x0, yApex + 0.5, zA, 4.6, 2.2, 3, c); B.add(x0, yApex - 20, zA + 1.5, 4.4, 0.8, 0.8, c);
  // machinery house + cabin
  B.add(x0, yB + 8.2, zl - 12, 11.5, 7.5, 21, HOUSE, 3, 0, R() * 50);
  B.add(x0, yB + 12.4, zl - 12, 12.2, 0.8, 22, lin('#8f959c'));
  // trolley, operator cab, spreader with a hanging box (animated separately → returned as dynamic spec)
  const zt = -20 + R() * 70, drop = 6 + R() * 22;
  B.add(x0, yB - 1.2, zt, 7.5, 1.6, 6, lin('#6d2a1e'));
  B.add(x0 + 2.4, yB - 3.6, zt + 2.5, 3, 3.2, 3.6, HOUSE, 3, 0, R() * 50);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.beam([x0 + sx * 2.6, yB - 2, zt + sz * 1.2], [x0 + sx * 5.6, yB - 2 - drop, zt + sz * 1.1], 0.14, CABLE);
  B.add(x0, yB - 2.6 - drop, zt, 12.4, 0.7, 2.6, lin('#c9a12c'));
  if (R() < 0.75) B.add(x0, yB - 4.2 - drop, zt, 12.2, 2.6, 2.44, contColor(R), 1, 0, R() * 100);
  out?.push({ x: x0 });
}

function rtgBoxes(B, x, z, span) {
  const y0 = DECK_Y, h = 24, c = RTG_YEL;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.add(x + sx * 5, y0 + h / 2, z + sz * span / 2, 0.9, h, 0.9, c);
  for (const sx of [-1, 1]) B.add(x + sx * 5, y0 + h, z, 1.3, 1.6, span + 2, c);
  for (const sz of [-1, 1]) { B.add(x, y0 + 1.6, z + sz * span / 2, 13, 1.4, 1.6, c); B.add(x, y0 + h - 4, z + sz * span / 2, 10, 0.7, 0.7, c); }
  B.add(x, y0 + h - 0.5, z + (hashf(x * 3.1 + z) - 0.5) * span * 0.7, 9, 2.6, 4.5, lin('#d8c070'));
}
const hashf = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

function shipHull(Q, B, xBow, L, R, name) {
  // bow points toward -x. Hull runs from xBow to xBow + L, centre line z = zc.
  const beam = 46, zc = beam / 2 + 5, yK = -1, yD = DECK_Y + 13;
  const hullCol = lin(R() < 0.5 ? '#1d2630' : '#252a33'), boot = lin('#6e2a22'), deck = lin('#2c3138');
  const NS = 30, NV = 4;
  const half = (u) => { // u: 0 at bow → 1 at stern
    if (u < 0.2) return (beam / 2) * Math.pow(Math.sin((u / 0.2) * Math.PI / 2), 0.7);
    if (u > 0.93) return (beam / 2) * (0.82 + 0.18 * Math.sqrt((1 - u) / 0.07));
    return beam / 2;
  };
  const P = (i, j, side) => {
    const u = i / NS, v = j / NV; const flare = 1 - 0.16 * Math.pow(1 - v, 2) * (u < 0.3 ? 2.2 * (1 - u / 0.3) + 1 : 1);
    return [xBow + u * L - (u < 0.2 ? (1 - v) * -6 * (1 - u / 0.2) : 0), yK + v * (yD - yK), zc + side * half(Math.max(u, 0.004)) * Math.max(flare, 0.05)];
  };
  for (let i = 0; i < NS; i++) for (let j = 0; j < NV; j++) {
    const col = j === 0 ? boot : hullCol;
    Q.quad(P(i, j, -1), P(i + 1, j, -1), P(i + 1, j + 1, -1), P(i, j + 1, -1), col);       // quay side (faces -z)
    Q.quad(P(i + 1, j, 1), P(i, j, 1), P(i, j + 1, 1), P(i + 1, j + 1, 1), col);           // sea side
  }
  for (let j = 0; j < NV; j++) Q.quad(P(NS, j, -1), P(NS, j, 1), P(NS, j + 1, 1), P(NS, j + 1, -1), hullCol); // transom
  for (let i = 0; i < NS; i++) Q.quad(P(i, NV, -1), P(i + 1, NV, -1), P(i + 1, NV, 1), P(i, NV, 1), deck);       // deck
  // deck cargo: bays of containers
  const rows = 15, bayL = 12.6;
  const xHouse = xBow + L * 0.80;
  for (let x = xBow + L * 0.13; x < xBow + L * 0.965; x += bayL + 1.4) {
    if (Math.abs(x - xHouse) < 13) continue;
    const u = (x - xBow) / L; const hw = half(u) - 2.5; const n = Math.max(2, Math.min(rows, Math.floor((2 * hw) / 2.62)));
    const tiers = 3 + Math.floor(R() * 5);
    for (let r = 0; r < n; r++) {
      const hh = Math.max(1, tiers - (R() < 0.25 ? 1 + Math.floor(R() * 2) : 0));
      for (let k = 0; k < hh; k++) B.add(x, yD + 1.3 + k * 2.6, zc + (r - (n - 1) / 2) * 2.62, 12.2, 2.5, 2.48, contColor(R), 1, 0, R() * 100);
    }
  }
  // superstructure aft
  const w = beam - 4, white = lin('#d5d8da');
  B.add(xHouse, yD + 10, zc, 15, 20, w, white, 3, 0, R() * 30);
  B.add(xHouse, yD + 22, zc, 13, 4, w - 6, white, 3, 0, R() * 30);
  B.add(xHouse - 1, yD + 25.5, zc, 9, 3.2, w + 6, white, 3, 0, R() * 30);              // bridge wings
  B.add(xHouse + 2, yD + 30, zc, 1, 7, 1, white); B.add(xHouse + 2, yD + 33, zc, 0.6, 0.6, 9, white); // mast
  B.add(xHouse + 14, yD + 12, zc, 7, 24, 8, lin('#1f2a44')); B.add(xHouse + 14, yD + 22, zc, 7.2, 3, 8.2, lin('#c7c2b4'));
  B.add(xBow + 9, yD + 3, zc, 3, 6, 3, white);                                               // foremast base
  return { name, x: xBow + L * 0.36, y: yK + (yD - yK) * 0.6, z: zc - beam / 2 - 0.25, L };
}

// ------------------------------------------------------------------------------------------------ world
export function buildWorld(uniforms) {
  const R = rng(20261212);
  const mat = makePortMaterial(uniforms, false), matQ = makePortMaterial(uniforms, true);
  const group = new THREE.Group();
  const B = new BoxBatch(), Q = new QuadBatch();
  const XA = -1500, XB = 3300;

  // terminal deck + far land masses + quay wall
  B.add((XA + XB) / 2, DECK_Y - 2, -300, XB - XA, 4, 600, lin('#3a3f48'), 5);
  B.add((XA + XB) / 2 + 400, DECK_Y - 2, -1010, XB - XA + 800, 4, 380, lin('#3a3f48'), 5);       // second pier across a channel
  B.add((XA + XB) / 2 + 400, DECK_Y - 2.3, -2500, XB - XA + 3000, 4, 2400, lin('#3d4640'), 6);   // hinterland
  B.add(5200, DECK_Y - 2.3, -700, 3000, 4, 2600, lin('#3d4640'), 6);

  // container yard
  const blockL = 13, pitchX = 185, pitchZ = 30;
  for (let bx = XA + 410; bx < XB - 150; bx += pitchX) {
    for (let bz = -105; bz > -560; bz -= pitchZ) {
      const fill = 0.55 + 0.45 * R(), maxH = 2 + Math.floor(R() * 4);
      if (R() < 0.04) continue;
      const hasRTG = R() < 0.3;
      for (let i = 0; i < blockL; i++) for (let j = 0; j < 6; j++) {
        if (R() > fill) continue;
        const hgt = 1 + Math.floor(R() * maxH);
        const x = bx + i * 12.45, z = bz + (j - 2.5) * 2.62;
        for (let k = 0; k < hgt; k++) B.add(x, DECK_Y + 1.25 + k * 2.6, z, 12.2, 2.5, 2.46, contColor(R), 1, 0, R() * 100);
      }
      if (hasRTG) rtgBoxes(B, bx + 12.45 * (1 + Math.floor(R() * (blockL - 2))), bz, 22);
    }
  }
  for (let bx = XA - 300; bx < XB + 600; bx += pitchX) for (let bz = -870; bz > -1160; bz -= pitchZ) {  // pier 2 stacks (coarser)
    if (R() < 0.25) continue; const hgt = 1 + Math.floor(R() * 4);
    for (let i = 0; i < blockL; i++) { if (R() < 0.2) continue; const hh = Math.max(1, hgt - Math.floor(R() * 2));
      B.add(bx + i * 12.45, DECK_Y + hh * 1.3, bz, 12.2, hh * 2.6, 15.5, contColor(R), 1, 0, R() * 100); }
  }
  for (let x = XA; x < XB + 400; x += 95 + R() * 60) { const B2 = new BoxBatch(); craneBoxes(B2, 0, R, null);
    // mirrored copy of a crane for the far pier (boom pointing toward the channel, i.e. +z from z = -820)
    for (let i = 0; i < B2.mats.length / 16; i++) { const m = B2.mats.slice(i * 16, i * 16 + 16); m[12] += x; m[14] += -820; B.mats.push(...m); B.cols.push(...B2.cols.slice(i * 3, i * 3 + 3)); B.info.push(...B2.info.slice(i * 4, i * 4 + 4)); }
  }
  // near-end facilities: warehouses, tank farm, car lots (seen in the top-down reveal)
  for (let i = 0; i < 3; i++) { const x = XA + 110 + i * 105; B.add(x, DECK_Y + 9, -150, 86, 18, 150, lin('#b9bcc0')); B.add(x, DECK_Y + 18.6, -150, 88, 1.2, 152, lin('#e2e3e1')); }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    const cx = XA + 60 + i * 52, cz = -300 - j * 50, r = 19;
    for (let a = 0; a < 12; a++) { // 12-gon tank from quads
      const a0 = (a / 12) * Math.PI * 2, a1 = ((a + 1) / 12) * Math.PI * 2, y0 = DECK_Y, y1 = DECK_Y + 16;
      const p0 = [cx + r * Math.cos(a0), y0, cz + r * Math.sin(a0)], p1 = [cx + r * Math.cos(a1), y0, cz + r * Math.sin(a1)];
      Q.quad(p1, p0, [p0[0], y1, p0[2]], [p1[0], y1, p1[2]], lin('#bfc2c2'));
      Q.quad([cx, y1 + 1.5, cz], [p0[0], y1, p0[2]], [p1[0], y1, p1[2]], [cx, y1 + 1.5, cz], lin('#d9dad6'));
    }
  }
  for (let i = 0; i < 40; i++) B.add(XA + 420 + R() * 3000, DECK_Y + 4 + R() * 5, -575 - R() * 15, 30 + R() * 50, 8 + R() * 10, 16, lin('#7d8288'), 3, 0, R() * 9);

  // ship-to-shore cranes along the quay
  const cranes = [];
  for (const x of [-1150, -1070, -985, -905, -830, -752, -675, -612, -535, -465, -395, -320, -240]) craneBoxes(B, x, R, cranes);
  for (let x = -140; x < XB - 100; ) { craneBoxes(B, x, R, cranes); x += 62 + R() * 46 + (R() < 0.18 ? 60 : 0); }

  // lamp masts along the apron and through the yard
  const lamps = [];
  for (let x = XA + 200; x < XB; x += 58) {
    const z = -52; B.add(x, DECK_Y + 15, z, 0.5, 30, 0.5, lin('#5d646c')); B.add(x, DECK_Y + 30.3, z, 5.2, 0.7, 1.8, lin('#fff0c8'), 2);
    lamps.push([x, DECK_Y + 30.3, z]);
  }
  for (let x = XA + 500; x < XB; x += 185) for (let z = -165; z > -560; z -= 120) { B.add(x - 14, DECK_Y + 17, z + 15, 0.5, 34, 0.5, lin('#5d646c')); B.add(x - 14, DECK_Y + 34.3, z + 15, 3, 0.7, 5, lin('#fff0c8'), 2); }

  // ships at the berths (bows toward -x)
  const ships = [];
  const berths = [[-1160, 190, 'KESTREL'], [-930, 340, 'TIDELINE'], [-520, 300, 'MERIDIAN'], [-150, 318, 'ASTRA'], [240, 230, 'PALLAS'], [520, 300, 'NORDKAP'], [980, 320, 'HALCYON'], [1500, 300, 'VESTA'], [2050, 310, 'ORION'], [2600, 300, 'LYRA']];
  for (const [xb, L, name] of berths) ships.push(shipHull(Q, B, xb, L, R, name));
  // ships out in the roads
  for (const [x, z, s] of [[900, 1500, 1], [2100, 2300, 1.2], [300, 2900, 0.9], [3200, 1700, 1], [1500, 3600, 1.1], [4200, 3000, 1]]) {
    B.add(x, 6 * s, z, 230 * s, 12 * s, 34 * s, lin('#262b33')); B.add(x - 20 * s, 18 * s, z, 150 * s, 12 * s, 30 * s, lin('#5a4038'), 1, 0, R() * 50); B.add(x + 90 * s, 22 * s, z, 16 * s, 26 * s, 30 * s, lin('#c8ccd0'));
  }
  // breakwater
  { let p = [-1250, 640]; const segs = [[-760, 470], [-420, 380], [-330, 250]]; for (const q of segs) { B.beam([p[0], 1.2, p[1]], [q[0], 1.2, q[1]], 14, lin('#555a5e'), 0, 4.5); p = q; } }
  // far city skyline (dead ahead, left of the quay line)
  for (let i = 0; i < 260; i++) {
    const x = 7600 + R() * 4200, z = -3300 + R() * 2600 + (x - 7600) * 0.1; const h = 40 + Math.pow(R(), 2.2) * 300, w = 50 + R() * 70;
    B.add(x, h / 2, z, w, h, w, lin('#525a66'), 3, R() * 3, R() * 99);
  }
  group.add(B.build(mat));
  group.add(Q.build(matQ));

  // ---- trucks: dynamic instances (cab + trailer + box), positions are pure functions of t ----
  const trucks = [];
  const laneZ = []; for (let z = -90; z > -570; z -= pitchZ) laneZ.push(z);
  for (let i = 0; i < 190; i++) {
    const apron = R() < 0.3;
    trucks.push({ z: apron ? -14 - Math.floor(R() * 5) * 9.5 - R() * 2 : R.pick(laneZ) + (R() < 0.5 ? -2.4 : 2.4), x0: XA + 300 + R() * (XB - XA - 400), v: (R() < 0.5 ? -1 : 1) * (6 + R() * 8) * (R() < 0.25 ? 0 : 1),
      col: contColor(R), cab: lin(R.pick(['#e8e6e0', '#d9b23a', '#b9382c', '#3d6ea8', '#e8e6e0'])), box: R() < 0.8, seed: R() * 100 });
  }
  const tg = new THREE.BoxGeometry(1, 1, 1);
  const tN = trucks.length * 3;
  const tInfo = new Float32Array(tN * 4);
  const truckMesh = new THREE.InstancedMesh(tg, mat, tN);
  const tCol = new Float32Array(tN * 3);
  trucks.forEach((tr, i) => {
    tCol.set(tr.cab, i * 9); tCol.set(lin('#2a2d31'), i * 9 + 3); tCol.set(tr.col, i * 9 + 6);
    tInfo.set([0, 0, 0, 0], i * 12); tInfo.set([0, 0, 0, 0], i * 12 + 4); tInfo.set([1, tr.seed, 0, 0], i * 12 + 8);
  });
  tg.setAttribute('aInfo', new THREE.InstancedBufferAttribute(tInfo, 4));
  truckMesh.instanceColor = new THREE.InstancedBufferAttribute(tCol, 3);
  truckMesh.frustumCulled = false;
  group.add(truckMesh);
  const _m = new THREE.Matrix4();
  const span = XB - XA - 400;
  function updateTrucks(t) {
    trucks.forEach((tr, i) => {
      const x = XA + 300 + ((((tr.x0 - XA - 300 + tr.v * t) % span) + span) % span);
      const dir = tr.v >= 0 ? 1 : -1;
      _m.makeScale(2.6, 3.0, 2.5).setPosition(x + dir * 7.6, DECK_Y + 1.9, tr.z); truckMesh.setMatrixAt(i * 3, _m);
      _m.makeScale(12.6, 0.5, 2.4).setPosition(x, DECK_Y + 1.1, tr.z); truckMesh.setMatrixAt(i * 3 + 1, _m);
      _m.makeScale(tr.box ? 12.2 : 0.001, 2.6, 2.44).setPosition(x, DECK_Y + 2.7, tr.z); truckMesh.setMatrixAt(i * 3 + 2, _m);
    });
    truckMesh.instanceMatrix.needsUpdate = true;
  }

  // ---- ship names painted on the hulls (hidden in x-ray) ----
  const names = [];
  for (const s of ships) {
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 128; const c = cv.getContext('2d');
    c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, 1024, 128); c.font = '600 104px Inter, Helvetica, Arial'; c.textBaseline = 'middle'; c.fillStyle = '#d4d6d2';
    if ('letterSpacing' in c) c.letterSpacing = '14px';
    c.fillText(s.name, 8, 68);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(64, 8), new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.55, depthWrite: false, fog: false }));
    m.position.set(s.x, s.y, s.z); m.rotation.y = Math.PI; // face the quay (-z)
    group.add(m); names.push(m);
  }
  return { group, updateTrucks, names, cranes, ships, lamps, count: B.mats.length / 16 };
}
