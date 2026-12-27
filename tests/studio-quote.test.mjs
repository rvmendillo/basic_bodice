// The client quotation (spec studio-quotations): client fields and price in, internals never; revisions keep history.
import test from 'node:test';
import assert from 'node:assert/strict';
import { clientLines, quotationPdf, revise, quoteNumber, BUSINESS, DEFAULT_TERMS } from '../js/studio/quote.js';

const q = { number: quoteNumber(2026, 7), date: '2026-12-27', client: { name: 'Made-up Client' }, garment: 'Evening gown, silk crepe', design: 'D-12',
  price: '19001.25', services: ['Pattern drafted to measure', 'Lining'], completion: '2027-02-15', terms: {},
  internal: { material: '5040', laborRate: '300', profit: '3800.25', notes: 'supplier gave 10% off' } };

test('the client quotation: client, garment, price, plan, fittings, validity, terms; no internals', () => {
  const text = clientLines(q).map((l) => l.text).join('\n');
  for (const s of ['Made-up Client', 'Evening gown, silk crepe', 'Design reference: D-12', 'Price: ₱19,001.25', '2 fittings', 'valid until 2027-01-26', 'Q-2026-0007', 'Estimated completion: 2027-02-15', '50% deposit, to start: ₱9,500.63', '30% during production: ₱5,700.38', '20% before release: ₱3,800.24']) assert.ok(text.includes(s), s);
  for (const s of ['5040', '5,040', '300', '3800.25', '3,800.25', 'supplier', 'profit', 'labor']) assert.ok(!text.toLowerCase().includes(s.toLowerCase()), `no ${s}`);
  const pdf = new TextDecoder('latin1').decode(quotationPdf(q));
  assert.ok(pdf.startsWith('%PDF-1.4') && pdf.includes(BUSINESS) && pdf.includes('Made-up Client') && !pdf.includes('supplier'));
  assert.ok(clientLines({ ...q, design: '', terms: { fittings: 1, shares: ['100'] } }).some((l) => l.text === '• 1 fitting'));
  assert.ok(clientLines({ ...q, terms: { shares: ['25', '25', '25', '25'] } }).some((l) => /^25%: /.test(l.text)), 'a fourth share has no stage name');
  assert.equal(DEFAULT_TERMS.fittings, 2);
});
test('a revision is a new version; the earlier stays as it was', () => {
  const v = revise([Object.freeze(q)], { price: '20500' }), v2 = revise(v, { garment: 'Evening gown, duchess satin' });
  assert.equal(v[0].price, '19001.25'); assert.equal(v[1].number, 'Q-2026-0007-r1'); assert.equal(v[1].revisedFrom, 'Q-2026-0007');
  assert.equal(v2[2].number, 'Q-2026-0007-r2'); assert.equal(v2[2].price, '20500'); assert.equal(quoteNumber(2027, 12, 3), 'Q-2027-0012-r3');
});

test('the peso sign is drawn in the PDF: never a question mark or a missing-glyph box (Appendix A)', () => {
  const pdf = new TextDecoder('latin1').decode(quotationPdf(q));
  assert.ok(!/\?\d/.test(pdf) && !pdf.includes('(?'), 'no "?" where ₱ was');
  assert.ok(/\(P\) Tj ET\n[\d. ]+RG [\d.]+ w [\d. ]+ m [\d. ]+ l S/.test(pdf), 'a P with its strokes');
  assert.ok(pdf.includes('(19,001.25) Tj') || pdf.includes('19,001.25'), 'the amount after it');
});
