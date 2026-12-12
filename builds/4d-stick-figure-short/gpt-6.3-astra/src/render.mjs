import {mkdirSync} from 'node:fs'
import {render} from './timeline.mjs'
const [dir='build/frames',start=0,end=750,stride=1]=process.argv.slice(2)
mkdirSync(dir,{recursive:true})
for(let f=+start;f<+end;f+=+stride){
 render(f,dir+'/'+String(f).padStart(4,'0')+'.png')
}
