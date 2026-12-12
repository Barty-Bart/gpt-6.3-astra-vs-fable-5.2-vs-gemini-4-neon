// Full-screen background for the port world: golden-hour sky with cloud deck, layered hazy mountains,
// ray-plane water with sun glitter — and the x-ray (navy hologram) counterpart of each.
// Also: the top-down cloud-dive pass used for the descent from orbit.
import * as THREE from 'three';
import { GLSL } from '../../core/util.js';

export function makeBackground(ctx, shared) {
  const mat = ctx.fsMaterial(/* glsl */ `
    uniform vec3 uCam; uniform mat3 uCamRot; uniform float uTanY; uniform vec3 uSun; uniform float uTime;
    uniform vec3 uFrontO; uniform vec3 uFrontD; uniform float uFront; uniform float uXrAll; uniform float uXrSky; uniform float uFlashLen;
    uniform vec3 uXFog; uniform vec3 uXEdge; uniform float uDissolve;
    varying vec2 vUv;
    ${GLSL.hash} ${GLSL.noise}
    const float ASP = 16.0/9.0;
    vec3 skyBase(vec3 d){
      float h = clamp(d.y, 0.0, 1.0);
      vec3 zen = vec3(0.10, 0.17, 0.31), mid = vec3(0.40, 0.38, 0.39), hor = vec3(0.80, 0.50, 0.24);
      vec3 c = mix(hor, mid, smoothstep(0.0, 0.16, h)); c = mix(c, zen, smoothstep(0.12, 0.75, h));
      float sd = max(dot(d, uSun), 0.0);
      c += vec3(1.0, 0.62, 0.28) * pow(sd, 8.0) * 0.26 + vec3(1.0, 0.78, 0.48) * pow(sd, 70.0) * 0.55 + vec3(1.0, 0.92, 0.75) * pow(sd, 1200.0) * 3.0;
      return c;
    }
    vec3 skyFull(vec3 d){
      vec3 c = skyBase(d);
      float sd = max(dot(d, uSun), 0.0);
      // cloud deck: broken stratocumulus, dark mauve bellies with gold-lit rims toward the sun
      vec2 cp = d.xz / (d.y + 0.07) * 0.55 + vec2(uTime * 0.004, 0.0);
      float n = fbm(cp * vec2(1.3, 2.6) + 3.0); float n2 = fbm(cp * 5.0 + 11.0);
      float dens = n + 0.26 * n2 - 0.06 * smoothstep(0.0, 0.3, d.y);
      float cov = smoothstep(0.50, 0.58, dens);
      float thick = smoothstep(0.56, 0.80, dens);
      vec3 belly = mix(vec3(0.34, 0.26, 0.25), vec3(0.125, 0.12, 0.16), thick);
      vec3 rim = vec3(1.30, 0.88, 0.52) * (0.30 + 2.2 * pow(sd, 2.5));
      vec3 cc = mix(rim, belly, smoothstep(0.0, 0.42, thick));
      cc = mix(cc, c, smoothstep(0.09, 0.0, d.y) * 0.75);          // dissolve into horizon haze
      c = mix(c, cc, cov * smoothstep(0.012, 0.06, d.y));
      return c;
    }
    float ridge(float az, float seed, float amp, float base){
      return base + amp * (fbm(vec2(az * 3.2 + seed, seed)) * 1.5 + 0.35 * fbm(vec2(az * 13.0 + seed, 1.7)) - 0.35);
    }
    void main(){
      vec2 p = (vUv * 2.0 - 1.0) * vec2(ASP * uTanY, uTanY);
      vec3 d = normalize(uCamRot * vec3(p, -1.0));
      vec3 col; float sWorld = 1e9; vec3 wp = uCam + d * 1e5; float isWater = 0.0;
      float az = atan(d.z, d.x);
      vec3 haze = vec3(0.80, 0.56, 0.33);
      if(d.y > 0.0){
        col = skyFull(d);
        // distant mountain layers across the bay (strongest ahead and to the right)
        float el = d.y / length(d.xz);
        float span = smoothstep(-1.4, -0.5, az) * (1.0 - smoothstep(2.0, 2.9, az));
        float sd = max(dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
        for(int i = 0; i < 4; i++){
          float fi = float(i);
          float r = ridge(az, 3.0 + fi * 7.3, 0.085 - fi * 0.016, 0.004 + 0.012 * (3.0 - fi)) * span * (1.0 - 0.25 * fi);
          float m = smoothstep(r, r - 0.004, el);
          vec3 mc = mix(vec3(0.62, 0.44, 0.30), vec3(0.30, 0.25, 0.27), fi / 3.0);
          mc = mix(mc, haze * 1.25, 0.6 * pow(sd, 3.0));
          col = mix(col, mc, m * (0.62 + 0.12 * fi));
        }
        col = mix(col, haze, smoothstep(0.02, 0.0, d.y) * 0.5);
      } else {
        // water plane y = 0
        float tHit = uCam.y / max(-d.y, 1e-5);
        wp = uCam + d * tHit; isWater = 1.0;
        float dist = tHit;
        vec2 q = wp.xz;
        float a1 = fbm(q * 0.035 + vec2(uTime * 0.25, uTime * 0.1)), a2 = fbm(q * 0.11 - vec2(uTime * 0.3, 0.0)), a3 = vnoise(q * 0.5 + uTime * 0.6);
        float e = 0.9;
        float b1 = fbm((q + vec2(e, 0.0)) * 0.035 + vec2(uTime * 0.25, uTime * 0.1)), c1 = fbm((q + vec2(0.0, e)) * 0.035 + vec2(uTime * 0.25, uTime * 0.1));
        float b2 = fbm((q + vec2(e, 0.0)) * 0.11 - vec2(uTime * 0.3, 0.0)), c2 = fbm((q + vec2(0.0, e)) * 0.11 - vec2(uTime * 0.3, 0.0));
        float b3 = vnoise((q + vec2(e, 0.0)) * 0.5 + uTime * 0.6), c3 = vnoise((q + vec2(0.0, e)) * 0.5 + uTime * 0.6);
        float atten = 1.0 / (1.0 + dist * 0.0012);
        vec2 g = (vec2(b1 - a1, c1 - a1) * 5.0 + vec2(b2 - a2, c2 - a2) * 1.6 + vec2(b3 - a3, c3 - a3) * 0.35 * atten) / e;
        vec3 n = normalize(vec3(-g.x * 0.55, 1.0, -g.y * 0.55));
        vec3 r = reflect(d, n); r.y = abs(r.y);
        float fr = 0.03 + 0.97 * pow(1.0 - max(dot(-d, n), 0.0), 4.0);
        vec3 deep = mix(vec3(0.020, 0.105, 0.120), vec3(0.050, 0.25, 0.26), smoothstep(-0.2, -0.9, d.y));
        deep *= 0.85 + 0.5 * a1;
        vec3 refl = skyBase(r);
        col = mix(deep, refl, fr);
        // sun glitter path
        float sdr = max(dot(normalize(vec3(r.x, 0.0, r.z)), normalize(vec3(uSun.x, 0.0, uSun.z))), 0.0);
        float sp = pow(max(dot(r, uSun), 0.0), 500.0) * 22.0 + pow(sdr, 1100.0) * pow(max(dot(r, uSun), 0.0), 26.0) * 3.2 + pow(max(dot(r, uSun), 0.0), 50.0) * 0.10;
        col += vec3(1.0, 0.84, 0.58) * sp * (0.5 + 0.9 * a3);
        col = mix(col, haze, (1.0 - exp(-dist * 0.00014)) * 0.85);
      }
      // ---------- x-ray versions ----------
      sWorld = dot(wp - uFrontO, uFrontD);
      float xr;
      if(isWater > 0.5) xr = max(uXrAll, smoothstep(uFront + 3.0, uFront - 3.0, sWorld + (vnoise(wp.xz * 0.05) - 0.5) * 14.0));
      else { float sdn = max(dot(d, uSun), 0.0); xr = smoothstep(0.0, 0.35, uXrSky * 1.35 - sdn * sdn * 0.35 - (1.0 - clamp(d.y * 2.0, 0.0, 1.0)) * 0.0 + (fbm(vec2(az * 4.0, d.y * 6.0)) - 0.5) * 0.25); }
      if(xr > 0.0){
        vec3 x;
        if(isWater > 0.5){
          float dist = length(wp - uCam);
          float fade = exp(-dist * 0.0011);
          float fwz = fwidth(wp.z / 9.0), fwx = fwidth(wp.x / 60.0);
          float lz = (1.0 - smoothstep(0.5, 1.5, abs(fract(wp.z / 9.0 - 0.5) - 0.5) / max(fwz, 1e-5))) * clamp(0.12 / max(fwz, 1e-5), 0.0, 1.0);
          float lx = (1.0 - smoothstep(0.5, 1.5, abs(fract(wp.x / 60.0 - 0.5) - 0.5) / max(fwx, 1e-5))) * clamp(0.3 / max(fwx, 1e-5), 0.0, 1.0);
          float sw = fbm(wp.xz * 0.012 + uTime * 0.05);
          x = vec3(0.004, 0.014, 0.032) * (0.7 + 0.8 * sw) + uXEdge * (lz * 0.07 + lx * 0.035) * fade;
          x = mix(uXFog, x, fade * 0.9 + 0.1);
          float behind = max(uFront - sWorld, 0.0);
          x += vec3(0.5, 0.86, 1.0) * exp(-behind / 10.0) * 0.25 * (1.0 - uXrAll) + vec3(0.55, 0.9, 1.0) * exp(-behind / 2.5) * 5.0 * (1.0 - uXrAll);
        } else {
          float h = clamp(d.y, 0.0, 1.0);
          x = mix(vec3(0.010, 0.030, 0.062), vec3(0.002, 0.006, 0.016), smoothstep(0.0, 0.5, h));
          x += vec3(0.010, 0.025, 0.045) * fbm(vec2(az * 3.0, h * 5.0)) * 0.5;
          // mountain outlines as faint contour strokes
          float el = d.y / length(d.xz);
          float span = smoothstep(-1.4, -0.5, az) * (1.0 - smoothstep(2.0, 2.9, az));
          for(int i = 0; i < 3; i++){
            float fi = float(i);
            float r = ridge(az, 3.0 + fi * 7.3, 0.085 - fi * 0.016, 0.004 + 0.012 * (3.0 - fi)) * span * (1.0 - 0.25 * fi);
            float line = 1.0 - smoothstep(0.0, 0.0022, abs(el - r));
            x += uXEdge * line * 0.10 * span + vec3(0.01, 0.03, 0.06) * smoothstep(r, r - 0.02, el) * span * 0.6;
          }
          // sparse star-like data points
          vec2 sp = vec2(az * 60.0, d.y * 90.0); vec2 ip = floor(sp);
          float st = step(0.985, hash12(ip)) * (1.0 - smoothstep(0.0, 0.35, length(fract(sp) - 0.5)));
          x += uXEdge * st * 0.35;
        }
        col = mix(col, x, xr);
      }
      col = mix(col, vec3(0.006, 0.020, 0.045), uDissolve * 0.85);
      gl_FragColor = vec4(col, 1.0);
    }`, shared);
  return mat;
}

// ------------------------------------------------------------------------------------------------------
// Top-down dive through a sunset-lit cumulus deck. The deck lives in "cloud units" (1 unit ≈ one puff);
// uZoom is log2 of magnification, so the altitude collapse is a simple ramp of uZoom.
export function makeCloudDive(ctx) {
  return ctx.fsMaterial(/* glsl */ `
    uniform float uZoom; uniform float uT; uniform float uFog; uniform float uOpen; uniform float uDusk; uniform vec2 uDrift; uniform float uRot; uniform float uTilt; uniform float uWallA;
    varying vec2 vUv;
    ${GLSL.hash} ${GLSL.noise}
    float field(vec2 p, float hw){
      // coverage (big weather cells) + puffs + cauliflower detail; octaves that fall below ~2 px fade out
      float cov = vnoise(p * 0.11 + 7.0) * 0.6 + vnoise(p * 0.27 + 19.0) * 0.4;
      float a = 0.0, ws = 0.0;
      for(int i = 0; i < 7; i++){
        float fr = 0.55 * exp2(float(i));
        float px = 1080.0 / (hw * fr);
        float w = exp2(-0.80 * float(i)) * smoothstep(1.2, 5.0, px);
        float n = vnoise(p * fr + vec2(31.0 * float(i), 17.0 * float(i)));
        a += (1.0 - abs(2.0 * n - 1.0)) * w; ws += exp2(-0.80 * float(i));
      }
      a /= ws;
      return cov * 0.46 + a * 0.80;
    }
    void main(){
      vec2 c = (vUv - 0.5) * vec2(16.0/9.0, 1.0);
      vec2 c0 = c;
      // oblique → nadir: foreshorten toward the top while we are still pitching over
      float persp = 1.0 / max(1.0 - uTilt * (c.y + 0.5), 0.12);
      c = vec2(c.x, c.y + 0.5) * persp - vec2(0.0, 0.5);
      float cr = cos(uRot), sr = sin(uRot);
      c = mat2(cr, -sr, sr, cr) * c;
      float hw = 2.4 * exp2(-uZoom);                       // screen height in cloud units
      vec2 p = c * (1.0 + 0.10 * dot(c0, c0)) * hw + uDrift;
      float hwl = hw * persp;
      float d = field(p, hwl);
      vec2 L = normalize(vec2(0.80, 0.60));
      float e = hwl * 2.0 / 1080.0 + 0.012;
      float dl = field(p + L * e, hwl);
      float hc = max(hwl * 5.0, 14.0);                      // coarse copy (fine octaves faded) for the big cumulus forms
      float dc = field(p, hc), dcl = field(p + L * 0.16, hc);
      float thr = 0.625;
      float cov = smoothstep(thr - 0.015, thr + 0.035, d);
      float body = smoothstep(thr, thr + 0.20, d);
      float lit = clamp(0.50 + (d - dl) / e * 0.30 + (dc - dcl) / 0.16 * 0.85, 0.0, 1.0);
      vec3 sea = mix(vec3(0.007, 0.012, 0.026), vec3(0.018, 0.030, 0.055), vnoise(p * 2.0));
      vec3 shade = vec3(0.052, 0.066, 0.115), sunc = vec3(0.52, 0.33, 0.25), top = vec3(0.74, 0.54, 0.42);
      vec3 cl = mix(shade, mix(sunc, top, body), lit);
      cl *= 0.62 + 0.55 * body;
      vec3 col = mix(sea, cl, cov);
      // arriving from orbit: still near the terminator → dusky, low contrast, sun glare top-right
      col = mix(col, col * vec3(0.50, 0.47, 0.52) + vec3(0.004, 0.006, 0.012), uDusk);
      col += vec3(0.9, 0.75, 0.6) * uDusk * smoothstep(0.55, 1.15, c0.x * 0.9 + c0.y * 1.3) * 0.5 * (0.4 + cov);
      // inside the cloud: warm pink-grey murk with fast billows, flattening to bright mist
      float bn = fbm(c0 * 1.4 + vec2(0.0, uT * 1.6)) * 0.62 + fbm(c0 * 3.6 - vec2(uT * 2.3, 0.7)) * 0.38;
      float bn2 = fbm(c0 * 2.2 + vec2(uT * 1.1, 4.0));
      vec3 murk = mix(vec3(0.16, 0.14, 0.18), vec3(0.70, 0.55, 0.47), smoothstep(0.30, 0.70, bn));
      murk = mix(murk, vec3(0.90, 0.66, 0.44), smoothstep(0.60, 0.8, bn2) * 0.55 * (1.0 - smoothstep(0.4, 0.8, uFog)));
      float cen = exp(-dot(c0 - vec2(-0.05, 0.02), c0 - vec2(-0.05, 0.02)) * 5.0);
      vec3 mist = mix(vec3(0.40, 0.33, 0.37), vec3(0.80, 0.63, 0.55), smoothstep(0.15, 0.85, bn * 0.75 + 0.35 * smoothstep(-0.9, 0.9, c0.x) - 0.42 * cen * (1.0 - smoothstep(0.75, 1.0, uFog))));
      mist = mix(mist, vec3(0.78, 0.63, 0.58) * (0.9 + 0.2 * smoothstep(-0.9, 0.9, c0.x)), smoothstep(0.86, 1.0, uFog) * 0.8);
      vec3 fog = mix(murk, mist, smoothstep(0.35, 0.9, uFog));
      col = mix(col, fog, smoothstep(0.0, 0.45, uFog));
      // parting: a rift opens through the middle, the remaining walls slide outwards and thin
      float wall = abs(c0.x + 0.04 + 0.13 * sin(c0.y * 2.4 + 0.5)) * 1.15 + (fbm(c0 * 1.9 + vec2(3.0, uT * 0.7)) - 0.5) * 0.85 + (fbm(c0 * 5.5 + vec2(uT * 1.2, 1.0)) - 0.5) * 0.28;
      float alpha = uOpen <= 0.0 ? 1.0 : smoothstep(uOpen - 0.20, uOpen + 0.16, wall + 0.22);
      // walls keep some sunlit modelling
      float wl = fbm(c0 * 3.0 + vec2(1.0, uT * 0.8));
      col = mix(col, col * (0.80 + 0.45 * wl) + vec3(0.10, 0.06, 0.03) * wl, step(0.001, uOpen));
      gl_FragColor = vec4(col, alpha * uWallA);
    }`, { uZoom: { value: 0 }, uT: { value: 0 }, uFog: { value: 0 }, uOpen: { value: 0 }, uDusk: { value: 0 }, uDrift: { value: new THREE.Vector2() }, uRot: { value: 0 }, uTilt: { value: 0 }, uWallA: { value: 1 } },
    { transparent: true, blending: THREE.NormalBlending });
}
