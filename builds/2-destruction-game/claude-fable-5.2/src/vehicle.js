// The player's rig: "MAULER" — an armoured monster siege truck with a ram plow
// and a turret-mounted demolition cannon. Arcade kinematic driving on top of
// wheel ray-casts; a kinematic Rapier body shoves debris and props around.
import * as THREE from 'three';
import { RAPIER, CG, M, queryGroups } from './physics.js';
import { KIND, ST, KP } from './structures.js';
import { clamp, damp, rand, angleDelta, WORLD_LIMIT, CANAL } from './util.js';

const WHEEL_R = 1.15, TRACK = 2.05, AXLE = 2.7;
const HULL = { hx: 2.55, hy: 1.7, hz: 4.35, y: 2.15 };
const VG = -32; // vehicle gravity (snappier than debris)
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const WHEELS = [[TRACK, AXLE], [-TRACK, AXLE], [TRACK, -AXLE], [-TRACK, -AXLE]];

function hazardTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#f5b921'; x.fillRect(0, 0, 256, 64);
  x.fillStyle = '#17181a';
  for (let i = -2; i < 10; i++) { x.beginPath(); x.moveTo(i * 32, 64); x.lineTo(i * 32 + 16, 64); x.lineTo(i * 32 + 48, 0); x.lineTo(i * 32 + 32, 0); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function buildModel() {
  const root = new THREE.Group();
  const body = new THREE.Group(); // sprung mass
  root.add(body);
  const M_ = (color, rough = 0.5, metal = 0.6, emissive = 0, ei = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, emissive, emissiveIntensity: ei });
  const armor = M_(0x59626d, 0.4, 0.75), paint = M_(0xf0a21a, 0.46, 0.32), dark = M_(0x1d2024, 0.6, 0.5), accent = M_(0xff7a1a, 0.45, 0.4), chrome = M_(0xcfd4da, 0.18, 1.0);
  const tire = M_(0x121315, 0.92, 0.0), rim = M_(0xf2b21f, 0.4, 0.7), glass = M_(0x0c1a26, 0.08, 0.9, 0x2a7fff, 0.35);
  const lampW = M_(0xfff1cc, 0.3, 0, 0xffe6b0, 4), lampR = M_(0xff2a1a, 0.3, 0, 0xff2a1a, 2.5), lampA = M_(0xffa020, 0.3, 0, 0xffa020, 3.5);
  const hazard = new THREE.MeshStandardMaterial({ map: hazardTexture(), roughness: 0.5, metalness: 0.5 });
  const add = (parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const C = (r0, r1, h, s = 14) => new THREE.CylinderGeometry(r0, r1, h, s);

  // frame + armoured hull
  add(body, B(2.7, 0.45, 7.4), dark, 0, 1.55, 0);
  add(body, B(3.5, 1.05, 6.4), paint, 0, 2.3, -0.1);
  add(body, B(3.3, 0.7, 2.2), paint, 0, 2.55, 2.75, 0.32);           // sloped hood
  add(body, B(3.54, 0.2, 6.44), dark, 0, 1.88, -0.1);                // belt line
  add(body, B(3.52, 0.5, 0.1), hazard, 0, 2.2, -3.31);               // rear hazard panel
  add(body, B(1.5, 0.1, 1.5), dark, 0, 2.86, 2.3, 0.32);             // hood vent
  for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) add(body, B(0.06, 0.5, 0.5), dark, sx * 1.76, 2.35, -1.6 - i * 0.62); // side louvres
  add(body, B(3.0, 0.95, 2.3), armor, 0, 3.2, 0.55);                 // cab
  add(body, B(2.7, 0.42, 0.08), glass, 0, 3.3, 1.72);                // windshield slit
  add(body, B(0.08, 0.38, 1.5), glass, 1.52, 3.3, 0.6);
  add(body, B(0.08, 0.38, 1.5), glass, -1.52, 3.3, 0.6);
  add(body, B(2.2, 0.12, 0.3), dark, 0, 3.74, 1.2);                  // light bar
  for (let i = -2; i <= 2; i++) add(body, B(0.32, 0.14, 0.1), lampA, i * 0.44, 3.74, 1.37);
  // side armour skirts + fenders
  for (const sx of [-1, 1]) {
    add(body, B(0.25, 0.7, 2.0), dark, sx * 1.85, 2.5, 0);
    add(body, B(1.3, 0.14, 2.9), paint, sx * 2.05, 2.52, AXLE, 0.0);
    add(body, B(1.3, 0.14, 2.9), paint, sx * 2.05, 2.52, -AXLE, 0.0);
    add(body, B(0.5, 0.22, 0.08), lampW, sx * 1.25, 2.45, 3.88);
    add(body, B(0.5, 0.26, 0.08), lampR, sx * 1.42, 2.62, -3.34);
    // exhaust stacks
    add(body, C(0.16, 0.16, 1.9), chrome, sx * 1.35, 3.6, -0.85);
    add(body, C(0.2, 0.16, 0.25), dark, sx * 1.35, 4.5, -0.85);
    // boost thrusters
    add(body, C(0.42, 0.34, 1.2, 12), dark, sx * 0.95, 2.35, -3.6, Math.PI / 2);
    add(body, C(0.3, 0.3, 0.1, 12), accent, sx * 0.95, 2.35, -4.18, Math.PI / 2);
  }
  // ram plow
  const plow = new THREE.Group(); plow.position.set(0, 1.35, 4.15); body.add(plow);
  add(plow, B(5.3, 1.7, 0.3), hazard, 0, 0.1, 0.35, -0.22);
  add(plow, B(5.3, 0.25, 0.7), dark, 0, -0.72, 0.5, -0.5);
  for (let i = -3; i <= 3; i++) add(plow, new THREE.ConeGeometry(0.2, 0.8, 6), chrome, i * 0.8, -0.85, 0.95, Math.PI / 2 + 0.15);
  for (const sx of [-1, 1]) { add(plow, B(0.28, 0.35, 1.5), dark, sx * 1.2, 0.2, -0.5); add(plow, B(0.3, 1.9, 0.5), dark, sx * 2.65, 0.1, 0.2, -0.22); }

  // turret
  const turret = new THREE.Group(); turret.position.set(0, 3.67, -1.55); body.add(turret);
  add(turret, C(1.15, 1.25, 0.34, 18), dark, 0, -0.52, 0);
  add(turret, B(1.9, 0.72, 2.2), armor, 0, -0.02, -0.1);
  add(turret, B(1.5, 0.08, 1.2), paint, 0, 0.36, -0.3);
  add(turret, C(0.13, 0.13, 0.22, 10), lampA, -0.6, 0.5, -0.75);       // beacon
  add(turret, B(1.92, 0.12, 2.22), accent, 0, -0.3, -0.1);
  add(turret, B(0.5, 0.3, 0.7), dark, 0.55, 0.46, -0.5);
  const gun = new THREE.Group(); gun.position.set(0, 0.02, 0.8); turret.add(gun);
  const barrel = new THREE.Group(); gun.add(barrel);
  add(barrel, C(0.42, 0.5, 1.0, 14), dark, 0, 0, 0.4, Math.PI / 2);
  add(barrel, C(0.24, 0.3, 3.6, 14), armor, 0, 0, 2.3, Math.PI / 2);
  add(barrel, C(0.38, 0.38, 0.7, 14), dark, 0, 0, 4.2, Math.PI / 2);
  add(barrel, C(0.27, 0.27, 0.72, 14), accent, 0, 0, 4.2, Math.PI / 2);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0, 4.7); barrel.add(muzzle);

  // wheels
  const wheels = [];
  const wgeo = C(WHEEL_R, WHEEL_R, 1.05, 22); wgeo.rotateZ(Math.PI / 2);
  const rgeo = C(0.62, 0.62, 1.09, 10); rgeo.rotateZ(Math.PI / 2);
  const lug = B(1.12, 0.2, 0.42);
  for (const [wx, wz] of WHEELS) {
    const pivot = new THREE.Group(); pivot.position.set(wx, WHEEL_R, wz); root.add(pivot);
    const spin = new THREE.Group(); pivot.add(spin);
    add(spin, wgeo, tire, 0, 0, 0); add(spin, rgeo, rim, 0, 0, 0);
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; add(spin, lug, tire, 0, Math.cos(a) * (WHEEL_R + 0.02), Math.sin(a) * (WHEEL_R + 0.02), a); }
    add(spin, B(1.11, 0.16, 0.9), dark, 0, 0, 0); add(spin, B(1.11, 0.9, 0.16), dark, 0, 0, 0);
    add(pivot, B(Math.abs(wx) - 0.3, 0.22, 0.3), dark, -wx / 2 + Math.sign(wx) * 0.2, 0.25, 0); // axle
    wheels.push({ pivot, spin, front: wz > 0 });
  }
  const spot = new THREE.SpotLight(0xffe2b0, 260, 60, 0.55, 0.6, 1.4);
  spot.position.set(0, 2.6, 3.9); spot.target.position.set(0, 0.2, 24); body.add(spot); body.add(spot.target);
  return { root, body, turret, gun, barrel, muzzle, wheels, thrusters: [new THREE.Vector3(0.95, 2.35, -4.3), new THREE.Vector3(-0.95, 2.35, -4.3)], stacks: [new THREE.Vector3(1.35, 4.65, -0.85), new THREE.Vector3(-1.35, 4.65, -0.85)] };
}

export class Vehicle {
  constructor(G) {
    this.G = G;
    this.model = buildModel();
    G.scene.add(this.model.root);
    this.hullShape = new RAPIER.Cuboid(HULL.hx, HULL.hy, HULL.hz);
    this.ct = 4;
    this.hits = [];
    this.aim = new THREE.Vector3(0, 3, 50);
    this.muzzlePos = new THREE.Vector3(); this.muzzleDir = new THREE.Vector3(0, 0, 1);
    this.turretYaw = 0; this.gunPitch = 0; this.recoil = 0;
    this.respawn();
  }

  respawn(x = 14, z = 10, yaw = -Math.PI / 2) {
    this.x = x; this.y = 0; this.z = z; this.yaw = yaw;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.pitch = 0; this.roll = 0; this.steer = 0;
    this.grounded = true; this.slamming = false; this.airTime = 0;
    this.boost = 1; this.boosting = false; this.boostDelay = 0;
    this.speed = 0; this.vF = 0;
    this.sus = 0; this.susV = 0; this.bodyPitch = 0; this.bodyRoll = 0; this.wheelSpin = 0;
    this.ox = x; this.oy = 0; this.oz = z; this.oyaw = yaw; this.opitch = 0; this.oroll = 0;
    this.lastCrunch = 0; this.exh = 0; this.vyG = 0;
  }

  /** (Re)create the kinematic body in a fresh physics world. */
  attach(world) {
    const G = this.G;
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(this.x, this.y, this.z));
    const mk = (hx, hy, hz, y, z) => {
      const c = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(0, y, z).setCollisionGroups(CG.VEHICLE).setFriction(0.4).setRestitution(0.1), this.body);
      G.cmap.set(c.handle, this);
    };
    mk(1.8, 1.15, 3.6, 2.4, -0.1);     // hull
    mk(2.65, 0.95, 0.35, 1.35, 4.35);  // plow
    mk(2.6, 1.0, 1.15, 1.2, AXLE);     // front axle + wheels
    mk(2.6, 1.0, 1.15, 1.2, -AXLE);
    this.syncBody(true);
  }

  quat(out) {
    _e.set(this.pitch, this.yaw, this.roll, 'YXZ');
    return out.setFromEuler(_e);
  }
  syncBody(teleport = false) {
    this.quat(_q);
    const t = { x: this.x, y: this.y, z: this.z }, r = { x: _q.x, y: _q.y, z: _q.z, w: _q.w };
    if (teleport) { this.body.setTranslation(t, true); this.body.setRotation(r, true); }
    this.body.setNextKinematicTranslation(t); this.body.setNextKinematicRotation(r);
  }

  groundAt(wx, wz) {
    const G = this.G, world = G.world;
    const oy = this.y + 2.3;
    const ray = new RAPIER.Ray({ x: wx, y: oy, z: wz }, { x: 0, y: -1, z: 0 });
    const hit = world.castRay(ray, 14, true, undefined, queryGroups(M.GROUND | M.STATIC), undefined, undefined,
      (col) => { const o = G.cmap.get(col.handle); return !o || (o.ct === 1 && o.kind === KIND.SLAB); });
    return hit ? oy - hit.timeOfImpact : -40;
  }

  /** Fixed-step simulation. input: { throttle, steer, boost, slam } */
  step(dt, input) {
    const G = this.G;
    this.ox = this.x; this.oy = this.y; this.oz = this.z; this.oyaw = this.yaw; this.opitch = this.pitch; this.oroll = this.roll;

    // ---- steering + drive
    this.steer = damp(this.steer, input.steer, 9, dt);
    let fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let vF = this.vx * fx + this.vz * fz;
    if (this.grounded) {
      const turn = clamp(vF / 7, -1, 1) * (2.25 - 1.05 * clamp(Math.abs(vF) / 44, 0, 1));
      this.yaw -= this.steer * turn * dt;
    } else this.yaw -= this.steer * 0.5 * dt;
    fx = Math.sin(this.yaw); fz = Math.cos(this.yaw);
    const lx = fz, lz = -fx;
    vF = this.vx * fx + this.vz * fz;
    let vL = this.vx * lx + this.vz * lz;
    const wantBoost = input.boost && this.boost > 0.01 && this.grounded;
    if (wantBoost && !this.boosting && this.boost < 0.12) { /* need a little charge to start */ }
    else this.boosting = wantBoost;
    const prevF = vF;
    if (this.grounded) {
      const maxF = this.boosting ? 46 : 27;
      if (this.boosting) {
        if (vF < maxF) vF = Math.min(maxF, vF + 52 * dt);
        this.boost = Math.max(0, this.boost - 0.42 * dt); this.boostDelay = 0.7;
      } else if (input.throttle > 0) {
        vF += (vF < 0 ? 55 : 30 * (1 - 0.55 * clamp(vF / 27, 0, 1))) * input.throttle * dt;
      } else if (input.throttle < 0) {
        vF -= (vF > 0.5 ? 52 : 22) * dt;
      } else vF -= Math.sign(vF) * Math.min(Math.abs(vF), 7 * dt);
      if (vF > maxF) vF = Math.max(maxF, vF - 40 * dt);
      if (vF < -14) vF = -14;
      const grip = 7.5 - 3.2 * Math.abs(this.steer) * clamp(Math.abs(vF) / 30, 0, 1);
      vL *= Math.exp(-grip * dt);
    }
    if (!this.boosting) { this.boostDelay -= dt; if (this.boostDelay <= 0) this.boost = Math.min(1, this.boost + 0.2 * dt); }
    this.vx = fx * vF + lx * vL; this.vz = fz * vF + lz * vL;
    this.vF = vF;
    const accelF = (vF - prevF) / dt;

    this.x += this.vx * dt; this.z += this.vz * dt;

    // ---- world limits (soft wall)
    const lim = WORLD_LIMIT;
    if (this.x > lim) { this.x = lim; if (this.vx > 0) this.vx *= -0.3; }
    if (this.x < -lim) { this.x = -lim; if (this.vx < 0) this.vx *= -0.3; }
    if (this.z > lim) { this.z = lim; if (this.vz > 0) this.vz *= -0.3; }
    if (this.z < -lim) { this.z = -lim; if (this.vz < 0) this.vz *= -0.3; }

    // ---- statics: smash through or get shoved back
    this.collide(dt);
    this.speed = Math.hypot(this.vx, this.vz);

    // ---- wheels on the ground
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const h = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) {
      const [wx, wz] = WHEELS[i];
      h[i] = Math.max(this.groundAt(this.x + wx * c + wz * s, this.z - wx * s + wz * c), this.y - 4);
    }
    const gy = (h[0] + h[1] + h[2] + h[3]) / 4;
    if (this.grounded) {
      if (gy < this.y - 0.7) {
        this.grounded = false; this.airTime = 0;
        this.vy = clamp(this.vyG || 0, -4, 26);
      } else {
        const ny = this.y + (gy - this.y) * Math.min(1, 16 * dt);
        this.vyG = damp(this.vyG || 0, (ny - this.y) / dt, 14, dt);
        this.y = ny;
        this.pitch = damp(this.pitch, -Math.atan2((h[0] + h[1]) / 2 - (h[2] + h[3]) / 2, AXLE * 2), 11, dt);
        this.roll = damp(this.roll, Math.atan2((h[0] + h[2]) / 2 - (h[1] + h[3]) / 2, TRACK * 2), 11, dt);
      }
    }
    if (!this.grounded) {
      this.airTime += dt;
      if (input.slam && !this.slamming && this.y - gy > 1.3) { this.slamming = true; this.vy = Math.min(this.vy, -34); G.audio.ui('slam'); }
      this.vy += VG * (this.slamming ? 1.6 : 1) * dt;
      this.y += this.vy * dt;
      this.pitch = damp(this.pitch, this.slamming ? 0.25 : clamp(-this.vy * 0.012, -0.22, 0.2), 3, dt);
      this.roll = damp(this.roll, 0, 3, dt);
      if (this.y <= gy) {
        const impact = -this.vy;
        this.y = gy; this.grounded = true; this.vyG = 0; this.vy = 0;
        this.susV -= Math.min(9, impact * 0.32);
        G.onLanding(this, impact, this.slamming);
        this.slamming = false;
      }
    }
    if (this.y < -6) { this.y = 3; this.vy = 0; } // safety net

    // sprung-body wobble
    this.susV += (-this.sus * 90 - this.susV * 9) * dt; this.sus += this.susV * dt;
    this.sus = clamp(this.sus, -0.45, 0.3);
    this.bodyPitch = damp(this.bodyPitch, clamp(-accelF * 0.0035, -0.09, 0.09), 6, dt);
    this.bodyRoll = damp(this.bodyRoll, clamp(-this.steer * vF * 0.005, -0.11, 0.11), 6, dt);
    this.wheelSpin += (vF / WHEEL_R) * dt;

    this.syncBody();
  }

  collide(dt) {
    const G = this.G, world = G.world, S = G.structures;
    const pos = { x: this.x, y: this.y + HULL.y, z: this.z };
    const rot = { x: 0, y: Math.sin(this.yaw / 2), z: 0, w: Math.cos(this.yaw / 2) };
    const hits = this.hits; hits.length = 0;
    world.intersectionsWithShape(pos, rot, this.hullShape, (col) => { hits.push(col); return true; }, undefined, queryGroups(M.STATIC | M.GROUND | M.PROP | M.BALL));
    if (!hits.length) return;
    const speed = Math.hypot(this.vx, this.vz);
    const power = this.boosting || !this.grounded ? 0.42 : 1;
    let crunch = 0, cx = 0, cy = 0, cz = 0;
    for (let i = 0; i < hits.length; i++) {
      const col = hits[i];
      const o = G.cmap.get(col.handle);
      if (o && o.ct === 3) { // props get launched
        if (speed > 1.5 && G.time - (o.hitT || -9) > 0.45) {
          o.hitT = G.time;
          const k = 0.75 + Math.random() * 0.5;
          G.props.launch(o, this.vx * k, 2.5 + speed * 0.32, this.vz * k, o.x, o.y, o.z);
          const heavy = o.mass > 8;
          this.vx *= heavy ? 0.96 : 0.995; this.vz *= heavy ? 0.96 : 0.995;
          if (heavy) { G.fx.shake(0.1 + speed * 0.004); this.susV += rand(-1, 1); }
        }
        continue;
      }
      if (o && o.ct === 5) continue;
      if (o && o.ct === 1 && o.state !== ST.STATIC) continue;
      const ct = col.contactShape(this.hullShape, pos, rot, 0);
      if (!ct || ct.distance > 0) continue;
      let nx = ct.normal1.x, nz = ct.normal1.z;
      if (Math.abs(ct.normal1.y) > 0.72) {
        if (!o) continue;             // ground / ramp surface under the hull
        // piece above or below the hull: use direction from the piece instead
        nx = this.x - o.x; nz = this.z - o.z;
      }
      const nl = Math.hypot(nx, nz);
      if (nl < 1e-4) continue;
      nx /= nl; nz /= nl;
      // terrain (banks, ramps): only a wall if the wheels could not simply climb it
      if (!o && this.groundAt(this.x - nx * 3.4, this.z - nz * 3.4) - this.y < 2.5) continue;
      const closing = -(this.vx * nx + this.vz * nz);
      if (o && o.ct === 1) {
        const kp = KP[o.kind];
        const need = kp.ram * power;
        if (speed >= need && closing > need * 0.35) {
          const heavy = o.kind === KIND.PILLAR || o.kind === KIND.STEEL || o.kind === KIND.SLAB;
          S.breakPiece(o, heavy ? (Math.random() < 0.5 ? 2 : 1) : 1, this.vx * 1.1 + rand(-2, 2), 2 + speed * 0.14, this.vz * 1.1 + rand(-2, 2));
          const slow = this.boosting ? Math.pow(kp.slow, 0.35) : kp.slow;
          this.vx *= slow; this.vz *= slow;
          if (heavy) { crunch = Math.max(crunch, 0.6 + speed * 0.012); cx = o.x; cy = Math.min(o.y, this.y + 2); cz = o.z; this.susV += rand(-2.5, 1); }
          G.onRam(o, speed);
          continue;
        }
      }
      // blocked: push out and kill the closing velocity
      const depth = Math.min(1.2, -ct.distance);
      this.x += nx * depth; this.z += nz * depth;
      if (closing > 0) {
        this.vx += nx * closing * 1.2; this.vz += nz * closing * 1.2;
        if (closing > 3.5 && G.time - this.lastCrunch > 0.25) {
          this.lastCrunch = G.time;
          const px = this.x - nx * 2.4, pz = this.z - nz * 2.4;
          G.audio.hit('metal', px, this.y + 1.5, pz, clamp(closing / 16, 0.3, 1));
          G.fx.sparks(px, this.y + 1.4, pz, 10, 10, nx * 4, 2, nz * 4);
          G.fx.shake(clamp(closing / 40, 0.05, 0.3));
          this.susV += 2;
        }
      }
    }
    if (crunch > 0) {
      G.fx.sparks(cx, cy, cz, 14, 13, this.vx * 0.3, 3, this.vz * 0.3);
      G.fx.shake(Math.min(0.32, crunch * 0.22));
      G.audio.hit('metal', cx, cy, cz, Math.min(1, crunch));
      if (speed > 16) G.fx.hitStop(0.045);
    }
  }

  /** Per-frame visuals (interpolated between fixed steps). */
  render(alpha, dt) {
    const G = this.G, m = this.model;
    const x = this.ox + (this.x - this.ox) * alpha, y = this.oy + (this.y - this.oy) * alpha, z = this.oz + (this.z - this.oz) * alpha;
    const yaw = this.oyaw + angleDelta(this.oyaw, this.yaw) * alpha;
    const pitch = this.opitch + (this.pitch - this.opitch) * alpha, roll = this.oroll + (this.roll - this.oroll) * alpha;
    this.rx = x; this.ry = y; this.rz = z; this.ryaw = yaw;
    m.root.position.set(x, y, z);
    _e.set(pitch, yaw, roll, 'YXZ'); m.root.quaternion.setFromEuler(_e);
    m.body.position.y = this.sus;
    m.body.rotation.set(this.bodyPitch, 0, this.bodyRoll);
    for (const w of m.wheels) {
      w.spin.rotation.x = this.wheelSpin;
      if (w.front) w.pivot.rotation.y = -this.steer * 0.42;
      w.pivot.position.y = WHEEL_R - this.sus * 0.15;
    }
    // turret tracks the aim point
    const dx = this.aim.x - x, dz = this.aim.z - z, dy = this.aim.y - (y + 3.8);
    const wantYaw = angleDelta(yaw, Math.atan2(dx, dz));
    const wantPitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -0.16, 1.0);
    this.turretYaw += angleDelta(this.turretYaw, wantYaw) * Math.min(1, 16 * dt);
    this.gunPitch = damp(this.gunPitch, wantPitch, 16, dt);
    this.recoil = damp(this.recoil, 0, 9, dt);
    m.turret.rotation.y = this.turretYaw;
    m.gun.rotation.x = -this.gunPitch;
    m.barrel.position.z = -this.recoil;
    m.root.updateMatrixWorld(true);
    m.muzzle.getWorldPosition(this.muzzlePos);
    m.muzzle.getWorldDirection(this.muzzleDir);

    // exhaust + boost flames + wading spray
    this.exh -= dt;
    if (this.exh <= 0) {
      this.exh = 0.05;
      for (const sp of m.stacks) { _v.copy(sp); m.body.localToWorld(_v); if (Math.random() < 0.35 + Math.abs(this.vF) * 0.02) G.fx.exhaust(_v.x, _v.y, _v.z); }
      if (this.boosting) {
        const bx = -Math.sin(yaw), bz = -Math.cos(yaw);
        for (const tp of m.thrusters) { _v.copy(tp); m.body.localToWorld(_v); for (let i = 0; i < 3; i++) G.fx.boostFlame(_v.x, _v.y, _v.z, bx, 0, bz); }
      }
      if (this.grounded && this.y < CANAL.water - 0.2 && this.speed > 3) {
        G.fx.splash(x + rand(-2, 2), z + rand(-2, 2), 0.7 + this.speed * 0.03);
        if (Math.random() < 0.2) G.audio.hit('splash', x, y, z, 0.35);
      } else if (this.grounded && this.speed > 14 && Math.random() < 0.3) {
        G.fx.dustBudget++; G.fx.dustPuff(x - Math.sin(yaw) * 3, y + 0.3, z - Math.cos(yaw) * 3, 0.45, 1);
      }
    }
  }

  kick(r) { this.recoil = r; this.susV -= r * 2.2; }
}
