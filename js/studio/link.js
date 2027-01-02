// The Studio between devices (story 11.0 G2, G5; specs studio-data, studio-roles; constitution VII). The sync branch holds
// `keys.json` (each device's public key, role and wrapped scope keys; no names) and each device's sealed change files.
// A device joins by asking: the owner lets it in with a role, and the scope keys are wrapped to its own key pair (roles.js);
// a role without money never receives the finance key. Every sync takes this device's role and keys from the file as it is
// now. When a device is taken out, or loses its money role, the Studio gets new keys; the older ones stay in the file sealed
// under the new, so what was written before still opens, for the devices still in.
//
// Every approved device can write to the branch (they share one GitHub token), so the file is only believed as its owner
// signed it (word.js): a role, a key or a device written into it by anyone else gives nothing, and the owner's next sync
// puts the file right. Only a request to join can be written by anyone, which is why money waits for the owner's tap.
import { conflicted } from './sync.js';
import { wrapFor, lockFor, removeKeys, unwrapMine, removeDevice, ROLES, rawKey, importKey } from './roles.js';
import { signed, sign, follow, ownerKey } from './word.js';
import { newId } from './org.js';
import { url64, from64, safetyCode } from '../studio.js';
import { openPair } from '../keybox.js';
import { SCOPES, TYPES, newScopeKey, sealJSON, openJSON, openScoped, b64, unb64 } from './store.js';
import { kv as store } from '../kv.js';
export { memoryKv } from '../kv.js';

export const KEYS_PATH = 'keys.json';
const changesAad = (scope) => `studio-changes:${scope}`, oldAad = (scope) => `studio-old-key:${scope}`;

/** Changes sealed with their scope's key: { v, scope, iv, ct }, as text. */
export const sealChanges = async (key, scope, changes) => JSON.stringify({ v: 1, scope, ...(await sealJSON(key, changesAad(scope), changes)) });
/** The changes in a sealed file, or null when this device holds no key for its scope (a finance file on a seamstress's phone). */
export async function openChanges(keys, text) {
  const f = JSON.parse(text);
  return keys[f.scope] ? openScoped(keys, f.scope, changesAad(f.scope), f) : null;
}

/** This device's id and key pair, its place in the Studio, and what was seen (js/kv.js). */
export const kv = (name = 'bodice-studio-sync', idb = undefined) => store(name, idb);

// ---------- the keys file ----------
/** This device's keys from the keys file, the older ones with them: { studio, finance?, owner?, old }, or null when it is not in. `pair`: in use, or as it is kept. */
export async function ringOf(file, { device, pair }) {
  let keys = null;
  try { keys = await unwrapMine(file, device, await openPair(pair)); } catch { /* wrapped for a key pair this device no longer has */ }
  if (!keys) return null;
  keys.old = [];
  for (const o of file.old ?? []) {
    const k = {};
    for (const s of SCOPES) if (o[s] && keys[s]) k[s] = await importKey(unb64(await openJSON(keys[s], oldAad(s), o[s])));
    keys.old.push(k);
  }
  return keys;
}
const rawText = async (k) => b64(await rawKey(k));
/**
 * `next` (the Studio's keys) with the keys this device had before kept as older ones, so what they sealed still opens. Keys
 * from before it joined are its own (`own`); a device whose role lost money keeps none of the Studio's money keys.
 */
export async function keepOld(next, here, { own = false } = {}) {
  const have = new Set(), old = [];
  const add = async (k, mark) => {
    const left = {};
    for (const s of SCOPES) {
      if (!k?.[s] || (s === 'finance' && !next.finance && !mark)) continue;
      const id = `${s}:${await rawText(k[s])}`;
      if (!have.has(id)) { have.add(id); left[s] = k[s]; }
    }
    if (Object.keys(left).length) old.push(mark ? { ...left, own: true } : left);
  };
  await add(next, false); old.length = 0; // the keys in use are not older ones
  for (const k of next.old ?? []) await add(k, false);
  await add(here, own);
  for (const k of here?.old ?? []) await add(k, !!k.own);
  return { studio: next.studio, ...(next.finance ? { finance: next.finance } : {}), old };
}
export { safetyCode };
/** The same six digits, from a device's request, or from its entry in the list. */
export const requestCode = (r) => safetyCode(unb64(r.pub)), memberCode = (x) => safetyCode(from64(x.pub));
const pause = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
/** Do it, and again when another device wrote the file meanwhile. */
async function again(once) {
  for (let n = 1; ; n++) try { return await once(); } catch (e) {
    if (!conflicted(e)) throw e;
    if (n === 4) throw new Error('Another device was changing the Studio\'s devices: try again.', { cause: e });
    await pause(n * 150);
  }
}
/** What this device remembers of the file: the owner key and the last word it saw, and on the owner's device the file itself. */
const learn = (me, file) => { me.root = file.root ?? null; me.turn = file.turn ?? 0; me.org = file.org?.id ?? me.org ?? null; me.good = file.devices?.[me.device]?.role === 'owner' && file.word ? file : null; return me.keep?.(); };
const without = (list, id) => { const out = { ...list }; delete out[id]; return out; };
/** Whether this device wrote one of its first change files on GitHub: it opens with the keys the device has. */
async function wroteThere(rem, me, keys) {
  for (const f of (await rem.list(await rem.head())).filter((x) => x.device === me.device).slice(0, 4)) if (await openChanges(keys, await rem.read(f)).catch(() => null)) return true;
  return false;
}

/**
 * This device's place in the Studio: { state, keys?, role?, user?, gen?, file?, first? }. States: 'in'; 'asked' (the owner
 * lets it in); 'none' (no Studio on GitHub, and `make` is off); 'out' (not in it, and not asking).
 * `me`: { device, pair, root, turn, good (see learn), keep() to save those }. `ask`: true, false, or 'given' (only when the
 * owner gave this device a role beforehand). With `make` the first device starts the Studio, as its owner, with its own
 * keys; `org`: the ID it gets (org.js), else one is made. A Studio without one yet gets it at its owner's sync. A new phone with the owner's backup (`back`: { id, pair, root }) is its owner again. An owner's device puts its own
 * file back when it is gone (`make`) or was changed by anyone else; when another owner signed it, only with `force`.
 * `owner`: it was the owner's. When it lost its key pair before the list was ever signed (Safari, before 1.54.1), it starts
 * the list again, signed, with what it has: if the list names it as the owner, and it wrote there. Nobody else is taken over
 * from a list nobody signed: they ask again.
 * `first`: it started the Studio, or came back to it, just now. `file`: as its owner signed it.
 */
export function join({ rem, me, user, keys, appDev = null, ask = true, make = true, back = null, force = false, owner = false, org = null }) {
  return again(async () => {
    const got = await rem.getJSON(KEYS_PATH), raw = got?.json ?? null;
    const save = async (file, message) => { await rem.putJSON(KEYS_PATH, file, got?.sha ?? null, message); return file; };
    const inside = async (file, k, first) => { await learn(me, file); return { state: 'in', keys: k, role: file.devices[me.device].role, user: file.devices[me.device].user, gen: file.gen ?? 0, file, first }; };
    const asOwner = (file, k) => wrapFor({ ...file, org: named(file), requests: without(file.requests, me.device) }, k, { device: me.device, publicRaw: me.pair.publicRaw, user, role: 'owner', appDev });
    const named = (file) => file.org ?? { id: org ?? me.org ?? raw?.org?.id ?? newId() }; // its ID stays: as signed, as this device knows it, or as an earlier version left it beside the word
    if (!raw && !make) return { state: 'none' };
    if (!raw) await rem.ensureBranch();
    if (!raw && !me.good) {
      const own = { studio: keys.studio, finance: keys.finance, owner: await ownerKey() }, file = await save(await sign(await asOwner({}, own), own.owner), 'Studio: the first device');
      return inside(file, { ...own, old: [] }, true);
    }
    const f = await signed(raw ?? {}, back ?? me).catch(async (e) => {
      if (!me.good || (e.stranger && !force)) throw e;
      return save({ ...me.good, requests: raw?.requests ?? {} }, 'Studio: its owner\'s list put back');
    });
    const mine = f.devices?.[me.device] ? await ringOf(f, me) : null;
    if (mine) {
      const x = f.devices[me.device];
      if (x.role === 'owner' && (!f.word || !f.org || (appDev && x.appDev !== appDev))) { // in from before 1.54: the owner key for every owner's device, the word on the file, and the approved device this is; from before 1.58: the organization's ID
        const k = { ...mine, owner: mine.owner ?? await ownerKey() };
        let out = { ...f, org: named(f), devices: { ...f.devices, [me.device]: { ...x, appDev: appDev ?? x.appDev } } };
        for (const [d, y] of Object.entries(out.devices)) if (y.role === 'owner') out = await wrap(out, k, d, 'owner');
        return inside(await save(await sign(out, k.owner), 'Studio: its owner\'s word'), k, false);
      }
      return inside(f, mine, !raw);
    }
    const held = back && await ringOf(f, { device: back.id, pair: back.pair });
    if (held?.owner) return inside(await save(await sign(await asOwner(f, held), held.owner), 'Studio: its owner is back'), held, true);
    if (owner && !f.word && f.devices?.[me.device]?.role === 'owner' && await wroteThere(rem, me, keys)) {
      const own = { studio: keys.studio, finance: keys.finance, owner: await ownerKey() };
      return inside(await save(await sign(await asOwner({ requests: f.requests, org: f.org }, own), own.owner), 'Studio: its owner is back'), { ...own, old: [] }, true);
    }
    const pub = b64(me.pair.publicRaw), asked = f.requests?.[me.device]?.pub === pub;
    if (!asked && (!ask || (ask === 'given' && !f.presets?.[appDev]))) { if (me.root) await learn(me, f); return { state: 'out' }; } // taken out: its own copy of the file is not to be put back
    if (!asked) await save({ ...raw, requests: { ...raw.requests, [me.device]: { pub, user, appDev, at: new Date().toISOString() } } }, 'Studio: a device asks to join');
    await learn(me, f);
    return { state: 'asked' };
  });
}

// ---------- what only the owner does ----------
/**
 * Read the keys file, change it with the keys in use (`edit(file, keys)`: { file: to save, owner: the key to sign it with }, or
 * null for no change), and write it signed, again when another device wrote it meanwhile. Returns { file, keys } as they are now.
 */
export function ownerEdit(rem, me, message, edit) {
  return again(async () => {
    const got = await rem.getJSON(KEYS_PATH);
    if (!got) throw new Error('The Studio has not synced yet: open the Studio and tap Sync now once.');
    const f = await signed(got.json, me), keys = f.devices?.[me.device]?.role === 'owner' ? await ringOf(f, me) : null;
    if (!keys?.owner) throw new Error('Only the Studio\'s owner can do that.');
    const next = await edit(structuredClone(f), keys);
    if (!next) return { file: f, keys };
    const file = await sign(next.file, next.owner);
    await rem.putJSON(KEYS_PATH, file, got.sha, message);
    await learn(me, file);
    return { file, keys: await ringOf(file, me) };
  });
}
/** The keys file as its owner signed it, to show who is in: refused to anyone else. */
export const ownerFile = async (rem, me) => (await ownerEdit(rem, me, '', () => null)).file;
/** A device that asked takes its request back. */
export const unask = (rem, me) => again(async () => {
  const got = await rem.getJSON(KEYS_PATH);
  if (got?.json.requests?.[me.device]) await rem.putJSON(KEYS_PATH, { ...got.json, requests: without(got.json.requests, me.device) }, got.sha, 'Studio: a request taken back');
});
/** The same for any device in the Studio, only to read. */
export const signedFile = async (rem, me) => signed((await rem.getJSON(KEYS_PATH))?.json ?? {}, me);
const keepAnOwner = (f, device) => { if (f.devices[device]?.role === 'owner' && Object.values(f.devices).filter((x) => x.role === 'owner').length === 1) throw new Error('This is the Studio\'s only owner: make another device owner first.'); };
/** Wrap the keys for `device` with `role`: as it asks (`req`), or as it is in the Studio. */
async function wrap(f, keys, device, role, req = null) {
  const x = req ?? f.devices[device], out = await wrapFor(f, keys, { device, publicRaw: from64(x.pub), user: x.user, role, appDev: x.appDev ?? null });
  return req ? { ...out, requests: without(f.requests, device) } : out;
}
/**
 * New keys for both scopes, wrapped for every device and backup, the older ones sealed under them. `owner`: the owner's
 * device that is out, or owner no more: a new owner key too, and the backups made on it open nothing new.
 */
async function renew(f, keys, owner = null) {
  const next = { owner: owner ? await ownerKey() : keys.owner }, backups = Object.fromEntries(Object.entries(f.backups ?? {}).filter(([, x]) => !owner || x.by !== owner));
  for (const s of SCOPES) next[s] = await newScopeKey();
  const old = [];
  for (const k of [keys, ...keys.old]) {
    const o = {};
    for (const s of SCOPES) if (k[s]) o[s] = await sealJSON(next[s], oldAad(s), await rawText(k[s]));
    old.push(o);
  }
  let out = { ...f, old, backups, studio: {}, finance: {}, owner: {}, gen: (f.gen ?? 0) + 1 };
  for (const [d, x] of Object.entries(f.devices)) out = await wrap(out, next, d, x.role);
  for (const [id, x] of Object.entries(backups)) out = await lockFor(out, next, id, from64(x.pub), 'owner');
  return { file: owner ? await follow(out, keys.owner, next.owner) : out, owner: next.owner };
}
const BACKUPS = 10;
/** The owner saved a backup, with a key pair of its own ({ id, publicRaw }): the newest ones open the Studio whatever its keys are by then. */
export const addBackup = (rem, me, { id, publicRaw }) => ownerEdit(rem, me, 'Studio: a backup', async (f, keys) => {
  const all = Object.entries({ ...f.backups, [id]: { pub: url64(publicRaw), at: new Date().toISOString(), by: me.device } }).sort(([, a], [, b]) => b.at.localeCompare(a.at));
  let out = await lockFor({ ...f, backups: Object.fromEntries(all.slice(0, BACKUPS)) }, keys, id, publicRaw, 'owner');
  for (const [gone] of all.slice(BACKUPS)) out = removeKeys(out, gone);
  return { file: out, owner: keys.owner };
});
const find = (list, appDev) => Object.entries(list ?? {}).find(([, x]) => appDev && x.appDev === appDev)?.[0] ?? null;
const placeOf = (f, who) => ({ inside: who.device ? (f.devices[who.device] ? who.device : null) : find(f.devices, who.appDev), asks: who.device ? (f.requests?.[who.device] ? who.device : null) : find(f.requests, who.appDev) });
/**
 * A device whose registration request was approved after its safety code was compared (js/faceid.js): the Studio key that the
 * request carries, { appDev, device, pub }, is known from now on under the owner's word, and with a `role` the device is in.
 */
export function vouch(rem, me, { appDev, device, pub }, role = null) {
  if (role && !ROLES[role]) throw new RangeError(`Not a role: ${role}`);
  return ownerEdit(rem, me, role ? 'Studio: a device let in' : 'Studio: a device known', async (f, keys) => {
    const file = { ...f, known: { ...f.known, [appDev]: { device, pub } } };
    return { file: role ? await enter(file, keys, appDev, role, me) : file, owner: keys.owner };
  });
}
/** Let the approved device `appDev` in with the key that was compared; an entry it had before, under another id, goes. */
async function enter(f, keys, appDev, role, me) {
  const { device, pub } = f.known[appDev], before = find(f.devices, appDev), out = await wrap({ ...f, presets: { ...f.presets, [appDev]: role } }, keys, device, role, { pub, user: null, appDev });
  return before && before !== device && before !== me.device ? removeDevice(out, before) : out;
}
/**
 * Give a device its role: `who` { device } or { appDev } (the approved device, on the notes' devices page). One in the Studio
 * gets it now, and so does one whose key was compared when it was approved; any other gets it when it joins. `admit`: let the one that asks in, once its safety code was
 * compared: a request can be written by anyone with the token, in any device's name. Losing a money role renews the keys.
 */
export function giveRole(rem, me, who, role, { admit = false } = {}) {
  if (!ROLES[role]) throw new RangeError(`Not a role: ${role}`);
  return ownerEdit(rem, me, 'Studio: a role', async (f, keys) => {
    const { inside, asks } = placeOf(f, who), was = f.devices[inside]?.role;
    if (admit ? !asks : !inside && !who.appDev) throw new Error('That device has not asked to join.');
    if (inside && role !== 'owner') keepAnOwner(f, inside);
    const appDev = who.appDev ?? (admit ? f.requests[asks] : f.devices[inside]).appDev;
    if (appDev) f.presets = { ...f.presets, [appDev]: role };
    if (!admit && !inside) return { file: f.known?.[appDev] && !asks ? await enter(f, keys, appDev, role, me) : f, owner: keys.owner };
    let out = await wrap(f, keys, admit ? asks : inside, role, admit ? f.requests[asks] : null);
    if (admit && inside && inside !== asks) out = removeDevice(out, inside); // the same approved device, set up again
    if (was === 'owner' && role !== 'owner') return renew(out, keys, inside);
    return was && ROLES[was].finance && !ROLES[role].finance ? renew(out, keys) : { file: out, owner: keys.owner };
  });
}
/** Take a device out (a lost phone): the Studio gets new keys, so it reads nothing new. With `refuse`, only its request goes. */
export const takeOut = (rem, me, who, { refuse = false } = {}) => ownerEdit(rem, me, 'Studio: a device taken out', async (f, keys) => {
  const { inside, asks } = placeOf(f, who), out = refuse ? null : inside, appDev = who.appDev ?? (f.devices[inside] ?? f.requests?.[asks])?.appDev, given = !!(appDev && f.presets?.[appDev]);
  if (!out && !asks && !given) return null;
  if (out) keepAnOwner(f, out);
  f.requests = without(f.requests, asks);
  if (!(refuse && inside)) { f.presets = without(f.presets, appDev); f.known = without(f.known, appDev); } // one that was taken out asks again
  return out ? renew(removeDevice(f, out), keys, f.devices[out].role === 'owner' ? out : null) : { file: f, owner: keys.owner };
});
/**
 * The owner's sync: a device that asks for the first time, and was given a role without money beforehand, is let in. A money
 * role waits for the owner's tap, as does one that asks again. `file`: as join() read it; written only when there is
 * something to do.
 */
export async function welcome(rem, me, file) {
  const ready = (f) => Object.entries(f.requests ?? {}).filter(([d, r]) => { const p = r.appDev && f.presets?.[r.appDev]; return p && ROLES[p] && !ROLES[p].finance && !f.devices[d] && !find(f.devices, r.appDev); });
  let n = 0;
  if (ready(file).length) await ownerEdit(rem, me, 'Studio: devices let in', async (f, keys) => {
    let out = f; n = 0;
    for (const [d, r] of ready(f)) { out = await wrap(out, keys, d, f.presets[r.appDev], r); n++; }
    return n ? { file: out, owner: keys.owner } : null;
  });
  return n;
}
/** What the Studio knows of an approved device: { state: 'in' | 'asking' | 'known' (its key was compared when it was approved) | 'preset' | 'none', role, device?, code? (its safety code) }. */
export async function deviceState(file, appDev) {
  const inside = find(file?.devices, appDev), asks = find(file?.requests, appDev), preset = file?.presets?.[appDev] ?? null;
  if (asks) return { state: 'asking', role: file.devices?.[inside]?.role ?? preset, device: asks, code: await requestCode(file.requests[asks]) }; // one that is in asks again when its keys were lost
  if (inside) return { state: 'in', role: file.devices[inside].role, device: inside, code: await memberCode(file.devices[inside]) };
  const known = file?.known?.[appDev];
  return known ? { state: 'known', role: null, code: await memberCode(known) } : preset ? { state: 'preset', role: preset } : { state: 'none', role: null };
}

// ---------- one sync round ----------
const BIG = 50000, FILE = 1500000, TOGETHER = 6, TIDY = 60; // characters of one large field (a photo) and of one file; downloads at a time; change files before they are made one
const big = (change) => Object.values(change.fields).some((v) => JSON.stringify(v ?? null).length > BIG);
/** What waits, as files to send: one per scope, split by size, a change with a photo in its own. */
function batches(waiting) {
  const out = [];
  for (const scope of SCOPES) {
    let cur = null;
    for (const w of waiting) {
      if (w.scope !== scope) continue;
      const size = w.change ? JSON.stringify(w.change).length : 0, alone = !!w.change && big(w.change);
      if (alone || !cur || cur.size + size > FILE) { const b = { scope, size: 0, changes: [], marks: [], big: alone }; out.push(b); if (!alone) cur = b; }
      const b = alone ? out.at(-1) : cur;
      b.size += size; b.marks.push(w.mark); if (w.change) b.changes.push(w.change);
    }
  }
  return out;
}
/**
 * One sync round: `rem` remote() from sync.js; `store` opened with all of this device's `keys` (not a person's: on a shared
 * phone the sync is the phone's). Sends what waits, takes what the other devices wrote. A file this device cannot open is
 * noted and does not hold up the rest; it is tried again when the keys changed (`retry`) or the owner asks (`manual`). When
 * a file this device wrote is gone from GitHub (the branch was deleted), it sends everything it has again. With `send` off it
 * only takes: the person has not said yet what goes to this organization.
 * Returns { sent, received, sealed (files kept from this role), unread }.
 */
export async function syncRound({ rem, box, store, keys, device, clock = null, retry = false, manual = false, send = true, tidyAt = TIDY }) {
  let waiting = send ? await store.pending() : [];
  const head = await rem.head(), unread = (await box.get('unread')) ?? {}, result = { sent: 0, received: 0, sealed: 0, unread: 0 };
  const count = () => { for (const w of Object.values(unread)) result[w === 'scope' ? 'sealed' : 'unread']++; return result; };
  const wanted = (why) => why && (retry || (manual && why !== 'scope'));
  if (head === await box.get('head') && !waiting.length && !Object.values(unread).some(wanted)) { await box.put('last', new Date().toISOString()); return count(); }
  const files = head ? await rem.list(head) : [], pathOf = (f) => `${f.device}/${f.seq}`;

  // send: a number already used (a reply lost on the way, another tab) only means the next one
  const own = files.filter((f) => f.device === device).map((f) => f.seq), last = (await box.get('seq')) ?? 0, mine = `-${device}`;
  let seq = Math.max(0, last, ...own), written = (await box.get('mine')) ?? [];
  if (send && (written.some((w) => !own.includes(w.seq)) || (last && !own.length))) {
    await store.resendAll(); waiting = await store.pending();
    written = written.filter((w) => own.includes(w.seq)); await box.put('mine', written);
  }
  for (const b of batches(waiting)) {
    if (b.changes.length) {
      const text = await sealChanges(keys[b.scope], b.scope, b.changes);
      for (let tries = 1; ; tries++) try { await rem.push(device, ++seq, text); break; } catch (e) { if (!conflicted(e) || tries >= 5) throw e; }
      const whole = b.big || b.changes.some((c) => Object.values(c.hlcs).some((h) => !h.endsWith(mine))); // a photo, or with other devices' changes too (everything was sent again): it stays as it is
      written.push({ seq, scope: b.scope, whole }); await box.put('seq', seq); await box.put('mine', written);
    }
    await store.sent(b.marks); result.sent += b.changes.length;
  }

  // take the others'
  const seen = (await box.get('seen')) ?? {}, there = new Set(files.map(pathOf));
  for (const p of Object.keys(unread)) if (!there.has(p)) delete unread[p]; // made one with a newer file, which is read below
  const news = files.filter((f) => f.device !== device && (f.seq > (seen[f.device] ?? 0) || wanted(unread[pathOf(f)])));
  for (let i = 0; i < news.length; i += TOGETHER) {
    const some = news.slice(i, i + TOGETHER), texts = await Promise.all(some.map((f) => rem.read(f)));
    for (const [n, f] of some.entries()) {
      let why = null, changes = [];
      try { changes = await openChanges(keys, texts[n]); if (!changes) { changes = []; why = 'scope'; } } catch { why = 'sealed'; }
      for (const c of changes) {
        if (!(c.type in TYPES)) { why = 'newer'; continue; } // from a newer version of the app: read once this one is updated
        if (await store.applyRemote(c)) result.received++;
        clock?.see(c.hlc);
      }
      if (why) unread[pathOf(f)] = why; else delete unread[pathOf(f)];
      seen[f.device] = Math.max(seen[f.device] ?? 0, f.seq);
    }
    await box.put('unread', unread); await box.put('seen', seen); // each step kept: a sync cut short goes on from here
  }

  // many small files of this device's become one per scope: a new device reads a few files, not years of them
  const small = written.filter((w) => !w.whole && own.includes(w.seq) && keys[w.scope]);
  if (send && small.length >= tidyAt) {
    const all = (await store.pending({ everything: true })).filter((w) => w.change).map((w) => ({ ...w, change: { ...w.change, fields: Object.fromEntries(Object.entries(w.change.fields).filter(([, v]) => JSON.stringify(v ?? null).length <= BIG)) } }));
    const parts = [];
    for (const b of batches(all)) parts.push({ seq: ++seq, scope: b.scope, text: await sealChanges(keys[b.scope], b.scope, b.changes) });
    try {
      await rem.replace(device, parts, small.map((w) => w.seq), await rem.head());
      const gone = new Set(small.map((w) => w.seq));
      await box.put('mine', [...written.filter((w) => !gone.has(w.seq)), ...parts.map(({ seq: s, scope }) => ({ seq: s, scope }))]); await box.put('seq', seq);
    } catch { /* another device was writing, or GitHub is busy: next time */ }
  }
  await box.put('head', result.sent ? null : head); await box.put('last', new Date().toISOString());
  return count();
}
