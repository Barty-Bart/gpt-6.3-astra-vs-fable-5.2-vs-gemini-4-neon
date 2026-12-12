import * as THREE from 'three';
import { mulberry32, clamp, lerp, smoothstep, easeInOutCubic, easeInCubic, easeOutCubic, fbm2D } from '../common/utils.js';

// Stylized accurate vector polygons (lon, lat in degrees) for recognizable Americas & Europe/Africa
const CONTINENTS = [
  // North America
  [[-168,66],[-162,59],[-148,60],[-136,58],[-125,49],[-124,41],[-118,33],[-110,23],[-104,19],[-96,16],[-87,13],[-83,9],[-78,8],[-80,10],[-84,11],[-87,16],[-89,21],[-97,22],[-97,26],[-94,29],[-89,30],[-84,30],[-81,25],[-80,27],[-81,31],[-76,35],[-74,40],[-70,42],[-66,45],[-60,46],[-55,51],[-64,58],[-76,62],[-82,63],[-92,62],[-95,69],[-115,69],[-135,69],[-156,71],[-166,68]],
  // Greenland
  [[-52,60],[-42,60],[-36,66],[-22,72],[-18,80],[-38,83],[-58,80],[-64,74],[-54,66]],
  // Cuba & Caribbean islands
  [[-84,22],[-79,23],[-74,20],[-77,20],[-82,21]],
  [[-74,19],[-68,18],[-69,20],[-73,20]],
  // South America
  [[-78,9],[-74,11],[-68,11],[-62,10],[-52,5],[-48,0],[-35,-6],[-38,-14],[-41,-22],[-48,-26],[-53,-34],[-62,-39],[-66,-46],[-69,-54],[-74,-52],[-73,-41],[-71,-30],[-70,-18],[-77,-12],[-81,-5],[-79,2]],
  // Europe
  [[-9,37],[-9,43],[-2,43],[-5,48],[2,51],[8,54],[10,58],[5,61],[12,66],[20,70],[32,69],[42,66],[52,60],[44,50],[38,45],[29,41],[24,38],[18,40],[15,38],[12,42],[8,44],[3,42],[-5,36]],
  // Africa
  [[-17,15],[-15,24],[-8,33],[2,37],[11,37],[12,33],[25,31],[33,31],[38,21],[43,12],[51,11],[42,0],[40,-12],[34,-24],[28,-33],[18,-34],[14,-22],[12,-10],[9,4],[2,6],[-8,5],[-15,10]],
];

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function generateEarthTextures() {
  const W = 2048, H = 1024;
  const nightC = document.createElement('canvas');
  nightC.width = W; nightC.height = H;
  const nctx = nightC.getContext('2d');

  const dayC = document.createElement('canvas');
  dayC.width = W; dayC.height = H;
  const dctx = dayC.getContext('2d');

  const rand = mulberry32(42063);

  // Base ocean
  nctx.fillStyle = '#030812';
  nctx.fillRect(0, 0, W, H);
  dctx.fillStyle = '#0B2344';
  dctx.fillRect(0, 0, W, H);

  // Subtle ocean bathy variation on day texture
  const dImg = dctx.getImageData(0, 0, W, H);
  const nImg = nctx.getImageData(0, 0, W, H);
  const dd = dImg.data;
  const nd = nImg.data;

  // Rasterize land with organic coastline perturbation
  for (let py = 0; py < H; py++) {
    const lat = 90 - (py / H) * 180;
    for (let px = 0; px < W; px++) {
      const lon = (px / W) * 360 - 180;
      const perturb = (fbm2D(lon * 0.14 + 30, lat * 0.14 + 17, 3) - 0.5) * 4.5;
      const lonP = lon + perturb;
      const latP = lat + (fbm2D(lon * 0.14 + 90, lat * 0.14 + 55, 3) - 0.5) * 3.5;

      let land = false;
      for (const poly of CONTINENTS) {
        if (pointInPoly(lonP, latP, poly)) { land = true; break; }
      }
      const idx = (py * W + px) * 4;
      const n1 = fbm2D(px * 0.012, py * 0.012, 4);
      const n2 = fbm2D(px * 0.035 + 11, py * 0.035 + 7, 3);

      if (land) {
        // Dark textured land on night side
        nd[idx] = 8 + n1 * 12;
        nd[idx + 1] = 13 + n1 * 16;
        nd[idx + 2] = 24 + n1 * 20;
        nd[idx + 3] = 255;

        // Natural earth tones on day side
        const arid = smoothstep(10, 32, Math.abs(lat)) * smoothstep(0.45, 0.72, n1);
        dd[idx] = lerp(26, 138, arid) + n2 * 24;
        dd[idx + 1] = lerp(52, 118, arid) + n2 * 20;
        dd[idx + 2] = lerp(34, 82, arid) + n2 * 14;
        dd[idx + 3] = 255;
      } else {
        // Ocean
        nd[idx] = 2 + n1 * 4;
        nd[idx + 1] = 6 + n1 * 8;
        nd[idx + 2] = 14 + n1 * 14;
        nd[idx + 3] = 255;

        dd[idx] = 8 + n1 * 14;
        dd[idx + 1] = 28 + n1 * 28;
        dd[idx + 2] = 58 + n1 * 40;
        dd[idx + 3] = 255;
      }
    }
  }
  dctx.putImageData(dImg, 0, 0);
  nctx.putImageData(nImg, 0, 0);

  // Add swirling realistic clouds to day canvas
  dctx.save();
  for (let i = 0; i < 420; i++) {
    const cx = rand() * W;
    const cy = rand() * H;
    const rx = 25 + rand() * 140;
    const ry = 8 + rand() * 34;
    const ang = (rand() - 0.5) * 0.7;
    const g = dctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    const alpha = 0.08 + rand() * 0.28;
    g.addColorStop(0, `rgba(248, 244, 236, ${alpha})`);
    g.addColorStop(0.55, `rgba(225, 232, 242, ${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(220, 230, 245, 0)');
    dctx.save();
    dctx.translate(cx, cy);
    dctx.rotate(ang);
    dctx.scale(1, ry / rx);
    dctx.fillStyle = g;
    dctx.beginPath();
    dctx.arc(0, 0, rx, 0, Math.PI * 2);
    dctx.fill();
    dctx.restore();
  }
  dctx.restore();

  // Add realistic warm golden city-light hubs & road networks on night canvas
  const cityHubs = [
    // US East / Midwest / South / West
    [-74, 40.7, 1.3], [-71, 42.3, 0.9], [-77, 38.9, 1.0], [-80, 25.8, 0.9], [-84.4, 33.7, 0.95],
    [-87.6, 41.9, 1.15], [-83, 42.3, 0.8], [-90, 38.6, 0.75], [-95.4, 29.7, 1.05], [-96.8, 32.8, 1.05],
    [-97.7, 30.2, 0.8], [-105, 39.7, 0.75], [-112, 33.4, 0.85], [-118.2, 34.0, 1.2], [-122.4, 37.8, 1.0],
    [-122.3, 47.6, 0.85], [-79.4, 43.7, 0.95], [-73.6, 45.5, 0.85], [-86.8, 36.1, 0.7], [-81.4, 28.5, 0.8],
    // Mexico & Central America & Caribbean
    [-99.1, 19.4, 1.15], [-103.3, 20.6, 0.8], [-100.3, 25.7, 0.85], [-90.5, 14.6, 0.65], [-84, 10, 0.6],
    [-82.3, 23.1, 0.6], [-69.9, 18.5, 0.65], [-79.5, 9.0, 0.65],
    // South America
    [-74.1, 4.7, 0.9], [-66.9, 10.5, 0.8], [-77.0, -12.0, 0.8], [-46.6, -23.5, 1.15], [-43.2, -22.9, 0.95],
    [-58.4, -34.6, 1.05], [-70.6, -33.4, 0.8], [-38.5, -13.0, 0.7], [-34.9, -8.0, 0.75],
    // Europe
    [-0.1, 51.5, 1.1], [2.3, 48.8, 1.1], [4.9, 52.4, 1.0], [13.4, 52.5, 0.9], [9.2, 45.4, 1.0],
    [-3.7, 40.4, 0.95], [12.5, 41.9, 0.85], [37.6, 55.7, 1.0], [29.0, 41.0, 0.9],
  ];

  nctx.globalCompositeOperation = 'screen';
  // Connecting faint highway filaments between nearby hubs
  for (let i = 0; i < cityHubs.length; i++) {
    for (let j = i + 1; j < cityHubs.length; j++) {
      const dx = cityHubs[i][0] - cityHubs[j][0];
      const dy = cityHubs[i][1] - cityHubs[j][1];
      const dist = Math.hypot(dx, dy);
      if (dist < 14) {
        const x1 = ((cityHubs[i][0] + 180) / 360) * W;
        const y1 = ((90 - cityHubs[i][1]) / 180) * H;
        const x2 = ((cityHubs[j][0] + 180) / 360) * W;
        const y2 = ((90 - cityHubs[j][1]) / 180) * H;
        nctx.strokeStyle = 'rgba(255, 175, 85, 0.14)';
        nctx.lineWidth = 1.4;
        nctx.beginPath();
        nctx.moveTo(x1, y1);
        nctx.lineTo(x2, y2);
        nctx.stroke();
        // Dotted towns along road
        const steps = 10;
        for (let s = 1; s < steps; s++) {
          const f = s / steps;
          const jx = lerp(x1, x2, f) + (rand() - 0.5) * 6;
          const jy = lerp(y1, y2, f) + (rand() - 0.5) * 6;
          nctx.fillStyle = `rgba(255, 195, 110, ${0.25 + rand() * 0.4})`;
          nctx.fillRect(jx, jy, 1.5, 1.5);
        }
      }
    }
  }

  for (const [lon, lat, sz] of cityHubs) {
    const cx = ((lon + 180) / 360) * W;
    const cy = ((90 - lat) / 180) * H;
    const rad = 11 * sz;
    const g = nctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255, 224, 155, 0.78)');
    g.addColorStop(0.32, 'rgba(255, 165, 65, 0.36)');
    g.addColorStop(0.7, 'rgba(205, 105, 28, 0.10)');
    g.addColorStop(1, 'rgba(180, 80, 10, 0)');
    nctx.fillStyle = g;
    nctx.beginPath();
    nctx.arc(cx, cy, rad, 0, Math.PI * 2);
    nctx.fill();

    // Cluster of crisp pinpoint city sparkles
    const pts = Math.floor(42 * sz);
    for (let k = 0; k < pts; k++) {
      const a = rand() * Math.PI * 2;
      const r = Math.pow(rand(), 1.9) * rad * 1.45;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      const b = 0.32 + rand() * 0.65;
      nctx.fillStyle = `rgba(255, ${Math.floor(195 + rand() * 55)}, ${Math.floor(110 + rand() * 75)}, ${b})`;
      nctx.fillRect(px, py, 1.25, 1.25);
    }
  }
  nctx.globalCompositeOperation = 'source-over';

  const nightTex = new THREE.CanvasTexture(nightC);
  nightTex.colorSpace = THREE.SRGBColorSpace;
  nightTex.anisotropy = 8;

  const dayTex = new THREE.CanvasTexture(dayC);
  dayTex.colorSpace = THREE.SRGBColorSpace;
  dayTex.anisotropy = 8;

  return { nightTex, dayTex };
}

function latLonToVec3(latDeg, lonDeg, radius) {
  const phi = (90 - latDeg) * (Math.PI / 180);
  const theta = (lonDeg + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

function createCoastlineGroup(radius) {
  const group = new THREE.Group();
  const mat = new THREE.LineBasicMaterial({
    color: 0xe6eefc,
    transparent: true,
    opacity: 0.92,
  });

  for (const poly of CONTINENTS) {
    const pts = [];
    for (let i = 0; i <= poly.length; i++) {
      const [lon, lat] = poly[i % poly.length];
      pts.push(latLonToVec3(lat, lon, radius));
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    group.add(new THREE.Line(geo, mat));
  }
  return { group, mat };
}

export async function init({ width, height }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x000000);

  const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 400);

  const rand = mulberry32(9901);

  // 1. Deep Starfield
  const starCount = 7500;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    // Concentrate 45% of stars along a diagonal Milky Way band
    let theta = rand() * Math.PI * 2;
    let phi;
    if (i < starCount * 0.45) {
      const band = (rand() - 0.5) * 0.42 + (rand() - 0.5) * 0.25;
      phi = Math.PI * 0.5 + band;
    } else {
      phi = Math.acos(2 * rand() - 1);
    }
    const r = 110 + rand() * 80;
    let x = r * Math.sin(phi) * Math.cos(theta);
    let y = r * Math.cos(phi);
    let z = r * Math.sin(phi) * Math.sin(theta);
    // Tilt Milky Way diagonally
    const tilt = 0.55;
    const ny = y * Math.cos(tilt) - x * Math.sin(tilt);
    const nx = y * Math.sin(tilt) + x * Math.cos(tilt);
    starPos[i * 3] = nx;
    starPos[i * 3 + 1] = ny;
    starPos[i * 3 + 2] = z;

    const tint = rand();
    const bright = 0.35 + Math.pow(rand(), 2.4) * 0.65;
    starCol[i * 3] = bright * (tint < 0.25 ? 0.78 : tint > 0.8 ? 1.0 : 0.94);
    starCol[i * 3 + 1] = bright * (tint < 0.25 ? 0.88 : tint > 0.8 ? 0.86 : 0.95);
    starCol[i * 3 + 2] = bright * (tint < 0.25 ? 1.0 : tint > 0.8 ? 0.72 : 1.0);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
  const starMat = new THREE.PointsMaterial({
    size: 1.35,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // Milky Way subtle dust band shader plane in far background
  const mwGeo = new THREE.SphereGeometry(140, 48, 32);
  const mwMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    uniforms: { uOpacity: { value: 0.0 } },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uOpacity;
      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i+vec3(0,0,0)), hash(i+vec3(1,0,0)), f.x),
              mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
              mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.05; a *= 0.5; }
        return v;
      }
      void main() {
        // Diagonal galactic plane
        vec3 d = normalize(vDir);
        float plane = d.y * 0.82 - d.x * 0.57;
        float band = exp(-plane * plane * 18.0);
        float n1 = fbm(d * 5.5);
        float rift = smoothstep(0.42, 0.72, fbm(d * 11.0 + vec3(2.4)));
        float dust = band * n1 * (1.0 - rift * 0.65);
        vec3 col = mix(vec3(0.11, 0.14, 0.22), vec3(0.42, 0.37, 0.38), n1) * dust * 1.85;
        gl_FragColor = vec4(col, clamp(dust * uOpacity * 1.35, 0.0, 1.0));
      }
    `,
  });
  const milkyWay = new THREE.Mesh(mwGeo, mwMat);
  scene.add(milkyWay);

  // 2. Earth Group
  const earthGroup = new THREE.Group();
  scene.add(earthGroup);

  const R = 10.0;
  const { nightTex, dayTex } = generateEarthTextures();

  // Solid Earth with custom scan-wipe & day/night blend shader
  const earthGeo = new THREE.SphereGeometry(R, 96, 64);
  const earthMat = new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uNightTex: { value: nightTex },
      uDayTex: { value: dayTex },
      uWipeProgress: { value: 0.0 },   // 0 = full solid night earth, 1 = wiped away to wireframe
      uDayBlend: { value: 0.0 },       // 0 = night earth, 1 = sunlit daylight earth
      uSunDir: { value: new THREE.Vector3(0.55, 0.62, -0.55).normalize() },
      uEarthOpacity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform sampler2D uNightTex;
      uniform sampler2D uDayTex;
      uniform float uWipeProgress;
      uniform float uDayBlend;
      uniform vec3 uSunDir;
      uniform float uEarthOpacity;
      varying vec2 vUv;
      varying vec3 vNormalW;
      varying vec3 vPosW;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.2);

        vec3 nightCol = texture2D(uNightTex, vUv).rgb * 1.25;
        vec3 dayCol = texture2D(uDayTex, vUv).rgb;

        // Daylight lighting & golden specular highlight
        float ndotl = max(dot(N, normalize(vec3(0.45, 0.65, 0.60))), 0.0);
        vec3 H = normalize(normalize(vec3(0.45, 0.65, 0.60)) + V);
        float spec = pow(max(dot(N, H), 0.0), 28.0) * 0.45;
        vec3 litDay = dayCol * (0.12 + 1.15 * ndotl) + vec3(1.0, 0.88, 0.72) * spec;

        // Atmospheric blue rim
        float rimGlow = pow(1.0 - ndotv, 4.0);
        vec3 atmoNight = vec3(0.18, 0.46, 1.0) * rimGlow * (0.65 + 0.9 * max(dot(N, uSunDir) + 0.35, 0.0));
        vec3 atmoDay = vec3(0.42, 0.68, 1.0) * rimGlow * 0.95;

        vec3 col = mix(nightCol + atmoNight, litDay + atmoDay, uDayBlend);

        // Diagonal wipe coordinate from top-right to bottom-left
        float wipeCoord = (vLocalPos.x * 0.55 + vLocalPos.y * 0.72 + vLocalPos.z * 0.25) / 10.0; // approx -1..1
        float threshold = mix(1.45, -1.45, uWipeProgress);
        float solidMask = 1.0 - smoothstep(threshold - 0.12, threshold + 0.06, wipeCoord);

        // Bright scanline leading edge
        float edge = exp(-pow((wipeCoord - threshold) * 14.0, 2.0)) * smoothstep(0.01, 0.08, uWipeProgress) * (1.0 - smoothstep(0.92, 0.99, uWipeProgress));
        col += vec3(0.65, 0.85, 1.0) * edge * 1.6;

        // When wiped away, keep a subtle dark translucent core so front wireframe pops cleanly while showing faint back-face depth
        float alpha = mix(solidMask, 1.0, uDayBlend) * uEarthOpacity;
        if (uDayBlend < 0.01 && uWipeProgress > 0.01) {
          col = mix(vec3(0.01, 0.016, 0.028), col, solidMask);
          alpha = mix(0.62, 1.0, solidMask) * uEarthOpacity;
        }
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const earthMesh = new THREE.Mesh(earthGeo, earthMat);
  earthGroup.add(earthMesh);

  // Outer Atmospheric Glow Shell
  const atmoGeo = new THREE.SphereGeometry(R * 1.032, 72, 48);
  const atmoMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    uniforms: {
      uOpacity: { value: 1.0 },
      uColor: { value: new THREE.Color(0x3a7dff) },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vNormalW;
      varying vec3 vPosW;
      uniform float uOpacity;
      uniform vec3 uColor;
      void main() {
        vec3 N = normalize(vNormalW);
        vec3 V = normalize(cameraPosition - vPosW);
        float intensity = pow(clamp(0.62 - dot(N, V), 0.0, 1.0), 3.6);
        gl_FragColor = vec4(uColor * 1.4, intensity * uOpacity);
      }
    `,
  });
  const atmoMesh = new THREE.Mesh(atmoGeo, atmoMat);
  earthGroup.add(atmoMesh);

  // 3. Silver-White Geodesic Wireframe Sphere + Coastlines
  const icoGeo = new THREE.IcosahedronGeometry(R * 1.006, 5);
  const wireGeo = new THREE.WireframeGeometry(icoGeo);
  const wireMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uWipeProgress: { value: 0.0 },
      uOpacity: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vLocalPos;
      varying vec3 vPosW;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosW = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vLocalPos;
      varying vec3 vPosW;
      uniform float uWipeProgress;
      uniform float uOpacity;
      void main() {
        float wipeCoord = (vLocalPos.x * 0.55 + vLocalPos.y * 0.72 + vLocalPos.z * 0.25) / 10.0;
        float threshold = mix(1.45, -1.45, uWipeProgress);
        float reveal = smoothstep(threshold - 0.14, threshold + 0.08, wipeCoord);
        vec3 N = normalize(vLocalPos);
        vec3 V = normalize(cameraPosition - vPosW);
        float front = smoothstep(-0.15, 0.35, dot(N, V));
        float rim = 0.65 + 0.45 * pow(1.0 - abs(dot(N, V)), 1.3);
        vec3 col = vec3(0.86, 0.91, 1.0) * rim;
        gl_FragColor = vec4(col, reveal * uOpacity * mix(0.28, 0.78, front));
      }
    `,
  });
  const wireLines = new THREE.LineSegments(wireGeo, wireMat);
  earthGroup.add(wireLines);

  const { group: coastGroup, mat: coastMat } = createCoastlineGroup(R * 1.012);
  earthGroup.add(coastGroup);

  // Align Americas cleanly to face camera (Three.js SphereGeometry: lon=-90 faces +Z when rotY ~ 0.0)
  const baseRotY = -0.18;
  const baseRotX = 0.42;

  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = width;
  hudCanvas.height = height;
  const hudCtx = hudCanvas.getContext('2d');

  return {
    renderer, scene, camera, width, height,
    stars, starMat, mwMat,
    earthGroup, earthMat, atmoMat, wireMat, coastMat,
    baseRotY, baseRotX,
    hudCanvas, hudCtx,
  };
}

function drawStarGlow(ctx, x, y, r, innerCol, outerCol, alpha) {
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.globalCompositeOperation = 'screen';
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, '#FFFFFF');
  g.addColorStop(0.18, innerCol);
  g.addColorStop(0.55, outerCol);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export async function renderFrame(ctx, frame, t, outCtx) {
  const {
    renderer, scene, camera, width, height,
    stars, starMat, mwMat,
    earthGroup, earthMat, atmoMat, wireMat, coastMat,
    baseRotY, baseRotX,
    hudCanvas, hudCtx,
  } = ctx;

  // Timeline: 0.0s -> 22.5s (540 frames)
  // 0.0 - 1.5s: Black void with two pinpoint stars -> Milky Way fades in
  // 1.5 - 9.2s: Night Earth rises into lower frame; "Introducing GPT-6.3 Astra"; sun rises top-right at 4.5s
  // 9.2 - 11.2s: Pull back to full sphere + diagonal scanline wipe to geodesic wireframe globe
  // 11.2 - 21.3s: Rotating geodesic wireframe globe; "Everything you are seeing / was created by GPT-6.3 Astra"
  // 21.3 - 22.5s: Rapid transition into sunlit daylight cloud-covered Earth horizon dive!

  const starFade = smoothstep(0.6, 2.2, t) * (1 - smoothstep(10.0, 11.5, t) * 0.72) * (1 - smoothstep(21.4, 22.1, t));
  starMat.opacity = starFade;
  mwMat.uniforms.uOpacity.value = smoothstep(0.5, 2.0, t) * (1 - smoothstep(8.5, 10.8, t)) * 0.85;
  stars.rotation.y = t * 0.005;

  // Earth rotation: subtle continuous eastward spin
  earthGroup.rotation.y = baseRotY + t * 0.022;
  earthGroup.rotation.x = baseRotX - smoothstep(9.0, 12.0, t) * 0.14;

  // Camera choreography
  if (t < 9.2) {
    // Tilt down from Milky Way onto dramatic wide Night Earth horizon arc
    const p = easeInOutCubic(clamp((t - 0.8) / 2.6));
    const camY = lerp(18.5, 6.8, p) - smoothstep(3.0, 9.2, t) * 1.2;
    const camZ = lerp(15.5, 14.8, p) + smoothstep(3.0, 9.2, t) * 2.2;
    const lookY = lerp(18.5, 5.2, p) - smoothstep(3.0, 9.2, t) * 1.4;
    camera.position.set(0, camY, camZ);
    camera.lookAt(0, lookY, 0);
  } else if (t < 20.6) {
    // Pull back cleanly to center full geodesic globe
    const p = easeInOutCubic(clamp((t - 9.2) / 2.2));
    const camY = lerp(5.6, 0.0, p);
    const camZ = lerp(17.0, 29.8, p) - smoothstep(13.0, 20.6, t) * 2.8;
    const lookY = lerp(3.8, 0.0, p);
    camera.position.set(0, camY, camZ);
    camera.lookAt(0, lookY, 0);
  } else {
    // Rapid dive toward sunlit daylight cloud-covered Earth limb (ends right before clouds)
    const p = easeInCubic(clamp((t - 20.6) / 1.9));
    const camY = lerp(0.0, 7.2, p);
    const camZ = lerp(27.0, 12.6, p);
    const lookY = lerp(0.0, 4.6, p);
    camera.position.set(0, camY, camZ);
    camera.lookAt(0, lookY, 0);
  }

  // Wireframe wipe & day transition uniforms
  const wipe = smoothstep(9.4, 11.4, t);
  const dayDive = smoothstep(21.25, 21.85, t);
  earthMat.uniforms.uWipeProgress.value = dayDive > 0.01 ? lerp(wipe, 0.0, dayDive) : wipe;
  earthMat.uniforms.uDayBlend.value = dayDive;
  earthMat.uniforms.uEarthOpacity.value = smoothstep(1.2, 2.3, t);

  atmoMat.uniforms.uOpacity.value = smoothstep(1.3, 2.5, t) * (1 - smoothstep(9.6, 11.0, t) * 0.92) + dayDive * 0.95;

  const wireAlpha = smoothstep(9.35, 10.2, t) * (1 - smoothstep(21.2, 21.65, t));
  wireMat.uniforms.uWipeProgress.value = wipe;
  wireMat.uniforms.uOpacity.value = wireAlpha;
  coastMat.opacity = wireAlpha * 0.88;

  renderer.render(scene, camera);

  // Composite WebGL + 2D atmospheric flares & crisp typography
  outCtx.clearRect(0, 0, width, height);
  outCtx.drawImage(renderer.domElement, 0, 0);

  hudCtx.clearRect(0, 0, width, height);

  // 1. Opening twin pinpoint stars (0.0s - 2.0s)
  const twinAlpha = smoothstep(0.0, 0.25, t) * (1 - smoothstep(1.2, 2.2, t));
  if (twinAlpha > 0.001) {
    drawStarGlow(hudCtx, width * 0.458, height * 0.502, 24, '#88C4FF', 'rgba(40, 110, 255, 0.45)', twinAlpha);
    drawStarGlow(hudCtx, width * 0.578, height * 0.398, 22, '#FF9068', 'rgba(255, 60, 20, 0.42)', twinAlpha);
  }

  // 2. Rising orbital sun flare over upper-right Earth limb (04.3s - 09.6s)
  const sunVis = smoothstep(4.3, 5.2, t) * (1 - smoothstep(8.7, 9.5, t));
  if (sunVis > 0.001) {
    const sp = clamp((t - 4.3) / 4.8);
    const sx = lerp(width * 0.72, width * 0.81, sp);
    const sy = lerp(height * 0.28, height * 0.07, sp);
    hudCtx.save();
    hudCtx.globalCompositeOperation = 'screen';
    // Broad halo
    drawStarGlow(hudCtx, sx, sy, 260, 'rgba(255, 244, 224, 0.92)', 'rgba(255, 195, 125, 0.28)', sunVis);
    // Horizontal & diagonal diffraction spikes
    hudCtx.globalAlpha = sunVis * 0.72;
    const lg = hudCtx.createLinearGradient(sx - 240, sy, sx + 240, sy);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, 'rgba(255,245,230,0.9)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    hudCtx.fillStyle = lg;
    hudCtx.fillRect(sx - 240, sy - 2, 480, 4);

    const vg = hudCtx.createLinearGradient(sx, sy - 140, sx, sy + 140);
    vg.addColorStop(0, 'rgba(255,255,255,0)');
    vg.addColorStop(0.5, 'rgba(255,245,230,0.75)');
    vg.addColorStop(1, 'rgba(255,255,255,0)');
    hudCtx.fillStyle = vg;
    hudCtx.fillRect(sx - 1.5, sy - 140, 3, 280);
    hudCtx.restore();
  }

  // 3. Title 1: "Introducing GPT-6.3 Astra" (02.6s - 08.7s)
  const t1Alpha = smoothstep(2.6, 3.3, t) * (1 - smoothstep(8.1, 8.8, t));
  if (t1Alpha > 0.001) {
    hudCtx.save();
    hudCtx.globalAlpha = t1Alpha;
    hudCtx.font = '400 72px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
    hudCtx.fillStyle = '#FFFFFF';
    hudCtx.textAlign = 'center';
    hudCtx.textBaseline = 'middle';
    hudCtx.shadowColor = 'rgba(0,0,0,0.65)';
    hudCtx.shadowBlur = 24;
    hudCtx.fillText('Introducing GPT-6.3 Astra', width / 2, height * 0.50);
    hudCtx.restore();
  }

  // 4. Title 2: "Everything you are seeing / was created by GPT-6.3 Astra" (14.4s - 21.2s)
  const t2Alpha = smoothstep(14.4, 15.1, t) * (1 - smoothstep(20.6, 21.2, t));
  if (t2Alpha > 0.001) {
    const scale = lerp(0.985, 1.03, clamp((t - 14.4) / 6.8));
    hudCtx.save();
    hudCtx.translate(width / 2, height / 2);
    hudCtx.scale(scale, scale);
    hudCtx.globalAlpha = t2Alpha;
    hudCtx.font = '400 58px -apple-system, BlinkMacSystemFont, "SF Pro Display", "Helvetica Neue", Arial, sans-serif';
    hudCtx.fillStyle = '#FFFFFF';
    hudCtx.textAlign = 'center';
    hudCtx.textBaseline = 'middle';
    hudCtx.shadowColor = 'rgba(0,0,0,0.8)';
    hudCtx.shadowBlur = 22;
    hudCtx.fillText('Everything you are seeing', 0, -38);
    hudCtx.fillText('was created by GPT-6.3 Astra', 0, 38);
    hudCtx.restore();
  }

  // End cleanly on sunlit daylight Earth horizon (right before cloud entry at 22.5s)
  outCtx.drawImage(hudCanvas, 0, 0);
}
