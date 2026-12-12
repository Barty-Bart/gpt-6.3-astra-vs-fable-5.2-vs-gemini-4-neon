// node shoot.mjs outDir name=url ...  : full-page desktop + phone captures, plus errors/overflow
import {spawn} from 'child_process';import fs from 'fs';import os from 'os';import path from 'path';
const [,,out,...items]=process.argv;const base=os.homedir()+'/Library/Caches/ms-playwright/chromium_headless_shell-1208';
const find=d=>{for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,f.name);if(f.isDirectory()){const r=find(p);if(r)return r}else if(/^(chrome-)?headless[-_]shell$/.test(f.name))return p}};
const prof=fs.mkdtempSync(os.tmpdir()+'/shoot-');const c=spawn(find(base),['--remote-debugging-port=0','--user-data-dir='+prof,'about:blank']);
const ws=await new Promise(r=>c.stderr.on('data',d=>{const m=/ws:\/\/\S+/.exec(d);if(m)r(m[0])}));const port=new URL(ws).port;const z=ms=>new Promise(r=>setTimeout(r,ms));
for(const it of items){const i=it.indexOf('='),n=it.slice(0,i),u=it.slice(i+1);for(const [v,w,h,m] of [['desktop',1440,900,false],['phone',390,844,true]]){
const t=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();const s=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>s.onopen=r);let id=0;const p={},err=[];
s.onmessage=e=>{const d=JSON.parse(e.data);if(d.id)p[d.id]?.(d.result??d);else if(d.method==='Runtime.exceptionThrown')err.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text);else if(d.method==='Network.loadingFailed')err.push('load: '+d.params.errorText);else if(d.method==='Network.responseReceived'&&d.params.response.status>=400)err.push(d.params.response.status+' '+d.params.response.url)};
const q=(method,params={})=>new Promise(r=>{p[++id]=r;s.send(JSON.stringify({id,method,params}))});const ev=async x=>(await q('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true})).result?.value;
await q('Page.enable');await q('Runtime.enable');await q('Network.enable');await q('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:m});await q('Page.navigate',{url:u});await z(2500);
await ev(`(async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=500){scrollTo({top:y,behavior:'instant'});await new Promise(r=>setTimeout(r,120))}scrollTo({top:0,behavior:'instant'});await new Promise(r=>setTimeout(r,500))})()`);
const [H,W]=await ev('[document.documentElement.scrollHeight,document.documentElement.scrollWidth]');
const save=async(f,o)=>fs.writeFileSync(`${out}/${f}.png`,Buffer.from((await q('Page.captureScreenshot',{format:'png',...o})).data,'base64'));
await save(`${n}-${v}-top`,{});await save(`${n}-${v}-full`,{captureBeyondViewport:true,clip:{x:0,y:0,width:w,height:H,scale:1}});
console.log(n,v,'height',H,'overflow',W>w?W:false,'errors',JSON.stringify(err));s.close()}}c.kill();process.exit(0)
