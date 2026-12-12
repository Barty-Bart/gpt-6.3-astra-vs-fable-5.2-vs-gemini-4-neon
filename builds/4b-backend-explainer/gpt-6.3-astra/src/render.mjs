// Usage: node src/render.mjs [0:900 | 0 150 300 ...]. End exclusive.
import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {resolve, extname} from 'node:path'
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
const out='build/frames'
mkdirSync(out,{recursive:true})
let args=process.argv.slice(2)
if(!args.length)args=['0:900']
const frames=args.flatMap(s=>{let [a,b]=s.split(':').map(Number);return b?Array.from({length:b-a},(_,i)=>i+a):[a]})
const server=createServer((req,res)=>{
 let url=new URL(req.url,'http://localhost'), path=url.pathname
 if(req.method==='POST'&&/^\/frame\/\d+$/.test(path)){
   const chunks=[];req.on('data',c=>chunks.push(c));req.on('end',()=>{
   writeFileSync(out+'/'+path.split('/').pop().padStart(4,'0')+'.png',Buffer.concat(chunks));res.end('ok')});return
 }
 try {
  if(!/^\/(src|node_modules|build)\//.test(path))throw Error()
  const mime={'.mjs':'text/javascript','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml','.html':'text/html','.json':'application/json'}
  const data=readFileSync(resolve('.'+path))
  res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(data)
 }catch{res.writeHead(404).end()}
})
await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
let browser
try {
 browser=await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist',...(process.platform==='darwin'?['--use-angle=metal']:[]),'--enable-unsafe-swiftshader']})
 // Release temporary PNG buffers and GPU resources between chunks. A retry
 // replays just the current batch from its absolute frame numbers.
 const newPage=async()=>{
  const next=await browser.newPage({viewport:{width:1920,height:1080}})
  next.on('pageerror',e=>console.error(e))
  next.on('console',e=>console.log(e.text()))
  await next.goto('http://127.0.0.1:'+server.address().port+'/src/index.html')
  await next.evaluate(()=>window.loaded)
  return next
 }
 let page, start=performance.now()
 for(let i=0;i<frames.length;i+=15){
  if(i%120===0){await page?.close();page=await newPage()}
  const batch=frames.slice(i,i+15)
  try{
   await page.evaluate(list=>window.paint(list),batch)
  }catch(err){
   console.warn('Retrying batch',i,err.message)
   await page.close()
   page=await newPage()
   await page.evaluate(list=>window.paint(list),batch)
  }
  console.log('Frames',Math.min(frames.length,i+15),'/',frames.length,'in',((performance.now()-start)/1000).toFixed(1),'seconds')
 }
}finally{await browser?.close();server.close()}
