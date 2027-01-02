// Everything out of the Studio, and messages to a client (story 11.2; G3, G5; specs studio-data, studio-growth): each table as
// CSV with its headings, all of them in one .zip any computer opens, every record with its history as JSON, nothing about
// money for a role without it; one reading of all records for the screens. Made-up people and amounts only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore, memoryBackend, newScopeKey, TYPES } from '../js/studio/store.js';
import { php, R, toJSON } from '../js/studio/money.js';
import * as X from '../js/studio/export.js';
import * as M from '../js/studio/message.js';
import { readAll, movePrices, DEFAULT_STAGES } from '../js/studio/records.js';
import { photosOf, photoField } from '../js/studio/photos.js';
import { MEASURES, measureName } from '../js/studio/measures.js';
import { MORE } from '../js/measures.js';
import * as V from '../js/studio/versions.js';

const day = '2027-02-20';
/** A small made-up business with one of everything. */
async function business() {
  const keys = { studio: await newScopeKey(), finance: await newScopeKey() }, backend = memoryBackend(), st = openStore({ backend, keys });
  const c = await st.create('client', { name: 'Made-up Client', phone: '0900 000 0000', notes: '=HYPERLINK("x")', created: '2027-01-01' });
  await st.create('measurement', { client: c.id, date: '2027-01-02', unit: 'in', values: { bust: '36', waist: '57/2', 'custom:Bicep': '12' }, orderId: 'gone' });
  const m = await st.create('material', { name: 'Chiffon', category: 'Chiffon', colour: 'Ivory', unit: 'yd', unitQty: '1', reorder: '2' });
  await st.create('supplier', { name: 'Tela House', contact: 'tela@example.com', address: 'Made-up Street 1', rating: 4 });
  const buy = await st.create('stock', { kind: 'purchase', material: m.id, batch: 'b1', qty: '10', price: '250', total: '2500', at: '2027-01-02', supplier: 'Tela House', lot: 'L1', location: 'Shelf 2' });
  await st.create('design', { name: 'Column gown', category: 'Evening gowns', client: c.id, silhouette: 'Column', date: '2027-01-03' });
  const q = await V.createQuote(st, [], { client: c, garment: 'Evening gown', price: R(27171), method: 'x2.5', inputs: { material: '625/2', labor: '100', hours: '1' }, date: '2027-01-05' });
  const vs = V.versionsOf(q, []); await V.mark(st, q, vs[0], 'sent', '2027-01-06');
  const o = await V.makeOrder(st, q, vs[0], { date: '2027-01-08', stage: 'Fitting' });
  await st.update(o.id, { due: '2027-02-10', assigned: 'Made-up Seamstress' });
  const use = await st.create('stock', { kind: 'withdrawal', material: m.id, batch: 'b1', qty: '3', at: '2027-01-10', order: o.number, orderId: o.id });
  await st.create('fitting', { order: o.number, orderId: o.id, date: '2027-01-20', notes: 'a little wide', changes: 'take in', next: '2027-02-01', nextTime: '14:30' });
  await st.create('qc', { orderId: o.id, date: '2027-02-09', items: { fit: true, seams: false }, passed: false, notes: '' });
  await st.create('costing', { kind: 'labor', orderId: o.id, activity: 'construction', hours: '3/2', rate: '250', date: '2027-01-11' });
  await st.create('costing', { kind: 'sheet', name: 'First idea', client: c.id, material: '625/2', laborCost: '100', other: '0', date: '2027-01-04' });
  await st.create('payment', { order: o.number, orderId: o.id, amount: toJSON(R(10000)), method: 'gcash', ref: 'REF 1', date: '2027-01-09' });
  const wrong = await st.create('payment', { order: o.number, orderId: o.id, amount: '500', method: 'cash', date: '2027-01-09' }); await st.archive(wrong.id, { voided: { at: '2027-01-10', why: 'typed twice' } });
  await st.create('expense', { category: 'rent', amount: '3000', method: 'cash', memo: 'January', date: '2027-01-05' });
  const bill = await st.create('payable', { kind: 'bill', supplier: 'Dye Works', ref: 'INV 7', owed: '800', due: '2027-01-30', category: 'other', date: '2027-01-07' }); await st.create('payable', { kind: 'pay', bill: bill.id, amount: '300', method: 'cash', date: '2027-01-08' });
  const camp = await st.create('campaign', { name: 'Bridal fair', channel: 'Facebook', notes: 'ten percent', start: '2027-01-01' });
  await st.create('post', { date: '2027-01-15', channel: 'Instagram', text: 'New gowns', campaign: camp.id, status: 'ready' }); await st.create('inquiry', { name: 'Someone', contact: 'x', message: 'a gown', campaign: camp.id, status: 'new', date: '2027-01-16' });
  await st.create('document', { of: buy.id, name: 'receipt.pdf', mime: 'application/pdf', url: 'data:application/pdf;base64,AAAA' });
  return { st, backend, keys, c, m, q, o, use };
}
const parse = (text) => text.split('\r\n').map((l) => l.split(','));

test('one reading of everything: orders with their price, stock, what is owed, the journal', async () => {
  const { st, o, m, q } = await business(), D = await readAll(st, { day });
  assert.equal(D.day, day); assert.equal(D.get(o.id).number, 'ORD-2027-001'); assert.equal(D.get('none'), null); assert.equal(D.orders()[0].price, '27171'); assert.equal(D.orders()[0].schedule.length, 3);
  assert.deepEqual([D.of('fitting', o.id).length, D.of('payment', o.id).length, D.all('payment').length], [1, 1, 2]);
  assert.equal(php(D.owed().get(o.id).balance), '₱17,171.00'); assert.equal(D.owed().get(o.id).late, true); assert.equal(D.owed(), D.owed(), 'made once');
  assert.equal(D.state().batches.get('b1').left.n, 7n); assert.equal(D.moves()[1].order, o.id); assert.deepEqual(D.stages(), DEFAULT_STAGES); assert.equal(D.versions(D.get(q.id))[0].status, 'sent');
  assert.equal(D.rates().length, 10); assert.equal(D.pricing().profit, '25'); assert.equal(D.methods().length, 5); assert.equal(D.allMethods().length, 5); assert.deepEqual(D.material(m.id), { markup: null, price: null }); assert.equal(D.allOrders().length, 1);
  await st.create('config', { key: 'stages', list: ['Cut', 'Delivered'] }); assert.deepEqual((await readAll(st)).stages(), ['Cut', 'Delivered']);
});
test('an order: whether it is being made, its next appointment, and what it cost against its price', async () => {
  const { st, o, q } = await business(); let D = await readAll(st, { day });
  assert.equal(D.active().length, 1); assert.equal(D.nextFitting(o.id).nextTime, '14:30'); assert.equal(D.nextFitting('none'), null);
  const c = D.costOf(D.orders()[0]); // 3 of 10 yards at 250; 1.5 hours at 250 and the usual overhead on it; quoted at 312.50, 100 and 10%
  assert.deepEqual([c.material, c.labor, c.overhead, c.extra, c.total, c.estimate].map(php), ['₱750.00', '₱375.00', '₱37.50', '₱0.00', '₱1,162.50', '₱422.50']);
  await st.create('fitting', { orderId: o.id, date: '2027-02-01', notes: 'as arranged' }); await st.create('expense', { category: 'transportation', amount: '80', method: 'cash', orderId: o.id, date: '2027-02-02' });
  await st.save('version', `${q.id}.0`, { quotation: q.id, rev: 0, inputs: { material: '200', labor: '100', overhead: '20', other: '30' } });
  D = await readAll(st, { day }); assert.equal(D.nextFitting(o.id), null, 'it took place');
  const later = D.costOf(D.orders()[0]); assert.deepEqual([later.overhead, later.extra, later.estimate].map(php), ['₱75.00', '₱80.00', '₱350.00'], 'the overhead and the figures of the version it was made from');
  await st.update(o.id, { stage: 'Delivered', quotationId: 'gone', quotation: 'TDR-1' }); D = await readAll(st, { day });
  assert.equal(D.active().length, 0); assert.equal(D.costOf(D.orders()[0]).estimate, undefined, 'its quotation is not there'); assert.equal(D.costOf({ id: 'x', price: null }).margin, null);
});
test('a purchase and its supplier: by their record, or by a name they had; the newest first', async () => {
  const { st, m } = await business(), s = (await st.list('supplier'))[0];
  await st.update(s.id, { name: 'Tela & Co', aka: ['Tela House'] });
  await st.create('stock', { kind: 'purchase', material: m.id, batch: 'b2', qty: '1', price: '260', at: '2027-02-02', supplier: 'Market stall' }); await st.create('stock', { kind: 'purchase', material: m.id, batch: 'b3', qty: '1', price: '270', at: '2027-02-02', supplierId: s.id, supplier: 'x' }); await st.create('stock', { kind: 'purchase', material: m.id, batch: 'b4', qty: '1', price: '1', at: '2027-01-01' });
  const D = await readAll(st, { day });
  assert.deepEqual(D.purchases().map((p) => [p.batch, p.supplier, p.supplierId === s.id]).sort((a, b) => a[0].localeCompare(b[0])), [['b1', 'Tela & Co', true], ['b2', 'Market stall', false], ['b3', 'Tela & Co', true], ['b4', undefined, false]]);
  assert.deepEqual(D.purchases().map((p) => p.at), ['2027-02-02', '2027-02-02', '2027-01-02', '2027-01-01']); assert.equal(D.supplierOf({}), null);
});
test('an order from before 1.50 has its price moved out of it, once', async () => {
  const st = openStore({ backend: memoryBackend(), keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  const o = await st.create('order', { number: 'ORD-1', price: '100' }), p = await st.create('order', { number: 'ORD-2', price: '50', schedule: [] }); await st.create('costing', { kind: 'order', order: 'ORD-2', price: '60' });
  assert.deepEqual((await readAll(st)).orders().map((x) => x.price), ['100', '60']);
  assert.equal(await movePrices(st, await readAll(st)), 2); assert.equal(await movePrices(st, await readAll(st)), 0);
  assert.equal((await st.get(o.id)).price, null); assert.deepEqual((await readAll(st)).orders().map((x) => x.price), ['100', '60']); assert.equal((await st.list('costing')).length, 2); assert.ok(p);
});
test('photos: each a field of its own, so two devices add without losing one; the one kept inside before 1.55 first', () => {
  const r = { image: { url: 'data:image/jpeg;base64,x', w: 1, h: 2 }, ...photoField('file-b', { w: 3, h: 4, url: 'not kept' }, '2027-01-02'), ...photoField('file-a', { w: 5, h: 6 }, '2027-01-03'), 'photo:file-c': null };
  assert.deepEqual(photosOf(r).map((p) => [p.key, p.file ?? null, p.w]), [['image', null, 1], ['photo:file-b', 'file-b', 3], ['photo:file-a', 'file-a', 5]]);
  assert.equal(photosOf(r)[1].url, undefined); assert.deepEqual(photosOf({}), []); assert.match(Object.values(photoField('x', { w: 1, h: 1 }))[0].at, /^\d{4}-/);
});
test('every table as CSV: headings, exact amounts, names instead of ids, what was voided marked', async () => {
  const { st } = await business(), D = await readAll(st, { day }), t = Object.fromEntries(X.TABLES.map((x) => [x.id, parse(X.tableCsv(x, D))]));
  assert.equal(X.TABLES.length, 22);
  for (const x of X.TABLES) { assert.ok(X.filled(x, D), `${x.id} has a row`); assert.ok(t[x.id].every((r) => r.length >= t[x.id][0].length), x.id); }
  assert.equal(t.clients[1][0], 'Made-up Client'); assert.ok(X.tableCsv(X.TABLES[0], D).includes("'=HYPERLINK"), 'never a formula');
  assert.deepEqual([t.measurements[0][4], t.measurements[1][4], t.measurements[1][7], t.measurements[0].at(-2), t.measurements[1].at(-2)], ['Bust', '36', '28.5', 'Bicep', '12']);
  assert.deepEqual(t.orders[1].slice(0, 7), ['ORD-2027-001', 'Made-up Client', 'Evening gown', '2027-01-08', 'Fitting', 'Made-up Seamstress', '2027-02-10']);
  assert.deepEqual(t.stock[2].slice(0, 5), ['2027-01-10', 'withdrawal', 'Chiffon', '3', 'b1']); assert.equal(t.stock[1][8], 'Cash'); assert.equal(t.stock[2][9], 'ORD-2027-001');
  assert.deepEqual(t.batches[1].slice(3), ['L1', 'Shelf 2', 'Good', '10', '7', '250.00', '1750.00']); assert.equal(t.labor[1][2], 'Garment construction'); assert.equal(t.labor[1][3], '1.5');
  assert.deepEqual(t.quotations[1].slice(0, 7), ['TDR-2027-001', '2027-01-05', 'Made-up Client', 'Evening gown', '27171.00', 'expired', '2027-01-15']);
  assert.deepEqual(t.receivables[1], ['ORD-2027-001', 'Made-up Client', '27171.00', '10000.00', '17171.00', '2027-02-10', 'late']);
  assert.deepEqual(t.payments.slice(1).map((r) => [r[3], r[4], r.at(-1)]), [['10000.00', 'GCash', ''], ['500.00', 'Cash', 'void 2027-01-10: typed twice']]);
  assert.deepEqual(t.bills[1], ['Dye Works', 'INV 7', '2027-01-07', '800.00', '300.00', '500.00', '2027-01-30', 'overdue']);
  assert.ok(t.journal.some((r) => r.includes('Accounts receivable'))); assert.equal(t.checks[1][3], 'fit'); assert.equal(t.posts[1][3], 'Bridal fair'); assert.equal(t.fittings[1][5], '14:30');
  const none = await readAll(openStore({ backend: memoryBackend(), keys: { studio: await newScopeKey(), finance: await newScopeKey() } }), { day });
  assert.deepEqual(X.TABLES.filter((x) => X.filled(x, none)).map((x) => x.id), ['rates'], 'the source\'s rates are there from the start');
});
test('a record with little in it is a row all the same', async () => {
  const st = openStore({ backend: memoryBackend(), keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  await st.create('stock', { kind: 'purchase', material: 'gone', batch: 'b', qty: '1', price: '1', total: '1', at: day, method: 'setting-gone' }); await st.create('costing', { kind: 'labor', activity: 'own', order: 'ORD-7', hours: '1', rate: '1', date: day }); await st.create('payment', { order: 'ORD-7', amount: '1', method: 'cash', date: day });
  const k = await st.create('client', { name: 'Put away' }); await st.archive(k.id); const e = await st.create('expense', { category: 'rent', amount: '1', date: day }); await st.archive(e.id, { voided: { at: day } });
  const D = await readAll(st, { day }), of = (id) => parse(X.tableCsv(X.TABLES.find((x) => x.id === id), D));
  assert.equal(of('stock')[1][8], 'Other'); assert.deepEqual(of('labor')[1].slice(1, 3), ['ORD-7', 'own']); assert.equal(of('payments')[1][2], ''); assert.equal(of('clients')[1].at(-1), 'put away'); assert.equal(of('expenses')[1].at(-1), `void ${day}`);
});
test('everything as JSON: every record with its history; nothing about money without the finance key', async () => {
  const { st, backend, keys } = await business(), all = JSON.parse(await X.everything(st, Object.keys(TYPES), '2027-02-20T00:00:00Z'));
  assert.equal(all.kind, 'tdr-studio-export'); assert.equal(all.records.payment.length, 2); assert.equal(all.records.document[0].name, 'receipt.pdf'); assert.ok(all.history.length > 20);
  const hers = await X.everything(openStore({ backend, keys: { studio: keys.studio } }), Object.keys(TYPES)); assert.ok(!hers.includes('27171') && !hers.includes('GCash')); assert.equal(JSON.parse(hers).records.client.length, 1); assert.equal(JSON.parse(hers).records.payment.length, 0);
});
test('all tables in one .zip that another program reads', () => {
  const z = X.zip([{ name: 'clients.csv', text: 'name\r\nMaría ₱' }, { name: 'empty.csv', text: '' }], new Date(2027, 1, 20, 10, 30, 6)), dir = mkdtempSync(join(tmpdir(), 'zip-')), f = join(dir, 'a.zip'); writeFileSync(f, z);
  const out = JSON.parse(execFileSync('python3', ['-I', '-c', 'import zipfile,sys,json\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nprint(json.dumps([[i.filename,z.read(i).decode(),list(i.date_time)] for i in z.infolist()]))', f]));
  assert.deepEqual(out, [['clients.csv', 'name\r\nMaría ₱', [2027, 2, 20, 10, 30, 6]], ['empty.csv', '', [2027, 2, 20, 10, 30, 6]]]); assert.ok(X.zip([]).length > 0);
});
test('messages: a reminder, an update, ready for pick-up, a balance: in the client\'s words, never what is internal', () => {
  const o = { number: 'ORD-2027-001', clientName: 'Maria Made-up', garment: 'Evening gown', stage: 'Final fitting', due: '2027-02-10' }, owed = { paid: R(10000), balance: R(17171), due: '2027-02-10' };
  assert.equal(M.when('2027-02-01', '14:30'), 'Monday, February 1, 2027 at 2:30 PM'); assert.equal(M.when('2027-02-01', '00:05'), 'Monday, February 1, 2027 at 12:05 AM'); assert.equal(M.when('2027-02-01'), 'Monday, February 1, 2027');
  assert.match(M.messageOf('reminder', o, { fitting: { next: '2027-02-01', nextTime: '09:00' } }), /^Hello Maria! This is TDR Atelier\.\n\nA reminder of your fitting for your evening gown on Monday, February 1, 2027 at 9:00 AM\./); assert.match(M.messageOf('reminder', o), /your evening gown\.\n/);
  assert.match(M.messageOf('update', o), /it is now at "Final fitting"\. We expect to have it ready on February 10, 2027\./); assert.ok(!M.messageOf('update', { ...o, due: '' }).includes('expect'));
  assert.match(M.messageOf('ready', { ...o, garment: 'Custom garment', clientName: '' }), /^Hello there!.*\n\nGood news: your garment \(order ORD-2027-001\) is ready/);
  assert.match(M.messageOf('balance', o, { owed }), /received ₱10,000\.00\. The balance is ₱17,171\.00, due on February 10, 2027\./); assert.match(M.messageOf('balance', o, { owed: { ...owed, balance: R(0) } }), /balance is ₱0\.00\./); assert.match(M.messageOf('balance', o), /₱0\.00/);
  assert.equal(M.KINDS.length, 4);
});
test('measurements: every one in a group, with its name', () => {
  assert.deepEqual([MEASURES.length, MORE.length], [25, 21]); assert.deepEqual(MEASURES.filter((x) => !MORE.includes(x)).map(([k]) => k), ['bust', 'waist', 'hip', 'waistToHip'], 'what the blocks ask for');
  assert.equal(measureName('bust'), 'Bust'); assert.equal(measureName('custom:Bicep'), 'Bicep');
});
