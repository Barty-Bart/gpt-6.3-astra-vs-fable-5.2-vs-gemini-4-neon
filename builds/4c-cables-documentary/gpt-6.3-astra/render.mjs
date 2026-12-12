import {chromium} from 'playwright-core'
import {createServer} from 'node:http'
import {readFile,mkdir,writeFile,access} from 'node:fs/promises'
import path from 'node:path'
const types={'.js':'text/javascript','.json':'application/json','.html':'text/html','.woff2':'font/woff2'}
const server=createServer(async(req,res)=>{
 const p=path.resolve('.'+new URL(req.url,'http://localhost').pathname)
 if(!p.startsWith(process.cwd()+'/'))return res.writeHead(403).end()
 try{const data=await readFile(p); res.writeHead(200,{'Content-Type':types[path.extname(p)]||'application/octet-stream'}); res.end(data)}
 catch{res.writeHead(404);res.end()}
})
await new Promise(r=>server.listen(0,'127.0.0.1',r))
const preview=process.argv.length>2,folder=preview?'checks':'build/frames'
await mkdir(folder,{recursive:true})
let work=preview?process.argv.slice(2).map(x=>Math.round(Number(x)*30)):Array.from({length:900},(_,i)=>i)
if(process.env.RANGE) {const [a,b]=process.env.RANGE.split('-').map(Number);work=work.filter(i=>i>=a&&i<=b)}
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-accelerated-2d-canvas']})
let count=0, start=Date.now()
async function render(){
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 page.on('pageerror',err=>console.error(err));page.on('console',msg=>console.log(msg.text().slice(0,550)))
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html')
 await page.waitForFunction(()=>window.go!=null)
 while(work.length){
  const i=work.shift(),filename=folder+'/'+String(i).padStart(4,'0')+'.jpg'
  if(!preview&&process.env.RESUME&&await access(filename).then(()=>true,()=>false))continue
  const jpg=await page.evaluate(i=>window.go(i),i)
  await writeFile(filename,Buffer.from(jpg,'base64'))
  if(++count%30===0||preview)console.log(i,((Date.now()-start)/count).toFixed(0)+' ms/frame')
 }
}
try{await Promise.all(Array.from({length:preview?1:Number(process.env.JOBS||4)},render))}finally{await browser.close();server.close()}
