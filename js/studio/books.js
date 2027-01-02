// The atelier's books (story 11.2; spec studio-accounting): the journal made from the records, what clients and suppliers
// owe, and the periods a statement is for. Nothing here is typed in or kept: every figure comes from the records each
// time. A record that was voided keeps its entry, and a second one takes it back on the day it was voided, so a
// month that is over does not change.
import { add, mul, sub, sum, cmp, fromJSON, round, ZERO } from './money.js';
import { replay } from './inventory.js';
import { today as dayOf } from '../day.js';
import * as L from './ledger.js';

/**
 * The order each record belongs to (a payment, a stock move, a fitting, hours): the order's id. By its number for a record
 * from before 1.54; two devices offline can give two orders the same number.
 */
export function orderIds(orders) {
  const byNumber = new Map([...orders].reverse().map((o) => [o.number, o.id]));
  return (x) => x.orderId ?? byNumber.get(x.order) ?? null;
}
/** A recorded stock move with exact amounts, as inventory.js reads it. */
export const fromStock = (e) => ({ ...e, qty: fromJSON(e.qty), ...(e.price ? { price: fromJSON(e.price) } : {}) });

const voidedOn = (r) => r.voided?.at ?? dayOf(new Date(r.updated));
/** A record's entry, and what takes it back when the record was voided. One that was deleted has none: it is not among the records. */
const posted = (r, e, word) => (r.archived ? [e, L.reverse(e, { date: voidedOn(r), memo: r.voided?.why, word })] : [e]);
/**
 * The day each of `records` goes into the books: its own. One that puts another right (`replaces`), dated in a month that was
 * over by then: the day that was done, when the other one is taken back too. So that month stays as it was. In a month whose
 * books were closed halfway the record says so itself (`booked`).
 */
function bookedOn(records) {
  const by = new Map(records.map((r) => [r.id, r]));
  return (r) => {
    if (r.booked) return r.booked;
    const on = by.get(r.replaces)?.voided?.at; return on && r.date.slice(0, 7) < on.slice(0, 7) ? on : r.date; };
}
const method = (m) => (m === 'account' ? null : m || 'cash');

/**
 * The journal: `data` holds every record of each type, the voided ones too: { orders (with their price), payments,
 * expenses, payables, stock, journals, materials }. A stock move posts on the day it was made, at its batches' own cost.
 */
export function journalFrom({ orders = [], payments = [], expenses = [], payables = [], stock = [], journals = [], materials = [] }) {
  const out = [], book = (r, post, e, word) => { if (cmp(round(e.amount), ZERO) !== 0) out.push(...posted(r, post(e), word)); }; // what moves no money (an order at ₱0, a fraction of a centavo) is no entry
  const idOf = orderIds(orders), order = new Map(orders.map((o) => [o.id, o])), name = (id) => materials.find((m) => m.id === id)?.name ?? 'Material';
  for (const p of stock) if (p.kind === 'purchase') book(p, L.postPurchase, { id: p.id, date: p.at, amount: fromJSON(p.total), method: method(p.method), supplier: p.supplier });
  for (const b of payables) {
    if (b.kind === 'pay') book(b, L.postPayable, { id: b.id, date: b.date, amount: fromJSON(b.amount), method: b.method });
    else if (!b.stock) book(b, b.category ? L.postBill : L.postPurchase, { id: b.id, date: b.date, amount: fromJSON(b.owed), category: b.category, method: null, supplier: b.supplier, memo: b.ref }); // before 1.55 a bill did not say what it was for, and was posted as materials
  }
  for (const o of orders) {
    if (!o.price) continue;
    const steps = o.cost?.changes ?? [], prices = [...steps.map((c) => round(fromJSON(c.from))), fromJSON(o.price)]; // the price it was made with, and after each change
    book(o, L.postSale, { id: o.id, date: o.date, order: o.number, amount: prices[0] }, 'Cancelled');
    steps.forEach((c, i) => book(o, L.postPriceChange, { id: `${o.id}:${i + 1}`, date: c.at, order: o.number, version: c.version, amount: sub(prices[i + 1], prices[i]) }, 'Cancelled'));
  }
  const paidOn = bookedOn(payments), spentOn = bookedOn(expenses);
  for (const p of payments) book(p, L.postPayment, { id: p.id, date: paidOn(p), order: p.order, amount: fromJSON(p.amount), method: p.method });
  for (const e of expenses) book(e, L.postExpense, { id: e.id, date: spentOn(e), amount: fromJSON(e.amount), category: e.category, method: e.method, memo: e.memo });
  for (const j of journals) out.push(...posted(j, L.entry({ id: `own:${j.id}`, date: j.date, memo: j.memo, lines: j.lines.map((l) => ({ account: l.account, debit: fromJSON(l.debit ?? '0'), credit: fromJSON(l.credit ?? '0') })) })));
  // materials: each move once, with what it took from its batches; a voided one as it was before it was voided
  const events = stock.map((e) => ({ ...fromStock(e), order: idOf(e) })), now = replay(events.filter((e) => !e.archived)), then = events.some((e) => e.archived) ? replay(events) : now;
  for (const e of events) {
    if (e.kind === 'purchase') continue;
    const moves = (e.archived ? then : now).moves.filter((m) => m.event === e.id), cost = sum(moves.map((m) => m.cost)), what = name(e.material);
    const at = { id: e.id, date: e.at }, of = order.get(e.order)?.number;
    if (e.kind === 'withdrawal') book(e, L.postMaterialsUsed, { ...at, order: of ?? '', memo: `${what}${of ? `, order ${of}` : ''}`, amount: cost });
    else if (e.kind === 'remnant') book(e, L.postMaterialsBack, { ...at, order: of ?? '', memo: `${what} back in stock${of ? `, order ${of}` : ''}`, amount: cost });
    else if (e.kind === 'adjustment') book(e, L.postStockLoss, { ...at, amount: mul(cost, -1), memo: `${what}: counted (${e.note})` });
    else if (e.fromStock) book(e, L.postStockLoss, { ...at, amount: cost, memo: `${what}: ${e.reason || 'wastage'}` }); // cutting waste was in the withdrawal already
  }
  return L.journal(out);
}

/** What an entry of the books is called in front of its id, and the id of the record it comes from: ["pay", id]. */
const partsOf = (e) => e.id.replace(/^void:/, '').split(':');
/** The order an entry is about: its sale, a new price, a payment for it, or what was kept of a cancelled one. Null for any other. `D`: records.js. */
export function orderIn(D, e) { const [kind, id] = partsOf(e), r = D.kept(id); return { sale: id, change: id, pay: r && D.idOf(r), own: r?.kept }[kind] ?? null; }
/** The supplier's bill an entry is about: the bill, the purchase that made it, or what was paid of it. Null for any other. */
export function billIn(D, e) { const [kind, id] = partsOf(e); return (kind === 'bill' ? id : kind === 'ap' ? D.kept(id)?.bill : kind === 'buy' ? D.all('payable').find((b) => b.stock === id)?.id : null) ?? null; }

/**
 * The stock's value in the books against its value at batch cost: { books, stock, apart } (zero, unless something was entered by
 * hand). Each entry is whole centavos and the batch cost is not, so each may be half a centavo off: that is not apart.
 */
export function stockCheck(entries, value) {
  const books = L.balances(entries)[1200] ?? ZERO, d = sub(books, value), may = mul('0.005', entries.filter((e) => e.lines.some((l) => Number(l.account) === 1200)).length);
  return Object.freeze({ books, stock: value, apart: cmp(d, may) <= 0 && cmp(d, mul(may, -1)) >= 0 ? ZERO : d });
}

/**
 * What each order still owes (§3B): Map(order id → { total, paid, balance, status, due, late, deposit }). `deposit`: the first
 * part of its payment schedule, { amount, paid }. An order without a price has none.
 */
export function receivables(orders, payments, today) {
  const idOf = orderIds(orders);
  return new Map(orders.filter((o) => o.price).map((o) => {
    const r = L.receivable({ total: fromJSON(o.price), payments: payments.filter((p) => idOf(p) === o.id).map((p) => ({ amount: fromJSON(p.amount) })) });
    const due = o.due || (o.stage === 'Delivered' && o.deliveredAt) || '', late = !!due && due < today && cmp(r.balance, ZERO) > 0, first = o.schedule?.[0] ? round(fromJSON(o.schedule[0].amount)) : null;
    return [o.id, Object.freeze({ ...r, status: late ? 'late' : r.status, due, late, deposit: first && Object.freeze({ amount: first, paid: cmp(r.paid, first) >= 0 }) })];
  }));
}
/** Several receivables or payables together: { total, paid, balance }. */
export const totalOf = (rows) => rows.reduce((t, r) => ({ total: add(t.total, r.total ?? r.owed), paid: add(t.paid, r.paid), balance: add(t.balance, r.balance) }), { total: ZERO, paid: ZERO, balance: ZERO });

// ---------- periods ----------
export const PERIODS = Object.freeze([['month', 'This month'], ['last-month', 'Last month'], ['quarter', 'This quarter'], ['last-quarter', 'Last quarter'], ['year', 'This year'], ['last-year', 'Last year'], ['all', 'Everything']]);
const two = (n) => String(n).padStart(2, '0');
/** The first and last day of `months` months, `back` such periods before the one `today` is in (months counted from January). */
function span(today, months, back) {
  const [y, m] = today.split('-').map(Number), start = y * 12 + Math.floor((m - 1) / months) * months - back * months, end = start + months;
  const last = new Date(Date.UTC(Math.floor(end / 12), end % 12, 0)).getUTCDate(), on = (x) => `${Math.floor(x / 12)}-${two((x % 12) + 1)}`;
  return { from: `${on(start)}-01`, to: `${on(end - 1)}-${two(last)}` };
}
/** The days a period covers: { from, to } (the whole journal for 'all'). */
export function periodOf(key, today) {
  const p = { month: [1, 0], 'last-month': [1, 1], quarter: [3, 0], 'last-quarter': [3, 1], year: [12, 0], 'last-year': [12, 1] }[key];
  return p ? span(today, ...p) : { from: '', to: '9999' };
}
