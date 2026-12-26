// Children's wear from the class notes (story 10.8), in cm: the notes' worked numbers per age group and size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kidSkirt, juniorBodice, kidPants, kidSleeve, circleRadius, ENLARGEMENT, SKIRT_GRADING, KIDS_STYLES } from '../js/styles/kids.js';
import { draftStyle } from '../js/styles/draft.js';
import { DEFAULTS } from '../js/calc.js';

const near = (a, b, e = 0.05) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
test('skirt blocks: toddler 13/15.5/17.5, children 14.25/17/19, junior 17/21.5/23.5 cm', () => {
  const t = kidSkirt('toddler', {}).cm, c = kidSkirt('children', {}).cm, j = kidSkirt('junior', {}).cm;
  near(t.waistW, 13); near(t.hipW, 15.5); near(t.hemW, 17.5);
  near(c.waistW, 14.25); near(c.hipW, 17); near(c.hemW, 19);
  near(j.waistW, 17); near(j.hipW, 21.5); near(j.hemW, 23.5);
  assert.equal(kidSkirt('junior', {}).pieces[0].darts.length, 1);
  assert.throws(() => kidSkirt('toddler', { kLength: 10 }), /skirt length/);
  assert.equal(SKIRT_GRADING.toddler.hem, 2); assert.equal(SKIRT_GRADING.children.hem, 1);
});
test('junior girls bodice (Size 10): FNW 6.3, FNH 5.3, BNH 2.1, front bust 18.5, back bust 16.5, USL 16, sides 17', () => {
  const r = juniorBodice({}).cm;
  near(r.fnw, 6.28); near(r.fnh, 5.28); near(r.bnh, 2.09); near(r.frontBust, 18.5); near(r.backBust, 16.5); near(r.usl, 16); near(r.side, 17);
  assert.equal(ENLARGEMENT.children.loose.underarm, 3.25); assert.equal(ENLARGEMENT.children.loose.bust, 2.75);
  assert.ok(juniorBodice({}, 'jacket').steps.some((s) => /jacket fit/.test(s.title)));
});
test('pants Size 2: riser inseam 7.25, outseam 15.5, knee 9 back / 8 front, hem 6 / 5, front riser inseam 3.6', () => {
  const p = kidPants({}).cm;
  near(p.riserIn, 7.25); near(p.riserOut, 15.5); near(p.kneeB, 9); near(p.kneeF, 8); near(p.hemB, 6); near(p.hemF, 5); near(p.frontRiserIn, 3.625);
});
test('sleeve (all sizes): armhole 37.6 + 1 = 38.6; cap 4/5 × 16.1 ≈ 13; width 4/5 × 38.6 ≈ 31', () => {
  const s = kidSleeve({}).cm;
  near(s.arm, 38.6); near(s.A, 12.88); near(s.Wd, 30.88);
  assert.throws(() => kidSleeve({ sLength: 10 }), /sleeve length/);
});
test('circle radii and every kids style drafts', () => {
  near(circleRadius('quarter', 53), 33.76); near(circleRadius('half', 53), 16.88); near(circleRadius('full', 53), 8.44);
  for (const s of KIDS_STYLES) { const c = draftStyle(s.id, DEFAULTS, { seam: true }); assert.ok(c.pieces.every((p) => p.pts.length >= 4), s.id); }
});
