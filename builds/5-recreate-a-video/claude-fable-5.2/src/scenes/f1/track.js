// Street-circuit centre line: arc-length parametrised path built by integrating a curvature profile.
// Convention: Y up. At s=0 the track heads +Z. "Right" of travel is u>0 (−X at s=0). heading psi: forward=(sin psi, 0, cos psi).
import * as THREE from 'three';

export const S_MIN = -360, S_MAX = 1400;
const DS = 0.5;
const N = Math.round((S_MAX - S_MIN) / DS) + 1;
const X = new Float64Array(N), Z = new Float64Array(N), PSI = new Float64Array(N);

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** curvature (1/m), positive = turning right */
export function kappa(s) {
  let k = 0;
  // gentle S-weave on the approach (aerial dive / city section)
  k += (1 / 520) * sstep(-300, -260, s) * (1 - sstep(-170, -130, s));
  k -= (1 / 520) * sstep(-130, -90, s) * (1 - sstep(-10, 30, s));
  // the big right-hander (kerbs + armco), 116.0 – 117.3 s film time
  k += (1 / 66) * sstep(446, 462, s) * (1 - sstep(524, 542, s));
  return k;
}
{
  // integrate from s=0 outward so that s=0 sits at the origin heading +Z
  const i0 = Math.round((0 - S_MIN) / DS);
  X[i0] = 0; Z[i0] = 0; PSI[i0] = 0;
  for (let i = i0 + 1; i < N; i++) { const s = S_MIN + (i - 0.5) * DS; PSI[i] = PSI[i - 1] - kappa(s) * DS; const pm = (PSI[i] + PSI[i - 1]) / 2; X[i] = X[i - 1] + Math.sin(pm) * DS; Z[i] = Z[i - 1] + Math.cos(pm) * DS; }
  for (let i = i0 - 1; i >= 0; i--) { const s = S_MIN + (i + 0.5) * DS; PSI[i] = PSI[i + 1] + kappa(s) * DS; const pm = (PSI[i] + PSI[i + 1]) / 2; X[i] = X[i + 1] - Math.sin(pm) * DS; Z[i] = Z[i + 1] - Math.cos(pm) * DS; }
}

/** sample the path: returns {x,z,psi,fx,fz,rx,rz} (forward and right unit vectors in the XZ plane) */
export function pathAt(s, out = {}) {
  const f = Math.min(N - 1.001, Math.max(0, (s - S_MIN) / DS));
  const i = Math.floor(f), u = f - i;
  out.x = X[i] + (X[i + 1] - X[i]) * u; out.z = Z[i] + (Z[i + 1] - Z[i]) * u; out.psi = PSI[i] + (PSI[i + 1] - PSI[i]) * u;
  out.fx = Math.sin(out.psi); out.fz = Math.cos(out.psi);
  out.rx = -out.fz; out.rz = out.fx;
  return out;
}
const _p = {};
/** world position of track coordinate (s along, u lateral to the right, y up) */
export function trackPos(s, u = 0, y = 0, target = new THREE.Vector3()) {
  pathAt(s, _p);
  return target.set(_p.x + _p.rx * u, y, _p.z + _p.rz * u);
}

/**
 * Sweep a cross-section along the path. profile = [[u, y], ...] (lateral, height); produces a BufferGeometry with
 * uv = (cumulative profile length in metres, s) and attribute `aSU` = (s, u).
 */
export function ribbon(s0, s1, step, profile, { closed = false, ufun = null } = {}) {
  const n = Math.max(1, Math.round((s1 - s0) / step));
  const m = profile.length;
  const pos = [], uv = [], su = [], nor = [], idx = [];
  const plen = [0];
  for (let j = 1; j < m; j++) plen.push(plen[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  for (let i = 0; i <= n; i++) {
    const s = s0 + (s1 - s0) * (i / n);
    pathAt(s, _p);
    for (let j = 0; j < m; j++) {
      let [u, y] = profile[j];
      if (ufun) [u, y] = ufun(s, u, y);
      pos.push(_p.x + _p.rx * u, y, _p.z + _p.rz * u);
      uv.push(plen[j], s); su.push(s, u);
      // profile normal (rotate segment direction by 90°)
      const a = profile[Math.max(0, j - 1)], b = profile[Math.min(m - 1, j + 1)];
      let du = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(du, dy) || 1; du /= l; dy /= l;
      const nu = -dy, ny = du; // left-hand normal of the profile direction
      nor.push(_p.rx * nu, ny, _p.rz * nu);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + 1, c = a + m, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSU', new THREE.Float32BufferAttribute(su, 2));
  g.setIndex(idx);
  return g;
}
