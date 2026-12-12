// Headless self-check:  npm test
// Drives the real game in headless Chrome with real keyboard / mouse events and asserts on the
// live game state. Needs Google Chrome installed (playwright-core drives the system browser).
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.env.PORT = process.env.PORT || '8137';
const { server } = await import('./serve.mjs');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HTTP = `http://127.0.0.1:${process.env.PORT}/index.html`;
const FILE = pathToFileURL(path.join(root, 'index.html')).href;

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
const section = (t) => console.log(`\n${t}`);

const browser = await chromium.launch({ channel: 'chrome', headless: !process.env.HEADED, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];
async function open(url) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  await page.goto(url);
  await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 30000 });
  return page;
}
const sleep = (page, ms) => page.waitForTimeout(ms);
const state = (page) => page.evaluate(() => {
  const G = window.__game, v = G.vehicle, S = G.structures;
  const vis = (id) => !document.getElementById(id).classList.contains('hide');
  return {
    state: G.state, mode: G.mode, paused: G.paused, cam: G.camMode, muted: G.audio.muted, audio: G.audio.ctx ? G.audio.ctx.state : 'none',
    x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: v.speed, grounded: v.grounded, slamming: v.slamming, turret: v.turretYaw, boost: v.boost,
    dest: S.destruction * 100, damage: G.score.damage, mult: G.score.mult, maxMult: G.score.maxMult, fps: G.fps, physMs: G.perf.physMs,
    debris: S.debris.length, compounds: S.compounds.size, balls: G.weapons.balls.length, shells: G.weapons.shells.filter((s) => s.live).length,
    timeLeft: G.timeLeft, quality: G.qualityName,
    hud: { dest: document.getElementById('destPct').textContent, dmg: document.getElementById('dmg').textContent, fps: document.getElementById('fps').textContent, timer: document.getElementById('timer').textContent, mode: document.getElementById('modeBtn').textContent, combo: document.getElementById('comboX').textContent },
    start: vis('start'), results: vis('results'), pausedOv: vis('paused'),
  };
});
// every float the renderer consumes must stay finite (a single NaN matrix blacks out bloom)
const finite = (page) => page.evaluate(() => {
  const G = window.__game, S = G.structures, bad = [];
  const chk = (n, a) => { for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { bad.push(n); return; } };
  chk('structures', S.marr); chk('crumbs', G.fx.crumbs.instanceMatrix.array); chk('dust', G.fx.dust.pos); chk('fire', G.fx.fire.pos);
  chk('camera', [...G.camera.position.toArray(), ...G.camera.quaternion.toArray()]);
  chk('rig', [G.vehicle.x, G.vehicle.y, G.vehicle.z, G.vehicle.yaw, G.vehicle.pitch]);
  for (const T of new Set(G.props.list.map((p) => p.T))) chk('props', T.mesh.instanceMatrix.array);
  return bad;
});
// track the worst frame time seen by requestAnimationFrame
const frameProbe = (page) => page.evaluate(() => {
  const P = (window.__probe = { max: 0, n: 0, sum: 0, last: performance.now(), on: true });
  const tick = (t) => { const d = t - P.last; P.last = t; if (P.n > 2) { P.max = Math.max(P.max, d); P.sum += d; } P.n++; if (P.on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
const frameStats = (page) => page.evaluate(() => { const P = window.__probe; P.on = false; return { max: P.max, avgFps: 1000 / (P.sum / Math.max(1, P.n - 3)) }; });

try {
  // ------------------------------------------------------------------ 1. boot + menu
  section('Boot (http) + start menu');
  let page = await open(HTTP);
  let s = await state(page);
  check('game boots, start overlay shown', s.state === 'menu' && s.start);
  check('city built from breakable pieces', await page.evaluate(() => window.__game.structures.pieces.length > 5000 && window.__game.structures.structs.length >= 25),
    await page.evaluate(() => `${window.__game.structures.pieces.length} pieces / ${window.__game.structures.structs.length} structures / ${window.__game.props.list.length} props`));
  await page.click('#btnFree'); await sleep(page, 700);
  s = await state(page);
  check('Free Roam button starts play', s.state === 'play' && s.mode === 'free' && !s.start);
  check('Web Audio starts on first click (un-muted)', s.audio === 'running' && !s.muted, `AudioContext ${s.audio}`);
  await sleep(page, 2000);
  s = await state(page);
  check('city is stable while idle (nothing breaks on its own)', s.dest === 0 && s.damage === 0, `destruction ${s.dest.toFixed(2)}%, damage $${s.damage.toFixed(1)}M`);

  // ------------------------------------------------------------------ 2. controls
  section('Controls (real key / mouse events)');
  await page.mouse.move(720, 380);
  const s0 = await state(page);
  await page.keyboard.down('KeyW'); await sleep(page, 1200);
  let s1 = await state(page);
  check('W drives forward', Math.hypot(s1.x - s0.x, s1.z - s0.z) > 8 && s1.speed > 12, `moved ${Math.hypot(s1.x - s0.x, s1.z - s0.z).toFixed(1)} m, ${(s1.speed * 3.6).toFixed(0)} km/h`);
  await page.keyboard.down('KeyA'); await sleep(page, 500); await page.keyboard.up('KeyA');
  let s2 = await state(page);
  check('A steers', Math.abs(s2.yaw - s1.yaw) > 0.25, `yaw ${s1.yaw.toFixed(2)} → ${s2.yaw.toFixed(2)}`);
  await page.keyboard.up('KeyW');
  await page.keyboard.down('ArrowDown'); await sleep(page, 1600); await page.keyboard.up('ArrowDown');
  s1 = await state(page);
  check('Arrow keys work (brake / reverse)', s1.speed < 15);
  // drive down the long west-east avenue and boost
  await page.evaluate(() => window.__game.vehicle.respawn(100, 10, -Math.PI / 2));
  await page.keyboard.down('KeyW'); await page.keyboard.down('Space'); await sleep(page, 1500);
  s1 = await state(page);
  await page.keyboard.up('Space'); await page.keyboard.up('KeyW');
  check('Space boosts past normal top speed', s1.speed > 34 && s1.boost < 0.9, `${(s1.speed * 3.6).toFixed(0)} km/h (normal max 97), boost meter ${(s1.boost * 100).toFixed(0)}%`);
  // mouse aim
  await page.evaluate(() => window.__game.vehicle.respawn(14, 10, -Math.PI / 2));
  await page.mouse.move(300, 380); await sleep(page, 700); const tL = (await state(page)).turret;
  await page.mouse.move(1140, 380); await sleep(page, 700); const tR = (await state(page)).turret;
  check('mouse aims the turret', Math.abs(tL - tR) > 0.3, `turret yaw ${tL.toFixed(2)} ↔ ${tR.toFixed(2)}`);
  // cannon: aim the cursor at the nearest tower's base and hold fire
  const tgt = await page.evaluate(() => {
    const G = window.__game, S = G.structures, st = S.structs.find((q) => q.name === 'Lantern Building');
    const p = st.pieces.filter((q) => q.kind === 0 && q.y < 4).sort((a, b) => Math.hypot(a.x - G.vehicle.x, a.z - G.vehicle.z) - Math.hypot(b.x - G.vehicle.x, b.z - G.vehicle.z))[0];
    G.vehicle.respawn(p.x - 6, p.z - 24, 0);
    return { name: st.name, x: p.x, y: 2.5, z: p.z };
  });
  await sleep(page, 1200);
  const scr = await page.evaluate((t) => { const G = window.__game; const v = G.camera.position.clone().set(t.x, t.y, t.z).project(G.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, tgt);
  await page.mouse.move(scr.x, scr.y); await sleep(page, 300);
  await page.evaluate(() => { const W = window.__game.weapons, f = W.fireShell.bind(W); window.__shots = 0; W.fireShell = () => { const ok = f(); if (ok) window.__shots++; return ok; }; });
  await page.mouse.down(); await sleep(page, 3400); await page.mouse.up();
  const shots = await page.evaluate(() => { delete window.__game.weapons.fireShell; return window.__shots; });
  await sleep(page, 1500);
  s = await state(page);
  check('holding left-click auto-fires the cannon', shots >= 6, `${shots} shells in 3.4 s`);
  check('shells break structural pieces and score damage', s.damage > 1 && s.dest > 0, `damage $${s.damage.toFixed(1)}M, destruction ${s.dest.toFixed(2)}%, combo x${s.maxMult}`);
  check('HUD reflects score', s.hud.dest !== '0.0%' && /\$/.test(s.hud.dmg) && /\d/.test(s.hud.fps), `HUD: ${s.hud.dest} · ${s.hud.dmg} · ${s.hud.fps} fps · ${s.hud.timer}`);
  await page.keyboard.press('KeyF'); await sleep(page, 200);
  check('F launches the wrecking ball', (await state(page)).balls === 1);
  await page.keyboard.press('KeyC'); await sleep(page, 150);
  check('C switches camera (chase → cinematic wide)', (await state(page)).cam === 1);
  await page.keyboard.press('KeyC');
  await page.keyboard.press('KeyM'); await sleep(page, 100);
  const m1 = (await state(page)).muted; await page.keyboard.press('KeyM'); await sleep(page, 100);
  check('M toggles mute', m1 === true && (await state(page)).muted === false);
  await page.keyboard.press('KeyP'); await sleep(page, 200);
  const p1 = await state(page); await sleep(page, 400); const p2 = await state(page);
  await page.keyboard.press('KeyP');
  check('P pauses the simulation', p1.paused && p1.pausedOv && p1.debris === p2.debris && p1.x === p2.x);
  await page.keyboard.press('KeyT'); await sleep(page, 300);
  s = await state(page);
  check('T switches Free Roam → Timed run (fresh city, countdown)', s.mode === 'timed' && s.dest === 0 && /Timed/i.test(s.hud.mode), `timer ${s.hud.timer}`);
  await page.keyboard.press('KeyT'); await sleep(page, 200);
  check('T switches back to Free Roam', (await state(page)).mode === 'free');

  // window resize
  await page.setViewportSize({ width: 900, height: 600 }); await sleep(page, 400);
  const rz = await page.evaluate(() => {
    const G = window.__game, c = G.renderer.domElement, pr = G.renderer.getPixelRatio();
    const off = ['pStats', 'pTime', 'pSys', 'pRig', 'pHelp'].filter((id) => { const b = document.getElementById(id).getBoundingClientRect(); return b.left < 0 || b.top < 0 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1; });
    return { ok: Math.abs(c.width - innerWidth * pr) <= 1 && Math.abs(c.height - innerHeight * pr) <= 1 && Math.abs(G.camera.aspect - innerWidth / innerHeight) < 0.01, off, ui: getComputedStyle(document.documentElement).getPropertyValue('--ui'), size: `${c.width}x${c.height}` };
  });
  await page.setViewportSize({ width: 1440, height: 810 }); await sleep(page, 300);
  check('window resize: canvas, camera and HUD follow', rz.ok && rz.off.length === 0, `900x600 → canvas ${rz.size}, HUD scale ${rz.ui}, panels off-screen: ${rz.off.join(',') || 'none'}`);

  // ------------------------------------------------------------------ 2b. audio
  section('Audio (analyser on the final output node, game un-muted)');
  await page.evaluate(() => {
    const A = window.__game.audio, ctx = A.ctx;
    const an = ctx.createAnalyser(); an.fftSize = 4096; an.smoothingTimeConstant = 0; A.outNode.connect(an);
    const td = new Float32Array(4096), fd = new Float32Array(2048);
    window.__cap = (ms) => new Promise((res) => {
      let peak = 0, sum = 0, n = 0, cNum = 0, cDen = 0, low = 0; const t0 = performance.now();
      const tick = () => {
        an.getFloatTimeDomainData(td); an.getFloatFrequencyData(fd);
        for (let i = 0; i < td.length; i++) { const v = Math.abs(td[i]); if (v > peak) peak = v; sum += td[i] * td[i]; } n += td.length;
        for (let i = 1; i < fd.length; i++) { const m = Math.pow(10, fd[i] / 10), f = i * ctx.sampleRate / 4096; cNum += m * f; cDen += m; if (f < 200) low += m; }
        if (performance.now() - t0 < ms) requestAnimationFrame(tick); else res({ peak, rms: Math.sqrt(sum / n), hz: cNum / Math.max(1e-12, cDen), low: low / Math.max(1e-12, cDen) });
      };
      tick();
    });
  });
  const cap = (ms) => page.evaluate((ms) => window.__cap(ms), ms);
  await sleep(page, 600);
  const eng = await cap(800);
  check('engine rumble is audible and low-pitched at idle', eng.rms > 0.01 && eng.low > 0.6, `rms ${eng.rms.toFixed(3)}, ${Math.round(eng.low * 100)}% of energy below 200 Hz`);
  await page.evaluate(() => window.__game.vehicle.respawn(100, 10, -Math.PI / 2));
  await page.keyboard.down('KeyW'); await page.keyboard.down('Space'); await sleep(page, 700);
  const roar = await cap(300);
  await page.keyboard.press('KeyP'); await sleep(page, 700);
  await page.keyboard.up('Space'); await page.keyboard.up('KeyW');
  const hush = await cap(500);
  check('pausing in the middle of a boost silences engine and boost', roar.rms > 0.03 && hush.rms < 0.004, `boosting rms ${roar.rms.toFixed(3)} → paused rms ${hush.rms.toFixed(4)}`);
  // one-shots, measured in isolation while paused
  const fxOut = [];
  let fxOk = true;
  for (const [name, kind, lo, hi] of [['cannon', 'ui', 80, 4000], ['ballfire', 'ui', 40, 1500], ['explosion', 'hit', 60, 1500], ['concrete', 'hit', 60, 900], ['metal', 'hit', 300, 4000], ['glass', 'hit', 3000, 20000]]) {
    const pr = cap(kind === 'hit' && name === 'explosion' ? 1300 : 700);
    await page.evaluate(([name, kind]) => { const A = window.__game.audio; if (kind === 'ui') A.ui(name); else A.hit(name, A.lx + 8, A.ly, A.lz + 8, 1); }, [name, kind]);
    const r = await pr; await sleep(page, 250);
    const ok = r.peak > 0.1 && r.peak < 1 && r.hz >= lo && r.hz <= hi; if (!ok) fxOk = false;
    fxOut.push(`${name} peak ${r.peak.toFixed(2)} @ ${Math.round(r.hz)} Hz${ok ? '' : ' (!)'}`);
  }
  check('cannon, wrecking ball, explosion, concrete, metal and glass sounds are audible in the right band', fxOk, fxOut.join(' · '));
  await page.keyboard.press('KeyP'); await sleep(page, 200);
  await page.keyboard.press('KeyM'); await sleep(page, 300);
  { const pr = cap(500); await page.evaluate(() => window.__game.audio.ui('cannon')); const r = await pr; check('mute really is silent', r.peak < 0.001, `peak ${r.peak.toFixed(4)}`); }
  await page.keyboard.press('KeyM'); await sleep(page, 200);

  // ------------------------------------------------------------------ 3. jump + slam
  section('Ramp jump + mid-air slam');
  await page.evaluate(() => { const G = window.__game, f = G.onLanding; window.__land = []; G.onLanding = (v, impact, slam) => { window.__land.push({ impact, slam, z: v.z }); f(v, impact, slam); }; });
  // jump 1: boost up the canal ramp and fly across
  await page.evaluate(() => window.__game.vehicle.respawn(0, 112, Math.PI));
  await page.keyboard.down('KeyW'); await page.keyboard.down('Space');
  let maxY = 0;
  for (let i = 0; i < 50; i++) { await sleep(page, 40); const q = await state(page); maxY = Math.max(maxY, q.y); }
  await page.keyboard.up('Space'); await page.keyboard.up('KeyW');
  let land = await page.evaluate(() => window.__land.splice(0));
  check('ramp launches the rig clean over the canal', land.length > 0 && land[0].z < 52, `peak height ${maxY.toFixed(1)} m, touched down at z=${land.length ? land[0].z.toFixed(0) : '?'} (ramp lip z=78, canal spans 52..72)`);
  // jump 2: tap Space again in mid-air
  await page.evaluate(() => window.__game.vehicle.respawn(0, 112, Math.PI));
  await sleep(page, 3000); // let the boost meter refill a little
  await page.keyboard.down('KeyW'); await page.keyboard.down('Space');
  let air = false;
  for (let i = 0; i < 50; i++) {
    await sleep(page, 40); const q = await state(page);
    if (!q.grounded && !air && q.y > 1.8) { air = true; await page.keyboard.up('Space'); await sleep(page, 30); await page.keyboard.down('Space'); }
  }
  await page.keyboard.up('Space'); await page.keyboard.up('KeyW');
  land = await page.evaluate(() => window.__land.splice(0));
  check('Space in mid-air triggers the ground slam', land.some((l) => l.slam), land.map((l) => `landing impact ${l.impact.toFixed(0)} m/s${l.slam ? ' (slam shockwave)' : ''}`).join(', '));
  await page.evaluate(() => window.__game.vehicle.respawn(20, 40, 0));
  await page.keyboard.down('KeyW'); await sleep(page, 2600); await page.keyboard.up('KeyW');
  s = await state(page);
  check('rig can wade through the canal and climb out', s.z > 76 && Math.abs(s.y) < 0.3, `z=${s.z.toFixed(0)}`);

  // ------------------------------------------------------------------ 4. structural collapse
  section('Structural collapse (knock out one side of a 12-storey tower)');
  await page.keyboard.press('KeyR'); await sleep(page, 700);
  s = await state(page);
  check('R resets the city', s.dest === 0 && s.damage === 0 && s.debris === 0 && s.state === 'play');
  const tower = await page.evaluate(() => {
    const G = window.__game, S = G.structures, st = S.structs.find((q) => q.name === 'Azure Plaza One');
    window.__tower = st;
    const top = Math.max(...st.pieces.map((p) => p.y));
    return { pieces: st.pieces.length, top, upper: st.pieces.filter((p) => p.y > top * 0.5).length };
  });
  await frameProbe(page);
  // four cannon-shell-sized blasts along the ground floor of the east face
  for (const [x, z] of [[-58.5, -24], [-58.5, -19], [-58.5, -29], [-63, -24]]) { await page.evaluate(([x, z]) => window.__game.weapons.explode(x, 2, z, 8.4, 1), [x, z]); await sleep(page, 220); }
  const early = await page.evaluate(() => { const st = window.__tower, top = Math.max(...st.pieces.map((p) => p.y)); return { upperIntact: st.pieces.filter((p) => p.y > top * 0.5 && p.state === 0).length, upperMoving: st.pieces.filter((p) => p.y > top * 0.5 && p.state === 1).length }; });
  let minFps = 99, maxDebris = 0, maxPhys = 0, tilted = 0;
  for (let i = 0; i < 24; i++) {
    await sleep(page, 400); const q = await state(page);
    minFps = Math.min(minFps, q.fps); maxDebris = Math.max(maxDebris, q.debris); maxPhys = Math.max(maxPhys, q.physMs);
    tilted = Math.max(tilted, await page.evaluate(() => { let m = 0; for (const c of window.__game.structures.compounds) { const r = c.body.rotation(); m = Math.max(m, 2 * Math.acos(Math.min(1, Math.abs(r.w))) * 57.3); } return m; }));
  }
  const fs1 = await frameStats(page);
  const after = await page.evaluate(() => { const st = window.__tower, top = Math.max(...st.pieces.map((p) => p.y)); return { down: !!st.down, gone: st.pieces.filter((p) => p.state >= 2).length, n: st.pieces.length, standingUpper: st.pieces.filter((p) => p.y > top * 0.5 && p.state === 0).length }; });
  s = await state(page);
  check('blasting the base did not delete the upper floors (they are still pieces)', early.upperIntact + early.upperMoving > tower.upper * 0.8, `${early.upperMoving} upper pieces already moving as a rigid chunk, ${early.upperIntact} still attached, of ${tower.upper}`);
  check('upper floors tilt and topple as multi-piece chunks', tilted > 25, `max chunk tilt ${tilted.toFixed(0)}°`);
  check('tower ends up demolished into debris', after.down && after.standingUpper === 0, `${after.gone}/${after.n} pieces broken, none of the upper half standing`);
  check('collapse scores damage + combo', s.damage > 100 && s.maxMult >= 3, `$${s.damage.toFixed(0)}M, best combo x${s.maxMult}, destruction ${s.dest.toFixed(1)}%`);
  check('frame rate holds during the collapse', minFps >= 50 && fs1.max < 80, `min ${minFps.toFixed(0)} fps, avg ${fs1.avgFps.toFixed(0)} fps, worst frame ${fs1.max.toFixed(0)} ms, physics peak ${maxPhys.toFixed(1)} ms/step`);
  check('debris is capped', maxDebris <= 950, `peak ${maxDebris} debris bodies (hard cap 950)`);
  let bad = await finite(page);
  check('no NaN in render buffers', bad.length === 0, bad.join(','));

  // real cannon fire: park in front of a 10-storey tower and sweep the base with the mouse
  await page.keyboard.press('KeyR'); await sleep(page, 700);
  const face = await page.evaluate(() => {
    const G = window.__game, st = G.structures.structs.find((q) => q.name === 'Silverline HQ'); window.__tower = st;
    const base = st.pieces.filter((q) => q.kind === 0 && q.y < 4);
    const z1 = Math.max(...base.map((p) => p.z)), x0 = Math.min(...base.map((p) => p.x)), x1 = Math.max(...base.map((p) => p.x));
    G.vehicle.respawn((x0 + x1) / 2, z1 + 26, Math.PI);
    const W = G.weapons, f = W.fireShell.bind(W); window.__shots = 0; W.fireShell = () => { const ok = f(); if (ok) window.__shots++; return ok; };
    return { x0, x1, z1 };
  });
  await sleep(page, 1300);
  await page.mouse.down();
  let shellsToDrop = -1;
  for (let i = 0; i < 40 && shellsToDrop < 0; i++) {
    const u = 0.5 + 0.5 * Math.sin(i * 0.5);
    const pt = await page.evaluate(([x, z]) => { const G = window.__game; const v = G.camera.position.clone().set(x, 2.5, z).project(G.camera); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; }, [face.x0 + (face.x1 - face.x0) * u, face.z1]);
    await page.mouse.move(pt.x, pt.y); await sleep(page, 300);
    const d = await page.evaluate(() => ({ down: !!window.__tower.down, shots: window.__shots }));
    if (d.down) shellsToDrop = d.shots;
  }
  await page.mouse.up();
  await page.evaluate(() => { delete window.__game.weapons.fireShell; });
  check('real cannon shells swept along the base bring a 10-storey tower down', shellsToDrop > 0 && shellsToDrop <= 14, shellsToDrop > 0 ? `${shellsToDrop} shells` : 'still standing after 12 s of fire');

  // ------------------------------------------------------------------ 4b. progressive collapse
  section('Mid-height blast → progressive (pancake) collapse');
  await page.keyboard.press('KeyR'); await sleep(page, 700);
  const mid = await page.evaluate(() => {
    const G = window.__game, S = G.structures, st = S.structs.find((q) => q.name === 'Bronze Exchange'); window.__tower = st;
    const top = Math.max(...st.pieces.map((p) => p.y)), xs = st.pieces.map((p) => p.x), zs = st.pieces.map((p) => p.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), y = top * 0.5, W = G.weapons;
    for (const [x, z] of [[x1, st.cz], [st.cx, z1], [st.cx, st.cz], [x0, st.cz], [st.cx, z0]]) W.explode(x, y, z, 8.4, 1);
    const stand = st.pieces.filter((p) => p.state === 0);
    return { y, n: st.pieces.length, lowerStanding: stand.filter((p) => p.y < y - 6).length, storeys: st.groups.filter((g) => g).length };
  });
  let pan = null, panT = 0;
  for (; panT < 16; panT++) {
    await sleep(page, 1000);
    pan = await page.evaluate(() => { const st = window.__tower, stand = st.pieces.filter((p) => p.state === 0); return { standing: stand.length, top: stand.length ? Math.max(...stand.map((p) => p.y)) : 0, failed: st.groups.filter((g) => g && g.failed).length, fps: window.__game.fps }; });
    if (pan.standing === 0) break;
  }
  check('lower floors were intact right after the blast', mid.lowerStanding > 60, `${mid.lowerStanding} pieces standing below the blast at ${mid.y.toFixed(0)} m`);
  check('falling upper block crushes the floors below, storey by storey, to the ground', pan.standing <= 8 && pan.failed === mid.storeys, `${pan.failed}/${mid.storeys} storeys failed, ${pan.standing} pieces left standing (top at ${pan.top.toFixed(0)} m) after ${panT + 1} s, ${pan.fps.toFixed(0)} fps`);

  // ------------------------------------------------------------------ 5. stress
  section('Stress: collapse every landmark tower at once');
  await page.keyboard.press('KeyR'); await sleep(page, 700);
  const nT = await page.evaluate(() => {
    const G = window.__game, S = G.structures; let n = 0;
    for (const st of S.structs) {
      if (!st.landmark || /Bridge|Viaduct|Fountain/.test(st.name)) continue; n++;
      const base = st.pieces.filter((p) => p.kind === 0 && p.y < 4 && p.state === 0).sort((a, b) => a.x - b.x);
      for (let i = 0; i < base.length * 0.6; i++) S.breakPiece(base[i], 2, 4, 2, 0);
    }
    return n;
  });
  await frameProbe(page);
  await page.evaluate(() => { window.__loud = window.__cap(11000); });
  minFps = 99; maxDebris = 0; maxPhys = 0;
  for (let i = 0; i < 30; i++) { await sleep(page, 400); const q = await state(page); minFps = Math.min(minFps, q.fps); maxDebris = Math.max(maxDebris, q.debris); maxPhys = Math.max(maxPhys, q.physMs); }
  const fs2 = await frameStats(page);
  // above the soft cap, debris is recycled once it sleeps or is older than 14 s
  let settle = 12; s = await state(page);
  while (s.debris > 660 && settle < 24) { await sleep(page, 1000); settle++; s = await state(page); }
  check(`${nT} skyscrapers collapsing together stay smooth`, minFps >= 45 && fs2.max < 120, `min ${minFps.toFixed(0)} fps, avg ${fs2.avgFps.toFixed(0)} fps, worst frame ${fs2.max.toFixed(0)} ms, physics peak ${maxPhys.toFixed(1)} ms/step`);
  check('debris recycled back to the soft cap', maxDebris <= 950 && s.debris <= 660, `peak ${maxDebris} (hard cap 950), back to ${s.debris} within ${settle} s (soft cap 650)`);
  const loud = await page.evaluate(() => window.__loud);
  check('city-wide collapse is loud but never clips the audio output', loud.peak < 1 && loud.rms > 0.03, `peak ${loud.peak.toFixed(2)} of 1.0, rms ${loud.rms.toFixed(2)}`);
  check('destruction % climbs', s.dest > 25, `${s.dest.toFixed(1)}% destroyed, $${s.damage.toFixed(0)}M, quality still "${s.quality}"`);
  bad = await finite(page);
  check('no NaN in render buffers after mass collapse', bad.length === 0, bad.join(','));
  // still drivable afterwards
  await page.evaluate(() => window.__game.vehicle.respawn(100, 10, -Math.PI / 2));
  const d0 = await state(page); await page.keyboard.down('KeyW'); await sleep(page, 1000); await page.keyboard.up('KeyW'); const d1 = await state(page);
  check('controls still responsive after the carnage', Math.abs(d1.x - d0.x) > 6);
  for (let i = 0; i < 3; i++) { await page.keyboard.press('KeyR'); await sleep(page, 500); }
  s = await state(page);
  const mem = await page.evaluate(() => ({ geo: window.__game.renderer.info.memory.geometries, bodies: window.__game.world.bodies.len() }));
  check('repeated resets rebuild cleanly', s.dest === 0 && s.debris === 0 && mem.geo < 200, `${mem.geo} geometries, ${mem.bodies} physics bodies`);
  await page.close();

  // ------------------------------------------------------------------ 6. timed run
  section('Timed run → results screen (5 s run via ?time=5)');
  page = await open(HTTP + '?time=5&mute=1');
  await page.click('#btnTimed'); await sleep(page, 500);
  s = await state(page);
  check('Timed Run button starts the countdown', s.mode === 'timed' && s.state === 'play' && s.timeLeft < 5 && s.timeLeft > 3.5, `timer ${s.hud.timer}`);
  await page.evaluate(() => window.__game.weapons.explode(24, 2, 32, 8.4, 1));
  await sleep(page, 5600);
  s = await state(page);
  const rank = await page.evaluate(() => document.getElementById('resRank').textContent + ' · ' + document.getElementById('resPct').textContent + ' · ' + document.getElementById('resDmg').textContent);
  check('time up → results overlay with rank', s.state === 'over' && s.results, rank);
  await page.click('#btnRetry'); await sleep(page, 500);
  s = await state(page);
  check('"Run it back" restarts a fresh timed run', s.state === 'play' && s.mode === 'timed' && s.dest === 0 && !s.results);
  await page.close();

  // ------------------------------------------------------------------ 7. file://
  section('Opening index.html directly (file://)');
  page = await open(FILE + '?auto=free&mute=1');
  await page.keyboard.down('KeyW'); await sleep(page, 1500); await page.keyboard.up('KeyW');
  s = await state(page);
  check('runs from file:// with no server', s.state === 'play' && s.speed > 5 && s.fps > 30, `${s.fps.toFixed(0)} fps`);
  await page.close();

  section('Console');
  check('zero console errors / warnings across all runs', errors.length === 0, errors.slice(0, 5).join(' | '));
} catch (e) {
  check('smoke test ran to completion', false, e.stack || String(e));
}
await browser.close();
server.close();
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
