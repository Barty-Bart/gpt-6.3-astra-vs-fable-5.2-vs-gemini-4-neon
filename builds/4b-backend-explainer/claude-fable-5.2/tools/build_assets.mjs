#!/usr/bin/env node
// Converts free/open assets into the JSON the scene loads:
//  - brand marks from the Simple Icons package (CC0 data, official brand hex) → web/assets/logos.json
//  - Bricolage Grotesque (OFL) → three.js typeface JSON for extruded 3D lettering
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import opentype from 'opentype.js';
import * as si from 'simple-icons';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'web/assets');
fs.mkdirSync(OUT, { recursive: true });

const want = { cloudflare: 'siCloudflare', nginx: 'siNginx', node: 'siNodedotjs', docker: 'siDocker',
  redis: 'siRedis', postgres: 'siPostgresql', rabbitmq: 'siRabbitmq', kafka: 'siApachekafka' };
const logos = {};
for (const [k, name] of Object.entries(want)) {
  const ic = si[name];
  if (!ic) throw new Error('missing icon ' + name);
  logos[k] = { title: ic.title, hex: '#' + ic.hex, path: ic.path, source: ic.source };
}
fs.writeFileSync(path.join(OUT, 'logos.json'), JSON.stringify(logos));
console.log('logos:', Object.values(logos).map(l => `${l.title} ${l.hex}`).join(', '));

function typeface(file) {
  const buf = fs.readFileSync(file);
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const scale = 100000 / ((font.unitsPerEm || 2048) * 72);
  const glyphs = {};
  const keep = ' ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-.·/&→';
  for (const ch of keep) {
    const g = font.charToGlyph(ch);
    if (!g || g.index === 0) continue;
    let o = '';
    for (const c of g.path.commands) {
      const type = c.type.toLowerCase() === 'c' ? 'b' : c.type.toLowerCase();
      o += type + ' ';
      if (c.x !== undefined) o += Math.round(c.x * scale) + ' ' + Math.round(c.y * scale) + ' ';
      if (c.x1 !== undefined) o += Math.round(c.x1 * scale) + ' ' + Math.round(c.y1 * scale) + ' ';
      if (c.x2 !== undefined) o += Math.round(c.x2 * scale) + ' ' + Math.round(c.y2 * scale) + ' ';
    }
    glyphs[ch] = { ha: Math.round(g.advanceWidth * scale), x_min: Math.round((g.xMin || 0) * scale), x_max: Math.round((g.xMax || 0) * scale), o };
  }
  return { glyphs, familyName: font.names.fullName?.en, ascender: Math.round(font.ascender * scale),
    descender: Math.round(font.descender * scale), underlinePosition: font.tables.post.underlinePosition,
    underlineThickness: font.tables.post.underlineThickness,
    boundingBox: { xMin: font.tables.head.xMin, xMax: font.tables.head.xMax, yMin: font.tables.head.yMin, yMax: font.tables.head.yMax },
    resolution: 1000 };
}
const f = typeface(path.join(ROOT, 'node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff'));
fs.writeFileSync(path.join(OUT, 'font_bold.json'), JSON.stringify(f));
console.log('font:', f.familyName, Object.keys(f.glyphs).length, 'glyphs');
