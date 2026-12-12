// Sunset sky dome, image-based lighting from that sky, sun + ambient lights with
// a shadow frustum that follows the action.
import * as THREE from 'three';

export const SUN_DIR = new THREE.Vector3(-0.62, 0.36, 0.5).normalize(); // low sun in the south-west
export const FOG_COLOR = 0xcf9a86;

const SKY_FRAG = /* glsl */`
varying vec3 vDir;
uniform vec3 uSun;
uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * noise(p); p = p * 2.03 + 17.0; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float h = max(d.y, -0.08);
  float sd = max(dot(d, uSun), 0.0);
  vec3 zen = vec3(0.10, 0.17, 0.42);
  vec3 mid = vec3(0.47, 0.36, 0.62);
  vec3 hor = vec3(1.0, 0.56, 0.30);
  vec3 col = mix(hor, mid, smoothstep(0.0, 0.26, h));
  col = mix(col, zen, smoothstep(0.16, 0.75, h));
  // warm glow around the sun, cooler opposite side
  col += vec3(1.0, 0.42, 0.12) * pow(sd, 6.0) * 0.55;
  col += vec3(1.0, 0.7, 0.4) * pow(sd, 48.0) * 0.9;
  col = mix(col, col * vec3(0.72, 0.78, 1.05), (1.0 - sd) * 0.35 * smoothstep(0.3, 0.0, h));
  // sun disc
  col += vec3(1.0, 0.85, 0.6) * smoothstep(0.9993, 0.9997, dot(d, uSun)) * 6.0;
  // clouds: stretched fbm streaks lit from below by the sun
  vec2 uv = d.xz / (h + 0.22) * 1.15 + vec2(uTime * 0.004, 0.0);
  float c = fbm(uv * vec2(1.0, 2.6) + 3.0);
  float c2 = fbm(uv * 3.1 + 9.0);
  float cl = smoothstep(0.5, 0.82, c + c2 * 0.22) * smoothstep(0.0, 0.12, h);
  vec3 cloudLit = mix(vec3(0.62, 0.42, 0.56), vec3(1.0, 0.62, 0.38), pow(sd, 2.0) * 0.9 + 0.1);
  cloudLit += vec3(1.0, 0.5, 0.2) * pow(sd, 10.0) * 0.6;
  col = mix(col, cloudLit, cl * 0.78);
  // haze below horizon
  col = mix(col, vec3(0.84, 0.60, 0.50), smoothstep(0.02, -0.06, d.y));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export function createSky(G) {
  const { scene, renderer } = G;
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { uSun: { value: SUN_DIR.clone() }, uTime: { value: 0 } },
    vertexShader: /* glsl */`varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: SKY_FRAG,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
  dome.frustumCulled = false; dome.renderOrder = -10;
  scene.add(dome);

  // environment map from the same sky
  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat);
  envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(envScene, 0.02).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.85;
  pmrem.dispose();

  scene.fog = new THREE.Fog(FOG_COLOR, 170, 820);

  const hemi = new THREE.HemisphereLight(0x9fb0ff, 0x5a3b30, 0.95);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xffb478, 3.4);
  sun.castShadow = true;
  const SH = 105;
  sun.shadow.camera.left = -SH; sun.shadow.camera.right = SH; sun.shadow.camera.top = SH; sun.shadow.camera.bottom = -SH;
  sun.shadow.camera.near = 20; sun.shadow.camera.far = 520;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.00035; sun.shadow.normalBias = 0.06;
  scene.add(sun); scene.add(sun.target);

  const snap = (2 * SH) / 4096 * 4;
  return {
    dome, sun, mat,
    update(focus, time, camPos) {
      mat.uniforms.uTime.value = time;
      dome.position.copy(camPos);
      const fx = Math.round(focus.x / snap) * snap, fz = Math.round(focus.z / snap) * snap;
      sun.target.position.set(fx, 0, fz);
      sun.position.set(fx + SUN_DIR.x * 260, SUN_DIR.y * 260, fz + SUN_DIR.z * 260);
    },
    setShadowSize(n) {
      if (sun.shadow.mapSize.x === n) return;
      sun.shadow.mapSize.set(n, n);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    },
  };
}
