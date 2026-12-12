// BEAT 2 — SCALE. A layered paper world map (Equal Earth projection, real
// coordinates). MAREA traces from Virginia Beach to Bilbao, then the camera
// pulls out while the rest of the network lights up.
import * as THREE from 'three';
import { PAL, col, ease, seg, lerp, clamp, smoothTrack, rng } from '../core/util.js';
import { paperMat, keyLight, grainTexture, edgeColor } from '../core/paper.js';
import { project as P, landPolygons, graticule, cables, flatSegments, MAP_W, MAP_H, CENTER_LON } from '../core/geo.js';
import { strandMaterial, strandGeometry, polylineLength } from '../core/strand.js';
import { STATIONS } from '../data/cables.js';
import { el, caption, reveal, fade, project, place } from '../core/captions.js';

const SHEET_W = 64, SHEET_H = 36, SHEET_CY = -2;

// printed ocean sheet: bathymetry tint around the coasts, graticule, labels
function oceanTexture(land) {
  const c = document.createElement('canvas');
  c.width = 8192; c.height = 4608;
  const g = c.getContext('2d');
  const k = c.width / SHEET_W;
  const X = (x) => (x + SHEET_W / 2) * k, Y = (y) => (SHEET_H / 2 - (y - SHEET_CY)) * k;
  g.fillStyle = '#4b646f';
  g.fillRect(0, 0, c.width, c.height);
  const path = new Path2D();
  for (const poly of land) {
    const ring = poly.flat;
    path.moveTo(X(ring[0][0]), Y(ring[0][1]));
    for (let i = 1; i < ring.length; i++) path.lineTo(X(ring[i][0]), Y(ring[i][1]));
    path.closePath();
  }
  g.lineJoin = 'round';
  for (const [w, colr] of [[1.5, '#506a75'], [0.95, '#57727d'], [0.45, '#607c87']]) {
    g.strokeStyle = colr; g.lineWidth = w * k; g.stroke(path);
  }
  // graticule
  g.lineWidth = 2.4; g.strokeStyle = 'rgba(196,212,210,0.26)';
  for (const line of graticule(30)) {
    g.beginPath();
    let prev = null;
    for (const [lo, la] of line) {
      // clamp to the seam so meridians near the edge do not wrap
      const q = P(Math.max(CENTER_LON - 179.99, Math.min(CENTER_LON + 179.99, lo < CENTER_LON - 180 ? lo + 360 : lo)), la);
      if (prev && Math.abs(q[0] - prev[0]) > MAP_W / 2) g.moveTo(X(q[0]), Y(q[1]));
      else if (!prev) g.moveTo(X(q[0]), Y(q[1]));
      else g.lineTo(X(q[0]), Y(q[1]));
      prev = q;
    }
    g.stroke();
  }
  // coordinate labels
  g.fillStyle = 'rgba(206,220,217,0.5)';
  g.font = '500 34px "Plex Mono"';
  g.textBaseline = 'middle';
  if ('letterSpacing' in g) g.letterSpacing = '4px';
  for (const lon of [-150, -30, 90]) {
    for (const lat of [-60, -30, 0, 30, 60]) {
      const q = P(lon, lat);
      g.fillText(lat === 0 ? '0°' : `${Math.abs(lat)}°${lat > 0 ? 'N' : 'S'}`, X(q[0]) + 14, Y(q[1]) - 22);
    }
  }
  for (const lon of [-120, -90, -60, 0, 30, 60, 120, 150]) {
    const q = P(lon, 0);
    g.fillText(`${Math.abs(lon)}°${lon > 0 ? 'E' : lon < 0 ? 'W' : ''}`, X(q[0]) + 14, Y(q[1]) + 26);
  }
  // ocean names (map furniture)
  g.fillStyle = 'rgba(206,220,217,0.36)';
  g.font = 'italic 400 76px "Fraunces"';
  if ('letterSpacing' in g) g.letterSpacing = '30px';
  g.textAlign = 'center';
  for (const [name, lon, lat] of [['Pacific Ocean', -132, -22], ['Atlantic Ocean', -22, -31], ['Indian Ocean', 80, -31], ['Pacific Ocean', 168, 22]]) {
    const q = P(lon, lat);
    g.fillText(name, X(q[0]), Y(q[1]));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

export function buildMapLand() {
  const land = [];
  for (const poly of landPolygons()) {
    const rings = poly.rings.map((r) => r.map(([lo, la]) => P(lo, la)));
    const xs = rings[0].map((p) => p[0]);
    if (Math.max(...xs) - Math.min(...xs) > MAP_W / 2) continue; // straddles the seam
    land.push({ flat: rings[0], holes: rings.slice(1) });
  }
  return land;
}

export function createScale(ctx) {
  const { ui, cue } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.5, 140);
  keyLight(scene, { dir: [-0.5, 0.62, 1], extent: 30, mapSize: 4096, radius: 3.2, shadow: 0.58, dist: 60 });

  const land = buildMapLand();

  // ocean sheet
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(SHEET_W, SHEET_H),
    new THREE.MeshStandardMaterial({ map: oceanTexture(land), bumpMap: grainTexture(), bumpScale: 0.6, roughness: 0.96 }),
  );
  // bump map follows the map UVs: scale so the grain is paper-sized
  ocean.material.bumpMap = grainTexture(14);
  ocean.position.set(0, SHEET_CY, 0);
  ocean.receiveShadow = true;
  scene.add(ocean);

  // continents: one extruded sheet of cream paper floating above the sea
  const shapes = land.map((l) => {
    const s = new THREE.Shape(l.flat.map((p) => new THREE.Vector2(p[0], p[1])));
    for (const h of l.holes) if (h.length > 8) s.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p[0], p[1]))));
    return s;
  });
  const landGeo = new THREE.ExtrudeGeometry(shapes, { depth: 0.1, bevelEnabled: false });
  const landMesh = new THREE.Mesh(landGeo, [paperMat('#efe5cf'), paperMat(edgeColor('#efe5cf'))]);
  landMesh.position.z = 0.24;
  landMesh.castShadow = true; landMesh.receiveShadow = true;
  scene.add(landMesh);

  // ---- cables --------------------------------------------------------------
  const T_MAREA = 0.3, D_MAREA = 1.5;
  const lines = [];
  const stationT = new Map(); // "lon,lat" -> first time a cable touches it
  const touch = (pt, t) => { const k = pt.join(','); if (!stationT.has(k) || stationT.get(k) > t) stationT.set(k, t); };
  const r = rng(5);
  for (const c of cables()) {
    const segs = flatSegments(c.ll).map((s) => s.map((p) => new THREE.Vector3(p[0], p[1], 0.075)));
    const len = segs.reduce((a, s) => a + polylineLength(s), 0);
    const marea = c.id === 'marea';
    const t0 = marea ? T_MAREA : 1.8 + (c.g - 1) * 0.25 + r() * 0.12;
    const dur = marea ? D_MAREA : clamp(len / 9, 0.55, 1.35);
    let s0 = 0;
    const phase = r();
    for (const s of segs) { lines.push({ pts: s, s0, len, t0, dur, phase }); s0 += polylineLength(s); }
    touch(c.pts[0], t0 - 0.12); touch(c.pts[c.pts.length - 1], t0 + dur * 0.93);
  }
  const strandMat = strandMaterial({ speed: 2.6, spacing: 7, pulseLen: 0.6, headLen: 0.45, baseK: 1.3, hotK: 6.5 });
  const strands = new THREE.Mesh(strandGeometry(lines, 0.03, 6), strandMat);
  strands.frustumCulled = false;
  scene.add(strands);

  // landing stations
  const stations = [...stationT.entries()].map(([k, t]) => { const [lo, la] = k.split(',').map(Number); const q = P(lo, la); return { x: q[0], y: q[1], t }; });
  const dotOuter = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.1, 0.04, 24).rotateX(Math.PI / 2), paperMat('#fbf5e6', { plain: true }), stations.length);
  const dotInner = new THREE.InstancedMesh(new THREE.CircleGeometry(0.048, 20), new THREE.MeshBasicMaterial({ color: col(PAL.crimson) }), stations.length);
  dotOuter.castShadow = true;
  dotOuter.frustumCulled = dotInner.frustumCulled = false;
  scene.add(dotOuter, dotInner);
  const m4 = new THREE.Matrix4();

  // ---- captions ------------------------------------------------------------
  const chapter = el(ui, 'chapter', '<span class="num">02</span><span class="bar"></span><span>The scale</span>');
  const capA = caption(ui, 'on-dark', ['1.4 million km'], 'left:372px; top:764px; font-size:152px; font-weight:680; letter-spacing:-0.02em;');
  const capA2 = caption(ui, 'on-dark', ['of undersea cable'], 'left:380px; top:930px; font-size:60px; font-weight:480; font-style:italic;');
  const capB0 = el(ui, 'mono on-dark', '1.4 million km of cable &nbsp;=', 'left:110px; top:786px; font-size:33px;');
  const capB = caption(ui, 'on-dark', ['*35_times* around the Earth'], 'left:104px; top:842px; font-size:124px; font-weight:660; letter-spacing:-0.018em;');
  const mkLabel = (st, dx, dy, extra = '', align = 'left') => {
    const e = el(ui, 'mono on-dark', `<b>${st.name}</b>${extra ? `<br><span style="font-weight:400;opacity:.85">${extra}</span>` : ''}`, `font-size:25px; line-height:1.4; letter-spacing:0.12em; text-align:${align}; text-shadow:0 0 14px rgba(30,46,54,.75);`);
    const q = P(st.lon, st.lat);
    return { e, x: q[0], y: q[1], dx, dy, align };
  };
  const lblVB = mkLabel(STATIONS.virginiaBeach, 4, 30, '36.85°N 75.98°W');
  const lblBil = mkLabel(STATIONS.bilbao, -22, -78, '43.40°N 2.99°W', 'right');
  const mid = cables().find((c) => c.id === 'marea').ll;
  const midP = P(...mid[Math.floor(mid.length * 0.47)]);
  const lblMarea = { e: el(ui, 'mono on-dark', '<b>MAREA</b> &nbsp;·&nbsp; 6,600 km', 'font-size:25px; letter-spacing:0.12em; text-shadow:0 0 14px rgba(30,46,54,.75);'), x: midP[0], y: midP[1], dx: -140, dy: -58 };
  const wide = [
    mkLabel(STATIONS.losAngeles, -18, -34, '', 'right'), mkLabel(STATIONS.fortaleza, 18, -34), mkLabel(STATIONS.capeTown, -14, 16, '', 'right'),
    mkLabel(STATIONS.mumbai, -18, 14, '', 'right'), mkLabel(STATIONS.singapore, -10, 20, '', 'right'), mkLabel(STATIONS.chikura, 18, -30), mkLabel(STATIONS.sydney, 18, 6),
  ];
  wide.forEach((w) => { w.e.style.fontSize = '23px'; });

  // ---- camera --------------------------------------------------------------
  const A = P(-50, 39.5), B = P(-31, 41), Z = P(-30, 42);
  // follow MAREA across -> pull out to the whole map -> slow drift -> push in
  // (the push carries into the zoom transition)
  const tFollow = 2.05, tPull = 2.4, tWide = 3.75, tHold = ctx.dur - 0.32, tPush = ctx.dur + 0.45;
  const cam = smoothTrack([
    [-0.4, [A[0] - 1.6, A[1] - 6.6, 5.3, A[0] - 0.5, A[1] - 0.2, 0]],
    [0.3, [A[0] - 1.0, A[1] - 7.3, 6.0, A[0], A[1], 0]],
    [tFollow, [B[0] + 0.3, B[1] - 8.4, 7.4, B[0] - 0.2, B[1] - 0.2, 0]],
    [tPull, [B[0] + 0.7, B[1] - 8.7, 7.9, B[0], B[1] - 0.3, 0]],
    [tWide, [0.5, -18.9, 30.0, 0.6, -3.0, 0]],
    [tHold, [1.1, -18.3, 29.0, 0.8, -2.9, 0]],
    [tPush, [Z[0] + 1.5, Z[1] - 12, 15, Z[0], Z[1], 0]],
  ]);
  const state = { dof: { focus: 10, aperture: 16, max: 14 } };
  const fmt = (v) => v.toFixed(1);

  function label(l, t, t0, t1) {
    const p = project(l.x, l.y, 0.3, camera);
    const o = seg(t, t0, t0 + 0.3, ease.outCubic) * (1 - seg(t, t1, t1 + 0.3));
    l.e.style.opacity = o.toFixed(3);
    l.e.style.left = (p.x + l.dx).toFixed(1) + 'px';
    l.e.style.top = (p.y + l.dy).toFixed(1) + 'px';
    if (l.align === 'right') l.e.style.transform = 'translateX(-100%)';
  }

  function update(t) {
    const k = cam(clamp(t, -0.4, tPush));
    camera.position.set(k[0], k[1], k[2]);
    camera.lookAt(k[3], k[4], k[5]);
    camera.updateMatrixWorld();
    state.dof.focus = Math.hypot(k[0] - k[3], k[1] - k[4], k[2] - k[5]);
    state.dof.aperture = lerp(20, 9, seg(t, tPull, tWide, ease.inOutSine));
    strandMat.uniforms.uT.value = t;

    stations.forEach((s, i) => {
      const p = seg(t, s.t, s.t + 0.32, ease.outBack);
      const sc = Math.max(1e-4, p) * lerp(0.8, 1.9, seg(t, tPull, tWide, ease.inOutSine)); // grow as the camera pulls away
      m4.makeScale(sc, sc, 1).setPosition(s.x, s.y, 0.345);
      dotOuter.setMatrixAt(i, m4);
      m4.setPosition(s.x, s.y, 0.372);
      dotInner.setMatrixAt(i, m4);
    });
    dotOuter.instanceMatrix.needsUpdate = dotInner.instanceMatrix.needsUpdate = true;

    chapter.style.opacity = (seg(t, 0.25, 0.6) * (1 - seg(t, tFollow, tFollow + 0.3))).toFixed(3);
    // "1.4 million km" counts up with the first cable
    const cnt = lerp(0, 1.4, seg(t, cue.km + 0.02, cue.km + 1.0, ease.outCubic));
    capA._words[0].textContent = fmt(cnt);
    // caption A leaves before the pull-out drags land underneath it
    const outA = tPull - 0.22;
    reveal(capA, t, cue.km - 0.02, { dur: 0.55, stagger: 0.09, out: outA, outDur: 0.24 });
    reveal(capA2, t, cue.km + 0.95, { stagger: 0.06, out: outA, outDur: 0.24 });
    // caption B arrives once the map has settled and leaves just before the
    // push-in carries Patagonia underneath it
    const inB = Math.max(cue.enough + 0.32, tWide - 0.02), outB = tHold - 0.02;
    fade(capB0, t, inB - 0.12, { dur: 0.4, out: outB, outDur: 0.24 });
    reveal(capB, t, inB, { stagger: 0.085, dur: 0.6, out: outB, outDur: 0.24 });
    label(lblVB, t, 0.3, outA);
    label(lblMarea, t, 1.0, outA);
    label(lblBil, t, T_MAREA + D_MAREA - 0.05, outA + 0.05);
    wide.forEach((w, i) => label(w, t, tWide - 0.05 + i * 0.07, 99));
  }

  return { scene, camera, bg: '#4b646f', update, get dof() { return state.dof; } };
}
