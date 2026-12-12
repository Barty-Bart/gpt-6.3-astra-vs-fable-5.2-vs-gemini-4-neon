// Shot B/C: glyph explosion → fly-through → code corridor.
// - glyph atlas (canvas, JetBrains Mono Bold) → instanced, tumbling, pseudo-extruded quads with mip-chain depth of field
// - corridor "walls": large planes of syntax-coloured pseudo-code that the camera travels between
import * as THREE from 'three';
import { rng, GLSL } from '../../core/util.js';

export const SYN = { kw: '#e5383f', decl: '#7c3aed', type: '#2563eb', ident: '#1e3a8a', punct: '#33416b', str: '#12a184', num: '#d97706', fn: '#0ea5b7' };
const GLYPHS = '{}()[]<>=;:/*#$@!?%&+-|~^_"\'.,0123456789abcdefghijklmnopqrstuvwxyzAEFMRSTV';
const CELL = 128, GRID = 8;

export function makeGlyphAtlas() {
  const cv = document.createElement('canvas'); cv.width = cv.height = CELL * GRID;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, cv.width, cv.height);
  c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = `700 82px "JetBrains Mono"`;
  for (let i = 0; i < GRID * GRID; i++) {
    const ch = GLYPHS[i % GLYPHS.length];
    const x = (i % GRID) * CELL + CELL / 2, y = Math.floor(i / GRID) * CELL + CELL / 2 + 28;
    c.fillText(ch, x, y);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4;
  return tex;
}

// ------------------------------------------------------------------ pseudo-code generator ------------
const WORDS = ['vessel', 'berth', 'route', 'fleet', 'voyage', 'bridge', 'engine', 'harbor', 'cargo', 'manifest', 'signal', 'stream', 'node', 'nodes', 'origin', 'speed', 'delta', 'matrix', 'span', 'layer', 'transit',
  'curve', 'graph', 'vertex', 'channel', 'surface', 'flow', 'path', 'port', 'token', 'state', 'source', 'target', 'depth', 'pitch', 'angle', 'phase', 'index', 'items', 'weight', 'motion', 'wave', 'density', 'position'];
const TYPES = ['Fleet', 'Voyage', 'Vessel', 'Berth', 'Graph', 'Vertex', 'Channel', 'Surface', 'Matrix', 'Transit', 'Harbor', 'Engine', 'Path', 'Curve', 'Map', 'Promise', 'ReadonlyArray', 'MotionOptions', 'TokenOptions', 'FieldOptions'];
const METHODS = ['map', 'filter', 'attach', 'resolve', 'combine', 'track', 'push', 'merge', 'sample', 'project', 'update', 'restore', 'fetch', 'delete', 'interpolate', 'toString', 'dot', 'has', 'set', 'build', 'register'];
/** returns array of token arrays [{t:text, c:colourKey}] — one per line */
export function genCodeLines(n, seed = 1) {
  const R = rng(seed); const w = () => R.pick(WORDS), T = () => R.pick(TYPES), m = () => R.pick(METHODS);
  const P = (t) => ({ t, c: 'punct' }), K = (t) => ({ t, c: 'kw' }), D = (t) => ({ t, c: 'decl' }), I = (t) => ({ t, c: 'ident' }), Ty = (t) => ({ t, c: 'type' }), S = (t) => ({ t, c: 'str' }), F = (t) => ({ t, c: 'fn' }), N = (t) => ({ t, c: 'num' });
  const templates = [
    () => [D('const '), I(w()), P(' = '), D('await '), I(w()), P('.'), F(m()), P('('), I(w()), P(')')],
    () => [D('const '), I(w()), P(' = '), D('async '), P('('), I('id'), P(': '), Ty('string'), P(') => {')],
    () => [K('import '), P('{ '), Ty(T()), P(', '), Ty(T()), P(' } '), K('from '), S(`'${w()}'`)],
    () => [K('export '), D('function '), F(m() + T()), P('('), I(w()), P(': '), Ty(T()), P('): '), Ty(T()), P(' {')],
    () => [I(w()), P('.'), F(m()), P('(('), I(w()), P(', '), I('i'), P(') => '), I(w()), P('.'), I(w()), P(' * '), I(w()), P(')')],
    () => [K('return '), D('this'), P('.'), I(w()), P('.'), F(m()), P('('), I(w()), P('.'), I('length'), P(')')],
    () => [D('for '), P('('), D('const '), I(w()), D(' of '), I(w()), P(') {')],
    () => [D('if '), P('('), I(w()), P('.'), F('has'), P('('), I('key'), P(')) '), K('continue')],
    () => [K('export '), D('class '), Ty(T()), D(' extends '), Ty(T()), P(' {')],
    () => [D('const '), I(w()), P(' = '), D('new '), Ty(T()), P('('), I(w()), P(', '), N(String(R.int(2, 64))), P(')')],
    () => [I(w()), P(': '), F(m()), P('('), I(w()), P('),')],
    () => [D('type '), Ty(T()), P(' = { '), I(w()), P(': '), Ty('number'), P('; '), I(w()), P(': '), Ty(T()), P(' }')],
    () => [P('<'), Ty(T() + '.' + T()), P(' '), I(w()), P('={'), I(w()), P('} />')],
    () => [P('})'), P(' '), K('export default '), I(w())],
    () => [D('const '), I(w()), P(' = '), F('Math.' + R.pick(['max', 'min', 'cos', 'sin'])), P('('), I('t'), P(', '), D('this'), P('.'), I(w()), P('.'), I('length'), P(')')],
  ];
  const lines = [];
  for (let i = 0; i < n; i++) { const ind = R() < 0.35 ? '  ' : R() < 0.2 ? '    ' : ''; lines.push([P(ind), ...R.pick(templates)()]); }
  return lines;
}

/** Draw code lines into a canvas texture. `mono`: single colour (for the wave surface); else syntax colours. */
export function makeCodeTexture({ w = 2048, h = 2048, fontPx = 56, lineH = 1.42, seed = 3, mono = null, weight = 500, tints = null, scrollStagger = true }) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); c.clearRect(0, 0, w, h);
  c.font = `${weight} ${fontPx}px "JetBrains Mono"`; c.textBaseline = 'alphabetic';
  const rows = Math.floor(h / (fontPx * lineH));
  const rowH = h / rows; // exact tiling vertically
  const R = rng(seed * 7 + 1);
  const cw = c.measureText('M').width;
  let li = 0;
  for (let r = 0; r < rows; r++) {
    let x = scrollStagger ? -R() * cw * 14 : 0;
    const y = r * rowH + rowH * 0.72;
    // fill the full width with successive statements so the texture tiles as a dense field
    while (x < w) {
      const line = genCodeLines(1, seed * 1000 + li++)[0];
      for (const tok of line) {
        c.fillStyle = mono ? (tints && R() < 0.22 ? R.pick(tints) : mono) : SYN[tok.c];
        c.fillText(tok.t, x, y);
        // wrap-around copy for horizontal tiling
        if (x + tok.t.length * cw > w) c.fillText(tok.t, x - w, y);
        x += tok.t.length * cw;
      }
      x += cw * (2 + Math.floor(R() * 5));
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 16; tex.premultiplyAlpha = false;
  return tex;
}

// ------------------------------------------------------------------ glyph field -----------------------
export const FIELD = { L: 15000, R: 3000, N: 15000 };
const PALETTE = [['#2f62e8', 0.34], ['#6b3fe0', 0.22], ['#17a88f', 0.18], ['#e8454d', 0.10], ['#f2a51f', 0.08], ['#e85fa8', 0.04], ['#1d2f6f', 0.04]];
export function makeGlyphField(atlas) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const N = FIELD.N; const R = rng(4242);
  const aPos = new Float32Array(N * 4), aCol = new Float32Array(N * 4), aRot = new Float32Array(N * 4);
  const col = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * FIELD.R;
    aPos.set([Math.cos(a) * rr, Math.sin(a) * rr * 0.8, R() * FIELD.L, Math.floor(R() * 44)], i * 4); // w = glyph index (symbols+digits+some letters)
    let p = R(), k = 0; while (k < PALETTE.length - 1 && p > PALETTE[k][1]) { p -= PALETTE[k][1]; k++; }
    col.set(PALETTE[k][0]); // THREE.Color stores linear values
    const big = R() < 0.05 ? 2.2 + R() * 1.6 : 0.7 + R() * 0.9;
    aCol.set([col.r, col.g, col.b, big], i * 4);
    aRot.set([R() * 6.28, R() * 6.28, (R() - 0.5) * 2.4, R()], i * 4); // initial angles, spin, seed
  }
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(aPos, 4));
  g.setAttribute('aCol', new THREE.InstancedBufferAttribute(aCol, 4));
  g.setAttribute('aRot', new THREE.InstancedBufferAttribute(aRot, 4));
  g.instanceCount = N;
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uAtlas: { value: atlas }, uCamDepth: { value: 0 }, uT: { value: 0 }, uAlpha: { value: 1 }, uFocus: { value: 1500 }, uAspect: { value: 16 / 9 }, uF: { value: 1 / Math.tan((35 * Math.PI) / 360) }, uPastel: { value: 0 }, uWrap: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aPos; attribute vec4 aCol; attribute vec4 aRot;
      uniform float uCamDepth, uT, uFocus, uAspect, uF, uWrap;
      varying vec2 vUv; varying vec3 vCol; varying float vLod; varying float vA; varying vec2 vExt; varying vec2 vCell;
      const float L = ${FIELD.L.toFixed(1)};
      mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1.,0.,0., 0.,c,s, 0.,-s,c); }
      mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0.,-s, 0.,1.,0., s,0.,c); }
      mat3 rotZ(float a){ float c=cos(a), s=sin(a); return mat3(c,s,0., -s,c,0., 0.,0.,1.); }
      void main(){
        float z = aPos.z - uCamDepth;                 // distance ahead of the camera
        if(uWrap > 0.5) z = mod(z, L);
        float size = 62.0 * aCol.w;
        float sp = aRot.z;
        mat3 Rm = rotZ(aRot.x + uT*sp*0.9) * rotY(0.55*sin(aRot.y + uT*sp*1.3)) * rotX(0.45*sin(aRot.x*1.7 + uT*sp));
        vec3 local = Rm * vec3(position.xy * size * 1.5, 0.0);   // 1.5: room for defocus halo
        vec3 P = vec3(aPos.xy, 0.0) + local;
        float zz = z - local.z;
        if(zz < 40.0){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
        vec2 ndc = P.xy * uF / zz; ndc.x /= uAspect;
        gl_Position = vec4(ndc, 0.0, 1.0);
        vUv = position.xy * 1.5 + 0.5;
        vCell = vec2(mod(aPos.w, ${GRID}.0), floor(aPos.w / ${GRID}.0));
        vCol = aCol.rgb;
        // circle of confusion in screen px → mip level
        float pxPerUnit = 540.0 * uF / zz;
        float coc = abs(1.0/zz - 1.0/uFocus) * 26000.0 * 0.5;           // px radius
        float texelPx = size * 1.5 * pxPerUnit / ${CELL}.0;                 // screen px per atlas texel
        vLod = clamp(log2(max(coc / max(texelPx, 1e-3), 1.0)), 0.0, 4.6);
        // fade: far haze, and very near (passing the lens)
        vA = (1.0 - smoothstep(L*0.55, L*0.98, z)) * smoothstep(40.0, 260.0, zz);
        // extrusion direction in atlas uv space (glyph-local), depends on tumble → reads as chunky 3-D type
        vec3 ex = transpose(Rm) * vec3(0.55, -0.75, 0.0);
        vExt = ex.xy * 0.085;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas; uniform float uAlpha, uPastel;
      varying vec2 vUv; varying vec3 vCol; varying float vLod; varying float vA; varying vec2 vExt; varying vec2 vCell;
      float glyph(vec2 uv){
        if(uv.x < 0.02 || uv.x > 0.98 || uv.y < 0.02 || uv.y > 0.98) return 0.0;
        vec2 a = (vCell + vec2(uv.x, 1.0 - uv.y)) / ${GRID}.0; a.y = 1.0 - a.y;
        return textureLod(uAtlas, a, vLod).a;
      }
      void main(){
        float face = glyph(vUv);
        float side = 0.0;
        for(int i=1;i<=5;i++) side = max(side, glyph(vUv - vExt*float(i)/5.0));
        float a = max(face, side);
        if(a < 0.004) discard;
        vec3 sideCol = vCol * 0.52;
        vec3 faceCol = mix(vCol, vec3(1.0), 0.10);
        vec3 col = mix(sideCol, faceCol, clamp(face / max(a, 1e-3), 0.0, 1.0));
        col = mix(col, vec3(1.0), uPastel);
        float soft = 1.0 / (1.0 + vLod*vLod*0.22);         // defocused glyphs spread their energy
        gl_FragColor = vec4(col, a * vA * uAlpha * mix(1.0, soft, 0.75));
      }`,
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
  return mesh;
}

// ------------------------------------------------------------------ corridor walls --------------------
export function makeWallMaterial(tex) {
  return new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTex: { value: tex }, uAlpha: { value: 1 }, uFocus: { value: 1500 }, uRepeat: { value: new THREE.Vector2(1, 1) }, uOffset: { value: new THREE.Vector2(0, 0) }, uPastel: { value: 0 }, uBlur: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintAmt: { value: 0 }, uNearFade: { value: new THREE.Vector2(120, 700) }, uFarFade: { value: new THREE.Vector2(5000, 11000) }, uT: { value: 0 }, uScatter: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying float vZ; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uTex; uniform float uAlpha, uFocus, uPastel, uBlur, uTintAmt, uT, uScatter; uniform vec2 uRepeat, uOffset, uNearFade, uFarFade; uniform vec3 uTint;
      varying vec2 vUv; varying float vZ;
      ${GLSL.hash}
      void main(){
        vec2 uv = vUv * uRepeat + uOffset;
        // letters not yet locked into their rows: per-character-cell offsets
        if(uScatter > 0.001){ vec2 cell = floor(uv * vec2(60.0, 25.0)); vec2 h = hash22(cell + 3.1) - 0.5; uv += h * uScatter * vec2(0.012, 0.03) * (0.6 + 0.4*sin(uT*9.0 + h.x*40.0)); }
        float coc = abs(1.0/max(vZ,1.0) - 1.0/uFocus) * 9000.0;
        float lod = clamp(log2(max(coc, 1.0)) + uBlur, 0.0, 6.5);
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        float baseLod = 0.5*log2(max(dot(dx,dx), dot(dy,dy)) * 2048.0*2048.0);
        vec4 t = textureLod(uTex, uv, max(baseLod, 0.0) + lod);
        vec3 col = t.rgb / max(t.a, 1e-3);
        col = mix(col, uTint, uTintAmt);
        col = mix(col, vec3(1.0), uPastel);
        float a = t.a * uAlpha * smoothstep(uNearFade.x, uNearFade.y, vZ) * (1.0 - smoothstep(uFarFade.x, uFarFade.y, vZ));
        gl_FragColor = vec4(col, a);
      }`,
  });
}
