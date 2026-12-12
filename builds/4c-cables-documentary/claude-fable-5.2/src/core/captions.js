// HTML caption layer that sits on top of the WebGL canvas. All animation is a
// pure function of time: styles are set explicitly every frame.
import * as THREE from 'three';
import { ease, seg, clamp } from './util.js';

export function el(parent, cls, html = '', css = '') {
  const e = document.createElement('div');
  e.className = cls;
  if (html) e.innerHTML = html;
  if (css) e.style.cssText = css;
  parent.appendChild(e);
  return e;
}

// Build a caption out of lines; every word gets its own mask so lines can be
// revealed word-by-word (classic editorial "rise from the baseline").
// Words wrapped in *asterisks* get the accent class.
export function caption(parent, cls, lines, css = '') {
  const root = el(parent, 'cap ' + cls, '', css);
  root._words = [];
  for (const line of [].concat(lines)) {
    const l = el(root, 'line');
    for (const raw of line.split(' ')) {
      const accent = /^\*.*\*$/.test(raw);
      const w = el(l, 'w');
      const i = document.createElement('span');
      i.className = 'wi' + (accent ? ' accent' : '');
      i.textContent = raw.replace(/\*/g, '').replace(/_/g, ' ');
      w.appendChild(i);
      root._words.push(i);
    }
  }
  return root;
}

// reveal at t0 (seconds), optional exit at t1
export function reveal(cap, t, t0, o = {}) {
  const stagger = o.stagger ?? 0.07, dur = o.dur ?? 0.55;
  const out = o.out != null ? seg(t, o.out, o.out + (o.outDur ?? 0.3), ease.inCubic) : 0;
  const ws = cap._words;
  let any = false;
  for (let i = 0; i < ws.length; i++) {
    const p = seg(t, t0 + i * stagger, t0 + i * stagger + dur, ease.outQuart);
    if (p > 0) any = true;
    ws[i].style.transform = `translate3d(0,${((1 - p) * 108).toFixed(2)}%,0)`;
    ws[i].style.opacity = p <= 0 ? 0 : 1;
  }
  cap.style.opacity = any ? (1 - out).toFixed(3) : 0;
  if (o.outShift) cap.style.transform = `translate3d(0,${(-out * o.outShift).toFixed(2)}px,0)`;
}

// simple fade/slide helper
export function fade(e, t, t0, o = {}) {
  const p = seg(t, t0, t0 + (o.dur ?? 0.4), ease.outCubic);
  const out = o.out != null ? seg(t, o.out, o.out + (o.outDur ?? 0.3), ease.inCubic) : 0;
  const dy = (1 - p) * (o.dy ?? 14);
  const dx = (1 - p) * (o.dx ?? 0);
  e.style.opacity = (p * (1 - out) * (o.max ?? 1)).toFixed(3);
  e.style.transform = `translate3d(${dx.toFixed(2)}px,${dy.toFixed(2)}px,0) ${o.extra ?? ''}`;
  return p * (1 - out);
}

const _v = new THREE.Vector3();
// world position -> pixel position (1920x1080 frame)
export function project(x, y, z, camera, W = 1920, H = 1080) {
  _v.set(x, y, z).project(camera);
  return { x: (_v.x * 0.5 + 0.5) * W, y: (1 - (_v.y * 0.5 + 0.5)) * H, behind: _v.z > 1 };
}
export function place(e, p) {
  e.style.left = p.x.toFixed(2) + 'px';
  e.style.top = p.y.toFixed(2) + 'px';
}
export { clamp };

// Callout: a dot on a 3-D anchor, a leader line and a mono tag (+ optional
// italic sub-line). Positioned every frame from the projected anchor.
export function makeCallout(ui, tag, sub, dx, dy, dark = false) {
  const e = el(ui, 'callout' + (dark ? ' on-dark' : ''));
  const ink = dark ? '#efe6d2' : '#23211e';
  e.innerHTML = `<svg width="10" height="10"><line stroke="${ink}" stroke-width="2.5"/><circle r="6" fill="#c8362b"/></svg><div class="tag" style="color:${ink}">${tag}</div><div class="sub" style="color:${dark ? '#d5cdb9' : '#4a4640'}">${sub}</div>`;
  return { e, dx, dy, line: e.querySelector('line'), tag: e.querySelector('.tag'), sub: e.querySelector('.sub') };
}
export function setCallout(c, p, t, t0, t1 = 99) {
  const a = seg(t, t0, t0 + 0.35, ease.outCubic);
  const o = a * (1 - seg(t, t1, t1 + 0.3));
  c.e.style.opacity = o.toFixed(3);
  c.e.style.left = p.x.toFixed(1) + 'px';
  c.e.style.top = p.y.toFixed(1) + 'px';
  c.line.setAttribute('x2', (c.dx * a).toFixed(1));
  c.line.setAttribute('y2', (c.dy * a).toFixed(1));
  const tx = c.dx + (c.dx >= 0 ? 16 : -16), ty = c.dy - 24;
  const hasSub = !!c.sub.textContent;
  [c.tag, c.sub].forEach((n, i) => {
    n.style.left = tx + 'px';
    n.style.top = (ty + i * 40 - (hasSub ? 18 : 0)) + 'px';
    n.style.transform = c.dx >= 0 ? 'none' : 'translateX(-100%)';
    n.style.opacity = seg(t, t0 + 0.18, t0 + 0.45).toFixed(3);
  });
}
