// Soak test:  npm run soak   (optionally  SOAK_SECONDS=300 npm run soak)
// A simple bot plays a whole Timed Run through the real input path (keyboard + mouse events):
// it drives at the nearest standing structure, shells its ground-floor pillars, fires the
// wrecking ball, boosts down straights and backs out when it gets stuck. While it plays we
// watch for console errors, NaNs, frame-rate drops, the rig leaving the world or getting
// wedged, and finally check the results screen.
import { chromium } from 'playwright-core';

process.env.PORT = process.env.PORT || '8138';
const { server } = await import('./serve.mjs');
const SECONDS = Number(process.env.SOAK_SECONDS) || 120;
const W = 1440, H = 810;

const browser = await chromium.launch({ channel: 'chrome', headless: !process.env.HEADED, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
await page.goto(`http://127.0.0.1:${process.env.PORT}/index.html?time=${SECONDS}`);
await page.waitForFunction(() => window.__game && window.__game.ready, null, { timeout: 30000 });

// one call per bot tick: everything the bot needs to know, computed in the page
await page.evaluate(() => {
  const G = window.__game;
  let target = null, targetT = 0;
  const P = (window.__probe = { max: 0, n: 0, slow: 0, last: performance.now() });
  const tick = (t) => { const d = t - P.last; P.last = t; if (P.n > 5) { P.max = Math.max(P.max, d); if (d > 34) P.slow++; } P.n++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  window.__bot = () => {
    const S = G.structures, v = G.vehicle;
    const standing = (st) => st.pieces.filter((p) => p.kind === 0 && p.y < 4.5 && p.state === 0);
    if (!target || target.down || G.time - targetT > 16 || !standing(target).length) {
      let best = null, bd = 1e9;
      for (const st of S.structs) {
        if (st.down || st === target) continue;
        const ps = standing(st); if (!ps.length) continue;
        let d = 1e9; for (const p of ps) d = Math.min(d, Math.hypot(p.x - v.x, p.z - v.z));
        if (d < bd) { bd = d; best = st; }
      }
      target = best; targetT = G.time;
    }
    let aim = null, dist = 0;
    if (target) {
      let bd = 1e9;
      for (const p of standing(target)) { const d = Math.hypot(p.x - v.x, p.z - v.z); if (d < bd) { bd = d; aim = p; } }
      dist = bd;
    }
    let sx = 0, sy = 0, vis = false;
    if (aim) {
      const q = G.camera.position.clone().set(aim.x, Math.max(1.5, aim.y), aim.z).project(G.camera);
      sx = (q.x + 1) / 2 * innerWidth; sy = (1 - q.y) / 2 * innerHeight; vis = q.z < 1 && sx > 20 && sx < innerWidth - 20 && sy > 20 && sy < innerHeight - 20;
    }
    let finite = true, bad = '';
    const bufs = { structures: S.marr, crumbs: G.fx.crumbs.instanceMatrix.array, dust: G.fx.dust.pos, fire: G.fx.fire.pos };
    for (const T of new Set(G.props.list.map((p) => p.T))) bufs['prop:' + T.name] = T.mesh.instanceMatrix.array;
    for (const [name, a] of Object.entries(bufs)) for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { finite = false; bad = bad || `${name}[${i}] (instance ${Math.floor(i / 16)})`; break; }
    if (![v.x, v.y, v.z, v.yaw, v.pitch, v.roll, G.camera.position.x, G.camera.position.y, G.camera.position.z].every(Number.isFinite)) { finite = false; bad = bad || 'vehicle/camera'; }
    return {
      state: G.state, time: G.time, left: G.timeLeft, x: v.x, y: v.y, z: v.z, yaw: v.yaw, speed: v.speed, grounded: v.grounded, boost: v.boost,
      tname: target ? target.name : null, ax: aim ? aim.x : 0, az: aim ? aim.z : 0, dist, sx, sy, vis,
      fps: G.fps, phys: G.perf.physMs, debris: S.debris.length, comps: S.compounds.size, dest: S.destruction * 100, dmg: G.score.damage, mult: G.score.maxMult,
      quality: G.qualityName, finite, bad, ballReady: G.weapons.ballReady >= 1,
      down: S.structs.filter((s) => s.down).length, total: S.structs.length,
    };
  };
});

const held = new Set();
const key = async (code, on) => { if (on && !held.has(code)) { held.add(code); await page.keyboard.down(code); } else if (!on && held.has(code)) { held.delete(code); await page.keyboard.up(code); } };
let mouseDown = false;
const fire = async (on) => { if (on !== mouseDown) { mouseDown = on; if (on) await page.mouse.down(); else await page.mouse.up(); } };
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

await page.click('#btnTimed');
await page.waitForTimeout(400);
console.log(`Bot playing a ${SECONDS} s timed run…`);

let minFps = 99, maxPhys = 0, maxDebris = 0, stuckT = 0, reverseUntil = 0, forwardUntil = 0, stuckEpisodes = 0, longestStuck = 0, stuckRun = 0, outOfWorld = 0, nonFinite = 0, shots = 0, balls = 0, ticks = 0;
let firstBad = '', lastLog = 0, s = null, lastPos = null, travelled = 0;
const t0 = Date.now();
while (Date.now() - t0 < (SECONDS + 25) * 1000) {
  s = await page.evaluate(() => window.__bot());
  ticks++;
  if (s.state !== 'play') break;
  if (s.time > 3) { minFps = Math.min(minFps, s.fps); maxPhys = Math.max(maxPhys, s.phys); }
  maxDebris = Math.max(maxDebris, s.debris);
  if (!s.finite) { if (!nonFinite) firstBad = `${s.bad} at t=${s.time.toFixed(1)}s`; nonFinite++; }
  if (s.y < -3.5 || s.y > 30 || Math.abs(s.x) > 121 || Math.abs(s.z) > 121) outOfWorld++;
  if (lastPos) travelled += Math.hypot(s.x - lastPos.x, s.z - lastPos.z);
  lastPos = { x: s.x, z: s.z };

  const now = Date.now();
  const want = Math.atan2(s.ax - s.x, s.az - s.z), diff = wrap(want - s.yaw);
  let fwd = false, back = false, left = false, right = false, boost = false;
  if (now < reverseUntil) { back = true; left = diff < 0; right = diff >= 0; }
  else if (now < forwardUntil) { fwd = true; left = diff > 0; right = diff <= 0; }
  else if (s.tname) {
    if (Math.abs(diff) > 0.55) { if (s.dist < 24) back = true; else fwd = true; }   // facing the wrong way: swing the nose round
    else if (s.dist > 30) fwd = true; else if (s.dist < 15) back = true;
    left = diff > 0.12; right = diff < -0.12;
    if (back) { const t = left; left = right; right = t; }                          // steering reverses when backing up
    boost = fwd && s.dist > 70 && Math.abs(diff) < 0.25 && s.boost > 0.3;
    // wedged against something: back out and try another angle
    if ((fwd || back) && s.speed < 1.5) { stuckT += 0.1; stuckRun += 0.1; if (stuckT > 1.0) { if (fwd) reverseUntil = now + 1100; else forwardUntil = now + 900; stuckT = 0; stuckEpisodes++; } }
    else { stuckT = 0; longestStuck = Math.max(longestStuck, stuckRun); if (s.speed > 4) stuckRun = 0; }
  }
  await key('KeyW', fwd); await key('KeyS', back); await key('KeyA', left); await key('KeyD', right); await key('Space', boost);
  if (s.tname && s.vis) {
    await page.mouse.move(s.sx, s.sy);
    const shoot = s.dist < 80;
    if (shoot && !mouseDown) shots++;
    await fire(shoot);
    if (shoot && s.ballReady && s.dist < 60) { await page.keyboard.press('KeyF'); balls++; }
  } else { await fire(false); await page.mouse.move(W / 2 + Math.max(-500, Math.min(500, -diff * 500)), H * 0.42); }

  if (process.env.SOAK_DEBUG && ticks % 8 === 0) console.log(`    dbg t=${s.time.toFixed(1)} pos=${s.x.toFixed(0)},${s.z.toFixed(0)} yaw=${s.yaw.toFixed(2)} spd=${s.speed.toFixed(1)} tgt=${s.tname} dist=${s.dist.toFixed(0)} diff=${diff.toFixed(2)} vis=${s.vis} scr=${s.sx.toFixed(0)},${s.sy.toFixed(0)} keys=${[...held].join('+')} fire=${mouseDown}`);
  if (s.time - lastLog >= 15) { lastLog = s.time; console.log(`  t=${String(Math.round(s.time)).padStart(3)}s  ${s.dest.toFixed(1).padStart(5)}%  $${Math.round(s.dmg)}M  ${s.down}/${s.total} structures down  fps ${s.fps.toFixed(0)}  phys ${s.phys.toFixed(1)} ms  debris ${s.debris}  target: ${s.tname}`); }
  await page.waitForTimeout(80);
}
for (const k of [...held]) await key(k, false);
await fire(false);
await page.waitForTimeout(1200);

const end = await page.evaluate(() => {
  const G = window.__game, P = window.__probe;
  return { state: G.state, results: !document.getElementById('results').classList.contains('hide'), rank: document.getElementById('resRank').textContent, pct: document.getElementById('resPct').textContent, dmg: document.getElementById('resDmg').textContent, combo: document.getElementById('resCombo').textContent, worst: P.max, slow: P.slow, frames: P.n, quality: G.qualityName };
});
await browser.close();
server.close();

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? '  PASS' : '  FAIL'}  ${name}${detail ? '  — ' + detail : ''}`); };
console.log('');
check('run reached the results screen', end.state === 'over' && end.results, `rank ${end.rank} · ${end.pct} destroyed · ${end.dmg} · best combo ${end.combo}`);
check('bot actually played', travelled > 300 && s.down >= 3, `drove ${Math.round(travelled)} m, ${shots} bursts of cannon fire, ${balls} wrecking balls, ${s.down}/${s.total} structures brought down`);
check('zero console errors / warnings', errors.length === 0, errors.slice(0, 4).join(' | '));
check('no NaN in render or vehicle state', nonFinite === 0, firstBad);
check('rig never left the playable world', outOfWorld === 0);
check('rig never stayed wedged', longestStuck < 6, `${stuckEpisodes} back-out manoeuvres, longest time pushing against something ${longestStuck.toFixed(1)} s`);
check('frame rate held for the whole run', minFps >= 50 && end.slow / end.frames < 0.01, `min ${minFps.toFixed(0)} fps (0.5 s windows), ${end.slow} of ${end.frames} frames over 34 ms, worst frame ${end.worst.toFixed(0)} ms, physics peak ${maxPhys.toFixed(1)} ms/step, quality "${end.quality}"`);
check('debris stayed capped', maxDebris <= 950, `peak ${maxDebris}`);
const failed = results.filter((r) => !r).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
