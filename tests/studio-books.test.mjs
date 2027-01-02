// The atelier's books (story 11.2; spec studio-accounting): the journal from every record, what was voided taken back on its
// day, the ledger with a running balance, periods, receivables with their deposit, and stock equal to its value in the books.
// Made-up amounts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { php, R, toJSON, ZERO } from '../js/studio/money.js';
import * as L from '../js/studio/ledger.js';
import { journalFrom, stockCheck, receivables, totalOf, periodOf, PERIODS } from '../js/studio/books.js';
import { replay, valuation } from '../js/studio/inventory.js';

const money = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, php(v)]));
const buy = (id, at, qty, price, more = {}) => ({ id, kind: 'purchase', material: 'm1', batch: `b-${id}`, qty: String(qty), price: String(price), total: String(qty * price), at, supplier: 'Tela House', ...more });
const stock = [
  buy('s1', '2027-01-02', 10, 250), buy('s2', '2027-01-03', 4, 300, { method: 'account' }), buy('s3', '2027-01-03', 2, 100, { method: 'owner', material: 'm2' }),
  { id: 'w1', kind: 'withdrawal', material: 'm1', batch: 'b-s1', qty: '3', at: '2027-01-10', order: 'ORD-1', orderId: 'o1' },
  { id: 'r1', kind: 'remnant', material: 'm1', batch: 'b-s1', qty: '1', at: '2027-01-12', orderId: 'o1' },
  { id: 'c1', kind: 'wastage', material: 'm1', batch: 'b-s1', qty: '1', at: '2027-01-12', reason: 'wastage' }, // cutting waste: it was in the withdrawal
  { id: 'd1', kind: 'wastage', material: 'm1', batch: 'b-s1', qty: '1', at: '2027-01-15', reason: 'damaged', fromStock: true },
  { id: 'a1', kind: 'adjustment', material: 'm2', batch: 'b-s3', qty: '-1', at: '2027-01-16', note: 'counted' }, { id: 'a2', kind: 'adjustment', material: 'm2', batch: 'b-s3', qty: '1/2', at: '2027-01-17', note: 'found one half' },
];
const orders = [{ id: 'o1', number: 'ORD-1', date: '2027-01-08', price: '20000', due: '2027-02-10', schedule: [{ share: '50', amount: '10000' }], cost: { changes: [{ at: '2027-01-20', from: '18000', version: 'TDR-1-r1' }] } },
  { id: 'o2', number: 'ORD-2', date: '2027-01-09', price: '5000', due: '2027-01-20', schedule: null }, { id: 'o3', number: 'ORD-3', date: '2027-01-09', price: null }];
const data = { orders, stock, materials: [{ id: 'm1', name: 'Chiffon' }],
  payments: [{ id: 'p1', order: 'ORD-1', orderId: 'o1', amount: '10000', method: 'gcash', date: '2027-01-09' }, { id: 'p2', order: 'ORD-2', amount: '1000', method: 'setting-abc', date: '2027-01-10' }],
  expenses: [{ id: 'e1', category: 'rent', amount: '3000', method: 'cash', date: '2027-01-05', memo: 'January' }, { id: 'e2', category: 'wages', amount: '1500', method: 'cash', date: '2027-01-31', memo: '' }],
  payables: [{ id: 'y1', kind: 'bill', stock: 's2', supplier: 'Tela House', owed: '1200', date: '2027-01-03' }, { id: 'y2', kind: 'pay', bill: 'y1', amount: '500', method: 'bank', date: '2027-01-06' },
    { id: 'y3', kind: 'bill', supplier: 'Dye Works', ref: 'INV 7', category: 'other', owed: '800', date: '2027-01-07' }],
  journals: [{ id: 'j1', date: '2027-01-01', memo: 'Money the owner put in', lines: [{ account: 1000, debit: '50000' }, { account: 3000, credit: '50000' }] }] };

test('the journal from every record: balanced, on its day, stock equal to its value at batch cost', () => {
  const j = journalFrom(data), b = L.balances(j), t = L.trialBalance(j);
  assert.ok(t.balanced); assert.ok(L.balanceSheet(j).balanced);
  assert.equal(php(b[1100]), '₱14,000.00', '25,000 sold, 11,000 paid'); assert.equal(php(b[4000]), '₱25,000.00');
  assert.equal(php(b[1040]), '₱1,000.00', 'the owner\'s own payment method'); assert.equal(php(b[2000]), '₱1,500.00', 'supplier: 1,200 less 500, and a bill of 800');
  assert.equal(php(b[3000]), '₱50,200.00', 'put in, and materials owned before'); assert.equal(php(b[5100]), '₱1,500.00', 'wages');
  assert.equal(php(b[5000]), '₱500.00', 'three taken, one back'); assert.equal(php(b[5200]), '₱300.00', 'one damaged, a half corrected');
  const state = replay(stock.map((e) => ({ ...e, qty: { n: BigInt(e.qty.split('/')[0]), d: BigInt(e.qty.split('/')[1] ?? 1) }, ...(e.price ? { price: R(e.price) } : {}) }))), check = stockCheck(j, valuation(state));
  assert.equal(php(check.books), '₱3,100.00'); assert.equal(php(check.apart), '₱0.00');
  assert.deepEqual(j.filter((e) => /^change:/.test(e.id)).map((e) => [e.date, e.memo, php(e.lines[0].debit)]), [['2027-01-20', 'New price, order ORD-1 (TDR-1-r1)', '₱2,000.00']], 'a price that changed later is posted then');
  assert.match(j.find((e) => e.id === 'use:w1').memo, /^Chiffon, order ORD-1$/); assert.equal(j.find((e) => e.id === 'loss:a1').memo, 'Material: counted (counted)');
  assert.deepEqual(money(L.incomeStatement(j)), { sales: '₱25,000.00', cogs: '₱2,300.00', gross: '₱22,700.00', expenses: '₱3,800.00', net: '₱18,900.00' });
  assert.deepEqual(journalFrom({}), []); assert.equal(php(stockCheck([], ZERO).books), '₱0.00');
});
test('a voided record is taken back on the day it was voided; what is over does not change', () => {
  const before = journalFrom(data), gone = (list, id, voided, updated) => list.map((r) => (r.id === id ? { ...r, archived: true, voided, updated } : r));
  const j = journalFrom({ ...data, orders: gone(orders, 'o2', { at: '2027-02-03', why: 'the client moved away' }), payments: gone(data.payments, 'p2', { at: '2027-02-03' }), expenses: gone(data.expenses, 'e1', { at: '2027-01-01', why: 'typed twice' }),
    stock: gone(stock, 'w1', null, new Date(2027, 1, 4, 12).getTime()) });
  const jan = periodOf('month', '2027-01-20');
  assert.equal(php(L.incomeStatement(j, jan).sales), php(L.incomeStatement(before, jan).sales), 'January\'s sales stay');
  assert.equal(php(L.incomeStatement(j, periodOf('month', '2027-02-20')).sales), '−₱5,000.00', 'taken back in February');
  const back = j.find((e) => e.id === 'void:sale:o2'); assert.equal(back.memo, 'Cancelled: Sale, order ORD-2 (the client moved away)'); assert.equal(back.reverses, 'sale:o2');
  assert.equal(j.find((e) => e.id === 'void:exp:e1').date, '2027-01-05', 'never before the day it was recorded');
  assert.equal(j.find((e) => e.id === 'void:use:w1').date, '2027-02-04', 'from before 1.55: the day it was put away');
  assert.ok(L.trialBalance(j).balanced); assert.ok(!L.balances(j)[1040]?.n, 'the payment too');
  const f = L.cashFlow(j); assert.equal(php(f.inflow), '₱60,000.00', 'a voided payment is not money out'); assert.equal(php(f.outflow), '₱4,500.00');
  assert.equal(php(L.cashFlow(j, periodOf('month', '2027-02-20')).inflow), '−₱1,000.00');
});
test('a bill from before 1.55 did not say what it was for: posted as it was; stock that was used twice posts what there was', () => {
  const j = journalFrom({ payables: [{ id: 'y1', kind: 'bill', supplier: 'Old', owed: '100', date: '2026-01-01' }] });
  assert.deepEqual(j[0].lines.map((l) => l.account), [1200, 2000]);
  const both = [buy('s1', '2027-01-02', 2, 100), { id: 'w1', kind: 'withdrawal', material: 'm1', qty: '2', at: '2027-01-03', order: 'ORD-9' }, { id: 'w2', kind: 'withdrawal', material: 'm1', qty: '1', at: '2027-01-04' }];
  assert.deepEqual(journalFrom({ stock: both }).map((e) => e.id), ['buy:s1', 'use:w1']);
});
test('one account\'s ledger: opening, each line with the balance after it, closing', () => {
  const j = journalFrom(data), l = L.ledgerOf(j, 1100, { from: '2027-01-10', to: '2027-01-31' });
  assert.equal(php(l.opening), '₱13,000.00'); assert.deepEqual(l.rows.map((r) => [r.entry.date, php(r.debit), php(r.credit), php(r.balance)]), [['2027-01-10', '₱0.00', '₱1,000.00', '₱12,000.00'], ['2027-01-20', '₱2,000.00', '₱0.00', '₱14,000.00']]);
  assert.equal(php(l.closing), php(L.balances(j)[1100]));
  assert.equal(php(L.ledgerOf(j, 2000).closing), '₱1,500.00', 'a liability grows with credits'); assert.equal(L.ledgerOf(j, 6010).rows.length, 0);
  assert.equal(L.trialBalance(j, { to: '2027-01-01' }).debit.n, 50000n);
  assert.deepEqual(L.trialBalance(j, { to: '2027-01-01' }).rows.map((r) => [r.account, php(r.debit), php(r.credit)]), [['1000', '₱50,000.00', '₱0.00'], ['3000', '₱0.00', '₱50,000.00']], 'each account on its side');
  const over = L.trialBalance([{ date: '2027-01-02', lines: [{ account: '6010', debit: '300', credit: '0' }, { account: '1000', debit: '0', credit: '300' }] }]); // more paid than there was
  assert.deepEqual(over.rows.map((r) => [r.account, php(r.debit), php(r.credit)]), [['1000', '₱0.00', '₱300.00'], ['6010', '₱300.00', '₱0.00']], 'cash below zero stands on the other side'); assert.ok(over.balanced);
});
test('own entries balance and stay on known accounts; a price that goes down is posted the other way', () => {
  assert.throws(() => journalFrom({ journals: [{ id: 'j', date: '2027-01-01', lines: [{ account: 1000, debit: '5' }, { account: 3000, credit: '4' }] }] }), /balance/);
  const e = L.postPriceChange({ id: 'x', date: '2027-01-01', order: 'ORD-1', amount: R(-500) });
  assert.deepEqual(e.lines.map((l) => [l.account, php(l.debit), php(l.credit)]), [[4000, '₱500.00', '₱0.00'], [1100, '₱0.00', '₱500.00']]); assert.equal(e.memo, 'New price, order ORD-1');
  const free = journalFrom({ orders: [{ id: 'o', number: 'ORD-5', date: '2027-01-01', price: '0', cost: { changes: [{ at: '2027-01-02', from: '0' }] } }] });
  assert.deepEqual(free, [], 'nothing to post for a price of nothing');
  assert.deepEqual(L.postBill({ id: 'b', date: '2027-01-01', amount: R(5), category: 'none such' }).lines[0].account, 6900);
  assert.equal(L.postMaterialsUsed({ id: 'u', date: '2027-01-01', order: 'ORD-1', amount: R(5) }).memo, 'Materials, order ORD-1'); assert.equal(L.postMaterialsBack({ id: 'u', date: '2027-01-01', order: 'ORD-1', amount: R(5) }).memo, 'Remnant, order ORD-1');
});
test('receivables: what is left, what is late, whether the deposit is in', () => {
  const r = receivables(orders, data.payments, '2027-01-25');
  assert.equal(r.size, 2, 'an order without a price has none');
  assert.deepEqual([r.get('o1').status, php(r.get('o1').balance), r.get('o1').late, r.get('o1').deposit.paid, php(r.get('o1').deposit.amount)], ['partial', '₱10,000.00', false, true, '₱10,000.00']);
  assert.deepEqual([r.get('o2').status, r.get('o2').late, r.get('o2').deposit, r.get('o2').due], ['late', true, null, '2027-01-20']);
  const t = totalOf([...r.values()]); assert.deepEqual(money(t), { total: '₱25,000.00', paid: '₱11,000.00', balance: '₱14,000.00' });
  assert.equal(php(totalOf([{ owed: R(5), paid: R(1), balance: R(4) }]).total), '₱5.00');
  assert.equal(receivables([{ ...orders[1], due: '', price: '1000' }], data.payments, '2027-01-25').get('o2').status, 'paid');
});
test('periods: the first and last day of each', () => {
  const on = (k, d = '2027-02-15') => { const p = periodOf(k, d); return `${p.from}…${p.to}`; };
  assert.equal(on('month'), '2027-02-01…2027-02-28'); assert.equal(on('last-month', '2027-01-31'), '2026-12-01…2026-12-31');
  assert.equal(on('quarter'), '2027-01-01…2027-03-31'); assert.equal(on('last-quarter'), '2026-10-01…2026-12-31');
  assert.equal(on('year'), '2027-01-01…2027-12-31'); assert.equal(on('last-year'), '2026-01-01…2026-12-31'); assert.equal(on('month', '2028-02-10'), '2028-02-01…2028-02-29');
  assert.deepEqual(periodOf('all', '2027-02-15'), { from: '', to: '9999' }); assert.equal(PERIODS.length, 7);
});

test('a payment of last month put right this month: last month stays as it was, and this month has the difference; within a month it counts once', () => {
  const order = { id: 'o', number: 'ORD-1', date: '2026-12-01', price: '10000' }, pay = (id, amount, date, more = {}) => ({ id, orderId: 'o', order: 'ORD-1', amount, method: 'cash', date, ...more }), gone = (at) => ({ archived: true, voided: { at, why: 'Put right by a new entry' } });
  const month = (ps, m, es = []) => { const c = L.cashFlow(journalFrom({ orders: [order], payments: ps, expenses: es }), periodOf('month', `${m}-15`)); return `${toJSON(c.inflow)} ${toJSON(c.outflow)}`; };
  const twice = [pay('a', '5000', '2026-12-20', gone('2027-01-02')), pay('b', '6000', '2026-12-20', { replaces: 'a' })]; assert.equal(month(twice, '2026-12'), '5000 0'); assert.equal(month(twice, '2027-01'), '1000 0');
  // put right again in February: January has what it had
  const thrice = [twice[0], { ...twice[1], ...gone('2027-02-03') }, pay('c', '5500', '2026-12-20', { replaces: 'b' })]; assert.deepEqual(['2026-12', '2027-01', '2027-02'].map((m) => month(thrice, m)), ['5000 0', '1000 0', '-500 0']);
  // in the same month, and one whose day was wrong: at its own day, unless that is in a month that is over
  const same = [pay('a', '5000', '2027-01-05', gone('2027-01-09')), pay('b', '6000', '2027-01-06', { replaces: 'a' })]; assert.equal(month(same, '2027-01'), '6000 0'); assert.ok(journalFrom({ orders: [order], payments: same }).some((e) => e.id === 'pay:b' && e.date === '2027-01-06'));
  const back = [pay('a', '5000', '2027-01-05', gone('2027-01-09')), pay('b', '5000', '2026-12-30', { replaces: 'a' })]; assert.deepEqual([month(back, '2026-12'), month(back, '2027-01')], ['0 0', '5000 0']);
  // the one that was wrong deleted since: nothing of it is in the books, and the other is at its own day
  assert.equal(month([twice[1]], '2026-12'), '6000 0');
  const spent = [{ id: 'x', amount: '300', category: 'rent', method: 'cash', date: '2026-12-10', ...gone('2027-01-02') }, { id: 'y', amount: '350', category: 'rent', method: 'cash', date: '2026-12-10', replaces: 'x' }]; assert.deepEqual([month([], '2026-12', spent), month([], '2027-01', spent)], ['0 300', '0 50']);
});
