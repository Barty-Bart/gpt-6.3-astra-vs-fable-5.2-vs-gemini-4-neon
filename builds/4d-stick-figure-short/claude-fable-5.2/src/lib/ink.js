// Hand-drawn marker toolkit for Canvas2D.
//
// Every stroke is resampled and pushed around by two layers of smooth noise:
//   * a fixed "wobble" (the hand was never perfectly steady), and
//   * a small "boil" that is re-seeded a few times per second, so held
//     drawings keep breathing like real pencil-test animation.
// Width also drifts along the stroke like marker pressure.

import { clamp, hash2, sh, vnoise, TAU } from './util.js';

export const C = {
  ink: '#1b1a1f',
  paper: '#f8f3e7',
  red: '#e6332a',
  redDark: '#b9241d',
  pencil: '#bdb6a8',
  pencilDark: '#8f897d',
};

let BOIL = 0;
/** boil index – bump it ~10x per second */
export const setBoil = (b) => { BOIL = b | 0; };
export const getBoil = () => BOIL;

// ---------------------------------------------------------------- paths
export const P = {
  line: (x1, y1, x2, y2) => [[x1, y1], [x2, y2]],
  arc(cx, cy, r, a0, a1, ry = r) {
    const n = Math.max(6, Math.ceil((Math.abs(a1 - a0) * Math.max(r, ry)) / 9));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]);
    }
    return out;
  },
  /** hand-drawn loop: starts anywhere, overshoots its own start a little */
  circle(cx, cy, r, seed = 0, ry = r) {
    const a0 = -2.2 + sh(seed, 5) * 0.8;
    const sweep = TAU + 0.22;
    const n = Math.max(14, Math.ceil((sweep * Math.max(r, ry)) / 9));
    const out = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n, a = a0 + sweep * k;
      const rr = 1 + 0.035 * Math.sin(a * 2 + seed) + 0.03 * (k - 0.5);
      out.push([cx + Math.cos(a) * r * rr, cy + Math.sin(a) * ry * rr]);
    }
    return out;
  },
  /** closed ring (use with closed:true) */
  ring(cx, cy, r, ry = r, n = 0) {
    n = n || Math.max(12, Math.ceil((TAU * Math.max(r, ry)) / 10));
    const out = [];
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n;
      out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * ry]);
    }
    return out;
  },
  rect(cx, cy, w, h, rot = 0) {
    const c = Math.cos(rot), s = Math.sin(rot);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [
      cx + x * c - y * s,
      cy + x * s + y * c,
    ]);
  },
  /** Catmull-Rom through points */
  spline(pts, n = 10, closed = false) {
    const out = [];
    const N = pts.length;
    const get = (i) => (closed ? pts[((i % N) + N) % N] : pts[clamp(i, 0, N - 1)]);
    const segs = closed ? N : N - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
      for (let j = 0; j < n; j++) {
        const t = j / n, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    if (!closed) out.push(pts[N - 1]);
    return out;
  },
  quad(p0, p1, p2, n = 14) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      out.push([u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]]);
    }
    return out;
  },
  /** scale → rotate → translate */
  xf(pts, { x = 0, y = 0, rot = 0, sx = 1, sy = sx } = {}) {
    const c = Math.cos(rot), s = Math.sin(rot);
    return pts.map(([px, py]) => {
      const X = px * sx, Y = py * sy;
      return [x + X * c - Y * s, y + X * s + Y * c];
    });
  },
  mix(a, b, k) {
    return a.map((p, i) => [p[0] + (b[i][0] - p[0]) * k, p[1] + (b[i][1] - p[1]) * k]);
  },
  zig(x1, y1, x2, y2, n, amp) {
    const out = [];
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
    const nx = -dy / L, ny = dx / L;
    for (let i = 0; i <= n; i++) {
      const k = i / n, a = i === 0 || i === n ? 0 : i % 2 ? amp : -amp;
      out.push([x1 + dx * k + nx * a, y1 + dy * k + ny * a]);
    }
    return out;
  },
};

// ---------------------------------------------------------------- wobble
/** resample + displace a polyline. returns {X,Y,S,L} */
export function wob(pts, o = {}) {
  const { seed = 1, amp = 1.7, boil = 0.95, freq = 0.021, step = 7, closed = false, pin = false } = o;
  const src = closed ? [...pts, pts[0]] : pts;
  const X = [], Y = [], S = [];
  let s = 0;
  for (let i = 0; i < src.length - 1; i++) {
    const x0 = src[i][0], y0 = src[i][1], x1 = src[i + 1][0], y1 = src[i + 1][1];
    const len = Math.hypot(x1 - x0, y1 - y0);
    if (len < 1e-6) continue;
    const n = Math.max(1, Math.ceil(len / step));
    for (let j = 0; j < n; j++) {
      const k = j / n;
      X.push(x0 + (x1 - x0) * k); Y.push(y0 + (y1 - y0) * k); S.push(s + len * k);
    }
    s += len;
  }
  const last = src[src.length - 1];
  X.push(last[0]); Y.push(last[1]); S.push(s);
  const L = s || 1;
  const sA = seed * 13 + 1, sB = seed * 13 + 2, sC = seed * 13 + 3 + BOIL * 1013, sD = seed * 13 + 4 + BOIL * 1013;
  const dis = (q) => [
    amp * vnoise(q * freq, sA) + boil * vnoise(q * freq * 2.3, sC),
    amp * vnoise(q * freq, sB) + boil * vnoise(q * freq * 2.3, sD),
  ];
  for (let i = 0; i < X.length; i++) {
    const q = S[i];
    let [dx, dy] = dis(q);
    if (closed) {
      const k = q / L, [ex, ey] = dis(q - L);
      dx = dx * (1 - k) + ex * k; dy = dy * (1 - k) + ey * k;
    }
    if (pin) {
      const k = Math.min(1, Math.min(q, L - q) / 14);
      dx *= k; dy *= k;
    }
    X[i] += dx; Y[i] += dy;
  }
  return { X, Y, S, L, seed };
}

function tracePath(ctx, q, close) {
  ctx.beginPath();
  ctx.moveTo(q.X[0], q.Y[0]);
  for (let i = 1; i < q.X.length; i++) ctx.lineTo(q.X[i], q.Y[i]);
  if (close) ctx.closePath();
}

/** stroke a pre-wobbled path. o.p / o.p0 = draw-on progress window (0..1) */
export function inkQ(ctx, q, o = {}) {
  const { w = 10, color = C.ink, p = 1, p0 = 0, alpha = 1, vary = 0.13, taper = 0.78, uniform = false, cap = 'round' } = o;
  if (p <= p0 || w <= 0) return null;
  const { X, Y, S, L } = q;
  const sa = clamp(p0) * L, sb = clamp(p) * L;
  ctx.save();
  ctx.strokeStyle = color; ctx.lineCap = cap; ctx.lineJoin = 'round';
  if (alpha < 1) ctx.globalAlpha *= alpha;
  let tip = null;
  if (uniform || alpha < 1) {
    ctx.lineWidth = w; ctx.beginPath();
    let started = false;
    for (let i = 0; i < X.length - 1; i++) {
      const s0 = S[i], s1 = S[i + 1];
      if (s1 <= sa || s0 >= sb) continue;
      const k0 = s0 < sa ? (sa - s0) / (s1 - s0) : 0, k1 = s1 > sb ? (sb - s0) / (s1 - s0) : 1;
      const ax = X[i] + (X[i + 1] - X[i]) * k0, ay = Y[i] + (Y[i + 1] - Y[i]) * k0;
      const bx = X[i] + (X[i + 1] - X[i]) * k1, by = Y[i] + (Y[i + 1] - Y[i]) * k1;
      if (!started) { ctx.moveTo(ax, ay); started = true; }
      ctx.lineTo(bx, by); tip = [bx, by];
    }
    ctx.stroke();
  } else {
    const sw = (q.seed || 1) * 13 + 7;
    const tl = Math.max(8, w * 2.2);
    for (let i = 0; i < X.length - 1; i++) {
      const s0 = S[i], s1 = S[i + 1];
      if (s1 <= sa || s0 >= sb) continue;
      const k0 = s0 < sa ? (sa - s0) / (s1 - s0) : 0, k1 = s1 > sb ? (sb - s0) / (s1 - s0) : 1;
      const ax = X[i] + (X[i + 1] - X[i]) * k0, ay = Y[i] + (Y[i + 1] - Y[i]) * k0;
      const bx = X[i] + (X[i + 1] - X[i]) * k1, by = Y[i] + (Y[i + 1] - Y[i]) * k1;
      const sm = (s0 + s1) / 2;
      const e = Math.min(1, Math.min(sm, L - sm) / tl);
      ctx.lineWidth = w * (1 + vary * vnoise(sm * 0.013, sw)) * (taper + (1 - taper) * e);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
      tip = [bx, by];
    }
  }
  ctx.restore();
  return tip;
}

/** wobbly marker stroke along a polyline */
export function ink(ctx, pts, o = {}) {
  if ((o.p ?? 1) <= (o.p0 ?? 0)) return null;
  return inkQ(ctx, wob(pts, o), o);
}

/** closed wobbly shape: optional fill + outline sharing the same wobble */
export function shape(ctx, pts, o = {}) {
  const q = wob(pts, { ...o, closed: true });
  if (o.fill) {
    ctx.save(); ctx.fillStyle = o.fill;
    if (o.fillAlpha != null) ctx.globalAlpha *= o.fillAlpha;
    tracePath(ctx, q, true); ctx.fill(); ctx.restore();
  }
  if (o.w !== 0) inkQ(ctx, q, { taper: 1, ...o });
  return q;
}

/** fill only (wobbly edge, no outline) */
export function blob(ctx, pts, color, o = {}) {
  const q = wob(pts, { ...o, closed: true });
  ctx.save(); ctx.fillStyle = color;
  if (o.alpha != null) ctx.globalAlpha *= o.alpha;
  tracePath(ctx, q, true); ctx.fill(); ctx.restore();
}

/** marker hatching clipped to a polygon. p = how much has been scribbled in */
export function hatch(ctx, pts, o = {}) {
  const { angle = -0.95, gap = 15, w = 4, color = C.ink, seed = 3, p = 1, alpha = 1 } = o;
  if (p <= 0) return;
  const q = wob(pts, { seed, closed: true, amp: o.amp ?? 1.7, boil: o.boil ?? 0.95 });
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (let i = 0; i < q.X.length; i++) {
    minX = Math.min(minX, q.X[i]); maxX = Math.max(maxX, q.X[i]);
    minY = Math.min(minY, q.Y[i]); maxY = Math.max(maxY, q.Y[i]);
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const R = Math.hypot(maxX - minX, maxY - minY) / 2 + 4;
  const dx = Math.cos(angle), dy = Math.sin(angle), nx = -dy, ny = dx;
  const N = Math.ceil((2 * R) / gap);
  ctx.save();
  tracePath(ctx, q, true); ctx.clip();
  const total = p * N;
  for (let i = 0; i < Math.ceil(total); i++) {
    const off = -R + (i + 0.5 + sh(seed * 31 + i, 1) * 0.3) * gap;
    const ax = cx + nx * off - dx * R, ay = cy + ny * off - dy * R;
    const bx = cx + nx * off + dx * R, by = cy + ny * off + dy * R;
    const part = clamp(total - i);
    const flip = i % 2;
    ink(ctx, flip ? [[bx, by], [ax, ay]] : [[ax, ay], [bx, by]], {
      w, color, seed: seed * 17 + i, p: part, alpha, amp: 1.4, boil: 0.8, step: 14, uniform: alpha < 1,
    });
  }
  ctx.restore();
}

// ---------------------------------------------------------------- lettering
const mcache = new Map();
function measure(ctx, font, str) {
  const key = font + '|' + str;
  let v = mcache.get(key);
  if (v === undefined) { ctx.font = font; v = ctx.measureText(str).width; mcache.set(key, v); }
  return v;
}
/** words lettered since the last reset — lets the checker count words on screen per frame */
export const STATS = { words: 0 };

export function textWidth(ctx, str, size, font = 'Permanent Marker') {
  return measure(ctx, `${size}px "${font}"`, str);
}

/**
 * Hand-lettered text: each glyph gets its own tiny tilt / bounce that boils.
 * o.p reveals letters left-to-right (writing-on). Returns the text width.
 */
export function text(ctx, str, x, y, o = {}) {
  const { size = 100, font = 'Permanent Marker', color = C.ink, align = 'center', seed = 1, jit = 1, p = 1,
    halo = 0, haloColor = C.paper, shiver = 0 } = o;
  const f = `${size}px "${font}"`;
  const total = measure(ctx, f, str);
  const x0 = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  const n = Math.ceil(clamp(p) * str.length - 1e-6);
  if (n <= 0) return total;
  if (ctx.globalAlpha > 0.05) STATS.words += str.slice(0, n).trim().split(/\s+/).length; // for tools/safezone.mjs
  ctx.save();
  ctx.font = f; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const glyphs = [];
  for (let i = 0; i < n; i++) {
    const ch = str[i];
    if (ch === ' ') continue;
    const cw = measure(ctx, f, ch);
    const cx = x0 + measure(ctx, f, str.slice(0, i)) + cw / 2;
    const b = BOIL * 7 + i;
    let rot = (sh(seed * 101 + i, 1) * 0.045 + sh(seed * 101 + b, 2) * 0.014) * jit;
    let ox = sh(seed * 101 + b, 3) * 0.006 * size * jit;
    let oy = (sh(seed * 101 + i, 4) * 0.022 + sh(seed * 101 + b, 5) * 0.007) * size * jit;
    if (shiver) {
      const fr = o.frame | 0;
      ox += sh(seed * 7 + i, fr * 3 + 1) * shiver; oy += sh(seed * 7 + i, fr * 3 + 2) * shiver * 0.6;
      rot += sh(seed * 7 + i, fr * 3 + 3) * 0.02 * shiver * 0.3;
    }
    // the newest letter "lands" with a small pop while writing-on
    let sc = 1;
    if (p < 1 && i === n - 1) { const fr = clamp(p * str.length - i); sc = 0.55 + 0.45 * Math.min(1, fr * 1.6); }
    glyphs.push({ ch, cx: cx + ox, cy: y + oy, rot, sc });
  }
  const pass = (fn) => {
    for (const g of glyphs) {
      ctx.save(); ctx.translate(g.cx, g.cy); ctx.rotate(g.rot);
      if (g.sc !== 1) ctx.scale(g.sc, g.sc);
      fn(g); ctx.restore();
    }
  };
  if (halo > 0) {
    ctx.strokeStyle = haloColor; ctx.lineWidth = halo; ctx.lineJoin = 'round';
    pass((g) => ctx.strokeText(g.ch, 0, 0));
  }
  ctx.fillStyle = color;
  if (o.bold) { ctx.strokeStyle = color; ctx.lineWidth = o.bold; ctx.lineJoin = 'round'; }
  pass((g) => { if (o.bold) ctx.strokeText(g.ch, 0, 0); ctx.fillText(g.ch, 0, 0); });
  ctx.restore();
  return total;
}

// ---------------------------------------------------------------- doodle bits
export function dot(ctx, x, y, r, color = C.ink) {
  ctx.save(); ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
}

/** radiating burst lines (pops, impacts, light-bulb rays) */
export function burst(ctx, cx, cy, r0, r1, n, o = {}) {
  const { seed = 1, a0 = 0, spread = TAU, k = 1 } = o;
  for (let i = 0; i < n; i++) {
    const a = a0 + (spread * (i + (spread >= TAU - 0.01 ? 0 : 0.5))) / (spread >= TAU - 0.01 ? n : n) + sh(seed + i, 9) * 0.08;
    const j = 1 + sh(seed + i, 8) * 0.18;
    const ra = r0, rb = r0 + (r1 - r0) * j;
    ink(ctx, [[cx + Math.cos(a) * ra, cy + Math.sin(a) * ra], [cx + Math.cos(a) * rb, cy + Math.sin(a) * rb]], {
      w: 7, seed: seed * 3 + i, step: 10, ...o, p: k,
    });
  }
}

/** check mark, draw-on with p */
export function check(ctx, cx, cy, s, o = {}) {
  ink(ctx, [[cx - 0.5 * s, cy + 0.02 * s], [cx - 0.14 * s, cy + 0.42 * s], [cx + 0.62 * s, cy - 0.5 * s]], {
    w: s * 0.2, color: C.red, seed: 5, taper: 0.6, ...o,
  });
}

/** two-stroke X; p in 0..1 covers both strokes */
export function cross(ctx, cx, cy, sx, sy, o = {}) {
  const p = o.p ?? 1;
  ink(ctx, [[cx - sx, cy - sy], [cx + sx, cy + sy]], { w: 20, color: C.red, seed: 11, taper: 0.55, ...o, p: clamp(p * 2) });
  ink(ctx, [[cx + sx, cy - sy], [cx - sx, cy + sy]], { w: 20, color: C.red, seed: 12, taper: 0.55, ...o, p: clamp(p * 2 - 1) });
}

/** little puff cloud outline */
export function puff(ctx, cx, cy, r, o = {}) {
  const pts = [];
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n + (o.seed || 0);
    const rr = r * (0.82 + 0.3 * hash2(i, (o.seed || 0) * 7 + 3));
    pts.push([cx + Math.cos(a) * rr * 1.25, cy + Math.sin(a) * rr * 0.85]);
  }
  shape(ctx, P.spline(pts, 5, true), { w: 5, fill: C.paper, step: 6, ...o });
}
