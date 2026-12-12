// Paper-craft building blocks: procedural grain texture, matte paper
// materials and extruded "cut-out" meshes that cast real shadows on the
// layers behind them.
import * as THREE from 'three';
import { rng, PAL, col } from './util.js';

let _grain = null;
let _grainCanvas = null;

function makeGrainCanvas(size = 1024, seed = 7) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const r = rng(seed);
  g.fillStyle = 'rgb(236,236,236)';
  g.fillRect(0, 0, size, size);
  // soft mottling (large blotches)
  for (let i = 0; i < 60; i++) {
    const x = r() * size, y = r() * size, rad = 60 + r() * 220;
    const dark = r() < 0.5;
    for (const [ox, oy] of wraps(x, y, rad, size)) {
      const gr = g.createRadialGradient(ox, oy, 0, ox, oy, rad);
      const a = 0.007 + r() * 0.009;
      gr.addColorStop(0, dark ? `rgba(200,200,200,${a})` : `rgba(255,255,255,${a})`);
      gr.addColorStop(1, dark ? 'rgba(200,200,200,0)' : 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(ox - rad, oy - rad, rad * 2, rad * 2);
    }
  }
  // fine tooth
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (r() + r() + r() - 1.5) * 22;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  // fibres
  g.lineCap = 'round';
  for (let i = 0; i < 5200; i++) {
    const x = r() * size, y = r() * size;
    const len = 5 + r() * 26, a = r() * Math.PI * 2, bend = (r() - 0.5) * 0.9;
    const light = r() < 0.6;
    g.strokeStyle = light ? `rgba(255,255,255,${0.1 + r() * 0.22})` : `rgba(150,150,150,${0.08 + r() * 0.16})`;
    g.lineWidth = 0.5 + r() * 0.9;
    for (const [ox, oy] of wraps(x, y, len, size)) {
      g.beginPath();
      g.moveTo(ox, oy);
      g.quadraticCurveTo(
        ox + Math.cos(a + bend) * len * 0.5, oy + Math.sin(a + bend) * len * 0.5,
        ox + Math.cos(a) * len, oy + Math.sin(a) * len,
      );
      g.stroke();
    }
  }
  // specks
  for (let i = 0; i < 380; i++) {
    g.fillStyle = `rgba(120,120,120,${0.1 + r() * 0.25})`;
    g.beginPath();
    g.arc(r() * size, r() * size, 0.4 + r() * 1.1, 0, 7);
    g.fill();
  }
  return c;
}
function wraps(x, y, m, size) {
  const out = [[x, y]];
  if (x < m) out.push([x + size, y]);
  if (x > size - m) out.push([x - size, y]);
  if (y < m) out.push([x, y + size]);
  if (y > size - m) out.push([x, y - size]);
  return out;
}

export function grainCanvas() {
  if (!_grainCanvas) _grainCanvas = makeGrainCanvas();
  return _grainCanvas;
}
export function grainTexture(repeat = 0.22) {
  if (!_grain) {
    _grain = new THREE.CanvasTexture(grainCanvas());
    _grain.wrapS = _grain.wrapT = THREE.RepeatWrapping;
    _grain.colorSpace = THREE.NoColorSpace;
    _grain.anisotropy = 8;
    _grain.generateMipmaps = true;
    _grain.minFilter = THREE.LinearMipmapLinearFilter;
  }
  if (repeat === 0.22) { _grain.repeat.set(repeat, repeat); return _grain; }
  const t = _grain.clone();
  t.repeat.set(repeat, repeat);
  t.needsUpdate = true;
  return t;
}

// Matte paper. `color` is the sheet colour; grain modulates it and also bumps
// the surface so raking light picks up the tooth of the paper.
export function paperMat(color, o = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: col(color),
    map: o.plain ? null : grainTexture(o.repeat),
    bumpMap: o.plain ? null : grainTexture(o.repeat),
    bumpScale: o.bump ?? 0.6,
    roughness: o.rough ?? 0.96,
    metalness: 0,
    vertexColors: !!o.vertexColors,
    side: o.side ?? THREE.FrontSide,
    transparent: !!o.transparent,
    opacity: o.opacity ?? 1,
  });
  return m;
}

// lighter "core" colour seen on the cut edge of a sheet
export function edgeColor(color) {
  return col(color).lerp(col('#fffaf0'), 0.45);
}

export function shapeFromPoints(pts) {
  const s = new THREE.Shape();
  s.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
  s.closePath();
  return s;
}

// An extruded sheet of paper cut to `shape`, lying in XY at height z.
export function cutout(shape, o = {}) {
  const depth = o.depth ?? 0.05;
  const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: o.curveSegments ?? 18 });
  const color = o.color ?? PAL.cream;
  const face = o.mat ?? paperMat(color, o);
  const side = o.sideMat ?? paperMat(o.edge ?? edgeColor(color), { ...o, vertexColors: false });
  if (o.colorFn) {
    // vertical / custom gradient baked to vertex colours
    const pos = geo.attributes.position;
    const cols = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      o.colorFn(pos.getX(i), pos.getY(i), c);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    face.vertexColors = true;
    face.color.set('#ffffff');
    side.vertexColors = true;
    side.color.set('#ffffff').lerp(col('#fffaf0'), 0.0);
  }
  const mesh = new THREE.Mesh(geo, [face, side]);
  mesh.position.z = o.z ?? 0;
  mesh.castShadow = o.cast ?? true;
  mesh.receiveShadow = o.receive ?? true;
  return mesh;
}

// flat rectangle sheet centred at origin
export function sheet(w, h, o = {}) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath();
  return cutout(s, o);
}

export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// paper-cut cloud: upper envelope of a row of circles over a flat base
export function cloudShape(w, h, seed = 1) {
  const r = rng(seed);
  const n = 4 + Math.floor(r() * 2);
  const circles = [];
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n;
    const hump = Math.sin(u * Math.PI);
    circles.push({ x: (u - 0.5) * w * 0.82 + (r() - 0.5) * w * 0.05, y: 0, r: h * (0.38 + 0.55 * hump * (0.75 + r() * 0.3)) });
  }
  const pts = [];
  const N = 140;
  for (let i = 0; i <= N; i++) {
    const x = -w / 2 + (w * i) / N;
    let y = 0;
    for (const c of circles) {
      const dx = x - c.x;
      if (Math.abs(dx) < c.r) y = Math.max(y, c.y + Math.sqrt(c.r * c.r - dx * dx));
    }
    pts.push([x, y]);
  }
  // rounded underside
  const base = [];
  const br = h * 0.16;
  for (let i = 0; i <= 10; i++) {
    const a = -Math.PI / 2 + (Math.PI / 2) * (i / 10);
    base.push([w / 2 - br + Math.cos(a) * br, br * 0 - br + br + Math.sin(a) * br]);
  }
  const out = [];
  out.push([-w / 2 + br, -br]);
  out.push([w / 2 - br, -br]);
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (Math.PI / 2) * (i / 8); out.push([w / 2 - br + Math.cos(a) * br, Math.sin(a) * br]); }
  for (let i = N; i >= 0; i--) if (pts[i][1] > 0.001) out.push(pts[i]);
  for (let i = 0; i <= 8; i++) { const a = Math.PI + (Math.PI / 2) * (i / 8); out.push([-w / 2 + br + Math.cos(a) * br, Math.sin(a) * br]); }
  return shapeFromPoints(out);
}

// A canvas-backed texture helper (for printed marks on paper)
export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Directional key light with a shadow frustum that follows a focus point.
export function keyLight(scene, o = {}) {
  const light = new THREE.DirectionalLight(o.color ?? '#fff6e6', (o.intensity ?? 0.5) * Math.PI);
  const dir = new THREE.Vector3(...(o.dir ?? [-0.22, 0.32, 1])).normalize();
  light.castShadow = true;
  const size = o.mapSize ?? 4096;
  light.shadow.mapSize.set(size, size);
  const ext = o.extent ?? 14;
  const cam = light.shadow.camera;
  cam.left = -ext; cam.right = ext; cam.top = ext; cam.bottom = -ext;
  cam.near = 1; cam.far = o.far ?? 120;
  light.shadow.bias = o.bias ?? -0.0006;
  light.shadow.normalBias = o.normalBias ?? 0.012;
  light.shadow.radius = o.radius ?? 4;
  light.shadow.intensity = o.shadow ?? 0.5;
  scene.add(light, light.target);
  const dist = o.dist ?? 50;
  const texel = (ext * 2) / size;
  // basis for texel snapping (keeps shadow edges from crawling as it follows)
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(up, dir).normalize();
  const up2 = new THREE.Vector3().crossVectors(dir, right).normalize();
  const tmp = new THREE.Vector3();
  light.follow = (x, y, z) => {
    tmp.set(x, y, z);
    const a = Math.round(tmp.dot(right) / texel) * texel;
    const b = Math.round(tmp.dot(up2) / texel) * texel;
    const c = tmp.dot(dir);
    tmp.copy(right).multiplyScalar(a).addScaledVector(up2, b).addScaledVector(dir, c);
    light.target.position.copy(tmp);
    light.position.copy(tmp).addScaledVector(dir, dist);
    light.target.updateMatrixWorld();
    light.updateMatrixWorld();
  };
  light.follow(0, 0, 0);
  const amb = new THREE.HemisphereLight(o.sky ?? '#fff8ec', o.ground ?? '#d9cfc0', (o.ambient ?? 0.64) * Math.PI);
  scene.add(amb);
  return { light, amb, dir };
}
