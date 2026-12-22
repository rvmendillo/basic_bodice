// The designer's sizes graded from one block (1.40.0).
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, FIELDS, compute } from '../js/calc.js';
import { SIZES, DEFAULT_RULES, cleanRules, grade, baseSize } from '../js/grading.js';

test('grade rules: one per measurement, in eighths from 0 to 4 inches; junk falls back to the default', () => {
  assert.deepEqual(Object.keys(DEFAULT_RULES), FIELDS.map(([k]) => k));
  assert.deepEqual(cleanRules(null), { ...DEFAULT_RULES });
  const r = cleanRules({ bust: '1.6', waist: -1, hip: 9, neckline: 'x', skirtLength: 0 });
  assert.equal(r.bust, 1.625); assert.equal(r.waist, DEFAULT_RULES.waist); assert.equal(r.hip, DEFAULT_RULES.hip); assert.equal(r.neckline, DEFAULT_RULES.neckline); assert.equal(r.skirtLength, 0);
});

test('grade: the base size as it is, a size step up or down by the rules, to the eighth; a style\'s own lengths kept', () => {
  const m = { ...DEFAULTS, floorLength: 40 };
  const g = Object.fromEntries(grade(m, 8).map((x) => [x.size, x]));
  assert.deepEqual(Object.keys(g).map(Number), SIZES);
  assert.deepEqual(g[8].m, m); assert.equal(g[8].steps, 0);
  assert.equal(g[10].m.bust, m.bust + 2); assert.equal(g[6].m.waist, m.waist - 2); assert.equal(g[16].m.hip, m.hip + 8);
  assert.equal(g[12].m.shoulderLength, Math.round((m.shoulderLength + 0.25) * 8) / 8);
  assert.equal(g[18].m.floorLength, 40, 'not graded');
  for (const { m: gm } of Object.values(g)) assert.ok(FIELDS.every(([k]) => Number.isInteger(gm[k] * 8)), 'eighths');
  // every graded size drafts by the notes' steps
  for (const { size, m: gm } of Object.values(g)) assert.ok(compute(gm, {}).steps.length > 20, `size ${size}`);
});

test('grade: a size that would fall under an inch is left out; other rules and sizes', () => {
  const tiny = { ...DEFAULTS, shoulderLength: 1.2 };
  assert.ok(!grade(tiny, 8, { shoulderLength: 0.5 }).some((x) => x.size === 2), 'size 2 would have a 0.2" shoulder');
  assert.deepEqual(grade(DEFAULTS, 10, { bust: 1 }, [8, 10]).map((x) => x.m.bust), [DEFAULTS.bust - 1, DEFAULTS.bust]);
});

test('baseSize: the size a profile stands for, from its sale size or name; 8 by default', () => {
  assert.equal(baseSize('', 'Size 8 (class sample)'), 8);
  assert.equal(baseSize('12', 'Ana'), 12);
  assert.equal(baseSize('size 3', 'Bea 14'), 14, 'not a size: the next text');
  assert.equal(baseSize(undefined, 'Ana'), 8);
});
