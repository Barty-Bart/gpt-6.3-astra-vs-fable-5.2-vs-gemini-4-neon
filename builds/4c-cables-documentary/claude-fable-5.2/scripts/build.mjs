#!/usr/bin/env node
// Bundles the Three.js app into build/ (app.js + index.html + local fonts).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(ROOT, 'build');
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });

await esbuild.build({
  entryPoints: [path.join(ROOT, 'src/main.js')],
  bundle: true,
  format: 'iife',
  outfile: path.join(out, 'app.js'),
  loader: { '.json': 'json' },
  sourcemap: 'inline',
  logLevel: 'warning',
});
fs.copyFileSync(path.join(ROOT, 'src/index.html'), path.join(out, 'index.html'));
const nm = path.join(ROOT, 'node_modules');
const fonts = {
  'fraunces-full-normal.woff2': '@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2',
  'fraunces-full-italic.woff2': '@fontsource-variable/fraunces/files/fraunces-latin-full-italic.woff2',
  'plex-mono-400.woff2': '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2',
  'plex-mono-500.woff2': '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2',
  'plex-mono-600.woff2': '@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-600-normal.woff2',
};
for (const [name, src] of Object.entries(fonts)) fs.copyFileSync(path.join(nm, src), path.join(out, 'fonts', name));
console.log('built build/app.js');
