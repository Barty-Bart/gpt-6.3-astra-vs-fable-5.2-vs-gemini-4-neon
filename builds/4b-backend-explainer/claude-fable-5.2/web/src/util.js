// Small deterministic animation helpers — everything in the film is a pure function of time.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const prog = (t, t0, t1) => clamp((t - t0) / (t1 - t0));

export const ease = {
  lin: (x) => x,
  in: (x) => x * x * x,
  out: (x) => 1 - Math.pow(1 - x, 3),
  outQuint: (x) => 1 - Math.pow(1 - x, 5),
  outExpo: (x) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x)),
  inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
  inOutQuad: (x) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2),
  inOutQuint: (x) => (x < 0.5 ? 16 * x * x * x * x * x : 1 - Math.pow(-2 * x + 2, 5) / 2),
  outBack: (x, s = 1.70158) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2),
  // critically-underdamped spring settling on 1
  spring: (x, damp = 6, freq = 14) => (x <= 0 ? 0 : 1 - Math.exp(-damp * x) * Math.cos(freq * x)),
};

// 0 → 1 → 0 bump over [t0, t0 + dur]
export const bump = (t, t0, dur) => {
  const x = (t - t0) / dur;
  return x <= 0 || x >= 1 ? 0 : Math.sin(Math.PI * x);
};
// fast attack, exponential decay "hit" envelope starting at t0
export const hit = (t, t0, decay = 6) => (t < t0 ? 0 : Math.exp(-decay * (t - t0)));
// 1 while inside [t0, t1] with soft edges
export const win = (t, t0, t1, a = 0.25, b = 0.25) => Math.min(prog(t, t0, t0 + a), 1 - prog(t, t1 - b, t1));

// deterministic pseudo-random
export const rnd = (i) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
