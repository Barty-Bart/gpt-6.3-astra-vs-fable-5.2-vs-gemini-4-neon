// DOM heads-up display.
const $ = (id) => document.getElementById(id);

export const fmtMoney = (m) => (m >= 1000 ? `$${(m / 1000).toFixed(2)}B` : `$${m.toFixed(1)}M`);
export const fmtTime = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class Hud {
  constructor(G) {
    this.G = G;
    this.el = {};
    for (const id of ['hud', 'destPct', 'destBar', 'dmg', 'timer', 'modeBtn', 'fps', 'qual', 'camBtn', 'muteBtn', 'combo', 'comboX', 'comboSub', 'comboBar',
      'cannonBar', 'ballBar', 'boostBar', 'mBall', 'mBoost', 'mCannon', 'speed', 'pHelp', 'toasts', 'cross', 'start', 'results', 'paused', 'loading',
      'resPct', 'resDmg', 'resCombo', 'resRank', 'err']) this.el[id] = $(id);
    this.cache = {};
    this.acc = 0;
    this.lastMult = 1;
    this.helpT = 14;
  }
  set(id, prop, v) {
    const k = id + prop;
    if (this.cache[k] === v) return;
    this.cache[k] = v;
    if (prop === 'text') this.el[id].textContent = v; else if (prop === 'w') this.el[id].style.width = v; else this.el[id].classList.toggle(prop, v);
  }
  toast(text, extra = '') {
    const d = document.createElement('div');
    d.className = 'toast';
    d.textContent = text;
    if (extra) { const e = document.createElement('em'); e.textContent = extra; d.appendChild(e); }
    const box = this.el.toasts;
    box.appendChild(d);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    setTimeout(() => d.remove(), 3300);
  }
  crosshair(x, y, firing) {
    const c = this.el.cross;
    c.style.transform = `translate(${x}px, ${y}px)`;
    c.classList.toggle('fire', firing);
  }
  showPlay(on) {
    this.el.hud.classList.toggle('on', on);
    this.el.cross.style.display = on ? 'block' : 'none';
  }
  update(dt) {
    const G = this.G, sc = G.score, v = G.vehicle, w = G.weapons;
    // fast-changing bits every frame
    this.set('cannonBar', 'w', `${Math.round(Math.max(0, Math.min(1, 1 - w.shellCd / 0.36)) * 100)}%`);
    this.set('ballBar', 'w', `${Math.round(w.ballReady * 100)}%`);
    this.set('boostBar', 'w', `${Math.round(v.boost * 100)}%`);
    this.set('mBall', 'ready', w.ballReady >= 1);
    this.set('mBoost', 'ready', v.boost > 0.12);
    this.set('combo', 'on', sc.mult > 1 || sc.chain > 3);
    this.set('comboBar', 'w', `${Math.round(Math.max(0, sc.comboT / G.COMBO_TIME) * 100)}%`);
    if (sc.mult !== this.lastMult) {
      this.set('comboX', 'text', `x${sc.mult}`);
      if (sc.mult > this.lastMult) { const e = this.el.comboX; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
      this.lastMult = sc.mult;
    }
    if (this.helpT > 0 && G.state === 'play') { this.helpT -= dt; if (this.helpT <= 0) this.el.pHelp.classList.add('dim'); }
    this.acc += dt;
    if (this.acc < 0.1) return;
    this.acc = 0;
    const pct = G.destruction * 100;
    this.set('destPct', 'text', `${pct.toFixed(1)}%`);
    this.set('destBar', 'w', `${pct.toFixed(1)}%`);
    this.set('dmg', 'text', fmtMoney(sc.damage));
    this.set('timer', 'text', G.mode === 'timed' ? fmtTime(G.timeLeft) : fmtTime(G.elapsed));
    this.set('timer', 'warn', G.mode === 'timed' && G.timeLeft <= 10 && G.state === 'play');
    this.set('modeBtn', 'text', G.mode === 'timed' ? 'Timed run · T' : 'Free roam · T');
    this.set('fps', 'text', String(Math.round(G.fps)));
    this.set('qual', 'text', G.qualityName);
    this.set('comboSub', 'text', `Combo · ${sc.chain} hits`);
    this.set('speed', 'text', `${Math.round(v.speed * 3.6)} KM/H${v.grounded ? '' : (v.slamming ? ' · SLAM!' : ' · AIRBORNE — TAP SPACE TO SLAM')}`);
    this.set('muteBtn', 'text', G.audio.muted ? 'Sound off · M' : 'Sound on · M');
    this.set('camBtn', 'text', G.camMode === 0 ? 'Chase cam · C' : 'Wide cam · C');
  }
  results(pct, dmg, combo, timeLeft = 0) {
    document.getElementById('resTitle').textContent = timeLeft > 0.5 ? `City levelled with ${fmtTime(timeLeft)} to spare` : "Time's up — demolition report";
    this.el.resPct.textContent = `${pct.toFixed(1)}%`;
    this.el.resDmg.textContent = fmtMoney(dmg);
    this.el.resCombo.textContent = `x${combo}`;
    const rank = pct >= 85 ? 'S' : pct >= 65 ? 'A' : pct >= 45 ? 'B' : pct >= 25 ? 'C' : 'D';
    this.el.resRank.textContent = rank;
    this.el.toasts.replaceChildren(); // keep the report clear of leftover banners
    this.el.results.classList.remove('hide');
  }
}
