// Shared by the renderer and the checkers: serve the project locally and open
// src/index.html in headless Chromium.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png' };

export async function startSession() {
  const server = http.createServer((req, res) => {
    const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
    if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(p).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/src/index.html`;
  // --disable-accelerated-2d-canvas: with GPU-rasterised 2D canvases the glyph atlas depends on what was drawn
  // before, and lettering came out ±1 level different from run to run. CPU raster is byte-for-byte repeatable.
  const browser = await chromium.launch({ args: ['--disable-accelerated-2d-canvas', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });
  const openPage = async () => {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    page.on('console', (m) => { if (m.type() === 'error') console.error('[page]', m.text()); });
    page.on('pageerror', (e) => console.error('[pageerror]', e.message));
    await page.goto(url);
    await page.waitForFunction('window.READY || window.BOOT_ERROR', null, { timeout: 60000 });
    const err = await page.evaluate('window.BOOT_ERROR');
    if (err) throw new Error(err);
    return page;
  };
  const close = async () => { await browser.close(); server.close(); };
  return { openPage, close };
}

/** run fn(page, item) over items on n parallel pages */
export async function mapFrames(session, items, n, fn) {
  const pages = await Promise.all(Array.from({ length: Math.min(n, items.length) }, session.openPage));
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(pages.map(async (page) => { while (next < items.length) { const i = next++; out[i] = await fn(page, items[i], i); } }));
  return out;
}
