// Closing the books on screen (story 11.7; spec studio-accounting): up to which day they are closed, what to look at before one closes
// them, and what came out different since. The owner or accounting closes; only the owner opens them again (closing.js guard).
import { php, cmp, ZERO } from './money.js';
import { CHART } from './ledger.js';
import { periodOf, stockCheck } from './books.js';
import { valuation } from './inventory.js';
import { CLOSING, changedSince, sumsOn } from './closing.js';
import { PLACES, movesOn, standing } from './reconcile.js';
import { ROLES } from './roles.js';
import { today, h, field, input, date, section, to, page, line, note, button, need, form, fold, plural, shortDay } from './kit.js';

/** What should be settled before the books are closed up to `day`: rows, each with how it stands and the way there. */
function before(S, D, day) {
  const es = D.journal(), recs = D.live('reconcile'), due = D.due().filter((x) => x.day <= day).length, { problems } = D.state(), { apart } = stockCheck(es, valuation(D.state()));
  const row = (title, good, bad, ...way) => to(S, { title, value: good ? '✓' : bad, tone: good ? '' : 'st-late' }, ...way, 'st-before-closing');
  return [...PLACES.filter((k) => movesOn(es, k).some((m) => m.date <= day)).map((k) => { const { last } = standing(es, recs, k); return row(`${CHART[k].name} reconciled`, last && last.to >= day, last ? `up to ${shortDay(last.to, D.day)}` : 'not yet', 'reconcile', { id: String(k) }); }),
    row('Recurring expenses confirmed', !due, plural(due, 'waits', 'wait'), 'recurring', {}), row('Stock moves that fit', !problems.length, plural(problems.length, 'to check', 'to check'), 'problems', {}), row('Books and stock the same', cmp(apart, ZERO) === 0, `${php(apart)} apart`, 'report', { id: 'stock' })];
}

export const closingPages = {
  closing(S, D) {
    const c = D.closing(), { manage } = ROLES[S.role], off = c ? changedSince(D.journal(), c) : [], month = periodOf('last-month', D.day).to, first = c && c.to >= month ? D.day : month, list = h('div', {}), day = date('to', first);
    const look = () => list.replaceChildren(section('Look at these first', before(S, D, day.value || first)));
    day.addEventListener('change', look); look();
    const sums = async (at_) => sumsOn((await S.data()).journal(), at_);
    return page('Close the books', c ? `Closed up to ${shortDay(c.to, D.day)}` : 'They are open',
      c ? section('', [line('Closed up to', shortDay(c.to, D.day)), line('Closed on', shortDay(c.at, D.day))]) : null,
      off.length ? section('Different since then', [...off.map((x) => to(S, { title: CHART[x.account].name, sub: `was ${php(x.was)}`, value: php(x.now), tone: 'st-late' }, 'account', { id: String(x.account) }, 'st-closed-off')), manage ? button('These figures are right: keep them as the closed ones', async () => { await S.store.update(CLOSING, { sums: await sums(c.to) }); await S.redraw(); S.ctx.toast('Kept: the closed books have these figures now.'); }, 'cell cell-button st-closed-keep') : null],
        note('Something was recorded for the closed time by a device that did not know of the closing yet. The Audit Log says what, and who.')) : null,
      form(S, 'closing', { cls: 'st-closing-form', save: 'Close the books', saveCls: 'st-closing-go', run: async (v) => {
        need(v.to, 'to', 'Choose the last day to close.'); need(v.to <= today(), 'to', 'That day is not over yet.'); need(!c || v.to > c.to, 'to', `They are closed up to ${shortDay(c?.to, D.day)} already.`);
        await S.store.save('setting', CLOSING, { kind: 'closing', to: v.to, at: today(), why: null, sums: await sums(v.to) });
        return `The books are closed up to ${shortDay(v.to, D.day)}.`;
      } }, h('div', { class: 'group' }, field('Close them up to', day)), list),
      c && manage ? fold(S, 'closing-open', 'Open them again', () => form(S, 'closing-open', { cls: 'st-opening-form', save: 'Open them', saveCls: 'danger st-opening-go', run: async (v) => {
        need(v.why, 'why', 'Say why: the Audit Log keeps it.'); need(!v.back || v.back < c.to, 'back', 'That is not earlier.');
        await S.store.update(CLOSING, { to: v.back || null, at: today(), why: v.why, sums: v.back ? await sums(v.back) : null });
        return v.back ? `They are closed up to ${shortDay(v.back, D.day)} now.` : 'The books are open again.';
      } }, h('div', { class: 'group' }, field('Keep closed up to', date('back')), field('Why', input('why', { placeholder: 'Required' })))), 'st-add') : null,
      note(`Nothing in the closed time is added, changed or deleted any more. ${manage ? 'When you do it all the same, you are asked why, and the Audit Log keeps it.' : 'Only the owner can, and says why.'} A correction of something in the closed time goes into the books on the day it is made.`));
  },
};
