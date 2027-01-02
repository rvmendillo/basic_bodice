// Reconciling on screen (story 11.7; spec studio-accounting): the places money is kept, each with its last statement; a new statement's
// day and balance; and what is on it, ticked until nothing is different. What is ticked stays on this device until it is
// finished (only which entries, nothing of what they say). A finished one is a page of its own, and the last can be deleted.
import { php, amount, mul, cmp, toJSON, fromJSON, ZERO } from './money.js';
import { CHART } from './ledger.js';
import { PLACES, statementId, finished, standing, tally, tick } from './reconcile.js';
import { csv } from './reports.js';
import { rowsOf } from './sheets.js';
import { periodOf } from './books.js';
import { today, h, say, field, number, date, section, to, page, line, note, empty, button, need, at, form, fold, deleteRow, keepFile, plural, shortDay } from './kit.js';

const named = (k) => CHART[k].name, place = (id) => PLACES.find((k) => String(k) === String(id));
const begunOn = (D, k) => D.live('reconcile').find((r) => Number(r.account) === k && !r.done);
/** A balance as typed: one below zero too, as a bank writes an overdraft. */
const signed = (t, what) => (/^\s*[-−]/.test(t) ? mul(amount(t.replace(/^\s*[-−]/, ''), what), -1) : amount(t, what));
const ticksOf = (id) => `ticks:${id}`;

/** What changed of entries that are on finished statements: each with what it was and is, and how far the beginning is off. */
function drifted(S, D, { drift, apart }) {
  if (!drift.length) return null;
  const known = new Set(D.journal().map((e) => e.id));
  return section('Changed since it was reconciled', [...drift.map((x) => (known.has(x.id) ? to(S, { title: x.memo, sub: `${shortDay(x.date, D.day)} · was ${php(x.was)}`, value: php(x.now), tone: 'st-late' }, 'entry', { id: x.id }, 'st-drift') : to(S, { title: x.memo, sub: `${shortDay(x.date, D.day)} · deleted`, value: php(x.was), tone: 'st-late' }, 'audit', { show: 'delete' }, 'st-drift'))), line('The beginning is off by', php(apart), 'st-total st-late')],
    note('Bring back what was deleted, or put it right. If it was never on the statement, delete that reconciliation and do it again.'));
}

/** The form that begins a statement (`r`: or changes the day or the balance of one that was begun). */
function beginning(S, D, k, last, r = null) {
  const first = last ? last.to : '', month = periodOf('last-month', D.day).to, day = r?.to ?? (month > first ? month : D.day);
  return form(S, r ? `statement:${r.id}` : `reconcile-new:${k}`, { cls: 'st-statement-form', save: r ? 'Save' : 'Begin', saveCls: 'st-statement-begin', run: async (v, now) => {
    const end = at('end', () => { need(v.end, 'end', 'Type the balance on the statement.'); return signed(v.end, 'The balance'); });
    need(v.to, 'to', 'Choose the last day of the statement.'); need(!last || v.to > last.to, 'to', `It was reconciled up to ${shortDay(last?.to, D.day)}: choose a later day.`);
    const id = statementId(k, v.to), fields = { account: k, to: v.to, end: toJSON(end), ticked: {}, on: 0, done: null };
    if (r && id === r.id) { await S.store.update(r.id, { end: fields.end }); return 'Saved.'; }
    need(!begunOn(now, k) || r, 'to', 'Another one is begun already.');
    await S.store.make('reconcile', id, fields);
    if (r) { await S.box.put(ticksOf(id), (await S.box.get(ticksOf(r.id))) ?? []); await S.store.remove([r.id], 'Another day'); }
    return `${named(k)}, up to ${shortDay(v.to, D.day)}: tick what is on the statement.`;
  } }, h('div', { class: 'group' }, field('Its last day', date('to', day)), field('Its balance (₱)', number('end', r ? php(fromJSON(r.end)).replace('₱', '') : '', { placeholder: 'Required', inputmode: 'text' }))));
}

/** A statement being ticked off. */
async function working(S, D, k, r, st) {
  const on = new Set((await S.box.get(ticksOf(r.id))) ?? []), all = [...st.open].reverse(), now = all.filter((m) => m.date <= r.to), later = all.filter((m) => m.date > r.to);
  const [inn, out, sum_, left] = ['in', 'out', 'balance', 'left'].map((c) => h('span', { class: `cell-value st-tally-${c}` }));
  const count = () => tally(st.begin, all.filter((m) => on.has(m.id)), fromJSON(r.end));
  const show = () => { const t = count(); say(inn, php(t.inn)); say(out, php(t.out)); say(sum_, php(t.balance)); say(left, php(t.left)); left.closest('.cell')?.classList.toggle('st-late', cmp(t.left, ZERO) !== 0); };
  const keep = () => S.box.put(ticksOf(r.id), [...on]);
  const box = (m) => h('label', { class: 'cell st-check st-tick' }, h('input', { type: 'checkbox', checked: on.has(m.id), 'data-id': m.id, onchange: (e) => { if (e.target.checked) on.add(m.id); else on.delete(m.id); show(); return keep(); } }),
    h('span', { class: 'st-row-m' }, h('span', { class: 'st-row-t', text: m.memo }), h('span', { class: 'st-row-s', text: shortDay(m.date, D.day) })), h('span', { class: 'st-row-v', text: php(cmp(m.amount, ZERO) < 0 ? mul(m.amount, -1) : m.amount) }));
  const some = (title, ms) => (ms.length ? section(title, [...ms.map(box), ms.length > 1 ? button('Tick all of these', async (e) => { for (const i of e.currentTarget?.closest('.group').querySelectorAll('input') ?? []) { i.checked = true; on.add(i.dataset.id); } show(); await keep(); }, 'cell cell-button st-tick-all') : null]) : null);
  const ins = (ms) => ms.filter((m) => cmp(m.amount, ZERO) > 0), outs = (ms) => ms.filter((m) => cmp(m.amount, ZERO) < 0);
  const figure = (name, el, cls = '') => h('div', { class: `cell ${cls}`.trim() }, h('span', { class: 'cell-label', text: name }), ...[el].flat());
  const finish = async () => {
    const D2 = await S.data(), s = standing(D2.journal(), D2.live('reconcile'), k), ms = s.open.filter((m) => on.has(m.id)), t = tally(s.begin, ms, fromJSON(r.end));
    if (cmp(t.left, ZERO) !== 0) throw new Error(`Not yet: ${php(t.left)} is different. Tick what is on the statement, or record what is missing.`);
    await S.store.update(r.id, { ticked: Object.fromEntries(ms.map((m) => [m.id, tick(m)])), on: ms.length, begin: toJSON(s.begin), done: today() }); await S.box.put(ticksOf(r.id), null);
    await S.done('reconciled', { id: r.id }); S.ctx.toast(`${named(k)}: reconciled up to ${shortDay(r.to, D.day)}.`);
  };
  const p = page(`Reconcile ${named(k)}`, `Statement up to ${shortDay(r.to, D.day)}`, drifted(S, D, st), h('section', { class: 'st-part st-sums' }, h('div', { class: 'group' }, line('Beginning balance', php(st.begin)), figure('Came in, ticked', inn), figure('Went out, ticked', out), figure('Comes to', sum_), line('On the statement', php(fromJSON(r.end))))),
    h('div', { class: 'st-tally' }, h('div', { class: 'group' }, figure('Difference', [left, button('Finish', finish, 'nav-text st-reconcile-finish')], 'st-total'))),
    some('Came in', ins(now)), some('Went out', outs(now)), now.length ? null : section('', [empty('Nothing is open up to that day.')]), later.length ? fold(S, `later:${r.id}`, `Dated later (${later.length})`, () => later.map(box), 'st-old') : null,
    section('Something is missing?', [to(S, 'Expense', 'expense-new'), to(S, 'Receive payment', 'payment-new'), to(S, 'Transfer, or your own money', 'own-money')]), fold(S, `statement-edit:${r.id}`, 'Change its day or balance', () => beginning(S, D, k, st.last, r), 'st-add'), section('', [deleteRow(S, r)]), note('What you tick is kept on this device until you finish.'));
  show();
  return p;
}

export const reconcilePages = {
  /** The places; or one of them (`id`: its account): the statement that is begun, or the form that begins one, and the earlier ones. */
  async reconcile(S, D, { id }) {
    const recs = D.live('reconcile'), es = D.journal(), k = place(id);
    if (!id) return page('Reconcile', 'Against the statement of the bank or the e-wallet', section('', PLACES.filter((x) => x !== 1040 || es.some((e) => e.lines.some((l) => Number(l.account) === x))).map((x) => {
      const { last, drift } = standing(es, recs, x), now = begunOn(D, x);
      return to(S, { title: named(x), sub: [now ? `begun: up to ${shortDay(now.to, D.day)}` : last ? `reconciled up to ${shortDay(last.to, D.day)}` : 'not yet', drift.length ? `${plural(drift.length, 'entry', 'entries')} changed since` : ''].filter(Boolean).join(' · '), tone: drift.length ? 'st-late' : '', value: drift.length ? 'Look' : '' }, 'reconcile', { id: String(x) }, 'st-reconcile-row');
    })), note('For cash, count the drawer: what is in it is the balance.'));
    if (!k) return null;
    const st = standing(es, recs, k), r = begunOn(D, k);
    if (r) return working(S, D, k, r, st);
    const done = finished(recs, k).reverse();
    return page(`Reconcile ${named(k)}`, '', drifted(S, D, st), section('', [line('Beginning balance', php(st.begin)), st.last ? line('Reconciled up to', shortDay(st.last.to, D.day)) : null]), beginning(S, D, k, st.last),
      done.length ? section('Earlier', done.map((x) => to(S, { title: `Up to ${shortDay(x.to, D.day)}`, sub: plural(Object.keys(x.ticked).length, 'entry', 'entries'), value: php(fromJSON(x.end)) }, 'reconciled', { id: x.id }, 'st-reconciled-row'))) : null);
  },
  /** One that is finished: what was on it, as it was then, and what of it is different now. */
  reconciled(S, D, { id }) {
    const r = D.get(id);
    if (!r?.done) return null;
    const k = Number(r.account), ms = Object.entries(r.ticked).map(([e, t]) => ({ id: e, ...t, amount: fromJSON(t.amount) })).sort((a, b) => a.date.localeCompare(b.date)), t = tally(fromJSON(r.begin ?? '0'), ms, fromJSON(r.end)), off = new Map(standing(D.journal(), [r], k).drift.map((x) => [x.id, x]));
    const sums = [['Beginning balance', fromJSON(r.begin ?? '0')], ['Came in', t.inn], ['Went out', t.out], ['Ending balance', fromJSON(r.end)]], name = `${named(k)}, up to ${shortDay(r.to, D.day)}`;
    return page(name, `Reconciled ${shortDay(r.done, D.day)}`, section('', sums.map(([n, x], i) => line(n, php(x), i === 3 ? 'st-total' : ''))),
      section(`On the statement (${ms.length})`, ms.map((m) => { const x = off.get(m.id), says = { title: m.memo, sub: [shortDay(m.date, D.day), x ? (x.gone ? 'deleted since' : `now ${php(x.now)}`) : ''].filter(Boolean).join(' · '), value: php(m.amount), tone: x ? 'st-late' : '' }; return to(S, says, ...(x?.gone ? ['audit', { show: 'delete' }] : ['entry', { id: m.id }]), 'st-on-statement'); })),
      section('', [button('Save as a table (CSV)', () => keepFile(S, `\ufeff${csv(rowsOf({ columns: ['Date', 'Amount'], lines: [...sums.slice(0, 1).map(([n, x]) => ({ name: n, amounts: ['', x] })), ...ms.map((m) => ({ name: m.memo, amounts: [m.date, m.amount] })), { name: 'Ending balance', amounts: ['', fromJSON(r.end)] }] }, `Reconciliation: ${named(k)}`, `up to ${r.to}`))}`, 'text/csv', `tdr-reconciled-${k}-${r.to}.csv`), 'cell cell-button st-report-save'), deleteRow(S, r)]));
  },
};
