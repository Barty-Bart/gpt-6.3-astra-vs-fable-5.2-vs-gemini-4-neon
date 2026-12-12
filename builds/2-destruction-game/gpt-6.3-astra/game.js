'use strict';
const $ = (id) => document.getElementById(id),
  canvas = $('world');
const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(61, 1, 0.2, 535);
scene.fog = new T.FogExp2(0xc2dfee, 0.0052);
scene.add(new T.HemisphereLight(0xf6fcff, 0xabbcde, 1.67));
const sun = new T.DirectionalLight(0xffe5c1, 2.48);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -64, right: 64, top: 64, bottom: -64, near: 3, far: 285 });
sun.shadow.normalBias = 0.047;
sun.shadow.bias = -0.0003;
sun.shadow.camera.updateProjectionMatrix();
scene.add(sun, sun.target);
const sky = makeSky(scene),
  atlas = facadeAtlas(),
  city = buildCity(scene, atlas),
  rig = makeRig(scene, atlas);
const { buildings, props } = city;
const tempV = new V(),
  tempQ = new Q(),
  pos = rig.root.position;
const forward = (a) => new V(-Math.sin(a), 0, -Math.cos(a));
function placeProp(o) {
  if (o.hidden) return;
  for (let p of o.parts)
    p.b.set(p, tempV.copy(p.p).applyQuaternion(o.q).add(o.p), tempQ.multiplyQuaternions(o.q, p.q));
  if (o.shadow) {
    if (o.hit) o.shadow.b.hide(o.shadow);
    else
      o.shadow.b.set(
        o.shadow,
        tempV.set(o.p.x, o.shadow.p.y, o.p.z),
        tempQ.multiplyQuaternions(o.q, o.shadow.q),
      );
  }
}
function resize() {
  let w = innerWidth,
    h = innerHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6, Math.sqrt(2900000 / (w * h))));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.fov = w / h < 1 ? 78 : 61;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();
function pointSun() {
  sun.target.position.set(Math.round(pos.x / 4) * 4, 0, Math.round(pos.z / 4) * 4 - 12);
  sun.position.copy(sun.target.position).add(tempV.set(75, 112, 53));
}
const fx = makeEffects(scene),
  sound = createSound(),
  keys = new Set();
let yaw,
  camYaw,
  speed,
  steer,
  wide = false,
  camBlend = 0,
  fuel,
  boost,
  locked,
  recoil,
  shake,
  hitStop,
  fireDelay,
  flash,
  driveTime;
let timed = false,
  paused = false,
  queued = false,
  ended = false,
  timeLeft,
  firing = false,
  combo,
  streak,
  money,
  lost,
  total,
  notice,
  hitMark,
  won;
let aimX = 0,
  aimY = 0.12;
const falls = [],
  rubble = [],
  shells = [],
  ray = new T.Raycaster(),
  bounds = new T.Box3(),
  hitPoint = new V();
const dirV = new V(),
  spinQ = new Q(),
  partV = new V(),
  partQ = new Q();
const glow = new T.PointLight(0xff8c1d, 0, 16, 1.4);
scene.add(glow);
const shellMesh = new T.Mesh(new T.SphereGeometry(0.28, 7, 5), new T.MeshBasicMaterial({ color: 0xffcc34 }));
const knock = (amt) => {
  shake = Math.max(shake, amt);
};
function toast(msg) {
  $('toast').textContent = msg;
  $('toast').style.opacity = 1;
  notice = 1.28;
}
function award(dollars) {
  money += dollars * combo;
  if (streak < 2.95) combo = Math.min(9.9, combo + 0.1);
  streak = 3.18;
  hitMark = 0.13;
}
function launch(o, impulse, strength) {
  const first = !o.hit;
  if (first) {
    o.center = o.p.clone();
    o.center.y += o.h * 0.5;
    o.velocity = new V();
    o.axis = new V();
    o.size = o.kind === 'car' ? new V(2.48, 1.98, 4.72) : new V(o.r, o.h, o.r);
    o.hit = true;
    award(o.kind === 'car' ? 58000 : 11000);
  }
  o.velocity.multiplyScalar(0.34).addScaledVector(impulse, strength);
  o.velocity.y = rand(0.5, 0.92) * strength;
  o.spin = rand(2.6, 5.6);
  o.axis.set(rand(-1, 1), rand(-0.4, 0.4), rand(-1, 1)).normalize();
  o.rest = false;
  o.cooldown = 0.44;
  fx.burst(o.center, 0.49, false);
  knock(0.15);
  sound.play('crush', 0.47);
}

// Resolve a moving body against intact structural pieces. A broad phase
// eliminates distant blocks and floors before checking the individual boxes.
function collideStructure(p, v, r, halfY, dt) {
  let touched = false;
  for (const b of buildings) {
    if (Math.abs(p.x - b.x) > b.w * 0.5 + r + 2 || Math.abs(p.z - b.z) > b.d * 0.5 + r + 2) continue;
    for (const f of b.floors) {
      if (f.falling || p.y - halfY > f.maxY || p.y + halfY < f.minY) continue;
      for (const part of f.parts) {
        if (part.gone) continue;
        const x = p.x - part.p.x,
          y = p.y - part.p.y,
          z = p.z - part.p.z;
        const w = r + part.half.x,
          h = halfY + part.half.y,
          d = r + part.half.z;
        if (Math.abs(x) >= w || Math.abs(z) >= d || Math.abs(y) >= h) continue;
        // Use the entry face, even when a fast fragment has crossed a thin pane.
        if (Math.abs(y - dt * v.y) >= h) {
          p.y = part.p.y - Math.sign(v.y) * h;
          v.y *= -0.32;
        } else if (Math.abs(x - dt * v.x) >= w) {
          p.x = part.p.x - Math.sign(v.x) * w;
          v.x *= -0.44;
        } else if (Math.abs(z - dt * v.z) >= d) {
          p.z = part.p.z - Math.sign(v.z) * d;
          v.z *= -0.44;
        } else continue;
        touched = true;
      }
    }
  }
  return touched;
}

function propBottom(o) {
  if (o.kind === 'car') return groundExtent(o.q, o.size);
  // The long arm of a traffic signal and the crown of a tree rotate with
  // their trunks. Include them when computing the resting contact.
  const up = tempV.copy(axisY).applyQuaternion(tempQ.copy(o.q).conjugate());
  let lowest = Infinity;
  for (const a of o.parts) {
    const e = a.extent;
    const y = up.dot(a.p) - Math.abs(up.x) * e.x - Math.abs(up.y) * e.y - Math.abs(up.z) * e.z;
    lowest = Math.min(lowest, y);
  }
  return up.y * o.h * 0.5 - lowest;
}
function tumble(o, dt) {
  o.velocity.y -= 24 * dt;
  o.center.addScaledVector(o.velocity, dt);
  o.q.premultiply(spinQ.setFromAxisAngle(o.axis, o.spin * dt));
  const ground = propBottom(o);
  if (collideStructure(o.center, o.velocity, o.kind === 'car' ? 1.32 : 0.6, Math.min(ground, 1.6), dt)) {
    o.spin *= 0.83;
    if (o.velocity.lengthSq() < 1.1 && o.velocity.y >= 0) {
      o.rest = true;
      o.velocity.setScalar(0);
    }
    if (o.velocity.lengthSq() > 30) fx.puff(o.center, 3);
  }
  if (o.center.y <= ground) {
    o.center.y = ground;
    if (o.velocity.y <= 0) {
      o.velocity.multiplyScalar(0.63);
      o.velocity.y *= -0.57;
      o.spin *= 0.66;
      if (o.velocity.y > 1.15) fx.puff(o.center, 3.1);
      else if (o.velocity.lengthSq() < 4) {
        o.velocity.setScalar(0);
        o.rest = true;
      }
    }
  }
  o.p.copy(o.center).sub(dirV.set(0, o.h / 2, 0).applyQuaternion(o.q));
  placeProp(o);
}

const traffic = props.filter((o) => o.speed);
function moveCar(o, dt) {
  const dx = -Math.sin(o.yaw),
    dz = -Math.cos(o.yaw);
  const x = pos.x - o.p.x,
    z = pos.z - o.p.z,
    along = dx * x + dz * z;
  if (along > 0 && along < 8 && x * x + z * z - along * along < 21 && Math.abs(speed) < 0.4) return;
  // Yield to crossing traffic already entering the intersection.
  for (const other of traffic) {
    if (other === o || other.hit) continue;
    const a = other.p.x - o.p.x,
      b = other.p.z - o.p.z;
    const ahead = a * dx + b * dz,
      across = Math.abs(a * dz - b * dx);
    if (ahead > 3.8 && ahead < 7 && across < 3.8) return;
  }
  o.p.x += dx * o.speed * dt;
  o.p.z += dz * o.speed * dt;
  if (Math.abs(o.p.x) > 119) o.p.x *= -0.99;
  if (Math.abs(dz) > 0.9 && Math.abs(o.home.x) < 6) {
    if (o.p.z < -35) o.p.z = 119;
    if (o.p.z > 119) o.p.z = -35;
  } else if (Math.abs(o.p.z) > 119) o.p.z *= -0.99;
  placeProp(o);
}

function moveProps(dt) {
  const sn = Math.sin(yaw),
    cs = Math.cos(yaw);
  for (const o of props) {
    if (!o.hit && o.speed) moveCar(o, dt);
    if (o.hit) {
      o.cooldown -= dt;
      if (!o.rest) tumble(o, dt);
      if (o.cooldown > 0 || o.center.y > 4.4) continue;
    }
    if (Math.abs(speed) <= 0.3 && Math.abs(steer) <= 0.2) continue;
    const at = o.hit ? o.center : o.p;
    const rel = dirV.copy(at).sub(pos).setY(0);
    if (
      Math.abs(rel.x * cs - rel.z * sn) < 2.16 + o.r * 0.76 &&
      Math.abs(rel.x * sn + rel.z * cs) < 3.22 + o.r * 0.82
    ) {
      const impulse = forward(yaw)
        .multiplyScalar(speed < 0 ? -1 : 1)
        .addScaledVector(rel, 0.29)
        .normalize();
      launch(o, impulse, Math.max(7, Math.abs(speed) * 0.84));
    }
  }
}
// Each floor owns a moving frame. The original part positions stay in the
// building frame, so a moving facade can still be hit with the same local boxes.
function floorPoint(f, p, out) {
  if (!f.falling) return out.copy(p);
  return out.subVectors(p, f.origin).applyQuaternion(f.rotation).add(f.center);
}

function detach(p, where, source, force, collapse = false) {
  if (p.gone) return;
  p.gone = true;
  p.b.hide(p);
  lost++;
  const glass = p.type === 'glass',
    big = p.type === 'slab';
  money += combo * (glass ? 6500 : big ? 26000 : 10500);
  const f = p.floor;
  // Preserve slab and column fragments even under heavy load. Thin cladding
  // shares the pool with glass splinters and can be sampled more sparsely.
  if (collapse && !big && p.type !== 'column' && Math.random() > 0.45) return;
  const count = collapse ? (big ? 3 : 1) : glass ? 5 : big ? 4 : 2;
  const dir = new V().subVectors(where, source);
  dir.y *= 0.17;
  dir.normalize();
  const s = new V(),
    from = new V();
  for (let i = 0; i < count; i++) {
    const r = glass ? rand(0.24, 1.13) : big ? rand(1.5, 3.9) : rand(0.48, 1.58);
    if (p.type === 'column') s.set(0.91, rand(1.4, 2.7), 0.9);
    else s.set(r, glass ? 0.075 : rand(0.25, 0.72), r * rand(0.5, 1.36));
    from.set(rand(-0.8, 0.8) * p.half.x, rand(-0.8, 0.8) * p.half.y, rand(-0.8, 0.8) * p.half.z);
    if (f.falling) from.applyQuaternion(f.rotation);
    from.add(where);
    from.y = Math.max(0.4, from.y);
    const color = glass ? (i % 2 ? 0x73bed8 : 0xbdeaff) : i % 2 ? 0xc0b6a7 : 0x888785;
    const chunk = fx.chunk(from, dir, s, color, force, glass);
    if (f.falling) {
      chunk.v.addScaledVector(f.velocity, 0.42);
      if (big || p.type === 'column') chunk.q.copy(f.rotation).multiply(p.q);
    }
  }
}

// A pair of adjacent missing supports creates an unsupported bay. Distributed
// damage must remove more supports or shear a large part of the slab.
function supportLoss(f) {
  let columns = 0,
    slabs = 0,
    adjacent = false;
  f.weak.set(0, 0, 0);
  for (const p of f.parts) {
    if (!p.gone) continue;
    if (p.type === 'slab') slabs++;
    if (p.type !== 'column') continue;
    columns++;
    f.weak.x += p.p.x - f.building.x;
    f.weak.z += p.p.z - f.building.z;
    for (const q of f.columns) {
      if (
        q.gone &&
        q !== p &&
        p.p.distanceToSquared(q.p) < (Math.max(f.building.w, f.building.d) * 0.54) ** 2
      )
        adjacent = true;
    }
  }
  f.severity = clamp((columns + slabs * 0.45) / 5, 0.24, 1);
  if (f.level === f.building.n) return f.stress >= 5;
  return adjacent || columns >= 3 || (columns > 0 && slabs >= 2 && f.stress >= 22) || slabs >= 3;
}

function buckle(b, level, hit) {
  const base = b.floors[level],
    pivot = new V(b.x, base.y, b.z);
  const toward = base.weak.clone();
  if (toward.lengthSq() < 0.1) toward.subVectors(hit, pivot).setY(0);
  if (toward.lengthSq() < 0.1) toward.set(0.6, 0, 0.9);
  toward.normalize();
  const floors = b.floors.filter((f) => f.level >= level && !f.falling && !f.dead);
  if (!floors.length) return;
  const axis = new V(toward.z, 0, -toward.x);
  const lean = 1 - 0.58 * base.severity;
  for (const f of floors) {
    f.falling = true;
    f.center.copy(f.origin);
    f.velocity.copy(toward).multiplyScalar(1.4 + base.severity);
    f.rotation.identity();
    f.angle = 0;
    f.omega = 0.12 + 0.16 * lean;

    // A storey missing its own supports shears earlier than the intact ones.
    f.joint = clamp(1 - f.stress / 28, 0.22, 1);
    f.torque = (0.27 + 0.34 * lean) * (1 + 0.035 * Math.floor((f.level - level) / 3));
    f.cracked = false;
  }
  falls.push({ pivot, axis, toward, floors, level, building: b });
  award(125000);
  sound.play('collapse');
  knock(0.35);
  hitStop = 0.055;
  if (floors.length >= 4) toast('Structural collapse');
}

const localHit = new V(),
  contactPoint = new V();
function breakFloor(f, hit, radius) {
  if (f.dead) return 0;
  localHit.copy(hit);
  if (f.falling) {
    if (hit.distanceToSquared(f.center) > (radius + f.radius) ** 2) return 0;
    localHit.sub(f.center).applyQuaternion(f.inverse).add(f.origin);
  }
  if (localHit.y < f.minY - radius || localHit.y > f.maxY + radius) return 0;
  let damaged = 0;
  for (const p of f.parts) {
    if (p.gone) continue;
    const d2 =
      Math.max(0, Math.abs(p.p.x - localHit.x) - p.half.x) ** 2 +
      Math.max(0, Math.abs(p.p.y - localHit.y) - p.half.y) ** 2 +
      Math.max(0, Math.abs(p.p.z - localHit.z) - p.half.z) ** 2;
    if (d2 < (radius * (p.type === 'glass' ? 1.11 : 1)) ** 2) {
      detach(p, floorPoint(f, p.p, contactPoint), hit, Math.max(3, radius - Math.sqrt(d2)) * 1.27);
      damaged++;
    }
  }
  if (!damaged) return 0;
  f.stress += damaged + (localHit.y >= f.y - 0.3 && localHit.y < f.y + f.h ? 6 : 0);
  if (f.falling) {
    f.joint = Math.max(0.08, f.joint - damaged * 0.06);
    f.omega += Math.min(0.35, 0.025 * damaged);
    f.velocity.addScaledVector(dirV.subVectors(f.center, hit).normalize(), Math.min(8, damaged * 0.45));
  } else if (supportLoss(f)) buckle(f.building, f.level, hit);
  return damaged;
}

function blast(hit, radius, ram = false) {
  const count = lost;
  const loud = clamp(33 / pos.distanceTo(hit), 0.21, 1);
  fx.burst(hit, ram ? 0.83 : 1.22, !ram);
  glow.position.copy(hit);
  flash = 0.18;
  sound.play(ram ? 'crush' : 'blast', loud);
  knock(0.31 * loud);
  for (const o of props) {
    const at = o.hit ? o.center : o.p;
    const dy = o.hit ? at.y - hit.y : Math.max(0, hit.y - o.h);
    const dist = Math.hypot(at.x - hit.x, dy, at.z - hit.z);
    if (dist < radius + o.r) launch(o, dirV.copy(at).sub(hit).setY(0).normalize(), rand(11, 21));
  }
  for (const b of buildings) {
    const near =
      Math.abs(hit.x - b.x) < radius + b.w * 0.5 + 2 && Math.abs(hit.z - b.z) < radius + b.d * 0.5 + 2;
    for (const f of b.floors) if (near || f.falling) breakFloor(f, hit, radius);
  }
  if (lost > count) {
    award(20000);
    sound.play('glass', loud);
    hitStop = Math.max(hitStop, 0.036);
  }
}

function finishFloor(c, f, surface) {
  f.dead = true;
  const center = f.center.clone().setY(surface + 0.35);
  for (let i = 0; i < 7; i++) {
    const p = center.clone();
    p.x += rand(-10, 10);
    p.z += rand(-10, 10);
    fx.puff(p, rand(7, 15), i % 2 ? 0xe0ceb1 : 0xb4a596, rand(1.3, 2.5), 4);
  }
  if (center.y < 6) {
    for (const o of props) {
      const at = o.hit ? o.center : o.p;
      if ((o.hit && !o.rest) || at.distanceToSquared(center) > 105) continue;
      launch(o, dirV.copy(at).sub(center).setY(0).normalize(), rand(6, 13));
    }
  }
  const volume = clamp(35 / center.distanceTo(pos), 0.12, 1);
  sound.play('collapse', volume);
  knock(0.62 * volume);
  award(88000);
  if (surface > 1) return;
  for (let k = 0; k < 6; k++) {
    const a = city.boxes;
    const p = new V(center.x + rand(-9, 9), rand(0.02, 0.54), center.z + rand(-9, 9));
    let r = rubble[rubble.used++];
    if (!r) {
      r = a.add(p, new V(), k % 3 === 0 ? 0x6e929d : k % 3 === 1 ? 0xa79984 : 0xbbb7ae);
      rubble.push(r);
      a.mesh.instanceColor.needsUpdate = true;
    }
    a.set(
      r,
      p,
      rot(rand(-0.49, 0.49), rand(0, 6), rand(-0.36, 0.36)),
      dirV.set(rand(1, 4), rand(0.4, 1.3), rand(1, 4)),
    );
  }
}

function updateFalls(dt) {
  for (let j = falls.length - 1; j >= 0; j--) {
    const c = falls[j];
    const below = c.building.floors[c.level - 1];
    for (const f of c.floors) {
      if (f.dead) continue;
      const lever = f.y - c.pivot.y;
      const prev = f.angle;
      f.omega += dt * f.torque * (1 + 0.45 * Math.sin(prev));
      f.angle = Math.min(1.53, prev + dt * f.omega);
      f.velocity.y -= dt * (18.5 + 2 * (1 - f.joint));
      f.center.addScaledVector(f.velocity, dt);
      f.center.addScaledVector(c.toward, lever * (Math.sin(f.angle) - Math.sin(prev)));
      f.center.y += lever * (Math.cos(f.angle) - Math.cos(prev));
      f.rotation.setFromAxisAngle(c.axis, f.angle);
      f.inverse.copy(f.rotation).conjugate();
      const overStump =
        below &&
        !below.falling &&
        Math.abs(f.center.x - c.pivot.x) < c.building.w * 0.56 &&
        Math.abs(f.center.z - c.pivot.z) < c.building.d * 0.56;
      const surface = overStump ? c.pivot.y : 0;
      const impact = f.center.y < surface - (0.85 + 2 * f.joint);
      let left = 0;
      for (const p of f.parts) {
        if (p.gone) continue;
        floorPoint(f, p.p, partV);
        partQ.multiplyQuaternions(f.rotation, p.q);
        const bottom = partV.y - groundExtent(partQ, p.s);
        // Tear the leading edge away first as it strikes the ground.
        if (
          impact ||
          bottom < surface - 0.12 ||
          (!f.cracked && f.angle > 0.18 * f.joint && p.type === 'glass' && p.i % 5 === 0)
        ) {
          partV.y = Math.max(surface + 0.38, partV.y);
          detach(p, partV, f.center, rand(1, 6), true);
        } else {
          if (blocksView(partV, Math.min(p.half.length(), 6))) p.b.hide(p);
          else p.b.set(p, partV, partQ);
          left++;
        }
      }
      if (!f.cracked && f.angle > 0.18 * f.joint) {
        f.cracked = true;
        if (f.level % 3 === 0) sound.play('glass', clamp(18 / f.center.distanceTo(pos), 0.06, 0.5));
      }
      if (!left) finishFloor(c, f, surface);
    }
    if (c.floors.every((f) => f.dead)) falls.splice(j, 1);
  }
}
function intersect(x, y, z, w, h, d, maxDist, r = ray.ray) {
  bounds.min.set(x - w, y - h, z - d);
  bounds.max.set(x + w, y + h, z + d);
  if (bounds.containsPoint(r.origin)) return 0;
  if (!r.intersectBox(bounds, hitPoint)) return maxDist;
  return Math.min(maxDist, hitPoint.distanceTo(r.origin));
}
const target = new V(),
  muzzle = new V(),
  turretCenter = new V(),
  shotRay = new T.Ray(),
  localRay = new T.Ray();
function trace(r, limit, aiming = false) {
  let dist = limit;
  if (r.direction.y < 0) dist = Math.min(limit, -r.origin.y / r.direction.y);
  for (const b of buildings) {
    const near = intersect(b.x, 35, b.z, b.w * 0.5 + 2, 36, b.d * 0.5 + 2, dist, r) < dist;
    for (const f of b.floors) {
      if (f.dead || (!near && !f.falling)) continue;
      let frame = r;
      if (f.falling) {
        if (r.distanceSqToPoint(f.center) > f.radius ** 2) continue;
        localRay.origin.subVectors(r.origin, f.center).applyQuaternion(f.inverse).add(f.origin);
        localRay.direction.copy(r.direction).applyQuaternion(f.inverse);
        frame = localRay;
      }
      if (
        intersect(
          b.x,
          (f.minY + f.maxY) * 0.5,
          b.z,
          b.w * 0.5 + 2,
          (f.maxY - f.minY) * 0.5,
          b.d * 0.5 + 2,
          dist,
          frame,
        ) >= dist
      )
        continue;
      for (const p of f.parts) {
        if (!p.gone) dist = intersect(p.p.x, p.p.y, p.p.z, p.half.x, p.half.y, p.half.z, dist, frame);
      }
    }
  }
  for (const o of props) {
    if (aiming && o.hidden) continue;
    const at = o.hit ? o.center : o.p;
    const radius = o.signal ? 10 : o.kind === 'car' ? 3 : o.h + 2;
    if (at.distanceToSquared(r.origin) > (dist + radius) ** 2 || r.distanceSqToPoint(at) > radius * radius)
      continue;
    const inv = tempQ.copy(o.q).conjugate();
    localRay.origin.subVectors(r.origin, o.p).applyQuaternion(inv);
    localRay.direction.copy(r.direction).applyQuaternion(inv);
    if (o.kind === 'car') {
      dist = intersect(0, 1, 0, 1.16, 1, 2.31, dist, localRay);
    } else {
      for (const p of o.parts) {
        dist = intersect(p.p.x, p.p.y, p.p.z, p.extent.x, p.extent.y, p.extent.z, dist, localRay);
      }
    }
  }
  return dist;
}
function aim() {
  ray.setFromCamera({ x: aimX, y: aimY }, camera);
  const r = ray.ray;
  let dist = trace(r, 240, true);
  r.at(dist, target);
  rig.turret.getWorldPosition(turretCenter);
  turretCenter.y += 0.66;
  dirV.subVectors(target, turretCenter);
  // Clicking through the truck onto the pavement must never send a shot back
  // through the cab. Keep a minimum reach in the horizontal view direction.
  const projection = dirV.x * r.direction.x + dirV.z * r.direction.z;
  if ((projection < 6 && target.y < 4.5) || dirV.lengthSq() < 36) {
    const groundDir = dirV.copy(r.direction).setY(0).normalize();
    target.copy(turretCenter).addScaledVector(groundDir, 8.3).setY(0);
    dirV.subVectors(target, turretCenter);
  }
  rig.turret.rotation.y = Math.atan2(-dirV.x, -dirV.z) - yaw;
  rig.gun.rotation.x = clamp(Math.atan2(dirV.y, Math.hypot(dirV.x, dirV.z)), -0.34, 1.22);
  rig.gun.position.z = -0.4 + recoil * 0.77;
}
function fire() {
  rig.tip.getWorldPosition(muzzle);
  // Check the short span between the mount and the tip as well. A wall can
  // be inside that span while the rig is pressing into a storefront.
  shotRay.set(turretCenter, dirV.subVectors(muzzle, turretCenter).normalize());
  const len = muzzle.distanceTo(turretCenter),
    blocked = trace(shotRay, len);
  fx.burst(muzzle, 0.51);
  glow.position.copy(muzzle);
  flash = 0.13;
  recoil = 1;
  sound.play('shot');
  knock(0.18);
  fireDelay = 0.47;
  if (blocked < len) {
    blast(shotRay.at(blocked, new V()), 7.65);
    return;
  }
  const m = shellMesh.clone();
  scene.add(m);
  m.position.copy(muzzle);
  shells.push({ m, dir: target.clone().sub(muzzle).normalize(), range: 248 });
}
function fly(dt) {
  for (let i = shells.length - 1; i >= 0; i--) {
    const shell = shells[i],
      p = shell.m.position;
    const step = Math.min(dt * 178, shell.range);
    if (step === 0) continue;
    shotRay.set(p, shell.dir);
    const distance = trace(shotRay, step);
    p.addScaledVector(shell.dir, distance);
    shell.range -= distance;
    if (distance < step || shell.range <= 0) {
      scene.remove(shell.m);
      shells.splice(i, 1);
      if (distance < step) blast(p, 7.65);
    } else fx.puff(p, 0.91, 0xffd58b, 0.24, 0.26);
  }
}
const pressed = (a, b) => keys.has(a) || keys.has(b);
let camDistance = 14,
  ramDelay = 0;
function drive(dt) {
  const input = +pressed('KeyW', 'ArrowUp') - pressed('KeyS', 'ArrowDown'),
    turn = +pressed('KeyA', 'ArrowLeft') - pressed('KeyD', 'ArrowRight');
  const used = boost;
  if (fuel > 0.28) locked = false;
  boost = keys.has('Space') && !locked && fuel > 0;
  if (boost && !used) {
    sound.play('boost');
    knock(0.14);
  }
  fuel = clamp(fuel + (boost ? -0.42 : 0.19) * dt, 0, 1);
  if (fuel === 0) locked = true;
  if (boost) speed = Math.min(44, speed + 43 * dt);
  else if (input) speed += clamp(input * (input > 0 ? 25 : 14) - speed, -dt * (input < 0 ? 26 : 14), dt * 16);
  else speed -= Math.sign(speed) * Math.min(Math.abs(speed), dt * (8 + Math.abs(speed) * 0.23));
  steer += (turn - steer) * (1 - Math.exp(-dt * 10));
  yaw += steer * dt * (1.83 - 0.021 * Math.abs(speed)) * (speed < -0.25 ? -1 : 1);
  const dir = forward(yaw);
  ramDelay -= dt;
  pos.addScaledVector(dir, speed * dt);
  const nose = pos.clone().addScaledVector(dir, speed < 0 ? -2.25 : 2.25);
  for (let b of buildings) {
    const f = b.floors[0];
    if (f.falling || f.dead) continue;
    const dx = nose.x - clamp(nose.x, b.x - b.w / 2, b.x + b.w / 2),
      dz = nose.z - clamp(nose.z, b.z - b.d / 2, b.z + b.d / 2);
    const distance = Math.hypot(dx, dz);
    if (distance >= 1.72) continue;
    if ((boost || Math.abs(speed) > 3.4 || (input && Math.abs(speed) > 1.1)) && ramDelay <= 0) {
      blast(new V(nose.x - dx, 1.72, nose.z - dz), boost ? 14 : 8.1, true);
      if (!f.falling) {
        f.stress += 9;
        if (supportLoss(f) || f.stress >= 25) buckle(b, 0, nose);
      }
      speed *= boost ? 0.8 : 0.35;
      ramDelay = 0.37;
    }
    if (!f.falling) {
      pos.x += (dx / Math.max(distance, 0.01)) * (1.72 - distance);
      pos.z += (dz / Math.max(distance, 0.01)) * (1.72 - distance);
      speed *= 0.83;
    }
  }
  for (let a of ['x', 'z']) {
    if (Math.abs(pos[a]) > 120) {
      pos[a] = clamp(pos[a], -120, 120);
      speed *= 0.35;
      toast('Waterfront boundary');
    }
  }
  rig.root.rotation.y = yaw;
  driveTime += dt;
  rig.body.position.y = 0.03 * Math.sin(driveTime * 17) * Math.min(1, Math.abs(speed) * 0.06);
  rig.body.rotation.z = steer * speed * 0.0026;
  rig.body.rotation.x = recoil * 0.056 + (boost ? 0.044 : 0);
  for (let w of rig.wheels) w.rotation.x -= speed * dt;
  city.shadows.set(
    city.rigShadow,
    tempV.set(pos.x, 0.042, pos.z),
    tempQ.multiplyQuaternions(rig.root.quaternion, city.rigShadow.q),
  );
  if (Math.random() < dt * (boost ? 44 : 5)) {
    for (let i of [1, -1]) {
      const p = dirV
        .set(i * 1.74, 4.35, 0.87)
        .applyQuaternion(rig.root.quaternion)
        .add(pos);
      fx.puff(p, boost ? 1.5 : 0.76, boost ? 0x5e6271 : 0x98928b, boost ? 0.72 : 0.44, 0.48);
    }
  }
  if (boost) {
    for (let i of [1, -1]) {
      const p = dirV
        .set(i * 1.75, 0.38, 3.31)
        .applyQuaternion(rig.root.quaternion)
        .add(pos);
      fx.puff(p, 3.6, 0xc6b392, 0.65);
    }
  }
}
const sightLine = new T.Line3(new V(), new V());
function blocksView(center, radius) {
  const t = sightLine.closestPointToPointParameter(center, false);
  if (t <= 0 || t > 1.24) return false;
  return (
    sightLine.at(Math.min(t, 1), hitPoint).distanceToSquared(center) <
    (radius + 1.75 * (1 - Math.min(t, 1))) ** 2
  );
}
function clearView() {
  sightLine.start.copy(pos).setY(2.55);
  sightLine.end.copy(camera.position);
  for (const o of props) {
    let hidden = false;
    const at = o.hit ? o.center : o.p;
    if (at.distanceToSquared(pos) < 38 * 38) {
      if (o.hit) hidden = blocksView(at, Math.min(3.4, Math.max(o.r, o.h / 2)));
      else if (o.kind === 'tree' || o.kind === 'palm') {
        const crown = tempV.copy(o.p);
        crown.y += o.h * 0.83;
        hidden = blocksView(crown, o.kind === 'tree' ? 2.8 : 3.3);
      } else if (o.kind === 'lamp') {
        const post = tempV.copy(o.p);
        post.y += 5;
        hidden = blocksView(post, 1.85);
        if (o.signal) {
          post.y = 6.4;
          post.x -= Math.sin(o.yaw) * 5;
          hidden = hidden || blocksView(post, 3.25);
        }
      }
    }
    if (o.hidden === hidden) continue;
    o.hidden = hidden;
    if (hidden) {
      for (const p of o.parts) p.b.hide(p);
      if (o.shadow) o.shadow.b.hide(o.shadow);
    } else placeProp(o);
  }
}
function cameraStep(dt) {
  if (speed || Math.abs(steer) > 0.005 || wide) camYaw += (yaw - camYaw) * (1 - Math.exp(-dt * 5.4));
  camBlend += (Number(wide) - camBlend) * (1 - Math.exp(-dt * 5));
  const a = camYaw + camBlend * 0.42,
    back = forward(a).negate(),
    length = 15 + camBlend * 10 + (boost ? 1.8 : 0);
  let desired = length;
  // Shorten the boom beside walls, keeping the rig framed through tight turns.
  ray.ray.set(tempV.copy(pos).setY(4), back);
  for (let b of buildings) {
    if (!b.floors[0].falling && !b.floors[0].dead)
      desired = intersect(b.x, 4, b.z, b.w * 0.5 + 1, 5, b.d * 0.5 + 1, desired);
  }
  desired = Math.max(2.2, desired - 0.16);
  camDistance =
    desired < camDistance ? desired : camDistance + (desired - camDistance) * (1 - Math.exp(-dt * 6));
  const height = 7.24 + camBlend * 8.7,
    near = 1 - camDistance / length;
  camera.position.copy(pos).addScaledVector(back, camDistance);
  camera.position.y = height + near * 2;
  let pitch = Math.atan2(camera.position.y - 2.3, camDistance) - 0.168 + camBlend * 0.03;
  camera.rotation.set(
    -pitch + rand(-shake, shake) * 0.034,
    a + rand(-shake, shake) * 0.034,
    rand(-shake, shake) * 0.019,
    'YXZ',
  );
  camera.position.x += rand(-shake, shake) * 0.23;
  camera.position.y += rand(-shake, shake) * 0.18;
  // Cut away a bridge deck only while it sits between the camera and the truck.
  for (const bridge of city.bridges) {
    const frac = clamp(6.4 / (camera.position.y - 2.3), 0, 1);
    const hidden =
      camera.position.y > 8 &&
      Math.abs(pos.z + back.z * camDistance * frac) < 4 &&
      Math.abs(pos.x + back.x * camDistance * frac - bridge.x) < 18;
    if (bridge.hidden !== hidden) {
      bridge.hidden = hidden;
      for (const p of bridge.parts)
        if (hidden) p.b.hide(p);
        else p.b.set(p);
    }
  }
  clearView();
  sky.position.copy(camera.position);
  camera.updateMatrixWorld();
  pointSun();
}
const radar = $('map').getContext('2d');
function drawMap() {
  const c = radar;
  c.clearRect(0, 0, 380, 380);
  c.save();
  c.translate(190, 190);
  function circle(r, fill, stroke, lw) {
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.lineWidth = lw;
      c.strokeStyle = stroke;
      c.stroke();
    }
  }
  circle(177, '#0c1421ec', '#ffffff60', 2);
  c.save();
  circle(163, '#356579');
  c.clip();
  c.rotate(camYaw + camBlend * 0.42);
  c.scale(2.37, 2.37);
  c.translate(-pos.x, -pos.z);
  c.fillStyle = '#697682';
  c.fillRect(-124, -124, 248, 248);
  c.fillStyle = '#253442';
  for (let i of [-84, -28, 28, 84]) for (let j of [-56, 0, 56, 112]) c.fillRect(i - 19, j - 19, 38, 38);
  c.fillRect(-18, -75, 36, 38);
  c.fillStyle = '#355943';
  c.fillRect(67, 39, 34, 34);
  for (let b of buildings) {
    c.fillStyle = b.floors[0].falling ? '#886341' : '#435465';
    c.fillRect(b.x - b.w * 0.5, b.z - b.d * 0.5, b.w, b.d);
  }
  c.lineWidth = 0.68;
  c.strokeStyle = '#e7f3ff71';
  c.setLineDash([4, 3]);
  c.beginPath();
  for (let i of [-112, -56, 0, 56, 112]) {
    c.moveTo(i, i === 0 ? -37 : -124);
    c.lineTo(i, 124);
  }
  for (let j of [-84, -28, 28, 84]) {
    c.moveTo(-124, j);
    c.lineTo(124, j);
  }
  c.stroke();
  c.restore();
  circle(163, '#09131f38', '#b8c6ce6e', 2);
  c.save();
  c.rotate(camYaw + camBlend * 0.42 - yaw);
  c.beginPath();
  c.moveTo(0, -27);
  c.lineTo(19, 22);
  c.lineTo(0, 14);
  c.lineTo(-19, 22);
  c.closePath();
  c.lineWidth = 6;
  c.lineJoin = 'round';
  c.strokeStyle = '#12202b';
  c.stroke();
  c.fillStyle = '#c0ff32';
  c.fill();
  c.restore();
  c.rotate(camYaw + camBlend * 0.42);
  for (let i = 0; i < 36; i++) {
    c.fillStyle = i % 9 ? '#cddcee80' : 'white';
    c.fillRect(-1, 165, 2, i % 9 ? 5 : 10);
    c.rotate(TAU / 36);
  }
  c.translate(0, -142);
  c.rotate(-camYaw - camBlend * 0.42);
  c.fillStyle = 'white';
  c.textAlign = 'center';
  c.font = 'bold 25px Arial';
  c.fillText('N', 0, 9);
  c.restore();
}
function setMode() {
  $('mode')
    .querySelector('use')
    .setAttribute('href', timed ? '#timer' : '#free');
  let t = Math.ceil(timeLeft);
  $('mode').querySelector('span').textContent = timed
    ? Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0')
    : 'Free roam';
}
let previousSpeed,
  previousMode,
  previousMap = '';
function hud() {
  const n = String(Math.round(Math.abs(speed) * 3.6));
  if (n !== previousSpeed) {
    $('speed').innerHTML = '<em>' + '0'.repeat(3 - n.length) + '</em>' + n;
    previousSpeed = n;
  }
  $('fuel').style.setProperty('--level', fuel * 100 + '%');
  let pct = (lost / total) * 100;
  $('percent').textContent =
    (pct > 0 && pct < 0.1 ? '<0.1' : pct > 0 && pct < 1 ? pct.toFixed(1) : Math.floor(pct)) + '%';
  $('progress').style.width = pct + '%';
  $('damage').textContent = '$' + (money / 1e6).toFixed(2) + 'M';
  $('combo').textContent = '×' + combo.toFixed(1);
  $('aim').classList.toggle('hit', hitMark > 0);
  $('reload').style.strokeDashoffset = String(clamp(fireDelay / 0.47, 0, 1) * 100);
  $('chain').style.transform = 'scaleX(' + clamp(streak / 3.18, 0, 1) + ')';
  $('fuel').classList.toggle('empty', locked);
  $('mode').classList.toggle('urgent', timed && timeLeft <= 10);
  const mode = timed ? Math.ceil(timeLeft) : 'roam';
  if (previousMode !== mode) {
    setMode();
    previousMode = mode;
  }
  const mapState = [pos.x, pos.z, yaw, camYaw, camBlend, lost].join(',');
  if (mapState !== previousMap) {
    drawMap();
    previousMap = mapState;
  }
}
function menu(show, end = false) {
  fpsTime = last = performance.now();
  frames = 0;
  firing = queued = false;
  keys.clear();
  paused = show;
  ended = end;
  $('modal').hidden = !show;
  $('modal').querySelector('h1').textContent = end ? 'Time’s up' : 'Paused';
  $('result').textContent = $('percent').textContent + ' destroyed  /  ' + $('damage').textContent;
  $('resume').textContent = end ? 'Play again' : 'Resume';
  $('switchMode').textContent = timed ? 'Play free roam' : 'Play 2 min rush';
  $('restart').hidden = end;
  sound.tick(speed, paused, false);
}
function choices(open) {
  $('choices').hidden = !open;
  $('mode').setAttribute('aria-expanded', String(open));
}
function pointer(x, y) {
  aimX = (x * 2) / innerWidth - 1;
  aimY = 1 - (y * 2) / innerHeight;
  $('aim').style.left = (aimX + 1) * 50 + '%';
  $('aim').style.top = (1 - aimY) * 50 + '%';
}
function reset(isTimed = timed) {
  menu(false);
  choices(false);
  timed = isTimed;
  timeLeft = 120;
  for (let s of shells) scene.remove(s.m);
  shells.length = falls.length = 0;
  for (let r of rubble) r.b.hide(r);
  rubble.used = 0;
  fx.reset();
  fuel = combo = 1;
  lost =
    total =
    streak =
    money =
    hitMark =
    notice =
    speed =
    steer =
    fireDelay =
    shake =
    hitStop =
    recoil =
    flash =
    driveTime =
    ramDelay =
      0;
  won = boost = locked = wide = false;
  camBlend = 0;
  camDistance = 15;
  camYaw = 0.035;
  yaw = 0.32;
  pos.set(0, 0, 52);
  for (let b of buildings)
    for (let f of b.floors) {
      f.dead = f.falling = false;
      f.stress = 0;
      f.severity = 0;
      f.weak.set(0, 0, 0);
      f.inverse.identity();
      for (let p of f.parts) {
        total++;
        p.gone = false;
        p.b.set(p);
      }
    }
  for (let o of props) {
    o.p.copy(o.home);
    o.q.setFromAxisAngle(axisY, o.yaw);
    o.hidden = o.rest = o.hit = false;
    placeProp(o);
  }
  pointer(innerWidth * 0.5, innerHeight * 0.416);
  $('toast').style.opacity = 0;
  drive(0);
  cameraStep(0);
  aim();
  hud();
}
function mute() {
  sound.toggle();
  const el = $('audio'),
    label = sound.muted ? 'Unmute' : 'Mute';
  el.querySelector('use').setAttribute('href', sound.muted ? '#off' : '#sound');
  el.title = label + ' (M)';
  el.setAttribute('aria-label', label);
}
$('mode').onclick = () => choices($('choices').hidden);
$('roam').onclick = () => reset(false);
$('timed').onclick = () => reset(true);
$('pauseGame').onclick = () => {
  choices(false);
  menu(true);
};
$('audio').onclick = mute;
$('resume').onclick = () => (ended ? reset() : menu(false));
$('restart').onclick = () => reset();
$('switchMode').onclick = () => reset(!timed);
document.addEventListener('pointerdown', (e) => {
  sound.init();
  if (!e.target.closest('#modes')) choices(false);
  if (e.target === canvas && e.button === 0 && !paused) {
    canvas.setPointerCapture(e.pointerId);
    pointer(e.clientX, e.clientY);
    firing = queued = true;
  }
});
document.addEventListener('pointermove', (e) => {
  if (e.target === canvas && !paused) pointer(e.clientX, e.clientY);
});
addEventListener('pointerup', () => (firing = false));
addEventListener('pointercancel', () => {
  firing = queued = false;
});
addEventListener('blur', () => {
  keys.clear();
  firing = queued = false;
  if (timed && !paused) menu(true);
});
addEventListener('keydown', (e) => {
  if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
  if (e.repeat) return;
  sound.init();
  if (e.code === 'Escape') {
    if (!$('choices').hidden) choices(false);
    else if (!ended) menu(!paused);
  }
  if (e.code === 'KeyM') mute();
  if (e.code === 'KeyR') reset();
  if (paused) return;
  keys.add(e.code);
  if (e.code === 'KeyC') {
    wide = !wide;
    toast(wide ? 'Wide camera' : 'Chase camera');
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));
let last = performance.now(),
  fpsTime = last,
  frames = 0;
function step(dt) {
  drive(dt);
  moveProps(dt);
  updateFalls(dt);
  fly(dt);
  shake *= Math.exp(-dt * 6);
  recoil *= Math.exp(-dt * 8);
  hitMark -= dt;
  notice -= dt;
  fireDelay -= dt;
  flash -= dt;
  streak -= dt;
  if (streak <= 0) combo = 1;
  cameraStep(dt);
  aim();
  if ((firing || queued) && fireDelay <= 0) {
    fire();
    queued = false;
  }
  fx.tick(dt, camera, collideStructure);
}
function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.max(0, (now - last) / 1000);
  last = now;
  if (paused) return;
  frames++;
  if (now - fpsTime > 600) {
    $('fps').textContent = Math.round((frames * 1000) / (now - fpsTime));
    fpsTime = now;
    frames = 0;
  }
  if (timed) timeLeft = Math.max(0, timeLeft - elapsed);
  let dt = Math.min(0.088, elapsed);
  if (hitStop > 0) {
    hitStop -= dt;
    dt *= 0.15;
  }
  const n = Math.max(1, Math.ceil(dt * 60));
  for (let i = 0; i < n; i++) step(dt / n);
  for (let b of city.batches) b.update();
  glow.intensity = Math.max(0, flash) * 940;
  sound.tick(speed, paused, boost);
  if (notice <= 0) $('toast').style.opacity = 0;
  if (lost === total && !won) {
    won = true;
    toast('City levelled!');
  }
  hud();
  renderer.render(scene, camera);
  if (timed && timeLeft === 0) menu(true, true);
}
reset(false);
requestAnimationFrame(frame);
