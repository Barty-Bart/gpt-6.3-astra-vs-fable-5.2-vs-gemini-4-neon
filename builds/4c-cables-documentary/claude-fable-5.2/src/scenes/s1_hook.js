// BEAT 1 — HOOK. A paper satellite mobile gets taped out, then the camera
// plunges through the wave layers to a glowing cable on the seabed.
import * as THREE from 'three';
import { PAL, col, ease, seg, lerp, clamp, track } from '../core/util.js';
import { cutout, sheet, roundedRectShape, paperMat, keyLight } from '../core/paper.js';
import { buildOcean, hangingCloud, thread, fibreMaterial } from '../core/ocean.js';
import { el, caption, reveal, fade } from '../core/captions.js';

export function createHook(ctx) {
  const { ui, cue } = ctx;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 16 / 9, 1, 90);
  const ocean = buildOcean({ depth: 24, seed: 11 });
  scene.add(ocean.group);
  const { light } = keyLight(scene, { extent: 17, radius: 5 });

  // ---- sky dressing --------------------------------------------------------
  const sun = new THREE.Mesh(new THREE.CircleGeometry(3.6, 96), paperMat('#ecca8e'));
  sun.position.set(5.6, 7.6, -8.6);
  sun.receiveShadow = true;
  scene.add(sun);
  const clouds = [
    hangingCloud(-7.9, 9.2, -7.9, 5.2, 1.65, 3),
    hangingCloud(10.2, 9.9, -8.1, 6.0, 1.85, 5),
    hangingCloud(-2.9, 2.7, -7.4, 3.8, 1.2, 8),
    hangingCloud(8.6, 3.4, -6.6, 4.4, 1.4, 12),
    hangingCloud(-9.6, 3.6, -6.0, 4.8, 1.55, 17),
    hangingCloud(0.2, 10.6, -7.2, 3.6, 1.15, 21),
  ];
  clouds.forEach((c) => scene.add(c));

  // ---- satellite mobile ----------------------------------------------------
  const SX = 3.4, SY = 6.1, SZ = -6.4;
  const satPivot = new THREE.Group();
  satPivot.position.set(SX, SY + 30, SZ);
  const sat = new THREE.Group();
  sat.position.set(0, -30, 0);
  sat.scale.setScalar(1.3);
  satPivot.add(sat);
  scene.add(satPivot);
  satPivot.add(thread(0, 0, -30 + 0.6, 0.02));
  const body = new THREE.Group();
  body.rotation.z = -0.24;
  sat.add(body);
  for (const sx of [-1, 1]) {
    const p = sheet(2.05, 0.9, { color: PAL.slate, depth: 0.05 });
    p.position.set(sx * 1.72, 0, 0);
    body.add(p);
    for (let i = 1; i < 5; i++) {
      const bar = sheet(0.035, 0.9, { color: '#9fb3b8', depth: 0.02, cast: false });
      bar.position.set(sx * 1.72 - 1.025 + (2.05 * i) / 5, 0, 0.05);
      body.add(bar);
    }
    const hb = sheet(2.05, 0.035, { color: '#9fb3b8', depth: 0.02, cast: false });
    hb.position.set(sx * 1.72, 0, 0.05);
    body.add(hb);
    const strut = sheet(0.5, 0.1, { color: PAL.ink, depth: 0.04 });
    strut.position.set(sx * 0.58, 0, 0.0);
    body.add(strut);
  }
  const hull = cutout(roundedRectShape(1.05, 1.36, 0.12), { color: '#d9c7a2', depth: 0.07, z: 0.08 });
  body.add(hull);
  const win = cutout(roundedRectShape(0.56, 0.3, 0.05), { color: PAL.ink, depth: 0.03, z: 0.15 });
  win.position.y = 0.3;
  body.add(win);
  const stripe = sheet(1.05, 0.1, { color: PAL.crimson, depth: 0.03, z: 0.15 });
  stripe.position.y = -0.12;
  body.add(stripe);
  const dish = new THREE.Mesh(new THREE.CircleGeometry(0.46, 48), paperMat('#f7f1e1'));
  dish.position.set(0, -0.92, 0.17); dish.castShadow = true; dish.receiveShadow = true;
  body.add(dish);
  const dishIn = new THREE.Mesh(new THREE.CircleGeometry(0.11, 32), paperMat(PAL.ink));
  dishIn.position.set(0, -0.92, 0.19);
  body.add(dishIn);
  const mast = sheet(0.05, 0.62, { color: PAL.ink, depth: 0.03, z: 0.02 });
  mast.position.set(0.22, 0.95, 0);
  body.add(mast);
  const knob = new THREE.Mesh(new THREE.CircleGeometry(0.09, 24), paperMat(PAL.crimson));
  knob.position.set(0.22, 1.3, 0.06);
  body.add(knob);
  // signal arcs
  const arcs = [];
  for (let i = 0; i < 3; i++) {
    const rad = 0.95 + i * 0.5;
    const g = new THREE.RingGeometry(rad, rad + 0.055, 64, 1, -Math.PI / 2 - 0.55, 1.1);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: col(PAL.ink), transparent: true, opacity: 0 }));
    m.position.set(0, -0.92, 0.1);
    body.add(m);
    arcs.push(m);
  }
  // crimson tape "X"
  const tapes = [0.62, -0.62].map((rot, i) => {
    const t = cutout(roundedRectShape(5.3, 0.36, 0.03), { color: PAL.crimson, depth: 0.03 });
    t.rotation.z = rot;
    t.position.set(0, 0, 0.5 + i * 0.05);
    t.visible = false;
    sat.add(t);
    return t;
  });

  // ---- seabed cable --------------------------------------------------------
  const cz = ocean.ridgeZ[1] + 0.13;
  const pts = [];
  for (let x = -16; x <= 16; x += 0.4) pts.push(new THREE.Vector3(x, ocean.ridge[1](x) + 0.1, cz));
  const curve = new THREE.CatmullRomCurve3(pts);
  const jacket = new THREE.Mesh(new THREE.TubeGeometry(curve, 400, 0.1, 12), new THREE.MeshStandardMaterial({ color: col('#14171a'), roughness: 0.55 }));
  jacket.castShadow = true; jacket.receiveShadow = true;
  scene.add(jacket);
  const fpts = pts.map((p) => new THREE.Vector3(p.x, p.y + 0.01, p.z + 0.085));
  const fibreMat = fibreMaterial({ len: 32, speed: 7.5, spacing: 6.5, pulseLen: 1.5, baseK: 1.25, hotK: 8 });
  const fibre = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(fpts), 400, 0.034, 8), fibreMat);
  scene.add(fibre);

  // ---- captions ------------------------------------------------------------
  const chapter = el(ui, 'chapter', '<span class="num">01</span><span class="bar"></span><span>The myth</span>');
  const myth = caption(ui, 'ink', ['Satellites'], 'left:150px; top:392px; font-size:172px;');
  const strikeRule = el(ui, 'rule crimson', '', 'left:128px; top:506px; width:700px; height:12px; transform:rotate(-2.2deg);');
  const big = caption(ui, 'on-dark', ['99%'], 'left:140px; top:236px; font-size:400px; font-weight:700; letter-spacing:-0.03em;');
  const l1 = caption(ui, 'on-dark', ['of international', 'data travels'], 'left:985px; top:300px; font-size:100px; font-weight:560;');
  const l2 = caption(ui, 'on-dark', ['*undersea.*'], 'left:985px; top:520px; font-size:100px; font-weight:560; font-style:italic;');

  // ---- camera --------------------------------------------------------------
  const endY = ocean.ridge[1](0) + 2.75;
  const tDive = cue.dive, tLand = cue.dive + 1.7;
  const camY = (t) => {
    if (t < tDive) return lerp(5.05, 4.8, ease.inQuad(t / tDive));
    const p = seg(t, tDive, tLand);
    // fast plunge that never quite stops: ease-in-out plus a slow settle
    const e = ease.inOutQuad(p);
    return lerp(4.8, endY + 0.55, e) - 0.55 * seg(t, tLand - 0.5, ctx.dur + 0.4, ease.outQuad);
  };
  const state = { dof: { focus: 17, aperture: 22, max: 16 } };

  function update(t) {
    ocean.update(t);
    const y = camY(t), y2 = camY(t + 0.06);
    const vel = (y2 - y) / 0.06; // world units / s (negative while diving)
    // on the seabed the camera keeps tracking along the cable and creeping in,
    // so the rock walls, ridges and marine snow slide against each other
    const along = seg(t, tLand - 0.7, ctx.dur + 0.35);
    const z = lerp(16.6, 16.0, seg(t, 0, tLand, ease.inOutSine)) - 1.5 * along;
    const x = 0.5 * Math.sin(seg(t, tDive, tLand) * Math.PI) + lerp(-1.25, 1.35, along);
    camera.position.set(x, y, z);
    camera.lookAt(x * 0.6, y + vel * 0.045, 0);
    camera.updateMatrixWorld();
    light.follow(x, y, 0);
    state.dof.focus = z + 1.0;
    state.motion = [0, vel * (1080 / 10.1) / 30 * 0.5];

    // mobile sway + recoil when the tape lands
    for (const c of clouds) c.userData.sway(t, 1);
    const k = t - cue.strike;
    const kick = k > 0 ? 0.012 * Math.exp(-4.5 * k) * Math.sin(17 * k) : 0;
    satPivot.rotation.z = 0.004 * Math.sin(t * 1.1 + 1) + kick * 0.25;
    body.rotation.z = -0.24 + 0.03 * Math.sin(t * 0.8) + kick * 4;
    arcs.forEach((a, i) => {
      const ph = (t * 1.6 - i * 0.22) % 1;
      const on = seg(t, 0.25 + i * 0.12, 0.5 + i * 0.12) * (1 - seg(t, cue.strike - 0.05, cue.strike + 0.1));
      a.material.opacity = on * (0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(ph * Math.PI)), 2));
    });
    tapes.forEach((tp, i) => {
      const p = seg(t, cue.strike + i * 0.12, cue.strike + i * 0.12 + 0.13, ease.inQuad);
      tp.visible = p > 0;
      const s = lerp(1.7, 1, p);
      tp.scale.set(s, s, 1);
      tp.position.z = lerp(3.2, 0.5 + i * 0.05, p);
    });

    // light in the cable
    fibreMat.uniforms.uTime.value = t;

    // captions
    const under = seg(y, 0.6, -2.2); // 0 in the sky, 1 below the surface
    const ink = [35, 33, 30], crm = [233, 223, 202];
    chapter.style.color = `rgb(${ink.map((v, i) => Math.round(lerp(v, crm[i], under))).join(',')})`;
    chapter.style.opacity = seg(t, 0.2, 0.7).toFixed(3);
    chapter.lastChild.textContent = under > 0.5 ? 'The truth' : 'The myth';
    const mythOut = tDive + 0.18;
    reveal(myth, t, cue.mythIn, { dur: 0.6, out: mythOut, outDur: 0.25 });
    const sp = seg(t, cue.strike, cue.strike + 0.2, ease.outCubic);
    const mo = 1 - seg(t, mythOut, mythOut + 0.25);
    strikeRule.style.opacity = (sp > 0 ? 1 : 0) * mo;

    // the captions ride up with the scenery during the plunge
    const lift = `translate3d(0,${(-vel * (t < mythOut + 0.3 ? 9 : 0)).toFixed(1)}px,0)`;
    myth.style.transform = lift;
    strikeRule.style.transform = `${lift} rotate(-2.2deg) scaleX(${sp.toFixed(4)})`;
    const t99 = Math.max(cue.ninetyNine + 0.12, tDive + 0.62);
    reveal(big, t, t99, { dur: 0.7 });
    const sc = lerp(1.08, 1, seg(t, t99, t99 + 1.1, ease.outCubic));
    big.style.transform = `scale(${sc.toFixed(4)})`;
    big.style.transformOrigin = '0% 80%';
    reveal(l1, t, cue.data - 0.1, { stagger: 0.085 });
    reveal(l2, t, cue.undersea - 0.16, {});
  }

  return { scene, camera, bg: '#eadfc6', update, get dof() { return state.dof; }, get motion() { return state.motion; } };
}
