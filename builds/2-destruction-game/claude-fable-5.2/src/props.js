// Street furniture, parked cars, moving traffic and the viaduct train.
// Every prop is a dynamic rigid body (asleep until disturbed) rendered through one
// InstancedMesh per prop type.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RAPIER, CG, M, FIXED_DT, queryGroups } from './physics.js';
import { rand, clamp, CANAL } from './util.js';
import { ROADS_X, ROADS_Z, ROAD_HALF, VIADUCT, FOUNTAIN, RAMPS, isFree } from './city.js';

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _v = { x: 0, y: 0, z: 0 }, _r = { x: 0, y: 0, z: 0, w: 1 };

function part(geo, color, emi = 0, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  _e.set(rx, ry, rz); _q.setFromEuler(_e);
  _m4.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
  g.applyMatrix4(_m4);
  g.deleteAttribute('uv');
  const n = g.attributes.position.count;
  const c = new Float32Array(n * 3), e = new Float32Array(n);
  _c.set(color);
  for (let i = 0; i < n; i++) { c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b; e[i] = emi; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  g.setAttribute('aEmi', new THREE.BufferAttribute(e, 1));
  return g;
}
const box = (w, h, d, x, y, z, color, emi = 0, rx = 0, ry = 0, rz = 0) => part(new THREE.BoxGeometry(w, h, d), color, emi, x, y, z, rx, ry, rz);
const cyl = (r0, r1, h, x, y, z, color, emi = 0, seg = 8, rx = 0, rz = 0) => part(new THREE.CylinderGeometry(r0, r1, h, seg), color, emi, x, y, z, rx, 0, rz);
const ico = (r, x, y, z, color, sy = 1) => { const g = new THREE.IcosahedronGeometry(r, 1); g.scale(1, sy, 1); return part(g, color, 0, x, y, z); };

function carGeo(van) {
  const W = van ? 2.2 : 1.9, L = van ? 6.2 : 4.3, H = van ? 1.7 : 0.62;
  const P = [];
  if (van) {
    P.push(box(W, H, L, 0, 0.5 + H / 2, 0, 0xffffff));
    P.push(box(W + 0.02, 0.6, L * 0.62, 0, 1.75, -0.4, 0x16202a));
    P.push(box(W - 0.2, 0.55, 0.06, 0, 1.75, L / 2 + 0.01, 0x16202a));
    P.push(box(W, 0.12, L, 0, 2.26, 0, 0xdddddd));
  } else {
    P.push(box(W, H, L, 0, 0.3 + H / 2, 0, 0xffffff));
    P.push(box(W - 0.2, 0.5, L * 0.5, 0, 1.16, -0.25, 0x16202a));
    P.push(box(W - 0.24, 0.07, L * 0.46, 0, 1.43, -0.25, 0xffffff));
    P.push(box(W - 0.1, 0.12, 0.5, 0, 0.36, L / 2, 0x222428));
  }
  const wy = van ? 0.45 : 0.36, wr = van ? 0.45 : 0.36;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.push(cyl(wr, wr, 0.3, sx * (W / 2 - 0.08), wy, sz * L * 0.31, 0x101012, 0, 10, 0, Math.PI / 2));
  for (const sx of [-1, 1]) {
    P.push(box(0.4, 0.16, 0.06, sx * (W / 2 - 0.35), van ? 0.9 : 0.68, L / 2 + 0.02, 0xfff2d0, 3.2));
    P.push(box(0.4, 0.14, 0.06, sx * (W / 2 - 0.35), van ? 0.9 : 0.7, -L / 2 - 0.02, 0xff2a1a, 2.4));
  }
  return mergeGeometries(P);
}
function trainGeo() {
  const P = [];
  P.push(box(2.9, 2.6, 11, 0, 0.6 + 1.3, 0, 0xffffff));
  P.push(box(2.94, 0.9, 10.2, 0, 2.25, 0, 0x1a2634));
  for (let i = -4; i <= 4; i++) P.push(box(2.96, 0.72, 0.75, 0, 2.25, i * 1.1, 0xffd9a0, 1.4));
  P.push(box(2.94, 0.3, 11.02, 0, 1.2, 0, 0xff7a2e));
  P.push(box(2.5, 0.5, 10, 0, 0.35, 0, 0x202226));
  P.push(box(2.3, 0.2, 9, 0, 3.3, 0, 0x8a8f96));
  for (const sx of [-1, 1]) { P.push(box(0.4, 0.2, 0.08, sx * 0.9, 1.0, 5.52, 0xfff2d0, 4)); P.push(box(0.4, 0.2, 0.08, sx * 0.9, 1.0, -5.52, 0xff2a1a, 3)); }
  return mergeGeometries(P);
}

const TYPES = {
  lamp: {
    cap: 90, value: 0.02, jHit: 25, sound: 'metal', bolted: true,
    geo: () => mergeGeometries([
      cyl(0.2, 0.26, 0.5, 0, 0.25, 0, 0x2c3036), cyl(0.09, 0.12, 7.2, 0, 3.6, 0, 0x3a3f46),
      box(0.12, 0.12, 2.0, 0, 7.15, 0.9, 0x3a3f46), box(0.42, 0.16, 0.9, 0, 7.05, 1.75, 0x2c3036),
      box(0.3, 0.06, 0.7, 0, 6.95, 1.75, 0xffd49a, 2.6),
    ]),
    cols: [{ hx: 0.14, hy: 3.6, hz: 0.14, y: 3.6, d: 2.2 }],
  },
  tree: {
    cap: 120, value: 0.015, jHit: 30, sound: 'thud', bolted: true,
    geo: () => mergeGeometries([
      cyl(0.2, 0.32, 3.4, 0, 1.7, 0, 0x6b4a32, 0, 7),
      ico(1.9, 0, 4.6, 0, 0xffffff, 0.9), ico(1.4, 0.9, 5.6, 0.5, 0xe6e6e6, 0.9), ico(1.3, -0.8, 5.3, -0.6, 0xd2d2d2, 0.9), ico(1.2, 0.2, 3.9, 1.0, 0xbdbdbd, 0.8),
    ]),
    cols: [{ hx: 0.25, hy: 1.7, hz: 0.25, y: 1.7, d: 1.6 }, { ball: 1.6, y: 4.7, d: 0.06 }],
  },
  car: { cap: 64, value: 0.06, jHit: 45, sound: 'metal', hp: 100, geo: () => carGeo(false), cols: [{ hx: 0.95, hy: 0.6, hz: 2.15, y: 0.62, d: 1.25 }] },
  van: { cap: 10, value: 0.1, jHit: 70, sound: 'metal', hp: 140, geo: () => carGeo(true), cols: [{ hx: 1.1, hy: 1.1, hz: 3.1, y: 1.12, d: 0.8 }] },
  train: { cap: 9, value: 2.5, jHit: 500, sound: 'metal', hp: 400, geo: trainGeo, cols: [{ hx: 1.45, hy: 1.6, hz: 5.5, y: 1.62, d: 0.9 }] },
  hydrant: {
    cap: 16, value: 0.01, jHit: 12, sound: 'metal', bolted: true,
    geo: () => mergeGeometries([cyl(0.2, 0.24, 0.8, 0, 0.4, 0, 0xd0281e), cyl(0.14, 0.2, 0.22, 0, 0.9, 0, 0xd0281e), box(0.6, 0.16, 0.16, 0, 0.55, 0, 0xb8b8b8)]),
    cols: [{ hx: 0.22, hy: 0.5, hz: 0.22, y: 0.5, d: 3 }],
  },
  bench: {
    cap: 28, value: 0.005, jHit: 12, sound: 'thud',
    geo: () => mergeGeometries([box(2.0, 0.1, 0.55, 0, 0.5, 0, 0x9a6b3c), box(2.0, 0.5, 0.08, 0, 0.9, -0.26, 0x9a6b3c), box(0.1, 0.5, 0.5, -0.85, 0.25, 0, 0x2c3036), box(0.1, 0.5, 0.5, 0.85, 0.25, 0, 0x2c3036)]),
    cols: [{ hx: 1.0, hy: 0.45, hz: 0.3, y: 0.5, d: 0.9 }],
  },
  bin: {
    cap: 28, value: 0.003, jHit: 6, sound: 'metal',
    geo: () => mergeGeometries([cyl(0.32, 0.27, 0.95, 0, 0.48, 0, 0x2f5d48, 0, 10), cyl(0.34, 0.34, 0.08, 0, 0.98, 0, 0x1c1e22, 0, 10)]),
    cols: [{ hx: 0.3, hy: 0.5, hz: 0.3, y: 0.5, d: 0.8 }],
  },
  tlight: {
    cap: 16, value: 0.03, jHit: 25, sound: 'metal', bolted: true,
    geo: () => mergeGeometries([
      cyl(0.1, 0.14, 5.6, 0, 2.8, 0, 0x26292e), box(0.1, 0.1, 3.4, 0, 5.5, 1.7, 0x26292e), box(0.36, 1.05, 0.3, 0, 5.2, 3.3, 0x15171a),
      box(0.2, 0.2, 0.06, 0, 5.52, 3.47, 0xff3020, 3), box(0.2, 0.2, 0.06, 0, 5.2, 3.47, 0xffb020, 0.4), box(0.2, 0.2, 0.06, 0, 4.88, 3.47, 0x30ff60, 0.4),
    ]),
    cols: [{ hx: 0.14, hy: 2.8, hz: 0.14, y: 2.8, d: 2.2 }, { hx: 0.15, hy: 0.15, hz: 1.7, y: 5.5, z: 1.7, d: 0.6 }],
  },
  cone: {
    cap: 28, value: 0.001, jHit: 2, sound: 'thud',
    geo: () => mergeGeometries([cyl(0.05, 0.26, 0.75, 0, 0.42, 0, 0xff6a1a, 0.25, 10), box(0.6, 0.06, 0.6, 0, 0.03, 0, 0xff6a1a), cyl(0.12, 0.17, 0.16, 0, 0.5, 0, 0xffffff, 0.3, 10)]),
    cols: [{ hx: 0.25, hy: 0.38, hz: 0.25, y: 0.38, d: 0.5 }],
  },
};

const CAR_COLORS = [0xd8362c, 0x2c6fd8, 0xf2f2f0, 0x1d1f24, 0xe8b820, 0x2fa66a, 0x8a8f98, 0xe86a1c, 0x6a3fb8, 0x1fb6c4];
const LEAF = [0x4f8f3a, 0x6aa33c, 0x3f7a3a, 0x5c9a34, 0xd98a2c, 0xc45a2a, 0xe0b030];

// phase helper for the (invisible but obeyed) traffic signal cycle
const lightGreen = (axis, t) => { const p = t % 20; return axis === 'z' ? p < 8 : (p >= 10 && p < 18); };

export class Props {
  constructor(G) {
    this.G = G;
    this.list = [];
    this.lanes = [];
    this.burning = [];
    this.geysers = [];
    this.pending = [];
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.3 });
    mat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aEmi;\nvarying vec3 vEmi;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmi = color.rgb * aEmi;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEmi;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmi;')
        // screen-door dissolve for anything close to the camera, so a tree never hides the rig
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ float cd = length(vViewPosition); if (cd < 12.5) { vec2 fc = floor(gl_FragCoord.xy); if (smoothstep(5.0, 12.5, cd) < fract(52.9829189 * fract(0.06711056 * fc.x + 0.00583715 * fc.y))) discard; } }');
    };
    const matRough = mat.clone(); matRough.roughness = 0.9; matRough.metalness = 0; matRough.onBeforeCompile = mat.onBeforeCompile;
    for (const [name, T] of Object.entries(TYPES)) {
      T.name = name;
      const mesh = new THREE.InstancedMesh(T.geo(), name === 'tree' || name === 'bench' ? matRough : mat, T.cap);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.setColorAt(0, _c.set(0xffffff));
      T.mesh = mesh; T.used = 0; T.dirty = false;
      G.scene.add(mesh);
    }
    this.totalValue = 0;
  }

  clear() {
    this.list.length = 0; this.lanes.length = 0; this.burning.length = 0; this.geysers.length = 0; this.pending.length = 0;
    _m4.makeScale(0, 0, 0);
    for (const T of Object.values(TYPES)) {
      T.used = 0;
      for (let i = 0; i < T.cap; i++) T.mesh.setMatrixAt(i, _m4);
      T.mesh.instanceMatrix.needsUpdate = true;
    }
    this.totalValue = 0;
  }

  /** kin=true: lane vehicle driven kinematically until something wrecks it. */
  spawn(type, x, y, z, yaw, color = 0xffffff, scale = 1, kin = false) {
    const T = TYPES[type];
    if (T.used >= T.cap) return null;
    const G = this.G, world = G.world;
    const q = { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) };
    const fixed = !!T.bolted && !kin;   // bolted street furniture stays put until it is hit
    const desc = (kin ? RAPIER.RigidBodyDesc.kinematicVelocityBased() : fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic().setSleeping(true))
      .setTranslation(x, y, z).setRotation(q).setLinearDamping(0.08).setAngularDamping(0.5);
    const asleep = !kin;
    const body = world.createRigidBody(desc);
    const p = {
      ct: 3, T, type, body, inst: T.used++, scale, color, fixed, kin, state: 0, hp: T.hp || 0, scored: false, exploded: false,
      mass: 0, awake: !asleep, settle: true, snd: 0, yaw, lane: null, speed: 0, cruise: 0, cmdx: 0, cmdz: 0, blocked: 0, home: { x, z },
      x, y, z, qx: q.x, qy: q.y, qz: q.z, qw: q.w, ox: x, oy: y, oz: z, oqx: q.x, oqy: q.y, oqz: q.z, oqw: q.w, cols: [],
    };
    for (const c of T.cols) {
      const cd = c.ball ? RAPIER.ColliderDesc.ball(c.ball) : RAPIER.ColliderDesc.cuboid(c.hx, c.hy, c.hz);
      cd.setTranslation(0, c.y, c.z || 0).setDensity(c.d).setFriction(0.7).setRestitution(0.15).setCollisionGroups(CG.PROP);
      const col = world.createCollider(cd, body);
      p.mass += col.mass();
      p.cols.push(col);
      G.cmap.set(col.handle, p);
    }
    for (const col of p.cols) { col.setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS); col.setContactForceEventThreshold(Math.max(300, p.mass * 7 / FIXED_DT)); }
    T.mesh.setColorAt(p.inst, _c.setHex(color));
    T.mesh.instanceColor.needsUpdate = true;
    this.list.push(p);
    this.totalValue += T.value;
    return p;
  }

  /** Re-use the instance slot + record of a wrecked prop for a fresh vehicle. */
  recycle(p, x, y, z, yaw, color) {
    const G = this.G;
    for (const c of p.cols) G.cmap.delete(c.handle);
    G.world.removeRigidBody(p.body);
    const i = this.list.indexOf(p); if (i >= 0) this.list.splice(i, 1);
    const T = p.T; const inst = p.inst;
    T.used--; // spawn() will hand out T.used as the instance index; temporarily swap
    const save = T.used; T.used = inst;
    const np = this.spawn(p.type, x, y, z, yaw, color, 1, true);
    T.used = save + 1;
    this.totalValue -= T.value;
    return np;
  }

  build(rng) {
    const G = this.G;
    const R = (a, b) => a + rng() * (b - a);
    const pick = (arr) => arr[(rng() * arr.length) | 0];
    const nearCross = (v, roads, m) => roads.some((r) => Math.abs(v - r) < ROAD_HALF + m);
    const inCanal = (z, m = 3) => z > CANAL.z0 - m && z < CANAL.z1 + m;

    // street lamps + trees along the pavements
    const off = ROAD_HALF + 1.5;
    for (const rx of ROADS_X) for (const side of [-1, 1]) {
      let n = 0;
      for (let z = -112; z <= 114; z += 11, n++) {
        if (nearCross(z, ROADS_Z, 5) || inCanal(z, 2)) continue;
        if (n % 2 === 0) this.spawn('lamp', rx + side * off, 0, z, side < 0 ? Math.PI / 2 : -Math.PI / 2);
        else this.spawn('tree', rx + side * (off + 0.4), 0, z, R(0, 6.28), pick(LEAF), R(0.8, 1.15));
      }
    }
    for (const rz of ROADS_Z) for (const side of [-1, 1]) {
      let n = 0;
      for (let x = -114; x <= 114; x += 11, n++) {
        if (nearCross(x, ROADS_X, 5)) continue;
        if (rz === 10 && Math.abs(x) < 6) continue; // keep the plaza ramp approach clear
        if (n % 2 === 0) this.spawn('lamp', x, 0, rz + side * off, side < 0 ? 0 : Math.PI);
        else if (rz !== VIADUCT.z) this.spawn('tree', x, 0, rz + side * (off + 0.4), R(0, 6.28), pick(LEAF), R(0.8, 1.15));
      }
    }
    // traffic lights at the four junctions
    for (const rx of ROADS_X) for (const rz of ROADS_Z) {
      const o = ROAD_HALF + 1.2;
      this.spawn('tlight', rx - o, 0, rz - o, 0); this.spawn('tlight', rx + o, 0, rz + o, Math.PI);
      this.spawn('tlight', rx + o, 0, rz - o, -Math.PI / 2); this.spawn('tlight', rx - o, 0, rz + o, Math.PI / 2);
      this.spawn('hydrant', rx - o - 1.2, 0, rz + o + 1.6, 0);
      this.spawn('bin', rx + o + 1.4, 0, rz - o - 1.8, 0);
    }
    // plaza: ring of trees, benches, bins
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 6.283 + 0.3, r = 13.5;
      const x = FOUNTAIN.x + Math.cos(a) * r, z = FOUNTAIN.z + Math.sin(a) * r;
      if (Math.abs(x) < 6 && z > FOUNTAIN.z) continue;
      this.spawn('tree', x, 0, z, R(0, 6.28), pick(LEAF), R(0.9, 1.2));
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283 + 0.7, r = 9.6;
      const x = FOUNTAIN.x + Math.cos(a) * r, z = FOUNTAIN.z + Math.sin(a) * r;
      if (Math.abs(x) < 5 && z > FOUNTAIN.z) continue;
      this.spawn('bench', x, 0, z, -a + Math.PI / 2 + Math.PI);
    }
    for (const [x, z] of [[-28, -3], [28, -3], [-28, -37], [28, -37], [-14, -38], [14, -38]]) this.spawn('tree', x, 0, z, R(0, 6.28), pick(LEAF), R(0.9, 1.25));
    // canal promenade
    for (let x = -114; x <= 114; x += 9.5) {
      if (ROADS_X.some((r) => Math.abs(x - r) < 12) || Math.abs(x) < 9) continue;
      if (isFree(x, 47.5, 0.5)) this.spawn('tree', x, 0, 47.5, R(0, 6.28), pick(LEAF), R(0.85, 1.1));
      if (isFree(x + 4.7, 49, 0.2)) this.spawn(rng() < 0.6 ? 'bench' : 'bin', x + 4.7, 0, 49, Math.PI);
    }
    // south bank park
    for (let i = 0, n = 0; i < 400 && n < 26; i++) {
      const x = R(-114, 114), z = R(77, 118);
      if (!isFree(x, z, 3) || (z > 85 && z < 91.5)) continue;
      this.spawn('tree', x, 0, z, R(0, 6.28), pick(LEAF), R(0.9, 1.4)); n++;
    }
    for (let x = -100; x <= 100; x += 20) if (isFree(x, 92.4, 1)) this.spawn('bench', x, 0, 92.4, Math.PI);
    // cones around the ramps
    for (const r of RAMPS) {
      const c = Math.cos(r.yaw), s = Math.sin(r.yaw);
      for (const sx of [-1, 1]) for (const t of [0.6, 0.2]) {
        const lx = sx * (r.w / 2 + 0.8), lz = r.len * t;
        this.spawn('cone', r.x + lx * c + lz * s, 0, r.z - lx * s + lz * c, 0);
      }
    }
    // car parks
    const park = (x0, x1, z, yaw) => {
      for (let x = x0; x <= x1; x += 3.2) {
        if (rng() < 0.3) continue;
        if (RAMPS.some((r) => Math.abs(x - r.x) < 9 && Math.abs(z - r.z) < 9)) continue;
        if (rng() < 0.1) this.spawn('van', x + 0.2, 0.05, z - 0.4, yaw, pick([0xf2f2f0, 0xe8b820, 0x2c6fd8]));
        else this.spawn('car', x, 0.05, z, yaw + (rng() < 0.5 ? Math.PI : 0), pick(CAR_COLORS));
      }
    };
    park(-29.4, 30, -91, 0); park(55.2, 90, 22.3, 0); park(-112.8, -86, 22.3, 0);
    // a few kerb-side stragglers
    for (const [x, z, yaw] of [[-30, -44.5, Math.PI / 2], [20, 4.5, Math.PI / 2], [-70, 4.3, Math.PI / 2], [70, 15.6, -Math.PI / 2], [-36.4, -20, 0], [47.6, 30, 0], [-47.6, -84, 0], [36.4, -96, 0]])
      this.spawn('car', x, 0.05, z, yaw, pick(CAR_COLORS));

    // ---- traffic lanes
    const L = (axis, c, dir) => ({ axis, c, dir, type: 'car', cars: [], timer: R(2, 8), y: 0.05, max: 2, speed: [9, 13], end: 170, gap: 0 });
    for (const rx of ROADS_X) { this.lanes.push(L('z', rx - 3, 1), L('z', rx + 3, -1)); }
    for (const rz of ROADS_Z) { this.lanes.push(L('x', rz + 3, 1), L('x', rz - 3, -1)); }
    for (const ln of this.lanes) {
      const a = R(-110, -30), b = R(45, 110);
      this.spawnOnLane(ln, a); this.spawnOnLane(ln, b);
    }
    this.trainLane = { axis: 'x', c: VIADUCT.z, dir: 1, type: 'train', cars: [], timer: 0, y: VIADUCT.top + 0.18, max: 3, speed: [17, 17], end: 330, gap: 11.7 };
    this.lanes.push(this.trainLane);
    for (let i = 0; i < 3; i++) this.spawnOnLane(this.trainLane, -150 - i * 11.7);
  }

  spawnOnLane(ln, along, recycleOK = false) {
    const T = TYPES[ln.type];
    const yaw = ln.axis === 'z' ? (ln.dir > 0 ? 0 : Math.PI) : (ln.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
    const x = ln.axis === 'z' ? ln.c : along, z = ln.axis === 'z' ? along : ln.c;
    const color = ln.type === 'train' ? 0xe8ecf0 : CAR_COLORS[(Math.random() * CAR_COLORS.length) | 0];
    let p = null;
    if (T.used < T.cap) p = this.spawn(ln.type, x, ln.y, z, yaw, color, 1, true);
    else if (recycleOK) {
      let old = null;
      for (const q of this.list) if (q.type === ln.type && q.state === 2 && !q.keep) { old = q; break; }
      if (old) p = this.recycle(old, x, ln.y, z, yaw, color);
    }
    if (!p) return null;
    p.state = 1; p.lane = ln; p.cruise = rand(ln.speed[0], ln.speed[1]); p.speed = p.cruise;
    ln.cars.push(p);
    return p;
  }

  // ------------------------------------------------------------------ interaction
  score(p) {
    if (p.scored) return;
    p.scored = true;
    this.G.onPropDestroyed(p);
    if (p.type === 'hydrant') this.geysers.push({ x: p.home.x, z: p.home.z, t: 9 });
  }
  /** Release a bolted / kinematic prop into the dynamic simulation. */
  free(p) {
    if (!p.fixed && !p.kin) return;
    p.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
    if (p.kin) p.body.setLinvel({ x: p.cmdx, y: 0, z: p.cmdz }, true);
    p.fixed = false; p.kin = false; p.awake = true;
  }
  wreck(p) {
    this.free(p);
    if (p.state === 1) {
      const i = p.lane.cars.indexOf(p); if (i >= 0) p.lane.cars.splice(i, 1);
      p.wreckedAt = this.G.time;
    }
    p.state = 2;
    this.score(p);
  }
  /** Player rig (or a wrecking ball) slammed into this prop. */
  launch(p, vx, vy, vz, px, py, pz) {
    const G = this.G;
    this.wreck(p);
    const m = p.mass;
    p.body.applyImpulse({ x: vx * m, y: vy * m, z: vz * m }, true);
    p.body.applyTorqueImpulse({ x: rand(-1, 1) * m * 2.5, y: rand(-1, 1) * m * 2.5, z: rand(-1, 1) * m * 2.5 }, true);
    const sp = Math.hypot(vx, vy, vz);
    if (G.time - p.snd > 0.25) {
      p.snd = G.time;
      G.audio.hit(p.T.sound, px, py, pz, clamp(0.35 + sp * 0.03 + m * 0.02, 0.3, 1.2));
      if (p.T.sound === 'metal') G.fx.sparks(px, py + 0.5, pz, 8 + Math.min(14, sp), 9 + sp * 0.4, vx * 0.3, 2, vz * 0.3);
      else if (p.type === 'tree') G.fx.chunks(px, py + 4, pz, 1.4, 1.2, 1.4, 8, p.color, vx * 0.4, 3, vz * 0.4, 5, 0, 0.7);
    }
    if (p.hp > 0) this.hurt(p, sp * 3.2);
  }
  /** Radial blast from an explosion. */
  blast(p, cx, cy, cz, radius, power) {
    const dx = p.x - cx, dy = p.y + 1 - cy, dz = p.z - cz;
    const d = Math.hypot(dx, dy, dz);
    if (d > radius * 1.25) return;
    const k = clamp(1 - d / (radius * 1.25), 0, 1);
    const il = 1 / Math.max(0.5, d);
    const sp = (9 + 22 * k) * power;
    this.wreck(p);
    const m = p.mass;
    p.body.applyImpulse({ x: dx * il * sp * m, y: (dy * il * sp * 0.5 + 6 * k * power + 3) * m, z: dz * il * sp * m }, true);
    p.body.applyTorqueImpulse({ x: rand(-1, 1) * m * 4 * k, y: rand(-1, 1) * m * 4 * k, z: rand(-1, 1) * m * 4 * k }, true);
    if (p.hp > 0) this.hurt(p, 160 * k * power);
  }
  hurt(p, dmg) {
    if (p.exploded || !(p.hp > 0)) return;
    p.hp -= dmg;
    if (p.hp <= 0) { p.exploded = true; this.pending.push({ p, t: rand(0.12, 0.45) }); }
  }
  onImpact(p, J, other) {
    const G = this.G;
    if (J < p.T.jHit || (other && other.ct === 3 && J < p.T.jHit * 2)) return;
    if (p.state !== 2) this.wreck(p);
    if (other && other.ct === 3 && other.state === 1) this.wreck(other);
    if (G.time - p.snd > 0.3) {
      p.snd = G.time;
      G.audio.hit(p.T.sound, p.x, p.y, p.z, clamp(J / (p.mass * 14), 0.25, 1));
      if (p.T.sound === 'metal' && J > p.mass * 6) G.fx.sparks(p.x, p.y + 0.6, p.z, 6, 8);
    }
    if (p.hp > 0 && J > p.mass * 5) this.hurt(p, J / p.mass * 3);
  }

  // ------------------------------------------------------------------ simulation
  preStep(dt, time) {
    const G = this.G;
    // lane vehicles
    for (const ln of this.lanes) {
      const isTrain = ln.type === 'train';
      for (let i = ln.cars.length - 1; i >= 0; i--) {
        const p = ln.cars[i];
        const along = ln.axis === 'z' ? p.z : p.x;
        const s = along * ln.dir;
        if (s > ln.end) { // off the far end: wrap around
          const na = -ln.end * ln.dir;
          const t = ln.axis === 'z' ? { x: ln.c, y: ln.y, z: na } : { x: na, y: ln.y, z: ln.c };
          p.body.setTranslation(t, true);
          p.x = p.ox = t.x; p.y = p.oy = t.y; p.z = p.oz = t.z;
          continue;
        }
        let target = p.cruise;
        if (!isTrain) {
          // signals
          const cross = ln.axis === 'z' ? ROADS_Z : ROADS_X;
          for (const c of cross) {
            const stop = c * ln.dir - (ROAD_HALF + 3.2);
            const dist = stop - s;
            if (dist > -1 && dist < 13 && !lightGreen(ln.axis, time)) target = Math.min(target, Math.max(0, dist - 0.8) * 1.3);
          }
          // car ahead
          for (const o of ln.cars) {
            if (o === p) continue;
            const gap = (ln.axis === 'z' ? o.z : o.x) * ln.dir - s;
            if (gap > 0 && gap < 11) target = Math.min(target, Math.max(0, gap - 6.5) * 1.5);
          }
          // obstacles: rubble, the rig, wrecks
          if (((p.inst + G.frame) & 3) === 0) {
            const dx = ln.axis === 'x' ? ln.dir : 0, dz = ln.axis === 'z' ? ln.dir : 0;
            const ray = new RAPIER.Ray({ x: p.x + dx * 2.4, y: p.y + 0.7, z: p.z + dz * 2.4 }, { x: dx, y: 0, z: dz });
            const hit = G.world.castRay(ray, 7, true, undefined, queryGroups(M.DEBRIS | M.VEHICLE | M.PROP | M.STATIC | M.BALL), undefined, p.body);
            p.blockD = hit ? hit.timeOfImpact : -1;
          }
        }
        // is there still road / track under the nose?
        if (((p.inst + G.frame) & 3) === 1) {
          const dx = ln.axis === 'x' ? ln.dir : 0, dz = ln.axis === 'z' ? ln.dir : 0, nose = isTrain ? 5 : 1.6;
          const ray = new RAPIER.Ray({ x: p.x + dx * nose, y: p.y + 0.6, z: p.z + dz * nose }, { x: 0, y: -1, z: 0 });
          if (!G.world.castRay(ray, 1.6, true, undefined, queryGroups(M.GROUND | M.STATIC))) {
            p.cmdx = ln.axis === 'x' ? p.speed * ln.dir : 0; p.cmdz = ln.axis === 'z' ? p.speed * ln.dir : 0;
            this.wreck(p);
            if (isTrain) G.onTrainDerailed(p);
            continue;
          }
        }
        if (!isTrain) {
          if (p.blockD >= 0) {
            target = Math.min(target, Math.max(0, p.blockD - 2.5) * 1.5);
            p.blocked += dt;
            if (p.blocked > 1.5 && Math.random() < dt * 0.6) { G.audio.hit('horn', p.x, p.y, p.z, 0.7); p.blocked = 0; }
          } else p.blocked = 0;
        }
        p.speed += clamp(target - p.speed, -16 * dt, 6 * dt);
        if (ln.axis === 'z') { p.cmdx = 0; p.cmdz = p.speed * ln.dir; } else { p.cmdx = p.speed * ln.dir; p.cmdz = 0; }
        p.body.setLinvel({ x: p.cmdx, y: 0, z: p.cmdz }, true);
      }
      // respawn
      if (ln.cars.length < ln.max) {
        ln.timer -= dt;
        if (ln.timer <= 0) {
          ln.timer = isTrain ? 14 : rand(5, 11);
          if (isTrain) { if (ln.cars.length === 0) for (let i = 0; i < 3; i++) this.spawnOnLane(ln, (-ln.end + 20 - i * ln.gap) * ln.dir, true); }
          else this.spawnOnLane(ln, -ln.end * ln.dir, true);
        }
      }
    }
    // delayed car explosions (chain reactions)
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const e = this.pending[i]; e.t -= dt;
      if (e.t > 0) continue;
      this.pending.splice(i, 1);
      const p = e.p;
      if (p.body && this.list.includes(p)) {
        const big = p.type === 'train' ? 1.6 : (p.type === 'van' ? 1.2 : 1);
        G.weapons.explode(p.x, p.y + 0.8, p.z, 5.5 * big, 0.55 * big, true);
        p.body.applyImpulse({ x: rand(-2, 2) * p.mass, y: rand(7, 12) * p.mass, z: rand(-2, 2) * p.mass }, true);
        p.body.applyTorqueImpulse({ x: rand(-6, 6) * p.mass, y: rand(-3, 3) * p.mass, z: rand(-6, 6) * p.mass }, true);
        p.T.mesh.setColorAt(p.inst, _c.setHex(0x1c1a18)); p.T.mesh.instanceColor.needsUpdate = true;
        this.burning.push({ p, t: 7 });
        this.wreck(p);
        G.onCarExploded(p);
      }
    }
  }

  postStep(time) {
    const G = this.G, L = this.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i], b = p.body;
      if (p.fixed) continue;
      if (b.isSleeping()) { if (p.awake) { p.awake = false; p.settle = true; } continue; }
      p.awake = true;
      p.ox = p.x; p.oy = p.y; p.oz = p.z; p.oqx = p.qx; p.oqy = p.qy; p.oqz = p.qz; p.oqw = p.qw;
      const t = b.translation(_v); p.x = t.x; p.y = t.y; p.z = t.z;
      const q = b.rotation(_r); p.qx = q.x; p.qy = q.y; p.qz = q.z; p.qw = q.w;
      if (p.state === 0 && !p.scored) {
        // toppled or shoved street furniture counts as destroyed
        const upY = 1 - 2 * (p.qx * p.qx + p.qz * p.qz);
        if (upY < 0.75 || Math.hypot(p.x - p.home.x, p.z - p.home.z) > 1.5) this.score(p);
      }
      if (!p.wet && p.y < CANAL.water - 0.2 && p.z > CANAL.z0 && p.z < CANAL.z1) { p.wet = true; G.fx.splash(p.x, p.z, 1.6); G.audio.hit('splash', p.x, p.y, p.z, 0.8); }
      if (p.y < -30) { b.setTranslation({ x: p.x, y: -29, z: p.z }, false); b.setLinvel({ x: 0, y: 0, z: 0 }, false); b.sleep(); }
    }
  }

  update(dt) {
    const fx = this.G.fx;
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const b = this.burning[i]; b.t -= dt;
      if (b.t <= 0 || !this.list.includes(b.p)) { this.burning.splice(i, 1); continue; }
      if (Math.random() < dt * 14) fx.smoke(b.p.x, b.p.y + 1.2, b.p.z, 0.9, 1, 0.08);
      if (Math.random() < dt * 22 && b.t > 2) fx.fire.spawn(b.p.x + rand(-0.6, 0.6), b.p.y + 1, b.p.z + rand(-0.6, 0.6), rand(-0.5, 0.5), rand(2, 4.5), rand(-0.5, 0.5), rand(0.3, 0.6), rand(0.9, 1.5), 0.2, 1, rand(0.45, 0.7), 0.15, 0.8, 0.5, 2);
    }
    for (let i = this.geysers.length - 1; i >= 0; i--) {
      const g = this.geysers[i]; g.t -= dt;
      if (g.t <= 0) { this.geysers.splice(i, 1); continue; }
      if (Math.random() < dt * 60) fx.waterJet(g.x, 0.2, g.z);
    }
  }

  sync(alpha) {
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      if (!p.awake) {
        if (!p.settle) continue;
        p.settle = false;
        _q.set(p.qx, p.qy, p.qz, p.qw); _p.set(p.x, p.y, p.z);
      } else {
        _q.set(p.oqx + (p.qx - p.oqx) * alpha, p.oqy + (p.qy - p.oqy) * alpha, p.oqz + (p.qz - p.oqz) * alpha, p.oqw + (p.qw - p.oqw) * alpha).normalize();
        _p.set(p.ox + (p.x - p.ox) * alpha, p.oy + (p.y - p.oy) * alpha, p.oz + (p.z - p.oz) * alpha);
      }
      _m4.compose(_p, _q, _s.set(p.scale, p.scale, p.scale));
      _m4.toArray(p.T.mesh.instanceMatrix.array, p.inst * 16);
      p.T.dirty = true;
    }
    for (const T of Object.values(TYPES)) if (T.dirty) { T.mesh.instanceMatrix.needsUpdate = true; T.dirty = false; }
  }
}
