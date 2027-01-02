// The atelier's own settings and costing (story 11.2; spec studio-costing): editable labor activities and rates, pricing
// percentages and multipliers, each material's own markup, payment methods; costing over several batches, the breakdown of
// every method; batches with their place and usability, and which moves can still be taken out. Made-up amounts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { php, R, fixed, ZERO } from '../js/studio/money.js';
import { openStore, memoryBackend, newScopeKey } from '../js/studio/store.js';
import { DEFAULT_RATES, DEFAULTS, costSheet, breakdownOf, materialLine } from '../js/studio/costing.js';
import { purchaseUnit } from '../js/studio/units.js';
import * as I from '../js/studio/inventory.js';
import * as S from '../js/studio/settings.js';

const store = async () => openStore({ backend: memoryBackend(), keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
const all = (st, t) => st.list(t, { archived: true });

test('labor activities: the ten of the source, their rates changed, own ones added, put away and brought back', async () => {
  const st = await store();
  assert.deepEqual(S.ratesOf([]).map((r) => [r.id, php(r.rate)]), DEFAULT_RATES.map((r) => [r.id, php(r.rate)]));
  await S.saveRate(st, 'pattern', { name: 'Pattern drafting', rate: R(400) }); await S.saveRate(st, 'pattern', { name: 'Pattern making', rate: R(420) });
  const own = await S.saveRate(st, null, { name: 'Beading', rate: R('380.50') });
  let rates = S.ratesOf(await all(st, 'rate'));
  assert.equal(rates.length, 11); assert.deepEqual([rates[1].name, php(rates[1].rate), rates[10].name, php(rates[10].rate)], ['Pattern making', '₱420.00', 'Beading', '₱380.50']);
  assert.equal((await all(st, 'rate')).length, 2, 'one record for a rate changed twice');
  await S.showRate(st, rates[10], false); await S.showRate(st, rates[0], false);
  rates = S.ratesOf(await all(st, 'rate')); assert.deepEqual(rates.filter((r) => r.archived).map((r) => r.id), ['design', own.id]);
  await S.showRate(st, rates[0], true); assert.equal(S.ratesOf(await all(st, 'rate'))[0].archived, false);
  await S.saveRate(st, own.id, { name: 'Beading by hand', rate: R(400) }); assert.equal(S.ratesOf(await all(st, 'rate'))[10].name, 'Beading by hand');
  await assert.rejects(S.saveRate(st, null, { name: '', rate: R(1) }), /Name the activity/); await assert.rejects(S.saveRate(st, null, { name: 'x', rate: ZERO }), /rate for an hour/);
  assert.deepEqual([S.ratesOf([{ id: 'r9' }])[10].name, S.ratesOf([{ id: 'r9' }])[10].rate], ['Labor', ZERO], 'a record another version made without them');
});
test('pricing settings: the source\'s until changed; typed ones are checked', async () => {
  assert.deepEqual({ ...S.pricingOf([]) }, { ...DEFAULTS });
  const v = S.readPricing({ materialMarkup: ' 20 ', overhead: '12.5', profit: '30', multipliers: '2, 2.5× 4x', overheadOnMultiplier: true });
  assert.deepEqual(v, { materialMarkup: '20', overhead: '12.5', profit: '30', multipliers: ['2', '2.5', '4'], overheadOnMultiplier: true });
  assert.deepEqual({ ...S.pricingOf([{ id: 'other' }, { id: S.PRICING_ID, ...v }]) }, v);
  const bad = (o, re) => assert.throws(() => S.readPricing({ materialMarkup: '1', overhead: '1', profit: '1', multipliers: '2', ...o }), re);
  bad({ materialMarkup: 'x' }, /The material markup: type a number/); bad({ profit: '-1' }, /cannot be negative/); bad({ overhead: '1001' }, /at most 1000/);
  bad({ multipliers: '' }, /one to six/); bad({ multipliers: '2 2' }, /one to six/); bad({ multipliers: '1 2 3 4 5 6 7' }, /one to six/); bad({ multipliers: '0' }, /more than zero/);
});
test('a material\'s markup and expected price are kept with the money, and the old place is emptied', async () => {
  const st = await store(), m = await st.create('material', { name: 'Tulle', markup: '15' });
  assert.deepEqual(S.materialPricing(m, undefined), { markup: '15', price: null }); assert.deepEqual(S.materialPricing(undefined, undefined), { markup: null, price: null });
  await S.saveMaterialPricing(st, m, { markup: '25', price: R(120) });
  const rec = await st.get(`mat-${m.id}`); assert.equal((await st.get(m.id)).markup, null);
  assert.deepEqual([S.materialPricing(await st.get(m.id), rec).markup, php(S.materialPricing(null, rec).price)], ['25', '₱120.00']);
  await S.saveMaterialPricing(st, await st.get(m.id), { markup: '', price: null }); assert.deepEqual(S.materialPricing(null, await st.get(`mat-${m.id}`)), { markup: null, price: null });
  await assert.rejects(S.saveMaterialPricing(st, m, { markup: '2000', price: null }), /at most 1000/);
});
test('payment methods: the source\'s, the owner\'s own, and Other last', async () => {
  const st = await store(); await S.addMethod(st, S.methodsOf([]), 'Coins.ph');
  const ms = S.methodsOf(await st.list('setting'));
  assert.deepEqual(ms.map(([, n]) => n), ['Cash', 'Bank transfer', 'GCash', 'Maya', 'Coins.ph', 'Other']);
  assert.equal(S.methodName(ms, ms[4][0]), 'Coins.ph'); assert.equal(S.methodName(ms, 'account'), 'On account'); assert.equal(S.methodName(ms, 'owner'), 'Owned already'); assert.equal(S.methodName(ms, 'gone'), 'Other');
  await assert.rejects(S.addMethod(st, ms, 'coins.PH'), /in the list already/); await assert.rejects(S.addMethod(st, ms, ''), /Name the payment method/);
});

const buy = (id, at, qty, price, material = 'm1') => ({ id, kind: 'purchase', material, batch: `b-${id}`, qty: R(qty), price: R(price), at });
test('a costing takes the oldest batch first, and prices what is not in stock at the newest price', () => {
  const st = I.replay([buy('1', '2027-01-01', 2, 100), buy('2', '2027-01-05', 3, 130), { id: 'w', kind: 'withdrawal', material: 'm1', batch: 'b-1', qty: R(1), at: '2027-01-06', order: 'o1' }]);
  const c = I.costFrom(st, 'm1', R(6)); assert.equal(php(c.cost), '₱750.00', '1 at 100, 3 at 130, 2 more at 130'); assert.equal(fixed(c.short, 0), '2');
  assert.equal(php(I.costFrom(st, 'm1', R('0.5')).cost), '₱50.00'); assert.equal(php(I.costFrom(st, 'm2', R(2), R(80)).cost), '₱160.00', 'not bought yet: the price expected'); assert.equal(I.costFrom(st, 'm2', R(2)), null);
  assert.deepEqual(I.takeFrom(st, 'm1', R(2)).map((x) => [x.batch, fixed(x.qty, 0)]), [['b-1', '1'], ['b-2', '1']]); assert.deepEqual(I.takeFrom(st, 'm1', R(1)).length, 1);
  assert.throws(() => I.takeFrom(st, 'm1', R(5)), /5\.00 asked, 4\.00 left/);
});
test('batches: place and usability are noted beside the moves; an unusable one is not offered and does not count as stock', () => {
  const st = I.noted(I.replay([buy('1', '2027-01-01', 2, 100), buy('2', '2027-01-05', 3, 130)]), [{ id: 'b-1', status: 'unusable', location: 'Shelf 2', lot: null }, { id: 'nothing', status: 'limited' }]);
  assert.deepEqual([st.batches.get('b-1').location, st.batches.get('b-1').status, st.batches.get('b-1').lot], ['Shelf 2', 'unusable', '']);
  const s = I.stockOf(st, 'm1'); assert.deepEqual([fixed(s.qty, 0), fixed(s.usable, 0), php(s.value), s.batches], ['5', '3', '₱590.00', 2]);
  assert.deepEqual(I.batchesOf(st, 'm1').map((b) => b.id), ['b-2']); assert.deepEqual(I.batchesOf(st, 'm1', { all: true }).map((b) => b.id), ['b-1', 'b-2']);
  assert.deepEqual(I.lowStock(st, [{ id: 'm1', reorder: '3' }, { id: 'm1', reorder: '' }, { id: 'm1', reorder: '2' }, { id: 'm1' }]).map((x) => fixed(x.qty, 0)), ['3']);
  assert.equal(I.USABILITY.length, 3);
});
test('a move can be taken out unless a later one needs it', () => {
  const ev = [buy('1', '2027-01-01', 2, 100), { id: 'w', kind: 'withdrawal', material: 'm1', batch: 'b-1', qty: R(2), at: '2027-01-02' }, { id: 'r', kind: 'remnant', material: 'm1', batch: 'b-1', qty: R(1), at: '2027-01-03' }];
  assert.match(I.neededBy(ev, '1'), /was not bought yet/); assert.match(I.neededBy(ev, 'w'), /more than was bought/); assert.equal(I.neededBy(ev, 'r'), '');
  assert.equal(I.neededBy([...ev, { id: 'x', kind: 'withdrawal', material: 'm1', batch: 'b-1', qty: R(1), at: '2027-01-04' }], 'r'), 'Not enough in stock: 1.00 asked, 0.00 left.');
});
test('a move is refused when there was not enough on its day, or a later move needs it; one recorded wrong long ago does not stop a good one', () => {
  const ev = [buy('1', '2027-01-01', 2, 100), { id: 'w', kind: 'withdrawal', material: 'm1', batch: 'b-1', qty: R(1), at: '2027-01-05' }], use = (id, qty, at) => ({ id, kind: 'withdrawal', material: 'm1', batch: 'b-1', qty: R(qty), at });
  assert.equal(I.refused(ev, [use('a', 1, '2027-01-06')]), ''); assert.match(I.refused(ev, [use('a', 2, '2027-01-06')]), /Not enough/); assert.match(I.refused(ev, [use('a', 2, '2027-01-02')]), /Not enough/, 'the use of the 5th needs it');
  assert.match(I.refused(ev, [use('a', 1, '2027-01-06'), use('b', 1, '2027-01-06')]), /Not enough/, 'both together');
  assert.equal(I.refused([...ev, use('old', 5, '2027-01-07')], [buy('2', '2027-01-08', 4, 100)]), '', 'what was already wrong is not this one\'s fault');
});
test('a whole costing: each material with its own markup, the three methods, and how each price is made up', () => {
  const yard = purchaseUnit({ qty: 1, unit: 'yd' }), piece = purchaseUnit({ qty: 1, unit: 'piece' });
  const c = costSheet({ lines: [{ price: R(250), unit: yard, qty: R(45), qtyUnit: 'in' }, { costOf: (u) => u.n ? R(60) : ZERO, unit: piece, qty: R(1), qtyUnit: 'piece', markup: '50' }], labor: [{ hours: R(10), rate: R(300) }], other: R(100) });
  assert.deepEqual(c.lines.map((l) => [php(l.cost), php(l.markup), l.percent]), [['₱312.50', '₱46.88', '15'], ['₱60.00', '₱30.00', '50']]);
  assert.equal(php(c.material), '₱372.50'); assert.equal(php(c.markup), '₱76.88'); assert.equal(php(c.labor.cost), '₱3,000.00');
  const plus = breakdownOf(c.methods[0]), x3 = breakdownOf(c.methods[2]);
  assert.deepEqual(plus.map((l) => `${l.text}: ${php(l.amount)}`), ['Materials, at cost: ₱372.50', 'Material markup: ₱76.88', 'Labor: ₱3,000.00', 'Overhead (10% of labor): ₱300.00', 'Other costs: ₱100.00', 'Production cost: ₱3,849.38', 'Profit (25% of production cost): ₱962.34', 'Price: ₱4,811.72']);
  assert.deepEqual(x3.map((l) => l.text), ['Materials, with their markup', 'Labor × 3', 'Other costs', 'Price']); assert.equal(php(x3.at(-1).amount), '₱9,549.38');
  const more = costSheet({ lines: [], labor: [{ hours: R(1), rate: R(100) }], settings: { ...DEFAULTS, overheadOnMultiplier: true, multipliers: ['2'] } });
  assert.deepEqual(breakdownOf(more.methods[1]).map((l) => `${l.text}: ${php(l.amount)}`), ['Materials, with their markup: ₱0.00', 'Labor × 2: ₱200.00', 'Overhead (10% of labor): ₱10.00', 'Price: ₱210.00']);
  assert.equal(php(materialLine({ costOf: () => R(9), unit: yard, qty: R(1), qtyUnit: 'yd', override: { cost: R(12), note: 'agreed' } }).cost), '₱12.00');
});
