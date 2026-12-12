// BEAT 3 — CROSS-SECTION. A deep-sea cable lies on a sheet of drafting paper
// next to a garden hose of the same thickness. Its layers are stripped back
// one by one: jacket, steel strength wires, copper sheath, hair-thin glass
// fibres carrying pulses of light.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PAL, col, ease, seg, lerp, clamp, smoothTrack, rng, glow, TAU } from '../core/util.js';
import { keyLight, grainTexture, canvasTexture } from '../core/paper.js';
import { fibreMaterial } from '../core/ocean.js';
import { el, caption, reveal, project, makeCallout, setCallout } from '../core/captions.js';

const R = 1.0; // outer radius of the cable (model units)
const CY = R;  // it rests on the table (y = 0)

function tableTexture() {
  // drafting paper: faint grid, crop marks, plate number
  const t = canvasTexture(4096, 2560, (g, w, h) => {
    g.fillStyle = '#efe6d2'; g.fillRect(0, 0, w, h);
    const u = w / 40; // px per world unit
    for (let i = 0; i <= 40; i++) {
      g.strokeStyle = i % 5 === 0 ? 'rgba(120,104,78,0.26)' : 'rgba(120,104,78,0.12)';
      g.lineWidth = i % 5 === 0 ? 2.2 : 1.4;
      g.beginPath(); g.moveTo(i * u, 0); g.lineTo(i * u, h); g.stroke();
    }
    for (let j = 0; j <= 25; j++) {
      g.strokeStyle = j % 5 === 0 ? 'rgba(120,104,78,0.26)' : 'rgba(120,104,78,0.12)';
      g.lineWidth = j % 5 === 0 ? 2.2 : 1.4;
      g.beginPath(); g.moveTo(0, j * u); g.lineTo(w, j * u); g.stroke();
    }
  });
  return t;
}

export function createCable(ctx) {
  const { ui, cue, renderer } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 120);
  const { light } = keyLight(scene, { dir: [-0.5, 1.0, 0.5], extent: 16, mapSize: 4096, radius: 4, shadow: 0.55, intensity: 0.52, ambient: 0.6, dist: 40 });
  const fill = new THREE.DirectionalLight('#dfe8ee', 0.5);
  fill.position.set(6, 3, 8);
  scene.add(fill);

  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color: col(color), roughness: o.rough ?? 0.6, metalness: o.metal ?? 0, envMap: env, envMapIntensity: o.env ?? 0.5, ...o.extra });

  // ---- table ---------------------------------------------------------------
  const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 25), new THREE.MeshStandardMaterial({ map: tableTexture(), bumpMap: grainTexture(9), bumpScale: 0.6, roughness: 0.97 }));
  table.rotation.x = -Math.PI / 2;
  table.position.set(-4, 0, -1.5);
  table.receiveShadow = true;
  scene.add(table);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: col('#e6dcc5'), roughness: 1 }));
  under.rotation.x = -Math.PI / 2; under.position.y = -0.04; under.receiveShadow = true;
  scene.add(under);

  // ---- cable layers (axis along X) -----------------------------------------
  const cable = new THREE.Group();
  cable.position.set(0, CY, 0);
  scene.add(cable);
  const sleeve = (r, x0, x1, mat, seg = 64) => {
    const g = new THREE.CylinderGeometry(r, r, x1 - x0, seg, 1, false);
    g.rotateZ(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.x = (x0 + x1) / 2;
    m.castShadow = true; m.receiveShadow = true;
    cable.add(m);
    return m;
  };
  const X0 = -34;
  const jacketMat = std('#1a1c1e', { rough: 0.5, env: 0.35 });
  sleeve(R, X0, -3.4, jacketMat);
  sleeve(0.915, -3.4, -3.0, std('#c9b48c', { rough: 0.75, env: 0.2 }));          // mylar tape
  // steel strength wires (helically laid)
  const steelMat = std('#9aa0a4', { rough: 0.32, metal: 0.92, env: 0.9 });
  const NW = 20, rw = 0.105, rr = 0.80;
  for (let i = 0; i < NW; i++) {
    const pts = [];
    for (let x = -3.6; x <= -1.5 + 1e-6; x += 0.1) {
      const a = (i / NW) * TAU + x * 0.42;
      pts.push(new THREE.Vector3(x, Math.cos(a) * rr, Math.sin(a) * rr));
    }
    const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 36, rw, 10, false), steelMat);
    m.castShadow = true;
    cable.add(m);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(rw, 10, 8), steelMat);
    cap.position.copy(pts[pts.length - 1]);
    cable.add(cap);
  }
  sleeve(0.70, -3.6, -0.75, std('#b7bcc0', { rough: 0.42, metal: 0.85, env: 0.7 }));   // aluminium water barrier
  sleeve(0.62, -3.6, -0.05, std('#ebe4d2', { rough: 0.55, env: 0.25 }));               // polycarbonate
  const copperMat = std('#c07a45', { rough: 0.38, metal: 1.0, env: 0.7 });
  sleeve(0.50, -3.6, 0.95, copperMat);                                                  // copper sheath
  sleeve(0.385, -3.6, 1.6, std('#d8b56c', { rough: 0.22, env: 0.6 }));                   // water-blocking gel
  // glass fibres
  const NF = 12;
  const r = rng(9);
  const fibres = [];
  const tips = [];
  for (let i = 0; i < NF; i++) {
    const a = (i / NF) * TAU + 0.2;
    const ring = i % 3 === 0 ? 0.1 : 0.24;
    const spread = 0.75 + r() * 0.55, len = 3.0 + r() * 1.3, droop = 0.1 + r() * 0.25;
    const dir = new THREE.Vector3(0, Math.cos(a), Math.sin(a));
    const pts = [];
    for (let k = 0; k <= 10; k++) {
      const u = k / 10;
      const x = 1.0 + u * (0.6 + len);
      const rad = ring + spread * Math.pow(Math.max(0, (u - 0.15) / 0.85), 1.7);
      pts.push(new THREE.Vector3(x, dir.y * rad - droop * u * u * (dir.y > 0 ? 0.4 : 1), dir.z * rad));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const L = curve.getLength();
    const mat = fibreMaterial({ len: L, speed: 5.5, spacing: 2.6 + r() * 1.6, pulseLen: 0.55, base: '#ffe9c0', baseK: 0.95, hot: '#ffcf7a', hotK: 9, phase: r(), headGlow: 0 });
    const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 90, 0.03, 8, false), mat);
    cable.add(m);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshBasicMaterial({ color: glow('#ffd58a', 5) }));
    tip.position.copy(pts[pts.length - 1]);
    cable.add(tip);
    fibres.push({ mat, L });
    tips.push(tip);
  }

  // ---- garden hose for scale ------------------------------------------------
  const hose = new THREE.Group();
  hose.position.set(0, R, -3.25);
  scene.add(hose);
  const hosePts = [];
  for (let x = X0; x <= -7.4; x += 1) hosePts.push(new THREE.Vector3(x, 0, 0.35 * Math.sin((x + 7.4) * 0.16)));
  const hoseMat = std('#4e6772', { rough: 0.5, env: 0.35 });
  const hm = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hosePts), 120, R, 40, false), hoseMat);
  hm.castShadow = true; hm.receiveShadow = true;
  hose.add(hm);
  const brass = std('#b98a3c', { rough: 0.48, metal: 1.0, env: 0.5 });
  const part = (rad, x0, x1, segs = 48, mat = brass) => {
    const g = new THREE.CylinderGeometry(rad, rad, x1 - x0, segs, 1, false); g.rotateZ(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat); m.position.x = (x0 + x1) / 2; m.castShadow = true; m.receiveShadow = true; hose.add(m); return m;
  };
  part(R * 1.1, -7.6, -6.9);
  part(R * 1.34, -6.9, -6.25, 6);
  part(R * 0.86, -6.25, -5.55);
  for (let i = 0; i < 4; i++) part(R * 0.93, -6.15 + i * 0.15, -6.09 + i * 0.15);
  part(R * 0.62, -5.56, -5.54, 48, std('#2a2420', { rough: 0.9 }));

  // ---- captions -------------------------------------------------------------
  const chapter = el(ui, 'chapter', '<span class="num">03</span><span class="bar"></span><span>Inside the cable</span>');
  const cap1 = caption(ui, 'ink', ['No thicker than', 'a *garden_hose.*'], 'left:1060px; top:742px; font-size:112px;');
  const cap2 = caption(ui, 'ink', ['Data, sent as', '*pulses_of_light.*'], 'left:104px; top:752px; font-size:112px;');
  const mkCall = (tag, sub, anchor, dx, dy) => ({ ...makeCallout(ui, tag, sub, dx, dy), anchor: new THREE.Vector3(...anchor) });
  const cHose = mkCall('Garden hose', '', [-9.0, 2 * R, -3.25], 50, -120);
  const cCab = mkCall('Deep-sea cable', '', [-5.4, 2 * R - 0.05, 0.2], 70, -130);
  const cSteel = mkCall('Steel armour', 'takes the strain', [-2.3, CY + 0.88, 0.25], -60, -150);
  const cCopper = mkCall('Copper sheath', 'powers the repeaters', [0.5, CY + 0.5, 0.1], -20, -180);
  const cGlass = mkCall('Glass fibres', 'each as thin as a hair', [2.9, CY + 0.45, 0.0], 60, -165);

  const callout = (c, t, t0, t1 = 99) => setCallout(c, project(c.anchor.x, c.anchor.y, c.anchor.z, camera), t, t0, t1);

  // ---- camera ---------------------------------------------------------------
  const cam = smoothTrack([
    [-0.4, [-13.6, 9.6, 15.4, -7.6, 0.5, -1.3]],
    [0.4, [-13.2, 9.2, 14.8, -7.3, 0.5, -1.3]],
    [2.0, [-8.2, 6.2, 11.2, -4.4, 0.8, -0.8]],
    [3.2, [-2.6, 4.4, 8.4, -1.5, 1.0, 0]],
    [4.3, [2.0, 3.5, 7.0, 0.9, 1.0, 0]],
    [5.6, [6.6, 2.6, 5.4, 2.3, 0.5, 0.5]],
    [7.2, [8.4, 2.0, 4.0, 2.8, 0.4, 0.6]],
  ]);
  const state = { dof: { focus: 10, aperture: 26, max: 18 } };

  function update(t) {
    const k = cam(clamp(t, -0.4, 7.2));
    camera.position.set(k[0], k[1], k[2]);
    camera.lookAt(k[3], k[4], k[5]);
    camera.updateMatrixWorld();
    state.dof.focus = Math.hypot(k[0] - k[3], k[1] - k[4], k[2] - k[5]) * 0.97;
    state.dof.aperture = lerp(22, 34, seg(t, 2, 5.6));
    light.follow(k[3], 0, 0);

    const boost = lerp(0.55, 1.5, seg(t, cue.pulsing - 0.25, cue.pulsing + 0.35, ease.inOutSine));
    for (const f of fibres) { f.mat.uniforms.uTime.value = t; f.mat.uniforms.uGain.value = boost; }
    tips.forEach((tp, i) => { const s = 0.8 + 0.35 * Math.sin(t * 9 + i * 1.7); tp.scale.setScalar(s * lerp(0.8, 1.25, seg(t, cue.pulsing - 0.2, cue.pulsing + 0.3))); });

    chapter.style.opacity = (seg(t, 0.3, 0.65) * (1 - seg(t, 4.3, 4.7))).toFixed(3);
    reveal(cap1, t, cue.each + 0.02, { stagger: 0.085, out: cue.steel - 0.3, outDur: 0.28 });
    reveal(cap2, t, cue.pulsing - 0.42, { stagger: 0.09 });
    callout(cHose, t, 0.5, cue.steel - 0.5);
    callout(cCab, t, 0.68, cue.steel - 0.45);
    callout(cSteel, t, cue.steel - 0.05, cue.copper + 0.3);
    callout(cCopper, t, cue.copper - 0.05, cue.glass + 0.1);
    callout(cGlass, t, cue.glass - 0.02, ctx.dur - 0.55); // gone before the next sheet slides in
  }

  return { scene, camera, bg: '#e6dcc5', update, get dof() { return state.dof; } };
}
