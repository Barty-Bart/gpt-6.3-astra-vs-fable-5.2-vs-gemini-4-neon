// Measure, on every frame, where the captions and the hero actually are, and
// compare with the Shorts safe zone (the middle 75 %: x 135–945, y 240–1680).
//   captions: bounding box of all opaque caption pixels
//   hero:     head circle + hips + feet, projected through the real camera
// Whip-pans are skipped for the hero (the camera is flying between stations).
//   words:    every word lettered in the frame, captions and drawing together (limit 6)
//   node tools/safezone.mjs
import { startSession, mapFrames } from './lib/page.mjs';

const ZONE = { x0: 135, y0: 240, x1: 945, y1: 1680 };
const session = await startSession();
const p0 = await session.openPage();
const { FRAMES, FPS, T } = await p0.evaluate('({FRAMES: window.FRAMES, FPS: window.FPS, T: window.T})');
await p0.close();
const frames = Array.from({ length: FRAMES }, (_, i) => i);
const res = await mapFrames(session, frames, 8, (page, f) => page.evaluate((f) => window.probe(f), f));
await session.close();

const whip = (t) => (t > T.whipB0 - 0.05 && t < T.whipB1 + 0.1) || (t > T.whipC0 - 0.05 && t < T.whipC1 + 0.1);
const over = (b) => (b ? Math.max(ZONE.x0 - b[0], ZONE.y0 - b[1], b[2] - ZONE.x1, b[3] - ZONE.y1, 0) : 0);
const runs = (bad) => { // collapse frame numbers into ranges
  const out = []; let a = null, prev = null;
  for (const f of bad) { if (a === null) a = f; else if (f !== prev + 1) { out.push([a, prev]); a = f; } prev = f; }
  if (a !== null) out.push([a, prev]);
  return out;
};
let fail = false;
for (const [name, key, skipWhip] of [['captions', 'hud', false], ['hero', 'hero', true]]) {
  const ext = [1e9, 1e9, -1e9, -1e9]; const bad = []; let worst = 0, n = 0;
  res.forEach((r, f) => {
    const b = r[key]; if (!b || (skipWhip && whip(f / FPS))) return;
    n++; ext[0] = Math.min(ext[0], b[0]); ext[1] = Math.min(ext[1], b[1]); ext[2] = Math.max(ext[2], b[2]); ext[3] = Math.max(ext[3], b[3]);
    const o = over(b); if (o > 0.5) { bad.push(f); worst = Math.max(worst, o); }
  });
  console.log(`${name}: on screen in ${n} frames, extent x ${ext[0].toFixed(0)}–${ext[2].toFixed(0)}, y ${ext[1].toFixed(0)}–${ext[3].toFixed(0)}; outside the zone in ${bad.length} frames (worst ${worst.toFixed(0)} px)`);
  for (const [a, b] of runs(bad)) {
    const side = [0, 0, 0, 0]; // worst overrun per side within the run
    for (let f = a; f <= b; f++) { const q = res[f][key]; [ZONE.x0 - q[0], ZONE.y0 - q[1], q[2] - ZONE.x1, q[3] - ZONE.y1].forEach((v, i) => { side[i] = Math.max(side[i], v); }); }
    const where = ['left', 'top', 'right', 'bottom'].map((s, i) => (side[i] > 0.5 ? `${s} ${side[i].toFixed(0)} px` : null)).filter(Boolean).join(', ');
    console.log(`   frames ${a}–${b}  (${(a / FPS).toFixed(2)}–${(b / FPS).toFixed(2)} s)  ${where}`);
  }
  if (bad.length) fail = true;
}
// words on screen: every word lettered in the frame (captions + anything written in the drawing)
const MAXWORDS = 6;
const wc = res.map((r) => r.words);
const tooMany = wc.map((n, f) => (n > MAXWORDS ? f : -1)).filter((f) => f >= 0);
console.log(`words: at most ${Math.max(...wc)} lettered words in any frame (limit ${MAXWORDS}); over the limit in ${tooMany.length} frames`);
for (const [a, b] of runs(tooMany)) console.log(`   frames ${a}–${b}  (${(a / FPS).toFixed(2)}–${(b / FPS).toFixed(2)} s)  up to ${Math.max(...wc.slice(a, b + 1))} words`);
if (tooMany.length) fail = true;
process.exit(fail ? 1 : 0);
