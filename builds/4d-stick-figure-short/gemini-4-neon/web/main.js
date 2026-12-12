// Three.js 3D-Layered Whiteboard Explainer Engine (1080x1920 @ 30fps, deterministic)
import * as THREE from '../assets/three.module.min.js';
import { createPaperCanvas, SketchPen, Ease, PALETTE } from './sketch.js';
import {
  drawSceneHook,
  drawSceneFriction,
  drawSceneTwist,
  drawSceneSlice,
  drawSceneExamples,
  drawSceneSnowball,
  drawScenePunchline,
  drawTitleCardTexture,
  drawExampleCard1,
  drawExampleCard2,
  buildCaptionChunks,
  drawKineticCaptions,
} from './scenes.js';

const W = 1080;
const H = 1920;
const WORLD_W = 10.8;
const WORLD_H = 19.2;
const FOV = 38;
const CAM_Z = (WORLD_H / 2) / Math.tan(THREE.MathUtils.degToRad(FOV / 2));

// Convert 2D pixel coords (0..1080, 0..1920) -> Three.js world coords at z=0
function pxToWorld(px, py) {
  return [(px - W / 2) / 100, (H / 2 - py) / 100];
}

function makeCanvasTex(cw, ch) {
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return { canvas, ctx, tex };
}

// Create a soft contact shadow texture for floating 3D sketchbook cards
function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(128, 64, 14, 128, 64, 118);
  grad.addColorStop(0, 'rgba(26, 28, 34, 0.22)');
  grad.addColorStop(0.65, 'rgba(26, 28, 34, 0.09)');
  grad.addColorStop(1, 'rgba(26, 28, 34, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

async function init() {
  // Ensure custom Google Fonts are fully loaded before first frame!
  await document.fonts.ready;

  // Load timing.json produced by generate_vo.py
  const resp = await fetch('../audio/timing.json');
  const timing = await resp.json();
  const beatMap = {};
  for (const b of timing.beats) beatMap[b.id] = b;
  const captionChunks = buildCaptionChunks(timing.words);

  // Three.js WebGLRenderer configured for crisp off-white sketchbook fidelity
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(W, H, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0xfaf7f0, 1);
  document.body.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, W / H, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);
  scene.add(camera);

  // --- LAYER 0: Warm Cold-Press Sketchbook Paper Plane (oversized for seamless pans/zooms) ---
  const paperCanvas = createPaperCanvas(1440, 2560);
  const paperTex = new THREE.CanvasTexture(paperCanvas);
  paperTex.colorSpace = THREE.SRGBColorSpace;
  const paperMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(16.2, 28.8),
    new THREE.MeshBasicMaterial({ map: paperTex })
  );
  paperMesh.position.set(0, 0, -1.6);
  scene.add(paperMesh);

  // --- LAYER 1: Subtle Parallax Pencil Sketch Margin Texture (z = -0.65) ---
  const bgSketch = makeCanvasTex(W, H);
  {
    const pen = new SketchPen(bgSketch.ctx, 0);
    // Faint notebook rule ticks along far left margin for subtle 3D depth parallax during pans
    for (let y = 320; y <= 1480; y += 160) {
      pen.line(42, y, 62, y, { color: 'rgba(26,28,34,0.12)', width: 3, seed: 30 + y });
    }
    bgSketch.tex.needsUpdate = true;
  }
  const bgMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W, WORLD_H),
    new THREE.MeshBasicMaterial({ map: bgSketch.tex, transparent: true })
  );
  bgMesh.position.set(0, 0, -0.65);
  scene.add(bgMesh);

  // --- LAYER 2: Hero Stick-Figure Whiteboard Stage Plane (z = 0.0) ---
  const stageGroup = new THREE.Group();
  scene.add(stageGroup);

  const stage = makeCanvasTex(W, H);
  const stageMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD_W, WORLD_H),
    new THREE.MeshBasicMaterial({ map: stage.tex, transparent: true })
  );
  stageMesh.position.set(0, 0, 0);
  stageGroup.add(stageMesh);

  // --- LAYER 3: Actual 3D Floating Sketchbook Cards with Soft Paper Drop-Shadows ---
  const shadowTex = makeShadowTexture();
  function createFloatingCard(cw, ch, worldW, worldH) {
    const group = new THREE.Group();
    const ct = makeCanvasTex(cw, ch);
    const cardMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW, worldH),
      new THREE.MeshBasicMaterial({ map: ct.tex, transparent: true })
    );
    const shadowMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(worldW * 1.09, worldH * 1.12),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadowMesh.position.set(0.14, -0.18, -0.22);
    group.add(shadowMesh);
    group.add(cardMesh);
    group.visible = false;
    stageGroup.add(group);
    return { group, ...ct };
  }

  const titleCard = createFloatingCard(760, 310, 7.0, 2.74);
  const exCard1 = createFloatingCard(760, 310, 7.1, 2.78);
  const exCard2 = createFloatingCard(760, 310, 7.1, 2.78);

  // --- LAYER 4: Camera-Locked Safe-Zone Kinetic Captions HUD ---
  const capDist = 10.0;
  const capWorldH = 2 * capDist * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const capWorldW = capWorldH * (W / H);
  const cap = makeCanvasTex(W, H);
  const capMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(capWorldW, capWorldH),
    new THREE.MeshBasicMaterial({ map: cap.tex, transparent: true, depthTest: false })
  );
  capMesh.position.set(0, 0, -capDist);
  capMesh.renderOrder = 999;
  camera.add(capMesh);

  // Determine active beat index & beat timing
  const beats = timing.beats;
  function getBeatAt(t) {
    for (let i = 0; i < beats.length; i++) {
      const b = beats[i];
      const nextStart = i < beats.length - 1 ? beats[i + 1].start : timing.total_duration + 1;
      if (t < nextStart) return { beat: b, idx: i };
    }
    return { beat: beats[beats.length - 1], idx: beats.length - 1 };
  }

  // Deterministic Camera Choreography (whip-pans, bounce-zooms, micro-shakes, downhill tracking)
  function updateCameraAndTransitions(time, beatIdx, beat) {
    // Gentle organic studio top-down handheld drift
    let camX = Math.sin(time * 0.9) * 0.08;
    let camY = Math.cos(time * 0.7) * 0.06;
    let zoom = 1.0;
    let rotZ = Math.sin(time * 0.55) * 0.004;

    // 1. Mountain slam micro-shake at 1.20s
    if (time >= 1.18 && time <= 1.52) {
      const p = (time - 1.18) / 0.34;
      const decay = (1 - p) * (1 - p);
      camY -= Math.sin(p * Math.PI * 3.5) * 0.16 * decay;
      zoom += 0.03 * Math.sin(p * Math.PI);
    }

    // 2. Friction "10x ENERGY!" punchy bounce-zoom at 4.20s
    if (time >= 4.18 && time <= 5.25) {
      const zIn = Ease.outBack(Ease.seg(time, 4.18, 4.55), 1.4);
      const zOut = Ease.inOutCubic(Ease.seg(time, 4.95, 5.25));
      const amt = zIn * (1 - zOut);
      zoom += 0.08 * amt;
      camX -= 0.45 * amt;
      camY += 0.35 * amt;
    }

    // 3. Lightbulb DING! joyful bounce-zoom at 7.36s
    if (time >= 7.36 && time <= 8.75) {
      const p = Ease.outBack(Ease.seg(time, 7.36, 7.75), 1.5);
      zoom += 0.065 * p;
      camY += 0.25 * p;
    }

    // 4. Mountain SLASH micro-impact kick at 10.02s
    if (time >= 10.0 && time <= 10.35) {
      const p = (time - 10.0) / 0.35;
      const decay = 1 - p;
      camX += Math.sin(p * Math.PI * 4) * 0.18 * decay;
      rotZ += Math.sin(p * Math.PI * 2) * 0.015 * decay;
    }

    // 5. Snowball downhill exhilarating tracking zoom & dynamic tilt (18.45s - 20.65s)
    if (time >= 18.45 && time <= 20.67) {
      const sp = Ease.inOutCubic(Ease.seg(time, 18.45, 20.45));
      zoom += 0.095 * sp;
      camX += 0.42 * sp;
      camY -= 0.38 * sp;
      rotZ -= 0.022 * sp;
    }

    // 6. Victory punchline spring snap at 22.30s
    if (time >= 22.28) {
      const vp = Ease.outBack(Ease.seg(time, 22.28, 22.72), 1.5);
      zoom += 0.05 * (1 - 0.35 * vp);
    }

    // Crisp whip-pan stage entrance slide at start of beats 1..6 (synced to whoosh SFX!)
    let stageX = 0;
    let stageY = 0;
    let stageRotZ = 0;
    if (beatIdx > 0) {
      const dt = time - beat.start;
      if (dt < 0.24) {
        const p = 1 - Ease.outCubic(dt / 0.24);
        const dir = beatIdx % 2 === 1 ? 1 : -1;
        stageX = dir * 2.4 * p;
        stageRotZ = -dir * 0.045 * p;
      }
    }
    // Slight anticipation slide-out in final 0.08s before next beat
    if (beatIdx < beats.length - 1) {
      const nextStart = beats[beatIdx + 1].start;
      const rem = nextStart - time;
      if (rem < 0.09 && rem >= 0) {
        const p = Ease.inQuad(1 - rem / 0.09);
        const dir = (beatIdx + 1) % 2 === 1 ? -1 : 1;
        stageX += dir * 1.4 * p;
      }
    }

    camera.position.set(camX, camY, CAM_Z / zoom);
    camera.rotation.set(0, 0, rotZ);
    stageGroup.position.set(stageX, stageY, 0);
    stageGroup.rotation.set(0, 0, stageRotZ);
  }

  // Update 3D floating cards visibility, textures, and springy 3D orientation
  function updateFloatingCards(time, beatId, boilTick) {
    // 1. Title Card ("THE 2-MINUTE RULE") in Scene 3 (Twist) — positioned cleanly above lightbulb rays!
    if (beatId === 'twist' && time >= 7.42) {
      titleCard.group.visible = true;
      const p = Ease.outBack(Ease.seg(time, 7.42, 7.78), 1.5);
      const [wx, wy] = pxToWorld(505, 428);
      titleCard.group.position.set(wx, wy + (1 - p) * 0.85, 0.52);
      titleCard.group.scale.setScalar(Math.max(0.01, p));
      titleCard.group.rotation.set(
        0.08 * (1 - p) + Math.sin((time - 7.42) * 3) * 0.025,
        -0.28 * (1 - p) + Math.cos((time - 7.42) * 2.5) * 0.04,
        -0.03
      );
      const pen = new SketchPen(titleCard.ctx, boilTick);
      drawTitleCardTexture(pen, time);
      titleCard.tex.needsUpdate = true;
    } else {
      titleCard.group.visible = false;
    }

    // 2. Example Card 1 & Card 2 in Scene 5 (Examples)
    if (beatId === 'examples') {
      // Card 1: "WRITE THE REPORT -> OPEN THE DOC"
      const p1 = Ease.outBack(Ease.seg(time, 12.0, 12.42), 1.4);
      exCard1.group.visible = p1 > 0.01;
      if (exCard1.group.visible) {
        const [wx, wy] = pxToWorld(510, 545);
        exCard1.group.position.set(wx - (1 - p1) * 2.5, wy, 0.45);
        exCard1.group.scale.setScalar(Math.max(0.01, p1));
        exCard1.group.rotation.set(0.03, -0.35 * (1 - p1) - 0.05, -0.022);
        const pen1 = new SketchPen(exCard1.ctx, boilTick);
        drawExampleCard1(pen1, time);
        exCard1.tex.needsUpdate = true;
      }

      // Card 2: "RUN FIVE MILES -> TIE YOUR SHOES"
      const p2 = Ease.outBack(Ease.seg(time, 14.22, 14.62), 1.4);
      exCard2.group.visible = p2 > 0.01;
      if (exCard2.group.visible) {
        const [wx, wy] = pxToWorld(520, 835);
        exCard2.group.position.set(wx + (1 - p2) * 2.5, wy, 0.62);
        exCard2.group.scale.setScalar(Math.max(0.01, p2));
        exCard2.group.rotation.set(-0.02, 0.35 * (1 - p2) + 0.045, 0.018);
        const pen2 = new SketchPen(exCard2.ctx, boilTick);
        drawExampleCard2(pen2, time);
        exCard2.tex.needsUpdate = true;
      }
    } else {
      exCard1.group.visible = false;
      exCard2.group.visible = false;
    }
  }

  // Deterministic frame renderer invoked by Playwright for frame 0..total_frames-1
  window.renderFrame = function (frameIdx) {
    const time = frameIdx / timing.fps;
    // Classic 10 Hz hand-drawn animation line-boil cadence (changes every 3 frames @ 30fps!)
    const boilTick = Math.floor(frameIdx / 3);
    const { beat, idx } = getBeatAt(time);

    // Clear & draw hero whiteboard stage canvas
    stage.ctx.clearRect(0, 0, W, H);
    const pen = new SketchPen(stage.ctx, boilTick);

    switch (beat.id) {
      case 'hook':
        drawSceneHook(pen, time, beat);
        break;
      case 'friction':
        drawSceneFriction(pen, time, beat);
        break;
      case 'twist':
        drawSceneTwist(pen, time, beat);
        break;
      case 'slice':
        drawSceneSlice(pen, time, beat);
        break;
      case 'examples':
        drawSceneExamples(pen, time, beat);
        break;
      case 'snowball':
        drawSceneSnowball(pen, time, beat);
        break;
      case 'punchline':
        drawScenePunchline(pen, time, beat);
        break;
    }
    stage.tex.needsUpdate = true;

    // Update 3D floating cards & camera rig
    updateFloatingCards(time, beat.id, boilTick);
    updateCameraAndTransitions(time, idx, beat);

    // Draw camera-locked safe-zone frame brackets, label, animated red progress bar & kinetic captions
    cap.ctx.clearRect(0, 0, W, H);
    const capPen = new SketchPen(cap.ctx, boilTick);
    capPen.polyline([[86, 268], [86, 232], [122, 232]], { color: 'rgba(26,28,34,0.15)', width: 4, wobble: 0.6, seed: 11 });
    capPen.polyline([[924, 268], [924, 232], [888, 232]], { color: 'rgba(26,28,34,0.15)', width: 4, wobble: 0.6, seed: 12 });
    capPen.polyline([[86, 1502], [86, 1538], [122, 1538]], { color: 'rgba(26,28,34,0.15)', width: 4, wobble: 0.6, seed: 13 });
    capPen.polyline([[924, 1502], [924, 1538], [888, 1538]], { color: 'rgba(26,28,34,0.15)', width: 4, wobble: 0.6, seed: 14 });
    cap.ctx.font = '700 24px "Kalam", cursive';
    cap.ctx.fillStyle = 'rgba(26,28,34,0.28)';
    cap.ctx.fillText('NOTES // 02:00', 108, 264);

    const prog = Math.min(1, time / Math.max(0.01, timing.total_duration));
    const barX0 = 300;
    const barW = 576;
    capPen.line(barX0, 256, barX0 + barW, 256, { color: 'rgba(26, 28, 34, 0.10)', width: 5, wobble: 0.6, seed: 910 });
    if (prog > 0.005) {
      capPen.line(barX0, 256, barX0 + barW * prog, 256, {
        color: PALETTE.accent,
        width: 5.5,
        wobble: 0.8,
        seed: 911,
      });
    }
    drawKineticCaptions(capPen, time, captionChunks);
    cap.tex.needsUpdate = true;

    renderer.render(scene, camera);
    return { frame: frameIdx, time, beat: beat.id };
  };

  window.__TOTAL_FRAMES__ = timing.total_frames;
  window.__READY__ = true;

  // Render frame 0 for immediate visual preview
  window.renderFrame(0);
}

init();
