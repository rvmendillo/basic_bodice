// The client quotation (spec studio-quotations; story 11.0 Appendix A): the sample's figures, the layout's parts, no
// internals, the peso sign drawn, versions and status. Made-up client only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { php } from '../js/studio/money.js';
import * as Q from '../js/studio/quote.js';
import { openStore, memoryBackend, newScopeKey } from '../js/studio/store.js';
import { renumber, createQuote } from '../js/studio/quotes-ui.js';

const q = { number: Q.quoteNumber(2027, 1), date: '2027-01-10', client: { name: 'Maria Santos', contact: '09XX XXX XXXX' },
  garment: { name: 'Custom evening gown', silhouette: 'A-line', neckline: 'Sculpted scoop', fabric: 'Duchess satin', details: 'Hand embellishment', length: 'Floor length', includes: 'Custom fitting and finishing' },
  price: '27171', services: [], internal: { material: '5040', laborRate: '300', profit: '3800.25', notes: 'supplier gave 10% off' } };

test('Appendix A figures: ₱27,171.00 total; 50/30/20 is ₱13,585.50, ₱8,151.30, ₱5,434.20; valid 10 days', () => {
  const f = Q.figures(q);
  assert.equal(q.number, 'TDR-2027-001'); assert.equal(php(f.total), '₱27,171.00');
  assert.deepEqual(f.schedule.map((s) => `${s.share}% ${s.stage}: ${php(s.amount)}`), ['50% Reservation / deposit: ₱13,585.50', '30% During production: ₱8,151.30', '20% Before release: ₱5,434.20']);
  assert.equal(f.validUntil, '2027-01-20'); assert.equal(Q.longDate('2027-01-10'), 'January 10, 2027');
  const more = Q.figures({ ...q, services: [{ name: 'Rush finishing', amount: '1500' }], shares: ['60', '40', '0', '0'], stageNames: ['Deposit', 'Balance'] });
  assert.equal(php(more.total), '₱28,671.00'); assert.equal(more.schedule[2].stage, 'Payment 3'); assert.equal(more.schedule[0].stage, 'Deposit');
  assert.equal(Q.figures({ ...q, validUntil: '2027-02-01' }).validUntil, '2027-02-01');
});
test('the client text and the PDF have the client\'s figures and never the internals', () => {
  const text = Q.clientText(q);
  for (const s of ['Maria Santos', 'CUSTOM EVENING GOWN', 'Silhouette: A-line', 'TOTAL QUOTATION: ₱27,171.00', 'Additional services: ₱0.00', '• Two fitting sessions.', 'Final balance must be settled']) assert.ok(text.includes(s), s);
  for (const s of ['5040', '5,040', '300', '3800', 'supplier', 'profit', 'hour']) assert.ok(!text.toLowerCase().includes(s), `no ${s}`);
  assert.ok(Q.clientText({ ...q, services: [{ name: 'Veil', amount: 900 }], garment: {} }).includes('Veil: ₱900.00'));
  const pdf = new TextDecoder('latin1').decode(Q.quotationPdf(q));
  for (const s of ['(TDR ATELIER)', '(QUOTATION)', '(PREPARED FOR)', '(GARMENT DETAILS)', '(PRICE SUMMARY)', '(TOTAL QUOTATION)', '(PAYMENT SCHEDULE)', '(INCLUSIONS)', '(TERMS AND CONDITIONS)', '(Insert image)', 'Times-Bold', '(27,171.00)', '(13,585.50)']) assert.ok(pdf.includes(s), s);
  assert.ok(!pdf.includes('supplier') && !pdf.includes('5,040') && !pdf.includes('3,800.25'));
});
test('the peso sign is drawn (never "?"), and a design photo goes in its box', () => {
  const pdf = new TextDecoder('latin1').decode(Q.quotationPdf(q));
  assert.ok(!pdf.includes('(?'), 'no "?" where ₱ was');
  assert.ok(/\(P\) Tj ET\n[\d. ]+RG [\d.]+ w [\d. ]+ m [\d. ]+ l S/.test(pdf), 'a P with its strokes');
  const img = Q.jpegFromDataUrl(`data:image/jpeg;base64,${btoa('\xff\xd8\xff\xe0fakejpeg')}`, 40, 60);
  const withPhoto = new TextDecoder('latin1').decode(Q.quotationPdf({ ...q, services: [{ name: 'Veil', amount: '900' }] }, img, 'letter'));
  assert.ok(withPhoto.includes('/Subtype /Image /Width 40 /Height 60') && withPhoto.includes('/Im1 Do') && !withPhoto.includes('(Insert image)') && withPhoto.includes('(Veil)'));
  assert.throws(() => Q.jpegFromDataUrl('data:image/png;base64,AAAA', 1, 1), /Not a JPEG/);
});
test('versions keep the earlier as it was; status goes forward only', () => {
  const v = Q.revise([Object.freeze({ ...q, status: 'sent' })], { price: '28000' }), v2 = Q.revise(v, { garment: { name: 'Gown' } });
  assert.equal(v[0].price, '27171'); assert.equal(v[0].status, 'sent'); assert.equal(v[1].number, 'TDR-2027-001-r1'); assert.equal(v[1].status, 'draft');
  assert.equal(v2[2].number, 'TDR-2027-001-r2'); assert.equal(v2[2].revisedFrom, 'TDR-2027-001-r1');
  const sent = Q.setStatus(v[1], 'sent', '2027-01-11'), ok = Q.setStatus(sent, 'approved', '2027-01-12');
  assert.equal(ok.status, 'approved'); assert.equal(ok.approvedAt, '2027-01-12');
  assert.throws(() => Q.setStatus(ok, 'draft', 'x'), /cannot go back/); assert.throws(() => Q.setStatus(ok, 'lost', 'x'), /Not a status/);
  assert.equal(Q.setStatus({ ...q }, 'declined', 'x').status, 'declined');
  assert.equal(Q.STATUSES.length, 4); assert.equal(Q.DEFAULTS.validDays, 10);
});

test('two devices offline made the same number: the later draft takes the next number; a sent one keeps its own', async () => {
  const st = openStore({ backend: memoryBackend(), keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  const c = { id: 'c1', name: 'Made-up Client' };
  const a = await createQuote(st, { client: c, garment: 'Gown', price: Q.figures({ price: '100', date: '2027-01-01' }).total, date: '2027-01-02' });
  const b = await st.create('quotation', { ...a, id: undefined, created: undefined, number: a.number, seq: a.seq, versions: a.versions });
  const sent = await st.create('quotation', { ...a, id: undefined, versions: a.versions.map((v) => ({ ...v, status: 'sent' })) });
  await renumber(st);
  const nums = (await st.list('quotation')).map((q) => [q.id === a.id ? 'a' : q.id === b.id ? 'b' : 's', q.number, q.versions[0].number]);
  assert.deepEqual(nums.find((x) => x[0] === 'a').slice(1), ['TDR-2027-001', 'TDR-2027-001']);
  assert.deepEqual(nums.find((x) => x[0] === 'b').slice(1), ['TDR-2027-002', 'TDR-2027-002']);
  assert.equal(nums.find((x) => x[0] === 's')[1], 'TDR-2027-001', 'sent: the client has that number');
  assert.equal(sent.number, 'TDR-2027-001');
  assert.equal((await createQuote(st, { client: c, price: Q.figures({ price: '1', date: '2027-01-01' }).total, date: '2027-03-01' })).number, 'TDR-2027-003');
});
