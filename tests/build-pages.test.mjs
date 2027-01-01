// The published build (scripts/build-pages.mjs, story 11.3): each program file at an address of its own for its content, so
// that no browser goes on with an older copy after an update.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { addressed, hashOf, site } from '../scripts/build-pages.mjs';
import { VERSION } from '../js/version.js';

const named = (ref, hash) => `${ref}?v=${encodeURIComponent(hash)}`;

test('a file names the others with their content; a change reaches every file that uses it, and no other', () => {
  const src = {
    'js/app.js': "import { sum } from './money.js'; const more = (again) => import(`./more.js${again}`); new Worker(new URL('./worker.js', import.meta.url));",
    'js/more.js': "link.href = new URL('../css/tour.css', import.meta.url).href; fetch('js/version.js'); import('./none.js');",
    'js/money.js': 'export const sum = 1;', 'js/worker.js': 'import "./money.js";', 'js/alone.js': 'export {};', 'css/tour.css': '.a{color:red}',
  };
  const { files, hashes } = addressed(src);
  for (const f of Object.keys(src)) assert.equal(hashes[f], hashOf(Buffer.from(files[f])), f);
  assert.equal(files['js/app.js'], `import { sum } from '${named('./money.js', hashes['js/money.js'])}'; const more = (again) => import(\`${named('./more.js', hashes['js/more.js'])}\${again}\`); new Worker(new URL('${named('./worker.js', hashes['js/worker.js'])}', import.meta.url));`);
  assert.equal(files['js/more.js'], `link.href = new URL('${named('../css/tour.css', hashes['css/tour.css'])}', import.meta.url).href; fetch('js/version.js'); import('./none.js');`, 'only files that are there; a plain path is not a reference');
  const next = addressed({ ...src, 'js/money.js': 'export const sum = 2;' });
  assert.deepEqual(Object.keys(src).filter((f) => next.hashes[f] !== hashes[f]), ['js/app.js', 'js/money.js', 'js/worker.js']);
});

test('files that import each other in a circle are refused, and named', () => {
  assert.throws(() => addressed({ 'js/a.js': "import './b.js';", 'js/b.js': "import './c.js';", 'js/c.js': "import './b.js';" }), /in a circle: js\/b\.js > js\/c\.js > js\/b\.js/);
});

test('the site as published: every program file is named by the content it has, in the page, in the code and in the worker', () => {
  const { texts, copied } = site(), hashes = JSON.parse(texts['sw.js'].match(/=(\{"[^{}]+"\})/)[1]), wrong = [];
  for (const [f, text] of Object.entries(texts)) if (hashes[f] && hashes[f] !== hashOf(Buffer.from(text))) wrong.push(`${f}: the worker has another hash`);
  const check = (f, to, v) => { if (!hashes[to] || v === undefined || decodeURIComponent(v) !== hashes[to]) wrong.push(`${f} names ${to} as ${v}`); };
  let refs = 0;
  for (const [, to, v] of texts['index.html'].matchAll(/(?:href|src)="([\w\-./]+\.(?:js|css))(?:\?v=([^"]*))?"/g)) { check('index.html', to, v); refs++; }
  for (const [f, text] of Object.entries(texts)) if (/\.(js|css)$/.test(f) && f !== 'sw.js') for (const [, to, v] of text.matchAll(/["'`](\.\.?\/[\w\-./]+\.(?:js|css))(?:\?v=([\w%.-]*))?["'`$]/g)) { check(f, join(dirname(f), to), v); refs++; }
  assert.deepEqual(wrong, []);
  assert.ok(refs > 250, `${refs} references`);
  assert.ok(texts['index.html'].includes(`<link rel="modulepreload" href="${named('js/app.js', hashes['js/app.js'])}">`) && texts['index.html'].includes(`src="${named('js/app.js', hashes['js/app.js'])}"`), 'loaded ahead by the same address, so once');
  assert.ok(copied.includes('vendor/pyodide/pyodide.mjs') || copied.some((f) => f.startsWith('vendor/pyodide/')), 'the engines as they are: their cache is named by their version');
});

test('the next version changes the files that name a changed one, and the worker', () => {
  const now = site().texts, next = site((f, text) => (['js/version.js', 'sw.js'].includes(f) ? text.replaceAll(`'${VERSION}'`, "'9.9.9'") : text)).texts;
  const uses = new Map(Object.entries(now).filter(([f]) => f.endsWith('.js') && f !== 'sw.js').map(([f, text]) => [f, [...text.matchAll(/["'`](\.\.?\/[\w\-./]+\.js)\?v=/g)].map((m) => join(dirname(f), m[1]))]));
  const reached = new Set(['js/version.js']); // the version's own file, and whatever uses it, directly or through another
  for (let n = 0; n !== reached.size;) { n = reached.size; for (const [f, to] of uses) if (to.some((x) => reached.has(x))) reached.add(f); }
  const changed = Object.keys(now).filter((f) => now[f] !== next[f]);
  assert.deepEqual(changed.sort(), ['index.html', ...reached, 'sw.js'].sort());
  assert.ok(reached.has('js/app.js') && reached.size < 15, `${reached.size} files for a new version number alone`);
  assert.ok(next['sw.js'].includes('"9.9.9"') && next['js/version.js'].includes('9.9.9'));
});
