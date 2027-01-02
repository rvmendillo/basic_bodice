// The reports, line by line (story 11.7; spec studio-accounting): what the screen shows (reports-ui.js), what a spreadsheet gets
// (rowsOf) and what the tests read are the same lines. Each report is worked out from the records `D` (records.js) for a period
// `p` { from, to }, or for the day it ends. { columns: the names of its amounts; lines: [{ name, no (an account's number), day, note,
// amounts (exact ones, words, or null), kind: '' | 'head' | 'total', to: [page, args] }] }. Pure.
import { add, sub, cmp, sum, mul, fixed, fromJSON, ZERO } from './money.js';
import * as L from './ledger.js';
import * as Rp from './reports.js';
import { orderIn, billIn } from './books.js';
import { replay, stockOf } from './inventory.js';
import { amountOf } from './units.js';
import { categoryName } from './settings.js';
import { PLACES } from './reconcile.js';
import { BUSINESS } from './paper.js';

const some = (x) => x != null && cmp(x, ZERO) !== 0, orNone = (x) => (some(x) ? x : null);
const line = (name, amounts, more = {}) => ({ name, amounts, kind: '', ...more }), head = (name) => ({ name, amounts: [], kind: 'head' }), total = (name, ...amounts) => ({ name, amounts, kind: 'total' });
const codes = (type, from = 0) => Object.keys(L.CHART).filter((k) => L.CHART[k].type === type && Number(k) >= from), COST = codes('expense').filter((k) => Number(k) < 6000);
const account = (k, amounts) => line(L.CHART[k].name, amounts, { no: k, to: ['account', { id: k }] });
/** The accounts of `list` that have a balance in `by`. */
const those = (by, list) => list.filter((k) => some(by[k])).map((k) => account(k, [by[k]]));
const within = (p, d) => d >= p.from && d <= p.to, count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const exact = (rows, k) => rows.map((x) => ({ ...x, [k]: fromJSON(x[k]) }));

// ---------- the statements ----------
export function income(D, p) {
  const i = L.incomeStatement(D.journal(), p), by = L.balances(D.journal(), p);
  return { columns: ['Amount'], lines: [head('Income'), ...those(by, codes('income')), total('Total income', i.sales), head('Cost of goods sold'), ...those(by, COST), total('Total cost of goods sold', i.cogs), total('Gross profit', i.gross),
    head('Expenses'), ...those(by, codes('expense', 6000)), total('Total expenses', i.expenses), total('Net income', i.net)] };
}
/** What the atelier has, owes and is worth at the end of the period. `balanced`: whether both sides are the same. */
export function balance(D, p) {
  const b = L.balanceSheet(D.journal(), p), by = L.balances(D.journal(), { to: p.to }), own = codes('equity');
  return { columns: ['Balance'], balanced: b.balanced, lines: [head('Assets'), ...those(by, codes('asset')), total('Total assets', b.assets), head('Liabilities'), ...those(by, codes('liability')), total('Total liabilities', b.liabilities),
    head('Equity'), ...those(by, own), line('Net income so far', [sub(b.equity, sum(own.map((k) => by[k] ?? ZERO)))], { to: ['income', {}] }), total('Total equity', b.equity), total('Total liabilities and equity', add(b.liabilities, b.equity))] };
}
export function cash(D, p) {
  const c = L.cashBySource(D.journal(), p), operating = [['Received from customers', c.customers], ['Paid to vendors', c.vendors], ['Expenses paid', c.expenses], ['Other', c.other]], owner = [['Put in by the owner', c.putIn], ['Taken out by the owner', c.takenOut]];
  const lines = (rows) => rows.filter(([, x]) => some(x)).map(([name, x]) => line(name, [x])), of = (rows) => sum(rows.map(([, x]) => x));
  return { columns: ['Amount'], lines: [head('Operating activities'), ...lines(operating), total('Net cash from operating activities', of(operating)), head('Financing activities'), ...lines(owner), total('Net cash from financing activities', of(owner)), head('Cash, bank and e-wallets'), line('At the beginning', [c.begin]), line('Net change', [sub(c.end, c.begin)]), total('At the end', c.end)] };
}
/** Every account with its balance at the end of the period, on the side it is on. */
export function trial(D, p) {
  const t = L.trialBalance(D.journal(), p);
  return { columns: ['Debit', 'Credit'], sides: true, balanced: t.balanced, lines: [...t.rows.filter((x) => some(x.debit) || some(x.credit)).map((x) => account(x.account, [orNone(x.debit), orNone(x.credit)])), total('Total', t.debit, t.credit)] };
}
/** Every account that has a balance or moved: what it began with, each entry, and the balance after it. */
export function ledger(D, p) {
  return { columns: ['Debit', 'Credit', 'Balance'], lines: Object.keys(L.CHART).map((k) => [k, L.ledgerOf(D.journal(), k, p)]).filter(([, l]) => l.rows.length || some(l.opening)).flatMap(([k, l]) => [head(`${k} ${L.CHART[k].name}`), line('Beginning balance', [null, null, l.opening]),
    ...l.rows.map((r) => line(r.entry.memo, [orNone(r.debit), orNone(r.credit), r.balance], { day: r.entry.date, to: ['entry', { id: r.entry.id }] })), total('Ending balance', null, null, l.closing)]) };
}
/** The chart of accounts: what kind each is, and its balance now. */
export function chart(D) {
  const by = L.balances(D.journal());
  return { columns: ['Type', 'Balance'], lines: Object.keys(L.CHART).map((k) => account(k, [L.kindOf(k), by[k] ?? ZERO])) };
}

// ---------- what is owed, and since when ----------
/** What is open at the end of day `day` in an account: [what it is about (`about(entry)`: an id, or null), the amount], from the books. */
function openOn(D, day, code, about) {
  const out = new Map();
  for (const e of D.journal()) {
    if (e.date > day) continue;
    const x = sum(e.lines.filter((l) => Number(l.account) === code).map((l) => (L.CHART[code].type === 'asset' ? sub(l.debit, l.credit) : sub(l.credit, l.debit))));
    if (some(x)) { const k = about(e) ?? ''; out.set(k, add(out.get(k) ?? ZERO, x)); }
  }
  return [...out].filter(([, x]) => some(x));
}
const OWN = { who: '', name: 'Journal entries', due: '' };
/** What customers owe (`ar`) or what vendors are owed (`ap`) on day `day`: each open invoice or bill, and entries of one's own in that account, so that it comes to the account's balance: [{ who, name, due, balance }]. */
export const openAr = (D, day) => openOn(D, day, 1100, (e) => orderIn(D, e)).map(([id, x]) => { const o = id && D.allOrders().find((y) => y.id === id); return o ? { who: o.client || o.clientName, name: o.clientName, due: o.due || (o.stage === 'Delivered' && o.deliveredAt) || '', balance: x } : { ...OWN, balance: x }; });
export const openAp = (D, day) => openOn(D, day, 2000, (e) => billIn(D, e)).map(([id, x]) => { const b = id && D.kept(id), s = b && D.supplierOf(b); return b ? { who: s?.id ?? b.supplier, name: s?.name ?? b.supplier ?? 'Vendor', due: b.due ?? '', balance: x } : { ...OWN, balance: x }; });
/** A/R Aging or A/P Aging on day `day`: by customer or vendor, what is not due yet and what is late, by how long. */
export function aging(D, id, day) {
  const a = Rp.aging((id === 'ar' ? openAr : openAp)(D, day), day), row = (x) => [...Rp.AGES.map(([k]) => orNone(x.ages[k])), x.total], page = id === 'ar' ? 'client' : 'supplier';
  return { columns: [...Rp.AGES.map(([, name]) => name), 'Total'], lines: [...a.by.map((x) => line(x.name, row(x), D.get(x.who) ? { to: [page, { id: x.who }] } : {})), ...(a.by.length ? [total('Total', ...row(a))] : [])] };
}

// ---------- month by month, for the charts ----------
/** The months of a chart for period `p`: its own when it has from 3 to 12, else the 6 up to its end (to this month, when it is not over): ["2026-08", …]. */
export function monthsFor(p, today) {
  const nth = (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1, last = nth(p.to < today ? p.to : today), own = p.from ? last - nth(p.from) + 1 : 0, n = own >= 3 && own <= 12 ? own : 6;
  return Array.from({ length: n }, (_, i) => last - n + 1 + i).map((m) => `${Math.floor(m / 12)}-${String((m % 12) + 1).padStart(2, '0')}`);
}
/** Each of `months` with its income, its expenses and what is left, as Profit and Loss has them. */
export const byMonth = (D, months) => months.map((month) => { const i = L.incomeStatement(D.journal(), { from: `${month}-01`, to: `${month}-31` }); return { month, income: i.sales, expenses: add(i.cogs, i.expenses), net: i.net }; });
/** The money in cash, bank and e-wallets at the end of each of `months` (now, for the one that is not over). */
export const moneyBy = (D, months) => months.map((month) => { const by = L.balances(D.journal(), { to: `${month}-31` }); return { month, money: sum(PLACES.map((k) => by[k] ?? ZERO)) }; });

// ---------- the atelier's own ----------
/** A material by its name and its colour: two colours are two materials. */
const cloth = (m) => `${m.name}${m.colour ? `, ${m.colour}` : ''}`;
const priced = (D, p) => exact(D.orders().filter((o) => o.price && within(p, o.date)), 'price');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-12" as "December 2026". */
export const monthName = (m) => `${MONTHS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`;
const sums = (rows, ks) => ks.map((k) => sum(rows.map((r) => r[k]))), ending = (rows, ks) => (rows.length ? [total('Total', ...sums(rows, ks))] : []);
export function months(D, p) {
  const of = (type) => exact(D.live(type).filter((x) => within(p, x.date)), 'amount'), rows = Rp.monthly({ orders: priced(D, p), payments: of('payment'), expenses: of('expense') }).reverse(), ks = ['sales', 'received', 'expenses', 'net'];
  return { columns: ['Sales', 'Received', 'Expenses', 'Net'], lines: [...rows.map((m) => line(monthName(m.month), ks.map((k) => m[k]))), ...ending(rows, ks)] };
}
export function profit(D, p) {
  const rows = Rp.profitability(D.orders().filter((o) => o.price && within(p, o.date)), D.costOf), ks = ['sales', 'cost', 'profit'];
  return { columns: ['Sales', 'Cost', 'Profit'], lines: [...rows.map((x) => line(x.name, ks.map((k) => x[k]), { note: count(x.orders, 'order') })), ...ending(rows, ks)] };
}
export function best(D, p) { const rows = Rp.bestSellers(priced(D, p)); return { columns: ['Sales'], lines: [...rows.map((x) => line(x.name, [x.sales], { note: count(x.count, 'order') })), ...ending(rows, ['sales'])] }; }
export function used(D, p) {
  const at = new Map(D.moves().map((m) => [m.id, m.at])), { batches, moves } = D.state(), rows = Rp.mostUsed({ batches, moves: moves.filter((m) => within(p, at.get(m.event))) }, D.all('material'));
  return { columns: ['Cost'], lines: [...rows.map((u) => line(cloth(D.get(u.material)), [u.cost], { note: amountOf(D.get(u.material), u.qty), to: ['material', { id: u.material }] })), ...ending(rows, ['cost'])] };
}
export function spent(D, p) { const rows = Rp.expensesBy(exact(D.live('expense').filter((e) => within(p, e.date)), 'amount')); return { columns: ['Amount'], lines: [...rows.map((e) => line(categoryName(e.category), [e.amount])), ...ending(rows, ['amount'])] }; }
export function made(D, p) {
  const os = priced(D, p), m = Rp.production(os, D.stages()), again = Rp.repeatRate(os), none = '—';
  return { columns: [''], lines: os.length ? [line('Being made', [String(m.active)]), line('Delivered', [String(m.delivered)]), line('Days from order to delivery, on average', [m.avgDays == null ? none : String(m.avgDays)]), line('Customers who came back', [`${again.repeat} of ${again.clients} (${fixed(mul(again.rate, 100), 0)}%)`])] : [] };
}
/** What was in stock at the end of day `day`, each batch at the price it was bought for. */
export function stock(D, day) {
  const now = day >= D.day ? D.state() : replay(D.moves().filter((m) => m.at <= day)), rows = D.all('material').map((m) => ({ m, s: stockOf(now, m.id) })).filter(({ s }) => cmp(s.value, ZERO) > 0).sort((a, b) => cmp(b.s.value, a.s.value)).map(({ m, s }) => ({ m, qty: s.qty, value: s.value }));
  return { columns: ['Value'], lines: [...rows.map(({ m, qty, value }) => line(cloth(m), [value], { note: amountOf(m, qty), to: ['material', { id: m.id }] })), ...ending(rows, ['value'])] };
}

/** A report as the rows of a spreadsheet: whose it is, its name and for when, and its lines. */
export function rowsOf({ columns, lines }, title, when) {
  const no = lines.some((l) => l.no), notes = lines.some((l) => l.note || l.day), cell = (x) => (x == null ? '' : typeof x === 'string' ? x : fixed(x, 2));
  return [[BUSINESS], [title], [when], [], [...(no ? ['No.'] : []), '', ...(notes ? [''] : []), ...columns], ...lines.map((l) => [...(no ? [l.no ?? ''] : []), l.name, ...(notes ? [l.day ?? l.note ?? ''] : []), ...l.amounts.map(cell)])];
}
