// Bustiers from the class notes (story 10.8): drafted on Style 4, cut between the sweetheart top and the new hem.
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftStyle } from '../js/styles/draft.js';
import { compute, DEFAULTS } from '../js/calc.js';
import { bustierLines, band } from '../js/styles/bustier.js';
import { P } from '../js/styles/ops.js';

test('the bustier lines: hem 2 below the side seams and 4 below CF and CB; the circle by size', () => {
  const c = compute(DEFAULTS, { pattern: 2 }), L = bustierLines(c, DEFAULTS);
  assert.ok(Math.abs(L.bottom(c.pts.FSS.x) + 2) < 0.05 && Math.abs(L.bottom(L.cfX) + 4) < 0.05 && Math.abs(L.bottom(0) + 4) < 0.05);
  assert.equal(L.radius, 2.5);
  assert.equal(bustierLines(c, { ...DEFAULTS, bust: 42 }).radius, 3.75);
  assert.ok(L.top(L.BP.x) > L.BP.y && L.top(L.cfX) < L.top(L.BP.x)); // the sweetheart dips at CF
  assert.ok(bustierLines(c, DEFAULTS, true).top(L.cfX) < L.top(L.cfX)); // with cup: CF in 4/8
});
test('band keeps what lies between the lines, the new edges as neck and hem', () => {
  const sq = { pts: [P(0, -5), P(4, -5), P(4, 5), P(0, 5)], kinds: ['hem', 'side', 'neck', 'cb'], darts: [{ l: P(1, 4), apex: P(2, 0), r: P(3, 4) }], notches: [P(0, 4)] };
  const b = band(sq, () => 2, () => -1);
  assert.deepEqual(b.pts.map((q) => Math.round(q.y * 1e6) / 1e6).sort((a, z) => a - z), [-1, -1, 2, 2]);
  assert.ok(b.kinds.includes('neck') && b.kinds.includes('hem'));
  assert.equal(b.darts.length, 1); assert.equal(b.notches.length, 0);
});
test('the bustier styles draft, with cups for III', () => {
  const a = draftStyle('bustier-contour', DEFAULTS, { seam: true }), b = draftStyle('bustier-cup', DEFAULTS, {});
  assert.equal(a.pieces.length, 4);
  assert.ok(b.pieces.some((p) => /Upper cup/.test(p.name)) && b.pieces.some((p) => /Lower cup/.test(p.name)));
  assert.ok(a.steps.some((s) => /cotton invisible zipper/.test(s.text)));
});
