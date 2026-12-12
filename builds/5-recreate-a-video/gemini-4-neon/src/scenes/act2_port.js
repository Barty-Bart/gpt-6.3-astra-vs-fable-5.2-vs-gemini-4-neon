import * as THREE from 'three';
import {
  mulberry32, clamp, lerp, smoothstep,
  easeInOutCubic, easeOutCubic, easeInCubic,
  drawAstraPromptBar, roundRectPath,
} from '../common/utils.js';

function createCloudSpriteTexture() {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const ctx = c.getContext('2d');
  const rand = mulberry32(771);
  // Multi-puff soft sunlit cumulus sprite
  for (let i = 0; i < 24; i++) {
    const a = rand() * Math.PI * 2;
    const d = rand() * 52;
    const x = S / 2 + Math.cos(a) * d;
    const y = S / 2 + Math.sin(a) * d * 0.72;
    const r = 42 + rand() * 48;
    const g = ctx.createRadialGradient(x - r * 0.2, y - r * 0.25, 0, x, y, r);
    const warm = y < S * 0.52;
    g.addColorStop(0, warm ? 'rgba(255, 240, 220, 0.34)' : 'rgba(182, 168, 175, 0.26)');
    g.addColorStop(0.55, warm ? 'rgba(232, 200, 175, 0.16)' : 'rgba(128, 122, 142, 0.12)');
    g.addColorStop(1, 'rgba(120, 115, 130, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildGantryCrane(solidMat, wireMat, accentMat) {
  const solidG = new THREE.Group();
  const wireG = new THREE.Group();

  const addBox = (w, h, d, x, y, z, mat = solidMat) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    solidG.add(m);
    const wLine = new THREE.LineSegments(new THREE.EdgesGeometry(geo), wireMat);
    wLine.position.set(x, y, z);
    wireG.add(wLine);
  };

  // Four tall legs
  const legH = 18;
  const legPositions = [[-3.5, legH / 2, -4.5], [3.5, legH / 2, -4.5], [-3.5, legH / 2, 4.5], [3.5, legH / 2, 4.5]];
  for (const [lx, ly, lz] of legPositions) addBox(0.85, legH, 0.85, lx, ly, lz);

  // Lower & upper crossbars
  addBox(7.8, 1.1, 0.9, 0, 5.5, -4.5);
  addBox(7.8, 1.1, 0.9, 0, 5.5, 4.5);
  addBox(0.9, 1.1, 9.8, -3.5, 5.5, 0);
  addBox(0.9, 1.1, 9.8, 3.5, 5.5, 0);

  // Top portal beam & machinery house
  addBox(8.2, 1.4, 10.2, 0, legH, 0);
  addBox(5.2, 2.8, 4.6, -1.2, legH + 2.1, 0, accentMat);

  // Horizontal boom projecting over the water (+X) and backreach (-X)
  addBox(34, 1.35, 1.6, 5.5, 14.5, -2.6);
  addBox(34, 1.35, 1.6, 5.5, 14.5, 2.6);
  // Apex tower
  addBox(1.1, 10, 1.1, -1.5, legH + 5.5, -3.8);
  addBox(1.1, 10, 1.1, -1.5, legH + 5.5, 3.8);
  addBox(1.2, 1.0, 8.6, -1.5, legH + 10.4, 0);

  // Diagonal stay cables as thin boxes
  const addBeam = (p1, p2) => {
    const v1 = new THREE.Vector3(...p1);
    const v2 = new THREE.Vector3(...p2);
    const len = v1.distanceTo(v2);
    const geo = new THREE.BoxGeometry(0.28, len, 0.28);
    const mid = v1.clone().add(v2).multiplyScalar(0.5);
    const dir = v2.clone().sub(v1).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    const m = new THREE.Mesh(geo, solidMat);
    m.position.copy(mid);
    m.quaternion.copy(q);
    solidG.add(m);

    const wL = new THREE.LineSegments(new THREE.EdgesGeometry(geo), wireMat);
    wL.position.copy(mid);
    wL.quaternion.copy(q);
    wireG.add(wL);
  };
  addBeam([-1.5, legH + 10.4, -3.8], [20.5, 15.0, -2.6]);
  addBeam([-1.5, legH + 10.4, 3.8], [20.5, 15.0, 2.6]);
  addBeam([-1.5, legH + 10.4, -3.8], [-11.0, 15.0, -2.6]);
  addBeam([-1.5, legH + 10.4, 3.8], [-11.0, 15.0, 2.6]);

  return { solidG, wireG };
}

function buildCargoShip(solidHullMat, wireMat, rand) {
  const solidG = new THREE.Group();
  const wireG = new THREE.Group();

  const addPart = (w, h, d, x, y, z, mat) => {
    const geo = new THREE.BoxGeometry(w, h, d);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    solidG.add(m);
    const wl = new THREE.LineSegments(new THREE.EdgesGeometry(geo), wireMat);
    wl.position.set(x, y, z);
    wireG.add(wl);
  };

  // Hull
  addPart(16, 6.5, 58, 0, 3.2, 0, solidHullMat);
  // Bridge superstructure
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0xe6e8ec, roughness: 0.55 });
  addPart(13, 12, 7.5, 0, 12.2, -19, bridgeMat);

  // Deck containers
  const palette = [0x9e3226, 0x1e4c72, 0x266b5c, 0xc7812c, 0x5c3645];
  for (let row = 0; row < 5; row++) {
    for (let bay = 0; bay < 6; bay++) {
      const stacks = 2 + Math.floor(rand() * 3);
      for (let s = 0; s < stacks; s++) {
        const cm = new THREE.MeshStandardMaterial({ color: palette[Math.floor(rand() * palette.length)], roughness: 0.7 });
        addPart(2.4, 1.9, 6.2, -5.2 + row * 2.6, 7.4 + s * 1.95, -9 + bay * 6.8, cm);
      }
    }
  }
  return { solidG, wireG };
}

function drawContractCard(ctx, {
  x, y, w, h, tilt = 0,
  num = 'No. 0842-A',
  title = 'Supply Agreement',
  sec1Title = '1. SCOPE OF SUPPLY',
  sec1Lines = ['The Supplier shall furnish the goods specified in', 'purchase order 0842 and deliver them to the receiving', 'terminal.'],
  highlightMain = 'Net 30 days',
  sec3Title = '3. DELIVERY AND ACCEPTANCE',
  sec3Lines = ['The Buyer shall confirm the accepted quantity on the', 'delivery record. Title passes to the Buyer on', 'acceptance.'],
  pageText = '1 / 4',
  opacity = 1,
  highlightGlow = 1,
}) {
  if (opacity <= 0.001) return;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x + w / 2, y + h / 2);
  ctx.transform(1, tilt, 0, 1, 0, 0);
  ctx.translate(-w / 2, -h / 2);

  // Translucent dark blueprint glass card
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, 'rgba(20, 48, 82, 0.86)');
  bg.addColorStop(1, 'rgba(9, 25, 48, 0.90)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(135, 195, 255, 0.58)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(0, 0, w, h);

  // Header metadata
  ctx.fillStyle = 'rgba(165, 205, 245, 0.75)';
  ctx.font = '600 13px -apple-system, sans-serif';
  ctx.fillText('CONTRACT', 32, 40);
  ctx.textAlign = 'right';
  ctx.fillText(num, w - 32, 40);
  ctx.textAlign = 'left';

  // Rule
  ctx.strokeStyle = 'rgba(135, 195, 255, 0.25)';
  ctx.beginPath(); ctx.moveTo(32, 54); ctx.lineTo(w - 32, 54); ctx.stroke();

  // Serif title
  ctx.fillStyle = '#E8F3FF';
  ctx.font = '400 38px Georgia, "Times New Roman", serif';
  ctx.fillText(title, 32, 102);

  // Section 1
  ctx.fillStyle = 'rgba(165, 205, 245, 0.82)';
  ctx.font = '600 12px -apple-system, sans-serif';
  ctx.fillText(sec1Title, 32, 146);
  ctx.fillStyle = 'rgba(210, 230, 250, 0.75)';
  ctx.font = '400 14.5px Georgia, serif';
  sec1Lines.forEach((ln, idx) => ctx.fillText(ln, 32, 168 + idx * 20));

  // Section 2: Payment Terms + Amber conflict bar
  ctx.fillStyle = 'rgba(165, 205, 245, 0.82)';
  ctx.font = '600 12px -apple-system, sans-serif';
  ctx.fillText('2. PAYMENT TERMS', 32, 248);

  const bx = 26, by = 260, bw = w - 52, bh = 86;
  const hg = ctx.createLinearGradient(bx, by, bx + bw, by);
  hg.addColorStop(0, `rgba(218, 145, 52, ${0.38 * highlightGlow})`);
  hg.addColorStop(0.5, `rgba(175, 112, 38, ${0.30 * highlightGlow})`);
  hg.addColorStop(1, `rgba(140, 88, 30, ${0.22 * highlightGlow})`);
  ctx.fillStyle = hg;
  ctx.fillRect(bx, by, bw, bh);

  // Bright amber left accent bar
  ctx.fillStyle = `rgba(255, 194, 92, ${highlightGlow})`;
  ctx.fillRect(bx, by, 4, bh);

  ctx.fillStyle = '#FFE19C';
  ctx.font = '600 35px Georgia, serif';
  ctx.fillText(highlightMain, bx + 18, by + 44);
  ctx.fillStyle = 'rgba(255, 228, 175, 0.82)';
  ctx.font = '400 14px Georgia, serif';
  ctx.fillText('from receipt of a valid invoice.', bx + 18, by + 68);

  // Section 3
  ctx.fillStyle = 'rgba(165, 205, 245, 0.82)';
  ctx.font = '600 12px -apple-system, sans-serif';
  ctx.fillText(sec3Title, 32, 382);
  ctx.fillStyle = 'rgba(210, 230, 250, 0.72)';
  ctx.font = '400 14.5px Georgia, serif';
  sec3Lines.forEach((ln, idx) => ctx.fillText(ln, 32, 404 + idx * 20));

  // Signature squiggle
  ctx.strokeStyle = 'rgba(235, 245, 255, 0.9)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(36, h - 78);
  ctx.bezierCurveTo(58, h - 104, 65, h - 66, 86, h - 84);
  ctx.bezierCurveTo(108, h - 98, 122, h - 72, 158, h - 82);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(165, 205, 245, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(32, h - 62); ctx.lineTo(185, h - 62); ctx.stroke();
  ctx.fillStyle = 'rgba(165, 205, 245, 0.65)';
  ctx.font = '400 12px -apple-system, sans-serif';
  ctx.fillText('Authorised signatory', 32, h - 44);
  ctx.textAlign = 'right';
  ctx.fillText(pageText, w - 32, h - 44);
  ctx.textAlign = 'left';

  ctx.restore();
}

export async function init({ width, height }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width, height);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x061325);
  scene.fog = new THREE.FogExp2(0x1f2735, 0.0022);

  const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 900);
  const rand = mulberry32(2026);

  // Lights
  const sunLight = new THREE.DirectionalLight(0xffb86b, 3.2);
  sunLight.position.set(160, 42, -180);
  scene.add(sunLight);

  const fillLight = new THREE.HemisphereLight(0x88a8d8, 0x2a1f28, 0.9);
  scene.add(fillLight);

  // Sky Dome (blends between golden sunset and deep CAD navy)
  const skyGeo = new THREE.SphereGeometry(650, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uBlueprint: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      uniform float uBlueprint;
      void main() {
        float h = clamp(vDir.y, 0.0, 1.0);
        // Golden hour sunset sky
        vec3 sunTop = vec3(0.18, 0.25, 0.42);
        vec3 sunMid = vec3(0.76, 0.52, 0.36);
        vec3 sunHor = vec3(1.0, 0.78, 0.46);
        vec3 warmSky = mix(sunHor, mix(sunMid, sunTop, smoothstep(0.08, 0.55, h)), smoothstep(0.0, 0.22, h));
        // Sun disk glow
        vec3 sunDir = normalize(vec3(0.62, 0.14, -0.76));
        float sdot = max(dot(normalize(vDir), sunDir), 0.0);
        warmSky += vec3(1.0, 0.85, 0.55) * pow(sdot, 18.0) * 1.1;

        // Blueprint deep navy sky
        vec3 bpSky = mix(vec3(0.035, 0.09, 0.17), vec3(0.015, 0.04, 0.09), smoothstep(0.0, 0.6, h));

        gl_FragColor = vec4(mix(warmSky, bpSky, uBlueprint), 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Ocean Plane (custom shader transitioning from sunlit golden bay to glowing wireframe bathymetry grid!)
  const oceanGeo = new THREE.PlaneGeometry(1100, 1100, 120, 120);
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uBlueprint: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorld;
      uniform float uTime;
      uniform float uBlueprint;
      void main() {
        // Golden bay water with specular sun streak
        float wave = sin(vWorld.x * 0.25 + uTime * 1.8) * cos(vWorld.z * 0.28 - uTime * 1.3);
        vec3 bayCol = vec3(0.14, 0.18, 0.24) + vec3(0.06, 0.05, 0.03) * wave;
        float sunTrack = exp(-pow((vWorld.x - 105.0 - vWorld.z * 0.12) * 0.014, 2.0)) * smoothstep(260.0, -260.0, vWorld.z);
        bayCol += vec3(1.0, 0.78, 0.44) * sunTrack * (0.75 + 0.25 * wave);

        // Blueprint CAD ocean grid + subtle topographic ripples
        vec2 g = abs(fract(vWorld.xz * 0.08 - 0.5) - 0.5) / fwidth(vWorld.xz * 0.08);
        float grid = 1.0 - min(min(g.x, g.y), 1.0);
        float contour = smoothstep(0.92, 0.99, sin(length(vWorld.xz - vec2(90.0, -40.0)) * 0.16 + sin(vWorld.x * 0.04) * 2.0));
        vec3 bpCol = vec3(0.02, 0.065, 0.13) + vec3(0.10, 0.26, 0.45) * grid * 0.42 + vec3(0.16, 0.40, 0.65) * contour * 0.35;

        gl_FragColor = vec4(mix(bayCol, bpCol, uBlueprint), 1.0);
      }
    `,
  });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  scene.add(ocean);

  // Distant Sunset Mountain Silhouettes across the bay
  const mtnGroup = new THREE.Group();
  const mtnMat = new THREE.MeshBasicMaterial({ color: 0x6b5652, transparent: true, opacity: 0.75 });
  for (let i = 0; i < 8; i++) {
    const r = 70 + rand() * 90;
    const h = 38 + rand() * 52;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mtnMat);
    cone.position.set(160 + (i - 3.5) * 85, h * 0.42 - 4, -360 - rand() * 80);
    cone.scale.set(1.8, 1.0, 0.8);
    mtnGroup.add(cone);
  }
  scene.add(mtnGroup);

  // Port Solid Group & Wireframe Group (for seamless scanline transition!)
  const solidPort = new THREE.Group();
  const wirePort = new THREE.Group();
  scene.add(solidPort);
  scene.add(wirePort);

  const wireLineMat = new THREE.LineBasicMaterial({
    color: 0x72c5ff,
    transparent: true,
    opacity: 0.0,
  });

  // Concrete terminal pier slab
  const pierGeo = new THREE.BoxGeometry(115, 3.2, 340);
  const pierSolid = new THREE.Mesh(pierGeo, new THREE.MeshStandardMaterial({ color: 0x262a33, roughness: 0.9 }));
  pierSolid.position.set(-48, 1.4, -30);
  solidPort.add(pierSolid);
  const pierWire = new THREE.LineSegments(new THREE.EdgesGeometry(pierGeo), wireLineMat);
  pierWire.position.copy(pierSolid.position);
  wirePort.add(pierWire);

  // 10 Ship-to-shore gantry cranes lined along the quay (x = 3)
  const craneRedMat = new THREE.MeshStandardMaterial({ color: 0xb84826, roughness: 0.55, metalness: 0.35 });
  const craneHouseMat = new THREE.MeshStandardMaterial({ color: 0xdce0e5, roughness: 0.5 });
  for (let i = 0; i < 10; i++) {
    const { solidG, wireG } = buildGantryCrane(craneRedMat, wireLineMat, craneHouseMat);
    const cz = 85 - i * 26;
    solidG.position.set(2, 3.0, cz);
    wireG.position.set(2, 3.0, cz);
    solidPort.add(solidG);
    wirePort.add(wireG);
  }

  // Instanced colorful shipping container stacks (2200 containers)
  const boxGeo = new THREE.BoxGeometry(2.5, 2.2, 6.2);
  const contMat = new THREE.MeshStandardMaterial({ roughness: 0.65, metalness: 0.15 });
  const maxCont = 2200;
  const contInst = new THREE.InstancedMesh(boxGeo, contMat, maxCont);
  const dummy = new THREE.Object3D();
  const cPalette = [0xa83228, 0x224f7a, 0x236b59, 0xc98229, 0x8b4450, 0x456078, 0xd4c8b8, 0x3b4d3b];
  const colorObj = new THREE.Color();
  const wirePositions = [];

  let count = 0;
  for (let row = 0; row < 22 && count < maxCont; row++) {
    if (row % 5 === 4) continue; // road lane
    for (let col = 0; col < 34 && count < maxCont; col++) {
      if (col % 6 === 5) continue; // cross aisle
      const stackH = 1 + Math.floor(rand() * 4);
      const cx = -16 - row * 3.4;
      const cz = 105 - col * 7.2;
      for (let s = 0; s < stackH && count < maxCont; s++) {
        dummy.position.set(cx, 4.1 + s * 2.25, cz);
        dummy.updateMatrix();
        contInst.setMatrixAt(count, dummy.matrix);
        colorObj.setHex(cPalette[Math.floor(rand() * cPalette.length)]);
        contInst.setColorAt(count, colorObj);
        // Add top-of-stack wireframe box outlines to keep wireframe crisp & fast
        if (s === stackH - 1 && (row + col) % 2 === 0) {
          wirePositions.push(cx, 3.0 + (stackH * 2.25) / 2, cz, stackH * 2.25);
        }
        count++;
      }
    }
  }
  contInst.count = count;
  contInst.instanceMatrix.needsUpdate = true;
  if (contInst.instanceColor) contInst.instanceColor.needsUpdate = true;
  solidPort.add(contInst);

  // Merged wireframe boxes for container stacks
  const stackWireVerts = [];
  for (let i = 0; i < wirePositions.length; i += 4) {
    const x = wirePositions[i], y = wirePositions[i + 1], z = wirePositions[i + 2], h = wirePositions[i + 3];
    const hw = 1.25, hh = h / 2, hd = 3.1;
    const pts = [
      [-hw, -hh, -hd], [hw, -hh, -hd], [hw, -hh, hd], [-hw, -hh, hd],
      [-hw, hh, -hd], [hw, hh, -hd], [hw, hh, hd], [-hw, hh, hd],
    ];
    const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    for (const [a, b] of edges) {
      stackWireVerts.push(x + pts[a][0], y + pts[a][1], z + pts[a][2]);
      stackWireVerts.push(x + pts[b][0], y + pts[b][1], z + pts[b][2]);
    }
  }
  const stackWireGeo = new THREE.BufferGeometry();
  stackWireGeo.setAttribute('position', new THREE.Float32BufferAttribute(stackWireVerts, 3));
  wirePort.add(new THREE.LineSegments(stackWireGeo, wireLineMat));

  // Docked Cargo Ships
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x1b2430, roughness: 0.7 });
  for (let i = 0; i < 3; i++) {
    const { solidG, wireG } = buildCargoShip(hullMat, wireLineMat, rand);
    const sz = 50 - i * 82;
    solidG.position.set(22, 0, sz);
    wireG.position.set(22, 0, sz);
    solidPort.add(solidG);
    wirePort.add(wireG);
  }

  // Small Wireframe Tugboat out in the bay (visible in Fuel Margin & Delay shots)
  const tugGroup = new THREE.Group();
  const tugHull = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(4.2, 2.2, 9.5)), wireLineMat);
  tugHull.position.set(0, 1.1, 0);
  const tugCab = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.8, 3.0, 3.6)), wireLineMat);
  tugCab.position.set(0, 3.6, -0.8);
  tugGroup.add(tugHull, tugCab);
  tugGroup.position.set(84, 0, 14);
  wirePort.add(tugGroup);

  // Luminous 3D Shipping Route Arcs & Network Connections (for Sub-beats 2C, 2D & final rise)
  const networkGroup = new THREE.Group();
  scene.add(networkGroup);
  const routeLines = [];
  const routePulses = [];

  const berthPts = [];
  for (let i = 0; i < 10; i++) berthPts.push(new THREE.Vector3(10, 4.5, 85 - i * 26));
  const seaHubs = [
    new THREE.Vector3(78, 1.2, 32), new THREE.Vector3(110, 1.2, -15), new THREE.Vector3(92, 1.2, -75),
    new THREE.Vector3(145, 1.2, -110), new THREE.Vector3(130, 1.2, 55), new THREE.Vector3(165, 1.2, -30),
    new THREE.Vector3(60, 1.2, 85), new THREE.Vector3(-30, 6.0, 40), new THREE.Vector3(-42, 6.0, -45),
  ];

  const netLineMatBlue = new THREE.LineBasicMaterial({ color: 0x93d4ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending });
  const netLineMatAmber = new THREE.LineBasicMaterial({ color: 0xffb75e, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending });

  for (let i = 0; i < 42; i++) {
    const a = berthPts[i % berthPts.length];
    const b = seaHubs[Math.floor(rand() * seaHubs.length)];
    const mid = a.clone().lerp(b, 0.5);
    mid.y += 10 + rand() * 22;
    mid.x += (rand() - 0.5) * 18;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(36));
    const isAmber = i % 5 === 0;
    const line = new THREE.Line(geo, isAmber ? netLineMatAmber : netLineMatBlue);
    networkGroup.add(line);
    routeLines.push({ curve, line, isAmber, phase: rand() });

    const pulseM = new THREE.Mesh(
      new THREE.SphereGeometry(0.9, 8, 8),
      new THREE.MeshBasicMaterial({ color: isAmber ? 0xffcb78 : 0xd8f3ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending })
    );
    networkGroup.add(pulseM);
    routePulses.push({ mesh: pulseM, curve, speed: 0.16 + rand() * 0.18, phase: rand() });
  }

  // 3D Swirling Hurricane / Cyclone Particle Spiral (for Delay Prediction 12.7s - 16.5s)
  const cycCount = 2600;
  const cycPos = new Float32Array(cycCount * 3);
  const cycCol = new Float32Array(cycCount * 3);
  const cycBase = [];
  for (let i = 0; i < cycCount; i++) {
    const arm = i % 5;
    const r = 3 + Math.pow(rand(), 0.72) * 58;
    const ang = (arm / 5) * Math.PI * 2 + r * 0.13 + (rand() - 0.5) * 0.55;
    cycBase.push({ r, ang, y: 1.5 + (1 - r / 65) * 6.5 + rand() * 2.0 });
    const core = clamp(1 - r / 18);
    cycCol[i * 3] = lerp(0.45, 1.0, core);
    cycCol[i * 3 + 1] = lerp(0.78, 0.68, core);
    cycCol[i * 3 + 2] = lerp(1.0, 0.35, core);
  }
  const cycGeo = new THREE.BufferGeometry();
  cycGeo.setAttribute('position', new THREE.BufferAttribute(cycPos, 3));
  cycGeo.setAttribute('color', new THREE.BufferAttribute(cycCol, 3));
  const cycMat = new THREE.PointsMaterial({
    size: 1.55,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const cyclone = new THREE.Points(cycGeo, cycMat);
  cyclone.position.set(132, 0, -45);
  scene.add(cyclone);

  // Volumetric Cloud Dive Billboards (0.0s - 2.6s)
  const cloudGroup = new THREE.Group();
  const cloudTex = createCloudSpriteTexture();
  const cloudSprites = [];
  for (let i = 0; i < 65; i++) {
    const mat = new THREE.SpriteMaterial({
      map: cloudTex,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    const angle = rand() * Math.PI * 2;
    const dist = i < 16 ? rand() * 32 : 24 + rand() * 75;
    const z = 145 - i * 2.4;
    sp.position.set(Math.cos(angle) * dist - 10, 62 + Math.sin(angle) * dist * 0.55 + (z - 60) * 0.65, z);
    const sc = 42 + rand() * 58;
    sp.scale.set(sc * 1.4, sc, 1);
    cloudGroup.add(sp);
    cloudSprites.push({ sp, mat });
  }
  scene.add(cloudGroup);

  // Floating miniature contract cloud positions (2D screen-space parallax cards for Sub-beat 2B)
  const miniCards = [];
  for (let i = 0; i < 140; i++) {
    miniCards.push({
      x: rand() * width,
      y: 120 + rand() * (height - 140),
      z: 0.25 + rand() * 0.9,
      w: 52 + rand() * 72,
      h: 68 + rand() * 94,
      vy: (rand() - 0.5) * 14,
      vx: (rand() - 0.5) * 18,
    });
  }

  const hudCanvas = document.createElement('canvas');
  hudCanvas.width = width;
  hudCanvas.height = height;
  const hudCtx = hudCanvas.getContext('2d');

  return {
    renderer, scene, camera, width, height,
    sunLight, skyMat, oceanMat, mtnMat,
    solidPort, wirePort, wireLineMat, tugGroup,
    netLineMatBlue, netLineMatAmber, routePulses,
    cyclone, cycGeo, cycPos, cycBase, cycMat,
    cloudGroup, cloudSprites, miniCards,
    hudCanvas, hudCtx,
  };
}

export async function renderFrame(ctx, frame, tGlobal, outCtx) {
  const {
    renderer, scene, camera, width, height,
    sunLight, skyMat, oceanMat, mtnMat,
    solidPort, wirePort, wireLineMat, tugGroup,
    netLineMatBlue, netLineMatAmber, routePulses,
    cyclone, cycGeo, cycPos, cycBase, cycMat,
    cloudGroup, cloudSprites, miniCards,
    hudCanvas, hudCtx,
  } = ctx;

  // Local time t: 0.0 -> 20.5s (maps to global 22.5s -> 43.0s)
  const t = frame / 24.0;
  oceanMat.uniforms.uTime.value = t;

  // 1. Transition from Golden Sunset Port to Blueprint CAD Wireframe (t = 4.2s -> 5.6s)
  const bp = smoothstep(4.2, 5.5, t);
  skyMat.uniforms.uBlueprint.value = bp;
  oceanMat.uniforms.uBlueprint.value = bp;
  mtnMat.opacity = (1 - bp) * 0.72;
  solidPort.visible = bp < 0.98;
  wireLineMat.opacity = smoothstep(4.1, 5.2, t) * 0.62;
  sunLight.intensity = lerp(3.2, 0.25, bp);
  scene.fog.color.setRGB(lerp(0.52, 0.025, bp), lerp(0.39, 0.075, bp), lerp(0.32, 0.14, bp));
  scene.fog.density = lerp(0.0018, 0.0024, bp);

  // Cloud dive fade out by t = 2.6s
  const cloudAlpha = 1 - smoothstep(1.3, 2.6, t);
  cloudGroup.visible = cloudAlpha > 0.01;
  for (const c of cloudSprites) c.mat.opacity = cloudAlpha * 0.85;

  // 2. Camera Choreography across all 5 sub-beats
  if (t < 2.5) {
    // Diving through clouds downward toward the port
    const p = easeOutCubic(t / 2.5);
    camera.position.set(lerp(-18, -32, p), lerp(155, 36, p), lerp(160, 128, p));
    camera.lookAt(lerp(10, 18, p), lerp(12, 10, p), lerp(-20, -45, p));
  } else if (t < 5.6) {
    // Low sweeping golden-hour aerial run along crane line -> scanline wipe
    const p = easeInOutCubic((t - 2.5) / 3.1);
    camera.position.set(lerp(-32, -16, p), lerp(36, 17, p), lerp(128, 86, p));
    camera.lookAt(lerp(18, 8, p), lerp(10, 11, p), lerp(-45, -18, p));
  } else if (t < 9.0) {
    // Contracts beat: slow steady push-in beside wireframe cranes
    const p = (t - 5.6) / 3.4;
    camera.position.set(lerp(-16, -2, p), lerp(17, 19, p), lerp(86, 56, p));
    camera.lookAt(lerp(8, 22, p), lerp(11, 10, p), lerp(-18, -32, p));
  } else if (t < 12.7) {
    // Fuel margins beat: glide out over dark wireframe bay looking across tugboat
    const p = easeInOutCubic((t - 9.0) / 3.7);
    camera.position.set(lerp(-2, 72, p), lerp(19, 28, p), lerp(56, 76, p));
    camera.lookAt(lerp(22, 82, p), lerp(10, 4, p), lerp(-32, -8, p));
  } else if (t < 16.5) {
    // Delay prediction beat: climb higher overlooking port, shipping lanes & cyclone
    const p = easeInOutCubic((t - 12.7) / 3.8);
    camera.position.set(lerp(72, 92, p), lerp(28, 92, p), lerp(76, 98, p));
    camera.lookAt(lerp(82, 58, p), lerp(4, 0, p), lerp(-8, -32, p));
  } else {
    // Connected network climax: sweeping crane-up over entire illuminated port
    const p = easeInOutCubic((t - 16.5) / 4.0);
    camera.position.set(lerp(92, 138, p), lerp(92, 148, p), lerp(98, 120, p));
    camera.lookAt(lerp(58, 15, p), 0, lerp(-32, -25, p));
  }

  // Tugboat gentle movement
  tugGroup.position.set(82 + Math.sin(t * 0.4) * 3, 0, 20 - (t - 8) * 1.4);

  // Network arcs & pulses visibility
  const netVis = smoothstep(8.8, 10.0, t);
  netLineMatBlue.opacity = netVis * (0.28 + smoothstep(16.0, 17.5, t) * 0.36);
  netLineMatAmber.opacity = netVis * (0.45 + smoothstep(16.0, 17.5, t) * 0.40);
  for (const rp of routePulses) {
    const u = (rp.phase + t * rp.speed) % 1.0;
    rp.curve.getPointAt(u, rp.mesh.position);
    rp.mesh.material.opacity = netVis * 0.92;
  }

  // Cyclone spiral animation (12.5s -> 17.2s)
  const cycAlpha = smoothstep(12.6, 13.8, t) * (1 - smoothstep(16.5, 17.5, t));
  cycMat.opacity = cycAlpha * 0.85;
  if (cycAlpha > 0.01) {
    for (let i = 0; i < cycBase.length; i++) {
      const b = cycBase[i];
      const spin = t * (0.7 + 4.5 / (b.r + 4.0));
      cycPos[i * 3] = Math.cos(b.ang - spin) * b.r;
      cycPos[i * 3 + 1] = b.y;
      cycPos[i * 3 + 2] = Math.sin(b.ang - spin) * b.r;
    }
    cycGeo.attributes.position.needsUpdate = true;
  }

  renderer.render(scene, camera);

  // Composite WebGL + 2D Holographic UI & Prompts
  outCtx.clearRect(0, 0, width, height);
  outCtx.drawImage(renderer.domElement, 0, 0);

  hudCtx.clearRect(0, 0, width, height);

  // Electric-cyan scan wave flash across screen (t = 4.2s -> 5.4s)
  if (t >= 4.15 && t <= 5.55) {
    const sp = (t - 4.15) / 1.4;
    const sx = lerp(width + 120, -120, easeInOutCubic(sp));
    const g = hudCtx.createLinearGradient(sx - 180, 0, sx + 180, 0);
    g.addColorStop(0, 'rgba(56, 189, 248, 0)');
    g.addColorStop(0.45, 'rgba(72, 215, 255, 0.35)');
    g.addColorStop(0.5, 'rgba(220, 248, 255, 0.92)');
    g.addColorStop(0.55, 'rgba(72, 215, 255, 0.35)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
    hudCtx.save();
    hudCtx.globalCompositeOperation = 'screen';
    hudCtx.fillStyle = g;
    hudCtx.fillRect(sx - 180, 0, 360, height);
    hudCtx.restore();
  }

  // --- SUB-BEAT 2B: Floating Contracts + Hero Comparison Cards (t = 6.0s -> 8.9s) ---
  const cAlpha = smoothstep(6.0, 6.7, t) * (1 - smoothstep(8.2, 8.85, t));
  if (cAlpha > 0.005) {
    // Background cloud of 3,000 floating glass contract silhouettes
    hudCtx.save();
    for (const mc of miniCards) {
      const mx = mc.x + Math.sin(t * 0.7 + mc.z * 8) * 18 + mc.vx * (t - 6.0);
      const my = mc.y + mc.vy * (t - 6.0);
      hudCtx.globalAlpha = cAlpha * 0.16 * mc.z;
      hudCtx.fillStyle = '#1b4778';
      hudCtx.fillRect(mx, my, mc.w, mc.h);
      hudCtx.strokeStyle = '#7ec8ff';
      hudCtx.lineWidth = 1;
      hudCtx.strokeRect(mx, my, mc.w, mc.h);
      // Tiny text lines inside mini card
      hudCtx.fillStyle = 'rgba(180,220,255,0.6)';
      hudCtx.fillRect(mx + 6, my + 12, mc.w * 0.65, 3);
      hudCtx.fillRect(mx + 6, my + 22, mc.w * 0.8, 2);
      hudCtx.fillRect(mx + 6, my + 28, mc.w * 0.5, 2);
    }
    hudCtx.restore();

    const slide = easeOutCubic(clamp((t - 6.1) / 0.85));
    const ly = lerp(490, 376, slide);
    const ry = lerp(510, 405, slide);
    drawContractCard(hudCtx, {
      x: 345, y: ly, w: 392, h: 525, tilt: 0.045,
      num: 'No. 0842-A', title: 'Supply Agreement',
      sec1Title: '1. SCOPE OF SUPPLY',
      sec1Lines: ['The Supplier shall furnish the goods specified in', 'purchase order 0842 and deliver them to the receiving', 'terminal.'],
      highlightMain: 'Net 30 days',
      sec3Title: '3. DELIVERY AND ACCEPTANCE',
      sec3Lines: ['The Buyer shall confirm the accepted quantity on the', 'delivery record. Title passes to the Buyer on', 'acceptance.'],
      pageText: '1 / 4',
      opacity: cAlpha,
    });
    drawContractCard(hudCtx, {
      x: 1178, y: ry, w: 370, h: 495, tilt: 0.042,
      num: 'No. 0842-B', title: 'Purchase Terms',
      sec1Title: '1. APPLICATION',
      sec1Lines: ['These terms govern all deliveries and invoices issued', 'to the Buyer under purchase order 0842.'],
      highlightMain: 'Net 60 days',
      sec3Title: '3. INVOICE REQUIREMENTS',
      sec3Lines: ['Each invoice must state the purchase order number,', 'the date of delivery and the quantity accepted by the', 'Buyer.'],
      pageText: '1 / 3',
      opacity: cAlpha,
    });

    // Glowing Golden Conflict Arc connecting Net 30 days -> Net 60 days
    const arcP = smoothstep(6.75, 7.55, t);
    if (arcP > 0.01) {
      hudCtx.save();
      hudCtx.globalAlpha = cAlpha;
      const p0 = [715, ly + 312];
      const p1 = [960, ly + 225];
      const p2 = [1202, ry + 295];
      hudCtx.strokeStyle = '#FFE099';
      hudCtx.shadowColor = '#FFAA33';
      hudCtx.shadowBlur = 18;
      hudCtx.lineWidth = 2.6;
      hudCtx.beginPath();
      const steps = 40;
      for (let i = 0; i <= Math.floor(steps * arcP); i++) {
        const u = i / steps;
        const ax = (1 - u) * (1 - u) * p0[0] + 2 * (1 - u) * u * p1[0] + u * u * p2[0];
        const ay = (1 - u) * (1 - u) * p0[1] + 2 * (1 - u) * u * p1[1] + u * u * p2[1];
        if (i === 0) hudCtx.moveTo(ax, ay);
        else hudCtx.lineTo(ax, ay);
      }
      hudCtx.stroke();

      // Glowing endpoint nodes
      for (const [nx, ny] of [p0, p2]) {
        hudCtx.beginPath();
        hudCtx.arc(nx, ny, 5.5, 0, Math.PI * 2);
        hudCtx.fillStyle = '#FFF3D1';
        hudCtx.fill();
      }
      hudCtx.restore();
    }
  }

  // --- SUB-BEAT 2C: 3D Holographic Fuel Margin Area/Bar Chart (t = 9.7s -> 12.6s) ---
  const mAlpha = smoothstep(9.7, 10.35, t) * (1 - smoothstep(12.0, 12.6, t));
  if (mAlpha > 0.005) {
    const drawP = easeOutCubic(clamp((t - 9.85) / 1.55));
    const x0 = 360, x1 = 1445;
    const baseY = 780;
    const ptsN = 72;

    const baseCurve = (u) => {
      return 16.65 + u * 1.92
        + Math.sin(u * 19.0) * 0.22
        + Math.sin(u * 41.0 + 1.2) * 0.08
        + Math.cos(u * 8.0) * 0.18;
    };
    const fuelCurve = (u) => {
      const div = smoothstep(0.24, 0.48, u);
      return baseCurve(u) - div * (0.95 + 0.35 * Math.sin(u * 13.0) + u * 0.25);
    };
    const valToY = (v) => baseY - (v - 15.6) * 140;

    hudCtx.save();
    hudCtx.globalAlpha = mAlpha;

    // Perspective baseline grid & labels
    hudCtx.strokeStyle = 'rgba(130, 195, 255, 0.22)';
    hudCtx.lineWidth = 1.2;
    for (const pct of [16, 17, 18]) {
      const yy = valToY(pct);
      hudCtx.beginPath(); hudCtx.moveTo(x0, yy); hudCtx.lineTo(x1, yy + 18); hudCtx.stroke();
      hudCtx.fillStyle = 'rgba(175, 215, 250, 0.72)';
      hudCtx.font = '500 17px ui-monospace, Menlo, monospace';
      hudCtx.fillText(`${pct}%`, x0 - 54, yy + 5);
    }

    const months = [['JAN', 0], ['APR', 0.23], ['JUL', 0.48], ['OCT', 0.74], ['DEC', 1.0]];
    hudCtx.fillStyle = 'rgba(175, 215, 250, 0.72)';
    hudCtx.font = '500 17px ui-monospace, Menlo, monospace';
    for (const [m, u] of months) {
      hudCtx.fillText(m, lerp(x0, x1, u) - 14, baseY + 34);
    }

    const maxIdx = Math.max(2, Math.floor(ptsN * drawP));

    // Vertical mesh lattice & histogram bars
    for (let i = 0; i <= maxIdx; i++) {
      const u = i / ptsN;
      const px = lerp(x0, x1, u);
      const yB = valToY(baseCurve(u));
      const yF = valToY(fuelCurve(u));

      // Shimmering vertical veil from baseCurve to baseline
      hudCtx.strokeStyle = 'rgba(110, 185, 255, 0.14)';
      hudCtx.lineWidth = 1;
      hudCtx.beginPath(); hudCtx.moveTo(px, yB); hudCtx.lineTo(px, baseY); hudCtx.stroke();

      // Histogram bar at bottom showing fuel delta impact
      const barH = 18 + Math.abs(baseCurve(u) - fuelCurve(u)) * 58 + (Math.sin(i * 1.9) * 0.5 + 0.5) * 26;
      hudCtx.strokeStyle = u > 0.55 ? 'rgba(245, 175, 82, 0.58)' : 'rgba(110, 190, 255, 0.45)';
      hudCtx.lineWidth = 2.4;
      hudCtx.beginPath(); hudCtx.moveTo(px, baseY); hudCtx.lineTo(px, baseY - barH); hudCtx.stroke();
    }

    // Glowing Base Case Curve (ice white-blue)
    hudCtx.strokeStyle = '#E6F5FF';
    hudCtx.shadowColor = '#5CC8FF';
    hudCtx.shadowBlur = 16;
    hudCtx.lineWidth = 3.2;
    hudCtx.beginPath();
    for (let i = 0; i <= maxIdx; i++) {
      const u = i / ptsN;
      const px = lerp(x0, x1, u);
      const py = valToY(baseCurve(u));
      if (i === 0) hudCtx.moveTo(px, py); else hudCtx.lineTo(px, py);
    }
    hudCtx.stroke();

    // Glowing +5% Fuel Curve (warm amber)
    if (drawP > 0.25) {
      hudCtx.strokeStyle = '#FFD37A';
      hudCtx.shadowColor = '#F59E0B';
      hudCtx.shadowBlur = 16;
      hudCtx.lineWidth = 3.0;
      hudCtx.beginPath();
      for (let i = Math.floor(ptsN * 0.22); i <= maxIdx; i++) {
        const u = i / ptsN;
        const px = lerp(x0, x1, u);
        const py = valToY(fuelCurve(u));
        if (i === Math.floor(ptsN * 0.22)) hudCtx.moveTo(px, py); else hudCtx.lineTo(px, py);
      }
      hudCtx.stroke();
    }

    // Right-side callout labels
    hudCtx.shadowBlur = 0;
    const lblAlpha = smoothstep(0.75, 1.0, drawP);
    if (lblAlpha > 0.01) {
      hudCtx.globalAlpha = mAlpha * lblAlpha;
      const yEndB = valToY(baseCurve(1));
      const yEndF = valToY(fuelCurve(1));

      hudCtx.fillStyle = 'rgba(200, 228, 255, 0.78)';
      hudCtx.font = '500 18px ui-monospace, Menlo, monospace';
      hudCtx.fillText('BASE CASE', x1 + 52, yEndB - 14);
      hudCtx.fillStyle = '#FFFFFF';
      hudCtx.font = '600 42px ui-monospace, Menlo, monospace';
      hudCtx.fillText('18.6%', x1 + 52, yEndB + 26);

      hudCtx.fillStyle = 'rgba(255, 210, 130, 0.85)';
      hudCtx.font = '500 18px ui-monospace, Menlo, monospace';
      hudCtx.fillText('+5% FUEL', x1 + 52, yEndF - 14);
      hudCtx.fillStyle = '#FFCB6B';
      hudCtx.font = '600 42px ui-monospace, Menlo, monospace';
      hudCtx.fillText('17.4%', x1 + 52, yEndF + 26);
    }
    hudCtx.restore();
  }

  // --- SUB-BEAT 2D: Delay Prediction Probability Fan (t = 13.6s -> 16.4s) ---
  const dAlpha = smoothstep(13.6, 14.2, t) * (1 - smoothstep(15.85, 16.45, t));
  if (dAlpha > 0.005) {
    const drawP = easeOutCubic(clamp((t - 13.75) / 1.3));
    hudCtx.save();
    hudCtx.globalAlpha = dAlpha;

    // Historical range marker
    hudCtx.fillStyle = 'rgba(215, 238, 255, 0.85)';
    hudCtx.font = '500 22px ui-monospace, Menlo, monospace';
    hudCtx.fillText('2016', 692, 420);
    hudCtx.fillText('2025', 856, 420);
    hudCtx.strokeStyle = 'rgba(155, 210, 255, 0.45)';
    hudCtx.setLineDash([4, 6]);
    hudCtx.beginPath(); hudCtx.moveTo(760, 413); hudCtx.lineTo(845, 413); hudCtx.stroke();
    hudCtx.setLineDash([]);

    // 3D stacked probability density bell curves (14 layered slices)
    const fx0 = 720, fx1 = 1445, fby = 880;
    const slices = 14;
    for (let s = slices - 1; s >= 0; s--) {
      const zFrac = s / (slices - 1);
      const ox = lerp(0, 28, zFrac);
      const oy = lerp(0, -118, zFrac);
      hudCtx.strokeStyle = s === 0 ? '#E8F6FF' : `rgba(145, 205, 255, ${0.14 + (1 - zFrac) * 0.28})`;
      hudCtx.lineWidth = s === 0 ? 3.0 : 1.15;
      hudCtx.shadowColor = s === 0 ? '#66CCFF' : 'transparent';
      hudCtx.shadowBlur = s === 0 ? 14 : 0;

      hudCtx.beginPath();
      const steps = 60;
      for (let i = 0; i <= Math.floor(steps * drawP); i++) {
        const u = i / steps;
        // Skewed log-normal-like delay distribution peaking ~10h, tailing past 24h
        const xVal = u * 36;
        const peak = 9.5 + zFrac * 1.4;
        const spread = 6.2 + zFrac * 1.8;
        const dens = xVal < 0.5 ? 0 : Math.exp(-Math.pow((Math.log(xVal + 0.1) - Math.log(peak)) / 0.58, 2)) * (1 - zFrac * 0.18);
        const px = lerp(fx0, fx1, u) + ox;
        const py = fby + oy - dens * 215 + u * 28;
        if (i === 0) hudCtx.moveTo(px, py); else hudCtx.lineTo(px, py);
      }
      hudCtx.stroke();
    }

    // X-axis tick labels (0 h, 12 h, 24 h, 36 h)
    hudCtx.shadowBlur = 0;
    hudCtx.fillStyle = 'rgba(205, 232, 255, 0.8)';
    hudCtx.font = '500 20px ui-monospace, Menlo, monospace';
    for (const [lbl, u] of [['0 h', 0], ['12 h', 0.333], ['24 h', 0.667], ['36 h', 1.0]]) {
      hudCtx.fillText(lbl, lerp(fx0, fx1, u) - 18, fby + 30 + u * 28);
    }

    // P90 +23 h callout line & amber label
    const p90Alpha = smoothstep(0.65, 1.0, drawP);
    if (p90Alpha > 0.01) {
      hudCtx.globalAlpha = dAlpha * p90Alpha;
      const p90x = lerp(fx0, fx1, 23 / 36);
      hudCtx.strokeStyle = '#FFD07A';
      hudCtx.lineWidth = 1.8;
      hudCtx.beginPath();
      hudCtx.moveTo(p90x + 14, 650);
      hudCtx.lineTo(p90x, fby + 16);
      hudCtx.stroke();

      hudCtx.fillStyle = '#FFE3A8';
      hudCtx.font = '600 28px ui-monospace, Menlo, monospace';
      hudCtx.fillText('P90   +23 h', p90x - 68, 632);
    }
    hudCtx.restore();
  }

  // --- TOP ASTRA PROMPT BAR (t = 5.3s -> 16.5s) ---
  const barOpacity = smoothstep(5.3, 5.75, t) * (1 - smoothstep(16.1, 16.55, t));
  if (barOpacity > 0.001) {
    let promptText = '';
    if (t < 8.95) {
      const full = 'Find conflicting terms across all 3,000 supplier contracts.';
      const n = Math.floor(clamp((t - 5.45) / 1.45) * full.length);
      promptText = full.slice(0, n);
    } else if (t < 12.65) {
      const full = 'How would a 5% increase in fuel prices affect our margins?';
      const n = Math.floor(clamp((t - 9.1) / 1.45) * full.length);
      promptText = full.slice(0, n);
    } else {
      const full = 'Predict shipping delays using 10 years of historical data.';
      const n = Math.floor(clamp((t - 12.8) / 1.45) * full.length);
      promptText = full.slice(0, n);
    }
    const barY = lerp(32, 82, easeOutCubic(clamp((t - 5.3) / 0.5)));
    drawAstraPromptBar(hudCtx, {
      x: 310, y: barY, w: 1300, h: 178,
      text: promptText,
      showCursor: Math.floor(t * 2.5) % 2 === 0,
      opacity: barOpacity,
      pulse: t,
    });
  }

  // --- WHITE FLASH OUT AT END (t = 20.05s -> 20.5s) ---
  const flashOut = smoothstep(20.05, 20.48, t);
  if (flashOut > 0.001) {
    hudCtx.fillStyle = `rgba(255, 255, 255, ${flashOut})`;
    hudCtx.fillRect(0, 0, width, height);
  }

  outCtx.drawImage(hudCanvas, 0, 0);
}
