// Backups of this device's profiles and settings: one file, encrypted with a backup passphrase (Argon2id + AES-256-GCM,
// the app lock's format from js/applock.js), so it can sit in Files or iCloud Drive. Never the class notes, their keys or
// the users list. {"v":1,"kind":"bodice-backup","at","iv","data","pass"}.
// Since 1.36.0 also with no passphrase: {"v":2,"kind","at","iv","data","face":{"id","iv","wrapped"}}: the data under a
// random key K, K wrapped by the backup key, which comes from the app lock's Face ID secret (PRF of the synced passkey):
// any device with that passkey and its Face ID opens it, so a backup made on one phone restores on another.
import { makeLock, openLock, openLocal, sealLocal } from './applock.js';
import { sanitize, uniqueName } from './profiles.js';
import { bytesToB64, b64ToBytes } from './vault.js';
import { readJSON, writeJSON } from './store.js';
import { today } from './day.js';

export const BACKUP_KIND = 'bodice-backup';
export const BACKUP_ERROR = 'Wrong passphrase, or not a backup from this app.';

/** The backup file's text for `data` (the saved profiles and settings). */
export async function makeBackup(data, passphrase, opts = {}) {
  const { record } = await makeLock(JSON.stringify(data), { passphrase, ...opts }); // throws on a short passphrase
  const { passkey: _k, ...rest } = record; // eslint-disable-line no-unused-vars
  return JSON.stringify({ ...rest, kind: BACKUP_KIND, at: today() });
}

/** The data inside a backup file, cleaned; throws BACKUP_ERROR on a wrong passphrase or a file that is not a backup. */
export async function readBackup(text, passphrase) {
  let o;
  try { o = JSON.parse(text); } catch { throw new Error(BACKUP_ERROR); }
  if (o?.v === 2) return readFaceBackup(text, null);
  if (!o || o.kind !== BACKUP_KIND || o.v !== 1 || !o.pass?.kdf) throw new Error(BACKUP_ERROR);
  try {
    return sanitize(JSON.parse(await openLocal(await openLock(o, { passphrase }), o)));
  } catch (e) {
    throw new Error(BACKUP_ERROR, { cause: e });
  }
}

/** Restore into `current`: "replace" takes the backup as it is; "add" adds its profiles (names kept unique, new ids). */
export function restoreInto(current, backup, how) {
  if (how === 'replace') return backup;
  const profiles = [...current.profiles];
  for (const p of backup.profiles) {
    const id = `${p.id}-${Math.random().toString(36).slice(2, 8)}`;
    profiles.push({ ...p, id, name: uniqueName(p.name, profiles) });
  }
  return { ...current, profiles };
}

// ---------- Backups with Face ID (no passphrase) and the automatic ones kept on this device ----------
const INFO = new TextEncoder().encode('Basic Bodice Block backup v2');
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const aes = (raw, use) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]);
export const FACE_BACKUP_ERROR = 'This backup opens with Face ID on a device that has your passkey: unlock the app with Face ID, then try again.';
/** The backup key from the app lock's Face ID secret (prf2): the same on every device with the same synced passkey. */
export async function backupKeyFrom(prf2) {
  const base = await crypto.subtle.importKey('raw', prf2, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: INFO }, base, 256));
}
const COPY_INFO = new TextEncoder().encode('Basic Bodice Block own copy v1');
/** The key of a person's copies on GitHub (js/copies.js), from the same secret under a label of its own; it cannot be read out. */
export async function copyKeyFrom(prf2) {
  const base = await crypto.subtle.importKey('raw', prf2, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: COPY_INFO }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** A backup file of `data` for Face ID: the passkey `id` names which passkey's Face ID opens it. */
export async function makeFaceBackup(data, backupKey, id) {
  const K = rand(32), iv = rand(12);
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(backupKey, 'encrypt'), K));
  return JSON.stringify({ v: 2, kind: BACKUP_KIND, at: new Date().toISOString(), ...(await sealLocal(K, JSON.stringify(data))), face: { id, iv: bytesToB64(iv), wrapped: bytesToB64(wrapped) } });
}
/** What a backup file is, without opening it: { v, at, face: passkey id | null }, or null for text that is no backup. */
export function backupInfo(text) {
  try {
    const o = JSON.parse(text);
    if (o?.kind !== BACKUP_KIND || (o.v !== 1 && o.v !== 2)) return null;
    return { v: o.v, at: String(o.at ?? ''), face: o.v === 2 && typeof o.face?.id === 'string' ? o.face.id : null };
  } catch { return null; }
}
/** The data in a Face ID backup, cleaned. Without the key: FACE_BACKUP_ERROR; a wrong key or a damaged file: BACKUP_ERROR. */
export async function readFaceBackup(text, backupKey) {
  const o = backupInfo(text) && JSON.parse(text);
  if (!o || o.v !== 2 || !o.face?.wrapped) throw new Error(BACKUP_ERROR);
  if (!backupKey) throw new Error(FACE_BACKUP_ERROR);
  try {
    const K = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(o.face.iv) }, await aes(backupKey, 'decrypt'), b64ToBytes(o.face.wrapped)));
    return sanitize(JSON.parse(await openLocal(K, o)));
  } catch (e) { throw new Error(BACKUP_ERROR, { cause: e }); }
}

/** The automatic backups on this device: per user, the newest first, at most KEEP. Only ciphertext is kept. */
export const AUTO_KEY = 'bodice.backups.v1';
export const KEEP = 10;
export const autoBackups = (user) => (readJSON(AUTO_KEY) ?? {})[user] ?? [];
/** Keep a new automatic backup for `user` (the newest first); the oldest beyond KEEP goes. */
export function keepAutoBackup(user, text) {
  const all = readJSON(AUTO_KEY) ?? {};
  all[user] = [{ at: backupInfo(text)?.at ?? new Date().toISOString(), text }, ...(all[user] ?? [])].slice(0, KEEP);
  writeJSON(AUTO_KEY, all);
  return all[user];
}
/** Remove a user's automatic backups (the user is removed from this device). */
export function dropAutoBackups(user) {
  const all = readJSON(AUTO_KEY) ?? {};
  if (!(user in all)) return;
  delete all[user];
  writeJSON(AUTO_KEY, all);
}
