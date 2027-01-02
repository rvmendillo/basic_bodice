// Entries of the books one by one (story 11.0 §3E–G, 11.7; spec studio-accounting): what an entry says, with the way to the record it
// comes from; entries of one's own; and the exports. The reports are in reports-ui.js. Nothing of the books is kept: every entry
// is worked out from the records.
import { php, toJSON, fromJSON, add, cmp, ZERO } from './money.js';
import * as L from './ledger.js';
import { TABLES, tableCsv, filled, everything, logTable, zip } from './export.js';
import { ROLES } from './roles.js';
import { TYPES } from './store.js';
import { today, h, paidAmount, onDay, field, number, text, date, select, section, to, page, note, empty, button, need, formPage, voidAndDelete, shortDay, keepFile } from './kit.js';

/** What stands under everything that is made of the books. */
export const notOfficial = () => [note(L.ACCOUNTANT_NOTE), note(L.BIR_NOTE)];
const totalIn = (e) => e.lines.reduce((t, l) => add(t, l.debit), ZERO);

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
/** An entry in a list; `mark`: more about it. */
export const entryRow = (S, D, e, value = php(totalIn(e)), mark = '') => { const x = said(D, e); return to(S, { title: x.title, sub: [x.sub, mark].filter(Boolean).join(' · '), value }, 'entry', { id: e.id }, `st-entry${e.reverses ? ' st-gone' : ''}`); };

/** Whether an entry is on a statement of account `k` that was reconciled, in words. */
const marked = (D, k, id) => { const day = D.reconciled().get(`${k}|${id}`); return day ? `reconciled ${shortDay(day, D.day)}` : ''; };

export const bookPages = {
  entry(S, D, { id }) {
    const e = D.journal().find((x) => x.id === id), own = e?.id.startsWith('own:') ? D.get(e.id.slice(4)) : null, from = e && sourceOf(D, e);
    if (!e) return null;
    const { title, sub } = said(D, e);
    return page(title, sub, section('', e.lines.map((l) => to(S, { title: L.CHART[l.account].name, sub: marked(D, l.account, id), value: cmp(l.debit, ZERO) > 0 ? `${php(l.debit)} debit` : `${php(l.credit)} credit` }, 'account', { id: String(l.account) }))), from ? section('', [to(S, 'What it comes from', from[0], { id: from[1] }, 'st-source')]) : null,
      ...(own ? voidAndDelete(S, own, { may: !own.kept }) : []));
  },
  /** Money the owner puts in, takes out, or moves from one place to another. */
  'own-money'(S, D) {
    const places = D.methods(), account = (m) => L.METHOD_ACCOUNT[m] ?? 1040, what = select('what', [['move', 'Transfer: moved money'], ['in', 'I put money in'], ['out', 'I took money out']], 'move'), into = field('To', select('to', places, 'bank'));
    const follow = () => { into.hidden = what.value !== 'move'; };
    what.addEventListener('change', follow); follow();
    return formPage(S, 'own-money', 'Transfer, or your own money', { cls: 'st-own-money', save: 'Record it', books: 'date', run: async (v) => {
      const a = toJSON(paidAmount(v)), here_ = account(v.place), there = account(v.to), name = (m) => places.find(([k]) => k === m)[1];
      need(v.what !== 'move' || here_ !== there, 'to', 'Choose two different places.');
      const [debit, credit, memo] = { in: [here_, 3000, `Put in by the owner: ${name(v.place)}`], out: [3100, here_, `Taken out by the owner: ${name(v.place)}`], move: [there, here_, `Moved from ${name(v.place)} to ${name(v.to)}`] }[v.what];
      await S.store.create('journal', { date: onDay(v), memo: v.memo ? `${memo} (${v.memo})` : memo, lines: [{ account: debit, debit: a }, { account: credit, credit: a }] });
      return `${memo}, ${php(fromJSON(a))}.`;
    } }, h('div', { class: 'group' }, field('What', what), field('Amount (₱)', number('amount')), field('From, or where', select('place', places, 'cash')), into, field('Day', date('date', D.day)), field('Note', text('memo'))));
  },
  /** Any other entry: one account's debit, another's credit. */
  'entry-new'(S, D) {
    const accounts = Object.entries(L.CHART).map(([k, a]) => [k, `${k} ${a.name}`]);
    return formPage(S, 'entry-new', 'Journal entry', { cls: 'st-own-entry', save: 'Record the entry', books: 'date', run: async (v) => {
      const a = toJSON(paidAmount(v));
      need(v.debit !== v.credit, 'credit', 'Choose two different accounts.'); need(v.memo, 'memo', 'Say what it is for.');
      await S.store.create('journal', { date: onDay(v), memo: v.memo, lines: [{ account: Number(v.debit), debit: a }, { account: Number(v.credit), credit: a }] });
      return `Entry of ${php(fromJSON(a))} recorded.`;
    } }, h('div', { class: 'group' }, field('What it is for', text('memo', '', { placeholder: 'Required' })), field('Debit', select('debit', accounts, '6900')), field('Credit', select('credit', accounts, '1000')), field('Amount (₱)', number('amount')), field('Day', date('date', D.day))), note('For what has no form of its own here, as your accountant tells you.'));
  },
  /** The records out of the Studio, for the accountant or to keep: not encrypted, and it says so. */
  async export(S, D) {
    const save = (data, type, name) => keepFile(S, data, type, name), csv = 'text/csv', here_ = [...TABLES, logTable(await S.store.history())].filter((t) => filled(t, D)), pick = select('table', here_.map((t) => [t.id, t.name]), 'journal', 'Table');
    return page('Export', 'For your accountant, or to keep', here_.length ? section('', [button('Everything as tables (.zip)', () => save(zip(here_.map((t) => ({ name: `${t.id}.csv`, text: `\ufeff${tableCsv(t, D)}` }))), 'application/zip', `tdr-tables-${today()}.zip`), 'cell cell-button st-export-zip')]) : section('', [empty('Nothing recorded yet.')]),
      here_.length ? section('', [field('One table', pick), button('Save this table (CSV)', () => save(`\ufeff${tableCsv(here_.find((t) => t.id === pick.value), D)}`, csv, `tdr-${pick.value}-${today()}.csv`), 'cell cell-button st-export-table')]) : null,
      ROLES[S.role].manage ? section('', [button('Every record, with photos (JSON)', async () => save(await everything(S.store, Object.keys(TYPES)), 'application/json', `tdr-studio-${today()}.json`), 'cell cell-button st-export-json')]) : null,
      note('A table opens in Numbers, Excel or Google Sheets. These files are not encrypted: anyone who has them can read them. A backup, in Settings, is encrypted.'));
  },
};
