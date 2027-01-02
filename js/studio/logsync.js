// The audit log between devices (story 11.4; spec studio-audit-log). On the sync branch every device's entries lie in files of
// its own, audit/<device>/<first>-<last>.json, sealed as they are kept (audit.js). A device sends what it logged, takes what
// the others logged, and puts right what it can: entries of its own that are missing there or were changed, and, when its
// role reads all of the log, those of the other devices too. So deleting or changing the files on GitHub loses nothing that
// any device of the Studio still has.
import { compared, isEntry, openEntry } from './audit.js';
import { conflicted } from './sync.js';

const FILE = 1000000, TOGETHER = 6, TIDY = 40, TRIES = 3; // characters of one file; downloads at a time; files of its own before a device makes them one; times it puts one file right, in case two devices do not agree
const pathOf = (d, from, to) => `audit/${d}/${String(from).padStart(8, '0')}-${String(to).padStart(8, '0')}.json`;
const textOf = (d, entries) => JSON.stringify({ v: 1, device: d, entries: entries.map(({ n, s, p, iv, ct }) => ({ n, s, p, iv, ct })) });
/** The entries in a file's text, as they are kept here; what is none of `f`'s device and numbers is left out. */
function entriesIn(text, f) {
  try { return JSON.parse(text).entries.map((e) => ({ ...e, d: f.device })).filter((e) => isEntry(e, f.device) && e.n >= f.from && e.n <= f.to); } catch { return []; }
}
/** Entries in order, as the files to write: one for each run of numbers without a gap, none too large. */
function runs(entries) {
  const out = [];
  let size = 0;
  for (const e of entries) {
    const last = out.at(-1), long = e.ct.length + 150;
    if (last && last.at(-1).n === e.n - 1 && size + long <= FILE) { last.push(e); size += long; } else { out.push([e]); size = long; }
  }
  return out;
}
const byNumber = (entries) => new Map(entries.map((e) => [e.n, e]));
/** Whether an entry was sealed with one of `keys`: true, false, or null without a key for what it is about. */
const opener = (keys) => async (e) => ([keys, ...(keys.old ?? [])].some((k) => k[e.s]) ? openEntry(keys, e).then(() => true, () => false) : null);
/**
 * This device's own entries as they are elsewhere (`there`, in order), beyond number `sent`: they come first, and what was
 * logged here since goes after them (its storage was cleared, and it is the same device again). Returns how many came.
 */
async function joinOwn(store, device, there, sent) {
  const have = byNumber(await store.backend.entries(device, sent + 1)), other = there.find((e) => e.n > sent && have.get(e.n)?.ct !== e.ct);
  if (!other) return 0;
  if (have.size) await store.rechain(other.n, there.at(-1));
  const back = there.filter((e) => e.n >= other.n);
  await store.backend.keep(back);
  return back.length;
}
/** The log in a backup (`log`: its entries) into the one here: only what is missing. Returns { taken, unread }: entries; `unread`: sealed with keys this device does not have. */
export async function restoreLog({ store, box, keys, device, log }) {
  const by = new Map(), done = { taken: 0, unread: 0 }, opens = opener(keys);
  for (const e of log) if (isEntry(e, e.d)) { if (await opens(e) === false) done.unread++; else by.set(e.d, [...(by.get(e.d) ?? []), e]); }
  for (const [d, list] of by) {
    list.sort((a, b) => a.n - b.n);
    if (d === device) done.taken += await joinOwn(store, d, list, (await box.get('log'))?.sent ?? 0);
    else { const { take } = await compared(byNumber(await store.backend.entries(d)), list, opens); await store.backend.keep(take); done.taken += take.length; }
  }
  return done;
}

/**
 * One round for the log. `rem`: sync.js remote(); `box`: link.js kv(); `store`: the phone's own, with all keys it has;
 * `keys`: those, older ones from before this device joined marked `own`. What was read and sent is kept in `box` (`log`), so
 * a round cut short goes on from there. Returns { sent, taken, mended }: numbers of entries.
 */
export async function logRound({ rem, box, store, keys, device, tidyAt = TIDY }) {
  const be = store.backend, was = (await box.get('log')) ?? {}, now = { head: null, tree: was.tree ?? null, files: { ...was.files }, tries: { ...was.tries }, sent: was.sent ?? 0 }, done = { sent: 0, taken: 0, mended: 0 };
  const shared = { ...keys, old: (keys.old ?? []).filter((k) => !k.own) }, all = !!keys.finance; // the keys the other devices have too; a role with money reads all of the log
  const opens = opener(keys), inside = opener(shared);
  /** Whether an entry of device `d` may be written there. One of its own that it cannot open was sealed with the money key its role lost: the others have that key. */
  const may = async (d, e) => await inside(e) === true || (d === device && await opens(e) !== true);
  const keep = () => box.put('log', now), head = await rem.head();
  if (head && head === was.head && ((await be.last(device))?.n ?? 0) === now.sent) return done;
  const there = await rem.logFiles(head, now.tree);
  let again = false; // something is left to do that another round must see to

  /** Write entries of device `d` as a file, in the place of `f`, or of one with that name that does not hold them. Returns whether that was done: not when someone else was quicker. */
  async function write(d, entries, f = null) {
    const path = f?.path ?? pathOf(d, entries[0].n, entries.at(-1).n), old = f ?? there.files?.find((x) => x.path === path);
    try { now.files[path] = await rem.putLog(path, textOf(d, entries), old?.sha ?? null); return true; } catch (e) { if (!conflicted(e)) throw e; again = true; return false; }
  }

  if (there.files) {
    for (const p of Object.keys(now.files)) if (!there.files.some((f) => f.path === p)) delete now.files[p];
    const news = there.files.filter((f) => now.files[f.path] !== f.sha), mine = [], broken = []; // `broken`: files that do not hold what they should
    /** A file that was read: it is known from now on, or it does not hold what it should. */
    const settle = (f, got, right) => { if (right && byNumber(got).size === f.to - f.from + 1) now.files[f.path] = f.sha; else broken.push(f); };
    for (let i = 0; i < news.length; i += TOGETHER) {
      const some = news.slice(i, i + TOGETHER), texts = await Promise.all(some.map((f) => rem.read(f)));
      for (const [k, f] of some.entries()) {
        const got = entriesIn(texts[k], f);
        if (f.device === device) { mine.push([f, got]); continue; }
        const { take, wrong, open } = await compared(byNumber(await be.entries(f.device, f.from, f.to + 1)), got, opens);
        if (take.length) { await be.keep(take); done.taken += take.length; }
        settle(f, got, !wrong.length && !open.length);
      }
    }
    // this device's own: what is there beyond what it knows to have sent is from a round whose answer was lost, or from before
    // its storage was cleared; then what it logged since goes after that
    const sentBefore = now.sent, beyond = [];
    for (const e of mine.flatMap(([, x]) => x).sort((a, b) => a.n - b.n)) if (e.n > sentBefore && await opens(e) !== false) beyond.push(e);
    if (beyond.length) { done.taken += await joinOwn(store, device, beyond, sentBefore); now.sent = beyond.at(-1).n; }
    for (const [f, got] of mine) { const have = byNumber(await be.entries(device, f.from, f.to)); settle(f, got, got.every((e) => e.n <= now.sent && have.get(e.n)?.ct === e.ct)); }
    await keep();
    // files that hold something else, or less, than they should; then what no file holds any more
    for (const f of broken) {
      const list = f.device === device || all ? (await be.entries(f.device, f.from, f.to)).filter((e) => f.device !== device || e.n <= now.sent) : [], n = now.tries[f.path] ?? 0;
      if (!list.length || n >= TRIES || !await may(f.device, list[0])) continue;
      now.tries[f.path] = n + 1;
      if (await write(f.device, list, f)) { done.mended += list.length; if (list.length < f.to - f.from + 1) delete now.files[f.path]; }
    }
    const held = new Set(there.files.filter((f) => now.files[f.path]).flatMap((f) => Array.from({ length: f.to - f.from + 1 }, (_, i) => `${f.device}/${f.from + i}`))), gone = new Map();
    for (const [d, n] of await be.numbers()) if ((d === device ? n <= now.sent : all) && !held.has(`${d}/${n}`)) gone.set(d, [...(gone.get(d) ?? []), n]);
    for (const [d, ns] of gone) {
      const list = (await be.entries(d, Math.min(...ns), Math.max(...ns))).filter((e) => ns.includes(e.n));
      if (await may(d, list[0])) for (const part of runs(list)) if (await write(d, part)) done.mended += part.length; // not those from a Studio this device was in before
    }
  }
  now.tree = again ? null : there.tree;

  // what was logged here since; entries from before this device joined the Studio are sealed with its keys first
  let own = await be.entries(device, now.sent + 1);
  for (const e of own) if (!await may(device, e)) { await store.rechain(e.n, e.n > 1 ? (await be.entries(device, e.n - 1, e.n - 1))[0] : null); own = await be.entries(device, now.sent + 1); break; }
  for (const part of runs(own)) {
    if (!await write(device, part)) break; // it is there already, or the branch is busy
    now.sent = part.at(-1).n; done.sent += part.length; await keep();
  }

  // many small files of this device's become one
  const small = Object.keys(now.files).filter((p) => p.startsWith(`audit/${device}/`));
  if (small.length >= tidyAt) {
    const parts = runs(await be.entries(device, 1, now.sent)).map((x) => ({ path: pathOf(device, x[0].n, x.at(-1).n), text: textOf(device, x) })), names = new Set(parts.map((p) => p.path));
    try { await rem.commit(parts, small.filter((p) => !names.has(p)), `Studio: the log, ${small.length} files made ${parts.length}`); for (const p of small) delete now.files[p]; } catch (e) { if (!conflicted(e)) throw e; } // another device was writing: next time
  }
  now.head = done.sent || done.mended || again ? null : head; // after writing, the branch is looked at once more
  await keep();
  return done;
}
