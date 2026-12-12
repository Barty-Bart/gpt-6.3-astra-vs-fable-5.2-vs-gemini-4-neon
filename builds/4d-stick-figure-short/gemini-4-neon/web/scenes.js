// All 7 Stick-Figure Whiteboard Scenes + Kinetic Captions + 3D Floating Card Textures
// Strictly designed inside YouTube Shorts safe middle 75% (x: 85..915, y: 285..1520)

import { PALETTE, Ease, drawStickFigure, mulberry32 } from './sketch.js';

// Safe stage center X shifted slightly left of 540 -> 505 to keep generous clearance from Shorts right-side UI
export const STAGE_CX = 505;

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Helper to draw crisp hand-lettered text with optional paper halo for instant phone legibility
export function drawMarkerText(ctx, text, x, y, opts = {}) {
  const {
    font = '700 58px "Kalam", cursive',
    color = PALETTE.ink,
    align = 'center',
    baseline = 'middle',
    maxWidth = 820,
    halo = false,
    haloColor = PALETTE.paper,
    haloWidth = 14,
    angle = 0,
    scale = 1,
    alpha = 1,
  } = opts;

  if (scale <= 0.01 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  if (scale !== 1) ctx.scale(scale, scale);
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (halo) {
    ctx.strokeStyle = haloColor;
    ctx.lineWidth = haloWidth;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 0, maxWidth);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, 0, 0, maxWidth);
  ctx.restore();
}

// =========================================================================
// SCENE 1: HOOK (0.00s - 3.305s)
// "Why can you stare at a task for hours... without starting?"
// Slumped stick figure staring up at towering jagged mountain "HUGE TASK" + spinning clock
// =========================================================================
export function drawSceneHook(pen, time, beat) {
  const ctx = pen.ctx;
  const lt = Math.max(0, time);

  // Subtle top whiteboard header doodle
  const titlePop = Ease.outBack(Ease.seg(time, 0.08, 0.45));
  if (titlePop > 0.01) {
    pen.highlightStroke(270, 365, 740, 360, {
      color: 'rgba(230, 57, 70, 0.18)',
      width: 42,
      progress: Ease.outCubic(Ease.seg(time, 0.18, 0.62)),
      seed: 101,
    });
    drawMarkerText(ctx, 'THE PROCRASTINATION TRAP', STAGE_CX, 360, {
      font: '400 44px "Permanent Marker", cursive',
      color: PALETTE.ink,
      scale: titlePop,
      angle: -0.02,
    });
  }

  // Sketchy ground line
  const groundY = 1145;
  pen.line(100, groundY, 905, groundY, {
    width: 7,
    progress: Ease.outCubic(Ease.seg(time, 0.0, 0.32)),
    seed: 102,
    doublePass: true,
  });

  // Giant intimidating mountain ("HUGE TASK") slamming in right on "task" (1.20s)
  const mDraw = Ease.outCubic(Ease.seg(time, 0.85, 1.48));
  const mSlam = Ease.outBack(Ease.seg(time, 1.12, 1.45), 1.35);
  if (mDraw > 0.01) {
    ctx.save();
    ctx.translate(640, groundY);
    ctx.scale(1, Math.max(0.05, mSlam));
    ctx.translate(-640, -groundY);

    const mountainPts = [
      [395, groundY],
      [485, 810],
      [540, 845],
      [645, 505],
      [740, 770],
      [780, 735],
      [885, groundY],
    ];
    pen.filledPoly(mountainPts, {
      fill: '#F3ECE0',
      stroke: PALETTE.ink,
      width: 8,
      progress: mDraw,
      seed: 105,
      hatch: true,
      hatchColor: 'rgba(26, 28, 34, 0.14)',
    });

    if (mDraw > 0.55) {
      pen.polyline(
        [
          [590, 665],
          [635, 695],
          [662, 650],
          [705, 682],
        ],
        { width: 5, seed: 106 }
      );
    }

    if (time > 1.2) {
      const lp = Ease.outBack(Ease.seg(time, 1.2, 1.48));
      pen.highlightStroke(525, 920, 765, 912, {
        color: 'rgba(230, 57, 70, 0.24)',
        width: 48,
        progress: lp,
        seed: 107,
      });
      drawMarkerText(ctx, 'HUGE', 645, 882, {
        font: '400 54px "Permanent Marker", cursive',
        color: PALETTE.accent,
        scale: lp,
        angle: -0.04,
      });
      drawMarkerText(ctx, 'TASK', 645, 944, {
        font: '400 54px "Permanent Marker", cursive',
        color: PALETTE.ink,
        scale: lp,
        angle: -0.04,
      });
    }

    if (time > 1.32) {
      const ep = Ease.outBack(Ease.seg(time, 1.32, 1.62));
      pen.line(645, 480, 645, 430, { color: PALETTE.accent, width: 7, progress: ep, seed: 108 });
      pen.line(605, 495, 575, 452, { color: PALETTE.accent, width: 6, progress: ep, seed: 109 });
      pen.line(685, 495, 715, 452, { color: PALETTE.accent, width: 6, progress: ep, seed: 110 });
    }
    ctx.restore();
  }

  // Spinning hand-drawn clock popping in on "for hours" (1.63s)
  if (time > 1.55) {
    const cp = Ease.outBack(Ease.seg(time, 1.55, 1.86));
    ctx.save();
    ctx.translate(275, 610);
    ctx.scale(cp, cp);
    pen.circle(0, 0, 76, 76, { fill: PALETTE.white, stroke: PALETTE.ink, width: 7, seed: 112, doublePass: true });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pen.line(Math.cos(a) * 56, Math.sin(a) * 56, Math.cos(a) * 66, Math.sin(a) * 66, {
        width: i % 3 === 0 ? 5 : 3,
        seed: 120 + i,
      });
    }
    const spin = (time - 1.55) * 9.5;
    pen.line(0, 0, Math.cos(spin - 1.5) * 48, Math.sin(spin - 1.5) * 48, {
      color: PALETTE.accent,
      width: 6,
      seed: 135,
    });
    pen.line(0, 0, Math.cos(spin * 0.18 - 1.5) * 32, Math.sin(spin * 0.18 - 1.5) * 32, {
      color: PALETTE.ink,
      width: 7,
      seed: 136,
    });
    pen.circle(0, 0, 6, 6, { fill: PALETTE.ink, stroke: null, seed: 137 });
    pen.polyline(
      [
        [68, -62],
        [86, -42],
        [92, -16],
      ],
      { color: PALETTE.accent, width: 4.5, seed: 138 }
    );
    drawMarkerText(ctx, 'HOURS...', 0, 108, {
      font: '700 36px "Kalam", cursive',
      color: PALETTE.accent,
    });
    ctx.restore();
  }

  // Expressive slumped stick figure popping in cleanly from frame 0
  const charPop = Ease.outBack(Ease.seg(time, 0.02, 0.30), 1.3);
  drawStickFigure(pen, 245, groundY, {
    scale: 1.15 * Math.max(0.01, charPop),
    pose: 'slumped',
    t: lt,
    facing: 1,
    seed: 150,
    progress: 1,
  });

  // Dread squiggle cloud above character's head on "without starting" (2.25s)
  if (time > 2.2) {
    const sp = Ease.outCubic(Ease.seg(time, 2.2, 2.65));
    const cx = 250;
    const cy = 835;
    const pts = [];
    for (let i = 0; i <= 18; i++) {
      const a = (i / 18) * Math.PI * 3.8;
      const r = 10 + i * 1.9;
      pts.push([cx + Math.cos(a) * r * 1.4, cy + Math.sin(a) * r * 0.72]);
    }
    pen.polyline(pts, { color: PALETTE.accent, width: 5, progress: sp, seed: 160 });
  }
}

// =========================================================================
// SCENE 2: FRICTION (3.305s - 6.3885s)
// "Because starting takes ten times more energy than continuing."
// Steep uphill boulder push (10x ENERGY!) vs effortless flat cruise (1x)
// =========================================================================
export function drawSceneFriction(pen, time, beat) {
  const ctx = pen.ctx;
  const lt = Math.max(0, time - beat.start);

  // Fast crisp hill draw-in (complete by 0.25s so no half-empty beat opening!)
  const hillProg = Ease.outCubic(Ease.seg(time, beat.start, beat.start + 0.28));
  const hillPts = [
    [105, 1140],
    [290, 1040],
    [455, 855],
    [535, 855],
    [665, 995],
    [900, 1015],
  ];
  pen.polyline(hillPts, { width: 8.5, progress: hillProg, seed: 201, doublePass: true });

  // Vertical dashed divider separating START vs CONTINUE
  pen.line(542, 540, 542, 1185, {
    color: PALETTE.pencil,
    width: 4,
    dash: [14, 14],
    progress: Ease.outCubic(Ease.seg(time, beat.start + 0.12, beat.start + 0.42)),
    seed: 202,
  });

  // Left side: Stick figure & "START" boulder pop in cleanly TOGETHER (zero floating text!)
  const leftPop = Ease.outBack(Ease.seg(time, beat.start + 0.05, beat.start + 0.34), 1.35);
  if (leftPop > 0.01) {
    const pushX = 236 + Math.sin(lt * 20) * 3.5;
    const pushY = 1070;
    ctx.save();
    ctx.translate(pushX, pushY);
    ctx.rotate(-0.34);
    ctx.scale(leftPop, leftPop);

    drawStickFigure(pen, 0, 0, {
      scale: 0.96,
      pose: 'pushing',
      t: lt,
      facing: 1,
      seed: 210,
      progress: 1,
    });

    // Giant jagged boulder right against hands!
    const bx = 184;
    const by = -98;
    pen.circle(bx, by, 82, 78, {
      fill: '#EAE2D2',
      stroke: PALETTE.ink,
      width: 8.5,
      seed: 212,
      doublePass: true,
      progress: 1,
    });
    drawMarkerText(ctx, 'START', bx, by + 2, {
      font: '400 38px "Permanent Marker", cursive',
      color: PALETTE.ink,
      angle: 0.12,
    });

    // Red friction sparks between boulder & hill!
    pen.burst(bx - 10, by + 72, 12, 36, 5, {
      color: PALETTE.accent,
      width: 5.5,
      progress: 0.65 + 0.35 * Math.sin(lt * 24),
      seed: 215,
      angleOffset: 0.6,
    });
    ctx.restore();

    // Crisp sub-label below left slope
    drawMarkerText(ctx, 'ACTIVATION FRICTION', 305, 1185, {
      font: '700 32px "Kalam", cursive',
      color: PALETTE.accent,
      scale: leftPop,
    });
  }

  // BIG PUNCHY "10× ENERGY!" stamp right on "ten times" (4.23s) + snappy complete arrow!
  if (time >= 4.14) {
    const tenPop = Ease.outBack(Ease.seg(time, 4.14, 4.44), 1.9);
    ctx.save();
    ctx.translate(318, 520);
    ctx.scale(tenPop, tenPop);
    ctx.rotate(-0.05);
    pen.roundBox(-188, -108, 376, 202, 28, {
      fill: PALETTE.white,
      stroke: PALETTE.accent,
      width: 8.5,
      seed: 220,
    });
    drawMarkerText(ctx, '10×', 0, -28, {
      font: '400 112px "Permanent Marker", cursive',
      color: PALETTE.accent,
    });
    drawMarkerText(ctx, 'ENERGY!', 0, 52, {
      font: '700 44px "Kalam", cursive',
      color: PALETTE.ink,
    });
    ctx.restore();

    // Snappy red curved arrow completing swiftly (0.20s) with bold arrowhead!
    pen.arrow(320, 632, 342, 708, 378, 775, {
      color: PALETTE.accent,
      width: 7.5,
      progress: Ease.outCubic(Ease.seg(time, 4.24, 4.46)),
      seed: 222,
      headSize: 24,
    });
  }

  // Right side: effortless cruise on "than continuing" (5.43s)
  if (time >= 5.20) {
    const contProg = Ease.outCubic(Ease.seg(time, 5.20, 5.80));
    const glideX = 635 + contProg * 160;
    const glideY = 998;
    for (let i = 0; i < 3; i++) {
      pen.line(glideX - 96 - i * 15, glideY - 120 + i * 32, glideX - 42 - i * 10, glideY - 120 + i * 32, {
        color: PALETTE.pencil,
        width: 4.5,
        progress: contProg,
        seed: 230 + i,
      });
    }
    drawStickFigure(pen, glideX, glideY, {
      scale: 0.74,
      pose: 'hopping',
      t: contProg * 0.85,
      facing: 1,
      seed: 235,
      progress: 1,
    });

    const onePop = Ease.outBack(Ease.seg(time, 5.32, 5.64));
    drawMarkerText(ctx, '1×', 745, 650, {
      font: '400 80px "Permanent Marker", cursive',
      color: PALETTE.ink,
      scale: onePop,
    });
    drawMarkerText(ctx, 'CRUISING', 745, 720, {
      font: '700 38px "Kalam", cursive',
      color: PALETTE.inkSoft,
      scale: onePop,
    });
    drawMarkerText(ctx, 'EASY TO KEEP GOING', 742, 1185, {
      font: '700 30px "Kalam", cursive',
      color: PALETTE.inkSoft,
      scale: onePop,
    });
  }
}

// =========================================================================
// SCENE 3: TWIST / LIGHTBULB EUREKA (6.3885s - 8.7827s)
// "The fix? The Two-Minute Rule."
// Curious "?" -> DING! Glowing red-ray lightbulb + stick figure Eureka!
// =========================================================================
export function drawSceneTwist(pen, time, beat) {
  const ctx = pen.ctx;
  const lt = Math.max(0, time - beat.start);
  const dingTime = 7.36;
  const isEureka = time >= dingTime;

  const groundY = 1205;
  pen.line(180, groundY, 830, groundY, {
    width: 7,
    progress: Ease.outCubic(Ease.seg(time, beat.start, beat.start + 0.22)),
    seed: 301,
  });

  // Crisp full-character spring pop-in (zero amputated partial limbs!)
  const charPop = Ease.outBack(Ease.seg(time, beat.start, beat.start + 0.22), 1.35);
  drawStickFigure(pen, STAGE_CX, groundY, {
    scale: 1.24 * Math.max(0.01, charPop),
    pose: isEureka ? 'eureka' : 'thinking',
    t: isEureka ? time - dingTime : lt,
    facing: 1,
    seed: 305,
    progress: 1,
  });

  if (!isEureka) {
    const qPop = Ease.outBack(Ease.seg(time, 6.46, 6.78));
    drawMarkerText(ctx, '?', STAGE_CX + 130, 845, {
      font: '400 138px "Permanent Marker", cursive',
      color: PALETTE.accent,
      scale: qPop,
      angle: 0.12 + Math.sin(lt * 8) * 0.05,
    });
  } else {
    // GIANT HAND-DRAWN LIGHTBULB DING! Positioned cleanly below the 3D title card!
    const bp = Ease.outElastic(Ease.seg(time, dingTime, dingTime + 0.52));
    const bx = STAGE_CX;
    const by = 758;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(bp, bp);

    ctx.fillStyle = 'rgba(230, 57, 70, 0.14)';
    ctx.beginPath();
    ctx.arc(0, -18, 90, 0, Math.PI * 2);
    ctx.fill();

    pen.burst(0, -18, 70, 114, 10, {
      color: PALETTE.accent,
      width: 7.5,
      progress: Ease.outCubic(Ease.seg(time, dingTime, dingTime + 0.28)),
      seed: 320,
      angleOffset: Math.sin((time - dingTime) * 3) * 0.08,
    });

    pen.circle(0, -24, 52, 54, {
      fill: PALETTE.white,
      stroke: PALETTE.ink,
      width: 8,
      seed: 321,
      doublePass: true,
    });
    pen.roundBox(-24, 24, 48, 34, 8, {
      fill: '#E5DEC9',
      stroke: PALETTE.ink,
      width: 7,
      seed: 322,
    });
    pen.line(-20, 36, 20, 36, { width: 4.5, seed: 323 });
    pen.line(-18, 47, 18, 47, { width: 4.5, seed: 324 });
    pen.polyline(
      [
        [-14, 22],
        [-10, -14],
        [0, -26],
        [10, -14],
        [14, 22],
      ],
      { color: PALETTE.accent, width: 6, seed: 325 }
    );
    ctx.restore();
  }
}

// =========================================================================
// SCENE 4: THE SLICE (8.7827s - 11.9262s)
// "Shrink any dreaded mountain down to a two-minute first step."
// Giant mountain -> Stick figure leaps & SLASHES -> Smooth morph into cute 2 MIN STEP!
// =========================================================================
export function drawSceneSlice(pen, time, beat) {
  const ctx = pen.ctx;
  const slashT = 10.02;
  const groundY = 1155;

  pen.line(105, groundY, 905, groundY, {
    width: 7,
    progress: Ease.outCubic(Ease.seg(time, beat.start, beat.start + 0.22)),
    seed: 401,
  });

  const sliceProg = Ease.outCubic(Ease.seg(time, slashT, slashT + 0.24));
  const driftProg = Ease.inQuad(Ease.seg(time, slashT + 0.10, slashT + 0.78));
  const mPop = Ease.outBack(Ease.seg(time, beat.start, beat.start + 0.32), 1.25);

  // Giant top chunk of mountain (tumbles away with comic dust puffs after slash!)
  if (driftProg < 0.99) {
    ctx.save();
    ctx.globalAlpha = 1 - driftProg;
    ctx.translate(645, groundY);
    ctx.scale(1, Math.max(0.05, mPop));
    ctx.translate(-645, -groundY);

    ctx.translate(driftProg * 215, -driftProg * 120);
    ctx.rotate(driftProg * 0.32);

    const topMountain = [
      [435, 1025],
      [510, 795],
      [560, 825],
      [645, 465],
      [740, 760],
      [780, 730],
      [838, 990],
    ];
    pen.filledPoly(topMountain, {
      fill: '#F1EAE0',
      stroke: PALETTE.ink,
      width: 8,
      progress: 1,
      seed: 405,
      hatch: true,
    });
    drawMarkerText(ctx, 'DREADED', 645, 838, {
      font: '400 42px "Permanent Marker", cursive',
      color: PALETTE.inkSoft,
    });
    drawMarkerText(ctx, 'MOUNTAIN', 645, 892, {
      font: '400 44px "Permanent Marker", cursive',
      color: PALETTE.ink,
    });
    ctx.restore();
  }

  // Smoothly morphed base -> friendly "2 MIN STEP" stepping stone (ZERO single-frame teleport!)
  const morphP = Ease.inOutCubic(Ease.seg(time, slashT + 0.10, slashT + 0.48));
  const stepBounce =
    time >= 10.48 ? 1 + 0.16 * Math.sin(Ease.lin(Ease.seg(time, 10.48, 10.95)) * Math.PI) : 1;

  ctx.save();
  ctx.translate(645, groundY);
  ctx.scale(stepBounce, stepBounce * Math.max(0.05, mPop));
  ctx.translate(-645, -groundY);

  const stonePts = [
    [lerp(385, 480, morphP), groundY],
    [lerp(435, 512, morphP), lerp(1025, 1038, morphP)],
    [lerp(838, 776, morphP), lerp(990, 1038, morphP)],
    [lerp(885, 808, morphP), groundY],
  ];

  pen.filledPoly(stonePts, {
    fill: morphP > 0.65 ? '#FFF5F5' : '#F1EAE0',
    stroke: morphP > 0.65 ? PALETTE.accent : PALETTE.ink,
    width: 8.5,
    seed: 410,
    doublePass: true,
  });

  if (time >= 10.46) {
    const labelPop = Ease.outBack(Ease.seg(time, 10.46, 10.78), 1.6);
    drawMarkerText(ctx, '2 MIN STEP', 644, 1102, {
      font: '400 44px "Permanent Marker", cursive',
      color: PALETTE.accent,
      scale: labelPop,
    });
    pen.burst(644, 985, 14, 46, 6, {
      color: PALETTE.accent,
      width: 6,
      progress: Ease.outCubic(Ease.seg(time, 10.52, 10.90)),
      seed: 412,
    });
  }
  ctx.restore();

  // Comedic slice dust puffs at the cut seam!
  if (time >= slashT + 0.08 && time <= slashT + 0.58) {
    const dp = Ease.seg(time, slashT + 0.08, slashT + 0.58);
    ctx.save();
    ctx.globalAlpha = 1 - dp;
    for (let i = 0; i < 4; i++) {
      const px = 450 + i * 115 + (i - 1.5) * dp * 35;
      const py = 1010 - dp * 28;
      pen.circle(px, py, 14 + dp * 12, 12 + dp * 10, {
        fill: PALETTE.white,
        stroke: PALETTE.pencil,
        width: 3.5,
        seed: 418 + i,
      });
    }
    ctx.restore();
  }

  // Fierce diagonal RED SLASH line right at slashT!
  if (time >= slashT - 0.04 && time <= slashT + 0.55) {
    const fade = 1 - Ease.seg(time, slashT + 0.28, slashT + 0.55);
    pen.line(350, 1055, 895, 965, {
      color: PALETTE.accent,
      width: 15,
      progress: sliceProg,
      alpha: fade,
      seed: 415,
    });
    pen.line(370, 1040, 880, 982, {
      color: PALETTE.white,
      width: 5,
      progress: sliceProg,
      alpha: fade,
      seed: 416,
    });
  }

  // Stick figure: leaps & slashes with giant red marker, then lands pointing proudly!
  const cPop = Ease.outBack(Ease.seg(time, beat.start, beat.start + 0.20), 1.2);
  if (time < 10.52) {
    const swing = Ease.outCubic(Ease.seg(time, slashT - 0.15, slashT + 0.25));
    drawStickFigure(pen, 295, groundY - 22 * Math.sin(swing * Math.PI), {
      scale: 1.12 * Math.max(0.01, cPop),
      pose: 'slicing',
      t: swing,
      facing: 1,
      seed: 420,
      accentProp: 'marker',
    });
  } else {
    drawStickFigure(pen, 285, groundY, {
      scale: 1.12,
      pose: 'pointing',
      t: time - 10.52,
      facing: 1,
      seed: 421,
    });
  }
}

// =========================================================================
// SCENE 5: MICRO-EXAMPLES (11.9262s - 16.6169s)
// "Don't write the report—open the doc. Don't run five miles—tie your shoes."
// Dynamic reacting stick figure below two rich 3D floating sketchbook cards!
// =========================================================================
export function drawSceneExamples(pen, time, beat) {
  const ctx = pen.ctx;
  const lt = Math.max(0, time - beat.start);

  const hp = Ease.outBack(Ease.seg(time, beat.start, beat.start + 0.30));
  pen.highlightStroke(270, 360, 740, 358, {
    color: 'rgba(230, 57, 70, 0.18)',
    width: 40,
    progress: hp,
    seed: 501,
  });
  drawMarkerText(ctx, 'SHRINK THE START', STAGE_CX, 355, {
    font: '400 48px "Permanent Marker", cursive',
    color: PALETTE.ink,
    scale: hp,
  });

  // Dynamically reacting stick figure below Card 2 (reacts to EVERY beat: NOPE -> YES! -> NOPE -> SO EASY!)
  const groundY = 1265;
  pen.line(110, groundY, 315, groundY, { width: 6, seed: 502 });

  let pose = 'slumped';
  let bubble = 'NOPE!';
  let bubbleCol = PALETTE.inkSoft;
  let bubbleStart = 12.15;

  if (time >= 13.20 && time < 14.22) {
    pose = 'eureka';
    bubble = 'EASY!';
    bubbleCol = PALETTE.accent;
    bubbleStart = 13.25;
  } else if (time >= 14.22 && time < 15.42) {
    pose = 'slumped';
    bubble = 'TOO FAR!';
    bubbleCol = PALETTE.inkSoft;
    bubbleStart = 14.45;
  } else if (time >= 15.42) {
    pose = 'victory';
    bubble = 'SO EASY!';
    bubbleCol = PALETTE.accent;
    bubbleStart = 15.48;
  }

  drawStickFigure(pen, 200, groundY, {
    scale: 0.72,
    pose,
    t: lt,
    facing: 1,
    seed: 505,
  });

  // Lively reaction speech bubble beside the stick figure throughout Scene 5!
  if (time >= bubbleStart) {
    const bp = Ease.outBack(Ease.seg(time, bubbleStart, bubbleStart + 0.24), 1.6);
    ctx.save();
    ctx.translate(415, 1175);
    ctx.scale(bp, bp);
    pen.roundBox(-108, -38, 216, 72, 22, {
      fill: PALETTE.white,
      stroke: bubbleCol,
      width: 6,
      seed: 508,
    });
    // Little speech tail pointing left toward character
    pen.polyline(
      [
        [-106, 6],
        [-128, 14],
        [-104, 22],
      ],
      { color: bubbleCol, width: 5, seed: 509 }
    );
    drawMarkerText(ctx, bubble, 0, -1, {
      font: '400 34px "Permanent Marker", cursive',
      color: bubbleCol,
    });
    ctx.restore();
  }
}

// =========================================================================
// SCENE 6: SNOWBALL MOMENTUM (16.6169s - 20.6732s)
// "Cross two minutes, friction vanishes, and momentum snowballs downhill."
// Hop past 2 MIN -> FRICTION wall shatters POOF! -> Kick snowball ->
// Snowball grows 4x HUGE downhill crushing tiny "DOUBT" & "EXCUSES" pebbles!
// =========================================================================
export function drawSceneSnowball(pen, time, beat) {
  const ctx = pen.ctx;

  // Sweeping whiteboard hill: flat 2-min launch pad -> exhilarating downhill!
  const slopePts = [
    [95, 760],
    [335, 760],
    [455, 805],
    [625, 970],
    [780, 1118],
    [930, 1190],
  ];
  pen.polyline(slopePts, {
    width: 8.5,
    progress: Ease.outCubic(Ease.seg(time, beat.start, beat.start + 0.25)),
    seed: 601,
    doublePass: true,
  });

  // Red "2 MIN" threshold flag pointing left cleanly at x = 246
  pen.line(246, 615, 246, 760, { color: PALETTE.accent, width: 7, seed: 602 });
  pen.filledPoly(
    [
      [246, 615],
      [136, 642],
      [246, 672],
    ],
    { fill: PALETTE.accent, stroke: PALETTE.ink, width: 5, seed: 603 }
  );
  drawMarkerText(ctx, '2 MIN', 202, 645, {
    font: '700 26px "Kalam", cursive',
    color: PALETTE.white,
  });

  // Stick figure hops cleanly past 2-MIN flag (16.72 - 17.42), cheers/nudges cleanly at x=335!
  const hopT = Ease.seg(time, 16.72, 17.42);
  const charX = 140 + hopT * 196;
  const charY = 760;
  drawStickFigure(pen, charX, charY, {
    scale: 0.84,
    pose: hopT < 0.98 ? 'hopping' : time < 18.42 ? 'pointing' : 'nudging',
    t: hopT < 0.98 ? hopT : time - 17.42,
    facing: 1,
    seed: 605,
  });

  // Jagged "FRICTION" wall clearly ahead at x=495 -> shatters cleanly POOF! at 18.08s!
  const vanishT = Ease.seg(time, 18.05, 18.58);
  if (vanishT < 0.99) {
    ctx.save();
    ctx.globalAlpha = 1 - vanishT;
    const wx = 495;
    const wy = 735;
    if (vanishT < 0.14) {
      pen.roundBox(wx - 34, wy - 80, 68, 168, 10, {
        fill: '#EDE5D5',
        stroke: PALETTE.ink,
        width: 7,
        seed: 610,
        hatch: true,
      });
      ctx.save();
      ctx.translate(wx, wy + 5);
      ctx.rotate(-Math.PI / 2);
      drawMarkerText(ctx, 'FRICTION', 0, 0, {
        font: '400 28px "Permanent Marker", cursive',
        color: PALETTE.accent,
      });
      ctx.restore();
    } else {
      const rng = mulberry32(615);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const dist = vanishT * (60 + rng() * 90);
        const px = wx + Math.cos(a) * dist;
        const py = wy + Math.sin(a) * dist;
        pen.circle(px, py, (1 - vanishT) * 24, (1 - vanishT) * 24, {
          fill: PALETTE.white,
          stroke: i % 2 === 0 ? PALETTE.accent : PALETTE.ink,
          width: 4,
          seed: 620 + i,
        });
      }
      drawMarkerText(ctx, 'POOF!', wx + 18, wy - 88 - vanishT * 28, {
        font: '400 46px "Permanent Marker", cursive',
        color: PALETTE.accent,
      });
    }
    ctx.restore();
  }

  // Tiny sketched "DOUBT" & "EXCUSES" pebbles on downhill slope that get SMASHED by the snowball!
  const rollStart = 18.52;
  const rollEnd = 20.55;
  const rollP = Ease.inQuad(Ease.seg(time, rollStart, rollEnd));
  const sbR = 30 + rollP * 104; // grows from 30px -> 134px HUGE!!
  const sbX = 445 + rollP * 385;
  const sbY = 790 + rollP * 345 - sbR * 0.82;
  const rot = rollP * Math.PI * 5.6;

  const pebbles = [
    { x: 610, y: 942, label: 'DOUBT', hitP: 0.36, seed: 660 },
    { x: 745, y: 1068, label: 'EXCUSES', hitP: 0.68, seed: 665 },
  ];
  for (const peb of pebbles) {
    if (rollP < peb.hitP) {
      pen.roundBox(peb.x - 42, peb.y - 24, 84, 38, 10, {
        fill: '#EDE5D5',
        stroke: PALETTE.inkSoft,
        width: 4.5,
        seed: peb.seed,
      });
      drawMarkerText(ctx, peb.label, peb.x, peb.y - 4, {
        font: '700 20px "Kalam", cursive',
        color: PALETTE.inkSoft,
      });
    } else if (rollP < peb.hitP + 0.25) {
      // Flying shattered pieces when crushed!
      const sp = (rollP - peb.hitP) / 0.25;
      ctx.save();
      ctx.globalAlpha = 1 - sp;
      for (let k = 0; k < 5; k++) {
        const ang = -2.2 + k * 0.55;
        const fx = peb.x + Math.cos(ang) * sp * 95;
        const fy = peb.y + Math.sin(ang) * sp * 85 - sp * 20;
        pen.circle(fx, fy, 7 * (1 - sp * 0.5), 7 * (1 - sp * 0.5), {
          fill: k % 2 === 0 ? PALETTE.accent : PALETTE.ink,
          stroke: null,
          seed: peb.seed + 10 + k,
        });
      }
      ctx.restore();
    }
  }

  // Snowball spawns cleanly AFTER POOF clears (at 18.35s) ahead of character's feet!
  if (time >= 18.32) {
    const sbPop = Ease.outBack(Ease.seg(time, 18.32, 18.55), 1.4);

    if (rollP > 0.06) {
      for (let i = 0; i < 5; i++) {
        const offset = (i - 2) * (20 + rollP * 18);
        const lx1 = sbX - sbR * 0.9 - 10;
        const ly1 = sbY - sbR * 0.4 + offset;
        const len = 65 + rollP * 135;
        pen.line(lx1, ly1, lx1 - len * 0.82, ly1 - len * 0.56, {
          color: i % 2 === 0 ? PALETTE.accent : PALETTE.inkSoft,
          width: 5 + rollP * 3,
          seed: 640 + i,
        });
      }
    }

    ctx.save();
    ctx.translate(sbX, sbY);
    ctx.scale(sbPop, sbPop);
    ctx.rotate(rot);
    pen.circle(0, 0, sbR, sbR * 0.97, {
      fill: PALETTE.white,
      stroke: PALETTE.ink,
      width: 8,
      seed: 650,
      doublePass: true,
    });
    const spiralPts = [];
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 3.0;
      const r = (i / 14) * sbR * 0.72;
      spiralPts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    pen.polyline(spiralPts, { color: PALETTE.pencil, width: 4.5, seed: 651 });
    ctx.restore();

    if (time >= 18.88) {
      const mp = Ease.outBack(Ease.seg(time, 18.88, 19.22));
      pen.highlightStroke(455, 535, 855, 515, {
        color: 'rgba(230, 57, 70, 0.22)',
        width: 48,
        progress: mp,
        seed: 655,
      });
      drawMarkerText(ctx, 'MOMENTUM!', 655, 522, {
        font: '400 62px "Permanent Marker", cursive',
        color: PALETTE.accent,
        scale: mp,
        angle: -0.05,
      });
    }
  }
}

// =========================================================================
// SCENE 7: PUNCHLINE & VICTORY (20.6732s - 24.587s)
// "Stop waiting for motivation. Just start for two minutes."
// Part A: Stick figure waiting sleepily under "MOTIVATION?" cloud -> Big Red X slashes it!
// Part B: Triumphant stick figure on giant "2:00" stopwatch + crisp red/white badge checkmark + confetti!
// =========================================================================
export function drawScenePunchline(pen, time, beat) {
  const ctx = pen.ctx;
  const switchT = 22.28;

  if (time < switchT) {
    const lt = time - beat.start;
    const cp = Ease.outBack(Ease.seg(time, beat.start, beat.start + 0.30));
    const cx = STAGE_CX + 45;
    const cy = 670;
    const groundY = 1175;

    // Ground line + bored waiting stick figure looking up at "MOTIVATION?" cloud!
    pen.line(140, groundY, 870, groundY, { width: 7, seed: 700 });
    const slashed = time > beat.start + 0.55;
    drawStickFigure(pen, 265, groundY, {
      scale: 1.05,
      pose: slashed ? 'eureka' : 'slumped',
      t: lt,
      facing: 1,
      seed: 704,
    });
    // Thought-bubble dots rising from stick figure's head to cloud!
    pen.circle(325, 920, 9, 9, { fill: '#EFEAE0', stroke: PALETTE.inkSoft, width: 4, seed: 705 });
    pen.circle(365, 865, 14, 14, { fill: '#EFEAE0', stroke: PALETTE.inkSoft, width: 4.5, seed: 706 });

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(cp, cp);
    const cloudPts = [
      [-205, 38],
      [-240, -15],
      [-185, -78],
      [-88, -106],
      [15, -120],
      [122, -94],
      [215, -58],
      [235, 15],
      [182, 74],
      [58, 88],
      [-78, 92],
      [-175, 78],
    ];
    pen.filledPoly(cloudPts, {
      fill: '#EFEAE0',
      stroke: PALETTE.inkSoft,
      width: 7,
      seed: 701,
      doublePass: true,
    });
    drawMarkerText(ctx, 'MOTIVATION?', 0, -4, {
      font: '400 54px "Permanent Marker", cursive',
      color: PALETTE.inkSoft,
    });

    // GIANT BOLD RED "X" slashing right across it!
    const x1 = Ease.outCubic(Ease.seg(time, beat.start + 0.35, beat.start + 0.58));
    const x2 = Ease.outCubic(Ease.seg(time, beat.start + 0.58, beat.start + 0.80));
    pen.line(-215, -104, 215, 98, { color: PALETTE.accent, width: 16, progress: x1, seed: 702 });
    pen.line(215, -104, -215, 98, { color: PALETTE.accent, width: 16, progress: x2, seed: 703 });
    ctx.restore();
  } else {
    const vt = time - switchT;
    const pop = Ease.outBack(Ease.seg(time, switchT, switchT + 0.38), 1.5);

    // Joyful hand-drawn confetti & starbursts around safe area
    const rng = mulberry32(777);
    const confP = Ease.outCubic(Ease.seg(time, 22.92, 23.65));
    if (confP > 0.01) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + (rng() - 0.5) * 0.25;
        const dist = 135 + confP * (155 + rng() * 195);
        const px = STAGE_CX + Math.cos(a) * dist;
        const py = 785 + Math.sin(a) * dist * 0.90 + confP * confP * 42;
        if (px < 95 || px > 915 || py < 305 || py > 1255) continue;
        const col = i % 2 === 0 ? PALETTE.accent : PALETTE.ink;
        if (i % 3 === 0) {
          pen.circle(px, py, 8, 8, { fill: col, stroke: null, seed: 730 + i });
        } else {
          const ang = a + confP * 3;
          pen.line(px - Math.cos(ang) * 14, py - Math.sin(ang) * 14, px + Math.cos(ang) * 14, py + Math.sin(ang) * 14, {
            color: col,
            width: 6,
            seed: 730 + i,
          });
        }
      }
    }

    // Giant crisp hand-drawn 2:00 STOPWATCH PODIUM in center!
    ctx.save();
    ctx.translate(STAGE_CX, 958);
    ctx.scale(pop, pop);

    pen.roundBox(-26, -182, 52, 28, 6, { fill: PALETTE.accent, stroke: PALETTE.ink, width: 6, seed: 710 });
    pen.line(0, -154, 0, -135, { width: 8, seed: 711 });

    pen.circle(0, 0, 142, 142, {
      fill: PALETTE.white,
      stroke: PALETTE.ink,
      width: 9,
      seed: 712,
      doublePass: true,
    });
    pen.circle(0, 0, 122, 122, {
      fill: null,
      stroke: PALETTE.accent,
      width: 5,
      seed: 713,
    });
    drawMarkerText(ctx, '2:00', 0, -6, {
      font: '400 88px "Permanent Marker", cursive',
      color: PALETTE.accent,
    });
    drawMarkerText(ctx, 'JUST START!', 0, 62, {
      font: '700 32px "Kalam", cursive',
      color: PALETTE.ink,
    });

    // Crisp filled red circular checkmark badge at top-right shoulder (100% legible off the rim!)
    if (time >= 22.92) {
      const badgePop = Ease.outBack(Ease.seg(time, 22.92, 23.22), 1.8);
      ctx.save();
      ctx.translate(114, -104);
      ctx.scale(badgePop, badgePop);
      pen.circle(0, 0, 44, 44, {
        fill: PALETTE.accent,
        stroke: PALETTE.white,
        width: 8,
        seed: 714,
      });
      pen.checkmark(2, 2, 42, {
        color: PALETTE.white,
        width: 10,
        progress: Ease.outCubic(Ease.seg(time, 22.98, 23.25)),
        seed: 715,
      });
      ctx.restore();
    }
    ctx.restore();

    // Triumphant stick figure celebrating RIGHT ON TOP of the 2:00 stopwatch!
    drawStickFigure(pen, STAGE_CX, 772, {
      scale: 1.05,
      pose: 'victory',
      t: vt,
      facing: 1,
      seed: 720,
      progress: 1,
    });

    pen.highlightStroke(245, 368, 765, 362, {
      color: 'rgba(230, 57, 70, 0.22)',
      width: 44,
      progress: Ease.outCubic(Ease.seg(time, switchT + 0.08, switchT + 0.40)),
      seed: 725,
    });
    drawMarkerText(ctx, 'THE 2-MINUTE RULE', STAGE_CX, 362, {
      font: '400 54px "Permanent Marker", cursive',
      color: PALETTE.ink,
      scale: pop,
    });
  }
}

// =========================================================================
// 3D FLOATING SKETCHBOOK CARDS (Dedicated CanvasTextures in Three.js!)
// =========================================================================
export function drawTitleCardTexture(pen, time) {
  const ctx = pen.ctx;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  pen.roundBox(24, 24, w - 48, h - 48, 32, {
    fill: '#FFFDF8',
    stroke: PALETTE.ink,
    width: 10,
    seed: 801,
    doublePass: true,
  });
  pen.highlightStroke(86, 170, w - 86, 164, {
    color: 'rgba(230, 57, 70, 0.25)',
    width: 54,
    progress: Ease.outCubic(Ease.seg(time, 7.50, 7.88)),
    seed: 802,
  });
  drawMarkerText(ctx, 'THE 2-MINUTE', w / 2, 122, {
    font: '400 72px "Permanent Marker", cursive',
    color: PALETTE.accent,
  });
  drawMarkerText(ctx, 'RULE', w / 2, 210, {
    font: '400 84px "Permanent Marker", cursive',
    color: PALETTE.ink,
  });
}

export function drawExampleCard1(pen, time) {
  const ctx = pen.ctx;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  pen.roundBox(20, 20, w - 40, h - 40, 28, {
    fill: '#FFFDF8',
    stroke: PALETTE.ink,
    width: 9,
    seed: 810,
    doublePass: true,
  });

  // Top row: neat stacked report icon on far left + "WRITE THE REPORT"
  pen.roundBox(58, 66, 60, 76, 6, { fill: '#E5DDD0', stroke: PALETTE.ink, width: 4.5, seed: 809 });
  pen.roundBox(68, 56, 60, 76, 6, { fill: '#FAF6EE', stroke: PALETTE.ink, width: 5, seed: 811 });
  pen.line(80, 78, 114, 78, { width: 3.5, seed: 812 });
  pen.line(80, 96, 114, 96, { width: 3.5, seed: 813 });
  pen.line(80, 114, 104, 114, { width: 3.5, seed: 814 });

  drawMarkerText(ctx, 'WRITE THE REPORT', 158, 102, {
    font: '700 45px "Kalam", cursive',
    color: time > 12.8 ? PALETTE.pencil : PALETTE.ink,
    align: 'left',
  });

  // Crisp red strikethrough ONLY across the text (never mangling the icon!)
  if (time >= 12.70) {
    pen.line(150, 104, 650, 96, {
      color: PALETTE.accent,
      width: 11,
      progress: Ease.outCubic(Ease.seg(time, 12.70, 12.96)),
      seed: 815,
    });
  }

  // Bottom row: red arrow -> cute mini blank doc icon + "OPEN THE DOC" + CHECKMARK!
  if (time >= 13.16) {
    const p = Ease.outBack(Ease.seg(time, 13.16, 13.50));
    pen.arrow(98, 152, 108, 214, 148, 226, {
      color: PALETTE.accent,
      width: 7,
      progress: Ease.outCubic(Ease.seg(time, 13.16, 13.40)),
      seed: 816,
      headSize: 18,
    });

    // Cute mini single blank page icon with red blinking cursor!
    pen.roundBox(162, 192, 46, 58, 6, { fill: PALETTE.white, stroke: PALETTE.accent, width: 4.5, seed: 819 });
    pen.line(176, 206, 176, 224, { color: PALETTE.accent, width: 4, seed: 820 });

    pen.highlightStroke(222, 224, 595, 220, {
      color: 'rgba(230, 57, 70, 0.20)',
      width: 46,
      progress: p,
      seed: 817,
    });
    drawMarkerText(ctx, 'OPEN THE DOC', 226, 224, {
      font: '400 46px "Permanent Marker", cursive',
      color: PALETTE.ink,
      align: 'left',
      scale: p,
    });
    pen.checkmark(658, 218, 46, {
      color: PALETTE.accent,
      width: 11,
      progress: Ease.outCubic(Ease.seg(time, 13.36, 13.66)),
      seed: 818,
    });
  }
}

export function drawExampleCard2(pen, time) {
  const ctx = pen.ctx;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);

  pen.roundBox(20, 20, w - 40, h - 40, 28, {
    fill: '#FFFDF8',
    stroke: PALETTE.ink,
    width: 9,
    seed: 830,
    doublePass: true,
  });

  // Top row: unmistakable hand-drawn "5 MI" map route icon with pins!
  pen.polyline(
    [
      [62, 130],
      [78, 88],
      [104, 114],
      [126, 72],
    ],
    { color: PALETTE.inkSoft, width: 5, dash: [8, 8], seed: 831 }
  );
  pen.circle(62, 130, 8, 8, { fill: PALETTE.ink, stroke: null, seed: 832 });
  pen.circle(126, 72, 10, 10, { fill: PALETTE.accent, stroke: PALETTE.ink, width: 3.5, seed: 833 });
  drawMarkerText(ctx, '5 MI', 96, 145, {
    font: '700 22px "Kalam", cursive',
    color: PALETTE.inkSoft,
  });

  drawMarkerText(ctx, 'RUN FIVE MILES', 162, 102, {
    font: '700 45px "Kalam", cursive',
    color: time > 15.10 ? PALETTE.pencil : PALETTE.ink,
    align: 'left',
  });

  // Red strikethrough cleanly across the text only!
  if (time >= 15.00) {
    pen.line(154, 106, 610, 94, {
      color: PALETTE.accent,
      width: 11,
      progress: Ease.outCubic(Ease.seg(time, 15.00, 15.24)),
      seed: 835,
    });
  }

  // Bottom row: arrow -> cute hand-drawn running sneaker icon + "TIE YOUR SHOES" + CHECKMARK!
  if (time >= 15.40) {
    const p = Ease.outBack(Ease.seg(time, 15.40, 15.72));
    pen.arrow(98, 158, 108, 214, 148, 226, {
      color: PALETTE.accent,
      width: 7,
      progress: Ease.outCubic(Ease.seg(time, 15.40, 15.62)),
      seed: 836,
      headSize: 18,
    });

    // Cute hand-drawn sneaker silhouette with red laces!
    pen.filledPoly(
      [
        [156, 238],
        [156, 206],
        [176, 202],
        [192, 218],
        [218, 222],
        [222, 238],
      ],
      { fill: PALETTE.white, stroke: PALETTE.ink, width: 4.5, seed: 839 }
    );
    pen.line(154, 240, 224, 240, { color: PALETTE.accent, width: 5, seed: 840 });
    pen.line(180, 206, 194, 214, { color: PALETTE.accent, width: 4, seed: 841 });

    pen.highlightStroke(236, 224, 610, 220, {
      color: 'rgba(230, 57, 70, 0.20)',
      width: 46,
      progress: p,
      seed: 837,
    });
    drawMarkerText(ctx, 'TIE YOUR SHOES', 240, 224, {
      font: '400 44px "Permanent Marker", cursive',
      color: PALETTE.ink,
      align: 'left',
      scale: p,
    });
    pen.checkmark(664, 218, 46, {
      color: PALETTE.accent,
      width: 11,
      progress: Ease.outCubic(Ease.seg(time, 15.56, 15.84)),
      seed: 838,
    });
  }
}

// =========================================================================
// KINETIC WORD-FOR-BEAT CAPTIONS (Max 2-4 words at once, strictly in safe zone!)
// =========================================================================
export function buildCaptionChunks(words) {
  const chunks = [];
  const groupsSpec = [
    [0, 3],
    [4, 8],
    [9, 10],
    [11, 12],
    [13, 15],
    [16, 17],
    [18, 19],
    [20, 21],
    [22, 24],
    [25, 26],
    [27, 28],
    [29, 31],
    [32, 34],
    [35, 38],
    [39, 41],
    [42, 45],
    [46, 48],
    [49, 51],
    [52, 53],
    [54, 55],
    [56, 57],
    [58, 59],
    [60, 61],
    [62, 63],
    [64, 66],
  ];

  for (const [i0, i1] of groupsSpec) {
    if (i0 < words.length) {
      chunks.push(words.slice(i0, Math.min(words.length, i1 + 1)));
    }
  }

  return chunks.map((group, idx) => {
    const start = group[0].start - 0.05;
    const isLast = idx === chunks.length - 1;
    // Keep the final punchline caption visible cleanly right through the final frame!
    const nextStart = isLast ? group[group.length - 1].end + 5.0 : chunks[idx + 1][0].start - 0.05;
    const end = isLast ? nextStart : Math.min(group[group.length - 1].end + 0.45, nextStart);
    return {
      words: group,
      start,
      end,
      isLast,
    };
  });
}

const EMPHASIS_WORDS = new Set([
  'hours',
  'starting',
  'ten',
  'times',
  'energy',
  'two-minute',
  'rule',
  'shrink',
  'mountain',
  'step',
  'open',
  'doc',
  'tie',
  'shoes',
  'vanishes',
  'snowballs',
  'stop',
  'start',
  'two',
  'minutes',
]);

export function drawKineticCaptions(pen, time, chunks) {
  const ctx = pen.ctx;
  const active = chunks.find((c) => time >= c.start && time <= c.end);
  if (!active) return;

  // Snappy 0.09s scale pop from 0.82 -> 1.0 (never shrinks to an unreadable ant on transition frame!)
  const popProg = Ease.outBack(Ease.seg(time, active.start, active.start + 0.11), 1.4);
  const enterS = 0.80 + 0.20 * popProg;
  const capY = 1395;
  const capX = STAGE_CX;
  const maxLineW = 795;

  // Strictly ONE active spoken word index so red highlight pills never merge!
  let spokenIdx = -1;
  for (let i = 0; i < active.words.length; i++) {
    const w = active.words[i];
    const isFinalWord = i === active.words.length - 1;
    const nextStart = !isFinalWord ? active.words[i + 1].start : active.isLast ? w.end + 5.0 : w.end + 0.35;
    if (time >= w.start - 0.02 && time < nextStart - 0.01) {
      spokenIdx = i;
    }
  }

  ctx.save();
  const baseSize = active.words.length <= 2 ? 74 : active.words.length === 3 ? 64 : 56;
  const items = active.words.map((w, i) => {
    const clean = w.word.replace(/[^a-zA-Z0-9-]/g, '').toLowerCase();
    const isEmph = EMPHASIS_WORDS.has(clean);
    const isSpoken = i === spokenIdx;
    const font = isEmph
      ? `400 ${baseSize}px "Permanent Marker", cursive`
      : `700 ${baseSize + 4}px "Kalam", cursive`;
    ctx.font = font;
    const text = w.word.toUpperCase();
    const width = ctx.measureText(text).width;
    return { w, text, font, width, isEmph, isSpoken };
  });

  const gap = 36;
  const rawTotalW = items.reduce((s, it) => s + it.width, 0) + gap * Math.max(0, items.length - 1);
  const fitScale = rawTotalW > maxLineW ? maxLineW / rawTotalW : 1.0;

  ctx.translate(capX, capY);
  ctx.scale(enterS * fitScale, enterS * fitScale);

  const padX = 40;
  const pillW = rawTotalW + padX * 2;
  const pillH = baseSize + 50;
  ctx.fillStyle = 'rgba(250, 247, 240, 0.95)';
  ctx.beginPath();
  ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(26, 28, 34, 0.14)';
  ctx.lineWidth = 3;
  ctx.stroke();

  let cursorX = -rawTotalW / 2;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const cx = cursorX + it.width / 2;
    const popS = it.isSpoken ? 1.07 : 1.0;

    if (it.isSpoken) {
      ctx.save();
      ctx.fillStyle = PALETTE.accent;
      const bw = it.width * popS + 22;
      const bh = baseSize * 1.12;
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, -bh / 2, bw, bh, 14);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, 3);
    ctx.scale(popS, popS);
    ctx.font = it.font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = it.isSpoken ? PALETTE.white : it.isEmph ? PALETTE.accent : PALETTE.ink;
    ctx.fillText(it.text, 0, 0);
    ctx.restore();

    cursorX += it.width + gap;
  }

  ctx.restore();
}
