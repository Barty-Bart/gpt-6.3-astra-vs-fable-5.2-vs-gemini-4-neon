// K3 Dial - typography + finishing overlay (HTML Canvas, transparent 1920x1080 frames).
// Timing comes from the shared timeline (window.TL), so text lands on the same beats as picture and sound.
const W = 1920, H = 1080;
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const INK = [243, 240, 234], BRASS = [222, 178, 104];
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const outExpo = x => x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
const inCubic = x => { x = clamp(x); return x * x * x; };

function font(family, weight, size, spacing = 0) {
  ctx.font = `${weight} ${size}px "${family}"`;
  ctx.letterSpacing = `${spacing}px`;
  ctx.textBaseline = 'alphabetic';
}

// a line that rises out of a clipping mask
function maskedLine(text, x, baseline, lineH, p, alpha, color, align = 'left') {
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, baseline - lineH * 0.86, W, lineH * 1.12); ctx.clip();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, baseline + (1 - p) * lineH * 1.05);
  ctx.restore();
}

function vignette() {
  const g = ctx.createRadialGradient(W / 2, H * 0.52, H * 0.42, W / 2, H * 0.52, H * 1.14);
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.55, 'rgba(0,0,0,0.16)'); g.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
}

function caption(t, c) {
  const [tin, tout, idx, title, sub] = c;
  if (t < tin - 0.05 || t > tout + 0.05) return;
  const out = smooth((t - (tout - 0.30)) / 0.30);
  const aOut = 1 - out, lift = -14 * inCubic(out);
  const vis = smooth((t - tin) / 0.35) * aOut;
  // scrim so type always sits on a dark field
  const g = ctx.createRadialGradient(260, H + 40, 0, 260, H + 40, 900);
  g.addColorStop(0, `rgba(0,0,0,${0.62 * vis})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  const x = 132;
  ctx.save(); ctx.translate(0, lift);
  // index + rule
  let p = outExpo((t - tin) / 0.6);
  font('JBMono', 500, 22, 2.5);
  maskedLine(idx, x, 868, 30, p, aOut * clamp(p * 3), rgba(BRASS, 1));
  const rp = outExpo((t - tin - 0.05) / 0.8);
  ctx.strokeStyle = rgba(BRASS, 0.85 * aOut * clamp(rp * 3)); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(x + 46, 860.5); ctx.lineTo(x + 46 + 72 * rp, 860.5); ctx.stroke();
  // title
  p = outExpo((t - tin - 0.07) / 0.65);
  font('InterTight', 500, 58, -0.6);
  maskedLine(title, x - 3, 936, 66, p, aOut * clamp(p * 3), rgba(INK, 1));
  // sub
  p = outExpo((t - tin - 0.16) / 0.65);
  font('JBMono', 400, 22, 1.8);
  maskedLine(sub.toUpperCase(), x, 986, 32, p, aOut * clamp(p * 3) * 0.72, rgba(INK, 1));
  ctx.restore();
}

function intro(t) {
  const a = smooth((t - 0.95) / 0.7) * (1 - smooth((t - 2.45) / 0.4));
  if (a <= 0.001) return;
  const sp = 16 - 6 * outExpo((t - 0.95) / 1.6);
  font('JBMono', 400, 20, sp);
  ctx.fillStyle = rgba(INK, 0.74 * a); ctx.textAlign = 'center';
  ctx.fillText('INTRODUCING', W / 2 + sp / 2, 76);
}

function titleCard(t, TL) {
  const t0 = TL.title_in;
  if (t < t0 - 0.05) return;
  const base = 258, size = 150;
  // "K3" semibold + "Dial" regular: measure, then reveal glyph by glyph out of a mask
  const segs = [['K3', 600], ['Dial', 400]];
  const gap = size * 0.21, track = -3.2;
  let widths = segs.map(([s, w]) => { font('InterTight', w, size, track); return ctx.measureText(s).width - track; });
  const total = widths[0] + gap + widths[1];
  let x = W / 2 - total / 2, gi = 0;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, base - size * 0.80, W, size * 1.04); ctx.clip();
  segs.forEach(([s, w], si) => {
    font('InterTight', w, size, track);
    for (let i = 0; i < s.length; i++) {
      const cx = x + (i ? ctx.measureText(s.slice(0, i)).width : 0);
      const p = outExpo((t - t0 - gi * 0.055) / 0.8);
      ctx.globalAlpha = clamp(p * 2.5);
      ctx.fillStyle = rgba(INK, 1); ctx.textAlign = 'left';
      ctx.fillText(s[i], cx, base + (1 - p) * size * 0.95);
      gi++;
    }
    x += widths[si] + gap;
  });
  ctx.restore();
  // tagline
  let p = outExpo((t - t0 - 0.55) / 0.8);
  font('InterTight', 400, 35, 0.3);
  ctx.fillStyle = rgba(INK, 0.80 * clamp(p * 2)); ctx.textAlign = 'center';
  ctx.fillText('Three keys. One dial.', W / 2, 322 + (1 - p) * 14);
  // spec row: mono, wide tracking, brass separators
  p = outExpo((t - t0 - 0.85) / 0.9);
  const parts = ['ANODIZED ALUMINUM', 'KNURLED BRASS', 'USB-C'];
  const sp = 4.2 + 3 * (1 - p);
  font('JBMono', 400, 18.5, sp);
  const sepW = 58;
  const pw = parts.map(s => ctx.measureText(s).width - sp);
  let tw = pw.reduce((a, b) => a + b, 0) + sepW * (parts.length - 1);
  let px = W / 2 - tw / 2;
  ctx.textAlign = 'left';
  parts.forEach((s, i) => {
    ctx.fillStyle = rgba(INK, 0.70 * clamp(p * 2));
    ctx.fillText(s, px, 378);
    px += pw[i];
    if (i < parts.length - 1) {
      ctx.fillStyle = rgba(BRASS, 0.95 * clamp(p * 2));
      ctx.beginPath(); ctx.arc(px + sepW / 2, 378 - 6.5, 2.4, 0, Math.PI * 2); ctx.fill();
      px += sepW;
    }
  });
}

window.drawFrame = function (f) {
  const TL = window.TL;
  const t = f / TL.fps;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, W, H);
  vignette();
  intro(t);
  TL.captions.forEach(c => caption(t, c));
  titleCard(t, TL);
  // head/tail: up from black, down to black
  const black = Math.max(1 - smooth(t / 0.30), smooth((t - (TL.fade_out + 0.08)) / 0.50));
  if (black > 0) { ctx.globalAlpha = 1; ctx.fillStyle = `rgba(0,0,0,${black})`; ctx.fillRect(0, 0, W, H); }
  return cv.toDataURL('image/png');
};
