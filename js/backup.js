// Backups of this device's profiles and settings: one file, encrypted with a backup passphrase (Argon2id + AES-256-GCM,
// the app lock's format from js/applock.js), so it can sit in Files or iCloud Drive. Never the class notes, their keys or
// the users list. {"v":1,"kind":"bodice-backup","at","iv","data","pass"}.
import { makeLock, openLock, openLocal } from './applock.js';
import { sanitize, uniqueName } from './profiles.js';

export const BACKUP_KIND = 'bodice-backup';
export const BACKUP_ERROR = 'Wrong passphrase, or not a backup from this app.';

/** The backup file's text for `data` (the saved profiles and settings). */
export async function makeBackup(data, passphrase, opts = {}) {
  const { record } = await makeLock(JSON.stringify(data), { passphrase, ...opts }); // throws on a short passphrase
  const { passkey: _k, ...rest } = record; // eslint-disable-line no-unused-vars
  return JSON.stringify({ ...rest, kind: BACKUP_KIND, at: new Date().toISOString().slice(0, 10) });
}

/** The data inside a backup file, cleaned; throws BACKUP_ERROR on a wrong passphrase or a file that is not a backup. */
export async function readBackup(text, passphrase) {
  let o;
  try { o = JSON.parse(text); } catch { throw new Error(BACKUP_ERROR); }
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
