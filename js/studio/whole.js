// Everything of the Studio on this device that the person may see, for their own copy on GitHub and for a backup with Face ID
// (story 11.6; spec own-copies), and putting it back on another device: the records and the audit log as they are sealed, the
// keys that open them, and which of the Dressmaker's profiles is which client. What their role does not see is not in it.
import * as K from './link.js';
import { backupPair, rawKeys, keysFrom, restoreInto } from './backup.js';
import { restoreLog } from './logsync.js';
import { remote } from './sync.js';
import { linksOf, keepLinks } from './people.js';
import { keepPair } from '../keybox.js';
import { url64, from64 } from '../studio.js';
import { markOf, seal, unseal } from '../copies.js';

const BIG = new Set(['file', 'document']), CHUNK = 200;
/** A record without what only this device notes on it (whether it was sent). */
const bare = ({ id, type, scope, hlc, created, archived, body }) => ({ id, type, scope, hlc, created, archived, body });
/** Whether this phone is the Studio's owner, among the others. */
export const owns = (S) => S.place?.state === 'in' && S.place.role === 'owner';

/**
 * For the owner: a key pair that belongs to the copies, which the Studio's keys file knows (link.js addBackup), so that a new
 * phone with a copy is the owner again. Made once, kept in `box` under the copies' own `key`; { id, pub, secret, root }, or
 * null on any other phone, and when it cannot be made now (no connection): the next copy has it.
 */
async function wayBack(S, { box, key }) {
  if (!owns(S)) return null;
  const was = await box.get('back');
  if (was && S.me.good?.backups?.[was.id]) { try { return await unseal(key, was.id, was.sealed); } catch { /* another passkey made it: a new one */ } }
  try {
    const made = await backupPair(), back = { id: made.id, pub: url64(made.publicRaw), secret: made.secret, root: S.me.root }, token = await S.ctx.token();
    await K.addBackup(remote({ token, repo: await S.ctx.repo() }), S.me, made);
    await box.put('back', { id: back.id, sealed: await seal(key, back.id, back) });
    return back;
  } catch { return null; }
}
/**
 * What a copy of Studio `S` (session.js) has: { things (copies.js makeCopy), head: { keys, role, back }, counts }. `copy`:
 * { box, key }, where the owner's way back is kept.
 */
export async function studioThings(S, copy) {
  const be = S.store.backend, sees = (x) => !!S.keys[x], things = new Map(), counts = { records: 0, files: 0, log: 0 };
  const record = (r) => (r && sees(r.scope) ? bare(r) : null);
  for (const r of await be.all({ large: false })) if (sees(r.scope)) { const big = BIG.has(r.type); counts[big ? 'files' : 'records']++; things.set(`r:${r.id}`, { v: r.body.iv, big, get: async () => record(r) }); }
  for (const id of await be.large()) { counts.files++; things.set(`r:${id}`, { v: 1, big: true, get: async () => record(await be.get(id)) }); } // a photo never changes
  let held = { of: '', list: new Map() }; // the log is read a few entries at a time
  const entry = async (d, n) => {
    const from = n - ((n - 1) % CHUNK), of = `${d}/${from}`;
    if (held.of !== of) held = { of, list: new Map((await be.entries(d, from, from + CHUNK - 1)).map((e) => [e.n, e])) };
    const e = held.list.get(n);
    return e && sees(e.s) ? e : null;
  };
  for (const [d, n] of await be.numbers()) { counts.log++; things.set(`l:${d}/${n}`, { v: 1, get: () => entry(d, n) }); }
  for (const [id, link] of Object.entries(await linksOf(S))) things.set(`k:${id}`, { v: await markOf(link), get: async () => link });
  return { things, head: { keys: await rawKeys(S.keys), role: S.role, back: await wayBack(S, copy) }, counts };
}

// ---------- putting it back ----------
/** A phone that is in no shared Studio takes the keys of a backup; with the owner's `back` ({ id, pair, root }; link.js join) it is the owner again at its next sync. */
async function takeKeys(S, keys, back) { if (S.place?.state !== 'in') { await S.setKeys(await K.keepOld(keys, S.all, { own: true })); await S.box.put('back', back); } }
const logBack = (S, log) => restoreLog({ store: S.whole, box: S.box, keys: S.all, device: S.device, log });
/** What came back is noted in the log, shown, and goes to the other devices too. */
async function cameBack(S, records, entries) {
  await S.whole.note('restored', { title: `${records} ${records === 1 ? 'record' : 'records'}, ${entries} ${entries === 1 ? 'entry' : 'entries'} of the log` });
  S.renew(); S.soon(1000);
}
/** A backup file's Studio (backup.js readBackup) back into `S`: what was changed last stays, field by field. Returns { restored, unread }. */
export async function putBack(S, { keys, records, log = [], back = null }) {
  await takeKeys(S, keys, back);
  const done = await restoreInto(S.whole, { keys, records }), l = await logBack(S, log);
  await cameBack(S, done.restored, l.taken);
  return done;
}
/**
 * A copy's Studio back into `S`, a thing at a time, so its photos are never all in memory: `head` as studioThings() made it;
 * then `take(key, value)` for each thing, and `end(links)`, where `links(theirs, mine)` says which profile is which client now.
 */
export async function studioBack(S, { keys, back }) {
  const opens = await keysFrom(keys), log = [], theirs = {}, done = { restored: 0, unread: 0 };
  await takeKeys(S, opens, back ? { id: back.id, root: back.root, pair: await keepPair({ x: back.pub, d: back.secret }, from64(back.pub)) } : null);
  return {
    async take(k, v) {
      if (k.startsWith('l:')) log.push(v); else if (k.startsWith('k:')) theirs[k.slice(2)] = v;
      else { const n = await restoreInto(S.whole, { keys: opens, records: [v] }); done.restored += n.restored; done.unread += n.unread; }
    },
    async end(links) {
      const l = await logBack(S, log);
      await keepLinks(S, links(theirs, await linksOf(S)));
      await cameBack(S, done.restored, l.taken);
      return done;
    },
  };
}
