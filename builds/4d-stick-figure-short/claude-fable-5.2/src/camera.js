// Virtual camera: where it looks, how far it has dollied in, and how it shakes.
// The film is one big sheet of paper with three "stations" on it; the camera
// whip-pans between them and tracks the snowball down the hill.

import { T } from './timeline.js';
import { E, clamp, lerp, seg, smooth, vnoise, TAU } from './lib/util.js';
import { ballState, groundY, leapMix } from './hill.js';

// station origins on the big sheet (authored px; each station is drawn in its own 1080×1920 frame)
export const ST = { A: [0, 0], B: [1760, -150], C: [3650, 280] };
export const LAND_X = 2560; // where the hero lands at the bottom of the hill (station C coords)

let moves = null, kicks = null, shakes = null;
function build() {
  const A = (x, y) => [ST.A[0] + x, ST.A[1] + y];
  const B = (x, y) => [ST.B[0] + x, ST.B[1] + y];
  const Cc = (x, y) => [ST.C[0] + x, ST.C[1] + y];
  // [tStart, tEnd, [x,y], zoom, roll(deg), ease]
  moves = [
    [0, 0, A(215, 1150), 1.5, 0, E.lin],                 // cold open on the hero's face …
    [0, 0.5, A(498, 896), 0.965, 0, E.out3],            // … crash zoom-out reveals the mountain
    [0.5, T.ten, A(498, 893), 0.985, 0, E.lin],
    [T.ten, T.hookOut, A(488, 888), 1.02, 0, E.io2],
    [T.brain - 0.1, T.mountain + 0.15, A(436, 855), 0.95, -1.6, E.io3],
    [T.freezes - 0.07, T.freezes + 0.1, A(215, 1145), 1.5, 0.8, E.out3],
    [T.freezes + 0.1, T.so - 0.02, A(215, 1145), 1.56, 0.8, E.lin],
    [T.so - 0.02, T.so + 0.3, A(498, 893), 1.0, 0, E.io3],
    [T.shrink - 0.06, T.shrink + 0.12, A(296, 985), 1.22, 0, E.out3],
    [T.shrink + 0.12, T.slice - 0.14, A(296, 985), 1.26, 0, E.lin],
    [T.slice - 0.14, T.slice + 0.1, A(446, 1040), 1.12, 0, E.io2],
    [T.land - 0.36, T.land + 0.22, A(345, 1108), 1.42, 0, E.io3],
    [T.land + 0.22, T.whipB0, A(345, 1108), 1.48, 0, E.lin],
    [T.whipB0, T.whipB1, B(540, 1235), 1.04, 0, E.io5],
    [T.whipB1, T.just2 - 0.16, B(540, 1240), 1.085, 0, E.lin],
    [T.just2 - 0.16, T.just2 + 0.16, B(540, 1222), 1.08, 0, E.out3],
    [T.just2 + 0.16, T.whipC0, B(540, 1222), 1.16, 0, E.lin],
    [T.whipC0, T.whipC1, Cc(450, 760), 1.24, 0, E.io5],
    [T.whipC1, T.kick, Cc(460, 760), 1.28, 0, E.lin],
  ];
  kicks = [ // zoom punches [t, amount]
    [T.ten, 0.07], [T.harder, 0.05], [T.mountain, 0.035], [T.freezes + 0.08, 0.04], [T.dont, 0.03], [T.climb, 0.03],
    [T.shrink + 0.1, 0.035], [T.land, 0.04], [T.just1, 0.03], [T.two, 0.045],
    [T.not, 0.05], [T.reportX, 0.03], [T.just2 + 0.05, 0.04], [T.checkOn, 0.045], [T.small, 0.03], [T.dread, 0.035],
    [T.kick, 0.03], [T.momentum, 0.05], [T.touchdown, 0.07], [T.start1, 0.03], [T.start2, 0.06],
  ];
  shakes = [ // [t, amplitude px]
    [T.ten, 16], [T.harder, 11], [T.mountain, 8], [T.freezes, 9], [T.dont, 7], [T.climb, 7], [T.slice + 0.05, 9], [T.land, 12], [T.just1, 8],
    [T.not, 13], [T.reportX, 7], [T.reportX + 0.13, 7], [T.touchdown, 18], [T.start2, 9],
  ];
}

function base(t) {
  if (!moves) build();
  let x = moves[0][2][0], y = moves[0][2][1], z = moves[0][3], roll = moves[0][4];
  for (const [t0, t1, to, zz, rr, e] of moves) {
    if (t < t0) break;
    const k = t1 > t0 ? e(seg(t, t0, t1)) : 1;
    x = lerp(x, to[0], k); y = lerp(y, to[1], k); z = lerp(z, zz, k); roll = lerp(roll, rr, k);
    if (t < t1) break;
  }
  // ---- hill: follow the snowball, then settle on the landing spot
  if (t > T.kick) {
    const b = ballState(t - T.kick - 0.03);
    const grow = clamp((b.r - 30) / 205);
    const fz = lerp(1.3, 1.0, smooth(grow * 1.1));
    const fx = ST.C[0] + b.cx + lerp(30, 110, grow);
    // keep the ball + rider stack centred a little below the middle of the frame
    const fy = ST.C[1] + b.cy - 157 - 130 / fz;
    const k = smooth(seg(t, T.kick, T.kick + 0.55));
    x = lerp(x, fx, k); y = lerp(y, fy, k); z = lerp(z, fz, k);
    const dx = ST.C[0] + LAND_X + 158, dy = ST.C[1] + groundY(LAND_X) - 410;
    const k2 = E.io3(seg(t, T.leap + 0.05, T.touchdown + 0.08));
    y = lerp(y, dy, k2); z = lerp(z, 1.3, k2);
    if (t >= T.leap) {
      // sideways the camera lets go of the ball and travels with the leaping hero
      // (same easing as his flight path in sceneC), so he never drifts out of frame
      const bl = ballState(T.leap - T.kick - 0.03), u = seg(t, T.leap, T.touchdown);
      const xl = ST.C[0] + bl.cx + lerp(30, 110, clamp((bl.r - 30) / 205));
      x = lerp(xl, dx, leapMix(u));
    }
    z += 0.05 * seg(t, T.touchdown, T.end); // slow final push-in
    roll += -1.4 * Math.sin(Math.PI * seg(t, T.kick + 0.4, T.leap + 0.3));
  }
  return { x, y, z, roll };
}

export function cameraAt(t) {
  const s = base(t);
  // zoom punches + impact shakes
  let zk = 0, sx = 0, sy = 0;
  for (const [t0, a] of kicks) {
    const d = t - t0;
    if (d > 0 && d < 1.2) zk += a * (1 - Math.exp(-d / 0.022)) * Math.exp(-d * 7.5) * Math.cos(TAU * 2.7 * d);
  }
  for (const [t0, a] of shakes) {
    const d = t - t0;
    if (d > 0 && d < 0.7) {
      const env = a * Math.exp(-d * 9);
      sx += env * Math.sin(TAU * 13 * d + t0 * 7); sy += env * Math.cos(TAU * 11 * d + t0 * 3);
    }
  }
  // gentle hand-held drift so nothing is ever perfectly still
  const hx = 5 * vnoise(t * 0.55, 11), hy = 5 * vnoise(t * 0.5, 12), hr = 0.22 * vnoise(t * 0.4, 13);
  return { x: s.x + sx + hx, y: s.y + sy + hy, zoom: s.z * (1 + zk), roll: s.roll + hr };
}

/** lean of the camera body into fast pans (gives the planes real perspective) */
export function cameraRig(t) {
  const c = cameraAt(t);
  const d = 1 / 60;
  const a = base(t - d), b = base(t + d);
  const vx = (b.x - a.x) / (2 * d), vy = (b.y - a.y) / (2 * d);
  c.ox = clamp(-vx * 0.05, -300, 300);
  c.oy = clamp(-vy * 0.05, -300, 300);
  c.roll += clamp(vx * 0.0004, -3.2, 3.2);
  return c;
}

/** 1 = foreground gets camera motion blur too (whips, snap zooms); 0 = tracked subject stays crisp */
export function fgBlur(t) {
  return 1 - smooth(seg(t, T.kick + 0.1, T.kick + 0.4)) * (1 - smooth(seg(t, T.touchdown + 0.15, T.touchdown + 0.4)));
}
