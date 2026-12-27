// The Studio between devices, and its backup (story 11.0 G2, G5, G6; spec studio-data; constitution VII). Each local
// change is sealed at once with its scope's key and waits in the outbox (IndexedDB); "Sync now" (and opening the
// Studio) sends it as this device's own change files on the `studio-data` branch and takes the others', field by
// field (store.applyRemote). A device joins by asking: the owner lets it in with a role, and the scope keys are
// wrapped to its own key pair (roles.js); a role without money never receives the finance key. The backup is the
// records as sealed, with the keys wrapped under a passphrase the owner keeps: nothing in it is readable without it.
import { remote } from './sync.js';
import { wrapFor, unwrapMine, removeDevice, publicOf, ROLES } from './roles.js';
import { openFields, sealFields, newScopeKey } from './store.js';

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const KEYS_PATH = 'keys.json';

/** Changes sealed with their scope's key: { v, scope, iv, ct }, as text. */
export async function sealChanges(key, scope, changes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`studio-changes:${scope}`) }, key, enc.encode(JSON.stringify(changes))));
  return JSON.stringify({ v: 1, scope, iv: b64(iv), ct: b64(ct) });
}
/** The changes in a sealed file, or null when this device holds no key for its scope (a finance file on a seamstress's phone). */
export async function openChanges(keys, text) {
  const f = JSON.parse(text), key = keys[f.scope];
  if (!key) return null;
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv), additionalData: enc.encode(`studio-changes:${f.scope}`) }, key, unb64(f.ct))));
}

/** A small key-value store in IndexedDB (`bodice-studio-sync`): the outbox, what was seen, this device's id and key pair. */
export function kv(name = 'bodice-studio-sync', idb = globalThis.indexedDB) {
  const run = (mode, fn) => new Promise((ok, no) => {
    const r = idb.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = r.onerror = () => {
      if (r.error) { no(r.error); return; }
      const db = r.result, t = db.transaction('kv', mode), q = fn(t.objectStore('kv'));
      t.oncomplete = t.onerror = () => { db.close(); if (t.error) no(t.error); else ok(q.result); };
    };
  });
  return { get: (k) => run('readonly', (s) => s.get(k)), put: (k, v) => run('readwrite', (s) => s.put(v, k)) };
}
/** The same, in memory (tests). */
export function memoryKv() { const m = new Map(); return { get: async (k) => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); } }; }

/** Keep a local change for the next sync, sealed at once (the outbox never holds a record in the clear). */
let chain = Promise.resolve(); // one outbox change at a time: two saves at once never drop each other's entry
const serial = (fn) => { const run = chain.then(fn, fn); chain = run.catch(() => {}); return run; };
export function queue(box, keys, scope, change) {
  return serial(async () => {
    const text = await sealChanges(keys[scope], scope, [change]), out = (await box.get('outbox')) ?? [];
    out.push({ id: crypto.randomUUID(), scope, text });
    await box.put('outbox', out);
  });
}
/** How many changes wait to be sent. */
export const waiting = async (box) => ((await box.get('outbox')) ?? []).length;

/**
 * One sync round. `rem`: remote() from sync.js; `store` the open store; `keys` this device's scope keys. Sends the
 * outbox as one file per scope, then applies every other device's new files. Returns { sent, received, skipped }.
 */
export async function syncRound({ rem, box, store, keys, device }) {
  await rem.ensureBranch();
  const outbox = (await box.get('outbox')) ?? [];
  let seq = (await box.get('seq')) ?? 0, sent = 0;
  for (const scope of ['studio', 'finance']) {
    const mine = outbox.filter((o) => o.scope === scope);
    if (!mine.length) continue;
    const changes = [];
    for (const o of mine) changes.push(...await openChanges(keys, o.text));
    await rem.push(device, ++seq, await sealChanges(keys[scope], scope, changes));
    await box.put('seq', seq); sent += changes.length;
  }
  const sentIds = new Set(outbox.map((o) => o.id)); // only what was sent leaves: a change queued meanwhile stays
  await serial(async () => box.put('outbox', ((await box.get('outbox')) ?? []).filter((o) => !sentIds.has(o.id))));
  const seen = (await box.get('seen')) ?? {};
  let received = 0, skipped = 0;
  for (const f of await rem.pull(seen)) {
    seen[f.device] = Math.max(seen[f.device] ?? 0, f.seq);
    if (f.device === device) continue; // our own: already here
    const changes = await openChanges(keys, f.text);
    if (!changes) { skipped++; continue; }
    for (const c of changes) if (await store.applyRemote(c)) received++;
  }
  await box.put('seen', seen);
  await box.put('last', new Date().toISOString());
  return { sent, received, skipped };
}

/**
 * Join the Studio on the sync branch. The first device makes the keys file with its own keys (its user the owner);
 * another asks to join (`requests`) until the owner lets it in. Returns { state: 'owner' | 'member' | 'asked', keys?, role? }.
 */
export async function join({ rem, device, pair, user, keys }) {
  await rem.ensureBranch();
  const got = await rem.getJSON(KEYS_PATH);
  if (!got) {
    const file = await wrapFor({ v: 1, requests: {} }, keys, { device, publicRaw: pair.publicRaw, user, role: 'owner' });
    await rem.putJSON(KEYS_PATH, file, null, 'Studio: the first device');
    return { state: 'owner', keys, role: 'owner' };
  }
  const mine = await unwrapMine(got.json, device, pair);
  if (mine) return { state: 'member', keys: mine, role: got.json.devices[device].role, gen: got.json.gen ?? 0 };
  if (!got.json.requests?.[device]) {
    const ask = (g) => rem.putJSON(KEYS_PATH, { ...g.json, requests: { ...(g.json.requests ?? {}), [device]: { pub: b64(pair.publicRaw), user, at: new Date().toISOString() } } }, g.sha, `Studio: ${device} asks to join`);
    await ask(got).catch(async () => ask(await rem.getJSON(KEYS_PATH))) // another device wrote the file at the same moment: read it again, once
      .catch(() => { throw new Error('Someone else just changed the Studio\'s devices: try Sync now again.'); });
  }
  return { state: 'asked' };
}
/** The devices in the Studio and those asking, from the keys file (for the owner's list). */
export async function members(rem) {
  const got = await rem.getJSON(KEYS_PATH);
  return { devices: got?.json.devices ?? {}, requests: got?.json.requests ?? {} };
}
/** The owner lets a device in with a role (or changes its role): its keys are wrapped to its own public key. */
export async function admit(rem, keys, device, role) {
  if (!ROLES[role]) throw new RangeError(`Not a role: ${role}`);
  const got = await rem.getJSON(KEYS_PATH), req = got.json.requests?.[device], had = got.json.devices?.[device];
  if (!req && !had) throw new Error('That device has not asked to join.');
  const publicRaw = req ? unb64(req.pub) : publicOf(got.json, device), user = req?.user ?? had.user;
  const file = await wrapFor(got.json, keys, { device, publicRaw, user, role });
  file.requests = { ...(got.json.requests ?? {}) }; delete file.requests[device];
  await rem.putJSON(KEYS_PATH, file, got.sha, `Studio: ${device} is ${role}`);
}
/** The owner takes a device out (a lost phone): its wrapped keys go. Re-key money afterwards for data from then on. */
export async function dismiss(rem, device) {
  const got = await rem.getJSON(KEYS_PATH), file = removeDevice(got.json, device);
  file.requests = { ...(got.json.requests ?? {}) }; delete file.requests[device];
  await rem.putJSON(KEYS_PATH, file, got.sha, `Studio: ${device} taken out`);
}

/**
 * New keys (after a lost device is taken out; both scopes by default): wrapped again for each device still in, by its role.
 * Returns the new keys; the owner then re-seals its records and sends them again, so devices still in can read them.
 */
export async function rotate(rem, keys, scopes = ['studio', 'finance']) {
  const got = await rem.getJSON(KEYS_PATH), next = { ...keys };
  for (const s of scopes) next[s] = await newScopeKey();
  let file = { ...got.json, studio: {}, finance: {} };
  for (const [d, x] of Object.entries(got.json.devices ?? {})) file = { ...(await wrapFor(file, next, { device: d, publicRaw: publicOf(got.json, d), user: x.user, role: x.role })), requests: got.json.requests ?? {} };
  file.gen = (got.json.gen ?? 0) + 1;
  await rem.putJSON(KEYS_PATH, file, got.sha, 'Studio: new keys');
  return next;
}
/** Re-seal every local record from the old keys to the new (a device joining adopts the Studio's keys). */
export async function rekey(backend, from, to) {
  let n = 0;
  for (const r of await backend.all()) {
    if (!from[r.scope] || !to[r.scope]) continue;
    const fields = await openFields(from[r.scope], r);
    await backend.put({ ...r, body: await sealFields(to[r.scope], r, fields) }); n++;
  }
  return n;
}

// ---------- the backup: the records as sealed, and the keys wrapped under the owner's passphrase ----------
const ITER = 600000;
async function passKey(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** The backup file's text: { v, kind, salt, iv, keys (sealed), records (each still sealed) }. A passphrase of 10+ characters. */
export async function backup(store, keys, pass, now = new Date().toISOString()) {
  if (String(pass).length < 10) throw new Error('Use a passphrase of at least 10 characters, and keep it apart from the file.');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const raw = {};
  for (const [s, k] of Object.entries(keys)) if (k) raw[s] = b64(new Uint8Array(await crypto.subtle.exportKey('raw', k)));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('studio-backup') }, await passKey(pass, salt), enc.encode(JSON.stringify(raw))));
  return JSON.stringify({ v: 1, kind: 'tdr-studio-backup', made: now, iter: ITER, salt: b64(salt), iv: b64(iv), keys: b64(ct), records: await store.sealed() });
}
/** Read a backup with its passphrase: { keys, records }. Refused plainly on a wrong passphrase or another file. */
export async function readBackup(text, pass) {
  let f;
  try { f = JSON.parse(text); } catch { f = null; }
  if (f?.kind !== 'tdr-studio-backup') throw new Error('That is not a Studio backup.');
  let raw;
  try { raw = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv), additionalData: enc.encode('studio-backup') }, await passKey(pass, unb64(f.salt)), unb64(f.keys)))); } catch { throw new Error('Wrong passphrase.'); }
  const keys = {};
  for (const [s, k] of Object.entries(raw)) keys[s] = await crypto.subtle.importKey('raw', unb64(k), { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  return { keys, records: f.records };
}
/** Put a backup's records back (a newer version here is kept). Returns how many were restored. */
export async function restoreInto(backend, records, then = null) {
  let n = 0;
  for (const r of records) { const cur = await backend.get(r.id); if (!cur || cur.v < r.v) { await backend.put(r); await then?.(r); n++; } }
  return n;
}
/** Whether two sets of scope keys are the same keys (a backup of this Studio, or another's). */
export async function sameKeys(a, b) {
  const raw = async (k) => (k ? b64(new Uint8Array(await crypto.subtle.exportKey('raw', k))) : null);
  for (const s of ['studio', 'finance']) if (a[s] && b[s] && (await raw(a[s])) !== (await raw(b[s]))) return false;
  return true;
}
export { remote };
