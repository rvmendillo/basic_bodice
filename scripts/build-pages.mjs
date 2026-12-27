#!/usr/bin/env node
// The published site: only the files the app serves, code and styles minified (esbuild, ES modules kept as modules,
// nothing bundled or renamed across files), manifest and markup whitespace-trimmed. Writes _site/ (git-ignored).
// node scripts/build-pages.mjs [out=_site]
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, copyFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { transformSync } from 'esbuild';

const root = new URL('../', import.meta.url).pathname;
const out = resolve(root, process.argv[2] ?? '_site');
const walk = (d) => readdirSync(join(root, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]));
// Served: the page, its manifest and service worker, code, styles, icons, vendor code with its licences, the sealed notes.
const SERVED = ['index.html', 'manifest.webmanifest', 'sw.js', ...walk('js'), ...walk('css'), ...walk('icons'),
  ...walk('vendor').filter((f) => !f.endsWith('README.md')), ...walk('assets'), ...walk('notes').filter((f) => f.endsWith('.enc.json'))]; // the sealed notes files (vault v4)

/** Every module app.js loads by static import, in load order: the page preloads them all at once (story 10.1), so the
 * lock screen does not wait for one import after another. Dynamic import() stays lazy. */
export function staticGraph(entry = 'js/app.js') {
  const seen = new Set();
  const visit = (f) => {
    if (seen.has(f)) return;
    seen.add(f);
    const code = readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    for (const m of code.matchAll(/(?:^|[;\n])\s*(?:import|export)\s[^'"`;]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|(?:^|[;\n])\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      visit(join(dirname(f), m[1] ?? m[2]));
    }
  };
  visit(entry);
  return [...seen];
}

/** Vendored as its authors wrote it, with long comments (each has its LICENSE beside it). The rest of vendor/ comes minified. */
const READABLE = /^vendor\/(noble-hashes|noble-ciphers|qrcode)\//;
/** Minified text, or the file as it is. */
function shrink(file, text) {
  if (file.endsWith('.js') && (!file.startsWith('vendor/') || READABLE.test(file))) return transformSync(text, { loader: 'js', format: 'esm', minify: true, legalComments: 'none', target: 'es2022' }).code;
  if (file.endsWith('.css')) return transformSync(text, { loader: 'css', minify: true }).code;
  if (file.endsWith('.webmanifest')) return JSON.stringify(JSON.parse(text));
  if (file === 'index.html') text = text.replace('</head>', staticGraph().map((f) => `<link rel="modulepreload" href="${f}">`).join('') + '</head>');
  if (file.endsWith('.html')) return text.replace(/^\s+/gm, '').replace(/<!--(?!\s*\[)[\s\S]*?-->/g, ''); // leading indentation and comments
  return null;
}

/**
 * What the service worker checks (sw.js, HASHES): every published file's hash (the first 12 bytes of its SHA-256), except
 * the users file (the app publishes it on its own, js/publish.js), the engines (named by version) and what no page loads.
 */
const CHECKED = (f) => f !== 'sw.js' && f !== 'notes/users.enc.json' && !/^vendor\/(opencascade|pyodide|mediapipe)\/|LICENSE|^icons\/(splash\/|og|icon-1024)/.test(f);
export const hashOf = (buf) => createHash('sha256').update(buf).digest().subarray(0, 12).toString('base64');
/** sw.js with the hashes of the files as published, and the build they make (its cache's name). */
export function sealWorker(text, hashes) {
  const all = JSON.stringify(hashes), put = (from, to) => { if (!text.includes(from)) throw new Error(`sw.js: ${from} not found`); text = text.replace(from, () => to); };
  put('const HASHES = {};', `const HASHES = ${all};`);
  put("const BUILD = '';", `const BUILD = '${createHash('sha256').update(all).digest('hex').slice(0, 10)}';`);
  return text;
}

if (process.argv[1] !== new URL(import.meta.url).pathname) { /* imported by a test: build nothing */ } else {
rmSync(out, { recursive: true, force: true });
let before = 0, after = 0;
const hashes = {};
for (const f of [...SERVED.filter((x) => x !== 'sw.js'), 'sw.js']) { // the worker last: it holds the others' hashes
  const to = join(out, f);
  mkdirSync(dirname(to), { recursive: true });
  const size = statSync(join(root, f)).size;
  before += size;
  const source = /\.(js|css|html|webmanifest)$/.test(f) ? readFileSync(join(root, f), 'utf8') : null;
  const text = source === null ? null : shrink(f, f === 'sw.js' ? sealWorker(source, hashes) : source);
  if (text === null) copyFileSync(join(root, f), to); else writeFileSync(to, text);
  if (CHECKED(f)) hashes[f] = hashOf(readFileSync(to));
  after += statSync(to).size;
}
writeFileSync(join(out, '.nojekyll'), ''); // GitHub Pages: serve files as they are (Jekyll would drop names starting with _, like vendor/noble-hashes/_md.js)
console.log(`${SERVED.length} files: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB in ${relative(root, out)}/`);
}
