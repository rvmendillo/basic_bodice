// A customer's statement of account (story 11.7; spec studio-accounting): every order, new price, cancellation and payment with the
// balance after it, the same as the books, since when it is owed, and the PDF and the text that leave the app. Made-up people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statementOf, statementText, statementFile, statementPdf, NOT_OFFICIAL } from '../js/studio/statement.js';
import { balances } from '../js/studio/ledger.js';
import { php } from '../js/studio/money.js';
import { winter } from './helpers/atelier.mjs';

const { st, D, read } = await winter(), mara = D.get('mara'), tala = D.get('tala');
const rows = (s) => s.rows.map((r) => [r.date.slice(5), r.text, r.ref, php(r.amount), php(r.balance)]);
const pdf = (s, size) => new TextDecoder('latin1').decode(statementPdf(s, size)), pages = (t) => Number(t.match(/\/Count (\d+)/)[1]);
test('a month: what was open before it, each thing with the balance after it, and since when the rest is owed', () => {
  const s = statementOf(D, mara, { from: '2027-01-01', to: '2027-01-31' });
  assert.deepEqual(rows(s), [['01-12', 'Cathedral veil', 'ORD-2027-002', '₱5,000.00', '₱13,000.00'], ['01-12', 'Payment, cash', 'ORD-2027-002', '−₱1,000.00', '₱12,000.00'], ['01-18', 'Payment, bank transfer', 'BDO 77', '−₱2,500.00', '₱9,500.00'],
    ['01-20', 'New price: Ivory column gown', 'ORD-2026-001', '₱2,000.00', '₱11,500.00'], ['01-30', 'Payment, GCash', 'ORD-2027-002', '−₱500.00', '₱11,000.00']], 'on one day the order before what was paid of it');
  assert.deepEqual([s.opening, s.billed, s.paid, s.closing].map(php), ['₱8,000.00', '₱7,000.00', '₱4,000.00', '₱11,000.00']);
  assert.deepEqual(Object.fromEntries(Object.entries(s.ages).map(([k, v]) => [k, php(v)])), { now: '₱3,500.00', 30: '₱7,500.00', 60: '₱0.00', 90: '₱0.00', more: '₱0.00' }, 'the gown was due on the 15th');
});
test('a payment that bounced is taken back on its day; a cancelled order, and what was kept of it', () => {
  assert.deepEqual(rows(statementOf(D, mara, { from: '2027-02-01', to: '2027-02-20' })), [['02-03', 'Payment taken back', 'ORD-2027-002', '₱500.00', '₱11,500.00']]);
  const s = statementOf(D, tala, { from: '2027-01-01', to: '2027-02-20' });
  assert.deepEqual(rows(s), [['01-05', 'Emerald ball gown', 'ORD-2027-003', '₱9,000.00', '₱9,000.00'], ['01-06', 'Payment, cash', 'ORD-2027-003', '−₱3,000.00', '₱6,000.00'], ['02-02', 'Kept, as agreed', 'ORD-2027-003', '₱3,000.00', '₱9,000.00'], ['02-02', 'Cancelled: Emerald ball gown', 'ORD-2027-003', '−₱9,000.00', '₱0.00']]);
  assert.equal(php(s.closing), '₱0.00'); assert.match(statementText(s), /Nothing is owed: ₱0\.00/); assert.ok(!pdf(s).includes('SINCE WHEN'), 'nothing is owed, so nothing is late');
});
test('all customers\' statements together are what the books say is receivable, whatever the day', async () => {
  for (const to of ['2026-12-31', '2027-01-06', '2027-01-20', '2027-02-02', '2027-02-20']) assert.equal(php([mara, tala].reduce((x, c) => { const s = statementOf(D, c, { from: '2026-01-01', to }); return { n: x.n * s.closing.d + s.closing.n * x.d, d: x.d * s.closing.d }; }, { n: 0n, d: 1n })), php(balances(D.journal(), { to })[1100]), to);
  // what was kept is given back after all: that entry is voided too
  await st.archive('kept', { voided: { at: '2027-02-10', why: 'made-up' } }); const after = statementOf(await read(), tala, { from: '2027-02-10', to: '2027-02-20' });
  assert.deepEqual(rows(after), [['02-10', 'Given back after all', 'ORD-2027-003', '−₱3,000.00', '−₱3,000.00']]); assert.match(statementText(after), /In your favour: ₱3,000\.00/); assert.ok(pdf(after).includes('IN YOUR FAVOUR')); await st.restore('kept', { voided: null });
});
test('the text for a message and the name of the file; neither is an official receipt, and both say so', () => {
  const s = statementOf(D, mara, { from: '2027-01-01', to: '2027-01-31' }), text = statementText(s);
  assert.ok(text.startsWith('TDR Atelier — Statement of account\nMara Halimbawa\nJanuary 1, 2027 to January 31, 2027\n\nBalance before: ₱8,000.00\nJanuary 12, 2027: Cathedral veil (ORD-2027-002) ₱5,000.00, balance ₱13,000.00\n'), text);
  assert.ok(text.endsWith(`Amount due: ₱11,000.00\n\n${NOT_OFFICIAL}`)); assert.equal(statementFile(s), 'Statement Mara Halimbawa 2027-01-31.pdf'); assert.equal(statementFile({ ...s, client: { name: 'Ñ/../<b>' } }), 'Statement Ñ..b 2027-01-31.pdf'); assert.equal(statementFile({ ...s, client: { name: '///' } }), 'Statement client 2027-01-31.pdf');
});
test('the PDF: on the atelier\'s paper, with the columns named on every page, in A4 or Letter', async () => {
  const s = statementOf(D, mara, { from: '2027-01-01', to: '2027-01-31' }), one = pdf(s);
  assert.ok(one.startsWith('%PDF-')); assert.equal(pages(one), 1); for (const t of ['(TDR ATELIER)', '(STATEMENT OF ACCOUNT)', '(Mara Halimbawa)', '(Balance before)', '(Jan 12, 2027)', '(SINCE WHEN)', '(1 to 30 days)', `(${NOT_OFFICIAL})`, '(Thank you for choosing TDR Atelier.)', '(12 Sampaguita Street, Quezon City)']) assert.ok(one.includes(t), t);
  assert.ok(pdf(s, 'letter').includes('612') && !one.includes('/MediaBox [0 0 612'));
  const long = { ...s, client: { name: 'Mara' }, rows: Array.from({ length: 70 }, (_, i) => ({ ...s.rows[i % 5], text: i % 7 ? s.rows[i % 5].text : 'A garment with a name that is as long as names of garments can be in an atelier, and then some' })) }, text = pdf(long), on = [...text.matchAll(/STATEMENT OF ACCOUNT[^)]+JANUARY 31, 2027[^)]+PAGE (\d)\)/g)].map((m) => Number(m[1]));
  assert.ok(pages(text) >= 3); assert.equal(text.split('(What)').length - 1, pages(text), 'the names of the columns on each page'); assert.deepEqual(on, Array.from({ length: pages(text) - 1 }, (_, i) => i + 2)); assert.equal(text.split('and then some').length - 1, 10, 'a long name goes on in the next line');
});
