// Payments on the store (story 11.3; spec studio-accounting): the agreed price in whole centavos, what an order owes, the
// amounts that may be recorded. Made-up business only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openStore, memoryBackend, newScopeKey } from '../js/studio/store.js';
import { priced, receivables, paidAmount } from '../js/studio/kit.js';
import { php, R, toJSON } from '../js/studio/money.js';

test('an old order with a fraction of a centavo in its price: shown and owed in whole centavos, its record as it was', async () => {
  const st = openStore({ backend: memoryBackend(), keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  const make = async (number, price) => { const o = await st.create('order', { number, clientName: 'Made-up Ana' }); if (price) await st.create('costing', { kind: 'order', order: number, orderId: o.id, price, schedule: [] }); return o; };
  const old = await make('ORD-1', '29515/36'), none = await make('ORD-2', null), pay = (o, amount, date) => st.create('payment', { order: o.number, orderId: o.id, amount: toJSON(R(amount)), method: 'gcash', date });
  const now = async () => receivables(st, await priced(st, await st.list('order')));
  assert.equal((await priced(st, [old]))[0].price, '40993/50'); assert.equal((await st.list('costing'))[0].price, '29515/36', 'not rewritten');
  assert.deepEqual([(await now()).has(none.id), (await now()).get(old.id).status], [false, 'unpaid'], 'an order without a price owes nothing that is known');
  await pay(old, '400', '2026-12-30'); await pay(old, '419.86', '2026-12-05');
  const r = (await now()).get(old.id);
  assert.deepEqual([php(r.total), php(r.paid), php(r.balance), r.status, r.pays.map((p) => p.date).join()], ['₱819.86', '₱819.86', '₱0.00', 'paid', '2026-12-05,2026-12-30']);
});
test('an amount that changes hands: a number, more than nothing, in whole centavos', () => {
  assert.equal(toJSON(paidAmount('1,250.505')), '125051/100'); assert.equal(toJSON(paidAmount('0.005')), '1/100');
  for (const [typed, why] of [['', /Type the amount/], ['0', /Type the amount/], ['0.004', /Type the amount/], ['-5', /cannot be negative/], ['ten', /type a number/]]) assert.throws(() => paidAmount(typed), why);
});
