// The Studio's backup (story 11.0 G3, G5, 11.4, 11.8; spec studio-data): the records and the audit log as sealed, and the keys that open them wrapped
// under the passkey the person opens the app with, a passphrase they keep, or both. Nothing in the file is readable without one of them. Restoring merges: each field keeps its latest
// change, so an older backup never undoes newer work, and what it brings back goes to the other devices too. A backup saved
// on the owner's device also has a key pair of its own, which the Studio's keys file knows (link.js addBackup): with it a
// new phone is the owner again, whatever happened to the Studio's keys since. Since 1.54.0 the passphrase goes through
// Argon2id, in the app lock's own format (constitution V); files from before still open.
import { SCOPES, openScoped, b64, unb64 } from './store.js';
import { rawKey, importKey } from './roles.js';
import { makeStudioKey, url64, from64 } from '../studio.js';
import { keepPair } from '../keybox.js';
import { makeLock, openLock, openLocal } from '../applock.js';

const KIND = 'tdr-studio-backup';
/** The keys in a file from before 1.54.0 (v 1: PBKDF2, 600,000 rounds). */
async function openV1(f, pass) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(f.salt), iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv), additionalData: new TextEncoder().encode('studio-backup') }, key, unb64(f.keys)));
}
const rawOf = async (k) => { const out = {}; for (const s of SCOPES) if (k[s]) out[s] = b64(await rawKey(k[s])); return out; };
const keysOf = async (raw) => { const out = {}; for (const s of SCOPES) if (raw[s]) out[s] = await importKey(unb64(raw[s])); return out; };
/** The Studio's keys with the older ones, as text, and back. */
export const rawKeys = async (keys) => ({ ...(await rawOf(keys)), old: await Promise.all((keys.old ?? []).map(rawOf)) });
export const keysFrom = async (raw) => ({ ...(await keysOf(raw)), old: await Promise.all((raw.old ?? []).map(keysOf)) });

/** A key pair for one backup: { id, publicRaw, secret }. */
export const backupPair = async () => ({ id: `backup-${crypto.randomUUID().slice(0, 8)}`, ...(await makeStudioKey()) });
/**
 * The backup file's text: { v, kind, made, lock (the keys, under what opens them: applock.js makeLock), records and log (each
 * record and entry still sealed) }. What opens it: a passphrase of 10+ characters, and `face` ({ id, key }: the person's
 * passkey and the key it gives for backups, js/backup.js backupKeyFrom), at least one of them. `back`: the owner's, backupPair()
 * with `root`, the owner key the Studio has. `org`: the organization it is of ({ id, branch }), if any.
 */
export async function backup(store, keys, pass, { now = new Date().toISOString(), back = null, face = null, org = null, argon2 } = {}) {
  if (pass ? pass.length < 10 : !face) throw new Error('Use a passphrase of at least 10 characters, and keep it apart from the file.');
  const raw = { ...(await rawKeys(keys)), ...(org ? { org } : {}), ...(back ? { back: { id: back.id, pub: url64(back.publicRaw), secret: back.secret, root: back.root } } : {}) };
  const { record: lock } = await makeLock(JSON.stringify(raw), { passphrase: pass, face: face && { id: face.id, prf2: face.key }, argon2 });
  return JSON.stringify({ v: pass ? 2 : 3, kind: KIND, made: now, lock, records: await store.sealed(), log: await store.backend.entries() });
}
/** The passkey that opens a backup (its id), or null when only a passphrase does. */
export const passkeyOf = (text) => { try { return JSON.parse(text).lock.passkey.id; } catch { return null; } };
/**
 * Read a backup with its passphrase, or with the `key` its passkey gives: { keys, records, log (none before 1.56.0), back: { id, pair
 * (as keybox.js keeps it), root } or null, org (none before 1.58.0) }. Refused plainly on a wrong passphrase, another passkey or another file.
 */
export async function readBackup(text, pass, key = null) {
  let f;
  try { f = JSON.parse(text); } catch { f = null; }
  if (f?.kind !== KIND) throw new Error('That is not a Studio backup.');
  if (![1, 2, 3].includes(f.v)) throw new Error('That backup is from a newer version of the app. Update the app, then restore it.');
  let raw;
  try { raw = JSON.parse(f.v === 1 ? await openV1(f, pass) : await openLocal(await openLock(f.lock, key ? { prf2: key } : { passphrase: pass }), f.lock)); } catch { throw new Error(key ? 'That passkey does not open this backup.' : f.v === 3 ? 'This backup has no passphrase: it opens with the Face ID passkey it was saved with.' : 'Wrong passphrase.'); }
  const b = raw.back, back = b ? { id: b.id, root: b.root, pair: await keepPair({ x: b.pub, d: b.secret }, from64(b.pub)) } : null;
  return { keys: await keysFrom(raw), records: f.records, log: f.log ?? [], back, org: raw.org ?? null };
}
/** Merge a backup's records into the open store: { restored, unread }. */
export async function restoreInto(store, { keys, records }) {
  let restored = 0, unread = 0;
  for (const r of records) {
    let f;
    try { f = await openScoped(keys, r.scope, `${r.type}:${r.id}`, r.body); } catch { unread++; continue; }
    const { _hlc, ...fields } = f;
    if (await store.applyRemote({ kind: 'set', id: r.id, type: r.type, fields, hlc: r.hlc, hlcs: _hlc ?? {}, at: r.created, ...(r.local ? { local: r.local } : {}), ...(r.archived || _hlc?.$archived ? { archived: r.archived } : {}) }, { resend: true })) restored++;
  }
  return { restored, unread };
}
