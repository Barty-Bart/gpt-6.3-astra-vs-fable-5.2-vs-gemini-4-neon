// Rapier (WASM, inlined) bootstrap + collision group helpers.
import RAPIER from '@dimforge/rapier3d-compat';
import { CANAL } from './util.js';

export { RAPIER };

// membership bits
export const M = {
  GROUND: 1,    // terrain + indestructible solids (ramps, quay)
  STATIC: 2,    // intact structural pieces
  DEBRIS: 4,    // compound chunks + large debris bodies
  SMALL: 8,     // small fragments (do not collide with each other)
  VEHICLE: 16,  // the player rig (kinematic)
  PROP: 32,     // cars, lamps, trees ...
  BALL: 64,     // wrecking balls
};
const ALL = 0xffff;
const g = (member, filter) => ((member << 16) | filter) >>> 0;

export const CG = {
  GROUND: g(M.GROUND, ALL),
  STATIC: g(M.STATIC, M.DEBRIS | M.SMALL | M.PROP | M.BALL),
  DEBRIS: g(M.DEBRIS, ALL),
  SMALL: g(M.SMALL, M.GROUND | M.STATIC | M.DEBRIS | M.VEHICLE | M.BALL),
  VEHICLE: g(M.VEHICLE, M.DEBRIS | M.SMALL | M.PROP | M.BALL),
  PROP: g(M.PROP, M.GROUND | M.STATIC | M.DEBRIS | M.VEHICLE | M.PROP | M.BALL),
  BALL: g(M.BALL, ALL),
};

/** Interaction groups for scene queries that should only see `mask` memberships. */
export const queryGroups = (mask) => ((ALL << 16) | mask) >>> 0;

export const GRAVITY = -24;
export const FIXED_DT = 1 / 60;

let ready = false;
export async function initPhysics() {
  if (!ready) { await RAPIER.init(); ready = true; }
}

export function createWorld() {
  const world = new RAPIER.World({ x: 0, y: GRAVITY, z: 0 });
  world.timestep = FIXED_DT;
  world.numSolverIterations = 4;

  // Terrain: two banks, canal bed and sloped embankments.
  const BIG = 600;
  const mk = (desc) => world.createCollider(desc.setCollisionGroups(CG.GROUND).setFriction(0.9).setRestitution(0.05));
  // north bank (z < z0)
  mk(RAPIER.ColliderDesc.cuboid(BIG, 5, BIG / 2).setTranslation(0, -5, CANAL.z0 - BIG / 2));
  // south bank (z > z1)
  mk(RAPIER.ColliderDesc.cuboid(BIG, 5, BIG / 2).setTranslation(0, -5, CANAL.z1 + BIG / 2));
  // canal bed
  mk(RAPIER.ColliderDesc.cuboid(BIG, 2, (CANAL.z1 - CANAL.z0) / 2).setTranslation(0, -CANAL.depth - 2, (CANAL.z0 + CANAL.z1) / 2));
  // embankments (rotated slabs)
  const len = Math.hypot(CANAL.slope, CANAL.depth);
  const ang = Math.atan2(CANAL.depth, CANAL.slope);
  for (const side of [-1, 1]) {
    const zc = side < 0 ? CANAL.z0 + CANAL.slope / 2 : CANAL.z1 - CANAL.slope / 2;
    const a = side < 0 ? ang : -ang; // rotation about X
    const q = { x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) };
    // offset the slab so that its top face lies on the slope line
    const ny = Math.cos(ang), nz = side < 0 ? Math.sin(ang) : -Math.sin(ang);
    mk(RAPIER.ColliderDesc.cuboid(BIG, 0.5, len / 2)
      .setTranslation(0, -CANAL.depth / 2 - ny * 0.5, zc - nz * 0.5)
      .setRotation(q));
  }
  return world;
}
