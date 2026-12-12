'use strict';
function buildCity(scene, atlas) {
  const boxes = new Batch(scene, new T.BoxGeometry(), 18000),
    tiles = new Batch(scene, new T.BoxGeometry(), 10500, atlas),
    round = new Batch(scene, new T.CylinderGeometry(0.5, 0.5, 1, 8), 2200),
    leaf = new Batch(scene, new T.DodecahedronGeometry(0.5, 0), 1900),
    light = new Batch(scene, new T.BoxGeometry(), 1500, null, false, false),
    detail = new Batch(scene, new T.BoxGeometry(), 6500, null, true, false);
  const batches = [boxes, tiles, round, leaf, light, detail],
    buildings = [],
    props = [];
  const put = (batch, x, y, z, w, h, d, col, q, t) => batch.add(new V(x, y, z), new V(w, h, d), col, q, t);
  const fixed = (...args) => put(detail, ...args),
    box = (...args) => put(boxes, ...args);
  const plane = (x, y, z, w, d, material) => {
    const m = new T.Mesh(new T.PlaneGeometry(w, d), material);
    m.position.set(x, y, z);
    m.rotation.x = -PI / 2;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const shade = texture(64, 64, (c) => {
    let g = c.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, '#111524');
    g.addColorStop(0.58, '#11152496');
    g.addColorStop(1, '#11152400');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });
  const shadows = new Batch(scene, new T.PlaneGeometry(), 750, null, false, false);
  shadows.mesh.material.map = shade;
  shadows.mesh.material.transparent = true;
  shadows.mesh.material.opacity = 0.52;
  shadows.mesh.material.depthWrite = false;
  batches.push(shadows);
  const contact = (x, y, z, w, d) => put(shadows, x, y, z, w, d, 1, 0xffffff, rot(-PI / 2));
  const rigShadow = contact(0, 0.03, 0, 7.9, 9.7);
  const road = plane(0, 0, 0, 248, 248, new T.MeshLambertMaterial({ map: roadTexture() }));
  fixed(0, -2.51, 0, 248, 5, 248, 0x8d8980);
  const water = plane(0, -2, 0, 880, 880, new T.MeshLambertMaterial({ color: 0x279abe }));
  for (let i = 0; i < 360; i++) {
    const x = range(-215, 215),
      z = range(-215, 215);
    if (Math.max(Math.abs(x), Math.abs(z)) > 125)
      fixed(x, -1.96, z, range(1, 8), 0.01, range(0.1, 0.5), pick([0x41aeca, 0x85cad9]));
  }
  // Buildings use world coordinates until their supporting storey fails.
  function tower(x, z, w, d, n, style, accent, shop) {
    const b = { x, z, w, d, floors: [], n };
    buildings.push(b);
    const concrete = [0xeae5d7, 0xd1d8d7, 0xffdfbe, 0xa3bfc8][style],
      trim = [0x597789, 0x253d56, 0x945b48, 0x30505c][style];
    for (let l = 0; l <= n; l++) {
      const y = l === 0 ? 0.24 : 5.44 + (l - 1) * 4.25,
        h = l === 0 ? 5.2 : 4.25;
      const f = { y, h, parts: [], level: l, building: b };
      b.floors.push(f);
      function part(type, X, Y, Z, W, H, D, C, tile, angle = 0) {
        const p = put(
          tile == null ? boxes : tiles,
          x + X,
          y + Y,
          z + Z,
          W,
          H,
          D,
          C,
          angle ? rot(0, angle) : identity,
          tile,
        );
        p.type = type;
        p.floor = f;
        p.half = new V(W, H, D).multiplyScalar(0.5);
        if (Math.abs(Math.sin(angle)) > 0.9) p.half.set(D / 2, H / 2, W / 2);
        f.parts.push(p);
        return p;
      }
      for (let sx of [-1, 1])
        for (let sz of [-1, 1]) {
          part(
            'slab',
            (sx * w) / 4,
            0.18,
            (sz * d) / 4,
            w * 0.498,
            0.36,
            d * 0.498,
            l === n ? 0x8c969c : concrete,
          );
        }
      if (l === n) {
        for (let i of [-1, 1]) {
          part('roof', i * w * 0.49, 0.52, 0, 0.39, 0.91, d, concrete);
          part('roof', 0, 0.52, i * d * 0.49, w, 0.91, 0.39, concrete);
          part('roof', i * w * 0.25, 1.28, 1, 3.9, 1.94, 3.7, 0xffffff, 49);
        }
        part('roof', 0, 1.96, -3, 6, 3.4, 6, trim);
        part('roof', 0, 3.75, -3, 6.5, 0.21, 6.5, concrete);
        if (n >= 10) {
          part('roof', 1, 6.8, -3, 0.26, 6.4, 0.26, 0x526270);
          part('roof', 1, 10.1, -3, 0.38, 0.48, 0.38, 0xff461a);
        }
        continue;
      }
      for (let sx of [-1, 0, 1])
        for (let sz of [-1, 0, 1]) {
          if (sx === 0 && sz === 0) continue;
          part(
            'column',
            sx * (w / 2 - 0.61),
            h / 2,
            sz * (d / 2 - 0.61),
            1.18,
            h,
            1.18,
            l ? concrete : 0xb7b2a8,
          );
        }
      for (let k = 0; k < 4; k++) {
        let a = PI * 0.5 * k,
          cs = Math.round(Math.cos(a)),
          sn = Math.round(Math.sin(a)),
          width = k % 2 ? d : w,
          offset = (k % 2 ? w : d) * 0.5;
        function face(type, u, Y, v, W, H, D, C, tile) {
          return part(type, u * cs + (offset + v) * sn, Y, -u * sn + (offset + v) * cs, W, H, D, C, tile, a);
        }
        let belt = l === 0 ? 0.99 : [0.43, 0.22, 1.04, 0.27][style];
        for (let m = 0; m < 4; m++) {
          let tint = new T.Color([0xffffff, 0xf1faff, 0xe1edff, 0xfffaf0][Math.floor(random() * 4)]);
          if (l > 0) tint.multiplyScalar(0.65 + Math.min(1, l / 7) * 0.64);
          face(
            'glass',
            ((m - 1.5) * (width - 1.1)) / 4,
            (h + 0.32 - belt) * 0.5,
            -0.37,
            (width - 1.1) / 4,
            h - 0.32 - belt,
            0.18,
            tint,
            (l === 0 ? 32 : style * 8) + Math.floor(range(0, 8)),
          );
        }
        for (let i of [-1, 1]) {
          face(
            'beam',
            i * width * 0.25,
            h - belt * 0.5,
            -0.02,
            width / 2,
            belt,
            0.56,
            l ? (style === 1 ? trim : concrete) : 0x29384a,
          );
          // Vertical fins and corner strips vary among the towers.
          let u = width * 0.5 - 0.49;
          face(
            'fin',
            i * u,
            h * 0.5,
            0.03,
            style === 2 ? 1.3 : 0.91,
            h,
            0.42,
            l === 0 ? concrete : style === 1 ? accent : concrete,
          );
          if (l && (style === 0 || style === 1))
            face(
              'fin',
              i * width * 0.247,
              h * 0.5,
              0.07,
              style === 1 ? 0.33 : 0.48,
              h,
              0.47,
              style === 1 ? trim : concrete,
            );
        }
        if (style !== 3 && l)
          face('fin', 0, h / 2, 0.16, style === 2 ? 1.32 : 0.78, h, 0.63, style === 2 ? concrete : accent);
        if (l === 0) {
          face('sign', 0, 4.55, 0.47, 9.5, 1.38, 0.42, 0xffffff, 40 + ((shop + k) % 8));
          for (let s of [-1, 1])
            face('beam', s * width * 0.341, 3.75, 0.59, width * 0.28, 0.32, 1.72, accent);
        }
        if (k === 0 && l === 3 && x === 28 && z === 0) {
          face('sign', -2.2, 2, 0.98, 12.6, 10.4, 0.51, 0x17253b);
          face('sign', -2.2, 2, 1.27, 11.98, 9.78, 0.18, 0xffffff, 53);
        }
        if (k === 0 && l === 3 && x === -28 && z === 0) {
          face('sign', width * 0.5 - 0.3, 2.85, 1.05, 2.49, 14.61, 1.1, 0x8b2920);
          face('sign', width * 0.5 - 0.3, 2.85, 1.64, 2.33, 14.34, 0.14, 0xffffff, 54);
        }
        if (l === n - 1) face('beam', 0, h - 0.19, 0.25, width + 0.64, 0.65, 1, accent);
      }
    }
  }
  const districts = [
    // floor count, facade style, accent, storefront
    [
      [8, 1, 0x93acb5, 4],
      [5, 2, 0xde6d47, 5],
      [11, 0, 0xff8534, 6],
      [7, 3, 0x278698, 0],
    ],
    [
      [12, 0, 0xe2683d, 5],
      [8, 3, 0xe9f0db, 6],
      [7, 2, 0xc95932, 1],
      [10, 1, 0xb4c2c7, 4],
    ],
    [
      [5, 2, 0xe36842, 0],
      [12, 1, 0xfaf0de, 4],
      [5, 0, 0x00a698, 7],
      [9, 0, 0xe67e49, 6],
    ],
    [[10, 3, 0xece6cb, 6], [7, 2, 0x994c40, 7], [0], [6, 1, 0xdac8ae, 2]],
  ];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const x = -84 + i * 56,
        z = -56 + j * 56;
      // Sidewalk islands with paving joints and curb edges
      fixed(x, 0.104, z, 33, 0.205, 33, 0xded3bc);
      for (let k = -2; k <= 2; k++) {
        fixed(x + k * 6, 0.21, z, 0.035, 0.012, 33, 0x938f87);
        fixed(x, 0.21, z + k * 6, 33, 0.012, 0.035, 0x938f87);
      }
      for (let s of [-1, 1]) {
        fixed(x + 16.28 * s, 0.21, z, 0.43, 0.11, 33, 0xfff6d9);
        fixed(x, 0.21, z + 16.28 * s, 33, 0.11, 0.43, 0xfff6d9);
      }
      let spec = districts[i][j];
      if (j === 0 && (i === 1 || i === 2)) continue;
      if (spec[0]) tower(x, z, range(21, 25), range(21, 25), ...spec);
    }
  fixed(0, 0.106, -56, 56, 0.21, 32.95, 0xd6cdb8);
  tower(0, -57, 26, 23, 6, 0, 0xff8440, 1);
  tower(-32, -57, 18, 21, 11, 2, 0xd85834, 0);
  tower(32, -57, 18, 21, 13, 3, 0x119784, 2);
  for (const b of buildings)
    for (const f of b.floors) {
      f.columns = f.parts.filter((p) => p.type === 'column');
      f.minY = Math.min(...f.parts.map((p) => p.p.y - p.half.y));
      f.maxY = Math.max(...f.parts.map((p) => p.p.y + p.half.y));
      f.origin = new V(b.x, f.y, b.z);
      f.radius = Math.max(...f.parts.map((p) => p.p.distanceTo(f.origin) + p.half.length()));
      f.weak = new V();
      f.center = new V();
      f.velocity = new V();
      f.rotation = new Q();
      f.inverse = new Q();
    }
  const axes = [-112, -56, 0, 56, 112],
    crossings = [-84, -28, 28, 84];
  for (let vertical of [true, false]) {
    for (let a of vertical ? axes : crossings)
      for (let center of vertical ? [-56, 0, 56] : [-84, -28, 28, 84]) {
        if (vertical && center === -56 && a === 0) continue;
        const mark = (x, z, w, l, c = 0xeae6cd, y = 0.016) =>
          vertical
            ? fixed(a + x, y, center + z, w, 0.012, l, c)
            : fixed(center + z, y, a + x, l, 0.012, w, c);
        for (let s of [-1, 1]) {
          mark(s * 0.195, 0, 0.158, 26, 0xffbb28);
          mark(s * 10.82, 0, 0.14, 31);
          for (let k = -1; k <= 1; k++) mark(s * 5.42, k * 9, 0.18, 4);
          for (let j = 0; j < 14; j++) mark(-9.93 + j * 1.53, s * 14.48, 0.86, 3.16, 0xf5f1df);
          mark(s * 5.42, s * 12.09, 10.47, 0.33);
          if (vertical) {
            mark(s * 2.78, -6 * s, 0.35, 3.14);
            for (let j of [-1, 1])
              fixed(
                a + 2.78 * s + j * 0.41,
                0.017,
                center - 7.21 * s,
                0.33,
                0.012,
                1.63,
                0xeae6cd,
                rot(0, 0.61 * j * s),
              );
          }
        }
      }
  }
  // Every prop has a local frame, which becomes a rigid body when hit.
  function prop(kind, x, y, z, angle, r, h) {
    let o = { kind, home: new V(x, y, z), yaw: angle, q: rot(0, angle), r, h, parts: [] };
    props.push(o);
    o.p = o.home.clone();
    o.add = (batch, x, y, z, w, h, d, col, q = identity, t) => {
      let p = batch.add(new V(x, y, z), new V(w, h, d), col, q, t);
      const m = tmpMat.makeRotationFromQuaternion(q).elements;
      p.extent = new V();
      for (let i = 0; i < 3; i++)
        p.extent.setComponent(i, (Math.abs(m[i]) * w + Math.abs(m[i + 4]) * h + Math.abs(m[i + 8]) * d) / 2);
      o.parts.push(p);
      return p;
    };
    return o;
  }
  function tree(x, z, scale = 1) {
    const o = prop('tree', x, 0.2, z, range(0, 6), 1.08, 5 * scale),
      a = o.add;
    a(round, 0, 1.54 * scale, 0, 0.46, 3.45 * scale, 0.46, 0x624634);
    const base = pick([
      [0x54983b, 0x85ba32, 0xafcd43],
      [0x247552, 0x399b52, 0x83c54a],
      [0x4c903e, 0x75ac31, 0x99c23d],
    ]);
    for (let j = 0; j < 6; j++) {
      let t = (TAU * j) / 5,
        r = j === 5 ? 0 : range(0.7, 1.23) * scale,
        size = range(2.09, 3.13) * scale;
      a(
        leaf,
        Math.sin(t) * r,
        (j === 5 ? 5.15 : range(3.45, 4.44)) * scale,
        Math.cos(t) * r,
        size,
        size * 1.03,
        size,
        base[j === 5 ? 2 : j % 2],
        rot(range(0, 3), range(0, 3)),
      );
    }
    o.shadow = contact(x, 0.234, z, 5, 5);
  }
  function palm(x, z, height) {
    let o = prop('palm', x, 0.23, z, 1, 1.05, height + 1.5),
      p = o.add;
    p(round, 0, height * 0.5, 0, 0.48, height, 0.48, 0x87603e);
    for (let j = 0; j < 10; j++) p(round, 0, (j * height) / 10, 0, 0.51, 0.09, 0.51, 0x5d4133);
    for (let i = 0; i < 11; i++) {
      let a = (TAU * i) / 11,
        r = i % 2 ? 0.99 : 1.41,
        h = i % 2 ? 1.15 : 0.57;
      let color = [0x3b9537, 0x83b630, 0x286d34][i % 3];
      p(
        leaf,
        r * Math.sin(a),
        height + h * 0.46,
        r * Math.cos(a),
        1.23,
        0.39,
        r * 2.7,
        color,
        rot(-Math.atan2(h, 2 * r), a),
      );
      p(
        leaf,
        r * 2.35 * Math.sin(a),
        height + h - 0.48,
        r * 2.35 * Math.cos(a),
        0.89,
        0.3,
        2.29,
        color,
        rot(0.64, a),
      );
    }
    o.shadow = contact(x, 0.237, z, 6, 6);
  }
  palm(13.87, 13.97, 9.4);
  palm(-13.94, 13.68, 8.3);
  palm(-14.11, -14.2, 9.8);
  palm(14.28, -13.94, 8);
  for (let x of [-103, -74, -32, 32, 74, 103]) palm(x, -96, 9.3);
  function lamp(x, z, a, signal = false) {
    const o = prop('lamp', x, 0.21, z, a, 0.57, 7),
      p = o.add,
      col = 0x303948;
    p(round, 0, 3.65, 0, 0.22, 7.3, 0.22, col);
    p(round, 0, 0.55, 0, 0.49, 1.1, 0.49, 0x3a4350);
    o.signal = signal;
    if (signal) {
      p(boxes, 0, 7, -3.93, 0.22, 0.22, 8, col);
      for (let y of [6.35, 5.6, 4.85]) p(boxes, 0, y, -7.35, 0.58, 0.73, 0.58, col);
      p(boxes, 0, 5.61, -7.35, 0.67, 2.26, 0.45, 0xe5a21b);
      for (let j = 0; j < 3; j++)
        for (let s of [-1, 1]) {
          p(
            round,
            0.32 * s,
            6.32 - j * 0.71,
            -7.35,
            0.42,
            0.13,
            0.42,
            j === 0 ? 0xff2212 : 0x242c32,
            rot(0, 0, PI / 2),
          );
          if (!j) p(light, 0.4 * s, 6.32, -7.35, 0.05, 0.29, 0.3, 0xff1307);
        }
      p(tiles, 0, 6.33, -2.72, 4.1, 1.06, 0.18, 0xffffff, rot(0, PI / 2), z > 20 ? 50 : 55);
    } else {
      p(boxes, 0, 7.72, -1.06, 0.16, 0.17, 2.78, col, rot(0.46));
      p(boxes, 0, 8.34, -3, 0.57, 0.24, 1.5, col);
      p(light, 0, 8.21, -3, 0.45, 0.055, 1.24, 0xfff7d1);
    }
  }
  function car(x, z, a, v = 0) {
    const parkedSouth = !v && z > 44 && z < 67 && Math.abs(x) < 10;
    if (parkedSouth) z = x < 0 ? 49 : 46;
    let o = prop('car', x, 0, z, a, 2.13, 1.94),
      p = o.add;
    let taxi = random() < 0.23,
      color = taxi ? 0xffb30b : pick([0xf54424, 0x159bc1, 0x277ac8, 0xecede4, 0xf3e9d2, 0x274268, 0xb53838]);
    o.speed = v;
    o.shadow = contact(x, 0.032, z, 3.64, 5.95);
    if (parkedSouth) {
      taxi = x < 0;
      color = taxi ? 0xffb612 : 0xdd3f2f;
    }
    p(boxes, 0, 0.74, 0, 2.29, 0.84, 4.58, color);
    p(boxes, 0, 1.46, 0.14, 1.99, 0.76, 2.23, 0x243d51);
    for (let i of [-1, 1]) {
      p(boxes, 0, 1.462, 0.14 + i * 1.26, 2, 0.91, 0.09, 0x325266, rot(-i * 0.54));
      p(boxes, i * 1.17, 1.28, -0.86, 0.29, 0.16, 0.18, color);
      p(boxes, i * 1.13, 0.53, 0, 0.084, 0.19, 3.84, 0x253441);
      for (let j of [-1, 1]) {
        p(boxes, i * 0.98, 1.453, 0.14 + j * 1.26, 0.15, 0.947, 0.12, color, rot(-j * 0.54));
        p(round, i * 1.244, 0.464, j * 1.47, 0.46, 0.047, 0.46, 0xa5aab0, rot(0, 0, PI / 2));
      }
    }
    p(boxes, 0, 1.89, 0.14, 2.04, 0.16, 2.18, color);
    p(boxes, 0, 1.45, 0.15, 2.03, 0.81, 0.16, color);
    if (taxi) p(boxes, 0, 2.07, 0, 0.91, 0.25, 0.39, 0xfff5b9);
    for (let s of [-1, 1]) {
      p(boxes, 0, 0.48, s * 2.28, 2.21, 0.22, 0.18, 0x303846);
      for (let t of [-1, 1]) {
        p(round, t * 1.092, 0.464, s * 1.47, 0.88, 0.28, 0.88, 0x1c222c, rot(0, 0, PI / 2));
        p(light, t * 0.77, 0.91, s * 2.3, 0.51, 0.24, 0.055, s === 1 ? 0xff2c18 : 0xfff2be);
      }
    }
    p(boxes, 0, 0.79, 2.321, 0.51, 0.23, 0.035, 0xfffadd);
  }
  for (let x of [-84, -28, 28, 84])
    for (let z of [-56, 0, 56, 112]) {
      for (let i of [-1, 1]) {
        for (let j of [-1, 1]) {
          if (z !== -56 || x * i !== -28) tree(x + i * 14.1, z + j * 7.85, range(0.92, 1.38));
          tree(x + j * 7.99, z + i * 14.24, range(0.82, 1.14));
        }
        if (z !== -56 || x * i !== -28) lamp(x + 15.41 * i, z, i === 1 ? -PI / 2 : PI / 2);
        lamp(x + i * 15, z - 14.87 * i, i === 1 ? -PI / 2 : PI / 2, true);
        if (z !== -56 || x * i !== -28) car(x + i * 18.99, z + i * range(2, 7), i < 0 ? 0 : PI);
        let bin = prop('bin', x + 4 * i, 0.23, z + 14.8 * i, 0, 0.72, 1.4);
        bin.add(boxes, 0, 0.65, 0, 0.92, 1.25, 0.92, 0x237369);
        bin.add(boxes, 0, 1.3, 0, 1, 0.19, 1, 0x243941);
      }
    }
  for (let x of [-56, 0, 56])
    for (let s of [-1, 1])
      car(x + 3.21 * s, x === 0 ? (s === 1 ? 13 : 5) : range(-55, 69), s === 1 ? 0 : PI, range(5, 9));
  for (let z of crossings)
    for (let s of [-1, 1]) car(range(-100, 100), z + 3.05 * s, (-s * PI) / 2, range(6, 11));
  // Waterfront park with a fountain and a pedestrian overpass.
  fixed(84, 0.24, 56, 24, 0.1, 24, 0x80b949);
  put(round, 84, 0.6, 56, 17, 1, 17, 0xe7dcc7);
  put(round, 84, 1.13, 56, 16, 0.1, 16, 0x3cc8dc);
  put(round, 84, 2.5, 56, 2.1, 3, 2.1, 0xe0d3b4);
  for (let z of [48, 63]) for (let x of [76, 92]) tree(x, z, 1.4);
  const bridges = [];
  for (let x of [-56, 56]) {
    const bridge = { x, parts: [], hidden: false };
    bridges.push(bridge);
    const box = (...args) => bridge.parts.push(put(boxes, ...args));
    box(x, 8.72, 0, 34, 0.8, 5.4, 0xc1bdb3);
    for (let s of [-1, 1]) {
      box(x + 13 * s, 4.33, 0, 1.6, 8.66, 3.61, 0xaba698);
      box(x, 10.11, 2.58 * s, 34, 0.17, 0.21, 0xff7623);
      for (let j = -8; j <= 8; j++) box(x + j * 2, 9.6, s * 2.58, 0.091, 1.1, 0.091, 0x2e5068);
    }
  }
  // Waterfront promenade
  fixed(0, 0.09, -110, 246, 0.18, 26, 0xd0c2ac);
  for (let x = -114; x <= 114; x += 12) {
    fixed(x, 0.19, -110, 0.04, 0.01, 25, 0x90867e);
    fixed(x, 1.05, -122, 11.97, 0.165, 0.2, 0x365366);
    fixed(x - 0.01, 0.63, -122, 0.22, 1.19, 0.22, 0x35465b);
    if (x % 24 === 6 || x % 24 === -18) lamp(x, -100, 0);
    else {
      const bench = prop('bench', x, 0.21, -106, 0, 1.5, 1.48);
      bench.add(boxes, 0, 0.52, 0, 3.31, 0.21, 1.02, 0xc37b40);
      bench.add(boxes, 0, 1.06, 0.51, 3.31, 0.72, 0.16, 0xb56836);
      for (let i of [-1, 1]) bench.add(boxes, i * 1.21, 0.28, 0, 0.16, 0.6, 0.96, 0x264056);
    }
  }
  // Red cable bridges over the bay.
  for (let x of [-153, 153]) {
    fixed(x, 6.5, 0, 13, 2, 450, 0x934844);
    for (let z of [-88, 80]) {
      for (let s of [-1, 1]) {
        let X = x + 5.8 * s;
        fixed(X, 26, z, 2.7, 58, 3.4, 0xd44320);
        for (let i = -14; i <= 14; i++) {
          let dz = i * 6,
            Y = (t) => 10 + 43 * (1 - Math.abs(t) / 84) ** 2;
          fixed(X, (Y(dz) + 7) / 2, z + dz, 0.21, Y(dz) - 7, 0.21, 0xd44320);
          if (i < 14) {
            let dy = Y(dz + 6) - Y(dz);
            fixed(
              X,
              Y(dz) + dy / 2,
              z + dz + 3,
              0.73,
              0.73,
              Math.hypot(dy, 6),
              0xcc3921,
              rot(-Math.atan2(dy, 6)),
            );
          }
        }
      }
      for (let y of [17, 37, 51]) fixed(x, y, z, 12, 2, 2.8, 0xc83a1f);
    }
  }
  for (let i = 0; i < 190; i++) {
    let a = range(0, TAU),
      r = range(207, 330),
      x = r * Math.cos(a),
      z = r * Math.sin(a),
      h = range(18, 76),
      w = range(11, 31);
    let base = pick([0x7394ab, 0x92aabb, 0x6788a4, 0x8690a2, 0xabafba]);
    fixed(x, h / 2 - 2, z, w, h, w, base);
    if (i % 2 === 0) fixed(x, h, z, w * 0.68, h * 0.22, w * 0.68, base);
    for (let j = 4; j < h - 2; j += 6) fixed(x, j, z, w + 0.2, 1.45, w + 0.2, 0x546e85);
  }
  return { batches, buildings, props, rigShadow, shadows, bridges, boxes };
}
