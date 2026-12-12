// BEAT 4 — REAL DANGER. A dragged anchor (and a trawl net) snags the cable on
// the seabed and snaps it; a grapnel hooks the broken end and the camera
// rises with it to a cable-repair ship shown in cross-section.
import * as THREE from 'three';
import { PAL, col, ease, seg, lerp, clamp, smoothTrack, glow, TAU } from '../core/util.js';
import { cutout, sheet, roundedRectShape, shapeFromPoints, paperMat, keyLight } from '../core/paper.js';
import { buildOcean, hangingCloud, fibreMaterial } from '../core/ocean.js';
import { el, caption, reveal, project, makeCallout, setCallout } from '../core/captions.js';

const INK = '#22262a';

function disc(r, color, z = 0, seg = 40) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0, TAU, false);
  return cutout(s, { color, depth: 0.04, z, curveSegments: seg });
}
function ring(ro, ri, color, z = 0) {
  const s = new THREE.Shape();
  s.absarc(0, 0, ro, 0, TAU, false);
  const h = new THREE.Path();
  h.absarc(0, 0, ri, 0, TAU, true);
  s.holes.push(h);
  return cutout(s, { color, depth: 0.05, z, curveSegments: 32 });
}
function bar(w, h, x, y, color, z = 0, rot = 0, depth = 0.05) {
  const m = sheet(w, h, { color, depth, z });
  m.position.x = x; m.position.y = y; m.rotation.z = rot;
  return m;
}

// paper-cut anchor, upright (ring on top), about 2.6 units tall
function buildAnchor(color = INK) {
  const g = new THREE.Group();
  g.add(bar(0.17, 2.1, 0, 0.15, color));
  g.add(bar(0.95, 0.14, 0, 0.98, color));
  const rg = ring(0.21, 0.11, color); rg.position.set(0, 1.36, 0); g.add(rg);
  const pts = [];
  const c = [0, -0.1], ro = 1.02, ri = 0.84;
  for (let a = 198; a <= 342; a += 4) pts.push([c[0] + ro * Math.cos((a * Math.PI) / 180), c[1] + ro * Math.sin((a * Math.PI) / 180)]);
  for (let a = 342; a >= 198; a -= 4) pts.push([c[0] + ri * Math.cos((a * Math.PI) / 180), c[1] + ri * Math.sin((a * Math.PI) / 180)]);
  g.add(cutout(shapeFromPoints(pts), { color, depth: 0.05 }));
  for (const sx of [-1, 1]) g.add(cutout(shapeFromPoints([[sx * 1.2, -0.5], [sx * 0.74, -0.62], [sx * 0.9, 0.08]]), { color, depth: 0.05 }));
  return g;
}

function netTexture() {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 600;
  const g = c.getContext('2d');
  const path = new Path2D();
  path.moveTo(1000, 40); path.quadraticCurveTo(500, 150, 40, 270); path.quadraticCurveTo(10, 300, 40, 330); path.quadraticCurveTo(500, 450, 1000, 560);
  path.quadraticCurveTo(930, 300, 1000, 40);
  g.save(); g.clip(path);
  g.strokeStyle = '#1e2225'; g.lineWidth = 5;
  for (let i = -1200; i < 2200; i += 62) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 600, 600); g.stroke();
    g.beginPath(); g.moveTo(i, 600); g.lineTo(i + 600, 0); g.stroke();
  }
  g.restore();
  g.strokeStyle = '#1e2225'; g.lineWidth = 13; g.stroke(path);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---- cable repair ship, cut open ------------------------------------------
// Side elevation with the hull plating removed: two cable tanks (cable coiled
// round a central cone), the engine room, and the cable's path from the tank
// up round the cable engine, along the deck and over the bow sheave.
function buildShip() {
  const g = new THREE.Group();
  const DK = 2.1; // main deck height above the keel line at y = -1
  const HULL = '#262a2d';
  g.add(cutout(shapeFromPoints([[-5.3, DK], [-5.3, -0.5], [-4.8, -1.0], [3.9, -1.0], [4.9, -0.2], [5.55, DK + 0.08], [5.2, DK]]), { color: HULL, depth: 0.09 }));
  g.add(bar(10.25, 0.16, -0.18, 0.02, PAL.crimson, 0.092, 0, 0.02));
  // cut-away opening showing the inside
  const inside = cutout(roundedRectShape(8.4, 1.66, 0.1), { color: '#e7dcc3', depth: 0.03, z: 0.095 });
  inside.position.x = -0.75; inside.position.y = 1.13;
  g.add(inside);
  // two cable tanks: cable coiled in layers round a central cone
  const TANKS = [-3.5, -0.85];
  for (const tx of TANKS) {
    const tank = cutout(roundedRectShape(2.4, 1.42, 0.08), { color: '#cdbb93', depth: 0.03, z: 0.13 });
    tank.position.x = tx; tank.position.y = 1.11;
    g.add(tank);
    for (let row = 0; row < 7; row++) {
      const w = 2.12 - (row % 2) * 0.1;
      for (const sx of [-1, 1]) g.add(bar(w / 2 - 0.24, 0.105, tx + sx * (w / 4 + 0.12), 0.56 + row * 0.168, '#191b1d', 0.165, 0, 0.03));
    }
    g.add(cutout(shapeFromPoints([[tx - 0.21, 0.44], [tx + 0.21, 0.44], [tx + 0.07, 1.76], [tx - 0.07, 1.76]]), { color: '#f3ecd9', depth: 0.03, z: 0.165 }));
  }
  // engine room
  const eng = cutout(roundedRectShape(2.3, 1.3, 0.06), { color: PAL.slate, depth: 0.03, z: 0.13 });
  eng.position.x = 2.1; eng.position.y = 1.08;
  g.add(eng);
  for (let i = 0; i < 3; i++) { const d = disc(0.22, '#e7dcc3', 0.165); d.position.x = 1.45 + i * 0.65; d.position.y = 1.2; g.add(d); const h = disc(0.07, '#2c424c', 0.2, 16); h.position.x = 1.45 + i * 0.65; h.position.y = 1.2; g.add(h); }
  g.add(bar(1.95, 0.1, 2.1, 0.68, '#2c424c', 0.165, 0, 0.03));
  for (const bx of [-2.175, 0.6]) g.add(bar(0.08, 1.66, bx, 1.13, HULL, 0.17, 0, 0.03));
  // deck house, bridge, funnel, mast
  g.add(bar(2.5, 0.78, 1.9, DK + 0.39, '#f6f0df', 0.02, 0, 0.08));
  g.add(bar(1.5, 0.52, 2.35, DK + 1.04, '#f6f0df', 0.02, 0, 0.08));
  for (let i = 0; i < 5; i++) g.add(bar(0.17, 0.16, 1.8 + i * 0.27, DK + 1.08, HULL, 0.1, 0, 0.02));
  for (let i = 0; i < 5; i++) { const p = disc(0.075, HULL, 0.1, 16); p.position.x = 0.95 + i * 0.46; p.position.y = DK + 0.42; g.add(p); }
  g.add(bar(0.56, 0.95, 0.05, DK + 0.47, '#f6f0df', 0.02, 0, 0.08));
  g.add(bar(0.56, 0.22, 0.05, DK + 0.7, PAL.crimson, 0.1, 0, 0.02));
  g.add(bar(0.06, 1.0, 2.5, DK + 1.8, HULL, 0.04));
  g.add(bar(0.5, 0.05, 2.5, DK + 1.95, HULL, 0.04));
  const lamp = disc(0.07, PAL.crimson, 0.06, 16); lamp.position.x = 2.5; lamp.position.y = DK + 2.34; g.add(lamp);
  // stern A-frame
  g.add(bar(0.1, 1.75, -4.75, DK + 0.75, HULL, 0.04, -0.32));
  g.add(bar(0.1, 1.75, -4.15, DK + 0.75, HULL, 0.04, 0.32));
  g.add(bar(0.5, 0.09, -4.45, DK + 1.05, HULL, 0.04));
  // cable engine (drum) and bow sheave
  const drums = [];
  const mkWheel = (r) => {
    const w = new THREE.Group();
    w.add(disc(r, HULL, 0)); w.add(disc(r * 0.72, '#d9c7a2', 0.045)); w.add(disc(r * 0.2, HULL, 0.09));
    for (let i = 0; i < 3; i++) w.add(bar(r * 1.4, r * 0.11, 0, 0, HULL, 0.09, (i * Math.PI) / 3, 0.02));
    return w;
  };
  const DX = -1.25, WY = DK + 0.44;
  const drum = mkWheel(0.42); drum.position.set(DX, WY, 0.12); g.add(drum); drums.push(drum);
  g.add(cutout(shapeFromPoints([[4.3, DK], [5.2, DK], [5.62, DK + 0.4], [5.42, DK + 0.5]]), { color: HULL, depth: 0.06, z: 0.02 }));
  const sheave = mkWheel(0.4); sheave.position.set(5.62, WY, 0.1); g.add(sheave); drums.push(sheave);
  // the cable: out of the forward tank, up round the cable engine, along the
  // deck to the bow sheave
  const v = (x, y) => new THREE.Vector3(x, y, 0.22);
  const run = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      v(TANKS[1] - 0.45, 1.62), v(DX - 0.36, 1.98), v(DX - 0.47, WY - 0.05), v(DX - 0.34, WY + 0.3), v(DX, WY + 0.45),
      v(1, WY + 0.43), v(4.2, WY + 0.43), v(5.62, WY + 0.43),
    ], false, 'centripetal'), 80, 0.05, 8),
    new THREE.MeshStandardMaterial({ color: col('#14171a'), roughness: 0.55 }),
  );
  g.add(run);
  g.userData = { drums, sheave: new THREE.Vector3(6.04, WY, 0.2), sheaveC: new THREE.Vector3(5.62, WY, 0.2), tank: new THREE.Vector3(TANKS[0] + 0.55, 0.62, 0.2) };
  return g;
}

export function createDanger(ctx) {
  const { ui, cue } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 1, 90);
  const ocean = buildOcean({ depth: 13, seed: 23, snow: 220 });
  scene.add(ocean.group);
  const { light } = keyLight(scene, { extent: 17, radius: 5 });

  const cz = ocean.ridgeZ[1] + 0.13;
  const ry = (x) => ocean.ridge[1](x) + 0.1;

  // ---- timing ---------------------------------------------------------------
  const tSnap = cue.snap + 0.06, tHook = tSnap - 0.42, tIn = 0.8;
  const tGrab = tSnap + 0.95, tUp = tGrab + 1.5;
  const GX = 0.8; // x of the grapnel line / broken end / bow sheave
  const xa = (t) => {
    if (t < tHook) return lerp(-13.5, -0.35, seg(t, tIn, tHook));
    if (t < tSnap) return lerp(-0.35, 0.4, seg(t, tHook, tSnap, ease.outQuad));
    return 0.4 + 9.5 * (t - tSnap) + 3 * Math.min(0.3, t - tSnap);
  };
  const xpS = xa(tSnap) - 0.5; // where the cable parts

  // ---- cable (rebuilt every frame) --------------------------------------------
  const jacketMat = new THREE.MeshStandardMaterial({ color: col('#14171a'), roughness: 0.55 });
  const mkPiece = () => {
    const j = new THREE.Mesh(new THREE.BufferGeometry(), jacketMat); j.castShadow = true;
    const fm = fibreMaterial({ len: 16, speed: 7.5, spacing: 6.5, pulseLen: 1.5, baseK: 1.25, hotK: 8, headGlow: 0 });
    const f = new THREE.Mesh(new THREE.BufferGeometry(), fm);
    j.frustumCulled = f.frustumCulled = false;
    scene.add(j, f);
    return { j, f, fm };
  };
  const left = mkPiece(), right = mkPiece();
  const setPiece = (pc, pts) => {
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const n = Math.max(40, pts.length * 3);
    pc.j.geometry.dispose(); pc.f.geometry.dispose();
    pc.j.geometry = new THREE.TubeGeometry(curve, n, 0.1, 10);
    const fp = pts.map((p) => new THREE.Vector3(p.x, p.y + 0.01, p.z + 0.085));
    pc.f.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fp, false, 'centripetal'), n, 0.034, 6);
    pc.fm.uniforms.uLen.value = curve.getLength();
    return curve.getLength();
  };
  const tipGlow = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), new THREE.MeshBasicMaterial({ color: glow('#ffd58a', 6) }));
  tipGlow.visible = false;
  scene.add(tipGlow);

  // ---- anchor, chain, net ----------------------------------------------------
  const anchor = buildAnchor();
  anchor.position.z = cz + 0.35;
  scene.add(anchor);
  const NL = 44;
  const linkGeo = new THREE.ExtrudeGeometry(roundedRectShape(0.27, 0.12, 0.055), { depth: 0.04, bevelEnabled: false });
  const chain = new THREE.InstancedMesh(linkGeo, paperMat(INK), NL);
  chain.castShadow = true; chain.frustumCulled = false;
  scene.add(chain);
  const net = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.0), new THREE.MeshStandardMaterial({ map: netTexture(), alphaTest: 0.35, transparent: false, roughness: 1, side: THREE.DoubleSide }));
  net.position.z = cz - 0.9;
  scene.add(net);
  const warps = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1, 5), new THREE.MeshBasicMaterial({ color: col('#1e2225') })); scene.add(m); return m; });
  const setLine = (m, a, b) => {
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.scale.y = a.distanceTo(b);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  };

  // ---- "snap" burst -------------------------------------------------------------
  const star = (n, ro, ri) => { const p = []; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, r = i % 2 ? ri : ro; p.push([Math.cos(a) * r, Math.sin(a) * r]); } return shapeFromPoints(p); };
  const burst = new THREE.Group();
  burst.add(cutout(star(13, 1.0, 0.56), { color: PAL.crimson, depth: 0.04 }));
  const b2 = cutout(star(11, 0.56, 0.3), { color: '#f6f0df', depth: 0.04, z: 0.08 }); burst.add(b2);
  burst.position.set(xpS + 0.15, ry(xpS) + 0.75, cz + 0.8);
  burst.visible = false;
  scene.add(burst);

  // ---- grapnel + rope, ship --------------------------------------------------------
  const ship = buildShip();
  const SHIP_Y = -0.85, SHIP_Z = -0.8;
  ship.position.set(GX - ship.userData.sheave.x, SHIP_Y, SHIP_Z);
  scene.add(ship);
  const sheaveW = () => ship.localToWorld(ship.userData.sheave.clone());
  const grapnel = buildAnchor('#1c1f21');
  grapnel.scale.setScalar(0.3);
  scene.add(grapnel);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 5), new THREE.MeshBasicMaterial({ color: col('#1c1f21') }));
  scene.add(rope);
  const clouds = [hangingCloud(5.2, 4.5, -7.6, 4.4, 1.4, 4), hangingCloud(11.2, 2.7, -6.8, 4.0, 1.3, 9), hangingCloud(-12.6, 2.6, -7.2, 4.2, 1.35, 14), hangingCloud(-0.5, 8.2, -7.8, 5, 1.6, 31), hangingCloud(-7, 9.4, -7.0, 4.2, 1.4, 37)];
  clouds.forEach((c) => scene.add(c));

  // ---- captions ----------------------------------------------------------------------
  const chapter = el(ui, 'chapter on-dark', '<span class="num">04</span><span class="bar"></span><span>The danger</span>');
  const c1 = caption(ui, 'on-dark', ['But they’re *fragile.*'], 'left:104px; top:176px; font-size:132px;');
  const c2 = caption(ui, 'on-dark', ['Anchors and fishing nets'], 'left:108px; top:172px; font-size:74px; font-weight:520;');
  const c3 = caption(ui, 'on-dark', ['break *200* each year.'], 'left:104px; top:262px; font-size:150px; font-weight:680;');
  const c4 = caption(ui, 'ink', ['Repair ships haul them up'], 'left:104px; top:146px; font-size:96px;');
  const c5 = caption(ui, 'ink', ['to *splice* them.'], 'left:104px; top:254px; font-size:96px;');
  const coTank = makeCallout(ui, 'Cable tank', 'spare cable for the splice', 96, 156, true);
  const coSheave = makeCallout(ui, 'Bow sheave', 'lifts the cable', -44, -192);
  const coFault = el(ui, 'mono crimson', 'Cable fault', 'font-size:30px; font-weight:600; color:#f0856f;');

  // ---- camera ---------------------------------------------------------------------------
  const yS = ry(0) + 2.25;
  // seabed -> follow the hauled cable up -> settle on the cut-open ship and
  // keep creeping in -> pull back into the zoom-out transition
  const tEnd = ctx.dur + 0.36;
  const cam = smoothTrack([
    [-0.4, [-1.7, yS + 0.35, 16.0]],
    [0.5, [-1.4, yS, 15.5]],
    [tSnap, [0.1, yS - 0.05, 15.0]],
    [tGrab - 0.05, [0.55, yS + 0.15, 15.2]],
    [tUp - 0.15, [-4.45, 1.58, 13.4]],
    [tUp + 0.3, [-4.55, 1.66, 13.1]], // settle quickly so the labels can come in
    [ctx.dur - 0.5, [-4.8, 1.7, 12.4]],
    [tEnd, [-4.6, 2.7, 17.5]],
  ]);
  const state = { dof: { focus: 16, aperture: 22, max: 16 } };
  const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1);

  function update(t) {
    ocean.update(t);
    for (const c of clouds) c.userData.sway(t, 1);
    // camera (+ a short jolt when the cable parts)
    const k = cam(clamp(t, -0.4, tEnd));
    const k2 = cam(clamp(t + 0.05, -0.4, tEnd));
    const vy = (k2[1] - k[1]) / 0.05;
    const j = t > tSnap ? Math.exp(-(t - tSnap) * 9) : 0;
    const sx = 0.16 * j * Math.sin((t - tSnap) * 70), sy = 0.12 * j * Math.cos((t - tSnap) * 83);
    camera.position.set(k[0] + sx, k[1] + sy, k[2]);
    camera.lookAt(k[0] + sx, k[1] + sy + vy * 0.03, SHIP_Z);
    camera.updateMatrixWorld();
    light.follow(k[0], k[1], 0);
    state.dof.focus = k[2] - SHIP_Z;
    state.motion = [0, vy * (1080 / 10.1) / 30 * 0.5];

    // ship bobbing
    ship.position.y = SHIP_Y + 0.06 * Math.sin(t * 1.5);
    ship.rotation.z = 0.012 * Math.sin(t * 1.1 + 0.6);
    ship.updateMatrixWorld();
    const hauling = seg(t, tGrab, tUp);
    ship.userData.drums.forEach((d, i) => { d.rotation.z = (i ? -1 : 1) * 7 * Math.max(0, t - tGrab) ; });
    const S = sheaveW();

    // anchor being dragged along the bottom
    const ax = xa(t);
    const hop = 0.12 * Math.abs(Math.sin(ax * 2.3)) + 0.05 * Math.sin(ax * 7);
    const lift = t > tSnap ? 0.9 * seg(t, tSnap, tSnap + 0.5, ease.outCubic) : 0;
    anchor.position.set(ax, ry(ax) + 0.72 + hop + lift, cz + 0.35);
    anchor.rotation.z = -1.02 + 0.08 * Math.sin(ax * 2.3) - 0.25 * seg(t, tHook, tSnap) + 0.3 * seg(t, tSnap, tSnap + 0.25);
    anchor.updateMatrixWorld();
    const ringW = anchor.localToWorld(v3(0, 1.36, 0));
    for (let i = 0; i < NL; i++) {
      const s = (i + 0.6) * 0.265;
      const ang = lerp(0.42, 1.12, clamp(s / 9)); // sags near the anchor, steepens towards the ship
      const px = ringW.x + s * Math.cos(lerp(0.42, ang, 0.5)), py = ringW.y + s * Math.sin(lerp(0.42, ang, 0.5));
      q4.setFromAxisAngle(zAxis, ang);
      const sc = i % 2 ? 0.72 : 1;
      m4.compose(v3(px, py, cz + 0.33 + (i % 2) * 0.03), q4, v3(1, sc, 1));
      chain.setMatrixAt(i, m4);
    }
    chain.instanceMatrix.needsUpdate = true;
    // trawl net trailing behind
    const nx = ax - 6.6, nyy = ry(0) + 1.95 + 0.2 * Math.sin(t * 2.1);
    net.position.set(nx, nyy, cz - 0.9);
    net.rotation.z = 0.1 + 0.04 * Math.sin(t * 1.7);
    setLine(warps[0], v3(nx + 1.66, nyy + 1.05, cz - 0.9), v3(nx + 9, nyy + 7.2, cz - 0.9));
    setLine(warps[1], v3(nx + 1.66, nyy - 0.75, cz - 0.9), v3(nx + 9.6, nyy + 7.0, cz - 0.9));

    // cable
    const tri = (x, xp) => Math.pow(Math.max(0, 1 - Math.abs(x - xp) / 2.4), 1.5);
    let xb, hgt, xp;
    if (t < tHook) { xb = -0.85; hgt = 0; xp = xb; }
    else if (t < tSnap) { xp = xa(t) - 0.5; xb = xp; hgt = 1.05 * seg(t, tHook, tSnap, ease.outQuad); }
    else { xp = xpS; xb = xpS; hgt = 1.05 * (1 - seg(t, tSnap, tSnap + 0.22, ease.outCubic)); }
    const q = seg(t, tSnap, tSnap + 0.3, ease.outCubic);
    const xl = xb - 0.85 * q, xr = xb + (GX - xpS) * q;
    const L = [];
    for (let x = -17; x < xl - 0.2; x += 0.4) L.push(v3(x, ry(x) + hgt * tri(x, xp), cz));
    L.push(v3(xl, ry(xl) + hgt * tri(xl, xp) + 0.25 * q * Math.exp(-(t - tSnap) * 3) , cz));
    const lenL = setPiece(left, L);
    const Rp = [];
    let E = null;
    if (t < tGrab) {
      Rp.push(v3(xr, ry(xr) + hgt * tri(xr, xp), cz));
      for (let x = Math.ceil((xr + 0.25) / 0.4) * 0.4; x <= 17; x += 0.4) Rp.push(v3(x, ry(x) + hgt * tri(x, xp), cz));
    } else {
      const y0 = ry(GX), yE = lerp(y0, S.y, ease.inOutSine(hauling));
      E = v3(GX, yE, cz);
      const tx = GX + Math.min(9, 1.3 + 0.62 * (yE - y0));
      const T = v3(tx, ry(tx), cz);
      const P1 = v3(GX + 0.12 * Math.sin(t * 2.2), yE - 0.5 * (yE - T.y), cz), P2 = v3(T.x - 0.6 * (T.x - GX), T.y, cz);
      for (let i = 0; i <= 26; i++) {
        const u = i / 26, a = (1 - u) ** 3, b = 3 * (1 - u) ** 2 * u, c = 3 * (1 - u) * u * u, d = u ** 3;
        Rp.push(v3(a * E.x + b * P1.x + c * P2.x + d * T.x, a * E.y + b * P1.y + c * P2.y + d * T.y, cz));
      }
      for (let x = tx + 0.4; x <= 17; x += 0.4) Rp.push(v3(x, ry(x), cz));
    }
    setPiece(right, Rp);
    left.fm.uniforms.uTime.value = t; right.fm.uniforms.uTime.value = t;
    right.fm.uniforms.uPhase.value = (lenL / 6.5) % 1;
    const dead = seg(t, tSnap, tSnap + 0.12);
    right.fm.uniforms.uGain.value = 1 - dead;
    right.f.visible = dead < 1;
    tipGlow.visible = t > tSnap;
    tipGlow.position.set(xl + 0.06, L[L.length - 1].y + 0.01, cz + 0.085);
    tipGlow.scale.setScalar(0.8 + 0.5 * Math.abs(Math.sin(t * 23)) );

    // burst
    const bp = seg(t, tSnap, tSnap + 0.16, ease.outBack) * (1 - seg(t, tSnap + 0.8, tSnap + 1.0, ease.inCubic));
    burst.visible = bp > 0.001;
    burst.scale.setScalar(Math.max(0.001, bp));
    burst.rotation.z = 0.25 * (t - tSnap);
    b2.rotation.z = -0.6 * (t - tSnap);

    // grapnel + rope
    const gIn = seg(t, tSnap + 0.4, tGrab, ease.inOutQuad);
    const gy = E ? E.y + 0.12 : lerp(ry(GX) + 9, ry(GX) + 0.12, gIn);
    grapnel.position.set(GX, gy + 0.1, cz + 0.2);
    grapnel.rotation.z = 0.06 * Math.sin(t * 3);
    grapnel.visible = hauling < 0.985;
    setLine(rope, v3(GX, Math.min(gy + 0.5, S.y), cz + 0.2), v3(S.x, S.y, cz + 0.2));
    rope.visible = gy + 0.55 < S.y;

    // ---- captions
    const under = seg(k[1], -1.4, -4.2);
    const ink = [35, 33, 30], crm = [233, 223, 202];
    chapter.style.color = `rgb(${ink.map((v, i) => Math.round(lerp(v, crm[i], under))).join(',')})`;
    // hidden while the hull sweeps through the corner on the way up
    const rising = seg(t, tGrab + 0.1, tGrab + 0.35) * (1 - seg(t, tUp - 0.3, tUp));
    chapter.style.opacity = (seg(t, 0.3, 0.65) * (1 - rising)).toFixed(3);
    chapter.lastChild.textContent = t < tGrab + 0.8 ? 'The danger' : 'The repair';
    reveal(c1, t, cue.fragile - 0.22, { out: cue.anchors - 0.22, outDur: 0.2 });
    const out23 = tGrab - 0.2;
    reveal(c2, t, cue.anchors - 0.02, { stagger: 0.075, out: out23, outDur: 0.25 });
    reveal(c3, t, cue.snap - 0.04, { stagger: 0.09, out: out23, outDur: 0.25 });
    const ride = `translate3d(0,${(vy * (t > out23 - 0.1 ? 10 : 0)).toFixed(1)}px,0)`;
    c2.style.transform = ride; c3.style.transform = ride;
    reveal(c4, t, Math.max(cue.repair + 0.12, tUp - 0.3), { stagger: 0.075 }); // after the A-frame has cleared the caption area
    reveal(c5, t, cue.splice - 0.3, { stagger: 0.085 });
    const pf = project(xpS + 0.15, ry(xpS) - 0.7, cz + 0.8, camera);
    coFault.style.left = pf.x.toFixed(1) + 'px'; coFault.style.top = pf.y.toFixed(1) + 'px';
    coFault.style.transform = 'translateX(-50%)';
    coFault.style.opacity = (seg(t, tSnap + 0.12, tSnap + 0.3) * (1 - seg(t, out23, out23 + 0.25))).toFixed(3);
    const tk = ship.localToWorld(ship.userData.tank.clone());
    setCallout(coTank, project(tk.x, tk.y, tk.z, camera), t, tUp + 0.3);
    const shv = ship.localToWorld(ship.userData.sheaveC.clone());
    setCallout(coSheave, project(shv.x, shv.y, shv.z, camera), t, tUp + 0.75);
  }

  return { scene, camera, bg: '#eee4cc', update, get dof() { return state.dof; }, get motion() { return state.motion; } };
}
