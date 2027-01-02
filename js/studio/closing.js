// Closing the books (story 11.7; spec studio-accounting, constitution VII): up to a day, they stay as they are. Before anything is
// written the store asks whether the books up to that day would differ with it (`guard`): it works them out as they would be and
// compares. So every way in is covered, also a cost of materials that moves through the batches. Only the owner may go on, and says
// why. What a device that did not know yet recorded in the closed time is shown with both figures. Pure, except for what it is given.
import { cmp, toJSON, fromJSON, ZERO } from './money.js';
import { balances } from './ledger.js';

/** The record that closes the books: one for everybody, a setting of this kind { to (up to when), at (since when), sums (sumsOn), why (they were opened again) }. */
export const CLOSING = 'setting-closing';
/** The closing in force, or null. `D`: the records (records.js). */
export const closingOf = (D) => { const r = D.get(CLOSING); return r?.to ? r : null; };
/** The records that the books are made from: anything else may change in a closed month. */
const BOOKED = new Set(['order', 'costing', 'payment', 'expense', 'payable', 'stock', 'journal', 'material']);

/** The books up to day `to`, as one text: the same when nothing in that time differs. What an entry is called is not a part of it. */
export const upTo = (journal, to) => JSON.stringify(journal.filter((e) => e.date <= to).map((e) => [e.id, e.date, e.lines.map((l) => [Number(l.account), toJSON(l.debit), toJSON(l.credit)])]));
/** What every account came to on day `to`: { account: exact text }, without those at zero. */
export const sumsOn = (journal, to) => Object.fromEntries(Object.entries(balances(journal, { to })).filter(([, v]) => cmp(v, ZERO) !== 0).map(([k, v]) => [k, toJSON(v)]));
/** The accounts that came to something else on the day the books are closed up to than when they were closed: [{ account, was, now }]. */
export function changedSince(journal, { to, sums }) {
  const now = sumsOn(journal, to);
  return [...new Set([...Object.keys(sums), ...Object.keys(now)])].sort().map((account) => ({ account: Number(account), was: fromJSON(sums[account] ?? '0'), now: fromJSON(now[account] ?? '0') })).filter((x) => cmp(x.was, x.now) !== 0);
}

/** Refused: the books are closed. `closed`: up to when (the form asks the owner why, and does it again). */
export const closedError = (to, says) => Object.assign(new Error(`The books are closed up to ${says}. Choose a later day, or let the owner do it, who says why.`), { closed: to });
/**
 * What the store asks before it writes what a person does: `changes` [{ id, type, rec }], each record as it would be. `read(recs)`
 * gives the records (records.js) as they are, or with `recs` in the place of those there are. `why()`: the owner's reason, once they gave one; `manage()`:
 * whether it is the owner, who alone opens the books again. Throws
 * closedError when the closed time would differ and there is none. Returns what the log keeps with it.
 */
export async function guard(changes, { read, why, says, manage }) {
  const back = changes.find((c) => c.id === CLOSING);
  if (back && !manage()) { const now = closingOf(await read()); if (now && (back.rec.deleted || !back.rec.to || back.rec.to < now.to)) throw new Error('Only the owner opens closed books again.'); }
  if (!changes.some((c) => BOOKED.has(c.type))) return {};
  const D = await read(), closing = closingOf(D);
  if (!closing || upTo(D.journal(), closing.to) === upTo((await read(changes.map((c) => c.rec))).journal(), closing.to)) return {};
  if (!why()) throw closedError(closing.to, says(closing.to, D.day));
  return { closed: why() };
}
