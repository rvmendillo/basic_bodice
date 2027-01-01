// Double-entry accounting (spec studio-accounting): balanced entries, a payment posts cash/AR, the reports derive from
// the journal, a replayed event posts once, partial payments. Made-up business only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { php, R, cmp, fromJSON, ZERO } from '../js/studio/money.js';
import { materialLine, priceMethods, DEFAULTS } from '../js/studio/costing.js';
import { purchaseUnit } from '../js/studio/units.js';
import * as L from '../js/studio/ledger.js';

test('entries balance, on known accounts, with positive amounts', () => {
  assert.throws(() => L.entry({ id: 'x', date: '2026-12-01', lines: [{ account: 1000, debit: 10 }, { account: 4000, credit: 9 }] }), /must balance/);
  assert.throws(() => L.entry({ id: 'x', date: '2026-12-01', lines: [{ account: 9999, debit: 1 }, { account: 4000, credit: 1 }] }), /Not an account/);
  assert.throws(() => L.entry({ id: 'x', date: '2026-12-01', lines: [{ account: 1000, debit: -1 }, { account: 4000, credit: -1 }] }), /positive/);
  assert.throws(() => L.entry({ id: 'x', date: '2026-12-01', lines: [{ account: 1000 }, { account: 4000 }] }), /move something/);
  assert.throws(() => L.entry({ date: '2026-12-01', lines: [] }), /needs an id/);
});
test('a payment debits cash (or its channel) and credits AR by the same amount; trial balance stays balanced', () => {
  const e = L.postPayment({ id: 'p1', date: '2026-12-05', order: 'o1', amount: '9500.63', method: 'gcash' });
  assert.deepEqual(e.lines.map((l) => [l.account, php(l.debit), php(l.credit)]), [[1020, '₱9,500.63', '₱0.00'], [1100, '₱0.00', '₱9,500.63']]);
  assert.ok(L.trialBalance([e]).balanced);
  assert.equal(L.postPayment({ id: 'p2', date: '2026-12-05', order: 'o1', amount: 1, method: 'barter' }).lines[0].account, 1040, 'an owner-added method');
  assert.equal(L.postPayment({ id: 'p3', date: '2026-12-05', order: 'o1', amount: 1, deposit: true }).lines[1].account, 2100);
});
test('an order from deposit to delivery: statements from the journal; replayed events post once', () => {
  const j = [
    L.postPurchase({ id: 'b1', date: '2026-12-01', amount: '5040', supplier: 'Made-up Textiles' }),
    L.postPayable({ id: 'b1', date: '2026-12-02', amount: '5040', method: 'bank' }),
    L.postPayment({ id: 'd1', date: '2026-12-03', order: 'o1', amount: '9500.63', method: 'cash', deposit: true }),
    L.postMaterialsUsed({ id: 'u1', date: '2026-12-10', order: 'o1', amount: '5040' }),
    L.postSale({ id: 'o1', date: '2026-12-20', order: 'o1', amount: '19001.25' }),
    L.postDepositApplied({ id: 'o1', date: '2026-12-20', order: 'o1', amount: '9500.63' }),
    L.postPayment({ id: 'f1', date: '2026-12-20', order: 'o1', amount: '9500.62', method: 'maya' }),
    L.postExpense({ id: 'r1', date: '2026-12-15', amount: '8000', category: 'rent', method: 'bank', memo: 'December rent' }),
    L.postExpense({ id: 'r9', date: '2026-12-16', amount: '50', category: 'snacks', method: 'cash' }),
  ];
  const replayed = [...j, j[2], j[6]];
  assert.equal(L.journal(replayed).length, j.length, 'each event once');
  assert.ok(L.trialBalance(replayed).balanced);
  const is = L.incomeStatement(replayed, { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual([is.sales, is.cogs, is.gross, is.expenses, is.net].map(php), ['₱19,001.25', '₱5,040.00', '₱13,961.25', '₱8,050.00', '₱5,911.25']);
  const bs = L.balanceSheet(replayed);
  assert.ok(bs.balanced); assert.equal(php(bs.liabilities), '₱0.00', 'deposits applied, supplier paid');
  const cf = L.cashFlow(replayed, { from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual([cf.inflow, cf.outflow, cf.net].map(php), ['₱19,001.25', '₱13,090.00', '₱5,911.25']);
  assert.equal(php(L.balances(replayed)[1100] ?? R(0)), '₱0.00', 'nothing left to collect');
  assert.equal(php(L.cashFlow(replayed, { from: '2027-01-01' }).net), '₱0.00');
  assert.equal(Object.keys(L.balances(replayed, { to: '2026-12-01' })).length, 2);
  assert.equal(L.postPurchase({ id: 'b2', date: '2026-12-01', amount: 1, method: 'cash' }).lines[1].account, 1000);
  assert.equal(L.postPurchase({ id: 'b3', date: '2026-12-01', amount: 1, method: 'iou' }).lines[1].account, 1040);
  assert.equal(L.postPayable({ id: 'b4', date: '2026-12-01', amount: 1, method: 'iou' }).lines[1].account, 1040);
  assert.equal(L.postExpense({ id: 'x', date: '2026-12-01', amount: 1, method: 'iou' }).lines[1].account, 1040);
});
test('receivable status and the 50/30/20 plan to the centavo', () => {
  const r = L.receivable({ total: '19001.25', payments: [{ amount: '9500.63' }] });
  assert.deepEqual([php(r.paid), php(r.balance), r.status], ['₱9,500.63', '₱9,500.62', 'partial']);
  assert.equal(L.receivable({ total: 100, payments: [] }).status, 'unpaid'); assert.equal(L.receivable({ total: 100, payments: [{ amount: 100 }] }).status, 'paid');
  assert.deepEqual(L.paymentPlan('19001.25').map(php), ['₱9,500.63', '₱5,700.38', '₱3,800.24']);
  assert.deepEqual(L.paymentPlan(100, ['60', '40']).map(php), ['₱60.00', '₱40.00']);
  assert.ok(L.ACCOUNTANT_NOTE.includes('Philippine accountant')); assert.ok(L.BIR_NOTE.includes('BIR'));
});
test('every price the costing gives is paid by the amount shown, at once or in the three parts of the plan (1.54.1)', () => {
  const shown = (a) => R(php(a).replace(/[₱,]/g, '')); // what the client sees, and pays
  let prices = 0, short = 0;
  for (let cloth = 100; cloth <= 900; cloth += 37) for (let hours = 1; hours <= 40; hours += 3) for (const inches of ['45', '61', '100']) {
    const { cost } = materialLine({ price: cloth, unit: purchaseUnit({ qty: '1', unit: 'yd' }), qty: inches, qtyUnit: 'in', whole: false, markup: '0' });
    for (const { price } of priceMethods({ material: cost, labor: hours * 250, other: ZERO, settings: DEFAULTS })) {
      prices++; if (cmp(shown(price), price) < 0) short++;
      for (const paying of [[price], L.paymentPlan(price)]) {
        const r = L.receivable({ total: price, payments: paying.map((amount) => ({ amount: shown(amount) })) });
        assert.deepEqual([r.status, r.balance.n, php(r.total)], ['paid', 0n, php(price)], php(price));
      }
    }
  }
  assert.deepEqual([prices, short], [2772, 1106], 'of these prices, this many lie above the amount shown: before, they were never paid');
});
test('what is posted is whole centavos on both sides; nothing owed is paid, whatever came in', () => {
  const e = L.postSale({ id: 'o1', date: '2026-12-20', order: 'o1', amount: fromJSON('29515/36') });
  assert.deepEqual(e.lines.map((l) => [l.debit, l.credit].map((x) => `${x.n}/${x.d}`)), [['40993/50', '0/1'], ['0/1', '40993/50']]); // ₱819.86
  assert.equal(L.receivable({ total: 0, payments: [] }).status, 'paid'); assert.equal(L.receivable({ total: 10, payments: [{ amount: 11 }] }).status, 'paid');
  assert.equal(php(L.receivable({ total: 10, payments: [{ amount: 11 }] }).balance), '−₱1.00');
  assert.equal(L.receivable({ total: 10, payments: [{ amount: '9.99' }] }).status, 'partial');
});
