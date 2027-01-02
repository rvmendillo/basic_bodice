// The client quotation (spec studio-quotations; story 11.0 Appendix A): the sample's figures, the layout's parts, no
// internals, the peso sign drawn, status, fittings, more than one page, what is typed. Made-up client only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { php } from '../js/studio/money.js';
import * as Q from '../js/studio/quote.js';
import * as D from '../js/draw.js';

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
test('status goes forward only', () => {
  const sent = Q.setStatus({ ...q, status: 'draft' }, 'sent', '2027-01-11'), ok = Q.setStatus(sent, 'approved', '2027-01-12');
  assert.equal(ok.status, 'approved'); assert.equal(ok.approvedAt, '2027-01-12');
  assert.throws(() => Q.setStatus(ok, 'draft', 'x'), /cannot go back/); assert.throws(() => Q.setStatus(ok, 'lost', 'x'), /Not a status/);
  assert.equal(Q.setStatus({ ...q }, 'declined', 'x').status, 'declined');
  assert.equal(Q.STATUSES.length, 4); assert.equal(Q.DEFAULTS.validDays, 10);
});
test('the fittings in the price: one line of the inclusions, changed where it stands (story 11.2)', () => {
  assert.deepEqual([Q.fittingLine(1), Q.fittingLine(2), Q.fittingLine(12)], ['One fitting session.', 'Two fitting sessions.', '12 fitting sessions.']);
  assert.ok(Q.DEFAULT_INCLUSIONS.includes(Q.fittingLine(Q.DEFAULTS.fittings)), 'the sample\'s own line');
  const at = Q.DEFAULT_INCLUSIONS.indexOf('Two fitting sessions.'), three = Q.withFittings(Q.DEFAULT_INCLUSIONS, 3);
  assert.equal(three[at], 'Three fitting sessions.'); assert.equal(three.length, Q.DEFAULT_INCLUSIONS.length); assert.equal(Q.withFittings(three, 0).length, three.length - 1);
  assert.deepEqual([Q.DEFAULT_INCLUSIONS, three, ['Lining.'], [], ['12 fitting sessions.'], ['one fitting session']].map(Q.fittingsIn), [2, 3, 0, 0, 12, 1]);
  assert.deepEqual(Q.withFittings(['Lining.', ' 4 fitting sessions '], 1), ['Lining.', 'One fitting session.']); assert.deepEqual(Q.withFittings(['Lining.'], 2), ['Two fitting sessions.', 'Lining.']);
});
test('the estimated completion is on the quotation; a long one goes on on the next page, nothing cut off', () => {
  const text = (o, ...a) => new TextDecoder('latin1').decode(Q.quotationPdf({ ...q, ...o }, ...a)), pages = (s) => Number(s.match(/\/Count (\d+)/)[1]);
  assert.ok(Q.clientText({ ...q, completion: '6 to 8 weeks from the deposit' }).includes('Estimated completion: 6 to 8 weeks from the deposit')); assert.ok(!Q.clientText(q).includes('completion'));
  const one = text({ completion: '6 to 8 weeks' }); assert.ok(one.includes('Estimated completion: 6 to 8 weeks')); assert.equal(pages(one), 1); assert.equal(pages(text({})), 1);
  const lines = Array.from({ length: 60 }, (_, i) => `Inclusion number ${i + 1}`), long = text({ inclusions: lines, terms: lines.map((l) => l.replace('Inclusion', 'Term')), services: Array.from({ length: 14 }, (_, i) => ({ name: `Service ${i + 1}`, amount: '100' })), completion: 'when the lace that was ordered from abroad has arrived, and then about six weeks more for the beading by hand' });
  assert.ok(pages(long) >= 3); assert.ok(long.includes('PAGE 2') && long.includes('PAGE 3')); for (const l of ['Inclusion number 1)', 'Inclusion number 60)', 'Term number 60)', '(Service 14)']) assert.ok(long.includes(l), l);
  const ys = [...long.matchAll(/ 1 0 0 1 [\d.]+ (-?[\d.]+) Tm|(-?[\d.]+) Td/g)].map((m) => Number(m[1] ?? m[2])); assert.ok(ys.every((y) => y > 20), 'nothing under the page');
});
test('long names and addresses stay in their column, the total with the line above it, and letters as they are typed', () => {
  const { helveticaEm } = D, pdf = (o) => new TextDecoder('latin1').decode(Q.quotationPdf({ ...q, ...o }));
  const s = pdf({ client: { name: 'María Peña', contact: '0900 000 0001, a-very-long-made-up-address-of-a-client@a-very-long-made-up-domain.example.com' }, services: [{ name: 'A veil as long as the train, '.repeat(6).trim(), amount: '1234567.89' }] });
  assert.ok(s.includes('(Mar\\355a Pe\\361a)'), 'the letters of the name, by their codes'); assert.equal(Q.notPrintable({ ...q, client: { name: 'Peña – “Šárka” 王 王 👗', contact: '' } }), '王 👗'); assert.equal(Q.notPrintable(q), '');
  const texts = [...s.matchAll(/\/F(\d) ([\d.]+) Tf ([\d.]+) ([\d.]+) Td \(((?:\\.|[^\\)])*)\) Tj/g)].map(([, f, size, x, y, t]) => ({ x: Number(x), y: Number(y), t, end: Number(x) + helveticaEm(t.replace(/\\\d{3}/g, 'a').replace(/\\/g, ''), f === '2') * Number(size) }));
  const col2 = texts.find((t) => t.t === 'VALID UNTIL').x, top = texts.find((t) => t.t === 'PREPARED FOR').y; assert.ok(texts.filter((t) => t.x === 50 && t.y <= top && t.y > top - 70).every((t) => t.end < col2), 'the address ends before the dates');
  const amount = texts.find((t) => t.t === '1,234,567.89'); assert.ok(texts.filter((t) => t.t.startsWith('A veil') || t.t.startsWith('veil') || t.t.startsWith('train')).every((t) => t.end < amount.x - 8), 'a long service ends before its amount');
  for (let n = 10; n < 18; n++) { // however many services there are, the total is never alone at the top of a page
    const all = pdf({ services: Array.from({ length: n }, (_, i) => ({ name: `Service ${i + 1}`, amount: '100' })) }), page = (w) => all.slice(0, all.indexOf(w)).split('endstream').length;
    assert.equal(page('(TOTAL QUOTATION)'), page(`(Service ${n})`), `${n} services`);
  }
});
test('what is typed: services, payment shares, whole numbers', () => {
  assert.deepEqual(Q.parseServices('Veil = 1,500\n\nRush: ₱250.50'), [{ name: 'Veil', amount: '1500' }, { name: 'Rush', amount: '501/2' }]);
  assert.throws(() => Q.parseServices('Veil'), /type a service as Name = amount/); assert.throws(() => Q.parseServices('= 5'), /type a service/); assert.throws(() => Q.parseServices('Veil = 1.2.3'), /Veil: type a number/);
  assert.deepEqual(Q.parseShares('50/30/20'), ['50', '30', '20']); assert.deepEqual(Q.parseShares('33.3, 33.3 33.4'), ['33.3', '33.3', '33.4']);
  for (const bad of ['', '50/30', 'a/b', '100.1']) assert.throws(() => Q.parseShares(bad), /add up to 100/);
  assert.equal(Q.parseCount(' 10 ', 'Valid for', 1, 365), 10); for (const bad of ['0', '1.5', '', '400', '-3']) assert.throws(() => Q.parseCount(bad, 'Valid for', 1, 365), /Valid for: a whole number from 1 to 365/);
});
