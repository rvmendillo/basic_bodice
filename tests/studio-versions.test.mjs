// A quotation's versions and the order made from it (story 11.2; spec studio-quotations): each version its own record, so two
// devices never write over each other's; those from before 1.55 read as they were; status forward only and by its dates; one
// order per quotation, even when two devices make it; a new price from the day it was approved. Made-up client only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { php, R, fromJSON } from '../js/studio/money.js';
import { openStore, memoryBackend, newScopeKey } from '../js/studio/store.js';
import * as V from '../js/studio/versions.js';
import * as Q from '../js/studio/quote.js';
import { photoField } from '../js/studio/photos.js';

const store = async (backend = memoryBackend()) => openStore({ backend, keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
const client = { id: 'c1', name: 'Made-up Client', phone: '0900 000 0000' }, date = '2027-01-10';
const make = async (st, more = {}) => V.createQuote(st, await st.list('quotation', { archived: true }), { client, garment: 'Evening gown', price: R(27171), method: 'x2.5', inputs: { material: '5040' }, date, ...more });
const read = async (st, id) => { const rec = await st.get(id); return { rec, vs: V.versionsOf(rec, (await st.list('version')).filter((v) => v.quotation === id)) }; };

test('a new quotation: its number, its first version inside it, two fittings, valid ten days', async () => {
  const st = await store(), a = await make(st), b = await make(st, { garment: '', client: { id: 'c2', name: 'Another', email: 'a@example.com' } });
  assert.deepEqual([a.number, b.number, b.contact, (await make(st, { date: '2028-01-01' })).number], ['TDR-2027-001', 'TDR-2027-002', 'a@example.com', 'TDR-2028-001']);
  const { rec, vs } = await read(st, a.id);
  assert.deepEqual([vs.length, vs[0].id, vs[0].status, vs[0].inclusions[0]], [1, `${a.id}.0`, 'draft', Q.DEFAULT_INCLUSIONS[0]]);
  assert.equal(V.summary(rec, vs[0], date), 'TDR-2027-001 · Made-up Client · Evening gown · ₱27,171.00 · draft'); assert.match(V.summary(rec, { ...vs[0], garment: undefined }, date), /Custom garment/);
  assert.equal(V.view(rec, { ...vs[0], clientName: 'Mrs. Client', contact: 'by email' }).client.name, 'Mrs. Client'); assert.equal(V.view({ clientName: 'x' }, { price: '1' }).client.contact, '');
});
test('a quotation from a design: its words for the client, its first picture as a record of its own', async () => {
  const st = await store(), plain = await st.create('design', { name: 'Plain' });
  assert.deepEqual(await V.fromDesign(st, null), {}); assert.deepEqual(await V.fromDesign(st, plain), { design: plain.id, details: {}, image: null });
  const pic = await st.create('file', { kind: 'image', url: 'data:image/jpeg;base64,AAAA', w: 30, h: 40 });
  const d = await st.create('design', { name: 'Column', silhouette: 'Column', neckline: 'V', fabrics: 'Satin', sleeves: 'Cap', skirt: '', embellishment: 'Beads', ...photoField(pic.id, { w: 30, h: 40 }) }), got = await V.fromDesign(st, d);
  assert.deepEqual(got, { design: d.id, details: { silhouette: 'Column', neckline: 'V', fabric: 'Satin', details: 'Cap, Beads' }, image: { file: pic.id, w: 30, h: 40 } });
  const q = await make(st, got), v = (await read(st, q.id)).vs[0];
  assert.deepEqual([v.design, v.image.file, v.garment.name, v.garment.fabric], [d.id, pic.id, 'Evening gown', 'Satin']);
  const old = await V.fromDesign(st, { id: 'x', image: { url: 'data:image/jpeg;base64,BBBB', w: 3, h: 4 } }); // a photo kept inside the design, before 1.55
  assert.equal((await st.get(old.image.file)).url, 'data:image/jpeg;base64,BBBB'); assert.deepEqual([old.image.w, old.image.h], [3, 4]);
});
test('changing a draft writes only what changed, beside the quotation; a new version leaves the earlier as it was', async () => {
  const st = await store(), a = await make(st);
  let { rec, vs } = await read(st, a.id);
  await V.saveVersion(st, rec, vs[0], { price: '28000', completion: '4 to 6 weeks' }); await V.saveVersion(st, rec, vs[0], { fittings: 3 });
  ({ rec, vs } = await read(st, a.id));
  assert.equal(rec.versions[0].price, '27171', 'the first version as it was made'); assert.deepEqual([vs.length, vs[0].price, vs[0].completion, vs[0].fittings], [1, '28000', '4 to 6 weeks', 3]);
  await V.mark(st, rec, vs[0], 'sent', '2027-01-11');
  ({ rec, vs } = await read(st, a.id)); assert.deepEqual([rec.status, vs[0].status, vs[0].sentAt], ['sent', 'sent', '2027-01-11']);
  const made = await V.revise(st, rec, vs, vs[0], { price: '30000' }, '2027-01-12');
  ({ rec, vs } = await read(st, a.id));
  assert.deepEqual(vs.map((v) => [v.number, v.status, v.price, v.completion ?? '']), [['TDR-2027-001', 'sent', '28000', '4 to 6 weeks'], ['TDR-2027-001-r1', 'draft', '30000', '4 to 6 weeks']]);
  assert.deepEqual([made.revisedFrom, made.date, rec.status, vs[1].sentAt], ['TDR-2027-001', '2027-01-12', 'draft', undefined]);
  await assert.rejects(V.mark(st, rec, vs[0], 'draft', 'x'), /cannot go back/);
});
test('a status follows its dates, whichever device wrote it; a sent one past its validity has expired', () => {
  const of = (o) => V.versionsOf({ id: 'q', versions: [{ rev: 0, price: '1', date, validDays: 10, ...o }] }, [])[0], q = { id: 'q', clientName: 'x' };
  assert.equal(of({}).status, 'draft'); assert.equal(of({ status: 'sent' }).status, 'sent', 'sent before its day was kept'); assert.equal(of({ sentAt: date }).status, 'sent');
  assert.equal(of({ sentAt: date, approvedAt: '2027-01-12', status: 'sent' }).status, 'approved'); assert.equal(of({ declinedAt: '2027-01-12' }).status, 'declined');
  assert.equal(of({ approvedAt: '2027-01-12', declinedAt: '2027-01-13' }).status, 'declined'); assert.equal(of({ approvedAt: '2027-01-14', declinedAt: '2027-01-13' }).status, 'approved');
  assert.equal(of({ approvedAt: '2027-01-13', declinedAt: '2027-01-13', status: 'declined' }).status, 'declined'); assert.equal(of({ approvedAt: '2027-01-13', declinedAt: '2027-01-13', status: 'sent' }).status, 'approved');
  assert.equal(V.statusOf(q, of({ sentAt: date }), '2027-01-20'), 'sent', 'its last day'); assert.equal(V.statusOf(q, of({ sentAt: date }), '2027-01-21'), 'expired'); assert.equal(V.statusOf(q, of({}), '2028-01-01'), 'draft');
});
test('versions from before 1.55 are read as they are; one whose own record has not arrived yet is left out', () => {
  const vs = V.versionsOf({ id: 'q', created: 'a', versions: [{ number: 'N', status: 'sent' }, { rev: 1, number: 'N-r1', status: 'approved' }] }, [{ id: 'q.1', price: '5' }, { id: 'z', rev: 1, number: 'N-r1', garment: { name: 'Gown' }, created: 'b' }, { id: 'y', status: 'sent', sentAt: '2027-01-01' }]);
  assert.deepEqual(vs.map((v) => [v.id, v.status, v.price ?? null]), [['q.0', 'sent', null], ['q.1', 'approved', '5'], ['z', 'draft', null]]);
  assert.deepEqual(V.versionsOf({ id: 'q' }, []), []);
});
test('two devices offline: the same number, or a second version each: nothing is lost, the later draft takes the next number', async () => {
  const st = await store(), a = await make(st), b = await st.create('quotation', { ...a, id: undefined, created: undefined }), c = await st.create('quotation', { ...a, id: undefined, versions: a.versions.map((v) => ({ ...v, status: 'sent' })) });
  let { rec, vs } = await read(st, a.id);
  await V.mark(st, rec, vs[0], 'sent', date); ({ rec, vs } = await read(st, a.id));
  const one = await V.revise(st, rec, vs, vs[0], { price: '100' }, date), two = await V.revise(st, rec, vs, vs[0], { price: '200' }, date);
  await V.saveVersion(st, rec, two, { sentAt: date }); // the later one was sent: the earlier draft gives way
  const all = async () => { const ver = await st.list('version'); return V.renumber(st, await st.list('quotation'), (r) => V.versionsOf(r, ver.filter((v) => v.quotation === r.id))); };
  assert.equal(await all(), 2); assert.equal(await all(), 0, 'once');
  ({ vs } = await read(st, a.id));
  assert.deepEqual(vs.map((v) => [v.number, v.price]), [['TDR-2027-001', '27171'], ['TDR-2027-001-r1', '200'], ['TDR-2027-001-r2', '100']]); assert.equal(vs[2].id, one.id);
  const other = await read(st, b.id); assert.deepEqual([other.rec.number, other.rec.seq, other.vs[0].number], ['TDR-2027-002', 2, 'TDR-2027-002']);
  assert.equal((await read(st, c.id)).rec.number, 'TDR-2027-001', 'sent: the client has that number');
});
test('the production order: its price kept with the money, the same one however often it is made', async () => {
  const st = await store(), a = await make(st); let { rec, vs } = await read(st, a.id);
  await V.saveVersion(st, rec, vs[0], { completion: '6 weeks', design: 'd1' }); ({ rec, vs } = await read(st, a.id));
  const o = await V.makeOrder(st, rec, vs[0], { date, stage: 'Design approval', measurement: 'm1' });
  assert.deepEqual([o.id, o.number, o.completion, o.design, o.measurement, o.garment, o.price], [`order-${a.id}`, 'ORD-2027-001', '6 weeks', 'd1', 'm1', 'Evening gown', undefined]);
  const cost = await st.get(`price-${o.id}`); assert.equal(php(fromJSON(cost.price)), '₱27,171.00'); assert.deepEqual(cost.schedule.map((s) => php(fromJSON(s.amount))), ['₱13,585.50', '₱8,151.30', '₱5,434.20']);
  assert.deepEqual(V.ordersOf(rec, [o, { quotation: 'TDR-2027-001' }, { quotationId: 'other', quotation: 'TDR-2027-001' }]).length, 2);
  await st.archive(o.id); const again = await V.makeOrder(st, rec, { ...vs[0], garment: undefined, completion: undefined, design: undefined }, { date, stage: 'Design approval' });
  assert.notEqual(again.id, o.id, 'the first was cancelled: this one is new'); assert.deepEqual([again.garment, again.completion, again.design, again.measurement], ['Custom garment', '', null, null]);
});
test('a newer version approved after the order was made: the order takes its price from that day, the earlier one is kept', async () => {
  const st = await store(), a = await make(st); const { rec, vs } = await read(st, a.id);
  const o = await V.makeOrder(st, rec, vs[0], { date, stage: 'Fitting' }), v = await V.revise(st, rec, vs, vs[0], { price: '30000', garment: { name: 'Ball gown' }, completion: '8 weeks' }, '2027-02-01');
  await V.repriceOrder(st, rec, v, { ...o, cost: await st.get(`price-${o.id}`) }, '2027-02-02');
  const cost = await st.get(`price-${o.id}`), now = await st.get(o.id);
  assert.deepEqual([cost.price, cost.changes, now.version, now.garment, now.completion], ['30000', [{ at: '2027-02-02', from: '27171', version: 'TDR-2027-001-r1' }], 'TDR-2027-001-r1', 'Ball gown', '8 weeks']);
  await V.repriceOrder(st, rec, { ...v, garment: undefined, completion: undefined, price: '31000' }, { ...now, cost }, '2027-02-03'); assert.equal((await st.get(cost.id)).changes.length, 2); assert.equal((await st.get(o.id)).garment, 'Ball gown');
  const bare = await st.create('order', { number: 'ORD-9', garment: 'Top' }); await V.repriceOrder(st, rec, { ...v, completion: undefined }, { ...bare, cost: null }, '2027-02-03');
  assert.deepEqual([(await st.get(`price-${bare.id}`)).changes, (await st.get(bare.id)).completion], [undefined, '']);
});

test('a number is given once: not again after what had it was deleted', async () => {
  const st = await store(), a = await make(st), b = await make(st), ever = async () => { const all = await st.lists(['quotation', 'version'], { archived: true, deleted: true }); return (type) => all[type]; };
  await st.remove([b.id]); const c = await V.createQuote(st, (await ever())('quotation'), { client, garment: 'Skirt', price: R(900), method: 'x2.5', inputs: {}, date }); assert.equal(c.number, 'TDR-2027-003');
  let { rec, vs } = await read(st, a.id); const one = await V.revise(st, rec, vs, vs[0], { price: '100' }, date); await st.remove([one.id]); ({ rec, vs } = await read(st, a.id)); assert.equal(vs.length, 1);
  const two = await V.revise(st, rec, [...vs, ...(await ever())('version')], vs[0], { price: '200' }, date); assert.equal(two.number, 'TDR-2027-001-r2');
  // two devices gave the same number, and a later one was deleted: the later draft takes the next that nothing ever had
  const d = await st.create('quotation', { ...c, id: undefined, created: undefined }); await st.remove([(await V.createQuote(st, (await ever())('quotation'), { client, garment: 'Top', price: R(900), method: 'x2.5', inputs: {}, date })).id]);
  const twin = await st.create('version', { ...two, id: undefined, created: undefined }), last = await V.revise(st, rec, [...vs, two], vs[0], { price: '300' }, date); await st.remove([last.id]);
  const ver = await st.list('version'); assert.equal(await V.renumber(st, await st.list('quotation'), (r) => V.versionsOf(r, ver.filter((v) => v.quotation === r.id)), await ever()), 2);
  assert.deepEqual([(await read(st, c.id)).rec.number, (await read(st, d.id)).rec.number].sort(), ['TDR-2027-003', 'TDR-2027-005']);
  assert.deepEqual((await read(st, a.id)).vs.map((v) => v.number), ['TDR-2027-001', 'TDR-2027-001-r2', 'TDR-2027-001-r4']); assert.ok(twin.id);
});
