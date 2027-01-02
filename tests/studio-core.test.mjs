// TDR Studio core (story 11.0): the handover specification's own worked examples, to the centavo, and the costing and
// inventory rules. Made-up business data only (constitution VII).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/studio/money.js';
import { UNITS, factor, convert, purchaseUnit, inPurchaseUnits, unitOf, amountOf, unitsFor } from '../js/studio/units.js';
import { materialLine, laborTotal, priceMethods, DEFAULT_RATES, DEFAULTS } from '../js/studio/costing.js';
import { applyEvents, replay, stockOf, lowStock, valuation, orderCost } from '../js/studio/inventory.js';

const { R, php } = M;
const rate = (id) => DEFAULT_RATES.find((r) => r.id === id).rate;

test('Test 1, chiffon: ₱250 a yard, 60" wide, 45" used: ₱312.50; with 15% markup ₱359.38; the width is never a length', () => {
  const pu = purchaseUnit({ unit: 'yd' }), l = materialLine({ price: R(250), unit: pu, qty: 45, qtyUnit: 'in' });
  assert.equal(php(l.cost), '₱312.50'); assert.equal(php(l.selling), '₱359.38'); assert.equal(php(l.markup), '₱46.88');
  assert.equal(M.toJSON(l.units), '5/4');
});
test('Test 2, zipper: ₱60, 24", 20" used: partial ₱50, whole ₱60', () => {
  const pu = purchaseUnit({ unit: 'piece', size: 24 });
  assert.equal(php(materialLine({ price: R(60), unit: pu, qty: 20, qtyUnit: 'in', markup: '0' }).cost), '₱50.00');
  assert.equal(php(materialLine({ price: R(60), unit: pu, qty: 20, qtyUnit: 'in', whole: true, markup: '0' }).cost), '₱60.00');
  assert.equal(php(materialLine({ price: R(60), unit: pu, qty: 30, qtyUnit: 'in', whole: true }).cost), '₱120.00', 'more than one: whole units');
  assert.equal(php(materialLine({ price: R(60), unit: purchaseUnit({ unit: 'piece' }), qty: 1, qtyUnit: 'piece' }).cost), '₱60.00');
});
test('Test 3, beads: ₱180 per 100 g, 15 g used: ₱27', () => {
  assert.equal(php(materialLine({ price: R(180), unit: purchaseUnit({ qty: 100, unit: 'g' }), qty: 15, qtyUnit: 'g' }).cost), '₱27.00');
  assert.equal(php(materialLine({ price: R(180), unit: purchaseUnit({ qty: 100, unit: 'g' }), qty: '0.015', qtyUnit: 'kg' }).cost), '₱27.00', 'in kg too');
});
test('Test 4, labor: 34 hours, ₱8,550; partial hours', () => {
  const t = laborTotal([['design', 2], ['pattern', 5], ['toile', 4], ['cutting', 3], ['construction', 15], ['finishing', 5]].map(([id, hours]) => ({ hours, rate: rate(id) })));
  assert.equal(M.toJSON(t.hours), '34'); assert.equal(php(t.cost), '₱8,550.00');
  assert.equal(php(laborTotal([{ hours: '1.5', rate: rate('pattern') }]).cost), '₱450.00');
  assert.throws(() => laborTotal([{ hours: -1, rate: 300 }]), /cannot be negative/);
  assert.equal(DEFAULT_RATES.length, 10);
});
test('Test 5, the three methods: ₱19,001.25, ₱27,171.00, ₱31,446.00, with the breakdown', () => {
  const [cp, x25, x3] = priceMethods({ material: 5040, labor: 8550 });
  assert.deepEqual([php(cp.price), php(x25.price), php(x3.price)], ['₱19,001.25', '₱27,171.00', '₱31,446.00']);
  const b = cp.breakdown;
  assert.deepEqual([b.materialMarkup, b.materialSelling, b.overhead, b.production, b.profitMarkup].map(php), ['₱756.00', '₱5,796.00', '₱855.00', '₱15,201.00', '₱3,800.25']);
  // no overhead and no cost-plus profit on a multiplier price; the multiplier is on labor only
  assert.equal(php(x25.breakdown.laborPart), '₱21,375.00'); assert.equal(php(x25.breakdown.overhead), '₱0.00');
  // a 25% markup on cost is not a 25% margin on price: both shown, apart
  assert.equal(M.fixed(M.mul(cp.markupOnCost, 100)), '31.54'); assert.equal(M.fixed(M.mul(cp.margin, 100)), '23.98'); // profit 4,556.25 on cost 14,445 and on price 19,001.25
  const withOh = priceMethods({ material: 5040, labor: 8550, settings: { overheadOnMultiplier: true } });
  assert.equal(php(withOh[1].price), '₱28,026.00', 'overhead on a multiplier only when configured');
  const zero = priceMethods({ material: 0, labor: 0 });
  assert.equal(php(zero[0].margin), '₱0.00'); assert.equal(php(zero[0].markupOnCost), '₱0.00');
  assert.equal(DEFAULTS.materialMarkup, '15');
});
test('overrides need a note; negative quantities and costs are refused', () => {
  const pu = purchaseUnit({ unit: 'yd' });
  assert.throws(() => materialLine({ price: R(250), unit: pu, qty: 45, qtyUnit: 'in', override: { qty: 50 } }), /needs a note/);
  const o = materialLine({ price: R(250), unit: pu, qty: 45, qtyUnit: 'in', override: { qty: 54, note: 'one-way nap layout' } });
  assert.equal(php(o.cost), '₱375.00'); assert.equal(o.note, 'one-way nap layout');
  assert.equal(php(materialLine({ price: R(250), unit: pu, qty: 45, qtyUnit: 'in', override: { cost: '300', note: 'end of roll, agreed price' } }).cost), '₱300.00');
  assert.throws(() => materialLine({ price: R(250), unit: pu, qty: -1, qtyUnit: 'in' }), /cannot be negative/);
  assert.throws(() => materialLine({ price: R(250), unit: pu, qty: 1, qtyUnit: 'g' }), /cannot be counted/);
});

test('Test 6, two batches of one fabric at two prices: both kept, stock is the sum, costs unchanged, the batch consumed is known', () => {
  const ev = [
    { id: 'e1', kind: 'purchase', material: 'organza-dusty-blue', batch: 'b1', qty: 10, price: 180, at: '2026-12-01', supplier: 'Made-up Textiles' },
    { id: 'e2', kind: 'purchase', material: 'organza-dusty-blue', batch: 'b2', qty: 5, price: 220, at: '2026-12-10' },
    { id: 'e3', kind: 'withdrawal', material: 'organza-dusty-blue', qty: 12, order: 'o1' }, // FIFO: 10 from b1, 2 from b2
    { id: 'e4', kind: 'withdrawal', material: 'organza-dusty-blue', batch: 'b2', qty: 1, order: 'o2' },
  ];
  const s = applyEvents(ev), st = stockOf(s, 'organza-dusty-blue');
  assert.equal(s.batches.size, 2); assert.equal(M.toJSON(st.qty), '2'); assert.equal(php(st.value), '₱440.00');
  assert.deepEqual(s.moves.filter((m) => m.kind === 'withdrawal').map((m) => `${m.batch}:${M.toJSON(m.qty)}`), ['b1:10', 'b2:2', 'b2:1']);
  assert.equal(php(s.batches.get('b1').price), '₱180.00', 'historical cost unchanged');
  assert.equal(php(orderCost(s, 'o1')), '₱2,240.00');
  assert.throws(() => applyEvents([{ id: 'x', kind: 'withdrawal', material: 'organza-dusty-blue', qty: 3 }], s), /Not enough in stock/);
  assert.throws(() => applyEvents([{ id: 'x', kind: 'purchase', material: 'm', batch: 'b1', qty: 1, price: 1 }], s), /already exists/);
});
test('Test 7, remnant: back into its batch, never new stock; wastage once; a replayed event counts once', () => {
  const s0 = applyEvents([{ id: 'p', kind: 'purchase', material: 'crepe', batch: 'c1', qty: 4, price: 300, at: '2026-12-01' }, { id: 'w', kind: 'withdrawal', material: 'crepe', batch: 'c1', qty: 3, order: 'o9' }]);
  const s1 = applyEvents([{ id: 'r', kind: 'remnant', batch: 'c1', qty: '0.5', order: 'o9' }, { id: 'r', kind: 'remnant', batch: 'c1', qty: '0.5', order: 'o9' }], s0);
  assert.equal(M.toJSON(stockOf(s1, 'crepe').qty), '3/2', 'replayed once');
  assert.equal([...s1.batches.values()].length, 1, 'no new purchase');
  assert.equal(php(orderCost(s1, 'o9')), '₱750.00', 'the remnant comes off the order');
  assert.throws(() => applyEvents([{ id: 'r2', kind: 'remnant', batch: 'c1', qty: 5 }], s1), /more than was bought/);
  const s2 = applyEvents([{ id: 'd', kind: 'wastage', batch: 'c1', qty: '0.25', reason: 'damaged', fromStock: true }, { id: 'd2', kind: 'wastage', batch: 'c1', qty: '0.25', reason: 'wastage', order: 'o9' }], s1);
  assert.equal(M.toJSON(stockOf(s2, 'crepe').qty), '5/4', 'damage in storage out of stock once; cutting wastage only recorded');
  assert.throws(() => applyEvents([{ id: 'd3', kind: 'wastage', batch: 'c1', qty: 9, fromStock: true }], s2), /more than was left on that day/);
  assert.throws(() => applyEvents([{ id: 'a', kind: 'adjustment', batch: 'c1', qty: 1 }], s2), /needs a note/);
  assert.equal(M.toJSON(stockOf(applyEvents([{ id: 'a', kind: 'adjustment', batch: 'c1', qty: '-0.25', note: 'recount' }], s2), 'crepe').qty), '1');
  assert.throws(() => applyEvents([{ id: 'x', kind: 'remnant', batch: 'nope', qty: 1 }], s2), /was not bought yet, or its purchase was cancelled/);
  assert.throws(() => applyEvents([{ id: 'x', kind: 'withdrawal', batch: 'nope', qty: 1 }], s2), /was not bought yet, or its purchase was cancelled/);
  assert.throws(() => applyEvents([{ id: 'x', kind: 'withdrawal', material: 'crepe', qty: 0 }], s2), /more than nothing/);
  assert.throws(() => applyEvents([{ id: 'x', kind: 'purchase', material: 'm', batch: 'z', qty: 0, price: 1 }], s2), /more than nothing/);
  assert.throws(() => applyEvents([{ id: 'x', kind: 'sale' }]), /Not a stock event/);
  assert.equal(php(valuation(s2)), '₱375.00');
  assert.deepEqual(lowStock(s2, [{ id: 'crepe', reorder: 2 }, { id: 'tulle', reorder: null }]).map((x) => x.material), ['crepe']);
});

test('money: exact, half up, PHP format, JSON round trip, guards', () => {
  assert.equal(php(M.mul(M.div(250, 36), 45)), '₱312.50');
  assert.equal(php(R('1234567.005')), '₱1,234,567.01'); assert.equal(php(R('-2.005')), '−₱2.01'); assert.equal(php(R('0.004')), '₱0.00');
  assert.equal(M.toJSON(R('1,250.50')), '2501/2'); assert.equal(M.toJSON(M.fromJSON('-7/3')), '-7/3'); assert.equal(M.toJSON(M.fromJSON('5')), '5');
  assert.equal(M.toJSON(M.round(R('19001.2549'))), '76005/4'); assert.equal(M.centavos(R('0.005')), 1n);
  assert.equal(M.fixed(R('2.5'), 0), '3'); assert.equal(M.fixed(R('-0.001')), '0.00'); assert.equal(M.fixed(R('-1.5'), 1), '-1.5');
  assert.equal(M.cmp(1, 2), -1); assert.equal(M.cmp(2, 1), 1); assert.equal(M.cmp(R('0.5'), M.div(1, 2)), 0);
  assert.equal(M.isNeg(R(-1)), true); assert.equal(M.toJSON(M.sub(1, R('0.25'))), '3/4'); assert.equal(M.toJSON(R(3n)), '3');
  assert.equal(M.toJSON(M.div(R(-1), R(-2))), '1/2'); assert.equal(M.toJSON(M.div(R(1), R(-2))), '-1/2'); assert.equal(M.toJSON(R('.5')), '1/2');
  assert.deepEqual(['1,250.50', '35 4/8', '3/4', '2½', ' 7⅝ ', '1,234,567', '', '0.125'].map((x) => M.toJSON(M.amount(x))), ['2501/2', '71/2', '3/4', '5/2', '61/8', '1234567', '0', '1/8'], 'as people write it');
  for (const bad of ['12,5', '1,50', '12,34,567', '1/0', '1/2/3', '4 5', 'about 5', ',']) assert.throws(() => M.amount(bad, 'Bust'), /Bust: type a number/, bad);
  assert.throws(() => M.amount('-3', 'Bust'), /Bust cannot be negative/);
  assert.throws(() => R(0.1), /decimal string/); assert.throws(() => R('abc'), /Not a number/); assert.throws(() => R('.'), /Not a number/);
  assert.throws(() => M.div(1, 0), /Division by zero/); assert.throws(() => M.fromJSON('1.5'), /Not an exact value/);
  assert.equal(M.ONE.n, 1n); assert.equal(M.toJSON(M.pct('12.5')), '1/8');
  assert.deepEqual([M.short(R('12.50')), M.short(R('3')), M.short(R('100')), M.short(M.div(1, 3), 4), M.short(R('0.004')), M.short(R('-2.10'))], ['12.5', '3', '100', '0.3333', '0', '-2.1'], 'no zeros at the end');
});
test('units: exact conversions; dimensions kept apart; purchase units', () => {
  assert.equal(M.toJSON(factor('yd', 'in')), '36'); assert.equal(M.toJSON(convert(254, 'cm', 'in')), '100'); assert.equal(M.toJSON(convert(1, 'm', 'cm')), '100');
  assert.equal(M.toJSON(convert(2, 'kg', 'g')), '2000'); assert.equal(M.toJSON(convert(3, 'spool', 'piece')), '3');
  assert.throws(() => factor('yd', 'g'), /cannot be counted/); assert.throws(() => factor('yd', 'furlong'), /Not a unit/);
  assert.throws(() => purchaseUnit({ qty: 0, unit: 'g' }), /more than zero/);
  assert.equal(M.toJSON(inPurchaseUnits(purchaseUnit({ unit: 'yd' }), 1, 'm')), '1250/1143'); // 1 m of a yard-priced fabric
  assert.equal(Object.keys(UNITS).length, 8);
});
test('units: an amount as people say it, and what it can be typed in, what it is used in first', () => {
  const beads = { unit: 'g', unitQty: '100' }, cloth = { unit: 'yd', unitQty: '1' }, zip = { unit: 'piece', unitQty: '1', size: '24' };
  assert.deepEqual([amountOf(beads, R('2.5')), amountOf(cloth, R(1)), amountOf(cloth, M.div(5, 4)), amountOf(zip, R(3)), amountOf(zip, R(1)), amountOf({ unit: 'spool' }, R(2))], ['250 g', '1 yd', '1.25 yd', '3 pieces', '1 piece', '2 spools']);
  assert.deepEqual([unitsFor(cloth), unitsFor(beads), unitsFor(zip), unitsFor({ ...zip, useUnit: 'in' }), unitsFor({ unit: 'm', useUnit: 'cm' })].map((l) => l.map(([u]) => u).join()), ['in,yd,cm,m', 'g,kg', 'piece,in,yd,cm,m', 'in,yd,cm,m,piece', 'cm,in,yd,m']);
  assert.equal(M.toJSON(inPurchaseUnits(unitOf(zip), 20, 'in')), '5/6'); assert.equal(M.toJSON(inPurchaseUnits(unitOf({ unit: 'yd' }), 45, 'in')), '5/4');
});
test('stock: two devices that used the same cloth offline do not stop the figures: what there was is used, and it is listed to check', () => {
  const buy = { id: 'p', kind: 'purchase', material: 'crepe', batch: 'c1', qty: 4, price: 300, at: '2026-12-01' };
  const s = replay([{ id: 'w2', kind: 'withdrawal', material: 'crepe', qty: 3, order: 'o2', at: '2026-12-03' }, { id: 'w1', kind: 'withdrawal', material: 'crepe', batch: 'c1', qty: 3, order: 'o1', at: '2026-12-02' }, buy,
    { id: 'r', kind: 'remnant', batch: 'nowhere', qty: 1, at: '2026-12-04' }, { id: 'w3', kind: 'withdrawal', material: 'crepe', qty: 1, order: 'o3', at: '2026-12-05' }]);
  assert.equal(M.fixed(stockOf(s, 'crepe').qty, 2), '0.00'); assert.equal(M.fixed(orderCost(s, 'o1'), 2), '900.00'); assert.equal(M.fixed(orderCost(s, 'o2'), 2), '300.00', 'what was left'); assert.equal(M.fixed(orderCost(s, 'o3'), 2), '0.00');
  assert.deepEqual(s.problems.map((x) => [x.event.id, x.message]), [['w2', 'Not enough in stock: 3.00 asked, 1.00 left.'], ['r', 'On that day it was not bought yet, or its purchase was cancelled.'], ['w3', 'Not enough in stock: 1.00 asked, 0.00 left.']]);
  assert.deepEqual(replay([]).problems, []); assert.equal(replay([buy, { ...buy, id: 'p2' }]).problems.length, 1);
  assert.equal(M.fixed(stockOf(replay([{ ...buy, at: '2026-12-01' }, { id: 'w', kind: 'withdrawal', material: 'crepe', qty: 1, at: '2026-12-01' }].reverse()), 'crepe').qty, 2), '3.00', 'bought and used on one day');
});
