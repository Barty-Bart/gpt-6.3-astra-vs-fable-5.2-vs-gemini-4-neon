// PORT (22.7 → 31.15): dive through sunset cumulus → container terminal revealed from above → golden-hour
// flyover along the quay cranes → x-ray scan turns the world into a blue hologram → prompt pill types the
// contracts query → the hologram dissolves into a cloud of contract documents; two conflicting clauses are linked.
import * as THREE from 'three';
import { clamp, lerp, smoothstep, ease, track, splineTrack, tween, noise1 } from '../core/util.js';
import { buildWorld, SUN_DIR } from './port/world.js';
import { makeBackground, makeCloudDive } from './port/sky.js';
import { makeCards } from './port/cards.js';
import { makePill } from './port/ui.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
let world, bgMat, cloudMat, cam, scene, U, cards, pill;

// ------------------------------------------------------------------ choreography
const T_REVEAL = 24.12;            // first glimpse of the port through the cloud rift
const T_XRAY0 = 26.96, T_XRAY1 = 27.80;
const T_CARDS = 28.85;             // document cloud starts to appear

// camera: position spline + heading (deg from +X toward +Z) + pitch + roll
const camPos = splineTrack([
  [23.9, [-1740, 2500, -560]], [24.3, [-1620, 1700, -510]], [24.6, [-1470, 1080, -450]], [24.85, [-1260, 640, -395]], [25.05, [-1090, 430, -345]],
  [25.3, [-930, 270, -292]], [25.6, [-838, 152, -233]], [26.0, [-775, 70, -166]], [26.5, [-715, 38, -100]], [27.0, [-665, 24.5, -66]],
  [27.5, [-617, 19, -52]], [28.2, [-550, 17.5, -45]], [28.8, [-492, 19, -42]], [29.4, [-455, 21, -39]], [30.2, [-435, 22, -37]], [31.7, [-425, 22, -36]],
]);
const camYaw = track([[23.9, 25], [26.0, 25, ease.linear], [26.6, 22, ease.inOutSine], [27.1, 14, ease.inOutSine], [27.6, 9, ease.inOutSine], [28.45, 7, ease.inOutSine], [28.8, 20, ease.inQuad], [29.25, 78, ease.outCubic], [31.7, 86, ease.outSine]]);
const camPitch = track([[23.9, -80], [24.3, -74, ease.linear], [24.5, -66, ease.inOutSine], [24.67, -50, ease.inOutSine], [24.83, -33, ease.inOutSine], [25.05, -26, ease.outSine], [25.46, -20, ease.inOutSine],
  [25.96, -12.5, ease.inOutSine], [26.5, -7, ease.inOutSine], [27.0, -3, ease.inOutSine], [27.5, -0.5, ease.inOutSine], [28.2, -1.5, ease.inOutSine], [28.8, -4, ease.inOutSine], [29.3, -9, ease.inOutSine], [31.7, -10, ease.inOutSine]]);
const camRoll = track([[23.9, 6], [24.6, 3, ease.inOutSine], [25.1, -3.5, ease.inOutSine], [25.8, -1.5, ease.inOutSine], [26.6, 1.5, ease.inOutSine], [27.3, -1, ease.inOutSine], [28.3, 0.5, ease.inOutSine], [29.0, -3, ease.inOutSine], [29.6, 0, ease.inOutSine]]);
const camFov = track([[23.9, 50], [25.0, 54, ease.inOutSine], [26.2, 58, ease.inOutSine], [28.5, 60, ease.inOutSine]]);
const cloudZoom = track([[22.0, -7.2], [22.5, -5.3, ease.linear], [22.75, -4.17, ease.linear], [23.04, -2.75, ease.linear], [23.29, -0.85, ease.linear], [23.46, -0.1, ease.linear], [23.7, 0.6, ease.linear], [24.0, 1.1, ease.outQuad], [25.0, 2.2, ease.linear]]);

// x-ray scan front: distance (m) ahead of the camera along the travel direction
const frontAhead = track([[26.9, -40], [27.0, 10, ease.outQuad], [27.12, 62, ease.linear], [27.29, 135, ease.linear], [27.46, 360, ease.inQuad], [27.58, 900, ease.inQuad], [27.8, 9000, ease.inQuad]]);
const xrSky = track([[27.25, 0], [27.55, 0.35, ease.inQuad], [27.85, 1, ease.inOutSine]]);

function placeCamera(t) {
  const p = camPos(t), yaw = (camYaw(t) * Math.PI) / 180, pitch = (camPitch(t) * Math.PI) / 180, roll = (camRoll(t) * Math.PI) / 180;
  // gentle handheld / drone drift
  const j = smoothstep(24.6, 25.4, t) * (1 - smoothstep(28.8, 29.6, t));
  const y2 = yaw + j * 0.006 * noise1(t * 1.3 + 3), p2 = pitch + j * 0.005 * noise1(t * 1.7 + 9);
  cam.position.set(p[0], p[1] + j * 0.4 * noise1(t * 1.1), p[2]);
  const dir = V3(Math.cos(p2) * Math.cos(y2), Math.sin(p2), Math.cos(p2) * Math.sin(y2));
  cam.up.set(0, 1, 0);
  cam.lookAt(cam.position.clone().add(dir));
  cam.rotateZ(roll);
  cam.fov = camFov(t); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  return { yaw: y2, dir };
}

export default {
  msaa: 4,
  async init(ctx) {
    U = {
      uCam: { value: V3(0, 0, 0) }, uCamRot: { value: new THREE.Matrix3() }, uTanY: { value: 0.5 }, uSun: { value: SUN_DIR.clone() }, uTime: { value: 0 },
      uSunCol: { value: V3(2.9, 1.7, 0.85) }, uSkyAmb: { value: V3(0.26, 0.32, 0.45) }, uGroundAmb: { value: V3(0.13, 0.115, 0.11) },
      uFogCool: { value: V3(0.30, 0.31, 0.36) }, uFogWarm: { value: V3(0.86, 0.60, 0.34) }, uFogK: { value: 0.0002 },
      uFrontO: { value: V3(0, 0, 0) }, uFrontD: { value: V3(1, 0, 0) }, uFront: { value: -1e6 }, uFlashLen: { value: 45 }, uXrAll: { value: 0 }, uXrSky: { value: 0 },
      uXFill: { value: V3(0.0045, 0.014, 0.032) }, uXEdge: { value: V3(0.26, 0.50, 0.86) }, uXFog: { value: V3(0.003, 0.010, 0.024) }, uXFogK: { value: 0.0022 },
      uDissolve: { value: 0 }, uXGain: { value: 1 },
    };
    world = buildWorld(U);
    scene = new THREE.Scene(); scene.add(world.group);
    cam = new THREE.PerspectiveCamera(55, ctx.W / ctx.H, 2, 40000);
    bgMat = makeBackground(ctx, U);
    cloudMat = makeCloudDive(ctx);
    cards = makeCards(ctx);
    pill = makePill(ctx);
  },

  update(ctx, t, frame) { pill.update(t, frame); },

  render(ctx, t, target) {
    const r = ctx.renderer;
    // ---------------- 3D port (real + x-ray) ----------------
    const showPort = t >= T_REVEAL - 0.1 && t < 30.4;
    if (showPort) {
      const { dir } = placeCamera(t);
      U.uCam.value.copy(cam.position); U.uCamRot.value.setFromMatrix4(cam.matrixWorld); U.uTanY.value = Math.tan((cam.fov * Math.PI) / 360); U.uTime.value = t;
      const fd = V3(dir.x, 0, dir.z).normalize();
      // the scan front is a vertical plane sweeping forward from the camera
      const fo = camPos(Math.min(t, 27.5));
      U.uFrontO.value.set(fo[0], 0, fo[2]); U.uFrontD.value.copy(V3(Math.cos(0.26), 0, Math.sin(0.26)));
      U.uFront.value = t < 26.9 ? -1e6 : frontAhead(t) + (camPos(t)[0] - fo[0]);
      U.uXrAll.value = t >= T_XRAY1 ? 1 : 0;
      U.uXrSky.value = xrSky(t);
      U.uFlashLen.value = lerp(22, 60, smoothstep(27.0, 27.6, t));
      U.uDissolve.value = smoothstep(T_CARDS, 30.25, t);
      // haze thins out as we come down out of the cloud layer
      U.uFogK.value = lerp(0.00050, 0.00019, smoothstep(24.3, 25.4, t));
      world.updateTrucks(t);
      for (const n of world.names) n.material.opacity = 0.55 * (1 - smoothstep(27.0, 27.5, t));
      ctx.pass(bgMat, target);
      const pa = r.autoClear; r.autoClear = false; r.setRenderTarget(target); r.clearDepth(); r.render(scene, cam); r.autoClear = pa;
    }
    // ---------------- cloud dive / parting clouds ----------------
    if (t < 24.95) {
      const u = cloudMat.uniforms;
      u.uZoom.value = cloudZoom(t) - 0.6;
      u.uT.value = t; u.uRot.value = 0.30 + (t - 22.7) * 0.16;
      u.uDrift.value.set(41.3, 17.7);
      u.uTilt.value = 0.8 * (1 - smoothstep(22.3, 23.05, t));
      u.uDusk.value = 1 - smoothstep(22.55, 23.1, t);
      u.uFog.value = smoothstep(23.36, 23.86, t);
      u.uOpen.value = t < T_REVEAL ? 0 : track([[T_REVEAL, 0.02], [24.25, 0.78, ease.outQuad], [24.5, 1.22, ease.linear], [24.75, 2.0, ease.inQuad], [24.92, 2.9, ease.linear]])(t);
      u.uWallA.value = 1;
      ctx.pass(cloudMat, target, !showPort);
    }
    // ---------------- contract document cloud ----------------
    if (t >= T_CARDS - 0.2) cards.render(ctx, t, target, t < 30.4);
  },

  mblur(t) {
    if (t < 24.2) return { samples: 12, shutter: 0.32 };
    if (t < 27.9) return { samples: 7, shutter: 0.5 };
    if (t < 29.6) return { samples: 7, shutter: 0.7 };
    if (t > 30.75) return { samples: 10, shutter: 0.8 };
    return { samples: 4, shutter: 0.5 };
  },

  post(t) {
    const x = smoothstep(T_XRAY0 + 0.1, T_XRAY1, t);          // 0 = golden hour grade, 1 = hologram grade
    const haze = 1 - smoothstep(24.2, 25.2, t);
    return {
      tonemap: 'acesfast', exposure: lerp(0.86, 1.0, x),
      bloom: { strength: lerp(0.30, 0.42, x) + 0.35 * smoothstep(27.0, 27.3, t) * (1 - smoothstep(27.5, 27.9, t)), threshold: lerp(1.0, 0.7, x), radius: 0.7, knee: 0.5 },
      vignette: lerp(0.28, 0.5, x), vignetteSoft: 1.0, grain: 0.03, contrast: lerp(1.05, 1.08, x), saturation: lerp(1.08, 1.0, x),
      lift: t < 25.2 ? [0.07 * haze, 0.06 * haze, 0.065 * haze] : [0, 0, 0],
    };
  },
};
