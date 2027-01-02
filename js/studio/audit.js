// The Studio's audit log (story 11.4; spec studio-audit-log; constitution VII): one entry for each thing a person does,
// written in the same step as the change itself (store.js). Every device writes a chain of its own: its entries are numbered
// without gaps, and each carries the fingerprint of the one before it, so a missing or a changed entry shows. An entry is
// sealed with the key of what it is about. Its device, number, scope and fingerprint are not, so every device can check,
// keep and put back the whole log, also the entries about money that its role may not read. Nothing here changes an entry
// that another device may have seen.
import { SCOPES, b64, sealJSON, openScoped } from './seal.js';

const enc = new TextEncoder();
/** Where an entry is kept: one device's entries stand together, in order. */
export const logKey = (d, n) => `${d}/${String(n).padStart(8, '0')}`;
const aadOf = ({ d, n, p }) => `studio-audit:${d}:${n}:${p}`;
/** An entry's fingerprint, over everything that is kept of it. The next entry carries it. */
export const printOf = async (e) => b64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode([e.d, e.n, e.s, e.p, e.iv, e.ct].join('|')))));
/** The entries that follow `last` (null: the first ones) in device `d`'s chain, for `bodies` [{ s (the scope), body }]. */
export async function entriesAfter(last, d, keys, bodies) {
  const out = [];
  for (const { s, body } of bodies) {
    const at = { d, n: (last?.n ?? 0) + 1, s, p: last ? await printOf(last) : '' };
    last = { ...at, ...(await sealJSON(keys[s], aadOf(at), body)) };
    out.push(last);
  }
  return out;
}
/** What an entry says. Refused without the key of its scope, and for one that was put under another number or device. */
export const openEntry = (keys, e) => openScoped(keys, e.s, aadOf(e), e);

/** Whether something read from GitHub is an entry of device `d` at all. */
export const isEntry = (e, d) => e?.d === d && Number.isInteger(e.n) && e.n > 0 && SCOPES.includes(e.s) && [e.p, e.iv, e.ct].every((x) => typeof x === 'string');
const alike = (a, b) => a.s === b.s && a.p === b.p && a.iv === b.iv && a.ct === b.ct;

/**
 * One device's entries here (`mine`: Map number → entry) against those on GitHub (`theirs`): { take: those to keep here,
 * wrong: the numbers that are another entry there than they should be, open: those that cannot be told yet }. `opens(e)`: true,
 * false, or null without the key to tell. What was not sealed by a device of this Studio is never taken. Of two entries
 * under one number that both open, the true one is the one whose fingerprint the next entry carries.
 */
export async function compared(mine, theirs, opens) {
  const there = new Map(theirs.map((e) => [e.n, e])), out = { take: [], wrong: [], open: [] };
  for (const t of theirs) {
    const m = mine.get(t.n);
    if (m && alike(m, t)) continue;
    const good = await opens(t);
    if (!m) { if (good !== false) out.take.push(t); else out.open.push(t.n); continue; }
    if (good === false) { out.wrong.push(t.n); continue; }
    if (good && await opens(m) === false) { out.take.push(t); continue; }
    const next = mine.get(t.n + 1) ?? there.get(t.n + 1), p = next?.p;
    if (p === await printOf(m)) out.wrong.push(t.n); else if (good && p === await printOf(t)) out.take.push(t); else out.open.push(t.n);
  }
  return out;
}

/** What does not fit in one device's chain (`entries`, in order): { missing: how many numbers are not there, changed: the numbers of those that are not what the next one says }. */
export async function checked(entries) {
  let missing = 0, before = null;
  const changed = [];
  for (const e of entries) {
    missing += e.n - (before?.n ?? 0) - 1;
    if (before?.n === e.n - 1 && e.p !== await printOf(before)) changed.push(before.n);
    before = e;
  }
  return { missing, changed };
}

// ---------- what an entry holds of a change ----------
const LONG = 300, PARTS = 40, OWN = new Set(['deleted', 'voided', 'ticked', 'sums']); // characters of one value; parts of one field that are looked at one by one; fields that say what the action itself says, or are worked out (the entries on a statement: how many, `on`, is said)
const isPlain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const picture = (v) => (typeof v === 'string' && v.startsWith('data:') ? '(a picture)' : v);
/** A value as the log keeps it: a picture only as a fact, and nothing longer than a few lines. */
function brief(v) {
  if (v === undefined || v === null || v === '') return null;
  const t = typeof v === 'string' ? picture(v) : JSON.stringify(v, (k, x) => picture(x));
  if (t.length > LONG) return `${t.slice(0, LONG)}…`;
  return typeof v === 'string' ? t : JSON.parse(t);
}
/** The fields that changed between two states of a record: [[field, before, after]]; "values.bust" for a part of one. */
export function changesOf(before, after) {
  const out = [], differ = (a, b) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null), all = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])];
  for (const k of all(before, after)) {
    const a = before[k], b = after[k];
    if (OWN.has(k) || !differ(a, b)) continue;
    const parts = (isPlain(a) || isPlain(b)) && isPlain(a ?? {}) && isPlain(b ?? {}) ? all(a ?? {}, b ?? {}) : [];
    if (parts.length && parts.length <= PARTS) for (const p of parts) { if (differ(a?.[p], b?.[p])) out.push([`${k}.${p}`, brief(a?.[p]), brief(b?.[p])]); } else out.push([k, brief(a), brief(b)]);
  }
  return out;
}
