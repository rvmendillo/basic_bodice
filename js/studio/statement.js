// A client's statement of account (story 11.7; spec studio-accounting): what was open before a day, each order, new price,
// cancellation and payment from then on with the balance after it, what is owed at the end, and since when. It is worked out from
// the books each time, like everything else there. On the atelier's paper as a PDF, or as text for a message. It is no invoice
// and no receipt, and says so.
import { php, add, sub, sum, cmp, ZERO } from './money.js';
import { methodName } from './settings.js';
import { AGES, ageOf } from './reports.js';
import { orderIn } from './books.js';
import { BUSINESS, GREY, INK, NAMES, ROSE, longDate, paper, sides, sideLines } from './paper.js';
import { wrapLines } from '../pdf.js';

const AR = 1100, ORDER = ['sale', 'change', 'own', 'pay']; // on one day what is owed comes before what is paid
export const NOT_OFFICIAL = 'This statement is not an official BIR invoice or receipt.';
/** What an entry of the books says to the client whose order `o` it is about. */
function says(D, kind, back, record, o) {
  if (kind === 'pay') return back ? 'Payment taken back' : `Payment, ${{ cash: 'cash', bank: 'bank transfer' }[record.method || 'cash'] ?? methodName(D.allMethods(), record.method)}`;
  if (kind === 'own') return back ? 'Given back after all' : 'Kept, as agreed';
  return `${kind === 'change' ? 'New price: ' : back ? 'Cancelled: ' : ''}${o.garment}`;
}
/**
 * The statement of `client` from one day to another: { client, from, to, opening, rows [{ date, text, ref, amount (what was paid
 * is below zero), balance }], billed, paid, closing, ages { now, 30, 60, 90, more } }.
 */
export function statementOf(D, client, { from, to }) {
  const own = new Map(D.allOrders().filter((o) => o.client === client.id).map((o) => [o.id, o])), found = [], left = new Map(), ages = Object.fromEntries(AGES.map(([k]) => [k, ZERO]));
  for (const e of D.journal()) {
    const back = !!e.reverses, [kind, id] = e.id.replace(/^void:/, '').split(':'), record = D.kept(id), o = own.get(orderIn(D, e));
    const amount = sum(e.lines.filter((l) => Number(l.account) === AR).map((l) => sub(l.debit, l.credit)));
    if (o && e.date <= to && cmp(amount, ZERO) !== 0) found.push({ date: e.date, place: ORDER.indexOf(kind) + (back ? ORDER.length : 0), text: says(D, kind, back, record, o), ref: (kind === 'pay' && record.ref) || o.number, amount, o });
  }
  let balance = ZERO, opening = ZERO;
  const rows = [];
  for (const { place: _p, o, ...x } of found.sort((a, b) => a.date.localeCompare(b.date) || a.place - b.place)) { // eslint-disable-line no-unused-vars -- only for the order
    balance = add(balance, x.amount); left.set(o.id, add(left.get(o.id) ?? ZERO, x.amount));
    if (x.date < from) opening = balance; else rows.push({ ...x, balance });
  }
  for (const [id, x] of left) if (cmp(x, ZERO) > 0) { const k = ageOf(own.get(id).due || own.get(id).deliveredAt, to); ages[k] = add(ages[k], x); }
  const of = (sign) => rows.filter((r) => cmp(r.amount, ZERO) === sign).map((r) => r.amount);
  return Object.freeze({ client, from, to, opening, rows, billed: sum(of(1)), paid: sub(ZERO, sum(of(-1))), closing: balance, ages });
}

const DUE = (s) => (cmp(s.closing, ZERO) > 0 ? ['Amount due', s.closing] : cmp(s.closing, ZERO) < 0 ? ['In your favour', sub(ZERO, s.closing)] : ['Nothing is owed', ZERO]);
/** The statement as text, for an email or Messenger. */
export function statementText(s) {
  const [label, amount] = DUE(s);
  return [`${BUSINESS} — Statement of account`, s.client.name, `${longDate(s.from)} to ${longDate(s.to)}`, '', `Balance before: ${php(s.opening)}`, ...s.rows.map((r) => `${longDate(r.date)}: ${r.text} (${r.ref}) ${php(r.amount)}, balance ${php(r.balance)}`), '', `${label}: ${php(amount)}`, '', NOT_OFFICIAL].join('\n');
}
/** The name of its file: only letters, digits, dots, dashes and spaces. */
export const statementFile = (s) => `Statement ${s.client.name.normalize('NFC').replace(/[^\p{L}\p{N} .-]/gu, '').trim().slice(0, 60) || 'client'} ${s.to}.pdf`;

/** The statement as a PDF, as bytes: on the quotation's paper, as many pages as it takes, each with the names of the columns. */
export function statementPdf(s, size = 'a4') {
  const p = paper('STATEMENT OF ACCOUNT', `STATEMENT OF ACCOUNT • ${longDate(s.to).toUpperCase()}`, size), { m, right } = p, [label, amount] = DUE(s);
  const COL = { text: m + 72, charge: right - 158, paid: right - 82, left: right - 6 }, num = (x, t, how) => p.say(x, 8.5, t, { color: INK, align: 'right', ...how });
  p.y -= 4;
  sides(p, [['FOR', NAMES], ...sideLines(p, s.client.name, INK), ...sideLines(p, [s.client.phone, s.client.email].filter(Boolean).join(' • ')), ...sideLines(p, s.client.address)],
    [['FROM', NAMES], [longDate(s.from), { color: INK }], ['TO', NAMES], [longDate(s.to), { color: INK }]]);
  const names = () => { p.band(19, 6); p.say(m + 6, 8, 'Day', NAMES); p.say(COL.text, 8, 'What', NAMES); for (const [k, t] of [['charge', 'Amount'], ['paid', 'Paid'], ['left', 'Balance']]) p.say(COL[k], 8, t, { ...NAMES, align: 'right' }); p.rule(-6, '#dddddd'); p.y -= 22; };
  names(); p.say(COL.text, 8.5, 'Balance before', { color: GREY }); num(COL.left, php(s.opening), { color: GREY }); p.y -= 19;
  for (const r of s.rows) {
    const lines = wrapLines(`${r.text} (${r.ref})`, 8.5, COL.charge - COL.text - 62);
    if (p.y - lines.length * 11 < 48) { p.turn(); names(); }
    p.say(m + 6, 8.5, longDate(r.date).replace(/^(\w{3})\w*/, '$1'), { color: INK }); num(cmp(r.amount, ZERO) > 0 ? COL.charge : COL.paid, php(cmp(r.amount, ZERO) > 0 ? r.amount : sub(ZERO, r.amount))); num(COL.left, php(r.balance));
    lines.forEach((ln, i) => { if (i) p.y -= 11; p.say(COL.text, 8.5, ln, { color: INK }); }); p.y -= 19;
  }
  p.room(70); p.rule(10, '#d9b7b2', 0.9); p.y -= 6; p.band(24, 9); p.figure(label.toUpperCase(), php(amount), { size: 11.5, bold: true, color: ROSE }); p.y -= 36;
  if (cmp(s.closing, ZERO) > 0) {
    p.head('SINCE WHEN', 40); p.y -= 4;
    const step = (right - m - 12) / AGES.length;
    AGES.forEach(([, name], i) => p.say(m + 6 + i * step, 7.5, name, { color: GREY })); p.y -= 12;
    AGES.forEach(([k], i) => p.say(m + 6 + i * step, 8.5, php(s.ages[k]), { color: INK })); p.y -= 26;
  }
  p.paragraph(NOT_OFFICIAL); p.y -= 22; p.thanks('Please tell us if anything here is not as you know it.');
  return p.bytes();
}
