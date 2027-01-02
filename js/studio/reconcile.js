// Reconciling (story 11.7; spec studio-accounting): an account of the books against the statement of the bank or the e-wallet. A
// statement is a record of its own: the account, its last day, the balance on it, and the entries that are on it, each as it
// was then. The next one begins with that balance, and says when an entry that was on an earlier one is no longer as it was.
// Pure: no store, no screen; every figure is worked out from the journal and these records.
import { add, sub, cmp, sum, toJSON, fromJSON, ZERO } from './money.js';

/** The places money is kept that have a statement, or a drawer to count (ledger.js CHART). */
export const PLACES = Object.freeze([1000, 1010, 1020, 1030, 1040]);
/** A statement's id: one for an account and a day, on whichever device it was begun. */
export const statementId = (account, to) => `reconcile-${account}-${to}`;
/** What each entry moved in `account`, the oldest first: [{ id, date, memo, amount }]; what came in is above zero. */
export const movesOn = (journal, account) => journal.map((e) => ({ id: e.id, date: e.date, memo: e.memo, amount: sum(e.lines.filter((l) => Number(l.account) === Number(account)).map((l) => sub(l.debit, l.credit))) })).filter((m) => cmp(m.amount, ZERO) !== 0);
/** The finished statements of an account, the oldest first. */
export const finished = (recs, account) => recs.filter((r) => Number(r.account) === Number(account) && r.done).sort((a, b) => a.to.localeCompare(b.to));
/** What is kept of an entry that is on a statement: enough to name it when it is gone. */
export const tick = (m) => ({ amount: toJSON(m.amount), date: m.date, memo: m.memo });

/**
 * How an account stands: { last (its last finished statement, or null), begin (the balance the next one begins with), drift (the
 * entries of finished statements that are not as they were: { id, date, memo, was, now, gone }), apart (what that comes to),
 * open (the moves that are on no finished statement yet) }.
 */
export function standing(journal, recs, account) {
  const done = finished(recs, account), last = done.at(-1) ?? null, moves = movesOn(journal, account), now = new Map(moves.map((m) => [m.id, m]));
  const ticked = new Map(done.flatMap((r) => Object.entries(r.ticked)));
  const drift = [...ticked].map(([id, t]) => ({ id, date: t.date, memo: t.memo, was: fromJSON(t.amount), now: now.get(id)?.amount ?? ZERO, gone: !now.has(id) })).filter((x) => cmp(x.was, x.now) !== 0);
  return { last, begin: last ? fromJSON(last.end) : ZERO, drift, apart: sum(drift.map((x) => sub(x.now, x.was))), open: moves.filter((m) => !ticked.has(m.id)) };
}
/** What a statement comes to with the moves `on` ticked: { inn, out, balance, left }. `left`: what is missing to its balance `end`; it is finished at zero. */
export function tally(begin, on, end) {
  const inn = sum(on.filter((m) => cmp(m.amount, ZERO) > 0).map((m) => m.amount)), out = sub(ZERO, sum(on.filter((m) => cmp(m.amount, ZERO) < 0).map((m) => m.amount))), balance = sub(add(begin, inn), out);
  return { inn, out, balance, left: sub(end, balance) };
}
/** Which entries are on a finished statement: Map("account|entry" → its last day). */
export const reconciled = (recs) => new Map(recs.filter((r) => r.done).flatMap((r) => Object.keys(r.ticked).map((id) => [`${r.account}|${id}`, r.to])));
