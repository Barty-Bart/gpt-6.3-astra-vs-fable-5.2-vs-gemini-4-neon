// Golden-hour sky + open ocean for the `whale` scene (all procedural GLSL).
import * as THREE from 'three';
import { GLSL } from '../../core/util.js';

// ----- shared GLSL: sky (used for the backdrop and for water / wet-skin reflections) -----
export const SKY_GLSL = /* glsl */ `
uniform vec3 uSunDir; uniform float uTime;
${GLSL.hash}
${GLSL.noise}
float fbmL(vec2 p){ float a=0., w=.5; for(int i=0;i<3;i++){ a+=w*vnoise(p); p=p*2.03+vec2(11.7,5.3); w*=.5; } return a; }
float fbmH(vec2 p){ float a=0., w=.5; for(int i=0;i<7;i++){ a+=w*vnoise(p); p=p*2.07+vec2(11.7,5.3); w*=.52; } return a; }
vec3 skyBase(vec3 d){
  float h = max(d.y, 0.0);
  float sd = max(dot(d, uSunDir), 0.0);
  vec2 dz = normalize(d.xz + 1e-5), sz = normalize(uSunDir.xz);
  float az = dot(dz, sz);
  vec3 zen = vec3(0.115, 0.215, 0.47);
  vec3 mid = vec3(0.20, 0.285, 0.47);
  vec3 horSun = vec3(0.93, 0.72, 0.40);
  vec3 horAway = vec3(0.58, 0.42, 0.25);
  vec3 hor = mix(horAway, horSun, smoothstep(0.1, 1.0, az));
  vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, pow(h, 0.8)));
  c = mix(c, zen, smoothstep(0.12, 0.75, h));
  // warm forward-scatter glow around the sun
  c = mix(c, vec3(0.93, 0.74, 0.44), pow(sd, 2.2) * 0.80 * (1.0 - 0.5*smoothstep(0.25, 0.8, h)));
  c += vec3(1.0, 0.62, 0.28) * pow(sd, 10.0) * 0.12;
  c += vec3(1.0, 0.80, 0.50) * pow(sd, 60.0) * 0.38;
  c += vec3(1.0, 0.90, 0.70) * pow(sd, 700.0) * 0.9;
  return c;
}
// cloud layer: perspective-projected fbm cumulus with cheap sun-ward self shadowing. hi = detailed version
vec4 clouds(vec3 d, float hi){
  if(d.y < 0.012) return vec4(0.0);
  vec2 sz = normalize(uSunDir.xz);
  vec2 uv = d.xz / (d.y + 0.11);
  vec2 q = uv * 0.62 + vec2(3.7, 1.9) + vec2(uTime*0.004, 0.0);
  float az = dot(normalize(d.xz + 1e-5), sz);
  vec2 perp = vec2(-sz.y, sz.x);
  float side = dot(normalize(d.xz + 1e-5), perp);      // <0 : left of the sun
  // coverage: heavy cumulus mass to the left / overhead, thinner broken clouds toward the sun
  float cover = 0.56 - 0.20*smoothstep(0.2, -0.9, side) + 0.10*smoothstep(0.7, 1.0, az) - 0.10*smoothstep(0.25, 0.9, d.y);
  float n, n2;
  if(hi > 0.5){ n = fbmH(q) + 0.12*fbmH(q*4.1+5.0) - 0.06; n2 = fbmH(q + sz*0.07); }
  else { n = fbmL(q); n2 = fbmL(q + sz*0.07); }
  float dens = smoothstep(cover, cover + mix(0.16, 0.055, hi), n);
  float thick = smoothstep(cover, cover + 0.30, n);
  // light: brighter where the cloud thins out toward the sun; dark, violet-grey cores
  float lit = clamp(0.5 + (n - n2)*8.0, 0.0, 1.0);
  lit = mix(lit, 1.0, (1.0 - thick)*0.75);
  float sd = max(dot(d, uSunDir), 0.0);
  vec3 litC = mix(vec3(0.90, 0.68, 0.38), vec3(1.02, 0.86, 0.56), pow(sd, 3.0));
  vec3 shdC = mix(vec3(0.13, 0.135, 0.20), vec3(0.34, 0.27, 0.24), smoothstep(0.3, 1.0, az));
  vec3 col = mix(shdC, litC, smoothstep(0.15, 0.95, lit));
  col += vec3(1.0, 0.75, 0.45) * pow(sd, 14.0) * (1.0 - thick) * 0.35;       // silver lining
  float fade = smoothstep(0.012, 0.09, d.y);                                   // dissolve into horizon haze
  return vec4(col, dens * fade);
}
vec3 skyColor(vec3 d, float hi){
  vec3 c = skyBase(d);
  vec4 cl = clouds(d, hi);
  c = mix(c, cl.rgb, cl.a);
  // thin high cirrus streaks
  if(hi > 0.5 && d.y > 0.02){ vec2 uv = d.xz/(d.y+0.3); float s = fbmL(uv*vec2(1.2,6.0)+vec2(9.0,2.0)); c += vec3(0.9,0.75,0.6)*smoothstep(0.55,0.8,s)*0.10*(1.0-cl.a); }
  // horizon haze band
  float hz = exp(-max(d.y,0.0)*26.0);
  vec2 dz = normalize(d.xz + 1e-5), sz = normalize(uSunDir.xz);
  c = mix(c, mix(vec3(0.56,0.42,0.28), vec3(0.98,0.78,0.45), smoothstep(0.2,1.0,dot(dz,sz))), hz*0.55);
  return c;
}
`;

// ----- shared GLSL: wave field -----
export const WAVES_GLSL = /* glsl */ `
uniform float uWaveT; uniform float uChop;
const int NW = 9;
// direction (unit), wavelength, amplitude
vec4 waveP(int i){
  if(i==0) return vec4( 0.34, 0.94, 74.0, 0.62);
  if(i==1) return vec4(-0.26, 0.97, 47.0, 0.42);
  if(i==2) return vec4( 0.71, 0.70, 31.0, 0.30);
  if(i==3) return vec4(-0.60, 0.80, 19.0, 0.21);
  if(i==4) return vec4( 0.10, 0.99, 12.5, 0.14);
  if(i==5) return vec4( 0.88, 0.47,  8.1, 0.090);
  if(i==6) return vec4(-0.83, 0.56,  5.3, 0.060);
  if(i==7) return vec4( 0.45, 0.89,  3.4, 0.038);
  return vec4(-0.20, 0.98, 2.2, 0.024);
}
// Gerstner displacement (xyz) for the vertex stage
vec3 waveDisp(vec2 p){
  vec3 d = vec3(0.0);
  for(int i=0;i<NW;i++){ vec4 w = waveP(i); float k = 6.28318/w.z; float c = sqrt(9.81/k);
    float ph = k*(dot(w.xy,p) - c*uWaveT) + float(i)*1.7;
    float a = w.w; d.y += a*sin(ph); d.xz += -w.xy*a*0.75*cos(ph); }
  return d;
}
float waveH(vec2 p){ float h = 0.0; for(int i=0;i<NW;i++){ vec4 w = waveP(i); float k = 6.28318/w.z; float c = sqrt(9.81/k); h += w.w*sin(k*(dot(w.xy,p) - c*uWaveT) + float(i)*1.7); } return h; }
// analytic slope of the big waves + procedural capillary detail; lod = pixel footprint in metres
vec3 waveNormal(vec2 p, float lod, out float steep){
  vec2 g = vec2(0.0);
  for(int i=0;i<NW;i++){ vec4 w = waveP(i); float k = 6.28318/w.z; float c = sqrt(9.81/k);
    float ph = k*(dot(w.xy,p) - c*uWaveT) + float(i)*1.7;
    float fade = 1.0 - smoothstep(w.z*0.25, w.z*1.2, lod);
    g += w.xy*(w.w*k*cos(ph))*fade; }
  steep = length(g);
  // wind chop / capillaries: 12 extra trains with hashed directions
  float amp = 0.019*(1.0+uChop*2.2), wl = 1.55;
  for(int i=0;i<12;i++){ float fi = float(i);
    float ang = hash11(fi*7.13+1.0)*6.28318; vec2 dir = vec2(cos(ang), abs(sin(ang))*0.8+0.2); dir = normalize(dir);
    float k = 6.28318/wl; float c = sqrt(9.81/k)*1.2;
    vec2 pw = p + wl*1.3*(vec2(vnoise(p/wl*0.31 + fi*5.1), vnoise(p/wl*0.31 + fi*5.1 + 37.0)) - 0.5);
    float am = 0.55 + 0.9*vnoise(p/wl*0.17 + fi*9.3 + uWaveT*0.05);
    float ph = k*(dot(dir,pw) - c*uWaveT) + fi*3.1;
    float fade = 1.0 - smoothstep(wl*0.35, wl*1.6, lod);
    // sharpened crests
    float s = sin(ph); g += dir*(amp*am*k*cos(ph)*(1.0+0.5*s))*fade;
    wl *= 0.80; amp *= 0.81; }
  return normalize(vec3(-g.x, 1.0, -g.y));
}
`;

export function createSky(ctx, shared) {
  const mat = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { ...shared, uInvVP: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() } },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform mat4 uInvVP; uniform vec3 uCamPos;
      ${SKY_GLSL}
      void main(){
        vec4 wp = uInvVP * vec4(vUv*2.0-1.0, 1.0, 1.0); vec3 d = normalize(wp.xyz/wp.w - uCamPos);
        vec3 c;
        if(d.y < 0.0){ // below the horizon (only visible in gaps): distant hazy water
          vec3 dd = normalize(vec3(d.x, 0.004, d.z)); c = skyColor(dd, 0.0)*0.55; }
        else c = skyColor(d, 1.0);
        float sd = max(dot(d, uSunDir), 0.0);
        c += vec3(1.0,0.93,0.80) * smoothstep(0.99995, 0.99998, sd) * 4.0 * step(0.0, d.y);   // sun disc
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false; mesh.renderOrder = -10;
  return { mesh, mat };
}

export function createOcean(ctx, shared) {
  // polar grid centred under the camera: dense near field, reaching ~6 km
  const NA = 640, NR = 300;
  const pos = new Float32Array(NA * NR * 3);
  for (let i = 0; i < NR; i++) {
    const r = 0.5 * (Math.pow(1.0325, i) - 1) + 0.0;
    for (let j = 0; j < NA; j++) { const a = (j / NA) * Math.PI * 2; const k = (i * NA + j) * 3; pos[k] = Math.cos(a) * r; pos[k + 1] = 0; pos[k + 2] = Math.sin(a) * r; }
  }
  const idx = new Uint32Array((NR - 1) * NA * 6);
  let q = 0;
  for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NA; j++) {
    const a = i * NA + j, b = i * NA + ((j + 1) % NA), c = (i + 1) * NA + ((j + 1) % NA), d = (i + 1) * NA + j;
    idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = a; idx[q++] = d; idx[q++] = c;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...shared, uCenter: { value: new THREE.Vector2() },
      uFoam: { value: [new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0), new THREE.Vector4(0, 0, 1, 0)] }, // xz centre, radius, intensity
      uFoamT: { value: 0 }, uUnder: { value: 0 }, uCodeTint: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform vec2 uCenter; varying vec3 vW; varying vec2 vP0;
      ${GLSL.hash}
      ${WAVES_GLSL}
      void main(){
        vec2 p = position.xz + uCenter; vP0 = p;
        float r = length(position.xz);
        vec3 d = waveDisp(p) * (1.0 - smoothstep(1500.0, 4000.0, r));
        vec3 w = vec3(p.x, 0.0, p.y) + d; vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec2 vP0;
      uniform vec4 uFoam[3]; uniform float uFoamT; uniform float uUnder; uniform float uCodeTint;
      ${SKY_GLSL}
      ${WAVES_GLSL}
      float marble(vec2 p, float t){ // churning foam pattern (domain-warped fbm)
        vec2 w = vec2(fbmL(p*0.9 + vec2(0.0, t*0.25)), fbmL(p*0.9 + vec2(5.2, -t*0.22)));
        float n = fbm(p*0.75 + w*1.9 + vec2(t*0.08, 0.0));
        return n;
      }
      void main(){
        vec3 V = normalize(cameraPosition - vW); float dist = length(cameraPosition - vW);
        float lod = dist * 0.0011 / max(V.y, 0.05) * 0.5;  // footprint grows toward the horizon
        float steep; vec3 N = waveNormal(vP0, lod, steep);
        if(dot(N, V) < 0.02) N = normalize(N + V*(0.02 - dot(N,V)));
        vec3 R = reflect(-V, N); R.y = abs(R.y) + 0.002; R = normalize(R);
        vec3 Rs = normalize(R + vec3(0.0, 0.22, 0.0)); // unresolved wave slopes tilt reflections up into darker sky
        float F = 0.02 + 0.98*pow(1.0 - max(dot(N, V), 0.0), 5.0);
        F = min(F, 0.85) * 0.40;
        vec3 refl = skyColor(Rs, 0.0);
        // deep-water body colour + a little sun-lit subsurface teal on crests
        vec3 deep = vec3(0.006, 0.014, 0.040);
        float crest = smoothstep(-0.2, 1.1, vW.y);
        float sss = pow(max(dot(-V, uSunDir)*0.5+0.5, 0.0), 3.0) * crest;
        vec3 body = deep + vec3(0.004, 0.030, 0.045)*crest + vec3(0.01, 0.07, 0.075)*sss;
        vec3 col = mix(body, refl, F);
        // sun glitter: narrow lobe sparkles near, broadening with distance into the glitter path
        float rough = mix(0.012, 0.055, smoothstep(5.0, 400.0, dist));
        float sd = max(dot(R, uSunDir), 0.0);
        float lobe = exp(-(1.0 - sd)/ (rough*rough*2.0));
        col += vec3(1.0, 0.86, 0.62) * lobe * mix(22.0, 3.0, smoothstep(20.0, 600.0, dist));
        col += vec3(1.0, 0.70, 0.40) * pow(sd, 90.0) * 0.9;
        // ---- foam ----
        float fo = 0.0;
        for(int i=0;i<3;i++){ vec4 f = uFoam[i]; float d = length(vP0 - f.xy);
          float edge = fbmL(vP0*0.35 + float(i)*3.0)*0.45;
          fo = max(fo, f.w * (1.0 - smoothstep(f.z*(0.55+edge*0.5), f.z*(1.0+edge), d))); }
        float wc = smoothstep(0.42, 0.75, steep) * smoothstep(0.25, 0.9, vW.y) * 0.35;      // sparse whitecaps
        if(fo > 0.001 || wc > 0.001){
          float m = marble(vP0, uFoamT);
          float m2 = mix(fbmL(vP0*5.0 + uFoamT*0.3), 0.5, smoothstep(0.02, 0.10, lod));
          float dens = smoothstep(0.66 - 0.26*fo, 0.76 - 0.20*fo, m + (m2-0.5)*0.20);
          dens = max(dens, wc * smoothstep(0.45, 0.6, m2));
          // aerated turquoise water between the foam
          vec3 aer = mix(vec3(0.010,0.085,0.115), vec3(0.06,0.30,0.34), smoothstep(0.30,0.62,m)) * (0.55 + 0.75*max(N.y*0.6 + dot(N, uSunDir)*0.8, 0.0));
          col = mix(col, aer + refl*F*0.5, fo*0.9*(1.0-dens));
          float nl = max(dot(N, normalize(uSunDir + vec3(0.0,0.55,0.0))), 0.0);
          vec3 foamC = vec3(0.50,0.56,0.66)*0.9 + vec3(1.15,0.86,0.56)*pow(nl, 1.5)*0.95;
          foamC *= 0.72 + 0.28*smoothstep(0.3,0.8,m2);
          col = mix(col, foamC, dens*max(fo, wc*2.0));
        }
        // aerial perspective to the horizon colour
        vec3 hd = normalize(vec3(-V.x, 0.015, -V.z));
        float hz = 1.0 - exp(-dist*0.00105);
        vec3 hazeC = skyColor(normalize(hd + vec3(0.0,0.30,0.0)), 0.0)*0.26 + vec3(0.010,0.018,0.045);
        col = mix(col, hazeC, hz*hz*0.9);
        // hand-over tint from the 'code ocean' scene: bluer & brighter body for the first instants
        col = mix(col, col*vec3(0.55,0.95,1.9) + vec3(0.0,0.03,0.10), uCodeTint);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}

/** CPU twin of the vertex-stage height field (for floating things / spray emitters). */
const WP = [[0.34, 0.94, 74.0, 0.62], [-0.26, 0.97, 47.0, 0.42], [0.71, 0.70, 31.0, 0.30], [-0.60, 0.80, 19.0, 0.21], [0.10, 0.99, 12.5, 0.14], [0.88, 0.47, 8.1, 0.090], [-0.83, 0.56, 5.3, 0.060], [0.45, 0.89, 3.4, 0.038], [-0.20, 0.98, 2.2, 0.024]];
export function waveHeight(x, z, t) {
  let h = 0;
  for (let i = 0; i < WP.length; i++) { const w = WP[i]; const k = 6.28318 / w[2]; const c = Math.sqrt(9.81 / k); h += w[3] * Math.sin(k * (w[0] * x + w[1] * z - c * t) + i * 1.7); }
  return h;
}
