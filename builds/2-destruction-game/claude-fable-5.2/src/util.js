// Small shared helpers.

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => a + (b - a) * (1 - Math.exp(-lambda * dt));
export const rand = (a, b) => a + Math.random() * (b - a);
export const randSign = () => (Math.random() < 0.5 ? -1 : 1);

export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Canal that crosses the map east-west. Shared by terrain, physics, vehicle and FX.
export const CANAL = { z0: 52, z1: 72, slope: 4, depth: 2.0, water: -0.75 };

/** Height of the bare terrain (no bridges / ramps) at world x,z. */
export function terrainY(x, z) {
  if (z <= CANAL.z0 || z >= CANAL.z1) return 0;
  const a = z - CANAL.z0, b = CANAL.z1 - z;
  const m = a < b ? a : b;
  if (m >= CANAL.slope) return -CANAL.depth;
  return -CANAL.depth * (m / CANAL.slope);
}

export const WORLD_LIMIT = 119;
