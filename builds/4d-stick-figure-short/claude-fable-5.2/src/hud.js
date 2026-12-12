// Kinetic captions (screen space, never motion-blurred). Every word pops on
// the exact frame it is spoken. Two rules are enforced here and measured on
// every frame by tools/safezone.mjs: ink stays inside the Shorts safe zone
// (even mid-slam), and captions + words in the drawing never exceed 6.

import { T } from './timeline.js';
import { C, ink, text, textWidth, shape, STATS } from './lib/ink.js';
import { E, clamp, seg, sh, ring } from './lib/util.js';

const MAXW = 756;      // widest a caption line may get → stays inside the middle 75 % (x: 135 … 945)
const CX = 540;
const SAFE_L = 143, SAFE_R = 937, SAFE_T = 250; // zone edges minus room for jitter + block tilt
let CAPS = null;

function build() {
  const R = C.red;
  // w(text, time, colour?)   line(size, words, extra?)
  const w = (s, t, color) => ({ s, t, color });
  CAPS = [
    { y: 272, out: T.hookOut, rot: -1.5, lines: [
      { size: 94, words: [w('STARTING', T.starting), w('IS', T.is)] },
      { size: 162, words: [w('10X', T.ten, R), w('HARDER', T.harder, R)], slam: true },
      { size: 66, words: [w('THAN', T.than), w('CONTINUING', T.continuing)] },
    ] },
    { y: 300, out: T.loomOut, rot: 1.2, lines: [
      { size: 88, words: [w('BRAIN', T.brain), w('SEES', T.sees), w('THE', T.the1)] },
      { size: 118, words: [w('WHOLE', T.whole, R), w('MOUNTAIN', T.mountain)], slam: true },
    ] },
    { y: 310, out: T.freezeOut, rot: -1, lines: [
      { size: 74, words: [w('...AND', T.and)] },
      { size: 176, words: [w('FREEZES', T.freezes)], shiver: 3.2, icicles: true },
    ] },
    { y: 305, out: T.climbOut, rot: 1.4, lines: [
      { size: 132, words: [w("DON'T", T.dont)] },
      { size: 132, words: [w('CLIMB', T.climb), w('IT.', T.it1)] },
    ] },
    { y: 320, out: T.shrinkOut, rot: -2, lines: [
      { size: 176, words: [w('SHRINK', T.shrink, R), w('IT!', T.it2, R)], squash: T.shrink },
    ] },
    { y: 295, out: T.sliceOut, rot: 1, lines: [
      { size: 124, words: [w('SLICE', T.slice), w('OFF', T.off)] },
      { size: 124, words: [w('A', T.a), w('PIECE', T.piece)] },
      { size: 74, words: [w('SO', T.soTiny, R), w('TINY', T.tiny, R)] },
    ] },
    { y: 305, out: T.whipB0 + 0.06, rot: -1.2, lines: [
      { size: 150, words: [w('JUST', T.just1)], slam: true },
      { size: 164, words: [w('2', T.two, R), w('MINUTES', T.minutes, R)], slam: true, ul: T.minutes + 0.14 },
    ] },
    { y: 290, out: T.just2 - 0.14, rot: -3, lines: [
      { size: 250, words: [w('NOT', T.not)], slam: true },
    ] },
    { y: 290, out: T.clearCards + 0.1, rot: 2.5, lines: [
      { size: 250, words: [w('JUST', T.just2, R)], slam: true },
    ] },
    { y: 295, out: T.whipC0 + 0.04, rot: 1.2, lines: [
      { size: 88, words: [w('2', T.twoB), w('MINUTES?', T.minutesB)] },
      { size: 136, words: [w('TOO', T.too, R), w('SMALL', T.small, R)] },
      { size: 136, words: [w('TO', T.to), w('DREAD', T.dread)] },
    ] },
    { y: 310, out: T.momentum - 0.08, rot: -1.5, lines: [
      { size: 96, words: [w('ONCE', T.once), w("YOU'RE", T.youre)] },
      { size: 160, words: [w('MOVING...', T.moving)], slam: true },
    ] },
    { y: 300, out: T.restOut, rot: 1.2, lines: [
      { size: 170, words: [w('MOMENTUM', T.momentum, R)], slam: true, ul: T.momentum + 0.22 },
      { size: 100, words: [w('DOES', T.does), w('THE', T.the3), w('REST', T.rest)] },
    ] },
    { y: 300, out: T.titleOut, rot: -1.6, lines: [
      { size: 80, words: [w('THE', T.the4)] },
      { size: 168, words: [w('2-MINUTE', T.twoMinute, R)], slam: true },
      { size: 200, words: [w('RULE', T.rule)], slam: true, ul: T.rule + 0.2 },
    ] },
    { y: 330, out: 1e9, rot: -1.4, lines: [
      { size: 128, words: [w('START', T.start1), w('TINY.', T.tiny2)] },
      { size: 168, words: [w('START', T.start2, R), w('NOW.', T.now, R)], slam: true, ul: T.now + 0.16 },
    ] },
  ];
}

const FONT = 'Permanent Marker';

// The marker font leans to the right, so a word's ink is not centred on its
// advance box. Measure where the ink really is (once per word) so the
// safe-zone clamp below works on what the viewer sees.
const INK = new Map();
function inkExtent(s, size, seed) {
  const key = `${s}|${Math.round(size)}`;
  if (INK.has(key)) return INK.get(key);
  const cw = Math.ceil(size * (s.length * 0.9 + 2)), ch = Math.ceil(size * 2.2);
  const c = new OffscreenCanvas(cw, ch), x = c.getContext('2d', { willReadFrequently: true });
  const counted = STATS.words;
  text(x, s, cw / 2, ch / 2 + size * 0.3, { size, font: FONT, color: '#000', seed, jit: 0 }); // jit 0: no boil → same answer whichever frame asks first
  STATS.words = counted; // a measurement, not something the viewer reads
  const d = x.getImageData(0, 0, cw, ch).data;
  let l = cw, r = 0;
  for (let py = 0; py < ch; py++) for (let px = 0; px < cw; px++) if (d[(py * cw + px) * 4 + 3] > 40) { if (px < l) l = px; if (px > r) r = px; }
  const e = { l: cw / 2 - l, r: r - cw / 2 };
  INK.set(key, e);
  return e;
}

export function drawHUD(ctx, t, f) {
  if (!CAPS) build();
  CAPS.forEach((cap, ci) => {
    const tIn = cap.lines[0].words[0].t;
    if (t < tIn - 0.02 || t > cap.out + 0.02) return;
    // exit: quick squash-and-drop, never a lazy fade
    const ex = E.in3(seg(t, cap.out - 0.13, cap.out));
    if (ex >= 1) return;
    ctx.save();
    ctx.globalAlpha = 1 - ex * ex;
    ctx.translate(CX, cap.y); ctx.rotate((cap.rot * Math.PI) / 180);
    ctx.scale(1 - ex * 0.05, 1 - ex * 0.5); ctx.translate(-CX, -cap.y - ex * 40);

    let y = cap.y;
    cap.lines.forEach((ln, li) => {
      // fit the line into the safe width
      let size = ln.size;
      const full = ln.words.map((q) => q.s).join(' ');
      const wFull = textWidth(ctx, full, size, FONT);
      if (wFull > MAXW) size *= MAXW / wFull;
      const space = textWidth(ctx, ' ', size, FONT);
      const widths = ln.words.map((q) => textWidth(ctx, q.s, size, FONT));
      const total = widths.reduce((a, b) => a + b, 0) + space * (ln.words.length - 1);
      y += size * 0.86;
      let x = CX - total / 2;
      const lineStart = x;
      ln.words.forEach((q, wi) => {
        const ww = widths[wi];
        const d = t - q.t;
        if (d >= 0) {
          // pop-in: overshoot scale, tiny drop, slight tilt that settles
          // normal words pop with an overshoot; "slam" words drop in oversized and thud
          const scale = ln.slam
            ? 1 + 0.9 * Math.pow(1 - clamp(d / 0.13), 2.2) + ring(t, q.t + 0.13, -0.05, 6, 10)
            : 0.35 + 0.65 * E.outBack(clamp(d / 0.17), 2.2);
          const tilt = sh(ci * 31 + li * 7 + wi, 2) * 0.03 + (1 - clamp(d / 0.2)) * sh(ci * 31 + wi, 4) * (ln.slam ? 0.04 : 0.12);
          let sx = scale, sy = scale;
          if (ln.squash != null) { // "SHRINK IT!" squishes like it is being sat on
            const s = ring(t, ln.squash + 0.14, 0.3, 2.6, 5) + 0.42 * Math.exp(-Math.max(0, t - T.it2) * 7) * (t > T.it2 ? 1 : 0);
            sy *= 1 - s * 0.7; sx *= 1 + s * 0.3;
          }
          // Safe-zone clamp: a word may overshoot only as far as the zone edge.
          // Wide words therefore slam as a tall stretch instead of a wide one,
          // and anything that would poke above the zone is pushed down.
          const cxw = x + ww / 2;
          const e = inkExtent(q.s, size, ci * 97 + li * 13 + wi + 1);
          const pad = 5 + size * 0.035; // room for the per-glyph boil jitter, which the measurement leaves out
          const sxMax = Math.max(1, Math.min((cxw - SAFE_L) / (e.l + pad), (SAFE_R - cxw) / (e.r + pad)));
          if (sx > sxMax) { sx = sxMax; sy = Math.min(sy, sx * 1.5); }
          const top = y - size * 0.3 - size * 0.5 * sy;
          const push = Math.max(0, SAFE_T - top);
          ctx.save();
          ctx.translate(cxw, y - size * 0.3 + push);
          ctx.rotate(tilt); ctx.scale(sx, sy);
          text(ctx, q.s, 0, size * 0.3, {
            size, font: FONT, color: q.color || C.ink, seed: ci * 97 + li * 13 + wi + 1,
            halo: size * 0.2, shiver: ln.shiver || 0, frame: f, jit: 1,
          });
          ctx.restore();
        }
        x += ww + space;
      });
      // marker underline that draws itself
      if (ln.ul != null && t > ln.ul) {
        const p = E.out3(seg(t, ln.ul, ln.ul + 0.22));
        const uy = y + size * 0.13;
        ink(ctx, [[lineStart + 4, uy + 5], [lineStart + total * 0.5, uy - 3], [lineStart + total - 4, uy + 3]], { w: Math.max(10, size * 0.075), color: C.red, seed: ci * 5 + 3, p, taper: 0.5, amp: 2.5 });
        ink(ctx, [[lineStart + total - 8, uy + 14], [lineStart + total * 0.42, uy + 17]], { w: Math.max(7, size * 0.05), color: C.red, seed: ci * 5 + 4, p: clamp(p * 2 - 1), taper: 0.5, amp: 2 });
      }
      // icicles hanging off the frozen word
      if (ln.icicles && t > ln.words[0].t + 0.1) {
        const k = E.out3(seg(t, ln.words[0].t + 0.1, ln.words[0].t + 0.4));
        const n = 7;
        for (let i = 0; i < n; i++) {
          const ix = lineStart + total * (0.06 + (0.88 * i) / (n - 1)) + sh(i, 77) * 14;
          const len = (26 + 30 * Math.abs(sh(i, 78))) * k, hw = 11;
          const iy = y + size * 0.04;
          shape(ctx, [[ix - hw, iy], [ix + hw, iy], [ix + sh(i, 79) * 3, iy + len]], { w: 5, fill: C.paper, seed: 300 + i, step: 6, amp: 0.8 });
        }
      }
      y += size * 0.12;
    });
    ctx.restore();
  });
}
