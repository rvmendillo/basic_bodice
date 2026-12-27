// The app's modules hold together: every name one takes from another exists there (a missing one stops the app when it
// loads), and every file is in the worker's list, so the app opens whole with no connection.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const files = readdirSync(join(ROOT, 'js'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => join('js', f));
const code = (f) => readFileSync(resolve(ROOT, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');

/** The names a module gives, or null when it passes another's on whole (export *). */
function given(f) {
  const s = code(f), out = new Set(/export\s+default/.test(s) ? ['default'] : []);
  for (const m of s.matchAll(/export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+([\w$]+)/g)) out.add(m[1]);
  for (const m of s.matchAll(/export\s+const\s+([^;]+);/g)) for (const n of m[1].matchAll(/(?:^|,\s*)([\w$]+)\s*=/g)) out.add(n[1]);
  for (const m of s.matchAll(/export\s*\{([^}]*)\}/g)) for (const x of m[1].split(',')) out.add(x.trim().split(/\s+as\s+/).pop());
  return /export\s*\*\s*from/.test(s) ? null : out;
}
/** What a module takes: [file, name] for each `import { name }`, `export { name } from`, and `Module.name` after `import * as Module`. */
function taken(f) {
  const s = code(f), at = (path) => join(dirname(f), path), out = [];
  for (const m of s.matchAll(/(?:import|export)\s*(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*'(\.[^']+)'/g)) for (const x of m[1].split(',')) if (x.trim()) out.push([at(m[2]), x.trim().split(/\s+as\s+/)[0]]);
  for (const m of s.matchAll(/import\s*\*\s*as\s+([\w$]+)\s*from\s*'(\.[^']+)'/g)) for (const u of s.matchAll(new RegExp(`(?<![\\w$.])${m[1].replace('$', '\\$')}\\.([\\w$]+)`, 'g'))) out.push([at(m[2]), u[1]]);
  return out;
}

test('every name a module takes from another exists there', () => {
  const names = new Map(), bad = [];
  for (const f of files) for (const [from, name] of taken(f)) {
    if (!existsSync(resolve(ROOT, from))) { bad.push(`${f}: no file ${from}`); continue; }
    if (!names.has(from)) names.set(from, given(from));
    if (names.get(from) && !names.get(from).has(name)) bad.push(`${f}: ${name} is not in ${from}`);
  }
  assert.deepEqual([...new Set(bad)], []);
  assert.ok(files.length > 70 && names.size > 60, 'the app\'s modules were read');
});

test('every module is in the worker\'s list, and every file in the list exists', () => {
  const list = [...readFileSync(resolve(ROOT, 'sw.js'), 'utf8').match(/const ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean); // './' is index.html again
  assert.deepEqual(files.filter((f) => !list.includes(f)), [], 'not kept for use offline');
  assert.deepEqual(list.filter((f) => !existsSync(resolve(ROOT, f))), [], 'listed, but not there');
  assert.equal(new Set(list).size, list.length, 'each once');
});
