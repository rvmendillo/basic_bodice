// Payments on the records (story 11.3; spec studio-accounting): the agreed price in whole centavos, what an order owes, the
// books made from it, and the amounts that may be recorded. Made-up business only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey } from '../js/studio/store.js';
import { readAll } from '../js/studio/records.js';
import { stockCheck } from '../js/studio/books.js';
import { paidAmount } from '../js/studio/kit.js';
import * as L from '../js/studio/ledger.js';
import { php, R, toJSON, fromJSON } from '../js/studio/money.js';

test('an old order with a fraction of a centavo in its price: shown, owed and booked in whole centavos, its record as it was; one at ₱0 is no entry', async () => {
  const st = openStore({ backend: memoryBackend(), keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  const make = async (number, price) => { const o = await st.create('order', { number, clientName: 'Made-up Ana', date: '2026-12-01', stage: 'Fitting' }); if (price) await st.create('costing', { kind: 'order', order: number, orderId: o.id, price, schedule: [{ share: '100', amount: price }] }); return o; };
  const old = await make('ORD-1', '29515/36'), none = await make('ORD-2', null), free = await make('ORD-3', '0/1'), pay = (o, amount, date) => st.create('payment', { order: o.number, orderId: o.id, amount: toJSON(R(amount)), method: 'gcash', date });
  const before = await readAll(st); assert.equal(before.orders().find((o) => o.id === old.id).price, '40993/50'); assert.equal(before.all('costing').find((c) => c.orderId === old.id).price, '29515/36', 'not rewritten');
  assert.deepEqual([before.owed().has(none.id), before.owed().get(old.id).status, before.owed().get(free.id).status], [false, 'unpaid', 'paid'], 'an order without a price owes nothing that is known');
  await pay(old, '400', '2026-12-30'); await pay(old, '419.86', '2026-12-05');
  const D = await readAll(st), r = D.owed().get(old.id), books = D.journal();
  assert.deepEqual([php(r.total), php(r.paid), php(r.balance), r.status, r.deposit.paid], ['₱819.86', '₱819.86', '₱0.00', 'paid', true]);
  assert.deepEqual([books.length, L.trialBalance(books).balanced, php(L.balances(books)[1100])], [3, true, '₱0.00'], 'the sale and two payments');
});
test('an amount that changes hands: a number, more than nothing, in whole centavos', () => {
  const typed = (amount) => paidAmount({ amount });
  assert.equal(toJSON(typed('1,250.505')), '125051/100'); assert.equal(toJSON(typed('0.005')), '1/100');
  for (const [t, why] of [['', /Type the amount/], ['0', /Type the amount/], ['0.004', /Type the amount/], ['-5', /cannot be negative/], ['ten', /type a number/]]) assert.throws(() => typed(t), why);
});
test('the stock in the books is whole centavos for each entry: half a centavo each is not apart, more is', () => {
  const bought = (id, amount) => L.postPurchase({ id, date: '2026-12-01', amount, method: 'cash' }), cost = fromJSON('100/3');
  assert.equal(php(stockCheck([bought('a', cost), bought('b', cost)], R('66.67')).apart), '₱0.00', '₱66.66 in the books, ₱66.67 at cost');
  assert.equal(php(stockCheck([bought('a', cost)], R('34')).apart), '−₱0.67');
});
