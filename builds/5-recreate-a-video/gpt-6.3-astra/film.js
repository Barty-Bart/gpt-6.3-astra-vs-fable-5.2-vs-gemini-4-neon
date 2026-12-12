import * as T from './node_modules/three/build/three.module.js'
import { space, sea, sky, finish, below } from './shaders.js'
const W = 1920,
  H = 1080,
  pi = Math.PI,
  tau = pi * 2,
  { sin, cos, pow, sqrt, exp, abs, floor, round, min, max } = Math
const clamp = (x) => min(1, max(0, x)),
  lerp = (a, b, k) => a + (b - a) * k,
  step = (a, b, t) => clamp((t - a) / (b - a)),
  ease = (x) => x * x * (3 - 2 * x),
  S = (a, b, t = time) => ease(step(a, b, t)),
  fade = (a, b, c, d) => S(a, b) * (1 - S(c, d))
let time, seed
function rand() {
  seed = (1664525 * seed + 1013904223) >>> 0
  return seed / 4294967296
}
function key(t, ...a) {
  for (let i = 2; i < a.length; i += 2)
    if (t < a[i]) return lerp(a[i - 1], a[i + 1], step(a[i - 2], a[i], t))
  return a.at(-1)
}
function surface(w = W, h = H) {
  let cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  return cv.getContext('2d')
}
const r = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }),
  canvas = r.domElement
r.setSize(W, H)
r.autoClear = false
document.body.appendChild(canvas)
const target = new T.WebGLRenderTarget(W, H, { samples: 4 }),
  screen = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2),
  quad = new T.PlaneGeometry(2, 2)
let c = surface(),
  overlay = new T.CanvasTexture(c.canvas)
overlay.generateMipmaps = false
overlay.minFilter = T.LinearFilter
function layer(frag, params = {}) {
  const u = { t: { value: 0 } }
  for (const [k, v] of Object.entries(params)) u[k] = { value: v }
  const m = new T.ShaderMaterial({
    uniforms: u,
    depthTest: false,
    depthWrite: false,
    vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: frag,
  })
  const plane = new T.Mesh(quad, m)
  return (vars = {}) => {
    u.t.value = time
    for (let k in vars) u[k].value = vars[k]
    r.render(plane, screen)
  }
}
const final = layer(finish, { base: target.texture, top: overlay }),
  ocean = layer(sea),
  atmos = layer(sky)
function rect(x, y, w, h, color, rad = 0) {
  c.fillStyle = color
  if (!rad) c.fillRect(x, y, w, h)
  else {
    c.beginPath()
    c.roundRect(x, y, w, h, rad)
    c.fill()
  }
}
function dot(x, y, d, color, ry = d, rot = 0) {
  c.fillStyle = color
  c.beginPath()
  c.ellipse(x, y, d, ry, rot, 0, tau)
  c.fill()
}
function line(p, col, w = 1, fill = false) {
  c.beginPath()
  c.moveTo(...p[0])
  for (let i = 1; i < p.length; i++) c.lineTo(...p[i])
  if (fill) {
    c.fillStyle = col
    c.fill()
  } else {
    c.lineWidth = w
    c.strokeStyle = col
    c.stroke()
  }
}
function label(str, x, y, h, col = '#fff', align = 'center', font = 'Arial', weight = 400, spacing = 0) {
  c.font = weight + ' ' + h + 'px ' + font
  c.letterSpacing = spacing + 'px'
  c.fillStyle = col
  c.textBaseline = 'middle'
  c.textAlign = align
  c.fillText(str, x, y)
  c.letterSpacing = '0px'
}
function glow(x, y, d, col, alpha = 1) {
  let g = c.createRadialGradient(x, y, 0, x, y, d)
  g.addColorStop(0, col)
  g.addColorStop(0.18, col + '70')
  g.addColorStop(1, col + '00')
  c.save()
  c.globalAlpha *= alpha
  c.globalCompositeOperation = 'lighter'
  rect(x - d, y - d, d * 2, d * 2, g)
  c.restore()
}
function grad(y, h, ...cols) {
  let g = c.createLinearGradient(0, y, 0, y + h)
  cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col))
  return g
}
function xf(x, y, a = 0, sx = 1, sy = sx) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.scale(sx, sy)
}
function alpha(a, fn) {
  c.save()
  c.globalAlpha *= clamp(a)
  if (a > 0) fn()
  c.restore()
}
const assets = {}
async function model(name, i, x, y, w, a = 0, mirror = false, filter = 'none') {
  const id = name + String(round(i)).padStart(2, '0')
  if (!assets[id]) {
    const im = new Image()
    im.src = 'assets/' + id + '.png'
    await im.decode()
    assets[id] = im
  }
  let im = assets[id],
    h = (w * im.height) / im.width
  xf(x, y, a, mirror ? -1 : 1, 1)
  c.filter = filter
  c.drawImage(im, -w / 2, -h / 2, w, h)
  c.restore()
}
// Continental outlines in longitude, latitude. Red relief mask, green light density, blue coastline.
function earthMap() {
  let old = c
  c = surface(4096, 2048)
  seed = 129
  c.scale(4096 / 360, -2048 / 180)
  c.translate(180, -90)
  const lands = [
    '-169 65 -163 71 -148 70 -133 69 -124 70 -116 67 -110 72 -94 69 -89 65 -94 58 -85 55 -81 51 -76 53 -78 62 -72 63 -66 58 -61 56 -57 51 -67 48 -62 45 -70 44 -74 40 -76 35 -81 31 -80 25 -83 27 -84 30 -90 29 -95 29 -98 25 -96 19 -91 18 -90 21 -86 21 -88 16 -83 15 -83 10 -78 9 -78 7 -85 9 -91 14 -100 17 -106 22 -109 27 -114 31 -109 23 -112 24 -117 32 -122 37 -124 43 -123 49 -128 52 -136 58 -146 60 -156 56 -166 54 -158 59 -166 60',
    '-81 8 -77 8 -75 11 -70 12 -62 10 -57 6 -51 4 -49 0 -43 -2 -35 -6 -39 -16 -41 -22 -47 -25 -51 -32 -58 -36 -63 -42 -66 -49 -65 -55 -74 -52 -75 -44 -72 -34 -71 -20 -77 -13 -81 -5',
    '-53 60 -46 60 -32 67 -18 75 -21 81 -38 84 -66 82 -73 77 -54 72',
    '-17 15 -10 29 -6 36 11 37 21 32 33 31 42 13 51 11 44 -1 40 -15 32 -28 20 -35 13 -28 10 -12 9 4 -4 5',
    '-9 37 -9 43 -2 44 -5 49 8 55 20 57 6 60 17 69 42 66 59 70 76 72 99 76 121 70 143 71 177 66 160 61 138 52 128 41 120 31 111 20 107 6 93 22 78 9 66 26 54 25 43 14 35 33 23 40 19 39 12 45 5 43 0 38',
    '114 -22 128 -14 138 -17 145 -11 154 -27 143 -38 128 -33 114 -35',
    '-85 68 -92 72 -83 74 -63 65 -66 62 -75 65',
    '-85 77 -75 82 -60 81 -68 76',
    '-8 50 -5 58 1 52',
    '-85 22 -78 22 -74 20 -81 21',
    '-74 19 -69 20 -68 18',
  ]
  let path = new Path2D()
  for (let land of lands) {
    let a = land.split(' ').map(Number)
    path.moveTo(...a.slice(0, 2))
    for (let j = 2; j < a.length; j += 2) path.lineTo(a[j], a[j + 1])
    path.closePath()
  }
  for (let i = 0; i < 64; i++) {
    let x = -124 + rand() * 58,
      y = 67 + rand() * 11
    path.moveTo(x, y)
    path.ellipse(x, y, rand() * 3, rand() * 1.2, rand(), 0, tau)
  }
  c.fillStyle = '#f00'
  c.fill(path, 'evenodd')
  c.strokeStyle = '#f0f'
  c.lineWidth = 0.32
  c.stroke(path)
  c.clip(path, 'evenodd')
  c.globalCompositeOperation = 'lighter'
  for (let p of [
    [-74, 41],
    [-83, 36],
    [-90, 39],
    [-118, 34],
    [-122, 39],
    [-104, 22],
    [-97, 31],
    [-80, 42],
    [-88, 16],
    [-123, 48],
    [-70, 45],
    [-76, 5],
    [-49, -20],
    [-63, -34],
    [12, 48],
    [25, 49],
    [-100, 42],
    [-81, 29],
    [-111, 35],
  ]) {
    for (let arm=0;arm<7;arm++) {
      let a=rand()*tau,d=rand()*5
      for(let j=0;j<90;j++) {
        let f=rand()**2
        rect(p[0]+cos(a)*d*f+(rand()-.5)*.34,p[1]+sin(a)*d*f+(rand()-.5)*.25,.085,.075,'#00ff0065')
      }
    }
    for (let i = 0; i < 150; i++) {
      let x = p[0] + (rand() + rand() + rand() - 1.5) * 11,
        y = p[1] + (rand() + rand() - 1) * 9
      for (let j = 0; j < 26; j++)
        rect(
          x + (rand() - 0.5) * rand() * 3,
          y + (rand() - 0.5) * rand() * 3,
          0.065 + rand() * 0.09,
          0.097,
          '#00af0066',
        )
    }
  }
  let m = new T.CanvasTexture(c.canvas)
  c = old
  return m
}
const globe = layer(space, { land: earthMap(), radius: 1, cy: 1 })
const wire = new T.LineSegments(
  new T.WireframeGeometry(new T.IcosahedronGeometry(1, 11)),
  new T.ShaderMaterial({
    transparent:true, depthWrite:false, uniforms:{t:{value:0}},
    vertexShader:`varying vec3 n;void main(){n=normalize(normalMatrix*position);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 n;uniform float t;void main(){
      if(n.z < 0.)discard;
      float theta=dot(n.xy,vec2(.6,.8));
      float reveal=t-10.51+theta*.85;
      float energy=clamp(.38+theta*.43+.24*pow(1.-n.z,2.)+.37*exp(-abs(reveal)*10.),.18,.95);
      gl_FragColor=vec4(.8,.873,1.,energy*smoothstep(-.19,.16,reveal)*(1.-smoothstep(21.99,22.45,t+.16*theta)));
    }`
  }),
)
const ortho = new T.OrthographicCamera(-960, 960, 540, -540, 0.1, 20000)
ortho.position.z = 10000
function opening(t) {
  let rad = key(
    t,
    0,
    1660,
    3,
    1360,
    5,
    1230,
    6,
    1150,
    8,
    976,
    10,
    718,
    12,
    554,
    14,
    484,
    16,
    468,
    19,
    461,
    20,
    474,
    21,
    635,
    22,
    1030,
    22.5,
    2420,
    23,
    8500,
  )
  let top = key(
    t,
    0,
    2000,
    1.8,
    1160,
    2.2,
    741,
    2.6,
    477,
    3,
    318,
    3.5,
    217,
    4.5,
    145,
    6,
    153,
    8,
    188,
    9.5,
    185,
    11,
    162,
    12,
    146,
    14,
    100,
    16,
    73,
    18,
    71,
    20,
    78,
    21.5,
    132,
    22.15,
    126,
    22.53,
    12,
    23,
    -940,
  )
  globe({ radius: rad / 1080, cy: (top + rad) / 1080 })
  if (t > 9.7 && t < 22.55) {
    wire.scale.setScalar(rad)
    wire.position.y = 540 - top - rad
    wire.rotation.set(0.14, -0.245 + t * 0.022, 0.003 * t)
    wire.material.uniforms.t.value=t
    r.render(wire, ortho)
  }
  alpha(fade(2.61, 3.55, 8.76, 9.62), () =>
    label('Introducing GPT-6.3 Astra', 960, 546, 82, 'white', 'center', 'Arial', 400, -2.3),
  )
  alpha(fade(14.61, 15.65, 21.05, 21.63), () => {
    label('Everything you are seeing', 960, 507, 54, 'white', 'center', 'Arial', 400, -0.65)
    label('was created by GPT-6.3 Astra', 960, 573, 54, 'white', 'center', 'Arial', 400, -0.65)
  })
}
export { draw, canvas }
async function draw(f) {
  const t = (time = f / 24)
  seed = 42
  c.reset()
  r.setRenderTarget(target)
  r.setClearColor(0)
  r.clear()
  if (t < 24.25) opening(t)
  else await rest(t, f)
  overlay.needsUpdate = true
  r.setRenderTarget(null)
  final()
}
// Port and city share instanced solids with a procedural emissive/window pass.
function district(city) {
  const boxes = [],
    temp = new T.Object3D()
  function block(x, y, z, a, b, d, col, roll = 0, tilt = 0) {
    temp.position.set(x, y, z)
    temp.scale.set(a, b, d)
    temp.rotation.set(tilt, 0, roll)
    temp.updateMatrix()
    boxes.push([temp.matrix.clone(), new T.Color(col).convertLinearToSRGB()])
  }
  function beam(x, y, X, Y, z, d, col) {
    block((x + X) / 2, (y + Y) / 2, z, d, Math.hypot(x - X, y - Y), d, col, -Math.atan2(X - x, Y - y))
  }
  seed = 533
  if (!city) {
    block(-96, -1, 0, 236, 2, 1200, 0x565963)
    block(430, -2, 0, 816, 1, 1800, 0x786e62)
    for (let i = 0; i < 204; i++)
      for (let j = 0; j < 42; j++) {
        let x = 14 - j * 3.25 - floor(j / 4) * 6.4,
          z = 439 - i * 9.2
        if (i % 7 === 0 || rand() < 0.04) continue
        for (let k = 0, n = 1 + rand() * 3; k < n; k++)
          block(
            x,
            1.24 + k * 2.52,
            z,
            2.94,
            2.45,
            8.97,
            [0x92412b, 0x364c61, 0x324861, 0x6d7780, 0xaa532f, 0xa88045, 0x324654, 0x475359][
              floor(rand() * 8)
            ],
          )
      }
    for (let lane=0;lane<10;lane++){
      let x=-.6-19.4*lane
      for(let side of [-1,1]){
        block(x+side*1.64,.032,0,.096,.04,1030,0xa9a17d)
        for(let i=-47;i<=47;i++){
          let z=i*10.5
          if(rand()>.934){
            block(x+side*.88,.84,z,1.58,1.49,4.7,0x888f9b)
            block(x+side*.88,1.393,z-2.32,1.29,.365,.18,0x2a3546)
          }
          if(i%6===0 && side>0){
             block(x+side*1.83,8,z,.15,16,.14,0x474646)
             block(x+side*1.8,16,z,1.25,.43,1.2,0xffedac)
          }
        }
      }
    }
    for(let i=0;i<460;i++){
        let x=-158-rand()*285,h=rand()**3*82+9
        block(x,h/2,rand()*1250-940,12,h,14,0x434b57)
    }
    for (let i = -10; i < 12; i++) {
      let z = i * 48,
        col = 0x7b382c
      for (let h of [-6, 6]) {
        for (let x of [2, 20]) {
          block(x, 12, z + h, 1.47, 24, 1.42, col)
          beam(x, 24, 15, 38, z + h, 0.71, col)
          block(x, 6, z + h, 2, 1.4, 3, 0xbdaca1)
          block(x, 15, z, 0.55, 0.55, 17, col, 0, 0.89)
        }
        for (let x of [-12, 39, 47, 55, 62]) beam(15, 38, x, 24, z + h, 0.087, 0x343138)
        beam(-10, 24, 62, 24, z + h, 0.42, col)
        for (let j = 0; j < 24; j++)
          beam(-10 + j * 3, 22 + 2 * (j % 2), -7 + j * 3, 24 - 2 * (j % 2), z + h, 0.195, col)
        block(26, 22, z + h, 74, 0.68, 0.8, col)
      }
      for (let x of [-9, 2, 20, 41, 61]) block(x, 22, z, 1, 1, 13, col)
      block(-6, 26, z, 10, 5, 11, 0x4e4943)
      block(15, 38, z, 1, 1, 13, col)
      for (let x of [41, 44]) block(x, 18, z, 0.095, 10, 0.1, 0x333333)
      block(42, 13, z, 5, 1.45, 8, 0x59412a)
      for(let k of [-1,1]){
        for(let j=0;j<17;j++){
          block(19.16,1+j*1.24,z+k*6,2.3,.079,1.82,0xa75a38)
          block(18.29,1+j*1.24,z+k*6,.16,1.24,.14,0x7c3726)
        }
        for(let j=0;j<23;j++){
          block(j*3-5,24.65,z+k*6,.086,1.28,.087,0x3e3633)
          block(j*3-5,25.25,z+k*6,3,.089,.09,0x523335)
        }
      }
      block(12,20.8,z,4.9,3.1,6.1,0x6d6c6a)
      block(12,20.89,z+3.07,4.38,1.55,.09,0x1a2b37)
      block(12,19.3,z+3,3,.28,.45,0xffd488)
    }
    for (let j = -2; j <= 2; j++) {
      block(49, 2.4, 216 * j, 38, 9, 181, 0x262935)
      block(49, 12, 216 * j + 68, 24, 15, 18, 0xaaa69a)
      for (let i = 0; i < 10; i++)
        for (let k = 0; k < 14; k++)
          block(
            33 + 3.4 * i,
            9.1,
            216 * j + 9 * k - 77,
            3.25,
            5.2,
            8.8,
            rand() < 0.42 ? 0x984c33 : 0x304b5b,
          )
    }
  } else {
    for (let i = -17; i <= 17; i++)
      for (let j = -21; j < 18; j++) {
        if (abs(i) < 2 || rand() < 0.06) continue
        let h = 30 + rand() ** 2 * (abs(i) > 3 ? 419 : 263),
          x = i * 41 + rand() * 6,
          z = j * 46
        block(
          x,
          h / 2,
          z,
          24 + rand() * 11,
          h,
          25 + rand() * 10,
          [0x0e1623, 0x1d222a, 0x292527, 0x1e2530][floor(rand() * 4)],
        )
        block(x, h + 3, z, 16, 6, 19, 0x15151a)
        if (rand() < 0.4) block(x, h + 12, z, 0.63, 24, 0.63, 0xed7545)
        for (let k = 0; k < 5; k++)
          block(x - 18, 1, z + 8 * k - 18, 0.98, 0.22, 4, rand() < 0.7 ? 0xffba65 : 0xfffaff)
      }
    block(0, -0.6, 0, 2400, 1, 3200, 0x171920)
    for (let i = -2; i <= 2; i += 4)
      for (let j = -60; j < 60; j++) {
        let x = i * 24 + rand() * 12,
          z = j * 16
        block(x, 9, z, 14 + rand() * 5, 18, 14, 0x191c24)
        block(x, 18, z, 10, 2, 9, 0x373740)
        block(x + 9, 2, z, 1, 1, 4, 0xff8138)
      }
    for (let i = -300; i < 300; i++) {
      let z = i * 4,
        x = 24 * sin(z * 0.023)
      block(x, 1, z, 33, 1.4, 5, 0x3a424b)
      for (let k of [-1, 1]) {
        block(x + 7 * k, 1.85, z, 0.25, 0.11, 5, 0xa2a5ac)
        if (i % 5 === 0) block(x + k * 17, 2.55, z, 1.56, 0.58, 1.65, 0xffebab)
        if (rand() < 0.24) {
          block(x + k * 6, 2.6, z, 2.83, 1.44, 5.6, 0x20242d)
          block(x + k * 6, 2.57, z + 2.85, 2.5, 0.54, 0.2, 0xff4228)
        }
      }
      for (let h of [-1, 1]) block(x + 15 * h, 2, z, 0.82, 0.45, 5, i % 4 === 0 ? 0xff4a2e : 0xd4efff)
    }
  }
  const shader = new T.ShaderMaterial({
    uniforms: { phase: { value: 0 }, city: { value: city ? 1 : 0 } },
    vertexShader: `varying vec3 p,n,col,local;void main(){
 local=position;p=(instanceMatrix*vec4(position,1.)).xyz;
 n=normalize(mat3(instanceMatrix)*normal);col=instanceColor;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 p,n,col,local;uniform float phase,city;
 float hash(vec2 p){return fract(sin(dot(p,vec2(27.542,73.223)))*4589.24);}
 void main(){
 float dist=length(p-cameraPosition);
 vec3 f=(.5-abs(local))/(fwidth(local)+.00005)+abs(n)*1000.;
 float edge=1.-smoothstep(0.,1.35,min(f.x,min(f.y,f.z)));
 float diff=.46+max(0.,dot(n,vec3(.66,.62,-.4)))*.62;
 float wire=smoothstep(-.28,.17,phase+local.x*.02-dist*.00075);
 vec3 clr=col*diff;
 if(city<.5){
 float contact=.53+.47*smoothstep(0.,7.,p.y);
 float ribs=.5+.5*cos(21.*(p.x+p.z));
 clr*=(.8+.18*ribs)*contact;
 if(p.y<11.&&p.y>1.&&abs(n.y)<.5){
   float stripe=step(.37,local.y)+step(.44,abs(local.x))*.2;
   clr+=vec3(.054,.062,.075)*stripe;
 }
 if(p.y<.01&&p.y>=0.)clr*=.7;
 if(col.r>.96)clr+=vec3(1.,.78,.49);
 if(p.y<0.){
 float sunpath=dot(normalize((p-cameraPosition).xz),normalize(vec2(.56,-1.)));
   float m=hash(floor(p.xz*vec2(.89,3.41)));
   clr=vec3(.14,.218,.251)+.093*m+vec3(.82,.68,.44)*pow(max(0.,sunpath),160.)*(.42+m*.83);
 }
 clr=mix(clr,vec3(.82,.795,.737),smoothstep(44.,670.,dist)*.77);
 clr=mix(clr,vec3(.048,.10,.174)+edge*vec3(.36,.51,.69)+.048*diff+.018*ribs,wire);
 }else{
 vec2 cell=vec2((p.x+p.z)*.48,p.y*.31);
 float l=hash(floor(cell)+floor(p.xz/12.));
 float light=smoothstep(.67,.96,l)*step(.21,fract(cell.x))*step(.27,fract(cell.y))*step(abs(n.y),.2);
 clr+=light*mix(vec3(1.,.74,.47),vec3(.7,.86,1.),hash(floor(p.xz/38.)))*.96+edge*.075;
 if(col.r>.65)clr=col;
 clr=mix(clr,vec3(.123,.145,.19),smoothstep(80.,970.,dist));
 }
 gl_FragColor=vec4(clr,1.);}`,
  })
  let b = new T.InstancedMesh(new T.BoxGeometry(), shader, boxes.length)
  boxes.forEach(([m, col], i) => {
    b.setMatrixAt(i, m)
    b.setColorAt(i, col)
  })
  b.frustumCulled = false
  return b
}
const cam = new T.PerspectiveCamera(65, 16 / 9, 0.28, 3200)
let port, town
function harbor(t) {
  if (!port) port = district(false)
  let k = S(24.25, 26.91),
    w = S(26.92, 27.65),
    fly = t - 24.25
  atmos()
  port.material.uniforms.phase.value = t - 27.23
  cam.position.set(
    key(t,24.25,88,24.98,-19,25.6,-61,26.32,-44,26.91,-22,27.9,-14,29.4,-6),
    key(t, 24.25, 225, 24.9, 157, 25.7, 63, 26.7, 24, 27, 15, 28.8, 12),
    344 - fly * 92,
  )
  cam.lookAt(
    cam.position.x + key(t,24.25,-68,24.98,-9,25.67,26,26.74,31,27.42,11,28.75,3),
    cam.position.y - key(t, 24.25, 105, 24.85, 58, 25.52, 18, 26.3, 11, 27, 3, 28.8, 1),
    cam.position.z - 59,
  )
  cam.rotateZ(.098 * (1-k) - .034*sin(fly*1.7))
  r.render(port, cam)
  alpha(1 - S(24.19, 24.7), () => rect(0, 0, W, H, grad(0, H, '#dac5b7', '#847478')))
  if(w>0 && w<1)for(let i=0;i<14;i++){
   let x=25+i*136
   glow(x,1080-w*931+81*sin(i),211,'#85e7ff',.7*sin(w*pi))
  }
  if (w > 0 && w < 1) glow(770, 1050 - 860 * w, 652, '#70cfff', sin(w * pi))
}
function composer(t, mode) {
  let k = mode === 0 ? 0 : mode === 1 ? 1 : 2,
    small = k === 2
  let a =
    k === 0
      ? fade(27.62, 27.94, 38.72, 39.32)
      : k === 1
        ? fade(43.82, 44.18, 46.14, 46.45)
        : t < 76
          ? fade(71.36, 71.68, 74.85, 75.3)
          : fade(76.34, 76.72, 80.51, 80.67)
  if (!a) return
  const scripts =
    k === 0
      ? [
          [27.95, 28.98, 'Find conflicting terms across all 3,000 supplier contracts.'],
          [31.76, 32.81, 'How would a 5% increase in fuel prices affect our margins?'],
          [35.47, 36.78, 'Predict shipping delays using 10 years of historical data.'],
        ]
      : k === 1
        ? [[44.19, 46.02, 'Rebuild our platform. Give us a completely new look.']]
        : [
            [71.64, 74.21, 'make this claymation'],
            [76.84, 79.78, 'make this a video game'],
          ]
  const [start, end, phrase] = scripts.filter((p) => t >= p[0] - 0.26).at(-1) || scripts[0]
  let txt = phrase.slice(0, round(phrase.length * step(start, end, t))),
    w = small ? 684 : k ? 1260 : 1300,
    h = small ? 108 : k ? 132 : 178
  xf(960, small ? 177 : k ? 540 : 171, 0, k === 1 ? a : 0.95 + 0.05 * a)
  c.globalAlpha = a
  c.shadowColor = '#02122436'
  c.shadowBlur = k === 1 ? 60 : 20
  c.shadowOffsetY = 9
  rect(-w / 2, -h / 2, w, h, '#fcfcfd', k ? h / 2 : 44)
  c.shadowColor = 'transparent'
  let x = -w / 2 + 32,
    y = k ? 3 : -36
  if (!k || small) label('+', x + 12, small ? 4 : 47, 51, '#10151a')
  if (small) x += 69
  let size = !k ? 38 : small ? 46 : 47
  label(txt, x, y, size, '#0c1015', 'left', 'Arial', 400, -0.47)
  if (t < end + 0.16 && floor(t * 5) % 3 !== 1)
    rect(x + c.measureText(txt).width - txt.length * 0.47 + 2, y - size * 0.54, 2, size, '#18212f')
  x = w / 2 - (k ? 63 : 46)
  y = k ? 0 : 44
  if (k) {
    dot(x, y, small ? 36 : 46, small ? (t > end ? '#111e27' : '#b9bec3') : '#111517')
    line(
      [
        [x, y + 21],
        [x, y - 21],
        [x - 18, y - 2],
        [x, y - 21],
        [x + 18, y - 2],
      ],
      'white',
      5,
    )
  } else {
    label('6.3 Astra', x - 178, y, 28, '#151517', 'right')
    label('High', x - 170, y, 28, '#85888b', 'left')
    rect(x - 79, y - 16, 13, 23, '#121820', 7)
    rect(x - 76, y - 13, 7, 17, 'white', 5)
    line(
      [
        [x - 84, y],
        [x - 81, y + 9],
        [x - 73, y + 13],
        [x - 64, y + 9],
        [x - 61, y],
        [x - 64, y + 9],
        [x - 73, y + 13],
        [x - 73, y + 19],
      ],
      '#16191a',
      2,
    )
    dot(x, y, 31, '#2a62c6')
    for (let i = -2; i <= 2; i++) rect(x + i * 6 - 1, y - 13 + abs(i) * 3, 3, 26 - abs(i) * 6, 'white', 1)
  }
  c.restore()
}
function paper(x, y, w, i) {
  xf(x, y, 0.045 * sin(i), w / 440)
  let col = '#bfd6f3'
  rect(-220, -285, 440, 570, grad(-280, 570, '#345579df', '#0d213ed9'))
  c.strokeStyle = '#6486ad'
  c.lineWidth = 1.8
  c.strokeRect(-220, -285, 440, 570)
  label(
    'C O N T R A C T                                     No. 004' + i,
    -186,
    -245,
    11,
    col,
    'left',
    'monospace',
  )
  rect(-185, -227, 370, 1, col)
  label(i % 2 ? 'Purchase Terms' : 'Supply Agreement', -183, -186, 39, '#ecf4ff', 'left', 'Georgia')
  for (let j = 0; j < 3; j++) {
    let y = -132 + j * 106
    label(
      ['1.   SCOPE OF SUPPLY', '2.   PAYMENT TERMS', '3.   DELIVERY AND ACCEPTANCE'][j],
      -183,
      y,
      13,
      col,
      'left',
      'Arial',
      600,
    )
    if (j === 1) {
      rect(-197, y + 14, 392, 79, '#bd732e52')
      rect(-189, y + 21, 3, 62, '#f8b963')
      label('Net ' + (i % 2 ? '60' : '30') + ' days', -172, y + 45, 36, '#ffde94', 'left', 'Georgia', 700)
      label('From receipt of a valid invoice.', -172, y + 78, 15, '#ffe7ac', 'left', 'Georgia')
    } else {
      label('The Supplier shall furnish the goods specified in', -182, y + 26, 15, col, 'left', 'Georgia')
      label(
        'purchase order 0042 and deliver them to the receiving',
        -182,
        y + 45,
        15,
        col,
        'left',
        'Georgia',
      )
      label('warehouse.', -182, y + 63, 15, col, 'left', 'Georgia')
    }
  }
  line(
    Array.from({ length: 64 }, (_, k) => [
      -176 + k * 2 + 16 * sin(k * 1.8),
      211 + sin(k * 7) * 12 - 0.15 * k,
    ]),
    '#eef5ff',
    1.8,
  )
  rect(-176, 226, 157, 1, col)
  label('Authorized signatory', -174, 246, 11, col, 'left')
  c.restore()
}
function lanes(t) {
  const z = S(35.6, 42.75)
  rect(0, 0, W, H, grad(0, H, '#020a16', '#0b2035', '#06142a'))
  seed = 71
  for (let i = 0; i < 4000; i++) {
    let x = i % 100,
      y = floor(i / 100)
    dot(
      x * 24 - 190 + 54 * sin(0.16 * y + t * 0.28),
      197 + y * 24 + 19 * sin(0.12 * x + t * 0.33),
      1.1,
      '#4d89b565',
    )
  }
  for (let i = 0; i < 12 + floor(z * 44); i++) {
    let x = rand() * 2460 - 260,
      y = rand() * 900 + 264,
      a = rand() * tau
    let path = (u) => [
      x + cos(a) * u * 971 + 113 * sin(u * 5 + t * 0.18),
      y + sin(a) * u * 698 - 144 * sin(u * pi),
    ]
    line(
      Array.from({ length: 60 }, (_, j) => path(j / 59)),
      i % 6 ? '#86c8eb6b' : '#ffbc674f',
      1.3,
    )
    let [X, Y] = path((i * 0.653 + t * 0.13) % 1)
    glow(X, Y, 28, i % 6 ? '#9bdaff' : '#ffb157', 0.81)
    dot(X, Y, 2.4, 'white')
  }
  if (t > 35) {
    let u = S(35.4, 37.7)
    seed = 131
    alpha(u * (1 - S(39.2, 41.7)), () => {
      for (let i = 0; i < 83; i++) {
        let x = rand() * 1400,
          y = rand() * 441
        let path = (q) => [
          430 + q * 1177 + q * q * x * 0.51 + 66 * sin(q * 7 + i * 0.07),
          592 + q * q * (y + 340) * (i % 3 ? 1 : -1) - q * 110 + 23 * sin(i * 0.21 + q * 7),
        ]
        line(
          Array.from({ length: 64 }, (_, j) => path(j / 63)),
          i % 7 ? '#98dcff2d' : '#f5c97355',
          1.4,
        )
        let [X, Y] = path((rand() + t * 0.204) % 1)
        glow(X, Y, 18, '#ffffff', 0.4)
      }
    })
    alpha(u, () => {
      xf(1490 - 204 * z, 526 + 60 * z, t * 0.035, 1 - 0.48 * z)
      c.scale(1, 0.6)
      for (let j = 0; j < 9500; j++) {
        let d = 12 + rand() * 318,
          a = ((j % 4) * pi) / 2 + sqrt(d) * 0.42 + t * 0.76 + rand() * 0.74
        dot(d * cos(a), d * sin(a), rand() * 3.3, '#adcdee47')
      }
      c.restore()
      xf(-603 + z * 794, 421 - z * 48, -0.52 + 0.32 * z, 1.08 - z * 0.37)
      for (let j = 0; j < 46; j++) {
        let x = (j % 12) * 112,
          y = floor(j / 12) * 113
        for (let k = 0; k < 12; k++)
          rect(x + (k % 3) * 30, y + floor(k / 3) * 23, 27, 20, rand() < 0.38 ? '#4b657b' : '#253e57')
        if (j >= 36) {
          rect(x, y + 110, 107, 76, '#425975')
          for (let k of [12, 68]) {
            for (let d of [0, 19])
              line(
                [
                  [x + k + d, y + 196],
                  [x + k + 13, y + 72],
                  [x + k + 11, y + 235],
                ],
                '#a4d3ec',
                1.6,
              )
            line(
              [
                [x + k - 6, y + 118],
                [x + k + 32, y + 118],
                [x + k + 29, y + 159],
                [x + k - 3, y + 159],
                [x + k - 6, y + 118],
              ],
              '#acd9ff',
              1.4,
            )
          }
          glow(x + 40, y + 137, 72, j % 5 ? '#99d9ff' : '#ff9c35')
          dot(x + 40, y + 137, 5, 'white')
        }
      }
      c.restore()
    })
  }
}
function chart(t) {
  let gold = '#efbe6a',
    ice = '#c4e7ff',
    first = t < 35.5
  let a = first ? fade(32.42, 32.93, 35.21, 35.57) : fade(36.82, 37.38, 38.29, 38.91)
  if (a <= 0) return
  xf(first ? 351 : 736, first ? 770 : 878, 0, (first ? 1 : 0.69) * (0.6 + 0.4 * a))
  c.globalAlpha = a
  for (let i = 0; i <= 10; i++) {
    rect(i * 105, -360, 1, 360, '#78b4ea41')
    if (i % 2 === 0)
      label(
        (first
          ? ['JAN', 'MAR', 'MAY', 'JUL', 'SEP', 'DEC']
          : ['0 h', '6 h', '12 h', '18 h', '24 h', '36 h'])[i / 2],
        105 * i,
        28,
        18,
        ice,
        'center',
        'monospace',
      )
  }
  for (let j = 0; j < 4; j++) {
    rect(0, -j * 113, 1050, 1, '#78b4ea54')
    if (first) label(15 + j + '%', -25, -j * 113, 17, ice, 'right', 'monospace')
  }
  for (let k = 0; k < (first ? 2 : 16); k++) {
    let u = step(first ? 32.53 + 0.44 * k : 36.94, first ? 33.46 + 0.34 * k : 37.66, t),
      pts = []
    for (let i = 0; i < 200 * u; i++) {
      let x = i / 200,
        y = first
          ? -90 -
            x * 311 +
            sin(16 * x) * 24 +
            sin(33 * x) * 16 -
            10 * cos(63 * x) +
            (k ? S(0.29, 0.62, x) * 154 : 0)
          : -360 * exp(-sq(Math.log(max(0.002, x) / (0.25 + k * 0.009))) / (0.45 + k * 0.03))
      pts.push([1050 * x, y])
      if (!k) rect(1050 * x, y, 1.5, -y, '#80caff58')
    }
    if (pts.length < 2) continue
    let col = k ? gold : ice
    c.shadowColor = col
    c.shadowBlur = 13
    line(pts, first ? col : k ? '#88bde18c' : ice, k && !first ? 1 : 3)
    c.shadowBlur = 0
    let [x, y] = pts.at(-1)
    if (first) {
      glow(x, y, 49, col)
      dot(x, y, 5, 'white')
      label(k ? '17.4%' : '18.6%', 1110, y, 36, col, 'left', 'monospace')
      label(k ? 'FUEL +5%' : 'BASE CASE', 1110, y - 37, 15, col, 'left', 'monospace')
    }
  }
  if (!first) {
    label('P90  +23 h', 696, -406, 36, gold, 'left', 'monospace')
    label('2016  ···········  2025', 0, -631, 29, ice, 'left', 'monospace')
  }
  c.restore()
}
const sq = (x) => x * x
function data(t) {
  if (t < 29.4) harbor(t)
  if (t >= 28.65) alpha(S(28.65, 29.37), () => lanes(t))
  if (t > 28.67 && t < 31.95) {
    alpha(fade(28.67, 29.1, 31.09, 31.62), () => {
      for (let i = 0; i < 125; i++) {
        let z = (rand() * 1.9 + (t - 29) * 0.24 + 2) % 1.9
        alpha(0.33 * min(1, z * 3), () =>
          paper(960 + (rand() - 0.5) * 2110 * z, 490 + (rand() - 0.5) * 781 * z, 110 * z, i),
        )
      }
      let u = fade(28.99, 29.87, 30.98, 31.52)
      paper(957 - 473 * u, 680, 95 + 350 * u, 2)
      paper(963 + 473 * u, 650, 95 + 350 * u, 3)
      if (u > 0.75)
        alpha((u - 0.75) * 4, () => {
          line(
            Array.from({ length: 100 }, (_, i) => [
              670 + 5.8 * i,
              707 - 65 * sin((pi * i) / 99) - 0.29 * i,
            ]),
            '#f5c56a',
            2,
          )
          glow(670, 707, 38, '#ffb43e')
          glow(1242, 678, 38, '#ffb43e')
        })
    })
  }
  if (t >= 31.8) chart(t)
  composer(t, 0)
}
async function rest(t, f) {
  if (f < 1026) data(t)
  else await sequence(t, f)
}
const under = layer(below)
const hills = surface()
function terrain(t) {
  let u = S(51.88, 53.07),
    col = ['#150e20', '#3c263f', '#ffaf77', '#281934']
  if (u > 0.03) col = ['#627d9e', '#b7cfe0', '#f8f2d7', '#194782']
  rect(0, 0, W, H, grad(0, H, ...col))
  for (let j = 0; j < 112; j++) {
    let z = j / 112,
      f = z ** 1.6,
      p = f * 4 + t * 0.75
    let pnts = []
    for (let i = -4; i < 248; i++) {
      let x = i * 8 + (j % 2) * 4
      let h = sin(x * 0.007 + p) + 0.63 * sin(x * 0.012 - p * 1.8) + 0.38 * sin(x * 0.016 + p * 3)
      let y = 555 - u * 178 + 683 * f + ((61 + z * 22) * h + 63 * cos(p * 6)) * (1 - 0.56 * S(51.5, 52.23))
      pnts.push([x, y])
    }
    let tone = round(20 + 14 * sin(p * 6)),
      rgb =
        u > 0.03
          ? 'rgb(8,' + (tone + 43) + ',' + (tone + 96) + ')'
          : 'rgb(' + (tone + 13) + ',' + (tone - 3) + ',' + (tone + 12) + ')'
    line([...pnts, [1940, 1120], [-10, 1120]], rgb, 1, true)
    let g = c.createLinearGradient(0, 0, W, 0)
    g.addColorStop(0, u > 0.03 ? '#60ceff' : '#c1aaff')
    g.addColorStop(1, u > 0.03 ? '#a6eaff' : '#ffb687')
    if (j % 8 === 2) {
      c.shadowBlur = 13
      c.shadowColor = u > 0.03 ? '#48a1ff' : '#ffc479'
      line(pnts, g, 2.3)
      c.shadowBlur = 0
    }
    alpha(0.52 + 0.42 * cos(p * 6) ** 4, () => {
      line(pnts, g, 0.65)
      for (let i = 0; i < pnts.length; i++) {
        let [x, y] = pnts[i]
        if (rand() > 0.34) rect(x, y, 1 + rand() * 3, 1 + z * 2, g)
      }
    })
  }
  glow(1430, 533 - 185 * u, 560, u > 0.03 ? '#99d5f6' : '#f79756', 0.46)
}
const code = [
  "import { Fleet, Voyage } from 'meridian'",
  '',
  "const route = ['SIN', 'RTM']",
  'const fleet = await Fleet.track(route)',
  '',
  'render(<>',
  '  <Fleet.Overview data={fleet} />',
  '</>)',
]
function webpage(t) {
  let k = S(49.84, 50.49),
    a = S(49, 49.53),
    z = 0.746 + 0.18 * a + 0.5 * S(51.11, 51.94)
  rect(0, 0, W, H, grad(0, H, '#191827', '#3c2b3a'))
  glow(512, 458, 831, '#5d416c', 0.43)
  for (let j = 0; j < 2; j++) {
    let x = 960 + (j - k) * 1960
    xf(x, 540, 0.043 * (1 - a) - 0.06 * sin(k * pi), z * 0.87, z * 0.89)
    c.translate(-960, -540)
    c.beginPath()
    c.roundRect(0, 0, W, H, 39)
    c.clip()
    if (j) terrain(t)
    else {
      rect(0, 0, W, H, '#0e0c14')
      glow(1290, 565, 729, '#985340', 0.42)
      dot(1220, 543, 423, '#1d1823')
      for (let i = 0; i < 23032; i++) {
        let a = rand() * tau,
          d = sqrt(rand()),
          x = cos(a) * d,
          y = sin(a) * d
        if (sin(x * 12 + y * 7 + t) + sin(y * 14 - x * 9) + cos(x * 16 + y * 3) < 0.44 && d < 0.975)
          continue
        rect(1220 + x * 423, 543 + y * 423, rand() * 3, rand() * 3, '#ffd2a3a3')
      }
      for (let i = 0; i < 9; i++) {
        let x = 1011 + rand() * 500,
          y = 354 + rand() * 416
        glow(x, y, 62, '#ffb879')
        dot(x, y, 7, 'white')
        line(
          Array.from({ length: 80 }, (_, k) => [
            lerp(x, 1388, k / 79),
            lerp(y, 335, k / 79) - 118 * sin((k * pi) / 79),
          ]),
          '#fce4cdad',
          1.7,
        )
      }
      label('Fleet overview.', 85, 197, 73, 'white', 'left', 'Arial', 600, -4)
      rect(88, 269, 361, 51, '#eab296', 30)
      label('June 2026        +  New shipment', 269, 296, 20, '#271821')
      ;['Active voyages', 'Cargo in transit', 'On-time arrivals'].forEach((w, i) => {
        let y = 396 + 162 * i
        label(w, 92, y, 24, '#cec6d3', 'left')
        label(['248', '18,420', '96.8%'][i], 89, y + 61, 58, 'white', 'left')
        line(
          Array.from({ length: 19 }, (_, k) => [499 + 10 * k, y + 66 - 3 * k + 12 * sin(1.44 * k + i)]),
          ['#bf9cfc', '#f8b682', '#6fc1ba'][i],
          4,
        )
      })
      rect(70, 915, 1760, 127, '#201e28ec', 21)
      label(
        'Voyage activity                      MV Atlas                            MV Pacific                           MV Horizon',
        122,
        979,
        26,
        'white',
        'left',
      )
    }
    label('▲  Meridian', 95, 62, 25, 'white', 'left', 'Arial', 700)
    rect(722, 33, 482, 58, '#f8f5ff18', 32)
    label('Home                Dashboard                Tracking', 960, 64, 19)
    label('•  07:37:46 UTC', 1750, 62, 16, '#d3e9e8', 'center', 'monospace')
    if (j)
      alpha(1 - S(51.22, 51.83), () => {
        label('Freight in motion.', 960, 292, 151, 'white', 'center', 'Arial', 600, -10)
        label('Real-time visibility for every shipment, on every ocean.', 960, 407, 23)
        rect(609, 480, 702, 94, '#ffffff26', 48)
        label('Enter tracking ID', 684, 527, 20, '#ded4e2', 'left')
        rect(1040, 488, 263, 78, '#ffe0bf', 42)
        label('Track shipment   →', 1171, 528, 22, '#271827')
      })
    c.restore()
    if (!j) {
      xf(x + 634, 594, 0.009, z)
      rect(-194, -395, 388, 790, '#18141c', 34)
      glow(23, -216, 217, '#9c644a', 0.53)
      label('▲ Meridian', -151, -337, 19, 'white', 'left')
      line(
        [
          [-148, -129],
          [-66, -162],
          [13, -273],
          [126, -291],
        ],
        '#ffdeb5',
        3,
      )
      glow(13, -273, 58, '#ffab5c')
      ;[
        'MRD–2841',
        'Departed',
        'Singapore',
        'Est. arrival',
        'Rotterdam',
        'Track      Cargo      Settings',
      ].forEach((s, i) => label(s, -145, -33 + i * 73, i % 2 ? 17 : 31, i % 2 ? '#c6bdcb' : '#fff', 'left'))
      c.restore()
    }
  }
}
function design(t) {
  if (t >= 48.93 && t < 51.85) return webpage(t)
  if (t >= 51.85) {
    ocean()
    let old = c
    c = hills
    c.reset()
    terrain(t)
    c = old
    alpha(1 - S(52.97, 54.46), () => c.drawImage(hills.canvas, 0, 0))
    return
  }
  rect(0, 0, W, H, '#fcfcfd')
  if (t < 43.6) {
    let k = 1 - S(42.75, 43.54)
    for (let i = 0; i < 13133; i++) {
      let a = rand() * tau,
        d = rand() ** 2 * 750 * k
      line(
        [
          [960 + cos(a) * d, 540 + sin(a) * d],
          [960 + cos(a) * d * 1.11, 540 + sin(a) * d * 1.11],
        ],
        '#164c863d',
        rand() * 3,
      )
    }
  }
  if (t >= 43.35 && t < 44.22) rect(959, 516, 2, 46, '#111')
  composer(t, 1)
  if (t < 46.2) return
  let u = S(46.29, 47.72),
    pal = ['#dc3839', '#1359c4', '#058285', '#783ede', '#122858']
  for (let i = 0; i < 590; i++) {
    let a = rand() * tau,
      d = (rand() + t * 0.7) % 1
    let x = cos(a) * 1240 * d,
      y = sin(a) * 674 * d
    alpha(fade(46.2, 46.61, 47.13, 47.83) * 0.78, () => {
      xf(960 + x, 540 + y, -a + t * 3)
      label('{};1024=/<'.charAt(i % 10), 0, 0, 12 + 83 * rand(), pal[i % 5], 'center', 'monospace', 700)
      c.restore()
    })
  }
  alpha(u, () => {
    for (let j = 0; j < 120; j++) {
      let side = j % 2 ? -1 : 1,
        d = (rand() + 0.77 * t) % 1
      xf(
        960 + side * (213 + 1152 * d),
        539 + (rand() - 0.5) * (221 + 1314 * d),
        -side * 0.21,
        0.12 + d * 2.6,
      )
      c.globalAlpha = 0.067 + 0.17 * d
      label(code[j % 8], 0, 0, 27, pal[j % 5], 'center', 'monospace', 600)
      c.restore()
    }
    xf(382, 305, -0.021, 1 + 0.13 * (t - 48))
    let left = floor(step(47.39, 48.67, t) * code.join('').length)
    code.forEach((s, j) => {
      let x = 0
      for (let word of s.slice(0, max(0, left)).split(/(\s+|[{}().,])/)) {
        label(
          word,
          x,
          j * 62,
          43,
          /import|from|render|track/.test(word)
            ? pal[0]
            : /const|await/.test(word)
              ? pal[3]
              : word.includes("'")
                ? pal[2]
                : pal[1],
          'left',
          'monospace',
          700,
        )
        x += word.length * 26
      }
      left -= s.length
    })
    c.restore()
  })
}
function spray(t, x, y, scale, age, count, color) {
  seed = 47
  for (let i = 0; i < count; i++) {
    let h = (age + rand() * 0.94) % 1,
      a = (rand() - 0.5) * 2,
      dx = h * a * (rand() + 0.19),
      dy = h * (1 - h) * (1.9 + rand() * 2)
    dot(x + dx * scale, y - dy * scale, scale * (0.0007 + rand() ** 4 * 0.012), color)
  }
}
async function whales(t) {
  if (t < 61.41) {
    ocean()
    let u = step(55.34, 58.46, t)
    if (u > 0 && u < 1) {
      let x = 804 + 112 * sin(u * pi),
        y = key(u, 0, 1165, 0.32, 802, 0.55, 558, 0.69, 537, 0.8, 599, 1, 1316),
        a = key(u, 0, 1.25, 0.46, 1.13, 0.62, 0.69, 0.81, -0.42, 1, -1.2)
      c.save()
      c.beginPath()
      c.moveTo(0, 0)
      c.lineTo(W, 0)
      for (let j = W; j >= 0; j -= 4)
        c.lineTo(j, 840 + 34 * sin(j * 0.01 + t * 3) + 12 * cos(j * 0.047 - t * 7) + 7 * sin(j * 3 + t))
      c.clip()
      await model(
        'hump',
        6 + 8 * S(0.26, 0.75, u),
        x,
        y,
        1096 + u * 481,
        a,
        true,
        'brightness(.66) saturate(.77)',
      )
      c.restore()
      alpha(sin(u * pi), () => spray(t, x, 843, 687 * sin(pi * u), t * 0.66, 12500, '#d6d7de55'))
    }
    if (t > 57.61) {
      let a = fade(57.61, 58.24, 58.57, 60.33)
      alpha(a, () => {
        for (let j = 0; j < 4; j++)
          spray(t + j, 670 + j * 166, 794, (812 - 77 * j) * a, t * 0.85 + j * 0.03, 7840, '#e5edf368')
        glow(934, 711, 785, '#eca96e', 0.55)
      })
    }
    if (t > 59.28) {
      let k = step(59.28, 61.17, t)
      await model(
        'hump',
        2,
        2085 - 1207 * k,
        1638 - 986 * k,
        2814 + 1721 * k,
        -0.32,
        false,
        'brightness(.36)',
      )
    }
  } else {
    under()
    let u = S(61.16, 66.9),
      k = S(66.36, 67.47)
    await model(
      'hump',
      10 + 2 * sin(t * 1.7),
      1821 - 198 * u,
      324 + 335 * u - 1451 * k,
      1197 + u * 248,
      -0.19,
      false,
      'sepia(.7) brightness(1.13)',
    )
    await model(
      'hump',
      11 + 1.9 * cos(t * 1.7),
      602 + 602 * u,
      492 - 73 * u - 1080 * k,
      1161 + 545 * u,
      -0.23,
      false,
      'sepia(.92) contrast(1.46) brightness(1.53)',
    )
    if (t > 66.73) {
      await model(
        'hump',
        9,
        2032 - (t - 66.7) * 1174,
        1192 - (t - 66.7) * 407,
        1805,
        -0.13,
        true,
        'sepia(.73)',
      )
      alpha(S(67.77, 68.44), () => {
        glow(474, 952, 971, '#feeeaa')
        rect(0, 0, W, H, '#fffbee')
      })
    }
    rect(0, 0, W, H, '#062a6e39')
    alpha(fade(61.78, 62.5, 66.34, 67.19), () => {
      let x = 710 + 639 * u,
        y = 588 - 118 * u
      line(
        [
          [x, y],
          [x + 101, y - 124],
          [x + 327, y - 124],
        ],
        'white',
        2,
      )
      rect(x + 91, y - 174, 218, 51, '#01091ecc')
      label(
        (3.47 + 0.048 * sin(t * 2)).toFixed(2) + ' m/s',
        x + 195,
        y - 147,
        34,
        'white',
        'center',
        'monospace',
      )
      for (let j = 4; j > 0; j--) dot(x, y, 9 * j, ['', '#ffe0a2', '#121735', '#5aecff', '#091533'][j])
      for (let j of [0, 1]) {
        xf(185 + j * 1103, 921)
        label(j ? '• MOTION   /   m/s' : '• SOUND    /    Hz', 0, -205, 32, '#eefbff', 'left', 'monospace')
        for (let k = 0; k < 5; k++) {
          rect(0, k * -41, 459, 1, '#ebfaffaf')
          if (k % 2 === 0)
            label(
              j ? (3.1 + k * 0.15).toFixed(1) : k * 200,
              j ? 508 : -36,
              -41 * k,
              23,
              '#d7ebff',
              'center',
              'monospace',
            )
        }
        if (j)
          line(
            Array.from({ length: 171 }, (_, i) => [
              i * 2.7,
              -89 + 12 * sin(t * 3 + i * 0.057) + 5 * cos(i * 0.15),
            ]),
            '#88faff',
            4,
          )
        else {
          let p = step(62, 66.58, t) * 459
          for (let i = 0; i < 4530; i++) {
            let x = rand() * p
            rect(x, -81 + sin(0.034 * x) * 15 + 34 * cos(i) + 57 * (rand() - 0.5), 3, 2, '#a8fffa46')
          }
          rect(p, -171, 2, 184, '#e8ffff')
        }
        c.restore()
      }
    })
  }
}
async function sequence(t, f) {
  if (t < 54.58) design(t)
  else if (f < 1643) await whales(t)
  else await reefAndCity(t, f)
}
// Reef layers. Branch structure repeats in local space while the camera tracks.
function branch(x, y, ang, len, n, col, clay) {
  let X = x + sin(ang) * len,
    Y = y - cos(ang) * len
  line(
    [
      [x, y],
      [X, Y],
    ],
    col,
    n * (clay ? 3.6 : 1.29),
  )
  if (clay)
    line(
      [
        [x - n, y],
        [X - n, Y],
      ],
      '#ffe8c343',
      n * 0.82,
    )
  if (n > 1) {
    branch(X, Y, ang + 0.21 + rand() * 0.45, len * (0.57 + rand() * 0.36), n - 1, col, clay)
    branch(X, Y, ang - 0.16 - rand() * 0.56, len * (0.58 + rand() * 0.31), n - 1, col, clay)
  } else dot(X, Y, clay ? 4 : 1.8, col)
}
function turtle(x, y, t) {
  xf(x, y, 0.21 + 0.23 * cos(3 * t), 1.13)
  dot(0, 0, 176, '#6caca392', 92)
  dot(0, 31, 161, '#e9dbbbcb', 51)
  for (let side of [-1, 1]) dot(side * 51, 14, 119, '#619989bf', 28, side + 0.7 * sin(4 * t))
  dot(-167, 3, 67, '#92baa4', 51)
  dot(-191, -13, 13, '#233f3b')
  dot(-196, -17, 4, 'white')
  line(
    [
      [-217, 13],
      [-181, 23],
      [-166, 16],
    ],
    '#233f3b',
    3,
  )
  c.restore()
}
function washFish(x, y, w, t) {
  xf(x, y, 0.13 * cos(t * 4), w / 570)
  let red = '#d95723'
  line(
    [
      [-98, -15],
      [-269, -94],
      [-282, 88],
      [-92, 20],
    ],
    red,
    1,
    true,
  )
  dot(-19, -95, 135, '#d04727', 52, -0.15)
  dot(-42, 94, 83, red, 39, 0.18)
  dot(30, 0, 199, '#c24123', 125)
  c.save()
  c.clip()
  dot(27, -7, 192, '#f87a39', 118)
  for (let k of [-92, 87]) {
    let pts = Array.from({ length: 51 }, (_, j) => [k - 32 * sin((pi * j) / 50), j * 6 - 150])
    line(pts, '#a13f2f', 61)
    line(pts, '#ffebd8', 55)
  }
  for (let i = 0; i < 3100; i++)
    dot(rand() * 400 - 170, rand() * 250 - 125, rand() * 5, rand() > 0.5 ? '#b832211a' : '#ffeecb29')
  c.restore()
  dot(-31, 28, 67, '#d7592a', 52, sin(t * 6) * 0.29)
  for (let i = 0; i < 27; i++) {
    line(
      [
        [-116, 0],
        [-270 + rand() * 22, i * 6 - 84],
      ],
      '#ffe3a36e',
      2,
    )
    line(
      [
        [23, 21],
        [-78 + 17 * sin(i * 0.12), i * 3 - 13],
      ],
      '#ffe3a380',
      1.5,
    )
  }
  dot(148, -26, 46, '#8e3218')
  dot(148, -26, 38, '#fff5e4')
  dot(155, -27, 32, '#321816')
  dot(165, -42, 10, 'white')
  dot(141, -18, 4, '#fff9db')
  line(
    [
      [163, 46],
      [179, 56],
      [197, 55],
      [216, 42],
    ],
    '#531915',
    8,
  )
  c.restore()
}
function reef(t, paper, real) {
  let tr = t - (paper ? 68.45 : 75)
  if (paper) rect(0, 0, W, H, '#fcf9f0')
  c.lineCap = 'round'
  let sink = real ? S(87.27, 89.8) * 631 : 0
  for (let j = 0; j < 3; j++) {
    seed = 87 + j
    for (let i = 0; i < 18; i++) {
      let x = ((i * 156 - (70 + j * 110) * tr + 31030) % 2808) - 395,
        y = 963 + (j - 1) * 147 + sin(i * 2) * 117 + sink + (real ? -113 : 0)
      let pal = paper
        ? ['#aab880', '#b7cea8', '#73a997', '#d9724d', '#aeb691']
        : real
          ? ['#214042', '#273639', '#505035', '#66523c', '#483f43']
          : ['#608951', '#73518f', '#a44562', '#d27c3a', '#a3378a']
      let col = pal[floor(rand() * 5)]
      alpha(paper ? 0.19 + 0.18 * j : real ? 0.78 : 0.36 + 0.28 * j, () => {
        let g = grad(
          y - 113,
          218,
          real ? '#425450' : paper ? '#e2d6c0' : '#826853',
          real ? '#0b1922' : paper ? '#d1d0b1' : '#241c3c',
        )
        dot(x, y + 33, 196, g, 111 + 86 * rand(), rand() - 0.5)
        if (real) {
          for (let k = 0; k < 205; k++) {
            let X = x + rand() * 309 - 154,
              Y = y + rand() * 230 - 125
            dot(X, Y, rand() * 14, col, rand() * 27)
            dot(X, Y - 11, rand() * 8, '#ffe9b41b')
          }
        }
        if (i % 3 === 0 || real)
          branch(
            x,
            y,
            rand() - 0.5,
            69 + rand() * 78,
            real ? 5 : 6,
            i % 6 === 0 && paper ? '#d65335' : col,
            !paper,
          )
        else
          for (let k = 0; k < 13; k++) {
            let d = rand() * 183 + 81,
              a = rand() * 1.7 - 0.85,
              X = x + sin(a) * d * 0.43,
              Y = y - cos(a) * d * 0.43
            dot(X, Y, d * 0.076, col, d * 0.5, a + 0.08 * sin(t * 2 + i))
            dot(X - 4, Y - 5, d * 0.024, '#fff8cd28', d * 0.39, a)
          }
      })
    }
  }
  if (real) return
  for (let i = 0; i < 62; i++) {
    let x = ((rand() * 2520 + 2520 - ((t * (32 + (i % 4) * 15)) % 2520)) % 2520) - 300,
      y = 31 + rand() * 717
    let col = paper ? '#b6836940' : i % 5 ? '#ea51726b' : '#ffb132bb'
    dot(x, y, 23, col, 13)
    line(
      [
        [x + 11, y],
        [x + 37, y - 11],
        [x + 37, y + 13],
      ],
      col,
      1,
      true,
    )
    dot(x - 11, y - 3, 3, '#16101a8f')
  }
  if (paper) {
    if (t > 69.7) turtle(2270 - (t - 69.7) * 538, 281 + 56 * sin(3 * t), t)
  } else {
    for (let j = 0; j < 6; j++) {
      let x = ((2310 + j * 282 - 282 * (t - 75) + 2620) % 2620) - 269,
        y = 94 + j * 45 + 72 * sin(t * 3 + j)
      xf(x, y, -0.24, 0.61 + j * 0.062)
      for (let i = 0; i < 6; i++)
        line(
          Array.from({ length: 46 }, (_, k) => [i * 32 - 75 + 22 * sin(k * 0.16 + t * 4 + i), k * 5]),
          '#df8bc9a8',
          12,
        )
      dot(0, 0, 116, grad(-103, 32, '#ffd0ed', '#cc639b'), 78)
      dot(0, 22, 106, '#984780', 43)
      for (let k = -2; k <= 2; k++) dot(k * 38, 24, 25, '#f18cc2', 41)
      c.restore()
    }
    xf(1432 - (t - 75) * 221, 727 + 63 * sin(t * 4), 0.15)
    let p = Array.from({ length: 58 }, (_, k) => [-31 + 54 * sin(k * 0.152), k * 4 - 48])
    line(p, '#ac5722', 62)
    line(p, '#e8af4d', 41)
    dot(0, -53, 58, '#e4932e', 68)
    dot(-71, -34, 59, '#eb9836', 16)
    dot(-18, -64, 28, '#432438')
    dot(-23, -72, 8, 'white')
    c.restore()
  }
}
const pixel = surface(320, 180)
function game(t) {
  const old = c
  c = pixel
  c.reset()
  seed = 48
  let dt = t - 80.37,
    scroll = floor(dt * 90),
    fishY = round(91 - 27 * sin(dt * 3.4) + 14 * sin(dt * 5))
  rect(0, 0, 320, 180, grad(0, 180, '#c1fe72', '#1dcf86', '#097f68', '#054f59'))
  for (let j = 0; j < 9; j++) {
    let x = ((j * 63 + 640 - floor(scroll * 0.21)) % 567) - 64
    rect(x, 51, 12, 119, '#107f6b66')
    rect(x - 3, 49, 18, 7, '#18825b6b')
    for (let k = 0; k < 54; k++) {
      let y = 87 - round(31 * sqrt(1 - sq(k / 27 - 1)))
      rect(x + 6 + k, y, 1, 6, '#0a75536b')
    }
  }
  for (let y = 0; y < 180; y++)
    for (let j = 0; j < 4; j++) rect(round(50 + 110 * j - y * 0.62 + sin(t) * 9), y, 44, 1, '#faff6f39')
  for (let i = 0; i < 500; i++) rect(rand() * 320, rand() * 180, rand() * 5, 1, '#00736530')
  function tile(x, y, moss) {
    rect(x, y, 16, 16, '#021d2e')
    rect(x + 1, y + 1, 14, 12, '#165457')
    rect(x + 2, y + 2, 12, 2, '#257575')
    rect(x + 3, y + 5, 9, 8, '#103142')
    rect(x + 5, y + 7, 4, 4, '#20544b')
    if (moss)
      for (let j = 0; j < 16; j++) {
        rect(x + j, y, 1, 4 + floor(rand() * 7), '#4c9c23')
        rect(x + j, y, 1, 2 + floor(rand() * 4), '#a7e02a')
        rect(x + j, y, 1, floor(rand() * 3), '#edff59')
      }
  }
  for (let i = 0; i < 54; i++) {
    let x = i * 16 - scroll,
      y = round(8 + 1.74 * sin(i * 0.48) + 0.92 * cos(i * 0.61)) * 16
    if (i % 14 < 9) {
      for (let j = 0; j < 4; j++) tile(x, y + j * 16, !j)
      for (let j = 0; j < round(2 + sin(0.58 * i) * 1.5); j++) tile(x, j * 16 - 6, false)
    }
    if (i % 14 === 7) for (let j = 1; j < 6; j++) tile(x, j * 16, false)
    if (i % 7 === 3)
      for (let k = 0; k < 6; k++)
        line(
          [
            [x, 185],
            [x - 4, 158],
            [x + rand() * 21 - 8, 134 + rand() * 25],
          ],
          k % 2 ? '#8ee62c' : '#f7428b',
          2,
        )
  }
  function coin(x, y) {
    let d = round(1 + 3 * abs(cos(t * 8)))
    rect(x - d - 1, y - 8, 2 * d + 3, 16, '#42324c')
    rect(x - d, y - 7, 2 * d + 1, 14, '#e68225')
    rect(x - d, y - 6, d + 1, 10, '#ffed55')
    rect(x - d, y - 5, 2, 4, 'white')
  }
  let score = min(10, 1 + floor(dt * 2.1))
  for (let j = 0; j < 9; j++) {
    let x = round(98 + 42 * (j + 1) - scroll)
    if (x > 94) coin(x, round(91 - 27 * sin((j + 1) * 1.59) + 14 * sin((j + 1) * 2.33)))
  }
  seed = 44
  for (let i = 0; i < 54; i++) rect(83 - rand() * 47, fishY + rand() * 21 - 10, 2, 2, '#cefaff99')
  let sprite = [
    '        xxx xxx   ',
    '       xrrrwrrrx  ',
    '     xxrowwrooorx ',
    'rx  xwwrowwrowwwrx',
    'rrxxrwwroowrowxbwx',
    'orrrrowroowrowbbwx',
    'rrxxrrwrowwrorrrox',
    'rx  xxwrwwwroorrx ',
    '      xxrrrorrxx  ',
    '        xxxxxx    ',
  ]
  xf(98, fishY, -0.32 * cos(dt * 3.4))
  sprite.forEach((l, y) =>
    [...l].forEach((p, x) => {
      if (p != ' ')
        rect(
          x * 2 - 18,
          y * 2 - 9,
          2,
          2,
          { x: '#321532', b: '#091836', r: '#e85125', w: '#fffce8', o: '#ffad2d' }[p],
        )
    }),
  )
  c.restore()
  for (let j = 0; j < 3; j++)
    ['0110110', '1221221', '1232221', '1222221', '0122210', '0012100', '0001000'].forEach((l, y) =>
      [...l].forEach((k, x) => {
        if (+k) rect(10 + j * 17 + 2 * x, 9 + 2 * y, 2, 2, ['', '#231333', '#fc2258', '#fff'][+k])
      }),
    )
  rect(252, 6, 62, 17, '#122233bc')
  coin(262, 14)
  label(String(max(1, score)).padStart(3, '0'), 289, 15, 14, '#fffbea', 'center', 'monospace', 800)
  for (let x of [34, 285]) {
    dot(x, 144, 23, '#03132dcf')
    dot(x, 144, 21, '#bcffff')
    dot(x, 144, 20, '#112237')
    if (x > 100) {
      dot(x, 145, 16, '#b12d30')
      dot(x, 141, 14, '#ffb626')
      label('A', 285, 142, 21, '#922444', 'center', 'monospace', 900)
    } else {
      let y = 142 + 12 * cos(dt * 5)
      dot(38, y, 10, '#117bde')
      dot(38, y - 2, 8, '#6ee9ff')
      dot(36, y - 5, 4, 'white')
    }
  }
  c = old
  c.imageSmoothingEnabled = false
  c.drawImage(pixel.canvas, 0, 0, W, H)
}
function wipe(a, tile) {
  c.beginPath()
  seed = 425
  for (let i = 0; i < H / tile; i++) {
    let x = W * (a * 1.24 - 0.12)
    c.rect(0, i * tile, max(0, round((x + rand() * 192 - 96) / tile)) * tile, tile)
  }
  c.clip()
}
let rayMesh
function manta(t) {
  if (t < 88.13) return
  let g = rayMesh?.geometry || new T.PlaneGeometry(1, 1, 88, 36),
    verts = g.attributes.position
  for (let i = 0; i < verts.count; i++) {
    let u = (i % 89) / 44 - 1,
      b = floor(i / 89) / 36,
      z = abs(u)
    let y = 258 * (1 - z * z) - b * (583 * pow(1 - z, 1.32) + 15) - 230 * z
    verts.setXYZ(
      i,
      u * 1020,
      y + 244 * z * cos(t * 5 + z * 3) - b * 67,
      124 * exp(-sq(u * 5)) + sin(b * pi) * 141 * (1 - z) + 144 * z * sin(z * 4 + t * 5),
    )
  }
  verts.needsUpdate = true
  g.computeVertexNormals()
  if (!rayMesh)
    rayMesh = new T.Mesh(
      g,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        vertexShader:
          'varying vec3 n; varying vec2 q;void main(){q=uv;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec3 n;varying vec2 q;void main(){float d=dot(n,normalize(vec3(-.5,.62,.62)));vec3 col=mix(vec3(.012,.071,.121),vec3(.18,.48,.51),d*.53+.31);float j=abs(q.x-.5);if(j<.051&&j>.012&&q.y>.48&&q.y<.77)col*=.55+.45*smoothstep(.1,.32,fract(q.y*18.-j*6.));gl_FragColor=vec4(col,1.);}',
      }),
    )
  let k = t - 88.1,
    m = 0.19 + pow(k, 2) * 0.81,
    x = 1184 - 378 * k,
    y = 138 + 165 * k - 418 * k * k
  rayMesh.scale.setScalar(m)
  rayMesh.position.set(x - 960, 540 - y, 0)
  rayMesh.rotation.z = -0.15 * k
  r.render(rayMesh, ortho)
  let pts = Array.from({ length: 86 }, (_, i) => [
    x + 0.12 * k * m * 326 + i * m * 4 + sin(i * 0.05) * i,
    y + m * (315 + i * 3.7),
  ])
  for (let i = 0; i < 85; i++) line(pts.slice(i, i + 2), '#123843', max(1, (1 - i / 85) * m * 15))
}
async function fishScene(t, f) {
  under()
  if (f < 1807) {
    reef(t, true, false)
    let u = S(68.46, 70.2)
    washFish(174 + 813 * u + 84 * sin(2 * t), 646 + 78 * sin(2.91 * t), 228 + 361 * S(68.45, 72.36), t)
    if (t < 68.93) alpha(1 - S(68.45, 68.93), () => rect(0, 0, W, H, '#fffdf6'))
  }
  if (t >= 74.35 && t < 80.82) {
    if (f < 1807) {
      // Replace illustration with transparent cutouts over the underwater shader.
      c.save()
      wipe(S(74.35, 74.92), 27)
      c.clearRect(0, 0, W, H)
    }
    reef(t, false, false)
    let a = fade(75.64, 76.51, 76.63, 77.64)
    let x = 899 + 101 * sin(t * 3.01),
      y = 605 + 53 * cos(t * 4)
    xf(x, y, 0.12 * sin(t * 4.8), 1 + 0.04 * sin(t * 10), 1)
    await model('fish', 1 + 9 * a + sin(6 * t), 0, 0, 839 + 87 * sin(1.7 * t))
    c.restore()
    for (let i = 0; i < 65; i++) {
      let x = rand() * W,
        y = (rand() * 1080 + 24600 - t * 199) % 1080,
        d = 2 + rand() ** 3 * 29
      c.beginPath()
      c.arc(x, y, d, 0, tau)
      c.strokeStyle = '#d0fcffa1'
      c.lineWidth = 1.7
      c.stroke()
      dot(x - 0.3 * d, y - 0.61 * d, d * 0.2, '#ebffffc0')
    }
    if (f < 1807) c.restore()
  }
  if (t < 80.55 && t < 79.8) composer(t, 2)
  if (t > 79.85 && f < 2046) {
    c.save()
    wipe(S(80, 80.79), 35)
    game(t)
    c.restore()
    if (t < 80.67) composer(t, 2)
  }
  if (f >= 2046) {
    reef(t, false, true)
    manta(t)
    let a = S(85.3, 88.18)
    await model(
      'reef',
      f % 14,
      746 + 146 * sin(t * 2.16),
      608 + 148 * a + 242 * S(89.51, 90.36) + 61 * sin(t * 3),
      568 - 244 * a,
      0.12 * sin(t * 4),
      false,
      'brightness(.88) saturate(1.04)',
    )
    rect(0, 0, W, H, '#00659633')
    if (f <= 2055) {
      let k = 1 - S(85.26, 85.7)
      c.save()
      c.beginPath()
      seed = 915
      for (let i = 0; i < 54; i++)
        for (let j = 0; j < 30; j++) {
          if (sq(i / 27 - 1) + sq(j / 15 - 1) < k * k * 1.58 + rand() * 0.18 * k)
            c.rect(i * 36, j * 36, 36, 36)
        }
      c.clip()
      game(t)
      c.restore()
    }
    if (t > 89.84) glow(821, 209, 1309, '#81f5ec', 0.71 * S(89.84, 90.58))
  }
}
async function reefAndCity(t, f) {
  if (t < 90.6) await fishScene(t, f)
  else await cityAndTrack(t, f)
}
function landmark() {
  let group = new T.Group(),
    arch = new T.Group()
  group.add(arch)
  group.arch = arch
  function truss(a, b, d, col) {
    let v = new T.Vector3(...a),
      w = new T.Vector3(...b)
    let o = new T.Mesh(
      new T.BoxGeometry(d, d, v.distanceTo(w)),
      new T.MeshBasicMaterial({ color: new T.Color(col).convertLinearToSRGB() }),
    )
    o.position.copy(v).lerp(w, 0.5)
    o.lookAt(w)
    if (a[2] < -175) arch.add(o)
    else group.add(o)
  }
  for (let j of [-1, 1]) {
    let z = -263 + j * 14
    for (let i = 0; i < 31; i++) {
      let x = i * 6 - 90,
        y = 52 + 102 * (1 - sq(x / 90))
      truss([x, y, z], [x + 6, 52 + 102 * (1 - sq((x + 6) / 90)), z], 4, 0x8d2418)
      truss([x, y + 2, z], [x + 6, 54 + 102 * (1 - sq((x + 6) / 90)), z], 0.18, 0xff7946)
      if (i % 2 === 0) {
        truss([x, y, z], [x, 52, z], 0.21, 0xfe814a)
        truss([x, y, z], [x, y, -263 - j * 14], 0.7, 0xbb341a)
      }
    }
    truss([-207, 52, z], [207, 52, z], 4, 0x6b2017)
    truss([-207, 54, z], [207, 54, z], 0.36, 0xffaf68)
  }
  for (let j = 0; j < 5; j++) {
    let x = -39 - j * 12,
      z = 28 - 21 * j,
      h = 297 + 44 * cos(j * 6.1) + 12 * j
    for (let k = 0; k < 6; k++) {
      let X = x + 12 * cos((k * pi) / 3),
        Z = z + 12 * sin((k * pi) / 3)
      truss([X, 0, Z], [X, h, Z], 2.6, 0x644931)
      truss([X + 1.37, 0, Z], [X + 1.37, h, Z], 0.234, 0xffcc76)
      for (let u = 0; u < 6; u++) {
        truss(
          [X, h - 26 * u, Z],
          [x + 12 * cos(((k + 1) * pi) / 3), h - 26 * (u + 1), z + 12 * sin(((k + 1) * pi) / 3)],
          0.24,
          0xffab49,
        )
      }
      truss([X, h, Z], [x, h + 58, z], 0.61, 0xffd581)
      for (let w = 0; w < 11; w++) {
        truss(
          [X, h - w * 14, Z],
          [x + 12 * cos(((k + 1) * pi) / 3), h - w * 14 - 2, z + 12 * sin(((k + 1) * pi) / 3)],
          0.222,
          0xffd77a,
        )
      }
    }
  }
  return group
}
let bridge
function urban(t) {
  if (!town) {
    town = district(true)
    bridge = landmark()
  }
  let a = key(
    t,
    90.6,
    0,
    92.6,
    0.01,
    94,
    0.09,
    97,
    0.38,
    102.35,
    0.51,
    104,
    0.645,
    105,
    0.765,
    107.7,
    0.89,
    110.87,
    1,
  )
  let x = key(a, 0, 7, 0.17, -13, 0.45, 14, 0.62, -22, 0.7, 0, 0.87, -22, 1, 2)
  let y = key(a, 0, 301, 0.07, 298, 0.41, 168, 0.59, 129, 0.68, 86, 0.8, 297, 0.89, 241, 1, 7)
  let z = key(a, 0, 114, 0.07, 62, 0.34, -82, 0.56, -178, 0.67, -289, 0.71, -324, 1, -670)
  let pitch = key(
    t,
    90.6,
    0.75,
    91.61,
    0.18,
    92.82,
    -0.03,
    93.54,
    -0.13,
    94.59,
    -1.24,
    95.81,
    -1.47,
    96.9,
    -0.31,
    102,
    -0.37,
    102.55,
    -1.1,
    103.9,
    0.045,
    104.56,
    0.03,
    104.95,
    -0.3,
    105.56,
    -1.33,
    108.76,
    -1.2,
    109.73,
    -0.55,
    110.81,
    -0.05,
  )
  let roll = key(
    t,
    90,
    0,
    93,
    0,
    94.53,
    -0.23,
    95.57,
    0.34,
    96.71,
    0.04,
    102,
    0.06,
    103.12,
    0.63,
    104.6,
    -0.16,
    105.65,
    -1.33,
    107.53,
    -2.69,
    109.39,
    -5.83,
    110.81,
    -tau,
  )
  if (t >= 110.79) {
    y = 5.6
    x = 6 * sin(t * 1.86)
    z = 300 - (((t - 110.79) * 69) % 742)
    roll = 0.04 * sin(t * 3)
    pitch = 0.029
  }
  cam.position.set(x, y, z)
  cam.rotation.order = 'YXZ'
  cam.rotation.set(pitch, 0, roll)
  r.setClearColor(0x02060c)
  r.clear()
  night()
  r.render(town, cam)
  if (t < 105) {
    bridge.arch.position.z = 76 * (1 - S(92.84, 94.5)) - 97 * S(97.2, 102.7)
    bridge.arch.position.y = 166 * (1 - S(92.85, 94.73)) - 14 * S(102.2, 103.2)
    r.render(bridge, cam)
  }
}
function wind(t) {
  for (let i = 0; i < 64; i++) {
    let a = rand() * tau,
      d = 520 + ((rand() + t * 1.67) % 1) * 621
    line(
      [
        [960 + d * cos(a), 540 + d * sin(a)],
        [960 + 1.21 * d * cos(a), 540 + 1.21 * d * sin(a)],
      ],
      '#c3d4ef20',
      rand() * 3,
    )
  }
}
async function flyer(t, f) {
  urban(t)
  if (t < 91.62) alpha(1 - S(90.59, 91.62), () => rect(0, 0, W, H, grad(0, H, '#5dc4da', '#064975')))
  if (t < 94) {
    let k = 1 - S(92.91, 93.85)
    if (t > 92.22 && t < 93.55) {
      let y = 784 - 320 * S(93.12, 93.8)
      line(
        [
          [420, y],
          [1520, y],
          [2300, 1270],
          [-380, 1270],
        ],
        grad(y, 1160 - y, '#777374', '#191d28', '#3d3837'),
        1,
        true,
      )
      for (let j of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
          let s = (i / 8 + t * 1.54) % 1,
            x = 960 + j * (476 + 891 * s * s),
            h = 112 + 211 * s
          rect(x, y + 501 * s * s - h, 53, h, '#302b2b')
          rect(x, y + 501 * s * s - h + 11, 53, 21, '#ffecb7')
          glow(x, y + 501 * s * s - h, 84, '#ffb435')
        }
        line(
          [
            [960 + j * 447, y - 70],
            [960 + j * 1260, y + 250],
          ],
          '#c59c69',
          12,
        )
      }
    }
    if (t > 92.09)
      for (let j = 1; j >= 0; j--) {
        let x = j ? 1304 : 684,
          y =
            1582 -
            916 * S(92.1, 92.88) -
            324 * S(93.11, 93.61) +
            98 * S(93.61, 93.99) +
            34 * cos(t * 19 + j)
        await model(
          'run',
          (f + j * 6) % 14,
          x,
          y,
          275 + (j ? 146 : 234) * k,
          (-0.12 + 0.24 * j) * S(93.32, 93.89),
          false,
          j ? 'grayscale(1) brightness(2.36)' : 'brightness(.94)',
        )
      }
  } else if (t < 107.76) {
    wind(t)
    let zoom = fade(96.34, 98.18, 101.78, 102.53),
      eng = fade(97, 97.76, 101.73, 102.42)
    let a = S(106.66, 107.71),
      roll = 0.21 * sin(t * 3.54) + 0.28 * sin(t * 1.7)
    if (t < 97.9 || t > 102.19) {
      let x = 1396 + sin(t * 3) * 114 + zoom * 921 + a * 931,
        y = 348 + 124 * sin(t * 2.8) - 146 * zoom
      await model(
        'pilot',
        key(t, 94, 1, 95.2, 6, 97, 8, 102.5, 3, 104, 10, 106, 7),
        x,
        y,
        (380 + 92 * sin(t * 3)) * (1 + a * 2),
        0.19 + roll,
        false,
        'grayscale(1) brightness(2.5)',
      )
    }
    let w = key(
      t,
      94,
      459,
      95.55,
      593,
      96.4,
      521,
      97,
      796,
      97.74,
      1183,
      99.7,
      1584,
      101.8,
      1762,
      102.38,
      685,
      103,
      428,
      104,
      323,
      105.37,
      555,
      106.84,
      572,
      107.8,
      1064,
    )
    let x = 705 + 138 * sin(t * 2.13) + zoom * 545 - a * 1739,
      y = 676 + 79 * cos(t * 3) + zoom * 27
    if (eng) rect(0, 0, W, H, 'rgba(1,30,68,' + 0.85 * eng + ')')
    await model(
      'pilot',
      key(t, 94, 1, 95, 5, 96, 7, 97, 4, 102, 4, 102.83, 9, 104.34, 10, 105.3, 5, 106.83, 7),
      x,
      y,
      w,
      roll * (1 - zoom) - zoom * 0.073,
      false,
      eng > 0.01 ? 'grayscale(' + eng + ') brightness(' + (1 + eng) + ')' : 'none',
    )
    if (eng) {
      rect(0, 0, W, H, 'rgba(2,44,97,' + 0.56 * eng + ')')
      alpha(eng, () => {
        let color = '#bddff5'
        for (let j = 0; j < 19; j++) {
          line(
            Array.from({ length: 76 }, (_, i) => [
              506 + 14 * j + (104 * i) / 75 - 93 * sin((pi * i) / 58),
              97 + i * 15,
            ]),
            '#9bc9e77f',
            1.4,
          )
        }
        for (let j = 0; j < 5; j++)
          line(
            [
              [63, 95 + j * 35],
              [299, 88 + j * 36],
              [488, 133 + j * 19],
              [91, 135 + j * 35],
              [63, 95 + j * 35],
            ],
            '#9ecff3bd',
            2,
            j === 2,
          )
        for (let i = 0; i < 19; i++)
          line(
            [
              [79 + 20 * i, 124 + i * 2],
              [87 + 20 * i, 223 + i],
            ],
            '#d9f4ff8c',
            1,
          )
        for (let i = 0; i < 4; i++) {
          let x = 717 + i * 41,
            y = 336 + i * 72
          line(
            [
              [x - 117, y - 16],
              [x + 547 - i * 88, y + 6],
            ],
            color,
            2,
          )
          dot(x, y, 5, '#def8ff')
        }
        let u = S(98.43, 100.46)
        xf(155, 921)
        label('Lift coefficient', -42, -255, 34, 'white', 'left')
        for (let j = 0; j < 5; j++) {
          rect(j * 89, -194, 1, 196, '#beeaff73')
          rect(0, -48 * j, 356, 1, '#beeaff73')
          label(String(5 * j), j * 89, 24, 21)
          label((j * 0.4).toFixed(1), -39, -48 * j, 19)
        }
        let curve = Array.from({ length: round(151 * u) + 1 }, (_, i) => [
          i * 2.35,
          -29 - i * 1.22 + 91 * S(109, 169, i),
        ])
        line(curve, '#caeaff', 3)
        let [X, Y] = curve.at(-1)
        dot(X, Y, 6, '#fd9545')
        label((u * 0.93).toFixed(2), X, Y - 24, 23)
        label('Angle of attack (°)', 169, 77, 22)
        c.restore()
      })
    }
  }
  if (t > 107.5) wind(t)
}
async function cityAndTrack(t, f) {
  if (f < 2659) await flyer(t, f)
  else await raceAndEnd(t, f)
}
const night = layer(`varying vec2 v;uniform float t;
float hash(vec2 p){return fract(sin(dot(p,vec2(65.24,98.24)))*43758.51);}
float n(vec2 p){
 vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);
 return mix(mix(hash(i),hash(i+vec2(1,0)),a.x),mix(hash(i+vec2(0,1)),hash(i+1.),a.x),a.y);
}
void main(){
 vec2 p=v*vec2(6.,4.)+t*.084;float m=.0;
 for(int i=0;i<7;i++){m+=n(p)*pow(.5,float(i));p=mat2(1.7,1.23,-1.23,1.7)*p;}
 vec3 col=vec3(.026,.054,.099)+vec3(.19,.29,.39)*smoothstep(.91,1.72,m);
 gl_FragColor=vec4(col+vec3(.14,.13,.12)*(1.-v.y),1.);
}`)
function circuit(t) {
  let bend =
    sin(2.16 * t) * 0.26 +
    1.94 * fade(115.64, 116.52, 117.3, 118.2) -
    0.84 * fade(121.72, 122.83, 123.39, 123.83)
  let h = 344 + 43 * cos(1.8 * t) + 136 * S(122, 123.26),
    x = 953 + sin(t * 2) * 78
  let center = (u) => x + 441 * bend * sq(1 - u)
  rect(0, h, W, H - h, grad(h, H - h, '#686a74', '#353942', '#181c24', '#292d31'))
  seed = 46
  for (let j of [-1, 1]) {
    let pts = []
    for (let i = 0; i < 160; i++) {
      let u = i / 159
      pts.push([center(u) + j * 2222 * u, h + 748 * u])
    }
    for (let [dx, dy, col] of [
      [0, -314, '#222631'],
      [0, -251, '#c8c4c0'],
      [0, -216, '#813032'],
      [0, -143, '#444952'],
      [0, -92, '#222326'],
      [0, -16, '#c2c6c6'],
      [-144, 0, '#505257'],
      [-169, 0, '#bfc4c4'],
    ].reverse()) {
      line(
        [
          [center(0), h],
          ...pts.map(([x, y], i) => [x + (j * dx * i) / 159, y + (dy * i) / 159]),
          [j * 2900 + 960, h + 748],
        ],
        col,
        1,
        true,
      )
    }
    for (let i = 1; i < 50; i++) {
      let u = 2.61 / (i + 1 - ((t * 8) % 1)),
        v = 2.61 / (i + 2 - ((t * 8) % 1))
      let X = center(u) + j * 2222 * u,
        Y = h + 748 * u,
        A = center(v) + j * 2222 * v,
        B = h + 748 * v
      if (u > 1) continue
      let red = floor(t * 8) % 2 === i % 2
      line(
        [
          [X, Y - 228 * u],
          [X, Y - 164 * u],
          [A, B - 164 * v],
          [A, B - 228 * v],
        ],
        red ? '#901f25' : '#ddddde',
        1,
        true,
      )
      line(
        [
          [X, Y - 162 * u],
          [X, Y - 601 * u],
        ],
        '#a1a7ae75',
        u * 14,
      )
      for (let k = 0; k < 5; k++) {
        let a = 151 * k + 323
        line(
          [
            [X, Y - a * u],
            [A, B - a * v],
          ],
          '#e3f7ff52',
          max(1, u * 6),
        )
      }
    }
    for (let i = 1; i < 25; i++) {
      let u = 0.56 / (i + 0.4 - ((t * 4.32) % 1)),
        X = center(u) + j * 1160 * u,
        Y = h - 855 * u
      if (Y < -140) continue
      let D = 119 * u
      line(
        [
          [X, Y],
          [X + j * u * 684, h + 171 * u],
        ],
        '#ccd2d786',
        max(1, 7 * u),
      )
      xf(X, Y, j * 0.43)
      rect(-D, -D * 0.14, D * 2, D * 0.29, '#fff')
      glow(0, 0, D * 3.1, '#f6faff', 0.69)
      c.restore()
      let m = center(u) + j * 989 * u
      xf(m, h + u * 1440, -j * 0.26)
      c.scale(0.19, 1.18)
      glow(0, 0, D * 4.8, '#dbe3ea', 0.34)
      c.restore()
    }
  }
  glow(center(0), h, 621, '#abb8cb', 0.29)
  for (let j = 0; j < 1963; j++) {
    let a = rand() * tau,
      d = (rand() + t * 2.4) % 1,
      x = 960 + cos(a) * d * 1352,
      y = h + sin(a) * d * 948
    line(
      [
        [x, y],
        [x + (x - 960) * d * 0.09, y + (y - h) * d * 0.09],
      ],
      y > h ? '#dddfff0d' : '#eaf9ff27',
      0.87,
    )
  }
}
async function racer(t) {
  urban(t)
  circuit(t)
  let u = S(122.16, 123.39),
    swing = fade(114.16, 114.82, 115.56, 117.43)
  if (t < 112.7) {
    for (let i = 0; i < 8; i++) {
      let k = clamp((t - 110.68) * 0.48 + (i % 4) * 0.17 - 0.14)
      if (k > 0.02 && k < 0.99)
        await model(
          'car',
          6,
          960 + (i % 2 ? 1 : -1) * (161 + 1176 * k * k),
          391 + 553 * k * k,
          76 + 612 * k * k,
          0.023,
          false,
          'hue-rotate(' + i * 71 + 'deg) brightness(.83)',
        )
    }
  }
  let size = key(
    t,
    110.79,
    91,
    112,
    214,
    112.7,
    502,
    113.67,
    1830,
    114.2,
    3287,
    114.64,
    1821,
    115.5,
    1420,
    116.7,
    845,
    117.62,
    728,
    118.35,
    1138,
    119.53,
    995,
    121.46,
    1308,
    122.33,
    808,
    123.46,
    645,
    123.8,
    293,
  )
  let x = 950 + 71 * sin(t * 2.52) + S(113.68, 114.22) * (1 - S(114.22, 114.72)) * 926 + u * 239
  let y =
    key(
      t,
      110.79,
      385,
      112.3,
      474,
      113.25,
      604,
      114.2,
      532,
      115,
      601,
      116.4,
      599,
      117.42,
      621,
      118.33,
      645,
      121,
      654,
      123.21,
      731,
      123.88,
      1502,
    ) +
    sin(t * 42) * 4
  let a =
    t < 114.28
      ? round(key(t, 110.8, 9, 112.15, 4, 113.62, 0))
      : t < 117.53
        ? 10 + 14 * swing
        : 2 + sin(t * 2.6)
  if (t >= 122) a = round(lerp(4, 34, S(122.1, 122.83)))
  if (a >= 10 && a < 30 && t >= 122) a = 30
  let h =
    size * key(round(a), 0, 0.18, 4, 0.275, 9, 0.36, 10, 0.198, 16, 0.17, 24, 0.145, 30, 0.19, 34, 0.245)
  dot(x, y + h * 0.85, size * 0.342, '#0302069b', size * 0.043)
  c.save()
  c.translate(0, 2 * (y + h))
  c.scale(1, -1)
  c.globalAlpha = 0.34
  await model('car', a, x, y, size, 0, false, 'blur(14px)')
  c.restore()
  await model('car', a, x, y, size, 0.017 * cos(t * 3), false, 'brightness(.87)')
  let bx = x + swing * size * 0.34
  glow(bx, y + size * 0.056, size * 0.093, '#fd190a', 0.89)
  for (let j of [-1, 1]) {
    glow(bx + j * (1 - swing) * size * 0.212, y - size * 0.073, size * 0.047, '#fd2822', 0.92)
    xf(x + j * size * 0.259, y + h)
    c.scale(1, 0.77)
    for (let i = 0; i < 94; i++) {
      let f = (rand() + t * 1.4) % 1,
        d = (rand() - 0.5) * size * 0.17
      glow(
        d + size * j * f * 0.31,
        d + f * size * 0.18,
        (0.07 + 0.18 * f) * size,
        '#d3d7e2',
        0.046 * (1 - f),
      )
    }
    c.restore()
  }
  xf(bx, y + h * 1.38)
  c.scale(0.17, 1)
  glow(0, 0, size * 0.27, '#ff2322', 0.68)
  c.restore()
  if (t > 114.18 && t < 114.98)
    alpha(fade(114.18, 114.35, 114.46, 114.98), () => {
      for (let i = 0; i < 97; i++) glow(rand() * 1720, 361 + rand() * 722, rand() * 544, '#b7c8d8', 0.068)
    })
  glow(905, 518, 1113, '#889aaf', 0.21)
  if (t > 123.39) alpha(S(123.39, 123.91), () => crowd(t))
}
function crowd(t) {
  rect(0, 0, W, H, '#101721')
  seed = 322
  for (let j = 0; j < 22; j++)
    for (let i = 0; i < 92; i++) {
      let x = ((i * 24 + rand() * 15 - t * 552 + 73120) % 2220) - 105,
        y = 733 + j * 26 - 0.22 * x + sin(i + t * 12) * 6 + rand() * 31
      if (i % 23 < 2) continue
      dot(x, y, 13, rand() < 0.61 ? '#a74b2c' : '#252e3c', 21)
      dot(x, y - 23, 8, rand() < 0.35 ? '#ef8241' : '#d09b7d')
      if (rand() < 0.46)
        line(
          [
            [x, y - 8],
            [x + 19, y - 35 - rand() * 21],
          ],
          '#cf653a',
          7,
        )
      if (rand() < 0.1) glow(x, y - 19, 15, '#fffde1')
    }
  for (let i = 0; i < 13; i++) {
    let x = i * 213 - (t - 123.41) * 548,
      y = 506 - 0.18 * x
    rect(x, y, 3, 263, '#999')
    line(
      [
        [x, y],
        [x + 105, y - 21 + 31 * sin(t * 13 + i)],
        [x + 105, y + 51],
        [x, y + 72],
      ],
      i % 2 ? '#c25b30' : '#e0dfd1',
      1,
      true,
    )
  }
  glow(960, 382, 324, '#ff8b38', S(123.67, 124.12))
}
function knot() {
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (let i = 0; i < 6; i++) {
    xf(960, 540, (i * pi) / 3)
    c.beginPath()
    c.moveTo(-30, 17.32)
    c.lineTo(-30, -51.96)
    c.lineTo(15, -77.94)
    c.bezierCurveTo(48, -97, 95, -68, 84, -21)
    c.lineWidth = 12
    c.strokeStyle = '#fff'
    c.stroke()
    c.restore()
  }
}
function end(t) {
  rect(0, 0, W, H, '#000')
  seed = 1129
  if (t < 126.25) {
    rect(0, 0, W, H, '#05080e')
    if (t < 124.49) {
      xf(0, S(124.1, 124.49) * 1100)
      crowd(t)
      c.restore()
    }
    if (t < 125.12) {
      let p = step(124.1, 125.12, t)
      for (let i = 0; i < 500; i++) {
        let y = 746 - p * 457 + rand() * 562,
          x = 957 + 21 * sin(y * 0.008 + t * 3) + rand() * 43
        alpha(0.78 - (y - 746 + p * 457) / 725, () => dot(x, y, rand() * 4, '#ffc272'))
      }
      glow(997, 746 - p * 457, 122, '#ff9339')
      dot(997, 746 - p * 457, 8, 'white')
    } else {
      let u = t - 125.12,
        k = (1 - exp(-u * 3.7)) * (1 + 2.05 * S(125.64, 126.39)),
        y = 318 + 217 * S(125.11, 125.68)
      for (let i = 0; i < 76; i++)
        glow(982 + (rand() - 0.5) * 822 * k, y + (rand() - 0.5) * 614 * k, rand() * 261, '#8b5036', 0.123)
      for (let i = 0; i < 1630; i++) {
        let a = rand() * tau,
          d = (0.07 + rand() ** 0.61) * k * 629,
          dy = 176 * u * u
        let x = 973 + cos(a) * d,
          Y = y + sin(a) * d + dy
        let l = rand() * 64 * k
        alpha((1 - S(125.79, 126.68)) * rand(), () => {
          line(
            [
              [x, Y],
              [x - l * cos(a), Y - l * sin(a) - 6],
            ],
            i % 3 ? '#ffa343' : '#fff6bd',
            1 + rand() * 3,
          )
          if (i % 7 === 0) glow(x, Y, 31, '#ff8027')
        })
      }
      glow(969, y, 838, '#ffad53', 1 - S(125.17, 125.86))
    }
  } else if (t < 127.66) {
    let a = S(127.25, 127.64)
    label(
      'OpenAI'.slice(0, t < 126.33 ? 5 : round(6 * (1 - a))),
      960,
      549,
      129,
      'white',
      'center',
      'Arial',
      700,
      -5,
    )
  } else {
    let a = S(127.58, 127.99)
    xf(960, 540, (1 - a) * 0.8, 0.35 + 0.65 * a)
    c.translate(-960, -540)
    knot()
    c.restore()
  }
}
async function raceAndEnd(t, f) {
  if (f < 2979) await racer(t)
  else end(t)
}
