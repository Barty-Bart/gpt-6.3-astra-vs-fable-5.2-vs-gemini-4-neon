// Station C — the hill.
// One tiny kick → the snowball rolls, grows, swallows the task sheets →
// the hero rides the momentum, leaps off and plants the "2 MIN" flag.

import { T } from './timeline.js';
import { C, P, ink, shape, hatch, text, dot, burst, check, puff } from './lib/ink.js';
import { drawFigure, poseTrack, POSE, mixPose, runPose } from './lib/figure.js';
import { E, clamp, lerp, seg, smooth, pop, sh, hash2, TAU } from './lib/util.js';
import { ballState, groundY, groundSlope, leapMix, PAPERS, COLLECT, BALL } from './hill.js';
import { ST, LAND_X } from './camera.js';
import { sheet } from './props.js';

const HERO_X0 = 322;

function snowball(ctx, b, tau) {
  const r = b.r;
  ctx.save(); ctx.translate(b.cx, b.cy); ctx.rotate(b.th);
  // lumpy silhouette that visibly rolls
  const n = 44, pts = [];
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n;
    const rr = r * (1 + 0.035 * Math.sin(a * 3 + 1) + 0.022 * Math.sin(a * 7 + 2));
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  shape(ctx, pts, { w: clamp(8 + r * 0.03, 8.5, 13), fill: C.paper, seed: 600, amp: 1.4, step: 8 });
  // packed-snow swirls
  const lw = clamp(4 + r * 0.02, 4.5, 8);
  if (r > 40) {
    ink(ctx, P.arc(0, 0, r * 0.66, 0.3, 1.5), { w: lw, seed: 601 });
    ink(ctx, P.arc(0, 0, r * 0.7, 2.5, 3.5), { w: lw, seed: 602 });
    ink(ctx, P.arc(0, 0, r * 0.62, 4.3, 5.3), { w: lw, seed: 603 });
    ink(ctx, P.arc(0, 0, r * 0.3, 1.2, 3.0), { w: lw, seed: 604 });
    ink(ctx, P.arc(0, 0, r * 0.34, 4.6, 5.8), { w: lw, seed: 605 });
  } else {
    ink(ctx, P.arc(0, 0, r * 0.5, 0.4, 2.2), { w: 4.5, seed: 601 });
    ink(ctx, P.arc(0, 0, r * 0.5, 3.6, 5.0), { w: 4.5, seed: 602 });
  }
  // swallowed task sheets, half-buried, each one checked off
  PAPERS.forEach((px, i) => {
    if (tau < COLLECT[i]) return;
    const bc = ballState(COLLECT[i]);
    const local = 0.35 - bc.th;                       // angle on the ball where it stuck
    const pr = Math.min(bc.r * 0.82, r * 0.74);
    const k = 0.74 + 0.5 * Math.exp(-(tau - COLLECT[i]) * 9); // squashes onto the ball
    ctx.save();
    ctx.rotate(local); ctx.translate(pr, 0); ctx.rotate(Math.PI / 2 + sh(i, 61) * 0.4);
    sheet(ctx, 0, 0, 74, 90, 0, 620 + i, k, { rows: 2 });
    ctx.restore();
  });
  ctx.restore();
}

function flag(ctx, x, y, h, t, k) {
  if (k <= 0.01) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  ink(ctx, [[0, 4], [3, -h]], { w: 10, seed: 700, step: 9 });
  const wv = Math.sin(t * 5.5) * 7, wv2 = Math.sin(t * 5.5 + 1.3) * 7;
  const banner = [[3, -h + 4], [118, -h + 8 + wv * 0.5], [240, -h + 2 + wv2], [236, -h + 100 + wv2], [118, -h + 106 + wv * 0.5], [3, -h + 100]];
  shape(ctx, banner, { w: 9, color: C.red, fill: C.paper, seed: 701, step: 8 });
  ctx.save(); ctx.translate(122, -h + 54 + wv * 0.5); ctx.rotate(wv2 * 0.004);
  text(ctx, '2 MIN', 0, 25, { size: 68, color: C.red, seed: 702 });
  ctx.restore();
  ctx.restore();
}

export function drawC(g, t, f) {
  if (t < T.whipC0 - 0.05) return;
  g.use('C');
  const { back, ground, main, front } = g;
  const camX = g.cam.x - ST.C[0];
  const tau = t - T.kick;
  const b = ballState(tau);
  const vis = (x, pad = 900) => Math.abs(x - camX) < pad;

  // ---------------------------------------------------------------- back: pencil scenery (slow parallax)
  for (let i = -2; i < 16; i++) {
    const x = i * 420 + 120 + sh(i, 3) * 80;
    if (!vis(x, 1100)) continue;
    const base = groundY(x) - 150 - hash2(i, 4) * 220;
    if (i % 3 === 0) { // cloud (kept low and out of the caption area)
      continue;
      const s = 0.7 + hash2(i, 5) * 0.5, y = base - 420;
      const pts = [[-110, 20], [-70, -30], [-10, -52], [40, -30], [96, -24], [120, 22], [40, 34], [-50, 36]].map(([a, c]) => [x + a * s, y + c * s]);
      ink(back, P.spline(pts, 6, true), { w: 5, color: C.pencil, seed: 800 + i, closed: true });
    } else { // pine
      const h = 150 + hash2(i, 6) * 90, y = base + 60;
      ink(back, [[x, y], [x, y - h * 0.3]], { w: 5, color: C.pencil, seed: 810 + i });
      ink(back, [[x - h * 0.3, y - h * 0.3], [x, y - h], [x + h * 0.3, y - h * 0.3], [x - h * 0.3, y - h * 0.3]], { w: 5, color: C.pencil, seed: 820 + i });
      ink(back, [[x - h * 0.2, y - h * 0.55], [x + h * 0.2, y - h * 0.55]], { w: 4, color: C.pencil, seed: 830 + i });
    }
  }

  // ---------------------------------------------------------------- ground: the slope
  const CH = 520;
  for (let i = Math.floor((camX - 1000) / CH); i <= Math.floor((camX + 1000) / CH); i++) {
    const pts = [];
    for (let x = i * CH; x <= (i + 1) * CH + 0.1; x += 40) pts.push([x, groundY(x)]);
    ink(ground, pts, { w: 9.5, seed: 840 + i, step: 14, amp: 2, pin: true });
  }
  for (let i = Math.floor((camX - 1000) / 58); i <= Math.floor((camX + 1000) / 58); i++) {
    const x = i * 58 + sh(i, 7) * 12, y = groundY(x);
    // hillside hatching just under the snow line
    if (i % 2 === 0) ink(ground, [[x, y + 20], [x - 20 - hash2(i, 8) * 16, y + 58 + hash2(i, 9) * 26]], { w: 4.2, color: C.pencilDark, seed: 850 + (i & 255), step: 12 });
    if (i % 5 === 0) { const gx = x + 20, gy = y + 130 + hash2(i, 10) * 160; ink(ground, [[gx - 12, gy - 16], [gx - 4, gy], [gx, gy - 22], [gx + 5, gy], [gx + 14, gy - 15]], { w: 4, color: C.pencilDark, seed: 860 + (i & 255), step: 6 }); }
  }
  // task sheets waiting on the slope
  PAPERS.forEach((px, i) => {
    if (tau >= COLLECT[i] || !vis(px)) return;
    const gy = groundY(px), m = groundSlope(px);
    ground.save(); ground.translate(px, gy); ground.rotate(Math.atan(m) * 0.5 + sh(i, 12) * 0.12);
    sheet(ground, 0, -62, 84, 104, 0, 870 + i, 1, { rows: 3 });
    ground.restore();
  });

  // ---------------------------------------------------------------- the snowball
  const rolling = tau > 0;
  if (vis(b.cx, 1100)) {
    // pencil shadow
    hatch(ground, P.ring(b.cx + 6, b.cy + b.r / Math.hypot(b.m, 1) + 14, b.r * 0.9, Math.max(8, b.r * 0.12), 14), { angle: 0.2, gap: 8, w: 4.5, color: C.pencil, seed: 880 });
    if (rolling && b.v > 150) {
      // speed lines trailing behind, along the slope
      const sp = clamp(b.v / 1400);
      const dx = 1 / Math.hypot(b.m, 1), dy = b.m / Math.hypot(b.m, 1);
      const nx = dy, ny = -dx; // surface normal (pointing up, away from the hill)
      for (let i = 0; i < 5; i++) {
        const fl = hash2(i, Math.floor(f / 2));
        const off = b.r * (-0.1 + 0.26 * i) + sh(i, 14) * 8;
        const back0 = b.r * Math.sqrt(Math.max(0.05, 1 - Math.pow(off / b.r, 2))) + 24 + fl * 34;
        const x0 = b.cx - dx * back0 + nx * off, y0 = b.cy - dy * back0 + ny * off;
        const len = (90 + 240 * sp) * (0.55 + fl * 0.6);
        const thin = clamp(b.r / 100, 0.4, 1); // a pebble-sized ball leaves pebble-sized streaks
        ink(front, [[x0, y0], [x0 - dx * len * thin, y0 - dy * len * thin]], { w: 7 * Math.sqrt(thin), seed: 890 + i, taper: 0.3, step: 16, amp: 1.2 });
      }
      // snow spray kicked up at the contact point
      const cxp = b.x, cyp = groundY(b.x);
      for (let i = 0; i < 9; i++) {
        const ph = ((t * 3.4 + i * 0.37) % 1 + 1) % 1;
        const vx = -(110 + 190 * hash2(i, 15)) * (0.5 + sp), vy = -(170 + 150 * hash2(i, 16));
        const px = cxp - b.r * 0.4 + vx * ph * 0.45, py = cyp + vy * ph * 0.45 + 520 * ph * ph * 0.45;
        const sz = (1 - ph) * (7 + 9 * hash2(i, 17)) * (0.6 + sp * 0.6) + 2;
        shape(front, P.ring(px, py, sz, sz, 8), { w: 4, fill: C.paper, seed: 900 + i, step: 5, amp: 0.6 });
      }
    }
    snowball(main, b, tau);
  }
  // the little snowball IS the 2-minute start from the stepping stone
  const lk = pop(t, T.andOnce + 0.06, 0.2, 2.4) * (1 - seg(t, T.kick - 0.05, T.kick + 0.06));
  if (lk > 0.01) {
    const lx = BALL.x0 + 138, ly = groundY(BALL.x0) - 196 + Math.sin(t * 3) * 4;
    front.save(); front.translate(lx, ly); front.scale(lk, lk); front.rotate(-0.06);
    text(front, '2 MIN', 0, 20, { size: 60, color: C.red, seed: 925, halo: 12 });
    front.restore();
    const tip = [BALL.x0 + 34, groundY(BALL.x0) - 66];
    ink(front, P.spline([[lx - 40, ly + 34], [lx - 78, ly + 84], tip], 8), { w: 7, color: C.red, seed: 926, p: seg(t, T.andOnce + 0.12, T.andOnce + 0.3) * (lk > 0.5 ? 1 : 0), taper: 0.3 });
    if (t > T.andOnce + 0.28 && lk > 0.5) ink(front, [[tip[0] + 26, tip[1] - 6], tip, [tip[0] + 8, tip[1] - 28]], { w: 7, color: C.red, seed: 927, step: 6 });
  }
  // red check marks pop out of the ball for every sheet it swallows
  COLLECT.forEach((tc, i) => {
    const u = seg(tau, tc, tc + 0.62);
    if (u <= 0 || u >= 1) return;
    const k = pop(tau, tc, 0.16, 3) * (1 - E.in3(seg(u, 0.7, 1)));
    const cx = b.cx + b.r * 0.78 + 50 + 70 * E.out3(u), cy = b.cy - b.r * 0.7 - 70 - 150 * E.out3(u) + 50 * u * u;
    front.save(); front.translate(cx, cy); front.rotate(-0.15 + u * 0.25 + sh(i, 19) * 0.2); front.scale(k, k);
    check(front, 0, 0, 92, { w: 22, seed: 910 + i });
    front.restore();
    if (u < 0.4) burst(front, b.cx + b.r * 0.6, b.cy + b.r * 0.2, b.r * 0.3 + 60 * u, b.r * 0.3 + 60 + 120 * u, 5, { color: C.red, w: 6, seed: 920 + i, a0: -0.9, spread: 1.8 });
  });

  // ---------------------------------------------------------------- the hero
  const gyL = groundY(LAND_X);
  let J;
  const topOf = (bb) => [bb.cx - bb.r * 0.05, bb.cy - bb.r * 0.985 + 4];
  if (t < T.mount0) {
    // kick it off, then give chase
    const run = seg(t, T.kick + 0.1, T.mount0);
    const x = lerp(HERO_X0, 428, E.in2(run));
    let pose = poseTrack([
      [0, 'stand'],
      [T.kick - 0.06, 'kickBack', E.io2, 0.26],
      [T.kick + 0.03, 'kick', E.out5, 0.08],
      [T.kick + 0.1, 'kick'],
      [99, 'kick'],
    ], t);
    if (run > 0) pose = mixPose(pose, runPose((t - T.kick) * 4.4, 1, 20), smooth(run * 2));
    const expr = t < T.kick - 0.25 ? { eyes: 'dot', mouth: 0.5, brow: 0.6 } : t < T.kick + 0.1 ? { eyes: 'dot', mouth: 'grit', brow: 1 } : { eyes: 'wide', mouth: 'o' };
    hatch(ground, P.ring(x + 6, groundY(x) + 12, 72, 11, 12), { angle: 0.2, gap: 7, w: 4, color: C.pencil, seed: 930 });
    J = drawFigure(main, { x, y: groundY(x) - 4, pose, expr, seed: 960, air: 10 * Math.abs(Math.sin((t - T.kick) * 4.4 * Math.PI)) * run });
    g.hero('C', J);
    // kick impact
    const ku = seg(t, T.kick, T.kick + 0.25);
    if (ku > 0 && ku < 1) burst(front, BALL.x0 - 26, 900 - 34, 20 + 40 * ku, 44 + 90 * ku, 6, { color: C.red, w: 7 * (1 - ku) + 2, seed: 940, a0: Math.PI * 0.6, spread: Math.PI * 0.9 });
  } else if (t < T.mount1) {
    // leap onto the rolling ball
    const u = seg(t, T.mount0, T.mount1);
    const p1 = topOf(ballState(T.mount1 - T.kick));
    const x = lerp(428, p1[0], u), y = lerp(groundY(428), p1[1], u) - 150 * Math.sin(Math.PI * u);
    const pose = mixPose(mixPose(runPose(0.2, 1, 20), POSE.fly, smooth(u * 2.5)), runPose(0.1, 0.8, 4), smooth((u - 0.7) / 0.3));
    J = drawFigure(main, { x, y, pose, expr: { eyes: 'wide', mouth: 'o' }, seed: 960, free: false });
    g.hero('C', J);
  } else if (t < T.leap) {
    // riding the momentum: running on top, arms out, wobbling → then loving it
    const [x, y] = topOf(b);
    const joy = smooth(seg(t, T.does - 0.1, T.does + 0.3));
    const ph = (t - T.mount1) * lerp(5.2, 6.4, joy);
    let pose = runPose(ph, 0.72, lerp(-14, 6, joy) + Math.sin(t * 11) * 5 * (1 - joy));
    const flail = { ...pose, armF: [100 + Math.sin(t * 19) * 46, 20], armB: [-100 + Math.cos(t * 17) * 46, -20] };
    const cheer = { ...pose, armF: [134 + Math.sin(t * 12) * 14, 10], armB: [-134 + Math.cos(t * 12) * 14, -10], head: 16 };
    pose = mixPose(flail, cheer, joy);
    pose.head = lerp(6, 16, joy);
    const expr = joy < 0.5 ? { eyes: 'wide', mouth: 'o', brow: -1 } : { eyes: 'happy', mouth: 'grin' };
    J = drawFigure(main, { x, y, pose, expr, seed: 960, air: 6 * Math.abs(Math.sin(ph * Math.PI * 2)) });
    g.hero('C', J);
    if (joy < 0.6) { // effort drops
      for (let i = 0; i < 2; i++) { const pu = ((t * 2.5 + i * 0.5) % 1); shape(front, P.ring(J.head[0] - 60 - 40 * pu, J.head[1] - 30 - 30 * pu + 50 * pu * pu, 7 * (1 - pu) + 2, 9 * (1 - pu) + 2, 8), { w: 3.5, fill: C.paper, seed: 945 + i, step: 5 }); }
    }
  } else if (t < T.touchdown) {
    // the big leap off, with a flip
    const u = seg(t, T.leap, T.touchdown);
    const p0 = topOf(ballState(T.leap - T.kick));
    const x = lerp(p0[0], LAND_X, leapMix(u)), y = lerp(p0[1], gyL - 4, u * u) - 330 * Math.sin(Math.PI * Math.pow(u, 0.8)) * (1 - u * 0.25);
    const tuck = smooth(seg(u, 0.12, 0.34)) * (1 - smooth(seg(u, 0.66, 0.9)));
    const pose = mixPose(mixPose(POSE.fly, POSE.tuck, tuck), POSE.land, smooth(seg(u, 0.82, 1)));
    const rot = TAU * E.io2(seg(u, 0.1, 0.86));
    J = drawFigure(main, { x, y: y - lerp(125, 86, smooth(seg(u, 0.8, 1))), pose, rot, free: true, expr: { eyes: 'happy', mouth: 'grin' }, seed: 960 });
    g.hero('C', J);
    // whoosh arc behind the leap
    const tr = [];
    for (let k = 0; k <= 12; k++) { const uu = (u * k) / 12; tr.push([lerp(p0[0], LAND_X, leapMix(uu)), lerp(p0[1], gyL - 4, uu * uu) - 330 * Math.sin(Math.PI * Math.pow(uu, 0.8)) * (1 - uu * 0.25) - 60]); }
    if (u > 0.08) ink(back, tr, { w: 7, color: C.pencil, seed: 947, p0: Math.max(0, u - 0.55) / Math.max(u, 0.01), taper: 0.3 });
  } else {
    // touchdown → victory, flag planted
    const d = t - T.touchdown;
    let pose = poseTrack([
      [0, 'land'],
      [T.touchdown + 0.1, 'land'],
      [T.touchdown + 0.36, 'victory', (k) => E.outBack(k, 2.6), 0.24],
      [99, 'victory'],
    ], t);
    const hops = [T.start1, T.tiny2, T.start2, T.now];
    let air = 0;
    for (const h of hops) air += 30 * Math.sin(Math.PI * seg(t, h, h + 0.28));
    air += 22 * Math.sin(Math.PI * seg(t, T.touchdown + 0.2, T.touchdown + 0.46));
    // idle celebration after the last word
    air += 12 * Math.max(0, Math.sin((t - T.now - 0.3) * 7)) * seg(t, T.now + 0.3, T.now + 0.5);
    const fk = pop(t, T.touchdown + 0.16, 0.24, 1.7);
    const HS = 1.45, poleX = LAND_X + 138, poleH = 372;
    const wave = Math.sin(t * 9) * 10;
    pose = { ...pose, armB: [pose.armB[0] + wave * (d > 0.4 ? 1 : 0), pose.armB[1]], lean: pose.lean + Math.sin(t * 4.5) * 1.5 };
    if (fk > 0.5) pose.armF = { to: [poleX + 2, gyL - 318 - air * 0.6], bend: 1 };
    const expr = d < 0.12 ? { eyes: 'shut', mouth: 'grit' } : { eyes: 'happy', mouth: 'grin' };
    hatch(ground, P.ring(LAND_X + 8, gyL + 14, 112 - air * 0.6, 14, 14), { angle: 0.2, gap: 7, w: 4, color: C.pencil, seed: 950 });
    flag(main, poleX, groundY(poleX), poleH, t, fk * 1.32);
    J = drawFigure(main, { x: LAND_X, y: gyL - 4, s: HS, pose, expr, air, seed: 960 });
    g.hero('C', J);
    // landing dust + impact lines
    if (d < 0.55) {
      const du = d / 0.55;
      for (const s of [-1, 1]) {
        puff(front, LAND_X + s * (110 + 130 * E.out3(du)), gyL - 16 - 34 * E.out3(du), 36 * (1 - du * du) + 3, { seed: 951 + s, w: 5 });
        puff(front, LAND_X + s * (56 + 60 * E.out3(du)), gyL - 4 - 8 * du, 18 * (1 - du * du) + 2, { seed: 955 + s, w: 4.5 });
      }
      burst(front, LAND_X, gyL - 6, 170 + 60 * du, 220 + 170 * du, 8, { seed: 957, a0: Math.PI + 0.2, spread: Math.PI - 0.4, w: 7 * (1 - du) + 2 });
    }
    // confetti of red checks + sparkles on "START NOW"
    const cu = seg(t, T.start2, T.start2 + 1.5);
    if (cu > 0) {
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + (i - 3.5) * 0.42 + sh(i, 23) * 0.1;
        const sp = 300 + hash2(i, 24) * 220;
        const e = E.out3(Math.min(1, cu * 1.6));
        const px = LAND_X + 30 + Math.cos(a) * sp * e * 1.15, py = gyL - 470 + Math.sin(a) * sp * e * 0.8 + 170 * cu * cu;
        const k = pop(t, T.start2 + i * 0.02, 0.18, 3) * (1 - E.in3(seg(cu, 0.72, 1)));
        if (k <= 0.01) continue;
        front.save(); front.translate(px, py); front.rotate(sh(i, 25) * 0.5 + cu * sh(i, 26) * 1.5); front.scale(k, k);
        if (i % 2) check(front, 0, 0, 54, { w: 14, seed: 970 + i });
        else { const r = 26; for (let q = 0; q < 4; q++) { const aa = (Math.PI * q) / 4; ink(front, [[Math.cos(aa) * -r, Math.sin(aa) * -r], [Math.cos(aa) * r, Math.sin(aa) * r]], { w: q % 2 ? 5 : 7, color: q % 2 ? C.ink : C.red, seed: 980 + i * 4 + q, step: 8 }); } }
        front.restore();
      }
    }
  }
}
