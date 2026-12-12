// Small reusable doodles shared between stations.

import { C, P, ink, shape, hatch, text, dot } from './lib/ink.js';
import { clamp, hash2, TAU } from './lib/util.js';

export function mixHex(a, b, k) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * clamp(k)));
  return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
}

/** a to-do sheet: checkbox rows + scribbled lines (+ optional heading) */
export function sheet(ctx, x, y, w, h, rot, seed, k = 1, o = {}) {
  if (k <= 0.01) return;
  const col = o.color || C.ink;
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(k, k);
  shape(ctx, P.rect(0, 0, w, h), { w: o.lw || 5.5, color: col, fill: C.paper, seed, step: 9, amp: 1.2 });
  const rows = o.rows ?? 3;
  const top = -h / 2 + h * (o.label ? 0.36 : 0.18), gap = (h * (o.label ? 0.56 : 0.7)) / rows;
  if (o.label) text(ctx, o.label, 0, -h / 2 + h * 0.27, { size: h * 0.2, font: 'Patrick Hand', color: col, seed: seed + 1, bold: 1.2 });
  for (let i = 0; i < rows; i++) {
    const yy = top + i * gap + gap * 0.4, b = w * 0.13;
    shape(ctx, P.rect(-w / 2 + w * 0.2, yy, b, b), { w: 3.4, color: col, seed: seed * 5 + i, step: 6, amp: 0.6 });
    ink(ctx, [[-w / 2 + w * 0.36, yy], [w / 2 - w * 0.12 - hash2(seed, i) * w * 0.22, yy]], { w: 4.2, color: col, seed: seed * 7 + i, amp: 1.5, boil: 0.8, step: 8 });
    if (o.checked && i < o.checked) ink(ctx, [[-w / 2 + w * 0.14, yy - 2], [-w / 2 + w * 0.2, yy + b * 0.5], [-w / 2 + w * 0.31, yy - b]], { w: 5, color: C.red, seed: seed * 9 + i, step: 5 });
  }
  ctx.restore();
}

/** stopwatch whose hand steps forward on every tick; the swept wedge is red */
export function stopwatch(ctx, x, y, r, k, t, t0, dt = 0.14, steps = 4) {
  if (k <= 0.01) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
  const n = clamp(Math.floor((t - t0) / dt) + 1, 0, steps);
  const since = t - (t0 + (n - 1) * dt);
  ctx.rotate(n > 0 && since < 0.1 ? Math.sin(since * 60) * 0.07 * (1 - since / 0.1) : 0);
  // crown + side button
  shape(ctx, P.rect(0, -r - 13, 22, 18), { w: 6, fill: C.paper, seed: 201, step: 6, amp: 0.6 });
  ink(ctx, [[-17, -r - 24], [17, -r - 24]], { w: 8, seed: 202, step: 6 });
  ink(ctx, [[r * 0.72, -r * 0.72], [r * 0.9, -r * 0.9]], { w: 9, seed: 203, step: 6 });
  shape(ctx, P.ring(0, 0, r, r * 1.02), { w: 8.5, fill: C.paper, seed: 204, step: 7 });
  // red wedge = "two minutes"
  const a1 = -Math.PI / 2 + (TAU / 6) * (n / steps);
  if (n > 0) {
    const wedge = [[0, 0], ...P.arc(0, 0, r * 0.78, -Math.PI / 2, a1)];
    hatch(ctx, wedge, { angle: 0.5, gap: 6, w: 4.5, color: C.red, seed: 205, amp: 0.4, boil: 0.3 });
  }
  for (let i = 0; i < 12; i += 3) {
    const a = (TAU * i) / 12;
    ink(ctx, [[Math.cos(a) * r * 0.76, Math.sin(a) * r * 0.76], [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9]], { w: 4.5, seed: 206 + i, step: 5, amp: 0.4 });
  }
  ink(ctx, [[0, 0], [Math.cos(a1) * r * 0.66, Math.sin(a1) * r * 0.66]], { w: 6.5, seed: 220, step: 6, amp: 0.4, boil: 0.3 });
  dot(ctx, 0, 0, 6);
  ctx.restore();
}
