import * as THREE from 'three';
import { SVGLoader } from 'three/addons/SVGLoader.js';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/RoundedBoxGeometry.js';

// ============================================================================
// Math & Easing Helpers (Pure Deterministic Functions of Time t)
// ============================================================================
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const lerp = (a, b, t) => a + (b - a) * t;
const remap = (x, a, b) => clamp((x - a) / (b - a), 0, 1);
const smoothstep = (t) => {
  const c = clamp(t);
  return c * c * (3 - 2 * c);
};
const smootherstep = (t) => {
  const c = clamp(t);
  return c * c * c * (c * (c * 6 - 15) + 10);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeInOutCubic = (t) => {
  const c = clamp(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
const easeOutBack = (t) => {
  const c = clamp(t);
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};

// ============================================================================
// Scene & Renderer Setup (Warm Architectural Studio — Dieter Rams / Braun)
// ============================================================================
const WIDTH = 1920;
const HEIGHT = 1080;

const container = document.getElementById('canvas-wrap');
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
renderer.setSize(WIDTH, HEIGHT, false);
renderer.setPixelRatio(1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const BG_COLOR = new THREE.Color('#F3EFE6');
scene.background = BG_COLOR;
scene.fog = new THREE.Fog('#F3EFE6', 44, 96);

const camera = new THREE.PerspectiveCamera(36, WIDTH / HEIGHT, 0.1, 180);

// Subtle physical reflections via RoomEnvironment
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = envTex;
scene.environmentIntensity = 0.42;

// ============================================================================
// Studio Lighting Rig
// ============================================================================
const hemi = new THREE.HemisphereLight('#FFFDF8', '#D8CEBC', 0.85);
scene.add(hemi);

const keyLight = new THREE.DirectionalLight('#FFF6E8', 1.9);
keyLight.position.set(14, 28, 18);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(4096, 4096);
keyLight.shadow.camera.near = 4;
keyLight.shadow.camera.far = 75;
keyLight.shadow.camera.left = -28;
keyLight.shadow.camera.right = 28;
keyLight.shadow.camera.top = 20;
keyLight.shadow.camera.bottom = -20;
keyLight.shadow.bias = -0.00035;
keyLight.shadow.normalBias = 0.025;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight('#DCE8F7', 0.58);
fillLight.position.set(-22, 16, -12);
scene.add(fillLight);

const rimLight = new THREE.DirectionalLight('#FFE4C4', 0.48);
rimLight.position.set(2, 11, -24);
scene.add(rimLight);

// ============================================================================
// Shared Tactile Architectural Materials
// ============================================================================
const MAT = {
  plaster: new THREE.MeshStandardMaterial({
    color: '#FBF9F4',
    roughness: 0.66,
    metalness: 0.03,
  }),
  stoneLight: new THREE.MeshStandardMaterial({
    color: '#EAE3D6',
    roughness: 0.78,
    metalness: 0.02,
  }),
  slate: new THREE.MeshStandardMaterial({
    color: '#2B3038',
    roughness: 0.44,
    metalness: 0.16,
  }),
  slateMid: new THREE.MeshStandardMaterial({
    color: '#3F4652',
    roughness: 0.50,
    metalness: 0.14,
  }),
  aluminum: new THREE.MeshStandardMaterial({
    color: '#D8DCE2',
    roughness: 0.26,
    metalness: 0.76,
  }),
  brass: new THREE.MeshStandardMaterial({
    color: '#C79F5E',
    roughness: 0.28,
    metalness: 0.78,
  }),
  brassSoft: new THREE.MeshStandardMaterial({
    color: '#B59666',
    roughness: 0.36,
    metalness: 0.65,
  }),
  glassFrosted: new THREE.MeshPhysicalMaterial({
    color: '#FFFFFF',
    roughness: 0.16,
    metalness: 0.0,
    transmission: 0.68,
    thickness: 0.7,
    ior: 1.46,
    transparent: true,
    opacity: 0.92,
  }),
  conduitFloor: new THREE.MeshStandardMaterial({
    color: '#DDD5C7',
    roughness: 0.76,
    metalness: 0.06,
  }),
};

// ============================================================================
// Architectural Drafting Floor (Procedural Crisp Canvas Grid)
// ============================================================================
function createFloorTexture() {
  const size = 1024;
  const cvs = document.createElement('canvas');
  cvs.width = size;
  cvs.height = size;
  const ctx = cvs.getContext('2d');

  ctx.fillStyle = '#ECE6DA';
  ctx.fillRect(0, 0, size, size);

  // Fine architectural sub-grid
  ctx.strokeStyle = 'rgba(148, 137, 118, 0.14)';
  ctx.lineWidth = 1.5;
  const step = size / 8;
  for (let i = 0; i <= 8; i++) {
    const p = i * step;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // Major tile border
  ctx.strokeStyle = 'rgba(130, 118, 99, 0.24)';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(0, 0, size, size);

  // Registration crosshairs at corners
  ctx.strokeStyle = 'rgba(122, 110, 92, 0.42)';
  ctx.lineWidth = 2.5;
  const r = 14;
  for (const [cx, cy] of [[0, 0], [size, 0], [0, size], [size, size], [size / 2, size / 2]]) {
    ctx.beginPath();
    ctx.moveTo(cx - r, cy);
    ctx.lineTo(cx + r, cy);
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx, cy + r);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(cvs);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const floorMesh = new THREE.Mesh(
  new THREE.PlaneGeometry(180, 180),
  new THREE.MeshStandardMaterial({
    map: createFloorTexture(),
    roughness: 0.90,
    metalness: 0.02,
  })
);
floorMesh.rotation.x = -Math.PI / 2;
floorMesh.position.y = 0;
floorMesh.receiveShadow = true;
scene.add(floorMesh);

// Subtle architectural drafting table mat under the 7-layer topology
const boardBase = new THREE.Mesh(
  new RoundedBoxGeometry(40, 0.16, 17.5, 4, 0.06),
  new THREE.MeshStandardMaterial({
    color: '#E5DEC9',
    roughness: 0.85,
    metalness: 0.03,
  })
);
boardBase.position.set(-0.5, -0.04, 0.5);
boardBase.receiveShadow = true;
scene.add(boardBase);

// ============================================================================
// Helper: Flush Floor Architectural Nameplate Tile
// ============================================================================
function createFloorPlate(numText, labelText, width = 3.2, depth = 0.78) {
  const cvs = document.createElement('canvas');
  cvs.width = 768;
  cvs.height = 192;
  const ctx = cvs.getContext('2d');

  ctx.fillStyle = '#F7F3EA';
  ctx.fillRect(0, 0, 768, 192);

  // Hairline architectural border
  ctx.strokeStyle = 'rgba(43, 48, 56, 0.16)';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 752, 176);

  // Number tag on left
  ctx.fillStyle = '#D44B30';
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(numText, 38, 98);

  // Divider
  ctx.fillStyle = 'rgba(43, 48, 56, 0.18)';
  ctx.fillRect(122, 46, 4, 100);

  // Station name
  ctx.fillStyle = '#1B1E23';
  ctx.font = '800 48px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(labelText, 152, 98);

  const tex = new THREE.CanvasTexture(cvs);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;

  const mesh = new THREE.Mesh(
    new RoundedBoxGeometry(width, 0.07, depth, 2, 0.02),
    [
      MAT.stoneLight,
      MAT.stoneLight,
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.65, metalness: 0.02 }),
      MAT.stoneLight,
      MAT.stoneLight,
      MAT.stoneLight,
    ]
  );
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

// ============================================================================
// Helper: 3D-Extruded Official SVG Brand Emblem (Centered & Beveled)
// ============================================================================
const svgLoader = new SVGLoader();

async function createExtrudedLogo(svgPath, brandColor, targetSize = 1.25, extrudeDepth = 2.0) {
  const res = await fetch(svgPath);
  const svgText = await res.text();
  const data = svgLoader.parse(svgText);

  const mat = new THREE.MeshStandardMaterial({
    color: brandColor,
    roughness: 0.30,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });

  const rawGroup = new THREE.Group();
  for (const path of data.paths) {
    const shapes = SVGLoader.createShapes(path);
    for (const shape of shapes) {
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: extrudeDepth,
        bevelEnabled: true,
        bevelThickness: 0.28,
        bevelSize: 0.22,
        bevelSegments: 3,
        curveSegments: 16,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      rawGroup.add(mesh);
    }
  }

  // Compute bounding box in SVG space (24x24) and center + flip Y cleanly
  const box = new THREE.Box3().setFromObject(rawGroup);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, 1e-4);
  const s = targetSize / maxDim;

  rawGroup.position.set(-center.x, -center.y, -center.z);
  const pivot = new THREE.Group();
  pivot.add(rawGroup);
  // Flip Y so SVG top-down maps cleanly to Three.js Y-up
  pivot.scale.set(s, -s, s);

  const wrapper = new THREE.Group();
  wrapper.add(pivot);
  return wrapper;
}

// Architectural ceramic medallion plaque holding a 3D-extruded logo
function createLogoPlaque(logoMesh, width = 1.95, height = 1.95, depth = 0.20, darkBack = false) {
  const g = new THREE.Group();

  // Chamfered architectural slab
  const slab = new THREE.Mesh(
    new RoundedBoxGeometry(width, height, depth, 4, 0.07),
    darkBack ? MAT.slate : MAT.plaster
  );
  slab.castShadow = true;
  slab.receiveShadow = true;
  g.add(slab);

  // Satin brass perimeter bezel
  const trim = new THREE.Mesh(
    new RoundedBoxGeometry(width + 0.08, height + 0.08, depth * 0.55, 4, 0.05),
    MAT.brassSoft
  );
  trim.position.z = -depth * 0.16;
  trim.castShadow = true;
  g.add(trim);

  // Mount extruded 3D logo proudly on the front face
  logoMesh.position.z = depth * 0.5 + 0.04;
  g.add(logoMesh);
  return g;
}

// ============================================================================
// Station Coordinates (Flowing Architectural Topology)
// ============================================================================
const POS = {
  client: new THREE.Vector3(-15.5, 0, 4.8),
  cdn:    new THREE.Vector3(-8.8,  0, 1.5),
  lb:     new THREE.Vector3(-2.0,  0, -1.2),
  api:    new THREE.Vector3(5.0,   0, -1.2),
  redis:  new THREE.Vector3(7.9,   0, 5.0),
  pg:     new THREE.Vector3(13.8,  0, -4.4),
  queue:  new THREE.Vector3(14.3,  0, 3.6),
};

// ============================================================================
// Dynamic Browser Viewport Canvas (Transforms from CTA -> Loading -> 200 OK)
// ============================================================================
const browserCanvas = document.createElement('canvas');
browserCanvas.width = 1024;
browserCanvas.height = 640;
const browserCtx = browserCanvas.getContext('2d');
const browserTex = new THREE.CanvasTexture(browserCanvas);
browserTex.anisotropy = 8;
browserTex.colorSpace = THREE.SRGBColorSpace;

function drawBrowserUI(mode, clickPress, progress) {
  const ctx = browserCtx;
  const W = 1024, H = 640;

  // Clean warm editorial web app backdrop
  ctx.fillStyle = '#FAF8F3';
  ctx.fillRect(0, 0, W, H);

  // Browser chrome top bar
  ctx.fillStyle = '#EFECE4';
  ctx.fillRect(0, 0, W, 68);
  ctx.fillStyle = 'rgba(27, 30, 35, 0.08)';
  ctx.fillRect(0, 67, W, 2);

  // Traffic dots
  for (const [i, col] of ['#E85D3F', '#E4A842', '#3FA66C'].entries()) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(36 + i * 24, 34, 7.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // URL Pill
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(140, 15, 744, 38, 19);
  ctx.fill();
  ctx.fillStyle = '#6E685E';
  ctx.font = '600 20px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText('https://api.studio.app/checkout', 176, 35);

  if (mode === 'done') {
    // Crisp Emerald 200 OK Response Dashboard
    ctx.fillStyle = 'rgba(26, 147, 111, 0.11)';
    ctx.beginPath();
    ctx.roundRect(64, 110, 896, 130, 22);
    ctx.fill();
    ctx.strokeStyle = '#1A936F';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Check circle
    ctx.fillStyle = '#1A936F';
    ctx.beginPath();
    ctx.arc(136, 175, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(121, 176);
    ctx.lineTo(132, 187);
    ctx.lineTo(152, 163);
    ctx.stroke();

    ctx.fillStyle = '#15241E';
    ctx.font = '800 38px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Order Confirmed', 194, 158);
    ctx.fillStyle = '#157A5B';
    ctx.font = '700 22px "JetBrains Mono", monospace';
    ctx.fillText('HTTP 200 OK  ·  TOTAL LATENCY 48 ms', 194, 200);

    // Three clean rendered data cards
    const cards = [
      ['ITEM', 'Studio Monitor', '#1B1E23'],
      ['CACHE', 'Redis Warmed', '#D44B30'],
      ['RECEIPT', 'Queued Async', '#C96A16'],
    ];
    cards.forEach(([k, v, col], idx) => {
      const cx = 64 + idx * 308;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(cx, 274, 280, 176, 20);
      ctx.fill();
      ctx.strokeStyle = 'rgba(27,30,35,0.08)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#857E72';
      ctx.font = '700 18px "JetBrains Mono", monospace';
      ctx.fillText(k, cx + 26, 322);

      ctx.fillStyle = col;
      ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(v, cx + 26, 376);

      ctx.fillStyle = 'rgba(26, 147, 111, 0.14)';
      ctx.beginPath();
      ctx.roundRect(cx + 26, 408, 120, 12, 6);
      ctx.fill();
    });

    // Bottom live sparkline bar
    ctx.fillStyle = '#EFECE4';
    ctx.beginPath();
    ctx.roundRect(64, 488, 896, 86, 18);
    ctx.fill();
    ctx.fillStyle = '#1A936F';
    ctx.beginPath();
    ctx.roundRect(86, 522, 852, 18, 9);
    ctx.fill();
  } else {
    // Clean Product / Action Card awaiting user click
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(72, 112, 880, 464, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(27,30,35,0.08)';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Subtle UI skeleton header
    ctx.fillStyle = '#D64F34';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText('CHECKOUT  ·  LIVE REQUEST', 132, 174);

    ctx.fillStyle = '#1B1E23';
    ctx.font = '800 54px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Confirm Your Order', 132, 240);

    ctx.fillStyle = '#6D675D';
    ctx.font = '500 26px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('Single click triggers 7 backend layers', 132, 298);

    // Subtle divider lines
    ctx.fillStyle = '#EDE8DE';
    ctx.beginPath();
    ctx.roundRect(132, 344, 520, 14, 7);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(132, 374, 380, 14, 7);
    ctx.fill();

    // Primary Interactive CTA Button
    const pressScale = 1 - 0.04 * clickPress;
    const bw = 380 * pressScale;
    const bh = 96 * pressScale;
    const bx = 132 + (380 - bw) / 2;
    const by = 434 + (96 - bh) / 2;

    ctx.fillStyle = clickPress > 0.2 ? '#C43E25' : '#E85D3F';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 20);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 32px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mode === 'loading' ? 'Sending Request…' : 'Place Order  →', bx + bw / 2, by + bh / 2 + 2);
    ctx.textAlign = 'left';

    // If waiting for response, draw sleek loading bar at top of card
    if (mode === 'loading') {
      ctx.fillStyle = 'rgba(232, 93, 63, 0.16)';
      ctx.fillRect(72, 112, 880, 10);
      ctx.fillStyle = '#E85D3F';
      ctx.fillRect(72, 112, 880 * clamp(progress), 10);
    }
  }

  browserTex.needsUpdate = true;
}

// ============================================================================
// Build All 7 Architectural 3D Stations
// ============================================================================
const refs = {
  cursor3D: null,
  clickRipple: null,
  cdnRings: [],
  lbBars: [],
  apiBlades: [],
  redisWafers: [],
  redisFlashRing: null,
  pgRings: [],
  pgGlowRings: [],
  queueCubes: [],
  workerGear: null,
  stationAnchors: {},
};

function addPlinth(parent, w, h, d, colorMat = MAT.plaster) {
  const base = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, 0.09), colorMat);
  base.position.y = h / 2;
  base.castShadow = true;
  base.receiveShadow = true;
  parent.add(base);

  const trim = new THREE.Mesh(
    new RoundedBoxGeometry(w + 0.18, 0.10, d + 0.18, 3, 0.04),
    MAT.stoneLight
  );
  trim.position.y = 0.05;
  trim.receiveShadow = true;
  parent.add(trim);
  return base;
}

// 1. CLIENT / BROWSER STATION
function buildClientStation() {
  const g = new THREE.Group();
  g.position.copy(POS.client);
  g.rotation.y = 0.42;

  addPlinth(g, 4.4, 0.42, 3.3);

  // Anodized aluminum stand foot & neck
  const foot = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.10, 1.25, 3, 0.04), MAT.aluminum);
  foot.position.set(0, 0.47, 0.1);
  foot.castShadow = true;
  g.add(foot);

  const neck = new THREE.Mesh(new RoundedBoxGeometry(0.42, 1.25, 0.18, 3, 0.04), MAT.aluminum);
  neck.position.set(0, 1.05, -0.25);
  neck.rotation.x = -0.14;
  neck.castShadow = true;
  g.add(neck);

  // Studio Display Chassis
  const monitor = new THREE.Group();
  monitor.position.set(0, 2.35, 0.02);
  monitor.rotation.x = -0.06;

  const bezel = new THREE.Mesh(new RoundedBoxGeometry(3.85, 2.52, 0.18, 4, 0.08), MAT.slate);
  bezel.castShadow = true;
  bezel.receiveShadow = true;
  monitor.add(bezel);

  const backAlum = new THREE.Mesh(new RoundedBoxGeometry(3.78, 2.46, 0.10, 4, 0.07), MAT.aluminum);
  backAlum.position.z = -0.07;
  backAlum.castShadow = true;
  monitor.add(backAlum);

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(3.54, 2.22),
    new THREE.MeshBasicMaterial({ map: browserTex })
  );
  screenMesh.position.z = 0.095;
  monitor.add(screenMesh);

  // Tactile 3D extruded mouse cursor hovering in front of the screen CTA
  const cursorShape = new THREE.Shape();
  cursorShape.moveTo(0, 0);
  cursorShape.lineTo(0, -0.44);
  cursorShape.lineTo(0.11, -0.33);
  cursorShape.lineTo(0.19, -0.48);
  cursorShape.lineTo(0.26, -0.44);
  cursorShape.lineTo(0.18, -0.29);
  cursorShape.lineTo(0.32, -0.29);
  cursorShape.closePath();

  const cursorGeo = new THREE.ExtrudeGeometry(cursorShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.015,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  const cursorMesh = new THREE.Mesh(
    cursorGeo,
    new THREE.MeshStandardMaterial({ color: '#1B1E23', roughness: 0.25, metalness: 0.15 })
  );
  cursorMesh.castShadow = true;
  // White collar highlight on cursor
  const cursorRim = new THREE.Mesh(
    cursorGeo,
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.35 })
  );
  cursorRim.scale.set(1.08, 1.08, 0.5);
  cursorRim.position.set(-0.012, 0.012, -0.015);
  const cursorGroup = new THREE.Group();
  cursorGroup.add(cursorMesh, cursorRim);
  cursorGroup.position.set(-0.62, -0.45, 0.28);
  monitor.add(cursorGroup);
  refs.cursor3D = cursorGroup;

  // Expanding coral ripple ring right on CTA button surface
  const rippleGeo = new THREE.RingGeometry(0.16, 0.23, 40);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: '#E85D3F',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  });
  const ripple = new THREE.Mesh(rippleGeo, rippleMat);
  ripple.position.set(-0.62, -0.52, 0.12);
  monitor.add(ripple);
  refs.clickRipple = ripple;

  g.add(monitor);

  // Architectural floor plate
  const plate = createFloorPlate('00', 'CLIENT BROWSER', 3.4, 0.72);
  plate.position.set(0, 0.04, 2.22);
  g.add(plate);

  scene.add(g);
  refs.stationAnchors.client = new THREE.Vector3(POS.client.x, 4.1, POS.client.z);
}

// 2. DNS / CDN EDGE NODE (Cloudflare)
async function buildCdnStation() {
  const g = new THREE.Group();
  g.position.copy(POS.cdn);

  addPlinth(g, 3.6, 0.42, 3.6);

  // Faceted octagonal ceramic edge pavilion + aluminum louvers
  for (let i = 0; i < 4; i++) {
    const rad = 1.18 - i * 0.10;
    const tier = new THREE.Mesh(
      new THREE.CylinderGeometry(rad, rad + 0.05, 0.34, 8),
      i % 2 === 0 ? MAT.plaster : MAT.aluminum
    );
    tier.position.y = 0.62 + i * 0.42;
    tier.castShadow = true;
    tier.receiveShadow = true;
    g.add(tier);
  }

  // Frosted dome crown
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.76, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
    MAT.glassFrosted
  );
  dome.position.y = 2.04;
  g.add(dome);

  // 3D-Extruded Cloudflare Logo on angled architectural medallion
  const cfLogo = await createExtrudedLogo('../assets/icons/cloudflare.svg', '#F38020', 1.38, 2.2);
  const plaque = createLogoPlaque(cfLogo, 2.15, 1.55, 0.20, false);
  plaque.position.set(0, 3.35, 0);
  plaque.rotation.y = 0.25;
  g.add(plaque);

  // Support brass rod from dome to plaque
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 16), MAT.brass);
  rod.position.y = 2.45;
  g.add(rod);

  // 3 Expanding concentric radar rings (animated on cdn_hit)
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.035, 12, 64),
      new THREE.MeshBasicMaterial({
        color: '#F38020',
        transparent: true,
        opacity: 0,
      })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.45;
    g.add(ring);
    refs.cdnRings.push(ring);
  }

  const plate = createFloorPlate('01', 'DNS & CDN EDGE', 3.4, 0.72);
  plate.position.set(0, 0.04, 2.38);
  g.add(plate);

  scene.add(g);
  refs.stationAnchors.cdn = new THREE.Vector3(POS.cdn.x, 4.5, POS.cdn.z);
}

// 3. LOAD BALANCER (NGINX)
async function buildLoadBalancerStation() {
  const g = new THREE.Group();
  g.position.copy(POS.lb);

  addPlinth(g, 3.6, 0.42, 3.9);

  // Precision matte-slate manifold prism
  const core = new THREE.Mesh(new RoundedBoxGeometry(2.1, 1.85, 2.55, 4, 0.12), MAT.slate);
  core.position.y = 1.36;
  core.castShadow = true;
  core.receiveShadow = true;
  g.add(core);

  // Brushed aluminum horizontal bands
  for (const y of [0.85, 1.88]) {
    const band = new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.12, 2.64, 3, 0.03), MAT.aluminum);
    band.position.y = y;
    band.castShadow = true;
    g.add(band);
  }

  // Brass intake collar (west) & 3 brass output ports (east)
  const inCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.32, 24), MAT.brass);
  inCollar.rotation.z = Math.PI / 2;
  inCollar.position.set(-1.12, 1.05, 0);
  g.add(inCollar);

  for (const dz of [-0.82, 0, 0.82]) {
    const outCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.30, 20), MAT.brass);
    outCollar.rotation.z = Math.PI / 2;
    outCollar.position.set(1.12, 1.05, dz);
    g.add(outCollar);

    // Traffic routing LED bar on front face (south)
    const barMat = new THREE.MeshStandardMaterial({
      color: '#009639',
      emissive: '#009639',
      emissiveIntensity: 0.25,
      roughness: 0.25,
    });
    const bar = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.12, 0.08, 2, 0.02), barMat);
    bar.position.set(dz * 0.72, 1.38, 1.30);
    g.add(bar);
    refs.lbBars.push(bar);
  }

  // 3D-Extruded NGINX Logo mounted on architectural crown plaque
  const nginxLogo = await createExtrudedLogo('../assets/icons/nginx.svg', '#009639', 1.32, 2.3);
  const plaque = createLogoPlaque(nginxLogo, 1.92, 1.92, 0.20, false);
  plaque.position.set(0, 3.42, 0);
  plaque.rotation.y = 0.14;
  g.add(plaque);

  const stem = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.42, 0.26, 2, 0.04), MAT.brass);
  stem.position.y = 2.38;
  g.add(stem);

  const plate = createFloorPlate('02', 'LOAD BALANCER', 3.4, 0.72);
  plate.position.set(0, 0.04, 2.52);
  g.add(plate);

  scene.add(g);
  refs.stationAnchors.lb = new THREE.Vector3(POS.lb.x, 4.7, POS.lb.z);
}

// 4. API SERVER CLUSTER (Node.js + Docker)
async function buildApiStation() {
  const g = new THREE.Group();
  g.position.copy(POS.api);

  addPlinth(g, 4.3, 0.42, 4.7);

  // 3 Distinct vertical matte-slate server blades with subtle louvers & LEDs
  const bladeZs = [-1.25, 0, 1.25];
  bladeZs.forEach((bz, idx) => {
    const bladeGroup = new THREE.Group();
    bladeGroup.position.set(0, 0.42, bz);

    const chassis = new THREE.Mesh(new RoundedBoxGeometry(2.65, 2.45, 0.78, 4, 0.08), MAT.slate);
    chassis.position.y = 1.24;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    bladeGroup.add(chassis);

    // Top anodized aluminum cap
    const cap = new THREE.Mesh(new RoundedBoxGeometry(2.55, 0.10, 0.72, 3, 0.03), MAT.aluminum);
    cap.position.y = 2.49;
    bladeGroup.add(cap);

    // Brushed aluminum horizontal louver slots on front face
    for (let j = 0; j < 4; j++) {
      const vent = new THREE.Mesh(new RoundedBoxGeometry(1.75, 0.07, 0.06, 2, 0.015), MAT.slateMid);
      vent.position.set(-0.18, 0.72 + j * 0.34, 0.39);
      bladeGroup.add(vent);
    }

    // Vertical status LED strip
    const ledMat = new THREE.MeshStandardMaterial({
      color: '#5FA04E',
      emissive: '#5FA04E',
      emissiveIntensity: idx === 1 ? 0.9 : 0.35,
      roughness: 0.2,
    });
    const led = new THREE.Mesh(new RoundedBoxGeometry(0.10, 1.65, 0.08, 2, 0.02), ledMat);
    led.position.set(1.02, 1.32, 0.39);
    bladeGroup.add(led);

    g.add(bladeGroup);
    refs.apiBlades.push({ group: bladeGroup, ledMat });
  });

  // Elevated Node.js 3D-extruded logo crest
  const nodeLogo = await createExtrudedLogo('../assets/icons/nodedotjs.svg', '#5FA04E', 1.28, 2.2);
  const nodePlaque = createLogoPlaque(nodeLogo, 1.88, 1.88, 0.19, false);
  nodePlaque.position.set(-0.62, 4.02, 0);
  nodePlaque.rotation.y = 0.08;
  g.add(nodePlaque);

  // Side-by-side Docker 3D-extruded container badge
  const dockerLogo = await createExtrudedLogo('../assets/icons/docker.svg', '#2496ED', 1.18, 2.2);
  const dockerPlaque = createLogoPlaque(dockerLogo, 1.68, 1.52, 0.18, false);
  dockerPlaque.position.set(1.22, 3.85, 0.25);
  dockerPlaque.rotation.y = -0.18;
  g.add(dockerPlaque);

  // Brass mounting rods
  for (const [rx, ry, rz] of [[-0.62, 3.02, 0], [1.22, 2.98, 0.25]]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.65, 14), MAT.brass);
    r.position.set(rx, ry, rz);
    g.add(r);
  }

  const plate = createFloorPlate('03', 'API SERVERS', 3.4, 0.72);
  plate.position.set(0, 0.04, 2.92);
  g.add(plate);

  scene.add(g);
  refs.stationAnchors.api = new THREE.Vector3(POS.api.x, 5.2, POS.api.z);
}

// 5. IN-MEMORY CACHE VAULT (Redis)
async function buildRedisStation() {
  const g = new THREE.Group();
  g.position.copy(POS.redis);

  addPlinth(g, 3.5, 0.42, 3.5);

  // 4 Slim brass elevation pillars
  for (const [px, pz] of [[-0.95, -0.95], [0.95, -0.95], [-0.95, 0.95], [0.95, 0.95]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 2.05, 16), MAT.brass);
    p.position.set(px, 1.44, pz);
    p.castShadow = true;
    g.add(p);
  }

  // Frosted translucent glass memory cube housing
  const vault = new THREE.Mesh(new RoundedBoxGeometry(2.15, 1.85, 2.15, 4, 0.14), MAT.glassFrosted);
  vault.position.y = 1.52;
  vault.castShadow = true;
  g.add(vault);

  // 4 Suspended glowing ruby-coral memory wafers inside the glass vault
  for (let i = 0; i < 4; i++) {
    const wMat = new THREE.MeshStandardMaterial({
      color: '#FF4438',
      emissive: '#FF4438',
      emissiveIntensity: 0.30,
      roughness: 0.25,
      metalness: 0.2,
    });
    const wafer = new THREE.Mesh(new RoundedBoxGeometry(1.52, 0.13, 1.52, 3, 0.04), wMat);
    wafer.position.y = 0.92 + i * 0.39;
    g.add(wafer);
    refs.redisWafers.push({ mesh: wafer, mat: wMat });
  }

  // Top aluminum cap
  const topCap = new THREE.Mesh(new RoundedBoxGeometry(2.26, 0.14, 2.26, 3, 0.05), MAT.aluminum);
  topCap.position.y = 2.50;
  topCap.castShadow = true;
  g.add(topCap);

  // 3D-Extruded Redis Logo medallion
  const redisLogo = await createExtrudedLogo('../assets/icons/redis.svg', '#E03C31', 1.32, 2.2);
  const plaque = createLogoPlaque(redisLogo, 1.92, 1.72, 0.19, false);
  plaque.position.set(0, 3.68, 0);
  plaque.rotation.y = -0.18;
  g.add(plaque);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.48, 16), MAT.brass);
  stem.position.y = 2.75;
  g.add(stem);

  // Flash ring on cache hit
  const flashRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.32, 0.045, 14, 64),
    new THREE.MeshBasicMaterial({ color: '#FF4438', transparent: true, opacity: 0 })
  );
  flashRing.rotation.x = Math.PI / 2;
  flashRing.position.y = 1.52;
  g.add(flashRing);
  refs.redisFlashRing = flashRing;

  const plate = createFloorPlate('04', 'REDIS CACHE', 3.4, 0.72);
  plate.position.set(0, 0.04, 2.34);
  g.add(plate);

  scene.add(g);
  refs.stationAnchors.redis = new THREE.Vector3(POS.redis.x, 4.9, POS.redis.z);
}

// 6. RELATIONAL DATABASE (PostgreSQL)
async function buildPostgresStation() {
  const g = new THREE.Group();
  g.position.copy(POS.pg);

  addPlinth(g, 3.9, 0.42, 3.9);

  // Classic 3-tier stacked database cylinder vault (ceramic + brushed aluminum + rotating sapphire data platters)
  for (let i = 0; i < 3; i++) {
    const baseY = 0.85 + i * 0.84;

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 0.56, 48), MAT.plaster);
    cyl.position.y = baseY;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    g.add(cyl);

    // Machined aluminum trim collars
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.37, 1.37, 0.09, 48), MAT.aluminum);
    collar.position.y = baseY + 0.28;
    g.add(collar);

    // Glowing royal-blue data platter ring between tiers
    const platterMat = new THREE.MeshStandardMaterial({
      color: '#4169E1',
      emissive: '#4169E1',
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.25,
    });
    const platter = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.18, 40), platterMat);
    platter.position.y = baseY - 0.37;
    g.add(platter);
    refs.pgGlowRings.push(platterMat);

    // Rotating segmented brass read-head arc around each platter
    const headGroup = new THREE.Group();
    headGroup.position.y = baseY - 0.37;
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI * 2) / 3;
      const lug = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.12, 0.14, 2, 0.03), MAT.brass);
      lug.position.set(Math.cos(a) * 1.28, 0, Math.sin(a) * 1.28);
      lug.rotation.y = -a;
      headGroup.add(lug);
    }
    g.add(headGroup);
    refs.pgRings.push(headGroup);
  }

  // 3D-Extruded PostgreSQL Elephant Logo mounted on architectural crown
  const pgLogo = await createExtrudedLogo('../assets/icons/postgresql.svg', '#336791', 1.38, 2.2);
  const plaque = createLogoPlaque(pgLogo, 2.02, 2.02, 0.20, false);
  plaque.position.set(0, 4.18, 0);
  plaque.rotation.y = -0.26;
  g.add(plaque);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.50, 16), MAT.brass);
  stem.position.y = 3.12;
  g.add(stem);

  const plate = createFloorPlate('05', 'POSTGRESQL DB', 3.5, 0.72);
  plate.position.set(0, 0.04, 2.52);
  g.add(plate);

  scene.add(g);
  refs.stationAnchors.pg = new THREE.Vector3(POS.pg.x, 5.4, POS.pg.z);
}

// 7. ASYNC MESSAGE QUEUE & BACKGROUND WORKER (RabbitMQ)
async function buildQueueStation() {
  const g = new THREE.Group();
  g.position.copy(POS.queue);

  addPlinth(g, 5.1, 0.42, 3.4);

  // Slotted brushed-aluminum conveyor trough (left to right)
  const troughBed = new THREE.Mesh(new RoundedBoxGeometry(3.2, 0.22, 1.15, 3, 0.05), MAT.slateMid);
  troughBed.position.set(-0.65, 0.65, 0);
  troughBed.castShadow = true;
  troughBed.receiveShadow = true;
  g.add(troughBed);

  for (const rz of [-0.54, 0.54]) {
    const rail = new THREE.Mesh(new RoundedBoxGeometry(3.25, 0.34, 0.12, 3, 0.03), MAT.aluminum);
    rail.position.set(-0.65, 0.84, rz);
    rail.castShadow = true;
    g.add(rail);
  }

  // Queue intake archway on the west end
  const archLeft = new THREE.Mesh(new RoundedBoxGeometry(0.24, 1.35, 0.18, 2, 0.04), MAT.plaster);
  archLeft.position.set(-2.15, 1.18, -0.58);
  const archRight = archLeft.clone();
  archRight.position.z = 0.58;
  const archTop = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.22, 1.36, 2, 0.04), MAT.brass);
  archTop.position.set(-2.15, 1.88, 0);
  g.add(archLeft, archRight, archTop);

  // Detached matte-slate Background Worker monolith on the east end
  const worker = new THREE.Mesh(new RoundedBoxGeometry(1.48, 1.85, 1.85, 4, 0.10), MAT.slate);
  worker.position.set(1.52, 1.36, 0);
  worker.castShadow = true;
  worker.receiveShadow = true;
  g.add(worker);

  // Spinning satin-brass mechanical gear/rotor atop the Background Worker
  const gearGroup = new THREE.Group();
  gearGroup.position.set(1.52, 2.46, 0);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.18, 24), MAT.brass);
  gearGroup.add(hub);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI * 2) / 8;
    const tooth = new THREE.Mesh(new RoundedBoxGeometry(0.18, 0.18, 0.22, 2, 0.03), MAT.brass);
    tooth.position.set(Math.cos(a) * 0.54, 0, Math.sin(a) * 0.54);
    tooth.rotation.y = -a;
    gearGroup.add(tooth);
  }
  const innerPin = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 20), MAT.slate);
  gearGroup.add(innerPin);
  g.add(gearGroup);
  refs.workerGear = gearGroup;

  // 4 Warm Amber chamfered job cubes moving smoothly along the queue trough
  for (let i = 0; i < 4; i++) {
    const cubeMat = new THREE.MeshStandardMaterial({
      color: '#F08C2E',
      emissive: '#E07216',
      emissiveIntensity: 0.28,
      roughness: 0.30,
      metalness: 0.12,
    });
    const cube = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.54, 0.54, 3, 0.07), cubeMat);
    cube.castShadow = true;
    cube.position.set(-1.8 + i * 0.86, 1.05, 0);
    g.add(cube);
    refs.queueCubes.push({ mesh: cube, mat: cubeMat, slot: i });
  }

  // 3D-Extruded RabbitMQ Logo mounted above the queue intake
  const rmqLogo = await createExtrudedLogo('../assets/icons/rabbitmq.svg', '#FF6600', 1.24, 2.2);
  const plaque = createLogoPlaque(rmqLogo, 1.88, 1.88, 0.19, false);
  plaque.position.set(-1.0, 3.45, 0);
  plaque.rotation.y = -0.22;
  g.add(plaque);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 14), MAT.brass);
  stem.position.set(-1.0, 2.24, 0);
  g.add(stem);

  const plate = createFloorPlate('06', 'ASYNC QUEUE', 3.4, 0.72);
  plate.position.set(0, 0.04, 2.26);
  g.add(plate);

  scene.add(g);
  refs.stationAnchors.queue = new THREE.Vector3(POS.queue.x, 4.7, POS.queue.z);
}

// ============================================================================
// Architectural Busways & Spline Paths Connecting All 7 Layers
// ============================================================================
const PATHS = {};
const buswayGlowMats = {};

function addSocketCollar(pos, tangent) {
  const collar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.19, 0.24, 20),
    MAT.brass
  );
  collar.position.copy(pos);
  const up = new THREE.Vector3(0, 1, 0);
  const quat = new THREE.Quaternion().setFromUnitVectors(up, tangent.clone().normalize());
  collar.quaternion.copy(quat);
  collar.castShadow = true;
  scene.add(collar);
}

function buildBusway(id, points, accentColor = '#E85D3F', tubeRadius = 0.072) {
  const curve = new THREE.CatmullRomCurve3(points);
  PATHS[id] = curve;

  // Recessed matte limestone/slate architectural support bed underneath
  const railGeo = new THREE.TubeGeometry(curve, 64, tubeRadius * 1.15, 12, false);
  const railMesh = new THREE.Mesh(railGeo, MAT.slateMid);
  railMesh.position.y = -0.055;
  railMesh.receiveShadow = true;
  railMesh.castShadow = true;
  scene.add(railMesh);

  // Exposed gleaming brushed-brass / glowing signal rail proud ON TOP of channel
  const wireGeo = new THREE.TubeGeometry(curve, 64, tubeRadius * 0.62, 12, false);
  const wireMat = new THREE.MeshStandardMaterial({
    color: '#C79F5E',
    emissive: accentColor,
    emissiveIntensity: 0.08,
    roughness: 0.26,
    metalness: 0.72,
  });
  const wireMesh = new THREE.Mesh(wireGeo, wireMat);
  wireMesh.position.y = 0.055;
  wireMesh.castShadow = true;
  scene.add(wireMesh);
  buswayGlowMats[id] = wireMat;

  // Machined brass termination socket collars at both ends (zero floating raw cuts!)
  addSocketCollar(curve.getPoint(0), curve.getTangent(0));
  addSocketCollar(curve.getPoint(1), curve.getTangent(1));
  return curve;
}

function buildAllBusways() {
  const y = 0.42;
  // Client -> CDN (terminates cleanly into plinth walls)
  buildBusway('client_cdn', [
    new THREE.Vector3(POS.client.x + 1.85, y, POS.client.z - 0.72),
    new THREE.Vector3(-12.2, y + 0.14, 3.15),
    new THREE.Vector3(POS.cdn.x - 1.65, y, POS.cdn.z + 0.35),
  ], '#E85D3F');

  // CDN -> Load Balancer
  buildBusway('cdn_lb', [
    new THREE.Vector3(POS.cdn.x + 1.65, y, POS.cdn.z - 0.28),
    new THREE.Vector3(-5.4, y + 0.14, 0.15),
    new THREE.Vector3(POS.lb.x - 1.68, y, POS.lb.z + 0.12),
  ], '#E85D3F');

  // Load Balancer -> 3 API Server Blades (fan-out!)
  buildBusway('lb_api_top', [
    new THREE.Vector3(POS.lb.x + 1.25, y + 0.44, POS.lb.z - 0.82),
    new THREE.Vector3(1.5, y + 0.46, POS.api.z - 1.15),
    new THREE.Vector3(POS.api.x - 1.55, y + 0.44, POS.api.z - 1.25),
  ], '#009639', 0.056);

  buildBusway('lb_api_mid', [
    new THREE.Vector3(POS.lb.x + 1.25, y + 0.44, POS.lb.z),
    new THREE.Vector3(1.5, y + 0.48, POS.api.z),
    new THREE.Vector3(POS.api.x - 1.55, y + 0.44, POS.api.z),
  ], '#E85D3F', 0.068);

  buildBusway('lb_api_bot', [
    new THREE.Vector3(POS.lb.x + 1.25, y + 0.44, POS.lb.z + 0.82),
    new THREE.Vector3(1.5, y + 0.46, POS.api.z + 1.15),
    new THREE.Vector3(POS.api.x - 1.55, y + 0.44, POS.api.z + 1.25),
  ], '#009639', 0.056);

  // API -> Redis Cache (elevated arched high-speed crystal bridge — 100% unobstructed!)
  buildBusway('api_redis', [
    new THREE.Vector3(POS.api.x + 0.85, y + 0.42, POS.api.z + 1.95),
    new THREE.Vector3(6.55, y + 1.05, 1.85),
    new THREE.Vector3(POS.redis.x - 0.55, y + 0.65, POS.redis.z - 1.48),
  ], '#FF4438', 0.068);

  // API -> PostgreSQL Database (east-north trunk, anchored flush into API server chassis)
  buildBusway('api_pg', [
    new THREE.Vector3(POS.api.x + 1.38, y + 0.18, POS.api.z - 0.88),
    new THREE.Vector3(9.4, y + 0.24, -3.05),
    new THREE.Vector3(POS.pg.x - 1.52, y + 0.18, POS.pg.z + 0.22),
  ], '#4169E1', 0.068);

  // API -> Async RabbitMQ Queue (east-south decoupled lane, anchored flush into API server chassis)
  buildBusway('api_queue', [
    new THREE.Vector3(POS.api.x + 1.38, y + 0.18, POS.api.z + 0.92),
    new THREE.Vector3(9.4, y + 0.26, 2.25),
    new THREE.Vector3(POS.queue.x - 2.22, y + 0.34, POS.queue.z),
  ], '#F08C2E', 0.064);

  // Full smooth return spline: API -> LB -> CDN -> Client (elevated for crisp return visibility!)
  PATHS.return_full = new THREE.CatmullRomCurve3([
    new THREE.Vector3(POS.api.x - 0.8, 1.38, POS.api.z),
    new THREE.Vector3(1.5, 1.52, POS.lb.z),
    new THREE.Vector3(POS.lb.x, 1.40, POS.lb.z),
    new THREE.Vector3(-5.4, 1.44, 0.2),
    new THREE.Vector3(POS.cdn.x, 1.40, POS.cdn.z),
    new THREE.Vector3(-12.2, 1.46, 3.2),
    new THREE.Vector3(POS.client.x + 0.5, 2.15, POS.client.z),
  ]);
}

// ============================================================================
// Sculptural 3D Data Packet Factory (Core + Glass Shell + Brass Ring + Trail)
// ============================================================================
function createPacket(colorHex, isCube = false, trailCount = 12) {
  const group = new THREE.Group();

  const coreMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    emissive: colorHex,
    emissiveIntensity: 0.95,
    roughness: 0.2,
    metalness: 0.1,
  });

  const core = isCube
    ? new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.42, 0.42, 3, 0.07), coreMat)
    : new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), coreMat);
  core.castShadow = true;
  group.add(core);

  if (!isCube) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.025, 10, 32),
      MAT.brass
    );
    ring.rotation.x = Math.PI / 2.3;
    group.add(ring);
    group.userData.ring = ring;
  }

  const light = new THREE.PointLight(colorHex, 2.2, 5.5, 1.8);
  group.add(light);
  group.userData.light = light;

  // Dynamic trailing spheres attached directly to scene
  const trail = [];
  for (let i = 0; i < trailCount; i++) {
    const frac = 1 - i / trailCount;
    const tMesh = new THREE.Mesh(
      isCube
        ? new THREE.BoxGeometry(0.24 * frac, 0.24 * frac, 0.24 * frac)
        : new THREE.SphereGeometry(0.14 * frac, 12, 12),
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.55 * frac * frac,
      })
    );
    tMesh.visible = false;
    scene.add(tMesh);
    trail.push(tMesh);
  }
  group.userData.trail = trail;
  group.visible = false;
  scene.add(group);
  return group;
}

function setPacketOnCurve(packet, curve, u, visible, reverse = false, tNow = 0) {
  packet.visible = visible;
  const trail = packet.userData.trail;
  if (!visible) {
    trail.forEach((m) => (m.visible = false));
    return;
  }
  const uu = clamp(reverse ? 1 - u : u);
  const pos = curve.getPointAt(uu);
  packet.position.copy(pos);
  packet.position.y += 0.22;
  if (packet.userData.ring) {
    packet.userData.ring.rotation.z = tNow * 4.5;
    packet.userData.ring.rotation.y = tNow * 2.8;
  }
  const step = 0.026;
  for (let i = 0; i < trail.length; i++) {
    const tu = clamp(reverse ? uu + (i + 1) * step : uu - (i + 1) * step);
    const tp = curve.getPointAt(tu);
    trail[i].position.copy(tp);
    trail[i].position.y += 0.22;
    trail[i].visible = true;
  }
}

// ============================================================================
// Floating Screen-Projected Architectural Pins (Active Beat Only)
// ============================================================================
const calloutLayer = document.getElementById('callout-layer');
const stationTags = {};

const TAG_DEFS = [
  { id: 'client', title: 'Client Browser', sub: 'HTTPS · CLICK' },
  { id: 'cdn',    title: 'Cloudflare CDN', sub: 'DNS · EDGE ROUTE' },
  { id: 'lb',     title: 'NGINX',          sub: 'LOAD BALANCER' },
  { id: 'api',    title: 'Node.js · Docker', sub: 'API CLUSTER' },
  { id: 'redis',  title: 'Redis Cache',    sub: 'IN-MEMORY · <1ms' },
  { id: 'pg',     title: 'PostgreSQL',     sub: 'RELATIONAL DB' },
  { id: 'queue',  title: 'RabbitMQ',       sub: 'ASYNC WORKER' },
];

for (const def of TAG_DEFS) {
  const el = document.createElement('div');
  el.className = 'station-tag';
  el.innerHTML = `<div class="tag-title">${def.title}</div><div class="tag-sub">${def.sub}</div>`;
  calloutLayer.appendChild(el);
  stationTags[def.id] = el;
}

function updateTagScreenPos(id, opacity) {
  const el = stationTags[id];
  const anchor = refs.stationAnchors[id];
  if (!el || !anchor || opacity <= 0.01) {
    if (el) el.style.opacity = '0';
    return;
  }
  const p = anchor.clone().project(camera);
  if (p.z > 1) {
    el.style.opacity = '0';
    return;
  }
  const sx = (p.x * 0.5 + 0.5) * WIDTH;
  const sy = (-p.y * 0.5 + 0.5) * HEIGHT;
  // Keep out of bottom caption zone and top bar zone
  const clampedY = clamp(sy, 145, 845);
  const clampedX = clamp(sx, 140, WIDTH - 140);
  el.style.left = `${clampedX.toFixed(1)}px`;
  el.style.top = `${clampedY.toFixed(1)}px`;
  el.style.opacity = opacity.toFixed(3);
}

// ============================================================================
// Dynamic Two-Part Kinetic Captions (Synced to Exact Spoken Clauses)
// ============================================================================
function getCaptionSegment(t, beats, cues) {
  const b0 = beats[0];
  const b1 = beats[1];
  const b2 = beats[2];
  const b3 = beats[3];
  const b4 = beats[4];

  const segments = [
    {
      id: 'hook',
      start: 0.25,
      end: b0.beat_end,
      html: 'What happens behind a <span class="hl-coral">single mouse click</span>?',
    },
    {
      id: 'cdn_part',
      start: b1.speak_start - 0.08,
      end: cues.lb_hit - 0.25,
      html: 'First, <span class="hl-amber">DNS &amp; CDN edge</span> route your request to the nearest server.',
    },
    {
      id: 'lb_part',
      start: cues.lb_hit - 0.20,
      end: b1.beat_end,
      html: 'A <span class="hl-green">Load Balancer</span> spreads traffic across healthy API servers.',
    },
    {
      id: 'api_part',
      start: b2.speak_start - 0.08,
      end: cues.redis_hit + 0.55,
      html: 'An <span class="hl-green">API Server</span> checks an in-memory <span class="hl-red">Redis Cache</span> first.',
    },
    {
      id: 'redis_hit_part',
      start: cues.redis_hit + 0.60,
      end: b2.beat_end,
      html: 'On a <span class="hl-green">cache hit</span>, Redis serves hot data in <span class="hl-red">under 1 millisecond</span>.',
    },
    {
      id: 'pg_part',
      start: b3.speak_start - 0.08,
      end: cues.pg_hit + 1.45,
      html: 'On a <span class="hl-amber">cache miss</span>, it queries <span class="hl-blue">PostgreSQL</span> for fresh records.',
    },
    {
      id: 'queue_part',
      start: cues.pg_hit + 1.50,
      end: b3.beat_end,
      html: 'Slow background jobs go straight to an <span class="hl-amber">Async Message Queue</span>.',
    },
    {
      id: 'response_part',
      start: b4.speak_start - 0.08,
      end: b4.beat_end,
      html: 'The <span class="hl-green">200 OK</span> response races back, updating your browser instantly.',
    },
  ];

  for (const seg of segments) {
    if (t >= seg.start && t <= seg.end) return seg;
  }
  return null;
}

const STAGE_META = {
  hook:      { step: '00 / 07', name: 'CLIENT REQUEST',         color: '#E85D3F' },
  cdn_lb:    { step: '01–02 / 07', name: 'DNS · CDN · LOAD BALANCER', color: '#F38020' },
  api_cache: { step: '03–04 / 07', name: 'API SERVER · REDIS CACHE', color: '#E03C31' },
  db_queue:  { step: '05–06 / 07', name: 'POSTGRESQL · ASYNC QUEUE', color: '#4169E1' },
  response:  { step: '07 / 07', name: '200 OK · RESPONSE',      color: '#1A936F' },
  closing:   { step: 'COMPLETE', name: 'SEVEN LAYERS IN HARMONY', color: '#1A936F' },
};

// ============================================================================
// Main Timeline-Driven Deterministic Evaluation
// ============================================================================
let TIMELINE = null;
let packetReq = null;
let packetLbTop = null;
let packetLbBot = null;
let packetCache = null;
let packetCacheHit = null;
let packetDb = null;
let packetAsync = null;
let packetRes = null;
let ambientPackets = [];

const heroTitleEl = document.getElementById('hero-title');
const stagePillEl = document.getElementById('stage-pill');
const stageDotEl = document.getElementById('stage-dot');
const stageStepEl = document.getElementById('stage-step');
const stageNameEl = document.getElementById('stage-name');
const telemetryPillEl = document.getElementById('telemetry-pill');
const telMsEl = document.getElementById('tel-ms');
const telStatusEl = document.getElementById('tel-status');
const captionPillEl = document.getElementById('caption-pill');
const closingHeroEl = document.getElementById('closing-hero');
const closeSeg1 = document.getElementById('close-seg-1');
const closeSeg2 = document.getElementById('close-seg-2');
const closeSeg3 = document.getElementById('close-seg-3');
const progressRailEl = document.getElementById('progress-rail');

function evaluateCamera(t, beats, cues) {
  const b1 = beats[1].beat_start;
  const b2 = beats[2].beat_start;
  const b3 = beats[3].beat_start;
  const b4 = beats[4].beat_start;
  const b5 = beats[5].beat_start;

  // Carefully composed studio keyframes (generous top/bottom safe margins, zero HUD overlap!)
  const keyframes = [
    // Beat 0: Establishing push-in toward Client Browser (title in upper-left, monitor centered)
    { t: 0.0,            pos: [-20.5, 9.2, 17.8],  look: [-14.2, 1.8, 4.4] },
    { t: cues.click,     pos: [-16.6, 5.5, 13.6],  look: [-15.2, 1.9, 4.8] },
    { t: b1 - 0.05,      pos: [-14.0, 6.6, 13.8],  look: [-11.8, 1.7, 3.2] },

    // Beat 1: Glide along Cloudflare CDN Edge -> NGINX Load Balancer (clear headroom under top-right pill!)
    { t: cues.cdn_hit,   pos: [-8.6, 8.2, 14.0],   look: [-7.4, 1.4, 1.0] },
    { t: cues.lb_hit,    pos: [-1.8, 8.8, 13.4],   look: [-0.4, 1.4, -0.8] },
    { t: cues.lb_spread + 0.9, pos: [1.2, 9.2, 14.8], look: [2.2, 1.4, -0.8] },

    // Beat 2: 3/4 side-angle framing API Server (left) + Arched Crystal Bridge (center) + Redis (right)!
    { t: cues.api_hit + 0.6,   pos: [2.4, 9.8, 18.2],  look: [6.2, 1.3, 1.8] },
    { t: cues.redis_hit + 1.0, pos: [6.4, 9.6, 18.6],  look: [6.8, 1.3, 1.9] },
    { t: b3 - 0.05,            pos: [10.4, 10.2, 16.8], look: [9.8, 1.4, 0.2] },

    // Beat 3: Sweep to PostgreSQL Cylinder Vault -> wide clean framing of PostgreSQL + RabbitMQ Queue
    { t: cues.pg_hit + 0.6,    pos: [13.2, 11.2, 14.0], look: [12.4, 1.4, -1.6] },
    { t: cues.queue_hit - 0.2, pos: [14.6, 11.6, 17.8], look: [12.8, 1.4, 0.4] },
    { t: b4 - 0.05,            pos: [11.0, 10.8, 16.8], look: [7.6, 1.4, 0.2] },

    // Beat 4: High-speed tracking reverse sweep following 200 OK back to Browser!
    { t: cues.response_launch + 0.9, pos: [-2.8, 9.6, 15.2],  look: [-5.5, 1.5, 1.0] },
    { t: cues.screen_update + 0.15,  pos: [-15.2, 5.8, 14.2], look: [-15.4, 1.8, 4.8] },

    // Beat 5: Heroic Bird's-Eye Architectural Overview (all 7 stations cleanly framed with wide margins!)
    { t: b5 + 1.3,                pos: [-1.6, 23.0, 35.0], look: [-0.6, 1.3, 0.6] },
    { t: TIMELINE.total_duration, pos: [-0.2, 24.0, 36.2], look: [-0.4, 1.3, 0.6] },
  ];

  // Find bracketing keyframes and blend with smooth cubic interpolation + gentle Catmull tangent continuity
  let idx = 0;
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (t >= keyframes[i].t) idx = i;
  }
  const k0 = keyframes[Math.max(0, idx - 1)];
  const k1 = keyframes[idx];
  const k2 = keyframes[Math.min(keyframes.length - 1, idx + 1)];
  const k3 = keyframes[Math.min(keyframes.length - 1, idx + 2)];

  const span = Math.max(1e-4, k2.t - k1.t);
  const u = smootherstep(clamp((t - k1.t) / span));

  // Centripetal-ish Catmull-Rom blend for buttery continuous motion without overshoot
  const catmull = (p0, p1, p2, p3, s) => {
    const s2 = s * s;
    const s3 = s2 * s;
    return 0.5 * (
      (2 * p1) +
      (-p0 + p2) * s +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * s2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * s3
    );
  };

  // Blend 65% Catmull-Rom + 35% direct eased lerp for rock-solid framing with silky corners
  const pos = new THREE.Vector3();
  const look = new THREE.Vector3();
  for (let c = 0; c < 3; c++) {
    const crP = catmull(k0.pos[c], k1.pos[c], k2.pos[c], k3.pos[c], u);
    const lrP = lerp(k1.pos[c], k2.pos[c], u);
    pos.setComponent(c, lerp(lrP, crP, 0.55));

    const crL = catmull(k0.look[c], k1.look[c], k2.look[c], k3.look[c], u);
    const lrL = lerp(k1.look[c], k2.look[c], u);
    look.setComponent(c, lerp(lrL, crL, 0.55));
  }

  // Ultra-subtle studio camera breathing
  pos.y += Math.sin(t * 0.65) * 0.06;

  camera.position.copy(pos);
  camera.lookAt(look);
}

function updateSceneAtTime(t) {
  const beats = TIMELINE.beats;
  const cues = TIMELINE.cues;
  const totalDur = TIMELINE.total_duration;

  // 1. Camera choreography
  evaluateCamera(t, beats, cues);

  // 2. Client 3D Cursor & Live Browser Viewport (smooth approach -> press -> clean retract off CTA!)
  const clickT = cues.click;
  const cursorApproach = easeOutCubic(remap(t, 0.25, clickT - 0.10));
  const clickPress = Math.sin(remap(t, clickT - 0.08, clickT + 0.16) * Math.PI);
  const cursorRetract = easeInOutCubic(remap(t, clickT + 0.20, clickT + 0.62));
  if (refs.cursor3D) {
    const cx = lerp(lerp(0.58, -0.58, cursorApproach), 0.78, cursorRetract);
    const cy = lerp(lerp(0.32, -0.44, cursorApproach), -0.68, cursorRetract);
    refs.cursor3D.position.set(cx, cy, 0.26 - 0.14 * clickPress + 0.10 * cursorRetract);
    refs.cursor3D.visible = t < clickT + 1.1;
  }

  // Click ripple off button
  const ripP = remap(t, clickT, clickT + 0.72);
  if (refs.clickRipple) {
    const s = 0.6 + easeOutCubic(ripP) * 3.4;
    refs.clickRipple.scale.set(s, s, 1);
    refs.clickRipple.material.opacity = ripP > 0 && ripP < 1 ? (1 - ripP) * 0.85 : 0;
  }

  // Browser Screen State
  if (t >= cues.screen_update) {
    drawBrowserUI('done', 0, 1);
  } else if (t >= clickT + 0.12) {
    const waitProg = remap(t, clickT + 0.12, cues.screen_update);
    drawBrowserUI('loading', clickPress, waitProg);
  } else {
    drawBrowserUI('idle', clickPress, 0);
  }

  // 3. Station Micro-Animations (CDN Rings, LB Bars, API Blades, Redis Wafers, PG Platters, Queue Conveyor)
  // CDN radar rings
  refs.cdnRings.forEach((ring, i) => {
    const local = remap(t, cues.cdn_hit - 0.1 + i * 0.22, cues.cdn_hit + 1.25 + i * 0.22);
    const s = 0.8 + easeOutCubic(local) * 2.1;
    ring.scale.set(s, s, 1);
    ring.material.opacity = local > 0 && local < 1 ? (1 - local) * 0.72 : 0;
  });

  // Load balancer traffic indicator bars
  refs.lbBars.forEach((bar, i) => {
    const activeWindow = remap(t, cues.lb_hit - 0.3, beats[2].beat_start + 0.5);
    const pulse = activeWindow > 0 && activeWindow < 1
      ? 0.4 + 1.3 * Math.max(0, Math.sin((t - cues.lb_hit) * 9 - i * 1.4))
      : 0.22 + 0.15 * Math.sin(t * 2.2 + i);
    bar.material.emissiveIntensity = pulse;
  });

  // API Server blades subtle activation glow & lift
  refs.apiBlades.forEach(({ group, ledMat }, i) => {
    const apiActive = t >= cues.api_hit - 0.3 && t <= cues.response_launch + 0.4;
    const isCenter = i === 1;
    const lift = apiActive && isCenter ? 0.12 * Math.sin(remap(t, cues.api_hit - 0.2, cues.response_launch) * Math.PI) : 0;
    group.position.y = 0.42 + lift;
    ledMat.emissiveIntensity = apiActive ? (isCenter ? 1.55 : 0.75) : 0.30 + 0.15 * Math.sin(t * 2 + i);
  });

  // Redis wafers sequential glow + flash ring
  const redisHitEnv = Math.sin(remap(t, cues.redis_hit - 0.2, cues.redis_ms + 0.6) * Math.PI);
  refs.redisWafers.forEach(({ mesh, mat }, i) => {
    const wave = 0.5 + 0.5 * Math.sin(t * 10 - i * 1.1);
    mat.emissiveIntensity = 0.25 + redisHitEnv * (0.95 + 0.55 * wave);
    mesh.position.y = 0.92 + i * 0.39 + redisHitEnv * 0.03 * Math.sin(t * 8 + i);
  });
  const rFlash = remap(t, cues.redis_hit + 0.05, cues.redis_hit + 0.95);
  if (refs.redisFlashRing) {
    const s = 0.8 + easeOutCubic(rFlash) * 1.8;
    refs.redisFlashRing.scale.set(s, s, 1);
    refs.redisFlashRing.material.opacity = rFlash > 0 && rFlash < 1 ? (1 - rFlash) * 0.85 : 0;
  }

  // PostgreSQL rotating brass read-heads & glowing sapphire platters
  const pgActive = Math.sin(remap(t, cues.pg_hit - 0.5, cues.queue_hit + 0.4) * Math.PI);
  refs.pgRings.forEach((rg, i) => {
    const dir = i % 2 === 0 ? 1 : -1;
    rg.rotation.y = dir * (t * 0.55 + pgActive * 2.2);
  });
  refs.pgGlowRings.forEach((mat, i) => {
    mat.emissiveIntensity = 0.25 + pgActive * (1.05 + 0.35 * Math.sin(t * 9 + i));
  });

  // RabbitMQ Async Queue conveyor cubes + spinning worker gear
  const qBoost = remap(t, cues.queue_hit - 0.6, cues.queue_hit + 2.4);
  const conveyorPhase = t * 0.34 + easeInOutCubic(qBoost) * 1.15;
  refs.queueCubes.forEach(({ mesh, mat, slot }) => {
    const u = (conveyorPhase + slot * 0.25) % 1.0;
    mesh.position.x = lerp(-2.05, 0.95, u);
    // Smooth scale in at intake, shrink cleanly into worker monolith at east end
    const sIn = smoothstep(remap(u, 0.0, 0.14));
    const sOut = 1 - smoothstep(remap(u, 0.84, 0.99));
    const s = Math.max(0.001, sIn * sOut);
    mesh.scale.set(s, s, s);
    mat.emissiveIntensity = 0.25 + 0.65 * Math.sin(qBoost * Math.PI);
  });
  if (refs.workerGear) {
    refs.workerGear.rotation.y = -(t * 1.3 + easeInOutCubic(qBoost) * 5.2);
  }

  // 4. Busway Filament Glows & Primary Data Packets
  Object.values(buswayGlowMats).forEach((m) => (m.emissiveIntensity = 0.08));

  // Request Leg 1: Client -> CDN
  const req1 = remap(t, clickT + 0.18, cues.cdn_hit);
  // Request Leg 2: CDN -> Load Balancer
  const req2 = remap(t, cues.cdn_hit + 0.18, cues.lb_hit);
  // Request Leg 3: Load Balancer -> API Center Blade
  const req3 = remap(t, cues.lb_hit + 0.22, cues.api_hit);

  if (req1 > 0 && req1 < 1) {
    setPacketOnCurve(packetReq, PATHS.client_cdn, easeInOutCubic(req1), true, false, t);
    buswayGlowMats.client_cdn.emissiveIntensity = 0.95;
  } else if (req2 > 0 && req2 < 1) {
    setPacketOnCurve(packetReq, PATHS.cdn_lb, easeInOutCubic(req2), true, false, t);
    buswayGlowMats.cdn_lb.emissiveIntensity = 0.95;
  } else if (req3 > 0 && req3 < 1) {
    setPacketOnCurve(packetReq, PATHS.lb_api_mid, easeInOutCubic(req3), true, false, t);
    buswayGlowMats.lb_api_mid.emissiveIntensity = 1.0;
  } else {
    setPacketOnCurve(packetReq, PATHS.client_cdn, 0, false, false, t);
  }

  // Real 3-Way Load Balancer Fan-Out (top & bottom healthy server blades light up!)
  const lbSpreadT = cues.lb_spread || (cues.lb_hit + 1.0);
  const fanTop = remap(t, lbSpreadT - 0.15, lbSpreadT + 1.45);
  const fanBot = remap(t, lbSpreadT + 0.20, lbSpreadT + 1.80);
  if (fanTop > 0 && fanTop < 1) {
    setPacketOnCurve(packetLbTop, PATHS.lb_api_top, easeInOutCubic(fanTop), true, false, t);
    buswayGlowMats.lb_api_top.emissiveIntensity = 0.95;
  } else {
    setPacketOnCurve(packetLbTop, PATHS.lb_api_top, 0, false, false, t);
  }
  if (fanBot > 0 && fanBot < 1) {
    setPacketOnCurve(packetLbBot, PATHS.lb_api_bot, easeInOutCubic(fanBot), true, false, t);
    buswayGlowMats.lb_api_bot.emissiveIntensity = 0.95;
  } else {
    setPacketOnCurve(packetLbBot, PATHS.lb_api_bot, 0, false, false, t);
  }

  // Cache Lookup & HIT (<1ms) vs MISS -> DB over the unobstructed arched crystal bridge!
  const cacheOut = remap(t, cues.api_hit + 0.45, cues.redis_hit);
  const cacheBackHit = remap(t, cues.redis_hit + 0.30, cues.redis_ms - 0.45);
  const missPulse = Math.sin(remap(t, cues.cache_miss - 0.08, cues.cache_miss + 0.85) * Math.PI);

  if (cacheOut > 0 && cacheOut < 1) {
    setPacketOnCurve(packetCache, PATHS.api_redis, easeInOutCubic(cacheOut), true, false, t);
    setPacketOnCurve(packetCacheHit, PATHS.api_redis, 0, false, true, t);
    buswayGlowMats.api_redis.emissive.set('#FF4438');
    buswayGlowMats.api_redis.emissiveIntensity = 1.25;
  } else if (cacheBackHit > 0 && cacheBackHit < 1) {
    setPacketOnCurve(packetCache, PATHS.api_redis, 0, false, false, t);
    setPacketOnCurve(packetCacheHit, PATHS.api_redis, easeInOutCubic(cacheBackHit), true, true, t);
    buswayGlowMats.api_redis.emissive.set('#1A936F');
    buswayGlowMats.api_redis.emissiveIntensity = 1.35;
  } else if (missPulse > 0.05) {
    setPacketOnCurve(packetCache, PATHS.api_redis, 0, false, false, t);
    setPacketOnCurve(packetCacheHit, PATHS.api_redis, 0, false, true, t);
    buswayGlowMats.api_redis.emissive.set('#E68A2E');
    buswayGlowMats.api_redis.emissiveIntensity = 1.15 * missPulse;
  } else {
    setPacketOnCurve(packetCache, PATHS.api_redis, 0, false, false, t);
    setPacketOnCurve(packetCacheHit, PATHS.api_redis, 0, false, true, t);
    buswayGlowMats.api_redis.emissive.set('#FF4438');
  }

  // Database Query: API -> PostgreSQL -> API (triggered cleanly right after Cache Miss!)
  const dbOut = remap(t, cues.cache_miss + 0.15, cues.pg_hit + 0.10);
  const dbBack = remap(t, cues.pg_hit + 0.80, cues.queue_hit - 0.35);
  if (dbOut > 0 && dbOut < 1) {
    setPacketOnCurve(packetDb, PATHS.api_pg, easeInOutCubic(dbOut), true, false, t);
    buswayGlowMats.api_pg.emissiveIntensity = 1.1;
  } else if (dbBack > 0 && dbBack < 1) {
    setPacketOnCurve(packetDb, PATHS.api_pg, easeInOutCubic(dbBack), true, true, t);
    buswayGlowMats.api_pg.emissiveIntensity = 1.1;
  } else {
    setPacketOnCurve(packetDb, PATHS.api_pg, 0, false, false, t);
  }

  // Async Job Dispatch: API -> RabbitMQ Queue (amber cubic job packet!)
  const asyncLeg = remap(t, cues.pg_hit + 1.15, cues.queue_hit - 0.05);
  if (asyncLeg > 0 && asyncLeg < 1) {
    setPacketOnCurve(packetAsync, PATHS.api_queue, easeInOutCubic(asyncLeg), true, false, t);
    buswayGlowMats.api_queue.emissiveIntensity = 1.1;
  } else {
    setPacketOnCurve(packetAsync, PATHS.api_queue, 0, false, false, t);
  }

  // Emerald 200 OK Return Packet: API -> LB -> CDN -> Browser!
  const retLeg = remap(t, cues.response_launch - 0.10, cues.screen_update);
  if (retLeg > 0 && retLeg < 1) {
    setPacketOnCurve(packetRes, PATHS.return_full, easeInOutCubic(retLeg), true, false, t);
    buswayGlowMats.lb_api_mid.emissiveIntensity = 0.55;
    buswayGlowMats.cdn_lb.emissiveIntensity = 0.55;
    buswayGlowMats.client_cdn.emissiveIntensity = 0.55;
  } else {
    setPacketOnCurve(packetRes, PATHS.return_full, 0, false, false, t);
  }

  // Ambient live system traffic during Beat 5 hero overview (shows entire system humming!)
  const overviewOn = smoothstep(remap(t, beats[5].beat_start + 0.2, beats[5].beat_start + 0.9));
  const ambientPaths = [
    PATHS.client_cdn,
    PATHS.cdn_lb,
    PATHS.lb_api_top,
    PATHS.lb_api_bot,
    PATHS.api_redis,
    PATHS.api_pg,
    PATHS.api_queue,
    PATHS.return_full,
  ];
  ambientPackets.forEach((pkt, i) => {
    if (overviewOn > 0.05) {
      const speed = i === 7 ? 0.38 : 0.62;
      const u = (t * speed + i * 0.19) % 1.0;
      setPacketOnCurve(pkt, ambientPaths[i], u, true, false, t);
      pkt.scale.setScalar(overviewOn * 0.82);
    } else {
      setPacketOnCurve(pkt, ambientPaths[i], 0, false, false, t);
    }
  });

  // 5. HUD & Kinetic Typography Sync
  // Bottom progress bar
  progressRailEl.style.width = `${(clamp(t / totalDur) * 100).toFixed(2)}%`;

  // Opening Hero Title (Already crisp at frame 0 for an instant poster thumbnail, fades out cleanly before Beat 1)
  const titleIn = 0.94 + 0.06 * easeOutCubic(remap(t, 0.0, 0.35));
  const titleOut = 1 - smoothstep(remap(t, beats[1].beat_start - 0.35, beats[1].beat_start + 0.08));
  const titleAlpha = titleIn * titleOut;
  heroTitleEl.style.opacity = titleAlpha.toFixed(3);
  heroTitleEl.style.transform = `translateY(${((1 - titleIn) * 14).toFixed(1)}px)`;

  // Active Beat Determination
  let activeBeat = beats[0];
  for (const b of beats) {
    if (t >= b.beat_start) activeBeat = b;
  }

  // Top-left Stage Pill & Top-right Latency Telemetry (visible Beats 1-4, clean entrance after NGINX clears corner)
  const hudIn = smoothstep(remap(t, beats[1].beat_start + 0.20, beats[1].beat_start + 0.65));
  const telIn = smoothstep(remap(t, beats[1].beat_start + 0.65, beats[1].beat_start + 1.05));
  const hudOut = 1 - smoothstep(remap(t, beats[5].beat_start - 0.25, beats[5].beat_start + 0.15));
  const hudAlpha = hudIn * hudOut;
  stagePillEl.style.opacity = hudAlpha.toFixed(3);
  stagePillEl.style.transform = `translateY(${((1 - hudIn) * -12).toFixed(1)}px)`;
  telemetryPillEl.style.opacity = (telIn * hudOut).toFixed(3);

  const meta = STAGE_META[activeBeat.id];
  stageDotEl.style.background = meta.color;
  stageStepEl.textContent = meta.step;
  stageNameEl.textContent = meta.name;

  // Simulated realistic backend latency readout + explicit Cache HIT / Cache MISS state!
  let msVal = 0.0;
  let statusTxt = 'GET /api/order';
  let statusBg = 'rgba(232, 93, 63, 0.13)';
  let statusCol = '#C9462B';
  if (t < cues.cdn_hit) {
    msVal = lerp(1.2, 11.4, remap(t, clickT, cues.cdn_hit));
    statusTxt = 'DNS · TLS EDGE';
  } else if (t < cues.api_hit) {
    msVal = lerp(11.4, 18.6, remap(t, cues.cdn_hit, cues.api_hit));
    statusTxt = 'NGINX · 3-WAY LB';
    statusBg = 'rgba(0, 150, 57, 0.12)';
    statusCol = '#0E7C5B';
  } else if (t < cues.redis_hit + 0.35) {
    msVal = lerp(18.6, 19.0, remap(t, cues.api_hit, cues.redis_hit + 0.35));
    statusTxt = 'REDIS LOOKUP';
    statusBg = 'rgba(224, 60, 49, 0.12)';
    statusCol = '#C92A22';
  } else if (t < beats[3].beat_start) {
    msVal = lerp(19.0, 19.4, remap(t, cues.redis_hit + 0.35, beats[3].beat_start));
    statusTxt = 'CACHE HIT · 0.4 ms';
    statusBg = 'rgba(26, 147, 111, 0.14)';
    statusCol = '#0E7C5B';
  } else if (t < cues.pg_hit + 0.3) {
    msVal = lerp(19.4, 29.2, remap(t, beats[3].beat_start, cues.pg_hit + 0.3));
    statusTxt = 'CACHE MISS → PG';
    statusBg = 'rgba(217, 130, 43, 0.16)';
    statusCol = '#B85D0E';
  } else if (t < cues.response_launch) {
    msVal = lerp(29.2, 38.8, remap(t, cues.pg_hit + 0.3, cues.response_launch));
    statusTxt = 'PG READ + ASYNC';
    statusBg = 'rgba(65, 105, 225, 0.13)';
    statusCol = '#2E5BC7';
  } else {
    msVal = lerp(38.8, 48.2, remap(t, cues.response_launch, cues.screen_update));
    statusTxt = '200 OK';
    statusBg = 'rgba(26, 147, 111, 0.15)';
    statusCol = '#0E7C5B';
  }
  telMsEl.textContent = `${msVal.toFixed(1)} ms`;
  telStatusEl.textContent = statusTxt;
  telStatusEl.style.background = statusBg;
  telStatusEl.style.color = statusCol;

  // Dynamic Two-Part Kinetic Caption Pill (Beats 0-4, evolves cleanly with every spoken clause)
  const capSeg = getCaptionSegment(t, beats, cues);
  if (capSeg) {
    if (captionPillEl.dataset.segId !== capSeg.id) {
      captionPillEl.innerHTML = capSeg.html;
      captionPillEl.dataset.segId = capSeg.id;
    }
    const cIn = easeOutCubic(remap(t, capSeg.start, capSeg.start + 0.22));
    const cOut = 1 - smoothstep(remap(t, capSeg.end - 0.16, capSeg.end));
    const cAlpha = cIn * cOut;
    captionPillEl.style.opacity = cAlpha.toFixed(3);
    captionPillEl.style.transform = `translateY(${((1 - cIn) * 14).toFixed(1)}px)`;
  } else {
    captionPillEl.style.opacity = '0';
  }

  // Closing Hero Takeaway (Beat 5 — staggered kinetic reveal synced to exact spoken words!)
  const closeIn = smoothstep(remap(t, beats[5].beat_start, beats[5].beat_start + 0.45));
  closingHeroEl.style.opacity = closeIn.toFixed(3);

  const s1 = easeOutCubic(remap(t, cues.closing_one - 0.08, cues.closing_one + 0.35));
  const s2 = easeOutCubic(remap(t, cues.closing_seven - 0.08, cues.closing_seven + 0.35));
  const s3 = easeOutBack(remap(t, cues.closing_hundred - 0.15, cues.closing_hundred + 0.42));
  closeSeg1.style.opacity = s1.toFixed(3);
  closeSeg1.style.transform = `translateY(${((1 - s1) * 16).toFixed(1)}px)`;
  closeSeg2.style.opacity = s2.toFixed(3);
  closeSeg2.style.transform = `translateY(${((1 - s2) * 16).toFixed(1)}px)`;
  closeSeg3.style.opacity = clamp(s3).toFixed(3);
  closeSeg3.style.transform = `translateY(${((1 - s3) * 16).toFixed(1)}px)`;

  // Keep DOM clean: architectural floor nameplates + 3D extruded logos speak for themselves
  for (const id of Object.keys(stationTags)) {
    updateTagScreenPos(id, 0);
  }
}

// ============================================================================
// Async Bootstrap & Deterministic Frame Render API
// ============================================================================
async function init() {
  // Wait for custom fonts to load cleanly
  await document.fonts.ready;

  // Load timeline generated from voiceover audio
  const resp = await fetch('../build/timeline.json');
  TIMELINE = await resp.json();

  // Build all 7 architectural 3D stations & extruded SVG logos
  drawBrowserUI('idle', 0, 0);
  buildClientStation();
  await buildCdnStation();
  await buildLoadBalancerStation();
  await buildApiStation();
  await buildRedisStation();
  await buildPostgresStation();
  await buildQueueStation();

  // Build physical architectural busways & packets
  buildAllBusways();
  packetReq      = createPacket('#E85D3F', false, 14);
  packetLbTop    = createPacket('#009639', false, 9);
  packetLbBot    = createPacket('#009639', false, 9);
  packetCache    = createPacket('#FF4438', false, 11);
  packetCacheHit = createPacket('#1A936F', false, 11);
  packetDb       = createPacket('#4169E1', false, 12);
  packetAsync    = createPacket('#F08C2E', true,  10);
  packetRes      = createPacket('#1A936F', false, 16);

  const ambColors = ['#E85D3F', '#F38020', '#009639', '#009639', '#FF4438', '#4169E1', '#F08C2E', '#1A936F'];
  ambientPackets = ambColors.map((c, idx) => createPacket(c, idx === 6, 7));

  // Expose deterministic frame render hook for Playwright
  window.TOTAL_FRAMES = TIMELINE.total_frames;
  window.FPS = TIMELINE.fps;

  window.renderFrame = (frameIndex) => {
    const t = frameIndex / TIMELINE.fps;
    updateSceneAtTime(t);
    renderer.render(scene, camera);
    return t;
  };

  // Render initial frame 0
  window.renderFrame(0);
  window.__READY__ = true;
}

init().catch((err) => {
  console.error('Init failed:', err);
  window.__ERROR__ = String(err);
});
