// Procedural night street circuit: wet road (planar reflections), barriers, catch fences, floodlight gantries,
// lit apartment blocks, marina masts, pit building, grandstands with crowd, hero grandstand (instanced people, flags,
// stairs, floodlight banks), sky and distant hillside lights.  Everything is generated from code.
import * as THREE from 'three';
import { GLSL, rng } from '../../core/util.js';
import { pathAt, trackPos, ribbon, S_MIN, S_MAX } from './track.js';

export const HERO = { s0: 925, s1: 1100 };   // hero grandstand span (right-hand side)
export const GANTRY_STEP = 24;

const FOG_GLSL = /* glsl */ `
uniform vec3 uFogColor; uniform float uFogDensity;
vec3 applyFog(vec3 c, float dist){ float f = 1.0 - exp(-dist*dist*uFogDensity*uFogDensity); return mix(c, uFogColor, clamp(f,0.0,1.0)); }
`;
// floodlight pooling along the track (periodic with the gantries)
const POOL_GLSL = /* glsl */ `
float lightPool(float s){ float c = 0.5+0.5*cos(6.2831853*s/${GANTRY_STEP.toFixed(1)}); return 0.35 + 0.65*c*c; }
`;

export function buildWorld(ctx, U) {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x000000, 0.004);
  U.fogColor = { value: scene.fog.color };
  U.fogDensity = { value: 0.004 };
  const fogU = { uFogColor: U.fogColor, uFogDensity: U.fogDensity };
  const R = rng(4242);
  const P = {};
  const MAIN_ONLY = 1; // layer for objects that must not appear in the planar reflection
  const out = { scene, MAIN_ONLY };

  // ------------------------------------------------------------------ sky dome (follows the camera)
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uTime: U.time, uGlow: U.skyGlow },
    vertexShader: `varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_Position.z = gl_Position.w*0.99999; }`,
    fragmentShader: /* glsl */ `varying vec3 vD; uniform float uTime; uniform float uGlow; ${GLSL.hash} ${GLSL.noise}
      void main(){ vec3 d = normalize(vD); float h = clamp(d.y,0.0,1.0);
        vec3 zen = vec3(0.0022,0.0032,0.006), hor = vec3(0.020,0.027,0.042);
        vec3 c = mix(hor, zen, pow(h, 0.45));
        float cl = fbm(d.xz/(0.25+h)*1.6 + vec2(uTime*0.01,0.0));
        c += vec3(0.010,0.013,0.019)*smoothstep(0.45,0.8,cl)*(1.0-h)*1.2;
        c *= uGlow;
        gl_FragColor = vec4(c,1.0); }`,
  }));
  sky.frustumCulled = false; sky.renderOrder = -10;
  scene.add(sky); out.sky = sky;

  // ------------------------------------------------------------------ distant hillside city lights (bokeh dots)
  {
    const n = 5200, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), siz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const az = R() * Math.PI * 2;
      const ridge = 0.5 + 0.5 * Math.sin(az * 3.0 + 1.0) * Math.sin(az * 1.3);
      const el = (0.004 + Math.pow(R(), 1.8) * (0.05 + 0.13 * ridge));
      const r = 2400;
      pos.set([Math.sin(az) * r, Math.tan(el) * r + 6, Math.cos(az) * r], i * 3);
      const warm = R(); const b = 0.6 + R() * 2.2;
      col.set(warm < 0.72 ? [1.0 * b, 0.72 * b, 0.40 * b] : warm < 0.93 ? [0.9 * b, 0.95 * b, 1.0 * b] : [1.0 * b, 0.25 * b, 0.15 * b], i * 3);
      siz[i] = 1.6 + R() * 2.6;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aColor', new THREE.BufferAttribute(col, 3)); g.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uGlow: U.skyGlow },
      vertexShader: `attribute float aSize; attribute vec3 aColor; varying vec3 vC; void main(){ vC = aColor; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize = aSize; }`,
      fragmentShader: `varying vec3 vC; uniform float uGlow; void main(){ vec2 q = gl_PointCoord-0.5; float a = smoothstep(0.5,0.1,length(q)); gl_FragColor = vec4(vC*a*0.9*uGlow,1.0); }`,
    });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = -9;
    scene.add(pts); out.hill = pts;
  }

  // ------------------------------------------------------------------ road (wet asphalt with planar reflection)
  U.tRefl = { value: null }; U.reflVP = { value: new THREE.Matrix4() }; U.camPos = { value: new THREE.Vector3() };
  const roadMat = new THREE.ShaderMaterial({
    uniforms: { ...fogU, tRefl: U.tRefl, tReflSharp: U.tReflSharp, uReflVP: U.reflVP, uCamPos: U.camPos, uTime: U.time, uWet: U.wet },
    vertexShader: /* glsl */ `attribute vec2 aSU; varying vec3 vW; varying vec2 vSU; varying float vDist;
      void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vSU = aSU; vec4 mv = viewMatrix*w; vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tRefl; uniform sampler2D tReflSharp; uniform mat4 uReflVP; uniform vec3 uCamPos; uniform float uTime; uniform float uWet;
      varying vec3 vW; varying vec2 vSU; varying float vDist;
      ${GLSL.hash} ${GLSL.noise} ${FOG_GLSL} ${POOL_GLSL}
      void main(){
        float s = vSU.x, u = vSU.y, au = abs(u);
        float n = fbm(vW.xz*0.33), fine = vnoise(vW.xz*7.0), grain = hash12(floor(vW.xz*40.0));
        vec3 alb = vec3(0.040,0.042,0.047)*(0.65+0.7*n)*(0.85+0.3*grain);
        // racing-line rubber darkening and tyre tracks
        alb *= 1.0 - 0.25*exp(-pow((u-0.4*sin(s*0.01))/2.2,2.0));
        // painted edge lines
        float line = smoothstep(0.13,0.09,abs(au-6.35));
        // kerbs: red/white on the outside strip — everywhere on the left, through the corner on both sides
        float kerbZone = smoothstep(6.6,6.7,au)*(1.0-smoothstep(7.75,7.85,au));
        float kerbOn = (u<0.0) ? 1.0 : (smoothstep(425.0,440.0,s)*(1.0-smoothstep(560.0,580.0,s)) + step(880.0,s));
        float kb = kerbZone*clamp(kerbOn,0.0,1.0);
        float stripe = step(0.5, fract(s/5.0));
        vec3 kerbCol = mix(vec3(0.50,0.022,0.035), vec3(0.62), stripe);
        // run-off concrete beyond the kerb
        float run = smoothstep(7.8,7.9,au);
        alb = mix(alb, vec3(0.16,0.165,0.175)*(0.8+0.4*n), run);
        alb = mix(alb, kerbCol*(0.75+0.25*fine), kb);
        alb = mix(alb, vec3(0.62)*(0.7+0.3*fine), line);
        // start grid slots + finish line on the main straight
        float gs = (s-872.0)/8.0; float gk = floor(gs); float gside = mod(gk,2.0)<0.5 ? -2.6 : 2.6;
        float slot = step(872.0,s)*step(s,1010.0)*smoothstep(0.12,0.07,abs(fract(gs)*8.0-0.4))*step(abs(u-gside),1.25);
        slot += step(872.0,s)*step(s,1010.0)*step(abs(fract(gs)*8.0-1.0),0.6)*smoothstep(0.1,0.06,abs(abs(u-gside)-1.25));
        alb = mix(alb, vec3(0.6), clamp(slot,0.0,1.0));
        // diffuse light pools from the gantries
        vec3 col = alb*(0.55*lightPool(s)+0.10);
        // wet film: fresnel reflection of the mirrored scene (pre-blurred along the view-vertical for rough-water streaks)
        vec3 V = normalize(uCamPos - vW); float cosT = clamp(V.y,0.0,1.0);
        float puddle = smoothstep(0.38,0.62,fbm(vW.xz*0.11+vec2(3.0,9.0)));
        float wet = uWet*(0.55+0.45*puddle)*(1.0-0.55*kb)*(1.0-0.3*run);
        float F = 0.045 + 0.955*pow(1.0-cosT,4.0);
        vec2 pert = (vec2(vnoise(vW.xz*2.3+uTime*0.0), vnoise(vW.xz*2.3+19.0))-0.5);
        vec4 rc = uReflVP*vec4(vW + vec3(pert.x,0.0,pert.y)*0.12,1.0); vec2 ruv = rc.xy/rc.w*0.5+0.5;
        vec3 rb = texture2D(tRefl, ruv).rgb; vec3 rs = texture2D(tReflSharp, ruv + pert*0.004).rgb;
        vec3 refl = mix(rb, rs, 0.10+0.30*puddle);
        col += refl*F*wet*1.15;
        col = applyFog(col, vDist);
        gl_FragColor = vec4(col,1.0);
      }`,
  });
  const road = new THREE.Mesh(ribbon(S_MIN, S_MAX, 2.0, [[-9.2, 0], [-7.8, 0], [-6.5, 0], [0, 0], [6.5, 0], [7.8, 0], [9.2, 0]]), roadMat);
  road.layers.set(MAIN_ONLY); road.frustumCulled = false;
  scene.add(road); out.road = road;

  // ------------------------------------------------------------------ barriers (concrete / tecpro with red-white through the corner)
  const wallMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...fogU },
    vertexShader: /* glsl */ `attribute vec2 aSU; varying vec2 vUv; varying vec2 vSU; varying float vDist; varying float vY;
      void main(){ vUv = uv; vSU = aSU; vY = position.y; vec4 mv = modelViewMatrix*vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec2 vSU; varying float vDist; varying float vY; ${GLSL.hash} ${GLSL.noise} ${FOG_GLSL} ${POOL_GLSL}
      void main(){ float s = vSU.x;
        float blockId = floor(s/4.0); float seam = smoothstep(0.06,0.02,abs(fract(s/4.0)-0.5)-0.47);
        vec3 conc = vec3(0.30,0.31,0.33)*(0.8+0.4*vnoise(vec2(s*0.7,vY*3.0)));
        float corner = smoothstep(425.0,440.0,s)*(1.0-smoothstep(565.0,580.0,s)) ;
        float rw = step(0.5, fract(blockId*0.5));
        vec3 tec = mix(vec3(0.55,0.03,0.045), vec3(0.62), rw);
        // sponsor-ish banding elsewhere: occasional red and white boards
        float h = hash11(blockId*1.7+3.0);
        vec3 board = h<0.22 ? vec3(0.50,0.03,0.04) : (h<0.4 ? vec3(0.6) : conc);
        vec3 alb = mix(mix(conc, board, step(0.25,vY)*step(vY,0.95)*0.85), tec, corner);
        alb *= 1.0 - 0.5*seam;
        vec3 col = alb*(0.50*lightPool(s)+0.12)*smoothstep(-0.2,0.5,vY);
        gl_FragColor = vec4(applyFog(col, vDist),1.0); }`,
  });
  for (const sgn of [-1, 1]) {
    const wall = new THREE.Mesh(ribbon(S_MIN, S_MAX, 2.0, [[sgn * 9.2, 0], [sgn * 9.2, 1.1], [sgn * 9.75, 1.1], [sgn * 9.75, 0]]), wallMat);
    wall.frustumCulled = false; scene.add(wall);
  }
  // catch fence (semi-transparent mesh) + posts
  const fenceMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { ...fogU },
    vertexShader: /* glsl */ `attribute vec2 aSU; varying vec2 vSU; varying float vDist; varying float vY; void main(){ vSU = aSU; vY = position.y; vec4 mv = modelViewMatrix*vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vSU; varying float vDist; varying float vY; ${FOG_GLSL} ${POOL_GLSL}
      void main(){ float gx = abs(fract(vSU.x*6.0)-0.5), gy = abs(fract(vY*6.0)-0.5);
        float wire = max(smoothstep(0.42,0.5,gx), smoothstep(0.42,0.5,gy));
        float cable = smoothstep(0.04,0.0,abs(fract(vY/0.75)-0.5)-0.46);
        float a = mix(0.10, 0.55, max(wire, cable)) * mix(1.0, 0.45, smoothstep(10.0,60.0,vDist));
        vec3 col = vec3(0.26,0.27,0.29)*(0.5*lightPool(vSU.x)+0.15);
        gl_FragColor = vec4(applyFog(col, vDist), a); }`,
  });
  for (const sgn of [-1, 1]) {
    const f = new THREE.Mesh(ribbon(S_MIN, S_MAX, 2.0, [[sgn * 9.5, 1.1], [sgn * 9.5, 4.4]]), fenceMat);
    f.frustumCulled = false; f.renderOrder = 5; f.layers.set(MAIN_ONLY); scene.add(f);
  }
  const darkMetal = new THREE.MeshLambertMaterial({ color: 0x15171a });
  const greyMetal = new THREE.MeshLambertMaterial({ color: 0x3a3d42 });
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V3 = new THREE.Vector3(), SC = new THREE.Vector3(), YAX = new THREE.Vector3(0, 1, 0);
  const place = (mesh, i, s, u, y, sx, sy, sz, yawOff = 0, tilt = 0) => {
    pathAt(s, P);
    Q.setFromAxisAngle(YAX, P.psi + yawOff);
    if (tilt) { const q2 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt); Q.multiply(q2); }
    V3.set(P.x + P.rx * u, y, P.z + P.rz * u); SC.set(sx, sy, sz);
    mesh.setMatrixAt(i, M4.compose(V3, Q, SC));
  };
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  {
    const ns = Math.floor((S_MAX - S_MIN) / 4);
    const posts = new THREE.InstancedMesh(unitBox, greyMetal, ns * 2);
    let k = 0;
    for (let i = 0; i < ns; i++) for (const sgn of [-1, 1]) place(posts, k++, S_MIN + i * 4, sgn * 9.55, 2.75, 0.09, 3.4, 0.09);
    posts.frustumCulled = false; scene.add(posts);
  }

  // ------------------------------------------------------------------ floodlight gantries (poles, arms, HDR light panels)
  {
    const s0 = Math.ceil(S_MIN / GANTRY_STEP) * GANTRY_STEP, n = Math.floor((S_MAX - s0) / GANTRY_STEP) + 1;
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(34, 35, 38), fog: true });
    const lamps = new THREE.InstancedMesh(unitBox, lampMat, n * 2);
    const poles = new THREE.InstancedMesh(unitBox, darkMetal, n * 4);
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) {
      const s = s0 + i * GANTRY_STEP;
      for (const sgn of [-1, 1]) {
        place(lamps, a++, s, sgn * 4.9, 10.6, 3.0, 0.22, 1.05, 0, sgn * 0.0);
        place(poles, b++, s, sgn * 10.6, 5.6, 0.28, 11.2, 0.28);
        place(poles, b++, s, sgn * 7.6, 11.0, 6.2, 0.22, 0.22);
      }
    }
    lamps.frustumCulled = false; poles.frustumCulled = false;
    scene.add(lamps, poles); out.lamps = lamps;
  }

  // ------------------------------------------------------------------ buildings (instanced boxes, procedural lit windows)
  {
    const list = [];
    const add = (s, u, w, h, d, tint, band) => list.push({ s, u, w, h, d, tint, band, seed: R() * 100 });
    for (let s = S_MIN; s < 600; s += 15 + R() * 12) {
      // left side: tall apartment blocks hard against the track
      add(s, -(21 + R() * 6), 16 + R() * 10, 16 + R() * 34, 18, R() < 0.3 ? 1 : 0, 0);
      if (R() < 0.8) add(s + 7, -(50 + R() * 25), 22 + R() * 14, 30 + R() * 50, 26, 0, 0);
      // right side: buildings except along the marina stretch
      const marina = s > 300 && s < 475;
      if (!marina) add(s + 4, 22 + R() * 8, 16 + R() * 10, 12 + R() * 30, 18, R() < 0.25 ? 1 : 0, 0);
      add(s + 9, (marina ? 95 : 52) + R() * 30, 22 + R() * 14, 26 + R() * 52, 26, 0, 0);
    }
    for (let s = 600; s < S_MAX; s += 26 + R() * 14) { // skyline behind the grandstands
      add(s, -(70 + R() * 30), 24 + R() * 14, 40 + R() * 50, 26, 0, 0);
      add(s + 9, 74 + R() * 30, 24 + R() * 14, 40 + R() * 50, 26, 0, 0);
    }
    for (let s = 584; s < 870; s += 40) add(s + 20, -19.5, 40, 9.5, 13, 2, 1); // pit complex / paddock club (band windows)
    const g = unitBox.clone(); g.translate(0, 0.5, 0);
    const seeds = new Float32Array(list.length * 4);
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...fogU },
      vertexShader: /* glsl */ `attribute vec4 aSeed; varying vec2 vF; varying vec3 vN; varying vec4 vSeed; varying float vDist; varying float vH; varying vec2 vSize;
        void main(){ vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vN = normal; vSeed = aSeed; vH = position.y*sc.y;
          vF = abs(normal.x)>0.5 ? vec2(position.z*sc.z, position.y*sc.y) : vec2(position.x*sc.x, position.y*sc.y);
          vSize = abs(normal.x)>0.5 ? vec2(sc.z, sc.y) : vec2(sc.x, sc.y);
          vec4 mv = modelViewMatrix*instanceMatrix*vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `varying vec2 vF; varying vec3 vN; varying vec4 vSeed; varying float vDist; varying float vH; varying vec2 vSize; ${GLSL.hash} ${FOG_GLSL}
        void main(){
          vec3 wall = vSeed.y>1.5 ? vec3(0.05,0.052,0.058) : (vSeed.y>0.5 ? vec3(0.30,0.24,0.16) : vec3(0.035,0.037,0.045));
          float lowLit = exp(-vH/9.0);                      // street-level spill from the track lights
          vec3 col = wall*(0.10 + 1.3*lowLit);
          if(vN.y < 0.5){
            vec2 cell = vSeed.z>0.5 ? vec2(2.2,4.2) : vec2(3.1,3.0);
            vec2 f = vF + vec2(vSize.x*0.5 + vSeed.x*7.0, 0.0);
            vec2 id = floor(f/cell), q = fract(f/cell);
            float r = hash12(id + vSeed.x*31.0), r2 = hash12(id*1.7 + vSeed.x*13.0 + 5.0);
            float lit = step(vSeed.z>0.5 ? 0.25 : 0.56, r);
            vec2 wsz = vSeed.z>0.5 ? vec2(0.92,0.5) : vec2(0.58,0.55);
            float win = step(abs(q.x-0.5), wsz.x*0.5)*step(abs(q.y-0.52), wsz.y*0.5)*step(1.5, vH);
            vec3 wc = mix(vec3(1.0,0.66,0.34), vec3(1.0,0.86,0.66), r2); if(r2>0.86) wc = vec3(0.78,0.86,1.0);
            col = mix(col, wc*(0.9+2.6*r2*r2), win*lit);
            col = mix(col, vec3(0.006), win*(1.0-lit)*0.8);
          }
          gl_FragColor = vec4(applyFog(col, vDist),1.0); }`,
    });
    const mesh = new THREE.InstancedMesh(g, mat, list.length);
    list.forEach((b, i) => { place(mesh, i, b.s, b.u, 0, b.w, b.h, b.d); seeds.set([b.seed, b.tint, b.band, 0], i * 4); });
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
    mesh.frustumCulled = false; scene.add(mesh); out.buildings = mesh;
  }

  // ------------------------------------------------------------------ marina: yacht hulls, masts and strings of bulbs (right side, s 300–480)
  {
    const masts = [], bulbs = [], bcol = [];
    const hullMat = new THREE.MeshLambertMaterial({ color: 0x8f949c });
    const hulls = new THREE.InstancedMesh(unitBox, hullMat, 40); let hk = 0;
    for (let i = 0; i < 26; i++) {
      const s = 290 + R() * 200, u = 16 + R() * 60, h = 20 + R() * 16;
      masts.push({ s, u, h });
      if (hk < 40) place(hulls, hk++, s, u, 1.6, 6 + R() * 3, 3.2, 22 + R() * 12);
      const top = trackPos(s, u, h + 3), e1 = trackPos(s + 11, u, 4), e2 = trackPos(s - 11, u, 4);
      for (const e of [e1, e2]) for (let k = 1; k < 16; k++) { const f = k / 16; bulbs.push(top.x + (e.x - top.x) * f, top.y + (e.y - top.y) * f - Math.sin(f * Math.PI) * 1.2, top.z + (e.z - top.z) * f); bcol.push(2.6, 2.1, 1.4); }
    }
    hulls.count = hk; hulls.frustumCulled = false; scene.add(hulls);
    const mm = new THREE.InstancedMesh(unitBox, new THREE.MeshLambertMaterial({ color: 0xb9bcc2 }), masts.length);
    masts.forEach((m, i) => place(mm, i, m.s, m.u, m.h / 2 + 3, 0.22, m.h, 0.22));
    mm.frustumCulled = false; scene.add(mm);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(bcol, 3));
    const pm = new THREE.PointsMaterial({ size: 0.34, vertexColors: true, sizeAttenuation: true, fog: true });
    const pts = new THREE.Points(g, pm); pts.frustumCulled = false; scene.add(pts);
  }

  // ------------------------------------------------------------------ grandstands (cheap shader crowd), roofs with light lines
  const standMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...fogU, uTime: U.time },
    vertexShader: /* glsl */ `attribute vec2 aSU; varying vec2 vUv; varying vec2 vSU; varying float vDist; varying float vY;
      void main(){ vUv = uv; vSU = aSU; vY = position.y; vec4 mv = modelViewMatrix*vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec2 vSU; varying float vDist; varying float vY; uniform float uTime; ${GLSL.hash} ${FOG_GLSL}
      vec3 shirt(float r){ return r<0.46 ? vec3(0.85,0.25,0.03) : r<0.60 ? vec3(0.55,0.03,0.03) : r<0.74 ? vec3(0.02,0.02,0.025) : r<0.86 ? vec3(0.6,0.6,0.62) : r<0.94 ? vec3(0.03,0.22,0.14) : vec3(0.06,0.1,0.4); }
      void main(){
        float s = vSU.x; float row = vUv.x;                    // metres up the profile
        vec3 col;
        if(row < 1.6){                                          // front fascia with advert boards
          float id = floor(s/9.0); float h = hash11(id*3.1);
          col = (h<0.3 ? vec3(0.5,0.03,0.04) : h<0.55 ? vec3(0.55) : vec3(0.03,0.032,0.036))*0.6;
        } else {
          vec2 cell = vec2(s/0.62, (row-1.6)/0.98); vec2 id = floor(cell), q = fract(cell)-0.5;
          float r = hash12(id), r2 = hash12(id*1.31+7.0);
          float aisle = step(abs(mod(s,26.0)-13.0), 0.9);
          float bob = 0.5+0.5*sin(uTime*(5.0+4.0*r2)+r*40.0);
          float body = smoothstep(0.48,0.30,length(q*vec2(1.0,0.8)+vec2(0.0,0.1-0.08*bob)));
          float head = smoothstep(0.17,0.10,length(q-vec2(0.0,0.26+0.06*bob)));
          col = vec3(0.012);
          col = mix(col, shirt(r)*(0.25+0.5*r2), body*step(r2,0.93));
          col = mix(col, vec3(0.42,0.27,0.19)*(0.5+0.5*r2), head*step(r2,0.93));
          col = mix(col, vec3(0.05,0.05,0.055), aisle);
          col *= 0.75 + 0.5*smoothstep(0.0,20.0,row);          // upper tiers catch more floodlight
        }
        gl_FragColor = vec4(applyFog(col*1.25, vDist),1.0); }`,
  });
  const standProfile = (sgn) => [[sgn * 12.4, 0], [sgn * 12.4, 1.6], [sgn * 37, 16.1]];
  const backMat = new THREE.MeshLambertMaterial({ color: 0x090a0c, side: THREE.DoubleSide });
  const addStand = (sgn, s0, s1, roof) => {
    const m = new THREE.Mesh(ribbon(s0, s1, 3.0, standProfile(sgn)), standMat); m.frustumCulled = false; scene.add(m);
    const back = new THREE.Mesh(ribbon(s0, s1, 6.0, [[sgn * 37, 16.1], [sgn * 37, roof ? 20.5 : 18], [sgn * 39, roof ? 20.5 : 18], [sgn * 39, 0]]), backMat); back.frustumCulled = false; scene.add(back);
    if (roof) {
      const r = new THREE.Mesh(ribbon(s0, s1, 6.0, [[sgn * 39, 20.5], [sgn * 11.5, 18.4], [sgn * 11.5, 18.0], [sgn * 39, 20.0]]), backMat); r.frustumCulled = false; scene.add(r);
    }
  };
  addStand(1, 580, HERO.s0, true); addStand(1, HERO.s1, S_MAX, true);
  addStand(-1, 872, S_MAX, true);
  // hero-stand concrete tiers (people are real instances there)
  {
    const tier = new THREE.Mesh(ribbon(HERO.s0, HERO.s1, 3.0, standProfile(1)), new THREE.MeshLambertMaterial({ color: 0x0c0d10, side: THREE.DoubleSide }));
    tier.frustumCulled = false; scene.add(tier);
    const back = new THREE.Mesh(ribbon(HERO.s0, HERO.s1, 6.0, [[37, 16.1], [37, 17.6], [39, 17.6], [39, 0]]), backMat); back.frustumCulled = false; scene.add(back);
  }
  // roof-edge and fascia light lines (HDR emissive strips) + pit-building fascia lights
  {
    const lineMat = new THREE.ShaderMaterial({
      uniforms: { ...fogU }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec2 aSU; varying vec2 vSU; varying float vDist; void main(){ vSU = aSU; vec4 mv = modelViewMatrix*vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `varying vec2 vSU; varying float vDist; ${FOG_GLSL} void main(){ float seg = step(0.12, fract(vSU.x/7.0)); gl_FragColor = vec4(applyFog(vec3(9.0,9.4,10.0)*seg, vDist),1.0); }`,
    });
    const strip = (s0, s1, u, y, h = 0.28) => { const m = new THREE.Mesh(ribbon(s0, s1, 4.0, [[u, y], [u, y + h]]), lineMat); m.frustumCulled = false; scene.add(m); };
    strip(580, HERO.s0, 11.6, 17.7); strip(HERO.s1, S_MAX, 11.6, 17.7); strip(872, S_MAX, -11.6, 17.7);
    strip(580, HERO.s0, 12.3, 1.75, 0.14); strip(872, S_MAX, -12.3, 1.75, 0.14);
    strip(584, 868, -12.9, 9.7, 0.2); strip(584, 868, -12.9, 4.6, 0.12);
  }

  // ------------------------------------------------------------------ HERO GRANDSTAND: people, rails, stairs, flags, floodlight banks
  buildHero(ctx, U, out, fogU, R, place);

  // ------------------------------------------------------------------ lighting for built-in materials (car, metal)
  scene.add(new THREE.HemisphereLight(0x9fb2d8, 0x1a1c20, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(0.3, 1, 0.2); scene.add(key); out.key = key;
  out.gantryLights = [];
  for (let i = 0; i < 4; i++) { const pl = new THREE.PointLight(0xf2f6ff, 900, 60, 1.8); scene.add(pl); out.gantryLights.push(pl); }
  return out;
}

// =====================================================================================================================
function buildHero(ctx, U, out, fogU, R, place) {
  const { scene, MAIN_ONLY } = out;
  const P = {};
  const rowU = (r) => 13.0 + 0.86 * r, rowY = (r) => 1.75 + 0.51 * r;
  const ROWS = 27;
  const isAisle = (s) => Math.abs(((s - 940) % 26 + 26) % 26 - 13) > 12.0; // stair aisle every 26 m
  // --- people -------------------------------------------------------------------------------------------------------
  {
    const parts = [];
    const addBox = (w, h, d, x, y, z, part) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); const n = g.attributes.position.count; g.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1)); parts.push(g); };
    addBox(0.44, 0.62, 0.24, 0, 1.06, 0, 0);                 // torso
    addBox(0.20, 0.23, 0.21, 0, 1.52, 0, 1);                 // head
    addBox(0.095, 0.56, 0.095, -0.275, -0.26, 0, 2);         // left arm (modelled hanging from the shoulder pivot at origin)
    addBox(0.095, 0.56, 0.095, 0.275, -0.26, 0, 3);          // right arm
    // merge manually
    let nv = 0; parts.forEach((g) => (nv += g.attributes.position.count));
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), part = new Float32Array(nv), idx = [];
    let o = 0;
    for (const g of parts) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); part.set(g.attributes.aPart.array, o); for (const i of g.index.array) idx.push(i + o); o += g.attributes.position.count; }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(part, 1)); g.setIndex(idx);
    const iPos = [], iCol = [], iSeed = [];
    const shirts = [[0.85, 0.24, 0.03], [0.90, 0.33, 0.05], [0.55, 0.03, 0.03], [0.03, 0.03, 0.035], [0.62, 0.62, 0.64], [0.03, 0.24, 0.15], [0.07, 0.11, 0.42], [0.75, 0.55, 0.05]];
    const weights = [0.30, 0.16, 0.15, 0.14, 0.10, 0.07, 0.05, 0.03];
    const pick = () => { let r = R(), k = 0; while (r > weights[k] && k < weights.length - 1) { r -= weights[k]; k++; } return shirts[k]; };
    for (let r = 0; r < ROWS; r++) {
      for (let s = HERO.s0 + 0.3 + R() * 0.3; s < HERO.s1; s += 0.50 + R() * 0.16) {
        if (isAisle(s)) continue;
        if (R() < 0.04) continue;
        pathAt(s, P);
        const u = rowU(r) + (R() - 0.5) * 0.2;
        iPos.push(P.x + P.rx * u, rowY(r) - 0.85 + (R() - 0.5) * 0.08, P.z + P.rz * u, P.psi + Math.PI / 2 + (R() - 0.5) * 0.7); // yaw: face the track
        const c = pick(); iCol.push(c[0], c[1], c[2]);
        iSeed.push(R(), R(), R(), R());
      }
    }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(iPos), 4));
    g.setAttribute('iCol', new THREE.InstancedBufferAttribute(new Float32Array(iCol), 3));
    g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(new Float32Array(iSeed), 4));
    g.instanceCount = iPos.length / 4;
    out.peopleCount = g.instanceCount;
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...fogU, uTime: U.time, uFire: U.fire, uFirePos: U.firePos },
      vertexShader: /* glsl */ `
        attribute float aPart; attribute vec4 iPos; attribute vec3 iCol; attribute vec4 iSeed;
        uniform float uTime; varying vec3 vCol; varying vec3 vN; varying float vDist; varying vec3 vW; varying float vPart;
        mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c,-s,s,c); }
        void main(){
          vec3 p = position; vec3 n = normal;
          float ph = iSeed.x*6.2831, sp = 5.0 + iSeed.y*5.0;
          float cheer = smoothstep(0.25, 0.75, iSeed.z);                 // how wild this fan is
          float bounce = abs(sin(uTime*sp*0.5 + ph))*0.16*cheer;
          if(aPart > 1.5){                                               // arms: swing about the shoulder
            float side = aPart > 2.5 ? 1.0 : -1.0;
            float raise = mix(0.25, 2.75, cheer*(0.65+0.35*sin(uTime*sp + ph + side*0.6*iSeed.w)));
            if(iSeed.w > 0.8 && side < 0.0) raise = 0.3;                 // some fans raise one arm only
            p.x -= side*0.275; p.xy = rot(-side*raise) * p.xy; n.xy = rot(-side*raise) * n.xy; p.x += side*0.275;
            p.y += 1.33;
          }
          p.y += bounce; p *= 0.92 + 0.16*iSeed.w;
          float yaw = iPos.w; float c = cos(yaw), s = sin(yaw);
          p.xz = vec2(p.x*c + p.z*s, -p.x*s + p.z*c); n.xz = vec2(n.x*c + n.z*s, -n.x*s + n.z*c);
          vec3 w = p + iPos.xyz; vW = w; vN = n; vPart = aPart;
          vec3 skin = mix(vec3(0.50,0.32,0.22), vec3(0.22,0.13,0.08), step(0.8, iSeed.y));
          vec3 hat = iSeed.w < 0.35 ? iCol : skin;
          vCol = aPart < 0.5 ? iCol : (aPart < 1.5 ? mix(skin, hat, step(1.56, position.y)) : (iSeed.x < 0.45 ? skin : iCol));
          vec4 mv = viewMatrix*vec4(w,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv;
        }`,
      fragmentShader: /* glsl */ `varying vec3 vCol; varying vec3 vN; varying float vDist; varying vec3 vW; varying float vPart; uniform float uFire; uniform vec3 uFirePos; ${FOG_GLSL}
        void main(){ vec3 n = normalize(vN);
          float l = 0.20 + 0.85*max(dot(n, normalize(vec3(0.15,0.75,-0.3))),0.0) + 0.35*max(n.y,0.0);
          vec3 col = vCol*l*0.95;
          float fd = length(vW - uFirePos);
          col += vCol*vec3(1.0,0.55,0.22)*uFire*6.0/(1.0+fd*fd*0.02) + vec3(1.0,0.5,0.2)*uFire*0.25/(1.0+fd*fd*0.05);
          gl_FragColor = vec4(applyFog(col, vDist),1.0); }`,
    });
    const people = new THREE.Mesh(g, mat); people.frustumCulled = false; people.layers.set(MAIN_ONLY);
    scene.add(people); out.people = people;
  }
  // --- stairs: lit step noses + side rails ------------------------------------------------------------------------------
  {
    const noseMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.3, 0.35) });
    const stepMat = new THREE.MeshLambertMaterial({ color: 0x2a2c30 });
    const railMat = new THREE.MeshLambertMaterial({ color: 0x8a8e96 });
    const aisles = []; for (let s = 940 - 13; s < HERO.s1; s += 26) if (s > HERO.s0 + 2) aisles.push(s);
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const noses = new THREE.InstancedMesh(unitBox, noseMat, aisles.length * ROWS);
    const steps = new THREE.InstancedMesh(unitBox, stepMat, aisles.length * ROWS);
    const rails = new THREE.InstancedMesh(unitBox, railMat, aisles.length * 4);
    let k = 0, kr = 0;
    const slope = Math.atan2(0.51, 0.86), len = Math.hypot(0.86, 0.51) * ROWS;
    for (const s of aisles) {
      for (let r = 0; r < ROWS; r++) { place(noses, k, s, rowU(r) - 0.42, rowY(r) - 0.80, 0.07, 0.035, 1.5); place(steps, k, s, rowU(r), rowY(r) - 1.06, 0.86, 0.5, 1.7); k++; }
      for (const side of [-1, 1]) for (const hgt of [0.25, 0.95]) {
        pathAt(s + side * 1.0, P);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), P.psi);
        q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -slope)); // tilt along the lateral (local −X = right)
        const u = rowU(ROWS / 2), y = rowY(ROWS / 2) - 0.85 + hgt;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(P.x + P.rx * u, y, P.z + P.rz * u), q, new THREE.Vector3(len, 0.05, 0.05));
        rails.setMatrixAt(kr++, m);
      }
    }
    noses.frustumCulled = steps.frustumCulled = rails.frustumCulled = false;
    noses.layers.set(MAIN_ONLY);
    scene.add(noses, steps, rails);
  }
  // --- front fence rails (horizontal tubes) + posts, stand front railing, yellow light bars on the barrier -----------------
  {
    const railMat = new THREE.ShaderMaterial({ uniforms: { ...fogU }, side: THREE.DoubleSide,
      vertexShader: `varying float vDist; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying float vDist; ${FOG_GLSL} void main(){ gl_FragColor = vec4(applyFog(vec3(0.16,0.17,0.185), vDist),1.0); }` });
    for (const [u, ys, h] of [[10.7, [1.5, 2.05, 2.6, 3.15, 3.7], 0.07], [12.3, [2.15, 2.75], 0.06]]) for (const y of ys) {
      const m = new THREE.Mesh(ribbon(HERO.s0 - 40, HERO.s1 + 40, 4.0, [[u, y], [u, y + h]]), railMat); m.frustumCulled = false; scene.add(m);
    }
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const n = Math.floor((HERO.s1 - HERO.s0 + 80) / 3);
    const posts = new THREE.InstancedMesh(unitBox, new THREE.MeshLambertMaterial({ color: 0x4a4d53 }), n * 2);
    for (let i = 0; i < n; i++) { place(posts, i * 2, HERO.s0 - 40 + i * 3, 10.7, 2.45, 0.09, 2.7, 0.09); place(posts, i * 2 + 1, HERO.s0 - 40 + i * 3 + 1.5, 12.3, 2.3, 0.07, 1.1, 0.07); }
    posts.frustumCulled = false; scene.add(posts);
    const barMat = new THREE.ShaderMaterial({ uniforms: { ...fogU }, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec2 aSU; varying vec2 vSU; varying float vDist; void main(){ vSU = aSU; vec4 mv = modelViewMatrix*vec4(position,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `varying vec2 vSU; varying float vDist; ${GLSL.hash} ${FOG_GLSL} void main(){ float id = floor(vSU.x/3.4); float on = step(0.2, fract(vSU.x/3.4))*step(fract(vSU.x/3.4),0.8);
        vec3 c = hash11(id*1.3) < 0.7 ? vec3(4.5,3.0,0.45) : vec3(5.0,5.0,5.2); gl_FragColor = vec4(applyFog(c*on, vDist),1.0); }` });
    const bar = new THREE.Mesh(ribbon(HERO.s0 - 40, HERO.s1 + 40, 4.0, [[9.15, 1.12], [9.15, 1.24]]), barMat); bar.frustumCulled = false; bar.layers.set(MAIN_ONLY); scene.add(bar);
  }
  // --- floodlight banks on masts behind the stand -------------------------------------------------------------------
  {
    const disc = new THREE.CircleGeometry(0.62, 20);
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(42, 43, 46), side: THREE.DoubleSide, fog: true });
    const banks = []; for (let s = HERO.s0 + 18; s < HERO.s1 + 60; s += 52) banks.push(s);
    const lamps = new THREE.InstancedMesh(disc, lampMat, banks.length * 12);
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const frames = new THREE.InstancedMesh(unitBox, new THREE.MeshLambertMaterial({ color: 0x1c1e22 }), banks.length * 2);
    let k = 0, kf = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (const s of banks) {
      pathAt(s, P);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), P.psi + Math.PI / 2); // disc normal (+Z) → pointing to the track (−right)
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.35));
      for (let j = 0; j < 2; j++) for (let i = 0; i < 6; i++) {
        const along = (i - 2.5) * 1.75, y = 33.5 + j * 1.75;
        lamps.setMatrixAt(k++, M.compose(new THREE.Vector3(P.x + P.rx * 43 + P.fx * along, y, P.z + P.rz * 43 + P.fz * along), q, new THREE.Vector3(1, 1, 1)));
      }
      place(frames, kf++, s, 43.6, 34.4, 0.4, 4.2, 11.5);
      place(frames, kf++, s, 44.2, 16.5, 0.7, 33, 0.7);
    }
    lamps.frustumCulled = frames.frustumCulled = false; scene.add(lamps, frames);
  }
  // --- flags --------------------------------------------------------------------------------------------------------
  {
    const NF = 64;
    const g0 = new THREE.PlaneGeometry(1, 1, 14, 8); g0.translate(0.5, 0, 0);
    const g = new THREE.InstancedBufferGeometry(); g.index = g0.index; g.setAttribute('position', g0.attributes.position); g.setAttribute('uv', g0.attributes.uv);
    const iPos = [], iPar = [];
    const pg = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 5), new THREE.MeshLambertMaterial({ color: 0x9a9da3 }), NF);
    const types = [0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 4, 4, 5, 6, 7];
    out.flagPoles = pg; out.flags = [];
    for (let i = 0; i < NF; i++) {
      const s = HERO.s0 + 6 + R() * (HERO.s1 - HERO.s0 - 12), r = 2 + Math.floor(R() * (ROWS - 3));
      const type = types[Math.floor(R() * types.length)];
      const big = R() < 0.3 ? 1.5 : 1.0;
      out.flags.push({ s, u: rowU(r), y: rowY(r) + 0.5, len: 2.6 + R() * 1.8, w: (1.25 + R() * 0.5) * big, h: (0.82 + R() * 0.3) * big, type, seed: R() * 10, lean: (R() - 0.5) * 0.5 });
      iPos.push(0, 0, 0, 0); iPar.push(0, 0, type, R() * 10);
    }
    out.flagPos = new THREE.InstancedBufferAttribute(new Float32Array(iPos), 4); out.flagPar = new THREE.InstancedBufferAttribute(new Float32Array(iPar), 4);
    g.setAttribute('iPos', out.flagPos); g.setAttribute('iPar', out.flagPar); g.instanceCount = NF;
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { ...fogU, uTime: U.time, uRight: { value: new THREE.Vector3() }, uFire: U.fire },
      vertexShader: /* glsl */ `attribute vec4 iPos; attribute vec4 iPar; uniform float uTime; uniform vec3 uRight; varying vec2 vUv; varying float vType; varying float vDist; varying float vShade;
        void main(){ vUv = uv; vType = iPar.z; float w = iPar.x, h = iPar.y, sd = iPar.w;
          float x = position.x, wave = sin(x*5.5 - uTime*9.0 + sd)*0.16*x + sin(x*11.0 - uTime*14.0 + sd*2.0)*0.05*x;
          vec3 along = normalize(uRight*cos(iPos.w) + vec3(-uRight.z,0.0,uRight.x)*sin(iPos.w));
          vec3 perp = vec3(-along.z,0.0,along.x);
          vec3 p = iPos.xyz + along*x*w + vec3(0.0,1.0,0.0)*(position.y*h - x*x*0.10*w) + perp*wave*w;
          vShade = 0.75 + 0.9*cos(x*5.5 - uTime*9.0 + sd)*0.3;
          vec4 mv = viewMatrix*vec4(p,1.0); vDist = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying float vType; varying float vDist; varying float vShade; uniform float uFire; ${FOG_GLSL}
        void main(){ vec2 u = vUv; vec3 c; float t = vType;
          vec3 OR = vec3(0.90,0.27,0.03), RD = vec3(0.62,0.03,0.04), WH = vec3(0.72), BK = vec3(0.02), GR = vec3(0.03,0.36,0.14), YL = vec3(0.85,0.6,0.04), BL = vec3(0.03,0.07,0.33);
          if(t<0.5) c = OR;
          else if(t<1.5) c = (abs(u.y-0.5)<0.07 || abs(u.y-0.78)<0.045 || abs(u.y-0.22)<0.045) ? BK : OR;          // team flag with black bars
          else if(t<2.5) c = mod(floor(u.x*6.0)+floor(u.y*4.0),2.0)<0.5 ? BK : WH;                                  // chequered
          else if(t<3.5) c = u.y>0.5 ? RD : WH;                                                                      // red over white
          else if(t<4.5) c = u.x<0.333 ? GR : (u.x<0.666 ? WH : RD);                                                 // tricolour
          else if(t<5.5) c = (u.y>0.75||u.y<0.25) ? RD : YL;                                                         // red-yellow-red
          else if(t<6.5){ float d1 = abs(u.x-u.y), d2 = abs(u.x-(1.0-u.y)); c = (abs(u.x-0.5)<0.07||abs(u.y-0.5)<0.1) ? RD : ((abs(u.x-0.5)<0.12||abs(u.y-0.5)<0.17||d1<0.07||d2<0.07) ? WH : BL); } // union-style
          else c = mix(OR, WH, step(0.5, fract(u.x*2.0)));
          vec3 col = c*vShade*(0.85 + uFire*1.2);
          gl_FragColor = vec4(applyFog(col, vDist),1.0); }`,
    });
    const flags = new THREE.Mesh(g, mat); flags.frustumCulled = false; flags.layers.set(MAIN_ONLY); pg.frustumCulled = false; pg.layers.set(MAIN_ONLY);
    scene.add(flags, pg); out.flagMesh = flags; out.flagMat = mat;
  }
}

/** per-frame update of animated hero-stand flags (poles sway; cloth follows the pole tip) */
const _P = {}, _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _A = new THREE.Vector3(), _B = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
export function updateFlags(out, t) {
  const arrP = out.flagPos.array, arrQ = out.flagPar.array;
  out.flags.forEach((f, i) => {
    pathAt(f.s, _P);
    const sway = Math.sin(t * 3.1 + f.seed) * 0.28 + Math.sin(t * 5.3 + f.seed * 2.1) * 0.1;
    const leanS = f.lean + sway, leanU = 0.12 * Math.sin(t * 2.3 + f.seed * 1.7) - 0.15;
    _A.set(_P.x + _P.rx * f.u, f.y, _P.z + _P.rz * f.u);
    const dir = _B.set(_P.fx * Math.sin(leanS) + _P.rx * Math.sin(leanU), 1, _P.fz * Math.sin(leanS) + _P.rz * Math.sin(leanU)).normalize();
    const tip = dir.clone().multiplyScalar(f.len).add(_A);
    _Q.setFromUnitVectors(_UP, dir);
    _M.compose(_A.clone().addScaledVector(dir, f.len / 2), _Q, new THREE.Vector3(1, f.len, 1));
    out.flagPoles.setMatrixAt(i, _M);
    arrP[i * 4] = tip.x - dir.x * f.h * 0.5; arrP[i * 4 + 1] = tip.y - dir.y * f.h * 0.5; arrP[i * 4 + 2] = tip.z - dir.z * f.h * 0.5;
    arrP[i * 4 + 3] = 1.9 + Math.sin(t * 2.0 + f.seed) * 0.5 - sway * 1.2; // cloth heading (rad) relative to track-right
    arrQ[i * 4] = f.w; arrQ[i * 4 + 1] = f.h;
  });
  out.flagPoles.instanceMatrix.needsUpdate = true; out.flagPos.needsUpdate = true; out.flagPar.needsUpdate = true;
  pathAt((HERO.s0 + HERO.s1) / 2, _P);
  out.flagMat.uniforms.uRight.value.set(_P.rx, 0, _P.rz);
}
