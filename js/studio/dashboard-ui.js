// The Dashboard (story 11.7; spec studio-screens): where the business stands, for the owner and accounting. What came of a period,
// what customers owe, what is in each place money is kept, what was spent most on, the next fittings and deliveries, and what
// waits for someone. Every figure opens what it counts, and stands beside its bar. Nothing here is kept: it is all worked out.
import { php, fromJSON, add, cmp, div, mul, fixed, sum, ZERO } from './money.js';
import * as L from './ledger.js';
import { stockCheck } from './books.js';
import { valuation } from './inventory.js';
import { billsOf } from './export.js';
import { changedSince } from './closing.js';
import { standing, PLACES } from './reconcile.js';
import { invoicesOf } from './sales-ui.js';
import { quotesOf } from './quotes-ui.js';
import { lowRows } from './stock-ui.js';
import { dueRow } from './recurring-ui.js';
import { planOf, plannedRow, AHEAD } from './today-ui.js';
import { asking } from './devices-ui.js';
import { periodPick, periodNow, said, showDays, takeAlong } from './period.js';
import { monthsFor, byMonth, moneyBy, monthName } from './sheets.js';
import { chart } from './chart.js';
import { LAST } from './orders-ui.js';
import { h, section, to, empty, plural, shortDay, plusDays } from './kit.js';

const SOON = 7, SHOWN = 5, MOST = 5, OWN_PERIOD = 'dashboard', FOR_A_PERIOD = ['report', 'account'];
const has = (x) => cmp(x, ZERO) > 0, worth = (xs) => sum(xs.map((x) => x.balance));
/** A tile: its name, when it is for, and what is in it. */
const tile = (name, sub, ...nodes) => h('section', { class: 'st-tile' }, h('h3', { class: 'st-tile-t' }, name, h('span', { class: 'st-tile-s', text: sub })), ...nodes.flat());
/**
 * Amounts as bars that begin at one line, each with its name and figure, and opening what it counts: [{ name, amount, says (its figure,
 * when it is no amount of money), page, args, tone }]. The longest is the largest; what is below zero has no bar.
 */
function bars(S, rows) {
  const most = rows.reduce((m, r) => (cmp(r.amount, m) > 0 ? r.amount : m), ZERO);
  return h('div', { class: 'group st-bars' }, ...rows.map(({ name, amount, says = php(amount), page, args = {}, tone }) => {
    const fill = h('span', { class: `st-bar-fill ${tone}` });
    fill.style.width = has(amount) ? `${fixed(mul(div(amount, most), 100), 1)}%` : '0';
    return h('button', { type: 'button', class: `cell st-bar st-to-${page}`, 'data-k': `bar:${name}`, onclick: () => { if (FOR_A_PERIOD.includes(page)) takeAlong(S, OWN_PERIOD); return S.go(page, args); } }, h('span', { class: 'st-bar-n', text: name }), h('span', { class: `st-bar-v${tone === 'st-late' && has(amount) ? ' st-late' : ''}`, text: says }), h('span', { class: 'st-bar-line', 'aria-hidden': 'true' }, fill));
  }));
}
const hero = (amount, what, bad = false) => h('p', { class: `st-hero${bad ? ' st-late' : ''}` }, h('span', { class: 'st-hero-v', text: php(amount) }), h('span', { class: 'st-hero-t', text: what }));

function profit(S, D, entries, p) {
  const i = L.incomeStatement(entries, p), at = { page: 'report', args: { id: 'income' } };
  return tile('Profit and loss', said(D, p), hero(i.net, 'Net income', cmp(i.net, ZERO) < 0), bars(S, [{ name: 'Income', amount: i.sales, tone: 'st-c1', ...at }, { name: 'Expenses', amount: add(i.cogs, i.expenses), tone: 'st-c2', ...at }]));
}
const short = (m) => monthName(m).slice(0, 3), ahead = (months) => `${short(months[0])} to ${short(months.at(-1))} ${months.at(-1).slice(0, 4)}`;
/** Income and expenses of each month, side by side; a tap on a month's figures opens its Profit and Loss. */
function months(S, D, p) {
  const ms = monthsFor(p, D.day), of = byMonth(D, ms);
  return tile('Income and expenses', ahead(ms), chart(S, 'months', { kind: 'columns', series: [{ name: 'Income', tone: 'st-c1' }, { name: 'Expenses', tone: 'st-c2' }],
    months: of.map((x) => ({ name: short(x.month), full: monthName(x.month), values: [x.income, x.expenses], more: [['Net income', x.net]], open: () => { const to_ = `${x.month}-${new Date(Date.UTC(Number(x.month.slice(0, 4)), Number(x.month.slice(5)), 0)).getUTCDate()}`; showDays(S, { from: `${x.month}-01`, to: to_ }); return S.go('report', { id: 'income' }); } })) }));
}
/** The money there is, at the end of each month; a tap opens the Cash Flow. */
function money(S, D, p) {
  const ms = monthsFor(p, D.day);
  return tile('Cash and banks', ahead(ms), chart(S, 'money', { kind: 'line', series: [{ name: D.day.startsWith(ms.at(-1)) ? 'At its end, or now' : 'At its end', tone: 'st-c3' }], months: moneyBy(D, ms).map((x) => ({ name: short(x.month), full: monthName(x.month), values: [x.money], open: () => S.go('report', { id: 'cash' }) })) }));
}
/** How many garments are at each stage, in the order they go through them. */
function stages(S, D) {
  const at = D.stages().filter((s) => s !== LAST).map((s) => [s, D.active().filter((o) => o.stage === s).length]).filter(([, n]) => n), none = D.active().length === 0;
  return tile('Garments being made', 'now', none ? h('div', { class: 'group' }, empty('Nothing is being made now.')) : bars(S, at.map(([name, n]) => ({ name, amount: { n: BigInt(n), d: 1n }, says: String(n), page: 'order-list', args: { id: name }, tone: 'st-c1' }))));
}
function owed(S, D) {
  const all = invoicesOf(D).filter((x) => has(x.balance)), late = all.filter((x) => x.state === 'late'), rest = all.filter((x) => x.state !== 'late'), from = plusDays(D.day, -30), got = D.live('payment').filter((x) => x.date > from && x.date <= D.day);
  return tile('Invoices', 'now', hero(worth(all), 'Unpaid'), bars(S, [{ name: `Overdue (${late.length})`, amount: worth(late), page: 'invoices', args: { id: 'late' }, tone: 'st-late' }, { name: `Not due yet (${rest.length})`, amount: worth(rest), page: 'invoices', args: { id: 'notdue' }, tone: 'st-rest' }, { name: 'Paid in 30 days', amount: sum(got.map((x) => fromJSON(x.amount))), page: 'payments', tone: 'st-good' }]));
}
function places(S, D, entries) {
  const by = L.balances(entries), recs = D.live('reconcile');
  return tile('Bank accounts', 'now', h('div', { class: 'group' }, ...PLACES.filter((k) => k !== 1040 || by[k]).map((k) => { const { last } = standing(entries, recs, k), now = by[k] ?? ZERO; return to(S, { title: L.CHART[k].name, sub: last ? `reconciled up to ${shortDay(last.to, D.day)}` : '', value: php(now), tone: cmp(now, ZERO) < 0 ? 'st-late' : '' }, 'account', { id: String(k) }, 'st-place-row'); }), to(S, 'Reconcile', 'reconcile', {}, 'st-new')));
}
function spent(S, D, entries, p) {
  const all = Object.entries(L.balances(entries, p)).filter(([k, v]) => L.CHART[k].type === 'expense' && has(v)).sort(([, a], [, b]) => cmp(b, a)), rest = all.slice(MOST);
  return tile('Expenses by kind', said(D, p), all.length ? bars(S, [...all.slice(0, MOST).map(([k, v]) => ({ name: L.CHART[k].name, amount: v, page: 'account', args: { id: k }, tone: 'st-c2' })), ...(rest.length ? [{ name: plural(rest.length, 'other kind'), amount: sum(rest.map(([, v]) => v)), page: 'report', args: { id: 'income' }, tone: 'st-c2' }] : [])]) : h('div', { class: 'group' }, empty('Nothing was spent in this period.')));
}
function next(S, D) {
  const plan = planOf(D).filter((x) => x.day <= plusDays(D.day, AHEAD));
  return tile('Fittings and deliveries', 'next 14 days', h('div', { class: 'group' }, ...plan.slice(0, SHOWN).map((x) => plannedRow(S, D, x)), plan.length > SHOWN ? to(S, `All ${plan.length}`, 'plan') : null, plan.length ? null : empty('No fittings or deliveries planned.')));
}
/** What waits for someone, the most urgent first. */
function waiting(S, D, entries) {
  const due = D.due(), bills = billsOf(D).filter((b) => has(b.balance) && b.due && b.due <= plusDays(D.day, SOON)), late = bills.filter((b) => b.status === 'overdue'), sent = quotesOf(D).filter((x) => x.v.status === 'sent'), low = lowRows(S, D).length, { problems } = D.state();
  const { apart } = stockCheck(entries, valuation(D.state())), closing = D.closing(), rows = [
    asking(S) ? to(S, { title: 'Devices in the Studio', value: asking(S), tone: 'st-late' }, 'devices', {}, 'st-asking') : null,
    closing && changedSince(entries, closing).length ? to(S, { title: 'The closed books changed', sub: `closed up to ${shortDay(closing.to, D.day)}`, tone: 'st-late', value: 'Look' }, 'closing') : null,
    ...due.slice(0, SHOWN).map((x) => dueRow(S, D, x)), due.length > SHOWN ? to(S, `All ${due.length} to confirm`, 'recurring') : null,
    bills.length ? to(S, { title: plural(bills.length, 'bill to pay', 'bills to pay'), sub: late.length ? `${late.length} overdue` : `by ${shortDay(plusDays(D.day, SOON), D.day)}`, value: php(worth(bills)), tone: late.length ? 'st-late' : '' }, 'bills', { id: late.length ? 'overdue' : 'unpaid' }, 'st-todo-bills') : null,
    sent.length ? to(S, { title: plural(sent.length, 'estimate waits for an answer', 'estimates wait for an answer') }, 'quote-list', { id: 'sent' }, 'st-todo-sent') : null, low ? to(S, { title: plural(low, 'material runs low', 'materials run low') }, 'low-list') : null,
    problems.length ? to(S, { title: plural(problems.length, 'stock move to check', 'stock moves to check'), tone: 'st-late', value: 'Look' }, 'problems') : null, cmp(apart, ZERO) !== 0 ? to(S, { title: 'Books and stock differ', value: php(apart), tone: 'st-late' }, 'report', { id: 'stock' }, 'st-apart') : null].filter(Boolean);
  return rows.length ? tile('To do', 'now', h('div', { class: 'group st-todo' }, ...rows)) : null;
}
const begin = (S) => section('Start here', [to(S, { title: 'Add a customer', sub: 'Name, contact' }, 'client-new', {}, 'st-start'), to(S, { title: 'Add a material', sub: 'What you bought, and what it cost' }, 'material-new', {}, 'st-start'), to(S, { title: 'Work out a price', sub: 'Materials and labor, three ways to price' }, 'sheet', { id: 'new' }, 'st-start')]);

export function dashboard(S, D) {
  const entries = D.journal(), p = periodNow(S, D, OWN_PERIOD), fresh = !['material', 'quotation', 'order'].some((t) => D.all(t).length); // the Dressmaker's clients are here already
  return [fresh ? begin(S) : null, periodPick(S, D, OWN_PERIOD), h('div', { class: 'st-tiles' }, waiting(S, D, entries), profit(S, D, entries, p), entries.length ? months(S, D, p) : null, owed(S, D), entries.length ? money(S, D, p) : null, places(S, D, entries), spent(S, D, entries, p), stages(S, D), next(S, D)),
    section('', [to(S, { title: 'Settings', sub: 'Prices, stages, devices, backup' }, 'settings')])];
}
