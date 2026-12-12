'use strict';
const T = THREE,
  V = T.Vector3,
  Q = T.Quaternion,
  PI = Math.PI,
  TAU = 2 * PI;
const clamp = (n, a, b) => Math.max(a, Math.min(b, n)),
  rand = (a, b) => a + (b - a) * Math.random();
let seed = 718;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const range = (a, b) => a + (b - a) * random(),
  pick = (a) => a[Math.floor(random() * a.length)];
function texture(w, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new T.CanvasTexture(cv);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function gradient(c, h, stops) {
  const g = c.createLinearGradient(0, 0, 0, h);
  stops.forEach(([y, col]) => g.addColorStop(y, col));
  c.fillStyle = g;
}
function roadTexture() {
  const t = texture(1024, 1024, (c, w, h) => {
    c.fillStyle = '#575d67';
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i++) {
      c.fillStyle = pick(['#ffffff06', '#00000006', '#ffffff06']);
      c.fillRect(range(0, w), range(0, h), range(50, 310), range(40, 290));
    }
    for (let n = 0; n < 16; n++) {
      let x = range(0, w),
        y = range(0, h);
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 15; k++) c.lineTo((x += range(-8, 12)), (y += range(-2, 12)));
      c.strokeStyle = '#242a3244';
      c.lineWidth = range(0.6, 2);
      c.stroke();
    }
    let img = c.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const grain = range(-13, 13);
      for (let j = 0; j < 3; j++) img.data[i + j] += grain;
    }
    c.putImageData(img, 0, 0);
  });
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(12, 12);
  return t;
}
const shops = ['ARCADE', 'CENTRAL', 'MOTEL', 'STUDIO', 'METRO', 'TURBO', 'CAFÉ', 'KINETIC'];
const signs = ['#f44b24', '#113551', '#df3253', '#188688', '#1e3347', '#ff6635', '#198468', '#343867'];
function facadeAtlas() {
  return texture(2048, 2048, (c) => {
    for (let id = 0; id < 64; id++) {
      c.save();
      c.translate((id % 8) * 256, Math.floor(id / 8) * 256);
      c.beginPath();
      c.rect(0, 0, 256, 256);
      c.clip();
      if (id < 40) {
        const ground = id >= 32,
          style = Math.floor(id / 8),
          variant = id % 8;
        const sky = [
          ['#3c6c90', '#77bfd9'],
          ['#326187', '#5193bc'],
          ['#4d6f82', '#89b9cd'],
          ['#195776', '#5ac2cb'],
          ['#152e43', '#48738b'],
        ][style];
        c.fillStyle = ground ? '#203041' : '#293e52';
        c.fillRect(0, 0, 256, 256);
        let count = style === 1 ? 3 : 2;
        const gap = style === 2 ? 10 : 4;
        for (let j = 0; j < count; j++) {
          const x = (j * 256) / count + gap,
            b = 256 / count - gap * 2;
          gradient(c, 256, [
            [0, sky[0]],
            [0.94, sky[1]],
          ]);
          c.fillRect(x, 5, b, 246);
          c.fillStyle = 'rgba(13,40,68,' + range(0, 0.3) + ')';
          c.fillRect(x, 4, b, 250);
          c.fillStyle = '#16375544';
          c.fillRect(x, 4, b, range(10, 33));
          if (variant % 3 === 1 || ground) {
            c.fillStyle = '#dcfaff1c';
            c.beginPath();
            c.moveTo(x, 34);
            c.lineTo(x + b, 7);
            c.lineTo(x + b, 117);
            c.lineTo(x, 145);
            c.fill();
          }
          for (let k = 0; k < 4; k++) {
            c.fillStyle = '#152c441c';
            c.fillRect(x + (k * b) / 4, range(154, 220), b / 4, 110);
          }
          if (ground) {
            c.fillStyle = '#ffdd93';
            c.fillRect(x + 9, 56, b * 0.62, 4);
            c.fillStyle = '#0e203455';
            c.fillRect(x + 5, 188, b - 10, 65);
            c.fillStyle = '#91bfcc';
            c.fillRect(x + b - 10, 142, 4, 34);
          } else if (random() < 0.18) {
            c.fillStyle = random() < 0.2 ? '#ffe7b6' : '#b7cfda70';
            const len = range(30, 200);
            c.fillRect(x, 6, b, len);
            c.fillStyle = '#28537633';
            for (let l = 10; l < len; l += 7) c.fillRect(x, l, b, 2);
          }
          c.fillStyle = '#fff7';
          c.fillRect(x - 2, 0, 2, 255);
          c.fillRect(x, 248, b, 3);
        }
        if (ground || style === 2 || style === 0) {
          c.fillStyle = '#213f57';
          c.fillRect(0, ground ? 89 : 188, 256, 6);
          c.fillStyle = '#aacddf';
          c.fillRect(0, ground ? 89 : 188, 256, 2);
        }
      } else if (id < 48) {
        c.fillStyle = signs[id - 40];
        c.fillRect(0, 0, 256, 256);
        c.fillStyle = '#fff';
        c.translate(128, 135);
        c.scale(1, 4.3);
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = '900 40px Arial';
        c.fillText(shops[id - 40], 0, 0, 225);
      } else if (id === 48) {
        c.fillStyle = '#ffc21b';
        c.fillRect(0, 0, 256, 256);
        c.fillStyle = '#15191d';
        for (let j = -1; j < 6; j++) {
          c.beginPath();
          let x = j * 55;
          c.moveTo(x, 0);
          c.lineTo(x + 28, 0);
          c.lineTo(x - 4, 256);
          c.lineTo(x - 32, 256);
          c.fill();
        }
      } else if (id === 49) {
        c.fillStyle = '#324b5b';
        c.fillRect(0, 0, 256, 256);
        for (let i = 0; i < 16; i++) {
          c.fillStyle = '#142433';
          c.fillRect(7, 5 + i * 16, 242, 8);
        }
      } else if (id === 50) {
        c.fillStyle = '#127263';
        c.fillRect(0, 0, 256, 256);
        c.strokeStyle = 'white';
        c.lineWidth = 7;
        c.strokeRect(5, 5, 246, 246);
        c.scale(1, 3.4);
        c.font = 'bold 39px Arial';
        c.fillStyle = 'white';
        c.fillText('Ocean Dr', 16, 50, 224);
      } else if (id === 51) {
        c.fillStyle = '#eea20d';
        c.fillRect(0, 0, 256, 256);
        c.fillStyle = '#1c2630';
        c.font = 'italic 1000 200px Arial';
        c.fillText('07', 9, 201, 228);
      } else if (id === 53) {
        gradient(c, 256, [
          [0, '#4f2271'],
          [0.33, '#f14462'],
          [0.63, '#ff9925'],
          [1, '#ffa838'],
        ]);
        c.fillRect(0, 0, 256, 256);
        c.fillStyle = '#ffe176';
        c.beginPath();
        c.arc(154, 117, 77, 0, TAU);
        c.fill();
        for (let j = 0; j < 12; j++) {
          c.fillStyle = '#fd6737';
          c.fillRect(0, 121 + j * 7, 256, j * 0.46);
        }
        c.fillStyle = '#2b265c';
        c.beginPath();
        c.moveTo(0, 33);
        c.lineTo(95, 166);
        c.lineTo(256, 122);
        c.lineTo(256, 256);
        c.lineTo(0, 256);
        c.fill();
        for (let j = 0; j < 45; j++) {
          let x = (j * 117) % 256;
          c.fillRect(x, 132 + ((j * 31) % 62), 3 + (j % 13), 125);
        }
        c.fillStyle = '#fffbbc';
        c.font = 'italic 1000 61px Arial';
        c.fillText('VICE', 32, 214, 192);
        c.fillStyle = '#ff5d60';
        c.fillRect(33, 224, 171, 5);
      } else if (id === 54) {
        c.fillStyle = '#ec3f24';
        c.fillRect(0, 0, 256, 256);
        c.fillStyle = '#fff1cc';
        c.textAlign = 'center';
        c.save();
        c.scale(4, 1);
        c.font = 'bold 43px Arial';
        for (let j = 0; j < 5; j++) c.fillText('HOTEL'[j], 32, 47 + j * 47);
        c.restore();
      } else if (id === 55) {
        c.fillStyle = '#155d70';
        c.fillRect(0, 0, 256, 256);
        c.strokeStyle = 'white';
        c.lineWidth = 7;
        c.strokeRect(5, 5, 246, 246);
        c.scale(1, 3.4);
        c.font = 'bold 39px Arial';
        c.fillStyle = 'white';
        c.fillText('Bay St', 28, 50, 215);
      } else if (id === 52) {
        c.fillStyle = '#424751';
        c.fillRect(0, 0, 256, 256);
        c.fillStyle = '#fefef8';
        c.beginPath();
        c.moveTo(128, 6);
        c.lineTo(218, 108);
        c.lineTo(152, 84);
        c.lineTo(152, 247);
        c.lineTo(105, 247);
        c.lineTo(105, 84);
        c.lineTo(38, 108);
        c.fill();
      } else {
        c.fillStyle = '#fff';
        c.fillRect(0, 0, 256, 256);
      }
      c.restore();
    }
  });
}
// Groups of parts share one geometry and one draw call per shape.
const identity = new Q(),
  unit = new V(1, 1, 1),
  tmpMat = new T.Matrix4();
const axisY = new V(0, 1, 0),
  rot = (x = 0, y = 0, z = 0) => new Q().setFromEuler(new T.Euler(x, y, z, 'YXZ'));
class Batch {
  constructor(parent, geo, n, map = null, lit = true, shadows = true) {
    const mat = lit ? new T.MeshLambertMaterial() : new T.MeshBasicMaterial();
    if (map) {
      mat.map = map;
      this.tiles = new T.InstancedBufferAttribute(new Float32Array(n * 2), 2);
      geo.setAttribute('tile', this.tiles);
      mat.onBeforeCompile = (s) => {
        s.vertexShader =
          'attribute vec2 tile;\n' +
          s.vertexShader.replace(
            '#include <uv_vertex>',
            '#include <uv_vertex>\n vMapUv=(tile+0.009+uv*0.982)/8.0;',
          );
      };
    }
    let m = (this.mesh = new T.InstancedMesh(geo, mat, n));
    m.frustumCulled = false;
    m.count = 0;
    m.castShadow = shadows;
    m.receiveShadow = lit;
    m.instanceMatrix.setUsage(T.DynamicDrawUsage);
    parent.add(m);
    this.dirty = false;
  }
  add(p, s, col, q = identity, tile = 63) {
    let i = this.mesh.count++;
    if (i >= this.mesh.instanceMatrix.count) throw Error('Scene batch capacity exceeded');
    this.mesh.setColorAt(i, new T.Color(col));
    if (this.tiles) this.tiles.setXY(i, tile % 8, 7 - Math.floor(tile / 8));
    let part = { p, s, q, i, b: this };
    this.set(part);
    return part;
  }
  set(o, p = o.p, q = o.q, s = o.s) {
    this.mesh.setMatrixAt(o.i, tmpMat.compose(p, q, s));
    this.dirty = true;
  }
  hide(o) {
    this.mesh.setMatrixAt(o.i, tmpMat.makeScale(0, 0, 0));
    this.dirty = true;
  }
  update() {
    if (this.dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.dirty = false;
    }
  }
}
function makeSky(scene) {
  // A tiled cloud layer seen through a daylight gradient.
  const noise = texture(256, 256, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = range(0, 255);
      img.data[i + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
  noise.colorSpace = T.NoColorSpace;
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  const sky = new T.Mesh(
    new T.SphereGeometry(480, 32, 20),
    new T.ShaderMaterial({
      uniforms: { noiseTex: { value: noise } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 ray;uniform sampler2D noiseTex;
    float n(vec2 p){return texture2D(noiseTex,p/256.).r;}
    void main(){
      vec3 d=normalize(ray);float h=max(d.y,0.);
      vec3 col=mix(vec3(.96,.85,.68),vec3(.17,.62,1.),smoothstep(-.035,.21,h));
      col=mix(col,vec3(.012,.22,.65),smoothstep(.14,.65,h));
      vec2 p=d.xz/(h+.04)*2.7+36.;
      float f=n(p)*.54+n(p*2.3)*.25+n(p*5.)*.125+n(p*11.)*.06+n(p*23.)*.025;
      col=mix(col,vec3(1.,.989,.95),smoothstep(.54,.69,f)*smoothstep(.045,.18,h)*.88);
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`,
    }),
  );
  sky.renderOrder = -10;
  scene.add(sky);
  return sky;
}
function makeRig(scene, atlas) {
  const root = new T.Group(),
    body = new T.Group(),
    turret = new T.Group(),
    gun = new T.Group();
  scene.add(root);
  root.add(body);
  body.add(turret);
  turret.position.set(0, 2.7, 0.35);
  turret.add(gun);
  gun.position.set(0, 0.66, -0.4);
  const batches = [],
    wheels = [],
    metal = 0x434c55,
    black = 0x171e25,
    rubber = 0x20242c,
    yellow = 0xffad08,
    light = 0xffc117,
    dark = 0xa35b08;
  function kit(parent) {
    const box = new Batch(parent, new T.BoxGeometry(), 240),
      tube = new Batch(parent, new T.CylinderGeometry(0.5, 0.5, 1, 12), 55),
      tex = new Batch(parent, new T.BoxGeometry(), 30, atlas),
      emit = new Batch(parent, new T.BoxGeometry(), 30, null, false, false);
    batches.push(box, tube, tex, emit);
    return [
      (x, y, z, w, h, d, c, q, t) => (t != null ? tex : box).add(new V(x, y, z), new V(w, h, d), c, q, t),
      (x, y, z, r, l, c, q) => tube.add(new V(x, y, z), new V(r, l, r), c, q),
      (x, y, z, w, h, d, c) => emit.add(new V(x, y, z), new V(w, h, d), c),
    ];
  }
  const [b, c, e] = kit(body),
    side = rot(0, 0, PI / 2),
    long = rot(PI / 2);
  b(0, 1.19, 0, 3.22, 1.05, 6.32, black);
  b(0, 1.91, 0.12, 3.8, 0.77, 5.81, dark);
  b(0, 2.36, 0.14, 3.8, 0.34, 5.63, yellow);
  b(0, 2.55, 1.95, 3.28, 0.12, 1.8, metal);
  // Angled cab, windshield and reinforced nose.
  b(0, 2.59, -1.87, 3.25, 1.1, 1.56, yellow);
  b(0, 2.86, -2.16, 3.38, 0.8, 1.43, 0x203847, rot(0.18));
  b(0, 3.32, -1.98, 3.55, 0.18, 1.68, light);
  b(0, 1.24, -3.25, 4.55, 1.12, 0.35, metal, rot(-0.23));
  b(0, 0.71, -3.39, 4.72, 0.18, 0.39, black);
  b(0, 1.28, -3.46, 3.6, 0.44, 0.05, 0xffffff, rot(-0.23), 48);
  b(0, 1.34, 3.14, 4.28, 0.46, 0.46, black);
  b(0, 1.91, 2.97, 3.94, 0.66, 0.27, yellow);
  b(0, 1.92, 3.123, 1.95, 0.51, 0.05, 0xffffff, identity, 49);
  b(0, 1.37, 3.38, 3.49, 0.32, 0.03, 0xffffff, identity, 48);
  b(0, 2.66, 2.39, 1.94, 0.23, 0.87, black);
  for (let j = -4; j <= 4; j++) b(j * 0.196, 2.79, 2.39, 0.09, 0.05, 0.73, metal);
  for (const i of [-1, 1]) {
    b(i * 1.44, 1.95, 3.15, 0.8, 0.44, 0.14, black);
    e(i * 1.5, 2.01, 3.227, 0.54, 0.16, 0.055, 0xff1b0b);
    e(i * 1.5, 1.84, 3.23, 0.54, 0.061, 0.05, 0xff6742);
    b(i * 1.75, 1.2, 3.3, 0.23, 0.67, 0.24, metal);
    b(i * 0.88, 1.04, 3.24, 0.19, 0.35, 0.46, 0xbd4517);
    b(i * 1.8, 2.28, 0.15, 0.72, 0.34, 5.78, yellow);
    b(i * 2.02, 2.15, 0.1, 0.55, 0.21, 5.85, black);
    b(i * 2.03, 2.34, 0.1, 0.55, 0.2, 5.82, light);
    b(i * 1.44, 2.69, 2.12, 0.69, 0.31, 1.44, yellow);
    b(i * 1.43, 2.78, 2.86, 0.64, 0.24, 0.08, black);
    e(i * 1.43, 2.8, 2.92, 0.41, 0.09, 0.06, 0xff3a10);
    for (let j = 0; j < 3; j++) b(i * 1.48, 2.87, 2.15 + j * 0.19, 0.52, 0.035, 0.083, dark);
    for (let j = 0; j < 8; j++) c(i * 2.17, 2.46, -2.44 + j * 0.71, 0.082, 0.048, metal);
    for (let j of [-1, 1]) {
      b(i * 1.98, 2.14, j * 2.86, 0.65, 0.34, 0.65, yellow, rot(j * 0.68));
      b(i * 1.6, 2.93, -2 + j * 0.61, 0.16, 0.85, 0.13, black, rot(0.13));
    }
    e(i * 1.34, 2.16, -2.956, 0.7, 0.2, 0.14, 0xfff6cd);
    // Diesels with heat shields, collars and open tips.
    c(i * 1.75, 3.07, 0.87, 0.38, 1.58, black);
    c(i * 1.75, 3.07, 0.87, 0.41, 0.9, metal);
    for (let j = 0; j < 5; j++) c(i * 1.75, 2.79 + j * 0.13, 0.87, 0.417, 0.047, black);
    c(i * 1.75, 3.93, 0.87, 0.32, 0.84, 0x333841);
    c(i * 1.75, 4.32, 0.87, 0.36, 0.1, 0x83909b);
    c(i * 1.75, 4.378, 0.87, 0.28, 0.024, 0x090d13);
    c(i * 1.75, 3.56, 0.87, 0.46, 0.13, 0x8f9da4);
    b(i * 1.9, 2.59, -1.27, 0.19, 0.93, 0.3, metal);
    b(i * 2.04, 2.92, -1.32, 0.36, 0.42, 0.16, black);
    for (let z of [-2.05, 0.12, 2.21]) {
      let wheel = new T.Group();
      wheel.position.set(i * 1.89, 1.01, z);
      body.add(wheel);
      wheels.push(wheel);
      let [block, t] = kit(wheel);
      t(0, 0, 0, 1.89, 1.09, rubber, side);
      t(i * 0.565, 0, 0, 1.51, 0.12, black, side);
      t(i * 0.64, 0, 0, 1.19, 0.14, dark, side);
      t(i * 0.72, 0, 0, 0.92, 0.09, yellow, side);
      t(i * 0.78, 0, 0, 0.55, 0.12, metal, side);
      for (let k = 0; k < 16; k++) {
        let a = (k * TAU) / 16;
        for (let s of [-1, 1])
          block(
            0.298 * s,
            Math.cos(a) * 0.962,
            Math.sin(a) * 0.962,
            0.66,
            0.18,
            0.263,
            k % 2 ? 0x242831 : 0x292e34,
            rot(a).multiply(rot(0, s * 0.26)),
          );
        if (k % 2) t(i * 0.78, 0.381 * Math.cos(a), 0.381 * Math.sin(a), 0.106, 0.08, black, side);
      }
    }
  }
  c(-1.52, 3.78, 2.11, 0.045, 2.09, black, rot(-0.12));
  c(-1.52, 4.8, 1.985, 0.082, 0.17, metal);
  c(0, 2.67, 0.35, 2.66, 0.35, black);
  const [tb, tc, te] = kit(turret);
  tb(0, 0.57, 0.07, 2.51, 0.88, 2.25, metal);
  tb(0, 0.87, 0.16, 2.45, 0.61, 2.26, yellow);
  tb(0, 0.58, 1.26, 1.49, 0.53, 0.19, 0xffffff, identity, 49);
  tb(0, 1.21, 0.1, 1.56, 0.14, 1.73, light);
  tc(0, 1.32, 0.43, 1.01, 0.12, black);
  tc(0, 1.39, 0.43, 0.85, 0.06, metal);
  for (let i of [-1, 1]) {
    tb(i * 1.12, 0.76, 0, 0.47, 0.97, 2.18, light, rot(0, 0, i * 0.13));
    tb(i * 1.13, 0.72, 1.13, 0.43, 0.66, 0.18, dark);
    tb(i * 0.97, 0.63, 1.244, 0.28, 0.63, 0.09, black);
    for (let h of [0.48, 0.71, 0.94]) tc(i * 0.97, h, 1.31, 0.08, 0.05, 0x959e9f, long);
    tb(i * 1.17, 1.27, 0.22, 0.23, 0.08, 1.57, metal);
    tc(i * 1.36, 0.67, -0.61, 0.83, 0.19, black, side);
    tc(i * 1.46, 0.67, -0.61, 0.58, 0.1, metal, side);
  }
  tb(0, 0.94, 1.32, 0.81, 0.49, 0.1, 0xffffff, identity, 51);
  const [gb, gc] = kit(gun);
  gc(0, 0, -2.18, 0.82, 4.2, metal, long);
  for (let [z, d, l, col] of [
    [-1.02, 1.25, 1.6, black],
    [-1.16, 1.31, 0.78, yellow],
    [-1.96, 1.03, 0.22, black],
    [-2.9, 0.98, 0.18, dark],
    [-3.91, 1.09, 0.4, black],
    [-4.44, 1.22, 0.86, yellow],
    [-4.99, 1.32, 0.31, black],
    [-5.16, 0.87, 0.04, 0x0b0d10],
  ])
    gc(0, 0, z, d, l, col, long);
  for (let i of [-1, 1]) gb(i * 0.47, 0, -2.88, 0.133, 0.18, 2.41, 0x9ca1a4);
  gb(0, 0.49, -3, 0.18, 0.14, 2.75, black);
  const tip = new T.Object3D();
  tip.position.z = -5.24;
  gun.add(tip);
  for (let batch of batches) {
    batch.update();
    if (!batch.mesh.count) batch.mesh.visible = false;
  }
  return { root, body, turret, gun, tip, wheels };
}
