// Shot D (47.9 → 49.1): the typed code block (JetBrains Mono, syntax colours) drawn per frame into a canvas texture.
// Characters wobble apart and fade when the block dissolves into the dashboard card.
import * as THREE from 'three';
import { clamp, lerp, hash, ease } from '../../core/util.js';
import { SYN } from './glyphs.js';

const K = 'kw', D = 'decl', T = 'type', I = 'ident', P = 'punct', S = 'str';
// [text, colourKey] tokens per line
export const CODE = [
  [['import', K], [' { ', P], ['Fleet', T], [', ', P], ['Voyage', T], [' } ', P], ['from', K], [' ', P], ["'meridian'", S]],
  [],
  [['const', D], [' route', I], [' = [', P], ["'SIN'", S], [', ', P], ["'RTM'", S], [']', P]],
  [['const', D], [' fleet', I], [' = ', P], ['await', D], [' ', P], ['Fleet', T], ['.', P], ['track', K], ['(route)', I]],
  [],
  [['render', K], ['(<>', P]],
  [['  <', P], ['Fleet.Overview', T], [' data', I], ['={fleet}', I], [' />', P]],
  [['  <', P], ['Voyage', T], [' id', I], ['=', P], ['"MRD-2841"', S], [' />', P]],
  [['</>)', P]],
];
const FONT_PX = 50.4, LINE_H = 66, PAD = 90;
export const BLOCK = { w: 1180 + PAD * 2, h: LINE_H * 9 + PAD * 2, pad: PAD, lineH: LINE_H, fontPx: FONT_PX };
const SS = 1.5; // supersampling of the canvas

// flatten into characters with typing order (line 0 appears whole; the rest is typed)
const CHARS = []; let typedIdx = 0;
CODE.forEach((line, li) => { let col = 0; for (const [txt, key] of line) for (const ch of txt) { CHARS.push({ ch, li, col, key, order: li === 0 ? -1 : typedIdx++ }); col++; } });
export const TYPED_TOTAL = typedIdx; // 138
// measured (frame → typed char count)
const TYPE_KEYS = [[1151, 0], [1152, 5], [1154, 22], [1156, 38], [1159, 64], [1161, 79], [1163, 98], [1165, 114], [1167, 129], [1168, 135], [1169, 138]];
function typedCount(f) {
  if (f <= TYPE_KEYS[0][0]) return 0;
  for (let i = 1; i < TYPE_KEYS.length; i++) if (f <= TYPE_KEYS[i][0]) { const [f0, c0] = TYPE_KEYS[i - 1], [f1, c1] = TYPE_KEYS[i]; return Math.round(lerp(c0, c1, (f - f0) / (f1 - f0))); }
  return TYPED_TOTAL;
}

export function makeTyped() {
  const cv = document.createElement('canvas'); cv.width = Math.round(BLOCK.w * SS); cv.height = Math.round(BLOCK.h * SS);
  const c = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.magFilter = THREE.LinearFilter;
  let cw = 0, lastKey = '';
  function draw(frame, t) {
    const key = String(frame); if (key === lastKey) return; lastKey = key;
    c.setTransform(SS, 0, 0, SS, 0, 0); c.clearRect(0, 0, BLOCK.w, BLOCK.h);
    c.font = `500 ${FONT_PX}px "JetBrains Mono"`; c.textBaseline = 'alphabetic';
    if (!cw) cw = c.measureText('M').width;
    const n = typedCount(frame);
    const line0 = clamp((frame - 1148.5) / 2.5);
    let caret = null;
    for (const q of CHARS) {
      let a = q.order < 0 ? line0 : (q.order < n ? 1 : 0);
      if (a <= 0) continue;
      let x = PAD + q.col * cw, y = PAD + q.li * LINE_H + LINE_H * 0.72;
      let col = SYN[q.key];
      // dissolve: letters lift off, wobble and fade (top lines first)
      const seed = q.li * 97.3 + q.col * 13.7;
      const t0 = 1168.2 + q.li * 0.62 + hash(seed) * 2.2;         // frame at which this glyph lets go
      const k = clamp((frame - t0) / 7.5);
      if (k > 0) {
        const e = ease.inOutQuad(k);
        const ang = hash(seed + 1) * 6.283, r = (18 + 70 * hash(seed + 2)) * e;
        x += Math.cos(ang) * r + Math.sin(frame * 0.9 + seed) * 5 * e; y += Math.sin(ang) * r * 0.8 - 26 * e * e + Math.cos(frame * 1.1 + seed) * 5 * e;
        a *= 1 - clamp((k - 0.45) / 0.55);
        const m = clamp(k * 1.6);                                   // tint toward lilac as the background goes dark
        col = mixHex(col, '#d6c8ff', m);
      }
      c.globalAlpha = a; c.fillStyle = col; c.fillText(q.ch, x, y);
      if (q.order >= 0 && q.order === n - 1) caret = [x + cw + 3, y];
    }
    // block caret
    c.globalAlpha = 1;
    if (frame >= 1151 && frame <= 1169) {
      if (!caret) { const first = CHARS.find((q) => q.order === 0); caret = [PAD, PAD + first.li * LINE_H + LINE_H * 0.72]; }
      c.fillStyle = '#2f6fea'; c.fillRect(caret[0], caret[1] - FONT_PX * 0.86, 4.5, FONT_PX * 1.08);
    }
    tex.needsUpdate = true;
  }
  return { tex, draw, canvas: cv };
}
function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t)), g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}
/** key-press times (s) for sound design */
export function codeKeyTimes() { const out = []; let prev = 0; for (let f = 1151; f <= 1169; f++) { const n = typedCount(f); if (n > prev) out.push(f / 24); prev = n; } return out; }
