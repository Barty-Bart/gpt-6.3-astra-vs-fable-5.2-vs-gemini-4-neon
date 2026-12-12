// World 1: stylised night metropolis — rooftop launch deck, cluster of gold lattice spires, red "V" pylon with
// cable fan, street grid with traffic far below, and the massive red arch bridge the pilots thread later on.
import * as THREE from 'three';
import { GLSL, rng } from '../../core/util.js';
import { FOG, makeSky, makeTowerMaterial, makeTowers, makeHills, ribbonGeometry, emissive, makeLightPoints } from './common.js';

export const DECK_Y = 400;
export const ZB = -1000;        // bridge plane
export const BRIDGE_Y = 200;    // bridge deck top
export const ARCH_X = 30;
export const SPIRES = [ // cx, cz, R0, H
  [-62, -85, 50, 520], [-30, -178, 26, 466], [-55, -245, 30, 484], [-122, -200, 38, 505], [-98, -335, 28, 458], [-172, -112, 34, 492], [-152, -300, 30, 472], [-14, -128, 13, 446],
  [-78, -800, 47, 520], // G2: next to the approach to the bridge
];
const spireR = (R0, H, y) => { const k = Math.min(1, Math.max(0, y / (H * 0.9))); return R0 * Math.pow(1 - Math.pow(k, 1.7), 0.85) + 0.5; };

function buildSpires(group) {
  const ribPaths = [], ringPaths = []; const bodyPos = [], bodyUv = [], bodyIdx = []; let vb = 0;
  SPIRES.forEach(([cx, cz, R0, H], si) => {
    const nRib = Math.round(14 + R0 * 0.42), nY = 56;
    for (let r = 0; r < nRib; r++) {
      const a0 = (r / nRib) * Math.PI * 2 + si; const pts = [];
      for (let j = 0; j <= nY; j++) { const y = (j / nY) * H; const rr = spireR(R0, H, y) + 0.6; pts.push(new THREE.Vector3(cx + Math.cos(a0) * rr, y, cz + Math.sin(a0) * rr)); }
      ribPaths.push(pts);
    }
    for (let y = 24; y < H * 0.9; y += 26) { const pts = []; const rr = spireR(R0, H, y) + 0.5; for (let k = 0; k <= 48; k++) { const a = (k / 48) * Math.PI * 2; pts.push(new THREE.Vector3(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr)); } ringPaths.push(pts); }
    // glass body (lathe)
    const segA = 40, segY = 40;
    for (let j = 0; j <= segY; j++) for (let k = 0; k <= segA; k++) {
      const y = (j / segY) * H * 0.9, a = (k / segA) * Math.PI * 2, rr = spireR(R0, H, y) - 0.4;
      bodyPos.push(cx + Math.cos(a) * rr, y, cz + Math.sin(a) * rr); bodyUv.push(a * R0, y);
      if (j < segY && k < segA) { const p = vb + j * (segA + 1) + k; bodyIdx.push(p, p + segA + 1, p + 1, p + 1, p + segA + 1, p + segA + 2); }
    }
    vb += (segY + 1) * (segA + 1);
  });
  const ribs = new THREE.Mesh(ribbonGeometry(ribPaths, 1.0), emissive(0xffb040, 3.4)); ribs.frustumCulled = false;
  const rings = new THREE.Mesh(ribbonGeometry(ringPaths, 0.8), emissive(0xff9a30, 1.5)); rings.frustumCulled = false;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bodyPos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(bodyUv, 2)); g.setIndex(bodyIdx); g.computeVertexNormals();
  const bodyMat = new THREE.ShaderMaterial({
    uniforms: { uFog: { value: new THREE.Vector3(FOG.r, FOG.g, FOG.b) }, uFogD: { value: 0.0009 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN; void main(){ vUv = uv; vN = normal; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vW; varying vec3 vN; uniform vec3 uFog; uniform float uFogD;
      ${GLSL.hash}
      void main(){
        vec2 g = vUv/vec2(5.2, 4.3); vec2 c = floor(g), f = fract(g);
        float h = hash12(c); float fl = step(hash11(c.y*1.7), 0.22);
        float on = max(step(0.55, h), fl);
        float win = smoothstep(0.06,0.12,f.x)*smoothstep(0.94,0.88,f.x)*smoothstep(0.14,0.2,f.y)*smoothstep(0.9,0.84,f.y);
        vec3 V = normalize(cameraPosition - vW); float fr = pow(1.0-abs(dot(normalize(vN),V)), 3.0);
        vec3 glass = vec3(0.045,0.03,0.016) + fr*vec3(0.5,0.3,0.1);
        vec3 lit = mix(vec3(1.0,0.66,0.3), vec3(1.0,0.86,0.62), hash11(h*7.0))*(0.25+0.9*hash11(h*3.3));
        vec2 fw = fwidth(g); float aa = clamp(1.3-max(fw.x,fw.y)*1.6,0.0,1.0);
        vec3 col = mix(glass + vec3(0.30,0.19,0.08), glass + win*on*lit*1.3, aa);
        float dist = length(vW-cameraPosition);
        col = mix(col, uFog, 1.0-exp(-dist*uFogD));
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  const body = new THREE.Mesh(g, bodyMat); body.frustumCulled = false;
  // needles
  const needles = [];
  SPIRES.forEach(([cx, cz, R0, H]) => needles.push([new THREE.Vector3(cx, H * 0.88, cz), new THREE.Vector3(cx, H * 1.04, cz)]));
  const nd = new THREE.Mesh(ribbonGeometry(needles, 1.4), emissive(0xffc060, 2.6)); nd.frustumCulled = false;
  group.add(body, ribs, rings, nd);
}

function redSteelMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uFog: { value: new THREE.Vector3(FOG.r, FOG.g, FOG.b) }, uFogD: { value: 0.0007 }, uGain: { value: 1 } },
    vertexShader: `varying vec3 vW; varying vec3 vN; void main(){ vN = normalize(mat3(modelMatrix)*normal); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; varying vec3 vN; uniform vec3 uFog; uniform float uFogD; uniform float uGain;
      void main(){
        vec3 n = normalize(vN); vec3 V = normalize(cameraPosition-vW);
        float l1 = max(dot(n, normalize(vec3(0.2,0.3,1.0))),0.0), l2 = max(dot(n, normalize(vec3(-0.5,-0.7,0.3))),0.0);
        // panel seams on a 14 m grid
        vec3 q = vW/14.0; vec3 f = abs(fract(q)-0.5); float seam = smoothstep(0.47,0.5, max(max(f.x*step(abs(n.x),0.7), f.y*step(abs(n.y),0.7)), f.z*step(abs(n.z),0.7)));
        vec3 base = vec3(0.62,0.035,0.03);
        vec3 col = base*(0.22 + 0.95*l1 + 0.5*l2) + vec3(0.9,0.12,0.05)*pow(1.0-abs(dot(n,V)),2.5)*0.5;
        col *= 1.0 - 0.55*seam;
        col *= uGain;
        float dist = length(vW-cameraPosition); col = mix(col, uFog, 1.0-exp(-dist*uFogD));
        gl_FragColor = vec4(col,1.0);
      }`, side: THREE.DoubleSide,
  });
}

function archShape(hwO, apO, hwI, apI) {
  const sh = new THREE.Shape(); const N = 40;
  const prof = (hw, ap, x) => ap * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x / hw), 2.2)), 0.62);
  sh.moveTo(-hwO, 0);
  for (let i = 0; i <= N; i++) { const x = -hwO + (2 * hwO * i) / N; sh.lineTo(x, prof(hwO, apO, x)); }
  sh.lineTo(hwI, 0);
  for (let i = N; i >= 0; i--) { const x = -hwI + (2 * hwI * i) / N; sh.lineTo(x, prof(hwI, apI, x)); }
  sh.lineTo(-hwO, 0);
  const outline = (hw, ap, z) => { const pts = []; for (let i = 0; i <= N; i++) { const x = -hw + (2 * hw * i) / N; pts.push(new THREE.Vector3(x, prof(hw, ap, x), z)); } return pts; };
  return { sh, outline };
}

function buildBridge(group) {
  const red = redSteelMaterial();
  const g = new THREE.Group(); g.position.set(ARCH_X, BRIDGE_Y, ZB);
  const strips = [];
  const shells = [[66, 92, 46, 74, 10, 26], [54, 82, 38, 68, -10, 10], [45, 74, 31, 61, -26, -10]];
  for (const [hwO, apO, hwI, apI, z0, z1] of shells) {
    const { sh, outline } = archShape(hwO, apO, hwI, apI);
    const geo = new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false, curveSegments: 4 }); geo.translate(0, 0, z0);
    const m = new THREE.Mesh(geo, red); m.frustumCulled = false; g.add(m);
    for (const z of [z0 - 0.3, z1 + 0.3]) { strips.push(outline(hwO - 1.2, apO - 1.2, z), outline(hwI + 1.2, apI + 1.2, z)); }
    strips.push(outline((hwO + hwI) / 2, (apO + apI) / 2, z1 + 0.35));
  }
  const st = new THREE.Mesh(ribbonGeometry(strips, 0.9), emissive(0xff7a20, 2.6)); st.frustumCulled = false; g.add(st);
  // spot lights studding the inner vault (white dashes)
  const dots = []; const R = rng(31);
  for (let i = 0; i < 90; i++) { const a = R.range(-1, 1); const hw = 31 + R() * 14, ap = 61 + R() * 12; const x = a * hw; const y = ap * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 2.2)), 0.62) - 1; dots.push(ARCH_X + x, BRIDGE_Y + y, ZB + R.range(-24, 24), 1.5, 1.4, 1.2, 1.4); }
  // deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1400, 9, 46), red); deck.position.set(-ARCH_X, -4.5, 0); g.add(deck);
  const truss = new THREE.Mesh(new THREE.BoxGeometry(1400, 22, 30), red); truss.position.set(-ARCH_X, -20, 0); g.add(truss);
  const road = new THREE.Mesh(new THREE.BoxGeometry(1400, 0.6, 34), new THREE.MeshBasicMaterial({ color: 0x0a0c10 })); road.position.set(-ARCH_X, 0.3, 0); g.add(road);
  const edge = []; for (const z of [-23.3, 23.3]) for (const y of [-1, -8.5]) edge.push([new THREE.Vector3(-700, y, z), new THREE.Vector3(700, y, z)]);
  const eg = new THREE.Mesh(ribbonGeometry(edge, 0.8), emissive(0xff7a20, 2.2)); eg.frustumCulled = false; g.add(eg);
  for (let x = -690; x <= 690; x += 16) for (const z of [-21, 21]) { dots.push(x, BRIDGE_Y + 1.6, ZB + z, 1.6, 1.5, 1.3, 1.6); if ((x / 16) % 2 === 0) dots.push(x + 8, BRIDGE_Y - 14, ZB + z * 1.12, 1.5, 1.4, 1.2, 2.0); }
  // traffic on the bridge
  for (let i = 0; i < 70; i++) { const x = R.range(-650, 650); const lane = R() < 0.5 ? -6 : 6; dots.push(x, BRIDGE_Y + 1.2, ZB + lane, lane < 0 ? 1.6 : 1.5, lane < 0 ? 1.5 : 0.15, lane < 0 ? 1.3 : 0.1, 1.2); }
  // tall orange stay cables to the right
  const cab = []; for (let i = 0; i < 9; i++) { const x = 140 + i * 17; cab.push([new THREE.Vector3(x - ARCH_X, 0, 22 - i * 2), new THREE.Vector3(x - ARCH_X + 10, 520, 22 - i * 2)]); }
  for (let i = 0; i < 7; i++) { const x = -150 - i * 19; cab.push([new THREE.Vector3(x - ARCH_X, 0, -22), new THREE.Vector3(x - ARCH_X - 8, 520, -22)]); }
  const cm = new THREE.Mesh(ribbonGeometry(cab, 1.3), emissive(0xff6418, 1.6)); cm.frustumCulled = false; g.add(cm);
  group.add(g);
  const lp = makeLightPoints(new Float32Array(dots), { size: 2.2, gain: 1.6, attenuate: true }); lp.material.uniforms.uFogD.value = 0.0007; group.add(lp);
  return g;
}

function buildPylon(group) {
  // red "V" sculpture: two splayed curved blades on a pylon + fan of stay cables
  const red = redSteelMaterial(); red.uniforms.uGain.value = 1.5;
  const g = new THREE.Group(); const base = new THREE.Vector3(30, 352, -270);
  const blade = (tip, bow) => {
    const pts = []; const N = 18; const pos = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const k = i / N; const p = new THREE.Vector3().lerpVectors(base, tip, k); p.x += bow * Math.sin(Math.PI * k) ; p.y += -14 * Math.sin(Math.PI * k);
      const w = 13 * (1 - 0.72 * k) + 1.5; const th = 3.2 * (1 - 0.5 * k);
      const dirx = bow > 0 ? 1 : -1;
      // rectangular section: width along x (in-plane), thickness along z
      const c = [[-w / 2, -th], [w / 2, -th], [w / 2, th], [-w / 2, th]];
      for (const [dx, dz] of c) pos.push(p.x + dx * 0.8 + dirx * 0, p.y + dx * 0.35 * dirx, p.z + dz);
      if (i < N) for (let s = 0; s < 4; s++) { const a = i * 4 + s, b = i * 4 + (s + 1) % 4, c2 = a + 4, d = b + 4; idx.push(a, c2, b, b, c2, d); }
      pts.push(p.clone().add(new THREE.Vector3(dirx * w * 0.42, dirx * w * 0.15, th + 0.3)));
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, red); m.frustumCulled = false; g.add(m);
    return pts;
  };
  const tipL = new THREE.Vector3(2, 500, -270), tipR = new THREE.Vector3(74, 486, -270);
  const eL = blade(tipL, -9), eR = blade(tipR, 12);
  const edges = new THREE.Mesh(ribbonGeometry([eL, eR], 0.7), emissive(0xff5a30, 2.2)); edges.frustumCulled = false; g.add(edges);
  const col = new THREE.Mesh(new THREE.BoxGeometry(12, 352, 8), red); col.position.set(30, 176, -270); g.add(col);
  const tips = makeLightPoints(new Float32Array([tipL.x, tipL.y + 2, tipL.z, 3, 0.3, 0.2, 2.2, tipR.x, tipR.y + 2, tipR.z, 3, 0.3, 0.2, 2.2]), { size: 3, gain: 1.5, attenuate: true }); g.add(tips);
  // cable fan to a deck running right/back
  const cables = [];
  for (let i = 0; i < 16; i++) { const k = i / 15; const a = new THREE.Vector3().lerpVectors(base, tipR, 0.35 + 0.62 * k); a.x += 12 * Math.sin(Math.PI * (0.35 + 0.62 * k)); cables.push([a, new THREE.Vector3(70 + k * 330, 322, -262 + k * 60)]); }
  for (let i = 0; i < 10; i++) { const k = i / 9; const a = new THREE.Vector3().lerpVectors(base, tipL, 0.4 + 0.55 * k); cables.push([a, new THREE.Vector3(-10 - k * 220, 322, -280 - k * 90)]); }
  const cm = new THREE.Mesh(ribbonGeometry(cables, 0.55), emissive(0xd02a20, 1.5)); cm.frustumCulled = false; g.add(cm);
  const dk = new THREE.Mesh(new THREE.BoxGeometry(700, 5, 16), red); dk.position.set(120, 319, -240); dk.rotation.y = -0.18; g.add(dk);
  group.add(g); return g;
}

function buildDeck(group) {
  const g = new THREE.Group();
  // launch deck: wet dark surface with warm fake reflections, hazard chevrons at the lip, edge light strips
  const mat = new THREE.ShaderMaterial({
    uniforms: {},
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; ${GLSL.hash} ${GLSL.noise}
      void main(){
        vec2 p = vW.xz; float n = fbm(p*0.9); float n2 = fbm(p*vec2(0.5,3.0)+4.0);
        vec3 col = vec3(0.018,0.02,0.026)*(0.7+0.6*n);
        // wet sheen: reflects the gold towers (left) and cool sky (right), streaked along the run direction
        float streak = smoothstep(0.35,0.8,n2);
        vec3 V = normalize(cameraPosition - vW); float graze = pow(1.0-max(V.y,0.0), 4.0);
        vec3 refl = mix(vec3(0.75,0.45,0.16), vec3(0.16,0.24,0.38), smoothstep(-3.0, 5.0, p.x + n*4.0));
        col += refl*graze*(0.25+0.75*streak)*0.9;
        // hazard stripes near the lip
        float lip = smoothstep(2.6,2.4,p.y)*smoothstep(0.9,1.1,p.y);
        float ch = step(0.5, fract((p.x + p.y*0.6)*0.45));
        col = mix(col, vec3(0.62,0.44,0.06)*(0.5+0.5*n), lip*ch*0.75*step(abs(p.x),6.4));
        // side light strips
        float sx = abs(p.x); float strip = smoothstep(6.05,6.15,sx)*smoothstep(6.5,6.4,sx);
        col += strip*vec3(1.5,1.45,1.3)*(0.6+0.4*step(0.3,fract(p.y*0.25)));
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  const top = new THREE.Mesh(new THREE.PlaneGeometry(15, 46), mat); top.rotation.x = -Math.PI / 2; top.position.set(0, DECK_Y, 23); g.add(top);
  const slab = new THREE.Mesh(new THREE.BoxGeometry(15, 2.2, 46), new THREE.MeshBasicMaterial({ color: 0x06080c })); slab.position.set(0, DECK_Y - 1.12, 23); g.add(slab);
  // railings + lamp bollards
  const metal = new THREE.MeshStandardMaterial({ color: 0x7a5a2a, roughness: 0.35, metalness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x111316, roughness: 0.5, metalness: 0.6 });
  const lampMat = emissive(0xfff2dc, 3.2);
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 2; k++) { const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 44, 8), metal); rail.rotation.x = Math.PI / 2; rail.position.set(sx * 6.9, DECK_Y + 0.62 + k * 0.5, 24); g.add(rail); }
    for (let z = 3; z < 46; z += 5.5) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.25, 0.34), dark); post.position.set(sx * 6.9, DECK_Y + 0.62, z); g.add(post);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.42, 0.62), dark); lamp.position.set(sx * 6.45, DECK_Y + 1.0, z); g.add(lamp);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.3), lampMat); glow.position.set(sx * 6.45 - sx * 0.26, DECK_Y + 1.0, z); glow.rotation.y = -sx * Math.PI / 2; g.add(glow);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.4), emissive(0xffe2b0, 2.0)); cap.position.set(sx * 6.9, DECK_Y + 1.3, z); g.add(cap);
    }
  }
  const lights = [new THREE.DirectionalLight(0xffc98a, 0.0)];
  group.add(g); return g;
}

function groundMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uFog: { value: new THREE.Vector3(FOG.r, FOG.g, FOG.b) }, uFogD: { value: 0.0009 } },
    vertexShader: `varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `varying vec3 vW; uniform float uT; uniform vec3 uFog; uniform float uFogD;
      ${GLSL.hash}
      // lane of moving car lights along one axis. returns colour
      vec3 lane(float along, float across, float dir, float seed, float speed, float density){
        float s = along*dir + uT*speed; float cell = floor(s/9.0); float f = fract(s/9.0)*9.0;
        float h = hash11(cell*1.37+seed*17.0);
        float on = step(1.0-density, h);
        float body = smoothstep(2.6,2.2,abs(f-4.5))*smoothstep(1.3,0.9,abs(across));
        vec3 paint = mix(vec3(0.75,0.78,0.8), vec3(0.9,0.62,0.05), step(0.72,fract(h*7.7)));
        paint = mix(paint, vec3(0.12,0.2,0.5), step(0.88,fract(h*3.1)));
        float head = smoothstep(1.1,0.2,abs(f-7.1))*smoothstep(1.4,0.6,abs(across));
        float tail = smoothstep(0.9,0.2,abs(f-1.9))*smoothstep(1.4,0.6,abs(across));
        return on*(body*paint*0.16 + head*vec3(2.2,2.1,1.8) + tail*vec3(2.0,0.12,0.06));
      }
      void main(){
        vec2 p = vW.xz; vec3 col = vec3(0.012,0.014,0.02);
        // street grid: 64 m blocks, plus one wide avenue (x=18) with tram tracks and a wide cross street (z=-111)
        vec2 q = mod(p + vec2(14.0, 15.0), 64.0) - 32.0;
        float stX = smoothstep(9.0,8.0,abs(q.x)), stZ = smoothstep(9.0,8.0,abs(q.y));
        float ave = smoothstep(14.0,13.0,abs(p.x-18.0)), cross = smoothstep(15.0,14.0,abs(p.y+111.0));
        float road = max(max(stX,stZ),max(ave,cross));
        col = mix(col, vec3(0.022,0.026,0.034), road);
        // dashed lane marks
        float dashZ = step(0.5,fract(p.y/8.0))*smoothstep(0.35,0.15,abs(abs(q.x)-0.0))*stX;
        float dashX = step(0.5,fract(p.x/8.0))*smoothstep(0.35,0.15,abs(q.y))*stZ;
        col += (dashZ+dashX)*vec3(0.10,0.10,0.09);
        // avenue: tram rails (cool blue-white lines) + stop lines
        float rails = (smoothstep(0.5,0.2,abs(abs(p.x-18.0)-1.6)) + smoothstep(0.4,0.15,abs(abs(p.x-18.0)-4.4)))*ave;
        col += rails*vec3(0.25,0.45,0.75);
        col += ave*smoothstep(0.5,0.2,abs(abs(p.x-18.0)-12.4))*vec3(0.5,0.52,0.5)*step(0.4,fract(p.y/6.0));
        // traffic
        vec3 cars = vec3(0.0);
        cars += lane(p.y, q.x-3.0, 1.0, floor((p.x+14.0)/64.0), 9.0, 0.38)*stX;
        cars += lane(p.y, q.x+3.0, -1.0, floor((p.x+14.0)/64.0)+0.5, 8.0, 0.38)*stX;
        cars += lane(p.x, q.y-3.0, 1.0, floor((p.y+15.0)/64.0)+0.3, 10.0, 0.38)*stZ;
        cars += lane(p.x, q.y+3.0, -1.0, floor((p.y+15.0)/64.0)+0.7, 7.0, 0.38)*stZ;
        for(int i=0;i<4;i++){ float o = -10.5+7.0*float(i); cars += lane(p.x, p.y+111.0-o, i<2?1.0:-1.0, 40.0+float(i), 6.0+float(i), 0.72)*cross; }
        cars += lane(p.y, p.x-18.0-8.5, 1.0, 50.0, 12.0, 0.5)*ave + lane(p.y, p.x-18.0+8.5, -1.0, 51.0, 11.0, 0.5)*ave;
        col += cars;
        // street lamps: warm pools at intersections / along kerbs
        vec2 lq = mod(p, 32.0)-16.0; col += road*vec3(0.5,0.34,0.16)*exp(-dot(lq,lq)*0.02)*0.5;
        float dist = length(vW-cameraPosition); col = mix(col, uFog, 1.0-exp(-dist*uFogD));
        gl_FragColor = vec4(col,1.0);
      }`,
  });
}

export function buildCity() {
  const scene = new THREE.Scene(); const R = rng(1234);
  scene.fog = new THREE.FogExp2(FOG.getHex(), 0.0009);
  const sky = makeSky(); scene.add(sky);
  const hills = makeHills({ radius: 3400, seed: 9, height: 560, lights: 6500 }); scene.add(hills);
  // ---- towers
  const list = [];
  const blocked = (x, z, w) => {
    if (Math.abs(x - 18) < 15 + w / 2) return true;                // avenue
    if (Math.abs(z + 111) < 16 + w / 2) return true;               // cross street
    if (Math.abs(z - ZB) < 60) return true;                         // bridge corridor
    for (const [cx, cz, R0] of SPIRES) if (Math.hypot(x - cx, z - cz) < R0 + w * 0.6 + 6) return true;
    if (Math.abs(x) < 26 && z > -12 && z < 60) return true;         // launch tower
    if (Math.hypot(x - 30, z + 270) < 40) return true;              // pylon
    return false;
  };
  for (let gx = -11; gx <= 11; gx++) for (let gz = -22; gz <= 5; gz++) {
    const bx = gx * 64 + 18, bz = gz * 64 + 17; // block centres between streets
    const sub = R() < 0.55 ? 2 : 1;
    for (let k = 0; k < sub; k++) {
      const w = sub === 2 ? R.range(18, 24) : R.range(30, 42), d = R.range(26, 42);
      const x = bx + (sub === 2 ? (k ? 12 : -12) : 0) + R.range(-2, 2), z = bz + R.range(-2, 2);
      if (blocked(x, z, Math.max(w, d))) continue;
      const near = Math.abs(x) < 260 && z > -330 && z < 80;
      let h = near ? R.range(28, 92) : R.range(40, 230);
      if (R() < 0.13) h = R.range(170, 330);
      if (near && Math.hypot(x - 2, z + 60) < 85) h = Math.min(h, R.range(30, 75));
      list.push({ x, z, w, h, d, seed: R() });
    }
  }
  // hand-placed heroes: tall slab at right of the launch view, the launch tower itself, towers beside the bridge
  list.push({ x: 100, z: -122, w: 44, h: 560, d: 44, seed: 0.31 }, { x: 0, z: 23.5, w: 30, h: DECK_Y - 2.3, d: 45, seed: 0.77 },
    { x: 262, z: ZB + 80, w: 60, h: 520, d: 60, seed: 0.52 }, { x: 150, z: -260, w: 40, h: 300, d: 40, seed: 0.9 }, { x: 78, z: -168, w: 36, h: 250, d: 36, seed: 0.13 });
  const towerMat = makeTowerMaterial({ lit: 0.36, warm: 0.3, gain: 1.5 });
  scene.add(makeTowers(list, towerMat));
  // ---- ground + traffic
  const gm = groundMaterial();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), gm); ground.rotation.x = -Math.PI / 2; scene.add(ground);
  // 3D cars near the dive corridor (roof-top view): coloured bodies with head/tail lights
  const carGeo = new THREE.BoxGeometry(2.1, 1.3, 4.8); const carMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const NC = 260; const cars = new THREE.InstancedMesh(carGeo, carMat, NC); cars.frustumCulled = false;
  const carData = []; const cc = new THREE.Color();
  for (let i = 0; i < NC; i++) {
    const onCross = R() < 0.55; const lane = R.int(0, 3); const pal = R();
    cc.setRGB(...(pal < 0.4 ? [0.55, 0.57, 0.6] : pal < 0.62 ? [0.75, 0.5, 0.04] : pal < 0.78 ? [0.1, 0.16, 0.42] : pal < 0.9 ? [0.5, 0.05, 0.04] : [0.03, 0.03, 0.04]));
    cars.setColorAt(i, cc);
    carData.push({ onCross, lane, s0: R.range(-420, 420), v: R.range(5, 12) * (lane < 2 ? 1 : -1) });
  }
  scene.add(cars);
  const carLights = { arr: new Float32Array(NC * 2 * 7) };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _e = new THREE.Euler();
  // ---- key structures
  const spires = new THREE.Group(); buildSpires(spires); scene.add(spires);
  const pylon = buildPylon(scene);
  const bridge = buildBridge(scene);
  const deck = buildDeck(scene);
  // lights for standard materials (pilots are lit in their own pass; these serve the deck props)
  scene.add(new THREE.HemisphereLight(0x6f86b8, 0x2a2018, 1.4));
  const key = new THREE.DirectionalLight(0xffc27a, 2.2); key.position.set(-0.7, 0.5, -0.5); scene.add(key);
  // foreground haze motes / rain flecks handled in the compositor
  return {
    scene, sky, pylon, bridge, deck, towerMat,
    update(t) {
      sky.material.uniforms.uT.value = t; gm.uniforms.uT.value = t; hills.children[1].material.uniforms.uT.value = t;
      for (let i = 0; i < NC; i++) {
        const c = carData[i]; const s = ((c.s0 + c.v * t + 420) % 840 + 840) % 840 - 420;
        if (c.onCross) { _p.set(s + 18, 0.7, -111 - 10.5 + 7 * c.lane); _e.set(0, Math.PI / 2, 0); } else { _p.set(18 + (c.lane < 2 ? 8.5 : -8.5) + (c.lane % 2) * 0, 0.7, s - 111); _e.set(0, 0, 0); }
        _q.setFromEuler(_e); _m.compose(_p, _q, _s); cars.setMatrixAt(i, _m);
      }
      cars.instanceMatrix.needsUpdate = true;
    },
  };
}
