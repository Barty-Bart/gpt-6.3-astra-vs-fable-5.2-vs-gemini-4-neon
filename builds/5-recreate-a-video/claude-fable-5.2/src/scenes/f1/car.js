// Loads the Blender-built race car (assets/f1/car.glb), re-shades it with PBR materials, adds the "Astra" lettering
// decals (canvas typography) and builds cheap merged copies for the rest of the field.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace);

export function carMaterials(envMap, paint = lin(0.93, 0.27, 0.04)) {
  return {
    paint: new THREE.MeshPhysicalMaterial({ color: paint, metalness: 0.0, roughness: 0.32, clearcoat: 1.0, clearcoatRoughness: 0.06, envMap, envMapIntensity: 1.0 }),
    carbon: new THREE.MeshStandardMaterial({ color: lin(0.045, 0.047, 0.052), metalness: 0.35, roughness: 0.42, envMap, envMapIntensity: 0.9 }),
    rubber: new THREE.MeshStandardMaterial({ color: lin(0.05, 0.05, 0.055), metalness: 0.0, roughness: 0.48, envMap, envMapIntensity: 0.8 }),
    rim: new THREE.MeshStandardMaterial({ color: lin(0.05, 0.05, 0.055), metalness: 0.7, roughness: 0.3, envMap, envMapIntensity: 1.0 }),
    accent: new THREE.MeshStandardMaterial({ color: lin(0.98, 0.72, 0.05), metalness: 0.0, roughness: 0.35, envMap }),
    tyreband: new THREE.MeshStandardMaterial({ color: lin(0.10, 0.42, 0.95), emissive: lin(0.02, 0.10, 0.30), roughness: 0.5, envMap }),
    rimring: new THREE.MeshStandardMaterial({ color: lin(0.9, 0.07, 0.07), emissive: lin(0.25, 0.01, 0.01), roughness: 0.5, envMap }),
    led: new THREE.MeshBasicMaterial({ color: new THREE.Color(14.0, 0.55, 0.42) }),
    metal: new THREE.MeshStandardMaterial({ color: lin(0.5, 0.5, 0.52), metalness: 1.0, roughness: 0.28, envMap }),
    helmet: new THREE.MeshPhysicalMaterial({ color: lin(0.92, 0.92, 0.92), roughness: 0.25, clearcoat: 1, envMap }),
    visor: new THREE.MeshStandardMaterial({ color: lin(0.03, 0.03, 0.04), metalness: 0.9, roughness: 0.1, envMap }),
  };
}

function textTexture(text, w, h, font, renderer) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.clearRect(0, 0, w, h);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = font;
  const m = g.measureText(text);
  const scale = Math.min((w * 0.94) / m.width, 1);
  g.save(); g.translate(w / 2, h * 0.80); g.scale(scale, scale); g.fillText(text, 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

/** quad from 4 Blender-space corners (TL, TR, BR, BL as seen by the reader) */
function decalQuad(corners, tex) {
  const P = corners.map(([x, y, z]) => [x, z, -y]); // Blender → glTF/Three axes
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...P[0], ...P[1], ...P[2], ...P[3]], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 1, 0, 0, 0], 2));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  g.computeVertexNormals();
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, color: new THREE.Color(1.15, 1.15, 1.15), polygonOffset: true, polygonOffsetFactor: -2 });
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 2;
  return mesh;
}

export async function loadCar(envMap) {
  const gltf = await new GLTFLoader().loadAsync('/assets/f1/car.glb');
  const root = gltf.scene;
  const mats = carMaterials(envMap);
  const hubs = {};
  root.traverse((o) => {
    if (o.isMesh) { const name = o.material.name; o.material = mats[name] || mats.carbon; o.userData.matName = name; }
    if (o.name && o.name.startsWith('hub_')) hubs[o.name.slice(4)] = o;
  });
  await document.fonts.load('700 180px "Inter Tight"');
  const tex = textTexture('Astra', 1024, 300, '700 250px "Inter Tight"');
  // rear-wing flap lettering (read from behind): flap leading edge (y0, z0), 58° incidence
  const a = (58 * Math.PI) / 180, ec = [Math.cos(a), Math.sin(a)], n = [Math.sin(a), -Math.cos(a)];
  const cy = 2.385 + 0.118 * ec[0] + 0.016 * n[0], cz = 0.857 + 0.118 * ec[1] + 0.016 * n[1];
  const hw = 0.30, hh = 0.088;
  const rear = decalQuad([
    [+hw, cy + hh * ec[0], cz + hh * ec[1]], [-hw, cy + hh * ec[0], cz + hh * ec[1]],
    [-hw, cy - hh * ec[0], cz - hh * ec[1]], [+hw, cy - hh * ec[0], cz - hh * ec[1]]], tex);
  // end-plate lettering, outer faces (slanted like the reference)
  const tilt = (15 * Math.PI) / 180, ct = Math.cos(tilt), st = Math.sin(tilt);
  const side = (sx) => {
    const x = sx * 0.7265, y0 = 2.30, z0 = 0.845, w = 0.185, h = 0.054;
    const d = sx > 0 ? 1 : -1;              // reading direction: towards the rear on the left side, towards the front on the right
    const eu = [d * ct, d * st], ev = [-st, ct]; // baseline rises towards the rear on both sides
    const pt = (uu, vv) => [x, y0 + uu * w * eu[0] + vv * h * ev[0], z0 + uu * w * eu[1] + vv * h * ev[1]];
    return decalQuad([pt(-1, 1), pt(1, 1), pt(1, -1), pt(-1, -1)], tex);
  };
  const decals = new THREE.Group(); decals.add(rear, side(1), side(-1));
  root.add(decals);
  return { root, hubs, mats, decals };
}

/** merged low-draw-call copy of the car for the field (other liveries). */
export function buildLiteCar(srcRoot, envMap) {
  srcRoot.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(srcRoot.matrixWorld).invert();
  const buckets = { paint: [], dark: [], led: [] };
  srcRoot.traverse((o) => {
    if (!o.isMesh || !o.userData.matName) return;
    const g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const nm = o.userData.matName;
    (nm === 'paint' ? buckets.paint : nm === 'led' ? buckets.led : buckets.dark).push(g);
  });
  const geo = { paint: mergeGeometries(buckets.paint), dark: mergeGeometries(buckets.dark), led: mergeGeometries(buckets.led) };
  const dark = new THREE.MeshStandardMaterial({ color: lin(0.045, 0.047, 0.052), metalness: 0.3, roughness: 0.45, envMap, envMapIntensity: 0.9 });
  const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(11.0, 0.45, 0.35) });
  return (paintColor) => {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(geo.paint, new THREE.MeshPhysicalMaterial({ color: paintColor, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, envMap, envMapIntensity: 1.0 })));
    g.add(new THREE.Mesh(geo.dark, dark), new THREE.Mesh(geo.led, led));
    g.traverse((o) => { o.frustumCulled = false; });
    return g;
  };
}
