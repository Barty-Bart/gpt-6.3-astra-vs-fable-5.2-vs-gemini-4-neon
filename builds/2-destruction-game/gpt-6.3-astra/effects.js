'use strict';
function makeEffects(scene) {
  const rock = new Batch(scene, new T.BoxGeometry(), 420),
    fire = new Batch(scene, new T.BoxGeometry(), 280, null, false, false),
    fog = new Batch(scene, new T.PlaneGeometry(), 185, null, false, false);
  fog.mesh.material.map = texture(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#ffffffc0');
    g.addColorStop(0.44, '#ffffff86');
    g.addColorStop(0.83, '#ffffff29');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  fog.mesh.material.transparent = true;
  fog.mesh.material.depthWrite = false;
  const all = [rock, fire, fog],
    scale = new V(),
    v = new V(),
    turn = new Q();
  for (let b of all) {
    b.pool = [];
    b.next = 0;
    for (let i = 0; i < b.mesh.instanceMatrix.count; i++) {
      let o = b.add(new V(), new V(), 0xffffff, new Q());
      o.v = new V();
      o.axis = new V();
      o.life = 0;
      b.pool.push(o);
      b.hide(o);
    }
  }
  const col = new T.Color();
  function spawn(b, p, x, y, z, w, h, d, css, life) {
    const o = b.pool[b.next++ % b.pool.length];
    o.p.copy(p);
    o.v.set(x, y, z);
    o.s.set(w, h, d);
    o.q.identity();
    o.life = o.duration = life;
    o.sleep = false;
    b.mesh.setColorAt(o.i, col.set(css));
    b.mesh.instanceColor.needsUpdate = true;
    return o;
  }
  function puff(p, r = 4, color = 0xe2c9a2, t = 1.2, spread = 2) {
    return spawn(fog, p, rand(-spread, spread), rand(0.9, 3.5), rand(-spread, spread), r, r, 1, color, t);
  }
  function burst(p, power = 1, hot = true) {
    for (let i = 0; i < 18 * power; i++) {
      let o = spawn(
        fire,
        p,
        rand(-20, 20),
        rand(-4, 17),
        rand(-20, 20),
        0.077,
        0.077,
        rand(0.32, 1.3),
        Math.random() < 0.5 ? 0xfff08a : 0xff8419,
        rand(0.15, 0.57),
      );
      o.q.setFromUnitVectors(new V(0, 0, 1), v.copy(o.v).normalize());
    }
    if (hot) {
      for (let i = 0; i < 8; i++) {
        let r = rand(1.4, 3.7) * power;
        let o = spawn(
          fire,
          p,
          rand(-8, 8),
          rand(-4, 11),
          rand(-8, 8),
          r,
          r,
          r,
          i % 2 ? 0xffc529 : 0xff6117,
          rand(0.1, 0.29),
        );
        o.q.random();
      }
      puff(p, 11 * power, 0xffbc46, 0.29);
    }
    for (let i = 0; i < 10 * power; i++)
      puff(p, rand(4, 11) * power, hot ? 0x968478 : 0xd9c6a7, rand(0.75, 1.96), 6);
  }
  function chunk(p, dir, s, color, speed, glass = false) {
    let o = spawn(
      rock,
      p,
      dir.x * speed + rand(-4, 4),
      dir.y * speed + rand(1, 6),
      dir.z * speed + rand(-4, 4),
      s.x,
      s.y,
      s.z,
      color,
      rand(3.4, 7.8),
    );
    o.axis.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize();
    o.spin = rand(2.2, 7.5);
    o.glass = glass;
    o.bounces = 0;
    o.q.random();
    return o;
  }
  function tick(dt, cam, collide) {
    for (let b of all) {
      for (let o of b.pool) {
        if (o.life <= 0) continue;
        if ((o.life -= dt) <= 0) {
          b.hide(o);
          continue;
        }
        if (o.sleep && o.life > 0.7) continue;
        if (!o.sleep) o.p.addScaledVector(o.v, dt);
        const t = o.life / o.duration;
        if (b === fog) {
          o.q.copy(cam.quaternion);
          scale.copy(o.s).multiplyScalar((1.5 - 1.21 * t) * Math.min(1, t * 2.7));
        } else if (b === fire) {
          o.v.y -= 22 * dt;
          scale.copy(o.s).multiplyScalar(Math.min(t * 2, 1));
        } else {
          scale.copy(o.s).multiplyScalar(Math.min(1, o.life / 0.7));
          if (!o.sleep) {
            o.v.y -= 26 * dt;
            o.q.premultiply(turn.setFromAxisAngle(o.axis, o.spin * dt));
            const below = groundExtent(o.q, scale);
            const side = Math.min(1.15, 0.34 * (scale.x + scale.z));
            if (collide(o.p, o.v, side, below, dt)) {
              o.spin *= 0.72;
              if (o.v.lengthSq() < 1) o.sleep = true;
            }
            if (o.p.y < below && o.v.y < 0) {
              o.p.y = below;
              if (o.bounces++ === 0 && o.v.y < -9 && Math.random() < 0.21) puff(o.p, 3.5, 0xbfafa0, 0.92);
              o.v.multiplyScalar(0.62);
              o.v.y *= -0.52;
              o.spin *= 0.53;
              if (o.bounces > 3 || o.v.y < 0.8) o.sleep = true;
            }
          }
        }
        b.set(o, o.p, o.q, scale);
      }
      b.update();
    }
  }
  function reset() {
    for (let b of all)
      for (let o of b.pool) {
        o.life = 0;
        b.hide(o);
      }
  }
  return { tick, chunk, puff, burst, reset, all };
}
// Project the three box axes onto world up to find the lowest corner.
function groundExtent(q, s) {
  const { x, y, z, w } = q;
  return (
    (Math.abs(2 * (x * y + w * z)) * s.x +
      Math.abs(1 - 2 * (x * x + z * z)) * s.y +
      Math.abs(2 * (y * z - w * x)) * s.z) *
    0.5
  );
}
function createSound() {
  let ctx,
    master,
    buffer,
    engine,
    motor,
    muted = false,
    lastCrash = -1,
    lastVoice = {};
  function init() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    if (!window.AudioContext) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.43;
    const limiter = ctx.createDynamicsCompressor();
    master.connect(limiter).connect(ctx.destination);
    buffer = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    let f = buffer.getChannelData(0);
    for (let i = 0; i < f.length; i++) f[i] = Math.random() * 2 - 1;
    motor = ctx.createGain();
    motor.gain.value = 0.07;
    motor.connect(master);
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 34;
    let filter = ctx.createBiquadFilter();
    filter.frequency.value = 124;
    engine.connect(filter).connect(motor);
    engine.start();
  }
  function voice(freq, end, duration, vol, delay = 0, noise = false) {
    const t = ctx.currentTime + delay,
      g = ctx.createGain(),
      s = noise ? ctx.createBufferSource() : ctx.createOscillator();
    let src = s;
    if (noise) {
      s.buffer = buffer;
      src = ctx.createBiquadFilter();
      src.type = 'lowpass';
      s.connect(src);
    }
    src.frequency.setValueAtTime(freq, t);
    src.frequency.exponentialRampToValueAtTime(end, t + duration);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(g).connect(master);
    s.start(t);
    s.stop(t + duration + 0.01);
  }
  function play(k, level = 1) {
    if (!ctx || muted) return;
    // A single impact can throw dozens of street props in one step.
    const spacing = k === 'glass' ? 0.09 : k === 'crush' ? 0.055 : 0.025;
    if (ctx.currentTime - (lastVoice[k] ?? -1) < spacing) return;
    lastVoice[k] = ctx.currentTime;
    const noise = (a, b, d, v, t = 0) => voice(a, b, d, v * level, t, true);
    if (k === 'shot') {
      voice(134, 31, 0.46, 0.85);
      noise(4500, 180, 0.44, 1.5);
      noise(550, 60, 1, 0.9);
    }
    if (k === 'crush' || k === 'blast') {
      noise(3700, 139, 0.6, 1.72);
      voice(190, 48, 0.29, 0.37 * level);
      noise(510, 40, 1.8, 2.3);
      for (let i = 0; i < 4; i++) voice(rand(360, 870), 120, 0.26, 0.13 * level, i * 0.04);
    }
    if (k === 'glass')
      for (let i = 0; i < 8; i++) {
        let t = rand(0, 0.23);
        noise(10830, 5000, 0.16, 0.16, t);
        voice(rand(3000, 7000), rand(1500, 3000), 0.17, 0.028 * level, t);
      }
    if (k === 'collapse' && ctx.currentTime - lastCrash > 0.28) {
      lastCrash = ctx.currentTime;
      noise(327, 65, 2.66, 4.4);
      noise(1460, 120, 1.12, 0.81);
      voice(74, 22, 1.4, 0.53 * level);
    }
    if (k === 'boost') {
      noise(320, 3600, 0.82, 1);
      voice(55, 164, 0.47, 0.25);
    }
  }
  return {
    init,
    play,
    get muted() {
      return muted;
    },
    toggle() {
      muted = !muted;
      init();
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.43, ctx.currentTime, 0.022);
    },
    tick(speed, paused, boost) {
      if (ctx) {
        engine.frequency.setTargetAtTime(32 + Math.abs(speed) * 2 + (boost ? 15 : 0), ctx.currentTime, 0.089);
        motor.gain.setTargetAtTime(
          paused ? 0 : Math.min(0.27, 0.069 + Math.abs(speed) * 0.009),
          ctx.currentTime,
          0.08,
        );
      }
    },
  };
}
