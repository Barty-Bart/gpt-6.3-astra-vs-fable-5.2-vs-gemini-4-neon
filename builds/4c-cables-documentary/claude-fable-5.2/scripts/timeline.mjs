#!/usr/bin/env node
// Lays the five narration clips out on a single timeline and derives every
// scene boundary + animation/SFX cue from the *spoken word timestamps*
// (build/words.json, produced by scripts/tts.py). Both the renderer and the
// sound-design script read the resulting build/timeline.json, so picture and
// sound share one source of truth.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const words = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/words.json'), 'utf8'));

const FPS = 30;
const GAP = 0.34; // silence between the end of one beat's speech and the next first word
const FIRST_WORD_AT = 0.15;
const EXTRA_GAP = { 5: 0.16 }; // a longer breath before the closing line (the zoom-out happens here)
// extra silence inserted inside a clip, at the natural pause before a word
const PAUSES = { 5: [{ before: "It's", add: 0.45 }] };
const TARGET = 30.0; // total running time, if the closing hold stays sensible
const TAIL_MIN = 1.6, TAIL_MAX = 2.8;

const vo = [];
const shifts = {}; // beat -> (clipTime) => extra delay for that moment of the clip
let firstWordAt = FIRST_WORD_AT;
for (const b of words.beats) {
  firstWordAt += EXTRA_GAP[b.n] || 0;
  const start = firstWordAt - b.words[0].t;
  // split points: the middle of the silence before each "pause" word
  const splits = (PAUSES[b.n] || []).map((p) => {
    const i = b.words.findIndex((x) => x.w.toLowerCase().startsWith(p.before.toLowerCase()));
    if (i < 1) throw new Error(`pause word "${p.before}" not found in beat ${b.n}`);
    return { at: (b.words[i - 1].t + b.words[i - 1].d + b.words[i].t) / 2, add: p.add };
  });
  const shift = (t) => splits.reduce((a, s) => a + (t >= s.at ? s.add : 0), 0);
  shifts[b.n] = shift;
  // audio segments of this clip: [ss, to) placed on the timeline at `at`
  const edges = [0, ...splits.map((s) => s.at), b.dur];
  const segs = edges.slice(0, -1).map((ss, i) => ({ ss: +ss.toFixed(3), to: +edges[i + 1].toFixed(3), at: +(start + ss + shift(ss)).toFixed(3) }));
  const speechEnd = start + b.speechEnd + shift(b.speechEnd);
  vo.push({ n: b.n, file: b.file, start: +start.toFixed(3), speechEnd: +speechEnd.toFixed(3), text: b.text, segs });
  firstWordAt = speechEnd + GAP;
}

// global time of a word in a beat (nth occurrence, case-insensitive prefix)
function hit(beat, text, nth) {
  const b = words.beats.find((x) => x.n === beat);
  const hits = b.words.filter((x) => x.w.toLowerCase().startsWith(text.toLowerCase()));
  if (!hits[nth]) throw new Error(`word "${text}" not found in beat ${beat}`);
  return hits[nth];
}
const w = (beat, text, nth = 0) => { const h = hit(beat, text, nth); return +(vo[beat - 1].start + h.t + shifts[beat](h.t)).toFixed(3); };
const wEnd = (beat, text, nth = 0) => { const h = hit(beat, text, nth); return +(vo[beat - 1].start + h.t + h.d + shifts[beat](h.t)).toFixed(3); };

// scene boundaries sit in the breath between sentences
const cut = (i) => +(vo[i].speechEnd + GAP * 0.42).toFixed(3);
const tail = TARGET - vo[4].speechEnd;
const frames = Math.round((tail >= TAIL_MIN && tail <= TAIL_MAX ? TARGET : vo[4].speechEnd + 2.0) * FPS);
const duration = frames / FPS;
const ids = ['hook', 'scale', 'cable', 'danger', 'takeaway'];
const scenes = ids.map((id, i) => ({ id, start: i === 0 ? 0 : cut(i - 1), end: i === 4 ? duration : cut(i) }));

const transitions = [
  { at: scenes[0].end, dur: 0.62, type: 'sheet', dir: [-1, 0] },
  { at: scenes[1].end, dur: 0.56, type: 'zoom' },
  { at: scenes[2].end, dur: 0.62, type: 'sheet', dir: [0, 1] },
  { at: scenes[3].end, dur: 0.7, type: 'zoomout' },
];

const cues = {
  // 1 · hook
  mythIn: 0.12,
  strike: +(w(1, 'satellites') + 0.42).toFixed(3),
  dive: +(w(1, 'satellites') + 0.62).toFixed(3),
  ninetyNine: w(1, 'ninety-nine'),
  data: w(1, 'of'),
  undersea: w(1, 'undersea'),
  // 2 · scale
  km: w(2, '1.4'),
  cableWord: w(2, 'cable'),
  enough: w(2, 'enough'),
  thirtyFive: w(2, 'thirty-five'),
  // 3 · cross-section
  each: w(3, 'Each'),
  hose: w(3, 'garden'),
  steel: w(3, 'steel'),
  copper: w(3, 'copper'),
  glass: w(3, 'hair-thin'),
  pulsing: w(3, 'pulsing'),
  // 4 · danger
  fragile: w(4, 'fragile'),
  anchors: w(4, 'Anchors'),
  nets: w(4, 'fishing'),
  snap: w(4, 'break'),
  twoHundred: w(4, 'two'),
  repair: w(4, 'repair'),
  haul: w(4, 'haul'),
  deep: w(4, 'deep'),
  splice: w(4, 'splice'),
  // 5 · takeaway
  cloud: w(5, 'cloud'),
  sky: w(5, 'sky'),
  skyEnd: wEnd(5, 'sky'),
  its: w(5, "It's"),
  bottom: w(5, 'bottom'),
  ocean: w(5, 'ocean'),
  end: vo[4].speechEnd,
};

const out = { fps: FPS, frames, duration, vo, scenes, transitions, cues, voice: words.voice };
fs.writeFileSync(path.join(ROOT, 'build/timeline.json'), JSON.stringify(out, null, 1));
console.log(`timeline: ${duration.toFixed(2)}s (${frames} frames)`);
for (const s of scenes) console.log(`  ${s.id.padEnd(9)} ${s.start.toFixed(2)} – ${s.end.toFixed(2)}`);
