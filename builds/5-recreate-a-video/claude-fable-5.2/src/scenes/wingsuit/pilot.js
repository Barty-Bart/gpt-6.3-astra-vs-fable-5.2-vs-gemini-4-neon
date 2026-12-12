// Wingsuit pilot: rigid body parts modelled in Blender (assets/wingsuit/pilot_parts.glb, see blender/wingsuit_pilot.py)
// rigged here with simple forward kinematics, plus procedurally generated inflatable quilted wing membranes that
// are re-skinned every frame between the arm / body / leg joints.
// Pilot local frame: +Y head, +Z chest/face direction, +X pilot's left.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { lerp, clamp } from '../../core/util.js';

export async function loadPilotParts(url = '/assets/wingsuit/pilot_parts.glb') {
  const gltf = await new GLTFLoader().loadAsync(url);
  const parts = {};
  for (const node of gltf.scene.children) {
    const meshes = [];
    node.updateMatrixWorld(true);
    node.traverse((o) => { if (o.isMesh) meshes.push({ geo: o.geometry, mat: o.material.name }); });
    parts[node.name] = meshes;
  }
  return parts;
}

function quiltTexture(THREEref) {
  // grayscale bump: inflated cells (bright centre, dark seam) with fine cross-stitching
  const c = document.createElement('canvas'); c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const img = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = x / 256, v = y / 256;
    const cell = Math.pow(Math.abs(Math.sin(Math.PI * u)), 0.55);            // one cell across u
    const stitch = 0.82 + 0.18 * Math.pow(Math.abs(Math.sin(Math.PI * v * 4 + Math.sin(u * Math.PI * 2) * 0.6)), 0.4); // pillow rows
    const val = Math.round(255 * cell * stitch);
    const i = (y * 256 + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = val; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8;
  return t;
}
let _quilt = null;

const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V();

function polyAt(pts, k, out) { // point at arc-length fraction k along polyline
  let total = 0; const L = [];
  for (let i = 1; i < pts.length; i++) { const l = pts[i].distanceTo(pts[i - 1]); L.push(l); total += l; }
  let d = clamp(k) * total;
  for (let i = 0; i < L.length; i++) { if (d <= L[i] || i === L.length - 1) return out.lerpVectors(pts[i], pts[i + 1], L[i] > 1e-6 ? clamp(d / L[i]) : 0); d -= L[i]; }
  return out.copy(pts[pts.length - 1]);
}

class Membrane {
  constructor(ns, nc, cells, material) {
    this.ns = ns; this.nc = nc; this.cells = cells;
    // chord samples: dense near the trailing edge for the trim band
    this.cs = []; for (let i = 0; i <= nc; i++) this.cs.push(0.93 * i / nc); this.cs.push(0.945, 0.96, 0.985, 1.0);
    const rows = this.cs.length, cols = ns + 1, n = rows * cols * 2;
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2); const idx = [];
    for (let layer = 0; layer < 2; layer++) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = (layer * rows * cols + j * cols + i);
      uv[k * 2] = (i / ns) * cells; uv[k * 2 + 1] = this.cs[j] * 3.0;
      if (i < ns && j < rows - 1) {
        const a = k, b = k + 1, c2 = k + cols, d = k + cols + 1;
        if (layer === 0) idx.push(a, c2, b, b, c2, d); else idx.push(a, b, c2, b, d, c2);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material); this.mesh.frustumCulled = false;
    this.tmp = Array.from({ length: rows * cols }, V);
  }
  /** surf(s,c,out) gives the mid-surface; thick = max half thickness; sign = +1/-1 which side is "top" (pilot's back = -Z) */
  build(surf, thick, suitCol, bandCol, darkCol) {
    const { ns, cs, cells } = this; const rows = cs.length, cols = ns + 1; const P = this.tmp;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) surf(i / ns, cs[j], P[j * cols + i]);
    const pos = this.pos, col = this.col; const n = _a, ds = _b, dc = _c;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const p = P[j * cols + i];
      const i0 = Math.max(0, i - 1), i1 = Math.min(ns, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(rows - 1, j + 1);
      ds.subVectors(P[j * cols + i1], P[j * cols + i0]); dc.subVectors(P[j1 * cols + i], P[j0 * cols + i]);
      n.crossVectors(ds, dc); const l = n.length(); if (l > 1e-9) n.multiplyScalar(1 / l); else n.set(0, 0, -1);
      if (n.z > 0) n.negate(); // top = back side
      const s = i / ns, c = cs[j];
      const cell = Math.pow(Math.abs(Math.sin(Math.PI * s * cells)), 0.5);
      const th = thick * Math.pow(Math.sin(Math.PI * Math.min(c * 1.02, 1)), 0.6) * (0.3 + 0.7 * cell) * (1 - 0.55 * s * s);
      for (let layer = 0; layer < 2; layer++) {
        const k = (layer * rows * cols + j * cols + i) * 3; const sg = layer === 0 ? 1 : -0.6;
        pos[k] = p.x + n.x * th * sg; pos[k + 1] = p.y + n.y * th * sg; pos[k + 2] = p.z + n.z * th * sg;
        let cc = suitCol;
        if (c >= 0.944 && c < 0.962) cc = darkCol; else if (c >= 0.962 && c < 0.99) cc = bandCol; else if (c >= 0.99) cc = darkCol;
        const sh = 0.86 + 0.14 * cell; // seams slightly darker
        col[k] = cc.r * sh; col[k + 1] = cc.g * sh; col[k + 2] = cc.b * sh;
      }
    }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.computeVertexNormals();
  }
}

export class Pilot {
  constructor(parts, { suit = 0xe8501a, suit2 = 0xb83a10, helmet = 0xe8501a, band = 0xb9bcc0, envMap = null } = {}) {
    if (!_quilt) _quilt = quiltTexture();
    this.colSuit = new THREE.Color(suit); this.colBand = new THREE.Color(band); this.colDark = new THREE.Color(0x0b0b0d);
    this.wingColor = this.colSuit.clone();
    const std = (color, rough, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, envMap, envMapIntensity: 0.6 });
    this.mats = {
      suit: std(suit, 0.72), suit2: std(suit2, 0.8), black: std(0x0c0c0f, 0.55), reflect: std(0xc8ccd0, 0.35, 0.2),
      helmet: std(helmet, 0.22), visor: std(0x05070c, 0.06, 0.7), metal: std(0x9a9da2, 0.3, 1.0),
    };
    this.matWing = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.62, metalness: 0.0, bumpMap: _quilt, bumpScale: 2.2, side: THREE.DoubleSide, envMap, envMapIntensity: 0.5 });
    const part = (name) => { const g = new THREE.Group(); for (const m of parts[name]) g.add(new THREE.Mesh(m.geo, this.mats[m.mat] || this.mats.suit)); return g; };
    const G = (x, y, z, parent) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const root = this.root = new THREE.Group();
    this.body = G(0, 0, 0, root); // everything hangs here so `root` carries attitude and `body` carries pose offsets
    this.body.add(part('pelvis'));
    const J = this.J = {};
    J.spine = G(0, 0.05, 0, this.body); J.spine.add(part('torso'));
    J.neck = G(0, 0.565, 0, J.spine); J.neck.add(part('head'));
    for (const [sfx, sx] of [['L', 1], ['R', -1]]) {
      const sh = J['sh' + sfx] = G(0.225 * sx, 0.47, 0, J.spine); sh.add(part('upperarm'));
      const el = J['el' + sfx] = G(0, -0.30, 0, sh); el.add(part('forearm'));
      const wr = J['wr' + sfx] = G(0, -0.27, 0, el); wr.add(part('hand'));
      const hip = J['hip' + sfx] = G(0.105 * sx, -0.10, 0, this.body); hip.add(part('thigh'));
      const kn = J['kn' + sfx] = G(0, -0.44, 0, hip); kn.add(part('shin'));
      const an = J['an' + sfx] = G(0, -0.43, 0, kn); an.add(part('foot'));
    }
    this.wingL = new Membrane(40, 12, 10, this.matWing); this.wingR = new Membrane(40, 12, 10, this.matWing); this.wingLeg = new Membrane(28, 12, 7, this.matWing);
    root.add(this.wingL.mesh, this.wingR.mesh, this.wingLeg.mesh);
    this._inv = new THREE.Matrix4();
    this._p = {}; for (const k of ['S', 'E', 'W', 'T', 'H', 'K', 'Q', 'SL', 'SR', 'HL', 'KL', 'AL', 'HR', 'KR', 'AR']) this._p[k] = V();
  }
  setSuitColor(c) { this.mats.suit.color.copy(c); this.mats.suit2.color.copy(c).multiplyScalar(0.78); this.mats.helmet.color.copy(c); this.wingColor.copy(c); }

  /** pose: joint angle dictionary (see POSES). inflate: 0..1 wing pressurisation. */
  setPose(p, inflate = 1) {
    const J = this.J;
    J.spine.rotation.set(p.spine || 0, p.twist || 0, p.lean || 0);
    J.neck.rotation.set(p.neck || 0, p.neckY || 0, 0);
    for (const [sfx, sx] of [['L', 1], ['R', -1]]) {
      const a = p['arm' + sfx], l = p['leg' + sfx];
      J['sh' + sfx].rotation.set(a[0], a[1] * sx, a[2] * sx); J['el' + sfx].rotation.set(a[3], 0, 0); J['wr' + sfx].rotation.set(0, 0, 0);
      J['hip' + sfx].rotation.set(l[0], 0, l[1] * sx); J['kn' + sfx].rotation.set(l[2], 0, 0); J['an' + sfx].rotation.set(l[3], 0, 0);
    }
    this.body.position.set(0, p.bob || 0, 0);
    this.root.updateMatrixWorld(true);
    this._inv.copy(this.root.matrixWorld).invert();
    const loc = (obj, out) => out.setFromMatrixPosition(obj.matrixWorld).applyMatrix4(this._inv);
    const P = this._p;
    for (const [sfx, sx, wing] of [['L', 1, this.wingL], ['R', -1, this.wingR]]) {
      loc(J['sh' + sfx], P.S); loc(J['el' + sfx], P.E); loc(J['wr' + sfx], P.W);
      P.T.subVectors(P.W, P.E).normalize().multiplyScalar(0.17).add(P.W);
      loc(J['hip' + sfx], P.H); loc(J['kn' + sfx], P.K); loc(J['an' + sfx], P.Q);
      P.Q.lerp(P.K, 0.12);
      // nudge attachment points onto the suit surface
      P.S.y -= 0.03; P.H.x += 0.07 * sx; P.K.x += 0.05 * sx; P.Q.x += 0.03 * sx;
      const front = [P.S.clone(), P.E.clone(), P.W.clone(), P.T.clone()], bodyL = [P.S.clone(), P.H.clone(), P.K.clone(), P.Q.clone()];
      const S = P.S.clone(), Q = P.Q.clone(), T = P.T.clone();
      const f = V(), r = V(), b = V(), sq = V();
      wing.build((s, c, out) => {
        polyAt(front, s, f);
        // trailing edge: slightly concave sweep from ankle to wing tip
        r.lerpVectors(Q, T, s); const sag = Math.sin(Math.PI * s) * 0.05; r.y += sag;
        polyAt(bodyL, c, b); sq.lerpVectors(S, Q, c);
        const k = (1 - s) * (1 - s);
        out.lerpVectors(f, r, c).addScaledVector(b.sub(sq), k);
        // billow: membrane bows toward the back when loaded
        out.z -= 0.045 * inflate * Math.sin(Math.PI * c) * Math.sin(Math.PI * Math.min(1, s * 1.15));
      }, 0.05 * inflate + 0.008, this.wingColor, this.colBand, this.colDark);
    }
    loc(J.hipL, P.HL); loc(J.knL, P.KL); loc(J.anL, P.AL); loc(J.hipR, P.HR); loc(J.knR, P.KR); loc(J.anR, P.AR);
    P.HL.x -= 0.06; P.HR.x += 0.06; P.HL.y -= 0.06; P.HR.y -= 0.06; P.AL.y -= 0.05; P.AR.y -= 0.05;
    const LL = [P.HL.clone(), P.KL.clone(), P.AL.clone()], RR = [P.HR.clone(), P.KR.clone(), P.AR.clone()];
    const a2 = V(), b2 = V();
    this.wingLeg.build((s, c, out) => {
      polyAt(LL, c, a2); polyAt(RR, c, b2); out.lerpVectors(a2, b2, s);
      out.z -= 0.04 * inflate * Math.sin(Math.PI * s) * Math.sin(Math.PI * c);
    }, 0.045 * inflate + 0.008, this.wingColor, this.colBand, this.colDark);
  }

  /** world position of a wing surface point (side 'L'/'R', spanwise s, chord c) — used by blueprint annotations */
  wingPoint(side, s, c, out) {
    const w = side === 'L' ? this.wingL : this.wingR; const cols = w.ns + 1;
    let j = 0; while (j < w.cs.length - 1 && w.cs[j] < c) j++;
    const i = Math.round(clamp(s) * w.ns); const k = (j * cols + i) * 3;
    return out.set(w.pos[k], w.pos[k + 1], w.pos[k + 2]).applyMatrix4(this.root.matrixWorld);
  }
}

// ----------------------------------------------------------------------------------------- poses
// arm: [shoulder.x (+ = back), shoulder.y twist, shoulder.z abduction, elbow.x (- = flex forward)]
// leg: [hip.x (- = forward), hip.z abduction, knee.x (+ = flex), ankle.x (+ = toes pointed)]
export function poseRun(phase) {
  const s = Math.sin(phase), c = Math.cos(phase);
  const leg = (ph) => { const sn = Math.sin(ph); return [-0.78 * sn - 0.12, 0.03, 0.28 + 1.15 * Math.pow(Math.max(0, Math.cos(ph - 0.55)), 1.4), 0.15 + 0.35 * Math.max(0, -sn)]; };
  return {
    spine: 0.30, twist: 0.10 * s, lean: 0, neck: -0.22, bob: 0.045 * Math.abs(c),
    armL: [0.75 * s + 0.1, 0, 0.22, -1.25 - 0.2 * s], armR: [-0.75 * s + 0.1, 0, 0.22, -1.25 + 0.2 * s],
    legL: leg(phase), legR: leg(phase + Math.PI),
  };
}
export const POSE_LEAP = {
  spine: 0.12, twist: 0, lean: 0, neck: -0.3, bob: 0,
  armL: [0.35, 0, 0.95, -0.35], armR: [0.35, 0, 0.95, -0.35],
  legL: [0.55, 0.12, 0.55, 0.7], legR: [-0.25, 0.1, 0.75, 0.5],
};
export function poseGlide(spread = 1, flutter = 0) {
  return {
    spine: -0.06, twist: 0, lean: 0, neck: -0.5, bob: 0,
    armL: [0.10 + flutter * 0.03, 0, 0.35 + 0.82 * spread + flutter * 0.02, -0.10], armR: [0.10 - flutter * 0.03, 0, 0.35 + 0.82 * spread - flutter * 0.02, -0.10],
    legL: [0.06, 0.08 + 0.26 * spread, 0.10, 1.05], legR: [0.06, 0.08 + 0.26 * spread, 0.10, 1.05],
  };
}
export function mixPose(a, b, k) {
  const o = {};
  for (const key of Object.keys(a)) {
    const x = a[key], y = b[key] ?? x;
    o[key] = Array.isArray(x) ? x.map((v, i) => lerp(v, y[i], k)) : lerp(x || 0, y || 0, k);
  }
  return o;
}

/** orient a pilot root so its head (+Y) points along `dir` and chest (+Z) faces `down`-ish; roll about heading */
const _m = new THREE.Matrix4(), _x = V(), _y = V(), _z = V(), _q = new THREE.Quaternion();
export function attitude(root, dir, chest, roll = 0) {
  _y.copy(dir).normalize();
  _z.copy(chest).addScaledVector(_y, -chest.dot(_y)).normalize();
  _x.crossVectors(_y, _z);
  _m.makeBasis(_x, _y, _z);
  root.quaternion.setFromRotationMatrix(_m);
  if (roll) { _q.setFromAxisAngle(_y, roll); root.quaternion.premultiply(_q); }
}
