// Hand-drawn whiteboard ink engine & expressive stick-figure character rig
// Deterministic line-boil seeded by frame index (no Math.random()!)

export const PALETTE = {
  paper: '#FAF7F0',
  paperWarm: '#F3EDE0',
  paperGrid: '#E4DCCB',
  ink: '#1A1C22',
  inkSoft: '#4A4E5A',
  pencil: '#8A8E99',
  accent: '#E63946',
  accentDark: '#C42332',
  accentGlow: 'rgba(230, 57, 70, 0.16)',
  accentSoft: 'rgba(230, 57, 70, 0.28)',
  white: '#FFFFFF',
};

// Fast deterministic PRNG (Mulberry32)
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashInt(a, b = 0) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  return (h ^ (h >>> 16)) >>> 0;
}

// Smooth easing toolkit
export const Ease = {
  clamp: (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v)),
  lin: (t) => Math.max(0, Math.min(1, t)),
  outCubic: (t) => {
    t = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - t, 3);
  },
  inOutCubic: (t) => {
    t = Math.max(0, Math.min(1, t));
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  },
  outBack: (t, s = 1.75) => {
    t = Math.max(0, Math.min(1, t));
    const u = t - 1;
    return 1 + (s + 1) * u * u * u + s * u * u;
  },
  outElastic: (t) => {
    t = Math.max(0, Math.min(1, t));
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;
  },
  inQuad: (t) => {
    t = Math.max(0, Math.min(1, t));
    return t * t;
  },
  outQuad: (t) => {
    t = Math.max(0, Math.min(1, t));
    return 1 - (1 - t) * (1 - t);
  },
  seg: (time, start, end) => {
    if (end <= start) return time >= start ? 1 : 0;
    return Math.max(0, Math.min(1, (time - start) / (end - start)));
  },
};

// Generate crisp warm sketchbook paper texture canvas (cold-press grain + subtle dot grid)
export function createPaperCanvas(w = 1080, h = 1920) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Warm paper base gradient (very subtle natural studio desk illumination)
  const rad = ctx.createRadialGradient(w * 0.48, h * 0.46, 120, w * 0.5, h * 0.5, h * 0.78);
  rad.addColorStop(0, '#FCF9F3');
  rad.addColorStop(0.65, '#FAF6EC');
  rad.addColorStop(1, '#EFE7D6');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper fiber noise
  const rng = mulberry32(9001);
  ctx.save();
  for (let i = 0; i < 6500; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 2 + rng() * 9;
    const ang = rng() * Math.PI * 2;
    ctx.strokeStyle = rng() > 0.5 ? 'rgba(140, 125, 100, 0.045)' : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 0.8 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Faint sketchbook dot-grid in the active area
  ctx.fillStyle = 'rgba(155, 145, 125, 0.17)';
  const step = 48;
  for (let y = 48; y < h; y += step) {
    for (let x = 48; x < w; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Soft notebook margin rule on far left (subtle visual anchor, outside UI)
  ctx.strokeStyle = 'rgba(230, 57, 70, 0.11)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(54, 0);
  ctx.lineTo(54, h);
  ctx.stroke();
  ctx.restore();

  return c;
}

// Hand-drawn ink pen helper class bound to a boilTick (~10 Hz line boil)
export class SketchPen {
  constructor(ctx, boilTick = 0) {
    this.ctx = ctx;
    this.boilTick = boilTick;
  }

  // Draw a hand-drawn polyline with natural wobble, double-ink option, and draw-on progress (0..1)
  polyline(points, opts = {}) {
    if (!points || points.length < 2) return;
    const {
      color = PALETTE.ink,
      width = 7,
      wobble = 2.6,
      progress = 1,
      seed = 1,
      closed = false,
      doublePass = false,
      alpha = 1,
      dash = null,
    } = opts;
    if (progress <= 0.001) return;

    const pts = closed ? [...points, points[0]] : points;

    // Subdivide segments so even long lines have organic hand tremor
    const sub = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      const d = Math.hypot(x1 - x0, y1 - y0);
      const steps = Math.max(2, Math.ceil(d / 28));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        sub.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      }
    }
    sub.push(pts[pts.length - 1]);

    // Measure cumulative length for partial draw-on progress
    const cum = [0];
    let totalLen = 0;
    for (let i = 1; i < sub.length; i++) {
      totalLen += Math.hypot(sub[i][0] - sub[i - 1][0], sub[i][1] - sub[i - 1][1]);
      cum.push(totalLen);
    }
    const maxLen = totalLen * Math.min(1, progress);

    const drawPass = (passIdx, wMul, aMul) => {
      const rng = mulberry32(hashInt(seed + passIdx * 97, this.boilTick));
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = alpha * aMul;
      ctx.strokeStyle = color;
      ctx.lineWidth = width * wMul;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (dash) ctx.setLineDash(dash);

      const jittered = [];
      for (let i = 0; i < sub.length; i++) {
        const jx = (rng() - 0.5) * 2 * wobble;
        const jy = (rng() - 0.5) * 2 * wobble;
        jittered.push([sub[i][0] + jx, sub[i][1] + jy]);
      }

      ctx.beginPath();
      ctx.moveTo(jittered[0][0], jittered[0][1]);
      for (let i = 1; i < jittered.length; i++) {
        if (cum[i] <= maxLen) {
          const prev = jittered[i - 1];
          const curr = jittered[i];
          const mx = (prev[0] + curr[0]) * 0.5;
          const my = (prev[1] + curr[1]) * 0.5;
          ctx.quadraticCurveTo(prev[0], prev[1], mx, my);
          if (i === jittered.length - 1) {
            ctx.lineTo(curr[0], curr[1]);
          }
        } else {
          const prevLen = cum[i - 1];
          const segLen = Math.max(1e-5, cum[i] - prevLen);
          const frac = Math.max(0, Math.min(1, (maxLen - prevLen) / segLen));
          const px = jittered[i - 1][0] + (jittered[i][0] - jittered[i - 1][0]) * frac;
          const py = jittered[i - 1][1] + (jittered[i][1] - jittered[i - 1][1]) * frac;
          ctx.lineTo(px, py);
          break;
        }
      }
      ctx.stroke();
      ctx.restore();
    };

    drawPass(0, 1.0, 1.0);
    if (doublePass) {
      drawPass(1, 0.62, 0.55);
    }
  }

  line(x0, y0, x1, y1, opts = {}) {
    this.polyline(
      [
        [x0, y0],
        [x1, y1],
      ],
      opts
    );
  }

  // Hand-drawn rough filled polygon + bold ink outline
  filledPoly(points, opts = {}) {
    const {
      fill = PALETTE.white,
      stroke = PALETTE.ink,
      width = 7,
      wobble = 2.6,
      seed = 11,
      progress = 1,
      fillAlpha = 1,
      doublePass = true,
      hatch = false,
      hatchColor = 'rgba(26, 28, 34, 0.14)',
    } = opts;
    if (progress <= 0.01) return;

    const ctx = this.ctx;
    const rng = mulberry32(hashInt(seed + 501, this.boilTick));
    ctx.save();
    ctx.globalAlpha = fillAlpha * Math.min(1, progress * 1.4);
    ctx.fillStyle = fill;
    ctx.beginPath();
    points.forEach((p, i) => {
      const jx = (rng() - 0.5) * wobble * 1.3;
      const jy = (rng() - 0.5) * wobble * 1.3;
      if (i === 0) ctx.moveTo(p[0] + jx, p[1] + jy);
      else ctx.lineTo(p[0] + jx, p[1] + jy);
    });
    ctx.closePath();
    ctx.fill();

    if (hatch) {
      ctx.clip();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of points) {
        if (p[0] < minX) minX = p[0];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[1] > maxY) maxY = p[1];
      }
      ctx.strokeStyle = hatchColor;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      for (let x = minX - (maxY - minY); x < maxX + 40; x += 18) {
        const j = (rng() - 0.5) * 4;
        ctx.beginPath();
        ctx.moveTo(x + j, maxY + 10);
        ctx.lineTo(x + (maxY - minY) * 0.72 + j, minY - 10);
        ctx.stroke();
      }
    }
    ctx.restore();

    if (stroke) {
      this.polyline(points, {
        color: stroke,
        width,
        wobble,
        seed,
        progress,
        closed: true,
        doublePass,
      });
    }
  }

  // Hand-drawn imperfect circle/ellipse (slightly overlapping start/end for authenticity!)
  circle(cx, cy, rx, ry = rx, opts = {}) {
    const {
      fill = null,
      stroke = PALETTE.ink,
      width = 7,
      wobble = 2.4,
      seed = 23,
      progress = 1,
      startAngle = -Math.PI * 0.5,
      doublePass = false,
      alpha = 1,
    } = opts;
    if (progress <= 0.005) return;

    const steps = 28;
    const pts = [];
    const rng = mulberry32(hashInt(seed + 71, this.boilTick));
    const maxSpan = Math.PI * 2 * (progress >= 0.99 ? 1.04 : progress);
    for (let i = 0; i <= steps; i++) {
      const a = startAngle + (i / steps) * maxSpan;
      const rMod = 1 + (rng() - 0.5) * 0.05;
      pts.push([cx + Math.cos(a) * rx * rMod, cy + Math.sin(a) * ry * rMod]);
    }

    if (fill && progress > 0.25) {
      const ctx = this.ctx;
      ctx.save();
      ctx.globalAlpha = alpha * Math.min(1, progress * 1.3);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (stroke) {
      this.polyline(pts, {
        color: stroke,
        width,
        wobble: wobble * 0.65,
        seed,
        progress: 1,
        doublePass,
        alpha,
      });
    }
  }

  // Hand-drawn rounded sketchbook box / badge
  roundBox(x, y, w, h, r = 22, opts = {}) {
    const pts = [];
    const corners = [
      [x + w - r, y + r, -Math.PI / 2, 0],
      [x + w - r, y + h - r, 0, Math.PI / 2],
      [x + r, y + h - r, Math.PI / 2, Math.PI],
      [x + r, y + r, Math.PI, Math.PI * 1.5],
    ];
    for (const [cx, cy, a0, a1] of corners) {
      for (let i = 0; i <= 4; i++) {
        const a = a0 + (a1 - a0) * (i / 4);
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
    }
    this.filledPoly(pts, opts);
  }

  // Expressive hand-drawn curved arrow
  arrow(x0, y0, cx, cy, x1, y1, opts = {}) {
    const {
      color = PALETTE.accent,
      width = 8,
      progress = 1,
      seed = 41,
      headSize = 24,
    } = opts;
    if (progress <= 0.01) return;

    const pts = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      pts.push([
        mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
        mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
      ]);
    }
    this.polyline(pts, { color, width, wobble: 2.2, progress, seed, doublePass: true });

    if (progress > 0.78) {
      const hp = Ease.outBack((progress - 0.78) / 0.22);
      const ang = Math.atan2(y1 - cy, x1 - cx);
      const hs = headSize * hp;
      const p1 = [x1 - Math.cos(ang - 0.55) * hs, y1 - Math.sin(ang - 0.55) * hs];
      const p2 = [x1 - Math.cos(ang + 0.55) * hs, y1 - Math.sin(ang + 0.55) * hs];
      this.polyline([p1, [x1, y1], p2], {
        color,
        width: width * 0.95,
        wobble: 1.5,
        seed: seed + 19,
      });
    }
  }

  // Broad felt-tip highlighter swoosh under/behind text
  highlightStroke(x0, y0, x1, y1, opts = {}) {
    const {
      color = 'rgba(230, 57, 70, 0.22)',
      width = 34,
      progress = 1,
      seed = 88,
    } = opts;
    if (progress <= 0.01) return;
    const rng = mulberry32(hashInt(seed, this.boilTick));
    const ctx = this.ctx;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    const ex = x0 + (x1 - x0) * progress;
    const ey = y0 + (y1 - y0) * progress;
    const mx = (x0 + ex) * 0.5;
    const my = (y0 + ey) * 0.5 + (rng() - 0.5) * 6;
    ctx.beginPath();
    ctx.moveTo(x0, y0 + (rng() - 0.5) * 3);
    ctx.quadraticCurveTo(mx, my, ex, ey + (rng() - 0.5) * 3);
    ctx.stroke();
    ctx.restore();
  }

  // Expressive animated checkmark
  checkmark(cx, cy, size = 48, opts = {}) {
    const { color = PALETTE.accent, width = 11, progress = 1, seed = 77 } = opts;
    if (progress <= 0.01) return;
    const pts = [
      [cx - size * 0.45, cy + size * 0.02],
      [cx - size * 0.1, cy + size * 0.42],
      [cx + size * 0.55, cy - size * 0.46],
    ];
    this.polyline(pts, { color, width, wobble: 2.0, progress, seed, doublePass: true });
  }

  // Expressive hand-drawn starburst / comic impact rays
  burst(cx, cy, rInner, rOuter, count = 8, opts = {}) {
    const { color = PALETTE.accent, width = 6, progress = 1, seed = 66, angleOffset = 0 } = opts;
    if (progress <= 0.01) return;
    for (let i = 0; i < count; i++) {
      const a = angleOffset + (i / count) * Math.PI * 2;
      const r0 = rInner + (rOuter - rInner) * 0.1 * (1 - progress);
      const r1 = rInner + (rOuter - rInner) * progress;
      this.line(
        cx + Math.cos(a) * r0,
        cy + Math.sin(a) * r0,
        cx + Math.cos(a) * r1,
        cy + Math.sin(a) * r1,
        { color, width, wobble: 1.5, seed: seed + i * 7 }
      );
    }
  }
}

/**
 * Draw an expressive articulated stick-figure character with clear cartoon poses!
 *
 * Supported poses:
 *  - 'slumped'   : overwhelmed, drooping shoulders, staring up at mountain
 *  - 'pushing'   : straining forward at 45 deg pushing boulder uphill
 *  - 'thinking'  : hand on chin, curious tilt
 *  - 'eureka'    : arms popped up excitedly, big eyes & huge grin
 *  - 'slicing'   : heroic leap holding a giant red marker/sword slicing down
 *  - 'pointing'  : cheerful presenter pointing toward card / stepping stone
 *  - 'hopping'   : joyous springy hop over 2-min line
 *  - 'nudging'   : playful tap pushing the snowball downhill
 *  - 'victory'   : triumphant raised fists + big grin
 */
export function drawStickFigure(pen, x, y, opts = {}) {
  const {
    scale = 1.0,
    pose = 'slumped',
    t = 0, // local animation time for breathing/wiggle/cycles
    facing = 1, // 1 = right, -1 = left
    seed = 300,
    progress = 1,
    accentProp = false,
  } = opts;
  if (progress <= 0.01) return;

  const ctx = pen.ctx;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(facing * scale, scale);

  const w = 9.5;
  const breath = Math.sin(t * 4.5) * 3;
  const headR = 36;

  // Ground soft pencil shadow
  if (pose !== 'hopping' && pose !== 'slicing') {
    ctx.save();
    ctx.fillStyle = 'rgba(26, 28, 34, 0.10)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 48, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.save();
    ctx.fillStyle = 'rgba(26, 28, 34, 0.07)';
    ctx.beginPath();
    ctx.ellipse(0, 38, 36, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Pose joint coordinates (feet near y=0, body extends upward into negative y)
  let hip = [0, -82];
  let spineMid = [0, -125];
  let shoulder = [0, -168];
  let head = [0, -208];
  let lElbow = [-34, -128], lHand = [-44, -84];
  let rElbow = [34, -128], rHand = [44, -84];
  let lKnee = [-22, -40], lFoot = [-32, 0];
  let rKnee = [22, -40], rFoot = [32, 0];
  let face = 'tired';

  if (pose === 'slumped') {
    const droop = Math.sin(t * 2.5) * 4;
    hip = [-6, -78];
    spineMid = [-18, -118 + droop * 0.5];
    shoulder = [-6, -152 + droop];
    head = [14, -186 + droop];
    // Arms hanging heavily forward
    lElbow = [-28, -114 + droop];
    lHand = [-22, -74 + droop];
    rElbow = [14, -112 + droop];
    rHand = [24, -74 + droop];
    lKnee = [-22, -38];
    lFoot = [-34, 0];
    rKnee = [14, -38];
    rFoot = [26, 0];
    face = 'overwhelmed';
  } else if (pose === 'pushing') {
    const strain = Math.sin(t * 24) * 3.5;
    hip = [-26 + strain * 0.4, -76];
    spineMid = [4 + strain * 0.6, -112];
    shoulder = [36 + strain, -142];
    head = [52 + strain, -178];
    // Both arms locked forward pushing hard!
    lElbow = [74 + strain, -148];
    lHand = [110 + strain, -144];
    rElbow = [72 + strain, -128];
    rHand = [108 + strain, -126];
    // Braced wide power stance
    lKnee = [-56, -42];
    lFoot = [-86, 0];
    rKnee = [6, -42];
    rFoot = [22, 0];
    face = 'strain';
  } else if (pose === 'thinking') {
    hip = [0, -82];
    spineMid = [-4, -126 + breath * 0.4];
    shoulder = [2, -166 + breath];
    head = [8, -206 + breath];
    // Left arm on hip, right hand tapping chin
    lElbow = [-42, -130];
    lHand = [-14, -96];
    rElbow = [44, -138];
    rHand = [24, -172 + breath];
    lKnee = [-20, -40];
    lFoot = [-28, 0];
    rKnee = [20, -40];
    rFoot = [28, 0];
    face = 'curious';
  } else if (pose === 'eureka') {
    const bounce = Math.abs(Math.sin(t * 7)) * -10;
    hip = [0, -84 + bounce];
    spineMid = [0, -128 + bounce];
    shoulder = [0, -170 + bounce];
    head = [0, -212 + bounce];
    // Arms flung wide & upward in excitement!
    lElbow = [-48, -184 + bounce];
    lHand = [-74, -228 + bounce];
    rElbow = [48, -184 + bounce];
    rHand = [74, -228 + bounce];
    lKnee = [-24, -42 + bounce * 0.6];
    lFoot = [-34, bounce * 0.4];
    rKnee = [24, -42 + bounce * 0.6];
    rFoot = [34, bounce * 0.4];
    face = 'excited';
  } else if (pose === 'slicing') {
    const swing = Math.min(1, Math.max(0, t));
    // Heroic slash arc
    hip = [-8, -94];
    spineMid = [4, -136];
    shoulder = [18, -174];
    head = [24, -214];
    lElbow = [-30, -158];
    lHand = [-64, -142];
    const armAng = -2.2 + swing * 2.7; // swings from high up to down-right
    rElbow = [shoulder[0] + Math.cos(armAng) * 44, shoulder[1] + Math.sin(armAng) * 44];
    rHand = [shoulder[0] + Math.cos(armAng) * 86, shoulder[1] + Math.sin(armAng) * 86];
    lKnee = [-38, -48];
    lFoot = [-62, -6];
    rKnee = [32, -52];
    rFoot = [58, -4];
    face = 'determined';
  } else if (pose === 'pointing') {
    const bob = Math.sin(t * 5) * 4;
    hip = [0, -82 + bob * 0.3];
    spineMid = [4, -126 + bob * 0.5];
    shoulder = [8, -168 + bob];
    head = [10, -210 + bob];
    lElbow = [-36, -134 + bob];
    lHand = [-14, -98 + bob];
    // Right arm cheerfully pointing up-right
    rElbow = [48, -162 + bob];
    rHand = [92, -184 + bob];
    lKnee = [-22, -40];
    lFoot = [-30, 0];
    rKnee = [22, -40];
    rFoot = [32, 0];
    face = 'happy';
  } else if (pose === 'hopping') {
    const hop = Math.sin(Math.min(1, t) * Math.PI) * -52;
    hip = [0, -88 + hop];
    spineMid = [6, -130 + hop];
    shoulder = [12, -172 + hop];
    head = [16, -214 + hop];
    lElbow = [-34, -178 + hop];
    lHand = [-64, -206 + hop];
    rElbow = [50, -182 + hop];
    rHand = [78, -214 + hop];
    lKnee = [-32, -54 + hop];
    lFoot = [-56, -24 + hop];
    rKnee = [34, -64 + hop];
    rFoot = [22, -26 + hop];
    face = 'happy';
  } else if (pose === 'nudging') {
    const lean = Math.sin(t * 6) * 4;
    hip = [-10, -82];
    spineMid = [6, -124];
    shoulder = [22, -164];
    head = [28, -204];
    lElbow = [-20, -136];
    lHand = [-34, -104];
    rElbow = [60 + lean, -158];
    rHand = [102 + lean, -154];
    lKnee = [-32, -42];
    lFoot = [-48, 0];
    rKnee = [20, -40];
    rFoot = [34, 0];
    face = 'happy';
  } else if (pose === 'victory') {
    const jump = Math.abs(Math.sin(t * 6.5)) * -16;
    hip = [0, -84 + jump];
    spineMid = [0, -128 + jump];
    shoulder = [0, -172 + jump];
    head = [0, -214 + jump];
    // Raised triumphant V-arms pumping
    const pump = Math.sin(t * 13) * 8;
    lElbow = [-46, -196 + jump + pump];
    lHand = [-76, -246 + jump - pump];
    rElbow = [46, -196 + jump - pump];
    rHand = [76, -246 + jump + pump];
    lKnee = [-26, -42 + jump * 0.7];
    lFoot = [-40, jump * 0.4];
    rKnee = [26, -42 + jump * 0.7];
    rFoot = [40, jump * 0.4];
    face = 'victory';
  }

  // Draw limbs & spine with bold expressive ink
  pen.polyline([lFoot, lKnee, hip, rKnee, rFoot], {
    width: w,
    seed: seed + 1,
    progress,
    doublePass: true,
  });
  pen.polyline([hip, spineMid, shoulder], {
    width: w + 1,
    seed: seed + 2,
    progress,
    doublePass: true,
  });
  pen.polyline([lHand, lElbow, shoulder, rElbow, rHand], {
    width: w,
    seed: seed + 3,
    progress,
    doublePass: true,
  });

  // Little expressive sneaker-feet caps
  pen.line(lFoot[0] - 8, lFoot[1], lFoot[0] + 12, lFoot[1], { width: w * 0.85, seed: seed + 4, progress });
  pen.line(rFoot[0] - 8, rFoot[1], rFoot[0] + 14, rFoot[1], { width: w * 0.85, seed: seed + 5, progress });

  // Head circle (filled crisp off-white so background strokes don't cut through face)
  pen.circle(head[0], head[1], headR, headR * 0.96, {
    fill: PALETTE.paper,
    stroke: PALETTE.ink,
    width: w,
    seed: seed + 6,
    progress,
    doublePass: true,
  });

  // Expressive facial features
  if (progress > 0.55) {
    const hx = head[0];
    const hy = head[1];
    const ex1 = hx + 4;
    const ex2 = hx + 20;
    const ey = hy - 5;

    if (face === 'overwhelmed') {
      // Wide tired eyes + worried brows + wavy mouth
      pen.circle(ex1, ey, 4.5, 5.5, { fill: PALETTE.ink, stroke: null, seed: seed + 10 });
      pen.circle(ex2, ey, 4.5, 5.5, { fill: PALETTE.ink, stroke: null, seed: seed + 11 });
      // Worried eyebrows slanted outward
      pen.line(ex1 - 7, ey - 10, ex1 + 5, ey - 15, { width: 4.5, seed: seed + 12 });
      pen.line(ex2 - 5, ey - 15, ex2 + 7, ey - 10, { width: 4.5, seed: seed + 13 });
      // Flat/droopy mouth
      pen.polyline(
        [
          [hx + 2, hy + 16],
          [hx + 12, hy + 12],
          [hx + 22, hy + 17],
        ],
        { width: 4.5, seed: seed + 14 }
      );
      // Animated red cartoon sweat drop floating cleanly outside head!
      const swY = ((t * 48) % 28);
      pen.polyline(
        [
          [hx - 48, hy - 14 + swY],
          [hx - 54, hy - 1 + swY],
          [hx - 42, hy - 1 + swY],
          [hx - 48, hy - 14 + swY],
        ],
        { color: PALETTE.accent, width: 4, seed: seed + 15 }
      );
    } else if (face === 'strain') {
      // Tightly shut > < eyes + gritted teeth!
      pen.polyline(
        [
          [ex1 - 5, ey - 6],
          [ex1 + 4, ey],
          [ex1 - 5, ey + 6],
        ],
        { width: 4.5, seed: seed + 20 }
      );
      pen.polyline(
        [
          [ex2 + 5, ey - 6],
          [ex2 - 4, ey],
          [ex2 + 5, ey + 6],
        ],
        { width: 4.5, seed: seed + 21 }
      );
      pen.polyline(
        [
          [hx + 1, hy + 14],
          [hx + 8, hy + 10],
          [hx + 15, hy + 15],
          [hx + 22, hy + 11],
        ],
        { width: 4.5, color: PALETTE.accent, seed: seed + 22 }
      );
    } else if (face === 'curious') {
      pen.circle(ex1, ey, 4.5, 5, { fill: PALETTE.ink, stroke: null, seed: seed + 30 });
      pen.circle(ex2, ey, 4.5, 5, { fill: PALETTE.ink, stroke: null, seed: seed + 31 });
      pen.line(ex1 - 6, ey - 13, ex1 + 6, ey - 11, { width: 4.5, seed: seed + 32 });
      pen.line(ex2 - 5, ey - 16, ex2 + 7, ey - 18, { width: 4.5, seed: seed + 33 });
      pen.circle(hx + 12, hy + 14, 5, 5, { width: 4, seed: seed + 34 });
    } else if (face === 'excited' || face === 'victory') {
      // Joyful sparkling eyes + giant open grin!
      pen.circle(ex1 - 6, ey, 5.5, 6.5, { fill: PALETTE.ink, stroke: null, seed: seed + 40 });
      pen.circle(ex2 - 6, ey, 5.5, 6.5, { fill: PALETTE.ink, stroke: null, seed: seed + 41 });
      // Raised happy brows
      pen.line(ex1 - 12, ey - 14, ex1, ey - 17, { width: 4.5, seed: seed + 42 });
      pen.line(ex2 - 12, ey - 17, ex2, ey - 14, { width: 4.5, seed: seed + 43 });
      // Big cheerful U-smile
      pen.polyline(
        [
          [hx - 14, hy + 8],
          [hx - 6, hy + 20],
          [hx + 6, hy + 20],
          [hx + 14, hy + 8],
        ],
        { width: 5, seed: seed + 44 }
      );
    } else if (face === 'determined') {
      pen.circle(ex1, ey, 4.5, 5, { fill: PALETTE.ink, stroke: null, seed: seed + 50 });
      pen.circle(ex2, ey, 4.5, 5, { fill: PALETTE.ink, stroke: null, seed: seed + 51 });
      pen.line(ex1 - 6, ey - 14, ex1 + 7, ey - 9, { width: 5, seed: seed + 52 });
      pen.line(ex2 - 7, ey - 9, ex2 + 6, ey - 14, { width: 5, seed: seed + 53 });
      pen.line(hx + 2, hy + 14, hx + 20, hy + 12, { width: 5, seed: seed + 54 });
    } else {
      // 'happy'
      pen.circle(ex1, ey, 4.5, 5.5, { fill: PALETTE.ink, stroke: null, seed: seed + 60 });
      pen.circle(ex2, ey, 4.5, 5.5, { fill: PALETTE.ink, stroke: null, seed: seed + 61 });
      pen.polyline(
        [
          [hx + 1, hy + 10],
          [hx + 10, hy + 18],
          [hx + 21, hy + 10],
        ],
        { width: 5, seed: seed + 62 }
      );
    }
  }

  // Optional giant bold red marker prop in right hand (for the mountain slice!)
  if (accentProp === 'marker') {
    const dx = rHand[0] - rElbow[0];
    const dy = rHand[1] - rElbow[1];
    const ang = Math.atan2(dy, dx);
    const tipX = rHand[0] + Math.cos(ang) * 78;
    const tipY = rHand[1] + Math.sin(ang) * 78;
    const buttX = rHand[0] - Math.cos(ang) * 28;
    const buttY = rHand[1] - Math.sin(ang) * 28;
    pen.line(buttX, buttY, tipX, tipY, { color: PALETTE.accent, width: 20, seed: seed + 90 });
    pen.line(buttX, buttY, tipX, tipY, { color: PALETTE.ink, width: 4, seed: seed + 91 });
  }

  ctx.restore();
}
