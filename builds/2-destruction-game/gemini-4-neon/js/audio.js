// Procedural Web Audio API synthesizer for demolition soundscape (zero external audio files)
(function () {
  class DemolitionAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.noiseBuffer = null;
      this.muted = false;
      this.initialized = false;

      // Continuous engine nodes
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineFilter = null;
      this.engineGain = null;
      this.boostGain = null;

      // Throttle timestamps to prevent audio clipping on huge collapses
      this.lastGlassTime = 0;
      this.lastCrunchTime = 0;
      this.lastRumbleTime = 0;
      this.lastExplosionTime = 0;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      try {
        this.ctx = new AudioCtx();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.72;

        // Soft limiter / compressor so massive skyscraper collapses stay punchy without distorting
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.knee.value = 18;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.18;

        this.master.connect(comp);
        comp.connect(this.ctx.destination);

        // Pre-generate 2 seconds of white noise buffer
        const sr = this.ctx.sampleRate;
        this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        this._setupEngine();
        this.initialized = true;
      } catch (e) {
        // Headless or audio-restricted environment: fail silently
        this.initialized = false;
      }
    }

    _setupEngine() {
      const ctx = this.ctx;
      const now = ctx.currentTime;

      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0.05;

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 140;
      this.engineFilter.Q.value = 2.4;

      this.engineOsc1 = ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 38;

      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 76;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.master);

      this.engineOsc1.start(now);
      this.engineOsc2.start(now);

      // Boost jet roar loop
      const boostNoise = ctx.createBufferSource();
      boostNoise.buffer = this.noiseBuffer;
      boostNoise.loop = true;

      const boostFilter = ctx.createBiquadFilter();
      boostFilter.type = 'bandpass';
      boostFilter.frequency.value = 260;
      boostFilter.Q.value = 0.9;

      this.boostGain = ctx.createGain();
      this.boostGain.gain.value = 0.0;

      boostNoise.connect(boostFilter);
      boostFilter.connect(this.boostGain);
      this.boostGain.connect(this.master);
      boostNoise.start(now);
    }

    setMuted(m) {
      this.muted = !!m;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.03);
      }
      return this.muted;
    }

    toggleMute() {
      return this.setMuted(!this.muted);
    }

    updateEngine(speedRatio, isBoosting, active) {
      if (!this.initialized || !this.ctx || !this.engineOsc1) return;
      const now = this.ctx.currentTime;
      const clamped = Math.min(1.5, Math.max(0, speedRatio));
      const baseFreq = active ? 34 + clamped * 44 + (isBoosting ? 24 : 0) : 28;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.06);
      this.engineFilter.frequency.setTargetAtTime(110 + clamped * 240 + (isBoosting ? 220 : 0), now, 0.06);
      this.engineGain.gain.setTargetAtTime(active ? 0.055 + clamped * 0.065 : 0.015, now, 0.08);
      if (this.boostGain) {
        this.boostGain.gain.setTargetAtTime(isBoosting && active ? 0.16 : 0.0, now, 0.05);
      }
    }

    playCannon(heavy) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Sub punch
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(heavy ? 120 : 155, now);
      osc.frequency.exponentialRampToValueAtTime(28, now + (heavy ? 0.38 : 0.24));
      gain.gain.setValueAtTime(heavy ? 0.72 : 0.52, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.42 : 0.28));
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.45);

      // Blast crack
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.setValueAtTime(heavy ? 520 : 780, now);
      flt.frequency.exponentialRampToValueAtTime(120, now + 0.25);
      flt.Q.value = 0.8;

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.55 : 0.38, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.master);
      src.start(now);
      src.stop(now + 0.3);
    }

    playExplosion(intensity) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (now - this.lastExplosionTime < 0.045) return;
      this.lastExplosionTime = now;

      const mag = Math.min(1.5, Math.max(0.35, intensity || 1.0));

      // Deep seismic boom
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(95 * mag, now);
      osc.frequency.exponentialRampToValueAtTime(19, now + 0.55 * mag);
      g.gain.setValueAtTime(0.65 * Math.min(1, mag), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.62 * mag);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.65 * mag);

      // Fiery noise roar
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1100, now);
      flt.frequency.exponentialRampToValueAtTime(90, now + 0.72 * mag);

      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.52 * Math.min(1, mag), now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.75 * mag);

      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.master);
      src.start(now);
      src.stop(now + 0.8 * mag);
    }

    playGlassShatter(intensity) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (now - this.lastGlassTime < 0.055) return;
      this.lastGlassTime = now;

      const mag = Math.min(1.2, Math.max(0.3, intensity || 0.7));

      // Shimmering crystalline pings
      for (let i = 0; i < 4; i++) {
        const t = now + i * 0.018 + Math.random() * 0.015;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2200 + Math.random() * 3400, t);
        osc.frequency.exponentialRampToValueAtTime(1100 + Math.random() * 900, t + 0.09);
        g.gain.setValueAtTime(0.11 * mag, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.12);
      }

      // High-passed crisp shatter burst
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'highpass';
      flt.frequency.value = 3400;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.24 * mag, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.master);
      src.start(now);
      src.stop(now + 0.24);
    }

    playConcreteCollapse(massFactor) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (now - this.lastRumbleTime < 0.09) return;
      this.lastRumbleTime = now;

      const mag = Math.min(1.4, Math.max(0.35, massFactor || 0.9));

      // Heavy low rolling concrete rumble
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(260 + mag * 140, now);
      flt.frequency.exponentialRampToValueAtTime(65, now + 0.85 * mag);
      flt.Q.value = 1.6;

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(0.45 * Math.min(1.1, mag), now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.95 * mag);

      src.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      src.start(now);
      src.stop(now + 1.0 * mag);

      // Heavy thud impact
      const osc = ctx.createOscillator();
      const og = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(72, now);
      osc.frequency.exponentialRampToValueAtTime(22, now + 0.28);
      og.gain.setValueAtTime(0.36 * Math.min(1, mag), now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
      osc.connect(og);
      og.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.34);
    }

    playMetalCrunch(intensity) {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      if (now - this.lastCrunchTime < 0.06) return;
      this.lastCrunchTime = now;

      const mag = Math.min(1.2, Math.max(0.3, intensity || 0.7));

      // Resonant metallic clang
      const freqs = [220, 347, 518];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = idx === 0 ? 'sawtooth' : 'square';
        osc.frequency.setValueAtTime(f * (0.9 + Math.random() * 0.2), now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.16);
        g.gain.setValueAtTime(0.09 * mag, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.2);
      });

      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const flt = ctx.createBiquadFilter();
      flt.type = 'bandpass';
      flt.frequency.value = 1100;
      flt.Q.value = 2.0;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.24 * mag, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(flt);
      flt.connect(ng);
      ng.connect(this.master);
      src.start(now);
      src.stop(now + 0.18);
    }

    playBoostSlam() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(65, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.45);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

      const flt = ctx.createBiquadFilter();
      flt.type = 'lowpass';
      flt.frequency.value = 480;

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.5);
    }

    playStructuralGroan() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      // Bending steel beams + concrete shear stress groan
      [62, 93, 146].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const flt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * (idx === 1 ? 0.62 : 0.78), now + 1.15);
        flt.type = 'bandpass';
        flt.frequency.setValueAtTime(freq * 2.4, now);
        flt.Q.value = 5.5;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.085, now + 0.14);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
        osc.connect(flt);
        flt.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 1.3);
      });
    }

    playMilestone() {
      if (!this.initialized || this.muted) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const notes = [330, 440, 659.25];
      notes.forEach((n, i) => {
        const t = now + i * 0.065;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(n, t);
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    }
  }

  window.DemolitionAudio = DemolitionAudio;
})();
