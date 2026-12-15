// Face ID for the class notes: approved devices are passkeys listed in the vault file itself (js/vault.js, v3).
// A passkey (WebAuthn with the PRF extension: iOS 18+ Safari, also Touch ID and Windows Hello) hands out a secret only
// after the device has checked the face. That secret (through HKDF) wraps the vault's data key in the passkey's
// recipient entry. The website cannot tell faces apart: the device only says yes or no. On iPhone, iCloud Keychain syncs
// passkeys, so every device on the same Apple ID can use an approved passkey.
import { bytesToB64, b64ToBytes, passkeyRecipients, pinSecret, ARGON2 } from './vault.js';

const PRF_INPUT = new TextEncoder().encode('Basic Bodice Block class notes v1'); // the same for every passkey
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));

/** Whether this device has a built-in check (Face ID, Touch ID, Windows Hello) a passkey can use. */
export async function faceIdAvailable() {
  try {
    if (!globalThis.PublicKeyCredential) return false;
    // Some iOS contexts never settle this promise; give up after 3 s rather than hide the controls forever.
    const late = new Promise((resolve) => setTimeout(resolve, 3000, false));
    return !!(await Promise.race([PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(), late]));
  } catch {
    return false;
  }
}

// With a PIN and/or a code-server share, the wrapping key comes from all the secrets: the passkey's, the PIN's, the share.
const joined = (prf, ...more) => new Uint8Array([...prf, ...more.filter(Boolean).flatMap((x) => [...x])]);
async function wrapping(prf, pin, share) {
  const base = await crypto.subtle.importKey('raw', joined(prf, pin, share), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: PRF_INPUT }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** Wrap the vault's data key with a passkey's secret, and back. */
export async function wrapKey(prf, key, pin, share) {
  const iv = rand(12);
  return { iv: bytesToB64(iv), wrapped: bytesToB64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await wrapping(prf, pin, share), key))) };
}
export async function unwrapKey(prf, { iv, wrapped }, pin, share) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(iv) }, await wrapping(prf, pin, share), b64ToBytes(wrapped)));
}
export const PIN_ERROR = 'Wrong PIN for this device.';
/** A PIN, when set, needs at least 6 characters: Argon2id slows guessing, but a 4-digit PIN is still only 10,000 tries. */
export function checkPin(pin) {
  if (pin && pin.length < 6) throw new RangeError('Use a PIN of at least 6 characters, or leave it empty.');
}

export const STARTUP_INPUT = new TextEncoder().encode('Basic Bodice Block app lock v1'); // the app lock's own secret
/**
 * Ask the device for a face check with one of `ids`: { id, prf } of the passkey used. With `both`, one check gives two
 * secrets: prf for the class notes and prf2 for the app lock (WebAuthn PRF evaluates two inputs at once).
 */
async function signIn(ids, both = false) {
  const cred = await navigator.credentials.get({ publicKey: {
    challenge: rand(32), userVerification: 'required', allowCredentials: ids.map((id) => ({ type: 'public-key', id: b64ToBytes(id) })),
    extensions: { prf: { eval: { first: PRF_INPUT, ...(both ? { second: STARTUP_INPUT } : {}) } } },
  } });
  const res = cred.getClientExtensionResults().prf?.results;
  if (!res?.first || (both && !res.second)) throw new Error('This device gave no key for Face ID. It needs iOS 18 or later.');
  return { id: bytesToB64(new Uint8Array(cred.rawId)), prf: new Uint8Array(res.first), ...(both ? { prf2: new Uint8Array(res.second) } : {}) };
}
/** One face check for the app lock and the class notes: { id, prf, prf2 }. */
export const faceBoth = (ids) => signIn(ids, true);
/**
 * The class notes' data key from a face check already made (the app lock's): { key, name, id }, or null when that
 * device needs more (a required PIN, a code server) or is not approved in this file.
 */
export async function notesKeyFromPrf(text, id, prf) {
  const entry = passkeyRecipients(text).find((r) => r.id === id);
  if (!entry || entry.server || (entry.pin && !entry.alt)) return null;
  try { return { key: await unwrapKey(prf, entry.pin ? entry.alt : entry), name: entry.name, id }; } catch { return null; }
}

/**
 * Approve this device (or, with securityKey, a security key such as a YubiKey): a new passkey named `name` whose secret
 * wraps the data `key`; with a `pin`, the PIN is needed as well; with `server` ({ url, id, share: async () => bytes }), a code-server share
 * too (an authenticator code each time). The passkey recipient for the vault file.
 */
export async function approveDevice(name, key, { pin = '', securityKey = false, server, pinOptional = false } = {}) {
  checkPin(pin);
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Basic Bodice Block' }, user: { id: rand(16), name, displayName: name }, challenge: rand(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: securityKey ? { authenticatorAttachment: 'cross-platform', residentKey: 'discouraged', userVerification: 'required' }
      : { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    extensions: { prf: { eval: { first: PRF_INPUT } } },
  } });
  const id = bytesToB64(new Uint8Array(cred.rawId));
  const ext = cred.getClientExtensionResults().prf;
  if (!ext?.enabled) throw new Error(securityKey ? 'This security key cannot keep a key for the notes (it needs hmac-secret / PRF).' : 'This device cannot keep a key with Face ID. It needs iOS 18 or later.');
  const prf = ext.results?.first ? new Uint8Array(ext.results.first) : (await signIn([id])).prf; // some devices answer only on sign-in
  const pinKdf = pin ? { name: 'Argon2id', ...ARGON2, salt: bytesToB64(rand(16)) } : undefined;
  const share = server && await server.share(); // after the passkey: a network wait first would use up the tap that Safari needs
  const wrapped = await wrapKey(prf, key, pinKdf && await pinSecret(pin, pinKdf), share);
  const alt = pinKdf && pinOptional ? await wrapKey(prf, key, undefined, share) : undefined; // opens without the PIN too
  return { id, name, ...(securityKey ? { kind: 'key' } : {}), ...(pinKdf ? { pin: pinKdf } : {}), ...(alt ? { alt } : {}),
    ...(server ? { server: { url: server.url, id: server.id } } : {}), ...wrapped };
}

/** Make an existing PIN entry's PIN optional: one face check with that passkey, then the key wrapped without the PIN. */
export async function altFor(id, key) {
  return wrapKey((await signIn([id])).prf, key);
}

/**
 * Face check with one of the vault's approved passkeys: the data key and the name of the device used. `pin` for a device
 * that has one; `share(server)` fetches the code-server share for one that needs an authenticator code.
 */
export async function unlockWithFaceId(text, pin = '', share = null) {
  const approved = passkeyRecipients(text);
  if (!approved.length) throw new Error('No device is approved yet. Unlock with the passphrase, then approve this device.');
  const { id, prf } = await signIn(approved.map((r) => r.id));
  const entry = approved.find((r) => r.id === id);
  if (entry.pin && !pin && !entry.alt) throw new Error(`${entry.name} also needs its PIN: enter it, then try again.`);
  if (entry.server && !share) throw new Error(`${entry.name} also needs an authenticator code: enter it, then try again.`);
  const s = entry.server ? await share(entry.server) : undefined; // a wrong code throws here, with the server's reason
  try {
    const usePin = entry.pin && pin; // a typed PIN is always checked; without one, an optional-PIN entry uses its alt wrap
    return { key: await unwrapKey(prf, usePin ? entry : entry.alt ?? entry, usePin && await pinSecret(pin, entry.pin), s), name: entry.name, id };
  } catch { throw new Error(entry.pin ? PIN_ERROR : 'This entry did not open the notes.'); }
}
