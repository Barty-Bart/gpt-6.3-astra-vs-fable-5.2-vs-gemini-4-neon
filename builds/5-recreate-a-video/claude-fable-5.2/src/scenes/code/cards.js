// "Meridian" product UI cards — authored as HTML/CSS, rasterised once into textures (html2tex.js).
// Decorative art inside the cards (dotted globe, map, sparkle terrain) is drawn procedurally on canvases
// and embedded as data: URLs.
import { rng, clamp, lerp, fbm2 } from '../../core/util.js';
import { htmlToCanvas } from './html2tex.js';

export const DASH = { w: 1400, h: 866 };
export const PHONE = { w: 352, h: 772 };
export const LAND = { w: 1512, h: 968 };

const PEACH = '#f7b88f', LILAC = '#b79cf2', MINT = '#74e2b8';

// ------------------------------------------------------------------ procedural art ------------------
async function loadLandMask() {
  const img = new Image(); img.src = '/assets/code/landmask.png'; await img.decode();
  const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
  const d = c.getImageData(0, 0, cv.width, cv.height).data;
  return (lon, lat) => { const x = Math.floor(((lon + 540) % 360) / 360 * cv.width) % cv.width, y = clamp(Math.floor((90 - lat) / 180 * cv.height), 0, cv.height - 1); return d[(y * cv.width + x) * 4] > 127; };
}
const D2R = Math.PI / 180;
function ortho(lon, lat, lon0, lat0) { // → [x right, y up, z toward viewer], unit sphere
  const l = (lon - lon0) * D2R, p = lat * D2R, p0 = lat0 * D2R;
  return [Math.cos(p) * Math.sin(l), Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l), Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l)];
}
function glowDot(c, x, y, r, col, a = 1) { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.globalAlpha = a; c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.globalAlpha = 1; }

/** sparkle "particle terrain" strip: glittering dots following wavy contour rows with a glowing ridge */
function drawSparkleTerrain(c, x0, y0, w, h, seed, { warm = 0.5, ridge = true } = {}) {
  const R = rng(seed);
  c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip();
  const hill = (u) => 0.42 + 0.20 * Math.sin(u * 5.1 + seed) + 0.13 * Math.sin(u * 11.3 + seed * 2.1) + 0.06 * Math.sin(u * 23.7);
  for (let i = 0; i < w * h / 26; i++) {
    const u = R(), v = R();
    const top = hill(u) * h * 0.75;
    const yy = top + v * v * (h - top);
    const k = 1 - (yy - top) / (h - top + 1);
    const col = R() < warm * (0.3 + 0.7 * u) ? PEACH : R() < 0.5 ? LILAC : '#ffffff';
    c.globalAlpha = 0.12 + 0.75 * R() * R() * (0.35 + 0.65 * k);
    c.fillStyle = col; const s = R() < 0.06 ? 2.2 : 1.1;
    c.fillRect(x0 + u * w, y0 + yy + Math.sin(u * 40 + v * 9) * 2, s, s);
  }
  if (ridge) {
    c.globalCompositeOperation = 'lighter';
    for (const [lw, a] of [[9, 0.10], [4, 0.25], [1.6, 0.9]]) {
      c.beginPath(); for (let i = 0; i <= 80; i++) { const u = i / 80; const yy = y0 + hill(u) * h * 0.75; i ? c.lineTo(x0 + u * w, yy) : c.moveTo(x0 + u * w, yy); }
      const g = c.createLinearGradient(x0, 0, x0 + w, 0); g.addColorStop(0, LILAC); g.addColorStop(0.55, '#ffd9c0'); g.addColorStop(1, PEACH);
      c.strokeStyle = g; c.lineWidth = lw; c.globalAlpha = a; c.stroke();
    }
  }
  c.restore();
}

function arcPath(c, a, b, lift, cx, cy) { // quadratic curve bulging away from the globe centre
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; const dx = mx - cx, dy = my - cy; const d = Math.hypot(dx, dy) || 1;
  const qx = mx + (dx / d) * lift, qy = my + (dy / d) * lift;
  c.beginPath(); c.moveTo(a[0], a[1]); c.quadraticCurveTo(qx, qy, b[0], b[1]);
  return (u) => [(1 - u) * (1 - u) * a[0] + 2 * (1 - u) * u * qx + u * u * b[0], (1 - u) * (1 - u) * a[1] + 2 * (1 - u) * u * qy + u * u * b[1]];
}

function drawGlobe(isLand) {
  const S = 2, PAD = 70, Rg = 298; const size = (Rg + PAD) * 2;
  const cv = document.createElement('canvas'); cv.width = cv.height = size * S; const c = cv.getContext('2d'); c.scale(S, S);
  const cx = size / 2, cy = size / 2, lon0 = 60, lat0 = 18.7;
  // halo
  const halo = c.createRadialGradient(cx, cy, Rg * 0.9, cx, cy, Rg + PAD); halo.addColorStop(0, 'rgba(247,170,120,0.0)'); halo.addColorStop(0.18, 'rgba(247,170,120,0.34)'); halo.addColorStop(0.5, 'rgba(210,130,120,0.10)'); halo.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = halo; c.fillRect(0, 0, size, size);
  // body
  const body = c.createRadialGradient(cx + 60, cy - 90, 20, cx, cy, Rg); body.addColorStop(0, '#2a1d33'); body.addColorStop(0.6, '#1a1222'); body.addColorStop(1, '#110b17');
  c.fillStyle = body; c.beginPath(); c.arc(cx, cy, Rg, 0, 7); c.fill();
  // land dots along latitude rows
  for (let lat = -88; lat <= 88; lat += 1.25) {
    const step = 1.25 / Math.max(0.12, Math.cos(lat * D2R));
    for (let lon = -180; lon < 180; lon += step) {
      if (!isLand(lon, lat)) continue;
      const [x, y, z] = ortho(lon, lat, lon0, lat0); if (z < 0.03) continue;
      const px = cx + x * Rg, py = cy - y * Rg;
      const lit = clamp(0.25 + 0.55 * (x * 0.6 + y * 0.65) + 0.35 * z);
      const warm = clamp((x + y) * 0.7 - 0.05);
      c.globalAlpha = Math.min(1, (0.42 + 0.58 * lit) * Math.min(1, z * 3.5));
      c.fillStyle = warm > 0.35 ? '#f6cdb6' : '#c3aef2';
      const ds = 2.5 * (0.55 + 0.45 * z);
      c.beginPath(); c.arc(px, py, ds / 2, 0, 7); c.fill();
    }
  }
  c.globalAlpha = 1;
  // inner shade (terminator, lower-left)
  const sh = c.createRadialGradient(cx + 110, cy - 120, Rg * 0.5, cx, cy, Rg * 1.02); sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(8,4,12,0.32)');
  c.fillStyle = sh; c.beginPath(); c.arc(cx, cy, Rg, 0, 7); c.fill();
  // rim light
  c.globalCompositeOperation = 'lighter';
  for (const [lw, a] of [[14, 0.10], [6, 0.22], [2.2, 0.85]]) {
    const g = c.createLinearGradient(cx - Rg, cy + Rg, cx + Rg, cy - Rg); g.addColorStop(0, '#8d6bd8'); g.addColorStop(0.45, '#f1a57c'); g.addColorStop(1, '#ffd2b0');
    c.strokeStyle = g; c.lineWidth = lw; c.globalAlpha = a; c.beginPath(); c.arc(cx, cy, Rg, 0, 7); c.stroke();
  }
  c.globalAlpha = 1;
  // cities & routes
  const P = (lon, lat) => { const [x, y] = ortho(lon, lat, lon0, lat0); return [cx + x * Rg, cy - y * Rg]; };
  const city = { rtm: P(4.5, 52), sha: P(121.5, 31.2), dxb: P(55.3, 25.2), sin: P(103.8, 1.3), cpt: P(18.4, -33.9), ham: P(10, 53.5), sue: P(32.5, 30), mum: P(72.8, 19), col: P(80, 6.9), gib: P(-5.3, 36), ath: P(23.7, 37.9), hkg: P(114.2, 22.3) };
  const routes = [[city.sin, city.rtm, 150], [city.sin, city.ham, 95], [city.sha, city.sin, 40], [city.cpt, city.sin, 110], [city.dxb, city.sin, 34], [city.gib, city.dxb, 60], [city.ath, city.col, 55]];
  const R = rng(9);
  for (const [a, b, lift] of routes) {
    const g = c.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, 'rgba(255,214,184,0.95)'); g.addColorStop(1, 'rgba(255,255,255,0.75)');
    c.strokeStyle = g; c.lineWidth = 1.5; c.globalAlpha = 0.85; const at = arcPath(c, a, b, lift, cx, cy); c.stroke();
    for (let k = 0; k < 2; k++) { const p = at(0.2 + R() * 0.6); glowDot(c, p[0], p[1], 7, 'rgba(255,255,255,0.9)', 0.9); c.fillStyle = '#fff'; c.beginPath(); c.arc(p[0], p[1], 2.2, 0, 7); c.fill(); }
  }
  c.globalAlpha = 1;
  for (const k of ['rtm', 'ham', 'sha', 'dxb', 'sin', 'sue', 'mum', 'cpt', 'gib', 'hkg']) {
    const [x, y] = city[k]; const lil = k === 'cpt';
    glowDot(c, x, y, 16, lil ? 'rgba(170,140,255,0.8)' : 'rgba(255,190,140,0.75)', 0.9);
    c.strokeStyle = lil ? '#cdb8ff' : '#ffd0ac'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 5.5, 0, 7); c.stroke();
    c.fillStyle = '#fff3e6'; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill();
  }
  // tracked vessel marker
  const ship = [cx + 82, cy - 119];
  glowDot(c, ship[0], ship[1], 46, 'rgba(255,176,110,0.9)', 1);
  c.globalCompositeOperation = 'source-over';
  const sg = c.createRadialGradient(ship[0] - 4, ship[1] - 5, 2, ship[0], ship[1], 19); sg.addColorStop(0, '#ffe0c0'); sg.addColorStop(1, '#f2a468');
  c.fillStyle = sg; c.beginPath(); c.arc(ship[0], ship[1], 17, 0, 7); c.fill();
  c.strokeStyle = 'rgba(255,220,190,0.8)'; c.lineWidth = 1.5; c.beginPath(); c.arc(ship[0], ship[1], 24, 0, 7); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(ship[0] + 8, ship[1] - 7); c.lineTo(ship[0] - 7, ship[1] - 1); c.lineTo(ship[0] - 1, ship[1] + 1); c.lineTo(ship[0] + 1, ship[1] + 8); c.closePath(); c.fill();
  return { url: cv.toDataURL('image/png'), size, cx, cy, city, Rg };
}

function drawDashBackdrop() { // sparkle terrain along the card's bottom and the orange wave behind the globe
  const S = 1.25; const cv = document.createElement('canvas'); cv.width = DASH.w * S; cv.height = DASH.h * S; const c = cv.getContext('2d'); c.scale(S, S);
  const g = c.createLinearGradient(0, 0, DASH.w, DASH.h); g.addColorStop(0, '#120d18'); g.addColorStop(0.55, '#150f1b'); g.addColorStop(1, '#1d1322');
  c.fillStyle = g; c.fillRect(0, 0, DASH.w, DASH.h);
  const gl = c.createRadialGradient(1230, 520, 10, 1230, 520, 420); gl.addColorStop(0, 'rgba(240,150,100,0.26)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gl; c.fillRect(0, 0, DASH.w, DASH.h);
  const g2 = c.createRadialGradient(140, 860, 10, 140, 860, 380); g2.addColorStop(0, 'rgba(150,110,240,0.30)'); g2.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g2; c.fillRect(0, 0, DASH.w, DASH.h);
  drawSparkleTerrain(c, 0, 560, DASH.w, 306, 5, { warm: 0.6, ridge: false });
  // flowing orange ribbons at the right
  c.globalCompositeOperation = 'lighter';
  const R = rng(31);
  for (let k = 0; k < 9; k++) {
    c.beginPath(); const yb = 520 + k * 16 + R() * 10; const ph = R() * 6;
    for (let i = 0; i <= 60; i++) { const u = i / 60; const x = 1120 + u * 290; const y = yb + Math.sin(u * 6 + ph) * 26 * (0.3 + u) - u * 60; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.strokeStyle = k % 3 ? 'rgba(247,170,120,0.35)' : 'rgba(255,220,190,0.8)'; c.lineWidth = k % 3 ? 3 : 1.4; c.stroke();
  }
  return cv.toDataURL('image/jpeg', 0.92);
}

function drawPhoneMap(isLand) {
  const S = 2, w = PHONE.w, h = 372; const cv = document.createElement('canvas'); cv.width = w * S; cv.height = h * S; const c = cv.getContext('2d'); c.scale(S, S);
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#2a1b3c'); g.addColorStop(0.5, '#3a2550'); g.addColorStop(1, '#5a3550'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  // dotted land (flat projection of a slice of Eurasia)
  for (let y = 60; y < 300; y += 3.2) for (let x = 0; x < w; x += 3.2) { const lon = 60 + (x / w) * 75, lat = 48 - (y / h) * 62; if (isLand(lon, lat)) { c.globalAlpha = 0.35 + 0.25 * Math.sin(x * 0.05 + y * 0.03); c.fillStyle = '#c7a9f2'; c.fillRect(x, y, 1.3, 1.3); } }
  c.globalAlpha = 1;
  const gl = c.createRadialGradient(240, 330, 10, 240, 330, 240); gl.addColorStop(0, 'rgba(250,165,110,0.55)'); gl.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = gl; c.fillRect(0, 0, w, h);
  drawSparkleTerrain(c, 0, 262, w, 110, 12, { warm: 0.9 });
  // route SIN → vessel (solid) → RTM (dashed)
  const sin = [52, 266], ship = [193, 173], rtm = [295, 140];
  c.strokeStyle = 'rgba(255,225,200,0.95)'; c.lineWidth = 2; c.beginPath(); c.moveTo(sin[0], sin[1]); c.bezierCurveTo(100, 262, 140, 215, ship[0], ship[1]); c.stroke();
  c.setLineDash([5, 5]); c.beginPath(); c.moveTo(ship[0], ship[1]); c.bezierCurveTo(230, 142, 262, 138, rtm[0], rtm[1]); c.stroke(); c.setLineDash([]);
  for (const p of [sin, rtm]) { glowDot(c, p[0], p[1], 18, 'rgba(255,200,150,0.8)'); c.fillStyle = '#2a1b30'; c.strokeStyle = '#ffd9b8'; c.lineWidth = 2.5; c.beginPath(); c.arc(p[0], p[1], 6, 0, 7); c.fill(); c.stroke(); }
  glowDot(c, ship[0], ship[1], 62, 'rgba(255,170,105,0.95)');
  c.strokeStyle = 'rgba(255,215,180,0.55)'; c.lineWidth = 1.5; c.beginPath(); c.arc(ship[0], ship[1], 39, 0, 7); c.stroke();
  const sg = c.createRadialGradient(ship[0] - 6, ship[1] - 8, 2, ship[0], ship[1], 30); sg.addColorStop(0, '#ffe6cc'); sg.addColorStop(1, '#f0a065'); c.fillStyle = sg; c.beginPath(); c.arc(ship[0], ship[1], 27, 0, 7); c.fill();
  c.fillStyle = '#3a2118'; c.beginPath(); c.moveTo(ship[0] + 12, ship[1] - 11); c.lineTo(ship[0] - 11, ship[1] - 2); c.lineTo(ship[0] - 1, ship[1] + 1); c.lineTo(ship[0] + 2, ship[1] + 12); c.closePath(); c.fill();
  return cv.toDataURL('image/png');
}

// ------------------------------------------------------------------ icons ---------------------------
const ic = (d, s = 18, sw = 1.6, col = 'currentColor') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${col}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  ship: '<path d="M4 15l1.5 4h13L20 15l-8-3z"/><path d="M7 13V8h10v5"/><path d="M12 4v4"/>',
  box: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5"/><path d="M12 12v9"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  chev: '<path d="M7 10l5 5 5-5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  up: '<path d="M7 17L17 7M9 7h8v8"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
  target: '<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4z"/><path d="M10 20a2 2 0 004 0"/>',
  map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
  bars: '<path d="M6 20V11M12 20V4M18 20v-7"/>', sliders: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
  check: '<path d="M6 12.5l4 4 8-9"/>',
};
const LOGO = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 32 32"><path d="M3 27 L13 5 L19 18 Z" fill="#f9c9a8"/><path d="M12 27 L20 11 L29 27 Z" fill="#e9967a"/><path d="M12 27 L16.5 18 L21 27 Z" fill="#fde3cf"/></svg>`;

function spark(seed, col, w = 134, h = 46) {
  const R = rng(seed); const pts = []; let y = 0.78;
  for (let i = 0; i <= 14; i++) { y += (R() - 0.62) * 0.2; y = clamp(y, 0.12, 0.9); pts.push([(i / 14) * (w - 6) + 2, y * h]); }
  let d = `M${pts[0][0]} ${pts[0][1]}`; for (let i = 1; i < pts.length; i++) { const p0 = pts[i - 1], p1 = pts[i]; const mx = (p0[0] + p1[0]) / 2; d += ` C${mx} ${p0[1]} ${mx} ${p1[1]} ${p1[0]} ${p1[1]}`; }
  const e = pts[pts.length - 1];
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g${seed}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs>
    <path d="${d} L${e[0]} ${h} L2 ${h} Z" fill="url(#g${seed})"/><path d="${d}" fill="none" stroke="${col}" stroke-width="2" stroke-linecap="round"/><circle cx="${e[0]}" cy="${e[1]}" r="3" fill="#fff"/></svg>`;
}

const BASE_CSS = `
.card{position:absolute;left:0;top:0;color:#fff;font-family:'Inter';-webkit-font-smoothing:antialiased;overflow:hidden}
.abs{position:absolute} .row{display:flex;align-items:center}
.brand{font:500 24px 'Inter Tight';letter-spacing:-.4px;display:flex;align-items:center;gap:13px}
.nav{position:absolute;display:flex;align-items:center;padding:5px;border-radius:26px;border:1px solid rgba(255,255,255,.11);background:rgba(255,255,255,.035)}
.nav div{height:38px;padding:0 24px;display:flex;align-items:center;border-radius:19px;font:500 13.5px Inter;color:#d9d0df}
.nav .on{background:rgba(255,255,255,.12);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.12)}
.clock{position:absolute;font:500 11.5px 'JetBrains Mono';letter-spacing:1.2px;color:#cfc6d6;display:flex;align-items:center;gap:10px}
.dot{width:7px;height:7px;border-radius:50%;background:${MINT};box-shadow:0 0 8px ${MINT}}
.btn{position:absolute;display:flex;align-items:center;justify-content:center;gap:9px;border-radius:24px;font:500 14px Inter}
.ghost{border:1px solid rgba(255,255,255,.13);background:rgba(255,255,255,.04);color:#ece6f0}
.peach{background:linear-gradient(180deg,#ffdcc3,#f6b78f);color:#2c1a12;font-weight:600;box-shadow:0 6px 26px rgba(247,170,120,.45),inset 0 1px 0 rgba(255,255,255,.6)}
.lab{font:500 14.5px Inter;color:#e9e2ee;display:flex;align-items:center;gap:9px}
.val{font:600 46px 'Inter Tight';letter-spacing:-1.8px;line-height:1}
.badge{position:absolute;height:26px;padding:0 9px;border-radius:13px;display:flex;align-items:center;gap:4px;font:600 12.5px Inter;color:${MINT};background:rgba(116,226,184,.09)}
.hr{position:absolute;height:1px;background:rgba(255,255,255,.085)}
.pill{position:absolute;height:26px;padding:0 10px;border-radius:13px;display:flex;align-items:center;gap:6px;font:600 11.5px Inter;background:rgba(255,255,255,.06)}
.pill i{width:5px;height:5px;border-radius:50%;display:block}
.tag{position:absolute;height:28px;padding:0 10px;border-radius:9px;display:flex;align-items:center;font:600 12.5px Inter;background:rgba(26,18,34,.78);border:1px solid rgba(255,255,255,.10);color:#fff}
.sub{color:#b7abc0}
`;

function dashHTML(globe, backdropURL) {
  const kpi = (y, icon, label, val, unit, pct, sparkSvg) => `
    <div class="abs lab" style="left:82px;top:${y}px"><span style="color:#d9cbe6;display:flex">${ic(icon, 19)}</span>${label}</div>
    <div class="abs val" style="left:82px;top:${y + 34}px">${val}${unit ? `<span style="font:500 14px Inter;letter-spacing:0;color:#b7abc0;margin-left:6px">${unit}</span>` : ''}</div>
    <div class="badge" style="left:284px;top:${y + 20}px">${ic(I.up, 12, 2.2)}${pct}</div>
    <div class="abs" style="left:382px;top:${y + 12}px">${sparkSvg}</div>`;
  const voy = (x, name, a, b, status, col, px) => `
    <div class="abs" style="left:${x}px;top:764px;width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);display:flex;align-items:center;justify-content:center;color:#e7d3c4">${ic(I.ship, 18)}</div>
    <div class="abs" style="left:${x + 52}px;top:761px;font:600 15px Inter">${name}</div>
    <div class="abs sub row" style="left:${x + 52}px;top:784px;font:400 12.5px Inter;gap:7px">${a} ${ic(I.arrow, 11, 2)} ${b}</div>
    <div class="pill" style="left:${px}px;top:768px;color:${col}"><i style="background:${col}"></i>${status}</div>`;
  return `<div class="card" style="width:${DASH.w}px;height:${DASH.h}px;border-radius:30px;background:#130e19;">
    <img class="abs" src="${backdropURL}" style="left:0;top:0;width:${DASH.w}px;height:${DASH.h}px"/>
    <img class="abs" src="${globe.url}" style="left:${960 - globe.size / 2}px;top:${402 - globe.size / 2}px;width:${globe.size}px;height:${globe.size}px"/>
    <div class="abs" style="left:0;top:0;width:640px;height:${DASH.h}px;background:linear-gradient(90deg,rgba(19,14,25,.96) 55%,rgba(19,14,25,0))"></div>
    <div class="abs brand" style="left:72px;top:36px">${LOGO(34)}Meridian</div>
    <div class="nav" style="left:532px;top:32px"><div>Home</div><div class="on">Dashboard</div><div>Tracking</div></div>
    <div class="clock" style="left:1230px;top:51px"><span class="dot"></span>07:37:44 UTC</div>
    <div class="abs" style="left:74px;top:126px;font:600 62px 'Inter Tight';letter-spacing:-3.6px;line-height:1.1">Fleet overview<span style="color:${PEACH}">.</span></div>
    <div class="btn ghost" style="left:77px;top:216px;width:154px;height:45px">${ic(I.cal, 16)}June 2026<span style="margin-left:4px;display:flex">${ic(I.chev, 13, 2)}</span></div>
    <div class="btn peach" style="left:246px;top:216px;width:152px;height:45px">${ic(I.plus, 15, 2.2)}New shipment</div>
    ${kpi(300, I.ship, 'Active voyages', '248', '', '12.4%', spark(11, LILAC))}
    <div class="hr" style="left:82px;top:398px;width:434px"></div>
    ${kpi(422, I.box, 'Cargo in transit', '18,420', 'TEU', '8.6%', spark(22, '#f3b690'))}
    <div class="hr" style="left:82px;top:518px;width:434px"></div>
    ${kpi(542, I.clock, 'On-time arrivals', '96.8%', '', '2.1%', spark(33, MINT))}
    <div class="tag" style="left:766px;top:171px">Rotterdam</div><div class="tag" style="left:1163px;top:256px">Shanghai</div>
    <div class="tag" style="left:866px;top:367px">Dubai</div><div class="tag" style="left:1068px;top:449px">Singapore</div>
    <div class="abs row" style="left:820px;top:622px;width:258px;height:44px;border-radius:22px;background:rgba(24,17,31,.82);border:1px solid rgba(255,255,255,.12);padding:0 20px;gap:9px;font:500 13px Inter;color:#eee6f2;white-space:nowrap">
      ${ic(I.globe, 16)}All routes${ic(I.chev, 13, 2)}<span style="width:1px;height:20px;background:rgba(255,255,255,.14);margin:0 9px"></span>${ic(I.minus, 16)}<span style="width:14px"></span>${ic(I.plus, 16)}<span style="width:14px"></span>${ic(I.target, 16)}</div>
    <div class="abs" style="left:85px;top:695px;width:1235px;height:131px;border-radius:26px;background:rgba(27,20,34,.80);border:1px solid rgba(255,255,255,.085)"></div>
    <div class="abs" style="left:112px;top:716px;font:500 18px 'Inter Tight';letter-spacing:-.2px">Voyage activity</div>
    <div class="abs row" style="left:1172px;top:719px;font:600 13px Inter;color:#f8cdb0;gap:7px">View all voyages ${ic(I.arrow, 13, 2)}</div>
    ${voy(113, 'MV Atlas', 'Singapore', 'Rotterdam', 'In transit', MINT, 396)}
    <div class="abs" style="left:501px;top:762px;width:1px;height:40px;background:rgba(255,255,255,.09)"></div>
    ${voy(525, 'MV Pacific', 'Shanghai', 'Los Angeles', 'Loading', '#c3a6ff', 812)}
    <div class="abs" style="left:910px;top:762px;width:1px;height:40px;background:rgba(255,255,255,.09)"></div>
    ${voy(934, 'MV Horizon', 'Dubai', 'Hamburg', 'In transit', MINT, 1216)}
    <div class="abs" style="left:0;top:0;width:${DASH.w - 2}px;height:${DASH.h - 2}px;border-radius:30px;border:1px solid rgba(255,255,255,.09)"></div>
  </div>`;
}

function phoneHTML(mapURL) {
  const tab = (icon, label, on) => `<div style="flex:1;height:62px;margin:3px;border-radius:26px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:5px;font:500 11px Inter;color:${on ? '#fff' : '#cfc5d6'};${on ? 'background:rgba(255,255,255,.11);box-shadow:inset 0 1px 0 rgba(255,255,255,.14)' : ''}">${ic(icon, 19)}${label}</div>`;
  return `<div class="card" style="width:${PHONE.w}px;height:${PHONE.h}px;border-radius:40px;background:#17111e;">
    <img class="abs" src="${mapURL}" style="left:0;top:0;width:${PHONE.w}px;height:372px"/>
    <div class="abs brand" style="left:24px;top:26px;font-size:22px;gap:10px">${LOGO(30)}Meridian</div>
    <div class="abs" style="left:292px;top:18px;width:42px;height:42px;border-radius:50%;background:rgba(20,14,26,.55);border:1px solid rgba(255,255,255,.14);display:flex;align-items:center;justify-content:center">${ic(I.bell, 19)}<span class="abs" style="right:9px;top:8px;width:7px;height:7px;border-radius:50%;background:${PEACH}"></span></div>
    <div class="abs" style="left:274px;top:99px;font:600 18px 'Inter Tight'">RTM</div><div class="abs" style="left:38px;top:225px;font:600 18px 'Inter Tight'">SIN</div>
    <div class="abs" style="left:0;top:366px;width:${PHONE.w}px;height:${PHONE.h - 366}px;border-radius:30px 30px 40px 40px;background:linear-gradient(180deg,#1f1727,#17111e);border-top:1px solid rgba(255,255,255,.10)"></div>
    <div class="abs" style="left:${PHONE.w / 2 - 20}px;top:377px;width:40px;height:4px;border-radius:2px;background:rgba(255,255,255,.22)"></div>
    <div class="abs" style="left:20px;top:400px;font:600 27px 'Inter Tight';letter-spacing:-.7px">MRD-2841</div>
    <div class="pill" style="left:246px;top:405px;color:${MINT}"><i style="background:${MINT}"></i>In transit</div>
    <div class="hr" style="left:20px;top:460px;width:312px"></div>
    <div class="abs" style="left:31px;top:517px;width:2px;height:108px;background:linear-gradient(180deg,#f7b88f,rgba(255,255,255,.14))"></div>
    <div class="abs" style="left:22px;top:497px;width:20px;height:20px;border-radius:50%;background:#f9cfae;color:#3a2217;display:flex;align-items:center;justify-content:center">${ic(I.check, 13, 3)}</div>
    <div class="abs sub" style="left:60px;top:488px;font:400 12px Inter">Departed</div>
    <div class="abs" style="left:60px;top:505px;font:600 21px 'Inter Tight';letter-spacing:-.3px">Singapore</div><div class="abs" style="left:279px;top:511px;font:500 15px Inter">07 Jun</div>
    <div class="abs" style="left:13px;top:547px;width:38px;height:38px;border-radius:50%;background:#1d1626;border:1px solid rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center;color:#e7d3c4">${ic(I.ship, 17)}</div>
    <div class="abs" style="left:60px;top:559px;font:500 12.5px Inter;color:#d9d0df">MV Atlas</div>
    <div class="abs" style="left:24px;top:615px;width:16px;height:16px;border-radius:50%;background:#17111e;border:2px solid rgba(255,255,255,.3)"></div>
    <div class="abs sub" style="left:60px;top:603px;font:400 12px Inter">Estimated arrival</div>
    <div class="abs" style="left:60px;top:620px;font:600 21px 'Inter Tight';letter-spacing:-.3px">Rotterdam</div><div class="abs" style="left:279px;top:627px;font:500 15px Inter">24 Jun</div>
    <div class="abs" style="left:10px;top:680px;width:332px;height:68px;border-radius:34px;background:rgba(255,255,255,.055);border:1px solid rgba(255,255,255,.09);display:flex">${tab(I.map, 'Track', true)}${tab(I.box, 'Cargo')}${tab(I.bars, 'Insights')}${tab(I.sliders, 'Settings')}</div>
    <div class="abs" style="left:0;top:0;width:${PHONE.w - 2}px;height:${PHONE.h - 2}px;border-radius:40px;border:1px solid rgba(255,255,255,.12)"></div>
  </div>`;
}

function landHTML() { // transparent chrome only — the live WebGL wave world shows through
  return `<div class="card" style="width:${LAND.w}px;height:${LAND.h}px;">
    <div class="abs brand" style="left:70px;top:36px;font-size:26px;gap:13px">${LOGO(36)}Meridian</div>
    <div class="nav" style="left:547px;top:30px;border-radius:29px;background:rgba(255,255,255,.05)"><div class="on" style="height:42px;padding:0 37px;border-radius:21px;font-size:14.5px">Home</div><div style="height:42px;padding:0 27px;font-size:14.5px">Dashboard</div><div style="height:42px;padding:0 27px;font-size:14.5px">Tracking</div></div>
    <div class="clock" style="left:1311px;top:51px;font-size:12.5px"><span class="dot"></span>07:37:44 UTC</div>
    <div class="abs" style="left:0;top:166px;width:${LAND.w}px;text-align:center;font:600 126px 'Inter Tight';letter-spacing:-8.6px;line-height:1.1;text-indent:-30px;text-shadow:0 4px 40px rgba(10,6,14,.5)">Freight in motion<span style="color:${PEACH}">.</span></div>
    <div class="abs" style="left:0;top:315px;width:${LAND.w - 40}px;text-align:center;font:400 20.5px Inter;letter-spacing:-.25px;color:#ece5ef">Real-time visibility for every shipment, on every ocean.</div>
    <div class="abs" style="left:445px;top:384px;width:573px;height:78px;border-radius:39px;background:rgba(60,46,70,.55);border:1px solid rgba(255,255,255,.16);box-shadow:0 14px 40px rgba(8,4,12,.35),inset 0 1px 0 rgba(255,255,255,.10)"></div>
    <div class="abs row" style="left:471px;top:410px;gap:14px;font:400 16.5px Inter;color:#d6cddc"><span style="display:flex;color:#eee">${ic(I.box, 22)}</span>Enter tracking ID</div>
    <div class="btn peach" style="left:817px;top:392px;width:192px;height:62px;border-radius:31px;font-size:16px;gap:14px">Track shipment ${ic(I.arrow, 17, 2)}</div>
    <div class="abs row" style="left:80px;top:853px;gap:11px;font:500 13px Inter;color:#efe8f2"><span style="display:flex">${ic(I.target, 20)}</span><div>North Pacific Ocean<div style="font:400 9.5px 'JetBrains Mono';letter-spacing:2.2px;color:#b9aec2;margin-top:3px">43° 13′ N · 152° 51′ W</div></div></div>
  </div>`;
}

/** Rasterise all three cards. Returns canvases. */
export async function buildCards() {
  const isLand = await loadLandMask();
  const globe = drawGlobe(isLand);
  const [dash, phone, land] = await Promise.all([
    htmlToCanvas(dashHTML(globe, drawDashBackdrop()), BASE_CSS, DASH.w, DASH.h, 1.5),
    htmlToCanvas(phoneHTML(drawPhoneMap(isLand)), BASE_CSS, PHONE.w, PHONE.h, 2),
    htmlToCanvas(landHTML(), BASE_CSS, LAND.w, LAND.h, 1.5),
  ]);
  return { dash, phone, land };
}
