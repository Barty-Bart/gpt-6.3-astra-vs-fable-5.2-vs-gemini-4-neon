// Is the render really deterministic? Render a spread of frames twice, in two
// separate browser sessions, in a different order and on a different number of
// parallel pages, and compare the PNG bytes.
//   node tools/determinism.mjs [count=36]
import crypto from 'node:crypto';
import { startSession, mapFrames } from './lib/page.mjs';

const COUNT = +(process.argv[2] || 36);
async function pass(order, workers) {
  const session = await startSession();
  const p0 = await session.openPage();
  const total = await p0.evaluate('window.FRAMES');
  await p0.close();
  const frames = Array.from({ length: COUNT }, (_, i) => Math.round((i * (total - 1)) / (COUNT - 1)));
  if (order === 'reverse') frames.reverse();
  const hashes = await mapFrames(session, frames, workers, async (page, f) =>
    [f, crypto.createHash('sha256').update(await page.evaluate((f) => window.grab(f), f)).digest('hex')]);
  await session.close();
  return new Map(hashes);
}
const a = await pass('forward', 2), b = await pass('reverse', 7);
const diff = [...a.keys()].filter((f) => a.get(f) !== b.get(f)).sort((x, y) => x - y);
console.log(`determinism: ${a.size - diff.length}/${a.size} sampled frames are byte-identical across two independent renders` + (diff.length ? `  — DIFFERENT: ${diff.join(', ')}` : ''));
process.exit(diff.length ? 1 : 0);
