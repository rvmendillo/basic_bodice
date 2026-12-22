#!/usr/bin/env node
// The published site: only the files the app serves, code and styles minified (esbuild, ES modules kept as modules,
// nothing bundled or renamed across files), manifest and markup whitespace-trimmed. Writes _site/ (git-ignored).
// node scripts/build-pages.mjs [out=_site]
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { transformSync } from 'esbuild';

const root = new URL('../', import.meta.url).pathname;
const out = join(root, process.argv[2] ?? '_site');
const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
// Served: the page, its manifest and service worker, code, styles, icons, vendor code with its licences, the sealed notes.
const SERVED = ['index.html', 'manifest.webmanifest', 'sw.js', ...walk('js'), ...walk('css'), ...walk('icons'),
  ...walk('vendor').filter((f) => !f.endsWith('README.md')), ...walk('assets'), ...walk('notes').filter((f) => f.endsWith('.enc.json'))]; // the sealed notes files (vault v4)

/** Minified text, or the file as it is. */
function shrink(file, text) {
  if (file.endsWith('.js') && !file.startsWith('vendor/')) return transformSync(text, { loader: 'js', format: 'esm', minify: true, legalComments: 'none', target: 'es2022' }).code;
  if (file.endsWith('.css')) return transformSync(text, { loader: 'css', minify: true }).code;
  if (file.endsWith('.webmanifest')) return JSON.stringify(JSON.parse(text));
  if (file.endsWith('.html')) return text.replace(/^\s+/gm, '').replace(/<!--(?!\s*\[)[\s\S]*?-->/g, ''); // leading indentation and comments
  return null;
}

rmSync(out, { recursive: true, force: true });
let before = 0, after = 0;
for (const f of SERVED) {
  const to = join(out, f);
  mkdirSync(dirname(to), { recursive: true });
  const size = statSync(join(root, f)).size;
  before += size;
  const text = /\.(js|css|html|webmanifest)$/.test(f) ? shrink(f, readFileSync(join(root, f), 'utf8')) : null;
  if (text === null) copyFileSync(join(root, f), to); else writeFileSync(to, text);
  after += statSync(to).size;
}
writeFileSync(join(out, '.nojekyll'), ''); // GitHub Pages: serve files as they are (Jekyll would drop names starting with _, like vendor/noble-hashes/_md.js)
console.log(`${SERVED.length} files: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB in ${relative(root, out)}/`);
