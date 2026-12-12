// Shared math / palette helpers. Everything here is a pure function of its
// inputs so every frame is reproducible.
import * as THREE from 'three';

export const PAL = {
  cream: '#efe6d2',
  creamLight: '#f7f1e1',
  creamDark: '#dfd2b6',
  kraft: '#c9b48c',
  ink: '#23211e',
  inkSoft: '#3a3733',
  slate: '#4e6772',
  slateDeep: '#2c424c',
  slateDark: '#1c2c34',
  slateMid: '#6a838d',
  slateLight: '#9fb3b8',
  slatePale: '#c4d0cf',
  crimson: '#c8362b',
  amber: '#f0a63a',
  copper: '#b8703c',
  steel: '#8c9296',
};

export const col = (hex) => new THREE.Color(hex);
// HDR emissive colour (values > 1 feed the bloom pass)
export const glow = (hex, k) => new THREE.Color(hex).multiplyScalar(k);

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
// progress of x through [a,b], clamped 0..1, optionally eased
export const seg = (x, a, b, e) => {
  const p = invLerp(a, b, x);
  return e ? e(p) : p;
};
export const mix3 = (a, b, t) => a.clone().lerp(b, t);

export const ease = {
  lin: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  inOutQuart: (t) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2),
  // critically-damped-ish settle with one soft overshoot
  outSoft: (t) => 1 - Math.pow(1 - t, 3) * Math.cos(t * Math.PI * 0.9),
};

// deterministic RNG
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// smooth 1-D value noise, deterministic
export function noise1(seed) {
  const r = rng(seed);
  const tbl = Array.from({ length: 512 }, () => r() * 2 - 1);
  return (x) => {
    const i = Math.floor(x);
    const f = x - i;
    const u = f * f * (3 - 2 * f);
    const a = tbl[((i % 512) + 512) % 512];
    const b = tbl[(((i + 1) % 512) + 512) % 512];
    return a + (b - a) * u;
  };
}
export function fbm1(seed, oct = 3) {
  const ns = Array.from({ length: oct }, (_, i) => noise1(seed + i * 101));
  return (x) => {
    let v = 0, amp = 1, f = 1, tot = 0;
    for (let i = 0; i < oct; i++) {
      v += ns[i](x * f) * amp;
      tot += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return v / tot;
  };
}

// Piecewise keyframe track: keys = [[t, value, easeIntoThisKey?], ...]
// value may be a number or an array of numbers.
export function track(keys) {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const [t0, v0] = keys[i - 1];
        const [t1, v1, e] = keys[i];
        const p = (e || ease.inOutCubic)((t - t0) / (t1 - t0));
        if (Array.isArray(v0)) return v0.map((v, k) => v + (v1[k] - v) * p);
        return v0 + (v1 - v0) * p;
      }
    }
    return keys[keys.length - 1][1];
  };
}

// Smooth camera path through keyframes using a monotone Catmull-Rom on each
// component — gives one continuous, never-stopping camera move.
export function smoothTrack(keys) {
  const n = keys.length;
  const dim = keys[0][1].length;
  // tangents (finite difference, Catmull-Rom)
  const m = keys.map((k, i) => {
    const out = new Array(dim).fill(0);
    if (i === 0 || i === n - 1) return out;
    const dt = keys[i + 1][0] - keys[i - 1][0];
    for (let d = 0; d < dim; d++) out[d] = (keys[i + 1][1][d] - keys[i - 1][1][d]) / dt;
    return out;
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1].slice();
    if (t >= keys[n - 1][0]) return keys[n - 1][1].slice();
    let i = 1;
    while (t > keys[i][0]) i++;
    const t0 = keys[i - 1][0], t1 = keys[i][0], h = t1 - t0, s = (t - t0) / h;
    const h00 = 2 * s * s * s - 3 * s * s + 1, h10 = s * s * s - 2 * s * s + s;
    const h01 = -2 * s * s * s + 3 * s * s, h11 = s * s * s - s * s;
    const out = new Array(dim);
    for (let d = 0; d < dim; d++) {
      out[d] = h00 * keys[i - 1][1][d] + h10 * h * m[i - 1][d] + h01 * keys[i][1][d] + h11 * h * m[i][d];
    }
    return out;
  };
}

export const TAU = Math.PI * 2;
export const L = (x) => x * Math.PI; // light intensity in "albedo" units
