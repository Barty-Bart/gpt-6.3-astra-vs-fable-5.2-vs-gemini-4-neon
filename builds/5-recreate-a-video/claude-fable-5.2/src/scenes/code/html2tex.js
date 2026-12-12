// Rasterise an HTML/CSS fragment into a canvas (→ WebGL texture) using an SVG <foreignObject> image.
// Lets the UI cards be authored as real HTML/CSS typography yet live on 3D planes (motion blur, tilt, DOF).
// Fonts are inlined as data: URLs because SVG-as-image cannot fetch external resources.
const fontCache = new Map();
async function fontDataURL(url) {
  if (!fontCache.has(url)) {
    const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
    let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    fontCache.set(url, 'data:font/woff2;base64,' + btoa(s));
  }
  return fontCache.get(url);
}
export const FONTS = [
  ['Inter', 400, 'inter-latin-400-normal'], ['Inter', 500, 'inter-latin-500-normal'], ['Inter', 600, 'inter-latin-600-normal'], ['Inter', 700, 'inter-latin-700-normal'],
  ['Inter Tight', 500, 'inter-tight-latin-500-normal'], ['Inter Tight', 600, 'inter-tight-latin-600-normal'], ['Inter Tight', 700, 'inter-tight-latin-700-normal'],
  ['JetBrains Mono', 400, 'jetbrains-mono-latin-400-normal'], ['JetBrains Mono', 500, 'jetbrains-mono-latin-500-normal'], ['JetBrains Mono', 700, 'jetbrains-mono-latin-700-normal'],
];
let fontCSS = null;
async function getFontCSS() {
  if (!fontCSS) {
    const parts = [];
    for (const [fam, w, file] of FONTS) parts.push(`@font-face{font-family:'${fam}';font-weight:${w};font-style:normal;src:url(${await fontDataURL(`/assets/fonts/${file}.woff2`)}) format('woff2');}`);
    fontCSS = parts.join('\n');
  }
  return fontCSS;
}
function loadImg(src) { return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('svg image failed')); im.src = src; }); }

/** html: string, css: string, w/h: CSS px size, scale: raster supersampling. Returns HTMLCanvasElement (w*scale × h*scale). */
export async function htmlToCanvas(html, css, w, h, scale = 1) {
  const host = document.createElement('div');
  host.innerHTML = html;
  const xhtml = new XMLSerializer().serializeToString(host).replace(/^<div[^>]*>/, '').replace(/<\/div>$/, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w * scale}" height="${h * scale}" viewBox="0 0 ${w} ${h}"><foreignObject x="0" y="0" width="${w}" height="${h}">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${w}px;height:${h}px;position:relative;overflow:hidden;"><style>${await getFontCSS()}\n*{box-sizing:border-box;margin:0;padding:0;}\n${css}</style>${xhtml}</div></foreignObject></svg>`;
  const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  const cv = document.createElement('canvas'); cv.width = w * scale; cv.height = h * scale;
  const c = cv.getContext('2d');
  // embedded fonts inside an SVG image decode lazily: rasterise a few times until the output is stable
  let prev = null;
  for (let i = 0; i < 6; i++) {
    const im = await loadImg(src);
    try { await im.decode(); } catch (e) { /* ignore */ }
    c.clearRect(0, 0, cv.width, cv.height); c.drawImage(im, 0, 0);
    const d = c.getImageData(0, 0, Math.min(cv.width, 1024), Math.min(cv.height, 512)).data;
    let sum = 0; for (let k = 0; k < d.length; k += 97) sum += d[k];
    if (prev !== null && sum === prev && i >= 2) break;
    prev = sum;
    await new Promise((r) => setTimeout(r, 60));
  }
  return cv;
}
