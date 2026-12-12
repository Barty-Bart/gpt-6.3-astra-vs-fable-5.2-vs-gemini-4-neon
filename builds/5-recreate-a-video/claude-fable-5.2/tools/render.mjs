// Deterministic offline renderer: drives src/index.html in headless Chrome (GPU/Metal) frame by frame
// and writes PNGs (WebGL canvas + crisp DOM typography overlays, exactly as composited by the browser).
//
//   node tools/render.mjs --from 0 --to 5            # seconds (inclusive start, exclusive end)
//   node tools/render.mjs --frames 120,240,300       # explicit frame numbers
//   node tools/render.mjs --from 22 --to 31 --every 12 --only port --out frames_dev/port
//   node tools/render.mjs --all --workers 4          # whole film into frames/
import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, arr) => { if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : true]); return acc; }, []));
const FPS = 24, FRAMES = 3106;
const out = path.resolve(ROOT, args.out || 'frames');
fs.mkdirSync(out, { recursive: true });
let frames = [];
if (args.frames) frames = String(args.frames).split(',').map(Number);
else {
  const f0 = args.all ? 0 : Math.round(parseFloat(args.from ?? 0) * FPS);
  const f1 = args.all ? FRAMES : Math.min(FRAMES, Math.round(parseFloat(args.to ?? FRAMES / FPS) * FPS));
  const every = parseInt(args.every || 1);
  for (let f = f0; f < f1; f += every) frames.push(f);
}
if (args.skipExisting) frames = frames.filter((f) => !fs.existsSync(path.join(out, `f_${String(f).padStart(5, '0')}.png`)));
const workers = Math.max(1, Math.min(parseInt(args.workers || 1), frames.length || 1));
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const { srv, port } = await startServer(0);
const url = `http://127.0.0.1:${port}/src/index.html` + (args.only ? `?only=${args.only}` : '');
const t0 = Date.now();
let done = 0, failed = false;

async function worker(wi, list) {
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: true,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--force-device-scale-factor=1', '--force-color-profile=srgb', '--hide-scrollbars', '--window-size=1920,1080', '--autoplay-policy=no-user-gesture-required',
      '--disable-features=PaintHolding', '--font-render-hinting=none'],
    defaultViewport: { width: 1920, height: 1080, deviceScaleFactor: 1 },
    protocolTimeout: 600000,
  });
  try {
    const page = await browser.newPage();
    page.on('console', (m) => { const t = m.type(); if (t === 'error' || t === 'warn' || args.verbose) console.log(`[w${wi} ${t}] ${m.text()}`); });
    page.on('pageerror', (e) => console.log(`[w${wi} pageerror] ${e.message}`));
    await page.goto(url, { waitUntil: 'load', timeout: 600000 });
    await page.waitForFunction('window.__ready', { timeout: 600000, polling: 100 });
    const errs = await page.evaluate('window.__errors');
    if (errs.length) console.log(`[w${wi}] page errors:\n` + errs.join('\n'));
    if ((await page.evaluate('window.__ready')) === 'error') throw new Error('engine init failed');
    if (wi === 0 && args.verbose) console.log('GL:', await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a'; }));
    for (const f of list) {
      await page.evaluate((f) => window.__renderFrame(f), f);
      const file = path.join(out, `f_${String(f).padStart(5, '0')}.png`);
      await page.screenshot({ path: file, type: 'png', clip: { x: 0, y: 0, width: 1920, height: 1080 }, optimizeForSpeed: true, captureBeyondViewport: false });
      done++;
      if (done % 24 === 0 || done === frames.length) {
        const el = (Date.now() - t0) / 1000;
        process.stdout.write(`\r${done}/${frames.length} frames  ${(done / el).toFixed(2)} fps  eta ${(((frames.length - done) / (done / el)) | 0)}s   `);
      }
    }
    const errs2 = await page.evaluate('window.__errors');
    if (errs2.length > errs.length) console.log(`\n[w${wi}] runtime errors:\n` + errs2.slice(errs.length).join('\n'));
  } catch (e) { failed = true; console.error(`\n[w${wi}] FAILED: ${e.stack || e}`); }
  finally { await browser.close(); }
}
const chunks = Array.from({ length: workers }, () => []);
// contiguous chunks keep per-worker caches (image sequences etc.) warm
const per = Math.ceil(frames.length / workers);
frames.forEach((f, i) => chunks[Math.min(workers - 1, Math.floor(i / per))].push(f));
await Promise.all(chunks.map((c, i) => worker(i, c)));
srv.close();
console.log(`\nrendered ${done} frame(s) to ${path.relative(ROOT, out)} in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(failed ? 1 : 0);
