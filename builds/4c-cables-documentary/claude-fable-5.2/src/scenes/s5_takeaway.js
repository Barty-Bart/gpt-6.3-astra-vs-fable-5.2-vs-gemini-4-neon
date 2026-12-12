// BEAT 5 — TAKEAWAY. The camera pulls back from the Atlantic until the whole
// paper globe is in view, the paper clouds are hoisted out of the sky, and on
// the closing line every cable flares while two rings ripple outwards.
import * as THREE from 'three';
import { PAL, col, ease, seg, lerp, clamp, rng, smoothTrack } from '../core/util.js';
import { paperMat, keyLight, grainTexture } from '../core/paper.js';
import { hangingCloud } from '../core/ocean.js';
import { landPolygons, graticule, cables, sph } from '../core/geo.js';
import { strandMaterial, strandGeometry, polylineLength } from '../core/strand.js';
import { el, caption, reveal, fade } from '../core/captions.js';

const R = 2.25;
const TW = 4096, TH = 2048;
const X = (lon) => ((lon + 180) / 360) * TW, Y = (lat) => ((90 - lat) / 180) * TH;

function landPath() {
  const p = new Path2D();
  for (const poly of landPolygons()) {
    for (const ring of poly.rings.slice(0, 1)) {
      p.moveTo(X(ring[0][0]), Y(ring[0][1]));
      for (let i = 1; i < ring.length; i++) p.lineTo(X(ring[i][0]), Y(ring[i][1]));
      p.closePath();
    }
  }
  return p;
}
function oceanTex(path) {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  g.fillStyle = '#4b646f'; g.fillRect(0, 0, TW, TH);
  g.lineJoin = 'round';
  for (const [w, colr] of [[46, '#506a75'], [28, '#57727d'], [13, '#607c87']]) { g.strokeStyle = colr; g.lineWidth = w; g.stroke(path); }
  g.strokeStyle = 'rgba(196,212,210,0.3)'; g.lineWidth = 3;
  for (const line of graticule(30)) {
    g.beginPath();
    line.forEach(([lo, la], i) => (i ? g.lineTo(X(lo), Y(la)) : g.moveTo(X(lo), Y(la))));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}
function landTex(path) {
  const c = document.createElement('canvas'); c.width = TW; c.height = TH;
  const g = c.getContext('2d');
  g.fillStyle = '#efe5cf'; g.fill(path);
  g.strokeStyle = '#fbf6e8'; g.lineWidth = 2.5; g.stroke(path); // lighter cut edge
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}

export function createTakeaway(ctx) {
  const { ui, cue } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.5, 80);
  keyLight(scene, { dir: [-0.5, 0.62, 1], extent: 9, mapSize: 4096, radius: 5, shadow: 0.5, dist: 30 });

  // backdrop paper
  const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 34), paperMat('#f1e8d3'));
  back.position.z = -3.2; back.receiveShadow = true;
  scene.add(back);

  // ---- globe -----------------------------------------------------------------
  const GX = 2.35, GY = -0.1;
  const tiltG = new THREE.Group();
  tiltG.position.set(GX, GY, 0);
  tiltG.rotation.x = 0.36;
  const spin = new THREE.Group();
  tiltG.add(spin);
  scene.add(tiltG);
  const path = landPath();
  const sea = new THREE.Mesh(new THREE.SphereGeometry(R, 128, 96), new THREE.MeshStandardMaterial({ map: oceanTex(path), bumpMap: grainTexture(6), bumpScale: 0.5, roughness: 0.96 }));
  sea.rotation.y = -Math.PI / 2;
  sea.castShadow = true; sea.receiveShadow = true;
  spin.add(sea);
  const lt = landTex(path);
  const landMat = new THREE.MeshStandardMaterial({ map: lt, alphaTest: 0.5, bumpMap: grainTexture(6), bumpScale: 0.5, roughness: 0.96, side: THREE.FrontSide });
  const landShell = new THREE.Mesh(new THREE.SphereGeometry(R * 1.022, 128, 96), landMat);
  landShell.rotation.y = -Math.PI / 2;
  landShell.castShadow = true; landShell.receiveShadow = true;
  landShell.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: 0.5 });
  spin.add(landShell);

  // cables on the sphere
  const r = rng(77);
  const lines = cables().map((c) => {
    const pts = c.ll.map(([lo, la]) => new THREE.Vector3(...sph(lo, la, R * 1.011)));
    return { pts, s0: 0, len: polylineLength(pts), t0: -20, dur: 1, phase: r() };
  });
  const strandMat = strandMaterial({ speed: 1.5, spacing: 1.35, pulseLen: 0.2, baseK: 1.25, hotK: 7 });
  const strands = new THREE.Mesh(strandGeometry(lines, 0.0105, 6), strandMat);
  strands.frustumCulled = false;
  spin.add(strands);

  // ---- clouds that get pulled up out of the sky --------------------------------
  const spec = [[GX - 2.7, 1.5, 2.4, 3.4, 1.15, 3], [GX + 2.1, 1.9, 2.0, 3.6, 1.2, 7], [GX + 0.4, -1.8, 2.6, 3.2, 1.05, 12], [-3.4, 1.2, 1.2, 4.2, 1.4, 17], [-5.0, -1.7, 0.8, 4.4, 1.45, 23], [GX + 3.7, -1.0, 1.4, 3.6, 1.2, 29], [-1.0, 2.9, 0.6, 3.6, 1.2, 33]];
  const clouds = spec.map(([x, y, z, w, h, seed], i) => {
    const c = hangingCloud(x, y, z, w, h, seed, '#fdf9ee', 0.004);
    c.userData.y0 = c.position.y; c.userData.i = i;
    scene.add(c);
    return c;
  });

  // ---- the "global pulse": two printed rings rippling out from the globe ---------
  const RING_Z = -3.12;
  const rings = [0, 1].map(() => {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.972, 1, 160), new THREE.MeshBasicMaterial({ color: col('#c58a2e'), transparent: true, opacity: 0, depthWrite: false }));
    m.position.z = RING_Z;
    scene.add(m);
    return m;
  });

  // ---- captions -----------------------------------------------------------------
  const chapter = el(ui, 'chapter', '<span class="num">05</span><span class="bar"></span><span>The takeaway</span>');
  const l1 = caption(ui, 'ink', ['The cloud isn’t', 'in the sky.'], 'left:104px; top:306px; font-size:104px;');
  const l2 = caption(ui, 'ink', ['It’s at the *bottom*', '*of_the_ocean.*'], 'left:104px; top:556px; font-size:104px;');
  const src = el(ui, 'mono', 'Sources — TeleGeography · ICPC · Natural Earth', 'left:108px; top:964px; font-size:24px; letter-spacing:0.13em; color:#5b554b;');

  const state = { dof: { focus: 10, aperture: 14, max: 14 } };
  // pull-back: fast out of the transition (the globe starts larger than the
  // frame), then a slow drift that never quite stops
  const zTrack = smoothTrack([[-0.4, [4.3]], [0.0, [5.7]], [0.5, [8.1]], [1.1, [9.4]], [2.4, [10.7]], [ctx.dur + 0.1, [12.3]]]);
  const tP = [cue.ocean + 0.12, cue.ocean + 1.05];

  function update(t) {
    const z = zTrack(clamp(t, -0.4, ctx.dur + 0.1))[0];
    const off = 1 - seg(t, -0.4, 0.9, ease.outCubic); // 1: centred on the globe, 0: final layout
    camera.position.set(GX * 0.92 * off, (GY + 0.5) * off, z);
    camera.lookAt(camera.position.x, camera.position.y, 0);
    camera.updateMatrixWorld();
    state.dof.focus = z - R * 0.8;
    spin.rotation.y = ((62 - 30 * (1 - Math.exp(-(t + 0.4) / 1.1)) - 2.2 * (t + 0.4)) * Math.PI) / 180;

    strandMat.uniforms.uT.value = t + 30;
    const flare = Math.exp(-Math.pow((t - tP[0] - 0.08) / 0.28, 2)) + 0.6 * Math.exp(-Math.pow((t - tP[1] - 0.08) / 0.28, 2));
    strandMat.uniforms.uGain.value = 0.92 + 0.14 * Math.sin(t * 5.2) + 0.9 * flare;
    strandMat.uniforms.uPulseGain.value = 1 + 0.6 * flare;

    // rings sit on the backdrop; keep them concentric with the globe as seen
    // from the camera
    const k = (z - RING_Z) / z;
    rings.forEach((m, i) => {
      // a contained ripple: it fades out before it could reach the caption
      const p = seg(t, tP[i], tP[i] + 1.35, ease.outCubic);
      m.position.x = camera.position.x + (GX - camera.position.x) * k;
      m.position.y = camera.position.y + (GY - camera.position.y) * k;
      m.scale.setScalar(R * k * (1.05 + 0.31 * p));
      m.material.opacity = (i ? 0.6 : 0.9) * seg(t, tP[i], tP[i] + 0.08) * Math.pow(1 - p, 1.2);
      m.visible = m.material.opacity > 0.002;
    });

    // clouds hang round the globe at first, then get hoisted away on "isn't in the sky"
    for (const c of clouds) {
      const i = c.userData.i;
      const up = seg(t, cue.cloud - 0.15 + i * 0.06, cue.cloud + 0.7 + i * 0.06, ease.inCubic);
      c.position.y = c.userData.y0 + up * 11;
      c.userData.sway(t + 2, 1 + up * 5);
    }

    chapter.style.opacity = seg(t, 0.45, 0.8).toFixed(3);
    reveal(l1, t, Math.max(cue.cloud - 0.05, 0.42), { stagger: 0.085 });
    reveal(l2, t, cue.its - 0.06, { stagger: 0.085 });
    fade(src, t, cue.end + 0.25, { dur: 0.5, dy: 0, max: 0.9 });
  }

  return { scene, camera, bg: '#f1e8d3', update, get dof() { return state.dof; } };
}
