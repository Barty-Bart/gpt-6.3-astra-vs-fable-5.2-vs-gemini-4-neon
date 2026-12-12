import {readFileSync} from 'node:fs'
export const words=JSON.parse(readFileSync('assets/words.json'))
export const cue=i=>words[i][1]
export const cuts=[0,6,20,24,35,48,57].map(i=>cue(i)-.06)
// Source-file time, including the small delay in the MP3 decoder.
export const clock=frame=>frame/30-.032
