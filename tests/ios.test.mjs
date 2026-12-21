// The native iOS engine (ios/BodiceKit) is tested against golden files written from the web engines.
// These tests keep the committed golden files current: when the web numbers change, npm test fails
// until `node scripts/ios-golden.mjs` is run again (and the Swift port is brought back in step).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { GOLDEN_DIR, goldenFiles, goldenCases, SIZES, bodiceGolden, errorGolden } from '../scripts/ios-golden.mjs';

test('the committed golden files equal the web engines\' output', () => {
  for (const [name, text] of Object.entries(goldenFiles())) {
    assert.equal(readFileSync(join(GOLDEN_DIR, name), 'utf8'), text, `${name} is stale: run node scripts/ios-golden.mjs`);
  }
});

test('golden cases cover 5 sizes x 2 patterns, both fraction modes and a seam allowance', () => {
  const cases = goldenCases();
  assert.equal(cases.length, 10);
  assert.deepEqual(Object.keys(SIZES).sort(), ['12', '16', '4', '6', '8']);
  assert.deepEqual([...new Set(cases.map((c) => c.opt.pattern))].sort(), [1, 2]);
  assert.deepEqual([...new Set(cases.map((c) => c.opt.den))].sort(), [16, 8]);
  assert.ok(cases.some((c) => c.opt.seam > 0) && cases.some((c) => c.opt.seam === 0));
});

test('bodice golden carries points, steps, outlines and DXF; errors carry messages', () => {
  const b = bodiceGolden()[0];
  assert.ok(Object.keys(b.pts).length > 20 && b.steps.length > 10 && b.outlines.length >= 2);
  assert.match(b.dxf, /^0\nSECTION/);
  const e = errorGolden();
  assert.ok(e.every((x) => typeof x.error === 'string' && x.error.length > 0), 'every bad case raises an error');
});
