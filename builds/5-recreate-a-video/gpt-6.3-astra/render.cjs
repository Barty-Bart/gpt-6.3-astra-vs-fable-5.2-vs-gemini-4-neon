const { chromium } = require('playwright-core'),
  http = require('node:http'),
  fs = require('node:fs'),
  path = require('node:path')
const server = http.createServer((req, res) => {
  const name = req.url.slice(1).split('?')[0]
  if (req.method === 'POST' && /^frames\/[0-9]{4}.png$/.test(name)) {
    let s = fs.createWriteStream(name)
    req.pipe(s)
    s.on('finish', () => res.end('ok'))
    return
  }
  if (!name) {
    res.setHeader('Content-Type', 'text/html')
    res.end('<!doctype html><style>*{margin:0}</style>')
    return
  }
  if (
    !/^(assets\/[a-z0-9]+\.png|[a-z]+\.js|node_modules\/three\/build\/three\.(core|module)\.js)$/.test(
      name,
    ) ||
    !fs.existsSync(name)
  ) {
    res.writeHead(404)
    res.end()
    return
  }
  res.setHeader('Content-Type', name.endsWith('js') ? 'text/javascript' : 'image/png')
  fs.createReadStream(name).pipe(res)
})
server.listen(0, '127.0.0.1', async () => {
  let browser
  try {
    const exe =
      process.env.CHROME ||
      process.env.HOME +
        '/Library/Caches/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-mac-arm64/chrome-headless-shell'
    browser = await chromium.launch({
      executablePath: fs.existsSync(exe) ? exe : undefined,
      args: [
        '--use-angle=metal',
        '--enable-gpu',
        '--ignore-gpu-blocklist',
        '--disable-background-timer-throttling',
      ],
    })
    const tab = await browser.newPage({ viewport: { width: 1920, height: 1080 } })
    tab.on('console', (m) => console.log(m.text()))
    tab.on('pageerror', console.error)
    await tab.goto('http://127.0.0.1:' + server.address().port)
    let frames = []
    for (let spec of process.argv.slice(2)) {
      let [a, b] = spec.split('-').map(Number)
      for (let i = a; i <= (b ?? a); i++) frames.push(i)
    }
    await tab.evaluate(async (frames) => {
      const { draw, canvas } = await import('./film.js')
      let q = [],
        t = performance.now()
      for (let f of frames) {
        await draw(f)
        let p = new Promise((resolve) => canvas.toBlob(resolve))
          .then((body) => fetch('/frames/' + String(f).padStart(4, '0') + '.png', { method: 'POST', body }))
          .then((r) => {
            if (!r.ok) throw Error('save')
          })
        q.push(p)
        if (q.length >= 4) await q.shift()
        if (f % 60 === 0) console.log(f, Math.round((performance.now() - t) / 100) / 10)
      }
      await Promise.all(q)
    }, frames)
  } catch (e) {
    console.error(e)
    process.exitCode = 1
  } finally {
    if (browser) await browser.close()
    server.close()
  }
})
