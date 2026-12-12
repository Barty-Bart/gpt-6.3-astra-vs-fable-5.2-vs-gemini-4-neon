// node shoot.mjs outDir name=url ...  : full-page desktop + phone captures, plus errors/overflow
import {spawn} from 'child_process';import fs from 'fs';import os from 'os';import path from 'path';
const [,,out,...items]=process.argv;const base=os.homedir()+'/Library/Caches/ms-playwright/chromium_headless_shell-1208';
const find=d=>{for(const f of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,f.name);if(f.isDirectory()){const r=find(p);if(r)return r}else if(/^(chrome-)?headless[-_]shell$/.test(f.name))return p}};
const prof=fs.mkdtempSync(os.tmpdir()+'/shoot-');const c=spawn(find(base),['--remote-debugging-port=0','--user-data-dir='+prof,'--use-angle=metal','--enable-gpu','--autoplay-policy=no-user-gesture-required','about:blank']);
const ws=await new Promise(r=>c.stderr.on('data',d=>{const m=/ws:\/\/\S+/.exec(d);if(m)r(m[0])}));const port=new URL(ws).port;const z=ms=>new Promise(r=>setTimeout(r,ms));
for(const it of items){const i=it.indexOf('='),n=it.slice(0,i),u=it.slice(i+1);for(const [v,w,h,m] of [['desktop',1440,900,false]]){
const t=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();const s=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>s.onopen=r);let id=0;const p={},err=[];
s.onmessage=e=>{const d=JSON.parse(e.data);if(d.id)p[d.id]?.(d.result??d);else if(d.method==='Runtime.exceptionThrown')err.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text);else if(d.method==='Network.loadingFailed')err.push('load: '+d.params.errorText);else if(d.method==='Network.responseReceived'&&d.params.response.status>=400)err.push(d.params.response.status+' '+d.params.response.url)};
const q=(method,params={})=>new Promise(r=>{p[++id]=r;s.send(JSON.stringify({id,method,params}))});const ev=async x=>(await q('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true})).result?.value;
await q('Page.enable');await q('Runtime.enable');await q('Network.enable');await q('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:m});await q('Page.navigate',{url:u});await z(2500);

const snap=async k=>fs.writeFileSync(`${out}/${n}-${k}.png`,Buffer.from((await q('Page.captureScreenshot',{format:'png'})).data,'base64'));
const fps=()=>ev(`new Promise(r=>{let n=0,t=performance.now(),l=t,worst=0;const f=x=>{n++;worst=Math.max(worst,x-l);l=x;x-t>3000?r([Math.round(n/(x-t)*1000),Math.round(worst)]):requestAnimationFrame(f)};requestAnimationFrame(f)})`);
const key=async(type,code,key,vk)=>q('Input.dispatchKeyEvent',{type,code,key,windowsVirtualKeyCode:vk});
const click=async(x,y)=>{await q('Input.dispatchMouseEvent',{type:'mouseMoved',x,y});await q('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});await z(60);await q('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1})};
await z(3000);await snap('1-load');
const btn=await ev(`(()=>{const b=[...document.querySelectorAll('button,[role=button],a')].filter(e=>e.offsetParent!==null&&e.getBoundingClientRect().width);const m=b.find(e=>/start|play|deploy|launch|begin|enter|demol|roll|drive/i.test(e.innerText))||null;if(!m)return null;const r=m.getBoundingClientRect();return [m.innerText,r.x+r.width/2,r.y+r.height/2]})()`);
console.log(n,'start button',JSON.stringify(btn));btn?await click(btn[1],btn[2]):await click(720,450);await z(2500);await snap('2-started');console.log('fps start',await fps());
await key('keyDown','KeyW','w',87);for(let k=0;k<14;k++){await click(720+(k%5-2)*110,380-(k%3)*50);await z(650)}await snap('3-firing');await key('keyUp','KeyW','w',87);
for(let k=0;k<14;k++){await click(720+(k%5-2)*140,400-(k%3)*40);await z(650)}await snap('4-after');console.log('fps after',await fps());
console.log('hud',JSON.stringify((await ev('document.body.innerText')).replace(/\s+/g,' ').slice(0,500)));console.log('errors',JSON.stringify(err));s.close()}}c.kill();process.exit(0)
