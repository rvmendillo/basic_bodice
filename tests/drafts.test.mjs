// What the devices of an organization share of a client's draft (story 11.9; spec studio-atelier): every part both ways, the steps
// of both, and nothing of a face, whatever a profile has. Made-up people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { draftOf, putDraft, meet, DRAFT_KEYS, BLANK } from '../js/drafts.js';
import { makeProfile, sanitize } from '../js/profiles.js';
import { DEFAULT_LOOK, PRESETS } from '../js/look.js';
import { CURVE_DEFAULTS } from '../js/calc.js';

const P = (more = {}) => ({ ...makeProfile('Made-up Rosa'), ...more });
/** A draft in which everything was chosen. */
const FULL = { garment: 'skirt', style: 'skirt-godet', den: 16, oneDart: false, curves: { ...CURVE_DEFAULTS, neck: 0.6 }, saleSize: 'M', steps: ['skirt:1', 'skirt:2'], notes: 'Left hip higher', materials: 'Crepe, 3 yards', sex: 'male', fabric: '#112233ff', hair: 'short01', hairColor: '#010203ff', skin: '#aabbccff', eyes: '#0a0b0cff' };

test('every part goes from a profile into the shared draft, and from there into another one, the same', () => {
  const a = P(), b = P(); putDraft(a, FULL); assert.deepEqual(draftOf(a), FULL); assert.deepEqual(Object.keys(FULL).sort(), [...DRAFT_KEYS].sort());
  const first = meet(a, null); assert.deepEqual([first.here, first.there], [{}, FULL], 'all that was chosen goes there'); const second = meet(b, first.there); assert.deepEqual(second.there, {}); putDraft(b, second.here); assert.deepEqual(draftOf(b), FULL);
  const kept = sanitize({ profiles: [b] }).profiles[0]; assert.deepEqual(draftOf(kept), FULL, 'and it is a good profile'); assert.deepEqual(meet(b, FULL, second.was), { here: {}, there: {}, was: second.was });
  assert.deepEqual(meet({ ...BLANK }, FULL).here, FULL); assert.deepEqual(meet(P(), null).there, {}, 'nothing chosen, nothing shared');
});
test('what is not as it should be is put right on the way in; what the app does not know is left out', () => {
  const p = P(); putDraft(p, { garment: 'tent', style: '../x', den: 7, oneDart: null, curves: { neck: 99 }, saleSize: 5, steps: ['ok:1', '<b>', 7, 'ok:1'], notes: 3, materials: {}, sex: 'x', fabric: 'red', later: 1, toString: 1 });
  assert.deepEqual([p.garment, p.style, p.den, p.removeSecondDart, p.saleSize, p.done, p.client.notes, p.spec.materials, p.look.sex, p.look.fabric, p.later], ['bodice', '', 8, true, '', ['ok:1'], '', '', 'female', DEFAULT_LOOK.fabric, undefined]); assert.ok(p.curves.neck <= 0.9);
});
test('the later side\'s change goes to the other; a first meeting leaves what is shared; steps of both stay, one that was unticked goes', () => {
  const was = { mine: draftOf(P()), theirs: {} }; assert.deepEqual(meet(P({ style: 'skirt-godet' }), { style: 'skirt-ball' }, null).here, { style: 'skirt-ball' }, 'at the first meeting theirs stays'); assert.deepEqual(meet(P({ style: 'skirt-godet' }), { garment: 'skirt' }).there, { style: 'skirt-godet' });
  assert.deepEqual(meet(P({ style: 'skirt-godet' }), { style: '' }, was).there, { style: 'skirt-godet' }); assert.deepEqual(meet(P(), { style: 'skirt-ball' }, was).here, { style: 'skirt-ball' });
  const ticks = (mine, theirs, before) => { const r = meet(P({ done: mine }), { steps: theirs }, before && { mine: { ...was.mine, steps: before }, theirs: { steps: before } }); return [r.here.steps ?? null, r.there.steps ?? null]; };
  assert.deepEqual(ticks(['a', 'b'], ['b', 'c'], null), [['a', 'b', 'c'], ['a', 'b', 'c']]); assert.deepEqual(ticks(['a', 'b'], ['a', 'c'], ['a']), [['a', 'b', 'c'], ['a', 'b', 'c']]); assert.deepEqual(ticks(['a'], ['a', 'b'], ['a', 'b']), [null, ['a']]); assert.deepEqual(ticks(['a', 'b'], ['a'], ['a', 'b']), [['a'], null]); assert.deepEqual(ticks(['a'], ['a'], ['a']), [null, null]);
});
test('nothing of a face is shared: not its numbers, not its expression, not a colour that was read from the photo', () => {
  const face = { jaw: 0.4137, 'nose-width': -0.2719 }, shape = { jawOpen: 0.58 }, look = { ...DEFAULT_LOOK, ...PRESETS[Object.keys(PRESETS)[0]], hairColor: '#123456ff', skin: '#654321ff', eyes: '#0f0f0fff', fabric: '#223344ff', face };
  for (const p of [P({ look }), P({ look: { ...look, face: {}, shape } })]) {
    const d = draftOf(p); assert.deepEqual(Object.keys(d).filter((k) => ['hair', 'hairColor', 'skin', 'eyes'].includes(k)), []); assert.equal(d.fabric, '#223344ff'); const said = JSON.stringify([d, meet(p, null), meet(p, FULL)]); for (const no of ['123456', '654321', '0f0f0f', 'jaw', 'nose', 'jawOpen', '0.4137', '0.2719', '0.58']) assert.ok(!said.includes(no), no);
    putDraft(p, FULL); assert.deepEqual([p.look.hairColor, p.look.skin, p.look.eyes, p.look.fabric], ['#123456ff', '#654321ff', '#0f0f0fff', '#112233ff'], 'and what the others have does not change that person\'s face'); assert.ok(Object.keys(p.look.face).length || Object.keys(p.look.shape ?? {}).length);
  }
  // every field there is in a profile: whatever is not in the list above does not go either
  const all = { ...P({ look }), body: { neck: 14 }, taken: ['bust'], cleared: true, private: true, org: 'k7qx3mpa', client: { fitting: '2027-01-05', notes: '' }, secret: 'made-up secret' }; assert.deepEqual(Object.keys(draftOf(all)).filter((k) => !DRAFT_KEYS.includes(k)), []); assert.ok(!/made-up secret|2027-01-05|k7qx3mpa|"neck":14/.test(JSON.stringify(draftOf(all))));
});
