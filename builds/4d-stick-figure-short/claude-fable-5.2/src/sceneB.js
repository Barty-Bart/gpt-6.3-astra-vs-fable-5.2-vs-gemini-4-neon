// Station B — heavy vs. light.
// NOT "write the report": a giant sheet that gets heavier with every word and
// crushes the hero → tossed away →
// JUST "write one sentence": a sticky note light enough to lift overhead →
// "two minutes is too small to dread": the finished sticky flies off, the hero
// holds up a stopwatch instead, and the dread cloud deflates and pops.

import { T } from './timeline.js';
import { C, P, ink, shape, blob, hatch, text, textWidth, dot, burst, cross, check, puff } from './lib/ink.js';
import { drawFigure, sweat } from './lib/figure.js';
import { E, clamp, lerp, seg, pop, ring, sh, hash2, TAU } from './lib/util.js';
import { stopwatch } from './props.js';

const GY = 1640, FX = 540, S = 1.15;
const BW = 730, BH = 410;      // the giant sheet
const SW = 590, SH = 262;      // the sticky note
const L2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

export function drawB(g, t, f) {
  if (t < T.whipB0 - 0.05 || t > T.whipC1 + 0.05) return;
  g.use('B');
  const { back, ground, main, front } = g;

  // ---------------------------------------------------------------- scenery
  for (const [x, y, s, sd] of [[925, 1385, 0.6, 3], [120, 1090, 0.5, 4]]) {
    const dx = Math.sin(t * 0.3 + sd) * 10;
    const pts = [[-110, 20], [-70, -30], [-10, -52], [40, -30], [96, -24], [120, 22], [40, 34], [-50, 36]].map(([a, b]) => [x + dx + a * s, y + b * s]);
    ink(back, P.spline(pts, 6, true), { w: 5, color: C.pencil, seed: 510 + sd, closed: true });
  }
  ink(ground, [[-500, GY + 3], [0, GY - 2], [500, GY + 2], [1000, GY - 2], [1700, GY + 2]], { w: 9, seed: 220, step: 16, amp: 2.2 });
  for (let i = 0; i < 7; i++) {
    const gx = -160 + i * 215 + sh(i, 41) * 60, gy = GY + 50 + hash2(i, 42) * 120;
    ink(ground, [[gx - 12, gy - 16], [gx - 4, gy], [gx, gy - 22], [gx + 5, gy], [gx + 14, gy - 15]], { w: 4, color: C.pencilDark, seed: 230 + i, step: 6 });
  }

  // ---------------------------------------------------------------- timing
  const tHeave = T.just2 - 0.16;                         // the sheet gets thrown off
  const carrying = t < tHeave;
  // every spoken word adds weight: 0 = just holding … 1 = flattened
  const step = (tw, d = 0.3) => E.outBounce(seg(t, tw, tw + d));
  const load = clamp(0.12 + 0.1 * step(T.not, 0.25) + 0.2 * step(T.write1) + 0.16 * step(T.the2) + 0.42 * step(T.report, 0.34));
  const heave = E.out3(seg(t, tHeave, tHeave + 0.14));
  const fling = seg(t, tHeave + 0.06, tHeave + 0.44);
  const held = t >= T.just2 - 0.03;                       // sticky is in the hands
  const tOff = T.twoB - 0.06;                            // done! the finished sticky flies away …
  const off = E.in2(seg(t, tOff, tOff + 0.28));
  const hop = 36 * Math.sin(Math.PI * seg(t, tHeave + 0.02, tHeave + 0.3)) + 20 * Math.sin(Math.PI * seg(t, T.checkOn, T.checkOn + 0.24))
    + 14 * Math.abs(Math.sin(Math.PI * seg(t, T.too, T.too + 0.6) * 2)) + 26 * Math.sin(Math.PI * seg(t, T.dread + 0.06, T.dread + 0.34));
  const lookLeft = t > T.clearCards + 0.3 && t < T.dread + 0.2;
  const tremble = carrying ? sh(f, 61) * 2.4 * load : 0;

  // ---------------------------------------------------------------- hero pose
  const k = carrying ? load : 0;
  const pose = {
    lean: lerp(5, 36, k) + Math.sin(t * 2.4) * 0.8,
    head: lerp(26, -16, k),
    legF: L2([12, -10], [60, -104], k), legB: L2([-10, -8], [22, -94], k),
    armF: [150, 10], armB: [-150, -10],
  };
  // the giant sheet rests on the hands; it sinks as the knees give way
  const bottomY = GY - lerp(338, 250, k) * S * 0.87 + Math.sin(t * 9) * 1.5 * load - 60 * heave;
  const sheetX = FX + 12 + tremble, sheetRot = -0.03 + Math.sin(t * 7) * 0.012 * load + ring(t, T.not, 0.03, 5, 7);
  const sk = pop(t, T.just2 - 0.02, 0.22, 2.6);
  const bob = Math.sin(t * 3.1) * 3;
  const sx = FX + Math.sin(t * 2.2) * 4, sy = GY - 344 * S * 0.87 - SH / 2 - hop + bob; // sticky centre
  const swx = FX + Math.sin(t * 2.2) * 4, swy = GY - 446 - hop + bob, SWR = 88;          // … and a stopwatch takes its place
  if (carrying || !held) {
    const up = heave * 40;
    pose.armF = { to: [sheetX + 96, bottomY + 2 - up], bend: 1 };
    pose.armB = { to: [sheetX - 96, bottomY + 2 - up], bend: -1 };
    if (!carrying) { pose.lean = -8; pose.head = 24; }
  } else {
    const d = lookLeft ? -1 : 1;
    const hy = t < tOff ? sy + SH / 2 - 2 : swy + SWR * 0.74, hw = t < tOff ? 70 : SWR * 0.74;
    pose.armF = { to: [sx + d * hw, hy], bend: 1 };
    pose.armB = { to: [sx - d * hw, hy], bend: -1 };
    pose.head = 16; pose.lean = Math.sin(t * 2.6) * 2;
  }
  const expr = t < T.not ? { eyes: 'dot', mouth: -0.5, brow: -0.7 }
    : t < T.write1 ? { eyes: 'wide', mouth: 'o', brow: -1 }
    : t < T.report + 0.1 ? { eyes: 'wide', mouth: 'grit', brow: -1 }
    : carrying ? { eyes: 'x', mouth: 'grit' }
    : t < T.just2 + 0.1 ? { eyes: 'dot', mouth: 'grit', brow: 1 }
    : t < T.checkOn ? { eyes: 'dot', mouth: 0.9 }
    : lookLeft && t < T.small ? { eyes: 'dot', mouth: 'flat', brow: 0.8 }
    : { eyes: 'happy', mouth: 'grin' };

  hatch(ground, P.ring(FX + 6, GY + 12, 84 - hop * 0.6, 12, 12), { angle: 0.2, gap: 7, w: 4, color: C.pencil, seed: 260 });

  // ---------------------------------------------------------------- the giant sheet
  if (fling < 1) {
    const fl = E.in2(fling);
    main.save();
    main.translate(sheetX - 760 * fl, bottomY - 1250 * fl); main.rotate(sheetRot - 1.5 * fl);
    main.translate(0, -BH / 2);
    hatch(main, P.rect(16, 18, BW, BH), { angle: 0.7, gap: 10, w: 5, color: C.pencil, seed: 240 });
    shape(main, P.rect(0, 0, BW, BH), { w: 11, fill: C.paper, seed: 241, amp: 2.4, step: 9 });
    shape(main, P.rect(-286, -118, 56, 56), { w: 7.5, seed: 244, step: 7 });
    // the task writes itself as it is spoken — each word lands with a thud
    const wPop = (tw) => 1 + 0.16 * Math.exp(-Math.max(0, t - tw) * 12) * (t > tw ? 1 : 0);
    const p1 = t < T.the2 ? 0.56 * seg(t, T.write1, T.write1 + 0.16) : 0.56 + 0.44 * seg(t, T.the2, T.report - 0.02);
    main.save(); main.translate(54, -84); main.scale(wPop(T.write1), wPop(T.write1));
    text(main, 'WRITE THE', 0, 36, { size: 102, seed: 245, p: p1 });
    main.restore();
    main.save(); main.translate(8, 70); main.scale(wPop(T.report), wPop(T.report));
    text(main, 'REPORT', 0, 58, { size: 156, seed: 246, p: seg(t, T.report, T.report + 0.24) });
    main.restore();
    // weight lines
    if (load > 0.3 && carrying) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      const lx = s * (BW / 2 + 34 + i * 26), ly = BH / 2 - 60 - i * 34 + (f % 4 < 2 ? 0 : 7);
      ink(main, [[lx, ly - 46], [lx + s * 4, ly]], { w: 6, seed: 247 + i + s * 2, step: 8 });
    }
    cross(main, 0, 6, 330, 172, { p: seg(t, T.reportX, T.reportX + 0.24), w: 30, amp: 3 });
    main.restore();
  }

  // ---------------------------------------------------------------- the sticky note
  if (sk > 0.01 && off < 1) {
    main.save(); main.translate(sx + 1050 * off, sy + (1 - sk) * 120 - 380 * off); main.rotate(0.035 + Math.sin(t * 2.2) * 0.012 + ring(t, T.checkOn, 0.04, 4, 7) + 1.1 * off); main.scale(sk, sk);
    hatch(main, P.rect(12, 14, SW, SH), { angle: 0.7, gap: 10, w: 5, color: C.pencil, seed: 270 });
    const body = [[-SW / 2, -SH / 2], [SW / 2, -SH / 2], [SW / 2, SH / 2 - 46], [SW / 2 - 50, SH / 2], [-SW / 2, SH / 2]];
    shape(main, body, { w: 10, fill: C.paper, seed: 271, amp: 2, step: 9 });
    ink(main, [[SW / 2, SH / 2 - 46], [SW / 2 - 46, SH / 2 - 42], [SW / 2 - 50, SH / 2]], { w: 6, seed: 272, step: 6 }); // folded corner
    shape(main, P.rect(-236, -58, 50, 50), { w: 7, seed: 273, step: 7 });
    text(main, 'WRITE', 36, -34, { size: 100, seed: 274, p: seg(t, T.write2, T.one - 0.02) });
    let size = 86;
    const wd = textWidth(main, 'ONE SENTENCE', size);
    if (wd > SW - 60) size *= (SW - 60) / wd;
    const p2 = t < T.sentence ? (4 / 12) * seg(t, T.one, T.one + 0.14) : 4 / 12 + (8 / 12) * seg(t, T.sentence, T.checkOn - 0.1);
    text(main, 'ONE SENTENCE', 6, 62, { size, color: C.red, seed: 275, p: p2 });
    // done!
    const ck = seg(t, T.checkOn, T.checkOn + 0.13);
    if (ck > 0) {
      check(main, -222, -74, 104, { p: ck, w: 22 });
      const bu = seg(t, T.checkOn + 0.05, T.checkOn + 0.4);
      if (bu > 0 && bu < 1) burst(main, -222, -74, 78 + 50 * bu, 110 + 90 * bu, 8, { color: C.red, w: 7 * (1 - bu) + 2, seed: 276 });
    }
    main.restore();
  }

  // "two minutes": the whole job fits on one stopwatch, held up for the dread cloud to see
  const swk = pop(t, T.twoB - 0.02, 0.22, 2.6);
  if (swk > 0.01) stopwatch(main, swx, swy, SWR, swk, t, T.twoB + 0.1, 0.15, 5);

  const J = drawFigure(main, { x: FX + tremble, y: GY - 4, s: S, face: lookLeft ? -1 : 1, pose, expr, air: hop, seed: 950 });
  g.hero('B', J);
  if (carrying && load > 0.35) sweat(front, J.head[0] + 30, J.head[1] + 10, t, 3, 2, 1.1);
  // dust kicked up as the knees buckle on "REPORT"
  const bu = seg(t, T.report + 0.05, T.report + 0.5);
  if (bu > 0 && bu < 1) for (const s of [-1, 1]) puff(front, FX + s * (110 + 80 * E.out3(bu)), GY - 12 - 20 * E.out3(bu), 22 * (1 - bu * bu) + 3, { seed: 262 + s, w: 5 });
  // heave! lines
  const hu = seg(t, tHeave, tHeave + 0.3);
  if (hu > 0 && hu < 1) burst(front, FX, GY - 380, 150 + 80 * hu, 200 + 170 * hu, 9, { seed: 264, a0: Math.PI + 0.3, spread: Math.PI - 0.6, w: 8 * (1 - hu) + 2 });

  // ---------------------------------------------------------------- too small to dread
  // the dread cloud: big and grumpy, then it deflates and pops
  const d0 = T.clearCards + 0.12;
  if (t > d0 && t < T.dread + 0.5) {
    const sq = E.io2(seg(t, T.too - 0.1, T.to));
    const size = pop(t, d0, 0.25, 2) * lerp(1, 0.28, sq);
    const popped = seg(t, T.dread + 0.06, T.dread + 0.4);
    const cx = 300 + Math.sin(t * 2.4) * 8 + 30 * sq, cy = 1420 + Math.sin(t * 3.3) * 10 + 30 * sq;
    if (popped <= 0) {
      const R = 100 * size;
      const jitter = sq > 0 && sq < 1 ? sh(f, 3) * 3 : 0;
      const pts = [];
      for (let i = 0; i < 9; i++) {
        const a = (TAU * i) / 9, rr = R * (0.86 + 0.26 * hash2(i, 77));
        pts.push([cx + jitter + Math.cos(a) * rr * 1.18, cy + Math.sin(a) * rr * 0.86]);
      }
      const cl = P.spline(pts, 6, true);
      blob(front, cl, C.paper, { seed: 290 });
      hatch(front, cl, { angle: -0.6, gap: Math.max(7, 14 * size), w: Math.max(3.5, 6.5 * size), color: C.ink, seed: 291 });
      hatch(front, cl, { angle: 0.75, gap: Math.max(9, 22 * size), w: Math.max(3, 5.5 * size), color: C.ink, seed: 292 });
      shape(front, cl, { w: Math.max(5, 9 * size), seed: 290 });
      for (const s of [-1, 1]) { // grumpy eyes glaring at the hero
        shape(front, P.ring(cx + jitter + s * R * 0.36 + R * 0.12, cy - R * 0.06, R * 0.22, R * 0.19, 10), { w: Math.max(3, 6 * size), fill: C.paper, seed: 293 + s, step: 5 });
        dot(front, cx + jitter + s * R * 0.36 + R * 0.2, cy - R * 0.03, Math.max(2.5, R * 0.07));
        ink(front, [[cx + jitter + s * R * 0.68 + R * 0.12, cy - R * 0.46], [cx + jitter + s * R * 0.08 + R * 0.12, cy - R * 0.22]], { w: Math.max(4, 11 * size), seed: 296 + s, step: 6 });
      }
    } else if (popped < 1) {
      burst(front, cx, cy, 20 + 70 * E.out3(popped), 46 + 120 * E.out3(popped), 9, { w: 7 * (1 - popped) + 2, seed: 299 });
      puff(front, cx, cy, 20 * (1 - popped), { seed: 298, w: 4.5 });
    }
  }
}
