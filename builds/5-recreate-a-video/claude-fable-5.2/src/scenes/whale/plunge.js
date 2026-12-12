import * as THREE from 'three';
export function createPlunge(ctx) {
  const copy = ctx.fsMaterial(`uniform sampler2D tSrc; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tSrc, vUv); }`, { tSrc: { value: null } });
  return {
    render(ctx, t, src, dst) { copy.uniforms.tSrc.value = src.texture; ctx.pass(copy, dst); },
    renderReveal(ctx, t, src, dst) { copy.uniforms.tSrc.value = src.texture; ctx.pass(copy, dst); },
  };
}
