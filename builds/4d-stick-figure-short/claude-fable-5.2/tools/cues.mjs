// Print every named cue (seconds + frame) and export the sound-effect schedule.
//   node tools/cues.mjs            → prints cues, writes build/sfx_events.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initTimeline, FPS, DURATION, VO_OFFSET } from '../src/timeline.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const words = JSON.parse(fs.readFileSync(path.join(ROOT, 'audio/vo.words.json'))).words;
const { T, SFX } = initTimeline(words);
fs.mkdirSync(path.join(ROOT, 'build'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'build/sfx_events.json'), JSON.stringify({ duration: DURATION, voOffset: VO_OFFSET, events: SFX }, null, 1));
if (!process.argv.includes('--quiet')) {
  console.log(Object.entries(T).map(([k, v]) => `${k}:${v.toFixed(2)}(${Math.round(v * FPS)})`).join('  '));
  console.log(`${SFX.length} sfx events → build/sfx_events.json`);
}
