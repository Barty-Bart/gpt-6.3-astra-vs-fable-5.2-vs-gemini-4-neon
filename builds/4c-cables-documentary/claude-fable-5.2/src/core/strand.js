// Glowing fibre strands for the map and the globe: every cable is a thin tube
// whose vertices carry (distance along cable, total length, reveal start,
// reveal duration, phase). One shared shader draws the reveal "head" and the
// travelling light pulses in HDR so the bloom pass makes them glow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { glow } from './util.js';

export function strandMaterial(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 },
      uBase: { value: glow(o.base ?? '#f0a63a', o.baseK ?? 1.35) },
      uHot: { value: glow(o.hot ?? '#ffd995', o.hotK ?? 6) },
      uSpeed: { value: o.speed ?? 3 }, uSpacing: { value: o.spacing ?? 6 }, uPulseLen: { value: o.pulseLen ?? 0.55 },
      uGain: { value: 1 }, uPulseGain: { value: 1 }, uHeadLen: { value: o.headLen ?? 0.5 },
    },
    vertexShader: /* glsl */ `
      attribute float aS; attribute vec4 aInfo;
      varying float vS; varying vec4 vInfo;
      void main(){ vS = aS; vInfo = aInfo; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uT, uSpeed, uSpacing, uPulseLen, uGain, uPulseGain, uHeadLen;
      uniform vec3 uBase, uHot;
      varying float vS; varying vec4 vInfo;
      void main(){
        float len = vInfo.x, t0 = vInfo.y, dur = vInfo.z, ph = vInfo.w;
        float p = clamp((uT - t0) / dur, 0.0, 1.0);
        p = 1.0 - pow(1.0 - p, 2.2);                 // ease-out reveal
        float headS = p * len;
        if (vS > headS || p <= 0.0) discard;
        float f = fract((vS - uT * uSpeed) / uSpacing + ph);
        float pulse = smoothstep(1.0 - uPulseLen / uSpacing, 1.0, f);
        pulse *= pulse * uPulseGain * smoothstep(t0 + dur * 0.6, t0 + dur + 0.6, uT);
        float head = (1.0 - step(1.0, p)) * smoothstep(headS - uHeadLen, headS, vS);
        float settle = 1.0 + 1.2 * (1.0 - smoothstep(t0 + dur, t0 + dur + 0.9, uT)) * step(1.0, p); // brief afterglow
        vec3 c = uBase * settle + uHot * max(pulse, head);
        gl_FragColor = vec4(c * uGain, 1.0);
      }`,
  });
}

// lines: [{ pts: THREE.Vector3[], s0, len, t0, dur, phase }]
export function strandGeometry(lines, radius = 0.03, radial = 6) {
  const geos = [];
  for (const l of lines) {
    if (l.pts.length < 2) continue;
    const curve = new THREE.CatmullRomCurve3(l.pts, false, 'centripetal');
    const segLen = curve.getLength();
    const g = new THREE.TubeGeometry(curve, Math.max(8, Math.ceil(l.pts.length * 1.5)), radius, radial, false);
    const n = g.attributes.position.count;
    const aS = new Float32Array(n), aInfo = new Float32Array(n * 4);
    const uv = g.attributes.uv;
    for (let i = 0; i < n; i++) {
      aS[i] = l.s0 + uv.getX(i) * segLen;
      aInfo[i * 4] = l.len; aInfo[i * 4 + 1] = l.t0; aInfo[i * 4 + 2] = l.dur; aInfo[i * 4 + 3] = l.phase;
    }
    g.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
    g.setAttribute('aInfo', new THREE.BufferAttribute(aInfo, 4));
    g.deleteAttribute('normal'); g.deleteAttribute('uv');
    geos.push(g);
  }
  return mergeGeometries(geos, false);
}

export function polylineLength(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += pts[i].distanceTo(pts[i - 1]);
  return s;
}
