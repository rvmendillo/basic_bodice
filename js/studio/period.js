// The period of a report (story 11.7; spec studio-accounting): chosen once, and the same in every report, until another is chosen.
// This or last month, quarter or year, everything, or from one day to another. The Dashboard has one of its own, which goes along
// into the report that is opened from it; a statement of account too.
import { PERIODS, periodOf } from './books.js';
import { h, button, field, date, select, shortDay } from './kit.js';

const OWN = 'own', EVER = ['', '9999'];
/** What is chosen for `what` ('books': every report; 'dashboard', 'statement'): { key, days }. */
const chosen = (S, what, first) => ((S.shown.periods ??= {})[what] ??= { key: first, days: null });
/** The first and last day: { from, to }; for everything '' and '9999'. */
export const periodNow = (S, D, what = 'books', first = 'month') => { const c = chosen(S, what, first); return c.key === OWN ? c.days : periodOf(c.key, D.day); };
/** The reports are for `days` { from, to } from now on: what a tap on a month of a chart asks for. */
export const showDays = (S, days) => { Object.assign(chosen(S, 'books', 'month'), { key: OWN, days }); };
/** The reports are for the period that `what` has: a report opened from there says the same. */
export const takeAlong = (S, what) => { Object.assign(chosen(S, 'books', 'month'), chosen(S, what, 'month')); };
const dayIn = (D, d) => shortDay(d, `${d.slice(0, 4)}-`) + (d.slice(0, 4) === D.day.slice(0, 4) ? '' : `, ${d.slice(0, 4)}`);
/** A period as one reads it: "Jan 1 to Jan 31", "up to Jan 31" for what stands at its end, "everything" when it has no end. */
export const said = (D, { from, to }) => (to === EVER[1] ? 'everything' : from === EVER[0] ? `up to ${dayIn(D, to)}` : `${dayIn(D, from)} to ${dayIn(D, to)}`);
/** The day a figure that stands at the end of the period is for: today, when the period is not over. */
export const endOf = (D, p) => (p.to > D.day ? D.day : p.to);
/** The choice at the top of a report; for days of one's own two fields, and a button that shows them. */
export function periodPick(S, D, what = 'books', first = 'month') {
  const c = chosen(S, what, first), pick = select('period', [...PERIODS, [OWN, 'Other days…']], c.key, 'Period');
  pick.addEventListener('change', () => {
    if (pick.value === OWN) { const p = periodNow(S, D, what, first); c.days = { from: p.from || `${D.day.slice(0, 4)}-01-01`, to: endOf(D, p) }; }
    c.key = pick.value; return S.redraw();
  });
  if (c.key !== OWN) return h('div', { class: 'group st-period' }, field('Period', pick));
  const from = date('from', c.days.from), to = date('to', c.days.to);
  return h('div', { class: 'group st-period' }, field('Period', pick), field('From', from), field('To', to), button('Show these days', () => {
    if (!from.value || !to.value || from.value > to.value) throw new Error('Choose a first day, and a last day that is not before it.');
    c.days = { from: from.value, to: to.value }; return S.redraw();
  }, 'cell cell-button st-period-go'));
}
