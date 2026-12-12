// Expressive stick-figure rig.
//
// Forward kinematics from the hip, optional 2-bone IK for hands (so the
// character can really hold props), auto foot-planting, and a small face
// (eyes / brows / mouth) that carries most of the acting.
//
// Angles are in degrees. 0 = limb hangs straight down, positive = swings
// toward the direction the character is facing.

import { C, ink, shape, dot, P } from './ink.js';
import { DEG, lerp, clamp } from './util.js';

export const DIM = { R: 40, neck: 8, torso: 104, sh: 13, ua: 57, fa: 55, th: 60, shin: 62, foot: 21, w: 10.5 };

export const POSE = {
  stand:   { lean: 2,   head: 0,   armF: [9, 10],    armB: [-9, 8],    legF: [7, -4],    legB: [-7, -3] },
  lookUp:  { lean: -5,  head: 30,  armF: [5, 8],     armB: [-8, 6],    legF: [8, -4],    legB: [-8, -2] },
  startle: { lean: -12, head: 22,  armF: [104, 50],  armB: [142, 28], legF: [18, -30],  legB: [-22, -10] },
  slump:   { lean: 22,  head: -30, armF: [20, 4],    armB: [8, 4],     legF: [14, -22],  legB: [-2, -18] },
  terror:  { lean: -16, head: 34,  armF: [58, 92],   armB: [34, 104],  legF: [16, -34],  legB: [-10, -30] },
  frozen:  { lean: 0,   head: 4,   armF: [24, 112],  armB: [14, 118],  legF: [3, -2],    legB: [-3, -1] },
  no:      { lean: -6,  head: 0,   armF: [82, 14],   armB: [-16, 8],   legF: [12, -6],   legB: [-12, -3] },
  aha:     { lean: -4,  head: 14,  armF: [143, 10],  armB: [-28, -14], legF: [8, -4],    legB: [-10, -3] },
  windup:  { lean: -14, head: 8,   armF: [205, 30],  armB: [40, 30],   legF: [26, -18],  legB: [-22, -8] },
  slash:   { lean: 24,  head: -6,  armF: [52, 8],    armB: [-50, -20], legF: [46, -40],  legB: [-34, -6] },
  crouch:  { lean: 38,  head: -6,  armF: [44, 34],   armB: [30, 40],   legF: [62, -100], legB: [28, -96] },
  tada:    { lean: -5,  head: 8,   armF: [64, 10],   armB: [-142, -18], legF: [12, -5],   legB: [-12, -3] },
  kickBack:{ lean: 10,  head: 0,   armF: [50, 30],   armB: [-50, -20], legF: [-46, -44], legB: [6, -8] },
  kick:    { lean: -16, head: 4,   armF: [-46, -10], armB: [60, 34],   legF: [74, -6],   legB: [-8, -10] },
  tuck:    { lean: 34,  head: -10, armF: [70, 70],   armB: [60, 76],   legF: [96, -118], legB: [84, -112] },
  fly:     { lean: 10,  head: 16,  armF: [136, 10],  armB: [-128, -14], legF: [34, -54], legB: [-40, -30] },
  land:    { lean: 30,  head: 0,   armF: [30, 30],   armB: [-52, -20], legF: [60, -96],  legB: [24, -92] },
  victory: { lean: -3,  head: 14,  armF: [132, 12],  armB: [-132, -12], legF: [14, -5],  legB: [-14, -4] },
};

export function mixPose(a, b, k) {
  const m = (u, v) => (Array.isArray(u) ? u.map((x, i) => lerp(x, v[i], k)) : lerp(u, v, k));
  const out = {};
  for (const key of ['lean', 'head', 'armF', 'armB', 'legF', 'legB']) out[key] = m(a[key], b[key]);
  return out;
}

// The pose table is shared by every frame: freeze it so nobody can edit it in place.
for (const p of Object.values(POSE)) { for (const v of Object.values(p)) Object.freeze(v); Object.freeze(p); }
const copyPose = (p) => mixPose(p, p, 0);

/** blend through a list of [time, poseOrName, ease?] keys. Always returns a fresh object the caller may edit. */
export function poseTrack(keys, t) {
  const get = (p) => (typeof p === 'string' ? POSE[p] : p);
  if (t <= keys[0][0]) return copyPose(get(keys[0][1]));
  for (let i = 1; i < keys.length; i++) {
    if (t < keys[i][0]) {
      const [t0, p0] = keys[i - 1], [t1, p1, e, dur] = keys[i];
      // each key is reached over `dur` seconds ending at its time (default: whole gap)
      const d = dur ? Math.min(dur, t1 - t0) : t1 - t0;
      let k = clamp((t - (t1 - d)) / d);
      if (e) k = e(k);
      return mixPose(get(p0), get(p1), k);
    }
  }
  return copyPose(get(keys[keys.length - 1][1]));
}

/** run cycle; ph in cycles. amp ~1 */
export function runPose(ph, amp = 1, lean = 16) {
  const a = Math.sin(ph * Math.PI * 2), b = Math.cos(ph * Math.PI * 2);
  return {
    lean, head: 6,
    legF: [48 * a * amp + 8, -50 - 44 * b * amp],
    legB: [-48 * a * amp + 8, -50 + 44 * b * amp],
    armF: [-56 * a * amp, 70],
    armB: [56 * a * amp, 70],
  };
}

function chaikin(pts, it = 2) {
  for (let k = 0; k < it; k++) {
    const out = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
      out.push([x0 * 0.78 + x1 * 0.22, y0 * 0.78 + y1 * 0.22], [x0 * 0.22 + x1 * 0.78, y0 * 0.22 + y1 * 0.78]);
    }
    out.push(pts[pts.length - 1]);
    pts = out;
  }
  return pts;
}

function ik(sx, sy, tx, ty, l1, l2, bend) {
  let dx = tx - sx, dy = ty - sy;
  let d = Math.hypot(dx, dy);
  const max = l1 + l2 - 0.5;
  if (d > max) { dx *= max / d; dy *= max / d; d = max; }
  d = Math.max(d, Math.abs(l1 - l2) + 0.5);
  const a = Math.atan2(dy, dx);
  const c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const b = Math.acos(c) * bend;
  const ex = sx + Math.cos(a + b) * l1, ey = sy + Math.sin(a + b) * l1;
  return [[ex, ey], [sx + dx, sy + dy]];
}

/**
 * Draw the character.
 *  o.x,o.y  ground point under the hips (feet auto-plant on y)   | o.air lifts it
 *  o.s      scale (1 ≈ 315 units tall)      o.face  1 = looks right, -1 = left
 *  o.rot    whole-body rotation (rad) around the hips, for flips
 *  o.pose   {lean, head, armF, armB, legF, legB}; arms may be {to:[x,y], bend}
 *  o.expr   {eyes:'dot|wide|happy|shut|x', mouth:number|'o'|'grit'|'grin'|'flat', brow:-1..1, look:[x,y]}
 * Returns joint positions in world space.
 */
export function drawFigure(ctx, o) {
  const { x, y, s = 1, face = 1, rot = 0, pose, expr = {}, seed = 900, color = C.ink, air = 0 } = o;
  const D = DIM;
  const dir = (a) => [Math.sin(a * DEG), Math.cos(a * DEG)];

  // legs first, to know how high the hips sit
  const legs = [pose.legB, pose.legF].map(([b1, b2]) => {
    const k = dir(b1), a = dir(b1 + b2), f = dir(b1 + b2 + 90);
    const knee = [k[0] * D.th, k[1] * D.th];
    const ank = [knee[0] + a[0] * D.shin, knee[1] + a[1] * D.shin];
    const toe = [ank[0] + f[0] * D.foot, ank[1] + f[1] * D.foot];
    return { knee, ank, toe };
  });
  const lowest = o.free ? 0 : Math.max(legs[0].ank[1], legs[1].ank[1], legs[0].toe[1], legs[1].toe[1]);
  const hip = [0, -lowest - D.w * 0.45 - air / s];

  const cr = Math.cos(rot), sr = Math.sin(rot);
  const toW = ([lx, ly]) => {
    const X = lx * s * face, Y = ly * s;
    // rotate around the hip
    const hx = hip[0] * s * face, hy = hip[1] * s;
    const rx = (X - hx) * cr - (Y - hy) * sr + hx, ry = (X - hx) * sr + (Y - hy) * cr + hy;
    return [x + rx, y + ry];
  };
  const toL = ([wx, wy]) => {
    const hx = hip[0] * s * face, hy = hip[1] * s;
    const rx = wx - x - hx, ry = wy - y - hy;
    const X = rx * cr + ry * sr + hx, Y = -rx * sr + ry * cr + hy;
    return [X / (s * face), Y / s];
  };

  const t = dir(pose.lean);
  const up = [t[0], -t[1]];
  const neck = [hip[0] + up[0] * D.torso, hip[1] + up[1] * D.torso];
  const sh = [hip[0] + up[0] * (D.torso - D.sh), hip[1] + up[1] * (D.torso - D.sh)];
  const hl = dir(pose.lean + (pose.head || 0) * 0.35);
  const head = [neck[0] + hl[0] * (D.R + D.neck), neck[1] - hl[1] * (D.R + D.neck)];

  const arm = (spec) => {
    if (Array.isArray(spec)) {
      const a = dir(spec[0]), b = dir(spec[0] + spec[1]);
      const el = [sh[0] + a[0] * D.ua, sh[1] + a[1] * D.ua];
      return [el, [el[0] + b[0] * D.fa, el[1] + b[1] * D.fa]];
    }
    const tl = toL(spec.to);
    return ik(sh[0], sh[1], tl[0], tl[1], D.ua, D.fa, spec.bend ?? 1);
  };
  const [elB, haB] = arm(pose.armB);
  const [elF, haF] = arm(pose.armF);

  ctx.save();
  // local frame: translate → rotate about hip → scale/flip
  ctx.translate(x, y);
  ctx.translate(hip[0] * s * face, hip[1] * s); ctx.rotate(rot); ctx.translate(-hip[0] * s * face, -hip[1] * s);
  ctx.scale(s * face, s);

  const limb = (pts, sd) => ink(ctx, chaikin(pts, 2), { w: D.w, color, seed: seed + sd, step: 6, amp: 1.3, boil: 0.9, pin: true, taper: 0.92 });
  const hipL = (i) => [hip[0] + legs[i].knee[0], hip[1] + legs[i].knee[1]];
  const ankL = (i) => [hip[0] + legs[i].ank[0], hip[1] + legs[i].ank[1]];
  const toeL = (i) => [hip[0] + legs[i].toe[0], hip[1] + legs[i].toe[1]];

  // back arm, back leg
  limb([sh, elB, haB], 1);
  dot(ctx, haB[0], haB[1], 7.5, color);
  limb([hip, hipL(0), ankL(0), toeL(0)], 2);
  // torso
  limb([hip, neck], 3);
  // front leg
  limb([hip, hipL(1), ankL(1), toeL(1)], 4);

  // head
  shape(ctx, P.ring(head[0], head[1], D.R, D.R * 1.04), { w: D.w, color, fill: C.paper, seed: seed + 5, step: 6, amp: 1.5, boil: 1.0 });
  drawFace(ctx, head, pose.head || 0, expr, seed, color);

  // front arm (drawn last so gestures read clearly)
  if (!o.hideArmF) { limb([sh, elF, haF], 6); dot(ctx, haF[0], haF[1], 7.5, color); }
  ctx.restore();

  return {
    head: toW(head), headR: D.R * s, neck: toW(neck), hip: toW(hip), sh: toW(sh),
    handF: toW(haF), handB: toW(haB), elF: toW(elF), elB: toW(elB),
    footF: toW(ankL(1)), footB: toW(ankL(0)),
    // unit vector of the front forearm (world), handy for held props
    foreF: (() => { const a = toW(elF), b = toW(haF); const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; })(),
    // draw the front arm later (after a held prop) using the same rig
    drawArmF: (c2 = ctx) => {
      c2.save(); c2.translate(x, y);
      c2.translate(hip[0] * s * face, hip[1] * s); c2.rotate(rot); c2.translate(-hip[0] * s * face, -hip[1] * s);
      c2.scale(s * face, s);
      ink(c2, chaikin([sh, elF, haF], 2), { w: D.w, color, seed: seed + 6, step: 6, amp: 1.3, boil: 0.9, pin: true, taper: 0.92 });
      dot(c2, haF[0], haF[1], 7.5, color);
      c2.restore();
    },
  };
}

function drawFace(ctx, head, tilt, e, seed, color) {
  const { eyes = 'dot', mouth = 0.4, brow = 0, look = [0, 0] } = e;
  ctx.save();
  ctx.translate(head[0], head[1]);
  ctx.rotate(-tilt * DEG);
  const fx = 10 + look[0], ey = -7 + look[1], gap = 12.5;
  const o = { color, step: 4, amp: 0.5, boil: 0.45 };
  for (const sgn of [-1, 1]) {
    const ex = fx + sgn * gap;
    if (eyes === 'dot') dot(ctx, ex, ey, 4.6, color);
    else if (eyes === 'wide') {
      shape(ctx, P.ring(ex, ey, 9.5, 10.5, 10), { ...o, w: 3.6, fill: C.paper, seed: seed + 20 + sgn });
      dot(ctx, ex + 2.4 + look[0] * 0.4, ey + 1 + look[1] * 0.4, 3.6, color);
    } else if (eyes === 'happy') ink(ctx, P.arc(ex, ey + 3, 6.5, Math.PI * 1.08, Math.PI * 1.92), { ...o, w: 4.4, seed: seed + 22 + sgn });
    else if (eyes === 'shut') ink(ctx, P.arc(ex, ey - 2, 6.5, Math.PI * 0.1, Math.PI * 0.9), { ...o, w: 4.2, seed: seed + 24 + sgn });
    else if (eyes === 'x') {
      ink(ctx, [[ex - 5, ey - 5], [ex + 5, ey + 5]], { ...o, w: 3.8, seed: seed + 26 + sgn });
      ink(ctx, [[ex + 5, ey - 5], [ex - 5, ey + 5]], { ...o, w: 3.8, seed: seed + 28 + sgn });
    }
    if (brow) {
      // brow > 0: determined (inner end low). brow < 0: worried (inner end high)
      const inner = [ex - sgn * 7, ey - 15 + brow * 5], outer = [ex + sgn * 8, ey - 15 - brow * 5];
      ink(ctx, [outer, inner], { ...o, w: 4, seed: seed + 30 + sgn });
    }
  }
  const my = 17 + look[1] * 0.3, mx = fx + 1;
  if (typeof mouth === 'number') {
    ink(ctx, P.quad([mx - 12, my - mouth * 4], [mx, my + mouth * 13], [mx + 12, my - mouth * 4], 8), { ...o, w: 4.4, seed: seed + 40 });
  } else if (mouth === 'o') {
    shape(ctx, P.ring(mx, my + 1, 6, 8, 9), { ...o, w: 3.8, fill: color, seed: seed + 41 });
  } else if (mouth === 'grit') {
    ink(ctx, P.zig(mx - 13, my, mx + 13, my, 6, 3.6), { ...o, w: 3.6, seed: seed + 42 });
  } else if (mouth === 'grin') {
    shape(ctx, [[mx - 15, my - 5], [mx + 15, my - 5], ...P.arc(mx, my - 5, 15, 0.15, Math.PI - 0.15, 15)], { ...o, w: 3.6, fill: color, seed: seed + 43 });
  } else if (mouth === 'flat') {
    ink(ctx, [[mx - 11, my], [mx + 11, my]], { ...o, w: 4.2, seed: seed + 44 });
  }
  ctx.restore();
}

/** flying sweat / effort drops around a point */
export function sweat(ctx, cx, cy, t, n = 3, seed = 1, scale = 1) {
  for (let i = 0; i < n; i++) {
    const ph = ((t * 1.7 + i / n + seed * 0.37) % 1 + 1) % 1;
    const a = -Math.PI / 2 + (i - (n - 1) / 2) * 0.62 + 0.25;
    const r = (54 + ph * 46) * scale;
    const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r + ph * ph * 30 * scale;
    const sz = (1 - ph) * 11 * scale + 2;
    const pts = [[0, -sz * 1.3], [sz * 0.7, sz * 0.2], [0, sz * 0.8], [-sz * 0.7, sz * 0.2]];
    shape(ctx, P.xf(P.spline(pts, 4, true), { x: px, y: py, rot: a + Math.PI / 2 }), { w: 3.5, fill: C.paper, seed: seed * 9 + i, step: 5, amp: 0.6, boil: 0.5 });
  }
}
