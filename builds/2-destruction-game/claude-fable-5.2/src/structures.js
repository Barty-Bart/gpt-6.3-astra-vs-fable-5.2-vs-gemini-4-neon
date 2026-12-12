// Breakable structures.
//
// Every building / bridge / viaduct is a graph of box-shaped structural pieces
// (pillars, floor slabs, facade panels, steel, deco). While intact a piece is a
// static collider. Destruction works in three tiers:
//
//   1. A piece that is hit hard enough breaks out as its own rigid body (or is
//      pulverised into cheap chips + dust).
//   2. After every break the structural solver runs: overloaded storeys (too few
//      pillars left) buckle, floor plates that cantilever too far give way, and
//      anything no longer connected to the ground is welded into a single
//      *compound* rigid body that tilts, falls and topples as one chunk.
//   3. Compounds are eaten away by contact forces as they smash into the ground,
//      the remaining structure or neighbours; pieces crushed off them fracture
//      again when they land.
import * as THREE from 'three';
import { RAPIER, CG, M, queryGroups, FIXED_DT } from './physics.js';
import { rand, CANAL } from './util.js';

export const KIND = { PILLAR: 0, SLAB: 1, GLASS: 2, WALL: 3, DECO: 4, STEEL: 5 };
export const STYLE = { CONCRETE: 0, GLASS: 1, WINDOWS: 2, METAL: 3, NEON: 4, SHOP: 5 };
export const ST = { STATIC: 0, COMP: 1, DEBRIS: 2, GONE: 3 };

// per-kind tuning: density, hit points, impulse needed to break while static /
// to be crushed off a compound, ram speed needed by the rig, rig slow-down, $M value
export const KP = [
  { density: 1.0, hp: 100, jBreak: 850, jCrush: 520, ram: 7.5, slow: 0.9, value: 0.2 },   // pillar
  { density: 0.7, hp: 90, jBreak: 750, jCrush: 480, ram: 10, slow: 0.9, value: 0.22 },    // slab
  { density: 0.3, hp: 6, jBreak: 22, jCrush: 22, ram: 1.2, slow: 0.988, value: 0.08 },    // glass
  { density: 0.5, hp: 45, jBreak: 300, jCrush: 220, ram: 4.5, slow: 0.95, value: 0.1 },   // wall
  { density: 0.4, hp: 20, jBreak: 120, jCrush: 90, ram: 1.5, slow: 0.975, value: 0.03 },  // deco
  { density: 0.9, hp: 110, jBreak: 800, jCrush: 520, ram: 8, slow: 0.9, value: 0.15 },    // steel
];

const EXTRA_INST = 1500;      // pooled instances for fracture fragments
const SOFT_CAP = 650;         // debris bodies before old sleeping ones are recycled
const HARD_CAP = 950;
const EVT_FORCE = 1300;       // contact-force event threshold (force units)
const IDQ = { x: 0, y: 0, z: 0, w: 1 };

const _v = { x: 0, y: 0, z: 0 }, _v2 = { x: 0, y: 0, z: 0 }, _r = { x: 0, y: 0, z: 0, w: 1 };
const _t = { x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, vx: 0, vy: 0, vz: 0 };
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _c = new THREE.Color();

export function makeStructureMaterial() {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, envMapIntensity: 1.15 });
  mat.defines = { USE_UV: '' };
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 aSS;
varying vec2 vSS;
varying vec3 vScl;
varying vec3 vObjN;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vSS = aSS;
vObjN = normal;
#ifdef USE_INSTANCING
vScl = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
#else
vScl = vec3(1.0);
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vSS;
varying vec3 vScl;
varying vec3 vObjN;
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}`)
      // dissolve walls the camera is about to clip through instead of filling the screen with them
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{ float cd = length(vViewPosition); if (cd < 4.5) { vec2 fc = floor(gl_FragCoord.xy); if (smoothstep(1.2, 4.5, cd) < fract(52.9829189 * fract(0.06711056 * fc.x + 0.00583715 * fc.y))) discard; } }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float sRough = 0.86; float sMetal = 0.0; vec3 sEmis = vec3(0.0);
{
  vec2 fdim = abs(vObjN.x) > 0.5 ? vScl.zy : (abs(vObjN.y) > 0.5 ? vScl.xz : vScl.xy);
  vec2 fm = vUv * fdim;
  vec2 em = min(fm, fdim - fm);
  float edge = min(em.x, em.y);
  float big = step(1.1, min(fdim.x, fdim.y));
  float style = vSS.x; float seed = abs(vSS.y);
  float lit = step(0.0, vSS.y);
  if (style < 0.5) {
    diffuseColor.rgb *= mix(0.68, 1.0, smoothstep(0.0, 0.16, edge));
    diffuseColor.rgb *= 0.92 + 0.08 * hash12(floor(fm * 1.3) + seed);
  } else if (style < 1.5) {
    vec2 n = max(vec2(1.0), floor(fdim / vec2(1.45, 1.65) + 0.5));
    vec2 cell = fm / fdim * n; vec2 id = floor(cell); vec2 f = fract(cell);
    vec2 cm = min(f, 1.0 - f) * fdim / n;
    float frame = 1.0 - smoothstep(0.04, 0.07, min(cm.x, cm.y));
    frame = max(frame, (1.0 - smoothstep(0.26, 0.3, fm.y)) * step(abs(vObjN.y), 0.5)) * big;
    float h = hash12(id + vec2(seed * 7.13, seed * 2.7));
    vec3 glassCol = diffuseColor.rgb * (0.78 + 0.42 * h);
    sRough = mix(0.06, 0.5, frame); sMetal = mix(0.94, 0.55, frame);
    diffuseColor.rgb = mix(glassCol, diffuseColor.rgb * 0.16 + 0.03, frame);
    float on = step(0.9, hash12(id * 1.7 + vec2(seed * 3.1, seed * 1.3))) * lit * big * (1.0 - frame);
    sEmis = vec3(1.0, 0.62, 0.27) * on * 1.25;
  } else if (style < 2.5) {
    vec2 n = max(vec2(1.0), floor(fdim / vec2(1.9, 3.4) + 0.5));
    vec2 cell = fm / fdim * n; vec2 id = floor(cell); vec2 f = fract(cell);
    vec2 w = abs(f - vec2(0.5, 0.52));
    float win = (1.0 - smoothstep(0.27, 0.29, w.x)) * (1.0 - smoothstep(0.3, 0.32, w.y)) * big;
    float sill = (1.0 - smoothstep(0.31, 0.33, w.x)) * (1.0 - smoothstep(0.34, 0.36, w.y)) * big - win;
    diffuseColor.rgb *= mix(0.7, 1.0, smoothstep(0.0, 0.14, edge));
    diffuseColor.rgb *= 0.9 + 0.1 * hash12(floor(fm * vec2(1.6, 5.0)) + seed);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.25 + 0.05, sill);
    float on = step(0.78, hash12(id * 2.3 + vec2(seed * 5.7, seed * 2.1))) * lit;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.075, 0.11), win);
    sRough = mix(0.9, 0.1, win); sMetal = mix(0.0, 0.9, win);
    sEmis = vec3(1.0, 0.64, 0.3) * on * win * 1.2;
  } else if (style < 3.5) {
    sRough = 0.36; sMetal = 0.85;
    diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.0, 0.1, edge));
  } else if (style < 4.5) {
    sEmis = diffuseColor.rgb * 2.8 * (lit * 0.9 + 0.1);
    diffuseColor.rgb *= 0.25;
  } else {
    float frame = (1.0 - smoothstep(0.1, 0.14, edge));
    sRough = mix(0.08, 0.5, frame); sMetal = mix(0.6, 0.7, frame);
    vec3 inner = mix(vec3(1.0, 0.78, 0.48), diffuseColor.rgb, 0.4);
    float shelf = 0.75 + 0.25 * step(0.5, fract(fm.x * 0.8 + seed)) ;
    sEmis = inner * (0.3 + 0.7 * vUv.y) * shelf * 0.7 * lit * (1.0 - frame) * big;
    diffuseColor.rgb = mix(diffuseColor.rgb * 0.45, vec3(0.04), frame);
  }
}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = sRough;`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = sMetal;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance += sEmis;`);
  };
  return mat;
}

export class Structures {
  constructor(G, rng) {
    this.G = G;
    this.rng = rng;
    this.pieces = [];
    this.structs = [];
    this.compounds = new Set();
    this.debris = [];
    this.dying = [];
    this.buckles = [];
    this.cascades = [];           // progressive collapses working their way down a structure
    this.dirtyComplex = new Set();
    this.dirtyComp = new Set();
    this.breakQ = [];
    this.fracQ = [];
    this.gen = 1;
    this.totalValue = 0;
    this.destroyedValue = 0;
    this.mesh = null;
    this.free = [];
    this.now = 0;
    this.stats = { breaks: 0 };
  }

  // ------------------------------------------------------------------ building
  newStruct(name, o = {}) {
    const s = {
      id: this.structs.length, name, pieces: [], slabs: [], groups: [], anchors: [],
      failRatio: o.failRatio ?? 0.56, maxSpan: o.maxSpan ?? 2, landmark: !!o.landmark,
      value: 0, destroyed: 0, down: false, cx: o.cx || 0, cz: o.cz || 0, top: 0,
      nudge: null, parent: null, complex: null,
    };
    s.parent = s;
    this.structs.push(s);
    return s;
  }

  /** Add an axis-aligned box piece. `o`: { grp, anchored, rq:[x,y,z,w], value, hp } */
  addPiece(s, kind, x, y, z, hx, hy, hz, color, style = 0, o = null) {
    const kp = KP[kind];
    const vol = 8 * hx * hy * hz;
    const p = {
      ct: 1, id: this.pieces.length, inst: this.pieces.length, s, kind, x, y, z, hx, hy, hz, color, style,
      seed: 1 + this.rng() * 90, state: ST.STATIC, col: null, comp: null, links: [],
      anchored: false, severed: false, weak: false, grp: null, rq: null,
      hp: kp.hp, value: kp.value * Math.max(0.3, Math.min(2.5, vol / (kind === KIND.GLASS ? 2.5 : 6))),
      mass: vol * kp.density, jBreak: kp.jBreak, jCrush: kp.jCrush, mark: 0, sd: 0,
    };
    if (o) {
      if (o.anchored) { p.anchored = true; s.anchors.push(p); }
      if (o.rq) p.rq = o.rq;
      if (o.weak) p.weak = true;
      if (o.value != null) p.value = o.value;
      if (o.hp != null) p.hp = o.hp;
      if (o.grp != null) {
        let g = s.groups[o.grp];
        if (!g) g = s.groups[o.grp] = { total: 0, alive: 0, failed: false, pillars: [] };
        g.total++; g.alive++; g.pillars.push(p); p.grp = g;
      }
      if (o.strong) { p.jBreak *= o.strong; p.jCrush *= o.strong; p.hp *= o.strong; }
    }
    if (kind === KIND.SLAB) s.slabs.push(p);
    s.pieces.push(p);
    s.value += p.value;
    if (y + hy > s.top) s.top = y + hy;
    this.pieces.push(p);
    return p;
  }

  link(a, b) {
    if (!a || !b || a === b) return;
    a.links.push(b); b.links.push(a);
    if (a.s !== b.s) { // union the two structures into one complex
      let ra = a.s; while (ra.parent !== ra) ra = ra.parent;
      let rb = b.s; while (rb.parent !== rb) rb = rb.parent;
      if (ra !== rb) rb.parent = ra;
    }
  }

  finalize() {
    const G = this.G, world = G.world;
    const n = this.pieces.length, cap = n + EXTRA_INST;
    this.cap = cap;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    this.ss = new Float32Array(cap * 2);
    this.ssAttr = new THREE.InstancedBufferAttribute(this.ss, 2);
    geo.setAttribute('aSS', this.ssAttr);
    const mesh = new THREE.InstancedMesh(geo, makeStructureMaterial(), cap);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.mesh = mesh;
    this.marr = mesh.instanceMatrix.array;
    this.marr.fill(0);
    mesh.setColorAt(0, _c.set(0xffffff));
    this.carr = mesh.instanceColor.array;
    for (let i = cap - 1; i >= n; i--) this.free.push(i);

    for (const p of this.pieces) {
      this.writeInst(p.inst, p.x, p.y, p.z, p.rq || IDQ, p.hx, p.hy, p.hz);
      this.setColor(p.inst, p.color, p.style, p.seed);
      const cd = RAPIER.ColliderDesc.cuboid(p.hx, p.hy, p.hz).setTranslation(p.x, p.y, p.z).setCollisionGroups(CG.STATIC).setFriction(0.8);
      if (p.rq) cd.setRotation({ x: p.rq[0], y: p.rq[1], z: p.rq[2], w: p.rq[3] });
      p.col = world.createCollider(cd);
      G.cmap.set(p.col.handle, p);
    }
    // complexes
    const roots = new Map();
    for (const s of this.structs) {
      let r = s; while (r.parent !== r) r = r.parent;
      let c = roots.get(r);
      if (!c) { c = { structs: [], pieces: [], anchors: [] }; roots.set(r, c); }
      c.structs.push(s); s.complex = c;
      for (const p of s.pieces) c.pieces.push(p);
      for (const p of s.anchors) c.anchors.push(p);
      this.totalValue += s.value;
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    this.ssAttr.needsUpdate = true;
    G.scene.add(mesh);
  }

  dispose() {
    if (this.mesh) {
      this.G.scene.remove(this.mesh);
      this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose();
    }
  }

  // ------------------------------------------------------------------ instances
  writeInst(i, x, y, z, q, hx, hy, hz) {
    const m = this.marr, o = i * 16;
    let qx, qy, qz, qw;
    if (q.length) { qx = q[0]; qy = q[1]; qz = q[2]; qw = q[3]; } else { qx = q.x; qy = q.y; qz = q.z; qw = q.w; }
    const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
    const xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2;
    const wx = qw * x2, wy = qw * y2, wz = qw * z2;
    const sx = hx * 2, sy = hy * 2, sz = hz * 2;
    m[o] = (1 - (yy + zz)) * sx; m[o + 1] = (xy + wz) * sx; m[o + 2] = (xz - wy) * sx; m[o + 3] = 0;
    m[o + 4] = (xy - wz) * sy; m[o + 5] = (1 - (xx + zz)) * sy; m[o + 6] = (yz + wx) * sy; m[o + 7] = 0;
    m[o + 8] = (xz + wy) * sz; m[o + 9] = (yz - wx) * sz; m[o + 10] = (1 - (xx + yy)) * sz; m[o + 11] = 0;
    m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
  }
  hideInst(i) {
    // zero the whole basis (a partially zeroed, rotated matrix is singular and shades as NaN)
    this.marr.fill(0, i * 16, i * 16 + 15);
    this.marr[i * 16 + 13] = -500; this.marr[i * 16 + 15] = 1;
    this.mdirty = true;
  }
  setColor(i, hex, style, seed) {
    _c.setHex(hex);
    this.carr[i * 3] = _c.r; this.carr[i * 3 + 1] = _c.g; this.carr[i * 3 + 2] = _c.b;
    this.ss[i * 2] = style; this.ss[i * 2 + 1] = seed;
    this.cdirty = true;
  }

  // ------------------------------------------------------------------ queries
  /** World transform (+ velocity) of a piece, whatever state it is in. Writes into shared `_t`. */
  pieceWorld(p) {
    const t = _t;
    if (p.state === ST.COMP && p.comp) {
      const b = p.comp.body;
      const bt = b.translation(_v), q = b.rotation(_r);
      // rotate rest pos by q:  v' = v + w*t + cross(q, t),  t = 2*cross(q, v)
      const x = p.x, y = p.y, z = p.z;
      const tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x);
      t.x = bt.x + x + q.w * tx + (q.y * tz - q.z * ty);
      t.y = bt.y + y + q.w * ty + (q.z * tx - q.x * tz);
      t.z = bt.z + z + q.w * tz + (q.x * ty - q.y * tx);
      if (p.rq) {
        _qa.set(q.x, q.y, q.z, q.w); _qb.set(p.rq[0], p.rq[1], p.rq[2], p.rq[3]); _qa.multiply(_qb);
        t.qx = _qa.x; t.qy = _qa.y; t.qz = _qa.z; t.qw = _qa.w;
      } else { t.qx = q.x; t.qy = q.y; t.qz = q.z; t.qw = q.w; }
      _v2.x = t.x; _v2.y = t.y; _v2.z = t.z;
      const v = b.velocityAtPoint(_v2, _v);
      t.vx = v.x; t.vy = v.y; t.vz = v.z;
    } else {
      t.x = p.x; t.y = p.y; t.z = p.z;
      if (p.rq) { t.qx = p.rq[0]; t.qy = p.rq[1]; t.qz = p.rq[2]; t.qw = p.rq[3]; } else { t.qx = t.qy = t.qz = 0; t.qw = 1; }
      t.vx = t.vy = t.vz = 0;
    }
    return t;
  }

  // ------------------------------------------------------------------ breaking
  leaveStatic(p) {
    const G = this.G, s = p.s;
    if (p.col) { G.cmap.delete(p.col.handle); G.world.removeCollider(p.col, true); p.col = null; }
    s.destroyed += p.value;
    this.destroyedValue += p.value;
    if (p.grp) p.grp.alive--;
    this.dirtyComplex.add(s.complex);
    if (p.style === STYLE.GLASS || p.style === STYLE.WINDOWS || p.style === STYLE.SHOP || p.style === STYLE.NEON) {
      this.ss[p.inst * 2 + 1] = -p.seed; this.cdirty = true; // lights out
    }
    this.stats.breaks++;
    G.onPieceDestroyed(p);
    if (!s.down && s.destroyed > s.value * 0.62) { s.down = true; G.onStructureDown(s); }
  }

  /**
   * Break a piece out of the static structure or out of a compound.
   * mode 0: pulverise (chips + dust), 1: becomes a rigid body, 2: rigid body that fractures immediately.
   */
  breakPiece(p, mode = 1, vx = 0, vy = 0, vz = 0, quiet = false) {
    if (p.state >= ST.DEBRIS) return false;
    const G = this.G, fx = G.fx;
    const t = this.pieceWorld(p);
    const x = t.x, y = t.y, z = t.z, qx = t.qx, qy = t.qy, qz = t.qz, qw = t.qw;
    vx += t.vx; vy += t.vy; vz += t.vz;
    if (p.state === ST.STATIC) this.leaveStatic(p);
    else {
      const comp = p.comp;
      if (p.col) { G.cmap.delete(p.col.handle); G.world.removeCollider(p.col, true); p.col = null; comp.solid--; }
      comp.pieces.delete(p); p.comp = null;
      if (p.kind !== KIND.GLASS || comp.solid <= 0) this.dirtyComp.add(comp);
    }
    const vol = 8 * p.hx * p.hy * p.hz;
    if (p.kind === KIND.GLASS) {
      p.state = ST.GONE; this.hideInst(p.inst);
      fx.glass(x, y, z, p.hx, p.hy, p.hz, vx * 0.5, vy * 0.5, vz * 0.5, G.perf.low ? 3 : 6);
      if (!quiet) G.audio.hit('glass', x, y, z, 0.5 + vol * 0.1);
      return true;
    }
    const over = this.debris.length >= HARD_CAP || (G.perf.heavy && this.debris.length > SOFT_CAP * 0.5);
    if (mode === 0 || over) {
      p.state = ST.GONE; this.hideInst(p.inst);
      fx.chunks(x, y, z, p.hx, p.hy, p.hz, Math.min(9, 3 + Math.round(vol * 0.6)), p.color, vx * 0.6, vy * 0.6 + 2, vz * 0.6, 7, 0, 1.3);
      fx.dustPuff(x, y, z, 1.1, 2);
      if (!quiet) G.audio.hit('concrete', x, y, z, 0.6 + vol * 0.06);
      return true;
    }
    p.state = ST.DEBRIS;
    const d = this.spawnDebris(p.inst, false, p.hx, p.hy, p.hz, x, y, z, qx, qy, qz, qw, vx, vy, vz, p.color, p.kind, false);
    d.piece = p;
    fx.dustPuff(x, y, z, 0.9, 1);
    if (!quiet) G.audio.hit(p.kind === KIND.STEEL ? 'metal' : 'concrete', x, y, z, 0.5 + vol * 0.05);
    if (mode === 2) this.fracture(d);
    return true;
  }

  damagePiece(p, dmg, vx = 0, vy = 0, vz = 0) {
    if (p.state >= ST.DEBRIS) return false;
    p.hp -= dmg;
    if (p.hp <= 0) return this.breakPiece(p, 1, vx, vy, vz);
    return false;
  }

  spawnDebris(inst, pooled, hx, hy, hz, x, y, z, qx, qy, qz, qw, vx, vy, vz, color, kind, frac) {
    const G = this.G, world = G.world;
    const vol = 8 * hx * hy * hz;
    const small = frac && vol < 1.1;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(x, y, z).setRotation({ x: qx, y: qy, z: qz, w: qw })
      .setLinvel(vx, vy, vz).setAngvel({ x: rand(-2.5, 2.5), y: rand(-2.5, 2.5), z: rand(-2.5, 2.5) })
      .setLinearDamping(0.05).setAngularDamping(0.4));
    const cd = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setDensity(KP[kind].density).setFriction(0.85).setRestitution(0.06)
      .setCollisionGroups(small ? CG.SMALL : CG.DEBRIS);
    const mass = vol * KP[kind].density;
    if (!small) cd.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(Math.max(EVT_FORCE, mass * 5 / FIXED_DT));
    const col = world.createCollider(cd, body);
    const d = {
      ct: 2, body, col, inst, pooled, hx, hy, hz, color, kind, small, frac, mass, jFrac: mass * 8.5,
      born: this.now, awake: true, wet: false, piece: null, dead: false,
      x, y, z, qx, qy, qz, qw, ox: x, oy: y, oz: z, oqx: qx, oqy: qy, oqz: qz, oqw: qw,
    };
    G.cmap.set(col.handle, d);
    this.debris.push(d);
    return d;
  }

  /** Split a debris body into smaller final fragments. */
  fracture(d) {
    if (d.frac || d.dead) return;
    const G = this.G;
    const b = d.body;
    const t = b.translation(_v); const x = t.x, y = t.y, z = t.z;
    const q = b.rotation(_r); const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const lv = b.linvel(_v2); const vx = lv.x, vy = lv.y, vz = lv.z;
    // decide the split: halve the two longest axes if both are long, otherwise only the longest
    const h = [d.hx, d.hy, d.hz];
    const order = [0, 1, 2].sort((a, c) => h[c] - h[a]);
    const split = [1, 1, 1];
    split[order[0]] = 2;
    if (h[order[1]] > 1.2 && h[order[1]] > h[order[0]] * 0.55) split[order[1]] = 2;
    const count = split[0] * split[1] * split[2];
    const budget = this.debris.length + count < HARD_CAP && this.free.length >= count && !G.perf.heavy;
    this.removeDebris(d, true);
    if (!budget || h[order[0]] < 0.6) {
      G.fx.chunks(x, y, z, d.hx * 0.8, d.hy * 0.8, d.hz * 0.8, 5, d.color, vx * 0.5, vy * 0.3 + 2, vz * 0.5, 5, 0, 1.4);
      G.fx.dustPuff(x, y, z, 1, 2);
      return;
    }
    _qa.set(qx, qy, qz, qw);
    const v3 = new THREE.Vector3();
    for (let i = 0; i < split[0]; i++) for (let j = 0; j < split[1]; j++) for (let k = 0; k < split[2]; k++) {
      const fhx = d.hx / split[0], fhy = d.hy / split[1], fhz = d.hz / split[2];
      v3.set(split[0] > 1 ? (i - 0.5) * d.hx : 0, split[1] > 1 ? (j - 0.5) * d.hy : 0, split[2] > 1 ? (k - 0.5) * d.hz : 0);
      v3.applyQuaternion(_qa);
      const inst = this.free.pop();
      const sh = rand(0.82, 0.97);
      const f = this.spawnDebris(inst, true, fhx * sh, fhy * (split[1] > 1 ? sh : 1), fhz * sh,
        x + v3.x, y + v3.y, z + v3.z, qx, qy, qz, qw,
        vx * 0.8 + v3.x * rand(0.5, 2), Math.abs(vy) * 0.15 + rand(0, 2.5), vz * 0.8 + v3.z * rand(0.5, 2), d.color, d.kind, true);
      this.setColor(inst, d.color, 0, 1 + Math.random() * 50);
      this.writeInst(inst, f.x, f.y, f.z, IDQ, f.hx, f.hy, f.hz);
    }
    this.mdirty = true;
    G.fx.chunks(x, y, z, d.hx * 0.7, d.hy * 0.7, d.hz * 0.7, 3, d.color, vx * 0.4, 2, vz * 0.4, 5, 0, 1);
    G.fx.dustPuff(x, y, z, 1.2, 2);
    G.audio.hit('concrete', x, y, z, 0.5);
  }

  removeDebris(d, instant = false) {
    if (d.dead) return;
    d.dead = true;
    const G = this.G;
    G.cmap.delete(d.col.handle);
    G.world.removeRigidBody(d.body);
    if (instant) { this.hideInst(d.inst); if (d.pooled) this.free.push(d.inst); }
    else { d.dieT = 0; this.dying.push(d); }
    const i = this.debris.indexOf(d);
    if (i >= 0) this.debris.splice(i, 1);
  }

  // ------------------------------------------------------------------ compounds
  makeCompound(list, parent) {
    const G = this.G, world = G.world;
    const desc = RAPIER.RigidBodyDesc.dynamic().setLinearDamping(0.04).setAngularDamping(0.12);
    let pt = null, pq = null, plv = null, pav = null, pcom = null;
    if (parent) {
      const b = parent.body;
      pt = { ...b.translation() }; pq = { ...b.rotation() }; plv = { ...b.linvel() }; pav = { ...b.angvel() };
      pcom = this.comWorld(parent, pt, pq);
      desc.setTranslation(pt.x, pt.y, pt.z).setRotation(pq);
    }
    const body = world.createRigidBody(desc);
    const comp = {
      ct: 6, body, pieces: new Set(), solid: 0, cx: 0, cy: 0, cz: 0, mass: 0,
      born: this.now, crush: false, written: false, awake: true, fall: parent ? parent.fall : 0, hitS: null, hitJ: 0, hitX: 0, hitZ: 0, crushT: 0,
      pvx: 0, pvy: 0, pvz: 0, pwx: 0, pwy: 0, pwz: 0,
      x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: 1, ox: 0, oy: 0, oz: 0, oqx: 0, oqy: 0, oqz: 0, oqw: 1,
    };
    if (parent) {
      comp.x = comp.ox = pt.x; comp.y = comp.oy = pt.y; comp.z = comp.oz = pt.z;
      comp.qx = comp.oqx = pq.x; comp.qy = comp.oqy = pq.y; comp.qz = comp.oqz = pq.z; comp.qw = comp.oqw = pq.w;
    }
    for (const p of list) {
      if (p.state === ST.STATIC) this.leaveStatic(p);
      else if (p.comp) {
        if (p.col) { G.cmap.delete(p.col.handle); world.removeCollider(p.col, false); p.col = null; p.comp.solid--; }
        p.comp.pieces.delete(p);
      }
      p.state = ST.COMP; p.comp = comp; comp.pieces.add(p);
      if (p.kind !== KIND.GLASS) {
        const cd = RAPIER.ColliderDesc.cuboid(p.hx, p.hy, p.hz).setTranslation(p.x, p.y, p.z)
          .setDensity(KP[p.kind].density).setFriction(0.75).setRestitution(0.02).setCollisionGroups(CG.DEBRIS)
          .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(EVT_FORCE);
        if (p.rq) cd.setRotation({ x: p.rq[0], y: p.rq[1], z: p.rq[2], w: p.rq[3] });
        p.col = world.createCollider(cd, body);
        G.cmap.set(p.col.handle, p);
        comp.solid++;
      }
    }
    this.recomputeCom(comp);
    if (parent) {
      const c = this.comWorld(comp, pt, pq);
      const rx = c.x - pcom.x, ry = c.y - pcom.y, rz = c.z - pcom.z;
      body.setLinvel({ x: plv.x + pav.y * rz - pav.z * ry, y: plv.y + pav.z * rx - pav.x * rz, z: plv.z + pav.x * ry - pav.y * rx }, true);
      body.setAngvel(pav, true);
    }
    this.compounds.add(comp);
    return comp;
  }

  recomputeCom(comp) {
    let m = 0, x = 0, y = 0, z = 0;
    for (const p of comp.pieces) { if (p.kind === KIND.GLASS) continue; m += p.mass; x += p.x * p.mass; y += p.y * p.mass; z += p.z * p.mass; }
    comp.mass = m;
    if (m > 0) { comp.cx = x / m; comp.cy = y / m; comp.cz = z / m; }
  }
  comWorld(comp, t, q) {
    _qa.set(q.x, q.y, q.z, q.w);
    const v = new THREE.Vector3(comp.cx, comp.cy, comp.cz).applyQuaternion(_qa);
    return { x: v.x + t.x, y: v.y + t.y, z: v.z + t.z };
  }

  removeCompound(comp) {
    for (const p of comp.pieces) if (p.col) { this.G.cmap.delete(p.col.handle); p.col = null; }
    this.G.world.removeRigidBody(comp.body);
    this.compounds.delete(comp);
  }

  /** Re-evaluate connectivity inside a compound after pieces were knocked off it. */
  splitCompound(comp) {
    if (!this.compounds.has(comp)) return;
    if (comp.solid <= 0) {
      for (const p of [...comp.pieces]) this.breakPiece(p, 0, 0, 0, 0, true);
      this.dirtyComp.delete(comp);
      this.removeCompound(comp); return;
    }
    const gen = ++this.gen;
    const comps = [];
    for (const p of comp.pieces) {
      if (p.mark === gen) continue;
      const list = [p]; p.mark = gen; let solid = 0;
      for (let i = 0; i < list.length; i++) {
        const a = list[i]; if (a.kind !== KIND.GLASS) solid++;
        const L = a.links;
        for (let k = 0; k < L.length; k++) { const n = L[k]; if (n.comp === comp && n.mark !== gen) { n.mark = gen; list.push(n); } }
      }
      comps.push({ list, solid });
    }
    const b = comp.body;
    const t = { ...b.translation() }, q = { ...b.rotation() }, lv = { ...b.linvel() }, av = { ...b.angvel() };
    const c0 = this.comWorld(comp, t, q);
    if (comps.length > 1) {
      comps.sort((a, c) => c.solid - a.solid);
      for (let i = 1; i < comps.length; i++) {
        const c = comps[i];
        if (c.solid > 2) this.makeCompound(c.list, comp);
        else for (const p of c.list) this.breakPiece(p, 1, 0, 0, 0, true);
      }
    }
    if (comp.solid <= 2) {
      for (const p of [...comp.pieces]) this.breakPiece(p, 1, 0, 0, 0, true);
      this.dirtyComp.delete(comp);
      this.removeCompound(comp);
      return;
    }
    this.recomputeCom(comp);
    const c1 = this.comWorld(comp, t, q);
    const rx = c1.x - c0.x, ry = c1.y - c0.y, rz = c1.z - c0.z;
    b.setLinvel({ x: lv.x + av.y * rz - av.z * ry, y: lv.y + av.z * rx - av.x * rz, z: lv.z + av.x * ry - av.y * rx }, true);
  }

  /**
   * A hard landing breaks a big chunk's back: every pillar on one or two storeys gives way so the
   * chunk splits into separate rigid sections, and a share of the remaining pieces spall off.
   */
  shatterCompound(c, severity) {
    if (c.solid < 12) return;
    let lo = 1e9, hi = -1e9;
    const levels = new Map();
    for (const p of c.pieces) {
      if (p.kind !== KIND.PILLAR) continue;
      const k = Math.round(p.y * 4);
      let L = levels.get(k); if (!L) levels.set(k, L = []);
      L.push(p);
      if (p.y < lo) lo = p.y; if (p.y > hi) hi = p.y;
    }
    const keys = [...levels.keys()].sort((a, b) => a - b);
    if (keys.length >= 3) {
      const cuts = c.solid > 150 && severity > 0.5 ? 2 : 1;
      for (let i = 0; i < cuts; i++) {
        const k = keys[1 + Math.floor(Math.random() * (keys.length - 2))];
        const L = levels.get(k);
        for (const p of L) if (p.state === ST.COMP) this.breakPiece(p, Math.random() < 0.55 ? 0 : 1, rand(-2, 2), rand(0, 2), rand(-2, 2), true);
      }
    }
    const pr = 0.035 + 0.07 * severity;
    for (const p of [...c.pieces]) {
      if (p.kind === KIND.GLASS || p.state !== ST.COMP || Math.random() > pr) continue;
      this.breakPiece(p, Math.random() < 0.4 ? 0 : 1, rand(-3, 3), rand(0, 3), rand(-3, 3), true);
    }
    this.G.audio.hit('concrete', c.x + c.cx, c.y + c.cy, c.z + c.cz, 1);
  }

  looseGlass(p) { // a glass panel with nothing left to hold it
    p.state = ST.GONE; this.hideInst(p.inst);
    this.G.fx.glass(p.x, p.y, p.z, p.hx, p.hy, p.hz, 0, 0, 0, 4);
    this.G.audio.hit('glass', p.x, p.y, p.z, 0.4);
  }

  // ------------------------------------------------------------------ structural solver
  failGroup(s, g, fast = false) {
    // direction from the storey centre toward the damage
    let cx = 0, cz = 0, dx = 0, dz = 0, nd = 0;
    for (const p of g.pillars) { cx += p.x; cz += p.z; if (p.state !== ST.STATIC) { dx += p.x; dz += p.z; nd++; } }
    cx /= g.total; cz /= g.total;
    if (nd) { dx = dx / nd - cx; dz = dz / nd - cz; }
    const dl = Math.hypot(dx, dz);
    if (dl > 0.3) { dx /= dl; dz /= dl; } else { const a = Math.random() * 6.283; dx = Math.cos(a); dz = Math.sin(a); }
    let lo = 1e9, hi = -1e9;
    for (const p of g.pillars) { const d = (p.x - cx) * dx + (p.z - cz) * dz; if (d < lo) lo = d; if (d > hi) hi = d; }
    const span = Math.max(1, hi - lo);
    for (const p of g.pillars) {
      if (p.state !== ST.STATIC) continue;
      p.severed = true;
      const d = ((p.x - cx) * dx + (p.z - cz) * dz - lo) / span; // 1 = damaged side
      const delay = fast ? 0.05 + (1 - d) * 0.3 + Math.random() * 0.06 : 0.12 + (1 - d) * 0.75 + Math.random() * 0.1;
      this.buckles.push({ p, t: this.now + delay, vx: -dx * 2, vz: -dz * 2 });
    }
    s.nudge = { x: dx, z: dz, t: this.now + 0.2 };
    this.G.onStoreyFail(s, g);
  }

  /**
   * Progressive collapse: a heavy chunk that has dropped onto a standing structure overloads
   * the storey it lands on, which buckles, lets the load fall one more floor, and so on down.
   * (s, hx, hz): the structure the chunk came down on and where it touched it.
   */
  crushBelow(c, s, hx, hz, cw) {
    let best = null, bestScore = -1e9;
    for (const g of s.groups) {
      if (!g || g.failed || g.alive <= 0) continue;
      this.groupCentre(g);
      const dh = Math.hypot(g.cx - hx, g.cz - hz);
      if (g.cy > cw.y + 1 || dh > 16) continue;
      const score = g.cy - 0.5 * dh;
      if (score > bestScore) { bestScore = score; best = g; }
    }
    if (!best || c.solid < Math.max(24, best.total * 3)) return false; // needs roughly two storeys of mass
    best.failed = true;
    this.failGroup(s, best, true);
    this.dirtyComplex.add(s.complex);
    // once a storey has been flattened the load only grows: keep going down this column
    if (!s.cascade) { s.cascade = { x: best.cx, y: best.cy, z: best.cz, t: this.now + 0.45 }; this.cascades.push(s); }
    return true;
  }
  groupCentre(g) {
    if (g.cy === undefined) {
      g.cx = 0; g.cy = 0; g.cz = 0;
      for (const p of g.pillars) { g.cx += p.x; g.cy += p.y; g.cz += p.z; }
      g.cx /= g.total; g.cy /= g.total; g.cz /= g.total;
    }
    return g;
  }
  stepCascades(now) {
    const list = this.cascades;
    for (let i = list.length - 1; i >= 0; i--) {
      const s = list[i], c = s.cascade;
      if (now < c.t) continue;
      let best = null;
      for (const g of s.groups) {
        if (!g || g.failed || g.alive <= 0) continue;
        this.groupCentre(g);
        if (g.cy > c.y - 0.5 || Math.hypot(g.cx - c.x, g.cz - c.z) > 8) continue;
        if (!best || g.cy > best.cy) best = g;
      }
      if (!best) { s.cascade = null; list[i] = list[list.length - 1]; list.pop(); continue; }
      best.failed = true;
      this.failGroup(s, best, true);
      this.dirtyComplex.add(s.complex);
      c.y = best.cy; c.t = now + 0.45;
    }
  }

  solveComplex(c) {
    // 1. overloaded storeys
    for (const s of c.structs) {
      for (let i = 0; i < s.groups.length; i++) {
        const g = s.groups[i];
        if (!g || g.failed || g.alive >= g.total * s.failRatio) continue;
        g.failed = true;
        if (g.alive > 0) this.failGroup(s, g);
      }
    }
    // 2. flood fill from the ground
    const gen = ++this.gen;
    const q = [];
    for (const p of c.anchors) if (p.state === ST.STATIC) { p.mark = gen; q.push(p); }
    for (let i = 0; i < q.length; i++) {
      const a = q[i], L = a.links;
      for (let k = 0; k < L.length; k++) {
        const n = L[k];
        if (n.state !== ST.STATIC || n.mark === gen) continue;
        if ((a.severed && n.y > a.y + 0.01) || (n.severed && a.y > n.y + 0.01)) continue;
        if (a.weak && !n.weak) continue; // light links (sky-bridges) cannot hold up a tower
        n.mark = gen; q.push(n);
      }
    }
    // 3. cantilever limit for floor plates
    let spanFail = false;
    for (const s of c.structs) {
      if (!(s.maxSpan < 50)) continue;
      const sq = [];
      for (const p of s.slabs) {
        if (p.state !== ST.STATIC || p.mark !== gen) continue;
        let sup = p.anchored;
        if (!sup) {
          const L = p.links;
          for (let k = 0; k < L.length; k++) {
            const n = L[k];
            if (n.state === ST.STATIC && n.mark === gen && !n.severed && n.kind !== KIND.SLAB && n.kind !== KIND.GLASS && n.kind !== KIND.DECO && n.y < p.y - 0.01) { sup = true; break; }
          }
        }
        p.sd = sup ? 0 : 1e9;
        if (sup) sq.push(p);
      }
      for (let i = 0; i < sq.length; i++) {
        const a = sq[i], L = a.links;
        for (let k = 0; k < L.length; k++) {
          const n = L[k];
          if (n.kind === KIND.SLAB && n.state === ST.STATIC && n.mark === gen && n.sd > a.sd + 1) { n.sd = a.sd + 1; sq.push(n); }
        }
      }
      for (const p of s.slabs) if (p.state === ST.STATIC && p.mark === gen && p.sd > s.maxSpan) { p.mark = 0; spanFail = true; }
    }
    // 4. everything unmarked comes loose, grouped into rigid chunks
    const gen2 = ++this.gen;
    for (const p of c.pieces) {
      if (p.state !== ST.STATIC || p.mark === gen || p.mark === gen2) continue;
      const list = [p]; p.mark = gen2; let solid = 0;
      for (let i = 0; i < list.length; i++) {
        const a = list[i]; if (a.kind !== KIND.GLASS) solid++;
        const L = a.links;
        for (let k = 0; k < L.length; k++) {
          const n = L[k];
          if (n.state !== ST.STATIC || n.mark === gen || n.mark === gen2) continue;
          if ((a.severed && n.y > a.y + 0.01) || (n.severed && a.y > n.y + 0.01)) continue;
          n.mark = gen2; list.push(n);
        }
      }
      this.detach(list, solid);
    }
    if (spanFail) this.dirtyComplex.add(c);
  }

  detach(list, solid) {
    if (solid <= 2) {
      for (const p of list) {
        if (p.kind === KIND.GLASS) { this.leaveStatic(p); this.looseGlass(p); }
        else this.breakPiece(p, 1, rand(-1, 1), 0, rand(-1, 1), true);
      }
      return;
    }
    const comp = this.makeCompound(list, null);
    const s = list[0].s;
    let t = this.pieceWorld(list[0]);
    if (s.nudge && s.nudge.t > this.now - 0.5) {
      const k = 0.22;
      comp.body.setAngvel({ x: s.nudge.z * k, y: 0, z: -s.nudge.x * k }, true);
    }
    this.G.onCompoundRelease(comp, s, solid, t);
  }

  // ------------------------------------------------------------------ contact events
  onContactForce(h1, h2, force) {
    const map = this.G.cmap;
    const a = map.get(h1), b = map.get(h2);
    const J = force * FIXED_DT;
    if (a) this.contactSide(a, b, J);
    if (b) this.contactSide(b, a, J);
  }
  contactSide(o, other, J) {
    if (o.ct === 1) {
      if (o.state === ST.STATIC) {
        if (other && other.ct === 1 && other.comp && J > other.comp.hitJ) { const c = other.comp; c.hitJ = J; c.hitS = o.s; c.hitX = o.x; c.hitZ = o.z; }
        if (other && other.ct === 3) J *= 0.4; // props are soft
        const k = J / o.jBreak;
        if (k >= 1) this.breakQ.push(o, k > 2.2 ? 0 : 1, other);
        else if (k > 0.45) { o.hp -= k * 40; if (o.hp <= 0) this.breakQ.push(o, 1, other); }
      } else if (o.state === ST.COMP) {
        let k = J / o.jCrush;
        if (other && other.ct === 4) k *= 3; // the rig is a battering ram
        if (k >= 1) this.breakQ.push(o, k > 2.0 ? 0 : 1, other);
        else if (k > 0.35) { o.hp -= k * 30; if (o.hp <= 0) this.breakQ.push(o, 1, other); }
      }
    } else if (o.ct === 2) {
      if (!o.frac && J > o.jFrac) this.fracQ.push(o);
      else if (J > o.mass * 3 && !o.dead) this.G.audio.hit('thud', o.x, o.y, o.z, Math.min(1, J / 300));
    } else if (o.ct === 3) {
      this.G.props.onImpact(o, J, other);
    } else if (o.ct === 5) {
      this.G.weapons.onBallImpact(o, J, other);
    }
  }

  /** Called before world.step: remember compound velocities so crushing can keep momentum. */
  preStep() {
    for (const c of this.compounds) {
      const b = c.body;
      if (b.isSleeping()) continue;
      const v = b.linvel(_v); c.pvx = v.x; c.pvy = v.y; c.pvz = v.z;
      const w = b.angvel(_v); c.pwx = w.x; c.pwy = w.y; c.pwz = w.z;
      c.crush = false;
    }
  }

  /** Called after world.step + event drain. */
  postStep(now) {
    this.now = now;
    const G = this.G;
    // ---- queued breaks from contact forces
    const bq = this.breakQ;
    for (let i = 0; i < bq.length; i += 3) {
      const p = bq[i], mode = bq[i + 1], other = bq[i + 2];
      if (p.state >= ST.DEBRIS) continue;
      let vx = 0, vy = 0, vz = 0;
      if (other) {
        if (other.ct === 1 && other.comp) { const c = other.comp; vx = c.pvx; vy = c.pvy; vz = c.pvz; c.crush = true; }
        else if (other.ct === 2 && !other.dead) { const v = other.body.linvel(_v); vx = v.x; vy = v.y; vz = v.z; }
        else if (other.ct === 4) { vx = other.vx * 1.1; vy = 3; vz = other.vz * 1.1; }
      }
      if (p.state === ST.COMP) {
        p.comp.crush = true;
        this.breakPiece(p, mode, rand(-1.5, 1.5), 0, rand(-1.5, 1.5));
      } else {
        this.breakPiece(p, mode, vx * 0.35, Math.min(0, vy * 0.35), vz * 0.35);
      }
    }
    bq.length = 0;
    const fq = this.fracQ;
    for (let i = 0; i < fq.length; i++) this.fracture(fq[i]);
    fq.length = 0;

    // ---- buckling pillars of failed storeys
    const bk = this.buckles;
    for (let i = bk.length - 1; i >= 0; i--) {
      if (now < bk[i].t) continue;
      const b = bk[i]; bk[i] = bk[bk.length - 1]; bk.pop();
      if (b.p.state === ST.STATIC) this.breakPiece(b.p, 2, b.vx, -1, b.vz);
    }

    if (this.cascades.length) this.stepCascades(now);

    // ---- structural solver
    if (this.dirtyComplex.size) {
      const list = [...this.dirtyComplex]; this.dirtyComplex.clear();
      for (const c of list) this.solveComplex(c);
    }
    if (this.dirtyComp.size) {
      const list = [...this.dirtyComp]; this.dirtyComp.clear();
      for (const c of list) this.splitCompound(c);
    }

    // ---- compounds: momentum carry-through, glass shock, transforms
    for (const c of this.compounds) {
      const b = c.body;
      const sl = b.isSleeping();
      if (sl) { if (c.awake) { c.awake = false; c.written = false; this.readXf(c, b); c.ox = c.x; c.oy = c.y; c.oz = c.z; c.oqx = c.qx; c.oqy = c.qy; c.oqz = c.qz; c.oqw = c.qw; } continue; }
      c.awake = true;
      const lv = b.linvel(_v);
      const v = { x: lv.x, y: lv.y, z: lv.z };
      const dvx = v.x - c.pvx, dvy = v.y - c.pvy, dvz = v.z - c.pvz;
      const dv = Math.hypot(dvx, dvy, dvz);
      if (dv > 3.5 && now - c.born > 0.1) {
        // impact: shed glass, kick up dust, shake
        const frac = Math.min(0.7, dv / 22);
        let n = 0;
        for (const p of c.pieces) if (p.kind === KIND.GLASS && Math.random() < frac) { this.breakPiece(p, 0, 0, 0, 0, n > 2); n++; }
        const cw = this.comWorld(c, b.translation(), b.rotation());
        G.onCompoundImpact(c, dv, cw);
        if (dv > 5 && now - (c.snapT || 0) > 0.22) { c.snapT = now; this.shatterCompound(c, Math.min(1, dv / 16)); }
      }
      // a heavy chunk that has dropped at least half a storey onto standing structure flattens the floor below
      if (v.y < 0) c.fall -= v.y * FIXED_DT;
      if (c.hitS) {
        if (c.solid >= 24 && c.fall > 1.8 && now - c.crushT > 0.3) {
          const cw = this.comWorld(c, b.translation(), b.rotation());
          if (this.crushBelow(c, c.hitS, c.hitX, c.hitZ, cw)) c.crushT = now;
        }
        c.hitS = null; c.hitJ = 0;
      }
      if (c.crush) {
        const k = 0.62;
        b.setLinvel({ x: v.x - dvx * k, y: v.y - dvy * k, z: v.z - dvz * k }, true);
        const w = b.angvel(_v);
        b.setAngvel({ x: w.x + (c.pwx - w.x) * k, y: w.y + (c.pwy - w.y) * k, z: w.z + (c.pwz - w.z) * k }, true);
      }
      c.ox = c.x; c.oy = c.y; c.oz = c.z; c.oqx = c.qx; c.oqy = c.qy; c.oqz = c.qz; c.oqw = c.qw;
      this.readXf(c, b);
      if ((this.G.frame & 31) === 0) { // fell out of the world?
        const cw = this.comWorld(c, b.translation(), b.rotation());
        if (cw.y < -40 || !(cw.y < 1e4)) { for (const p of [...c.pieces]) this.breakPiece(p, 0, 0, 0, 0, true); }
      }
    }

    // ---- debris transforms + recycling
    const D = this.debris;
    for (let i = 0; i < D.length; i++) {
      const d = D[i], b = d.body;
      if (b.isSleeping()) { if (d.awake) { d.awake = false; d.settle = true; } continue; }
      d.awake = true;
      d.ox = d.x; d.oy = d.y; d.oz = d.z; d.oqx = d.qx; d.oqy = d.qy; d.oqz = d.qz; d.oqw = d.qw;
      this.readXf(d, b);
      if (!d.wet && d.y < CANAL.water && d.z > CANAL.z0 && d.z < CANAL.z1) { d.wet = true; G.fx.splash(d.x, d.z, Math.min(2, 0.6 + d.mass * 0.1)); G.audio.hit('splash', d.x, d.y, d.z, 0.5); }
      if (!(d.y >= -40 && d.y < 1e4)) { this.removeDebris(d, true); i--; } // fell out of the world (or the solver blew up)
    }
    let over = D.length - SOFT_CAP;
    if (G.perf.heavy) over = Math.max(over, D.length - SOFT_CAP * 0.6);
    if (over > 0) {
      let n = Math.min(8, over);
      for (let i = 0; i < D.length && n > 0; i++) {
        const d = D[i];
        if (!d.awake || now - d.born > 14 || D.length > HARD_CAP) { this.removeDebris(d); i--; n--; }
      }
    }
  }

  readXf(o, b) {
    const t = b.translation(_v); o.x = t.x; o.y = t.y; o.z = t.z;
    const q = b.rotation(_r); o.qx = q.x; o.qy = q.y; o.qz = q.z; o.qw = q.w;
  }

  // ------------------------------------------------------------------ render sync
  sync(alpha, dt) {
    const m = this.marr;
    let dirty = this.mdirty;
    for (const c of this.compounds) {
      if (!c.awake && c.written) continue;
      const a = c.awake ? alpha : 1;
      c.written = true; dirty = true;
      const x = c.ox + (c.x - c.ox) * a, y = c.oy + (c.y - c.oy) * a, z = c.oz + (c.z - c.oz) * a;
      // nlerp along the short arc; a half-turn in one step would otherwise blend to a zero quaternion
      const sg = c.oqx * c.qx + c.oqy * c.qy + c.oqz * c.qz + c.oqw * c.qw < 0 ? -1 : 1;
      let qx = c.oqx + (c.qx * sg - c.oqx) * a, qy = c.oqy + (c.qy * sg - c.oqy) * a, qz = c.oqz + (c.qz * sg - c.oqz) * a, qw = c.oqw + (c.qw * sg - c.oqw) * a;
      const ql = Math.hypot(qx, qy, qz, qw);
      if (ql > 1e-6) { const il = 1 / ql; qx *= il; qy *= il; qz *= il; qw *= il; } else { qx = c.qx; qy = c.qy; qz = c.qz; qw = c.qw; }
      const x2 = qx + qx, y2 = qy + qy, z2 = qz + qz;
      const xx = qx * x2, xy = qx * y2, xz = qx * z2, yy = qy * y2, yz = qy * z2, zz = qz * z2, wx = qw * x2, wy = qw * y2, wz = qw * z2;
      const r00 = 1 - (yy + zz), r10 = xy + wz, r20 = xz - wy;
      const r01 = xy - wz, r11 = 1 - (xx + zz), r21 = yz + wx;
      const r02 = xz + wy, r12 = yz - wx, r22 = 1 - (xx + yy);
      for (const p of c.pieces) {
        const wxp = x + r00 * p.x + r01 * p.y + r02 * p.z;
        const wyp = y + r10 * p.x + r11 * p.y + r12 * p.z;
        const wzp = z + r20 * p.x + r21 * p.y + r22 * p.z;
        if (p.rq) {
          _qa.set(qx, qy, qz, qw); _qb.set(p.rq[0], p.rq[1], p.rq[2], p.rq[3]); _qa.multiply(_qb);
          this.writeInst(p.inst, wxp, wyp, wzp, _qa, p.hx, p.hy, p.hz);
          continue;
        }
        const o = p.inst * 16, sx = p.hx * 2, sy = p.hy * 2, sz = p.hz * 2;
        m[o] = r00 * sx; m[o + 1] = r10 * sx; m[o + 2] = r20 * sx;
        m[o + 4] = r01 * sy; m[o + 5] = r11 * sy; m[o + 6] = r21 * sy;
        m[o + 8] = r02 * sz; m[o + 9] = r12 * sz; m[o + 10] = r22 * sz;
        m[o + 12] = wxp; m[o + 13] = wyp; m[o + 14] = wzp; m[o + 15] = 1;
      }
    }
    const D = this.debris;
    const q = _r;
    for (let i = 0; i < D.length; i++) {
      const d = D[i];
      if (!d.awake) {
        if (!d.settle) continue;
        d.settle = false;
        q.x = d.qx; q.y = d.qy; q.z = d.qz; q.w = d.qw;
        this.writeInst(d.inst, d.x, d.y, d.z, q, d.hx, d.hy, d.hz); dirty = true;
        continue;
      }
      dirty = true;
      const sg = d.oqx * d.qx + d.oqy * d.qy + d.oqz * d.qz + d.oqw * d.qw < 0 ? -1 : 1;
      const qx = d.oqx + (d.qx * sg - d.oqx) * alpha, qy = d.oqy + (d.qy * sg - d.oqy) * alpha, qz = d.oqz + (d.qz * sg - d.oqz) * alpha, qw = d.oqw + (d.qw * sg - d.oqw) * alpha;
      const ql = Math.hypot(qx, qy, qz, qw);
      if (ql > 1e-6) { const il = 1 / ql; q.x = qx * il; q.y = qy * il; q.z = qz * il; q.w = qw * il; } else { q.x = d.qx; q.y = d.qy; q.z = d.qz; q.w = d.qw; }
      this.writeInst(d.inst, d.ox + (d.x - d.ox) * alpha, d.oy + (d.y - d.oy) * alpha, d.oz + (d.z - d.oz) * alpha, q, d.hx, d.hy, d.hz);
    }
    const dy = this.dying;
    for (let i = dy.length - 1; i >= 0; i--) {
      const d = dy[i];
      d.dieT += dt;
      const k = 1 - d.dieT / 0.4;
      if (k <= 0) {
        this.hideInst(d.inst); if (d.pooled) this.free.push(d.inst);
        dy[i] = dy[dy.length - 1]; dy.pop();
      } else {
        q.x = d.qx; q.y = d.qy; q.z = d.qz; q.w = d.qw;
        this.writeInst(d.inst, d.x, d.y - (1 - k) * d.hy, d.z, q, d.hx * k, d.hy * k, d.hz * k);
      }
      dirty = true;
    }
    if (dirty) { this.mesh.instanceMatrix.needsUpdate = true; this.mdirty = false; }
    if (this.cdirty) { this.mesh.instanceColor.needsUpdate = true; this.ssAttr.needsUpdate = true; this.cdirty = false; }
  }

  get destruction() { return this.totalValue > 0 ? this.destroyedValue / this.totalValue : 0; }
}
