#!/usr/bin/env node
// Deterministic frame-by-frame renderer.
//   node scripts/render.mjs                      -> all frames to build/frames/f_%05d.png
//   node scripts/render.mjs --frames 0,45,300    -> stills only
//   node scripts/render.mjs --time 4.2,9.5       -> stills at given seconds
//   node scripts/render.mjs --range 120-240 --step 3 --out build/preview --jpg
// Each worker is an independent headless Chromium page; every frame is a pure
// function of its frame index, so workers can render any subset in any order.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BUILD = path.join(ROOT, 'build');
const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]);
    return acc;
  }, []),
);
const timeline = JSON.parse(fs.readFileSync(path.join(BUILD, 'timeline.json'), 'utf8'));
const outDir = path.resolve(ROOT, args.out || 'build/frames');
fs.mkdirSync(outDir, { recursive: true });

let frames = [];
if (args.frames) frames = String(args.frames).split(',').map(Number);
else if (args.time) frames = String(args.time).split(',').map((t) => Math.round(parseFloat(t) * timeline.fps));
else {
  const [a, b] = args.range ? String(args.range).split('-').map(Number) : [0, timeline.frames - 1];
  const step = Number(args.step || 1);
  for (let f = a; f <= b; f += step) frames.push(f);
}
const workers = Math.min(Number(args.workers || 4), frames.length);
const jpg = !!args.jpg;

// tiny static server for build/
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const p = path.join(BUILD, decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html');
  if (!p.startsWith(BUILD) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/index.html`;

function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cache = path.join(os.homedir(), 'Library/Caches/ms-playwright');
  if (fs.existsSync(cache)) {
    const dirs = fs.readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
    for (const d of dirs) {
      for (const sub of ['chrome-mac-arm64', 'chrome-mac']) {
        for (const app of ['Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'Chromium.app/Contents/MacOS/Chromium']) {
          const p = path.join(cache, d, sub, app);
          if (fs.existsSync(p)) return p;
        }
      }
    }
  }
  const sys = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  if (fs.existsSync(sys)) return sys;
  return undefined; // let playwright decide
}

const browser = await chromium.launch({
  executablePath: findChromium(),
  headless: true,
  args: [
    '--headless=new', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl',
    '--disable-gpu-vsync', '--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none',
    '--disable-lcd-text', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  ],
});

const t0 = Date.now();
let done = 0;
let next = 0;
async function worker(id) {
  const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || args.verbose) console.log(`[page ${id}]`, m.text()); });
  page.on('pageerror', (e) => console.log(`[page ${id} error]`, e.message));
  await page.goto(url);
  await page.waitForFunction('window.__ready === true', null, { timeout: 120000 });
  if (id === 0) console.log('GPU:', await page.evaluate('window.__gpu'));
  while (next < frames.length) {
    const f = frames[next++];
    await page.evaluate((n) => window.renderFrame(n), f);
    const file = path.join(outDir, `f_${String(f).padStart(5, '0')}.${jpg ? 'jpg' : 'png'}`);
    await page.screenshot({ path: file, type: jpg ? 'jpeg' : 'png', ...(jpg ? { quality: 90 } : {}), clip: { x: 0, y: 0, width: 1920, height: 1080 } });
    done++;
    if (done % 30 === 0 || done === frames.length) {
      const el = (Date.now() - t0) / 1000;
      process.stdout.write(`\r  ${done}/${frames.length} frames  ${(done / el).toFixed(1)} fps  `);
    }
  }
  await ctx.close();
}
await Promise.all(Array.from({ length: workers }, (_, i) => worker(i)));
console.log(`\nrendered ${frames.length} frame(s) to ${path.relative(ROOT, outDir)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
await browser.close();
server.close();
