// Camera-path sanity check: samples the camera rig at every frame and flags short direction reversals (wobble).
// node tools/check_camera.mjs
import { serve, launch, openPage } from './lib.mjs';
const { srv, url } = await serve(); const b = await launch(); const page = await openPage(b, url, '?mb=1');
const data = await page.evaluate(() => { const o = []; for (let f = 0; f < window.TL.frames; f++) o.push(window.camState(f / 30)); return o; });
await b.close(); srv.close();
// velocity of camera position and of look-at; flag short-lived direction reversals (wobble) and speed jumps
const names = ['px','py','pz','qx','qy','qz'];
const rev = [];
for (let c = 0; c < 6; c++) {
  const v = data.slice(1).map((d, i) => (d[c] - data[i][c]) * 30);
  let i = 1;
  while (i < v.length) {
    if (Math.sign(v[i]) !== Math.sign(v[i - 1]) && Math.abs(v[i]) > 0.02) {
      // find how long until it flips back
      let j = i; while (j < v.length && Math.sign(v[j]) === Math.sign(v[i])) j++;
      const dur = (j - i) / 30; const amp = Math.abs(data[j][c] - data[i][c]);
      if (dur < 1.6 && amp > 0.08 && j < v.length) rev.push(`${names[c]} reverses ${(i/30).toFixed(2)}→${(j/30).toFixed(2)}s  excursion ${amp.toFixed(2)}u`);
      i = j;
    } else i++;
  }
}
console.log(rev.length ? 'direction changes shorter than 1.6 s (each should sit on a camera key, i.e. a deliberate move):\n' + rev.join('\n') : 'no short reversals');
const sp = data.slice(1).map((d, i) => Math.hypot(d[0]-data[i][0], d[1]-data[i][1], d[2]-data[i][2]) * 30);
const acc = sp.slice(1).map((s, i) => (s - sp[i]) * 30);
const top = acc.map((a, i) => [Math.abs(a), i]).sort((a, b) => b[0] - a[0]).slice(0, 6).map(([a, i]) => `${((i+1)/30).toFixed(2)}s:${a.toFixed(0)}`);
console.log('peak speed', Math.max(...sp).toFixed(1), 'u/s; largest accel (u/s²):', top.join('  '));
console.log('speed by second:', Array.from({length: 30}, (_, s) => (sp.slice(s*30, s*30+30).reduce((a,b)=>a+b,0)/30).toFixed(1)).join(' '));
