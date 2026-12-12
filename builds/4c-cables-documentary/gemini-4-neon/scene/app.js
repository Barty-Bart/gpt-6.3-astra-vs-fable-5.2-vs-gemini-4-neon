import * as THREE from '../vendor/three.module.min.js';

// ============================================================================
// DETERMINISTIC UTILITIES & EASING
// ============================================================================
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeInOutCubic = (t) => {
  const x = clamp(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
};
const easeOutBack = (t) => {
  const x = clamp(t);
  const c1 = 1.45;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// PROCEDURAL TACTILE TEXTURES (COTTON PAPER, BATHYMETRY, GLOW SPRITE)
// ============================================================================
function createPaperTexture(baseHex, fiberDarkHex, seed = 42, repeatScale = 1.0) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = makeRng(seed);

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = fiberDarkHex;
  for (let i = 0; i < 1100; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 3 + rng() * 14;
    const ang = rng() * Math.PI * 2;
    ctx.globalAlpha = 0.024 + rng() * 0.044;
    ctx.lineWidth = 0.6 + rng() * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  ctx.fillStyle = fiberDarkHex;
  for (let i = 0; i < 900; i++) {
    ctx.globalAlpha = 0.02 + rng() * 0.038;
    ctx.fillRect(rng() * size, rng() * size, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatScale, repeatScale);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaperBumpTexture(seed = 99, repeatScale = 1.0) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = makeRng(seed);
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 114 + Math.floor(rng() * 30);
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatScale, repeatScale);
  return tex;
}

function createSoftGlowTexture(innerHex = '#fff8dc', midHex = '#f5b841') {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, innerHex);
  g.addColorStop(0.28, midHex);
  g.addColorStop(0.62, 'rgba(242, 160, 40, 0.22)');
  g.addColorStop(1.0, 'rgba(242, 160, 40, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createOceanBathymetryTexture() {
  const w = 2048;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const rng = makeRng(31415);

  const grad = ctx.createRadialGradient(w * 0.48, h * 0.48, 140, w * 0.5, h * 0.5, w * 0.68);
  grad.addColorStop(0, '#325061');
  grad.addColorStop(0.58, '#26404f');
  grad.addColorStop(1, '#1c303c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < 42; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const r = 90 + rng() * 240;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rng() > 0.5 ? 'rgba(92,132,152,0.12)' : 'rgba(14,25,33,0.15)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  ctx.strokeStyle = 'rgba(243, 236, 224, 0.11)';
  ctx.lineWidth = 1.2;
  for (let lon = -180; lon <= 180; lon += 15) {
    const x = ((lon + 180) / 360) * w;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let lat = -60; lat <= 75; lat += 15) {
    const y = ((76 - lat) / 134) * h;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(229, 154, 46, 0.24)';
  ctx.setLineDash([8, 8]);
  ctx.lineWidth = 1.5;
  const eqY = (76 / 134) * h;
  ctx.beginPath();
  ctx.moveTo(0, eqY);
  ctx.lineTo(w, eqY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(243, 236, 224, 0.032)';
  for (let i = 0; i < 6500; i++) {
    ctx.fillRect(rng() * w, rng() * h, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createDraftingPaperTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = makeRng(777);

  ctx.fillStyle = '#f2eae0';
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(27, 32, 38, 0.045)';
  ctx.lineWidth = 1;
  for (let p = 0; p <= size; p += 32) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(27, 32, 38, 0.085)';
  for (let p = 0; p <= size; p += 128) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(130, 112, 92, 0.08)';
  for (let i = 0; i < 1200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const l = 4 + rng() * 14;
    const a = rng() * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function renderPaperGrainOverlay() {
  const canvas = document.getElementById('grain-overlay');
  const ctx = canvas.getContext('2d');
  const tile = document.createElement('canvas');
  tile.width = 256;
  tile.height = 256;
  const tctx = tile.getContext('2d');
  const rng = makeRng(2026);
  const img = tctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 228 + Math.floor((rng() - 0.5) * 40);
    img.data[i] = n;
    img.data[i + 1] = n - 2;
    img.data[i + 2] = n - 6;
    img.data[i + 3] = 255;
  }
  tctx.putImageData(img, 0, 0);
  const pat = ctx.createPattern(tile, 'repeat');
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, 1920, 1080);

  const vig = ctx.createRadialGradient(960, 540, 480, 960, 540, 1140);
  vig.addColorStop(0, 'rgba(255,255,255,0)');
  vig.addColorStop(1, 'rgba(40,33,26,0.20)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 1920, 1080);
}

// ============================================================================
// MAIN APPLICATION INIT
// ============================================================================
async function init() {
  renderPaperGrainOverlay();

  const worldData = await fetch('./world_data.json').then((r) => r.json());

  const canvas = document.getElementById('webgl');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setSize(1920, 1080, false);
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#f3ece0');
  const mapFog = new THREE.Fog('#1c303c', 18, 44);

  const camera = new THREE.PerspectiveCamera(38, 1920 / 1080, 0.1, 200);
  camera.position.set(0, 7.2, 13.5);

  // Tactile Studio Documentary Lighting Rig
  const hemiLight = new THREE.HemisphereLight('#fbf5e9', '#253945', 1.05);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff5e4', 2.05);
  keyLight.position.set(-10, 18, 14);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 65;
  keyLight.shadow.camera.left = -22;
  keyLight.shadow.camera.right = 22;
  keyLight.shadow.camera.top = 18;
  keyLight.shadow.camera.bottom = -18;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#f4c675', 0.68);
  rimLight.position.set(14, 8, -9);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight('#b7cdd9', 0.45);
  fillLight.position.set(10, -4, 12);
  scene.add(fillLight);

  // Shared Tactile Paper, Metal & Glow Materials
  const creamTex = createPaperTexture('#f2eadb', '#7b6c58', 11, 1.0);
  const warmCreamTex = createPaperTexture('#e9decb', '#6d5e4b', 14, 0.10);
  const deepCreamTex = createPaperTexture('#dfd2ba', '#615341', 16, 0.10);
  const bumpTex = createPaperBumpTexture(22, 1.0);
  const bumpSheetTex = createPaperBumpTexture(23, 0.12);
  const sandTex = createPaperTexture('#c6b393', '#665640', 33, 0.09);
  const deepSandTex = createPaperTexture('#9c886a', '#483b2b', 44, 0.09);
  const foreSiltTex = createPaperTexture('#756550', '#382e23', 48, 0.09);
  const waveTex1 = createPaperTexture('#597a8c', '#263a45', 55, 0.08);
  const waveTex2 = createPaperTexture('#3d5e70', '#1b2c36', 66, 0.08);
  const waveTex3 = createPaperTexture('#2b4656', '#132029', 77, 0.08);
  const draftingTex = createDraftingPaperTexture();
  const glowTex = createSoftGlowTexture('#fff9df', '#f4b33c');

  const matCreamPaper = new THREE.MeshStandardMaterial({
    map: creamTex,
    bumpMap: bumpTex,
    bumpScale: 0.025,
    roughness: 0.88,
    metalness: 0.02,
  });
  const matCardEdge = new THREE.MeshStandardMaterial({
    color: '#cbb899',
    roughness: 0.92,
    metalness: 0.0,
  });
  const matCharcoalPaper = new THREE.MeshStandardMaterial({
    color: '#252d36',
    bumpMap: bumpTex,
    bumpScale: 0.02,
    roughness: 0.80,
    metalness: 0.08,
  });
  const matBrass = new THREE.MeshStandardMaterial({
    color: '#d8a64a',
    roughness: 0.32,
    metalness: 0.68,
  });
  const matCrimsonPaper = new THREE.MeshStandardMaterial({
    color: '#c23d2b',
    bumpMap: bumpTex,
    bumpScale: 0.02,
    roughness: 0.78,
    metalness: 0.05,
  });
  const matAmberGlow = new THREE.MeshStandardMaterial({
    color: '#f6bc48',
    emissive: '#f4a226',
    emissiveIntensity: 1.55,
    roughness: 0.25,
    metalness: 0.1,
  });
  const matPulseCore = new THREE.MeshBasicMaterial({ color: '#fff7d6' });
  const matGlowSprite = new THREE.SpriteMaterial({
    map: glowTex,
    color: '#ffcf68',
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  function makeOpticalPulse(coreRadius, coreLen, haloScale) {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.SphereGeometry(coreRadius, 8, 8), matPulseCore);
    core.scale.set(coreLen, 0.55, 0.55);
    g.add(core);
    const halo = new THREE.Sprite(matGlowSprite);
    halo.scale.set(haloScale * 1.4, haloScale, 1);
    g.add(halo);
    return g;
  }

  function createPaperWaveSheet(width, height, depth, waveAmp, waveFreq, phase, mat) {
    const shape = new THREE.Shape();
    const halfW = width / 2;
    shape.moveTo(-halfW, -height);
    const segs = 56;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const x = -halfW + u * width;
      const y =
        Math.sin(u * Math.PI * waveFreq + phase) * waveAmp +
        Math.cos(u * Math.PI * waveFreq * 1.7 - phase * 0.6) * (waveAmp * 0.35);
      shape.lineTo(x, y);
    }
    shape.lineTo(halfW, -height);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    const mesh = new THREE.Mesh(geo, [mat, matCardEdge]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // ==========================================================================
  // BEAT 1 RIG: SATELLITE MYTH -> PAPER-CUT OCEAN PLUNGE -> ABYSSAL SEABED + REPEATER
  // ==========================================================================
  const beat1Group = new THREE.Group();
  scene.add(beat1Group);

  const b1SkyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 18),
    new THREE.MeshStandardMaterial({ map: creamTex, roughness: 0.95 })
  );
  b1SkyPlane.position.set(0, 8.8, -3.2);
  b1SkyPlane.receiveShadow = false;
  beat1Group.add(b1SkyPlane);

  // Subtle curved tactile paper-cut atmospheric horizon arcs behind the satellite!
  function makeSkyArc(radius, yPos, zPos, mat) {
    const shape = new THREE.Shape();
    shape.absarc(0, -radius, radius, Math.PI * 0.25, Math.PI * 0.75, false);
    shape.lineTo(-radius * 0.85, -radius * 0.2);
    shape.lineTo(radius * 0.85, -radius * 0.2);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 1,
      curveSegments: 48,
    });
    const m = new THREE.Mesh(geo, [mat, matCardEdge]);
    m.position.set(0, yPos, zPos);
    m.receiveShadow = false;
    return m;
  }
  const b1Atmo1 = makeSkyArc(24, 5.2, -2.5, new THREE.MeshStandardMaterial({ map: warmCreamTex, roughness: 0.92 }));
  const b1Atmo2 = makeSkyArc(22, 3.6, -2.0, new THREE.MeshStandardMaterial({ map: deepCreamTex, roughness: 0.92 }));
  beat1Group.add(b1Atmo1, b1Atmo2);

  const b1AbyssPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 24),
    new THREE.MeshStandardMaterial({ color: '#1a2d38', roughness: 0.92 })
  );
  b1AbyssPlane.position.set(0, -8.8, -5.2);
  b1AbyssPlane.receiveShadow = true;
  beat1Group.add(b1AbyssPlane);

  const b1SeabedLight = new THREE.PointLight('#ffe8c4', 24, 26, 1.35);
  b1SeabedLight.position.set(0, -8.5, 5.2);
  beat1Group.add(b1SeabedLight);

  // 3D Paper-Cut Satellite
  const satGroup = new THREE.Group();
  satGroup.position.set(0, 7.2, 0.6);
  beat1Group.add(satGroup);

  const satBody = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.82, 1.85, 6), matCreamPaper);
  satBody.castShadow = true;
  satGroup.add(satBody);

  const satBand = new THREE.Mesh(new THREE.CylinderGeometry(0.81, 0.83, 0.52, 6), matBrass);
  satGroup.add(satBand);

  const satCap = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.25, 6), matCharcoalPaper);
  satCap.position.y = 1.05;
  satGroup.add(satCap);

  const dishGroup = new THREE.Group();
  dishGroup.position.set(0, -1.05, 0.35);
  dishGroup.rotation.x = 0.55;
  const dishPts = [];
  for (let i = 0; i <= 10; i++) {
    const r = (i / 10) * 0.78;
    dishPts.push(new THREE.Vector2(r, r * r * 0.42));
  }
  const dishMesh = new THREE.Mesh(
    new THREE.LatheGeometry(dishPts, 24),
    new THREE.MeshStandardMaterial({ map: creamTex, roughness: 0.75, side: THREE.DoubleSide })
  );
  dishGroup.add(dishMesh);
  const dishPin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.65, 8), matBrass);
  dishPin.position.y = 0.32;
  dishGroup.add(dishPin);
  satGroup.add(dishGroup);

  function createSolarWing(dir) {
    const wg = new THREE.Group();
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.7, 8), matBrass);
    strut.rotation.z = Math.PI / 2;
    strut.position.x = dir * 1.05;
    wg.add(strut);

    const panelMat = new THREE.MeshStandardMaterial({
      color: '#314c5c',
      bumpMap: bumpTex,
      bumpScale: 0.02,
      roughness: 0.65,
      metalness: 0.16,
    });
    for (let s = 0; s < 3; s++) {
      const panel = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.38, 0.07), panelMat);
      panel.position.set(dir * (1.88 + s * 1.12), 0, 0);
      wg.add(panel);
      const gridH = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.035, 0.085), matBrass);
      gridH.position.set(dir * (1.88 + s * 1.12), 0, 0);
      wg.add(gridH);
      const gridV = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.39, 0.085), matBrass);
      gridV.position.set(dir * (1.88 + s * 1.12), 0, 0);
      wg.add(gridV);
    }
    return wg;
  }
  satGroup.add(createSolarWing(-1));
  satGroup.add(createSolarWing(1));

  // 4 Layered Paper-Cut Ocean Wave Sheets
  const b1Waves = [];
  const waveConfigs = [
    { y: 1.8, z: -2.8, h: 4.4, amp: 0.55, freq: 3.2, phase: 0.2, mat: new THREE.MeshStandardMaterial({ map: waveTex1, bumpMap: bumpSheetTex, bumpScale: 0.02, roughness: 0.86 }) },
    { y: 0.2, z: -2.2, h: 4.4, amp: 0.62, freq: 2.8, phase: 1.7, mat: new THREE.MeshStandardMaterial({ map: waveTex2, bumpMap: bumpSheetTex, bumpScale: 0.02, roughness: 0.86 }) },
    { y: -1.6, z: -1.6, h: 4.2, amp: 0.58, freq: 3.5, phase: 3.1, mat: new THREE.MeshStandardMaterial({ map: waveTex3, bumpMap: bumpSheetTex, bumpScale: 0.02, roughness: 0.87 }) },
    { y: -3.1, z: -1.1, h: 3.0, amp: 0.5, freq: 2.6, phase: 4.5, mat: new THREE.MeshStandardMaterial({ color: '#213744', bumpMap: bumpSheetTex, bumpScale: 0.02, roughness: 0.88 }) },
  ];
  for (const cfg of waveConfigs) {
    const wMesh = createPaperWaveSheet(38, cfg.h, 0.22, cfg.amp, cfg.freq, cfg.phase, cfg.mat);
    wMesh.position.set(0, cfg.y, cfg.z);
    beat1Group.add(wMesh);
    b1Waves.push({ mesh: wMesh, baseY: cfg.y, phase: cfg.phase });
  }

  // Stratified 4-Layer Abyssal Seabed Trench (Seamount -> Deep Ochre -> Mid Sand -> Foreground Silt!)
  const b1Seamount = createPaperWaveSheet(
    44, 6.5, 0.28, 1.35, 1.8, 1.1,
    new THREE.MeshStandardMaterial({ color: '#243a47', bumpMap: bumpSheetTex, bumpScale: 0.025, roughness: 0.92 })
  );
  b1Seamount.position.set(0, -9.85, -2.1);
  beat1Group.add(b1Seamount);

  const b1RidgeBack = createPaperWaveSheet(
    44, 6.5, 0.32, 0.82, 2.3, 0.7,
    new THREE.MeshStandardMaterial({ map: deepSandTex, bumpMap: bumpSheetTex, bumpScale: 0.03, roughness: 0.9 })
  );
  b1RidgeBack.position.set(0, -10.8, -0.75);
  beat1Group.add(b1RidgeBack);

  const b1RidgeMid = createPaperWaveSheet(
    44, 6.5, 0.38, 0.58, 2.8, 2.4,
    new THREE.MeshStandardMaterial({ map: sandTex, bumpMap: bumpSheetTex, bumpScale: 0.03, roughness: 0.88 })
  );
  b1RidgeMid.position.set(0, -11.55, 0.05);
  beat1Group.add(b1RidgeMid);

  const b1RidgeFore = createPaperWaveSheet(
    44, 5.0, 0.36, 0.42, 3.2, 4.1,
    new THREE.MeshStandardMaterial({ map: foreSiltTex, bumpMap: bumpSheetTex, bumpScale: 0.03, roughness: 0.92 })
  );
  b1RidgeFore.position.set(0, -12.45, 1.25);
  beat1Group.add(b1RidgeFore);

  // Hero Glowing Subsea Cable + Inline Optical Repeater Node across Beat 1 seabed
  const b1CablePts = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const x = lerp(-16, 16, u);
    const y = -11.42 + Math.sin(u * Math.PI * 2.8 + 2.4) * 0.48 + 0.16;
    const z = 0.62 + Math.sin(u * Math.PI * 2.2) * 0.22;
    b1CablePts.push(new THREE.Vector3(x, y, z));
  }
  const b1CableCurve = new THREE.CatmullRomCurve3(b1CablePts);
  const b1CableOuter = new THREE.Mesh(
    new THREE.TubeGeometry(b1CableCurve, 130, 0.125, 12, false),
    matCharcoalPaper
  );
  b1CableOuter.castShadow = true;
  beat1Group.add(b1CableOuter);

  const b1CableGlow = new THREE.Mesh(
    new THREE.TubeGeometry(b1CableCurve, 130, 0.058, 10, false),
    matAmberGlow
  );
  b1CableGlow.position.z = 0.06;
  beat1Group.add(b1CableGlow);

  // Translucent additive golden aura along seabed cable
  const b1CableAura = new THREE.Mesh(
    new THREE.TubeGeometry(b1CableCurve, 120, 0.19, 8, false),
    new THREE.MeshBasicMaterial({
      color: '#f5b33d',
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beat1Group.add(b1CableAura);

  // Authentic Inline Subsea Optical Repeater Cylinder resting on the ocean floor!
  const repeaterGroup = new THREE.Group();
  const repPt = b1CableCurve.getPointAt(0.58);
  const repTan = b1CableCurve.getTangentAt(0.58);
  repeaterGroup.position.copy(repPt);
  repeaterGroup.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), repTan);
  const repMat = new THREE.MeshStandardMaterial({ color: '#6b7885', roughness: 0.35, metalness: 0.65 });
  const repBody = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 1.45, 18), repMat);
  repBody.rotation.z = Math.PI / 2;
  repBody.castShadow = true;
  repeaterGroup.add(repBody);
  for (const rx of [-0.52, 0.0, 0.52]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.035, 8, 20), matBrass);
    ring.rotation.y = Math.PI / 2;
    ring.position.x = rx;
    repeaterGroup.add(ring);
  }
  const repLens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.55, 10), matAmberGlow);
  repLens.position.set(0, 0.04, 0.24);
  repLens.rotation.z = Math.PI / 2;
  repeaterGroup.add(repLens);
  beat1Group.add(repeaterGroup);

  // Sleek glowing optical light streaks + soft halos gliding along Beat 1 seabed cable
  const b1Pulses = [];
  for (let i = 0; i < 14; i++) {
    const p = makeOpticalPulse(0.065, 3.2, 0.62);
    beat1Group.add(p);
    b1Pulses.push({ group: p, offset: i / 14 });
  }

  // Subtle floating marine snow
  const b1Dust = [];
  const rngB1 = makeRng(101);
  const dustGeo = new THREE.CircleGeometry(0.045, 6);
  const dustMat = new THREE.MeshBasicMaterial({ color: '#e9dfc9', transparent: true, opacity: 0.22 });
  for (let i = 0; i < 48; i++) {
    const m = new THREE.Mesh(dustGeo, dustMat);
    const bx = (rngB1() - 0.5) * 20;
    const by = -3.2 - rngB1() * 10.0;
    const bz = -1.2 + rngB1() * 3.0;
    m.position.set(bx, by, bz);
    beat1Group.add(m);
    b1Dust.push({ mesh: m, bx, by, bz, spd: 0.3 + rngB1() * 0.6, ph: rngB1() * 6.28 });
  }

  // ==========================================================================
  // BEAT 2 & BEAT 5 RIG: 3D EXTRUDED NATURAL EARTH PAPER-CUT WORLD MAP
  // ==========================================================================
  const mapGroup = new THREE.Group();
  scene.add(mapGroup);

  const MAP_W = 28.0;
  const MAP_H = 14.0;
  function lonLatToMap(lon, lat) {
    const x = (lon / 180) * (MAP_W * 0.5);
    const y = ((lat - 9) / 134) * MAP_H;
    return [x, y];
  }

  // Oversized ocean bathymetry base plate + outer ocean skirt so ZERO edge seam ever appears!
  const oceanSkirt = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_W * 3.0, MAP_H * 3.2),
    new THREE.MeshStandardMaterial({ color: '#1d323e', roughness: 0.92 })
  );
  oceanSkirt.rotation.x = -Math.PI / 2;
  oceanSkirt.position.y = -0.02;
  mapGroup.add(oceanSkirt);

  const oceanTex = createOceanBathymetryTexture();
  const mapOceanPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(MAP_W * 1.45, MAP_H * 1.55),
    new THREE.MeshStandardMaterial({
      map: oceanTex,
      bumpMap: bumpTex,
      bumpScale: 0.02,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  mapOceanPlane.rotation.x = -Math.PI / 2;
  mapOceanPlane.receiveShadow = true;
  mapGroup.add(mapOceanPlane);

  const continentsGroup = new THREE.Group();
  mapGroup.add(continentsGroup);

  const landTopMat = new THREE.MeshStandardMaterial({
    map: creamTex,
    bumpMap: bumpTex,
    bumpScale: 0.025,
    roughness: 0.86,
    metalness: 0.02,
  });
  const landEdgeMat = new THREE.MeshStandardMaterial({
    color: '#c7b495',
    roughness: 0.92,
  });

  for (const poly of worldData.polygons) {
    const shape = new THREE.Shape();
    let started = false;
    for (const [lon, lat] of poly.ring) {
      const [mx, my] = lonLatToMap(lon, lat);
      if (!started) {
        shape.moveTo(mx, my);
        started = true;
      } else {
        shape.lineTo(mx, my);
      }
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 1,
    });
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, [landTopMat, landEdgeMat]);
    mesh.position.y = 0.01;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    continentsGroup.add(mesh);
  }

  // All 19 Authentic Subsea Cable Routes with Warm Additive Glow Sheaths & Luminous Pulses
  const mapCables = [];
  const mapPulses = [];

  worldData.cables.forEach((cable, idx) => {
    const pts = cable.points.map(([lon, lat], pIdx) => {
      const [mx, my] = lonLatToMap(lon, lat);
      const u = pIdx / Math.max(1, cable.points.length - 1);
      const lift = 0.09 + Math.sin(u * Math.PI) * (cable.major ? 0.14 : 0.08);
      return new THREE.Vector3(mx, lift, -my);
    });
    const curve = new THREE.CatmullRomCurve3(pts);
    const radius = cable.major ? 0.048 : 0.033;
    const geo = new THREE.TubeGeometry(curve, 64, radius, 6, false);
    const totalIndices = geo.index ? geo.index.count : geo.attributes.position.count;

    const mat = new THREE.MeshStandardMaterial({
      color: cable.major ? '#f7c14d' : '#e09a36',
      emissive: cable.major ? '#f49f22' : '#d67e1c',
      emissiveIntensity: cable.major ? 1.55 : 1.1,
      roughness: 0.28,
      metalness: 0.1,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mapGroup.add(mesh);

    // Translucent warm additive glow sheath around each cable for authentic optical radiance!
    const auraGeo = new THREE.TubeGeometry(curve, 56, radius * 2.5, 6, false);
    const auraMat = new THREE.MeshBasicMaterial({
      color: '#f7b740',
      transparent: true,
      opacity: cable.major ? 0.24 : 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    mapGroup.add(auraMesh);

    const shadowGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, 0.015, p.z))),
      48,
      radius * 1.4,
      5,
      false
    );
    const shadowMesh = new THREE.Mesh(
      shadowGeo,
      new THREE.MeshBasicMaterial({ color: '#0f1b24', transparent: true, opacity: 0.45 })
    );
    mapGroup.add(shadowMesh);

    const delay = (idx / worldData.cables.length) * 0.52;
    mapCables.push({
      mesh,
      auraMesh,
      shadowMesh,
      geo,
      auraGeo,
      shadowGeo,
      totalIndices,
      auraIndices: auraGeo.index ? auraGeo.index.count : 0,
      shadowIndices: shadowGeo.index ? shadowGeo.index.count : 0,
      curve,
      delay,
      major: cable.major,
    });

    const pCount = cable.major ? 3 : 2;
    for (let k = 0; k < pCount; k++) {
      const sprite = new THREE.Sprite(matGlowSprite);
      sprite.scale.set(0.42, 0.42, 1);
      mapGroup.add(sprite);
      mapPulses.push({
        mesh: sprite,
        curve,
        offset: k / pCount + idx * 0.13,
        speed: 0.26 + (idx % 3) * 0.05,
        cableIdx: idx,
      });
    }
  });

  // 11 Coastal Landing Stations
  const mapStations = [];
  const stationLabelsSvg = document.getElementById('b2-station-labels');
  const pinStemGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.36, 8);
  const pinHeadGeo = new THREE.SphereGeometry(0.085, 12, 12);

  worldData.stations.forEach((st, idx) => {
    const [mx, my] = lonLatToMap(st.lon, st.lat);
    const sg = new THREE.Group();
    sg.position.set(mx, 0.25, -my);
    const stem = new THREE.Mesh(pinStemGeo, matBrass);
    stem.position.y = 0.18;
    sg.add(stem);
    const head = new THREE.Mesh(pinHeadGeo, matCrimsonPaper);
    head.position.y = 0.38;
    head.castShadow = true;
    sg.add(head);
    mapGroup.add(sg);

    const gEl = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    gEl.setAttribute('opacity', '0');
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('rx', '2');
    bgRect.setAttribute('fill', 'rgba(22, 34, 42, 0.88)');
    bgRect.setAttribute('stroke', 'rgba(244, 190, 91, 0.6)');
    bgRect.setAttribute('stroke-width', '1');
    const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    txt.setAttribute('fill', '#f3ece0');
    txt.setAttribute('font-family', 'IBM Plex Mono, monospace');
    txt.setAttribute('font-size', '12.5');
    txt.setAttribute('font-weight', '600');
    txt.setAttribute('letter-spacing', '0.08em');
    txt.textContent = st.name;
    gEl.appendChild(bgRect);
    gEl.appendChild(txt);
    stationLabelsSvg.appendChild(gEl);

    mapStations.push({
      name: st.name,
      worldPos: new THREE.Vector3(mx, 0.65, -my),
      group: sg,
      svgGroup: gEl,
      svgRect: bgRect,
      svgText: txt,
      delay: 0.1 + (idx / worldData.stations.length) * 0.45,
    });
  });

  // ==========================================================================
  // BEAT 3 RIG: 3D TELESCOPING SUBSEA CABLE CROSS-SECTION ON DRAFTING TABLE
  // ==========================================================================
  const beat3Group = new THREE.Group();
  scene.add(beat3Group);

  const draftingTable = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 22),
    new THREE.MeshStandardMaterial({
      map: draftingTex,
      bumpMap: bumpTex,
      bumpScale: 0.015,
      roughness: 0.94,
    })
  );
  draftingTable.position.set(0, -2.25, -1.0);
  draftingTable.rotation.x = -Math.PI / 2;
  draftingTable.receiveShadow = true;
  beat3Group.add(draftingTable);

  const draftingBack = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 20),
    new THREE.MeshStandardMaterial({ map: draftingTex, roughness: 0.96 })
  );
  draftingBack.position.set(0, 4.0, -7.0);
  draftingBack.receiveShadow = true;
  beat3Group.add(draftingBack);

  const cableRig = new THREE.Group();
  cableRig.position.set(-0.2, 0.1, 0.0);
  beat3Group.add(cableRig);

  function makeXTube(rOuter, rInner, len, radialSegs, mat) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, rOuter, 0, Math.PI * 2, false);
    if (rInner > 0) {
      const hole = new THREE.Path();
      hole.absarc(0, 0, rInner, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: len,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 2,
      curveSegments: radialSegs,
    });
    geo.rotateY(Math.PI / 2);
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  // Layer 1: Outer Polyethylene Protective Sheath (tactile satin charcoal with sculpted end-face!)
  const b3OuterMat = new THREE.MeshStandardMaterial({
    color: '#2c353e',
    bumpMap: bumpTex,
    bumpScale: 0.032,
    roughness: 0.62,
    metalness: 0.16,
  });
  const b3OuterSheath = makeXTube(1.18, 0.94, 4.8, 48, b3OuterMat);
  b3OuterSheath.position.x = -5.8;
  cableRig.add(b3OuterSheath);

  // Subtle brass measurement collar & crimson identification stripe on outer sheath
  const b3Stripe = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.09, 0.06), matCrimsonPaper);
  b3Stripe.position.set(-3.45, 0.42, 1.13);
  cableRig.add(b3Stripe);

  // Layer 2: 18 Helical Twisted Steel Armor Wires
  const b3SteelGroup = new THREE.Group();
  cableRig.add(b3SteelGroup);
  const b3SteelMat = new THREE.MeshStandardMaterial({
    color: '#a3aeb8',
    roughness: 0.26,
    metalness: 0.78,
  });
  const numWires = 18;
  for (let w = 0; w < numWires; w++) {
    const baseAng = (w / numWires) * Math.PI * 2;
    const pts = [];
    const steps = 28;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps;
      const x = lerp(-2.2, 0.55, u);
      const ang = baseAng + u * Math.PI * 1.15;
      const r = 0.87;
      pts.push(new THREE.Vector3(x, Math.sin(ang) * r, Math.cos(ang) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const wireMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.105, 8, false), b3SteelMat);
    wireMesh.castShadow = true;
    wireMesh.receiveShadow = true;
    b3SteelGroup.add(wireMesh);
  }

  // Layer 3: Burnished Copper Power Conductor Sleeve
  const b3CopperGroup = new THREE.Group();
  cableRig.add(b3CopperGroup);
  const b3CopperMat = new THREE.MeshStandardMaterial({
    color: '#e0824d',
    emissive: '#4d1f0a',
    emissiveIntensity: 0.42,
    roughness: 0.27,
    metalness: 0.48,
  });
  const b3CopperTube = makeXTube(0.68, 0.49, 2.55, 42, b3CopperMat);
  b3CopperTube.position.x = -0.35;
  b3CopperGroup.add(b3CopperTube);

  // Layer 4: Translucent Polycarbonate / Gel Buffer Core
  const b3BufferGroup = new THREE.Group();
  cableRig.add(b3BufferGroup);
  const b3BufferMat = new THREE.MeshStandardMaterial({
    color: '#e8d7ba',
    roughness: 0.35,
    metalness: 0.05,
    transparent: true,
    opacity: 0.88,
  });
  const b3BufferTube = makeXTube(0.45, 0.22, 1.55, 36, b3BufferMat);
  b3BufferTube.position.x = 1.6;
  b3BufferGroup.add(b3BufferTube);

  // Layer 5: 12 Hair-Thin Glass Optical Fibers + Sleek Luminous Laser Streaks!
  const b3GlassGroup = new THREE.Group();
  cableRig.add(b3GlassGroup);
  const b3FiberCurves = [];
  const b3FiberMat = new THREE.MeshStandardMaterial({
    color: '#fff3d4',
    emissive: '#f4a62a',
    emissiveIntensity: 1.2,
    roughness: 0.14,
    metalness: 0.1,
    transparent: true,
    opacity: 0.92,
  });

  const numFibers = 12;
  for (let f = 0; f < numFibers; f++) {
    const ang = (f / numFibers) * Math.PI * 2;
    const ringR = f < 4 ? 0.08 : 0.17;
    const fanR = f < 4 ? 0.26 : 0.56;
    const pts = [
      new THREE.Vector3(2.4, Math.sin(ang) * ringR, Math.cos(ang) * ringR),
      new THREE.Vector3(3.35, Math.sin(ang) * (ringR * 1.4), Math.cos(ang) * (ringR * 1.4)),
      new THREE.Vector3(4.35, Math.sin(ang) * (fanR * 0.78), Math.cos(ang) * (fanR * 0.78)),
      new THREE.Vector3(5.35, Math.sin(ang) * fanR, Math.cos(ang) * fanR),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    b3FiberCurves.push(curve);
    const fMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 30, 0.02, 6, false), b3FiberMat);
    b3GlassGroup.add(fMesh);
  }

  const b3LaserPulses = [];
  for (let f = 0; f < numFibers; f++) {
    for (let k = 0; k < 3; k++) {
      const lp = makeOpticalPulse(0.028, 4.2, 0.36);
      b3GlassGroup.add(lp);
      b3LaserPulses.push({
        group: lp,
        curve: b3FiberCurves[f],
        offset: k / 3 + f * 0.083,
        speed: 1.05 + (f % 3) * 0.16,
      });
    }
  }

  const b3Anchors = {
    caliperTop: new THREE.Vector3(-4.0, 1.22, 0),
    caliperBot: new THREE.Vector3(-4.0, -1.22, 0),
    steel: new THREE.Vector3(-0.7, 0.95, 0.35),
    copper: new THREE.Vector3(1.15, -0.72, 0.35),
    glass: new THREE.Vector3(4.35, 0.38, 0.25),
  };

  // ==========================================================================
  // BEAT 4 RIG: PAPER-CUT OCEAN DIORAMA — ANCHOR SNAG & CUTAWAY CABLE REPAIR SHIP
  // ==========================================================================
  const beat4Group = new THREE.Group();
  scene.add(beat4Group);

  const b4Sky = new THREE.Mesh(
    new THREE.PlaneGeometry(54, 14),
    new THREE.MeshStandardMaterial({ map: creamTex, roughness: 0.94 })
  );
  b4Sky.position.set(2.5, 8.2, -5.5);
  beat4Group.add(b4Sky);

  function makeCloud(x, y, z, scale) {
    const cg = new THREE.Group();
    const cm = new THREE.MeshStandardMaterial({ color: '#fbf6ec', roughness: 0.92 });
    const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.12, 18), cm);
    s1.rotation.x = Math.PI / 2;
    const s2 = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.12, 16), cm);
    s2.rotation.x = Math.PI / 2;
    s2.position.set(-0.85, -0.15, 0);
    const s3 = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 16), cm);
    s3.rotation.x = Math.PI / 2;
    s3.position.set(0.85, -0.18, 0);
    cg.add(s1, s2, s3);
    cg.position.set(x, y, z);
    cg.scale.setScalar(scale);
    return cg;
  }
  beat4Group.add(makeCloud(-3.5, 4.4, -4.6, 0.95));
  beat4Group.add(makeCloud(1.4, 4.75, -4.4, 0.85));
  beat4Group.add(makeCloud(9.4, 4.35, -4.8, 1.05));

  const b4WaterWall = new THREE.Mesh(
    new THREE.PlaneGeometry(54, 14),
    new THREE.MeshStandardMaterial({ color: '#213847', roughness: 0.92 })
  );
  b4WaterWall.position.set(2.5, -5.1, -5.2);
  b4WaterWall.receiveShadow = true;
  beat4Group.add(b4WaterWall);

  const rayMat = new THREE.MeshBasicMaterial({
    color: '#e8dfc9',
    transparent: true,
    opacity: 0.052,
    depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const ray = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 8.2), rayMat);
    ray.position.set(-4.5 + i * 4.4, -1.65, -4.2);
    ray.rotation.z = -0.22;
    beat4Group.add(ray);
  }

  // Sculptural surface wave ribbons ONLY at the waterline (unobstructed deep water below!)
  const b4WaveBack = createPaperWaveSheet(
    54, 0.85, 0.16, 0.17, 6.4, 0.5,
    new THREE.MeshStandardMaterial({ map: waveTex1, bumpMap: bumpSheetTex, bumpScale: 0.02, roughness: 0.86 })
  );
  b4WaveBack.position.set(2.5, 1.80, -1.35);
  beat4Group.add(b4WaveBack);

  const b4WaveFront = createPaperWaveSheet(
    54, 0.44, 0.16, 0.19, 5.4, 2.1,
    new THREE.MeshStandardMaterial({ map: waveTex2, bumpMap: bumpSheetTex, bumpScale: 0.02, roughness: 0.86 })
  );
  b4WaveFront.position.set(2.5, 1.48, 1.25);
  beat4Group.add(b4WaveFront);

  // Layered Paper-Cut Seabed at bottom of Beat 4
  const b4BedBack = createPaperWaveSheet(
    54, 5.0, 0.3, 0.40, 3.2, 0.9,
    new THREE.MeshStandardMaterial({ map: deepSandTex, bumpMap: bumpSheetTex, bumpScale: 0.03, roughness: 0.92 })
  );
  b4BedBack.position.set(2.5, -3.35, -1.2);
  beat4Group.add(b4BedBack);

  const b4BedFront = createPaperWaveSheet(
    54, 5.0, 0.35, 0.26, 3.8, 2.7,
    new THREE.MeshStandardMaterial({ map: sandTex, bumpMap: bumpSheetTex, bumpScale: 0.03, roughness: 0.9 })
  );
  b4BedFront.position.set(2.5, -3.85, 0.55);
  beat4Group.add(b4BedFront);

  // Dynamic Subsea Cable across Beat 4 seabed
  const b4CableGroup = new THREE.Group();
  beat4Group.add(b4CableGroup);

  const b4LeftLineMat = new THREE.MeshStandardMaterial({
    color: '#252d36',
    emissive: '#f2a429',
    emissiveIntensity: 0.65,
    roughness: 0.42,
  });
  const b4RightLineMat = new THREE.MeshStandardMaterial({
    color: '#252d36',
    emissive: '#f2a429',
    emissiveIntensity: 0.65,
    roughness: 0.42,
  });

  let b4LeftMesh = null;
  let b4RightMesh = null;
  let b4LeftCurve = null;
  let b4RightCurve = null;

  function rebuildBeat4Cables(leftPts, rightPts, leftGlow, rightGlow, tensionCrimson = 0) {
    if (b4LeftMesh) {
      b4CableGroup.remove(b4LeftMesh);
      b4LeftMesh.geometry.dispose();
    }
    if (b4RightMesh) {
      b4CableGroup.remove(b4RightMesh);
      b4RightMesh.geometry.dispose();
    }
    b4LeftCurve = new THREE.CatmullRomCurve3(leftPts);
    b4RightCurve = new THREE.CatmullRomCurve3(rightPts);

    b4LeftLineMat.emissive.set(tensionCrimson > 0.2 ? '#e0422b' : '#f4a828');
    b4LeftLineMat.emissiveIntensity = lerp(0.05, 1.45, leftGlow);
    b4RightLineMat.emissive.set(tensionCrimson > 0.2 ? '#e0422b' : '#f4a828');
    b4RightLineMat.emissiveIntensity = lerp(0.02, 1.45, rightGlow);

    b4LeftMesh = new THREE.Mesh(new THREE.TubeGeometry(b4LeftCurve, 44, 0.11, 8, false), b4LeftLineMat);
    b4RightMesh = new THREE.Mesh(new THREE.TubeGeometry(b4RightCurve, 44, 0.11, 8, false), b4RightLineMat);
    b4LeftMesh.castShadow = true;
    b4RightMesh.castShadow = true;
    b4CableGroup.add(b4LeftMesh, b4RightMesh);
  }

  const b4PulsesLeft = [];
  const b4PulsesRight = [];
  for (let i = 0; i < 7; i++) {
    const ml = makeOpticalPulse(0.058, 2.8, 0.52);
    beat4Group.add(ml);
    b4PulsesLeft.push({ group: ml, offset: i / 7 });

    const mr = makeOpticalPulse(0.058, 2.8, 0.52);
    beat4Group.add(mr);
    b4PulsesRight.push({ group: mr, offset: i / 7 });
  }

  // 3D Burnished Gunmetal Ship Anchor + Tightly Interlocking Forged Iron Chain!
  const anchorGroup = new THREE.Group();
  beat4Group.add(anchorGroup);
  const ironMat = new THREE.MeshStandardMaterial({
    color: '#526170',
    roughness: 0.40,
    metalness: 0.52,
  });
  const anchorShank = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.85, 0.22), ironMat);
  anchorShank.castShadow = true;
  anchorGroup.add(anchorShank);

  const anchorStock = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.18, 0.18), ironMat);
  anchorStock.position.y = 0.65;
  anchorGroup.add(anchorStock);

  const anchorRing = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 18), ironMat);
  anchorRing.position.y = 1.05;
  anchorGroup.add(anchorRing);

  const flukeShape = new THREE.Shape();
  flukeShape.moveTo(-1.05, 0.18);
  flukeShape.quadraticCurveTo(0, -0.82, 1.05, 0.18);
  flukeShape.lineTo(0.82, 0.32);
  flukeShape.quadraticCurveTo(0, -0.42, -0.82, 0.32);
  flukeShape.closePath();
  const flukeMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(flukeShape, { depth: 0.22, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 }),
    ironMat
  );
  flukeMesh.position.set(0, -0.68, -0.11);
  flukeMesh.castShadow = true;
  anchorGroup.add(flukeMesh);

  // Tightly Interlocking Forged Chain (44 overlapping oval links — zero gaps!)
  const anchorChainLinks = [];
  const linkGeo = new THREE.TorusGeometry(0.115, 0.038, 6, 12);
  for (let i = 0; i < 44; i++) {
    const lm = new THREE.Mesh(linkGeo, ironMat);
    lm.scale.set(1.0, 1.38, 1.0);
    beat4Group.add(lm);
    anchorChainLinks.push(lm);
  }

  // Snap Sparks & Soft Silt Wisps
  const snapSparks = [];
  const rngB4 = makeRng(404);
  for (let i = 0; i < 18; i++) {
    const sp = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 6, 6),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#f4be5b' : '#e0422b', transparent: true })
    );
    sp.visible = false;
    beat4Group.add(sp);
    const ang = rngB4() * Math.PI * 2;
    const spd = 1.4 + rngB4() * 2.6;
    snapSparks.push({ mesh: sp, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd + 0.8 });
  }

  const siltPuffs = [];
  const siltMat = new THREE.MeshStandardMaterial({
    color: '#d4c3a6',
    roughness: 0.95,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  for (let i = 0; i < 10; i++) {
    const sf = new THREE.Mesh(new THREE.SphereGeometry(0.14 + (i % 3) * 0.045, 10, 10), siltMat);
    sf.visible = false;
    beat4Group.add(sf);
    siltPuffs.push({ mesh: sf, seed: i });
  }

  // ==========================================================================
  // TRUE 3D CUTAWAY CROSS-SECTION OF A CABLE-LAYING REPAIR SHIP!
  // Features: Crimson Hull with Architectural Cutaway Bay, Rotating Coiled
  // Subsea Cable Carousel Tank, Linear Cable Engine Rollers, Warm-Lit Optical
  // Splicing Cleanroom Lab, Bow Cable Sheaves, Bridge & Stern A-Frame Crane!
  // ==========================================================================
  const shipGroup = new THREE.Group();
  shipGroup.position.set(13.5, 1.78, 0.0); // Starts off-screen right; sails cleanly in on cue!
  shipGroup.scale.setScalar(0.92);
  beat4Group.add(shipGroup);

  // Back half of crimson hull (behind cutaway interior so interior has deep 3D recessed box!)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-3.6, 0.62);
  hullShape.lineTo(3.35, 0.62);
  hullShape.lineTo(2.92, -0.78);
  hullShape.lineTo(-2.72, -0.78);
  hullShape.quadraticCurveTo(-3.32, -0.35, -3.6, 0.62);

  const hullBack = new THREE.Mesh(
    new THREE.ExtrudeGeometry(hullShape, { depth: 0.55, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03 }),
    matCrimsonPaper
  );
  hullBack.position.z = -0.75;
  hullBack.castShadow = true;
  shipGroup.add(hullBack);

  // Front crimson hull wall WITH A PRECISION CUTAWAY WINDOW opening into the Cable Tank & Cable Engine!
  const hullFrontShape = new THREE.Shape();
  hullFrontShape.moveTo(-3.6, 0.62);
  hullFrontShape.lineTo(3.35, 0.62);
  hullFrontShape.lineTo(2.92, -0.78);
  hullFrontShape.lineTo(-2.72, -0.78);
  hullFrontShape.quadraticCurveTo(-3.32, -0.35, -3.6, 0.62);

  const cutawayHole = new THREE.Path();
  cutawayHole.moveTo(-2.35, 0.42);
  cutawayHole.lineTo(2.25, 0.42);
  cutawayHole.lineTo(2.25, -0.52);
  cutawayHole.lineTo(-2.35, -0.52);
  cutawayHole.closePath();
  hullFrontShape.holes.push(cutawayHole);

  const hullFront = new THREE.Mesh(
    new THREE.ExtrudeGeometry(hullFrontShape, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02 }),
    matCrimsonPaper
  );
  hullFront.position.z = 0.56;
  hullFront.castShadow = true;
  hullFront.receiveShadow = true;
  shipGroup.add(hullFront);

  // Crisp charcoal architectural trim framing the hull cutaway bay
  const bayRimMat = new THREE.MeshStandardMaterial({ color: '#1b232a', roughness: 0.72 });
  const bayTop = new THREE.Mesh(new THREE.BoxGeometry(4.68, 0.06, 0.18), bayRimMat);
  bayTop.position.set(-0.05, 0.44, 0.63);
  const bayBot = new THREE.Mesh(new THREE.BoxGeometry(4.68, 0.06, 0.18), bayRimMat);
  bayBot.position.set(-0.05, -0.54, 0.63);
  const bayL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.02, 0.18), bayRimMat);
  bayL.position.set(-2.37, -0.05, 0.63);
  const bayR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.02, 0.18), bayRimMat);
  bayR.position.set(2.27, -0.05, 0.63);
  shipGroup.add(bayTop, bayBot, bayL, bayR);

  // Warm illuminated interior bulkhead behind cutaway machinery
  const interiorBack = new THREE.Mesh(
    new THREE.PlaneGeometry(4.65, 0.98),
    new THREE.MeshStandardMaterial({ color: '#2b3944', emissive: '#22313b', emissiveIntensity: 0.55, roughness: 0.85 })
  );
  interiorBack.position.set(-0.05, -0.05, -0.18);
  shipGroup.add(interiorBack);

  // Deck floor inside hull
  const hullFloor = new THREE.Mesh(
    new THREE.BoxGeometry(4.75, 0.08, 0.9),
    new THREE.MeshStandardMaterial({ color: '#3b4954', roughness: 0.75 })
  );
  hullFloor.position.set(-0.05, -0.50, 0.15);
  shipGroup.add(hullFloor);

  // INTERIOR HERO 1: Giant Coiled Subsea Cable Carousel Tank (rotating drum with glowing amber fiber coils!)
  const cableTankGroup = new THREE.Group();
  cableTankGroup.position.set(0.65, -0.08, 0.12);
  shipGroup.add(cableTankGroup);

  const tankDrumMat = new THREE.MeshStandardMaterial({ color: '#788692', roughness: 0.45, metalness: 0.55 });
  const tankCore = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.78, 16), tankDrumMat);
  cableTankGroup.add(tankCore);
  const tankFlangeTop = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.06, 24), tankDrumMat);
  tankFlangeTop.position.y = 0.36;
  const tankFlangeBot = tankFlangeTop.clone();
  tankFlangeBot.position.y = -0.36;
  cableTankGroup.add(tankFlangeTop, tankFlangeBot);

  // 7 stacked gleaming coiled amber subsea cable windings inside the carousel tank!
  for (let c = 0; c < 7; c++) {
    const coil = new THREE.Mesh(
      new THREE.TorusGeometry(0.64, 0.048, 8, 28),
      c % 2 === 0 ? matAmberGlow : new THREE.MeshStandardMaterial({ color: '#d89a38', emissive: '#b8761c', emissiveIntensity: 0.65 })
    );
    coil.rotation.x = Math.PI / 2;
    coil.position.y = -0.27 + c * 0.09;
    cableTankGroup.add(coil);
  }

  // INTERIOR HERO 2: Linear Cable Haul-Up Engine (3 brass traction wheels pulling fiber from bow!)
  const engineRollers = [];
  for (let r = 0; r < 3; r++) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.36, 16), matBrass);
    roller.rotation.x = Math.PI / 2;
    roller.position.set(-1.75 + r * 0.46, 0.06, 0.25);
    shipGroup.add(roller);
    engineRollers.push(roller);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.42, 10), matCharcoalPaper);
    axle.rotation.x = Math.PI / 2;
    axle.position.copy(roller.position);
    shipGroup.add(axle);
  }

  // Internal fiber cable segment threading from bow sheave through traction rollers into the Cable Tank!
  const internalCablePts = [
    new THREE.Vector3(-3.55, 0.72, 0.18),
    new THREE.Vector3(-2.5, 0.45, 0.25),
    new THREE.Vector3(-1.3, 0.22, 0.25),
    new THREE.Vector3(-0.3, 0.16, 0.18),
    new THREE.Vector3(0.65, 0.12, 0.12),
  ];
  const internalCable = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(internalCablePts), 32, 0.055, 8, false),
    matAmberGlow
  );
  shipGroup.add(internalCable);

  // Cream Main Deckhouse WITH CUTAWAY WARM-LIT OPTICAL SPLICING LAB!
  const deckBack = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.88, 0.72), matCreamPaper);
  deckBack.position.set(0.65, 1.05, -0.25);
  deckBack.castShadow = true;
  shipGroup.add(deckBack);

  // Glowing warm archival cleanroom Splicing Lab window on left side of deckhouse!
  const labFrame = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.62, 0.12), bayRimMat);
  labFrame.position.set(-0.08, 1.04, 0.38);
  shipGroup.add(labFrame);
  const labGlowMat = new THREE.MeshStandardMaterial({
    color: '#fff2d0',
    emissive: '#f4b84a',
    emissiveIntensity: 0.75,
    roughness: 0.5,
  });
  const labWindow = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.50), labGlowMat);
  labWindow.position.set(-0.08, 1.04, 0.45);
  shipGroup.add(labWindow);

  // Tiny fusion-splicer console silhouette inside the glowing lab window
  const splicerBench = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.08), matCharcoalPaper);
  splicerBench.position.set(-0.08, 0.90, 0.48);
  shipGroup.add(splicerBench);

  // Right-side cream superstructure wing
  const deckRight = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.88, 0.82), matCreamPaper);
  deckRight.position.set(1.38, 1.05, 0.08);
  deckRight.castShadow = true;
  shipGroup.add(deckRight);

  // Upper Navigation Bridge + Panoramic Windows
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.62, 1.08), matCreamPaper);
  bridge.position.set(0.45, 1.78, 0.0);
  bridge.castShadow = true;
  shipGroup.add(bridge);

  const bridgeWin = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.19, 1.12), matCharcoalPaper);
  bridgeWin.position.set(0.45, 1.86, 0.0);
  shipGroup.add(bridgeWin);

  // Funnel + Crimson Band + Radar Mast
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.95, 12), matCharcoalPaper);
  funnel.position.set(1.68, 1.76, 0.0);
  funnel.castShadow = true;
  shipGroup.add(funnel);
  const funnelBand = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.225, 0.22, 12), matCrimsonPaper);
  funnelBand.position.set(1.68, 1.92, 0.0);
  shipGroup.add(funnelBand);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.32, 8), matBrass);
  mast.position.set(0.35, 2.66, 0.0);
  shipGroup.add(mast);

  // Dual Brass Bow Cable Sheaves (Giant Pulley Wheels at front bow!)
  const bowSheave = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.085, 10, 24), matBrass);
  bowSheave.position.set(-3.55, 0.72, 0.15);
  bowSheave.castShadow = true;
  shipGroup.add(bowSheave);
  const bowAxle = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.72, 10), matCharcoalPaper);
  bowAxle.rotation.x = Math.PI / 2;
  bowAxle.position.set(-3.55, 0.72, 0.15);
  shipGroup.add(bowAxle);

  // Stern A-Frame Gantry Crane
  const craneL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.55, 0.12), matBrass);
  craneL.position.set(2.98, 1.28, 0.42);
  craneL.rotation.z = -0.2;
  const craneR = craneL.clone();
  craneR.position.z = -0.42;
  const craneTop = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 1.05), matBrass);
  craneTop.position.set(3.14, 2.02, 0.0);
  shipGroup.add(craneL, craneR, craneTop);

  // Dedicated warm interior light for the ship cutaway bay
  const shipBayLight = new THREE.PointLight('#ffdf9e', 8.5, 7.5, 1.5);
  shipBayLight.position.set(0.0, 0.25, 1.85);
  shipGroup.add(shipBayLight);

  // Grapnel Winch Line
  const grapnelLine = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, 1.0, 6),
    new THREE.MeshStandardMaterial({ color: '#e8dec9', roughness: 0.6 })
  );
  beat4Group.add(grapnelLine);

  // Glowing Optical Splice Halo Sprite on Bow Sheave / Lab
  const spliceHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: '#ffdf85',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  beat4Group.add(spliceHalo);

  // ==========================================================================
  // DOM & SVG ELEMENT REFERENCES
  // ==========================================================================
  const stageEl = document.getElementById('stage');
  const veilEl = document.getElementById('transition-veil');
  const plateLabelEl = document.getElementById('plate-label');
  const telemetryLabelEl = document.getElementById('telemetry-label');
  const bottomCoordEl = document.getElementById('bottom-coord');
  const bottomNoteEl = document.getElementById('bottom-note');

  const svgB1 = document.getElementById('svg-beat1');
  const svgB2 = document.getElementById('svg-beat2');
  const svgB3 = document.getElementById('svg-beat3');
  const svgB4 = document.getElementById('svg-beat4');

  const b1OrbitGuides = document.getElementById('b1-orbit-guides');
  const xStroke1 = document.getElementById('x-stroke-1');
  const xStroke2 = document.getElementById('x-stroke-2');
  const b1DepthRuler = document.getElementById('b1-depth-ruler');
  const b1DepthMarker = document.getElementById('b1-depth-marker');
  const capB1Myth = document.getElementById('cap-b1-myth');
  const capB1Hero = document.getElementById('cap-b1-hero');

  const capB2Card = document.getElementById('cap-b2-card');
  const b2CablesNum = document.getElementById('b2-cables-num');
  const b2KmNum = document.getElementById('b2-km-num');

  const capB3Title = document.getElementById('cap-b3-title');
  const b3CaliperG = document.getElementById('b3-caliper');
  const calStem = document.getElementById('caliper-stem');
  const calTop = document.getElementById('caliper-top');
  const calBot = document.getElementById('caliper-bot');
  const b3TagCaliper = document.getElementById('b3-tag-caliper');
  const b3TagSteel = document.getElementById('b3-tag-steel');
  const b3TagCopper = document.getElementById('b3-tag-copper');
  const b3TagGlass = document.getElementById('b3-tag-glass');

  const leaderSteelG = document.getElementById('leader-steel');
  const leaderSteelPath = document.getElementById('leader-steel-path');
  const leaderSteelDot = document.getElementById('leader-steel-dot');
  const leaderCopperG = document.getElementById('leader-copper');
  const leaderCopperPath = document.getElementById('leader-copper-path');
  const leaderCopperDot = document.getElementById('leader-copper-dot');
  const leaderGlassG = document.getElementById('leader-glass');
  const leaderGlassPath = document.getElementById('leader-glass-path');
  const leaderGlassDot = document.getElementById('leader-glass-dot');

  const capB4Danger = document.getElementById('cap-b4-danger');
  const capB4Repair = document.getElementById('cap-b4-repair');
  const capB4FaultTag = document.getElementById('cap-b4-fault-tag');
  const capB4SpliceTag = document.getElementById('cap-b4-splice-tag');
  const b4FaultRing = document.getElementById('b4-fault-ring');
  const b4SpliceRing = document.getElementById('b4-splice-ring');

  const capB5Takeaway = document.getElementById('cap-b5-takeaway');
  const b5Line1 = document.getElementById('b5-line1');
  const b5Line2 = document.getElementById('b5-line2');

  const _projV = new THREE.Vector3();
  function projectToScreen(worldVec) {
    _projV.copy(worldVec).project(camera);
    return {
      x: (_projV.x * 0.5 + 0.5) * 1920,
      y: (-_projV.y * 0.5 + 0.5) * 1080,
      z: _projV.z,
    };
  }

  function setElemReveal(el, op, dy = 0) {
    el.style.opacity = op.toFixed(4);
    el.style.transform = `translate3d(0, ${dy.toFixed(1)}px, 0)`;
  }

  // Beat boundaries synced to exact voiceover timing.json
  const T_B2 = 5.20;
  const T_B3 = 10.85;
  const T_B4 = 17.00;
  const T_B5 = 24.15;

  // Smooth tactile archival plate dissolve across beat seams (zero jarring hard cuts!)
  function updateTransitionVeil(t) {
    const seams = [
      { ts: T_B2, col: '#1c2f3b' }, // Ocean seabed -> ocean world map
      { ts: T_B3, col: '#efe6d6' }, // World map -> warm drafting paper
      { ts: T_B4, col: '#223643' }, // Drafting table -> ocean diorama
      { ts: T_B5, col: '#1a2d38' }, // Ocean diorama -> wide global pulse
    ];
    let maxOp = 0;
    let col = '#1c2f3b';
    const halfWin = 0.22;
    for (const s of seams) {
      const dist = Math.abs(t - s.ts);
      if (dist < halfWin) {
        const op = Math.pow(1 - dist / halfWin, 1.6) * 0.92;
        if (op > maxOp) {
          maxOp = op;
          col = s.col;
        }
      }
    }
    veilEl.style.background = col;
    veilEl.style.opacity = maxOp.toFixed(4);
  }

  function renderFrame(t) {
    stageEl.classList.remove('theme-dark', 'theme-split');
    scene.fog = null;
    beat1Group.visible = false;
    mapGroup.visible = false;
    beat3Group.visible = false;
    beat4Group.visible = false;

    svgB1.setAttribute('opacity', '0');
    svgB2.setAttribute('opacity', '0');
    svgB3.setAttribute('opacity', '0');
    svgB4.setAttribute('opacity', '0');

    setElemReveal(capB1Myth, 0);
    setElemReveal(capB1Hero, 0);
    setElemReveal(capB2Card, 0);
    setElemReveal(capB3Title, 0);
    setElemReveal(b3TagCaliper, 0);
    setElemReveal(b3TagSteel, 0);
    setElemReveal(b3TagCopper, 0);
    setElemReveal(b3TagGlass, 0);
    setElemReveal(capB4Danger, 0);
    setElemReveal(capB4Repair, 0);
    setElemReveal(capB4FaultTag, 0);
    setElemReveal(capB4SpliceTag, 0);
    capB5Takeaway.style.opacity = '0';

    updateTransitionVeil(t);

    // ------------------------------------------------------------------------
    // BEAT 1: SATELLITE MYTH -> OCEAN PLUNGE -> ABYSSAL SEABED + REPEATER
    // ------------------------------------------------------------------------
    if (t < T_B2) {
      beat1Group.visible = true;
      svgB1.setAttribute('opacity', '1');

      const plunge = easeInOutCubic(invLerp(1.40, 3.45, t));
      const bgCol = new THREE.Color('#f3ece0').lerp(new THREE.Color('#1a2d38'), smoothstep(0.25, 0.70, plunge));
      scene.background = bgCol;

      if (plunge > 0.45) {
        stageEl.classList.add('theme-dark');
      }

      const camX = Math.sin(t * 0.45) * 0.5 + lerp(0, 1.5, smoothstep(3.2, 5.2, t));
      const camY = lerp(7.2, -10.1, plunge);
      const camZ = lerp(11.6, 9.6, plunge) - Math.sin(plunge * Math.PI) * 1.1;
      camera.fov = 38;
      camera.updateProjectionMatrix();
      camera.position.set(camX, camY, camZ);
      camera.lookAt(camX * 0.4, camY - lerp(0.0, 0.72, plunge), 0.2);

      const crossKick = easeOutCubic(invLerp(0.65, 1.45, t));
      satGroup.rotation.y = 0.35 + t * 0.38;
      satGroup.rotation.z = -0.18 - crossKick * 0.14;
      satGroup.rotation.x = 0.22 + crossKick * 0.18;
      satGroup.position.y = 7.2 + Math.sin(t * 2.1) * 0.12;
      satGroup.scale.setScalar(lerp(1.0, 0.88, crossKick));
      satGroup.visible = plunge < 0.42;

      for (const w of b1Waves) {
        w.mesh.position.x = Math.sin(t * 1.1 + w.phase) * 0.45;
        w.mesh.position.y = w.baseY + Math.cos(t * 0.9 + w.phase) * 0.08;
      }

      const _tan = new THREE.Vector3();
      for (const p of b1Pulses) {
        const u = (p.offset + t * 0.28) % 1;
        b1CableCurve.getPointAt(u, p.group.position);
        b1CableCurve.getTangentAt(u, _tan);
        p.group.position.z += 0.12;
        p.group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), _tan);
      }

      for (const d of b1Dust) {
        d.mesh.position.x = d.bx + Math.sin(t * d.spd + d.ph) * 0.35;
        d.mesh.position.y = d.by + Math.cos(t * d.spd * 0.7 + d.ph) * 0.22;
      }

      const x1 = easeOutCubic(invLerp(0.50, 0.92, t));
      const x2 = easeOutCubic(invLerp(0.86, 1.24, t));
      xStroke1.setAttribute('stroke-dashoffset', (720 * (1 - x1)).toFixed(1));
      xStroke2.setAttribute('stroke-dashoffset', (720 * (1 - x2)).toFixed(1));

      const upperFade = 1 - smoothstep(1.42, 2.02, t);
      b1OrbitGuides.setAttribute('opacity', (0.18 * upperFade).toFixed(3));
      document.getElementById('b1-crossout').setAttribute('opacity', upperFade.toFixed(3));

      const mythOp = smoothstep(0.15, 0.45, t) * (1 - smoothstep(1.52, 1.95, t));
      setElemReveal(capB1Myth, mythOp, (1 - smoothstep(0.15, 0.55, t)) * 22);

      // Depth ruler & 99% Hero Stat appear cleanly AFTER descending into rich dark ocean slate!
      const rulerOp = smoothstep(2.25, 2.85, t) * (1 - smoothstep(4.85, 5.18, t));
      b1DepthRuler.setAttribute('opacity', rulerOp.toFixed(3));
      const depthM = Math.round(lerp(0, 3800, smoothstep(1.50, 3.55, t)));
      b1DepthMarker.setAttribute('cy', lerp(160, 910, depthM / 3800).toFixed(1));

      const heroIn = easeOutCubic(invLerp(2.55, 3.15, t));
      const heroOut = 1 - smoothstep(4.88, 5.18, t);
      setElemReveal(capB1Hero, heroIn * heroOut, (1 - heroIn) * 30);

      plateLabelEl.textContent = 'FIG. 01 — ORBIT VS. SEABED';
      telemetryLabelEl.textContent =
        plunge < 0.25 ? 'ORBIT · 35,786 KM' : `DEPTH · -${depthM.toLocaleString()} M`;
      bottomCoordEl.textContent = plunge < 0.35 ? 'GEOSTATIC BELT · 0.00°N' : 'ABYSSAL PLAIN · 38.90°N 28.60°W';
      bottomNoteEl.textContent = 'SUBSEA OPTICAL BACKBONE · INLINE REPEATER';
    }

    // ------------------------------------------------------------------------
    // BEAT 2: 3D EXTRUDED PAPER-CUT WORLD MAP + GLOWING SUBSEA ARTERIES
    // ------------------------------------------------------------------------
    else if (t < T_B3) {
      mapGroup.visible = true;
      svgB2.setAttribute('opacity', '1');
      stageEl.classList.add('theme-dark');
      scene.background = new THREE.Color('#1c303c');
      scene.fog = mapFog;

      const bt = invLerp(T_B2, T_B3, t);
      const camEase = easeInOutCubic(bt);

      const camX = lerp(-4.1, 1.6, camEase);
      const camY = lerp(9.0, 13.4, camEase);
      const camZ = lerp(9.6, 12.6, camEase);
      const lookX = lerp(-3.5, 0.9, camEase);
      const lookZ = lerp(-2.0, 0.3, camEase);

      camera.fov = 38;
      camera.updateProjectionMatrix();
      camera.position.set(camX, camY, camZ);
      camera.lookAt(lookX, 0.15, lookZ);

      mapCables.forEach((c) => {
        const localProg = easeOutCubic(invLerp(c.delay, c.delay + 0.36, bt));
        c.geo.setDrawRange(0, Math.floor(c.totalIndices * localProg));
        c.auraGeo.setDrawRange(0, Math.floor(c.auraIndices * localProg));
        c.shadowGeo.setDrawRange(0, Math.floor(c.shadowIndices * localProg));
      });

      mapPulses.forEach((p) => {
        const c = mapCables[p.cableIdx];
        const localProg = easeOutCubic(invLerp(c.delay, c.delay + 0.36, bt));
        const u = (p.offset + t * p.speed) % 1;
        if (localProg > 0.14 && u < localProg) {
          p.mesh.visible = true;
          p.curve.getPointAt(u, p.mesh.position);
          p.mesh.position.y += 0.06;
        } else {
          p.mesh.visible = false;
        }
      });

      camera.updateMatrixWorld();
      mapStations.forEach((st) => {
        const pop = easeOutBack(invLerp(st.delay, st.delay + 0.14, bt));
        st.group.scale.setScalar(Math.max(0.001, pop));
        const scr = projectToScreen(st.worldPos);
        const onScreen = scr.x > 120 && scr.x < 1760 && scr.y > 120 && scr.y < 930 && scr.z < 1;
        const inCardZone = scr.x < 700 && scr.y > 760;
        const labelOp = onScreen && !inCardZone ? clamp(pop, 0, 1) * (1 - smoothstep(10.50, 10.82, t)) : 0;
        st.svgGroup.setAttribute('opacity', labelOp.toFixed(3));
        if (labelOp > 0.01) {
          const w = st.name.length * 8.4 + 16;
          const yOff = st.name === 'BUDE, UK' ? -46 : st.name === 'MARSEILLE' ? 14 : -34;
          const xOff = st.name === 'MARSEILLE' ? 24 : 0;
          st.svgRect.setAttribute('x', (scr.x - w * 0.5 + xOff).toFixed(1));
          st.svgRect.setAttribute('y', (scr.y + yOff).toFixed(1));
          st.svgRect.setAttribute('width', w.toFixed(1));
          st.svgRect.setAttribute('height', '22');
          st.svgText.setAttribute('x', (scr.x - w * 0.5 + 8 + xOff).toFixed(1));
          st.svgText.setAttribute('y', (scr.y + yOff + 15).toFixed(1));
        }
      });

      const cardIn = easeOutCubic(invLerp(5.45, 5.95, t));
      const cardOut = 1 - smoothstep(10.50, 10.82, t);
      setElemReveal(capB2Card, cardIn * cardOut, (1 - cardIn) * 26);

      const cCount = Math.round(lerp(80, 500, easeOutCubic(invLerp(5.55, 7.15, t))));
      b2CablesNum.textContent = cCount >= 500 ? '500+' : `${cCount}`;

      const kmVal = lerp(0.1, 1.4, easeOutCubic(invLerp(7.45, 9.20, t)));
      b2KmNum.innerHTML = `${kmVal.toFixed(1)}M <span class="unit">km</span>`;

      plateLabelEl.textContent = 'FIG. 02 — GLOBAL SUBSEA NETWORK';
      telemetryLabelEl.textContent = `${Math.round(kmVal * 1000000).toLocaleString()} KM MAPPED`;
      bottomCoordEl.textContent = `${lerp(41.2, 18.4, camEase).toFixed(2)}°N · ${lerp(-42.5, 58.2, camEase).toFixed(2)}°E`;
      bottomNoteEl.textContent = 'NATURAL EARTH 110M · TELEGEOGRAPHY ROUTES';
    }

    // ------------------------------------------------------------------------
    // BEAT 3: 3D TELESCOPING CABLE CROSS-SECTION (CLEANLY CLOSED -> TELESCOPING!)
    // ------------------------------------------------------------------------
    else if (t < T_B4) {
      beat3Group.visible = true;
      svgB3.setAttribute('opacity', '1');
      scene.background = new THREE.Color('#f2eae0');

      const bt = invLerp(T_B3, T_B4, t);

      const camX = lerp(-0.95, 0.95, easeInOutCubic(bt));
      const camY = lerp(2.85, 1.85, easeInOutCubic(bt));
      const camZ = lerp(11.3, 10.1, easeInOutCubic(bt));
      camera.fov = 35;
      camera.updateProjectionMatrix();
      camera.position.set(camX, camY, camZ);
      camera.lookAt(lerp(-0.4, 0.45, easeInOutCubic(bt)), -0.05, 0);

      cableRig.rotation.y = lerp(-0.18, 0.14, easeInOutCubic(bt));
      cableRig.rotation.x = 0.12 + Math.sin(bt * Math.PI) * 0.07;
      cableRig.rotation.z = -0.04;

      // Telescopic cutaway reveal — starts cleanly TUCKED INSIDE the outer sheath before sliding open!
      const steelSlide = easeOutCubic(invLerp(12.25, 13.28, t));
      const copperSlide = easeOutCubic(invLerp(13.35, 14.22, t));
      const glassSlide = easeOutCubic(invLerp(14.30, 15.32, t));

      b3OuterSheath.position.x = lerp(-3.6, -5.8, steelSlide);
      b3Stripe.position.x = b3OuterSheath.position.x + 2.35;

      b3SteelGroup.visible = steelSlide > 0.02;
      b3SteelGroup.position.x = lerp(-2.6, 0.0, steelSlide);

      b3CopperGroup.visible = copperSlide > 0.02;
      b3CopperGroup.position.x = lerp(-3.0, 0.0, copperSlide);

      b3BufferGroup.visible = glassSlide > 0.02;
      b3BufferGroup.position.x = lerp(-3.2, 0.0, glassSlide);

      b3GlassGroup.visible = glassSlide > 0.04;
      b3GlassGroup.position.x = lerp(-3.4, 0.0, glassSlide);
      b3GlassGroup.scale.set(1, lerp(0.35, 1.0, glassSlide), lerp(0.35, 1.0, glassSlide));

      const pulseBoost = smoothstep(15.20, 15.95, t);
      b3FiberMat.emissiveIntensity = lerp(0.6, 2.0, pulseBoost);
      const _ftan = new THREE.Vector3();
      for (const lp of b3LaserPulses) {
        const u = (lp.offset + t * lp.speed) % 1;
        lp.curve.getPointAt(u, lp.group.position);
        lp.curve.getTangentAt(u, _ftan);
        lp.group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), _ftan);
        lp.group.visible = glassSlide > 0.35;
        const sc = lerp(0.75, 1.25, pulseBoost);
        lp.group.scale.setScalar(sc);
      }

      cableRig.updateMatrixWorld(true);
      camera.updateMatrixWorld();

      const worldPt = (localV, offsetX = 0) => {
        const v = localV.clone();
        v.x += offsetX;
        return v.applyMatrix4(cableRig.matrixWorld);
      };

      const pCalTop = projectToScreen(worldPt(b3Anchors.caliperTop, b3OuterSheath.position.x + 5.8));
      const pCalBot = projectToScreen(worldPt(b3Anchors.caliperBot, b3OuterSheath.position.x + 5.8));
      const pSteel = projectToScreen(worldPt(b3Anchors.steel, b3SteelGroup.position.x));
      const pCopper = projectToScreen(worldPt(b3Anchors.copper, b3CopperGroup.position.x));
      const pGlass = projectToScreen(worldPt(b3Anchors.glass, b3GlassGroup.position.x));

      const fadeOut3 = 1 - smoothstep(16.65, 16.96, t);

      const h3In = easeOutCubic(invLerp(11.00, 11.55, t));
      setElemReveal(capB3Title, h3In * fadeOut3, (1 - h3In) * 22);

      const calOp = easeOutCubic(invLerp(11.30, 11.88, t)) * fadeOut3;
      b3CaliperG.setAttribute('opacity', calOp.toFixed(3));
      const calX = Math.max(210, pCalTop.x - 56);
      calStem.setAttribute('x1', calX.toFixed(1));
      calStem.setAttribute('x2', calX.toFixed(1));
      calStem.setAttribute('y1', pCalTop.y.toFixed(1));
      calStem.setAttribute('y2', pCalBot.y.toFixed(1));
      calTop.setAttribute('x1', (calX - 16).toFixed(1));
      calTop.setAttribute('x2', (calX + 16).toFixed(1));
      calTop.setAttribute('y1', pCalTop.y.toFixed(1));
      calTop.setAttribute('y2', pCalTop.y.toFixed(1));
      calBot.setAttribute('x1', (calX - 16).toFixed(1));
      calBot.setAttribute('x2', (calX + 16).toFixed(1));
      calBot.setAttribute('y1', pCalBot.y.toFixed(1));
      calBot.setAttribute('y2', pCalBot.y.toFixed(1));
      b3TagCaliper.style.left = `${Math.max(84, calX - 140).toFixed(0)}px`;
      b3TagCaliper.style.top = `${(pCalBot.y + 28).toFixed(0)}px`;
      setElemReveal(b3TagCaliper, calOp, (1 - calOp) * 14);

      const stOp = easeOutCubic(invLerp(12.75, 13.25, t)) * fadeOut3;
      leaderSteelG.setAttribute('opacity', stOp.toFixed(3));
      const stTopY = 268;
      leaderSteelDot.setAttribute('cx', pSteel.x.toFixed(1));
      leaderSteelDot.setAttribute('cy', pSteel.y.toFixed(1));
      leaderSteelPath.setAttribute('points', `${pSteel.x.toFixed(1)},${pSteel.y.toFixed(1)} ${pSteel.x.toFixed(1)},${stTopY} ${(pSteel.x + 115).toFixed(1)},${stTopY}`);
      b3TagSteel.style.left = `${(pSteel.x + 122).toFixed(0)}px`;
      b3TagSteel.style.top = `${(stTopY - 38).toFixed(0)}px`;
      setElemReveal(b3TagSteel, stOp, (1 - stOp) * 12);

      const cuOp = easeOutCubic(invLerp(13.70, 14.20, t)) * fadeOut3;
      leaderCopperG.setAttribute('opacity', cuOp.toFixed(3));
      const cuBotY = 825;
      leaderCopperDot.setAttribute('cx', pCopper.x.toFixed(1));
      leaderCopperDot.setAttribute('cy', pCopper.y.toFixed(1));
      leaderCopperPath.setAttribute('points', `${pCopper.x.toFixed(1)},${pCopper.y.toFixed(1)} ${pCopper.x.toFixed(1)},${cuBotY} ${(pCopper.x - 105).toFixed(1)},${cuBotY}`);
      b3TagCopper.style.left = `${(pCopper.x - 418).toFixed(0)}px`;
      b3TagCopper.style.top = `${(cuBotY - 40).toFixed(0)}px`;
      setElemReveal(b3TagCopper, cuOp, (1 - cuOp) * 12);

      const glOp = easeOutCubic(invLerp(14.55, 15.10, t)) * fadeOut3;
      leaderGlassG.setAttribute('opacity', glOp.toFixed(3));
      const glTopY = 304;
      const glElbowX = Math.min(1445, pGlass.x + 28);
      leaderGlassDot.setAttribute('cx', pGlass.x.toFixed(1));
      leaderGlassDot.setAttribute('cy', pGlass.y.toFixed(1));
      leaderGlassPath.setAttribute('points', `${pGlass.x.toFixed(1)},${pGlass.y.toFixed(1)} ${pGlass.x.toFixed(1)},${glTopY} ${glElbowX.toFixed(1)},${glTopY}`);
      b3TagGlass.style.left = `${(glElbowX + 16).toFixed(0)}px`;
      b3TagGlass.style.top = `${(glTopY - 40).toFixed(0)}px`;
      setElemReveal(b3TagGlass, glOp, (1 - glOp) * 12);

      plateLabelEl.textContent = 'FIG. 03 — 21MM FIBER CROSS-SECTION';
      telemetryLabelEl.textContent = pulseBoost > 0.3 ? 'OPTICAL CAPACITY · 250+ TBPS' : 'OUTER DIAMETER · 21 MM';
      bottomCoordEl.textContent = 'DEEP-SEA LIGHTWEIGHT ARMORED CABLE';
      bottomNoteEl.textContent = '12 SINGLE-MODE GLASS FIBERS · 10KV DC COPPER CORE';
    }

    // ------------------------------------------------------------------------
    // BEAT 4: ANCHOR SNAG & TRUE CUTAWAY CABLE-LAYING REPAIR SHIP
    // ------------------------------------------------------------------------
    else if (t < T_B5) {
      beat4Group.visible = true;
      svgB4.setAttribute('opacity', '1');
      stageEl.classList.add('theme-dark');
      scene.background = new THREE.Color('#213847');

      const T_SNAP = 18.88;
      const T_SPLICE = 22.18;

      const panToShip = easeInOutCubic(invLerp(19.60, 21.45, t));
      if (panToShip > 0.35) {
        stageEl.classList.remove('theme-dark');
        stageEl.classList.add('theme-split');
      }

      const camX = lerp(-2.40, 2.05, panToShip);
      const camY = lerp(-1.12, 0.88, panToShip);
      const camZ = lerp(11.1, 15.2, panToShip);

      camera.fov = 38;
      camera.updateProjectionMatrix();
      camera.position.set(camX, camY, camZ);
      camera.lookAt(lerp(-2.25, 2.05, panToShip), lerp(-1.45, -0.02, panToShip), 0);

      // Repair Ship sails smoothly into frame from off-screen right ONLY after the snap!
      const shipArrive = easeOutCubic(invLerp(19.70, 21.35, t));
      shipGroup.position.x = lerp(13.5, 5.15, shipArrive);
      shipGroup.position.y = 1.78 + Math.sin(t * 2.1) * 0.09;
      shipGroup.rotation.z = Math.sin(t * 1.75) * 0.026;

      // Animate internal Cable Tank carousel rotation + linear haul-up traction rollers!
      cableTankGroup.rotation.y = t * 1.35;
      bowSheave.rotation.z = t * 2.1;
      for (const roller of engineRollers) {
        roller.rotation.y = -t * 3.0;
      }

      b4WaveBack.position.x = 2.5 + Math.sin(t * 1.4) * 0.4;
      b4WaveFront.position.x = 2.5 - Math.sin(t * 1.65) * 0.45;

      // Anchor dragging across left seabed, then cleanly exiting up-left after snap
      const dragP = invLerp(17.00, 18.88, t);
      const postSnapDrift = easeOutCubic(invLerp(18.88, 20.15, t));
      const anchorExit = easeInOutCubic(invLerp(19.95, 21.25, t));
      const anchorX = lerp(-6.1, -2.25, easeInOutCubic(dragP)) + postSnapDrift * 0.85 - anchorExit * 9.5;
      const anchorY = -2.85 + Math.sin(dragP * Math.PI) * 0.25 + (t >= T_SNAP ? postSnapDrift * 0.35 : 0) + anchorExit * 6.5;
      anchorGroup.position.set(anchorX, anchorY, 0.12);
      anchorGroup.rotation.z = lerp(-0.52, -0.22, dragP) - postSnapDrift * 0.25;
      anchorGroup.visible = anchorExit < 0.98;

      // Tightly interlocking forged chain oriented smoothly along its diagonal vector!
      const chainStart = new THREE.Vector3(anchorX - 0.32, anchorY + 0.96, 0.12);
      const chainEnd = new THREE.Vector3(anchorX - 6.2, 5.2 + anchorExit * 5.0, -0.35);
      const chainDir = chainEnd.clone().sub(chainStart).normalize();
      const chainAngleZ = Math.atan2(chainDir.y, chainDir.x) - Math.PI / 2;

      for (let i = 0; i < anchorChainLinks.length; i++) {
        const lm = anchorChainLinks[i];
        lm.visible = anchorExit < 0.98;
        const u = i / (anchorChainLinks.length - 1);
        const cx = lerp(chainStart.x, chainEnd.x, u);
        const cy = lerp(chainStart.y, chainEnd.y, u) - Math.sin(u * Math.PI) * 0.32;
        const cz = lerp(chainStart.z, chainEnd.z, u);
        lm.position.set(cx, cy, cz);
        lm.rotation.set(0, (i % 2) * (Math.PI / 2), chainAngleZ);
      }

      for (let i = 0; i < siltPuffs.length; i++) {
        const sf = siltPuffs[i];
        if (t < 19.75) {
          sf.mesh.visible = true;
          const phase = (t * 1.1 + i * 0.17) % 1;
          sf.mesh.position.set(anchorX - 0.6 - phase * 2.2, -3.35 + phase * 0.9, 0.35 + (i % 3) * 0.1);
          sf.mesh.scale.setScalar(0.5 + phase * 0.95);
        } else {
          sf.mesh.visible = false;
        }
      }

      const tension = smoothstep(18.15, T_SNAP, t) * (t < T_SNAP ? 1 : 0);
      const isSnapped = t >= T_SNAP;
      const haulP = easeInOutCubic(invLerp(20.65, 22.05, t));
      const isSpliced = t >= T_SPLICE;

      // Bow sheave world coordinates
      const bowWorldX = shipGroup.position.x - 3.55 * 0.92;
      const bowWorldY = shipGroup.position.y + 0.72 * 0.92;

      let leftPts, rightPts;
      let leftGlow = 1.0;
      let rightGlow = 1.0;

      if (!isSnapped) {
        const liftY = -3.32 + tension * 0.88;
        leftPts = [
          new THREE.Vector3(-12.0, -3.35, 0.25),
          new THREE.Vector3(-7.0, -3.30, 0.25),
          new THREE.Vector3(-3.8, lerp(-3.32, -2.95, tension), 0.25),
          new THREE.Vector3(-2.15, liftY, 0.25),
        ];
        rightPts = [
          new THREE.Vector3(-2.15, liftY, 0.25),
          new THREE.Vector3(0.5, lerp(-3.32, -3.02, tension), 0.25),
          new THREE.Vector3(5.0, -3.32, 0.25),
          new THREE.Vector3(12.5, -3.36, 0.25),
        ];
      } else {
        const recoil = easeOutCubic(invLerp(T_SNAP, T_SNAP + 0.55, t));
        leftPts = [
          new THREE.Vector3(-12.0, -3.35, 0.25),
          new THREE.Vector3(-7.4, -3.30, 0.25),
          new THREE.Vector3(-4.5, -3.28, 0.25),
          new THREE.Vector3(lerp(-2.2, -3.15, recoil), -3.38, 0.25),
        ];

        const tipX = lerp(lerp(-2.0, 0.4, recoil), bowWorldX, haulP);
        const tipY = lerp(-3.38, bowWorldY, haulP);
        const midX = lerp(2.2, bowWorldX + 1.35, haulP);
        const midY = lerp(-3.32, -1.25, haulP);

        rightPts = [
          new THREE.Vector3(tipX, tipY, 0.14),
          new THREE.Vector3(midX, midY, 0.18),
          new THREE.Vector3(lerp(5.2, 6.2, haulP), lerp(-3.32, -3.15, haulP), 0.22),
          new THREE.Vector3(12.5, -3.35, 0.25),
        ];

        if (haulP > 0.22) {
          const leftLift = smoothstep(0.22, 0.95, haulP);
          leftPts = [
            new THREE.Vector3(-12.0, -3.35, 0.25),
            new THREE.Vector3(-4.5, -3.32, 0.25),
            new THREE.Vector3(lerp(-2.5, bowWorldX - 2.0, leftLift), lerp(-3.32, -1.05, leftLift), 0.18),
            new THREE.Vector3(lerp(-3.15, bowWorldX, leftLift), lerp(-3.38, bowWorldY, leftLift), 0.14),
          ];
        }

        leftGlow = isSpliced ? 1.0 : 0.45;
        rightGlow = isSpliced ? 1.0 : 0.0;
      }

      rebuildBeat4Cables(leftPts, rightPts, leftGlow, rightGlow, tension);

      const _b4t = new THREE.Vector3();
      b4PulsesLeft.forEach((p) => {
        const u = (p.offset + t * 0.45) % 1;
        b4LeftCurve.getPointAt(u, p.group.position);
        b4LeftCurve.getTangentAt(u, _b4t);
        p.group.position.z += 0.1;
        p.group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), _b4t);
        p.group.visible = !isSnapped || isSpliced;
      });
      b4PulsesRight.forEach((p) => {
        const u = (p.offset + t * 0.45) % 1;
        b4RightCurve.getPointAt(u, p.group.position);
        b4RightCurve.getTangentAt(u, _b4t);
        p.group.position.z += 0.1;
        p.group.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), _b4t);
        p.group.visible = !isSnapped || isSpliced;
      });

      const winchVisible = t >= 20.5 && t < 23.6;
      grapnelLine.visible = winchVisible;
      if (winchVisible) {
        const dropP = easeOutCubic(invLerp(20.5, 20.95, t));
        const hookX = rightPts[0].x;
        const hookY = lerp(bowWorldY, rightPts[0].y, 1 - haulP * 0.96);
        const topP = new THREE.Vector3(bowWorldX, bowWorldY, 0.10);
        const botP = new THREE.Vector3(
          lerp(bowWorldX, hookX, dropP),
          lerp(bowWorldY - 0.2, Math.min(bowWorldY - 0.15, hookY), dropP),
          0.10
        );
        const diff = botP.clone().sub(topP);
        const len = Math.max(0.05, diff.length());
        grapnelLine.scale.set(1, len, 1);
        grapnelLine.position.copy(topP).addScaledVector(diff, 0.5);
        grapnelLine.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), diff.normalize());
      }

      const sparkAge = t - T_SNAP;
      for (const sp of snapSparks) {
        if (sparkAge >= 0 && sparkAge < 0.85) {
          sp.mesh.visible = true;
          sp.mesh.position.set(
            -2.15 + sp.vx * sparkAge,
            -2.55 + sp.vy * sparkAge - 1.8 * sparkAge * sparkAge,
            0.4
          );
          sp.mesh.material.opacity = 1 - sparkAge / 0.85;
          sp.mesh.scale.setScalar(1 - sparkAge * 0.7);
        } else {
          sp.mesh.visible = false;
        }
      }

      // Warm luminous Splice Halo at bow sheave + brighter Splicing Lab pulse right on "splice it"!
      const spliceAge = t - T_SPLICE;
      if (spliceAge >= 0 && spliceAge < 1.35) {
        const fl = Math.sin(clamp(spliceAge / 1.35) * Math.PI);
        spliceHalo.position.set(bowWorldX, bowWorldY, 0.4);
        spliceHalo.scale.setScalar(0.8 + fl * 1.9);
        spliceHalo.material.opacity = fl * 0.95;
        labGlowMat.emissiveIntensity = 0.75 + fl * 1.45;
      } else {
        spliceHalo.material.opacity = 0;
        labGlowMat.emissiveIntensity = 0.75;
      }

      camera.updateMatrixWorld();
      const faultScr = projectToScreen(new THREE.Vector3(-2.15, -2.9, 0.25));
      const faultOp = smoothstep(T_SNAP, T_SNAP + 0.18, t) * (1 - smoothstep(20.3, 20.8, t));
      b4FaultRing.setAttribute('opacity', faultOp.toFixed(3));
      b4FaultRing.setAttribute('transform', `translate(${faultScr.x.toFixed(1)}, ${faultScr.y.toFixed(1)})`);
      capB4FaultTag.style.left = `${(faultScr.x + 115).toFixed(0)}px`;
      capB4FaultTag.style.top = `${(faultScr.y - 134).toFixed(0)}px`;
      setElemReveal(capB4FaultTag, faultOp, 0);

      const spliceScr = projectToScreen(new THREE.Vector3(bowWorldX, bowWorldY, 0.2));
      const spliceOp = smoothstep(T_SPLICE, T_SPLICE + 0.25, t) * (1 - smoothstep(23.80, 24.12, t));
      b4SpliceRing.setAttribute('opacity', spliceOp.toFixed(3));
      b4SpliceRing.setAttribute('transform', `translate(${spliceScr.x.toFixed(1)}, ${spliceScr.y.toFixed(1)})`);
      capB4SpliceTag.style.left = `${Math.max(110, spliceScr.x - 190).toFixed(0)}px`;
      capB4SpliceTag.style.top = `${Math.max(210, spliceScr.y - 102).toFixed(0)}px`;
      setElemReveal(capB4SpliceTag, spliceOp, (1 - spliceOp) * 12);

      const dIn = easeOutCubic(invLerp(17.25, 17.85, t));
      const dOut = 1 - smoothstep(19.85, 20.35, t);
      setElemReveal(capB4Danger, dIn * dOut, (1 - dIn) * 22);

      const rIn = easeOutCubic(invLerp(20.55, 21.15, t));
      const rOut = 1 - smoothstep(23.80, 24.12, t);
      setElemReveal(capB4Repair, rIn * rOut, (1 - rIn) * 22);

      plateLabelEl.textContent = t < 20.4 ? 'FIG. 04 — BENTHIC ANCHOR HAZARD' : 'FIG. 04 — CABLE SHIP CROSS-SECTION';
      telemetryLabelEl.textContent = !isSnapped
        ? 'SHELF DEPTH · -140 M'
        : isSpliced
          ? 'SPLICE COMPLETE · SIGNAL RESTORED'
          : 'ALERT · OPTICAL CARRIER LOST';
      bottomCoordEl.textContent = t < 20.4 ? '50.82°N · 4.54°W · ENGLISH CHANNEL' : 'CUTAWAY: CABLE TANK · ENGINE · SPLICING LAB';
      bottomNoteEl.textContent = '70% OF SUBSEA BREAKS CAUSED BY ANCHORS & FISHING';
    }

    // ------------------------------------------------------------------------
    // BEAT 5: GRAND GLOBAL PULSE PULLBACK & LOWER-THIRD CLOSING PUNCH
    // ------------------------------------------------------------------------
    else {
      mapGroup.visible = true;
      stageEl.classList.add('theme-dark');
      scene.background = new THREE.Color('#1a2d38');
      scene.fog = mapFog;

      const bt = invLerp(T_B5, 30.0, t);
      const easePull = easeOutCubic(bt);

      // Frame the entire glowing 3D paper-cut Earth comfortably in the UPPER TWO-THIRDS
      // so the sleek lower-third closing card sits below the main oceans without blocking them!
      const camX = lerp(-0.6, 0.35, easePull);
      const camY = lerp(13.0, 15.8, easePull);
      const camZ = lerp(12.2, 14.5, easePull);
      camera.fov = 38;
      camera.updateProjectionMatrix();
      camera.position.set(camX, camY, camZ);
      camera.lookAt(0.0, 0.0, 1.85);

      const globalBreath = 1.35 + Math.sin(t * 2.4) * 0.35;
      mapCables.forEach((c) => {
        c.geo.setDrawRange(0, c.totalIndices);
        c.auraGeo.setDrawRange(0, c.auraIndices);
        c.shadowGeo.setDrawRange(0, c.shadowIndices);
        c.mesh.material.emissiveIntensity = c.major ? globalBreath * 1.25 : globalBreath * 0.9;
      });
      mapPulses.forEach((p) => {
        p.mesh.visible = true;
        const u = (p.offset + t * (p.speed * 1.15)) % 1;
        p.curve.getPointAt(u, p.mesh.position);
        p.mesh.position.y += 0.06;
      });
      mapStations.forEach((st) => {
        st.group.scale.setScalar(1);
        st.svgGroup.setAttribute('opacity', '0');
      });

      const cardIn = easeOutCubic(invLerp(24.35, 25.00, t));
      const l1In = easeOutCubic(invLerp(24.50, 25.08, t));
      const l2In = easeOutCubic(invLerp(26.10, 26.75, t));

      capB5Takeaway.style.opacity = cardIn.toFixed(4);
      capB5Takeaway.style.transform = `translate3d(0, ${((1 - cardIn) * 24).toFixed(1)}px, 0)`;
      setElemReveal(b5Line1, l1In, (1 - l1In) * 14);
      setElemReveal(b5Line2, l2In, (1 - l2In) * 16);

      plateLabelEl.textContent = 'FIG. 05 — THE PLANETARY BACKBONE';
      telemetryLabelEl.textContent = '99% GLOBAL SUBSEA TRAFFIC';
      bottomCoordEl.textContent = 'GLOBAL FIBER GRID · LIVE OPTICAL PULSE';
      bottomNoteEl.textContent = '500+ CABLES · 1.4 MILLION KM';
    }

    renderer.render(scene, camera);
  }

  window.renderFrame = renderFrame;
  window.__sceneReady = true;
  renderFrame(0);
}

init().catch((err) => {
  console.error('Scene init failed:', err);
  window.__sceneError = String(err);
});
