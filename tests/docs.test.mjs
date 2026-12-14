// The public step map (docs/class-notes.md) must stay true to the app: every `bodice:<n>` and `skirt:<n>` code
// names a real step, and every step the app shows is listed there. (The typed-out notes themselves are private,
// inside the encrypted Class notes vault.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compute, DEFAULTS } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';

const md = readFileSync(new URL('../docs/class-notes.md', import.meta.url), 'utf8');
const cited = { bodice: new Set(), skirt: new Set() };
for (const [, garment, n] of md.matchAll(/`(bodice|skirt):([A-Za-z0-9]+)`/g)) cited[garment].add(n);

const all = {
  bodice: [1, 2].flatMap((pattern) => compute({ ...DEFAULTS }, { pattern }).steps),
  skirt: [1, 2].flatMap((pattern) => computeSkirt({ ...DEFAULTS }, { pattern }).steps),
};
const steps = { bodice: new Set(all.bodice.map((s) => String(s.n))), skirt: new Set(all.skirt.map((s) => String(s.n))) };

test('class notes name only steps that exist in the app', () => {
  for (const g of ['bodice', 'skirt']) {
    const unknown = [...cited[g]].filter((n) => !steps[g].has(n));
    assert.deepEqual(unknown, [], `${g} codes in docs/class-notes.md that are not app steps`);
  }
});

test('class notes list every step the app shows', () => {
  for (const g of ['bodice', 'skirt']) {
    const missing = [...steps[g]].filter((n) => !cited[g].has(n));
    assert.deepEqual(missing, [], `${g} steps missing from docs/class-notes.md`);
  }
  assert.ok(cited.bodice.size >= 25 && cited.skirt.size >= 16, 'both garments are covered');
});

test('class notes give each step its title exactly as the app shows it', () => {
  const rows = [...md.matchAll(/^\| `(bodice|skirt):([A-Za-z0-9]+)` \| ([^|]+?) \|/gm)];
  assert.ok(rows.length >= 41, `${rows.length} table rows`);
  for (const [, g, n, title] of rows) {
    const titles = new Set(all[g].filter((s) => String(s.n) === n).map((s) => s.title));
    assert.ok(titles.has(title), `${g}:${n} "${title}" (the app: ${[...titles].join(' / ')})`);
  }
});
