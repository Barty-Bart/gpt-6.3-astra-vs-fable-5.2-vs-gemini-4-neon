// RUBBLE RIG — Downtown Demolition. Boot, game loop, camera, input, scoring.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RAPIER, initPhysics, createWorld, FIXED_DT, M, queryGroups } from './physics.js';
import { Structures, KIND } from './structures.js';
import { buildScenery, buildStructures, buildColliders, FOUNTAIN, VIADUCT } from './city.js';
import { Props } from './props.js';
import { Vehicle } from './vehicle.js';
import { Weapons } from './weapons.js';
import { FX } from './fx.js';
import { AudioSys } from './audio.js';
import { Hud, fmtMoney, fmtTime } from './hud.js';
import { createSky } from './sky.js';
import { mulberry32, clamp, damp, lerp, angleDelta } from './util.js';

const params = new URLSearchParams(location.search);
const TIMED_SECONDS = Number(params.get('time')) || 120;
const QUALITY = [
  { name: 'ultra', pr: 2, bloom: true, shadow: 4096 },
  { name: 'high', pr: 1.5, bloom: true, shadow: 4096 },
  { name: 'medium', pr: 1.2, bloom: true, shadow: 2048 },
  { name: 'low', pr: 1, bloom: false, shadow: 2048 },
  { name: 'potato', pr: 0.75, bloom: false, shadow: 1024 },
];

const G = {
  COMBO_TIME: 3.6,
  scene: null, camera: null, renderer: null, world: null, events: null, cmap: new Map(),
  time: 0, frame: 0, fps: 60, state: 'menu', mode: 'free', timeLeft: TIMED_SECONDS, elapsed: 0, paused: false,
  camMode: 0, quality: 0, qualityLocked: false, qualityName: '',
  perf: { heavy: false, low: false, physMs: 0 },
  score: { damage: 0, chain: 0, mult: 1, comboT: 0, maxMult: 1, props: 0 },
  totalValue: 1, destruction: 0,
};
window.__game = G;

const input = { throttle: 0, steer: 0, boost: false, slam: false };
const keys = new Set();
const mouse = { x: 0, y: 0, px: innerWidth / 2, py: innerHeight / 2, down: false };
let composer, bloomPass, sky, scenery, hud;
let acc = 0, last = 0, fpsAcc = 0, fpsN = 0, lowT = 0, warm = 0;
const camPos = new THREE.Vector3(60, 40, 90), camLook = new THREE.Vector3(0, 10, 0);
let camYawOff = 0, camFov = 58, menuAngle = 0.6, camBlock = 0, widePick = 0, wideHold = 0;
const WIDE = [[44, 50, 56], [30, 76, 38], [14, 98, 18]];
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _dir = new THREE.Vector3();

// ------------------------------------------------------------------------------ scoring
function addDamage(value, weight = 1) {
  const sc = G.score;
  if (G.state !== 'play') return;
  sc.chain += weight; sc.comboT = G.COMBO_TIME;
  const m = Math.min(10, 1 + Math.floor(Math.sqrt(sc.chain / 6)));
  if (m > sc.mult) { sc.mult = m; if (m > sc.maxMult) sc.maxMult = m; G.audio.ui('combo'); if (m === 5 || m === 10) hud.toast(m === 10 ? 'Max combo x10' : 'Combo x5'); }
  sc.damage += value * sc.mult;
}

G.onPieceDestroyed = (p) => { addDamage(p.value); G.audio.addRumble(0.012 + p.mass * 0.0012); };
G.onPropDestroyed = (p) => { G.score.props += p.T.value; addDamage(p.T.value, p.type === 'cone' || p.type === 'bin' ? 0.5 : 2); };
G.onStructureDown = (s) => {
  if (G.state !== 'play') return;
  const bonus = s.value * 0.25 * G.score.mult;
  G.score.damage += bonus;
  if (s.name === 'Kiosk') return;
  hud.toast(`${s.name} destroyed`, `+${fmtMoney(bonus)}`);
  G.audio.ui('down');
};
G.onStoreyFail = (s, g) => { G.audio.addRumble(0.5); G.fx.shakeAt(s.cx, 10, s.cz, 0.25, 200); };
G.onCompoundRelease = (comp, s, solid, t) => {
  G.audio.addRumble(Math.min(0.9, solid * 0.01));
  if (solid > 40) { G.fx.shakeAt(t.x, t.y, t.z, 0.3, 260); G.fx.hitStop(0.06); }
};
G.onCompoundImpact = (c, dv, cw) => {
  const big = Math.min(1, c.mass / 600);
  G.fx.dustBudget += 6 + big * 14;
  const n = 2 + Math.round(big * 7);
  for (let i = 0; i < n; i++) G.fx.dustPuff(cw.x + (Math.random() - 0.5) * 12 * big, Math.max(0.5, cw.y - 4 + Math.random() * 3), cw.z + (Math.random() - 0.5) * 12 * big, 1.3 + big * 1.6, 1);
  G.fx.shakeAt(cw.x, cw.y, cw.z, clamp(dv * 0.012 * (0.3 + big), 0, 0.55), 240);
  G.audio.hit('concrete', cw.x, cw.y, cw.z, 0.6 + big);
  G.audio.addRumble(0.12 + big * 0.5);
  if (big > 0.5 && dv > 8) G.fx.hitStop(0.05);
};
G.onCarExploded = (p) => { if (G.state === 'play') { G.score.carBooms = (G.score.carBooms || 0) + 1; if (G.score.carBooms % 4 === 0) hud.toast('Chain reaction', `${G.score.carBooms} vehicles`); } };
G.onTrainDerailed = (p) => { if (G.state === 'play' && G.time - (G.lastDerail || -99) > 6) { G.lastDerail = G.time; hud.toast('Train derailed', '+bonus'); G.score.damage += 6 * G.score.mult; } };
G.onRam = (o, speed) => {};
G.onExplosion = (x, y, z, broke) => { G.audio.addRumble(0.25); };
G.onLanding = (v, impact, slam) => {
  if (slam) {
    const R = clamp(8 + impact * 0.22, 9, 17);
    G.weapons.explode(v.x, v.y + 0.6, v.z, R, 1.15, false, false);
    G.fx.shake(0.75); G.fx.hitStop(0.08); G.audio.ui('land');
    G.fx.sparks(v.x, v.y + 0.3, v.z, 30, 16);
    if (G.state === 'play') hud.toast('Ground slam');
  } else if (impact > 11) {
    G.fx.dustBudget += 10; for (let i = 0; i < 6; i++) G.fx.dustPuff(v.x, v.y + 0.3, v.z, 1.2, 1);
    G.fx.shake(clamp(impact * 0.014, 0.1, 0.4)); G.audio.ui('land');
    if (impact > 20) G.weapons.explode(v.x, v.y + 0.5, v.z, 6, 0.5, true, false);
  }
};

// ------------------------------------------------------------------------------ world lifecycle
function resetWorld() {
  if (G.world) { G.structures.dispose(); G.events.free(); G.world.free(); }
  G.cmap.clear();
  G.world = createWorld();
  G.events = new RAPIER.EventQueue(true);
  const rng = mulberry32(Number(params.get('seed')) || 20261212);
  G.structures = new Structures(G, rng);
  buildStructures(G, G.structures, rng);
  buildColliders(G);
  G.props.clear(); G.props.build(rng);
  G.vehicle.respawn(); G.vehicle.attach(G.world);
  G.weapons.reset(); G.fx.reset();
  G.world.step(G.events); G.events.clear(); // prime broad-phase so scene queries work on the first frame
  Object.assign(G.score, { damage: 0, chain: 0, mult: 1, comboT: 0, maxMult: 1, props: 0, carBooms: 0 });
  G.totalValue = G.structures.totalValue + G.props.totalValue;
  G.time = 0; G.elapsed = 0; G.timeLeft = TIMED_SECONDS; G.destruction = 0; G.lastDerail = -99;
  G.fountain = G.structures.structs.find((s) => s.name === 'Founders Fountain');
  acc = 0;
}

function startGame(mode) {
  G.audio.init();
  if (G.state !== 'menu' || G.time > 0.5) resetWorld();
  G.mode = mode; G.state = 'play'; G.paused = false;
  hud.el.start.classList.add('hide'); hud.el.results.classList.add('hide'); hud.el.paused.classList.add('hide');
  hud.showPlay(true);
  hud.helpT = 14; hud.el.pHelp.classList.remove('dim');
  document.getElementById('view').focus();
}
function endRun() {
  G.state = 'over';
  hud.results(G.destruction * 100, G.score.damage, G.score.maxMult, G.timeLeft);
  hud.el.cross.style.display = 'none';
  G.audio.ui('end');
}
function toggleMode() {
  if (G.state === 'menu') return;
  if (G.mode === 'timed') { G.mode = 'free'; if (G.state === 'over') { G.state = 'play'; hud.el.results.classList.add('hide'); hud.showPlay(true); } hud.toast('Free roam'); }
  else { startGame('timed'); hud.toast('Timed run', fmtTime(TIMED_SECONDS)); }
  G.audio.ui('click');
}
function setQuality(q, lock = false) {
  G.quality = clamp(q, 0, QUALITY.length - 1);
  if (lock) G.qualityLocked = true;
  const Q = QUALITY[G.quality];
  G.qualityName = Q.name;
  G.perf.low = G.quality >= 3;
  G.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, Q.pr));
  sky.setShadowSize(Q.shadow);
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight;
  // HUD is laid out for 1280x720 and scales with the window
  document.documentElement.style.setProperty('--ui', clamp(Math.min(w / 1280, h / 720), 0.55, 1.35).toFixed(3));
  G.renderer.setSize(w, h, false);
  composer.setPixelRatio(G.renderer.getPixelRatio());
  composer.setSize(w, h);
  G.camera.aspect = w / h; G.camera.updateProjectionMatrix();
}

// ------------------------------------------------------------------------------ input
function readKeys() {
  const k = (c) => keys.has(c);
  input.throttle = (k('KeyW') || k('ArrowUp') ? 1 : 0) - (k('KeyS') || k('ArrowDown') ? 1 : 0);
  input.steer = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0);
  input.boost = k('Space');
}
function bindInput(canvas) {
  addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (G.state === 'menu') { if (e.code === 'Enter') startGame('timed'); return; }
    switch (e.code) {
      case 'Space': input.slam = true; break;
      case 'KeyR': { const m = G.mode; resetWorld(); G.state = 'play'; G.mode = m; hud.el.results.classList.add('hide'); hud.showPlay(true); hud.toast('City reset'); G.audio.ui('click'); break; }
      case 'KeyC': G.camMode = (G.camMode + 1) % 2; G.audio.ui('click'); break;
      case 'KeyM': G.audio.init(); G.audio.toggleMute(); break;
      case 'KeyT': toggleMode(); break;
      case 'KeyG': setQuality((G.quality + 1) % QUALITY.length, true); hud.toast(`Graphics: ${G.qualityName}`); break;
      case 'KeyH': hud.el.pHelp.classList.toggle('dim'); hud.helpT = 0; break;
      case 'KeyP': case 'Escape': if (G.state === 'play') { G.paused = !G.paused; hud.el.paused.classList.toggle('hide', !G.paused); } break;
      case 'KeyF': case 'KeyQ': case 'KeyE': if (G.state === 'play' && !G.paused) { if (!G.weapons.fireBall()) G.audio.ui('empty'); } break;
      case 'Enter': if (G.state === 'over') startGame('timed'); break;
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); mouse.down = false; });
  addEventListener('mousemove', (e) => { mouse.px = e.clientX; mouse.py = e.clientY; mouse.x = (e.clientX / innerWidth) * 2 - 1; mouse.y = -(e.clientY / innerHeight) * 2 + 1; });
  canvas.addEventListener('mousedown', (e) => {
    G.audio.init();
    if (G.state !== 'play' || G.paused) return;
    if (e.button === 0) mouse.down = true;
    else if (e.button === 2) { if (!G.weapons.fireBall()) G.audio.ui('empty'); }
    e.preventDefault();
  });
  addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
  addEventListener('contextmenu', (e) => e.preventDefault());
  addEventListener('resize', resize);
  document.getElementById('btnTimed').onclick = () => startGame('timed');
  document.getElementById('btnFree').onclick = () => startGame('free');
  document.getElementById('btnRetry').onclick = () => startGame('timed');
  document.getElementById('btnRoam').onclick = () => { G.mode = 'free'; G.state = 'play'; hud.el.results.classList.add('hide'); hud.showPlay(true); };
  document.getElementById('modeBtn').onclick = toggleMode;
  document.getElementById('muteBtn').onclick = () => { G.audio.init(); G.audio.toggleMute(); };
  document.getElementById('camBtn').onclick = () => { G.camMode = (G.camMode + 1) % 2; };
}

// ------------------------------------------------------------------------------ simulation
function stepOnce() {
  G.time += FIXED_DT; G.frame++;
  const playing = G.state === 'play';
  G.vehicle.step(FIXED_DT, playing ? input : { throttle: 0, steer: 0, boost: false, slam: false });
  input.slam = false;
  G.props.preStep(FIXED_DT, G.time);
  G.weapons.preStep(FIXED_DT);
  G.structures.preStep();
  const t0 = performance.now();
  G.world.step(G.events);
  const S = G.structures;
  G.events.drainContactForceEvents((ev) => S.onContactForce(ev.collider1(), ev.collider2(), ev.totalForceMagnitude()));
  S.postStep(G.time);
  G.props.postStep(G.time);
  G.weapons.postStep();
  const ms = performance.now() - t0;
  G.perf.physMs = lerp(G.perf.physMs, ms, 0.1);
  G.perf.heavy = G.perf.physMs > 8.5;

  if (playing) {
    const sc = G.score;
    if (sc.comboT > 0) { sc.comboT -= FIXED_DT; if (sc.comboT <= 0) { sc.chain = 0; sc.mult = 1; } }
    G.elapsed += FIXED_DT;
    if (G.mode === 'timed') {
      const before = Math.ceil(G.timeLeft);
      G.timeLeft -= FIXED_DT;
      if (G.timeLeft <= 10 && Math.ceil(G.timeLeft) !== before && G.timeLeft > 0) G.audio.ui('tick');
      if (G.timeLeft <= 0) { G.timeLeft = 0; endRun(); }
    }
  }
  G.destruction = Math.min(1, (S.destroyedValue + G.score.props) / G.totalValue);
  // nothing left to wreck: stop the clock early
  if (G.mode === 'timed' && G.state === 'play' && G.destruction >= 0.985) endRun();
}

function updateAim() {
  const cam = G.camera, v = G.vehicle;
  _v.set(mouse.x, mouse.y, 0.5).unproject(cam);
  _dir.copy(_v).sub(cam.position).normalize();
  const ray = new RAPIER.Ray(cam.position, _dir);
  const hit = G.world.castRay(ray, 600, true, undefined, queryGroups(M.GROUND | M.STATIC | M.DEBRIS | M.PROP));
  const t = hit ? hit.timeOfImpact : 260;
  v.aim.copy(cam.position).addScaledVector(_dir, t);
}

function updateCamera(dt) {
  const cam = G.camera, v = G.vehicle;
  const vx = v.rx ?? v.x, vy = v.ry ?? v.y, vz = v.rz ?? v.z, yaw = v.ryaw ?? v.yaw;
  let fovT = 58;
  if (G.debugCam) { // test hook: fixed camera
    camPos.set(...G.debugCam.pos); camLook.set(...G.debugCam.look); fovT = G.debugCam.fov || 50;
  } else if (G.state === 'menu') {
    menuAngle += dt * 0.05;
    _v.set(Math.sin(menuAngle) * 150, 62, 20 + Math.cos(menuAngle) * 150);
    camPos.lerp(_v, 1 - Math.exp(-2 * dt)); camLook.lerp(_v2.set(0, 16, -20), 1 - Math.exp(-2 * dt));
    fovT = 46;
  } else if (G.state === 'over') {
    menuAngle += dt * 0.12;
    _v.set(vx + Math.sin(menuAngle) * 46, vy + 24, vz + Math.cos(menuAngle) * 46);
    // pull the orbit in front of any tower that would hide the rig
    _dir.set(_v.x - vx, _v.y - (vy + 4), _v.z - vz); const ol = _dir.length(); _dir.multiplyScalar(1 / ol);
    const oh = G.world.castRay(new RAPIER.Ray({ x: vx, y: vy + 4, z: vz }, _dir), ol, true, undefined, queryGroups(M.STATIC));
    if (oh) _v.set(vx, vy + 4, vz).addScaledVector(_dir, Math.max(9, oh.timeOfImpact - 2.5));
    camPos.lerp(_v, 1 - Math.exp(-1.5 * dt)); camLook.lerp(_v2.set(vx, vy + 4, vz), 1 - Math.exp(-3 * dt));
    fovT = 50;
  } else if (G.camMode === 0) {
    // chase: behind the rig, swinging a little toward the cursor so you can aim around corners
    camYawOff = damp(camYawOff, -mouse.x * 0.62, 3.5, dt);
    const a = yaw + camYawOff;
    const dist = 14.5 + v.speed * 0.05, height = 7.3 - mouse.y * 2.0 + v.speed * 0.02;
    let tx = vx - Math.sin(a) * dist, ty = vy + height, tz = vz - Math.cos(a) * dist;
    // keep the rig visible: tuck in low and close if solid structure is in the way
    const ox = vx, oy = vy + 3.4, oz = vz;
    _dir.set(tx - ox, ty - oy, tz - oz); const dl = _dir.length(); _dir.multiplyScalar(1 / dl);
    const hit = G.world.castRay(new RAPIER.Ray({ x: ox, y: oy, z: oz }, _dir), dl, true, undefined, queryGroups(M.STATIC), undefined, undefined,
      (col) => { const o = G.cmap.get(col.handle); return !!o && o.kind !== KIND.GLASS && o.kind !== KIND.DECO; });
    camBlock = damp(camBlock, hit ? 1 : 0, hit ? 12 : 3, dt);
    if (camBlock > 0.01) {
      const k = lerp(1, Math.max(6.5, (hit ? hit.timeOfImpact : dl) - 1) / dl, camBlock);
      tx = ox + (tx - ox) * k; tz = oz + (tz - oz) * k; ty = lerp(ty, vy + 3.7, camBlock);
    }
    _v.set(tx, ty, tz);
    camPos.lerp(_v, 1 - Math.exp(-9 * dt));
    _v2.set(vx + Math.sin(a) * 9, vy + 2.4 + mouse.y * 2.5, vz + Math.cos(a) * 9);
    camLook.lerp(_v2, 1 - Math.exp(-10 * dt));
    fovT = 58 + clamp(v.speed / 46, 0, 1) * 10 + (v.boosting ? 4 : 0);
  } else {
    // cinematic wide: high three-quarter view that climbs steeper when towers block the line of sight
    const ox = vx, oy = vy + 3, oz = vz;
    let pick = WIDE.length - 1;
    for (let i = 0; i < WIDE.length; i++) {
      const w = WIDE[i];
      _dir.set(w[0], w[1], w[2]); const dl = _dir.length(); _dir.multiplyScalar(1 / dl);
      if (!G.world.castRay(new RAPIER.Ray({ x: ox, y: oy, z: oz }, _dir), dl, true, undefined, queryGroups(M.STATIC))) { pick = i; break; }
    }
    if (pick !== widePick) { wideHold += dt; if (wideHold > (pick > widePick ? 0.25 : 1.6)) { widePick = pick; wideHold = 0; } } else wideHold = 0;
    const w = WIDE[widePick];
    _v.set(vx + w[0], vy + w[1], vz + w[2]);
    camPos.lerp(_v, 1 - Math.exp(-1.8 * dt));
    _v2.set(vx + v.vx * 0.5, vy + 4, vz + v.vz * 0.5 - 3);
    camLook.lerp(_v2, 1 - Math.exp(-4 * dt));
    fovT = 40;
  }
  camFov = damp(camFov, fovT, 4, dt);
  if (Math.abs(cam.fov - camFov) > 0.05) { cam.fov = camFov; cam.updateProjectionMatrix(); G.fx.setViewport(innerHeight * G.renderer.getPixelRatio(), cam.fov); }
  cam.position.copy(camPos);
  const tr = G.fx.trauma * G.fx.trauma;
  if (tr > 0.0005) {
    const t = performance.now() * 0.001;
    const s = G.camMode === 1 ? 2.2 : 1;
    cam.position.x += (Math.sin(t * 47.1) + Math.sin(t * 29.7)) * 0.42 * tr * s;
    cam.position.y += (Math.sin(t * 53.3) + Math.sin(t * 31.9)) * 0.36 * tr * s;
    cam.position.z += (Math.sin(t * 41.9) + Math.sin(t * 23.3)) * 0.42 * tr * s;
  }
  if (cam.position.y < 1.2) cam.position.y = 1.2;
  cam.lookAt(camLook);
  if (tr > 0.0005) cam.rotateZ(Math.sin(performance.now() * 0.037) * 0.035 * tr);
}

function frame(now) {
  requestAnimationFrame(frame);
  const realDt = Math.min(0.1, (now - last) / 1000 || 0.016);
  last = now;
  // fps + adaptive quality
  fpsAcc += realDt; fpsN++;
  if (fpsAcc >= 0.5) {
    G.fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0;
    warm += 0.5;
    if (!G.qualityLocked && warm > 4 && document.visibilityState === 'visible') {
      if (G.fps < 53) { lowT += 0.5; if (lowT >= 2.5 && G.quality < QUALITY.length - 1) { setQuality(G.quality + 1); lowT = 0; } } else lowT = 0;
    }
  }
  const fx = G.fx;
  let scale = 1;
  if (fx.hitStopT > 0) { fx.hitStopT -= realDt; scale = 0.05; }
  if (G.state === 'over') scale *= 0.35;
  if (G.paused) scale = 0;
  const dt = realDt * scale;

  readKeys();
  if (G.state === 'play' && !G.paused && mouse.down) G.weapons.fireShell();

  acc += dt;
  let n = 0;
  while (acc >= FIXED_DT && n < 3) { stepOnce(); acc -= FIXED_DT; n++; }
  if (acc > FIXED_DT) acc = FIXED_DT * 0.5; // running behind: drop time instead of spiralling
  const alpha = acc / FIXED_DT;

  G.vehicle.render(alpha, dt);
  G.structures.sync(alpha, dt);
  G.props.sync(alpha);
  G.props.update(dt);
  G.weapons.update(dt, alpha);
  if (G.fountain && !G.fountain.down && dt > 0) { for (let i = 0; i < 2; i++) fx.waterJet(FOUNTAIN.x + (Math.random() - 0.5) * 7, 0.6, FOUNTAIN.z + (Math.random() - 0.5) * 7); }
  fx.update(dt, realDt);
  updateCamera(realDt);
  updateAim();
  sky.update(G.state === 'menu' ? camLook : G.vehicle.model.root.position, now * 0.001, G.camera.position);
  scenery.update(now * 0.001);

  // train horn as it rolls into town
  const tl = G.props.trainLane;
  if (tl && tl.cars.length) { const lead = tl.cars[0]; if (lead.x > -150 && lead.ox <= -150) G.audio.hit('trainhorn', lead.x, lead.y, lead.z, 1.6); }

  const v = G.vehicle;
  G.camera.getWorldDirection(_dir);
  G.audio.setListener(G.camera.position.x, G.camera.position.y, G.camera.position.z, -_dir.z, _dir.x);
  const live = G.state !== 'menu' && !G.paused;
  G.audio.update(realDt, clamp(v.speed / 46, 0, 1), G.state === 'play' && live ? Math.abs(input.throttle) : 0, v.boosting && live, live);
  hud.crosshair(mouse.px, mouse.py, mouse.down);
  hud.update(realDt);

  if (QUALITY[G.quality].bloom) composer.render(realDt); else G.renderer.render(G.scene, G.camera);
}

// ------------------------------------------------------------------------------ boot
async function boot() {
  hud = G.hud = new Hud(G);
  try {
    await initPhysics();
    const canvas = document.getElementById('view');
    const renderer = G.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    G.scene = new THREE.Scene();
    G.camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.5, 1400);
    G.camera.position.copy(camPos);

    sky = createSky(G);
    scenery = buildScenery(G);
    G.fx = new FX(G);
    G.audio = new AudioSys();
    G.props = new Props(G);
    G.vehicle = new Vehicle(G);
    G.weapons = new Weapons(G);

    const rt = new THREE.WebGLRenderTarget(innerWidth, innerHeight, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(G.scene, G.camera));
    bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.3, 0.6, 0.95);
    composer.addPass(bloomPass);
    composer.addPass(new OutputPass());

    const q = params.get('q');
    setQuality(q != null ? Number(q) : (devicePixelRatio > 1.5 ? 1 : 0), q != null);
    G.fx.setViewport(innerHeight * renderer.getPixelRatio(), G.camera.fov);
    resetWorld();
    bindInput(canvas);
    if (params.get('mute')) G.audio.muted = true;
    const auto = params.get('auto');
    if (auto) startGame(auto === 'timed' ? 'timed' : 'free');
    hud.el.loading.classList.add('hide');
    G.ready = true;
    requestAnimationFrame(frame);
  } catch (e) {
    console.error(e);
    hud.el.loading.textContent = 'Failed to start';
    hud.el.err.textContent = String(e && e.stack || e);
  }
}
boot();
