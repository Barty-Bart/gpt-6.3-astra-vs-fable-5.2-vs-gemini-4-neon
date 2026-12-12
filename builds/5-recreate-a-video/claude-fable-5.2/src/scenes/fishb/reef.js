// placeholder, replaced below
let mat;
export async function initReef(ctx) { mat = ctx.fsMaterial(`varying vec2 vUv; void main(){ gl_FragColor = vec4(0.01,0.08,0.25,1.0); }`); }
export function renderReef(ctx, t, target) { ctx.pass(mat, target); }
export function reefPost(t) { return { bloom: { strength: 0.4, threshold: 0.8, radius: 0.6 }, vignette: 0.3, grain: 0.03 }; }
