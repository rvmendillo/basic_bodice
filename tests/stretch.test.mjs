// Stretch fabrics from the class notes (story 10.8): the bias block's adjusted measurements and quarters at Size 8,
// the fitted sleeve, the swimsuit's three backs and the butterfly sleeve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { biasMeasures, biasBlock, SWIM_CUTS, STRETCH_STYLES } from '../js/styles/stretch.js';
import { draftStyle } from '../js/styles/draft.js';
import { DEFAULTS } from '../js/calc.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
test('the bias block: the notes\' adjusted measurements and quarters (Size 8)', () => {
  const b = biasMeasures(DEFAULTS);
  near(b.fwl, DEFAULTS.frontWaistLength - 1); // the notes: 13 4/8 − 1 on their model near(b.bwl, 13.75); near(b.neck, 15); near(b.bp, 9.25); near(b.whl, 8);
  near(b.frontBust, 9 + 1 / 8); near(b.backBust, 8 + 5 / 8); near(b.frontWaist, 7 + 2 / 8); near(b.backWaist, 6 + 6 / 8);
  near(b.frontHip, 9 + 1 / 8); near(b.backHip, 9 + 5 / 8);
  const k = biasBlock(DEFAULTS);
  assert.ok(k.front.chestY > k.usl && k.usl > k.front.bustY, 'chest above the underarm, the underarm above the bust');
  near(k.front.waist.x, 7.25); near(biasBlock(DEFAULTS, 4 / 8).front.waist.x, 6.75);
  assert.throws(() => biasBlock({ ...DEFAULTS, frontWaistLength: 7 }), /waist lengths/);
});
test('the swimsuit backs and every stretch style drafts', () => {
  assert.deepEqual(Object.keys(SWIM_CUTS), ['full', 'cheeky', 'brazilian']);
  for (const s of STRETCH_STYLES) {
    const c = draftStyle(s.id, DEFAULTS, { seam: true });
    assert.ok(c.pieces.length >= 1 && c.pieces.every((p) => p.pts.length > 3));
  }
  const sl = draftStyle('stretch-fitted-sleeve', DEFAULTS, {});
  assert.ok(sl.steps.some((x) => /10 4\/8/.test(x.text)), 'width 7/10 × 15 = 10 4/8');
  const bf = draftStyle('stretch-butterfly-sleeve', { ...DEFAULTS, armhole: 12 }, {});
  assert.ok(bf.steps.some((x) => /\(16"\)/.test(x.text)), 'the armhole is at least 16');
});
