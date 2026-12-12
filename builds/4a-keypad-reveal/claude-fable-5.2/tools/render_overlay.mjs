// Renders the canvas overlay to transparent PNG frames with headless Chromium.
// usage: node render_overlay.mjs <timeline.json> <fontsDir> <outDir> [frames e.g. 0-449 or 100,200]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const [tlPath, fontsDir, outDir, sel] = process.argv.slice(2);
const TL = JSON.parse(fs.readFileSync(tlPath, 'utf8'));
let frames = [...Array(TL.frames).keys()];
if (sel) frames = sel.includes('-') ? (() => { const [a, b] = sel.split('-').map(Number); return frames.filter(f => f >= a && f <= b); })() : sel.split(',').map(Number);
fs.mkdirSync(outDir, { recursive: true });

const faces = [['InterTight', 400, 'inter-tight-400.ttf'], ['InterTight', 500, 'inter-tight-500.ttf'], ['InterTight', 600, 'inter-tight-600.ttf'],
               ['JBMono', 400, 'jetbrains-mono-400.ttf'], ['JBMono', 500, 'jetbrains-mono-500.ttf']];
const css = faces.map(([fam, w, file]) =>
  `@font-face{font-family:"${fam}";font-weight:${w};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(fontsDir, file)).toString('base64')}) format("truetype");}`).join('\n');

const candidates = [
  path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-mac-arm64/chrome-headless-shell'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];
let browser;
for (const exe of candidates) {
  if (!fs.existsSync(exe)) continue;
  try { browser = await chromium.launch({ executablePath: exe, headless: true }); break; } catch (e) { console.error('launch failed:', exe, String(e).slice(0, 200)); }
}
if (!browser) throw new Error('no browser');
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(path.join(here, 'overlay.html')).href);
await page.evaluate(async ({ css, TL, faces }) => {
  document.getElementById('fonts').textContent = css;
  window.TL = TL;
  await Promise.all(faces.map(([fam, w]) => document.fonts.load(`${w} 40px "${fam}"`)));
  await document.fonts.ready;
}, { css, TL, faces });
const ok = await page.evaluate(() => [document.fonts.check('600 40px "InterTight"'), document.fonts.check('400 40px "JBMono"')]);
console.log('fonts loaded:', ok);
for (const f of frames) {
  const url = await page.evaluate(f => window.drawFrame(f), f);
  fs.writeFileSync(path.join(outDir, String(f).padStart(4, '0') + '.png'), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();
console.log('overlay frames:', frames.length);
