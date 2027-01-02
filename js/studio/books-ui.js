// The books (story 11.0 §3E–G, 11.2; spec studio-accounting): the statements for a period, the journal, each account's ledger,
// entries of the owner's own, and the exports. Every figure is worked out from the records, and an entry leads to the record
// it comes from.
import { php, toJSON, fromJSON, add, cmp, ZERO } from './money.js';
import * as L from './ledger.js';
import { PERIODS, periodOf, stockCheck } from './books.js';
import { valuation } from './inventory.js';
import { TABLES, tableCsv, filled, everything, logTable, zip } from './export.js';
import { ROLES } from './roles.js';
import { TYPES } from './store.js';
import { today, h, paidAmount, onDay, field, number, text, date, select, section, to, adds, page, line, note, empty, button, need, formPage, voidAndDelete, list, shortDay } from './kit.js';

const periodNow = (S, D) => periodOf(S.shown.period ?? 'month', D.day), periodName = (S) => PERIODS.find(([k]) => k === (S.shown.period ?? 'month'))[1];
const periodPick = (S) => { const s = select('period', PERIODS, S.shown.period ?? 'month', 'Period'); s.addEventListener('change', () => { S.shown.period = s.value; return S.redraw(); }); return h('div', { class: 'group' }, field('Period', s)); };
const notes = () => [note(L.ACCOUNTANT_NOTE), note(L.BIR_NOTE)], until = (p, D) => (p.to === '9999' || p.to > D.day ? 'today' : shortDay(p.to, D.day));
const within = (D, p) => D.journal().filter((e) => e.date >= p.from && e.date <= p.to), totalIn = (e) => e.lines.reduce((t, l) => add(t, l.debit), ZERO);

export function books(S, D) {
  const entries = D.journal(), p = periodNow(S, D), check = stockCheck(entries, valuation(D.state()));
  return [cmp(check.apart, ZERO) === 0 ? null : note(`The books have ${php(check.books)} of materials; the stock is worth ${php(check.stock)}. ${php(check.apart)} apart: look at the entries of your own for "Inventory", or a stock move to check on Today.`, 'st-apart'),
    periodPick(S), section('Statements', [to(S, { title: 'Income', value: `${php(L.incomeStatement(entries, p).net)} net` }, 'income'), to(S, { title: 'Cash', value: php(L.cashFlow(entries, p).net) }, 'cash'), to(S, { title: 'Balance sheet', value: php(L.balanceSheet(entries, p).assets) }, 'balance')]),
    section('The books', [to(S, { title: 'Journal', value: String(within(D, p).length) }, 'journal'), to(S, 'Accounts, trial balance', 'accounts'), adds(S, 'Money you put in, took out or moved', 'own-money'), adds(S, 'Another journal entry', 'entry-new')]),
    section('', [to(S, { title: 'Audit log', sub: 'Who did what, and when' }, 'audit'), to(S, 'Export for your accountant', 'export')]), ...notes()];
}

/** The page of the record an entry comes from: [page, id], or null. */
function sourceOf(D, e) {
  const [kind, id] = e.id.replace(/^void:/, '').split(':'), r = D.get(id);
  if (!r || kind === 'own') return null;
  if (r.kind === 'purchase') return r.archived ? ['move', id] : ['batch', r.batch];
  if (r.kind === 'bill' || r.kind === 'pay') return r.archived && r.kind === 'bill' ? null : [r.kind === 'bill' ? 'bill' : 'bill-paid', id];
  return [{ pay: 'payment', exp: 'expense', sale: 'order', change: 'order' }[kind] ?? 'move', id];
}
/** What an entry says, with the order's number under it: { title, sub }. */
const said = (D, e) => { const [, what, number] = e.memo.match(/^(.+?),? order (\S+)$/) ?? [null, e.memo]; return { title: what, sub: [shortDay(e.date, D.day), number].filter(Boolean).join(' · ') }; };
const entryRow = (S, D, e, value = php(totalIn(e))) => to(S, { ...said(D, e), value }, 'entry', { id: e.id }, `st-entry${e.reverses ? ' st-gone' : ''}`);

export const bookPages = {
  income(S, D) {
    const p = periodNow(S, D), i = L.incomeStatement(D.journal(), p), by = L.balances(D.journal(), p), of = (codes) => codes.filter((k) => by[k] && cmp(by[k], ZERO) !== 0).map((k) => line(L.CHART[k].name, php(by[k]), 'st-sub'));
    return page('Income', periodName(S), periodPick(S), section('', [line('Sales', php(i.sales)), ...of([5000, 5100, 5200]), line('Cost of what was made', php(i.cogs)), line('Gross profit', php(i.gross), 'st-total')]),
      section('', [...of(Object.keys(L.CHART).filter((k) => L.CHART[k].type === 'expense' && Number(k) >= 6000)), line('Expenses', php(i.expenses)), line('Net income', php(i.net), 'st-total st-net')]), ...notes());
  },
  cash(S, D) {
    const c = L.cashFlow(D.journal(), periodNow(S, D));
    return page('Cash', periodName(S), periodPick(S), section('', [line('Came in', php(c.inflow)), line('Went out', php(c.outflow)), line('Change', php(c.net), 'st-total')]), note('Through cash, the bank and the e-wallets.'), ...notes());
  },
  balance(S, D) {
    const p = periodNow(S, D), b = L.balanceSheet(D.journal(), p), by = L.balances(D.journal(), { to: p.to }), of = (type) => Object.keys(L.CHART).filter((k) => L.CHART[k].type === type && by[k] && cmp(by[k], ZERO) !== 0).map((k) => line(L.CHART[k].name, php(by[k]), 'st-sub'));
    return page('Balance sheet', `Up to ${until(p, D)}`, periodPick(S), section('', [...of('asset'), line('What the atelier has', php(b.assets), 'st-total')]), section('', [...of('liability'), line('What it owes', php(b.liabilities), 'st-total')]), section('', [line('What is the owner\'s', php(b.equity), 'st-total')]),
      note(b.balanced ? 'What it has is what it owes and what is the owner\'s: the sheet balances.' : 'The sheet does not balance: tell the maker of the app.', 'st-balanced'), ...notes());
  },
  /** The accounts with their balances: the trial balance. Each opens its ledger. */
  accounts(S, D) {
    const p = periodNow(S, D), t = L.trialBalance(D.journal(), p), side = (x) => (cmp(x.debit, ZERO) > 0 ? `${php(x.debit)} debit` : `${php(x.credit)} credit`);
    return page('Accounts', `Trial balance, up to ${until(p, D)}`, periodPick(S), section('', t.rows.length ? [...t.rows.map((x) => to(S, { title: L.CHART[x.account].name, sub: x.account, value: side(x) }, 'account', { id: x.account }, 'st-account')), line('Debits', php(t.debit), 'st-total'), line('Credits', php(t.credit), 'st-total')] : [empty('Nothing recorded yet.')]),
      t.rows.length ? note(t.balanced ? 'Debits and credits balance.' : 'Debits and credits do not balance.', 'st-balanced') : null, ...notes());
  },
  account(S, D, { id }) {
    const a = L.CHART[id], l = a && L.ledgerOf(D.journal(), id, periodNow(S, D));
    if (!a) return null;
    return page(a.name, `Account ${id} · ${periodName(S)}`, periodPick(S), section('', [line('Before this period', php(l.opening)), ...l.rows.map((r) => entryRow(S, D, r.entry, `${cmp(r.debit, ZERO) > 0 ? `${php(r.debit)} debit` : `${php(r.credit)} credit`}`)), line('At its end', php(l.closing), 'st-total')]));
  },
  journal(S, D) {
    const es = within(D, periodNow(S, D)).reverse();
    return page('Journal', periodName(S), periodPick(S), list(S, 'journal', es.map((e) => ({ text: `${e.memo} ${e.ref ?? ''} ${e.lines.map((l) => L.CHART[l.account].name).join(' ')}`, make: () => entryRow(S, D, e) })), { cls: 'st-journal', what: 'the journal', none: 'Nothing in this period.' }), ...notes());
  },
  entry(S, D, { id }) {
    const e = D.journal().find((x) => x.id === id), own = e?.id.startsWith('own:') ? D.get(e.id.slice(4)) : null, from = e && sourceOf(D, e);
    if (!e) return null;
    const { title, sub } = said(D, e);
    return page(title, sub, section('', e.lines.map((l) => line(L.CHART[l.account].name, cmp(l.debit, ZERO) > 0 ? `${php(l.debit)} debit` : `${php(l.credit)} credit`))), from ? section('', [to(S, 'What it comes from', from[0], { id: from[1] }, 'st-source')]) : null,
      ...(own ? voidAndDelete(S, own, { may: !own.kept }) : []));
  },
  /** Money the owner puts in, takes out, or moves from one place to another. */
  'own-money'(S, D) {
    const places = D.methods(), account = (m) => L.METHOD_ACCOUNT[m] ?? 1040, what = select('what', [['in', 'I put money in'], ['out', 'I took money out'], ['move', 'I moved money']], 'in'), into = field('To', select('to', places, 'bank'));
    const follow = () => { into.hidden = what.value !== 'move'; };
    what.addEventListener('change', follow); follow();
    return formPage(S, 'own-money', 'Your own money', { cls: 'st-own-money', save: 'Record it', run: async (v) => {
      const a = toJSON(paidAmount(v)), here_ = account(v.place), there = account(v.to), name = (m) => places.find(([k]) => k === m)[1];
      need(v.what !== 'move' || here_ !== there, 'to', 'Choose two different places.');
      const [debit, credit, memo] = { in: [here_, 3000, `Put in by the owner: ${name(v.place)}`], out: [3100, here_, `Taken out by the owner: ${name(v.place)}`], move: [there, here_, `Moved from ${name(v.place)} to ${name(v.to)}`] }[v.what];
      await S.store.create('journal', { date: onDay(v), memo: v.memo ? `${memo} (${v.memo})` : memo, lines: [{ account: debit, debit: a }, { account: credit, credit: a }] });
      return `${memo}, ${php(fromJSON(a))}.`;
    } }, h('div', { class: 'group' }, field('What', what), field('Amount (₱)', number('amount')), field('Where', select('place', places, 'cash')), into, field('Day', date('date', D.day)), field('Note', text('memo'))));
  },
  /** Any other entry: one account's debit, another's credit. */
  'entry-new'(S, D) {
    const accounts = Object.entries(L.CHART).map(([k, a]) => [k, `${k} ${a.name}`]);
    return formPage(S, 'entry-new', 'Another journal entry', { cls: 'st-own-entry', save: 'Record the entry', run: async (v) => {
      const a = toJSON(paidAmount(v));
      need(v.debit !== v.credit, 'credit', 'Choose two different accounts.'); need(v.memo, 'memo', 'Say what it is for.');
      await S.store.create('journal', { date: onDay(v), memo: v.memo, lines: [{ account: Number(v.debit), debit: a }, { account: Number(v.credit), credit: a }] });
      return `Entry of ${php(fromJSON(a))} recorded.`;
    } }, h('div', { class: 'group' }, field('What it is for', text('memo', '', { placeholder: 'Required' })), field('Debit', select('debit', accounts, '6900')), field('Credit', select('credit', accounts, '1000')), field('Amount (₱)', number('amount')), field('Day', date('date', D.day))), note('For what has no form of its own here, as your accountant tells you.'));
  },
  /** The records out of the Studio, for the accountant or to keep: not encrypted, and it says so. */
  async export(S, D) {
    const save = async (data, type, name) => { await S.ctx.deliver(new Blob([data], { type }), name); await S.store.note('export', { scope: 'finance', title: name }); S.ctx.toast(`${name}: saved. It is not encrypted, so keep it safe.`); }, csv = 'text/csv', here_ = [...TABLES, logTable(await S.store.history())].filter((t) => filled(t, D)), pick = select('table', here_.map((t) => [t.id, t.name]), 'journal', 'Table');
    return page('Export', 'For your accountant, or to keep', here_.length ? section('', [button('Everything as tables (.zip)', () => save(zip(here_.map((t) => ({ name: `${t.id}.csv`, text: `\ufeff${tableCsv(t, D)}` }))), 'application/zip', `tdr-tables-${today()}.zip`), 'cell cell-button st-export-zip')]) : section('', [empty('Nothing recorded yet.')]),
      here_.length ? section('', [field('One table', pick), button('Save this table (CSV)', () => save(`\ufeff${tableCsv(here_.find((t) => t.id === pick.value), D)}`, csv, `tdr-${pick.value}-${today()}.csv`), 'cell cell-button st-export-table')]) : null,
      ROLES[S.role].manage ? section('', [button('Every record, with photos (JSON)', async () => save(await everything(S.store, Object.keys(TYPES)), 'application/json', `tdr-studio-${today()}.json`), 'cell cell-button st-export-json')]) : null,
      note('A table opens in Numbers, Excel or Google Sheets. These files are not encrypted: anyone who has them can read them. A backup, in Settings, is encrypted.'));
  },
};
