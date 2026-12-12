// Shared deterministic math, noise, easing, and crisp UI drawing helpers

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

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const remap = (inMin, inMax, outMin, outMax, v) => lerp(outMin, outMax, invLerp(inMin, inMax, v));

export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

export const easeInCubic = (t) => { t = clamp(t); return t * t * t; };
export const easeOutCubic = (t) => { t = clamp(t); return 1 - Math.pow(1 - t, 3); };
export const easeInOutCubic = (t) => {
  t = clamp(t);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
export const easeOutExpo = (t) => { t = clamp(t); return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); };
export const easeInExpo = (t) => { t = clamp(t); return t === 0 ? 0 : Math.pow(2, 10 * t - 10); };
export const easeOutBack = (t) => {
  t = clamp(t);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

// Deterministic 2D value noise + fbm
function hash2(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

export function noise2D(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}

export function fbm2D(x, y, octaves = 5) {
  let v = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) {
    v += amp * noise2D(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return v;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Draw the signature GPT-6.3 Astra prompt bar (Act 2: large top rounded card)
 */
export function drawAstraPromptBar(ctx, {
  x = 310,
  y = 82,
  w = 1300,
  h = 178,
  text = '',
  showCursor = true,
  opacity = 1,
  pulse = 0,
}) {
  if (opacity <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = opacity;

  // Soft elevation shadow
  ctx.shadowColor = 'rgba(0, 8, 24, 0.45)';
  ctx.shadowBlur = 38;
  ctx.shadowOffsetY = 14;
  roundRectPath(ctx, x, y, w, h, 34);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.shadowColor = 'transparent';

  // Main prompt text
  ctx.font = '400 37px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#0E1117';
  ctx.textBaseline = 'middle';
  const tx = x + 36;
  const ty = y + 54;
  ctx.fillText(text, tx, ty);

  if (showCursor) {
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = '#111827';
    ctx.fillRect(tx + tw + 3, ty - 22, 2.5, 44);
  }

  // Bottom bar icons
  const by = y + h - 46;
  // Plus icon on left
  ctx.strokeStyle = '#1F2937';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x + 42, by - 12); ctx.lineTo(x + 42, by + 12);
  ctx.moveTo(x + 30, by); ctx.lineTo(x + 54, by);
  ctx.stroke();

  // Right side: "6.3 Astra High" + mic + blue waveform button
  const rx = x + w - 42;
  // Blue waveform circle
  const btnR = 30;
  ctx.beginPath();
  ctx.arc(rx - btnR + 10, by, btnR, 0, Math.PI * 2);
  ctx.fillStyle = '#2B62C6';
  ctx.fill();

  // Waveform bars inside circle
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.2;
  const cx = rx - btnR + 10;
  const heights = [10, 22, 16, 26, 12];
  for (let i = 0; i < 5; i++) {
    const bx = cx + (i - 2) * 8;
    const bh = heights[i] * (0.85 + 0.15 * Math.sin(pulse * 8 + i * 1.4));
    ctx.beginPath();
    ctx.moveTo(bx, by - bh / 2);
    ctx.lineTo(bx, by + bh / 2);
    ctx.stroke();
  }

  // Mic icon
  const mx = cx - 72;
  ctx.strokeStyle = '#1F2937';
  ctx.lineWidth = 2.6;
  roundRectPath(ctx, mx - 6, by - 14, 12, 18, 6);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(mx, by - 1, 11, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(mx, by + 10); ctx.lineTo(mx, by + 15);
  ctx.moveTo(mx - 6, by + 15); ctx.lineTo(mx + 6, by + 15);
  ctx.stroke();

  // Model label
  ctx.font = '400 28px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#9CA3AF';
  ctx.fillText('High', mx - 38, by + 1);
  const highW = ctx.measureText('High').width;
  ctx.fillStyle = '#111827';
  ctx.fillText('6.3 Astra ', mx - 38 - highW, by + 1);
  ctx.textAlign = 'left';

  ctx.restore();
}

/**
 * Draw sleek single-line pill prompt bar (Act 3 white prompt & Act 5 morph prompts)
 */
export function drawPillPromptBar(ctx, {
  cx = 960,
  cy = 540,
  w = 780,
  h = 84,
  text = '',
  showPlus = false,
  showCursor = true,
  submitted = false,
  opacity = 1,
  glass = false,
}) {
  if (opacity <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = opacity;

  const x = cx - w / 2;
  const y = cy - h / 2;
  const r = h / 2;

  ctx.shadowColor = glass ? 'rgba(0,0,0,0.22)' : 'rgba(15, 23, 42, 0.14)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 10;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = glass ? 'rgba(255, 255, 255, 0.90)' : '#FFFFFF';
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.strokeStyle = glass ? 'rgba(255,255,255,0.85)' : 'rgba(15, 23, 42, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  let textX = x + 34;
  if (showPlus) {
    ctx.strokeStyle = '#374151';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    const px = x + 36;
    ctx.beginPath();
    ctx.moveTo(px, cy - 9); ctx.lineTo(px, cy + 9);
    ctx.moveTo(px - 9, cy); ctx.lineTo(px + 9, cy);
    ctx.stroke();
    textX = x + 66;
  }

  ctx.font = '400 28px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
  ctx.fillStyle = '#111827';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, textX, cy + 1);

  if (showCursor) {
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = '#111827';
    ctx.fillRect(textX + tw + 2, cy - 16, 2, 32);
  }

  // Up-arrow submit button on right
  const btnR = h * 0.34;
  const bx = x + w - btnR - 14;
  ctx.beginPath();
  ctx.arc(bx, cy, btnR, 0, Math.PI * 2);
  ctx.fillStyle = (text.length > 0 || submitted) ? '#111827' : '#D1D5DB';
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(bx, cy + 9);
  ctx.lineTo(bx, cy - 9);
  ctx.moveTo(bx - 7, cy - 2);
  ctx.lineTo(bx, cy - 9);
  ctx.lineTo(bx + 7, cy - 2);
  ctx.stroke();

  ctx.restore();
}
