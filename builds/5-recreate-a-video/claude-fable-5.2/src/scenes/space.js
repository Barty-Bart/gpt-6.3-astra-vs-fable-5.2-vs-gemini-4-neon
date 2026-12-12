// SPACE (0 → 22.7): black → starfield / Milky Way tilts down → night-side Earth rises with city lights and a blue
// atmosphere limb, title "Introducing GPT-6.3 Astra", sunrise flare over the limb → Earth sweeps into a geodesic
// wireframe globe with coastlines ("Everything you are seeing was created by GPT-6.3 Astra") → sweeps back into a
// daylit cloudy Earth and the camera dives at the cloud tops.
//
// The Earth is ray-cast orthographically in a full-screen shader (centre + radius in pixels are keyed straight from the
// shot analysis), coastlines are screen-space fat lines built from Natural Earth vectors, typography is DOM.
import * as THREE from 'three';
import { GLSL, clamp, lerp, smoothstep, ease, track, tween } from '../core/util.js';

const D2R = Math.PI / 180;
let mat, coast, coastMat, coastScene, orthoCam, title, tag;

// ---------------------------------------------------------------- choreography (from frame measurements) ---------
const L = ease.linear, S = ease.inOutSine;
// [time, cx, cy, R] — least-squares limb-circle fits measured on the reference (tools/fit_limb.py), px @1920×1080
const LIMB = [[1.72, 915, 2320, 1215], [1.96, 934, 2087, 1215], [2.04, 942, 2024, 1215], [2.12, 950, 1961, 1215], [2.21, 956, 1899, 1215], [2.33, 963.5, 1811.5, 1215], [2.46, 969, 1732, 1215], [2.62, 974, 1645, 1215],
  [2.75, 975.5, 1595, 1215], [2.88, 977, 1557, 1215], [3.0, 977, 1527.5, 1215], [3.17, 975, 1498, 1217], [3.33, 968, 1487, 1223], [3.62, 968, 1465, 1226], [3.96, 967, 1436, 1220], [4.25, 967, 1412, 1213],
  [4.58, 967, 1387, 1204], [4.88, 966, 1367, 1195], [5.21, 964, 1348, 1185], [5.5, 966, 1324, 1166], [5.83, 968, 1297, 1143], [6.12, 969, 1278, 1126], [6.46, 969, 1257, 1106], [6.75, 968, 1238, 1088],
  [7.08, 968, 1213, 1060], [7.38, 969, 1189, 1034], [7.71, 970, 1162, 1002], [8.33, 972, 1101, 928], [8.62, 971, 1070, 890], [9.0, 970, 1030, 842], [9.29, 969, 995, 802], [9.58, 969, 957.5, 761],
  [9.83, 966, 933, 735], [10.12, 962, 903.5, 705], [10.42, 964, 867, 670], [10.71, 965, 830, 638.5], [10.96, 964, 804, 618], [11.25, 963, 775, 596.5], [11.83, 961, 721, 560], [12.38, 960, 677, 532],
  [12.96, 960, 639, 508], [13.54, 959, 611, 490.5], [14.08, 959, 592, 479], [14.67, 959, 575, 470], [15.21, 959, 562, 464], [16.0, 959, 550, 459], [17.0, 959.5, 542, 458.7], [18.0, 959.5, 543, 470],
  [19.0, 959, 559, 498], [19.5, 959, 581, 519], [19.79, 959, 601, 534], [20.08, 959, 626, 550], [20.38, 959, 661.5, 570], [20.67, 959.5, 709, 594], [20.96, 960.5, 770, 628], [21.12, 961.5, 812, 652.5],
  [21.29, 963, 858, 681], [21.42, 964, 896.5, 707.5], [21.58, 966, 959, 750], [21.71, 969, 1027, 794], [21.88, 974, 1146, 883], [22.0, 983, 1260, 991.5], [22.17, 988.5, 1419.5, 1185], [22.29, 999, 1583, 1403], [22.46, 1019, 1910, 1853]];
const limbK = track(LIMB.map(([t, x, y, r]) => [t, [x, y, Math.log(r)], L]));
const rotK = track([[0, [-23, -90]], [8.4, [-23, -90]], [11.4, [13, -90], ease.inOutSine], [12.38, [14, -88], L], [19.5, [10, -71], L], [20.83, [14, -60], ease.inQuad], [21.58, [16, -52], L], [22.6, [20, -44], L]]);
const sunXK = (t) => 0.725 + 0.0275 * (t - 5.4), sunYK = (t) => 0.225 - 0.07 * (t - 5.4);
const wireEdgeK = track([[9.85, -1.45], [10.12, -0.5, L], [10.42, 0.02, L], [10.71, 0.5, L], [10.96, 0.8, L], [11.3, 1.2, L], [11.5, 1.5, L]]);
const dayEdgeK = track([[21.9, -1.5], [22.0, -0.25, L], [22.17, 0.85, L], [22.29, 1.5, L]]);
const opTitle = track([[2.62, 0], [2.75, 0.22, L], [2.88, 0.5, L], [3.0, 0.78, L], [3.3, 1, L], [8.85, 1, L], [9.0, 0.82, L], [9.25, 0.3, L], [9.5, 0, L]]);
const opTag = track([[14.8, 0], [14.92, 0.25, L], [15.2, 1, L], [21.5, 1, L], [21.6, 0.6, L], [21.72, 0.16, L], [21.85, 0, L]]);

function earthState(t) {
  let cx, cy, R;
  if (t <= 22.46) { const v = limbK(Math.max(t, 1.72)); cx = v[0]; cy = v[1]; R = Math.exp(v[2]); }
  else { // dive: the radius keeps growing geometrically while the focus point (u = -0.044, -0.727) stays put at screen centre
    { const dt = t - 22.46; R = 1853 * Math.exp(1.7 * dt + 1.6 * dt * dt); }
    cx = 937.5 + 0.044 * R; cy = 563 + 0.727 * R;
  }
  const [la, lo] = rotK(t);
  return { R, cx, cy, la, lo };
}
function rotMatrix(la, lo) { // view → world : Ry(lon) · Rx(-lat)
  const m = new THREE.Matrix4().makeRotationY(lo * D2R).multiply(new THREE.Matrix4().makeRotationX(-la * D2R));
  return new THREE.Matrix3().setFromMatrix4(m);
}

export default {
  msaa: 0,
  async init(ctx) {
    const [tLights, tLand, coastBuf] = await Promise.all([
      ctx.loadTexture('/assets/space/lights.png', { srgb: false }), ctx.loadTexture('/assets/space/land.png', { srgb: false }),
      fetch('/assets/space/coast.bin').then((r) => r.arrayBuffer()),
    ]);
    tLights.wrapS = tLand.wrapS = THREE.RepeatWrapping;
    // icosahedron face inverse matrices → per-pixel geodesic barycentrics
    const ico = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');
    const inv = [];
    for (let f = 0; f < 20; f++) {
      const a = new THREE.Vector3().fromBufferAttribute(ico, f * 3), b = new THREE.Vector3().fromBufferAttribute(ico, f * 3 + 1), c = new THREE.Vector3().fromBufferAttribute(ico, f * 3 + 2);
      inv.push(new THREE.Matrix3().set(a.x, b.x, c.x, a.y, b.y, c.y, a.z, b.z, c.z).invert());
    }
    const COMMON = /* glsl */ `
      uniform vec2 uC; uniform float uR; uniform float uWireEdge; uniform float uDayEdge; uniform vec2 uRes;
      const vec2 SWEEP = vec2(-0.7071, -0.7071);
      float wireAmt(vec2 q){ return smoothstep(uWireEdge+0.17, uWireEdge-0.17, dot(q, SWEEP)); }
      float dayAmt(vec2 q){ return smoothstep(uDayEdge+0.14, uDayEdge-0.14, dot(q, SWEEP)); }`;

    mat = ctx.fsMaterial(/* glsl */ `
      precision highp float;
      uniform sampler2D tLights; uniform sampler2D tLand; uniform mat3 uRot; uniform mat3 uIco[20]; uniform float uN;
      uniform float uT; uniform vec2 uSun; uniform float uSunAmt; uniform vec3 uSunDir; uniform vec3 uDaySun;
      uniform float uStarShift; uniform float uStarGain; uniform float uLead; uniform float uRimGain; uniform float uNightAmt; uniform float uCres; uniform float uLightGain;
      varying vec2 vUv;
      ${COMMON} ${GLSL.hash} ${GLSL.noise} ${GLSL.color}
      const float PI = 3.14159265;

      // ---------- sky ----------
      vec3 starLayer(vec2 uv, float scale, float seed, float gain){
        vec2 g = uv*scale; vec2 id = floor(g); vec2 f = fract(g);
        vec3 acc = vec3(0.0);
        vec2 rnd = hash22(id + seed*17.1); float b = hash12(id*1.31 + seed);
        float mag = pow(b, 9.0);                         // few bright, many faint
        vec2 d = f - (0.15 + 0.7*rnd);
        float px = scale/uRes.y;                          // one pixel in cell units
        float core = exp(-dot(d,d)/(px*px*(0.55+2.2*mag)));
        float tw = 0.85 + 0.15*sin(uT*3.0 + b*40.0);
        vec3 tint = mix(vec3(0.75,0.85,1.0), vec3(1.0,0.86,0.70), hash12(id+3.7+seed));
        float I = (0.012 + 0.95*mag)*gain*tw;
        I = max(I - 0.05*(1.0-uStarGain), 0.0)*uStarGain; // brightest stars arrive first
        return tint*core*I;
      }
      vec3 sky(vec2 p){ // p: screen coords, y up, height = 1
        vec2 uv = p + vec2(0.0, -uStarShift);
        vec3 c = starLayer(uv, 22.0, 1.0, 1.0) + starLayer(uv + 3.3, 47.0, 2.0, 0.6) + starLayer(uv + 7.1, 90.0, 3.0, 0.3);
        // two hero stars that lead the fade-in (blue, red)
        vec2 b1 = uv - vec2(-0.008, -0.012), b2 = uv - vec2(0.200, 0.088);
        float px = 1.0/uRes.y; float lead = uLead;
        c += vec3(0.45,0.65,1.0)*exp(-dot(b1,b1)/(px*px*2.6))*2.2*lead + vec3(0.45,0.65,1.0)*exp(-dot(b1,b1)/(px*px*40.0))*0.12*lead;
        c += vec3(1.0,0.36,0.22)*exp(-dot(b2,b2)/(px*px*2.0))*1.5*lead;
        // Milky Way: diagonal band with clumps and dust lanes
        vec2 a = vec2(0.86, 0.50); vec2 q = uv - vec2(0.18, 0.02);
        float along = dot(q, a), across = dot(q, vec2(-a.y, a.x));
        float w = 0.20 + 0.05*sin(along*2.0);
        float band = exp(-across*across/(w*w));
        float clump = fbm(vec2(along*3.2, across*5.5) + 4.0);
        float dust = fbm(vec2(along*5.0 + 9.0, across*11.0)) ; float lanes = smoothstep(0.42, 0.62, dust)*exp(-across*across/(0.10*0.10));
        float fine = fbm(uv*38.0);
        vec3 mw = mix(vec3(0.42,0.44,0.50), vec3(0.62,0.54,0.44), clump) * band * (0.25 + 0.95*clump) * (0.75+0.5*fine) * (1.0 - 0.78*lanes);
        c += mw * 0.042 * smoothstep(0.25, 1.0, uStarGain) * uStarGain;
        c += starLayer(uv + 1.7, 150.0, 5.0, 0.5) * band * 1.2;       // extra star density inside the band
        return c;
      }
      // ---------- clouds ----------
      float cloudD(vec3 p){
        vec3 wq = p*2.2 + vec3(0.0, 0.0, 0.0);
        vec3 warp = vec3(fbm3(wq + 1.7), fbm3(wq + 9.2), fbm3(wq + 5.1)) - 0.5;
        float n = fbm3(p*3.4 + warp*1.9 + 2.0);
        float d1 = fbm3(p*13.0 + warp*3.0);
        float d2 = fbm3(p*47.0 + 11.0);
        float d3 = fbm3(p*190.0 + 3.0);
        float d4 = fbm3(p*760.0 + 5.0);
        float v = n*0.62 + d1*0.26 + d2*0.13 + d3*0.07 + d4*0.04;
        return smoothstep(0.50, 0.70, v);
      }
      float cloudDay(vec3 p){ // broken cumulus decks: big weather systems × fine popcorn cells
        vec3 wq = p*1.9;
        vec3 warp = vec3(fbm3(wq + 1.7), fbm3(wq + 9.2), fbm3(wq + 5.1)) - 0.5;
        float big = fbm3(p*2.6 + warp*2.4 + 2.0);                     // synoptic swirls
        float mid = fbm3(p*11.0 + warp*3.5);
        float c1 = fbm3(p*46.0 + warp*2.0 + 11.0);
        float c2 = fbm3(p*170.0 + 3.0);
        float c3 = fbm3(p*640.0 + 5.0);
        float c4 = fbm3(p*2400.0 + 8.0);
        float cover = smoothstep(0.36, 0.66, big*0.7 + mid*0.3);       // where decks exist at all
        float cells = c1*0.50 + c2*0.28 + c3*0.14 + c4*0.08;
        float solid = smoothstep(0.56, 0.70, big);                     // thick frontal bands
        return clamp(cover*smoothstep(0.44, 0.60, cells + (cover-0.5)*0.20) + solid*0.75*smoothstep(0.35,0.6,cells+0.12), 0.0, 1.0);
      }
      void main(){
        vec2 frag = vec2(vUv.x, 1.0 - vUv.y) * uRes;                 // pixels, y down
        vec2 ps = vec2((vUv.x - 0.5)*uRes.x/uRes.y, vUv.y - 0.5);    // y up
        vec3 col = sky(ps);
        // ---- sun: core + glow + soft diffraction spikes, hidden behind the planet until it clears the limb
        vec2 sd = (frag - uSun)/uRes.y; float sr = length(sd);
        float occl = smoothstep(-0.004, 0.022, length(uSun - uC)/uR - 1.0);
        float ang = atan(sd.y, sd.x);
        float spikes = pow(abs(cos(ang*3.0 + 0.4)), 60.0) + 0.6*pow(abs(cos(ang*2.0 - 0.3)), 90.0) + 0.5*pow(abs(cos(ang*4.0 + 1.1)), 120.0);
        vec3 sunC = vec3(1.0,0.95,0.86)*(exp(-sr*sr/0.00010)*9.0 + exp(-sr/0.020)*1.5 + exp(-sr/0.075)*0.22 + spikes*exp(-sr/0.035)*0.16);
        col += sunC * uSunAmt * occl;

        vec2 q = (frag - uC)/uR; q.y = -q.y; float r = length(q);
        float aa = 1.0/uR;
        float disc = smoothstep(1.0 + aa, 1.0 - aa, r);
        vec2 sun2 = normalize(vec2(0.78, 0.62));
        float toSun = clamp(dot(q/max(r,1e-4), sun2)*0.5 + 0.5, 0.0, 1.0);
        float wAmt = wireAmt(q), dAmt = dayAmt(q);
        // ---- atmosphere halo just outside the limb (night look)
        float haloN = exp(-max(r-1.0,0.0)*uR/2.2) * (1.0-disc);
        vec3 rimBlue = vec3(0.16,0.34,1.0);
        float rimI = pow(toSun, 3.2)*1.25 + 0.012;
        float cres = pow(smoothstep(0.70, 1.0, toSun), 2.0) * uSunAmt * uCres * 0.38;         // after sunrise the limb near the sun thickens and whitens
        float haloW = exp(-max(r-1.0,0.0)*uR/(2.2 + 7.0*cres)) * (1.0-disc);
        col += (rimBlue*rimI*haloN*1.5 + mix(rimBlue, vec3(0.75,0.86,1.0), cres)*haloW*cres*1.4) * uRimGain * (1.0 - wAmt) * uNightAmt;
        // wire globe: faint outer glow
        col += vec3(0.42,0.50,0.66) * exp(-max(r-1.0,0.0)*uR/2.0) * (1.0-disc) * 0.22 * wAmt * (1.0 - dAmt);
        // day: soft blue airglow
        col += vec3(0.20,0.42,0.95) * exp(-max(r-1.0,0.0)*uR/(5.0 + uR*0.004)) * (1.0-disc) * 0.22 * dAmt * smoothstep(-0.5,0.4,dot(q, normalize(uDaySun.xy)));

        if(disc > 0.0){
          float z = sqrt(max(1.0 - r*r, 0.0));
          vec3 nv = vec3(q, z); vec3 nw = uRot * nv;
          float lon = atan(nw.x, nw.z), lat = asin(clamp(nw.y, -1.0, 1.0));
          vec2 uv = vec2(lon/(2.0*PI) + 0.5, lat/PI + 0.5);
          // ================= night Earth =================
          vec3 night = vec3(0.0);
          if(wAmt < 0.999 && uNightAmt > 0.0){
            float cl = cloudD(nw + vec3(0.0, 0.0, uT*0.0008));
            float land = texture2D(tLand, uv).r;
            float dpx = (1.0 - r)*uR;                                                              // distance inside the limb, px
            night = mix(vec3(0.0016,0.0022,0.0036), vec3(0.0026,0.0032,0.0046), land);            // moonless ocean / land
            night = mix(night, vec3(0.0075,0.0092,0.0130), cl*0.8);                                // faint cloud decks
            night *= 0.5 + 0.8*smoothstep(0.0, 0.9, z);
            float Lm = texture2D(tLights, uv, -1.0).r; float Lw = texture2D(tLights, uv, 2.0).r;
            float tw = 0.9 + 0.1*sin(uT*5.0 + hash12(floor(uv*1800.0))*30.0);
            vec3 lights = (vec3(1.0,0.56,0.22)*(pow(Lm, 3.0)*1.25*tw + Lw*Lw*0.10) + vec3(1.0,0.84,0.60)*pow(Lm, 6.0)*1.5) * uLightGain;
            night += lights * (1.0 - 0.8*cl) * smoothstep(0.02, 0.35, z);
            // sunlit crescent (the sun is almost directly behind the planet) + atmosphere seen edge-on
            vec3 sdir = normalize(uSunDir);
            float ndl = dot(nv, normalize(vec3(sun2*length(sdir.xy), sdir.z)));
            float dayC = smoothstep(-0.015, 0.05, ndl);
            vec3 dcol = mix(vec3(0.10,0.22,0.50), vec3(0.80,0.86,0.96), cl*0.7 + 0.25);
            night = mix(night, dcol*1.25, dayC*uSunAmt*uCres*smoothstep(0.6,0.95,toSun));
            float glint = exp(-pow(dot(q/max(r,1e-4), sun2) - 0.86, 2.0)/0.004);                   // low-sun orange catching the cloud tops
            night += vec3(1.0,0.52,0.20)*smoothstep(-0.07,-0.01,ndl)*(1.0-smoothstep(-0.01,0.05,ndl))*glint*0.9*uSunAmt*uCres;
            float line = exp(-dpx/1.7), soft = exp(-dpx/11.0);
            night += (rimBlue*(line*1.5 + soft*0.16)*rimI + mix(rimBlue, vec3(0.80,0.88,1.0), 0.6)*cres*(line*1.2 + exp(-dpx/(5.0+16.0*uCres))*0.9))*uRimGain;
            night *= uNightAmt;
          }
          // ================= wireframe globe =================
          vec3 wire = vec3(0.0);
          if(wAmt > 0.001 && dAmt < 0.999){
            vec3 bw = vec3(0.0);
            for(int i=0;i<20;i++){ vec3 w3 = uIco[i]*nw; if(w3.x >= -1e-4 && w3.y >= -1e-4 && w3.z >= -1e-4){ bw = w3/(w3.x+w3.y+w3.z); } }
            vec3 g = bw*uN; vec3 fw = max(fwidth(g), vec3(1e-5));
            vec3 dl = abs(fract(g + 0.5) - 0.5)/fw;
            float dpx = min(dl.x, min(dl.y, dl.z));
            float lw = 0.50 + uR/3000.0;
            float line = 1.0 - smoothstep(lw - 0.6, lw + 0.6, dpx);
            line *= mix(0.55, 1.0, smoothstep(0.0, 0.5, z));              // lines pile up toward the limb: keep it from clipping
            vec3 fill = vec3(0.0055,0.0072,0.011) * (0.6 + 1.6*pow(1.0-z, 2.0));
            float rimW = pow(1.0 - z, 6.0);
            wire = fill + vec3(0.50,0.58,0.74)*line*0.27 + vec3(0.55,0.64,0.82)*rimW*0.10 + vec3(0.55,0.64,0.82)*exp(-(1.0-r)*uR/1.6)*0.30;
            wire += vec3(0.62,0.70,0.86)*line*exp(-pow((dot(q, SWEEP) - uWireEdge + 0.25)/0.30, 2.0))*step(uWireEdge, 1.4)*0.55;   // lines flare up just behind the wire front
            // golden flare where the daylight front eats the wireframe
            float front = exp(-pow((dot(q, SWEEP) - uDayEdge)/0.30, 2.0)) * step(-1.4, uDayEdge);
            wire += vec3(1.0,0.72,0.36)*line*front*1.6;
          }
          // ================= daylit Earth =================
          vec3 day = vec3(0.0);
          if(dAmt > 0.001){
            vec3 sv = normalize(uDaySun);
            float cl = cloudDay(nw);
            vec3 tv = normalize(sv - nv*dot(sv, nv));                     // sun tangent on the surface (view space)
            float eps = clamp(2.5/uR, 0.0003, 0.010);
            float cl2 = cloudDay(normalize(uRot*(nv + tv*eps)));
            float relief = clamp((cl - cl2)*3.0, -1.0, 1.0);
            float ndl = dot(nv, sv);
            float lit = pow(smoothstep(-0.12, 0.60, ndl), 1.3);
            float land = texture2D(tLand, uv).r;
            float ln = fbm(uv*vec2(260.0,130.0));
            vec3 ocean = mix(vec3(0.004,0.013,0.040), vec3(0.012,0.035,0.090), pow(1.0-z, 2.0));
            vec3 landC = mix(vec3(0.020,0.030,0.016), vec3(0.060,0.050,0.034), ln);
            vec3 surf = mix(ocean, landC, land*0.8);
            vec3 hv = normalize(sv + vec3(0.0,0.0,1.0)); float spec = pow(max(dot(nv, hv), 0.0), 40.0);
            surf += vec3(1.0,0.80,0.58)*spec*0.35*(1.0-land);
            float shade = clamp(0.50 + relief*1.1, 0.0, 1.0);
            float warm = 1.0 - smoothstep(0.05, 0.60, ndl);                                      // low sun → peach cloud tops
            vec3 litC = mix(vec3(0.92,0.84,0.74), vec3(0.95,0.60,0.42), warm*0.85)*0.9;
            vec3 cloudC = mix(vec3(0.055,0.075,0.125), litC, shade);
            day = mix(surf, cloudC, clamp(cl*1.15, 0.0, 1.0)) * lit * 0.82;
            day += vec3(0.0035,0.0055,0.0105)*(1.0-lit);                                          // earthshine keeps the night side off pure black
            float haze = pow(1.0 - z, 4.0);
            day = mix(day, vec3(0.16,0.34,0.80)*lit*0.9 + vec3(0.006,0.012,0.030), haze*0.6);
            day += vec3(0.50,0.68,1.0)*exp(-(1.0-r)*uR/2.2)*(0.10+lit)*0.45;
          }
          vec3 e = mix(night, wire, wAmt);
          // bright seam travelling with the wireframe front
          float seam = exp(-pow((dot(q, SWEEP) - uWireEdge)/0.20, 2.0)) * step(-1.4, uWireEdge) * step(uWireEdge, 1.4);
          e += vec3(0.50,0.60,0.80)*seam*0.012;
          e = mix(e, day, dAmt);
          col = mix(col, e, disc);
        }
        gl_FragColor = vec4(col, 1.0);
      }`, {
      tLights: { value: tLights }, tLand: { value: tLand }, uRot: { value: new THREE.Matrix3() }, uIco: { value: inv }, uN: { value: 8 },
      uC: { value: new THREE.Vector2() }, uR: { value: 1000 }, uRes: { value: new THREE.Vector2(ctx.W, ctx.H) }, uT: { value: 0 },
      uSun: { value: new THREE.Vector2() }, uSunAmt: { value: 0 }, uSunDir: { value: new THREE.Vector3(0.6, 0.6, -0.3) }, uDaySun: { value: new THREE.Vector3(0.35, 0.85, -0.38) },
      uWireEdge: { value: -2 }, uDayEdge: { value: -2 }, uStarShift: { value: 0 }, uStarGain: { value: 0 }, uLead: { value: 0 }, uRimGain: { value: 1 }, uNightAmt: { value: 1 }, uCres: { value: 0 }, uLightGain: { value: 1 },
    });

    // ---- coastlines as instanced screen-space quads ----
    const segs = new Float32Array(coastBuf);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aSeg', new THREE.InstancedBufferAttribute(segs, 4));
    g.instanceCount = segs.length / 4;
    coastMat = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uC: mat.uniforms.uC, uR: mat.uniforms.uR, uRes: mat.uniforms.uRes, uWireEdge: mat.uniforms.uWireEdge, uDayEdge: mat.uniforms.uDayEdge, uRotT: { value: new THREE.Matrix3() }, uWidth: { value: 1.0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aSeg; uniform mat3 uRotT; uniform float uWidth; varying float vAcross; varying float vZ; varying vec2 vQ;
        ${COMMON}
        vec3 ll(vec2 d){ float lo = radians(d.x), la = radians(d.y); return vec3(cos(la)*sin(lo), sin(la), cos(la)*cos(lo)); }
        void main(){
          vec3 a = uRotT*ll(aSeg.xy), b = uRotT*ll(aSeg.zw);
          if(a.z < 0.02 && b.z < 0.02){ gl_Position = vec4(2.0,2.0,2.0,1.0); return; }
          vec2 pa = uC + uR*vec2(a.x, -a.y), pb = uC + uR*vec2(b.x, -b.y);
          vec2 d = pb - pa; float len = max(length(d), 1e-4); vec2 dir = d/len, nrm = vec2(-dir.y, dir.x);
          float hw = uWidth + 1.0;
          float tA = position.x*0.5 + 0.5;
          vec2 p = mix(pa, pb, tA) + dir*position.x*hw*0.5 + nrm*position.y*hw;
          vAcross = position.y*hw; vZ = mix(a.z, b.z, tA); vQ = (p - uC)/uR*vec2(1.0,-1.0);
          gl_Position = vec4(p.x/uRes.x*2.0 - 1.0, 1.0 - p.y/uRes.y*2.0, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uWidth; varying float vAcross; varying float vZ; varying vec2 vQ;
        ${COMMON}
        void main(){
          float a = 1.0 - smoothstep(uWidth - 0.6, uWidth + 0.6, abs(vAcross));
          a *= smoothstep(0.02, 0.22, vZ) * wireAmt(vQ) * (1.0 - dayAmt(vQ));
          float front = exp(-pow((dot(vQ, SWEEP) - uDayEdge)/0.30, 2.0)) * step(-1.4, uDayEdge);
          vec3 c = mix(vec3(0.66,0.72,0.84), vec3(1.0,0.74,0.40)*1.8, clamp(front,0.0,1.0));
          gl_FragColor = vec4(c*0.58, a);
        }`,
    });
    coast = new THREE.Mesh(g, coastMat); coast.frustumCulled = false;
    coastScene = new THREE.Scene(); coastScene.add(coast);
    orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    // ---- typography (DOM) ----
    const mk = (html, css) => { const d = document.createElement('div'); d.innerHTML = html; d.style.cssText = `position:absolute;left:0;width:1920px;text-align:center;color:#f4f4f2;font-family:'Inter',sans-serif;font-weight:400;white-space:nowrap;${css}`; ctx.overlay.appendChild(d); return d; };
    title = mk('Introducing GPT-6.3 Astra', 'top:493px;font-size:79px;line-height:96px;letter-spacing:-1.3px;');
    tag = mk('Everything you are seeing<br>was created by GPT-6.3 Astra', 'top:469px;font-size:55px;line-height:66px;letter-spacing:-0.4px;');
    await document.fonts.load("400 79px 'Inter'");
    // fit measured widths from the reference analysis (title 915 px wide, tag line-2 730 px wide)
    const fit = (el, px, text) => { const c = document.createElement('canvas').getContext('2d'); const fs = parseFloat(el.style.fontSize); c.font = `400 ${fs}px Inter`; const ls = parseFloat(el.style.letterSpacing); const w = c.measureText(text).width + ls * text.length; el.style.fontSize = (fs * px / w).toFixed(2) + 'px'; };
    fit(title, 915, 'Introducing GPT-6.3 Astra'); fit(tag, 730, 'was created by GPT-6.3 Astra');
  },

  update(ctx, t) {
    title.style.opacity = opTitle(t); tag.style.opacity = opTag(t);
  },

  render(ctx, t, target) {
    const u = mat.uniforms; const s = earthState(Math.max(t, 0));
    u.uT.value = t; u.uR.value = s.R; u.uC.value.set(s.cx, s.cy);
    const rot = rotMatrix(s.la, s.lo); u.uRot.value.copy(rot);
    coastMat.uniforms.uRotT.value.copy(rot).transpose();
    // stars: slow drift first, then the camera tilts down hard and the planet rises (rigidly tied to the limb height)
    const top = t < 1.72 ? 1105 : s.cy - s.R;
    const pre = 0.035 * smoothstep(0.1, 0.7, t) + 0.44 * ease.inOutSine(clamp((t - 0.62) / 1.34));
    u.uStarShift.value = pre + (1105 - Math.max(top, 150)) / 1080 * 0.9 + (t > 5 ? (t - 5) * 0.004 : 0);
    u.uStarGain.value = smoothstep(0.42, 1.3, t) * (1 - 0.6 * smoothstep(2.6, 4.0, t)) * (1 - 0.9 * smoothstep(4.8, 6.0, t));
    u.uLightGain.value = smoothstep(2.25, 3.1, t);
    u.uLead.value = smoothstep(0.04, 0.4, t) * (1 - 0.6 * smoothstep(2.6, 4.0, t)) * (1 - 0.9 * smoothstep(4.8, 6.0, t));
    // sun
    const sx = sunXK(t) * ctx.W, sy = sunYK(t) * ctx.H;
    u.uSun.value.set(sx, sy);
    u.uSunAmt.value = smoothstep(5.25, 5.62, t) * (1 - smoothstep(9.6, 10.6, t));
    const dx = sx - s.cx, dy = -(sy - s.cy), dl = Math.hypot(dx, dy) || 1;
    const alpha = tween(t, 5.3, 10.0, 5, 15, ease.inOutSine) * D2R;   // how far the sun has cleared the limb plane
    if (t < 5.0) u.uSunDir.value.set(0.72 * 0.08, 0.62 * 0.08, -1); else u.uSunDir.value.set(dx / dl * Math.sin(alpha), dy / dl * Math.sin(alpha), -Math.cos(alpha));
    u.uSunDir.value.normalize();
    u.uCres.value = smoothstep(7.4, 9.8, t);
    u.uRimGain.value = smoothstep(1.85, 2.5, t);
    u.uNightAmt.value = 1;
    u.uWireEdge.value = t < 9.85 ? -2 : wireEdgeK(t);
    u.uDayEdge.value = t < 21.9 ? -2 : dayEdgeK(t);
    ctx.pass(mat, target);
    if (t > 9.8 && t < 22.35) {
      coastMat.uniforms.uWidth.value = 0.42 + s.R / 2400;
      const r = ctx.renderer, pa = r.autoClear; r.autoClear = false; r.setRenderTarget(target); r.render(coastScene, orthoCam); r.autoClear = pa;
    }
  },

  mblur(t) { return t > 22.05 ? { samples: 8, shutter: 0.6 } : null; },
  post(t) {
    return { bloom: { strength: 0.55 + 0.25 * smoothstep(5.2, 6, t) * (1 - smoothstep(9.5, 10.5, t)), threshold: 0.55, radius: 0.7, knee: 0.3 }, grain: 0.012, vignette: 0.12 };
  },
};
