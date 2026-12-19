import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { area, selfCrossings, fsPath, exactLength, edgeCrossings, checkPattern, geometryReport } from '../js/geometry.js';

const sq = [{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }, { x: 0, y: 2 }];

test('area, crossings and path length on simple shapes', () => {
  assert.equal(area(sq), 4);
  assert.equal(area([...sq].reverse()), -4);
  assert.deepEqual(selfCrossings(sq), []);
  const bow = [{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 0 }, { x: 0, y: 2 }]; // a bow tie crosses itself
  assert.deepEqual(selfCrossings(bow), [[0, 2]]);
});

test('FreeSewing paths: exact curve length and crossings between edges', () => {
  const quarter = [{ M: { x: 1, y: 0 } }, { C: [{ x: 1, y: 0.5523 }, { x: 0.5523, y: 1 }, { x: 0, y: 1 }] }]; // a quarter circle
  assert.ok(Math.abs(exactLength(quarter) - Math.PI / 2) < 1e-3);
  assert.equal(exactLength([{ M: sq[0] }, { L: sq[1] }], [{ M: sq[1] }, { L: sq[2] }]), 4);
  assert.equal(fsPath(quarter).ops.length, 2);
  const edges = (pts) => pts.map((q, i) => [{ M: q }, { L: pts[(i + 1) % pts.length] }]);
  assert.deepEqual(edgeCrossings(edges(sq)), []);
  assert.deepEqual(edgeCrossings(edges([{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 0 }, { x: 0, y: 2 }])), [[0, 2]]);
});

test('Size 8 bodice and skirt pass every check', () => {
  for (const c of [compute({ ...DEFAULTS }, { seam: 0.625 }), compute({ ...DEFAULTS }, { pattern: 1 }), computeSkirt({ ...DEFAULTS }, { seam: 0.5 })]) {
    const r = checkPattern(c);
    assert.ok(r.length > 8);
    assert.deepEqual(r.filter((x) => !x.ok), [], c.garment);
    assert.deepEqual(geometryReport(c), { ok: true, failed: [] });
  }
  const s = checkPattern(computeSkirt({ ...DEFAULTS }, {}));
  assert.ok(s.some((x) => x.id === 'band') && !s.some((x) => x.id.startsWith('seam-')));
});

test('no broken piece over a range of figures; lengths to true are warnings', () => {
  let seed = 7;
  const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  for (let t = 0; t < 60; t++) {
    const waist = rnd(22, 40), m = { ...DEFAULTS, bust: waist + rnd(4, 14), waist, hip: waist + rnd(2, 18) };
    for (const c of [compute(m, { seam: 0.625 }), computeSkirt(m, { seam: 0.5 })]) {
      const r = geometryReport(c);
      assert.ok(r.ok, JSON.stringify(r.failed));
      assert.ok(r.failed.every((x) => x.level === 'warn'));
    }
  }
});

test('the report puts errors first', () => {
  const c = compute({ ...DEFAULTS }, {});
  c.darts.front1 = { ...c.darts.front1, apex: { x: c.darts.front1.apex.x + 1, y: c.darts.front1.apex.y } }; // uneven legs: a warning
  const r = geometryReport(c);
  assert.equal(r.ok, true);
  assert.equal(r.failed[0].level, 'warn');
  const bad = { ...c, darts: {}, garment: 'bodice' };
  const orig = checkPattern(bad);
  assert.ok(orig.every((x) => x.ok));
});

test('JTS validity and Clipper2 seam allowance checks', async () => {
  const { ogcCheck, seamCheck } = await import('../js/geometry.js');
  assert.deepEqual(ogcCheck(sq), { valid: true, why: '', area: 4 });
  const bow = ogcCheck([{ x: 0, y: 0 }, { x: 2, y: 2 }, { x: 2, y: 0 }, { x: 0, y: 2 }]);
  assert.equal(bow.valid, false);
  assert.match(bow.why, /Self-intersection/);
  const grow = (d) => [{ x: -d, y: -d }, { x: 2 + d, y: -d }, { x: 2 + d, y: 2 + d }, { x: -d, y: 2 + d }];
  assert.deepEqual(seamCheck(sq, grow(0.5), 0.5), { covers: true, within: true });
  assert.deepEqual(seamCheck(sq, grow(1), 0.5), { covers: true, within: false }); // wider than set
  assert.deepEqual(seamCheck(sq, grow(-0.25), 0.5), { covers: false, within: true }); // cuts into the piece
});
