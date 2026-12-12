// WHALE (53.8 → 68.15): golden-hour ocean skim → humpback breach → splash engulfs lens → whale's back in
// churned foam, blow → plunge underwater → engraved-illustration whale with HUD read-outs → tilt down past a
// second whale (wipe to the watercolor reef is done by the engine).
import * as THREE from 'three';
import { clamp, lerp, smoothstep, ease, track, splineTrack, noise1, fbm1 } from '../core/util.js';
import { createSky, createOcean, waveHeight } from './whale/sea.js';
import { loadWhale, makeFish } from './whale/creature.js';
import { createSpray } from './whale/spray.js';
import { createIllus } from './whale/illus.js';
import { createHud } from './whale/hud.js';
import { createPlunge } from './whale/plunge.js';
import { DEG, T_UNDER, VFOV, L, B, SUN } from './whale/consts.js';

// ---------------- surface camera choreography ----------------
const camZ = splineTrack([[53.0, [63.5]], [53.3, [59]], [54.0, [48.5]], [54.7, [38]], [55.4, [27.5]], [56.0, [20.5]], [56.6, [15.5]], [57.5, [11.6]], [58.5, [10.4]], [59.2, [10.1]], [60.0, [9.2]], [60.6, [7.6]], [61.0, [5.8]], [61.3, [4.8]]]);
const camX = splineTrack([[53.0, [-0.6]], [55.4, [-0.5]], [57.5, [-0.4]], [58.6, [-0.3]], [59.6, [0.0]], [60.4, [0.9]], [61.0, [2.1]], [61.3, [2.6]]]);
const camY = splineTrack([[53.0, [1.25]], [54.5, [1.15]], [55.6, [1.0]], [56.6, [0.85]], [57.6, [0.9]], [58.3, [1.0]], [59.0, [0.9]], [60.0, [0.95]], [60.8, [0.85]], [61.0, [0.55]], [61.12, [0.0]], [61.3, [-1.6]]]);
// horizon height on screen (fraction from top) → pitch
const horizonY = track([[53.0, 0.10], [53.3, 0.12, ease.linear], [53.8, 0.17, ease.linear], [54.0, 0.18, ease.linear], [54.25, 0.25, ease.linear], [54.5, 0.33, ease.linear], [54.75, 0.40, ease.linear],
  [55.0, 0.43, ease.linear], [55.25, 0.45, ease.linear], [55.5, 0.48, ease.linear], [55.75, 0.55, ease.linear], [56.0, 0.62, ease.linear], [56.25, 0.67, ease.linear], [56.5, 0.75, ease.linear],
  [56.75, 0.80, ease.linear], [57.0, 0.82, ease.linear], [57.25, 0.86, ease.linear], [57.5, 0.84, ease.linear], [57.75, 0.76, ease.linear], [58.0, 0.66, ease.linear], [58.25, 0.62, ease.linear],
  [58.5, 0.60, ease.linear], [58.75, 0.56, ease.linear], [59.0, 0.53, ease.linear], [59.25, 0.50, ease.linear], [59.5, 0.46, ease.linear], [59.75, 0.50, ease.linear], [60.0, 0.57, ease.linear],
  [60.25, 0.62, ease.linear], [60.5, 0.65, ease.linear], [60.75, 0.70, ease.linear], [61.0, 0.66, ease.linear], [61.3, 0.5, ease.linear]]);
const camYaw = track([[53.0, 1.5], [55.4, 0.5], [57.0, -1.0], [58.2, 1.0], [59.2, 5.0], [60.0, 9.0], [60.8, 12.0], [61.3, 14.0]]); // degrees, + = toward the left
const camRoll = track([[53.0, -6.5], [53.8, -5.2, ease.linear], [54.35, -1.0, ease.outQuad], [54.8, 0.3], [57.0, 0.0], [58.3, 1.0], [59.5, -2.0], [60.2, -3.5], [60.8, -7], [61.2, -13]]);
// smooth the piecewise-linear horizon track a little (average of neighbours)
const horizonS = (t) => (horizonY(t - 0.06) + 2 * horizonY(t) + horizonY(t + 0.06)) / 4;

let S = null; // everything created in init

function setSurfaceCamera(cam, t) {
  const sh = 0.035 * fbm1(t * 1.7 + 3.0) , sv = 0.03 * fbm1(t * 2.1 + 9.0);
  cam.fov = VFOV; cam.near = 0.05; cam.far = 9000; cam.updateProjectionMatrix();
  const cx = camX(t)[0] + sh, cz = camZ(t)[0];
  // ride the swell: camera height is relative to the local (slightly averaged) water level
  const wh = (waveHeight(cx, cz, t) * 2 + waveHeight(cx, cz - 2.5, t) + waveHeight(cx, cz + 1.5, t)) / 4;
  const follow = 1 - smoothstep(61.0, 61.15, t);
  cam.position.set(cx, camY(t)[0] + sv + wh * 0.85 * follow, cz);
  const pitch = Math.atan((horizonS(t) - 0.5) * 2 * Math.tan((VFOV / 2) * DEG));
  cam.rotation.order = 'YXZ';
  cam.rotation.set(pitch + 0.004 * fbm1(t * 2.7), camYaw(t) * DEG + 0.004 * fbm1(t * 2.3 + 5), camRoll(t) * DEG + 0.006 * fbm1(t * 1.9 + 7));
  cam.updateMatrixWorld(true);
}

export default {
  msaa: 4,
  async init(ctx) {
    const shared = { uSunDir: { value: SUN }, uTime: { value: 0 }, uWaveT: { value: 0 }, uChop: { value: 0 } };
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(VFOV, ctx.W / ctx.H, 0.05, 9000);
    const sky = createSky(ctx, shared); scene.add(sky.mesh);
    const ocean = createOcean(ctx, shared); scene.add(ocean.mesh);
    S = { shared, scene, cam, sky, ocean };
    S.whale = await loadWhale(ctx, shared); scene.add(S.whale.root);
    S.fish = makeFish(ctx, shared); scene.add(S.fish.root);
    S.spray = createSpray(ctx, shared, S.whale); scene.add(S.spray.mesh);
    S.plunge = createPlunge(ctx);
    S.illus = await createIllus(ctx, S.whale);
    S.hud = createHud(ctx);
    S.tmpRT = ctx.makeRT(ctx.W, ctx.H, { samples: 4, depth: true });
  },

  update(ctx, t, frame) {
    S.hud.update(t, S.illus);
  },

  render(ctx, t, target) {
    const r = ctx.renderer;
    if (t < T_UNDER) {
      const { shared, scene, cam, ocean, sky } = S;
      shared.uTime.value = t; shared.uWaveT.value = t;
      setSurfaceCamera(cam, t);
      // churn: calm → violent after the whale lands
      shared.uChop.value = smoothstep(57.5, 58.1, t) * (1 - 0.45 * smoothstep(59.0, 60.5, t));
      ocean.mat.uniforms.uCenter.value.set(cam.position.x, cam.position.z);
      ocean.mat.uniforms.uFoamT.value = t;
      ocean.mat.uniforms.uCodeTint.value = 1 - smoothstep(53.55, 54.05, t);
      const f = ocean.mat.uniforms.uFoam.value;
      // foam ring where the whale punches through, then the big landing patch, then the wake around its back
      f[0].set(B.x, B.z, lerp(1.5, 5.5, smoothstep(55.3, 57.2, t)), smoothstep(55.3, 55.7, t) * (1 - smoothstep(58.5, 59.5, t)));
      f[1].set(-3.5, 2.5, lerp(4, 30, ease.outCubic(clamp((t - 57.45) / 1.3))), smoothstep(57.45, 57.75, t));
      f[2].set(S.whale.pos.x, S.whale.pos.z, 9, smoothstep(59.0, 59.6, t) * 0.0);
      sky.mat.uniforms.uInvVP.value.copy(cam.projectionMatrix).invert().premultiply(cam.matrixWorld);
      sky.mat.uniforms.uCamPos.value.copy(cam.position);
      S.whale.poseSurface(t);
      S.fish.update(t);
      S.spray.update(t, cam);
      const needPlunge = t > 58.0;
      const tgt = needPlunge ? S.tmpRT : target;
      r.setRenderTarget(tgt); r.setClearColor(0x000000, 1); r.clear();
      r.render(scene, cam);
      if (needPlunge) S.plunge.render(ctx, t, S.tmpRT, target, cam);
    } else {
      S.illus.render(ctx, t, S.tmpRT);
      S.plunge.renderReveal(ctx, t, S.tmpRT, target);
    }
  },

  mblur(t) {
    if (t < 55.6) return { samples: 8, shutter: 0.55 };
    if (t < T_UNDER) return { samples: 6, shutter: 0.5 };
    if (t > 66.7) return { samples: 8, shutter: 0.6 };
    return { samples: 3, shutter: 0.4 };
  },
  post(t) {
    if (t < T_UNDER) return { tonemap: 'none', bloom: { strength: 0.26, threshold: 1.0, radius: 0.7, knee: 0.35 }, vignette: 0.28, grain: 0.03, contrast: 1.04, saturation: 1.02 };
    return { tonemap: 'none', bloom: { strength: 0.12, threshold: 0.85, radius: 0.6 }, vignette: 0.2, grain: 0.035 };
  },
};
