// Dev probe: node tools/probe.mjs <outPrefix> [query] [scriptFile]
// Opens the game in headless Chrome, runs an optional scenario script, saves screenshots.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
process.env.PORT = process.env.PORT || '8080';
const { server } = await import('./serve.mjs');

const out = process.argv[2] || '/tmp/rr';
const query = process.argv[3] || 'auto=free&mute=1';
const scenario = process.argv[4] ? fs.readFileSync(process.argv[4], 'utf8') : null;
const headed = !!process.env.HEADED;
const browser = await chromium.launch({ channel: 'chrome', headless: !headed, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: Number(process.env.VW) || 1440, height: Number(process.env.VH) || 810 }, deviceScaleFactor: Number(process.env.DSF) || 1 });
const errors = [];
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${t}`); else console.log('  page>', t); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${e.stack}`));
await page.goto(`http://127.0.0.1:${process.env.PORT}/index.html?${query}`);
await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 30000 }).catch((e) => errors.push('not ready: ' + e.message));
const shot = async (name) => { await page.screenshot({ path: `${out}-${name}.png` }); console.log('shot', `${out}-${name}.png`); };
const sleep = (ms) => page.waitForTimeout(ms);
// contact sheet: sheet('name', ['a','b',...], cols)
const sheet = async (name, names, cols = 2) => {
  const p2 = await browser.newPage({ viewport: { width: 720 * cols, height: 405 * Math.ceil(names.length / cols) } });
  const imgs = names.map((n) => `<img src="data:image/png;base64,${fs.readFileSync(`${out}-${n}.png`).toString('base64')}" style="width:720px;height:405px;display:block">`).join('');
  await p2.setContent(`<body style="margin:0;display:grid;grid-template-columns:repeat(${cols},720px)">${imgs}</body>`);
  await p2.screenshot({ path: `${out}-${name}.png` }); await p2.close();
  console.log('sheet', `${out}-${name}.png`);
};
if (scenario) {
  const fn = new Function('page', 'shot', 'sleep', 'sheet', `return (async () => { ${scenario} })()`);
  await fn(page, shot, sleep, sheet);
} else { await sleep(2500); await shot('a'); }
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no console errors');
await browser.close();
server.close();
