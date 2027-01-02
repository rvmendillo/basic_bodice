// Expenses that come back, on screen (story 11.7; spec studio-accounting): the plans, what is due and waits for someone to confirm it,
// and their forms. Nothing is recorded by itself: one confirms it, with another amount or day if need be, or leaves it out.
import { php, fixed, amount, round, cmp, toJSON, fromJSON, ZERO } from './money.js';
import { EVERY, nextAfter, expenseId, skipOf } from './recurring.js';
import { EXPENSES, categoryName, methodName } from './settings.js';
import { OWN } from './money-ui.js';
import { h, field, number, text, date, select, section, to, adds, page, note, empty, button, need, at, paidAmount, onDay, formPage, deleteRow, shortDay } from './kit.js';

const worth = (p) => (p.amount ? php(fromJSON(p.amount)) : ''), how = (D, m) => (m === OWN[0] ? OWN[1] : methodName(D.allMethods(), m)), often = (p) => EVERY.find(([k]) => k === p.every)[1];
const ways = (D, now) => [...D.methodsWith(now).filter(([k]) => k !== OWN[0]), OWN];
/** One that waits, in a list: what, for which day, and how much as planned. */
export const dueRow = (S, D, { plan, day }) => to(S, { title: categoryName(plan.category), sub: [shortDay(day, D.day), plan.memo].filter(Boolean).join(' · '), value: worth(plan) }, 'recurring-due', { id: expenseId(plan.id, day) }, 'st-due');
function planRow(S, D, p) {
  const next = nextAfter(p, D.day);
  return to(S, { title: categoryName(p.category), sub: [often(p), next ? `next ${shortDay(next, D.day)}` : 'over', p.memo].filter(Boolean).join(' · '), value: worth(p) }, 'recurring-edit', { id: p.id }, `st-plan-line${next ? '' : ' st-gone'}`);
}

const FIELDS = (D, p = {}) => [h('div', { class: 'group' }, field('What for', select('category', EXPENSES, p.category ?? 'rent')), field('Amount (₱)', number('amount', p.amount ? fixed(fromJSON(p.amount), 2) : '', { placeholder: 'If it is the same each time' })), field('Paid by', select('method', ways(D, p.method ?? 'bank'), p.method ?? 'bank')), field('Notes', text('memo', p.memo ?? ''))),
  h('div', { class: 'group' }, field('It comes', select('every', EVERY, p.every ?? 'month')), field('First day', date('from', p.from ?? D.day)), field('Last day', date('until', p.until ?? '')))];
/** What is typed about a plan, checked. */
function read(v) {
  const a = v.amount ? round(at('amount', () => amount(v.amount, 'The amount'))) : ZERO;
  need(v.from, 'from', 'Choose the first day.'); need(!v.until || v.until >= v.from, 'until', 'The last day is before the first.');
  return { category: v.category, amount: cmp(a, ZERO) > 0 ? toJSON(a) : '', method: v.method, memo: v.memo, every: v.every, from: v.from, until: v.until };
}
/** The last day of plan `p` that was recorded or left out, or ''. */
const handled = (D, p) => [...D.all('expense').filter((e) => e.plan === p.id).map((e) => e.planned), ...Object.keys(p).filter((k) => k.startsWith('skip:') && p[k]).map((k) => k.slice(5))].sort().at(-1) ?? '';

export const recurringPages = {
  recurring(S, D) {
    const due = D.due(), plans = D.live('recurring').sort((a, b) => categoryName(a.category).localeCompare(categoryName(b.category)) || a.from.localeCompare(b.from));
    return page('Recurring expenses', '', due.length ? section(`To confirm (${due.length})`, due.map((x) => dueRow(S, D, x))) : null,
      section('Planned', [adds(S, 'Plan an expense that comes back', 'recurring-new'), ...plans.map((p) => planRow(S, D, p)), plans.length ? null : empty('None yet: the rent, the internet, wages.')]), note('On its day the Dashboard proposes it. It is recorded once you confirm it, never by itself.'));
  },
  'recurring-new': (S, D) => formPage(S, 'recurring-new', 'A recurring expense', { cls: 'st-recurring-form', save: 'Plan it', saveCls: 'st-recurring-save', run: async (v) => { const f = read(v); await S.store.create('recurring', f); return `${categoryName(f.category)}, ${often(f).toLowerCase()}: planned.`; } }, ...FIELDS(D), note('Leave the amount empty when it differs each time: you type it when you confirm.')),
  'recurring-edit'(S, D, { id }) {
    const p = D.get(id);
    if (!p) return null;
    const x = formPage(S, `recurring-edit:${id}`, 'Change the plan', { sub: `${categoryName(p.category)}, ${often(p).toLowerCase()}`, cls: 'st-recurring-form', save: 'Save the plan', saveCls: 'st-recurring-save', run: async (v, now) => {
      const f = read(v), was = handled(now, p);
      need((f.from === p.from && f.every === p.every) || f.from > was, 'from', `It was recorded or left out up to ${shortDay(was, D.day)}: choose a later first day for the new plan.`);
      await S.store.update(id, f);
      return `${categoryName(f.category)}: saved. What was recorded stays.`;
    } }, ...FIELDS(D, p));
    x.nodes.push(section('', [deleteRow(S, p)]));
    return x;
  },
  /** One that is due: the expense as it will be recorded, with everything that can be changed; or left out. */
  'recurring-due'(S, D, { id }) {
    const x = D.due().find(({ plan, day }) => expenseId(plan.id, day) === id);
    if (!x) return null;
    const { plan, day } = x, name = `${categoryName(plan.category)}, ${shortDay(day, D.day)}`, skip = (on) => S.store.update(plan.id, { [skipOf(day)]: on });
    const p = formPage(S, `recurring-due:${id}`, name, { sub: often(plan), cls: 'st-due-form', save: 'Record the expense', saveCls: 'st-due-save', books: 'date', run: async (v) => {
      const a = paidAmount(v);
      await S.store.make('expense', id, { category: plan.category, amount: toJSON(a), method: v.method, date: onDay(v), memo: v.memo, order: null, orderId: null, plan: plan.id, planned: day });
      return `${categoryName(plan.category)}, ${php(a)}: recorded.`;
    } }, h('div', { class: 'group' }, field('Amount (₱)', number('amount', plan.amount ? fixed(fromJSON(plan.amount), 2) : '')), field('Paid by', select('method', ways(D, plan.method), plan.method)), field('Day', date('date', day)), field('Notes', text('memo', plan.memo ?? ''))), note(`Planned to be paid by ${how(D, plan.method)}.`));
    p.nodes.push(section('', [button('Leave this one out', async () => { await skip(true); await S.done(); S.ctx.toast(`${name}: left out.`, 'Undo', async () => { await skip(null); await S.redraw(); S.ctx.toast(`${name}: proposed again.`); }); }, 'cell cell-button st-due-skip'), to(S, 'Change the plan', 'recurring-edit', { id: plan.id })]));
    return p;
  },
};
