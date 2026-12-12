#!/usr/bin/env node
// Deterministic frame-by-frame render:  headless Chromium (GPU WebGL) → frames/f_%05d.png → ffmpeg → out.mp4
//   node render.mjs                 full render + encode (muxes audio/mix.wav if present)
//   node render.mjs --workers=6     parallel pages (default 4)
//   node render.mjs --from=300 --to=420 --no-encode    partial re-render
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, serve, launch, openPage, drawFrame } from './tools/lib.mjs';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const TL = JSON.parse(fs.readFileSync(path.join(ROOT, 'web/timeline.json'), 'utf8'));
const WORKERS = +arg('workers', 4), FROM = +arg('from', 0), TO = +arg('to', TL.frames);
const OUT = path.join(ROOT, arg('out', 'out.mp4'));
const dir = path.join(ROOT, 'frames');
fs.mkdirSync(dir, { recursive: true });
if (FROM === 0 && TO === TL.frames) for (const f of fs.readdirSync(dir)) fs.unlinkSync(path.join(dir, f));

const { srv, url } = await serve();
const browser = await launch();
const t0 = Date.now();
let next = FROM, done = 0;
const total = TO - FROM;
await Promise.all(Array.from({ length: WORKERS }, async () => {
  const page = await openPage(browser, url, arg('q', ''));
  for (;;) {
    const n = next++;
    if (n >= TO) break;
    await drawFrame(page, n);
    await page.screenshot({ path: path.join(dir, `f_${String(n).padStart(5, '0')}.png`), type: 'png' });
    if (++done % 60 === 0 || done === total) console.log(`  ${done}/${total} frames  ${((Date.now() - t0) / 1000).toFixed(0)}s`);
  }
  await page.close();
}));
await browser.close(); srv.close();
console.log(`rendered ${total} frames in ${((Date.now() - t0) / 1000).toFixed(1)}s`);

if (!process.argv.includes('--no-encode')) {
  const audio = path.join(ROOT, 'audio/mix.wav');
  const hasAudio = fs.existsSync(audio);
  const args = ['-y', '-hide_banner', '-loglevel', 'error', '-framerate', String(TL.fps), '-i', path.join(dir, 'f_%05d.png')];
  if (hasAudio) args.push('-i', audio);
  args.push('-vf', 'scale=in_range=pc:out_range=tv:out_color_matrix=bt709:flags=lanczos+accurate_rnd,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(TL.fps),
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv');
  if (hasAudio) args.push('-c:a', 'aac', '-b:a', '256k', '-ar', '48000', '-ac', '2');
  args.push('-frames:v', String(TL.frames), '-movflags', '+faststart', OUT);
  const r = spawnSync('ffmpeg', args, { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status || 1);
  console.log('wrote', path.relative(ROOT, OUT), hasAudio ? '(with audio)' : '(video only)');
}
