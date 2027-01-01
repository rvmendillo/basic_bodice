#!/usr/bin/env node
// The published site: only the files the app serves, code and styles minified (esbuild, ES modules kept as modules,
// nothing bundled or renamed across files), each at an address of its own for its content, manifest and markup
// whitespace-trimmed. Writes _site/ (git-ignored).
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
  return text;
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

const isProgram = (f) => /\.(js|css)$/.test(f);
/** A file of the app named in code: './money.js', "../css/tour.css", also with more behind it (`./draft.js${again}`). */
const NAMED = /(["'`])(\.\.?\/[\w\-./]+\.(?:js|css))(?=["'`$])/g;
const at = (ref, hash) => `${ref}?v=${encodeURIComponent(hash)}`;
/**
 * An address for each content (story 11.3). Safari's engine goes on with the program files the page before had loaded, also
 * after a restart into a new version and whatever the service worker answers, so a changed file must have another address:
 * every file named in `files` (path → text) is named with its hash, `?v=`. A file's hash covers what it names, so those that
 * name no other come first; files that import each other in a circle have no such order, and are refused.
 * Returns { files, hashes }.
 */
export function addressed(files) {
  const out = {}, hashes = {};
  const visit = (f, from) => {
    if (out[f] !== undefined) return;
    if (from.includes(f)) throw new Error(`These files import each other in a circle: ${[...from.slice(from.indexOf(f)), f].join(' > ')}. Move what they share into a file of its own.`);
    const text = files[f].replace(NAMED, (all, quote, ref) => {
      const to = join(dirname(f), ref);
      if (files[to] === undefined) return all;
      visit(to, [...from, f]);
      return `${quote}${at(ref, hashes[to])}`;
    });
    out[f] = text; hashes[f] = hashOf(Buffer.from(text));
  };
  for (const f of Object.keys(files)) visit(f, []);
  return { files: out, hashes };
}

/**
 * The site as published: { texts: path → text, copied: [path] (as they are in the source) }. `edit(path, text)` changes a
 * source file first: the browser tests make the next version with it.
 */
export function site(edit = (f, text) => text) {
  const texts = {}, copied = [], own = {};
  for (const f of SERVED) {
    if (!/\.(js|css|html|webmanifest)$/.test(f) || (isProgram(f) && f !== 'sw.js' && !CHECKED(f))) { copied.push(f); continue; }
    if (f === 'sw.js') continue;
    const text = shrink(f, edit(f, readFileSync(join(root, f), 'utf8')));
    if (isProgram(f)) own[f] = text; else texts[f] = text;
  }
  const { files, hashes } = addressed(own);
  Object.assign(texts, files);
  texts['index.html'] = texts['index.html'].replace(/\b(href|src)="([\w\-./]+\.(?:js|css))"/g, (all, attr, f) => `${attr}="${at(f, hashes[f])}"`);
  for (const f of SERVED) if (CHECKED(f)) hashes[f] ??= hashOf(texts[f] === undefined ? readFileSync(join(root, f)) : Buffer.from(texts[f]));
  const sorted = Object.fromEntries(SERVED.filter((f) => hashes[f]).map((f) => [f, hashes[f]]));
  texts['sw.js'] = shrink('sw.js', sealWorker(edit('sw.js', readFileSync(join(root, 'sw.js'), 'utf8')), sorted)); // the worker last: it holds the others' hashes
  return { texts, copied };
}

if (process.argv[1] !== new URL(import.meta.url).pathname) { /* imported by a test: build nothing */ } else {
rmSync(out, { recursive: true, force: true });
let before = 0, after = 0;
const { texts } = site();
for (const f of SERVED) {
  const to = join(out, f);
  mkdirSync(dirname(to), { recursive: true });
  if (texts[f] === undefined) copyFileSync(join(root, f), to); else writeFileSync(to, texts[f]);
  before += statSync(join(root, f)).size; after += statSync(to).size;
}
writeFileSync(join(out, '.nojekyll'), ''); // GitHub Pages: serve files as they are (Jekyll would drop names starting with _, like vendor/noble-hashes/_md.js)
console.log(`${SERVED.length} files: ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB in ${relative(root, out)}/`);
}
