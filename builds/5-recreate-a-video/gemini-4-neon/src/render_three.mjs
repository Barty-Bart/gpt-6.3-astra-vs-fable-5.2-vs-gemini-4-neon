import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    scene: '',
    start: 0,
    end: 24,
    fps: 24,
    width: 1920,
    height: 1080,
    outDir: '',
    clipOut: '',
    alpha: false,
    keepFrames: false,
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--scene') opts.scene = args[++i];
    else if (a === '--start') opts.start = parseInt(args[++i], 10);
    else if (a === '--end') opts.end = parseInt(args[++i], 10);
    else if (a === '--fps') opts.fps = parseInt(args[++i], 10);
    else if (a === '--width') opts.width = parseInt(args[++i], 10);
    else if (a === '--height') opts.height = parseInt(args[++i], 10);
    else if (a === '--outDir') opts.outDir = args[++i];
    else if (a === '--clipOut') opts.clipOut = args[++i];
    else if (a === '--alpha') opts.alpha = true;
    else if (a === '--keepFrames') opts.keepFrames = true;
  }
  if (!opts.scene) throw new Error('--scene is required');
  if (!opts.outDir) opts.outDir = path.join(ROOT, 'build', 'frames', opts.scene);
  return opts;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

async function main() {
  const opts = parseArgs();
  fs.mkdirSync(opts.outDir, { recursive: true });

  const totalFrames = opts.end - opts.start;
  let received = 0;
  let doneResolve, doneReject;
  const donePromise = new Promise((res, rej) => {
    doneResolve = res;
    doneReject = rej;
  });

  const tStart = Date.now();

  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url, 'http://127.0.0.1');
    const pathname = urlObj.pathname;

    if (req.method === 'POST' && pathname.startsWith('/frame/')) {
      const idx = parseInt(pathname.slice('/frame/'.length), 10);
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const buf = Buffer.concat(chunks);
        const fname = `frame_${String(idx).padStart(5, '0')}.png`;
        fs.writeFileSync(path.join(opts.outDir, fname), buf);
        received++;
        if (received % 24 === 0 || received === totalFrames) {
          const dt = ((Date.now() - tStart) / 1000).toFixed(1);
          const fpsActual = (received / Math.max(0.1, (Date.now() - tStart) / 1000)).toFixed(1);
          process.stdout.write(`\r[${opts.scene}] ${received}/${totalFrames} frames (${dt}s, ${fpsActual} fps)`);
        }
        res.writeHead(200, { 'Content-Type': 'text/plain' });
        res.end('ok');
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/done') {
      res.writeHead(200);
      res.end('ok');
      process.stdout.write('\n');
      doneResolve();
      return;
    }

    if (req.method === 'POST' && pathname === '/error') {
      const chunks = [];
      req.on('data', (c) => chunks.push(c));
      req.on('end', () => {
        const msg = Buffer.concat(chunks).toString('utf8');
        res.writeHead(200);
        res.end('ok');
        doneReject(new Error(`Browser scene error: ${msg}`));
      });
      return;
    }

    if (pathname === '/runner.html') {
      const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  html, body { margin: 0; padding: 0; overflow: hidden; background: transparent; }
  canvas { display: block; }
</style>
<script type="importmap">
{
  "imports": {
    "three": "/node_modules/three/build/three.module.js",
    "three/addons/": "/node_modules/three/examples/jsm/"
  }
}
</script>
</head>
<body>
<script type="module">
  const params = new URLSearchParams(location.search);
  const sceneName = params.get('scene');
  const startFrame = parseInt(params.get('start'), 10);
  const endFrame = parseInt(params.get('end'), 10);
  const fps = parseInt(params.get('fps'), 10);
  const W = parseInt(params.get('width'), 10);
  const H = parseInt(params.get('height'), 10);
  const alpha = params.get('alpha') === '1';

  window.addEventListener('error', (e) => {
    fetch('/error', { method: 'POST', body: String(e.message || e.error) });
  });
  window.addEventListener('unhandledrejection', (e) => {
    fetch('/error', { method: 'POST', body: String(e.reason?.stack || e.reason) });
  });

  try {
    const mod = await import('/src/scenes/' + sceneName + '.js');
    const outCanvas = document.createElement('canvas');
    outCanvas.width = W;
    outCanvas.height = H;
    const outCtx = outCanvas.getContext('2d', { alpha: true });

    const ctx = await mod.init({ width: W, height: H, fps, alpha });

    for (let f = startFrame; f < endFrame; f++) {
      const t = f / fps;
      await mod.renderFrame(ctx, f, t, outCtx, outCanvas);
      const blob = await new Promise((resolve) => outCanvas.toBlob(resolve, 'image/png'));
      const resp = await fetch('/frame/' + (f - startFrame), { method: 'POST', body: blob });
      if (!resp.ok) throw new Error('Frame upload failed: ' + f);
    }
    await fetch('/done', { method: 'POST' });
  } catch (err) {
    console.error(err);
    await fetch('/error', { method: 'POST', body: String(err?.stack || err) });
  }
</script>
</body>
</html>`;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }

    // Serve static files from ROOT
    const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.join(ROOT, safePath);
    if (!fullPath.startsWith(ROOT) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found: ' + pathname);
      return;
    }
    const ext = path.extname(fullPath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    fs.createReadStream(fullPath).pipe(res);
  });

  await new Promise((res) => server.listen(0, '127.0.0.1', res));
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/runner.html?scene=${encodeURIComponent(opts.scene)}&start=${opts.start}&end=${opts.end}&fps=${opts.fps}&width=${opts.width}&height=${opts.height}&alpha=${opts.alpha ? '1' : '0'}`;

  const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const chromeArgs = [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--use-gl=angle',
    '--use-angle=metal',
    '--enable-webgl',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--disable-dev-shm-usage',
    `--window-size=${opts.width},${opts.height}`,
    url,
  ];

  const chrome = spawn(chromePath, chromeArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderrLog = '';
  chrome.stderr.on('data', (d) => {
    stderrLog += d.toString();
  });

  const timeout = setTimeout(() => {
    doneReject(new Error(`Timed out rendering scene ${opts.scene}. Chrome log:\n${stderrLog.slice(-1000)}`));
  }, 600000);

  try {
    await donePromise;
  } finally {
    clearTimeout(timeout);
    chrome.kill('SIGTERM');
    server.close();
  }

  if (opts.clipOut) {
    fs.mkdirSync(path.dirname(opts.clipOut), { recursive: true });
    const ffArgs = opts.alpha
      ? [
          '-y',
          '-framerate', String(opts.fps),
          '-i', path.join(opts.outDir, 'frame_%05d.png'),
          '-c:v', 'prores_ks',
          '-profile:v', '4444',
          '-pix_fmt', 'yuva444p10le',
          opts.clipOut,
        ]
      : [
          '-y',
          '-framerate', String(opts.fps),
          '-i', path.join(opts.outDir, 'frame_%05d.png'),
          '-c:v', 'libx264',
          '-crf', '14',
          '-preset', 'fast',
          '-pix_fmt', 'yuv420p',
          opts.clipOut,
        ];
    await new Promise((res, rej) => {
      const ff = spawn('ffmpeg', ffArgs, { stdio: ['ignore', 'pipe', 'pipe'] });
      let err = '';
      ff.stderr.on('data', (d) => (err += d.toString()));
      ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exited ${code}: ${err.slice(-500)}`))));
    });
    console.log(`[${opts.scene}] Encoded clip -> ${opts.clipOut}`);
    if (!opts.keepFrames) {
      fs.rmSync(opts.outDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
