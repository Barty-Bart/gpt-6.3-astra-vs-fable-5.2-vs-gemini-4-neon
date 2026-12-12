// Deterministic frame renderer.
// Opens src/index.html in headless Chromium, calls window.grab(frame) for every
// frame and writes build/frames/f_00000.png … Several pages render in parallel;
// every frame depends only on its frame number, so the result is the same
// (tools/verify.sh re-renders a sample and compares hashes).
//
//   node tools/render.mjs                                   # all frames
//   node tools/render.mjs --frames 0,45,90 --out build/stills
//   node tools/render.mjs --range 300-360
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, startSession, mapFrames } from './lib/page.mjs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = path.resolve(ROOT, arg('out', 'build/frames'));
fs.mkdirSync(OUT, { recursive: true });

const session = await startSession();
const first = await session.openPage();
const total = await first.evaluate('window.FRAMES');
await first.close();
let list;
if (arg('frames')) list = arg('frames').split(',').map(Number);
else if (arg('range')) { const [a, b] = arg('range').split('-').map(Number); list = Array.from({ length: b - a + 1 }, (_, i) => a + i); }
else list = Array.from({ length: total }, (_, i) => i);

let done = 0;
const t0 = Date.now();
await mapFrames(session, list, +arg('workers', 6), async (page, f) => {
  const b64 = await page.evaluate((f) => window.grab(f), f);
  fs.writeFileSync(path.join(OUT, `f_${String(f).padStart(5, '0')}.png`), Buffer.from(b64, 'base64'));
  if (++done % 120 === 0 || done === list.length) process.stdout.write(`\r${done}/${list.length} frames  ${((Date.now() - t0) / 1000).toFixed(0)}s `);
});
console.log(`\nrendered ${list.length} frame(s) → ${path.relative(ROOT, OUT)}`);
await session.close();
