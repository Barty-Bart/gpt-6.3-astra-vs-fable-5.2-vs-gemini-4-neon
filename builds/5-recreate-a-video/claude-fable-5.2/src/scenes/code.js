import * as THREE from 'three';
import { buildCards } from './code/cards.js';
let mat, texs;
export default {
  msaa: 0,
  async init(ctx) {
    const c = await buildCards();
    texs = [c.dash, c.phone, c.land].map((cv) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; });
    mat = ctx.fsMaterial(`uniform sampler2D t; uniform vec2 s; varying vec2 vUv; void main(){ vec2 uv = (vUv-0.5)*vec2(1920.,1080.)/s+0.5; vec4 c = texture2D(t, uv); if(uv.x<0.||uv.x>1.||uv.y<0.||uv.y>1.) c=vec4(0.); gl_FragColor = vec4(mix(vec3(0.03,0.02,0.05), c.rgb, c.a),1.); }`, { t: { value: null }, s: { value: new THREE.Vector2() } });
  },
  render(ctx, t, target) { const i = Math.round(t * 24) % 3; mat.uniforms.t.value = texs[i]; const im = texs[i].image; const k = i === 1 ? 2 : 1.5; mat.uniforms.s.value.set(im.width / k, im.height / k); ctx.pass(mat, target); },
};
