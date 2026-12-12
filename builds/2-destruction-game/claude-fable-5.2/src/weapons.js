// Demolition cannon shells, the "Wrecker" heavy iron ball, and the shared
// explosion / shockwave routine that damages structures, debris and props.
import * as THREE from 'three';
import { RAPIER, CG, M, queryGroups, FIXED_DT } from './physics.js';
import { KIND, ST } from './structures.js';
import { clamp, rand } from './util.js';

const IDQ = { x: 0, y: 0, z: 0, w: 1 };
const SHELL_SPEED = 170, SHELL_CD = 0.36, BALL_CD = 3.2, BALL_R = 1.7, BALL_SPEED = 64;
const BALL_LOSS = [0.07, 0.06, 0.006, 0.035, 0.012, 0.07];
const _v = { x: 0, y: 0, z: 0 }, _r = { x: 0, y: 0, z: 0, w: 1 };
const _a = new THREE.Vector3(), _b = new THREE.Vector3();

export class Weapons {
  constructor(G) {
    this.G = G;
    this.shells = [];
    const sg = new THREE.SphereGeometry(0.28, 10, 8); sg.scale(1, 1, 5);
    const sm = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.2, 0.6), fog: false });
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(sg, sm); mesh.visible = false; G.scene.add(mesh);
      this.shells.push({ mesh, live: false, p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, trail: 0 });
    }
    // wrecking ball visuals (max 2 at a time)
    const bg = new THREE.IcosahedronGeometry(BALL_R, 3);
    const bm = new THREE.MeshStandardMaterial({ color: 0x2b2d31, roughness: 0.38, metalness: 0.95 });
    const band = new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.4, metalness: 0.5, emissive: 0xff5a10, emissiveIntensity: 1.6 });
    this.ballMeshes = [];
    for (let i = 0; i < 2; i++) {
      const g = new THREE.Group();
      const s = new THREE.Mesh(bg, bm); s.castShadow = true; g.add(s);
      for (const rot of [[0, 0, 0], [Math.PI / 2, 0, 0], [0, 0, Math.PI / 2]]) {
        const t = new THREE.Mesh(new THREE.TorusGeometry(BALL_R + 0.02, 0.09, 6, 28), band); t.rotation.set(...rot); g.add(t);
      }
      g.visible = false; G.scene.add(g); this.ballMeshes.push(g);
    }
    this.balls = [];
    this.ballShape = new RAPIER.Ball(BALL_R + 0.4);
    this.shellCd = 0; this.ballCd = 0;
    this.hitList = [];
  }

  reset() {
    for (const s of this.shells) { s.live = false; s.mesh.visible = false; }
    for (const m of this.ballMeshes) m.visible = false;
    this.balls.length = 0;
    this.shellCd = 0; this.ballCd = 0;
  }

  get ballReady() { return clamp(1 - this.ballCd / BALL_CD, 0, 1); }

  // ------------------------------------------------------------------ firing
  aimDir(out) {
    const v = this.G.vehicle;
    // fire from the turret pivot (so walls right at the muzzle still get hit) toward the aim point
    _a.copy(v.muzzlePos).addScaledVector(v.muzzleDir, -3.6);
    out.copy(v.aim).sub(_a);
    const d = out.length();
    if (d < 6) out.copy(v.muzzleDir); else out.multiplyScalar(1 / d);
    // keep within what the barrel can physically do
    if (out.dot(v.muzzleDir) < 0.86) out.lerp(v.muzzleDir, 0.7).normalize();
    return _a;
  }

  fireShell() {
    if (this.shellCd > 0) return false;
    const G = this.G, v = G.vehicle;
    const s = this.shells.find((q) => !q.live);
    if (!s) return false;
    this.shellCd = SHELL_CD;
    const origin = this.aimDir(_b);
    s.live = true; s.life = 2.6; s.p.copy(origin); s.v.copy(_b).multiplyScalar(SHELL_SPEED);
    s.v.x += v.vx * 0.5; s.v.z += v.vz * 0.5;
    s.mesh.visible = true; s.skip = 3.4; // do not draw inside the barrel
    G.fx.muzzle(v.muzzlePos.x, v.muzzlePos.y, v.muzzlePos.z, v.muzzleDir.x, v.muzzleDir.y, v.muzzleDir.z);
    G.fx.shake(0.11);
    v.kick(0.55);
    G.audio.ui('cannon');
    return true;
  }

  fireBall() {
    if (this.ballCd > 0) return false;
    const G = this.G, v = G.vehicle, world = G.world;
    this.ballCd = BALL_CD;
    const origin = this.aimDir(_b);
    if (this.balls.length >= 2) this.removeBall(this.balls[0]);
    const p = v.muzzlePos;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x + _b.x * 1.2, p.y + _b.y * 1.2 + 0.3, p.z + _b.z * 1.2)
      .setLinvel(_b.x * BALL_SPEED + v.vx * 0.5, _b.y * BALL_SPEED + 2.5, _b.z * BALL_SPEED + v.vz * 0.5)
      .setAngvel({ x: rand(-4, 4), y: rand(-4, 4), z: rand(-4, 4) }).setCcdEnabled(true).setLinearDamping(0.02).setAngularDamping(0.25));
    const col = world.createCollider(RAPIER.ColliderDesc.ball(BALL_R).setDensity(7).setFriction(0.6).setRestitution(0.22).setCollisionGroups(CG.BALL)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(4000), body);
    const used = new Set(this.balls.map((b) => b.mesh));
    const mesh = this.ballMeshes.find((m) => !used.has(m));
    const t = body.translation();
    const ball = { ct: 5, body, col, mesh, born: G.time, snd: 0, x: t.x, y: t.y, z: t.z, qx: 0, qy: 0, qz: 0, qw: 1, ox: t.x, oy: t.y, oz: t.z, oqx: 0, oqy: 0, oqz: 0, oqw: 1, slow: 0 };
    G.cmap.set(col.handle, ball);
    mesh.visible = true; mesh.scale.setScalar(1);
    this.balls.push(ball);
    G.fx.muzzle(p.x, p.y, p.z, v.muzzleDir.x, v.muzzleDir.y, v.muzzleDir.z);
    G.fx.ring(p.x, p.y - 1, p.z, 5, 0.3);
    G.fx.shake(0.3);
    v.kick(1.2);
    v.vx -= _b.x * 3; v.vz -= _b.z * 3;
    G.audio.ui('ballfire');
    return true;
  }

  removeBall(b) {
    const G = this.G;
    G.cmap.delete(b.col.handle);
    G.world.removeRigidBody(b.body);
    b.mesh.visible = false;
    const i = this.balls.indexOf(b); if (i >= 0) this.balls.splice(i, 1);
  }

  onBallImpact(ball, J, other) {
    const G = this.G;
    if (J < 600 || G.time - ball.snd < 0.18) return;
    ball.snd = G.time;
    G.audio.hit('metal', ball.x, ball.y, ball.z, clamp(J / 5000, 0.4, 1.3));
    G.fx.sparks(ball.x, ball.y - BALL_R * 0.6, ball.z, 12, 12);
    G.fx.shakeAt(ball.x, ball.y, ball.z, clamp(J / 20000, 0.05, 0.3));
  }

  // ------------------------------------------------------------------ simulation
  /** Fixed step, before world.step: let the ball plough through static pieces. */
  preStep(dt) {
    const G = this.G, world = G.world, S = G.structures;
    for (let bi = this.balls.length - 1; bi >= 0; bi--) {
      const b = this.balls[bi];
      const lv = b.body.linvel(_v);
      let vx = lv.x, vy = lv.y, vz = lv.z;
      const sp = Math.hypot(vx, vy, vz);
      if (sp < 2.5) b.slow += dt; else b.slow = 0;
      if (G.time - b.born > 16 || b.slow > 4 || b.y < -30) { this.removeBall(b); continue; }
      if (sp < 8) continue;
      const t = b.body.translation(_r);
      const pos = { x: t.x + vx * dt, y: t.y + vy * dt, z: t.z + vz * dt };
      const hits = this.hitList; hits.length = 0;
      world.intersectionsWithShape(pos, IDQ, this.ballShape, (c) => { hits.push(c); return true; }, undefined, queryGroups(M.STATIC | M.PROP));
      let k = 1, n = 0;
      for (const c of hits) {
        const o = G.cmap.get(c.handle);
        if (!o) continue;
        if (o.ct === 1 && o.state === ST.STATIC) {
          const glass = o.kind === KIND.GLASS;
          S.breakPiece(o, glass || Math.random() < 0.3 ? 0 : 1, vx * 0.5 + rand(-3, 3), vy * 0.3 + rand(0, 4), vz * 0.5 + rand(-3, 3), n > 1);
          k *= 1 - BALL_LOSS[o.kind];
          if (!glass) n++;
        } else if (o.ct === 3 && G.time - (o.hitT || -9) > 0.4) {
          o.hitT = G.time;
          G.props.launch(o, vx * 0.7, Math.abs(vy) * 0.3 + sp * 0.25, vz * 0.7, o.x, o.y, o.z);
          k *= 0.985;
        }
      }
      if (k < 1) {
        b.body.setLinvel({ x: vx * k, y: vy * k, z: vz * k }, true);
        if (n > 0) {
          G.fx.shakeAt(pos.x, pos.y, pos.z, 0.12 + n * 0.05);
          if (n >= 2) G.fx.hitStop(0.04);
          G.fx.sparks(pos.x, pos.y, pos.z, 6 + n * 3, 12, vx * 0.2, 2, vz * 0.2);
        }
      }
    }
  }

  postStep() {
    for (const b of this.balls) {
      b.ox = b.x; b.oy = b.y; b.oz = b.z; b.oqx = b.qx; b.oqy = b.qy; b.oqz = b.qz; b.oqw = b.qw;
      const t = b.body.translation(_v); b.x = t.x; b.y = t.y; b.z = t.z;
      const q = b.body.rotation(_r); b.qx = q.x; b.qy = q.y; b.qz = q.z; b.qw = q.w;
    }
  }

  /** Per-frame: fly shells (swept ray), cooldowns, ball visuals. */
  update(dt, alpha) {
    const G = this.G, world = G.world;
    this.shellCd -= dt; this.ballCd -= dt;
    for (const s of this.shells) {
      if (!s.live) continue;
      s.life -= dt;
      s.v.y -= 5 * dt;
      const sp = s.v.length(), dist = sp * dt;
      _a.copy(s.v).multiplyScalar(1 / sp);
      const ray = new RAPIER.Ray(s.p, _a);
      const hit = world.castRay(ray, dist + 0.6, true, undefined, queryGroups(M.GROUND | M.STATIC | M.DEBRIS | M.SMALL | M.PROP | M.BALL));
      if (hit) {
        const t = Math.max(0, hit.timeOfImpact - 0.25);
        this.explode(s.p.x + _a.x * t, s.p.y + _a.y * t, s.p.z + _a.z * t, 8.4, 1);
        s.live = false; s.mesh.visible = false; continue;
      }
      s.p.addScaledVector(_a, dist);
      s.skip -= dist;
      if (s.life <= 0 || s.p.y < -20) { s.live = false; s.mesh.visible = false; continue; }
      s.mesh.visible = s.skip <= 0;
      s.mesh.position.copy(s.p); _b.copy(s.p).add(_a); s.mesh.lookAt(_b);
      if (s.skip <= 0) G.fx.fire.spawn(s.p.x, s.p.y, s.p.z, rand(-1, 1), rand(-1, 1), rand(-1, 1), 0.22, 0.9, 0.2, 1, 0.6, 0.2, 0.6, 1, 0);
    }
    for (const b of this.balls) {
      b.mesh.position.set(b.ox + (b.x - b.ox) * alpha, b.oy + (b.y - b.oy) * alpha, b.oz + (b.z - b.oz) * alpha);
      b.mesh.quaternion.set(b.oqx + (b.qx - b.oqx) * alpha, b.oqy + (b.qy - b.oqy) * alpha, b.oqz + (b.qz - b.oqz) * alpha, b.oqw + (b.qw - b.oqw) * alpha).normalize();
    }
  }

  // ------------------------------------------------------------------ explosions
  /**
   * Radial blast. `secondary` = chained (car) explosions: less camera drama.
   * `fire=false` turns it into a dust shockwave (ground slam).
   */
  explode(x, y, z, R, power = 1, secondary = false, fire = true) {
    const G = this.G, world = G.world, S = G.structures, fx = G.fx;
    const hits = [];
    world.intersectionsWithShape({ x, y, z }, IDQ, new RAPIER.Ball(R * 1.3), (c) => { hits.push(c); return true; }, undefined,
      queryGroups(M.STATIC | M.DEBRIS | M.SMALL | M.PROP | M.BALL));
    const seen = new Set();
    let broke = 0;
    for (const c of hits) {
      const o = G.cmap.get(c.handle);
      if (!o || seen.has(o)) continue;
      seen.add(o);
      if (o.ct === 1) {
        if (o.state >= ST.DEBRIS) continue;
        const t = S.pieceWorld(o);
        const px = t.x, py = t.y, pz = t.z;
        let d;
        if (o.state === ST.STATIC && !o.rq) d = Math.hypot(Math.max(Math.abs(x - px) - o.hx, 0), Math.max(Math.abs(y - py) - o.hy, 0), Math.max(Math.abs(z - pz) - o.hz, 0));
        else d = Math.max(0, Math.hypot(x - px, y - py, z - pz) - Math.min(o.hx, o.hy, o.hz));
        const k = 1 - d / R;
        let dx = px - x, dy = py - y, dz = pz - z;
        const il = 1 / Math.max(0.6, Math.hypot(dx, dy, dz)); dx *= il; dy *= il; dz *= il;
        const sp = (7 + 16 * Math.max(0, k)) * power;
        if (o.kind === KIND.GLASS) { if (d < R * 1.3) S.breakPiece(o, 0, dx * sp, dy * sp, dz * sp, broke > 3); continue; }
        if (k <= 0) continue;
        if (k > 0.44) {
          if (S.breakPiece(o, k > 0.72 || Math.random() < 0.3 ? 0 : 1, dx * sp, dy * sp + 3, dz * sp, broke > 2)) broke++;
        } else if (S.damagePiece(o, 215 * k * power, dx * sp, dy * sp + 2, dz * sp)) broke++;
      } else if (o.ct === 2) {
        if (o.dead) continue;
        const dx = o.x - x, dy = o.y - y, dz = o.z - z, d = Math.hypot(dx, dy, dz), k = clamp(1 - d / (R * 1.3), 0, 1);
        if (k <= 0) continue;
        const il = 1 / Math.max(0.6, d), sp = (5 + 20 * k) * power * o.mass;
        o.body.applyImpulse({ x: dx * il * sp, y: (dy * il + 0.45) * sp, z: dz * il * sp }, true);
        if (k > 0.55 && !o.frac) S.fracture(o);
      } else if (o.ct === 3) {
        G.props.blast(o, x, y, z, R, power);
      } else if (o.ct === 5) {
        const dx = o.x - x, dy = o.y - y, dz = o.z - z, d = Math.max(1, Math.hypot(dx, dy, dz));
        const m = o.body.mass() * 10 * power;
        o.body.applyImpulse({ x: dx / d * m, y: (dy / d + 0.4) * m, z: dz / d * m }, true);
      }
    }
    // visuals + feel
    if (fire) {
      fx.fireball(x, y, z, R * (secondary ? 0.6 : 0.62));
      fx.flash(x, y + 1, z, 0xffa040, secondary ? 45 : 80, 0.28);
      if (y < 4) { fx.scorch(x, z, R * 1.5); fx.ring(x, Math.max(0, y - 1), z, R * 1.5, 0.35); }
      fx.chunks(x, y, z, 0.6, 0.6, 0.6, secondary ? 5 : 9, 0x4a4743, 0, 5, 0, 13, 0, 0.9);
      G.audio.hit('explosion', x, y, z, secondary ? 0.7 : 1.1);
    } else {
      fx.ring(x, y, z, R * 1.25, 0.45, 0xffe8c8);
      fx.dustBudget += 24;
      for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283; fx.dustPuff(x + Math.cos(a) * R * 0.45, y + 0.4, z + Math.sin(a) * R * 0.45, 1.5, 1); }
      fx.scorch(x, z, R * 0.9);
    }
    fx.shakeAt(x, y, z, (secondary ? 0.22 : 0.34) * power + broke * 0.012, 150);
    if (!secondary && broke > 2) fx.hitStop(0.05);
    G.onExplosion(x, y, z, broke);
    return broke;
  }
}
