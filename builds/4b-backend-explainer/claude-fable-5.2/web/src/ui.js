// Kinetic typography + HUD, drawn as crisp DOM text over the WebGL canvas.
// Like the 3D world, every style is a pure function of time (no CSS transitions).
import * as THREE from 'three';
import { clamp, lerp, prog, ease } from './util.js';

const el = (tag, cls, parent, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  if (parent) parent.appendChild(e);
  return e;
};

export function buildUI(root, TL, anchors) {
  const ev = TL.ev;

  // ------------------------------------------------------------------ captions
  // lines: array of lines; each line = array of [text, class]; optional `at` delays a line
  const CAPS = [
    { cls: 'title', t0: -0.6, t1: ev.title2 - 0.05, kicker: ['', 'Systems design'],
      lines: [{ w: [['How a ', ''], ['modern', '']] }, { w: [['backend ', 'serif acc'], ['works', '']] }],
      sub: 'One click, traced end to end.' },
    { t0: ev.title2 + 0.12, t1: ev.dns_arrive - 0.12, kicker: ['', 'The next 200 ms'], lines: [{ w: [['Follow ', ''], ['one click', 'acc']] }] },
    { t0: ev.dns_arrive + 0.02, t1: ev.dns_leave + 0.32, kicker: ['01', 'DNS'], lines: [{ w: [['Finds ', ''], ['the ', ''], ['address', 'acc']] }] },
    { t0: ev.cdn_arrive - 0.12, t1: ev.cdn_leave + 0.3, kicker: ['02', 'CDN edge'], lines: [{ w: [['Static ', ''], ['files, ', ''], ['from ', ''], ['nearby', 'acc']] }] },
    { t0: ev.lb_arrive - 0.22, t1: ev.lb_leave + 0.62, kicker: ['03', 'Load balancer'], lines: [{ w: [['Picks ', ''], ['a ', ''], ['healthy ', 'good'], ['server', '']] }] },
    { t0: ev.api_arrive - 0.02, t1: ev.q1_leave - 0.06, kicker: ['04', 'API server'], lines: [{ w: [['Runs ', ''], ['your ', ''], ['logic', 'acc']] }] },
    { t0: ev.q1_leave + 0.04, t1: ev.hit - 0.1, kicker: ['05', 'Cache'], lines: [{ w: [['Checks ', ''], ['the ', ''], ['cache ', ''], ['first', 'acc']] }] },
    { t0: ev.hit - 0.02, t1: ev.miss - 0.14, kicker: ['05', 'Cache'], lines: [{ w: [['A hit: ', ''], ['one ', 'good'], ['millisecond', 'good']] }] },
    { t0: ev.miss - 0.04, t1: ev.db_found - 0.12, kicker: ['06', 'Database'], lines: [{ w: [['A miss ', ''], ['goes ', ''], ['to ', ''], ['the ', ''], ['database', 'acc']] }] },
    { t0: ev.db_found - 0.02, t1: ev.job_emit - 0.1, kicker: ['06', 'Database'], lines: [{ w: [['The ', ''], ['source ', ''], ['of ', ''], ['truth', 'acc']] }] },
    { t0: ev.job_emit, t1: ev.resp_leave - 0.14, kicker: ['07', 'Queue + worker'], lines: [{ w: [['Slow ', ''], ['jobs ', ''], ['wait ', 'acc'], ['in ', 'acc'], ['a ', 'acc'], ['queue', 'acc']] }] },
    { t0: ev.resp_leave - 0.04, t1: ev.screen_update - 0.1, kicker: ['', 'Response'], lines: [{ w: [['The ', ''], ['response ', ''], ['races ', 'good'], ['back', 'good']] }] },
    { t0: ev.screen_update, t1: ev.outro - 0.2, kicker: ['', 'Done'], lines: [{ w: [['Your ', ''], ['screen ', ''], ['updates', 'good']] }] },
    { cls: 'outro', t0: ev.outro, t1: 1e9, kicker: ['', 'How a modern backend works'],
      lines: [{ w: [['Many ', ''], ['layers.', '']] }, { at: ev.outro2, w: [['Each ', ''], ['with ', ''], ['one ', 'acc'], ['job.', 'acc']] }] },
  ];
  const STEP = 0.07;
  for (const c of CAPS) {
    c.el = el('div', 'cap ' + (c.cls || ''), root);
    c.kEl = el('div', 'kicker', c.el, '<i></i>' + (c.kicker[0] ? `<b>${c.kicker[0]}</b>` : '') + `<span>${c.kicker[1]}</span>`);
    c.bar = c.kEl.querySelector('i');
    const head = el('div', 'head', c.el);
    c.words = [];
    let n = 0;
    for (const ln of c.lines) {
      const le = el('span', 'line', head);
      if (ln.at !== undefined) n = 0;
      for (const [txt, cls] of ln.w) {
        const w = el('span', 'w ' + cls, le); w.textContent = txt;
        c.words.push({ e: w, t: (ln.at !== undefined ? ln.at : c.t0 + 0.06) + n * STEP }); n++;
      }
    }
    if (c.sub) { c.subEl = el('div', 'sub', c.el, c.sub); }
  }

  // ------------------------------------------------------------------ request timer
  const timer = el('div', '', root); timer.id = 'timer';
  const tLab = el('div', 'lab', timer, 'Request time');
  const tVal = el('div', 'val', timer, '0<span>ms</span>');
  const tBar = el('i', '', el('div', 'bar', timer));
  const MS = [[ev.click, 0], [ev.dns_arrive, 4], [ev.dns_resolve, 22], [ev.dns_leave, 24], [ev.cdn_arrive, 31], [ev.cdn_leave, 36],
    [ev.lb_arrive, 42], [ev.lb_leave, 43], [ev.api_arrive, 48], [ev.q1_leave, 55], [ev.q1_arrive, 56], [ev.hit, 57], [ev.q1_back, 58],
    [ev.q2_arrive, 60], [ev.miss, 61], [ev.db_arrive, 64], [ev.db_found, 112], [ev.db_back, 116], [ev.resp_leave, 128],
    [ev.resp_arrive, 192], [ev.screen_update, 200]];
  const msAt = (t) => {
    if (t <= MS[0][0]) return 0;
    for (let i = 1; i < MS.length; i++) if (t < MS[i][0]) return lerp(MS[i - 1][1], MS[i][1], prog(t, MS[i - 1][0], MS[i][0]));
    return 200;
  };

  // ------------------------------------------------------------------ callout tags
  const A = anchors;
  const TAGS = [
    { html: 'shop.example <em>→</em> 104.18.2.1', cls: '', t0: ev.dns_resolve, t1: ev.dns_leave + 0.45, a: A.dns },
    { html: 'served from the edge', cls: 'good', t0: ev.cdn_files + 0.1, t1: ev.cdn_leave + 0.15, a: A.cdn },
    { html: 'down', cls: 'warn', t0: ev.lb_arrive + 0.15, t1: ev.api_arrive + 0.5, a: A.srvA },
    { html: 'healthy', cls: 'good', t0: ev.lb_pick, t1: ev.api_arrive + 0.5, a: A.srvB },
    { html: 'HIT <em>·</em> 1 ms', cls: 'good', t0: ev.hit, t1: ev.q2_arrive - 0.1, a: A.cache },
    { html: 'MISS', cls: 'warn', t0: ev.miss, t1: ev.db_arrive + 0.25, a: A.cache },
    { html: 'query <em>·</em> 48 ms', cls: '', t0: ev.db_arrive + 0.3, t1: ev.db_back - 0.1, a: A.db },
    { html: 'saved for next time', cls: 'good', t0: ev.cache_fill + 0.05, t1: ev.job_belt - 0.1, a: A.cacheLow },
    { html: 'receipt email', cls: '', t0: ev.job_label, t1: ev.resp_leave - 0.1, a: A.job },
    { html: 'done later', cls: 'good', t0: ev.work1 + 0.5, t1: ev.resp_leave + 0.2, a: A.worker },
  ];
  for (const g of TAGS) g.el = el('div', 'tag ' + g.cls, root, g.html);

  const v = new THREE.Vector3();
  const setT = (e, s) => { e.style.transform = s; };

  function update(t, camera) {
    // captions
    for (const c of CAPS) {
      const on = t >= c.t0 - 0.02 && t < c.t1 + 0.02;
      c.el.style.display = on ? 'block' : 'none';
      if (!on) continue;
      const out = ease.in(prog(t, c.t1 - 0.2, c.t1));
      const kin = ease.outExpo(prog(t, c.t0, c.t0 + 0.5));
      c.kEl.style.opacity = kin * (1 - out);
      setT(c.kEl, `translate3d(${(1 - kin) * -22}px, ${-out * 12}px, 0)`);
      if (c.bar) setT(c.bar, `scaleX(${ease.outExpo(prog(t, c.t0 + 0.05, c.t0 + 0.7))})`);
      for (const w of c.words) {
        const p = ease.outExpo(prog(t, w.t, w.t + 0.55));
        w.e.style.opacity = clamp(p * 2.5) * (1 - out);
        setT(w.e, `translate3d(0, ${(1 - p) * 108 - out * 22}%, 0)`);
      }
      if (c.subEl) {
        const p = ease.outExpo(prog(t, c.t0 + 0.45, c.t0 + 1.1));
        c.subEl.style.opacity = p * (1 - out);
        setT(c.subEl, `translate3d(0, ${(1 - p) * 18 - out * 10}px, 0)`);
      }
    }
    // timer
    const tin = ease.outExpo(prog(t, ev.title2 + 0.1, ev.title2 + 0.8));
    const tout = ease.in(prog(t, ev.outro - 0.3, ev.outro - 0.05));
    timer.style.opacity = tin * (1 - tout);
    setT(timer, `translate3d(${(1 - tin) * 30}px, ${-tout * 14}px, 0)`);
    const ms = msAt(t), done = t >= ev.screen_update;
    tVal.firstChild.nodeValue = String(Math.round(ms));
    tVal.style.color = done ? 'var(--sage)' : 'var(--ink)';
    tLab.textContent = done ? 'Request · done' : 'Request time';
    tBar.style.background = done ? 'var(--sage)' : 'var(--terra)';
    setT(tBar, `scaleX(${ms / 200})`);
    const pop = done ? 1 + 0.08 * Math.exp(-(t - ev.screen_update) * 7) : 1;
    tVal.style.transform = `scale(${pop})`; tVal.style.transformOrigin = '100% 50%';

    // tags
    for (const g of TAGS) {
      const on = t >= g.t0 && t < g.t1;
      g.el.style.display = on ? 'flex' : 'none';
      if (!on) continue;
      v.copy(typeof g.a === 'function' ? g.a() : g.a).project(camera);
      const x = (v.x * 0.5 + 0.5) * 1920, y = (1 - (v.y * 0.5 + 0.5)) * 1080;
      const p = ease.outBack(prog(t, g.t0, g.t0 + 0.32), 2.2);
      const o = 1 - ease.in(prog(t, g.t1 - 0.18, g.t1));
      g.el.style.opacity = clamp(prog(t, g.t0, g.t0 + 0.12)) * o;
      setT(g.el, `translate3d(${x.toFixed(2)}px, ${(y - (1 - o) * 14).toFixed(2)}px, 0) translate(-50%, -100%) translateY(-14px) scale(${lerp(0.5, 1, p)})`);
    }
  }
  return { update };
}
