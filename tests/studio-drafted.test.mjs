// A client's draft in the Dressmaker as the Studio uses it (story 11.5): what it is called, how far it is, its drawing, the
// fabric it needs at the width of a material, and the spec sheet's materials. Made-up clients only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftedFrom, needOf, sheetLines } from '../js/studio/drafted.js';
import { makeProfile, stepKey } from '../js/profiles.js';
import { DEFAULTS } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { cuttingList, layOut, yardage, eighths } from '../js/cutting.js';
import { CATALOG } from '../js/styles/catalog.js';

const profile = (more = {}, m = {}) => ({ ...makeProfile('Made-up Ana', m), style: '', ...more });

test('a block, a skirt and a style: each with its name, its steps, its drawing and its fabric', async () => {
  const bodice = await draftedFrom(profile({ done: ['1', '2', 'skirt:1', 'gone:9'] }));
  assert.deepEqual([bodice.style, bodice.garment, bodice.done, bodice.why], ['Basic bodice block', 'Bodice', 2, '']); assert.ok(bodice.steps > 5); assert.match(bodice.drawing, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox/);
  const skirt = await draftedFrom(profile({ garment: 'skirt', done: ['1', 'skirt:1'] })); assert.deepEqual([skirt.style, skirt.garment, skirt.done], ['Basic skirt block', 'Skirt', 1]);
  const godet = await draftedFrom(profile({ garment: 'skirt', style: 'skirt-godet', done: ['skirt:1', 'skirt-godet:1', 'skirt-godet:2'] }, { godetStart: 9 })); assert.deepEqual([godet.style, godet.garment, godet.done], ['Godet skirt', 'Godet skirt', 2]);
  assert.equal((await draftedFrom(profile({ style: 'bodice-princess-shoulder' }))).garment, 'Bodice, princess from the shoulder');
  assert.equal((await draftedFrom(profile({ style: 'not-there', garment: 'skirt' }))).style, 'Basic skirt block', 'a style this version does not know');
  // the same figure as the Cut tab's, with its seam allowance
  const list = cuttingList(computeSkirt({ ...DEFAULTS }, { den: 8, removeSecondDart: true, seam: 0.625 })), cut = yardage(layOut(list, 54).length);
  assert.deepEqual((await draftedFrom(profile({ garment: 'skirt', seam: 0.625 }))).need(54), { ...cut, wide: [] });
});
test('every style of the library has a name to quote, a drawing and a length of fabric', async () => {
  for (const s of CATALOG) {
    const d = await draftedFrom(profile({ style: s.block ? '' : s.id, garment: s.family === 'skirt' || s.family === 'pants' ? 'skirt' : 'bodice' }, Object.fromEntries((s.fields ?? []).map(([k, , start]) => [k, start]))));
    assert.ok(!d.why && d.garment && !/^Style/.test(d.garment), s.id); assert.ok(d.drawing.includes('<path'), s.id); assert.ok(d.need(60).yards > 0, s.id);
  }
});
test('measurements that do not make a draft say why, and offer no fabric', async () => {
  const d = await draftedFrom(profile({ garment: 'skirt' }, { waistHipLevel: 30 }));
  assert.equal(d.why, 'It cannot be drafted now: Waist-Hip Level (30) must be shorter than Skirt Length (22).'); assert.deepEqual([d.style, d.need, d.drawing, d.steps, needOf(d, { unit: 'yd', width: '45' })], ['Basic skirt block', null, '', 0, null]);
});
test('how much of a material: at its width, in the unit it is sold by; not of a ribbon, a zipper, or one without a width', async () => {
  const d = await draftedFrom(profile({ garment: 'skirt' })), at = (m) => needOf(d, m), cut = d.need(54);
  assert.deepEqual(at({ unit: 'yd', width: '54' }), { qty: eighths(cut.yards), unit: 'yd', wide: [] }); assert.deepEqual(at({ unit: 'in', width: '54' }).unit, 'yd');
  assert.deepEqual(at({ unit: 'm', width: '54' }), { qty: cut.metres.toFixed(1), unit: 'm', wide: [] }); assert.equal(at({ unit: 'cm', width: '59 1/2' }).unit, 'm');
  for (const m of [null, { unit: 'yd' }, { unit: 'yd', width: '' }, { unit: 'yd', width: '1 1/2' }, { unit: 'piece', width: '60' }, { unit: 'g', width: '60' }]) assert.equal(at(m), null);
  assert.equal(needOf(null, { unit: 'yd', width: '54' }), null);
  const wide = await draftedFrom(profile({ garment: 'skirt', style: 'skirt-circle-full' })); assert.ok(needOf(wide, { unit: 'yd', width: '45' }).wide.length, 'a piece wider than the folded fabric is named');
});
test('the spec sheet\'s materials, one by one; the key of a ticked step', () => {
  assert.deepEqual(sheetLines({ spec: { materials: '3 yd crepe; lining\n\n- zipper, 22 in\n• thread ' } }), ['3 yd crepe', 'lining', 'zipper, 22 in', 'thread']); assert.deepEqual(sheetLines({}), []);
  assert.deepEqual([stepKey({ style: '', garment: 'bodice' }, '7'), stepKey({ style: '', garment: 'skirt' }, '3'), stepKey({ style: 'skirt-godet', garment: 'skirt' }, '3')], ['7', 'skirt:3', 'skirt-godet:3']);
});
