// Every scenario of the OpenSpec change add-pattern-families (story 10.8), checked against the drafts, one test each.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS } from '../js/calc.js';
import { draftStyle } from '../js/styles/draft.js';
import { STYLES } from '../js/styles/index.js';
import { pleatedPants, jeans, jumpsuit } from '../js/styles/pants.js';
import { biasMeasures } from '../js/styles/stretch.js';
import { kidSkirt, ENLARGEMENT, JUNIOR_BODICE } from '../js/styles/kids.js';

const eighth = (x) => Math.round(x * 8) / 8;
const texts = (r) => r.steps.map((s) => s.text).join(' | ');

test('bustier: hemline marks 2 down from FSS and 4 down from CF', () => {
  assert.match(texts(draftStyle('bustier-contour', DEFAULTS, {})), /Front: 2 down from FSS and 4 from CF/);
});
test('bustier: with cup, an upper and a lower cup piece', () => {
  const names = draftStyle('bustier-cup', DEFAULTS, {}).pieces.map((p) => p.name);
  assert.ok(names.includes('Upper cup') && names.includes('Lower cup'));
});
test('kids: junior girls size 10 bust 70 cm: front bust 18.5, back bust 16.5', () => {
  const b = JUNIOR_BODICE.bust;
  assert.equal(b, 70);
  assert.equal(b / 4 + 1, 18.5); assert.equal(b / 4 - 1, 16.5);
  assert.match(texts(draftStyle('kids-bodice-junior', DEFAULTS, {})), /16\.5/);
});
test('kids: toddler size 2 waist 48 cm: the waist line is 13 cm', () => {
  assert.equal(kidSkirt('toddler', {}).cm.waistW, 13);
});
test('kids: children loose fit: underarm lowered 3.25, bust out 2.75', () => {
  assert.equal(ENLARGEMENT.children.loose.underarm, 3.25); assert.equal(ENLARGEMENT.children.loose.bust, 2.75);
});
test('pants: jeans waist 28: front waist outseam 7 3/8', () => {
  assert.equal(jeans({ ...DEFAULTS, waist: 28 }).numbers.waistOut, 7 + 3 / 8);
});
test('pants: hip 37 4/8 (40 with ease): back riser inseam 7 5/8 to the eighth', () => {
  assert.equal(eighth(pleatedPants({ ...DEFAULTS, hip: 37.5 }).numbers.backRiserIn), 7 + 5 / 8);
});
test('pants: jumpsuit: the bodice 2 below the waist, the pants 2 shorter', () => {
  const j = jumpsuit(DEFAULTS), p = pleatedPants(DEFAULTS);
  const low = (pc) => Math.min(...pc.pts.map((q) => q.y));
  assert.ok(Math.abs(low(j.pieces[0]) + 2) < 1e-6 && Math.abs(low(j.pieces[1]) + 2) < 1e-6);
  assert.ok(Math.abs(low(j.pieces[3]) - (low(p.pieces[1]) + 2)) < 1e-6);
  assert.ok(j.pieces[0].kinds.includes('join'));
});
test('pants: belt loops marked: front halfway, side seam, back 1 4/8 from the back inseam', () => {
  const r = jeans(DEFAULTS), [back, front] = r.pieces;
  assert.equal(front.lines.length, 2); assert.equal(back.lines.length, 1);
  assert.match(texts(r), /Belt loops: front halfway of inseam and outseam, at the side seam, back 1 4\/8 from the back inseam/);
});
test('pants: the jeans fly is 1 4/8 wide and 6 long', () => {
  const fly = jeans(DEFAULTS).pieces.find((p) => p.name === 'Fly'), xs = fly.pts.map((q) => q.x), ys = fly.pts.map((q) => q.y);
  assert.equal(Math.max(...xs) - Math.min(...xs), 1.5); assert.ok(Math.abs(Math.max(...ys) - Math.min(...ys) - 6) < 1e-9);
});
test('stretch: size 8 (FWL 13 4/8, BWL 14 2/8): adjusted FWL 12 4/8, BWL 13 6/8', () => {
  const b = biasMeasures({ ...DEFAULTS, frontWaistLength: 13.5, backWaistLength: 14.25 });
  assert.equal(b.fwl, 12.5); assert.equal(b.bwl, 13.75);
});
test('stretch: armhole 15: fitted sleeve width 10 4/8', () => {
  assert.match(texts(draftStyle('stretch-fitted-sleeve', DEFAULTS, {})), /7\/10 × armhole = 10 4\/8/);
});
test('style library: the new families, and every variation marked not from the class notes', () => {
  const fam = new Set(STYLES.map((s) => s.family));
  for (const f of ['pants', 'stretch', 'bustier', 'kids', 'neckline']) assert.ok(fam.has(f), f);
  const v = STYLES.filter((s) => s.id.startsWith('neck-') || ['sleeve-cap', 'sleeve-puff', 'sleeve-bishop', 'sleeve-bell', 'sleeve-flutter'].includes(s.id));
  assert.equal(v.length, 11);
  assert.ok(v.every((s) => s.fromNotes === false));
  assert.ok(v.every((s) => texts(draftStyle(s.id, DEFAULTS, {})).includes('Not from class notes')));
});

test('pants: the jumpsuit shows the bodice measurements on Measure too', async () => {
  const { fieldsFor, FIELDS } = await import('../js/calc.js'), { styleById: byId } = await import('../js/styles/index.js');
  assert.equal(byId('pants-jumpsuit').bodice, true);
  assert.deepEqual(fieldsFor('skirt', byId('pants-jumpsuit').bodice), FIELDS);
  assert.ok(!fieldsFor('skirt', byId('pants-jeans').bodice).some(([k]) => k === 'frontWaistLength'));
});

test('pants: the jumpsuit bodice keeps the block\'s waist darts', () => {
  const j = jumpsuit(DEFAULTS);
  assert.ok(j.pieces[0].darts.length >= 1, 'back dart'); assert.ok(j.pieces[1].darts.length >= 1, 'front dart');
  assert.ok([...j.pieces[0].darts, ...j.pieces[1].darts].every((d) => d.apex.y > -2), 'only the darts above the join');
});
