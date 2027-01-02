// Reports (story 11.7; spec studio-accounting), as QuickBooks Online has them: the statements, who owes what since when, the ledger,
// the trial balance, the journal, the chart of accounts with each account's register, and the atelier's own. Each says for which
// period it is, leads to what its figures come from, and is saved as a table for a spreadsheet. What they say: sheets.js.
import { php, add, cmp, ZERO } from './money.js';
import * as L from './ledger.js';
import * as Sh from './sheets.js';
import { csv, journalCsv } from './reports.js';
import { stockCheck } from './books.js';
import { valuation } from './inventory.js';
import { PLACES } from './reconcile.js';
import { periodNow, periodPick, said, endOf } from './period.js';
import { table, byState, WIDE } from './table.js';
import { entryRow, notOfficial } from './books-ui.js';
import { today, h, section, row, to, adds, page, line, note, button, empty, fold, shortDay, keepFile } from './kit.js';

const show = (x) => (x == null ? '' : typeof x === 'string' ? x : php(x)), has = (x) => x != null && (typeof x === 'string' ? x : cmp(x, ZERO) !== 0);
/** The reports made of lines: [name, its lines for a period, { ends: it is for the day the period ends; books: what is made of the books; says(report): a line under it; none: when it is empty }]. */
const REPORTS = Object.freeze({
  income: ['Profit and Loss', Sh.income, { books: true }],
  balance: ['Balance Sheet', Sh.balance, { books: true, ends: true, says: (r) => (r.balanced ? 'Assets are liabilities and equity: the sheet balances.' : 'The sheet does not balance: tell the maker of the app.') }],
  cash: ['Cash Flow', Sh.cash, { books: true, says: () => 'What only moved from one place to another is not in it.' }],
  ar: ['A/R Aging', (D, p) => Sh.aging(D, 'ar', endOf(D, p)), { ends: true, none: 'Nobody owes you anything.', says: () => 'By the day each invoice was due; one that was delivered without such a day, by the day of the delivery.' }],
  ap: ['A/P Aging', (D, p) => Sh.aging(D, 'ap', endOf(D, p)), { ends: true, none: 'You owe nobody anything.', says: () => 'By the day each bill was due.' }],
  trial: ['Trial Balance', Sh.trial, { books: true, ends: true, none: 'Nothing recorded yet.', says: (r) => (r.balanced ? 'Debits and credits balance.' : 'Debits and credits do not balance: tell the maker of the app.') }],
  ledger: ['General Ledger', Sh.ledger, { books: true, none: 'Nothing recorded yet.' }],
  months: ['By month', Sh.months, { none: 'Nothing in this period.', says: () => 'Net: received, less expenses.' }],
  profit: ['Profit by garment', Sh.profit, { none: 'No orders in this period.', says: () => 'Sales, less what the materials, hours, overhead and own expenses of each order really cost.' }],
  best: ['Best sellers', Sh.best, { none: 'No orders in this period.' }],
  spent: ['Expenses by category', Sh.spent, { none: 'No expenses in this period.' }],
  used: ['Most used materials', Sh.used, { none: 'No material was used in this period.' }],
  stock: ['Inventory valuation', (D, p) => Sh.stock(D, endOf(D, p)), { ends: true, none: 'Nothing is in stock.', says: () => 'Each batch at the price it was bought for, less what was used.' }],
  made: ['Production', Sh.made, { none: 'No orders in this period.' }],
});
/** For when a report is: "Jan 1 to Jan 31", or "up to Jan 31" for what stands on a day. */
const when = (D, p, ends) => said(D, ends ? { from: '', to: endOf(D, p) } : p);

// ---------- a report on screen ----------
/** One line on a phone: its last amount at the end, the others under its name. */
function lineRow(S, D, { columns, sides }, l) {
  const last = l.amounts.length - 1, other = l.amounts.slice(0, -1).map((x, i) => (has(x) ? `${columns[i]} ${show(x)}` : '')), cls = l.kind === 'total' ? 'st-total' : 'st-sub';
  if (sides && l.kind) return ['Debits', 'Credits'].map((name, i) => line(name, show(l.amounts[i]), cls));
  const side = sides ? l.amounts.findIndex(has) : last, says = { title: l.name, sub: [l.day ? shortDay(l.day, D.day) : l.note, ...(sides ? [] : other)].filter(Boolean).join(' · '), value: sides ? `${show(l.amounts[side])} ${columns[side].toLowerCase()}` : show(l.amounts[last]) };
  return l.to ? to(S, says, ...l.to, `st-report-line ${cls}`) : row({ ...says, cls: `st-report-line ${cls}` });
}
const asTable = (S, name, { columns, lines }) => h('div', { class: `group table-wrap${columns.length > 1 ? '' : ' st-narrow'}`, tabindex: 0, role: 'region', 'aria-label': name }, h('table', { class: 'st-table st-sheet' },
  h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, h('span', { class: 'st-hidden-text', text: 'Name' })), ...columns.map((c) => h('th', { scope: 'col', class: 'st-num', text: c })))),
  h('tbody', {}, ...lines.map((l) => (l.kind === 'head' ? h('tr', { class: 'st-sheet-head' }, h('th', { scope: 'colgroup', colspan: columns.length + 1, text: l.name }))
    : h('tr', { class: l.kind === 'total' ? 'st-sheet-total' : null, 'data-k': l.to ? `to:${l.to[0]}:${l.to[1].id ?? ''}` : null }, h('th', { scope: 'row' }, l.to ? button(l.name, () => S.go(...l.to), `st-open st-to-${l.to[0]}`) : l.name, l.note ? h('span', { class: 'st-row-s', text: l.note }) : null), ...l.amounts.map((x) => h('td', { class: 'st-num', text: show(x) }))))))));
/** The lines under each heading: [[heading, lines]]. */
const parts = (lines) => lines.reduce((all, l) => { if (l.kind === 'head') all.push([l.name, []]); else { if (!all.length) all.push(['', []]); all.at(-1)[1].push(l); } return all; }, []);
function drawn(S, D, id, name, r) {
  if (id === 'ledger') return section('', parts(r.lines).map(([title, lines]) => fold(S, `gl:${title}`, { title, sub: `${lines.length - 2} ${lines.length === 3 ? 'entry' : 'entries'}`, value: show(lines.at(-1).amounts[2]) }, () => lines.map((l) => lineRow(S, D, r, { ...l, amounts: l.kind || l.amounts[0] === l.amounts[1] ? [l.amounts[2]] : l.amounts })), 'st-ledger')));
  return WIDE.matches ? [asTable(S, name, r)] : parts(r.lines).map(([title, lines]) => section(title, lines.flatMap((l) => lineRow(S, D, r, l))));
}
/** Save a table of a report, for a spreadsheet: not encrypted, and it says so. */
const saves = (S, id, text) => section('', [button('Save as a table (CSV)', () => keepFile(S, `\ufeff${text()}`, 'text/csv', `tdr-${id}-${today()}.csv`), 'cell cell-button st-report-save')]);

export const reportPages = {
  report(S, D, { id }) {
    const [name, make, { ends = false, says = null, none = '', books = false } = {}] = REPORTS[id] ?? [];
    if (!name) return null;
    const p = periodNow(S, D), r = make(D, p), on = when(D, p, ends);
    return page(name, on, periodPick(S, D), r.lines.length ? drawn(S, D, id, name, r) : section('', [empty(none)]), r.lines.length && says ? note(says(r), 'st-report-says') : null, r.lines.length ? saves(S, id, () => csv(Sh.rowsOf(r, name, on))) : null, ...(books ? notOfficial() : []));
  },
  /** Every entry of the period, with the account it debits and the one it credits. */
  journal(S, D) {
    const p = periodNow(S, D), es = D.journal().filter((e) => e.date >= p.from && e.date <= p.to), on = (e, side) => e.lines.filter((l) => cmp(l[side], ZERO) > 0), names = (e, side) => on(e, side).map((l) => L.CHART[l.account].name).join(', '), worth = (e) => on(e, 'debit').reduce((t, l) => add(t, l.debit), ZERO);
    return page('Journal', said(D, p), periodPick(S, D), ...table(S, 'journal', { rows: es, what: 'entries', one: 'entry', none: 'Nothing in this period.', sort: ['date', true], cls: 'st-journal', open: (e) => ['entry', { id: e.id }], row: (e) => entryRow(S, D, e), gone: (e) => !!e.reverses,
      filters: [byState(Object.entries(L.CHART).map(([k, a]) => [k, a.name]), (e, v) => e.lines.some((l) => String(l.account) === v), 'Account', 'All accounts')],
      cols: [{ id: 'what', name: 'What', text: (e) => e.memo }, { id: 'date', name: 'Date', text: (e) => shortDay(e.date, D.day), by: (e) => e.date, day: true }, { id: 'debit', name: 'Debit', text: (e) => names(e, 'debit') }, { id: 'credit', name: 'Credit', text: (e) => names(e, 'credit') }, { id: 'amount', name: 'Amount', text: (e) => php(worth(e)), by: worth, num: true }] }),
    es.length ? saves(S, 'journal', () => journalCsv(es, L.CHART)) : null, ...notOfficial());
  },
  /** The chart of accounts: each opens its register. */
  accounts(S, D) {
    const r = Sh.chart(D), rows = r.lines.map((l) => ({ k: l.no, name: l.name, type: l.amounts[0], balance: l.amounts[1] })), open = (x) => ['account', { id: x.k }];
    return page('Chart of Accounts', 'Balances now', ...table(S, 'accounts', { rows, what: 'accounts', none: '', sort: ['no', false], cls: 'st-accounts', open, row: (x) => to(S, { title: x.name, sub: `${x.k} · ${x.type}`, value: php(x.balance) }, ...open(x), 'st-account'), acts: (x) => [['Register', ...open(x)], ...(PLACES.includes(Number(x.k)) ? [['Reconcile', 'reconcile', { id: x.k }]] : [])],
      filters: [byState(L.ACCOUNT_KINDS.map((t) => [t, t]), (x, v) => x.type === v, 'Type', 'All types')],
      cols: [{ id: 'name', name: 'Account', text: (x) => x.name }, { id: 'no', name: 'No.', text: (x) => x.k }, { id: 'type', name: 'Type', text: (x) => x.type }, { id: 'balance', name: 'Balance', text: (x) => php(x.balance), by: (x) => x.balance, num: true }] }), saves(S, 'accounts', () => csv(Sh.rowsOf(r, 'Chart of Accounts', shortDay(D.day, '0')))));
  },
  /** An account's register: what it began the period with, each entry with the balance after it, and what was reconciled. */
  account(S, D, { id }) {
    const a = L.CHART[id], p = periodNow(S, D), l = a && L.ledgerOf(D.journal(), id, p), mark = (r) => { const d = D.reconciled().get(`${id}|${r.entry.id}`); return d ? `reconciled ${shortDay(d, D.day)}` : ''; }, x = (v) => (has(v) ? php(v) : '');
    if (!a) return null;
    const rows = l.rows.map((r, n) => ({ ...r, n }));
    return page(a.name, `Account ${id} · ${said(D, p)}`, periodPick(S, D), section('', [line('Beginning balance', php(l.opening)), line('Ending balance', php(l.closing), 'st-total st-closing'), PLACES.includes(Number(id)) ? to(S, 'Reconcile', 'reconcile', { id }) : null]),
      ...table(S, `account:${id}`, { rows, what: 'entries', one: 'entry', none: 'Nothing in this period.', sort: ['date', true], cls: 'st-register', open: (r) => ['entry', { id: r.entry.id }], row: (r) => entryRow(S, D, r.entry, has(r.debit) ? `${php(r.debit)} debit` : `${php(r.credit)} credit`, mark(r)), gone: (r) => !!r.entry.reverses,
        cols: [{ id: 'what', name: 'What', text: (r) => r.entry.memo }, { id: 'date', name: 'Date', text: (r) => shortDay(r.entry.date, D.day), by: (r) => r.n, day: true }, { id: 'debit', name: 'Debit', text: (r) => x(r.debit), by: (r) => r.debit, num: true }, { id: 'credit', name: 'Credit', text: (r) => x(r.credit), by: (r) => r.credit, num: true }, { id: 'balance', name: 'Balance', text: (r) => php(r.balance), by: (r) => r.balance, num: true },
          ...(PLACES.includes(Number(id)) ? [{ id: 'mark', name: 'Statement', text: mark }] : [])] }),
      rows.length ? saves(S, `account-${id}`, () => csv(Sh.rowsOf({ columns: ['Date', 'Debit', 'Credit', 'Balance'], lines: [{ name: 'Beginning balance', amounts: ['', '', '', l.opening] }, ...rows.map((r) => ({ name: r.entry.memo, amounts: [r.entry.date, has(r.debit) ? r.debit : '', has(r.credit) ? r.credit : '', r.balance] }))] }, `${id} ${a.name}`, said(D, p)))) : null);
  },
};

// ---------- the tab ----------
export function reports(S, D) {
  const es = D.journal(), p = periodNow(S, D), at = (id, value = '') => to(S, { title: REPORTS[id][0], value }, 'report', { id }, 'st-report'), total = (id) => show(REPORTS[id][1](D, p).lines.at(-1)?.amounts.at(-1)), { apart, books, stock } = stockCheck(es, valuation(D.state())), closing = D.closing();
  return [cmp(apart, ZERO) === 0 ? null : note(`The books have ${php(books)} of materials; the stock is worth ${php(stock)}. ${php(apart)} apart: look at the journal entries for "Inventory", or a stock move to check.`, 'st-apart'), periodPick(S, D),
    h('div', { class: 'st-columns' }, section('Business overview', [at('income', total('income')), at('balance', php(L.balanceSheet(es, p).assets)), at('cash', total('cash')), at('months')]),
    section('Who owes you', [at('ar', total('ar')), to(S, 'Unpaid invoices', 'invoices', { id: 'unpaid' }), to(S, 'Statement of account', 'statement')]), section('What you owe', [at('ap', total('ap')), to(S, 'Unpaid bills', 'bills', { id: 'unpaid' })]),
    section('For the accountant', [at('ledger'), at('trial'), to(S, { title: 'Journal', value: String(es.filter((e) => e.date >= p.from && e.date <= p.to).length) }, 'journal'), to(S, 'Chart of Accounts', 'accounts'), to(S, 'Reconcile', 'reconcile'), to(S, { title: 'Close the books', value: closing ? `closed up to ${shortDay(closing.to, D.day)}` : '' }, 'closing'),
      adds(S, 'Journal entry', 'entry-new'), adds(S, 'Transfer, or your own money', 'own-money'), to(S, { title: 'Audit Log', sub: 'Who did what, and when' }, 'audit'), to(S, 'Export all tables', 'export')]),
    section('Sales, expenses and stock', ['profit', 'best', 'spent', 'used', 'stock', 'made'].map((id) => at(id)))), ...notOfficial()];
}
