// Studio reports and growth (story 11.0 §1J, §2, Phase 4): actual costing, monthly figures, best sellers, most-used
// fabrics, repeat clients, production, supplier comparison, client history, campaigns, CSV. Made-up business only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { php, R, fixed } from '../js/studio/money.js';
import { applyEvents } from '../js/studio/inventory.js';
import * as L from '../js/studio/ledger.js';
import * as Rp from '../js/studio/reports.js';

const ev = [
  { id: 'p1', kind: 'purchase', material: 'chiffon', batch: 'b1', qty: '10', price: '250', at: '2027-01-02', supplier: 'Made-up Textiles' },
  { id: 'p2', kind: 'purchase', material: 'chiffon', batch: 'b2', qty: '5', price: '280', at: '2027-02-02', supplier: 'Made-up Fabrics' },
  { id: 'p3', kind: 'purchase', material: 'satin', batch: 'b3', qty: '4', price: '600', at: '2027-01-05', supplier: 'Made-up Textiles' },
  { id: 'w1', kind: 'withdrawal', material: 'chiffon', qty: '3', order: 'o1', at: '2027-01-10' },
  { id: 'r1', kind: 'remnant', batch: 'b1', qty: '0.5', order: 'o1', at: '2027-01-20' },
  { id: 'w2', kind: 'withdrawal', material: 'satin', qty: '1', order: 'o2', at: '2027-02-10' },
];
const state = applyEvents(ev), mats = [{ id: 'chiffon', name: 'Chiffon', unit: 'yd' }, { id: 'satin', name: 'Duchess satin', unit: 'yd' }, { id: 'lace', name: 'Lace', unit: 'yd' }];
const orders = [{ id: 'o1', number: 'ORD-1', client: 'c1', garment: 'Evening gown', price: '13105.47', date: '2027-01-08', stage: 'Delivered', deliveredAt: '2027-02-07' },
  { id: 'o2', number: 'ORD-2', client: 'c1', garment: 'evening gown', price: '9000', date: '2027-02-01', stage: 'Fitting' },
  { id: 'o3', number: 'ORD-3', client: 'c2', garment: '', price: '5000', date: '2027-02-15', stage: 'Fitting' }];

test('actual costing: materials used net of remnants and labor logged, against the price; and the estimate', () => {
  const a = Rp.actualCost({ order: orders[0], state, labor: [{ hours: '34', rate: '250' }, { hours: '2', rate: '300' }], estimate: '9700' });
  assert.equal(php(a.material), '₱625.00'); assert.equal(php(a.labor), '₱9,100.00'); assert.equal(php(a.total), '₱9,725.00');
  assert.equal(php(a.profit), '₱3,380.47'); assert.equal(fixed(a.margin, 4), '0.2579'); assert.equal(php(a.diff), '₱25.00');
  const z = Rp.actualCost({ order: { id: 'x', number: 'X', price: '0' }, state });
  assert.equal(z.margin, null); assert.equal(z.diff, undefined);
  const all = Rp.actualCost({ order: orders[0], state, labor: [{ hours: '10', rate: '250' }], overhead: '20', extras: ['100', '50.50'] });
  assert.deepEqual([all.material, all.labor, all.overhead, all.extra, all.total].map(php), ['₱625.00', '₱2,500.00', '₱500.00', '₱150.50', '₱3,775.50'], 'overhead on the labor logged, and the order\'s own expenses');
});
test('monthly, best sellers, most used, repeat clients, production', () => {
  const m = Rp.monthly({ orders, payments: [{ date: '2027-01-09', amount: '6552.74' }], expenses: [{ date: '2027-02-01', amount: '8000' }] });
  assert.deepEqual(m.map((x) => [x.month, php(x.sales), php(x.received), php(x.expenses), php(x.net)]), [['2027-01', '₱13,105.47', '₱6,552.74', '₱0.00', '₱6,552.74'], ['2027-02', '₱14,000.00', '₱0.00', '₱8,000.00', '−₱8,000.00']]);
  assert.deepEqual(Rp.monthly({}), []);
  const b = Rp.bestSellers(orders); assert.equal(b[0].name, 'Evening gown'); assert.equal(b[0].count, 2); assert.equal(b[1].name, 'Custom garment');
  const u = Rp.mostUsed(state, mats); assert.deepEqual(u.map((x) => [x.name, fixed(x.qty, 2), php(x.cost)]), [['Chiffon', '2.50', '₱625.00'], ['Duchess satin', '1.00', '₱600.00']]);
  const r = Rp.repeatRate(orders); assert.equal(r.clients, 2); assert.equal(r.repeat, 1); assert.equal(fixed(r.rate, 2), '0.50'); assert.equal(Rp.repeatRate([]).rate, null);
  const p = Rp.production(orders, ['Fitting', 'Delivered']); assert.equal(p.active, 2); assert.equal(p.delivered, 1); assert.equal(p.avgDays, 30); assert.equal(p.byStage[0].count, 2);
  assert.equal(Rp.production([], ['Delivered']).avgDays, null);
});
test('suppliers side by side, client history, campaigns', () => {
  const purchases = ev.filter((e) => e.kind === 'purchase').map((e) => ({ ...e, total: String(Number(e.qty) * Number(e.price)) }));
  const s = Rp.supplierComparison({ purchases, materials: mats, suppliers: [{ id: 's1', name: 'Made-up Textiles', rating: 4, notes: 'reliable', contact: '0917' }, { id: 's9', name: 'Made-up New' }] });
  assert.deepEqual(s.map((x) => [x.name, x.purchases, php(x.spent)]), [['Made-up Textiles', 2, '₱4,900.00'], ['Made-up Fabrics', 1, '₱1,400.00'], ['Made-up New', 0, '₱0.00']]);
  assert.equal(s[0].rating, 4); assert.equal(s[0].prices.length, 2); assert.equal(php(s[1].prices[0].price), '₱280.00'); assert.equal(s[2].last, null); assert.equal(s[1].id, null);
  const h = Rp.clientHistory({ id: 'c1', colours: 'blush', dates: 'birthday 3 May' }, { orders, designs: [{ client: 'c1' }, { client: 'c2' }], measurements: [{ client: 'c1' }] });
  assert.equal(h.orders.length, 2); assert.equal(h.designs.length, 1); assert.equal(php(h.spent), '₱22,105.47'); assert.ok(h.repeat); assert.equal(h.colours, 'blush');
  assert.equal(Rp.clientHistory({ id: 'c3' }, {}).dates, '');
  assert.deepEqual(Rp.campaignResults([{ id: 'k1', name: 'Bridal fair' }], [{ campaign: 'k1', status: 'won' }, { campaign: 'k1', status: 'new' }, { campaign: 'k2' }]), [{ id: 'k1', name: 'Bridal fair', inquiries: 2, won: 1 }]);
});
test('CSV: quoting, and the journal for an accountant with exact two-place amounts', () => {
  assert.equal(Rp.csv([['a', 'b,c', 'say "hi"', null], ['x\ny']]), 'a,"b,c","say ""hi""",\r\n"x\ny"');
  assert.equal(Rp.csv([['=HYPERLINK(1)', '+1', '@x', '-12.50', -3]]), "'=HYPERLINK(1),'+1,'@x,-12.50,-3", 'no formulas');
  const j = [L.postSale({ id: 'o1', date: '2027-01-08', order: 'ORD-1', amount: R('13105.47') }), L.postPayment({ id: 'p1', date: '2027-01-09', order: 'ORD-1', amount: { n: 20n, d: 3n }, method: 'gcash' })];
  const text = Rp.journalCsv(j, L.CHART);
  assert.ok(text.startsWith('date,entry,account,account name,debit,credit,memo'));
  assert.ok(text.includes('2027-01-08,sale:o1,1100,Accounts receivable,13105.47,,"Sale, order ORD-1"'));
  assert.ok(text.includes('1020,GCash,6.67,,'), 'rounded half up to centavos');
  assert.ok(Rp.journalCsv([{ date: 'd', id: 'i', memo: '', lines: [{ account: 9999, debit: { n: -1n, d: 200n }, credit: null }] }], L.CHART).includes('9999,,-0.01,,'));
});
test('profitability by garment type, payables with status, expenses by category', () => {
  const p = Rp.profitability(orders, (order) => Rp.actualCost({ order, state, labor: order.id === 'o1' ? [{ hours: '10', rate: '250' }] : [] }));
  assert.deepEqual(p.map((x) => [x.name, x.orders, php(x.sales), php(x.cost), php(x.profit)]), [['Evening gown', 2, '₱22,105.47', '₱3,725.00', '₱18,380.47'], ['Custom garment', 1, '₱5,000.00', '₱0.00', '₱5,000.00']]);
  const bills = [{ id: 'b1', supplier: 'Made-up Textiles', ref: 'INV-1', owed: '5000', due: '2027-02-01' }, { id: 'b2', supplier: 'Made-up Fabrics', owed: '1000', due: '2027-03-01' }, { id: 'b3', supplier: 'X', owed: '200' }, { id: 'b4', supplier: 'Y', owed: '300', due: '2027-03-01' }];
  const ap = Rp.payables(bills, [{ bill: 'b1', amount: '2000' }, { bill: 'b3', amount: '200' }, { bill: 'b4', amount: '100' }], '2027-02-15');
  assert.deepEqual(ap.map((x) => [x.id, php(x.balance), x.status]), [['b1', '₱3,000.00', 'overdue'], ['b2', '₱1,000.00', 'unpaid'], ['b3', '₱0.00', 'paid'], ['b4', '₱200.00', 'partial']]);
  assert.equal(ap[1].ref, ''); assert.equal(ap[2].due, '');
  assert.deepEqual(Rp.expensesBy([{ category: 'rent', amount: '8000' }, { amount: '50' }, { category: 'rent', amount: '1' }]).map((x) => [x.category, php(x.amount)]), [['rent', '₱8,001.00'], ['other', '₱50.00']]);
});
