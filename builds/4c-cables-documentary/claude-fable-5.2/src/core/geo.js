// Geography helpers shared by the flat map (beat 2) and the globe (beat 5).
// Coastlines: Natural Earth 1:50m land (public domain) via the world-atlas
// package. Projection for the flat map: Equal Earth centred on 11°E so the
// seam falls in the Bering Strait / open Pacific.
import { geoEqualEarth, geoArea, geoGraticule } from 'd3-geo';
import { feature } from 'topojson-client';
import land50 from 'world-atlas/land-50m.json';
import { CABLES } from '../data/cables.js';

const D2R = Math.PI / 180;
export const MAP_W = 44; // world units across the whole map
export const CENTER_LON = 11;

const proj0 = geoEqualEarth().rotate([-CENTER_LON, 0]).translate([0, 0]).scale(1);
const span = proj0([180 + CENTER_LON - 1e-6, 0])[0] - proj0([-180 + CENTER_LON + 1e-6, 0])[0];
const K = MAP_W / span;
// lon/lat (deg) -> flat map coordinates (x right, y up)
export function project(lon, lat) {
  const p = proj0([lon, lat]);
  return [p[0] * K, -p[1] * K];
}
export const MAP_H = project(0, 90)[1] * 2;

// unit vector on the globe (y up, lon 0 towards +z ... standard)
export function sph(lon, lat, r = 1) {
  const la = lat * D2R, lo = lon * D2R;
  return [r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo)];
}
function toLonLat(v) {
  const r = Math.hypot(v[0], v[1], v[2]);
  return [Math.atan2(v[0], v[2]) / D2R, Math.asin(v[1] / r) / D2R];
}

// ---- land -----------------------------------------------------------------
let _land = null;
// returns [{ rings: [[lon,lat]...] (outer first), area }] without Antarctica / specks
export function landPolygons(minArea = 0.00003) {
  if (_land) return _land;
  const f = feature(land50, land50.objects.land);
  const geom = f.features ? f.features[0].geometry : f.geometry;
  const out = [];
  for (const poly of geom.coordinates) {
    const outer = poly[0];
    let maxLat = -90;
    for (const p of outer) if (p[1] > maxLat) maxLat = p[1];
    if (maxLat < -60) continue; // Antarctica
    const area = geoArea({ type: 'Polygon', coordinates: [outer] });
    if (area < minArea) continue;
    out.push({ rings: poly, area });
  }
  out.sort((a, b) => b.area - a.area);
  _land = out;
  return out;
}

export function graticule(step = 30) {
  return geoGraticule().step([step, step]).extentMinor([[-180, -75.001], [180, 75.001]]).lines().map((l) => l.coordinates);
}

// ---- cables ----------------------------------------------------------------
// Smooth curve through the waypoints on the sphere (centripetal Catmull-Rom
// in 3-D, re-normalised), sampled roughly every `stepDeg` degrees of arc.
function catmull(p0, p1, p2, p3, t, alpha = 0.5) {
  const d = (a, b) => Math.pow(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), alpha) || 1e-6;
  const t0 = 0, t1 = t0 + d(p0, p1), t2 = t1 + d(p1, p2), t3 = t2 + d(p2, p3);
  const tt = t1 + (t2 - t1) * t;
  const L = (a, b, ta, tb) => a.map((v, i) => ((tb - tt) * v + (tt - ta) * b[i]) / (tb - ta));
  const A1 = L(p0, p1, t0, t1), A2 = L(p1, p2, t1, t2), A3 = L(p2, p3, t2, t3);
  const B1 = L(A1, A2, t0, t2), B2 = L(A2, A3, t1, t3);
  return L(B1, B2, t1, t2);
}
export function cablePath(pts, stepDeg = 0.6) {
  const v = pts.map(([lo, la]) => sph(lo, la));
  const ext = [v[0].map((x, i) => 2 * x - v[1][i]), ...v, v[v.length - 1].map((x, i) => 2 * x - v[v.length - 2][i])];
  const out = [];
  for (let i = 1; i < ext.length - 2; i++) {
    const a = ext[i], b = ext[i + 1];
    const ang = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / D2R;
    const n = Math.max(2, Math.ceil(ang / stepDeg));
    for (let k = 0; k < n; k++) out.push(toLonLat(catmull(ext[i - 1], a, b, ext[i + 2], k / n)));
  }
  out.push(pts[pts.length - 1].slice());
  return out; // [[lon,lat], ...]
}

let _cables = null;
export function cables() {
  if (_cables) return _cables;
  _cables = CABLES.map((c) => {
    const ll = cablePath(c.pts);
    // length in degrees of arc
    let len = 0;
    for (let i = 1; i < ll.length; i++) {
      const a = sph(...ll[i - 1]), b = sph(...ll[i]);
      len += Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) / D2R;
    }
    return { ...c, ll, lenDeg: len };
  });
  return _cables;
}

// Flat-map polylines for a cable: split where it crosses the map seam.
export function flatSegments(ll) {
  const segs = [];
  let cur = [];
  let prev = null;
  let s = 0; // running arc-length fraction bookkeeping is done by caller
  for (const p of ll) {
    const q = project(p[0], p[1]);
    if (prev && Math.abs(q[0] - prev[0]) > MAP_W / 2) {
      // crossed the seam: finish at the edge, restart on the other side
      const dir = prev[0] > 0 ? 1 : -1;
      const edgeLon = CENTER_LON + dir * 179.999;
      const edgeLon2 = CENTER_LON - dir * 179.999;
      const midLat = (prev.lat + p[1]) / 2;
      cur.push(project(edgeLon, midLat));
      segs.push(cur);
      cur = [project(edgeLon2, midLat)];
    }
    cur.push(q);
    prev = q;
    prev.lat = p[1];
  }
  if (cur.length > 1) segs.push(cur);
  return segs;
}
