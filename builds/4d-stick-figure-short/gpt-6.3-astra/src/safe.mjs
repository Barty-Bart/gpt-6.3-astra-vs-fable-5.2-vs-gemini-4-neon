import {writeFileSync} from 'node:fs'
process.env.SAFE_PASS='1'
const {render}=await import('./timeline.mjs')
const bounds=Array.from({length:750},(_,i)=>render(i,null))
writeFileSync('build/safe.json',JSON.stringify(bounds))
let bad=bounds.filter(([f,l,t,r,b])=>l<135||r>=945||t<240||b>=1680||r<=l)
console.log(bad.length+' frames outside title safe',bad.slice(0,40))
if(bad.length)process.exitCode=1
