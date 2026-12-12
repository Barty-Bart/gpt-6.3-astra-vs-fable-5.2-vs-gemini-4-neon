// Fully procedural Web Audio sound: engine, cannon, explosions, glass, metal
// crunches, concrete impacts, collapse rumble, horns, UI blips. No samples.
import { clamp } from './util.js';

const MIN_GAP = { glass: 0.045, concrete: 0.04, thud: 0.06, metal: 0.07, explosion: 0.03, splash: 0.12, horn: 0.5, trainhorn: 3 };

export class AudioSys {
  constructor() {
    this.ctx = null; this.muted = false; this.last = {}; this.voices = 0;
    this.lx = 0; this.ly = 0; this.lz = 0; this.rx = 1; this.rz = 0;
    this.rumble = 0;
  }

  /** Must be called from a user gesture. */
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = this.muted ? 0 : 0.85;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5; comp.attack.value = 0.004; comp.release.value = 0.22;
    // glue compressor, then a fast limiter so a city-wide collapse can never clip the output
    const lim = ctx.createDynamicsCompressor();
    lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.08;
    this.master.connect(comp); comp.connect(lim); lim.connect(ctx.destination);
    this.outNode = lim; // final node before the speakers (tests tap this)
    // noise buffers
    const len = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, len, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let acc = 0;
    for (let i = 0; i < len; i++) { const r = Math.random() * 2 - 1; w[i] = r; acc = (acc + 0.02 * r) / 1.02; b[i] = acc * 3.5; }

    // ---- engine: detuned saws + sub square through a low-pass, with a chug LFO
    const eg = this.engGain = ctx.createGain(); eg.gain.value = 0;
    const ef = this.engFilter = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 300; ef.Q.value = 1.2;
    this.engOsc = [];
    for (const [type, mul, g] of [['sawtooth', 1, 0.5], ['sawtooth', 1.507, 0.22], ['square', 0.5, 0.42]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = 45 * mul;
      const og = ctx.createGain(); og.gain.value = g;
      o.connect(og); og.connect(ef); o.start();
      this.engOsc.push({ o, mul });
    }
    const lfo = this.engLfo = ctx.createOscillator(); lfo.frequency.value = 11;
    const lg = ctx.createGain(); lg.gain.value = 0.35;
    const trem = ctx.createGain(); trem.gain.value = 0.7;
    lfo.connect(lg); lg.connect(trem.gain); lfo.start();
    ef.connect(trem); trem.connect(eg); eg.connect(this.master);
    // boost roar + collapse rumble: looping noise beds
    const bed = (buf, type, freq, q) => {
      const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); g.gain.value = 0;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
      return { g, f };
    };
    this.boostBed = bed(this.white, 'bandpass', 700, 0.7);
    this.rumbleBed = bed(this.brown, 'lowpass', 150, 0.5);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.03);
    return this.muted;
  }

  setListener(x, y, z, rx, rz) { this.lx = x; this.ly = y; this.lz = z; this.rx = rx; this.rz = rz; }

  // ---------------------------------------------------------------- primitives
  out(pan) {
    const ctx = this.ctx;
    if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; p.connect(this.master); return p; }
    return this.master;
  }
  noise(t, dur, type, f0, f1, q, gain, dest, attack = 0.003, buf = null) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource(); s.buffer = buf || this.white; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest);
    s.start(t, Math.random() * 1.5); s.stop(t + dur + 0.05);
    this.voices++; s.onended = () => { this.voices--; };
  }
  tone(t, dur, type, f0, f1, gain, dest, attack = 0.003) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.05);
    this.voices++; o.onended = () => { this.voices--; };
  }

  // ---------------------------------------------------------------- positional one-shots
  hit(type, x, y, z, gain = 1) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - (this.last[type] || 0) < (MIN_GAP[type] || 0.04)) return;
    const dx = x - this.lx, dy = y - this.ly, dz = z - this.lz;
    const d = Math.hypot(dx, dy, dz);
    const range = type === 'explosion' ? 70 : (type === 'trainhorn' ? 90 : 34);
    const g = gain / (1 + (d / range) * (d / range));
    if (g < 0.02 || this.voices > 46) return;
    this.last[type] = now;
    const pan = clamp((dx * this.rx + dz * this.rz) / (d + 12), -0.85, 0.85);
    const dest = this.out(pan);
    const t = now + 0.001;
    const R = Math.random;
    switch (type) {
      case 'glass': {
        this.noise(t, 0.22 + R() * 0.12, 'highpass', 2600 + R() * 1500, 6500, 0.7, 0.34 * g, dest);
        for (let i = 0; i < 4; i++) this.tone(t + R() * 0.09, 0.07 + R() * 0.16, 'sine', 2300 + R() * 4600, 1800 + R() * 3000, 0.075 * g, dest, 0.001);
        break;
      }
      case 'concrete': {
        this.noise(t, 0.3 + R() * 0.2, 'lowpass', 1100 + R() * 500, 140, 0.8, 0.6 * g, dest, 0.004);
        this.tone(t, 0.2, 'sine', 95 + R() * 30, 42, 0.5 * g, dest);
        break;
      }
      case 'thud': {
        this.tone(t, 0.14, 'sine', 120 + R() * 40, 48, 0.5 * g, dest);
        this.noise(t, 0.1, 'lowpass', 500, 120, 0.7, 0.3 * g, dest);
        break;
      }
      case 'metal': {
        const f = 170 + R() * 260;
        for (const [m, a, dur] of [[1, 0.2, 0.32], [1.48, 0.15, 0.26], [2.63, 0.11, 0.2], [3.91, 0.07, 0.14], [5.27, 0.05, 0.1]])
          this.tone(t, dur * (0.8 + R() * 0.5), m > 2 ? 'square' : 'triangle', f * m, f * m * 0.94, a * g, dest, 0.001);
        this.noise(t, 0.09, 'bandpass', 2800 + R() * 1500, 1200, 1.2, 0.42 * g, dest, 0.001);
        this.noise(t, 0.25, 'lowpass', 700, 150, 0.8, 0.3 * g, dest);
        break;
      }
      case 'explosion': {
        this.noise(t, 1.25, 'lowpass', 3000, 70, 0.6, 1.0 * g, dest, 0.004);
        this.noise(t + 0.03, 0.45, 'bandpass', 1400, 300, 0.8, 0.5 * g, dest, 0.01);
        this.tone(t, 0.75, 'sine', 100, 26, 1.0 * g, dest, 0.004);
        this.noise(t + 0.1, 1.8, 'lowpass', 220, 50, 0.5, 0.55 * g, dest, 0.15, this.brown);
        break;
      }
      case 'splash': {
        this.noise(t, 0.5, 'bandpass', 900 + R() * 500, 2400, 0.9, 0.35 * g, dest, 0.04);
        break;
      }
      case 'horn': {
        const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1900; f.connect(dest);
        const p = R() < 0.5 ? 1 : 1.12;
        this.tone(t, 0.36, 'square', 392 * p, 392 * p, 0.12 * g, f, 0.01); this.tone(t, 0.36, 'square', 494 * p, 494 * p, 0.1 * g, f, 0.01);
        break;
      }
      case 'trainhorn': {
        const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1300; f.connect(dest);
        for (const fr of [220, 277, 330]) this.tone(t, 1.3, 'sawtooth', fr, fr * 0.97, 0.11 * g, f, 0.06);
        break;
      }
    }
  }

  // ---------------------------------------------------------------- non-positional
  ui(type) {
    const ctx = this.ctx;
    if (!ctx || this.muted || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.001, d = this.master;
    switch (type) {
      case 'cannon':
        this.noise(t, 0.3, 'lowpass', 3400, 260, 0.7, 0.75, d); this.tone(t, 0.24, 'triangle', 170, 42, 0.8, d); this.noise(t, 0.05, 'highpass', 3000, 6000, 0.7, 0.22, d, 0.001);
        break;
      case 'ballfire':
        this.tone(t, 0.5, 'sine', 95, 30, 1.0, d); this.noise(t, 0.55, 'lowpass', 1500, 90, 0.7, 0.85, d);
        this.tone(t, 0.3, 'square', 240, 60, 0.18, d);
        break;
      case 'slam':
        this.noise(t, 0.35, 'bandpass', 500, 2600, 0.8, 0.45, d, 0.12);
        break;
      case 'land':
        this.tone(t, 0.45, 'sine', 80, 28, 1.0, d); this.noise(t, 0.5, 'lowpass', 900, 80, 0.7, 0.7, d);
        this.tone(t, 0.2, 'triangle', 300, 90, 0.2, d);
        break;
      case 'combo':
        this.tone(t, 0.09, 'triangle', 620, 930, 0.16, d, 0.004); this.tone(t + 0.07, 0.13, 'triangle', 930, 1240, 0.14, d, 0.004);
        break;
      case 'down':
        for (let i = 0; i < 3; i++) this.tone(t + i * 0.09, 0.22, 'triangle', [392, 523, 784][i], [392, 523, 784][i], 0.15, d, 0.006);
        break;
      case 'tick':
        this.tone(t, 0.06, 'square', 880, 880, 0.07, d, 0.002);
        break;
      case 'end':
        for (let i = 0; i < 4; i++) this.tone(t + i * 0.13, 0.4, 'sawtooth', [523, 415, 330, 262][i], [523, 415, 330, 262][i] * 0.98, 0.1, d, 0.01);
        break;
      case 'click':
        this.tone(t, 0.05, 'triangle', 700, 500, 0.1, d, 0.002);
        break;
      case 'empty':
        this.tone(t, 0.07, 'square', 140, 110, 0.07, d, 0.002);
        break;
    }
  }

  /** Continuous beds. speed 0..1, throttle 0..1 */
  update(dt, speed, throttle, boosting, active) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const f = 40 + speed * 92 + throttle * 12 + (boosting ? 26 : 0);
    for (const e of this.engOsc) e.o.frequency.setTargetAtTime(f * e.mul, t, 0.06);
    this.engLfo.frequency.setTargetAtTime(8 + speed * 22, t, 0.1);
    this.engFilter.frequency.setTargetAtTime(240 + speed * 700 + throttle * 420 + (boosting ? 600 : 0), t, 0.08);
    this.engGain.gain.setTargetAtTime(active ? 0.07 + throttle * 0.05 + speed * 0.03 : 0, t, 0.1);
    this.boostBed.g.gain.setTargetAtTime(boosting ? 0.3 : 0, t, 0.07);
    this.boostBed.f.frequency.setTargetAtTime(600 + speed * 900, t, 0.1);
    this.rumble = Math.max(0, this.rumble - dt * 0.9);
    this.rumbleBed.g.gain.setTargetAtTime(active ? Math.min(0.75, this.rumble * 0.75) : 0, t, 0.09);
    this.rumbleBed.f.frequency.setTargetAtTime(110 + Math.min(1, this.rumble) * 160, t, 0.1);
  }
  addRumble(a) { this.rumble = Math.min(1.3, this.rumble + a); }
}
