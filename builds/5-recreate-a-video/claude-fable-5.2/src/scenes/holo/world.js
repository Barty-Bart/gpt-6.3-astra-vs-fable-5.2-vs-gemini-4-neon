// Static hologram port world for the `holo` scene (all procedural).
// Axes: +x east, +z south (open sea), y up. Sea level y = 0.
// Quay: x∈[-190,60], z∈[-5,57]. Container ships are moored along its south face (z 59..74) under quay cranes
// with raised booms. A second channel with ships lies north of the quay, then a hinterland of yards.
import * as THREE from 'three';
import { rng } from '../../core/util.js';
import { LineBuf, BoxBatch, hullGeometry, gridMeshMaterial } from './prims.js';

export const QUAY = { x0: -190, x1: 60, z0: -5, z1: 57, top: 2 };
export const SHIPS = [ // moored along the south face, bow to the east
  { x0: -185, L: 60, zc: 66.5, B: 15, D: 6.5 },
  { x0: -118, L: 58, zc: 66.5, B: 15, D: 6.5 },
  { x0: -52, L: 58, zc: 66.5, B: 15, D: 6.5 },
  { x0: 12, L: 46, zc: 66.5, B: 14, D: 6 },
];
const BACK_SHIPS = [ { x0: -176, L: 50 }, { x0: -112, L: 54 }, { x0: -46, L: 50 }, { x0: 14, L: 40 } ].map((s) => ({ ...s, zc: -15.5, B: 13, D: 5.5 }));

function crane(lb, x, bright = 1) {
  const y0 = QUAY.top, yP = 26, zs = 54.5, zl = 41, hw = 5.2, c = bright;
  for (const sx of [-hw, hw]) {
    lb.beam([x + sx, y0, zs], [x + sx, yP, zs], 0.45, c); lb.beam([x + sx, y0, zl], [x + sx, yP, zl], 0.45, c);
    lb.beam([x + sx, 9, zl], [x + sx, 9, zs], 0.35, c * 0.8); lb.beam([x + sx, yP, zl - 5], [x + sx, yP, zs + 2.5], 0.4, c);
    lb.seg([x + sx, 9, zl], [x + sx, yP, zs], c * 0.6); lb.seg([x + sx, 9, zs], [x + sx, yP, zl], c * 0.6);
    // A-frame + back stays
    lb.beam([x + sx, yP, zs - 1], [x + sx * 0.25, 44, 49], 0.3, c); lb.beam([x + sx, yP, zl + 1], [x + sx * 0.25, 44, 49], 0.3, c);
    lb.seg([x + sx * 0.25, 44, 49], [x + sx, yP + 1, zl - 5], c * 0.7);
  }
  for (const z of [zs, zl]) { lb.beam([x - hw, yP, z], [x + hw, yP, z], 0.4, c); lb.beam([x - hw, 9, z], [x + hw, 9, z], 0.3, c * 0.8); lb.seg([x - hw, 9, z], [x + hw, yP, z], c * 0.5); lb.seg([x + hw, 9, z], [x - hw, yP, z], c * 0.5); }
  lb.seg([x - hw * 0.25, 44, 49], [x + hw * 0.25, 44, 49], c);
  // raised boom (lattice): hinge at the sea-side legs, pointing up and out over the ship
  const hz = zs + 2.5, a = 1.02, bl = 36, tip = [0, yP + Math.sin(a) * bl, hz + Math.cos(a) * bl];
  for (const sx of [-2.2, 2.2]) {
    lb.beam([x + sx, yP, hz], [x + sx, tip[1], tip[2]], 0.28, c);
    lb.seg([x + sx * 0.25 / 2.2 * hw, 44, 49], [x + sx, yP + Math.sin(a) * bl * 0.55, hz + Math.cos(a) * bl * 0.55], c * 0.7);
    lb.seg([x + sx * 0.25 / 2.2 * hw, 44, 49], [x + sx, tip[1], tip[2]], c * 0.55);
  }
  for (let k = 1; k <= 7; k++) { const f = k / 7; const yy = yP + Math.sin(a) * bl * f, zz = hz + Math.cos(a) * bl * f; lb.seg([x - 2.2, yy, zz], [x + 2.2, yy, zz], c * 0.6);
    if (k < 7) { const f2 = (k + 1) / 7; lb.seg([x - 2.2, yy, zz], [x + 2.2, yP + Math.sin(a) * bl * f2, hz + Math.cos(a) * bl * f2], c * 0.4); } }
  lb.box(x, yP + 2.2, zl - 1.5, 7.5, 4, 7, c * 0.8); // machinery house
  lb.box(x, yP - 2.2, zs - 3, 3, 2.4, 3, c * 0.7);   // operator cab
}

function shipBoxes(bb, s, R, bright = 1) {
  const { x0, L, zc, B, D } = s;
  const col = [0.42 * bright, 0.66 * bright, 0.95 * bright];
  // superstructure aft + funnel
  bb.add(x0 + L * 0.13, D + 6.5, zc, L * 0.085, 13, B * 0.82, { color: col, fill: 0.05, grid: [3, 8, 9] });
  bb.add(x0 + L * 0.13, D + 14.2, zc, L * 0.05, 2.4, B * 1.0, { color: col, fill: 0.05, grid: [2, 2, 12] });
  bb.add(x0 + L * 0.055, D + 5, zc, 2.6, 10, 3.2, { color: col, fill: 0.04, grid: [2, 5, 2] });
  // container bays
  const bay = 5.6, gap = 0.9, start = x0 + L * 0.2, end = x0 + L * 0.9;
  for (let x = start; x + bay < end; x += bay + gap) {
    const f = (x - x0) / L; const taper = f > 0.74 ? Math.max(0.35, Math.pow(Math.cos(((f - 0.74) / 0.26) * Math.PI / 2), 0.62)) : 1;
    const k = 2 + Math.floor(R() * 4); const h = k * 1.5;
    const rows = Math.max(2, Math.round((B * 0.86 * taper) / 1.45));
    bb.add(x + bay / 2, D + h / 2, zc, bay, h, rows * 1.45, { color: col, fill: 0.045, grid: [2, k, rows] });
  }
}

export function buildWorld() {
  const R = rng(4242);
  const bb = new BoxBatch();
  const lb = new LineBuf();       // near structures (cranes, masts) — depth tested against the boxes
  const far = new LineBuf();      // skyline + mountains (no depth test, own opacity)
  const blue = [0.42, 0.66, 0.95];

  // ---- quay slab + apron markings
  bb.add((QUAY.x0 + QUAY.x1) / 2, QUAY.top / 2, (QUAY.z0 + QUAY.z1) / 2, QUAY.x1 - QUAY.x0, QUAY.top, QUAY.z1 - QUAY.z0, { color: [0.36, 0.56, 0.82], fill: 0.055, grid: [12, 1, 4] });
  // ---- container yard: 12 bays × 5 stripes running north–south
  const bayW = (QUAY.x1 - QUAY.x0 - 6) / 12;
  for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) {
    const x = QUAY.x0 + 3 + i * bayW + 2.2 + j * ((bayW - 3.2) / 5);
    let z = QUAY.z0 + 3;
    while (z < 37) {
      const len = Math.min(8 + R() * 16, 38 - z); if (len < 4) break;
      if (R() > 0.14) { const k = 1 + Math.floor(R() * 3.2); const h = k * 1.3; const br = 0.75 + R() * 0.5;
        bb.add(x, QUAY.top + h / 2, z + len / 2, (bayW - 3.2) / 5 - 0.55, h, len, { color: blue.map((c) => c * br), fill: 0.09 + R() * 0.05, grid: [1, k, Math.max(1, Math.round(len / 3))] }); }
      z += len + 1.2 + R() * 2;
    }
  }
  // ---- moored ships (hull surfaces + container stacks) and cranes
  const hullM = [];
  const all = [...SHIPS, ...BACK_SHIPS];
  for (const s of all) { hullM.push({ s, m: new THREE.Matrix4().makeTranslation(s.x0, 0, s.zc) }); shipBoxes(bb, s, R, s.zc > 0 ? 1 : 0.8); }
  SHIPS.forEach((s, si) => { const n = si === 3 ? 2 : 3; for (let k = 0; k < n; k++) crane(lb, s.x0 + s.L * (0.24 + (0.56 * k) / Math.max(1, n - 1)), si === 0 ? 1.0 : 0.9); });
  // ship masts / rails
  for (const s of all) { const mx = s.x0 + s.L * 0.13; lb.seg([mx, s.D + 15.5, s.zc], [mx, s.D + 21, s.zc], 0.9); lb.seg([mx - 1.5, s.D + 19, s.zc], [mx + 1.5, s.D + 19, s.zc], 0.7);
    const fx = s.x0 + s.L * 0.95; lb.seg([fx, s.D, s.zc], [fx, s.D + 6, s.zc], 0.7); }
  // open-sea ships (seen from above in the network shot + far background in the low shots)
  const sea = [ { x0: -62, L: 44, zc: 232, B: 11, D: 4.5, rot: -0.42 }, { x0: 190, L: 40, zc: 150, B: 10, D: 4, rot: 0.5 }, { x0: 330, L: 46, zc: 60, B: 11, D: 4.5, rot: 1.2 }, { x0: 420, L: 40, zc: 260, B: 10, D: 4, rot: -0.9 } ];
  const seaShips = [];
  for (const s of sea) {
    const m = new THREE.Matrix4().makeRotationY(s.rot).setPosition(s.x0, 0, s.zc); hullM.push({ s, m });
    const loc = { x0: 0, L: s.L, zc: 0, B: s.B, D: s.D };
    const tmp = new BoxBatch(); shipBoxes(tmp, loc, R, 0.9);
    tmp.m.forEach((bm, i) => { bb.m.push(bm.clone().premultiply(m)); bb.col.push(...tmp.col.slice(i * 4, i * 4 + 4)); bb.grid.push(...tmp.grid.slice(i * 3, i * 3 + 3)); bb.n++; });
    seaShips.push(new THREE.Vector3(s.L * 0.5, 8, 0).applyMatrix4(m));
  }
  // one merged hull geometry per hull size is overkill; build each
  const hullGeos = hullM.map(({ s, m }) => hullGeometry(s.L, s.B, s.D, 1.55, [m]));
  // merge hulls
  const pos = [], uv = [], idx = []; let off = 0;
  for (const g of hullGeos) { const p = g.attributes.position.array, u = g.attributes.uv.array, ix = g.index.array; for (let i = 0; i < p.length; i++) pos.push(p[i]); for (let i = 0; i < u.length; i++) uv.push(u[i]); for (let i = 0; i < ix.length; i++) idx.push(ix[i] + off); off += p.length / 3; }
  const hullGeo = new THREE.BufferGeometry(); hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hullGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); hullGeo.setIndex(idx);
  const hull = new THREE.Mesh(hullGeo, gridMeshMaterial({ fill: 0.035 })); hull.frustumCulled = false;
  const hullDepth = new THREE.Mesh(hullGeo, gridMeshMaterial({ depthOnly: true })); hullDepth.frustumCulled = false;

  // ---- hinterland: yards, sheds and tank farms north / east / west of the quay
  const yard = (cx, cz, w, d) => {
    bb.add(cx, 0.3, cz, w, 0.6, d, { color: [0.30, 0.48, 0.70], fill: 0.035, grid: [Math.max(1, Math.round(w / 22)), 1, Math.max(1, Math.round(d / 18))] });
    const kind = R();
    if (kind < 0.45) { // container grid
      const nx = Math.max(2, Math.floor(w / 9)), nz = Math.max(2, Math.floor(d / 8));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (R() > 0.25) { const k = 1 + Math.floor(R() * 3); bb.add(cx - w / 2 + (i + 0.5) * (w / nx), 0.6 + k * 0.65, cz - d / 2 + (j + 0.5) * (d / nz), (w / nx) * 0.72, k * 1.3, (d / nz) * 0.6, { color: blue.map((c) => c * (0.6 + R() * 0.5)), fill: 0.07, grid: [2, k, 1] }); }
    } else if (kind < 0.75) { // tank farm
      const nx = Math.max(2, Math.floor(w / 8)), nz = Math.max(2, Math.floor(d / 8));
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) bb.add(cx - w / 2 + (i + 0.5) * (w / nx), 2.6, cz - d / 2 + (j + 0.5) * (d / nz), 4.6, 4.2, 4.6, { color: blue.map((c) => c * 0.9), fill: 0.10, grid: [2, 2, 2], rotY: 0.785 });
    } else { // sheds
      const n = 2 + Math.floor(R() * 3);
      for (let i = 0; i < n; i++) bb.add(cx - w / 2 + (i + 0.5) * (w / n), 3.2, cz, (w / n) * 0.8, 5.2, d * 0.78, { color: blue.map((c) => c * 0.75), fill: 0.06, grid: [3, 2, Math.max(2, Math.round(d / 6))] });
    }
  };
  for (let gx = -380; gx < 330; gx += 0) { const w = 38 + R() * 46; for (let gz = -40; gz > -260; ) { const d = 28 + R() * 34; if (R() > 0.12) yard(gx + w / 2, gz - d / 2, w - 6, d - 6); gz -= d; } gx += w; }
  for (let gz = 50; gz > -30; gz -= 44) { yard(-232, gz - 18, 56, 36); yard(-305, gz - 18, 60, 36); yard(110, gz - 18, 62, 36); yard(190, gz - 18, 64, 36); }

  // ---- far skyline (east) + scan-line mountains
  const S = rng(99);
  for (let i = 0; i < 420; i++) {
    const z = -900 + S() * 1800, x = 760 + S() * 420 + Math.abs(z) * 0.1;
    const cl = Math.exp(-Math.pow((z - 20 + Math.sin(i) * 200) / 380, 2));
    const h = 8 + S() * 26 + cl * S() * 85, w = 10 + S() * 22;
    far.box(x, h / 2, z, w, h, w, 0.42 + S() * 0.3);
    if (h > 55) { const n = Math.floor(h / 9); for (let k = 1; k < n; k++) { const y = (k / n) * h; far.seg([x - w / 2, y, z - w / 2], [x - w / 2, y, z + w / 2], 0.22); } }
  }
  const ridge = (x, amp, seed, bright) => {
    const f = (z) => { let a = 0, w = 1, fr = 1; for (let o = 0; o < 4; o++) { a += w * (0.5 + 0.5 * Math.sin(z * 0.0021 * fr + seed * (o + 1) * 1.7 + Math.sin(z * 0.0013 * fr + seed))); w *= 0.5; fr *= 2.1; } return Math.max(0, a / 1.9 - 0.18) * amp * (0.55 + 0.45 * Math.sin(z * 0.0007 + seed * 3)); };
    const dz = 18;
    for (let y = 4; y < amp; y += 5.5) { let st = null; for (let z = -3200; z <= 3200; z += dz) { const inside = f(z) > y; if (inside && st === null) st = z; if ((!inside || z + dz > 3200) && st !== null) { far.seg([x, y, st], [x, y, z], bright); st = null; } } }
  };
  ridge(1900, 330, 1.3, 0.16); ridge(2500, 520, 4.1, 0.11);

  const boxes = bb.build();
  const lines = lb.build({ nearBoost: 0.6 });
  const farLines = far.build({ depthTest: false, fog: 0.00025 });
  return { boxes, hull, hullDepth, lines, farLines, seaShips };
}
