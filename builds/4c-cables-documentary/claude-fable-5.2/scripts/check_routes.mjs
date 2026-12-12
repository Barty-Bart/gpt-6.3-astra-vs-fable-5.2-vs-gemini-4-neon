#!/usr/bin/env node
// Sanity check: report cable samples that fall on land (excluding the last
// stretch next to each landing station, which necessarily touches the coast).
import esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(ROOT, 'build/_geo.mjs');
await esbuild.build({ entryPoints: [path.join(ROOT, 'src/core/geo.js')], bundle: true, format: 'esm', outfile: out, loader: { '.json': 'json' }, logLevel: 'warning' });
const geo = await import(pathToFileURL(out));
const { geoContains } = await import('d3-geo');
const land = { type: 'MultiPolygon', coordinates: geo.landPolygons().map((p) => p.rings) };
console.log('land polygons:', geo.landPolygons().length, 'points:', geo.landPolygons().reduce((a, p) => a + p.rings[0].length, 0), 'map', geo.MAP_W, 'x', geo.MAP_H.toFixed(2));
let total = 0;
for (const c of geo.cables()) {
  total += c.lenDeg;
  const n = c.ll.length;
  const bad = [];
  c.ll.forEach((p, i) => {
    if (i < 3 || i > n - 4) return;
    if (geoContains(land, p)) bad.push(`${p[0].toFixed(1)},${p[1].toFixed(1)}`);
  });
  if (bad.length) console.log(`${c.id.padEnd(20)} ${bad.length} on land:`, bad.slice(0, 8).join('  '), bad.length > 8 ? '…' : '');
}
console.log('total schematic length:', Math.round(total * 111.2), 'km');
if (process.argv.includes('--selftest')) {
  for (const [name, p] of [['Chad', [20, 15]], ['mid-Atlantic', [-30, 30]], ['Kansas', [-98, 38]], ['Sumatra', [101.5, 0]], ['Malacca strait', [100.7, 2.8]], ['Oahu', [-157.95, 21.45]]]) console.log(name, geoContains(land, p));
}
