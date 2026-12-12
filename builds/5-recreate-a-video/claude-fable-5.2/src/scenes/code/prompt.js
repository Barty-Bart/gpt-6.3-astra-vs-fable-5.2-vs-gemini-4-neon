// Shot A (43.2 → 46.25): white screen, blinking caret, capsule prompt grows, sentence is typed, "send" collapses it.
// Crisp DOM typography in the scene overlay.
import { clamp, lerp, ease, track } from '../../core/util.js';

export const PROMPT_TEXT = 'Rebuild our platform. Give us a completely new look.';
const FPS = 24;
// measured (frame → number of typed characters)
const TYPED = [[1057, 0], [1058, 2], [1059, 4], [1061, 7], [1063, 9], [1065, 12], [1067, 15], [1069, 19], [1071, 21], [1074, 21], [1075, 23], [1076, 25], [1078, 27],
  [1080, 30], [1082, 32], [1084, 35], [1086, 38], [1088, 41], [1090, 43], [1091, 45], [1093, 47], [1095, 50], [1097, 52]];
function typedCount(frame) {
  if (frame <= TYPED[0][0]) return 0;
  for (let i = 1; i < TYPED.length; i++) if (frame <= TYPED[i][0]) { const [f0, c0] = TYPED[i - 1], [f1, c1] = TYPED[i]; return Math.round(lerp(c0, c1, (frame - f0) / (f1 - f0))); }
  return PROMPT_TEXT.length;
}
/** key-press times (seconds) — exported for the sound designer */
export function keyTimes() { const out = []; let prev = 0; for (let f = 1057; f <= 1097; f++) { const c = typedCount(f); if (c > prev) out.push(f / FPS); prev = c; } return out; }

const PILL = { cx: 959, cy: 539.5, w: 1262, h: 133 };
const pillW = track([[1051, 0], [1052, 336, ease.linear], [1053, 600, ease.linear], [1054, 840, ease.linear], [1055, 1040, ease.linear], [1056, 1200, ease.linear], [1057, 1250, ease.linear], [1058, PILL.w, ease.linear]]);

let root, pill, textEl, caret, send, measure;
export function initPrompt(ctx) {
  root = document.createElement('div');
  root.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;';
  root.innerHTML = `
    <div id="cp-pill" style="position:absolute;background:#fff;border:1.5px solid #e6e6ea;box-shadow:0 14px 46px rgba(86,84,110,.17),0 2px 6px rgba(86,84,110,.06);overflow:hidden;"></div>
    <div id="cp-text" style="position:absolute;left:378px;top:${556 - 46}px;height:60px;line-height:60px;font:400 46.5px/60px Inter;letter-spacing:-0.35px;color:#1a1a1c;white-space:pre;-webkit-font-smoothing:antialiased;"></div>
    <div id="cp-caret" style="position:absolute;width:3px;height:52px;background:#2a2a2e;border-radius:1px;"></div>
    <div id="cp-send" style="position:absolute;left:${1526 - 45}px;top:${540 - 45}px;width:90px;height:90px;border-radius:50%;background:#17191c;">
      <svg width="90" height="90" viewBox="0 0 90 90" style="position:absolute;left:0;top:0"><path d="M45 63 V28 M30.5 42.5 L45 28 L59.5 42.5" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </div>
    <span id="cp-measure" style="position:absolute;visibility:hidden;white-space:pre;font:400 46.5px/60px Inter;letter-spacing:-0.35px;"></span>`;
  ctx.overlay.appendChild(root);
  pill = root.querySelector('#cp-pill'); textEl = root.querySelector('#cp-text'); caret = root.querySelector('#cp-caret'); send = root.querySelector('#cp-send'); measure = root.querySelector('#cp-measure');
}

export function updatePrompt(ctx, t, frame) {
  if (frame > 1109 || frame < 1037) { root.style.display = 'none'; return; }
  root.style.display = 'block';
  root.style.filter = 'none'; root.style.transform = 'none'; root.style.opacity = '1';
  // capsule
  const w = pillW(frame);
  pill.style.display = w > 0 ? 'block' : 'none';
  pill.style.left = `${PILL.cx - w / 2}px`; pill.style.top = `${PILL.cy - PILL.h / 2}px`; pill.style.width = `${w}px`; pill.style.height = `${PILL.h}px`; pill.style.borderRadius = `${PILL.h / 2}px`;
  pill.style.opacity = String(clamp((frame - 1051) / 1.5));
  // text
  const n = typedCount(frame);
  const str = PROMPT_TEXT.slice(0, n);
  textEl.textContent = str;
  measure.textContent = str;
  const tw = n ? measure.getBoundingClientRect().width : 0;
  // caret: alone at centre, then riding the pill's inner-left edge, then after the text
  let cx, vis = true;
  if (frame < 1052) { cx = 959; vis = frame >= 1039 && !(frame >= 1047 && frame <= 1049); caret.style.opacity = frame === 1046 ? '0.12' : '1'; }
  else { caret.style.opacity = '1'; const edge = Math.max(PILL.cx - w / 2 + 50, 376); cx = Math.min(edge, 959) + (n ? 0 : 0); if (frame >= 1058) cx = 378 + tw + 3; else cx = lerp(959, 376, clamp((frame - 1051) / 5)); cx = Math.max(cx, PILL.cx - w / 2 + 36); }
  if (frame >= 1098) vis = false;
  if (frame >= 1072 && frame <= 1074) vis = true; // typing pause: caret stays lit
  caret.style.display = vis ? 'block' : 'none';
  caret.style.left = `${cx}px`; caret.style.top = `${540 - 26}px`;
  // send button pops in
  const sp = clamp((frame - 1055) / 2.2);
  send.style.display = sp > 0 ? 'block' : 'none';
  send.style.transform = `scale(${0.15 + 0.85 * ease.outBack(sp, 1.2)})`;
  send.style.opacity = String(clamp(sp * 2));
  // SEND: squash + horizontal smear → thin streak
  if (frame === 1108) { root.style.transformOrigin = '960px 540px'; root.style.transform = 'scale(0.72,0.5)'; root.style.filter = 'blur(7px)'; root.style.opacity = '0.9'; textEl.style.filter = 'blur(6px)'; }
  else if (frame === 1109) { root.style.transformOrigin = '960px 540px'; root.style.transform = 'scale(0.225,0.07)'; root.style.filter = 'blur(2px) brightness(0.55) contrast(3)'; root.style.opacity = '0.85'; textEl.style.filter = 'none'; }
  else textEl.style.filter = 'none';
}
