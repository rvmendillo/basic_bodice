// Pants from the class notes (story 10.8): the worked numbers of the notes at Size 8, and the pieces drafted.
import test from 'node:test';
import assert from 'node:assert/strict';
import { pleatedPants, jeans, PANTS_STYLES } from '../js/styles/pants.js';
import { draftStyle } from '../js/styles/draft.js';
import { garmentOf } from '../js/styles/index.js';
import { DEFAULTS } from '../js/calc.js';
import { area } from '../js/styles/ops.js';

const M8 = { ...DEFAULTS, waist: 28, hip: 37.5, waistHipLevel: 8.5 };
const near = (a, b, e = 1 / 16) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);

test('pleated pants: the notes\' Size 8 numbers', () => {
  const r = pleatedPants(M8);
  near(r.numbers.riserIn, 20 / 3 - 6 / 8); // 5 7/8
  near(r.numbers.waistIn, 4);
  near(r.numbers.waistOut, 6);
  near(r.numbers.knee, 20.5 / 4 - 3 / 8);
  near(r.numbers.hem, 3 + 5 / 8);
  near(r.numbers.backRiserIn, 7 + 5 / 8, 0.05);
  assert.ok(r.numbers.pleats > 0);
  assert.equal(r.pieces.length, 2);
  for (const p of r.pieces) { assert.ok(Math.abs(area(p.pts)) > 50); assert.equal(p.kinds.length, p.pts.length); }
  assert.equal(r.pieces[0].darts.length, 1);
});

test('jeans: the notes\' Size 8 numbers, bootleg and low waist', () => {
  const r = jeans(M8);
  near(r.numbers.riserIn, 5 + 6 / 8);
  near(r.numbers.waistIn, 2 + 6 / 8);
  near(r.numbers.waistOut, 7 + 3 / 8);
  near(r.numbers.hipIn, 3 + 6 / 8);
  near(r.numbers.knee, 4 + 4 / 8);
  near(r.numbers.hem, 3);
  near(r.numbers.firstHipIn, 1 + 3 / 8, 0.03);
  near(r.numbers.backWaistOut, 6 + 5 / 8);
  assert.deepEqual(r.pieces.map((p) => p.name), ['Jeans back', 'Jeans front', 'Pocket bag', 'Pocket facing', 'Fly']);
  near(jeans(M8, { bootleg: true }).numbers.knee, 14.5 / 4 - 3 / 8); // the notes write 3 4/8; their formula gives 3 2/8
  const low = jeans(M8, { lowWaist: true });
  assert.ok(Math.max(...low.pieces[1].pts.map((q) => q.y)) <= -3 + 1e-9);
  assert.ok(low.steps.some((s) => s.n === 'J7'));
});

test('pants refuse a riser above the hip and lengths out of order', () => {
  assert.throws(() => pleatedPants({ ...M8, riser: 7 }), /riser/);
  assert.throws(() => jeans({ ...M8, riser: 7 }), /riser/);
  assert.throws(() => pleatedPants({ ...M8, waistKnee: 9 }), /Waist to knee/);
  assert.throws(() => jeans({ ...M8, waistHem: 20 }), /Waist to knee/);
});

test('pants are a family of the style library, drafted with the skirt measurements', () => {
  assert.equal(garmentOf('pants'), 'skirt');
  for (const s of PANTS_STYLES) {
    const c = draftStyle(s.id, M8, {});
    assert.equal(c.style, s.id);
    assert.ok(c.pieces.length >= 2);
    const sa = draftStyle(s.id, M8, { seam: true });
    assert.ok(sa.pieces[0].sa.some((a) => a > 0));
  }
});
