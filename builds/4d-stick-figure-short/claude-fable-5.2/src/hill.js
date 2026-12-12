// Pure math for the snowball hill (station C). No drawing here so both the
// renderer and the sound-effect scheduler can ask "where is the ball at time τ?"

import { clamp, smooth } from './lib/util.js';

const SLOPE = 0.5;
const X_MIN = -1500, X_MAX = 6000, DX = 5;
const slopeAt = (x) => SLOPE * smooth((x - 330) / 380) * (1 - smooth((x - 2150) / 520));

// integrate the slope once → ground height table
const G = [];
{
  let y = 900;
  for (let x = X_MIN; x <= X_MAX; x += DX) { G.push(y); y += slopeAt(x + DX / 2) * DX; }
}
export function groundY(x) {
  const f = clamp((x - X_MIN) / DX, 0, G.length - 1.001);
  const i = Math.floor(f);
  return G[i] + (G[i + 1] - G[i]) * (f - i);
}
export const groundSlope = (x) => slopeAt(x);

// ---- snowball -------------------------------------------------------------
export const BALL = { x0: 420, dist: 2350, dur: 2.75, pow: 1.7, r0: 30, r1: 235 };
const vEnd = (BALL.pow * BALL.dist) / BALL.dur;

export function ballX(tau) {
  if (tau <= 0) return BALL.x0;
  if (tau < BALL.dur) return BALL.x0 + BALL.dist * Math.pow(tau / BALL.dur, BALL.pow);
  return BALL.x0 + BALL.dist + vEnd * (tau - BALL.dur);
}
export const ballR = (x) => BALL.r0 + (BALL.r1 - BALL.r0) * Math.pow(clamp((x - BALL.x0) / BALL.dist), 0.72);

// rotation angle = ∫ v / r dτ, tabulated at 240 Hz
const TH = [0];
{
  const h = 1 / 240;
  for (let i = 1; i < 240 * 6; i++) {
    const xa = ballX((i - 1) * h), xb = ballX(i * h);
    TH.push(TH[i - 1] + (xb - xa) / ballR((xa + xb) / 2));
  }
}
export function ballState(tau) {
  const x = ballX(tau), r = ballR(x);
  const m = groundSlope(x), n = Math.hypot(m, 1);
  // centre sits one radius off the ground along the surface normal
  const cx = x + (m / n) * r, cy = groundY(x) - r / n;
  const f = clamp(tau * 240, 0, TH.length - 1.001), i = Math.floor(f);
  const th = TH[i] + (TH[i + 1] - TH[i]) * (f - i);
  const v = tau <= 0 ? 0 : tau < BALL.dur ? (BALL.pow * BALL.dist / BALL.dur) * Math.pow(tau / BALL.dur, BALL.pow - 1) : vEnd;
  return { x, r, cx, cy, th, v, m };
}

// horizontal progress of the hero's leap off the ball (shared by the scene and the camera)
export const leapMix = (u) => (1 - (1 - u) * (1 - u)) * 0.55 + u * 0.45;

// task sheets waiting on the slope; the ball swallows each one
export const PAPERS = [700, 960, 1230, 1500, 1790, 2080, 2360];
export const COLLECT = PAPERS.map((px) => {
  for (let tau = 0; tau < 6; tau += 1 / 240) {
    const b = ballState(tau);
    if (b.cx + b.r * 0.55 >= px) return tau;
  }
  return 6;
});
