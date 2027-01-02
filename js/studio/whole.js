// Everything of the Studio on this device that the person may see, for their own copy on GitHub and for a backup with Face ID
// (story 11.6; spec own-copies), and putting it back on another device: the records and the audit log as they are sealed, the
// keys that open them, and which of the Dressmaker's profiles is which client. What their role does not see is not in it.
import * as K from './link.js';
import { backupPair, rawKeys, keysFrom, restoreInto } from './backup.js';
import { restoreLog } from './logsync.js';
import { linksOf, keepLinks } from './people.js';
import { FIRST, spoken } from './org.js';
import { addRoom, inRoom, rooms } from './rooms.js';
import { keepPair } from '../keybox.js';
import { url64, from64 } from '../studio.js';
import { markOf, seal, unseal } from '../copies.js';

const BIG = new Set(['file', 'document']), CHUNK = 200;
/** A record without what only this device notes on it (whether it was sent). That it is not for others (`local`) goes with it. */
const bare = ({ id, type, scope, hlc, created, archived, local, body }) => ({ id, type, scope, hlc, created, archived, ...(local ? { local } : {}), body });
/** Whether this phone is the Studio's owner, among the others. */
export const owns = (S) => S.place?.state === 'in' && S.place.role === 'owner';

/**
 * For the owner: a key pair that belongs to the copies, which the Studio's keys file knows (link.js addBackup), so that a new
 * phone with a copy is the owner again. Made once, kept in `box` under the copies' own `key`; { id, pub, secret, root }, or
 * null on any other phone, and when it cannot be made now (no connection): the next copy has it.
 */
async function wayBack(S, { box, key }) {
  if (!owns(S)) return null;
  const at = inRoom('back', S.room), was = await box.get(at);
  if (was && S.me.good?.backups?.[was.id]) { try { return await unseal(key, was.id, was.sealed); } catch { /* another passkey made it: a new one */ } }
  try {
    const made = await backupPair(), back = { id: made.id, pub: url64(made.publicRaw), secret: made.secret, root: S.me.root };
    await K.addBackup(await S.remote(), S.me, made);
    await box.put(at, { id: back.id, sealed: await seal(key, back.id, back) });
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
  for (const r of await be.all({ large: false })) if (sees(r.scope)) { const big = BIG.has(r.type); counts[big ? 'files' : 'records']++; things.set(`r:${r.id}`, { v: r.local ? `${r.body.iv} ${r.local}` : r.body.iv, big, get: async () => record(r) }); }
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
  return { things, head: { keys: await rawKeys(S.keys), role: S.role, org: S.org, back: await wayBack(S, copy) }, counts };
}
/**
 * The same of every organization on this phone: the things of a further one have its room before their key. `studio(make, room)`
 * gives the session of a room (app.js studioHere), or null when nobody has used the Studio here.
 */
export async function everyStudio(studio, copy) {
  const S = await studio(false, '');
  if (!S) return null;
  const all = await studioThings(S, copy), more = {};
  for (const room of rooms().slice(1)) {
    if (!rooms().includes(room)) continue; // left while the others were read
    const x = await studioThings(await studio(true, room), copy);
    for (const [k, v] of x.things) all.things.set(`o:${room}:${k}`, v);
    for (const k of Object.keys(x.counts)) all.counts[k] += x.counts[k];
    more[room] = x.head;
  }
  return { ...all, head: { ...all.head, ...(Object.keys(more).length ? { rooms: more } : {}) } };
}

// ---------- putting it back ----------
/** A phone that is in no organization takes the keys of a backup; with the owner's `back` ({ id, pair, root }; link.js join) it is the owner of `org` again at its next sync. */
async function takeKeys(S, keys, back, org) {
  if (S.place?.state === 'in') return;
  await S.setKeys(await K.keepOld(keys, S.all, { own: true })); await S.box.put('back', back);
  if (back && !S.org) await S.setOrg(org ?? { id: null, branch: FIRST }); // saved before 1.58: there was one only
}
const logBack = (S, log) => restoreLog({ store: S.whole, box: S.box, keys: S.all, device: S.device, log });
/** What came back is noted in the log, shown, and goes to the other devices too. Its oldest records may be from before 1.58 (session.js prepare). */
async function cameBack(S, records, entries) {
  await S.box.put('prepared', null);
  await S.whole.note('restored', { title: `${records} ${records === 1 ? 'record' : 'records'}, ${entries} ${entries === 1 ? 'entry' : 'entries'} of the log` });
  S.renew(); S.soon(1000);
}
/** A backup file's Studio (backup.js readBackup) back into `S`: what was changed last stays, field by field. One of another organization is refused. Returns { restored, unread }. */
export async function putBack(S, { keys, records, log = [], back = null, org = null }) {
  if (org?.id && S.org?.id && org.id !== S.org.id) throw new Error(`That backup is of another organization, ${spoken(org.id)}. Open that one first, then restore it there.`);
  await takeKeys(S, keys, back, org);
  const done = await restoreInto(S.whole, { keys, records }), l = await logBack(S, log);
  await cameBack(S, done.restored, l.taken);
  return done;
}
/**
 * A copy's Studio back into `S`, a thing at a time, so its photos are never all in memory: `head` as studioThings() made it;
 * then `take(key, value)` for each thing, `links()`: [which profile is which client there, and here], and `end(now)`, where
 * `now(theirs, mine)` says which is which from then on.
 */
export async function studioBack(S, { keys, back, org = null }) {
  const opens = await keysFrom(keys), log = [], theirs = {}, done = { restored: 0, unread: 0 };
  await takeKeys(S, opens, back ? { id: back.id, root: back.root, pair: await keepPair({ x: back.pub, d: back.secret }, from64(back.pub)) } : null, org);
  return {
    async take(k, v) {
      if (k.startsWith('l:')) log.push(v); else if (k.startsWith('k:')) theirs[k.slice(2)] = v;
      else { const n = await restoreInto(S.whole, { keys: opens, records: [v] }); done.restored += n.restored; done.unread += n.unread; }
    },
    links: async () => [theirs, await linksOf(S)],
    async end(now) {
      const l = await logBack(S, log);
      await keepLinks(S, now(theirs, await linksOf(S)));
      await cameBack(S, done.restored, l.taken);
      return done;
    },
  };
}
/** The same for every organization in a copy, each into a room of its own. */
export async function everyStudioBack(studio, head) {
  const back = new Map([['', await studioBack(await studio(true, ''), head)]]);
  for (const [room, h] of Object.entries(head.rooms ?? {})) { addRoom(room); back.set(room, await studioBack(await studio(true, room), h)); }
  const all = (fn) => Promise.all([...back.values()].map(fn));
  return {
    take: (k, v) => { const [, room = '', own = k] = k.match(/^o:([a-z0-9]{8}):(.+)$/s) ?? []; return back.get(room)?.take(own, v); },
    links: () => all((b) => b.links()),
    end: async (now) => (await all((b) => b.end(now))).reduce((a, d) => ({ restored: a.restored + d.restored, unread: a.unread + d.unread })),
  };
}
