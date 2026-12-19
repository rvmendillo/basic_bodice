// App lock: on chosen devices the app asks for Face ID (an approved passkey) or a passphrase before anything shows,
// and the saved measurements and profiles on that device are kept encrypted. The record lives in this device's storage:
// {"v":1,"iv","data"   (AES-256-GCM of the saved data under a random 32-byte key K),
//  "passkey":{"id","iv","wrapped"}?  (K wrapped by HKDF of the passkey's second PRF secret, js/faceid.js STARTUP_INPUT),
//  "pass":{"kdf":{Argon2id settings,"salt"},"iv","wrapped"}}  (K wrapped by Argon2id of the lock passphrase).
// The app's code is public, so the lock guards what is on the device; the class notes stay sealed by their own file.
import { bytesToB64, b64ToBytes, pinSecret, ARGON2 } from './vault.js';
import { wrapKey, unwrapKey, checkPin } from './faceid.js';
import { readJSON } from './store.js';

export const LOCK_KEY = 'bodice.lock.v1';
export const LOCK_ERROR = 'Wrong passphrase.';
export const PIN_NEEDED = 'Enter your PIN, then tap Unlock with Face ID again.';
export const LOCK_PIN_ERROR = 'Wrong PIN.';
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const aes = (k, use) => crypto.subtle.importKey('raw', k, 'AES-GCM', false, [use]);
const isWrap = (w) => !!w && typeof w.iv === 'string' && typeof w.wrapped === 'string';

/** This device's lock record, or null (no lock, or a damaged one). */
export function lockRecord(read = readJSON) {
  const r = read(LOCK_KEY);
  const passOk = r?.pass === undefined || (isWrap(r.pass) && r.pass.kdf?.name === 'Argon2id');
  const faceOk = r?.passkey === undefined || (isWrap(r.passkey) && typeof r.passkey.id === 'string' && (r.passkey.pin === undefined || r.passkey.pin?.name === 'Argon2id'));
  // A way in is needed: the passphrase, or Face ID (with or without a PIN).
  const ok = r && r.v === 1 && typeof r.iv === 'string' && typeof r.data === 'string' && passOk && faceOk && (!!r.pass || !!r.passkey);
  return ok ? r : null;
}

/** Encrypt the saved data (a JSON string) under K: { iv, data }. */
export async function sealLocal(K, text) {
  const iv = rand(12);
  return { iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(K, 'encrypt'), new TextEncoder().encode(text)))) };
}
export async function openLocal(K, { iv, data }) {
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(iv) }, await aes(K, 'decrypt'), b64ToBytes(data)));
}

/** Face ID's wrap of K: the passkey's second PRF secret, with Argon2id of a PIN mixed in when one is given. */
async function faceWrap(face, K, pin, argon2) {
  if (!pin) return { id: face.id, ...(await wrapKey(face.prf2, K)) };
  checkPin(pin);
  const kdf = { name: 'Argon2id', ...argon2, salt: bytesToB64(rand(16)) };
  return { id: face.id, pin: kdf, ...(await wrapKey(face.prf2, K, await pinSecret(pin, kdf))) };
}
/**
 * A new lock for `plain` (the saved data as JSON text): { record, K }. Ways in: a `passphrase` (8+ characters), and/or
 * `face` ({ id, prf2 }) with an optional `pin`. At least one is needed. With Face ID alone, only a backup restores the
 * data if the passkey is lost.
 */
export async function makeLock(plain, { passphrase, face, pin = '', argon2 = ARGON2 } = {}) {
  if (passphrase !== undefined && passphrase !== '' && (typeof passphrase !== 'string' || passphrase.length < 8)) throw new RangeError('Use a lock passphrase of at least 8 characters.');
  if (!passphrase && !face) throw new RangeError('Use a lock passphrase of at least 8 characters.');
  const K = rand(32);
  const record = { v: 1, ...(await sealLocal(K, plain)) };
  if (passphrase) { const kdf = { name: 'Argon2id', ...argon2, salt: bytesToB64(rand(16)) }; record.pass = { kdf, ...(await wrapKey(await pinSecret(passphrase, kdf), K)) }; }
  if (face) record.passkey = await faceWrap(face, K, pin, argon2);
  return { record, K };
}

/** K from the record, with the passkey's second PRF secret (and the PIN, if the lock has one) or the passphrase. */
export async function openLock(record, { prf2, pin = '', passphrase }) {
  if (prf2 && record.passkey?.pin && !pin) throw new Error(PIN_NEEDED);
  try {
    if (prf2) return await unwrapKey(prf2, record.passkey, record.passkey.pin && await pinSecret(pin, record.passkey.pin));
    return await unwrapKey(await pinSecret(passphrase, record.pass.kdf), record.pass);
  } catch { throw new Error(prf2 && record.passkey?.pin ? LOCK_PIN_ERROR : LOCK_ERROR); }
}

// Users on this device: each has a name and a lock record as above (their own saved data, passphrase and Face ID).
// {"v":1,"users":[{"id","name", ...lock record}]}. A lock from 1.17.0 (LOCK_KEY) becomes the first user, "Owner".
export const USERS_KEY = 'bodice.users.v1';
// A user's scope: "app" (the default) locks the whole app at launch, with their data encrypted; "notes" opens at once,
// their data kept plain in `data`, and Face ID is asked only for the class notes.
export const isOpenUser = (u) => u?.scope === 'notes';
const validUser = (u) => !!u && typeof u.id === 'string' && typeof u.name === 'string'
  && (isOpenUser(u) ? typeof u.data === 'string' : !!lockRecord(() => u));
/** Whether launch shows the who-are-you screen: two or more users, or one whose whole app is locked. */
export const needsLockScreen = (users) => users.length > 1 || (users.length === 1 && !isOpenUser(users[0]));
/** The users on this device ([] when the app is not locked). `move` writes the 1.17.0 lock over as the first user. */
export function loadUsers(read = readJSON, move = null) {
  const saved = read(USERS_KEY);
  if (saved?.v === 1 && Array.isArray(saved.users)) return saved.users.filter(validUser);
  const old = lockRecord(read);
  if (!old) return [];
  const users = [{ id: 'u1', name: 'Owner', ...old }];
  move?.(users);
  return users;
}
/** A short random id for a new user. */
export const newUserId = () => `u${bytesToB64(rand(6)).replace(/[+/=]/g, '')}`;
/** A user's name: trimmed, at most 30 characters, never empty. */
export const cleanUserName = (s, fallback = 'User') => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, 30) || fallback;

/** A new passphrase for a lock whose key K is open: { pass } to put in the record (the old passphrase no longer opens it). */
export async function rewrapPass(K, passphrase, argon2 = ARGON2) {
  if (typeof passphrase !== 'string' || passphrase.length < 8) throw new RangeError('Use a passphrase of at least 8 characters.');
  const kdf = { name: 'Argon2id', ...argon2, salt: bytesToB64(rand(16)) };
  return { pass: { kdf, ...(await wrapKey(await pinSecret(passphrase, kdf), K)) } };
}
