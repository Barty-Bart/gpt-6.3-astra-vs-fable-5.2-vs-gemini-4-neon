#!/usr/bin/env node
// Preview stills:  node tools/still.mjs 0 5.2 12.75 ...   → stills/t_<time>.png   (add --q for query, e.g. --q=?ao=0)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, serve, launch, openPage, drawFrame } from './lib.mjs';

const args = process.argv.slice(2);
const q = (args.find((a) => a.startsWith('--q=')) || '--q=').slice(4);
const dir = path.join(ROOT, (args.find((a) => a.startsWith('--dir=')) || '--dir=stills').slice(6));
const times = args.filter((a) => !a.startsWith('--')).map(Number);
fs.mkdirSync(dir, { recursive: true });
const { srv, url } = await serve();
const browser = await launch();
const page = await openPage(browser, url, q);
console.log(JSON.stringify(await page.evaluate(() => window.debugInfo())));
for (const t of times) {
  const t0 = Date.now();
  await drawFrame(page, t, true);
  const f = path.join(dir, `t_${t.toFixed(2).padStart(5, '0')}.png`);
  await page.screenshot({ path: f });
  console.log(path.relative(ROOT, f), Date.now() - t0, 'ms');
}
await browser.close(); srv.close();
