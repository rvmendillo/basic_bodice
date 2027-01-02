// Expenses that come back (story 11.7; spec studio-accounting): the rent, the internet, wages. A plan (a record of its own) says
// what for, how much, paid how, how often and from which day. What is due follows from that and from the expenses made from it;
// nothing is recorded by itself. Pure: no store, no screen.
import { plusDays } from '../day.js';

export const EVERY = Object.freeze([['week', 'Every week'], ['two-weeks', 'Every two weeks'], ['month', 'Every month'], ['quarter', 'Every three months'], ['year', 'Every year']]);
const MONTHS = { month: 1, quarter: 3, year: 12 }, DAYS = { week: 7, 'two-weeks': 14 }, two = (n) => String(n).padStart(2, '0');
/** The `i`th day of a plan after its first. A month later is the same day of the month, or that month's last when it is shorter. */
function dayAt({ from, every }, i) {
  if (DAYS[every]) return plusDays(from, i * DAYS[every]);
  const [y, m, d] = from.split('-').map(Number), at = y * 12 + m - 1 + i * MONTHS[every], year = Math.floor(at / 12), month = at % 12;
  return `${year}-${two(month + 1)}-${two(Math.min(d, new Date(Date.UTC(year, month + 1, 0)).getUTCDate()))}`;
}
/** The days of plan `p` from its first to `until`, or to its own last one (`p.until`). */
export function daysOf(p, until) {
  const out = [];
  for (let i = 0; ; i++) { const day = dayAt(p, i); if (day > until || (p.until && day > p.until)) return out; out.push(day); }
}
/** The next day of plan `p` after `day`, or null when it is over. */
export function nextAfter(p, day) {
  for (let i = 0; ; i++) { const next = dayAt(p, i); if (p.until && next > p.until) return null; if (next > day) return next; }
}
/** The id of the expense of plan `plan` for `day`: the same on every device, so two that confirm it make one. */
export const expenseId = (plan, day) => `recurring-${plan}-${day}`;
/** The field of a plan that says that `day` was left out. */
export const skipOf = (day) => `skip:${day}`;
/** What waits to be confirmed on `today`: [{ plan, day }], the longest waiting first. `expenses`: every one there is, the void ones too: those were recorded, and taken back for a reason. */
export function dueNow(plans, expenses, today) {
  const made = new Set(expenses.filter((e) => e.plan).map((e) => expenseId(e.plan, e.planned)));
  return plans.flatMap((plan) => daysOf(plan, today).filter((day) => !plan[skipOf(day)] && !made.has(expenseId(plan.id, day))).map((day) => ({ plan, day }))).sort((a, b) => a.day.localeCompare(b.day) || String(a.plan.created).localeCompare(String(b.plan.created)));
}
