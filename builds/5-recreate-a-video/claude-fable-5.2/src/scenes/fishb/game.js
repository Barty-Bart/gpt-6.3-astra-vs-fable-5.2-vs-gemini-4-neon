// fishb / pixel-art side-scroller ("make this a video game").
// A real 320×180 game frame is painted every film frame with integer-pixel fillRects and nearest-neighbour blits,
// then upscaled ×6 (and zoomed) by the scene shader. All art is generated procedurally here — no image assets.
import { rng, track, ease, clamp, lerp, hash2, smoothstep } from '../../core/util.js';

export const GW = 320, GH = 180;
const L = ease.linear;

// ------------------------------------------------------------------ choreography (measured from the reference)
// world scroll (game px). pillar #1 lives at world x = P1, pillar #2 at P2.
export const P1 = 600, P2 = 743;
export const scrollX = track([
  [79.5, 236], [80.25, 300, L], [80.75, 362, L], [81.0, 401, L], [81.25, 433, L], [81.5, 447, L], [81.75, 465, L], [82.0, 488, L], [82.25, 503, L],
  [82.5, 522, L], [82.75, 541, L], [83.0, 568, L], [83.21, 584, L], [83.71, 669, L], [83.92, 701, L], [84.04, 718, L], [84.17, 740, L],
  [84.6, 805, L], [85.0, 850, L], [85.6, 885, L], [86.5, 900, L],
]);
// fish centre in game-screen px
export const fishPos = track([
  [79.5, [93, 107]], [80.5, [93, 107], L], [80.75, [95, 106], L], [81.0, [90, 108]], [81.25, [92, 100]], [81.5, [96, 94]], [81.75, [101, 87]], [82.08, [118, 77]],
  [82.33, [115, 72]], [82.83, [118, 72]], [83.08, [115, 79]], [83.33, [110, 83]], [83.58, [101, 93]], [83.79, [96, 103]], [84.04, [99, 110]],
  [84.29, [110, 99]], [84.5, [123, 88]], [84.67, [133, 74]], [84.88, [150, 56]], [85.04, [154, 50]], [85.3, [156, 48]],
]);
// camera zoom on the game image and where (normalised screen) the fish sits while zoomed
export const zoom = track([
  [80.1, 3.7], [80.17, 3.6, L], [80.25, 3.25, L], [80.33, 2.6, L], [80.42, 2.2, L], [80.5, 1.87, L], [80.58, 1.55, L], [80.67, 1.35, L], [80.75, 1.2, L],
  [80.88, 1.08, L], [81.0, 1.0, L], [84.75, 1.0, L], [84.88, 1.08, L], [84.96, 1.2, L], [85.04, 1.3, L], [85.12, 1.45, L], [85.17, 1.6, L], [85.21, 1.85, L],
  [85.25, 2.1, L], [85.29, 2.7, L], [85.33, 3.2, L], [85.38, 3.5, L], [85.42, 3.85, L], [85.5, 4.0, L],
]);
const anchorIn = track([
  [79.9, [0.435, 0.54]], [80.25, [0.435, 0.537], L], [80.33, [0.415, 0.54], L], [80.42, [0.40, 0.535], L], [80.5, [0.36, 0.54], L], [80.58, [0.34, 0.565], L],
  [80.67, [0.31, 0.57], L], [80.75, [0.30, 0.59], L], [80.88, [0.29, 0.60], L], [81.0, [90 / GW, 108 / GH], L],
]);
const anchorOut = track([
  [84.75, [139.1 / GW, 67.2 / GH]], [84.88, [0.47, 0.31], L], [85.04, [0.48, 0.28], L], [85.12, [0.49, 0.30], L], [85.21, [0.515, 0.34], L], [85.25, [0.485, 0.41], L],
  [85.29, [0.455, 0.49], L], [85.33, [0.45, 0.49], L], [85.38, [0.436, 0.49], L], [85.42, [0.42, 0.50], L], [85.5, [0.41, 0.50], L],
]);
export function fishAnchor(t) {
  if (t < 81.0) return anchorIn(t);
  if (t > 84.75) return anchorOut(t);
  const p = fishPos(t); return [p[0] / GW, p[1] / GH];
}
export const fishTilt = track([[84.3, 0], [84.6, -0.38], [85.21, -0.44], [85.29, -0.09], [85.33, 0]]);
// coin pickups → counter
const PICKUPS = [80.45, 80.82, 81.3, 81.8, 82.27, 82.65, 83.15, 83.65, 84.1, 84.52];
// A-button "pressed" windows and joystick thumb offsets
const A_PRESS = [[80.84, 81.06], [81.32, 81.68], [82.15, 82.52], [84.0, 84.4], [84.52, 85.2]];
const thumb = track([
  [80.0, [3, -9]], [80.6, [5, -8]], [81.0, [-1, -9]], [81.5, [3, -9]], [82.2, [6, -7]], [82.6, [7, -2]], [82.9, [5, 3]], [83.3, [1, 7]], [83.7, [1, 9]],
  [84.0, [6, 5]], [84.2, [3, -8]], [84.6, [2, -10]], [85.3, [2, -10]],
]);
const DASH = [[80.6, 81.05], [82.2, 82.55], [84.15, 84.5]];

// ------------------------------------------------------------------ tiny pixel helpers
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; return [c, g]; };
const R = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w | 0, h | 0); };
function bitmap(g, x, y, rows, pal) { for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) { const c = pal[rows[j][i]]; if (c) R(g, x + i, y + j, 1, 1, c); } }
function ellipse(g, cx, cy, rx, ry, col, test = null) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry; if (dx * dx + dy * dy <= 1 && (!test || test(x, y))) R(g, x, y, 1, 1, typeof col === 'function' ? col(x, y) : col); } }
function ring(g, cx, cy, r, col, th = 1) { for (let y = Math.floor(cy - r - 1); y <= cy + r + 1; y++) for (let x = Math.floor(cx - r - 1); x <= cx + r + 1; x++) { const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy); if (d <= r && d > r - th) R(g, x, y, 1, 1, col); } }

// ------------------------------------------------------------------ palettes
const BG = ['#d6ee74', '#b9e86c', '#93dd6c', '#6dd27c', '#47c586', '#30b588', '#27a386', '#1f8f7f'];
const ST = { out: '#0c2530', dk: '#143a40', md: '#1e5053', lt: '#2b6c69', hi: '#3c8a80', in: '#0f2e36' };
const MOSS = ['#c2ea4a', '#9ad83c', '#6cbf36', '#3f9a3c', '#2a7740'];

let bgC, farA, farB, ruins, fore, fishFrames, coinFrames, digitC, WLEN = 1500;

// ------------------------------------------------------------------ static layer painters
function paintBG() {
  const [c, g] = mk(GW, GH); const img = g.createImageData(GW, GH); const d = img.data;
  const pal = BG.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]);
  const n2 = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy; const a = hash2(ix, iy), b = hash2(ix + 1, iy), c2 = hash2(ix, iy + 1), d2 = hash2(ix + 1, iy + 1); const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy); return lerp(lerp(a, b, ux), lerp(c2, d2, ux), uy); };
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    // base: bright yellow-green upper-left → teal lower-right
    let v = 0.16 + 0.60 * (y / GH) + 0.36 * (x / GW) - 0.22 * Math.exp(-((x - 60) ** 2 + (y + 10) ** 2) / 9000);
    // diagonal light shafts (down-right, ~57°) in chunky painterly strokes
    const s = x - y * 0.62;
    const shaft = n2(s * 0.035, 3.3) * 0.7 + n2(s * 0.09, 9.1) * 0.3;
    const stroke = n2(s * 0.16 + 5, (x * 0.62 + y) * 0.022) * 0.16;
    v -= (smoothstep(0.40, 0.72, shaft) * 0.50 + stroke - 0.08) * (1.1 - 0.55 * (y / GH));
    v += (hash2(Math.floor(x / 2) + 7, Math.floor(y / 2)) - 0.5) * 0.035; // slight dither on band edges
    const k = clamp(Math.floor(clamp(v) * pal.length), 0, pal.length - 1), p = pal[k], o = (y * GW + x) * 4;
    d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); return c;
}
function paintFar(seed, colA, colB, story) {
  // a ruined two-storey arcade silhouette, tileable strip 448 px wide
  const [c, g] = mk(448, GH); const r = rng(seed);
  const bay = 32;
  for (let s = 0; s < story.length; s++) {
    const [yTop, yBot] = story[s];
    R(g, 0, yTop, 448, 3, colB); R(g, 0, yTop + 3, 448, 2, colA); R(g, 0, yTop - 2, 448, 1, colA);
    for (let x = 0; x < 448; x += bay) {
      const broken = r() < 0.12;
      R(g, x + 2, yTop + 5, 6, yBot - yTop - 5, colA); R(g, x + 3, yTop + 5, 2, yBot - yTop - 5, colB); // column
      R(g, x, yTop + 5, 10, 2, colB); R(g, x, yBot - 3, 10, 3, colB);
      if (broken) continue;
      const cx = x + 5 + bay / 2, rad = (bay - 10) / 2;
      for (let yy = 0; yy < rad + 6; yy++) for (let xx = x + 8; xx < x + bay + 2; xx++) { // spandrel above an arch
        const dx = xx + 0.5 - cx, dy = yTop + 5 + rad + 6 - (yTop + 5 + yy) ; if (dx * dx + dy * dy > rad * rad || dy < 0) { if (yy < rad + 6 && (dy > 0)) R(g, xx, yTop + 5 + yy, 1, 1, colA); }
      }
    }
  }
  return c;
}
function block(g, x, y, w, h, r, carved = false) {
  R(g, x, y, w, h, ST.out); R(g, x + 1, y + 1, w - 2, h - 2, ST.md);
  R(g, x + 1, y + 1, w - 2, 1, ST.lt); R(g, x + 1, y + 1, 1, h - 2, ST.lt); R(g, x + 1, y + h - 2, w - 2, 1, ST.dk); R(g, x + w - 2, y + 1, 1, h - 2, ST.dk);
  for (let k = 0; k < (w * h) / 22; k++) R(g, x + 2 + r.int(0, w - 5), y + 2 + r.int(0, h - 5), r.int(1, 2), 1, r() < 0.5 ? ST.dk : ST.lt);
  if (carved && w >= 12 && h >= 12) { const m = Math.min(w, h), cx = x + (w >> 1), cy = y + (h >> 1); for (let q = 0; q < 3; q++) { const s = m - 4 - q * 4; if (s < 2) break; R(g, cx - (s >> 1), cy - (s >> 1), s, s, q % 2 ? ST.md : ST.in); if (q === 1) R(g, cx - (s >> 1), cy - (s >> 1), s, 1, ST.hi); } }
}
function moss(g, x0, x1, y, r, hang = 0) {
  for (let x = x0; x < x1; x++) {
    const up = 1 + ((hash2(x * 1.3, y) * 4) | 0) + (hash2((x >> 2), y + 3) * 3 | 0);
    for (let k = 0; k < up; k++) R(g, x, y - 1 - k, 1, 1, MOSS[k >= up - 1 ? 0 : k >= up - 3 ? 1 : 2]);
    const dn = 2 + ((hash2(x * 0.7, y + 9) * (5 + hang)) | 0);
    for (let k = 0; k < dn; k++) if (hash2(x, y + k * 3.1) > 0.25 + k * 0.07) R(g, x, y + k, 1, 1, MOSS[k < 2 ? 1 : k < 4 ? 2 : 3 + (k > 6 ? 1 : 0)]);
  }
}
function vines(g, x, y, w, len, r) { // hanging triangular curtain of dithered vine pixels
  for (let i = 0; i < w; i++) { const h = len * (1 - Math.abs((i + 0.5) / w - 0.5) * 1.6) * (0.6 + 0.4 * hash2(x + i, 7)); for (let k = 0; k < h; k++) if (hash2(x + i * 1.7, y + k * 2.3) > 0.28) R(g, x + i, y + k, 1, 1, MOSS[k < 2 ? 2 : hash2(i, k) > 0.6 ? 1 : k > h - 3 ? 3 : 2]); }
}
function pillar(g, x, yTop, yBot, r) {
  const w = 13;
  for (let y = yTop; y < yBot; y += 14) { R(g, x - 6, y, w, 14, ST.out); R(g, x - 5, y, w - 2, 13, ST.md); R(g, x - 5, y, 2, 13, ST.lt); R(g, x + 4, y, 2, 13, ST.dk); R(g, x - 5, y + 12, w - 2, 1, ST.dk);
    for (let k = 0; k < 9; k++) R(g, x - 3 + r.int(0, 6), y + 1 + r.int(0, 10), r.int(1, 2), r.int(1, 2), ST.dk); }
  block(g, x - 11, yTop - 2, 23, 9, r); block(g, x - 8, yTop + 7, 17, 5, r); // capital
  moss(g, x - 9, x + 10, yTop - 2, r, 4);
}
function paintRuins() {
  const [c, g] = mk(WLEN, GH); const r = rng(5);
  const ruin = (xa, xb, peakY, baseStep) => {
    // stepped mossy mound of blocks between xa..xb with arched openings at the bottom
    const steps = [];
    for (let x = xa; x < xb; x += 16) { const u = (x + 8 - (xa + xb) / 2) / ((xb - xa) / 2); const top = Math.round(peakY + Math.abs(u) ** 1.2 * baseStep / 7) * 1; steps.push([x, Math.round((peakY + Math.pow(Math.abs(u), 1.3) * baseStep) / 7) * 7]); }
    for (const [x, top] of steps) { let y = top; let row = 0; while (y < GH) { const h = row === 0 ? 14 : 11; block(g, x, y, 16, h, r, row === 0 || (row === 2 && r() < 0.6)); y += h; row++; } }
    // arches
    const n = Math.max(1, Math.round((xb - xa) / 56));
    for (let k = 0; k < n; k++) {
      const cx = xa + (xb - xa) * (k + 0.5) / n, rad = k === (n >> 1) ? 19 : 14, top = GH - 46 - (k === (n >> 1) ? 8 : 0);
      for (let y = top; y < GH; y++) for (let x = Math.floor(cx - rad - 2); x <= cx + rad + 2; x++) {
        const dy = Math.min(0, y - (top + rad)), dx = x + 0.5 - cx, d = Math.hypot(dx, dy);
        if (d < rad) R(g, x, y, 1, 1, hash2(x >> 2, y >> 2) > 0.5 ? '#1c5a4c' : '#17503f'); else if (d < rad + 2) R(g, x, y, 1, 1, d < rad + 1 ? ST.out : ST.lt);
      }
      // weeds inside the opening
      for (let s = 0; s < 3; s++) { const bx = cx - rad + 5 + s * (rad - 2) * 0.8; for (let k2 = 0; k2 < 16 + s * 3; k2++) R(g, bx + Math.round(Math.sin(k2 * 0.35 + s) * 2.5), GH - 1 - k2, 2, 1, s % 2 ? '#5aa33a' : '#86b63a'); }
      // columns flanking
      for (const sx of [-rad - 6, rad + 3]) { R(g, cx + sx, top + 6, 5, GH, ST.out); R(g, cx + sx + 1, top + 7, 3, GH, ST.md); R(g, cx + sx + 1, top + 7, 1, GH, ST.hi); R(g, cx + sx - 2, top + 3, 9, 4, ST.out); R(g, cx + sx - 1, top + 4, 7, 2, ST.lt); }
    }
    for (const [x, top] of steps) moss(g, x, x + 16, top, r, 6);
  };
  const lintel = (xa, xb) => {
    for (let x = xa; x < xb; x += 18) { const rows = 1 + (hash2(x, 3) > 0.35 ? 1 : 0) + (hash2(x, 8) > 0.75 ? 1 : 0); for (let k = 0; k < rows; k++) block(g, x + (k % 2 ? 6 : 0), k * 10 - 3, 18, 11, r, false); }
    for (let x = xa + 10; x < xb - 16; x += 34 + ((hash2(x, 1) * 20) | 0)) { moss(g, x, x + 22, 8 + ((hash2(x, 5) * 10) | 0), r, 8); vines(g, x + 2, 14, 18 + ((hash2(x, 2) * 10) | 0), 22 + hash2(x, 4) * 16, r); }
  };
  // early ceiling fragment, main temple span with two pillars, later fragment
  lintel(430, 490);
  lintel(P1 - 62, P2 + 110);
  block(g, P1 + 62, -2, 20, 22, r, true);
  pillar(g, P1, 24, 110, r); pillar(g, P2, 24, 112, r);
  ruin(P1 - 44, P2 + 52, 93, 26);
  return c;
}
function paintFore() {
  const [c, g] = mk(WLEN + 400, GH); const r = rng(9);
  const coral = (x, y, col, col2, s) => { // Y-branching coral
    const br = (bx, by, len, dir, d) => { for (let k = 0; k < len; k++) { const px = bx + Math.round(dir * k * 0.55), py = by - k; R(g, px, py, d > 2 ? 1 : 2, 1, k % 4 === 3 ? col2 : col); if (d < 2) R(g, px + 2, py, 1, 1, col2); } if (d < 3 && len > 3) { br(bx + Math.round(dir * len * 0.55), by - len, len * 0.7, dir - 0.9, d + 1); br(bx + Math.round(dir * len * 0.55), by - len, len * 0.75, dir + 0.9, d + 1); } };
    br(x, y, 7 * s, 0, 0); br(x - 3, y, 5 * s, -0.8, 1); br(x + 3, y, 5 * s, 0.8, 1);
  };
  const weed = (x, y, h, lean) => { for (let k = 0; k < h; k++) { const w = Math.max(1, Math.round(4 * (1 - k / h) + 1)); const px = x + Math.round(Math.sin(k * 0.16 + lean) * 3 + lean * k * 0.28); R(g, px, y - k, w, 1, k % 5 === 0 ? '#74c436' : '#a9e23c'); R(g, px + w - 1, y - k, 1, 1, '#5fae35'); } };
  for (let x = 0; x < WLEN + 400; ) {
    const w = r.int(26, 54), h = r.int(16, 34), isRuinZone = false;
    // mossy boulder
    ellipse(g, x + w / 2, GH + 2, w / 2 + 3, h, (px, py) => { const lightTop = py < GH + 2 - h * 0.55 + Math.sin(px * 0.4) * 2; const n = hash2(px >> 1, py >> 1); return lightTop ? (n > 0.8 ? '#b9e04a' : '#8fc23a') : n > 0.86 ? '#2a5f33' : '#5f9a33'; });
    for (let k = 0; k < 7; k++) { const sx = x + r.int(4, w - 4), sy = GH - r.int(2, h - 4); R(g, sx, sy, r.int(2, 4), r.int(1, 3), '#22503a'); }
    ring(g, x + w / 2, GH + 2, 0, '#000');
    if (r() < 0.55) weed(x + r.int(0, w), GH - h * 0.5, r.int(18, 44), r.range(-0.6, 0.6));
    if (r() < 0.6) coral(x + r.int(4, w), GH - h * 0.6, r() < 0.7 ? '#e8497f' : '#39c6c9', r() < 0.7 ? '#b32a6a' : '#1f8fa5', r.range(0.8, 1.5));
    if (r() < 0.3) weed(x + r.int(0, w), GH - 3, r.int(12, 26), r.range(-0.5, 0.5));
    x += w - r.int(4, 12);
  }
  return c;
}

// ------------------------------------------------------------------ sprites
function paintFish(frame) {
  const W = 36, H = 26; const [c, g] = mk(W, H);
  const col = new Array(W * H).fill(null);
  const set = (x, y, v) => { if (x >= 0 && y >= 0 && x < W && y < H) col[y * W + x] = v; };
  const wag = frame ? 1 : -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const px = x + 0.5, py = y + 0.5; let v = null;
    // tail fan
    const tx = (12 - px) / 11, tyc = 13 + wag * tx * 1.5; // 0 at peduncle → 1 at tip
    if (tx > 0 && tx <= 1 && Math.abs(py - tyc) < 2.2 + tx * 8.2 - Math.max(0, tx - 0.8) * 16 * Math.abs(py - tyc) / 9) {
      const ray = Math.abs(Math.round((py - tyc) / (0.8 + tx * 2.2)));
      v = tx > 0.86 ? '#fdeccf' : ray % 2 ? '#f9a43a' : '#f1701f'; if (py - tyc > 3 + tx * 3) v = '#d9502a';
    }
    // body
    const bx = (px - 22) / 12, by = (py - 13) / 10;
    if (bx * bx + by * by <= 1) {
      v = '#f1701f';
      if (by < -0.45 + Math.sin(px * 0.9) * 0.06) v = '#f9a43a';
      if (by > 0.42) v = '#cf3d2b'; if (by > 0.72) v = '#a92a30';
      if (bx > 0.05 && bx < 0.62 && by > 0.5 && by < 0.86) v = '#eb93a8';
      const band = px - (py - 13) * 0.22; // white head band
      if (band > 13.6 && band < 20.4) { v = by > 0.35 ? '#ecd2c4' : '#fff8f0'; if (band < 14.5 || band > 19.5) v = '#3a1024'; }
      if (bx > 0.45 && by < 0.4 && by > -0.6) v = '#f58d2c'; if (bx > 0.3 && by <= -0.35) v = '#fbb649';
      // pectoral fin
      const fx = (px - 17.5) / 4.2, fy = (py - 17) / 2.8; if (fx * fx + fy * fy < 1) v = fx * fx + fy * fy > 0.55 ? '#3a1024' : '#fbaa3c';
      // eye
      const ed = Math.hypot(px - 27.5, py - 10.5);
      if (ed < 4.6) v = '#3a1024'; if (ed < 3.7) v = '#ffffff'; if (ed < 2.7) v = '#7c1838'; if (ed < 1.6) v = '#21061a';
      if (x === 26 && y === 9) v = '#ffffff';
      if ((x === 32 && y === 15) || (x === 31 && y === 16) || (x === 30 && y === 16)) v = '#3a1024'; // mouth
    }
    // dorsal spikes
    if (v === null && py < 5 && px > 15 && px < 28 && py > 3.2 - ((x % 3) === 1 ? 1.6 : 0) - (1 - Math.abs(px - 21.5) / 7) * 1.5) v = '#f1701f';
    set(x, y, v);
  }
  // outline pass
  const out = col.slice();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!col[y * W + x]) { const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < W && Y < H && col[Y * W + X]; }); if (nb) out[y * W + x] = '#3a0f24'; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (out[y * W + x]) R(g, x, y, 1, 1, out[y * W + x]);
  return c;
}
function paintCoin(wHalf) {
  const [c, g] = mk(9, 12);
  ellipse(g, 4.5, 6, wHalf + 1, 6, '#7a1b33'); ellipse(g, 4.5, 6, Math.max(0.5, wHalf), 5, '#f6b62d');
  if (wHalf >= 2) { ellipse(g, 4.5, 7.2, wHalf - 0.6, 3.6, '#ee8d27'); ellipse(g, 4.5, 5.2, wHalf - 0.8, 3.4, '#f9c838'); R(g, 4, 3, 1, 5, '#fff0a0'); R(g, 3, 2, 2, 1, '#fff6c8'); }
  else R(g, 4, 2, 1, 8, '#ffe37a');
  return c;
}
const SEG = { a: [1, 0, 5, 2], b: [5, 1, 2, 5], c: [5, 6, 2, 5], d: [1, 10, 5, 2], e: [0, 6, 2, 5], f: [0, 1, 2, 5], g: [1, 5, 5, 2] };
const DIG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abfgcd'];
function paintDigits() {
  const [c, g] = mk(110, 14);
  for (let n = 0; n < 10; n++) { const ox = n * 11 + 1;
    for (const s of DIG[n]) { const [x, y, w, h] = SEG[s]; R(g, ox + x - 1, y, w + 2, h + 2, '#4a1838'); }
    for (const s of DIG[n]) { const [x, y, w, h] = SEG[s]; R(g, ox + x, y + 1, w, h, y + 1 > 6 ? '#f2bcd4' : '#fff6fa'); }
    if (n === 0) { R(g, ox + 3, 6, 1, 2, '#f2bcd4'); } }
  return c;
}
const HEART = ['..ooo...ooo..', '.oHHPo.oPPPo.', 'oHHPPPoPPPPPo', 'oHPPPPPPPPPPo', 'oPPPPPPPPPPPo', '.oPPPPPPPPSo.', '..oPPPPPPSo..', '...oPPPPSo...', '....oPPSo....', '.....oSo.....', '......o......'];
const HPAL = { o: '#5a1233', P: '#ef3b63', H: '#ff9db2', S: '#bb1f4c' };
const ALET = ['.#####.', '##...##', '##...##', '##...##', '#######', '##...##', '##...##', '##...##', '##...##'];

export function initGame() {
  bgC = paintBG();
  farA = paintFar(3, '#46bd8a', '#66cc90', [[26, 84], [84, 150]]);
  farB = paintFar(4, '#27a184', '#33b089', [[52, 122], [122, 200]]);
  ruins = paintRuins(); fore = paintFore();
  fishFrames = [paintFish(0), paintFish(1)];
  coinFrames = [4, 3, 2, 0.6, 2, 3].map(paintCoin);
  digitC = paintDigits();
}

// coins: one per pickup, placed so the fish reaches it exactly at the pickup time, plus decorative rows
const COINS = [];
function buildCoins() {
  if (COINS.length) return;
  for (const tp of PICKUPS) { const p = fishPos(tp); COINS.push({ x: scrollX(tp) + p[0] + 15, y: p[1], tp }); }
  const r = rng(21);
  for (let k = 0; k < 7; k++) COINS.push({ x: 470 + k * 97 + r.int(0, 30), y: 58 + r.int(0, 2) * 9 + (k % 3) * 5, tp: 1e9 });
}

// ------------------------------------------------------------------ per-frame painter
export function drawGame(g, t) {
  buildCoins();
  g.imageSmoothingEnabled = false;
  const tq = Math.floor(t * 24 + 1e-4) / 24; // the game itself ticks on film frames
  const sx = Math.round(scrollX(t));
  g.drawImage(bgC, 0, 0);
  // far arcades (slow parallax), tinted into the haze
  g.globalAlpha = 0.34; let o = -(Math.round(sx * 0.12) % 448); g.drawImage(farA, o, 0); g.drawImage(farA, o + 448, 0);
  g.globalAlpha = 0.5; o = -(Math.round(sx * 0.3) % 448); g.drawImage(farB, o, 0); g.drawImage(farB, o + 448, 0);
  g.globalAlpha = 1;
  // tiny background fish + rising bubbles
  const r = rng(31);
  for (let k = 0; k < 14; k++) { const bx = ((r() * 700 - sx * 0.22 - tq * (4 + r() * 6)) % 380 + 380) % 380 - 30, by = 20 + r() * 110; R(g, bx, by, 6, 2, '#1f8f7f'); R(g, bx + 1, by - 1, 3, 4, '#1f8f7f'); R(g, bx + 6, by - 1, 2, 4, '#1f8f7f'); R(g, bx + 1, by, 1, 1, '#7ad695'); }
  for (let k = 0; k < 22; k++) { const sp = 6 + r() * 10, bx = ((r() * 900 - sx * 0.6) % 360 + 360) % 360 - 20, by = ((r() * 200 - tq * sp) % 200 + 200) % 200 - 10, s = r() < 0.3 ? 4 : r() < 0.5 ? 2 : 1;
    if (s === 1) R(g, bx, by, 1, 1, '#d9fff0'); else { R(g, bx, by, s, s, '#9ff3e0'); R(g, bx + 1, by + 1, s - 2, s - 2, s === 4 ? '#47c586' : '#9ff3e0'); if (s === 4) R(g, bx + 1, by + 1, 1, 1, '#ffffff'); } }
  // temple ruins (1:1 parallax)
  g.drawImage(ruins, sx, 0, GW, GH, 0, 0, GW, GH);
  // coins
  for (const c of COINS) { const x = Math.round(c.x - sx), dt = t - c.tp; if (x < -12 || x > GW + 4) continue;
    if (dt < 0) g.drawImage(coinFrames[(Math.floor(tq * 10) + ((c.x | 0) % 3)) % 6], x - 4, Math.round(c.y - 6 + Math.sin(tq * 5 + c.x) * 0.8));
    else if (dt < 0.4) { // pickup sparkle: four-point stars flying outward
      for (let k = 0; k < 5; k++) { const a = k * 1.256 + c.x, rr = 4 + dt * 34, px = x + Math.cos(a) * rr, py = c.y + Math.sin(a) * rr * 0.8 - dt * 6; const col = k % 2 ? '#fff6c8' : '#ffd23c'; R(g, px - 1, py, 3, 1, col); R(g, px, py - 1, 1, 3, col); } } }
  // fish trail: bubbles, dash chevrons
  const fp = fishPos(t), fxp = fp[0], fyp = fp[1];
  for (let k = 0; k < 26; k++) { const age = ((tq * 2.4 + k * 0.137) % 1 + 1) % 1, te = tq - age / 2.4; const ep = fishPos(te), ex = ep[0] - (scrollX(t) - scrollX(te)) - 17, ey = ep[1] + ((k * 7) % 9) - 4 - age * 9;
    const s = 2 + (k % 3), col = k % 4 === 0 ? '#e8fff6' : '#b5f5e4'; if (ex < -6) continue; g.globalAlpha = 1 - age * 0.7; R(g, ex, ey, s, 1, col); R(g, ex, ey + s - 1, s, 1, col); R(g, ex, ey, 1, s, col); R(g, ex + s - 1, ey, 1, s, col); }
  g.globalAlpha = 1;
  const dash = DASH.some(([a, b]) => t >= a && t < b);
  if (dash) for (let k = 0; k < 3; k++) { const cx = fxp - 24 - k * 6 - (Math.floor(tq * 12) % 2), cy = fyp + 2; const col = k === 0 ? '#ffffff' : k === 1 ? '#b5f5e4' : '#6fd9c8'; for (let j = -3; j <= 3; j++) R(g, cx + 3 - Math.abs(j), cy + j, 2, 1, col); }
  // the fish (nearest-neighbour rotated when it noses up for the hand-off)
  const spr = fishFrames[Math.floor(tq * 8) % 2], tilt = fishTilt(t), bob = Math.round(Math.sin(tq * 9) * 0.6);
  g.save(); g.translate(Math.round(fxp), Math.round(fyp + bob)); if (Math.abs(tilt) > 0.01) g.rotate(tilt); g.drawImage(spr, -18, -13); g.restore();
  // foreground boulders / coral / weed (slightly faster parallax)
  const fo = Math.round(sx * 1.22) % (WLEN + 400 - GW);
  g.drawImage(fore, fo, 0, GW, GH, 0, 0, GW, GH);
  drawHUD(g, t, tq);
}

function drawHUD(g, t, tq) {
  for (let k = 0; k < 3; k++) bitmap(g, 11 + k * 16, 9, HEART, HPAL);
  // coin counter
  const n = PICKUPS.filter((p) => t >= p).length;
  g.globalAlpha = 0.5; R(g, 258, 8, 55, 17, '#12403f'); g.globalAlpha = 1;
  const sincePick = Math.min(...PICKUPS.filter((p) => t >= p).map((p) => t - p), 9);
  g.drawImage(coinFrames[sincePick < 0.5 ? (Math.floor(sincePick * 16) % 6) : 0], 262, 10 + (sincePick < 0.12 ? -1 : 0));
  const s = String(n).padStart(3, '0'); for (let k = 0; k < 3; k++) g.drawImage(digitC, +s[k] * 11, 0, 11, 14, 277 + k * 11, 9, 11, 14);
  // virtual joystick
  const jx = 37, jy = 133;
  g.globalAlpha = 0.32; ellipse(g, jx, jy, 23, 23, '#0c3a3a'); g.globalAlpha = 1;
  ring(g, jx, jy, 24.5, '#7fe9e0'); g.globalAlpha = 0.6; ring(g, jx, jy, 22, '#e6fffb'); g.globalAlpha = 1;
  for (let j = -2; j <= 2; j++) { R(g, jx - 20 + Math.abs(j), jy + j, 1, 1, '#ffffff'); R(g, jx + 19 - Math.abs(j), jy + j, 1, 1, '#ffffff'); R(g, jx + j, jy + 19 - Math.abs(j), 1, 1, '#ffffff'); }
  R(g, jx - 1, jy - 25, 2, 2, '#ffd23c');
  const th = thumb(t), bx = jx + Math.round(th[0]), by = jy + Math.round(th[1]);
  g.globalAlpha = 0.45; ellipse(g, jx + th[0] * 0.3, jy + 6, 12, 5, '#50641e'); g.globalAlpha = 1;
  ellipse(g, bx, by, 8, 8, '#f2fbff'); ellipse(g, bx, by, 7, 7, '#3fa9ee'); ellipse(g, bx, by + 2, 6, 5, '#2b7fd6'); ellipse(g, bx - 1, by - 2, 5, 4, '#7fd4fb'); ellipse(g, bx - 2, by - 3, 2.5, 2, '#e9fbff');
  // A button
  const ax = 286, ay = 137, pressed = A_PRESS.some(([a, b]) => t >= a && t < b), dy = pressed ? 1 : 0;
  g.globalAlpha = 0.3; ellipse(g, ax, ay, 20, 20, '#0c3a3a'); g.globalAlpha = 1;
  ring(g, ax, ay, 20.5, '#ffffff');
  ellipse(g, ax, ay + 3, 16, 16, '#7b1a38');
  ellipse(g, ax, ay + dy, 16, 16, pressed ? '#b3202d' : '#f08c1e'); ellipse(g, ax, ay - 2 + dy, 14.5, 13.5, pressed ? '#ea3a2a' : '#f7c531');
  R(g, ax - 9, ay - 11 + dy, 3, 1, pressed ? '#ff9a8a' : '#fff6c8');
  for (let j = 0; j < ALET.length; j++) for (let i = 0; i < 7; i++) if (ALET[j][i] === '#') R(g, ax - 5 + i * 1.5, ay - 8 + j * 1.5 + dy, 2, 2, pressed ? '#5a0f2a' : '#7b1a38');
}
