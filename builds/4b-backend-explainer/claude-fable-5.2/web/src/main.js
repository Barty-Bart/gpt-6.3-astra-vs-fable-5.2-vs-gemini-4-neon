// Entry point: renderer, lighting, camera rig and the deterministic frame API
//   window.renderFrame(n)  → draws frame n (t = n / fps), nothing depends on wall-clock time.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { build, C } from './world.js';
import { buildUI } from './ui.js';

const W = 1920, H = 1080;
const params = new URLSearchParams(location.search);
const SS = +(params.get('ss') || 2);          // supersampling factor (canvas is rendered SS× and downsampled by the compositor)

const json = (u) => fetch(u).then((r) => r.json());

async function init() {
  const [TL, logos, fontData] = await Promise.all([json('/web/timeline.json'), json('/web/assets/logos.json'), json('/web/assets/font_bold.json')]);
  await Promise.all(["500 30px 'JBMono'", "700 30px 'JBMono'", "500 30px 'Bricolage'", "700 30px 'Bricolage'", "800 30px 'Bricolage'", "italic 400 30px 'Instrument'"].map((f) => document.fonts.load(f)));
  await document.fonts.ready;
  const ev = TL.ev;

  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(SS); renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0;

  const camera = new THREE.PerspectiveCamera(30, W / H, 1, 400);
  const world = build({ TL, logos, fontData });
  const { scene } = world;

  // ---- warm studio lighting ----
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.42;
  scene.add(new THREE.HemisphereLight(0xfff8ee, 0xe4d8c6, 0.8));
  const key = new THREE.DirectionalLight(0xfff0de, 2.6);
  key.position.set(19 - 13, 26, 15); key.target.position.set(19, 0, 0); scene.add(key, key.target);
  key.castShadow = true;
  key.shadow.mapSize.set(8192, 4096);
  const sc = key.shadow.camera; sc.left = -30; sc.right = 30; sc.top = 16; sc.bottom = -16; sc.near = 2; sc.far = 70; sc.updateProjectionMatrix();
  key.shadow.radius = 5; key.shadow.blurSamples = 20; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  const fill = new THREE.DirectionalLight(0xdbe6f5, 0.5); fill.position.set(40, 12, 18); fill.target.position.set(20, 0, 0); scene.add(fill, fill.target);

  // ---- post: ambient occlusion → tone map ----
  const rt = new THREE.WebGLRenderTarget(W * SS, H * SS, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const gtao = new GTAOPass(scene, camera, W * SS, H * SS);
  gtao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 16, distanceFallOff: 1.0, screenSpaceRadius: false });
  gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 2, rings: 2, samples: 16 });
  gtao.blendIntensity = 0.85;
  if (params.get('ao') !== '0') composer.addPass(gtao);
  // ---- motion blur: accumulate several shutter sub-samples in linear HDR, then tone-map the average once ----
  composer.renderToScreen = false;
  const outputPass = new OutputPass(); outputPass.renderToScreen = true;
  const accum = new THREE.WebGLRenderTarget(W * SS, H * SS, { type: THREE.HalfFloatType, depthBuffer: false });
  const addQuad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null }, weight: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tDiffuse; uniform float weight; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb * weight, weight); }',
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    depthTest: false, depthWrite: false, toneMapped: false,
  }));
  const SHUTTER = 0.5;                                   // 180° shutter
  const MB = +(params.get('mb') || 8);                   // sub-samples per frame (more during the whip-pan)

  const ui = buildUI(document.getElementById('ui'), TL, world.anchors);

  // ---- camera rig: time-keyed cubic Hermite through position / look-at ----
  // p = camera position, q = look-at point
  const K = [
    { t: 0.0, p: [-6.9, 4.0, 14.6], q: [-3.75, 2.75, 0] },
    { t: ev.title2 - 0.2, p: [-6.4, 3.95, 13.9], q: [-3.6, 2.75, 0], hold: 1 },
    { t: ev.title2 + 1.2, p: [-2.6, 6.2, 17.0], q: [2.6, 3.3, 0] },
    { t: ev.dns_arrive + 0.3, p: [3.2, 6.2, 14.6], q: [7.3, 2.9, -0.6] },
    { t: ev.dns_leave, p: [5.0, 6.1, 14.2], q: [8.4, 2.9, -0.8] },
    { t: ev.cdn_arrive + 0.5, p: [8.4, 6.3, 14.8], q: [11.4, 3.1, -1.0] },
    { t: ev.cdn_leave - 0.2, p: [10.0, 6.1, 14.2], q: [11.9, 3.1, -1.0] },
    { t: ev.lb_arrive + 0.5, p: [13.6, 8.4, 16.2], q: [20.2, 2.6, -1.6] },
    { t: ev.lb_leave, p: [15.4, 8.4, 16.0], q: [21.2, 2.6, -1.6] },
    { t: ev.api_arrive + 0.7, p: [20.2, 7.2, 14.4], q: [24.8, 2.8, -0.8] },
    { t: ev.q1_leave, p: [22.6, 7.4, 14.4], q: [26.4, 2.7, -1.0] },
    { t: ev.q1_arrive + 0.4, p: [27.4, 8.4, 13.2], q: [30.2, 2.5, -2.2] },
    { t: ev.q2_arrive, p: [28.4, 8.5, 13.4], q: [30.6, 2.5, -2.2] },
    { t: ev.db_arrive + 0.3, p: [31.0, 8.4, 14.2], q: [33.6, 2.6, -0.8] },
    { t: ev.db_back, p: [31.8, 8.2, 15.4], q: [33.4, 2.4, 0.2] },
    { t: ev.job_belt + 0.5, p: [32.2, 8.8, 20.6], q: [33.7, 2.5, 2.4] },
    { t: ev.resp_leave - 0.1, p: [33.0, 8.9, 21.0], q: [34.0, 2.5, 2.4], hold: 1 },
    { t: ev.resp_arrive + 0.25, p: [-1.2, 4.3, 13.2], q: [0.3, 3.2, 0], hold: 1 },
    { t: ev.screen_update + 0.62, p: [-1.3, 4.32, 13.3], q: [0.32, 3.2, 0], hold: 1 },
    { t: ev.outro + 0.62, p: [-13.3, 11.3, 19.2], q: [15.5, 0.5, -2.0], fwd: 1 },
    { t: ev.end, p: [-13.9, 11.8, 19.9], q: [15.6, 0.5, -2.0] },
  ];

  const lookAt = new THREE.Vector3();
  // Monotone cubic (PCHIP) tangents per component: C1-smooth and it can never overshoot a keyframe,
  // so the camera never drifts past a station and backs up. hold = come to rest; fwd = arrive at the next drift speed.
  const tangents = (get, n) => {
    const N = K.length, h = [], d = [], m = new Array(N);
    for (let i = 0; i < N - 1; i++) { h[i] = K[i + 1].t - K[i].t; d[i] = (get(K[i + 1])[n] - get(K[i])[n]) / h[i]; }
    m[0] = d[0]; m[N - 1] = d[N - 2];
    for (let i = 1; i < N - 1; i++) {
      if (d[i - 1] * d[i] <= 0) m[i] = 0;
      else { const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]); }
    }
    for (let i = 0; i < N; i++) { if (K[i].hold) m[i] = 0; else if (K[i].fwd && i < N - 1) m[i] = d[i]; }
    return m;
  };
  const getP = (k) => k.p, getQ = (k) => k.q;
  const MP = [0, 1, 2].map((n) => tangents(getP, n)), MQ = [0, 1, 2].map((n) => tangents(getQ, n));
  const herm = (i, u, get, n) => {
    const M_ = get === getP ? MP[n] : MQ[n];
    const h = K[i + 1].t - K[i].t, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * get(K[i])[n] + (u3 - 2 * u2 + u) * h * M_[i] + (-2 * u3 + 3 * u2) * get(K[i + 1])[n] + (u3 - u2) * h * M_[i + 1];
  };
  function setCamera(t) {
    let i = 0;
    while (i < K.length - 2 && t >= K[i + 1].t) i++;
    const u = THREE.MathUtils.clamp((t - K[i].t) / (K[i + 1].t - K[i].t), 0, 1);
    camera.position.set(herm(i, u, getP, 0), herm(i, u, getP, 1), herm(i, u, getP, 2));
    lookAt.set(herm(i, u, getQ, 0), herm(i, u, getQ, 1), herm(i, u, getQ, 2));
    if (params.has('cam')) { const c = params.get('cam').split(',').map(Number); camera.position.set(c[0], c[1], c[2]); lookAt.set(c[3], c[4], c[5]); }
    camera.lookAt(lookAt);
    camera.updateMatrixWorld(true);
  }

  function draw(t) {
    const whip = t > ev.resp_leave - 0.2 && t < ev.resp_arrive + 0.4;
    const n = MB <= 1 ? 1 : (whip ? MB * 2 : MB);
    renderer.setRenderTarget(accum); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
    for (let k = 0; k < n; k++) {
      const ts = n === 1 ? t : t + ((k + 0.5) / n - 0.5) * SHUTTER / TL.fps;
      setCamera(ts);
      world.update(ts, camera);
      composer.render();
      addQuad.material.uniforms.tDiffuse.value = composer.readBuffer.texture;
      addQuad.material.uniforms.weight.value = 1 / n;
      const ac = renderer.autoClear; renderer.autoClear = false;
      renderer.setRenderTarget(accum); addQuad.render(renderer);
      renderer.autoClear = ac;
    }
    if (n > 1) { setCamera(t); world.update(t, camera); }
    ui.update(t, camera);                                  // captions stay crisp: drawn once at the frame centre
    outputPass.render(renderer, null, accum);
    renderer.setRenderTarget(null);
  }

  window.TL = TL;
  window.renderFrame = (n) => draw(n / TL.fps);
  window.renderTime = (t) => draw(t);
  window.camState = (t) => { setCamera(t); return [...camera.position.toArray(), ...lookAt.toArray()]; };
  window.debugInfo = () => {
    const gl = renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info');
    return { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'n/a', maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE), tris: renderer.info.render.triangles };
  };

  if (params.has('play')) {
    const t0 = performance.now() - (+params.get('play') || 0) * 1000;
    const loop = () => { draw(((performance.now() - t0) / 1000) % TL.duration); requestAnimationFrame(loop); };
    loop();
  } else draw(+(params.get('t') || 0));
  window.__ready = true;
}

init().catch((e) => { console.error(e); window.__error = String(e && e.stack || e); });
