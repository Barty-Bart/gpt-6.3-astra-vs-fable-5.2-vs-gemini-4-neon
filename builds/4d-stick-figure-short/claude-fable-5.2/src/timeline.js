// Single source of truth for timing.
//
// Every cue is derived from the word timestamps that edge-tts reported for the
// voiceover (audio/vo.words.json), so drawings, camera moves, captions and
// sound effects all stay glued to the narration — regenerate the voice and
// the whole film re-times itself.
//
// Runs in the browser (renderer) and in Node (sound-effect scheduler).

import { COLLECT } from './hill.js';

export const FPS = 30;
export const VO_OFFSET = 0.22; // seconds of picture before the narration file starts
// edge-tts reports a word boundary ~90-130 ms before the word becomes audible after a
// pause (measured against the waveform), and exactly on it mid-phrase. Nudging every
// visual cue 60 ms later keeps both cases inside the window where picture and sound
// read as simultaneous (never more than ~2 frames apart).
export const SYNC_LAG = 0.06;
export const DURATION = 24.0;
export const FRAMES = Math.round(DURATION * FPS);

const EXPECT = ('starting is ten times harder than continuing your brain sees the whole mountain and freezes ' +
  'so don\'t climb it shrink it slice off a piece so tiny it takes just two minutes not write the report just ' +
  'write one sentence two minutes is too small to dread and once you\'re moving momentum does the rest ' +
  'that\'s the two-minute rule start tiny start now').split(' ');

export let W = [];   // word start times (video clock)
export let WE = [];  // word end times
export let T = {};   // named cues
export let SFX = []; // {t, name, gain, pan, ...}

export function initTimeline(words) {
  if (words.length !== EXPECT.length) throw new Error(`expected ${EXPECT.length} words, got ${words.length}`);
  words.forEach((w, i) => {
    const a = w.text.toLowerCase().replace(/[^a-z'\-]/g, '');
    if (a !== EXPECT[i]) throw new Error(`word ${i}: expected "${EXPECT[i]}", got "${w.text}"`);
  });
  W = words.map((w) => w.start + VO_OFFSET + SYNC_LAG);
  WE = words.map((w) => w.end + VO_OFFSET + SYNC_LAG);

  T = {
    // --- A: the mountain -------------------------------------------------
    starting: W[0], is: W[1], ten: W[2], harder: W[4], than: W[5], continuing: W[6],
    hookOut: WE[6] + 0.2,
    brain: W[8], sees: W[9], the1: W[10], whole: W[11], mountain: W[12],
    loomOut: W[13] - 0.1,
    and: W[13], freezes: W[14], freezeOut: WE[14] + 0.22,
    so: W[15], dont: W[16], climb: W[17], it1: W[18], climbOut: WE[18] + 0.22,
    shrink: W[19], it2: W[20], shrinkOut: WE[20] + 0.2,
    slice: W[21], off: W[22], a: W[23], piece: W[24], soTiny: W[25], tiny: W[26],
    land: W[24] + 0.12,          // sliced chunk hits the ground
    sliceOut: WE[26] + 0.12,
    itTakes: W[27], takes: W[28], just1: W[29], two: W[30], minutes: W[31],
    // --- whip to B: the cards -------------------------------------------
    whipB0: WE[31] + 0.0, whipB1: W[32] - 0.02,
    not: W[32], write1: W[33], the2: W[34], report: W[35], reportX: WE[35] - 0.2,
    just2: W[36], write2: W[37], one: W[38], sentence: W[39], checkOn: WE[39] + 0.02,
    clearCards: W[40] - 0.16,
    twoB: W[40], minutesB: W[41], too: W[43], small: W[44], to: W[45], dread: W[46],
    // --- whip to C: the hill --------------------------------------------
    whipC0: WE[46] + 0.02, whipC1: W[47] - 0.02,
    andOnce: W[47], once: W[48], youre: W[49], moving: W[50],
    kick: W[50] + 0.04,
    mount0: W[50] + 0.38, mount1: W[51] + 0.02,
    momentum: W[51], does: W[52], the3: W[53], rest: W[54], restOut: WE[54] + 0.2,
    thats: W[55], the4: W[56], twoMinute: W[57], rule: W[58],
    leap: W[55] + 0.16, touchdown: W[58] + 0.03,
    titleOut: WE[58] + 0.24,
    start1: W[59], tiny2: W[60], start2: W[61], now: W[62],
    end: DURATION,
  };

  const s = [];
  const add = (t, name, gain = 1, pan = 0, extra = {}) => s.push({ t: +t.toFixed(4), name, gain, pan, ...extra });

  // A — hook
  add(0.02, 'scribble', 0.8, 0.25, { dur: 0.6 });
  for (let i = 0; i < 7; i++) add(0.3 + i * 0.115, 'pop', 0.34, 0.3, { pitch: 0.9 + i * 0.07 });
  add(T.starting, 'tick', 0.5);
  add(T.ten - 0.01, 'slam', 1.0, 0);
  add(T.harder - 0.01, 'slam', 0.85, 0, { pitch: 0.9 });
  add(T.continuing + 0.1, 'sigh', 0.7, -0.3);
  // loom
  add(T.brain + 0.1, 'rumble', 0.9, 0.15, { dur: T.and - T.brain });
  add(T.whole, 'pop', 0.5, 0.2, { pitch: 0.6 });
  add(T.mountain, 'slam', 0.6, 0.1, { pitch: 0.75 });
  // freeze
  add(T.freezes - 0.05, 'whoosh', 0.55, -0.2, { dur: 0.22 });
  add(T.freezes, 'freeze', 1.0, -0.2);
  // thaw + don't climb
  add(T.so - 0.02, 'shatter', 0.8, -0.2);
  add(T.dont, 'slash', 0.9, 0.2);
  add(T.climb, 'slash', 0.9, 0.3, { pitch: 1.12 });
  // light bulb
  add(T.shrink - 0.02, 'pop', 0.8, -0.2, { pitch: 1.25 });
  add(T.shrink, 'ding', 1.0, -0.2);
  add(T.it2, 'squish', 0.7, 0);
  // slice
  add(T.slice - 0.1, 'whoosh', 0.5, -0.2, { dur: 0.16 });
  add(T.slice + 0.03, 'shing', 1.0, -0.1);
  add(T.land, 'thud', 0.9, -0.2);
  add(T.soTiny + 0.02, 'pop', 0.5, -0.1, { pitch: 1.5 });
  add(T.itTakes + 0.02, 'boing', 0.55, -0.2, { pitch: 1.2 });   // the hop onto the stone
  add(T.just1, 'thud', 0.7, -0.1, { pitch: 1.3 });
  add(T.two - 0.02, 'pop', 0.8, 0, { pitch: 1.1 });
  for (let i = 0; i < 4; i++) add(T.two + 0.08 + i * 0.14, 'tick', 0.6, 0.15, { pitch: i % 2 ? 0.86 : 1 });
  add(T.minutes + 0.12, 'scribble', 0.5, 0, { dur: 0.22 });

  // whip → B
  add(T.whipB0 - 0.04, 'whoosh', 1.0, 0, { dur: 0.42, sweep: 1 });
  add(T.not, 'bonk', 1.0, -0.15);
  add(T.write1, 'scribble', 0.6, 0, { dur: T.reportX - T.write1 });
  add(T.reportX, 'slash', 0.9, -0.1, { pitch: 0.9 });
  add(T.reportX + 0.13, 'slash', 0.9, 0.1, { pitch: 1.05 });
  add(T.just2 - 0.03, 'whoosh', 0.45, 0, { dur: 0.16 });
  add(T.just2, 'pop', 1.0, 0, { pitch: 1.0 });
  add(T.write2, 'scribble', 0.6, 0, { dur: T.checkOn - T.write2 - 0.05 });
  add(T.checkOn, 'ding', 1.0, 0.1, { pitch: 1.335 });
  add(T.checkOn - 0.02, 'pop', 0.5, 0.1, { pitch: 1.4 });
  // too small to dread
  add(T.twoB - 0.08, 'whoosh', 0.5, 0.3, { dur: 0.25 });        // the finished sticky flies off
  add(T.twoB - 0.02, 'pop', 0.7, 0.3, { pitch: 1.1 });
  for (let i = 0; i < 5; i++) add(T.twoB + 0.1 + i * 0.15, 'tick', 0.5, 0.3, { pitch: i % 2 ? 0.86 : 1 });
  add(T.small, 'squish', 0.7, -0.3);
  add(T.dread + 0.06, 'pop', 0.7, -0.3, { pitch: 1.7 });

  // whip → C
  add(T.whipC0 - 0.04, 'whoosh', 1.0, 0, { dur: 0.42, sweep: 1 });
  add(T.kick - 0.2, 'whoosh', 0.4, -0.3, { dur: 0.18 });
  add(T.kick, 'thud', 0.8, -0.2, { pitch: 1.5 });
  add(T.kick + 0.02, 'roll', 1.0, 0, { dur: T.touchdown + 0.5 - T.kick });
  add(T.mount0, 'boing', 0.6, -0.1);
  COLLECT.forEach((tau, i) => add(T.kick + tau, 'collect', 0.75, 0.2, { pitch: [1, 1.122, 1.26, 1.335, 1.498, 1.682, 1.888][i] }));
  add(T.momentum, 'slam', 0.7, 0, { pitch: 1.1 });
  add(T.leap, 'whoosh', 0.7, 0.1, { dur: 0.5, sweep: 1 });
  add(T.touchdown, 'thud', 1.0, 0);
  add(T.touchdown, 'slam', 0.8, 0);
  add(T.touchdown + 0.1, 'whoosh', 0.5, 0.6, { dur: 0.45 });
  add(T.twoMinute, 'pop', 0.7, 0, { pitch: 1.2 });
  add(T.rule + 0.18, 'scribble', 0.5, 0, { dur: 0.25 });
  // outro
  add(T.start1 - 0.02, 'pop', 0.7, 0, { pitch: 1.0 });
  add(T.tiny2, 'pop', 0.7, 0, { pitch: 1.26 });
  add(T.start2 - 0.02, 'slam', 0.9, 0);
  add(T.now + 0.14, 'scribble', 0.45, 0, { dur: 0.22 });
  // victory chime lands right after the last word, so it never talks over the punchline
  add(WE[62] + 0.04, 'chime', 1.0, 0);
  add(WE[62] + 0.34, 'sparkle', 0.7, 0);

  SFX = s.sort((a, b) => a.t - b.t);
  return { W, WE, T, SFX };
}
