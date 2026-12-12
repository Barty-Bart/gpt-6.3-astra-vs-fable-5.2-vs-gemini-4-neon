// The physical "architectural model" of the backend: every station, track, packet and logo.
// build() returns { scene, update(t, camera), anchors } — update is a pure function of time.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { Font } from 'three/addons/loaders/FontLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, prog, ease, bump, hit, win, rnd } from './util.js';

export const C = {
  bg: 0xf8eddc, floor: 0xece4d7, clay: 0xf4efe6, white: 0xfbf8f2, stone: 0xd3cabb, stoneDark: 0xa9a092,
  ink: 0x2f2b27, dark: 0x3d3833, rail: 0x514a43, bed: 0xddd4c5,
  terra: 0xd95a30, sage: 0x2f8f74, amber: 0xe3a02f,
};
const col = (h) => new THREE.Color(h);

// ---------- tiny geometry helpers ----------
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.88, metalness: 0, ...o });
const mesh = (geo, mat, cast = true, recv = true) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast; m.receiveShadow = recv;
  return m;
};
const rbox = (w, h, d, r, mat, seg = 4) => mesh(new RoundedBoxGeometry(w, h, d, seg, r), mat);
const cyl = (rt, rb, h, mat, seg = 72) => mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
// turned (lathe) disc with softly rounded top and bottom edges — catches a highlight like a real machined part
const disc = (rTop, rBot, h, mat, b = 0.05, seg = 96) => {
  const pts = [new THREE.Vector2(0, -h / 2)];
  for (let i = 0; i <= 5; i++) { const a = -Math.PI / 2 + (i / 5) * Math.PI / 2; pts.push(new THREE.Vector2(rBot - b + Math.cos(a) * b, -h / 2 + b + Math.sin(a) * b)); }
  for (let i = 0; i <= 5; i++) { const a = (i / 5) * Math.PI / 2; pts.push(new THREE.Vector2(rTop - b + Math.cos(a) * b, h / 2 - b + Math.sin(a) * b)); }
  pts.push(new THREE.Vector2(0, h / 2));
  return mesh(new THREE.LatheGeometry(pts, seg), mat);
};
const at = (m, x, y, z) => { m.position.set(x, y, z); return m; };

class Route {
  constructor(curve) { this.curve = curve; this.len = curve.getLength(); }
  at(u, out = new THREE.Vector3()) { return this.curve.getPointAt(clamp(u), out); }
}
// polyline with filleted corners
function poly(points, r = 0.9) {
  const P = points.map((p) => new THREE.Vector3(p[0], 0, p[1]));
  if (P.length === 2) return new Route(new THREE.LineCurve3(P[0], P[1]));
  const cp = new THREE.CurvePath();
  let prev = P[0];
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1], b = P[i], c = P[i + 1];
    const d1 = b.clone().sub(a).normalize(), d2 = c.clone().sub(b).normalize();
    const s = b.clone().addScaledVector(d1, -r), e = b.clone().addScaledVector(d2, r);
    cp.add(new THREE.LineCurve3(prev, s));
    cp.add(new THREE.QuadraticBezierCurve3(s, b, e));
    prev = e;
  }
  cp.add(new THREE.LineCurve3(prev, P[P.length - 1]));
  return new Route(cp);
}
function ribbonGeo(route, width, y) {
  const n = Math.max(2, Math.ceil(route.len * 16));
  const pos = [], nor = [], idx = [];
  const p = new THREE.Vector3(), tg = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    route.curve.getPointAt(u, p); route.curve.getTangentAt(u, tg);
    let nx = -tg.z, nz = tg.x; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    pos.push(p.x + nx * width / 2, y, p.z + nz * width / 2, p.x - nx * width / 2, y, p.z - nz * width / 2);
    nor.push(0, 1, 0, 0, 1, 0);
    if (i < n) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.userData.segs = n;
  return g;
}

function logoGeometry(d, size, depth) {
  const data = new SVGLoader().parse(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="${d}"/></svg>`);
  const shapes = data.paths.flatMap((p) => p.toShapes());
  const k = size / 24;
  const g = new THREE.ExtrudeGeometry(shapes, { depth: depth / k, bevelEnabled: false, curveSegments: 20 });
  g.translate(-12, -12, 0);
  g.rotateX(Math.PI);            // SVG y-down → y-up without mirroring (keeps winding correct)
  g.translate(0, 0, depth / k);
  g.scale(k, k, k);
  return g;
}

function textGeometry(font, text, size, depth, tracking = 0.06) {
  const geos = []; let x = 0; const s = size / font.data.resolution;
  for (const ch of text) {
    const gl = font.data.glyphs[ch];
    if (!gl) { x += size * 0.3; continue; }
    if (ch !== ' ') {
      const shapes = font.generateShapes(ch, size);
      if (shapes.length) {
        const g = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false, curveSegments: 8 });
        g.translate(x, 0, 0); geos.push(g);
      }
    }
    x += gl.ha * s + tracking * size;
  }
  const g = mergeGeometries(geos);
  g.userData.width = x - tracking * size;
  return g;
}

function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
  return t;
}
function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }

// =====================================================================================
export function build({ TL, logos, fontData }) {
  const ev = TL.ev;
  const scene = new THREE.Scene();
  scene.background = col(C.bg);
  scene.fog = new THREE.Fog(C.bg, 46, 150);
  const font = new Font(fontData);
  const updaters = [];
  const anchors = {};

  // ---------- floor: warm paper with a faint drafting grid ----------
  const gridTex = canvasTex(1024, 1024, (g, w) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, w);
    const u = w / 5;
    g.strokeStyle = 'rgba(120,96,64,0.115)'; g.lineWidth = 2;
    for (let i = 0; i <= 5; i++) { g.beginPath(); g.moveTo(i * u, 0); g.lineTo(i * u, w); g.moveTo(0, i * u); g.lineTo(w, i * u); g.stroke(); }
    g.strokeStyle = 'rgba(120,96,64,0.17)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.moveTo(0, 0); g.lineTo(0, w); g.stroke();
    g.beginPath(); g.moveTo(0, w); g.lineTo(w, w); g.moveTo(w, 0); g.lineTo(w, w); g.stroke();
  });
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.repeat.set(100, 100);
  const floor = mesh(new THREE.PlaneGeometry(500, 500), M(C.floor, { map: gridTex, roughness: 0.96 }), false, true);
  floor.rotation.x = -Math.PI / 2; floor.position.set(20, 0, 0);
  scene.add(floor);

  // ---------- routes ----------
  const X = { browser: 0, dns: 7, cdn: 12, lb: 18, api: 24.5, cacheX: 29.5, cacheZ: -3.6, db: 35.5, beltZ: 4.5 };
  const LANES = [-6.8, -3.4, 0];      // API servers: far (idle), middle (down), front (picked)
  const PHI = [0.8, 0.45, 0];           // angle of each lane leaving the load balancer
  const R = {
    r0: poly([[1.25, 0], [X.dns, 0]]),
    r1: poly([[X.dns, 0], [X.cdn, 0]]),
    r2: poly([[X.cdn, 0], [X.lb, 0]]),
    lanes: LANES.map((z, i) => {
      const phi = PHI[i];
      const s = new THREE.Vector3(X.lb + 1.3 * Math.cos(phi), 0, -1.3 * Math.sin(phi));
      const c1 = new THREE.Vector3(X.lb + 2.9 * Math.cos(phi), 0, -2.9 * Math.sin(phi));
      return new Route(new THREE.CubicBezierCurve3(s, c1, new THREE.Vector3(21.2, 0, z), new THREE.Vector3(23.5, 0, z)));
    }),
    laneB: poly([[X.lb, 0], [23.6, 0]]),
    a2c: poly([[25.4, 0], [X.cacheX, 0], [X.cacheX, -1.5]], 1.0),
    c2d: poly([[X.cacheX, -1.5], [X.cacheX, 0], [33.75, 0]], 1.0),
    d2a: poly([[33.75, 0], [25.4, 0]]),
    a2q: poly([[25.4, 0], [27.4, 0], [27.4, X.beltZ], [29.05, X.beltZ]], 0.9),
    resp: poly([[23.6, 0], [1.25, 0]]),
    dnsSpur: poly([[X.dns, 0], [X.dns, -0.85]]),
    cdnSpur: poly([[X.cdn, 0], [X.cdn, -1.45]]),
  };
  const trackMat = M(C.rail, { roughness: 0.7 });
  const bedMat = M(C.bed, { roughness: 0.95 });
  const addTrack = (route, w = 0.11) => {
    scene.add(mesh(ribbonGeo(route, 0.44, 0.006), bedMat, false, true));
    scene.add(mesh(ribbonGeo(route, w, 0.012), trackMat, false, true));
  };
  [R.r0, R.r1, R.r2, ...R.lanes, R.a2c, R.c2d, R.d2a, R.a2q, R.dnsSpur, R.cdnSpur].forEach((r) => addTrack(r));
  // painted trail that follows the packets
  const trail = (route, color, y = 0.019) => {
    const m = mesh(ribbonGeo(route, 0.15, y), M(color, { roughness: 0.6, emissive: color, emissiveIntensity: 0.25 }), false, true);
    m.geometry.setDrawRange(0, 0); scene.add(m);
    return (p) => m.geometry.setDrawRange(0, Math.round(clamp(p) * m.geometry.userData.segs) * 6);
  };
  const paint = {
    r0: trail(R.r0, C.terra), r1: trail(R.r1, C.terra), r2: trail(R.r2, C.terra), laneB: trail(R.lanes[2], C.terra),
    a2c: trail(R.a2c, C.terra), c2d: trail(R.c2d, C.terra), a2q: trail(R.a2q, C.terra), resp: trail(R.resp, C.sage, 0.024),
    d2a: trail(R.d2a, C.sage, 0.024),
  };
  // inlaid stop rings
  const pad = (x, z, r = 0.42) => {
    const m = mesh(new THREE.RingGeometry(r - 0.07, r, 64), trackMat, false, true);
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.013, z); scene.add(m);
    const d = mesh(new THREE.CircleGeometry(r - 0.07, 64), bedMat, false, true);
    d.rotation.x = -Math.PI / 2; d.position.set(x, 0.0125, z); scene.add(d);
  };
  pad(X.dns, 0); pad(X.cdn, 0); pad(X.cacheX, -1.5, 0.36); pad(33.75, 0, 0.36); pad(1.25, 0, 0.3);

  // ---------- shared: brand medallions (lollipop signs that always face the lens) ----------
  const medallions = [];
  function medallion(key, x, z, h = 1.3, s = 1) {
    const g = new THREE.Group(); g.position.set(x, 0, z);
    g.add(at(cyl(0.035, 0.035, h, M(C.dark), 16), 0, h / 2, 0));
    g.add(at(cyl(0.16, 0.2, 0.05, M(C.stone), 32), 0, 0.025, 0));
    const head = new THREE.Group(); head.position.y = h + 0.56 * s;
    const disc = cyl(0.62 * s, 0.62 * s, 0.1, M(C.white, { roughness: 0.8 })); disc.rotation.x = Math.PI / 2; head.add(disc);
    const rim = mesh(new THREE.TorusGeometry(0.62 * s, 0.022, 12, 72), M(C.stone)); rim.position.z = 0.05; head.add(rim);
    const lg = mesh(logoGeometry(logos[key].path, 0.74 * s, 0.05), M(logos[key].hex, { roughness: 0.62 }));
    lg.position.z = 0.05; head.add(lg);
    g.add(head); scene.add(g); medallions.push(g);
    return g;
  }

  // ---------- shared: standing 3D lettering ----------
  const labelMat = M(C.ink, { roughness: 0.8 });
  const labels = [];
  function label(text, x, z, size = 0.37) {
    const m = mesh(textGeometry(font, text, size, 0.1), labelMat);
    m.rotation.x = -0.32; m.position.set(x, 0.0, z);
    scene.add(m); labels.push(m); return m;
  }
  // the lettering is sized for the close shots; in the final wide shot it would be unreadably small, so it folds away
  updaters.push((t) => {
    labels.forEach((m, i) => {
      const s = 1 - ease.inOut(prog(t, ev.outro - 1.0 + i * 0.03, ev.outro - 0.45 + i * 0.03));
      m.visible = s > 0.01; m.scale.set(1, Math.max(0.001, s), 1);
    });
  });

  // ---------- shared: pulse rings on the floor ----------
  const ringGeo = new THREE.RingGeometry(0.86, 1.0, 96);
  const pulses = [];
  function pulse(t0, x, z, color = C.terra, y = 0.03, size = 1.5, dur = 0.8) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.visible = false; scene.add(m);
    pulses.push({ m, t0, size, dur });
  }

  // =========================== 0. BROWSER ===========================
  const browser = new THREE.Group(); scene.add(browser);
  {
    const head = new THREE.Group(); head.position.set(0, 2.92, 0); head.rotation.x = -0.085; browser.add(head);
    head.add(rbox(5.56, 3.62, 0.26, 0.1, M(C.clay)));
    const SW = 1600, SH = 992;
    const cv = document.createElement('canvas'); cv.width = SW; cv.height = SH;
    const g = cv.getContext('2d');
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 16;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 3.162), new THREE.MeshBasicMaterial({ map: tex }));
    scr.position.z = 0.1315; head.add(scr);
    browser.add(at(rbox(0.6, 1.3, 0.2, 0.06, M(C.clay)), 0, 0.72, -0.24));
    browser.add(at(rbox(2.3, 0.14, 1.45, 0.06, M(C.stone)), 0, 0.07, -0.12));
    // 3D cursor
    const cs = new THREE.Shape();
    [[0, 0], [0, -1.0], [0.25, -0.77], [0.43, -1.19], [0.6, -1.11], [0.42, -0.7], [0.75, -0.7]].forEach(([x, y], i) => (i ? cs.lineTo(x, y) : cs.moveTo(x, y)));
    cs.closePath();
    const cursor = new THREE.Group();
    const cg = new THREE.ExtrudeGeometry(cs, { depth: 0.1, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3 });
    const c1 = mesh(cg, M(C.ink, { roughness: 0.6 })); c1.scale.setScalar(0.46);
    const cg2 = new THREE.ExtrudeGeometry(cs, { depth: 0.04, bevelEnabled: true, bevelSize: 0.11, bevelThickness: 0.01, bevelSegments: 2 });
    const c2 = mesh(cg2, M(C.white, { roughness: 0.7 })); c2.scale.setScalar(0.46); c2.position.z = -0.012;
    cursor.add(c1, c2); head.add(cursor);

    const BTN = { x: 800, y: 640, w: 690, h: 150 };
    const toLocal = (px, py) => [(px / SW - 0.5) * 5.1, (0.5 - py / SH) * 3.162];
    const [bx, by] = toLocal(BTN.x + BTN.w * 0.62, BTN.y + BTN.h * 0.56);
    anchors.browserTop = new THREE.Vector3(0, 4.9, 0);

    const draw = (t) => {
      const pressed = bump(t, ev.click - 0.05, 0.3);
      const loading = t >= ev.click + 0.12 && t < ev.screen_update;
      const done = ease.out(prog(t, ev.screen_update, ev.screen_update + 0.4));
      g.fillStyle = '#FBF8F2'; g.fillRect(0, 0, SW, SH);
      // browser chrome
      g.fillStyle = '#EEE7DA'; g.fillRect(0, 0, SW, 104);
      ['#D9CFC0', '#D9CFC0', '#D9CFC0'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(56 + i * 44, 52, 14, 0, 7); g.fill(); });
      g.fillStyle = '#FBF8F2'; rr(g, 210, 24, 980, 56, 28); g.fill();
      g.fillStyle = '#6F685E'; g.font = "500 30px 'JBMono'"; g.textBaseline = 'middle'; g.textAlign = 'left';
      g.fillText('shop.example/checkout', 246, 54);
      // loading bar
      if (loading) {
        const p = 1 - Math.exp(-(t - ev.click) * 0.16);
        g.fillStyle = '#D95A30'; g.fillRect(0, 100, SW * (0.12 + 0.86 * p), 7);
      } else if (done > 0 && done < 1) { g.globalAlpha = 1 - done; g.fillStyle = '#2F8F74'; g.fillRect(0, 100, SW, 7); g.globalAlpha = 1; }
      // product card
      g.fillStyle = '#EFE7DA'; rr(g, 92, 176, 610, 716, 40); g.fill();
      g.save(); g.translate(397, 560);
      g.fillStyle = '#D8CDBB'; g.beginPath(); g.ellipse(0, 236, 190, 26, 0, 0, 7); g.fill();
      g.strokeStyle = '#2F2B27'; g.lineWidth = 16; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 226); g.lineTo(0, -70); g.stroke();
      g.fillStyle = '#2F2B27'; rr(g, -92, 206, 184, 30, 15); g.fill();
      g.fillStyle = '#D95A30'; g.beginPath(); g.moveTo(-88, -250); g.lineTo(88, -250); g.lineTo(168, -52); g.lineTo(-168, -52); g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.16)'; g.beginPath(); g.moveTo(-88, -250); g.lineTo(-30, -250); g.lineTo(-62, -52); g.lineTo(-168, -52); g.closePath(); g.fill();
      g.restore();
      // copy
      g.fillStyle = '#9A9186'; g.font = "500 27px 'JBMono'"; g.fillText('STUDIO SERIES', 802, 232);
      g.fillStyle = '#2F2B27'; g.font = "700 112px 'Bricolage'"; g.fillText('Desk Lamp', 796, 336);
      g.font = "500 62px 'Bricolage'"; g.fillStyle = '#5E574E'; g.fillText('$89.00', 800, 452);
      g.fillStyle = '#E6DED0'; g.fillRect(800, 528, 690, 4);
      g.fillStyle = '#9A9186'; g.font = "500 30px 'Bricolage'"; g.fillText('Free delivery · In stock', 800, 580);
      // button
      const s = 1 - 0.045 * pressed;
      g.save(); g.translate(BTN.x + BTN.w / 2, BTN.y + BTN.h / 2); g.scale(s, s);
      const base = col(0xd95a30).lerp(col(0xb9461f), pressed).lerp(col(0x2f8f74), done);
      g.fillStyle = '#' + base.getHexString(); rr(g, -BTN.w / 2, -BTN.h / 2, BTN.w, BTN.h, 75); g.fill();
      g.fillStyle = '#FFFFFF'; g.textAlign = 'center'; g.font = "700 62px 'Bricolage'";
      if (done > 0.01) {
        g.globalAlpha = done;
        g.fillText('Order confirmed', 48, 4);
        g.strokeStyle = '#fff'; g.lineWidth = 12; g.lineCap = 'round'; g.lineJoin = 'round';
        g.beginPath(); g.moveTo(-286, 4); g.lineTo(-262, 28); g.lineTo(-218, -22); g.stroke();
        g.globalAlpha = 1;
      } else if (loading) {
        g.fillText('Placing order', 40, 4);
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 10; g.beginPath(); g.arc(-222, 2, 26, 0, 7); g.stroke();
        g.strokeStyle = '#fff'; g.lineCap = 'round'; g.beginPath(); g.arc(-222, 2, 26, t * 7, t * 7 + 1.6); g.stroke();
      } else g.fillText('Buy now', 0, 4);
      g.restore(); g.textAlign = 'left';
      // click ripple
      const rp = prog(t, ev.click, ev.click + 0.55);
      if (rp > 0 && rp < 1) {
        g.strokeStyle = `rgba(255,255,255,${0.9 * (1 - rp)})`; g.lineWidth = 10 * (1 - rp) + 2;
        g.beginPath(); g.arc(BTN.x + BTN.w * 0.62, BTN.y + BTN.h * 0.56, 20 + 150 * ease.out(rp), 0, 7); g.stroke();
      }
      if (done > 0.01) {
        g.globalAlpha = done; g.fillStyle = '#2F8F74'; g.font = "500 34px 'Bricolage'";
        g.fillText('Receipt is on its way to your inbox', 804, 846 + (1 - done) * 16); g.globalAlpha = 1;
        const fl = hit(t, ev.screen_update, 5) * 0.5;
        if (fl > 0.01) { g.fillStyle = `rgba(255,255,255,${fl})`; g.fillRect(0, 104, SW, SH); }
      }
      tex.needsUpdate = true;
    };
    updaters.push((t) => {
      draw(t);
      const p = ease.inOut(prog(t, 0.12, ev.click - 0.1));
      const drift = ease.inOut(prog(t, ev.click + 0.5, ev.click + 1.6));
      const press = bump(t, ev.click - 0.06, 0.26);
      cursor.position.set(lerp(-0.5, bx, p) + drift * 0.9, lerp(-1.25, by, p) - drift * 0.5 + Math.sin(p * Math.PI) * 0.22, 0.24 - press * 0.09);
      cursor.scale.setScalar(1 - press * 0.12);
      cursor.rotation.z = lerp(0.25, 0, p);
    });
  }
  label('BROWSER', -2.75, 2.5);

  // =========================== 1. DNS ===========================
  const dns = new THREE.Group(); dns.position.set(X.dns, 0, -1.4); scene.add(dns);
  {
    dns.add(at(disc(0.52, 0.6, 0.16, M(C.stone), 0.04), 0, 0.08, 0));
    dns.add(at(cyl(0.065, 0.065, 3.3, M(C.dark), 24), 0, 1.65 + 0.1, 0));
    dns.add(at(mesh(new THREE.SphereGeometry(0.12, 32, 16), M(C.dark)), 0, 3.45, 0));
    const sh = new THREE.Shape();
    [[-0.22, -0.21], [1.1, -0.21], [1.38, 0], [1.1, 0.21], [-0.22, 0.21]].forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
    sh.closePath();
    const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 });
    sg.translate(0, 0, -0.035);
    const cfg = [{ y: 3.0, a0: 2.3, turns: 3, a1: 0 }, { y: 2.48, a0: -0.9, turns: -2, a1: 2.45 }, { y: 1.96, a0: 0.7, turns: 2, a1: -2.2 }];
    const signs = cfg.map((c) => { const m = mesh(sg, M(C.white)); m.position.y = c.y; dns.add(m); return m; });
    updaters.push((t) => {
      const p = prog(t, ev.dns_arrive + 0.05, ev.dns_resolve);
      const settle = ease.spring(prog(t, ev.dns_resolve, ev.dns_resolve + 0.7) * 0.7, 7, 16);
      cfg.forEach((c, i) => {
        const spun = c.a0 + (c.a1 + c.turns * Math.PI * 2 - c.a0) * ease.inOut(p);
        signs[i].rotation.y = spun + (t >= ev.dns_resolve ? (1 - settle) * 0.22 * (i ? -1 : 1) : 0);
      });
      const on = ease.out(prog(t, ev.dns_resolve - 0.05, ev.dns_resolve + 0.25));
      signs[0].material.color.copy(col(C.white)).lerp(col(C.terra), on);
      signs[0].scale.setScalar(1 + 0.12 * hit(t, ev.dns_resolve, 5));
    });
    anchors.dns = new THREE.Vector3(X.dns + 0.5, 3.85, -1.4);
  }
  label('DNS', X.dns - 0.6, 1.55);

  // =========================== 2. CDN EDGE ===========================
  const cdn = new THREE.Group(); cdn.position.set(X.cdn, 0, -2.6); scene.add(cdn);
  const chips = [];
  {
    cdn.add(at(disc(0.95, 1.12, 0.42, M(C.stone), 0.07), 0, 0.21, 0));
    cdn.add(at(cyl(0.13, 0.22, 0.8, M(C.stoneDark), 32), 0, 0.8, 0));
    const tilt = new THREE.Group(); tilt.position.y = 2.62; tilt.rotation.z = 0.36; cdn.add(tilt);
    const spin = new THREE.Group(); tilt.add(spin);
    const Rg = 1.42;
    spin.add(mesh(new THREE.SphereGeometry(Rg, 96, 64), M(C.clay)));
    const lineMat = M(0x8a8175, { roughness: 0.7 });
    const ring = (r, y, rx, ry) => { const m = mesh(new THREE.TorusGeometry(r, 0.014, 8, 128), lineMat, false, false); m.position.y = y; m.rotation.set(rx, ry, 0); spin.add(m); };
    ring(Rg + 0.003, 0, Math.PI / 2, 0);
    [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((a) => ring(Rg + 0.003, 0, 0, a));
    [35, -35, 62, -62].forEach((d) => { const a = (d * Math.PI) / 180; ring((Rg + 0.003) * Math.cos(a), Rg * Math.sin(a), Math.PI / 2, 0); });
    const studMat = M(C.sage, { roughness: 0.6, emissive: C.sage, emissiveIntensity: 0.2 });
    for (let i = 0; i < 11; i++) {
      const la = (rnd(i * 3 + 1) - 0.5) * 2.2, lo = rnd(i * 3 + 2) * Math.PI * 2;
      const m = mesh(new THREE.SphereGeometry(0.075, 16, 12), studMat);
      m.position.set(Rg * Math.cos(la) * Math.cos(lo), Rg * Math.sin(la), Rg * Math.cos(la) * Math.sin(lo)); spin.add(m);
    }
    // "your nearest edge": a fixed pin on the browser-facing side
    const dir = new THREE.Vector3(-0.66, 0.12, 0.74).normalize();
    const pinMat = M(C.terra, { roughness: 0.5, emissive: C.terra, emissiveIntensity: 0.3 });
    const pin = mesh(new THREE.SphereGeometry(0.15, 32, 16), pinMat);
    pin.position.copy(dir).multiplyScalar(Rg + 0.04).add(new THREE.Vector3(0, 2.62, 0)); cdn.add(pin);
    const pinWorld = pin.position.clone().add(cdn.position);
    anchors.cdn = new THREE.Vector3(X.cdn, 4.45, -2.6);
    // static-file chips fly back to the browser
    const names = [['CSS', C.amber, '#2F2B27'], ['JS', C.white, '#2F2B27'], ['IMG', C.sage, '#FFFFFF']];
    names.forEach(([txt, c, fg], i) => {
      const gch = new THREE.Group();
      gch.add(rbox(0.86, 0.86, 0.1, 0.07, M(c, { roughness: 0.7 })));
      const lt = canvasTex(256, 256, (g) => { g.fillStyle = fg; g.font = "700 96px 'JBMono'"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 136); });
      const lp = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), new THREE.MeshBasicMaterial({ map: lt, transparent: true }));
      lp.position.z = 0.052; gch.add(lp);
      gch.visible = false; scene.add(gch); chips.push(gch);
    });
    const from = pinWorld, to = new THREE.Vector3(0.4, 3.0, 0.4);
    updaters.push((t, cam) => {
      spin.rotation.y = t * 0.3;
      const a = hit(t, ev.cdn_arrive, 3);
      pin.scale.setScalar(1 + 0.7 * a + 0.12 * Math.sin(t * 5) * win(t, ev.cdn_arrive, ev.cdn_leave, 0.3, 0.3));
      tilt.scale.setScalar(1 + 0.035 * hit(t, ev.cdn_arrive, 6));
      chips.forEach((gch, i) => {
        const t0 = ev.cdn_files + i * 0.26, d = 1.25;
        const p = prog(t, t0, t0 + d);
        gch.visible = p > 0 && p < 1;
        if (!gch.visible) return;
        const e = ease.inOutQuad(p);
        gch.position.lerpVectors(from, to, e);
        gch.position.y += Math.sin(e * Math.PI) * 0.5;
        gch.position.z += Math.sin(e * Math.PI) * (2.6 + i * 0.7);
        const s = ease.outBack(prog(p, 0, 0.18)) * (1 - ease.in(prog(p, 0.86, 1)));
        gch.scale.setScalar(Math.max(0.001, s));
        gch.lookAt(cam.position); gch.rotateZ(Math.sin(p * 5 + i) * 0.25);
      });
    });
  }
  medallion('cloudflare', X.cdn + 2.05, -0.95, 1.2);
  label('CDN EDGE', X.cdn - 1.2, 1.55);

  // =========================== 3. LOAD BALANCER ===========================
  const lb = new THREE.Group(); lb.position.set(X.lb, 0, 0); scene.add(lb);
  {
    lb.add(at(disc(1.25, 1.33, 0.3, M(C.stone), 0.06), 0, 0.15, 0));
    lb.add(at(cyl(1.08, 1.08, 0.04, M(C.clay)), 0, 0.31, 0));
    const railMat = M(C.dark, { roughness: 0.7 });
    // fixed entry rails
    [-0.21, 0.21].forEach((z) => lb.add(at(rbox(0.85, 0.1, 0.06, 0.025, railMat), -0.72, 0.38, z)));
    const arm = new THREE.Group(); arm.position.y = 0.33; lb.add(arm);
    [-0.21, 0.21].forEach((z) => arm.add(at(rbox(1.3, 0.1, 0.06, 0.025, railMat), 0.52, 0.05, z)));
    const tipMat = M(C.terra, { roughness: 0.6, emissive: C.terra, emissiveIntensity: 0.25 });
    [-0.21, 0.21].forEach((z) => arm.add(at(rbox(0.16, 0.13, 0.09, 0.03, tipMat), 1.14, 0.06, z)));
    updaters.push((t) => {
      const jig = Math.sin((t - (ev.lb_arrive + 0.12)) * 38) * 0.07 * hit(t, ev.lb_arrive + 0.12, 7) * (t > ev.lb_arrive + 0.12 ? 1 : 0);
      const sw = ease.spring(prog(t, ev.lb_swing, ev.lb_pick + 0.35) * 0.95, 6.5, 13);
      // closing shot: traffic keeps arriving, so the switch keeps alternating between the two healthy servers
      const T0 = ev.outro - 0.3, n = Math.floor(Math.max(0, t - T0) / 0.62), f = (Math.max(0, t - T0) % 0.62) / 0.62;
      const tgt = (k) => (k % 2 ? PHI[0] : 0);
      const live = t > T0 ? lerp(tgt(n), tgt(n + 1), ease.spring(f * 1.1, 6.5, 13)) : 0;
      arm.rotation.y = PHI[1] * (1 - sw) + jig + live;
    });
    anchors.lb = new THREE.Vector3(X.lb, 1.5, 0);
  }
  medallion('nginx', X.lb - 0.2, -2.25, 1.25);
  label('LOAD BALANCER', X.lb - 2.3, 2.3);

  // =========================== 4. API SERVERS ===========================
  const servers = [];
  LANES.forEach((z, i) => {
    const down = i === 1, active = i === 2;
    const g = new THREE.Group(); g.position.set(X.api, 0, z); scene.add(g);
    g.add(at(rbox(2.45, 0.12, 2.45, 0.05, M(C.stone)), 0, 0.06, 0));
    const body = new THREE.Group(); body.position.y = 0.12; g.add(body);
    const shell = rbox(2.0, 3.0, 2.0, 0.1, M(down ? 0xd9d1c4 : C.clay)); shell.position.y = 1.5; body.add(shell);
    const slotMat = M(C.dark, { roughness: 0.75 });
    const bars = [], leds = [];
    for (let k = 0; k < 5; k++) {
      const y = 0.72 + k * 0.48;
      body.add(at(rbox(1.56, 0.2, 0.05, 0.022, slotMat), 0, y, 1.0));
      const bm = M(down ? C.stoneDark : C.terra, { roughness: 0.6, emissive: down ? 0x000000 : C.terra, emissiveIntensity: 0.3 });
      const bar = rbox(1.0, 0.075, 0.03, 0.012, bm); bar.geometry.translate(0.5, 0, 0); bar.position.set(-0.66, y, 1.025); bar.scale.x = 0.001; body.add(bar);
      const lm = M(down ? C.amber : C.sage, { roughness: 0.5, emissive: down ? C.amber : C.sage, emissiveIntensity: 0.5 });
      const led = mesh(new THREE.SphereGeometry(0.045, 16, 12), lm, false, false); led.position.set(0.62, y, 1.03); body.add(led);
      bars.push(bar); leds.push(led);
    }
    // tunnel portals where the track enters / leaves
    [-1, 1].forEach((sx) => body.add(at(rbox(0.05, 0.52, 0.6, 0.02, slotMat), sx * 1.0, 0.29, 0)));
    // docker whale embossed on the roof — these servers are containers
    const whale = mesh(logoGeometry(logos.docker.path, 1.25, 0.035), M(logos.docker.hex, { roughness: 0.65 }));
    whale.rotation.x = -Math.PI / 2; whale.position.set(-0.05, 3.0, 0.05); body.add(whale);
    const status = mesh(new THREE.SphereGeometry(0.11, 24, 16), M(down ? C.amber : C.sage, { roughness: 0.4, emissive: down ? C.amber : C.sage, emissiveIntensity: 0.6 }));
    status.position.set(0.74, 3.03, 0.74); body.add(status);
    servers.push({ g, body, bars, leds, status, down });
  });
  updaters.push((t) => {
    servers.forEach((s, i) => {
      if (s.down) {
        const bl = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t * 6));
        s.status.material.emissiveIntensity = 0.9 * bl; s.leds.forEach((l) => (l.material.emissiveIntensity = 0.5 * bl));
        return;
      }
      const hum = prog(t, ev.outro - 0.3, ev.outro + 0.4);          // everything is working again in the closing shot
      const busy = Math.max(i === 2 ? win(t, ev.api_arrive, ev.resp_leave + 0.3, 0.2, 0.5) : 0, hum);
      const logic = i === 2 ? win(t, ev.api_arrive + 0.1, ev.q1_leave + 0.4, 0.2, 0.5) : 0;
      s.bars.forEach((b, k) => {
        const run = 0.5 + 0.5 * Math.sin(t * (3.1 + k * 0.9) + k * 1.7);
        const seq = ease.out(prog(t, ev.api_arrive + 0.15 + k * 0.18, ev.api_arrive + 0.6 + k * 0.18));
        const v = Math.max(i === 2 ? busy * seq * (0.35 + 0.65 * (logic > 0.02 ? run : 0.25 + 0.5 * run)) : 0.12 + 0.1 * run, hum * (0.3 + 0.6 * run));
        b.scale.x = Math.max(0.001, v);
      });
      s.leds.forEach((l, k) => (l.material.emissiveIntensity = 0.35 + (busy > 0.1 ? 0.9 * (Math.sin(t * 17 + k * 2.1) > 0 ? 1 : 0.2) : 0.15)));
      const sq = i === 2 ? hit(t, ev.api_arrive, 7) * Math.sin((t - ev.api_arrive) * 26) : 0;
      s.body.scale.set(1 + 0.03 * sq, 1 - 0.035 * sq, 1 + 0.03 * sq);
    });
  });
  anchors.srvA = new THREE.Vector3(X.api, 3.4, LANES[1]);
  anchors.srvB = new THREE.Vector3(X.api, 3.4, LANES[2]);
  medallion('node', X.api - 2.25, 2.15, 1.15);
  label('API SERVERS', X.api - 1.1, 2.45);

  // =========================== 5. CACHE ===========================
  const cache = new THREE.Group(); cache.position.set(X.cacheX, 0, X.cacheZ); cache.rotation.y = Math.PI / 4; scene.add(cache);
  {
    const stack = new THREE.Group(); cache.add(stack);
    const slabMat = M(C.clay);
    [0.26, 0.78, 1.3].forEach((y) => stack.add(at(rbox(2.5, 0.42, 2.5, 0.09, slabMat), 0, y, 0)));
    [0.52, 1.04].forEach((y) => stack.add(at(rbox(2.2, 0.12, 2.2, 0.02, M(C.stoneDark)), 0, y, 0)));
    const top = 1.51, cells = [];
    for (let ix = 0; ix < 3; ix++) for (let iz = 0; iz < 3; iz++) {
      const k = ix * 3 + iz;
      const isMiss = ix === 1 && iz === 2, isHit = ix === 0 && iz === 2;
      const m = rbox(0.5, 0.3, 0.5, 0.06, M(isMiss ? C.sage : (k % 2 ? C.stone : C.white), { roughness: 0.75 }));
      m.position.set((ix - 1) * 0.74, top + 0.15, (iz - 1) * 0.74); stack.add(m);
      cells.push({ m, k, isMiss, isHit, x: m.position.x, z: m.position.z });
    }
    // empty-slot outline for the miss
    const frame = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.3, 4, 1), new THREE.MeshBasicMaterial({ color: C.amber, transparent: true, opacity: 0, depthWrite: false }));
    frame.rotation.x = -Math.PI / 2; frame.rotation.z = Math.PI / 4; frame.position.set(0, top + 0.012, 0.74); frame.scale.setScalar(1.18); stack.add(frame);
    const order = [2, 5, 1, 8, 4, 0, 7, 3, 6];
    updaters.push((t) => {
      cells.forEach((c) => {
        const oi = order.indexOf(c.k);
        let lift = 0.12 * (bump(t, ev.q1_arrive + 0.05 + oi * 0.06, 0.3) + bump(t, ev.q2_arrive + 0.02 + oi * 0.035, 0.24));
        c.m.visible = true; c.m.scale.setScalar(1);
        if (c.isHit) {
          const up = ease.outBack(prog(t, ev.hit, ev.hit + 0.3)) * (1 - ease.inOut(prog(t, ev.q1_back, ev.q1_back + 0.5)));
          lift += 0.55 * up;
          const glow = prog(t, ev.hit - 0.02, ev.hit + 0.15) * (1 - prog(t, ev.q1_back + 0.2, ev.q1_back + 0.9));
          c.m.material.color.copy(col(C.white)).lerp(col(C.sage), glow);
          c.m.material.emissive.copy(col(C.sage)); c.m.material.emissiveIntensity = 0.35 * glow;
        }
        if (c.isMiss) {
          const p = prog(t, ev.cache_fill - 0.3, ev.cache_fill + 0.1);
          c.m.visible = p > 0;
          const drop = t < ev.cache_fill ? (1 - ease.in(prog(t, ev.cache_fill - 0.3, ev.cache_fill))) * 1.5
            : Math.abs(Math.sin((t - ev.cache_fill) * 13)) * 0.22 * Math.exp(-(t - ev.cache_fill) * 7);
          lift = drop;
          c.m.material.emissive.copy(col(C.sage)); c.m.material.emissiveIntensity = 0.3 * hit(t, ev.cache_fill, 2.5);
        }
        c.m.position.y = top + 0.15 + lift;
      });
      const blink = t >= ev.miss && t < ev.cache_fill - 0.3 ? (0.35 + 0.65 * Math.abs(Math.sin((t - ev.miss) * 5.2))) * prog(t, ev.miss, ev.miss + 0.1) * (1 - prog(t, ev.cache_fill - 0.6, ev.cache_fill - 0.3)) : 0;
      frame.material.opacity = blink; frame.visible = blink > 0.01;
      const shake = t > ev.miss ? Math.sin((t - ev.miss) * 42) * 0.055 * Math.exp(-(t - ev.miss) * 6) : 0;
      stack.position.x = shake; stack.position.z = -shake;
      const sq = hit(t, ev.hit, 8) * 0.03 + hit(t, ev.cache_fill, 8) * 0.03;
      stack.scale.set(1 + sq, 1 - sq, 1 + sq);
    });
    anchors.cache = new THREE.Vector3(X.cacheX, 3.05, X.cacheZ);
    anchors.cacheLow = new THREE.Vector3(X.cacheX, 2.6, X.cacheZ);
  }
  medallion('redis', X.cacheX - 2.75, X.cacheZ + 0.2, 1.25);
  label('CACHE', X.cacheX - 2.35, -0.78);

  // =========================== 6. DATABASE ===========================
  const db = new THREE.Group(); db.position.set(X.db, 0, 0); scene.add(db);
  {
    db.add(at(disc(1.72, 1.78, 0.1, M(C.stone), 0.035), 0, 0.05, 0));
    const discs = [];
    const notch = new THREE.BoxGeometry(0.035, 0.34, 0.05);
    for (let i = 0; i < 3; i++) {
      const d = new THREE.Group(); d.position.y = 0.1 + 0.38 + i * 0.86; db.add(d);
      d.add(disc(1.5, 1.5, 0.76, M(C.clay), 0.07, 128));
      const ng = [];
      for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2; const g = notch.clone(); g.rotateY(-a); g.translate(Math.cos(a) * 1.5, 0, Math.sin(a) * 1.5); ng.push(g); }
      d.add(mesh(mergeGeometries(ng), M(C.stoneDark), false, true));
      discs.push(d);
      if (i < 2) db.add(at(cyl(1.36, 1.36, 0.1, M(C.stoneDark)), 0, 0.1 + 0.76 + i * 0.86 + 0.05, 0));
    }
    db.add(at(cyl(1.3, 1.3, 0.03, M(C.white)), 0, 0.1 + 0.76 * 3 + 0.2 + 0.012, 0));
    const rowMat = M(C.terra, { roughness: 0.55, emissive: C.terra, emissiveIntensity: 0.2 });
    const row = rbox(0.12, 0.44, 0.62, 0.04, rowMat); row.position.set(1.5, 0, 0); discs[1].add(row);
    const A1 = Math.PI - 0.62;       // final angle of the row: faces the incoming track / camera
    const fin = [0.8, -A1, -1.1], turns = [1, -2, 1.5], a0 = [0, -A1 + 2.1, 0];
    updaters.push((t) => {
      const p = ease.inOut(prog(t, ev.db_arrive + 0.05, ev.db_found));
      discs.forEach((d, i) => {
        d.rotation.y = lerp(a0[i] + turns[i] * Math.PI * 2, fin[i], p) + Math.sin(t * 0.4 + i) * 0.02;
        d.position.x = 0; d.position.z = 0;
      });
      const out = ease.spring(prog(t, ev.db_found, ev.db_found + 0.6) * 0.8, 6, 14) * (1 - ease.inOut(prog(t, ev.db_back, ev.db_back + 0.6)));
      discs[1].position.set(Math.cos(Math.PI - 0.62) * 0.22 * out, discs[1].position.y, Math.sin(Math.PI - 0.62) * 0.22 * out);
      const g = prog(t, ev.db_found - 0.05, ev.db_found + 0.15);
      rowMat.color.copy(col(C.terra)).lerp(col(C.sage), g); rowMat.emissive.copy(rowMat.color);
      rowMat.emissiveIntensity = 0.2 + 0.5 * hit(t, ev.db_found, 2);
      const sq = hit(t, ev.db_arrive, 8) * 0.025;
      db.scale.set(1 + sq, 1 - sq, 1 + sq);
    });
    anchors.db = new THREE.Vector3(X.db, 3.55, 0);
  }
  medallion('postgres', X.db + 2.0, 1.75, 1.25);
  label('DATABASE', X.db - 1.55, 2.3);

  // =========================== 7. QUEUE + WORKER ===========================
  const BZ = X.beltZ, BX0 = 29.0, BX1 = 36.6, BY = 0.66, SLOT = 1.2, HEADX = 35.95;
  const jobs = [];
  {
    const q = new THREE.Group(); scene.add(q);
    const cx = (BX0 + BX1) / 2, L = BX1 - BX0;
    q.add(at(rbox(L, 0.3, 1.2, 0.08, M(C.stone)), cx, 0.45, BZ));
    q.add(at(rbox(L - 0.1, 0.07, 0.98, 0.02, M(C.dark, { roughness: 0.8 })), cx, 0.615, BZ));
    [BX0 + 0.5, cx, BX1 - 0.5].forEach((x) => [-0.42, 0.42].forEach((dz) => q.add(at(rbox(0.16, 0.34, 0.16, 0.04, M(C.stoneDark)), x, 0.17, BZ + dz))));
    [BX0, BX1].forEach((x) => { const r = cyl(0.22, 0.22, 1.1, M(C.stoneDark), 32); r.rotation.x = Math.PI / 2; r.position.set(x, 0.45, BZ); q.add(r); });
    // belt slats
    const slats = [];
    const slatMat = M(0x5a534b, { roughness: 0.8 });
    for (let i = 0; i < 13; i++) { const s = mesh(new THREE.BoxGeometry(0.05, 0.012, 0.94), slatMat, false, true); s.position.set(0, 0.656, BZ); q.add(s); slats.push(s); }
    // envelopes
    const flapMat = M(C.dark);
    const mkJob = (fresh) => {
      const g = new THREE.Group();
      g.add(rbox(0.84, 0.13, 0.58, 0.04, M(C.white, { roughness: 0.8 })));
      [-1, 1].forEach((s) => { const f = mesh(new THREE.BoxGeometry(0.5, 0.012, 0.026), flapMat, false, false); f.position.set(s * 0.2, 0.068, -0.1); f.rotation.y = s * -0.62; g.add(f); });
      g.add(at(rbox(0.13, 0.03, 0.13, 0.01, M(fresh ? C.terra : C.stoneDark, fresh ? { emissive: C.terra, emissiveIntensity: 0.3 } : {})), 0.27, 0.07, 0.16));
      scene.add(g); return g;
    };
    for (let k = 0; k < 4; k++) jobs.push({ g: mkJob(k === 3), k });
    // worker
    const wk = new THREE.Group(); wk.position.set(38.25, 0, BZ); scene.add(wk);
    wk.add(at(rbox(2.25, 0.12, 2.25, 0.05, M(C.stone)), 0, 0.06, 0));
    const wb = new THREE.Group(); wb.position.y = 0.12; wk.add(wb);
    wb.add(at(rbox(1.9, 2.3, 1.9, 0.1, M(C.clay)), 0, 1.15, 0));
    wb.add(at(rbox(0.05, 0.5, 1.02, 0.02, M(C.dark)), -0.95, 0.78, 0));
    const gear = (ro, ri, teeth, depth) => {
      const s = new THREE.Shape(); const n = teeth * 4;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / n, r = i % 4 < 2 ? ro : ri;
        const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? s.lineTo(x, y) : s.moveTo(x, y);
      }
      s.closePath(); const h = new THREE.Path(); h.absarc(0, 0, ri * 0.36, 0, Math.PI * 2, true); s.holes.push(h);
      return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012, bevelSegments: 2, curveSegments: 24 });
    };
    const g1 = mesh(gear(0.56, 0.44, 10, 0.1), M(C.dark, { roughness: 0.7 })); g1.position.set(-0.2, 1.42, 0.96); wb.add(g1);
    const g2 = mesh(gear(0.34, 0.24, 6, 0.1), M(C.terra, { roughness: 0.6 })); g2.position.set(0.52, 1.0, 0.96); wb.add(g2);
    const wled = mesh(new THREE.SphereGeometry(0.11, 24, 16), M(C.sage, { roughness: 0.4, emissive: C.sage, emissiveIntensity: 0.5 })); wled.position.set(0.68, 2.33, 0.68); wb.add(wled);
    const works = [ev.work1, ev.work2, ev.work2 + 1.9, ev.work2 + 3.8];
    const adv = (t) => works.reduce((a, w) => a + ease.inOut(prog(t, w, w + 0.6)), 0);   // slots advanced so far
    const envPos = new THREE.Vector3();
    updaters.push((t) => {
      const a = adv(t);
      slats.forEach((s, i) => { let x = BX0 + 0.25 + ((i * 0.58 + a * SLOT) % (L - 0.4)); s.position.x = x; });
      jobs.forEach((j) => {
        let x = HEADX - j.k * SLOT + a * SLOT, y = BY + 0.065, z = BZ, sc = 1, ry = (rnd(j.k + 5) - 0.5) * 0.16;
        if (j.k === 3) {
          const pth = ease.inOutQuad(prog(t, ev.job_emit, ev.job_belt));
          const slide = ease.out(prog(t, ev.job_belt, ev.job_belt + 0.75));
          if (t < ev.job_belt) {
            R.a2q.at(pth, envPos); x = envPos.x; z = envPos.z;
            y = 0.1 + Math.sin(prog(pth, 0.82, 1) * Math.PI * 0.5) * (BY - 0.03) + 0.35 * bump(pth, 0.78, 0.22);
            sc = ease.outBack(prog(t, ev.job_emit, ev.job_emit + 0.25));
            const d = 0.02; const p2 = R.a2q.at(Math.min(1, pth + d)); ry = -Math.atan2(p2.z - envPos.z, p2.x - envPos.x);
          } else { x = lerp(BX0 + 0.05, x, slide); ry = ry * slide; }
          j.g.visible = t >= ev.job_emit;
        }
        // swallowed by the worker
        const inW = prog(x, BX1 - 0.15, BX1 + 1.0);
        if (inW > 0) sc *= 1 - 0.25 * inW;
        if (x > BX1 + 0.9) j.g.visible = false; else if (j.k !== 3) j.g.visible = true;
        j.g.position.set(x, y, z); j.g.rotation.y = ry; j.g.scale.setScalar(Math.max(0.001, sc));
        j.pos = j.g.position;
      });
      const spin = works.reduce((s, w) => s + ease.inOut(prog(t, w + 0.25, w + 1.25)), 0) * Math.PI * 1.2;
      g1.rotation.z = -spin; g2.rotation.z = spin * (10 / 6) + 0.3;
      const wsq = works.reduce((s, w) => s + hit(t, w + 0.45, 7) * (t > w + 0.45 ? Math.sin((t - w - 0.45) * 24) : 0), 0);
      wb.scale.set(1 + 0.025 * wsq, 1 - 0.03 * wsq, 1 + 0.025 * wsq);
      wled.material.emissiveIntensity = 0.4 + works.reduce((s, w) => s + hit(t, w + 1.1, 3) * (t > w + 1.1 ? 1 : 0), 0) * 1.2;
    });
    anchors.worker = new THREE.Vector3(38.25, 3.05, BZ);
    anchors.job = () => jobs[3].g.position.clone().add(new THREE.Vector3(0, 0.75, 0));
  }
  medallion('rabbitmq', 28.3, BZ + 1.75, 1.15);
  label('QUEUE', 30.6, BZ + 1.75);
  label('WORKER', 37.2, BZ + 1.95);

  // =========================== packets ===========================
  const lbBump = (p) => { const d = Math.hypot(p.x - X.lb, p.z); return 0.33 * (1 - clamp((d - 1.05) / 0.4)); };
  const floorTint = col(C.floor);
  const actors = [];
  function actor({ r = 0.2, color = C.terra, segs, tIn, tOut, popOut = 0.14 }) {
    const mat = M(color, { roughness: 0.45, emissive: color, emissiveIntensity: 0.38 });
    const m = mesh(new THREE.SphereGeometry(1, 48, 32), mat); scene.add(m);
    const glowTex = actor.glow || (actor.glow = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }));
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; scene.add(glow);
    const beads = [];
    for (let k = 0; k < 7; k++) { const b = mesh(new THREE.SphereGeometry(1, 20, 14), M(color, { roughness: 0.6 }), false, false); scene.add(b); beads.push(b); }
    const a = { m, mat, glow, beads, r, segs, tIn, tOut, popOut, color: col(color), pos: new THREE.Vector3(), scale: 1 };
    a.posAt = (t, out) => {
      let s = segs[0];
      for (const sg of segs) if (t >= sg.t0) s = sg;
      const u = (s.e || ease.inOut)(prog(t, s.t0, s.t1));
      s.route.at(s.rev ? 1 - u : u, out);
      out.y = r + 0.015 + lbBump(out) + (s.arc ? Math.sin(u * Math.PI) * s.arc : 0);
      return out;
    };
    actors.push(a); return a;
  }
  const req = actor({
    r: 0.21, tIn: ev.launch, tOut: ev.api_arrive + 0.1,
    segs: [
      { t0: ev.launch + 0.1, t1: ev.dns_arrive, route: R.r0, e: (x) => (x < 0.62 ? 0.16 * ease.inOutQuad(x / 0.62) : 0.16 + 0.84 * ease.inOut((x - 0.62) / 0.38)) },
      { t0: ev.dns_leave, t1: ev.cdn_arrive, route: R.r1 },
      { t0: ev.cdn_leave, t1: ev.lb_arrive, route: R.r2 },
      { t0: ev.lb_leave, t1: ev.api_arrive + 0.1, route: R.laneB, e: ease.inOutQuad },
    ],
  });
  const q1 = actor({
    r: 0.15, tIn: ev.q1_leave, tOut: ev.q1_back + 0.05,
    segs: [{ t0: ev.q1_leave, t1: ev.q1_arrive, route: R.a2c }, { t0: ev.q1_return, t1: ev.q1_back, route: R.a2c, rev: true, e: ease.inOutQuad }],
  });
  const q2 = actor({
    r: 0.15, tIn: ev.q2_leave, tOut: ev.db_back + 0.05,
    segs: [{ t0: ev.q2_leave, t1: ev.q2_arrive, route: R.a2c }, { t0: ev.db_leave, t1: ev.db_arrive, route: R.c2d }, { t0: ev.db_return, t1: ev.db_back, route: R.d2a }],
  });
  const fill = actor({
    r: 0.13, color: C.sage, tIn: ev.db_return, tOut: ev.cache_fill - 0.22, popOut: 0.1,
    segs: [{ t0: ev.db_return, t1: ev.cache_fill - 0.2, route: R.c2d, rev: true }],
  });
  const resp = actor({
    r: 0.22, color: C.sage, tIn: ev.resp_leave, tOut: ev.resp_arrive + 0.12,
    segs: [{ t0: ev.resp_leave, t1: ev.resp_arrive + 0.1, route: R.resp, e: ease.inOutQuad }],
  });
  const tmp = new THREE.Vector3();
  const terra = col(C.terra), sage = col(C.sage);
  updaters.push((t) => {
    // semantic colour: terracotta = request / question, green = answer
    q1.color.copy(terra).lerp(sage, prog(t, ev.hit, ev.hit + 0.12)); q1.scale = 1 + 0.25 * prog(t, ev.hit, ev.hit + 0.2);
    q2.color.copy(terra).lerp(sage, prog(t, ev.db_found, ev.db_found + 0.15)); q2.scale = 1 + 0.4 * prog(t, ev.db_found, ev.db_found + 0.25);
    for (const a of actors) {
      const vis = t >= a.tIn && t < a.tOut + a.popOut;
      a.m.visible = a.glow.visible = vis; a.beads.forEach((b) => (b.visible = false));
      if (!vis) continue;
      a.posAt(t, a.pos);
      const s = ease.outBack(prog(t, a.tIn, a.tIn + 0.22)) * (1 - ease.in(prog(t, a.tOut, a.tOut + a.popOut))) * a.scale;
      const rr_ = Math.max(0.0001, a.r * s);
      a.pos.y += (a.r * a.scale - a.r);
      a.m.position.copy(a.pos); a.m.scale.setScalar(rr_);
      a.mat.color.copy(a.color); a.mat.emissive.copy(a.color);
      a.glow.position.set(a.pos.x, a.pos.y - a.r * a.scale + 0.012, a.pos.z); a.glow.scale.setScalar(rr_ * 9); a.glow.material.color.copy(a.color);
      a.glow.material.opacity = 0.5 * s;
      a.beads.forEach((b, k) => {
        a.posAt(t - 0.03 * (k + 1), tmp);
        if (t - 0.03 * (k + 1) < a.tIn || tmp.distanceTo(a.pos) < a.r * 0.5) return;
        b.visible = true; b.position.copy(tmp);
        const f = 1 - (k + 1) / 8;
        b.scale.setScalar(rr_ * 0.78 * f); b.material.color.copy(a.color).lerp(floorTint, 0.75 * (1 - f));
      });
    }
    // painted trails
    const segP = (a, i) => { const s = a.segs[i]; return (s.e || ease.inOut)(prog(t, s.t0, s.t1)); };
    paint.r0(segP(req, 0)); paint.r1(segP(req, 1)); paint.r2(prog(segP(req, 2), 0, (R.r2.len - 1.3) / R.r2.len));
    paint.laneB(prog(segP(req, 3), 1.3 / R.laneB.len, 1));
    paint.a2c(segP(q1, 0)); paint.c2d(segP(q2, 1)); paint.d2a(segP(q2, 2));
    paint.a2q(ease.inOutQuad(prog(t, ev.job_emit, ev.job_belt)));
    paint.resp(segP(resp, 0));
  });
  anchors.req = req.pos;

  // ---------- closing shot: the whole system keeps humming — many requests out (terracotta), many answers back (green) ----------
  {
    const far = new THREE.CurvePath(), l0 = R.lanes[0].curve;
    far.add(new THREE.LineCurve3(new THREE.Vector3(1.25, 0, 0), new THREE.Vector3(X.lb, 0, 0)));
    far.add(new THREE.LineCurve3(new THREE.Vector3(X.lb, 0, 0), l0.v0.clone()));
    far.add(l0);
    const front = poly([[1.25, 0], [23.6, 0]]), farR = new Route(far);
    const spec = [];
    for (let i = 0; i < 5; i++) spec.push({ route: front, dir: 1, ph: i / 5 + 0.07, sp: 7.2, c: C.terra });
    for (let i = 0; i < 5; i++) spec.push({ route: front, dir: -1, ph: i / 5 + 0.03, sp: 8.4, c: C.sage });
    for (let i = 0; i < 3; i++) spec.push({ route: farR, dir: 1, ph: i / 3 + 0.21, sp: 7.2, c: C.terra });
    for (let i = 0; i < 3; i++) spec.push({ route: farR, dir: -1, ph: i / 3 + 0.4, sp: 8.4, c: C.sage });
    spec.push({ route: R.a2c, dir: 1, ph: 0.1, sp: 5.5, c: C.terra }, { route: R.a2c, dir: -1, ph: 0.55, sp: 6.5, c: C.sage });
    spec.push({ route: R.c2d, dir: 1, ph: 0.35, sp: 5.5, c: C.terra }, { route: R.d2a, dir: 1, ph: 0.6, sp: 6.5, c: C.sage }, { route: R.d2a, dir: 1, ph: 0.1, sp: 6.5, c: C.sage });
    const geo = new THREE.SphereGeometry(1, 20, 14);
    const mats = { [C.terra]: M(C.terra, { roughness: 0.5, emissive: C.terra, emissiveIntensity: 0.38 }), [C.sage]: M(C.sage, { roughness: 0.5, emissive: C.sage, emissiveIntensity: 0.38 }) };
    const T0 = ev.outro - 0.35, RAD = 0.16;
    const pt = new THREE.Vector3(), tg = new THREE.Vector3();
    spec.forEach((s, k) => { s.m = mesh(geo, mats[s.c]); s.m.visible = false; scene.add(s.m); s.k = k; });
    updaters.push((t) => {
      for (const s of spec) {
        const tin = ease.out(prog(t, T0 + (s.k % 7) * 0.07, T0 + 0.45 + (s.k % 7) * 0.07));
        s.m.visible = tin > 0.001;
        if (!s.m.visible) continue;
        let u = s.ph + s.dir * (t - T0) * s.sp / s.route.len; u -= Math.floor(u);
        s.route.at(u, pt); s.route.curve.getTangentAt(u, tg);
        const side = s.dir * 0.1;                               // keep left: requests and answers use opposite sides of the track
        const sc = RAD * tin * Math.min(1, u / 0.035, (1 - u) / 0.035);
        s.m.position.set(pt.x - tg.z * side, RAD + 0.015 + lbBump(pt), pt.z + tg.x * side);
        s.m.scale.setScalar(Math.max(0.0001, sc));
      }
    });
  }

  // pulse rings at every hand-off
  pulse(ev.launch + 0.05, 1.25, 0, C.terra, 0.03, 1.1);
  pulse(ev.dns_arrive, X.dns, 0); pulse(ev.dns_resolve, X.dns, -1.4, C.terra, 0.03, 1.3);
  pulse(ev.cdn_arrive, X.cdn, 0); pulse(ev.cdn_files, X.cdn, -2.6, C.sage, 0.03, 2.3, 1.0);
  pulse(ev.lb_arrive, X.lb, 0, C.terra, 0.03, 2.2); pulse(ev.lb_pick, X.lb, 0, C.sage, 0.03, 2.4);
  pulse(ev.api_arrive, X.api, 0, C.terra, 0.03, 2.5);
  pulse(ev.hit, X.cacheX, X.cacheZ, C.sage, 0.03, 3.0, 0.9); pulse(ev.miss, X.cacheX, X.cacheZ, C.amber, 0.03, 3.0, 0.9);
  pulse(ev.db_arrive, X.db, 0, C.terra, 0.03, 2.6); pulse(ev.db_found, X.db, 0, C.sage, 0.03, 3.0, 0.9);
  pulse(ev.cache_fill, X.cacheX, X.cacheZ, C.sage, 0.03, 3.0, 0.9);
  pulse(ev.job_belt, 29.2, BZ, C.terra, 0.03, 1.3);
  pulse(ev.resp_leave, X.api, 0, C.sage, 0.03, 2.6);
  pulse(ev.resp_arrive + 0.1, 0, 0, C.sage, 0.03, 3.4, 1.1);
  updaters.push((t) => {
    for (const p of pulses) {
      const x = prog(t, p.t0, p.t0 + p.dur);
      p.m.visible = x > 0 && x < 1;
      if (!p.m.visible) continue;
      p.m.scale.setScalar(p.size * lerp(0.25, 1, ease.out(x)));
      p.m.material.opacity = 0.75 * Math.pow(1 - x, 1.6);
    }
  });

  // medallions face the camera (yaw only)
  updaters.push((t, cam) => {
    for (const g of medallions) g.rotation.y = Math.atan2(cam.position.x - g.position.x, cam.position.z - g.position.z) * 0.85;
  });

  return { scene, anchors, update: (t, cam) => updaters.forEach((u) => u(t, cam)) };
}
