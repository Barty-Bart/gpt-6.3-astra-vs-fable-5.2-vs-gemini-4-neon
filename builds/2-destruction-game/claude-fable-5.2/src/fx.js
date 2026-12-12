// Visual effects: soft particles (dust / smoke / fire / sparks), cheap ballistic
// "crumbs" (non-colliding debris chips + glass shards), shockwave rings, scorch
// decals, pooled flash lights, screen shake and hit-stop.
import * as THREE from 'three';
import { clamp, rand, terrainY, CANAL } from './util.js';
import { GRAVITY } from './physics.js';

const PVERT = /* glsl */`
attribute vec4 aColor;
attribute float aSize;
varying vec4 vColor;
uniform float uScale;
#include <fog_pars_vertex>
void main() {
  vColor = aColor;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(aSize * uScale / max(0.1, -mvPosition.z), 700.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const PFRAG = /* glsl */`
varying vec4 vColor;
uniform float uAdd;
#include <fog_pars_fragment>
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c) * 4.0;
  float a = smoothstep(1.0, 0.0, d);
  a *= a;
  gl_FragColor = vec4(vColor.rgb * mix(1.0, vColor.a * a, uAdd), mix(vColor.a * a, 1.0, uAdd));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef USE_FOG
    float ff = smoothstep(fogNear, fogFar, vFogDepth);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, vec3(0.0), uAdd), ff * (1.0 - uAdd * 0.5));
  #endif
}`;

class Particles {
  constructor(scene, max, additive) {
    this.max = max; this.cursor = 0; this.alive = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    // life, maxLife, size0, size1, alpha0, drag, grav, r/g/b stored in col
    this.dat = new Float32Array(max * 7);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: PVERT, fragmentShader: PFRAG,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uScale: { value: 600 }, uAdd: { value: additive ? 1 : 0 } }]),
      transparent: true, depthWrite: false, fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 11 : 10;
    scene.add(this.points);
  }
  spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, a, drag, grav) {
    if (!(x + y + z + vx + vy + vz + s0 + s1 < Infinity)) return; // never let a NaN into the vertex buffers
    const i = this.cursor; this.cursor = (i + 1) % this.max;
    const p = i * 3, c = i * 4, d = i * 7;
    this.pos[p] = x; this.pos[p + 1] = y; this.pos[p + 2] = z;
    this.vel[p] = vx; this.vel[p + 1] = vy; this.vel[p + 2] = vz;
    this.col[c] = r; this.col[c + 1] = g; this.col[c + 2] = b; this.col[c + 3] = 0;
    this.dat[d] = life; this.dat[d + 1] = life; this.dat[d + 2] = s0; this.dat[d + 3] = s1;
    this.dat[d + 4] = a; this.dat[d + 5] = drag; this.dat[d + 6] = grav;
    this.size[i] = s0;
  }
  update(dt) {
    const { pos, vel, col, dat, size, max } = this;
    let alive = 0;
    for (let i = 0; i < max; i++) {
      const d = i * 7;
      let life = dat[d];
      if (life <= 0) continue;
      life -= dt; dat[d] = life;
      const p = i * 3;
      if (life <= 0) { size[i] = 0; col[i * 4 + 3] = 0; pos[p + 1] = -1000; continue; }
      alive++;
      const t = 1 - life / dat[d + 1];
      const k = Math.max(0, 1 - dat[d + 5] * dt);
      vel[p] *= k; vel[p + 1] = vel[p + 1] * k + dat[d + 6] * dt; vel[p + 2] *= k;
      pos[p] += vel[p] * dt; pos[p + 1] += vel[p + 1] * dt; pos[p + 2] += vel[p + 2] * dt;
      size[i] = dat[d + 2] + (dat[d + 3] - dat[d + 2]) * (1 - (1 - t) * (1 - t));
      col[i * 4 + 3] = dat[d + 4] * (t < 0.08 ? t / 0.08 : 1) * (1 - t) * (1 - t * t);
    }
    this.alive = alive;
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true;
    g.attributes.aColor.needsUpdate = true;
    g.attributes.aSize.needsUpdate = true;
  }
  clear() { this.dat.fill(0); this.size.fill(0); this.col.fill(0); this.update(0); }
}

const CR_MAX = 2200;
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _c = new THREE.Color();

export class FX {
  constructor(G) {
    this.G = G;
    const scene = G.scene;
    this.dust = new Particles(scene, 1500, false);
    this.fire = new Particles(scene, 1500, true);
    this.dustBudget = 0;

    // --- crumbs ---
    const cg = new THREE.BoxGeometry(1, 1, 1);
    const cm = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 });
    this.crumbs = new THREE.InstancedMesh(cg, cm, CR_MAX);
    this.crumbs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crumbs.frustumCulled = false;
    this.crumbs.castShadow = true;
    this.crumbs.receiveShadow = true;
    this.cr = {
      p: new Float32Array(CR_MAX * 3), v: new Float32Array(CR_MAX * 3),
      r: new Float32Array(CR_MAX * 3), w: new Float32Array(CR_MAX * 3),
      s: new Float32Array(CR_MAX * 3), life: new Float32Array(CR_MAX), rest: new Uint8Array(CR_MAX),
      cursor: 0,
    };
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < CR_MAX; i++) { this.crumbs.setMatrixAt(i, _m); this.crumbs.setColorAt(i, _c.set(0xffffff)); }
    scene.add(this.crumbs);

    // --- shockwave rings ---
    this.rings = [];
    const rg = new THREE.RingGeometry(0.82, 1, 48);
    rg.rotateX(-Math.PI / 2);
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      m.visible = false; m.renderOrder = 12;
      scene.add(m);
      this.rings.push({ m, t: 0, dur: 0, r: 0 });
    }
    this.ringIdx = 0;

    // --- scorch decals ---
    const cv = document.createElement('canvas'); cv.width = cv.height = 128;
    const ctx = cv.getContext('2d');
    const gr = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    gr.addColorStop(0, 'rgba(8,6,5,0.95)'); gr.addColorStop(0.45, 'rgba(15,12,10,0.7)'); gr.addColorStop(1, 'rgba(20,16,12,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 60; i++) { // streaks
      const a = Math.random() * 6.283, r0 = 10 + Math.random() * 20, r1 = 40 + Math.random() * 22;
      ctx.strokeStyle = `rgba(10,8,6,${0.15 + Math.random() * 0.25})`; ctx.lineWidth = 1 + Math.random() * 3;
      ctx.beginPath(); ctx.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); ctx.lineTo(64 + Math.cos(a) * r1, 64 + Math.sin(a) * r1); ctx.stroke();
    }
    const dtex = new THREE.CanvasTexture(cv); dtex.colorSpace = THREE.SRGBColorSpace;
    const dgeo = new THREE.PlaneGeometry(1, 1); dgeo.rotateX(-Math.PI / 2);
    this.decalMat = new THREE.MeshBasicMaterial({ map: dtex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    this.decals = [];
    for (let i = 0; i < 48; i++) {
      const m = new THREE.Mesh(dgeo, this.decalMat); m.visible = false; m.renderOrder = 2;
      scene.add(m); this.decals.push(m);
    }
    this.decalIdx = 0;

    // --- pooled flash lights (constant light count => no shader recompiles) ---
    this.lights = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffa040, 0, 70, 1.6);
      l.position.set(0, -50, 0);
      scene.add(l); this.lights.push({ l, t: 0, dur: 1, i0: 0 });
    }
    this.lightIdx = 0;

    this.trauma = 0;
    this.hitStopT = 0;
    this.hitStopCd = 0;
  }

  setViewport(h, fovDeg) {
    const s = h / (2 * Math.tan((fovDeg * Math.PI) / 360));
    this.dust.mat.uniforms.uScale.value = s;
    this.fire.mat.uniforms.uScale.value = s;
  }

  // ---------- emitters ----------
  dustPuff(x, y, z, scale = 1, count = 3, tint = 0) {
    for (let i = 0; i < count; i++) {
      if (this.dustBudget <= 0) return;
      this.dustBudget--;
      const sh = rand(0.55, 0.78) - tint * 0.25;
      const a = Math.random() * 6.283, sp = rand(0.5, 3.5) * scale;
      this.dust.spawn(
        x + rand(-1, 1) * scale, Math.max(0.3, y + rand(-0.5, 0.8) * scale), z + rand(-1, 1) * scale,
        Math.cos(a) * sp, rand(0.3, 2.2) * scale, Math.sin(a) * sp,
        rand(2.2, 4.6), rand(1.5, 3) * scale, rand(5, 9) * scale,
        sh * 1.02, sh * 0.9, sh * 0.8, rand(0.22, 0.4), 1.2, 0.25);
    }
  }
  smoke(x, y, z, scale = 1, count = 2, dark = 0.12) {
    for (let i = 0; i < count; i++) {
      this.dust.spawn(x + rand(-0.5, 0.5) * scale, y, z + rand(-0.5, 0.5) * scale,
        rand(-1, 1), rand(3, 6), rand(-1, 1),
        rand(1.6, 3.4), rand(1, 1.8) * scale, rand(4, 7) * scale,
        dark, dark * 0.95, dark * 0.9, rand(0.35, 0.55), 0.6, 1.2);
    }
  }
  sparks(x, y, z, count = 10, speed = 14, dx = 0, dy = 0, dz = 0) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), sp = rand(0.3, 1) * speed;
      this.fire.spawn(x, y, z,
        Math.cos(a) * s * sp + dx, Math.abs(u) * sp * 0.9 + dy, Math.sin(a) * s * sp + dz,
        rand(0.35, 0.9), rand(0.25, 0.5), 0.05,
        1.0, rand(0.55, 0.8), 0.25, 1.0, 0.8, GRAVITY * 0.6);
    }
  }
  fireball(x, y, z, r = 5) {
    const n = Math.round(10 + r * 2.5);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.283, u = Math.random() * 2 - 1, s = Math.sqrt(1 - u * u), sp = rand(0.2, 1) * r * 2.6;
      this.fire.spawn(x, y, z, Math.cos(a) * s * sp, Math.abs(u) * sp + 1.5, Math.sin(a) * s * sp,
        rand(0.3, 0.75), r * rand(0.35, 0.6), r * rand(0.8, 1.2),
        1.0, rand(0.34, 0.5), rand(0.06, 0.14), rand(0.4, 0.7), 3.2, 3);
    }
    this.fire.spawn(x, y, z, 0, 0, 0, 0.1, r * 0.9, r * 1.5, 1, 0.7, 0.36, 0.42, 0, 0); // core flash
    this.smoke(x, y + 1, z, r * 0.45, Math.round(4 + r * 0.6), 0.1);
    this.dustBudget += 8;
    this.dustPuff(x, y, z, r * 0.3, 6);
    this.sparks(x, y, z, Math.round(8 + r * 2), 10 + r * 2);
  }
  muzzle(x, y, z, dx, dy, dz) {
    for (let i = 0; i < 7; i++) {
      const sp = rand(8, 30);
      this.fire.spawn(x, y, z, dx * sp + rand(-3, 3), dy * sp + rand(-3, 3), dz * sp + rand(-3, 3),
        rand(0.07, 0.18), rand(0.5, 1.0), rand(1.0, 1.7), 1, rand(0.5, 0.7), 0.22, 0.55, 5, 0);
    }
    this.smoke(x + dx, y + dy, z + dz, 0.6, 2, 0.3);
    this.flash(x + dx * 2.5, y + dy * 2.5 + 0.4, z + dz * 2.5, 0xffc070, 22, 0.1); // lit from ahead of the barrel, not on top of the hull
  }
  boostFlame(x, y, z, dx, dy, dz) {
    const sp = rand(8, 16);
    this.fire.spawn(x, y, z, dx * sp + rand(-1, 1), dy * sp + rand(-0.5, 1.5), dz * sp + rand(-1, 1),
      rand(0.12, 0.3), rand(0.7, 1.1), 0.2, rand(0.3, 1), rand(0.5, 0.8), 1.0, 0.9, 2, 0);
  }
  exhaust(x, y, z) {
    this.dust.spawn(x, y, z, rand(-0.4, 0.4), rand(1.5, 3), rand(-0.4, 0.4), rand(0.5, 1.1), 0.3, rand(0.9, 1.6), 0.16, 0.16, 0.17, 0.3, 0.5, 1);
  }
  splash(x, z, scale = 1) {
    const y = CANAL.water;
    for (let i = 0; i < 7 * scale; i++) {
      const a = Math.random() * 6.283, sp = rand(1, 5) * scale;
      this.dust.spawn(x + rand(-0.6, 0.6), y + 0.2, z + rand(-0.6, 0.6), Math.cos(a) * sp, rand(5, 11) * Math.sqrt(scale), Math.sin(a) * sp,
        rand(0.6, 1.1), rand(0.5, 0.9), rand(1.4, 2.4) * scale, 0.82, 0.92, 1.0, 0.5, 0.4, GRAVITY * 0.55);
    }
  }
  waterJet(x, y, z) {
    this.dust.spawn(x + rand(-0.1, 0.1), y, z + rand(-0.1, 0.1), rand(-1.2, 1.2), rand(11, 15), rand(-1.2, 1.2),
      rand(0.9, 1.3), 0.35, rand(0.9, 1.5), 0.8, 0.9, 1.0, 0.42, 0.25, GRAVITY * 0.6);
  }

  /** Cheap ballistic chips. kind: 0 concrete (uses color), 1 glass shard. */
  chunks(x, y, z, ex, ey, ez, count, color, vx = 0, vy = 0, vz = 0, spread = 6, kind = 0, sizeMul = 1) {
    const cr = this.cr;
    if (!(x + y + z + ex + ey + ez + vx + vy + vz + spread + sizeMul < Infinity)) return;
    for (let n = 0; n < count; n++) {
      const i = cr.cursor; cr.cursor = (i + 1) % CR_MAX;
      const j = i * 3;
      cr.p[j] = x + rand(-ex, ex); cr.p[j + 1] = y + rand(-ey, ey); cr.p[j + 2] = z + rand(-ez, ez);
      cr.v[j] = vx + rand(-spread, spread); cr.v[j + 1] = vy + rand(-spread * 0.3, spread); cr.v[j + 2] = vz + rand(-spread, spread);
      cr.r[j] = Math.random() * 6; cr.r[j + 1] = Math.random() * 6; cr.r[j + 2] = Math.random() * 6;
      cr.w[j] = rand(-9, 9); cr.w[j + 1] = rand(-9, 9); cr.w[j + 2] = rand(-9, 9);
      if (kind === 1) {
        const s = rand(0.25, 0.75) * sizeMul;
        cr.s[j] = s; cr.s[j + 1] = 0.04; cr.s[j + 2] = s * rand(0.5, 1.2);
        _c.setRGB(rand(0.55, 0.8), rand(0.8, 0.95), 1.0);
        cr.life[i] = rand(2.5, 5);
      } else {
        const s = rand(0.22, 0.7) * sizeMul;
        cr.s[j] = s * rand(0.7, 1.5); cr.s[j + 1] = s * rand(0.5, 1); cr.s[j + 2] = s * rand(0.7, 1.4);
        _c.setHex(color).multiplyScalar(rand(0.75, 1.05));
        cr.life[i] = rand(5, 10);
      }
      cr.rest[i] = 0;
      this.crumbs.setColorAt(i, _c);
    }
    this.crumbs.instanceColor.needsUpdate = true;
  }
  glass(x, y, z, hx, hy, hz, vx = 0, vy = 0, vz = 0, count = 7) {
    this.chunks(x, y, z, hx, hy, hz, count, 0, vx, vy, vz, 4.5, 1);
  }

  ring(x, y, z, radius, dur = 0.5, color = 0xffd9a0) {
    const r = this.rings[this.ringIdx]; this.ringIdx = (this.ringIdx + 1) % this.rings.length;
    r.t = 0; r.dur = dur; r.r = radius; r.m.visible = true; r.m.position.set(x, y + 0.15, z); r.m.material.color.setHex(color);
  }
  scorch(x, z, size) {
    if (z > CANAL.z0 - 1 && z < CANAL.z1 + 1) return;
    const m = this.decals[this.decalIdx]; this.decalIdx = (this.decalIdx + 1) % this.decals.length;
    m.visible = true; m.position.set(x, 0.04 + this.decalIdx * 0.0015, z); m.scale.set(size, 1, size); m.rotation.y = Math.random() * 6.283;
  }
  flash(x, y, z, color, intensity, dur) {
    const L = this.lights[this.lightIdx]; this.lightIdx = (this.lightIdx + 1) % this.lights.length;
    L.l.color.setHex(color); L.l.position.set(x, y, z); L.i0 = intensity * 12; L.t = 0; L.dur = dur; L.l.intensity = L.i0;
  }

  shake(amount) { this.trauma = clamp(this.trauma + amount, 0, 1); }
  /** Shake scaled by distance from the camera. */
  shakeAt(x, y, z, amount, range = 120) {
    const c = this.G.camera.position;
    const d = Math.hypot(c.x - x, c.y - y, c.z - z);
    this.shake(amount * clamp(1 - d / range, 0, 1));
  }
  hitStop(sec) {
    if (this.hitStopCd > 0) return;
    this.hitStopT = Math.max(this.hitStopT, sec);
    this.hitStopCd = 0.45;
  }

  update(dt, realDt) {
    this.dustBudget = Math.min(60, this.dustBudget + realDt * 420);
    this.trauma = Math.max(0, this.trauma - realDt * 1.5);
    this.hitStopCd -= realDt;
    this.dust.update(dt);
    this.fire.update(dt);

    // crumbs
    const cr = this.cr; let dirty = false;
    const arr = this.crumbs.instanceMatrix.array;
    for (let i = 0; i < CR_MAX; i++) {
      let life = cr.life[i];
      if (life <= 0) continue;
      life -= dt; cr.life[i] = life;
      const j = i * 3;
      if (life <= 0) { arr.fill(0, i * 16, i * 16 + 15); arr[i * 16 + 13] = -500; dirty = true; continue; }
      if (cr.rest[i] && life > 0.6) continue;
      dirty = true;
      if (!cr.rest[i]) {
        cr.v[j + 1] += GRAVITY * dt;
        cr.p[j] += cr.v[j] * dt; cr.p[j + 1] += cr.v[j + 1] * dt; cr.p[j + 2] += cr.v[j + 2] * dt;
        cr.r[j] += cr.w[j] * dt; cr.r[j + 1] += cr.w[j + 1] * dt; cr.r[j + 2] += cr.w[j + 2] * dt;
        const gy = terrainY(cr.p[j], cr.p[j + 2]) + cr.s[j + 1] * 0.5;
        if (cr.p[j + 1] < gy) {
          cr.p[j + 1] = gy;
          if (cr.v[j + 1] < -3) {
            cr.v[j + 1] *= -0.32; cr.v[j] *= 0.6; cr.v[j + 2] *= 0.6;
            cr.w[j] *= 0.5; cr.w[j + 1] *= 0.5; cr.w[j + 2] *= 0.5;
          } else {
            cr.rest[i] = 1; cr.r[j] = 0; cr.r[j + 2] = 0;
            if (gy < -0.5) cr.life[i] = Math.min(life, 0.5); // sank in the canal
          }
        }
      }
      const k = life < 0.6 ? life / 0.6 : 1;
      _e.set(cr.r[j], cr.r[j + 1], cr.r[j + 2]); _q.setFromEuler(_e);
      _p.set(cr.p[j], cr.p[j + 1], cr.p[j + 2]); _s.set(cr.s[j] * k, cr.s[j + 1] * k, cr.s[j + 2] * k);
      _m.compose(_p, _q, _s); _m.toArray(arr, i * 16);
    }
    if (dirty) this.crumbs.instanceMatrix.needsUpdate = true;

    for (const r of this.rings) {
      if (!r.m.visible) continue;
      r.t += dt;
      const t = r.t / r.dur;
      if (t >= 1) { r.m.visible = false; continue; }
      const s = r.r * (1 - (1 - t) * (1 - t));
      r.m.scale.set(s, 1, s);
      r.m.material.opacity = 0.8 * (1 - t);
    }
    for (const L of this.lights) {
      if (L.l.intensity <= 0) continue;
      L.t += dt;
      const t = L.t / L.dur;
      L.l.intensity = t >= 1 ? 0 : L.i0 * (1 - t) * (1 - t);
    }
  }

  reset() {
    this.dust.clear(); this.fire.clear();
    this.cr.life.fill(0);
    _m.makeScale(0, 0, 0);
    for (let i = 0; i < CR_MAX; i++) this.crumbs.setMatrixAt(i, _m);
    this.crumbs.instanceMatrix.needsUpdate = true;
    for (const d of this.decals) d.visible = false;
    for (const r of this.rings) r.m.visible = false;
    for (const L of this.lights) L.l.intensity = 0;
    this.trauma = 0; this.hitStopT = 0;
  }
}
