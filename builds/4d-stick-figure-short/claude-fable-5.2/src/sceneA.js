// Station A — the mountain of tasks.
// hook → the mountain looms → freeze → "don't climb it" → light bulb →
// slice off a tiny piece → the 2-minute stepping stone → the hero hops onto it.

import { T } from './timeline.js';
import { C, P, ink, shape, blob, hatch, text, dot, burst, cross, puff } from './lib/ink.js';
import { drawFigure, poseTrack, sweat } from './lib/figure.js';
import { E, clamp, lerp, seg, smooth, anim, pop, ring, sh, hash2, TAU } from './lib/util.js';
import { sheet, stopwatch, mixHex } from './props.js';

const GY = 1400;        // ground line
const FX = 180;         // where the hero stands
const S = 1.2;          // hero scale
const MOUNT = [[330, 1400], [392, 1235], [420, 1182], [470, 1214], [560, 932], [622, 986], [720, 680], [802, 828], [850, 782], [962, 1060], [1012, 1030], [1195, 1400]];
const MOUNT_CUT = [[505, 1400], ...MOUNT.slice(1)];
const CHUNK = [[330, 1400], [351, 1345], [372, 1290], [392, 1235], [448, 1318], [505, 1400]];
const STONE = [[290, 1400], [300, 1352], [338, 1328], [430, 1328], [468, 1352], [480, 1400]];
const STONE_X = 384, STONE_TOP = 1328; // where the hero lands when he steps on it
const SHEETS = [
  [600, 1305, 96, 116, -0.12], [742, 1318, 92, 112, 0.1], [880, 1300, 100, 120, -0.06], [1022, 1318, 92, 112, 0.14],
  [566, 1160, 90, 110, 0.16], [692, 1150, 96, 118, -0.1], [828, 1165, 90, 110, 0.08], [952, 1180, 92, 112, -0.15],
  [644, 1012, 88, 106, -0.14], [770, 1002, 94, 114, 0.1], [886, 1036, 84, 100, -0.08],
  [718, 866, 84, 100, 0.08],
];

function bulb(ctx, x, y, k, t) {
  if (k <= 0) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(k, k); ctx.rotate(Math.sin(t * 5) * 0.05);
  const pulse = 1 + 0.12 * Math.sin(t * 16);
  burst(ctx, 0, -12, 58, 58 + 34 * pulse, 9, { color: C.red, w: 8, seed: 71, a0: -Math.PI, spread: TAU * 0.999, k: 1 });
  shape(ctx, P.ring(0, -12, 38, 40), { w: 8.5, fill: C.paper, seed: 72, step: 6 });
  // filament
  ink(ctx, [[-13, 14], [-9, -8], [0, 4], [9, -8], [13, 14]], { w: 5, color: C.red, seed: 73, step: 4, amp: 0.8 });
  // screw base
  shape(ctx, [[-17, 24], [17, 24], [14, 50], [-14, 50]], { w: 7, fill: C.paper, seed: 74, step: 5, amp: 0.8 });
  ink(ctx, [[-15, 34], [15, 32]], { w: 5, seed: 75, step: 5, amp: 0.6 });
  ink(ctx, [[-14, 43], [14, 41]], { w: 5, seed: 76, step: 5, amp: 0.6 });
  ctx.restore();
}

export function drawA(g, t, f) {
  if (t > T.whipB1 + 0.05) return;
  g.use('A');
  const { back, ground, main, front } = g;

  // ------------------------------------------------------------ timing state
  const loom = smooth(seg(t, T.brain, T.mountain + 0.1)) * (1 - 0.55 * smooth(seg(t, T.freezes - 0.1, T.freezes + 0.1))) * (1 - smooth(seg(t, T.so - 0.05, T.so + 0.25)));
  const drawn = E.io2(seg(t, -0.06, 0.6));                  // mountain outline draws itself in
  const sliced = t >= T.slice + 0.2;
  const fadeM = smooth(seg(t, T.land - 0.1, T.land + 0.5));  // big mountain turns to faint pencil
  const mCol = mixHex(C.ink, C.pencil, fadeM * 0.92);
  const mShift = 90 * E.io3(seg(t, T.land - 0.1, T.land + 0.6));
  const squish = ring(t, T.shrink + 0.02, 0.09, 2.8, 6);
  const tremble = loom > 0.05 ? loom : 0;

  // ------------------------------------------------------------ back: pencil scenery
  puffCloud(back, 170, 705, 1.0, 1, t);
  puffCloud(back, 80, 905, 0.6, 2, t);
  for (let i = 0; i < 3; i++) { // little birds
    const bx = 300 + i * 46 + Math.sin(t * 0.7 + i) * 6, by = 800 - i * 22 + Math.sin(t * 2 + i * 2) * 3;
    ink(back, [[bx - 13, by - 6], [bx, by + 3], [bx + 13, by - 7]], { w: 4, color: C.pencil, seed: 40 + i, step: 5 });
  }
  if (loom > 0.02) { // storm scribble gathering behind the peak
    const k = loom;
    const cl = P.spline([[430, 700], [520, 560], [690, 500], [880, 540], [1010, 650], [960, 790], [760, 760], [560, 800]], 8, true);
    const cc = P.xf(cl, { x: 700 * (1 - k), y: 660 * (1 - k), sx: k, sy: k });
    hatch(back, cc, { angle: -0.5, gap: 15, w: 7, color: C.pencil, seed: 51, p: k });
    hatch(back, cc, { angle: 0.7, gap: 26, w: 6, color: C.pencil, seed: 52, p: k * 0.9 });
  }

  // ------------------------------------------------------------ ground
  ink(ground, [[-500, GY + 2], [-100, GY - 3], [300, GY + 2], [700, GY], [1100, GY + 3], [1700, GY - 2]], { w: 9, seed: 20, step: 16, amp: 2.2 });
  for (let i = 0; i < 9; i++) { // grass ticks + pebbles below the line
    const gx = -260 + i * 205 + sh(i, 21) * 60, gy = GY + 46 + hash2(i, 22) * 150;
    if (i % 3 === 0) shape(ground, P.ring(gx, gy, 13, 8, 8), { w: 4, color: C.pencilDark, seed: 60 + i, step: 6 });
    else ink(ground, [[gx - 12, gy - 16], [gx - 4, gy], [gx, gy - 22], [gx + 5, gy], [gx + 14, gy - 15]], { w: 4, color: C.pencilDark, seed: 60 + i, step: 6 });
  }

  // ------------------------------------------------------------ the mountain
  main.save();
  // loom: stretch up and lean over the hero. squish: "shrink it!"
  const c = -0.1 * loom, sy = (1 + 0.13 * loom) * (1 - squish);
  main.transform(1, 0, -c, sy, c * GY + mShift, GY - GY * sy);
  if (tremble) main.translate(sh(f, 5) * 2.2 * tremble, 0);
  const outline = sliced ? MOUNT_CUT : MOUNT;
  blob(main, outline, C.paper, { seed: 30, amp: 2.4 });
  // shaded flank
  if (drawn >= 1) hatch(main, [[850, 782], [962, 1060], [1012, 1030], [1195, 1400], [1010, 1400], [930, 1150]], { angle: 1.1, gap: 22, w: 4.5, color: fadeM > 0.3 ? C.pencil : C.pencilDark, seed: 31, p: anim(t, 0.5, 1.0) });
  // sheets of to-dos stuck all over it
  SHEETS.forEach(([x, y, w, h, rot, label], i) => {
    const k = pop(t, 0.28 + i * 0.07, 0.22, 2.6);
    const wig = tremble ? sh(f * 3 + i, 9) * 0.05 * tremble : 0;
    sheet(main, x, y, w, h, rot + wig + ring(t, T.ten, 0.07, 4, 6) * sh(i, 3), 100 + i, k, { label, color: mCol });
  });
  shape(main, outline, { w: 12.5, color: mCol, seed: 30, amp: 2.4, boil: 1.2, p: drawn, step: 8 });
  // snow cap + summit flag
  if (drawn > 0.8) {
    ink(main, P.zig(664, 824, 782, 792, 6, 15), { w: 7, color: mCol, seed: 33, p: anim(t, 0.45, 0.7) });
    const fk = pop(t, 0.62, 0.22);
    if (fk > 0) {
      main.save(); main.translate(720, 682); main.scale(1, fk); main.rotate(Math.sin(t * 3) * 0.03);
      ink(main, [[0, 2], [0, -96]], { w: 8, color: mCol, seed: 34 });
      const wave = Math.sin(t * 6) * 5;
      const pen = [[0, -96], [72, -74 + wave], [0, -50]];
      hatch(main, pen, { angle: 0.4, gap: 8, w: 5, color: fadeM > 0.4 ? C.pencil : C.red, seed: 35 });
      shape(main, pen, { w: 6, color: fadeM > 0.4 ? C.pencil : C.red, seed: 35, step: 6 });
      main.restore();
    }
  }
  // the brain's version: it grows a scowling face
  const faceK = pop(t, T.brain + 0.12, 0.22) * (1 - seg(t, T.so - 0.06, T.so + 0.06));
  if (faceK > 0.01) {
    main.save(); main.translate(712, 950); main.scale(faceK, faceK);
    for (const s of [-1, 1]) {
      shape(main, P.ring(s * 62, 0, 37, 29, 12), { w: 8, fill: C.paper, seed: 80 + s, step: 6 });
      dot(main, s * 62 - 13, 9, 11);
      ink(main, [[s * 112, -58], [s * 22, -22]], { w: 15, seed: 83 + s, taper: 0.6 });
    }
    shape(main, [[-74, 96], ...P.zig(-74, 96, 74, 96, 8, 15).slice(1, -1), [74, 96], [58, 126], [-58, 126]], { w: 8, fill: C.ink, seed: 86, step: 6 });
    main.restore();
  }
  // "don't climb it": big red X
  const xk = clamp(seg(t, T.dont, T.dont + 0.1) * 0.5 + seg(t, T.climb, T.climb + 0.1) * 0.5);
  const xOut = 1 - seg(t, T.shrink - 0.08, T.shrink + 0.02);
  if (xk > 0 && xOut > 0) {
    main.save(); main.translate(735, 1030); main.scale(0.6 + 0.4 * xOut, 0.6 + 0.4 * xOut); main.globalAlpha = xOut;
    cross(main, 0, 0, 255, 285, { p: xk, w: 30, amp: 3 });
    main.restore();
  }
  main.restore();

  // ------------------------------------------------------------ slice!
  const sl0 = T.slice;
  if (t > sl0 && t < sl0 + 0.34) { // red swoosh of the blade
    const arc = P.arc(215, 1150, 300, -1.45, 0.78);
    ink(front, arc, { w: 22, color: C.red, seed: 90, p: seg(t, sl0, sl0 + 0.1), p0: E.in2(seg(t, sl0 + 0.1, sl0 + 0.32)), taper: 0.25, amp: 2 });
    ink(front, P.arc(215, 1150, 268, -1.2, 0.6), { w: 9, color: C.red, seed: 91, p: seg(t, sl0 + 0.02, sl0 + 0.12), p0: E.in2(seg(t, sl0 + 0.08, sl0 + 0.28)), taper: 0.25 });
  }
  if (t > sl0 + 0.07 && t < T.land + 0.1) { // glowing cut line
    main.save(); main.globalAlpha = 1 - seg(t, sl0 + 0.3, T.land + 0.1);
    ink(main, [[380, 1210], [516, 1414]], { w: 9, color: C.red, seed: 92, p: seg(t, sl0 + 0.07, sl0 + 0.15) });
    burst(main, 448, 1318, 30, 30 + 60 * seg(t, sl0 + 0.1, sl0 + 0.3), 7, { color: C.red, w: 6, seed: 93 });
    main.restore();
  }
  // the chunk hops out and becomes the stepping stone
  if (sliced) {
    const u = seg(t, T.slice + 0.2, T.land);
    const m = smooth(u);
    const hopY = -64 * Math.sin(Math.PI * u);
    const sq = 1 - ring(t, T.land, 0.24, 3.2, 8) * (t > T.land ? 1 : 0) - ring(t, T.just1, 0.16, 3.4, 9) * (t > T.just1 ? 1 : 0);
    const pts = P.mix(CHUNK, STONE, m).map(([x, y]) => [x + (x - 372) * (1 / Math.max(0.5, sq) - 1) * 0.5 * m, GY + (y - GY) * sq + hopY]);
    shape(main, pts, { w: 11.5, fill: C.paper, seed: 95, amp: 1.6, step: 7 });
    // the stone is the 2-minute task: its name is written on its face
    const fk = pop(t, T.two - 0.02, 0.2, 2.4);
    if (fk > 0) {
      main.save(); main.translate(STONE_X + 1, GY + (1366 - GY) * sq); main.scale(fk, fk * sq);
      text(main, '2 MIN', 0, 17, { size: 47, color: C.red, seed: 112 });
      main.restore();
    }
    // landing dust
    const du = seg(t, T.land, T.land + 0.5);
    if (du > 0 && du < 1) for (const s of [-1, 1]) {
      puff(front, 372 + s * (96 + 70 * E.out3(du)), 1388 - 26 * E.out3(du), 24 * (1 - du * du) + 3, { seed: 98 + s, w: 5 });
      puff(front, 372 + s * (70 + 40 * E.out3(du)), 1396 - 6 * du, 15 * (1 - du * du) + 2, { seed: 198 + s, w: 4.5 });
    }
    if (du > 0 && du < 0.6) burst(front, 372, 1396, 110 + 40 * du, 150 + 90 * du, 6, { seed: 99, a0: Math.PI + 0.25, spread: Math.PI - 0.5, w: 6, k: 1 });
    // dust when the hero lands on it
    const hd = seg(t, T.just1, T.just1 + 0.42);
    if (hd > 0 && hd < 1) for (const s of [-1, 1]) puff(front, STONE_X + s * (104 + 60 * E.out3(hd)), 1390 - 20 * E.out3(hd), 20 * (1 - hd * hd) + 3, { seed: 108 + s, w: 5 });
    // stopwatch ticking next to it
    const sk = pop(t, T.two + 0.05, 0.22, 2.4);
    if (sk > 0) stopwatch(main, 566, 1168, 52, sk, t, T.two + 0.08, 0.14, 4);
  }

  // ------------------------------------------------------------ the hero
  const pose = poseTrack([
    [0, 'lookUp'],
    [T.ten + 0.1, 'startle', E.out3, 0.1],
    [T.harder + 0.1, 'lookUp', E.io2, 0.3],
    [T.continuing + 0.5, 'slump', E.io3, 0.8],
    [T.brain - 0.02, 'slump'],
    [T.sees, 'terror', E.outBack, 0.32],
    [T.freezes - 0.04, 'terror'],
    [T.freezes + 0.06, 'frozen', E.out3, 0.1],
    [T.so + 0.05, 'frozen'],
    [T.dont, 'no', E.outBack, 0.18],
    [T.shrink - 0.06, 'no'],
    [T.shrink + 0.1, 'aha', E.outBack, 0.16],
    [T.slice - 0.24, 'aha'],
    [T.slice - 0.03, 'windup', E.out3, 0.2],
    [T.slice + 0.1, 'slash', E.out5, 0.13],
    [T.slice + 0.5, 'slash'],
    [T.land + 0.2, 'crouch', E.io3, 0.4],
    [T.itTakes - 0.06, 'crouch'],
    [T.itTakes + 0.12, 'tuck', E.out3, 0.14],          // hop onto the stepping stone
    [T.just1 - 0.1, 'tuck'],
    [T.just1 + 0.02, 'land', E.out3, 0.1],
    [T.two - 0.04, 'land'],
    [T.two + 0.16, 'victory', E.outBack, 0.2],
    [99, 'victory'],
  ], t);
  // secondary motion
  pose.lean += Math.sin(t * 2.3) * 0.9;
  pose.armF = [pose.armF[0] + Math.sin(t * 2.3 + 1) * 1.5, pose.armF[1]];
  const inIce = t >= T.freezes && t < T.so;
  const expr =
    t < T.ten ? { eyes: 'dot', mouth: -0.4, brow: -0.7 }
    : t < T.harder + 0.25 ? { eyes: 'wide', mouth: 'o', brow: -1 }
    : t < T.brain ? { eyes: 'shut', mouth: -1, brow: -1 }
    : t < T.freezes ? { eyes: 'wide', mouth: 'o', brow: -1, look: [0, -2] }
    : t < T.so ? { eyes: 'wide', mouth: 'grit', brow: -0.5 }
    : t < T.shrink ? { eyes: 'dot', mouth: 'flat', brow: 0.9, look: [Math.sin((t - T.dont) * 22) * 5 * (t > T.dont ? 1 : 0), 0] }
    : t < T.slice - 0.2 ? { eyes: 'happy', mouth: 'grin' }
    : t < T.land ? { eyes: 'dot', mouth: 0.2, brow: 1 }
    : t < T.itTakes ? { eyes: 'wide', mouth: 'o', look: [2, 3] }
    : t < T.just1 ? { eyes: 'dot', mouth: 0.6, brow: 1 }
    : { eyes: 'happy', mouth: 'grin' };
  const air = 24 * Math.sin(Math.PI * seg(t, T.ten, T.ten + 0.26)) + 40 * Math.sin(Math.PI * seg(t, T.shrink - 0.02, T.shrink + 0.3))
    + 16 * Math.sin(Math.PI * seg(t, T.two, T.two + 0.24));
  const shiver = inIce ? sh(f, 77) * 2.6 : (loom > 0.3 ? sh(f, 78) * 1.6 * loom : 0);
  // soft pencil shadow under the feet
  // the first step: one small hop onto the 2-minute stone
  const hu = seg(t, T.itTakes + 0.02, T.just1);
  const hx = lerp(FX, STONE_X, hu), onStone = hu >= 1;
  const hop = hu > 0 && hu < 1 ? (GY - STONE_TOP) * hu + 400 * hu * (1 - hu) : 0;
  if (hu < 1) hatch(ground, P.ring(hx + 8, GY + 12, 86 - (air + hop) * 0.3, 12, 12), { angle: 0.2, gap: 7, w: 4, color: C.pencil, seed: 120 });
  const J = drawFigure(main, { x: hx + shiver, y: (onStone ? STONE_TOP : GY) - 4, s: S, pose, expr, air: air + hop, seed: 900 });
  g.hero('A', J);

  // marker "sword"
  const mk = pop(t, T.slice - 0.26, 0.16) * (1 - seg(t, T.land - 0.05, T.land + 0.1));
  if (mk > 0.01) {
    const [dx, dy] = J.foreF, [hx, hy] = J.handF;
    const L = 118 * mk;
    ink(main, [[hx - dx * 16, hy - dy * 16], [hx + dx * L, hy + dy * L]], { w: 24, color: C.red, seed: 130, step: 30, amp: 0.4, boil: 0.3, taper: 1, cap: 'butt' });
    ink(main, [[hx + dx * L, hy + dy * L], [hx + dx * (L + 22), hy + dy * (L + 22)]], { w: 13, seed: 131, step: 30, amp: 0.3, boil: 0.2, taper: 0.5 });
    ink(main, [[hx - dx * 16, hy - dy * 16], [hx + dx * 14, hy + dy * 14]], { w: 25, seed: 132, step: 30, amp: 0.3, boil: 0.2, taper: 1, cap: 'butt' });
    J.drawArmF(main);
  }

  // sigh puff when the shoulders drop
  const su = seg(t, T.continuing + 0.1, T.continuing + 0.9);
  if (su > 0 && su < 1) puff(front, J.head[0] + 56 + 60 * E.out3(su), J.head[1] + 22 - 30 * su, 13 + 14 * su - 20 * Math.max(0, su - 0.7), { seed: 140, w: 4.5, color: C.pencilDark });
  // terror: sweat flies
  if (t > T.sees - 0.1 && t < T.freezes) sweat(front, J.head[0], J.head[1], t, 3, 1);

  // ice block
  const iceIn = seg(t, T.freezes - 0.03, T.freezes + 0.12);
  if (iceIn > 0 && t < T.so) {
    const x0 = FX - 112 + shiver, x1 = FX + 108 + shiver, y0 = GY - 315 * S - 34, y1 = GY + 6, ox = 32, oy = -26;
    blob(main, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], 'rgba(248,243,231,0.62)', { seed: 150 });
    shape(main, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], { w: 9.5, seed: 150, p: iceIn, step: 8 });
    ink(main, [[x0, y0], [x0 + ox, y0 + oy], [x1 + ox, y0 + oy], [x1, y0]], { w: 8, seed: 151, p: iceIn });
    ink(main, [[x1 + ox, y0 + oy], [x1 + ox, y1 + oy], [x1, y1]], { w: 8, seed: 152, p: iceIn });
    if (iceIn >= 1) { // glints + frost
      ink(main, [[x0 + 22, y0 + 70], [x0 + 62, y0 + 26]], { w: 6, seed: 153 });
      ink(main, [[x0 + 24, y0 + 112], [x0 + 46, y0 + 88]], { w: 6, seed: 154 });
      ink(main, [[x1 - 46, y1 - 34], [x1 - 22, y1 - 62]], { w: 6, seed: 155 });
      for (let i = 0; i < 4; i++) { // icicles under the lid
        const ix = x0 + 34 + i * 52;
        shape(main, [[ix - 9, y0 + 2], [ix + 9, y0 + 2], [ix, y0 + 26 + hash2(i, 5) * 22]], { w: 4.5, fill: C.paper, seed: 156 + i, step: 6 });
      }
      // shiver marks
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
        const bx = s < 0 ? x0 - 20 - i * 16 : x1 + ox + 18 + i * 16, by = y0 + 80 + i * 26 + (f % 4 < 2 ? 0 : 6);
        ink(front, P.zig(bx, by, bx, by + 74, 5, 6), { w: 5, seed: 160 + i + s * 3, step: 5 });
      }
    }
  }
  // ice shatters on "So…"
  const sh0 = seg(t, T.so - 0.02, T.so + 0.5);
  if (sh0 > 0 && sh0 < 1) {
    for (let i = 0; i < 10; i++) {
      const a = (TAU * i) / 10 + sh(i, 31) * 0.3, sp = 190 + hash2(i, 32) * 170;
      const px = FX + Math.cos(a) * sp * E.out3(sh0), py = 1225 + Math.sin(a) * sp * E.out3(sh0) * 0.9 + 260 * sh0 * sh0;
      const sz = (16 + hash2(i, 33) * 22) * (1 - sh0 * 0.6);
      shape(front, P.xf([[-sz, -sz * 0.5], [sz, -sz * 0.2], [sz * 0.1, sz]], { x: px, y: py, rot: a + sh0 * 5 * sh(i, 34) }), { w: 5, fill: C.paper, seed: 170 + i, step: 6 });
    }
    if (sh0 < 0.35) burst(front, FX, 1225, 120, 120 + 150 * sh0 * 2.5, 10, { seed: 181, w: 7 });
  }

  // light bulb
  const bk = pop(t, T.shrink - 0.03, 0.2, 3) * (1 - E.in2(seg(t, T.slice - 0.26, T.slice - 0.12)));
  bulb(front, J.head[0] + 6, J.head[1] - 172, bk * 1.15, t);
}

function puffCloud(ctx, x, y, s, seed, t) {
  const dx = Math.sin(t * 0.3 + seed) * 10;
  const pts = [[-110, 20], [-70, -30], [-10, -52], [40, -30], [96, -24], [120, 22], [40, 34], [-50, 36]].map(([a, b]) => [x + dx + a * s, y + b * s]);
  ink(ctx, P.spline(pts, 6, true), { w: 5, color: C.pencil, seed: 500 + seed, closed: true });
}
