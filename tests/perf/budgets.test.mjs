// Performance budgets in Node: how long the work behind each tap may take (median of many runs, with a wide margin over
// today's times, so a real slowdown fails and noise does not), and how large the downloads may be.
import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { DEFAULTS, compute } from '../../js/calc.js';
import { computeSkirt } from '../../js/skirt.js';
import { buildOps, toSVG, withLabelsPlaced, contentBounds } from '../../js/draw.js';
import { geometryReport, cadPieces } from '../../js/geometry.js';
import { toDXF } from '../../js/dxf.js';
import { pdfFit, pdfTiled } from '../../js/pdf.js';
import { bookChapters, bookPages, speakable } from '../../js/ebook.js';
import { OFFLINE_FILES } from '../../js/offline.js';

const root = new URL('../../', import.meta.url);
const median = (f, n = 25) => {
  f(); // warm up
  const t = [];
  for (let i = 0; i < n; i++) { const a = performance.now(); f(); t.push(performance.now() - a); }
  return t.sort((x, y) => x - y)[n >> 1];
};
const within = (what, ms, budget) => assert.ok(ms <= budget, `${what}: ${ms.toFixed(2)} ms, budget ${budget} ms`);

test('drafting and drawing (each tap on Measure, Steps, Pattern)', () => {
  const c = compute({ ...DEFAULTS }, { seam: 0.5 });
  within('bodice draft', median(() => compute({ ...DEFAULTS }, {})), 5);
  within('skirt draft', median(() => computeSkirt({ ...DEFAULTS }, {})), 5);
  within('drawing ops', median(() => buildOps(c, { labels: true, guides: true })), 10);
  const placed = withLabelsPlaced(buildOps(c, {}), 0.18);
  within('labels placed and SVG', median(() => toSVG(withLabelsPlaced(buildOps(c, {}), 0.18), contentBounds(placed, 0.18), { pxPerIn: 40, textIn: 0.18 })), 60);
});

test('checks and files (geometry line, exports)', () => {
  const c = compute({ ...DEFAULTS }, { seam: 0.5 }), s = computeSkirt({ ...DEFAULTS }, { seam: 0.5 });
  within('geometry check, bodice', median(() => geometryReport(c), 9), 60);
  within('geometry check, skirt', median(() => geometryReport(s), 9), 40);
  within('CAD pieces', median(() => cadPieces(c)), 30);
  within('DXF', median(() => toDXF(c, {})), 10);
  within('PDF fit', median(() => pdfFit(buildOps(c, {}), 'x'), 9), 80);
  within('PDF tiled', median(() => pdfTiled(buildOps(c, {}), 'x'), 9), 80);
});

test('the notes book (pages and spoken text of a long made-up notes file)', () => {
  const md = Array.from({ length: 40 }, (_, i) => `## ${i}. Chapter\n\n### Part\n\nText 8 4/8 by 19 2/8, NCB and CB.\n\n**${i}.** (app step ${i}) Mark ½ of 7.`).join('\n\n');
  within('chapters and pages', median(() => bookPages(bookChapters(md))), 10);
  within('spoken text', median(() => bookPages(bookChapters(md)).map((p) => speakable(p.md))), 20);
});

test('download sizes: the app shell, the on-demand engines, the notes file', () => {
  execFileSync(process.execPath, [new URL('scripts/build-pages.mjs', root).pathname], { stdio: 'ignore' });
  const sw = readFileSync(new URL('sw.js', root), 'utf8'); // the list; the sizes are the published (minified) files
  const shell = [...new Set([...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']*)'/g)].map((m) => m[1] || 'index.html'))]; // './' is index.html: kept once
  const gz = (f) => gzipSync(readFileSync(new URL(`_site/${f}`, root)), { level: 9 }).length;
  const shellKB = shell.reduce((n, f) => n + gz(f), 0) / 1024;
  // 620 KB (1.58.0: organizations, joining them and several on one phone are 8 modules, 18 KB; the performance pass that follows packs the Studio's modules together). 600 KB (1.57.0, was 560: the layout for the owner and accounting, its reports, reconciling, closed books, statement, recurring expenses and charts are 19 modules, 43 KB):
  // every module of the app, so that a version is always whole on the device; an update downloads only the files that changed. What the first screen loads has its own budget (tests/perf/browser.mjs).
  assert.ok(shell.length > 30 && shellKB <= 620, `app shell (precached at install): ${shellKB.toFixed(0)} KB gzipped, budget 620 KB`);
  const mb = (re) => OFFLINE_FILES.filter((f) => re.test(f)).reduce((n, f) => n + gz(f), 0) / 1048576;
  const cad = mb(/^vendor\/(opencascade|pyodide)\//), face = mb(/^vendor\/mediapipe\//), person = mb(/^(assets\/|vendor\/three\/)/);
  assert.ok(cad <= 20, `CAD engines (on demand): ${cad.toFixed(1)} MB gzipped, budget 20 MB`);
  assert.ok(face <= 9, `face model for Match my face (on demand): ${face.toFixed(1)} MB gzipped, budget 9 MB`);
  // 13 MB (1.48.0): every hairstyle (65) is in the download list; opening the 3D view loads the body and the chosen one only
  assert.ok(person <= 13, `3D person: body, parts, 65 hairstyles, face shapes, textures, three.js (on demand): ${person.toFixed(1)} MB gzipped, budget 13 MB`);
  const notes = ['users', 'notes', 'voice', 'comic'].map((n) => statSync(new URL(`notes/${n}.enc.json`, root)).size / 1048576);
  assert.ok(notes[0] <= 0.05, `notes users file (changes with every approval): ${(notes[0] * 1024).toFixed(1)} KB, budget 50 KB`);
  assert.ok(notes[1] <= 4, `notes part (typed notes and photos): ${notes[1].toFixed(1)} MB, budget 4 MB`);
  const notesMB = notes.reduce((a, b) => a + b, 0);
  assert.ok(notesMB <= 34, `notes files: ${notesMB.toFixed(1)} MB, budget 34 MB`);
});

test('the published site turns off Jekyll, which would drop files named with a leading underscore', async () => {
  const { existsSync, readdirSync } = await import('node:fs');
  execFileSync(process.execPath, [new URL('scripts/build-pages.mjs', root).pathname], { stdio: 'ignore' });
  assert.ok(existsSync(new URL('_site/.nojekyll', root)));
  assert.ok(readdirSync(new URL('_site/vendor/noble-hashes/', root)).some((f) => f.startsWith('_')), 'files starting with _ are published');
});
