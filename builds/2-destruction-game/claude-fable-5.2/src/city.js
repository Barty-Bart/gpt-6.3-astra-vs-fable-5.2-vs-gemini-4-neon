// City generation: persistent scenery (ground, canal, backdrop skyline, ramps)
// and the destructible structures that are rebuilt on every reset.
import * as THREE from 'three';
import { RAPIER, CG } from './physics.js';
import { KIND, STYLE, makeStructureMaterial } from './structures.js';
import { CANAL } from './util.js';

export const ROADS_X = [-42, 42];         // north-south streets
export const ROADS_Z = [-50, 10];         // east-west streets
export const ROAD_HALF = 6;
export const VIADUCT = { z: -50, top: 9.2, tile: 6, n: 40, x0: -117 };
export const FOUNTAIN = { x: 0, z: -22, r: 6.2 };
export const RAMPS = [
  { x: 0, z: 85, yaw: 0, w: 7.5, len: 13, h: 3.7 },   // canal jump (heading north)
  { x: 0, z: -3, yaw: 0, w: 7.5, len: 12, h: 3.3 },   // plaza, over the fountain
  { x: -18, z: -89, yaw: Math.PI / 2, w: 7, len: 11, h: 3.0 }, // car park, heading west
];

const PAL = {
  blue: { glass: 0x5b8fd8, pillar: 0x39424e, slab: 0x9aa3ad, roof: 0x4b525c },
  teal: { glass: 0x49b8c4, pillar: 0x2f4348, slab: 0xa9b4b6, roof: 0x445055 },
  bronze: { glass: 0xd99a52, pillar: 0x4a3a2c, slab: 0xb3a089, roof: 0x5a4a3c },
  emerald: { glass: 0x46b58a, pillar: 0x2e4038, slab: 0xa5b0a8, roof: 0x47524c },
  rose: { glass: 0xd4788c, pillar: 0x4a3540, slab: 0xb8a8ae, roof: 0x57454d },
  silver: { glass: 0xa9bfd6, pillar: 0x4a5058, slab: 0xc0c5cb, roof: 0x5a6068 },
  violet: { glass: 0x8f7be0, pillar: 0x3a3550, slab: 0xaaa6bc, roof: 0x4a4660 },
  brick: { wall: 0xa8553d, pillar: 0x7a3d2c, slab: 0xc9b9a6, roof: 0x5d5148, awning: true },
  cream: { wall: 0xdcc9a2, pillar: 0xb39c78, slab: 0xe6dcc6, roof: 0x6b6258, awning: true },
  white: { wall: 0xe4e0d8, pillar: 0xb8b4ac, slab: 0xd0ccc4, roof: 0x70706c, awning: true },
  gray: { wall: 0x8e9196, pillar: 0x666a70, slab: 0xb0b3b8, roof: 0x505358 },
  navy: { wall: 0x47608a, pillar: 0x30415e, slab: 0xb9c0cc, roof: 0x3c4658, awning: true },
  ochre: { wall: 0xd09a45, pillar: 0x9a6c2a, slab: 0xe0cfa8, roof: 0x6a5a40, awning: true },
};
const SHOP_TINTS = [0xffd9a0, 0xa0e8ff, 0xffb0c8, 0xc8ffb0, 0xfff0c0];
const AWNINGS = [0xc0392b, 0x1e8e6e, 0x2c5fa8, 0xe0a030, 0x8e44ad];
const NEONS = [0xff3d7f, 0x35e0ff, 0xffd23d, 0x7dff5a, 0xff7a2e, 0xb07bff];

// name, centre, cells, floors, palette, options
const BUILDINGS = [
  // --- north row (behind the viaduct)
  { name: 'Meridian Tower', x: -84, z: -75, nx: 4, nz: 4, floors: 15, pal: 'blue', prune: true, landmark: true, antenna: true,
    shape: (i, k, f) => (f < 10 ? 1 : (i >= 1 && i <= 2 && k >= 1 && k <= 2 ? 1 : 0)) },
  { name: 'Dockside Lofts', x: -101, z: -100, nx: 3, nz: 2, floors: 6, pal: 'brick', tank: true },
  { name: 'Hotel Aurelia', x: -66, z: -100, nx: 3, nz: 3, floors: 7, pal: 'cream', sign: 0xff3d7f },
  { name: 'Bronze Exchange', x: -18, z: -72, nx: 3, nz: 3, floors: 11, pal: 'bronze', landmark: true },
  { name: 'Jade Offices', x: 15, z: -70, nx: 3, nz: 2, floors: 8, pal: 'emerald' },
  { name: 'Northside Depot', x: 0, z: -102, nx: 5, nz: 2, floors: 4, pal: 'gray', sign: 0xffd23d },
  { name: 'Solaris Spire', x: 80, z: -74, nx: 3, nz: 3, floors: 14, pal: 'violet', landmark: true, antenna: true,
    shape: (i, k, f) => (f < 11 ? 1 : (i === 1 && k === 1 ? 1 : 0)) },
  { name: 'Foundry Flats', x: 98, z: -100, nx: 4, nz: 2, floors: 6, pal: 'navy', tank: true },
  { name: 'Alder House', x: 62, z: -100, nx: 3, nz: 2, floors: 5, pal: 'white' },
  // --- middle row
  { name: 'Azure Plaza One', x: -66, z: -24, nx: 3, nz: 3, floors: 12, pal: 'blue', landmark: true, sign: 0x35e0ff },
  { name: 'Canning Works', x: -99, z: -28, nx: 3, nz: 2, floors: 6, pal: 'ochre', tank: true },
  { name: 'Arcade Row', x: -97, z: -7, nx: 4, nz: 2, floors: 2, pal: 'cream', neon: true },
  { name: 'Twin Tides', x: 76, z: -26, nx: 7, nz: 2, floors: 10, pal: 'teal', landmark: true,
    shape: (i, k, f) => (i <= 1 || i >= 5 ? 1 : (k === 1 && f === 6 ? 1 : (k === 1 && f === 5 ? 2 : 0))),
    weak: (i) => i >= 2 && i <= 4,
    grpOf: (i, k, f) => (i <= 2 ? f : (i >= 5 ? 100 + f : null)) },
  { name: 'Corner Deli', x: 104, z: -8, nx: 3, nz: 2, floors: 3, pal: 'brick', neon: true },
  // --- canal front
  { name: 'Rosewater Centre', x: -70, z: 34, nx: 3, nz: 3, floors: 9, pal: 'rose', landmark: true },
  { name: 'Quay Street Mill', x: -100, z: 33, nx: 4, nz: 2, floors: 4, pal: 'brick', tank: true },
  { name: 'Market Hall', x: -20, z: 31, nx: 4, nz: 2, floors: 2, pal: 'white', neon: true },
  { name: 'Lantern Building', x: 24, z: 32, nx: 2, nz: 2, floors: 7, pal: 'bronze' },
  { name: 'Silverline HQ', x: 72, z: 34, nx: 3, nz: 3, floors: 10, pal: 'silver', landmark: true, sign: 0xff7a2e },
  { name: 'Harbour Walk', x: 100, z: 33, nx: 3, nz: 2, floors: 5, pal: 'navy' },
  // --- south bank
  { name: 'Riverside Warehouse', x: -84, z: 100, nx: 5, nz: 3, floors: 3, pal: 'brick', sign: 0x7dff5a },
  { name: 'Southbank Glasshouse', x: 84, z: 98, nx: 3, nz: 3, floors: 6, pal: 'emerald' },
  { name: 'Boathouse', x: 24, z: 106, nx: 3, nz: 2, floors: 2, pal: 'ochre', neon: true },
  // --- plaza kiosks
  { name: 'Kiosk', x: -22, z: -34, nx: 1, nz: 1, floors: 1, pal: 'white', cell: 4.4, neon: true },
  { name: 'Kiosk', x: 22, z: -10, nx: 1, nz: 1, floors: 1, pal: 'navy', cell: 4.4, neon: true },
];

export const footprints = BUILDINGS.map((b) => {
  const c = b.cell || 5;
  return { x0: b.x - (b.nx * c) / 2, x1: b.x + (b.nx * c) / 2, z0: b.z - (b.nz * c) / 2, z1: b.z + (b.nz * c) / 2 };
});
export function isFree(x, z, m = 2) {
  for (const f of footprints) if (x > f.x0 - m && x < f.x1 + m && z > f.z0 - m && z < f.z1 + m) return false;
  for (const r of ROADS_X) if (Math.abs(x - r) < ROAD_HALF + m) return false;
  for (const r of ROADS_Z) if (Math.abs(z - r) < ROAD_HALF + m) return false;
  if (z > CANAL.z0 - m && z < CANAL.z1 + m) return false;
  for (const r of RAMPS) if (Math.abs(x - r.x) < 9 + m && Math.abs(z - r.z) < 22 + m) return false;
  if (Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < FOUNTAIN.r + 2 + m) return false;
  return true;
}

// =====================================================================================
// Destructible structures
// =====================================================================================
function genBuilding(S, rng, o) {
  const { x, z, nx, nz, floors } = o;
  const cell = o.cell || 5, fh = 3.6, fh0 = 5, T = 0.4, PW = 0.45;
  const pal = PAL[o.pal];
  const shape = o.shape || (() => 1);
  const s = S.newStruct(o.name, { cx: x, cz: z, maxSpan: 2, landmark: o.landmark });
  const x0 = x - (nx * cell) / 2, z0 = z - (nz * cell) / 2;
  const cellAt = (i, k, f) => (i < 0 || k < 0 || i >= nx || k >= nz || f < 0 || f >= floors ? 0 : shape(i, k, f));
  const key = (i, k, f) => (f * 64 + k) * 64 + i;
  const yBase = (f) => (f === 0 ? 0 : fh0 + (f - 1) * fh);
  const H = (f) => (f === 0 ? fh0 : fh);
  const isWeak = (i) => (o.weak ? o.weak(i) : false);
  const slabs = new Map(), pillars = new Map();
  const glassy = !!pal.glass;
  const shopTint = SHOP_TINTS[(rng() * SHOP_TINTS.length) | 0];
  const awn = AWNINGS[(rng() * AWNINGS.length) | 0];

  for (let f = 0; f < floors; f++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    if (!cellAt(i, k, f)) continue;
    const roof = cellAt(i, k, f + 1) !== 1;
    const p = S.addPiece(s, KIND.SLAB, x0 + (i + 0.5) * cell, yBase(f) + H(f) - T / 2, z0 + (k + 0.5) * cell,
      cell / 2, T / 2, cell / 2, roof ? pal.roof : pal.slab, STYLE.CONCRETE, isWeak(i) ? { weak: true } : null);
    slabs.set(key(i, k, f), p);
  }
  for (const [kk, p] of slabs) {
    S.link(p, slabs.get(kk + 1) && (kk % 64) + 1 < nx ? slabs.get(kk + 1) : null);
    S.link(p, slabs.get(kk + 64));
  }
  const ADJ = [[-1, -1], [0, -1], [-1, 0], [0, 0]];
  for (let f = 0; f < floors; f++) for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    let any = false, interior = true, weak = true;
    for (const [di, dk] of ADJ) {
      if (cellAt(i + di, k + dk, f) === 1) { any = true; if (!isWeak(i + di)) weak = false; } else interior = false;
    }
    if (!any) continue;
    if (interior && o.prune && !(i % 2 === 0 && k % 2 === 0)) continue;
    const ph = (H(f) - T) / 2;
    const grp = o.grpOf ? o.grpOf(i, k, f) : f;
    const opt = { anchored: f === 0, weak };
    if (grp != null && !weak) opt.grp = grp;
    const p = S.addPiece(s, KIND.PILLAR, x0 + i * cell, yBase(f) + ph, z0 + k * cell, PW, ph, PW, pal.pillar, glassy ? STYLE.METAL : STYLE.CONCRETE, opt);
    pillars.set(key(i, k, f), p);
    for (const [di, dk] of ADJ) {
      const ci = i + di, ck = k + dk;
      if (ci < 0 || ck < 0 || ci >= nx || ck >= nz) continue;
      S.link(p, slabs.get(key(ci, ck, f)));
      if (f > 0) S.link(p, slabs.get(key(ci, ck, f - 1)));
    }
  }
  // facade panels
  const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let f = 0; f < floors; f++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    if (cellAt(i, k, f) !== 1) continue;
    const ph = (H(f) - T) / 2, yc = yBase(f) + ph;
    for (const [dx, dz] of SIDES) {
      if (cellAt(i + dx, k + dz, f) === 1) continue;
      const shop = f === 0 && !isWeak(i);
      let kind, style, color, th;
      if (shop) { kind = KIND.GLASS; style = STYLE.SHOP; color = shopTint; th = 0.1; }
      else if (glassy) { kind = KIND.GLASS; style = STYLE.GLASS; color = pal.glass; th = 0.1; }
      else { kind = KIND.WALL; style = STYLE.WINDOWS; color = pal.wall; th = 0.2; }
      let p, pa, pb, px, pz;
      const opt = isWeak(i) ? { weak: true } : null;
      if (dx !== 0) {
        const ie = dx < 0 ? i : i + 1;
        px = x0 + ie * cell; pz = z0 + (k + 0.5) * cell;
        p = S.addPiece(s, kind, px, yc, pz, th, ph, cell / 2 - PW, color, style, opt);
        pa = pillars.get(key(ie, k, f)); pb = pillars.get(key(ie, k + 1, f));
      } else {
        const ke = dz < 0 ? k : k + 1;
        px = x0 + (i + 0.5) * cell; pz = z0 + ke * cell;
        p = S.addPiece(s, kind, px, yc, pz, cell / 2 - PW, ph, th, color, style, opt);
        pa = pillars.get(key(i, ke, f)); pb = pillars.get(key(i + 1, ke, f));
      }
      S.link(p, pa); S.link(p, pb);
      if (shop && (pal.awning || o.neon)) {
        const out = 0.85;
        if (pal.awning) {
          const a = S.addPiece(s, KIND.DECO, px + dx * out, 3.45, pz + dz * out, dx ? 0.75 : cell / 2 - 0.3, 0.07, dz ? 0.75 : cell / 2 - 0.3, awn, STYLE.CONCRETE);
          S.link(a, pa); S.link(a, pb);
        }
        if (o.neon) {
          const n = S.addPiece(s, KIND.DECO, px + dx * 0.25, 4.15, pz + dz * 0.25, dx ? 0.06 : cell / 2 - 1.0, 0.26, dz ? 0.06 : cell / 2 - 1.0,
            NEONS[(rng() * NEONS.length) | 0], STYLE.NEON);
          S.link(n, pa); S.link(n, pb);
        }
      }
    }
  }
  // roof dressing
  for (let f = 0; f < floors; f++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    if (cellAt(i, k, f) !== 1 || cellAt(i, k, f + 1) === 1) continue;
    const slab = slabs.get(key(i, k, f));
    const top = yBase(f) + H(f);
    const cxp = x0 + (i + 0.5) * cell, czp = z0 + (k + 0.5) * cell;
    const wk = isWeak(i) ? { weak: true } : null;
    for (const [dx, dz] of SIDES) {
      if (cellAt(i + dx, k + dz, f) === 1) continue;
      const pr = S.addPiece(s, KIND.DECO, cxp + dx * (cell / 2 - 0.12), top + 0.32, czp + dz * (cell / 2 - 0.12),
        dx ? 0.12 : cell / 2, 0.32, dz ? 0.12 : cell / 2, pal.pillar, STYLE.CONCRETE, wk);
      S.link(pr, slab);
    }
    if (rng() < 0.34 && !wk && cell > 4.5) {
      const ac = S.addPiece(s, KIND.DECO, cxp + (rng() - 0.5) * 1.5, top + 0.55, czp + (rng() - 0.5) * 1.5, 0.9 + rng() * 0.5, 0.55, 0.7 + rng() * 0.4, 0x8c9096, STYLE.METAL);
      S.link(ac, slab);
    }
  }
  // crown features on the highest roof cell nearest the centre
  let best = null, bestScore = -1;
  for (const [kk, p] of slabs) {
    const f = Math.floor(kk / 4096), k = Math.floor(kk / 64) % 64, i = kk % 64;
    if (cellAt(i, k, f) !== 1 || cellAt(i, k, f + 1) === 1) continue;
    const sc = f * 100 - Math.abs(i + 0.5 - nx / 2) - Math.abs(k + 0.5 - nz / 2);
    if (sc > bestScore) { bestScore = sc; best = p; }
  }
  if (best) {
    const top = best.y + T / 2;
    if (o.antenna) {
      const m1 = S.addPiece(s, KIND.STEEL, best.x, top + 3.5, best.z, 0.16, 3.5, 0.16, 0xb8bcc4, STYLE.METAL);
      const m2 = S.addPiece(s, KIND.DECO, best.x, top + 7.25, best.z, 0.28, 0.28, 0.28, 0xff2a2a, STYLE.NEON);
      S.link(m1, best); S.link(m2, m1);
    }
    if (o.tank) {
      const legs = S.addPiece(s, KIND.STEEL, best.x, top + 0.7, best.z, 0.9, 0.7, 0.9, 0x4a3a30, STYLE.METAL);
      const tank = S.addPiece(s, KIND.DECO, best.x, top + 2.5, best.z, 1.3, 1.1, 1.3, 0x8a5a3c, STYLE.CONCRETE);
      S.link(legs, best); S.link(tank, legs);
    }
    if (o.sign) {
      const post = S.addPiece(s, KIND.STEEL, best.x, top + 1.0, best.z, 1.6, 1.0, 0.12, 0x3a3d44, STYLE.METAL);
      const sign = S.addPiece(s, KIND.DECO, best.x, top + 3.2, best.z, 2.3, 1.2, 0.14, o.sign, STYLE.NEON);
      S.link(post, best); S.link(sign, post);
    }
  }
  return s;
}

function genBridge(S, cx) {
  const s = S.newStruct('Canal Bridge', { cx, cz: 62, maxSpan: 1, landmark: true });
  const tiles = [[], []];
  for (let ix = 0; ix < 2; ix++) for (let iz = 0; iz < 4; iz++) {
    tiles[ix][iz] = S.addPiece(s, KIND.SLAB, cx - 3.5 + ix * 7, -0.3, 54.5 + iz * 5, 3.5, 0.3, 2.5, 0x3b3e44, STYLE.CONCRETE,
      { anchored: iz === 0 || iz === 3, strong: 1.25, value: 0.6 });
  }
  for (let ix = 0; ix < 2; ix++) for (let iz = 0; iz < 4; iz++) {
    if (iz < 3) S.link(tiles[ix][iz], tiles[ix][iz + 1]);
    if (ix === 0) S.link(tiles[0][iz], tiles[1][iz]);
  }
  for (let jz = 0; jz < 3; jz++) for (let ix = 0; ix < 2; ix++) {
    const p = S.addPiece(s, KIND.PILLAR, cx + (ix ? 5 : -5), -1.3, 57 + jz * 5, 0.6, 0.7, 0.6, 0x77736c, STYLE.CONCRETE, { anchored: true });
    S.link(p, tiles[ix][jz]); S.link(p, tiles[ix][jz + 1]);
  }
  const N = 8, RISE = 7.6, RED = 0xd8452c;
  const arches = [];
  for (let side = 0; side < 2; side++) {
    const ax = cx + (side ? 6.7 : -6.7);
    const pts = [];
    for (let j = 0; j <= N; j++) { const t = j / N; pts.push([52 + j * 2.5, RISE * 4 * t * (1 - t)]); }
    const segs = [];
    for (let j = 0; j < N; j++) {
      const [za, ya] = pts[j], [zb, yb] = pts[j + 1];
      const len = Math.hypot(zb - za, yb - ya), ang = -Math.atan2(yb - ya, zb - za);
      const seg = S.addPiece(s, KIND.STEEL, ax, (ya + yb) / 2 + 0.2, (za + zb) / 2, 0.36, 0.36, len / 2 + 0.12, RED, STYLE.METAL,
        { rq: [Math.sin(ang / 2), 0, 0, Math.cos(ang / 2)], anchored: j === 0 || j === N - 1, value: 0.4 });
      if (j > 0) S.link(seg, segs[j - 1]);
      segs.push(seg);
    }
    for (let j = 1; j < N; j++) {
      const [zj, yj] = pts[j];
      const h = S.addPiece(s, KIND.STEEL, ax, yj / 2, zj, 0.09, yj / 2, 0.09, 0xe8e2d6, STYLE.METAL, { value: 0.1 });
      S.link(h, segs[j - 1]); S.link(h, segs[j]);
      S.link(h, tiles[side][Math.min(3, Math.floor((zj - 52) / 5))]);
    }
    arches.push({ segs, pts });
  }
  for (const j of [3, 4, 5]) {
    const [zj, yj] = arches[0].pts[j];
    const br = S.addPiece(s, KIND.STEEL, cx, yj + 0.2, zj, 6.7, 0.2, 0.2, RED, STYLE.METAL, { value: 0.2 });
    S.link(br, arches[0].segs[j - 1]); S.link(br, arches[1].segs[j - 1]);
    S.link(br, arches[0].segs[j]); S.link(br, arches[1].segs[j]);
  }
  return s;
}

export const VIADUCT_PILLARS = [1, 3, 5, 7, 9, 11, 14, 17, 19, 21, 23, 25, 28, 30, 32, 34, 36, 38];
function genViaduct(S) {
  const V = VIADUCT;
  const s = S.newStruct('Skyline Viaduct', { cx: 0, cz: V.z, maxSpan: 1, failRatio: 0.99, landmark: true });
  const tiles = [];
  for (let i = 0; i < V.n; i++) {
    const x = V.x0 + i * V.tile;
    const t = S.addPiece(s, KIND.SLAB, x, V.top - 0.4, V.z, V.tile / 2, 0.4, 2.5, 0x8d9096, STYLE.CONCRETE,
      { anchored: i === 0 || i === V.n - 1, strong: 1.2, value: 0.5 });
    if (i > 0) S.link(t, tiles[i - 1]);
    tiles.push(t);
    for (const sz of [-1, 1]) {
      const b = S.addPiece(s, KIND.DECO, x, V.top + 0.3, V.z + sz * 2.38, V.tile / 2, 0.3, 0.12, 0x5a6068, STYLE.METAL);
      S.link(b, t);
    }
    // rails
    const r = S.addPiece(s, KIND.DECO, x, V.top + 0.08, V.z, V.tile / 2, 0.08, 0.9, 0x3a3d42, STYLE.METAL, { value: 0.02 });
    S.link(r, t);
  }
  VIADUCT_PILLARS.forEach((i, gi) => {
    const x = V.x0 + i * V.tile, hb = (V.top - 1.2) / 2;
    const lo = S.addPiece(s, KIND.PILLAR, x, hb / 2, V.z, 0.75, hb / 2, 0.75, 0x9a9690, STYLE.CONCRETE, { anchored: true, grp: gi, value: 0.5 });
    const up = S.addPiece(s, KIND.PILLAR, x, hb * 1.5, V.z, 0.75, hb / 2, 0.75, 0x9a9690, STYLE.CONCRETE, { grp: gi, value: 0.5 });
    const cap = S.addPiece(s, KIND.PILLAR, x, V.top - 1.0, V.z, 1.3, 0.2, 2.3, 0x8a8680, STYLE.CONCRETE, { grp: gi, value: 0.3 });
    S.link(lo, up); S.link(up, cap); S.link(cap, tiles[i]);
  });
  return s;
}

function genFountain(S) {
  const F = FOUNTAIN;
  const s = S.newStruct('Founders Fountain', { cx: F.x, cz: F.z, maxSpan: 99, landmark: true });
  const n = 12;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    S.addPiece(s, KIND.DECO, F.x + Math.cos(a) * F.r, 0.4, F.z + Math.sin(a) * F.r, 1.72, 0.4, 0.4, 0xd8d0c0, STYLE.CONCRETE,
      { rq: [0, Math.sin((-a + Math.PI / 2) / 2), 0, Math.cos((-a + Math.PI / 2) / 2)], anchored: true, value: 0.08 });
  }
  let prev = S.addPiece(s, KIND.PILLAR, F.x, 0.6, F.z, 1.5, 0.6, 1.5, 0xcfc6b4, STYLE.CONCRETE, { anchored: true, value: 0.6 });
  let y = 1.2;
  const w = [0.85, 0.75, 0.64, 0.52];
  for (let i = 0; i < 4; i++) {
    const p = S.addPiece(s, KIND.PILLAR, F.x, y + 1.3, F.z, w[i], 1.3, w[i], 0xe2d9c6, STYLE.CONCRETE, { value: 0.6 });
    S.link(p, prev); prev = p; y += 2.6;
  }
  const tip = S.addPiece(s, KIND.DECO, F.x, y + 0.45, F.z, 0.45, 0.45, 0.45, 0xffc64d, STYLE.NEON, { value: 0.5 });
  S.link(tip, prev);
  return s;
}

export function buildStructures(G, S, rng) {
  for (const b of BUILDINGS) genBuilding(S, rng, b);
  genBridge(S, ROADS_X[0]);
  genBridge(S, ROADS_X[1]);
  genViaduct(S);
  genFountain(S);
  S.finalize();
}

/** Indestructible colliders that must be recreated for every new physics world. */
export function buildColliders(G) {
  const world = G.world;
  for (const r of RAMPS) {
    const hw = r.w / 2, hl = r.len / 2;
    const pts = new Float32Array([-hw, 0, hl, hw, 0, hl, -hw, 0, -hl, hw, 0, -hl, -hw, r.h, -hl, hw, r.h, -hl]);
    const cd = RAPIER.ColliderDesc.convexHull(pts);
    cd.setTranslation(r.x, 0, r.z).setRotation({ x: 0, y: Math.sin(r.yaw / 2), z: 0, w: Math.cos(r.yaw / 2) })
      .setCollisionGroups(CG.GROUND).setFriction(0.9);
    world.createCollider(cd);
  }
  // far viaduct decks (outside the destructible stretch) so the train has track to run on
  const V = VIADUCT;
  for (const sx of [-1, 1]) {
    world.createCollider(RAPIER.ColliderDesc.cuboid(160, 0.48, 2.5).setTranslation(sx * (120 + 160), V.top - 0.32, V.z).setCollisionGroups(CG.GROUND).setFriction(0.8));
  }
}

// =====================================================================================
// Persistent scenery
// =====================================================================================
function groundTexture(maxSize) {
  const SIZE = Math.min(4096, maxSize), W = 256, S = SIZE / W;
  const cv = document.createElement('canvas'); cv.width = cv.height = SIZE;
  const c = cv.getContext('2d');
  const R = (x0, z0, x1, z1, col) => { c.fillStyle = col; c.fillRect((x0 + 128) * S, (z0 + 128) * S, (x1 - x0) * S, (z1 - z0) * S); };
  const rnd = (() => { let a = 1234567; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();

  // base paving
  R(-128, -128, 128, 128, '#8d877e');
  c.strokeStyle = 'rgba(40,36,30,0.16)'; c.lineWidth = Math.max(1, S * 0.06);
  c.beginPath();
  for (let v = -128; v <= 128; v += 2) { c.moveTo((v + 128) * S, 0); c.lineTo((v + 128) * S, SIZE); c.moveTo(0, (v + 128) * S); c.lineTo(SIZE, (v + 128) * S); }
  c.stroke();
  // lot tints
  R(-33, -41, 33, 1, '#b3a38c');                         // plaza
  R(-128, 72, 128, 128, '#5d7a3c');                      // south bank park
  R(-33, -94, 33, -83, '#34373c');                       // car park
  R(52, 19, 92, 25.5, '#34373c'); R(-116, 19, -84, 25.5, '#34373c');
  R(-128, 44, 128, 52, '#a39a8c');                       // canal promenade
  R(-128, 50.6, 128, 52, '#c9c1b2'); R(-128, 72, 128, 73.4, '#c9c1b2'); // quay edge stones
  // plaza pattern
  c.save(); c.beginPath(); c.rect((-33 + 128) * S, (-41 + 128) * S, 66 * S, 42 * S); c.clip();
  for (let r = 34; r > 2; r -= 3) {
    c.fillStyle = (Math.round(r / 3) % 2) ? '#bfae95' : '#a99a84';
    c.beginPath(); c.arc((FOUNTAIN.x + 128) * S, (FOUNTAIN.z + 128) * S, r * S, 0, Math.PI * 2); c.fill();
  }
  c.strokeStyle = 'rgba(60,50,40,0.25)'; c.lineWidth = S * 0.12;
  for (let a = 0; a < 24; a++) {
    c.beginPath(); c.moveTo((FOUNTAIN.x + 128) * S, (FOUNTAIN.z + 128) * S);
    c.lineTo((FOUNTAIN.x + 128 + Math.cos(a / 24 * 6.283) * 60) * S, (FOUNTAIN.z + 128 + Math.sin(a / 24 * 6.283) * 60) * S); c.stroke();
  }
  c.restore();
  // park: mottled grass + paths
  for (let i = 0; i < 2600; i++) {
    const x = -128 + rnd() * 256, z = 74 + rnd() * 54, r = 0.6 + rnd() * 2.2;
    c.fillStyle = rnd() < 0.5 ? 'rgba(80,110,50,0.35)' : 'rgba(110,140,60,0.3)';
    c.beginPath(); c.arc((x + 128) * S, (z + 128) * S, r * S, 0, 6.283); c.fill();
  }
  R(-128, 86.5, 128, 90, '#c2b393');   // riverside path
  R(-4.5, 72, 4.5, 128, '#c2b393');    // ramp run-up
  // car park stalls
  c.strokeStyle = 'rgba(235,235,225,0.8)'; c.lineWidth = S * 0.12;
  const stalls = (x0, x1, z0, z1) => { c.beginPath(); for (let x = x0; x <= x1 + 0.01; x += 3.2) { c.moveTo((x + 128) * S, (z0 + 128) * S); c.lineTo((x + 128) * S, (z1 + 128) * S); } c.stroke(); };
  stalls(-31, 31, -93.5, -88.6); stalls(53.6, 91, 19.5, 25); stalls(-114.4, -85, 19.5, 25);

  // sidewalks then roads
  const SW = 3;
  for (const x of ROADS_X) R(x - ROAD_HALF - SW, -128, x + ROAD_HALF + SW, 128, '#a8a39b');
  for (const z of ROADS_Z) R(-128, z - ROAD_HALF - SW, 128, z + ROAD_HALF + SW, '#a8a39b');
  c.strokeStyle = 'rgba(50,46,40,0.22)'; c.lineWidth = Math.max(1, S * 0.05);
  c.beginPath();
  for (const x of ROADS_X) for (const sx of [-1, 1]) for (let z = -128; z < 128; z += 1.5) { const xa = x + sx * ROAD_HALF, xb = x + sx * (ROAD_HALF + SW); c.moveTo((xa + 128) * S, (z + 128) * S); c.lineTo((xb + 128) * S, (z + 128) * S); }
  for (const z of ROADS_Z) for (const sz of [-1, 1]) for (let x = -128; x < 128; x += 1.5) { const za = z + sz * ROAD_HALF, zb = z + sz * (ROAD_HALF + SW); c.moveTo((x + 128) * S, (za + 128) * S); c.lineTo((x + 128) * S, (zb + 128) * S); }
  c.stroke();
  const ASPH = '#2f3237';
  for (const x of ROADS_X) { R(x - ROAD_HALF - 0.25, -128, x + ROAD_HALF + 0.25, 128, '#6f6b65'); }
  for (const z of ROADS_Z) { R(-128, z - ROAD_HALF - 0.25, 128, z + ROAD_HALF + 0.25, '#6f6b65'); }
  for (const x of ROADS_X) R(x - ROAD_HALF, -128, x + ROAD_HALF, 128, ASPH);
  for (const z of ROADS_Z) R(-128, z - ROAD_HALF, 128, z + ROAD_HALF, ASPH);
  // asphalt grain
  for (let i = 0; i < 26000; i++) {
    const onX = rnd() < 0.5;
    const r = onX ? ROADS_X[(rnd() * 2) | 0] : ROADS_Z[(rnd() * 2) | 0];
    const a = r + (rnd() * 2 - 1) * ROAD_HALF, b = -128 + rnd() * 256;
    c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.10)';
    const w = (0.1 + rnd() * 0.5) * S;
    if (onX) c.fillRect((a + 128) * S, (b + 128) * S, w, w * (1 + rnd() * 3)); else c.fillRect((b + 128) * S, (a + 128) * S, w * (1 + rnd() * 3), w);
  }
  // lane markings
  const inX = (z) => ROADS_Z.some((r) => Math.abs(z - r) < ROAD_HALF + 4.5);
  const inZ = (x) => ROADS_X.some((r) => Math.abs(x - r) < ROAD_HALF + 4.5);
  for (const x of ROADS_X) {
    for (let z = -128; z < 128; z += 6) if (!inX(z + 1.5)) R(x - 0.1, z, x + 0.1, z + 3, '#e8d58a');
    for (const sx of [-1, 1]) for (let z = -128; z < 128; z += 1) if (!inX(z)) R(x + sx * (ROAD_HALF - 0.35) - 0.07, z, x + sx * (ROAD_HALF - 0.35) + 0.07, z + 1, 'rgba(230,230,225,0.7)');
  }
  for (const z of ROADS_Z) {
    for (let x = -128; x < 128; x += 6) if (!inZ(x + 1.5)) {
      if (z === VIADUCT.z) continue; // viaduct median instead of a centre line
      R(x, z - 0.1, x + 3, z + 0.1, '#e8d58a');
    }
    for (const sz of [-1, 1]) for (let x = -128; x < 128; x += 1) if (!inZ(x)) R(x, z + sz * (ROAD_HALF - 0.35) - 0.07, x + 1, z + sz * (ROAD_HALF - 0.35) + 0.07, 'rgba(230,230,225,0.7)');
  }
  R(-128, VIADUCT.z - 0.9, 128, VIADUCT.z + 0.9, '#55524d');
  for (const x of ROADS_X) R(x - ROAD_HALF, VIADUCT.z - 1, x + ROAD_HALF, VIADUCT.z + 1, ASPH);
  // crosswalks + stop lines
  for (const x of ROADS_X) for (const z of ROADS_Z) {
    for (const s of [-1, 1]) {
      for (let t = -ROAD_HALF + 0.5; t < ROAD_HALF - 0.4; t += 1.2) {
        R(x + t, z + s * (ROAD_HALF + 1) - 1.3, x + t + 0.6, z + s * (ROAD_HALF + 1) + 1.3, 'rgba(238,238,232,0.9)');
        R(x + s * (ROAD_HALF + 1) - 1.3, z + t, x + s * (ROAD_HALF + 1) + 1.3, z + t + 0.6, 'rgba(238,238,232,0.9)');
      }
    }
  }
  // manholes + oil stains
  for (let i = 0; i < 40; i++) {
    const onX = rnd() < 0.5; const r = onX ? ROADS_X[(rnd() * 2) | 0] : ROADS_Z[(rnd() * 2) | 0];
    const a = r + (rnd() * 2 - 1) * 4, b = -120 + rnd() * 240;
    const px = ((onX ? a : b) + 128) * S, pz = ((onX ? b : a) + 128) * S;
    c.fillStyle = 'rgba(20,20,22,0.55)'; c.beginPath(); c.arc(px, pz, 0.45 * S, 0, 6.283); c.fill();
    c.strokeStyle = 'rgba(120,120,120,0.5)'; c.lineWidth = S * 0.06; c.stroke();
  }
  for (let i = 0; i < 90; i++) {
    const x = -128 + rnd() * 256, z = -128 + rnd() * 256, r = 0.8 + rnd() * 2.5;
    const g = c.createRadialGradient((x + 128) * S, (z + 128) * S, 0, (x + 128) * S, (z + 128) * S, r * S);
    g.addColorStop(0, 'rgba(20,18,16,0.22)'); g.addColorStop(1, 'rgba(20,18,16,0)');
    c.fillStyle = g; c.fillRect((x - r + 128) * S, (z - r + 128) * S, 2 * r * S, 2 * r * S);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true;
  return tex;
}

function waterNormalMap() {
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
  const ctx = cv.getContext('2d'), img = ctx.createImageData(N, N);
  const waves = [];
  for (let i = 0; i < 9; i++) waves.push({ kx: Math.round((Math.random() * 2 - 1) * 7), ky: Math.round((Math.random() * 2 - 1) * 7) || 1, a: 0.5 + Math.random(), p: Math.random() * 6.283 });
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let dx = 0, dy = 0;
    for (const w of waves) {
      const ph = (w.kx * x + w.ky * y) / N * 6.283 + w.p, cs = Math.cos(ph) * w.a;
      dx += cs * w.kx; dy += cs * w.ky;
    }
    const nx = -dx * 0.035, ny = -dy * 0.035, il = 1 / Math.hypot(nx, ny, 1), o = (y * N + x) * 4;
    img.data[o] = (nx * il * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * il * 0.5 + 0.5) * 255; img.data[o + 2] = (il * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

function uvPlane(x0, z0, x1, z1, y) {
  const g = new THREE.BufferGeometry();
  const u = (x) => (x + 128) / 256, v = (z) => 1 - (z + 128) / 256;
  g.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x0, y, z1, x1, y, z1, x1, y, z0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u(x0), v(z0), u(x0), v(z1), u(x1), v(z1), u(x1), v(z0)], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

export function buildScenery(G) {
  const scene = G.scene;
  const grp = new THREE.Group();
  scene.add(grp);
  const add = (m, recv = true) => { m.receiveShadow = recv; grp.add(m); return m; };

  // textured ground on both banks
  const gtex = groundTexture(G.renderer.capabilities.maxTextureSize);
  gtex.anisotropy = Math.min(8, G.renderer.capabilities.getMaxAnisotropy());
  const gmat = new THREE.MeshStandardMaterial({ map: gtex, roughness: 0.93, metalness: 0 });
  add(new THREE.Mesh(uvPlane(-128, -128, 128, CANAL.z0, 0), gmat));
  add(new THREE.Mesh(uvPlane(-128, CANAL.z1, 128, 128, 0), gmat));
  // surrounding land
  const outer = new THREE.MeshStandardMaterial({ color: 0x7d776f, roughness: 0.95 });
  const E = 900;
  const flat = (x0, z0, x1, z1, y, mat) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); return add(m); };
  flat(-E, -E, E, CANAL.z0, -0.06, outer);
  flat(-E, CANAL.z1, E, E, -0.06, new THREE.MeshStandardMaterial({ color: 0x5f7440, roughness: 0.95 }));
  const far = new THREE.MeshStandardMaterial({ color: 0x2f3237, roughness: 0.9 });
  for (const x of ROADS_X) { flat(x - ROAD_HALF, -E, x + ROAD_HALF, -128, -0.03, far); flat(x - ROAD_HALF, 128, x + ROAD_HALF, E, -0.03, far); }
  for (const z of ROADS_Z) { flat(-E, z - ROAD_HALF, -128, z + ROAD_HALF, -0.03, far); flat(128, z - ROAD_HALF, E, z + ROAD_HALF, -0.03, far); }

  // canal: embankments, bed, water
  const stone = new THREE.MeshStandardMaterial({ color: 0x8a8378, roughness: 0.9 });
  const len = Math.hypot(CANAL.slope, CANAL.depth), ang = Math.atan2(CANAL.depth, CANAL.slope);
  for (const side of [-1, 1]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * E, len), stone);
    m.rotation.x = -Math.PI / 2 + (side < 0 ? ang : -ang);
    m.position.set(0, -CANAL.depth / 2, side < 0 ? CANAL.z0 + CANAL.slope / 2 : CANAL.z1 - CANAL.slope / 2);
    add(m);
  }
  flat(-E, CANAL.z0 + CANAL.slope, E, CANAL.z1 - CANAL.slope, -CANAL.depth, new THREE.MeshStandardMaterial({ color: 0x3d4a48, roughness: 1 }));
  const wn = waterNormalMap();
  wn.repeat.set(90, 1.6);
  const water = new THREE.MeshStandardMaterial({ color: 0x2e6470, metalness: 0.9, roughness: 0.1, normalMap: wn, normalScale: new THREE.Vector2(0.45, 0.45), transparent: true, opacity: 0.9, envMapIntensity: 1.3 });
  const wm = flat(-E, CANAL.z0, E, CANAL.z1, CANAL.water, water);
  wm.renderOrder = 3;
  // fountain pool
  const wn2 = wn.clone(); wn2.repeat.set(1.5, 1.5); wn2.needsUpdate = true;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(FOUNTAIN.r, 32), new THREE.MeshStandardMaterial({ color: 0x3c8190, metalness: 0.85, roughness: 0.12, normalMap: wn2, normalScale: new THREE.Vector2(0.3, 0.3), transparent: true, opacity: 0.88 }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(FOUNTAIN.x, 0.5, FOUNTAIN.z); pool.renderOrder = 3;
  add(pool);

  // stunt ramps (hazard striped wedges)
  const rc = document.createElement('canvas'); rc.width = rc.height = 128;
  const rx = rc.getContext('2d');
  rx.fillStyle = '#f2b61f'; rx.fillRect(0, 0, 128, 128);
  rx.fillStyle = '#1c1c1e';
  for (let i = -4; i < 8; i++) { rx.beginPath(); rx.moveTo(i * 32, 0); rx.lineTo(i * 32 + 16, 0); rx.lineTo(i * 32 + 16 + 128, 128); rx.lineTo(i * 32 + 128, 128); rx.fill(); }
  const rtex = new THREE.CanvasTexture(rc); rtex.colorSpace = THREE.SRGBColorSpace; rtex.wrapS = rtex.wrapT = THREE.RepeatWrapping;
  const rmat = new THREE.MeshStandardMaterial({ map: rtex, roughness: 0.6, metalness: 0.3 });
  const rside = new THREE.MeshStandardMaterial({ color: 0x3a3d44, roughness: 0.6, metalness: 0.5 });
  for (const r of RAMPS) {
    const hw = r.w / 2, hl = r.len / 2, h = r.h;
    const g = new THREE.BufferGeometry();
    const P = [
      // slope (2 tris)
      -hw, 0, hl, hw, 0, hl, hw, h, -hl, -hw, 0, hl, hw, h, -hl, -hw, h, -hl,
      // back
      hw, 0, -hl, -hw, 0, -hl, -hw, h, -hl, hw, 0, -hl, -hw, h, -hl, hw, h, -hl,
      // left, right
      -hw, 0, -hl, -hw, 0, hl, -hw, h, -hl, hw, 0, hl, hw, 0, -hl, hw, h, -hl,
    ];
    const U = [0, 0, 2, 0, 2, 3, 0, 0, 2, 3, 0, 3, 0, 0, 2, 0, 2, 1, 0, 0, 2, 1, 0, 1, 0, 0, 3, 0, 0, 1, 0, 0, 3, 0, 3, 1];
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.addGroup(0, 6, 0); g.addGroup(6, 12, 1);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, [rmat, rside]);
    m.position.set(r.x, 0, r.z); m.rotation.y = r.yaw; m.castShadow = true;
    add(m);
  }

  // backdrop skyline + far viaduct (non-interactive, lives in the haze)
  const bgeo = new THREE.BoxGeometry(1, 1, 1);
  const NB = 300, NV = 2 + 56;
  const ss = new Float32Array((NB + NV) * 2);
  bgeo.setAttribute('aSS', new THREE.InstancedBufferAttribute(ss, 2));
  const back = new THREE.InstancedMesh(bgeo, makeStructureMaterial(), NB + NV);
  const d = new THREE.Object3D(), col = new THREE.Color();
  const cols = [0x6a7090, 0x7c7088, 0x8c7c84, 0x5e6c84, 0x9a8478, 0x70809a];
  let rs = 99;
  const rr = () => { rs = (rs * 1664525 + 1013904223) >>> 0; return rs / 4294967296; };
  let n = 0;
  for (let tries = 0; n < NB && tries < 5000; tries++) {
    const a = rr() * 6.283, rad = 165 + rr() * 300;
    const x = Math.cos(a) * rad * 1.05, z = Math.sin(a) * rad;
    const w = 14 + rr() * 22, dp = 14 + rr() * 22;
    if (Math.abs(x) < 136 + w / 2 && Math.abs(z) < 136 + dp / 2) continue;
    if (ROADS_X.some((r) => Math.abs(x - r) < 9 + w / 2) || ROADS_Z.some((r) => Math.abs(z - r) < 10 + dp / 2)) continue;
    if (z > CANAL.z0 - 8 - dp / 2 && z < CANAL.z1 + 8 + dp / 2) continue;
    const h = (18 + rr() * rr() * 120) * (z > 72 ? 0.55 : 1);
    d.position.set(x, h / 2, z); d.scale.set(w, h, dp); d.rotation.set(0, 0, 0); d.updateMatrix();
    back.setMatrixAt(n, d.matrix);
    back.setColorAt(n, col.setHex(cols[(rr() * cols.length) | 0]).multiplyScalar(0.8 + rr() * 0.3));
    ss[n * 2] = rr() < 0.4 ? STYLE.GLASS : STYLE.WINDOWS; ss[n * 2 + 1] = 1 + rr() * 80;
    n++;
  }
  const V = VIADUCT;
  for (const sx of [-1, 1]) {
    d.position.set(sx * (120 + 190), V.top - 0.4, V.z); d.scale.set(380, 0.8, 5); d.updateMatrix();
    back.setMatrixAt(n, d.matrix); back.setColorAt(n, col.setHex(0x8d9096)); ss[n * 2] = 0; ss[n * 2 + 1] = 3; n++;
    for (let i = 0; i < 28; i++) {
      d.position.set(sx * (129 + i * 12), (V.top - 0.8) / 2, V.z); d.scale.set(1.5, V.top - 0.8, 1.5); d.updateMatrix();
      back.setMatrixAt(n, d.matrix); back.setColorAt(n, col.setHex(0x9a9690)); ss[n * 2] = 0; ss[n * 2 + 1] = 5; n++;
    }
  }
  back.count = n;
  back.instanceMatrix.needsUpdate = true; back.instanceColor.needsUpdate = true;
  back.frustumCulled = false;
  grp.add(back);

  // faint glowing line at the edge of the play area
  const lim = 121;
  const bg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-lim, 0.12, -lim), new THREE.Vector3(lim, 0.12, -lim), new THREE.Vector3(lim, 0.12, lim), new THREE.Vector3(-lim, 0.12, lim), new THREE.Vector3(-lim, 0.12, -lim)]);
  const border = new THREE.Line(bg, new THREE.LineDashedMaterial({ color: 0xffd28a, dashSize: 2, gapSize: 2, transparent: true, opacity: 0.55 }));
  border.computeLineDistances();
  grp.add(border);

  return {
    update(t) {
      wn.offset.set(t * 0.012, t * 0.035);
      wn2.offset.set(t * 0.03, -t * 0.02);
    },
  };
}
