// Entry point. Builds the five scenes and exposes window.renderFrame(n):
// a pure function of the frame index (no clocks, no unseeded randomness).
import * as THREE from 'three';
import timeline from '../build/timeline.json';
import { Pipeline } from './core/pipeline.js';
import { ease, seg } from './core/util.js';
import { createHook } from './scenes/s1_hook.js';
import { createScale } from './scenes/s2_scale.js';
import { createCable } from './scenes/s3_cable.js';
import { createDanger } from './scenes/s4_danger.js';
import { createTakeaway } from './scenes/s5_takeaway.js';

const W = 1920, H = 1080;
const params = new URLSearchParams(location.search);

// Mirror of the "sheet" transition in pipeline.js so HTML captions stay glued
// to their own sheet of paper (same edge line, same slide offsets).
function sheetGeom(dir, p) {
  const asp = W / H;
  let nx = dir[0] + -dir[1] * 0.1, ny = dir[1] + dir[0] * 0.1;
  const nl = Math.hypot(nx, ny); nx /= nl; ny /= nl;
  const ext = 0.5 * (Math.abs(nx) * asp + Math.abs(ny)) + 0.02;
  const edge = -ext + (2 * ext + 0.12) * p;
  const rect = [[-asp / 2, -0.5], [asp / 2, -0.5], [asp / 2, 0.5], [-asp / 2, 0.5]];
  const clipHalf = (sign) => {
    const out = [];
    for (let i = 0; i < 4; i++) {
      const a = rect[i], b = rect[(i + 1) % 4];
      const da = sign * (a[0] * nx + a[1] * ny - edge), db = sign * (b[0] * nx + b[1] * ny - edge);
      if (da <= 0) out.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) { const k = da / (da - db); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
    }
    return out.map(([x, y]) => [(x / asp + 0.5) * W, (0.5 - y) * H]);
  };
  const kB = (1 - p) * 0.22, kA = p * 0.05;
  return {
    B: { poly: clipHalf(1), off: [(-nx / asp) * kB * W, ny * kB * H] },
    A: { poly: clipHalf(-1), off: [(nx / asp) * kA * W, -ny * kA * H] },
  };
}

async function init() {
  await document.fonts.load('640 100px "Fraunces"');
  await document.fonts.load('italic 480 100px "Fraunces"');
  await document.fonts.load('500 20px "Plex Mono"');
  await document.fonts.load('600 20px "Plex Mono"');
  await document.fonts.load('400 20px "Plex Mono"');
  await document.fonts.ready;

  const canvas = document.getElementById('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1);
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.autoClear = false;
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  window.__gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';

  const pipeline = new Pipeline(renderer, W, H, Number(params.get('ss') || 2));
  const overlay = document.getElementById('overlay');
  const makers = { hook: createHook, scale: createScale, cable: createCable, danger: createDanger, takeaway: createTakeaway };
  const only = params.get('only');
  const scenes = timeline.scenes.map((s, i) => {
    const ui = document.createElement('div');
    ui.className = 'scene-ui';
    overlay.appendChild(ui);
    // cue times local to this scene
    const cue = Object.fromEntries(Object.entries(timeline.cues).map(([k, v]) => [k, v - s.start]));
    const ctx = { renderer, W, H, ui, cue, dur: s.end - s.start, timeline, index: i };
    const sc = only && only !== s.id ? { scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(), update() {} } : makers[s.id](ctx);
    return { ...s, ui, sc };
  });

  const trs = timeline.transitions.map((t) => ({ ...t, a: t.at - t.dur / 2, b: t.at + t.dur / 2 }));
  const trEase = { sheet: ease.inOutCubic, zoom: ease.inOutSine, zoomout: ease.inOutSine, fade: ease.inOutSine };

  window.renderFrame = (n) => {
    const T = n / timeline.fps;
    // which scenes are on screen?
    let idx = scenes.findIndex((s) => T < s.end);
    if (idx < 0) idx = scenes.length - 1;
    let A = scenes[idx], B = null, tr = null;
    for (let i = 0; i < trs.length; i++) {
      if (T >= trs[i].a && T < trs[i].b) { A = scenes[i]; B = scenes[i + 1]; tr = trs[i]; }
    }
    const pe = tr ? trEase[tr.type](seg(T, tr.a, tr.b)) : 0;
    const sg = tr && tr.type === 'sheet' ? sheetGeom(tr.dir, pe) : null;
    for (const s of scenes) {
      const on = s === A || s === B;
      s.ui.style.display = on ? 'block' : 'none';
      if (!on) continue;
      // captions take part in the transition: they are clipped to / move with
      // their own sheet of paper, or dissolve with a zoom / fade.
      let o = 1, clip = 'none', tf = 'none', filter = 'none';
      if (tr) {
        const isA = s === A;
        if (tr.type === 'sheet') {
          const g = isA ? sg.A : sg.B;
          clip = g.poly.length ? `polygon(${g.poly.map(([x, y]) => `${(x - g.off[0]).toFixed(1)}px ${(y - g.off[1]).toFixed(1)}px`).join(',')})` : 'polygon(0 0,0 0,0 0)';
          tf = `translate(${g.off[0].toFixed(2)}px,${g.off[1].toFixed(2)}px)`;
        } else if (tr.type === 'zoom') {
          const x = seg(pe, 0.25, 0.75), sm = x * x * (3 - 2 * x);
          o = isA ? 1 - sm : sm;
          if (isA) tf = `scale(${(1 / (1 - 0.3 * pe * pe)).toFixed(4)})`;
          filter = `blur(${(Math.sin(pe * Math.PI) * 10).toFixed(2)}px)`;
        } else if (tr.type === 'zoomout') {
          const x = seg(pe, 0.2, 0.7), sm = x * x * (3 - 2 * x);
          o = isA ? 1 - sm : sm;
          if (!isA) tf = `scale(${(1 / (1 - 0.22 * (1 - pe) * (1 - pe))).toFixed(4)})`;
          filter = `blur(${(Math.sin(pe * Math.PI) * 10).toFixed(2)}px)`;
        } else {
          o = isA ? 1 - pe : pe;
        }
      }
      s.ui.style.opacity = o.toFixed(3);
      s.ui.style.clipPath = clip;
      s.ui.style.transform = tf;
      s.ui.style.filter = filter;
      s.sc.update(T - s.start, T);
    }
    pipeline.renderScene(0, A.sc);
    if (B) pipeline.renderScene(1, B.sc);
    const fadeIn = seg(T, 0, 0.35, ease.outCubic);
    const fadeOut = 1 - seg(T, timeline.duration - 0.4, timeline.duration - 0.02, ease.inQuad);
    pipeline.compose({
      transition: tr ? { type: tr.type, p: pe, dir: tr.dir } : null,
      frame: n,
      fade: Math.min(fadeIn, fadeOut),
      bloom: 1,
    });
    overlay.style.opacity = Math.min(fadeIn, fadeOut).toFixed(3);
    renderer.getContext().flush();
    return true;
  };

  window.__timeline = timeline;
  window.__ready = true;
  if (params.get('t')) window.renderFrame(Math.round(parseFloat(params.get('t')) * timeline.fps));
}
init().catch((e) => { console.error(e.stack || e); });
