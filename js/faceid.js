// Face ID for the class notes: passkeys with the WebAuthn PRF extension (iOS 18+ Safari; also Touch ID, Windows Hello).
// A passkey hands out a secret only after the device has checked the face. That secret (through HKDF) wraps the vault's
// 32-byte key, which is saved on this device; the passphrase itself is never saved. Several passkeys can be saved, each
// with a name: one per person or device. The website cannot tell faces apart: the device only says yes or no.
import { readJSON, writeJSON } from './store.js';
import { bytesToB64, b64ToBytes } from './vault.js';

export const FACEID_KEY = 'bodice.faceid.v1';
const PRF_INPUT = new TextEncoder().encode('Basic Bodice Block class notes v1'); // the same for every passkey
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const valid = (e) => !!e && ['id', 'name', 'vault', 'iv', 'wrapped'].every((k) => typeof e[k] === 'string' && e[k]);

/** The passkeys saved on this device: [{ id, name, vault, iv, wrapped }]. */
export function listFaceIds() {
  const list = readJSON(FACEID_KEY, []);
  return Array.isArray(list) ? list.filter(valid) : [];
}
export const removeFaceId = (id) => writeJSON(FACEID_KEY, listFaceIds().filter((e) => e.id !== id));

/** Whether this device has a built-in check (Face ID, Touch ID, Windows Hello) a passkey can use. */
export async function faceIdAvailable() {
  try {
    return !!(globalThis.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
  } catch {
    return false;
  }
}

async function wrapping(prf) {
  const base = await crypto.subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: PRF_INPUT }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** Wrap the vault key with a passkey's secret, and back. */
export async function wrapKey(prf, key) {
  const iv = rand(12);
  return { iv: bytesToB64(iv), wrapped: bytesToB64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await wrapping(prf), key))) };
}
export async function unwrapKey(prf, { iv, wrapped }) {
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(iv) }, await wrapping(prf), b64ToBytes(wrapped)));
}

/** Ask the device for a face check with one of `ids`: { id, prf } of the passkey used. */
async function signIn(ids) {
  const cred = await navigator.credentials.get({ publicKey: {
    challenge: rand(32), userVerification: 'required', allowCredentials: ids.map((id) => ({ type: 'public-key', id: b64ToBytes(id) })),
    extensions: { prf: { eval: { first: PRF_INPUT } } },
  } });
  const prf = cred.getClientExtensionResults().prf?.results?.first;
  if (!prf) throw new Error('This device gave no key for Face ID. It needs iOS 18 or later.');
  return { id: bytesToB64(new Uint8Array(cred.rawId)), prf: new Uint8Array(prf) };
}

/** New passkey named `name` that unlocks the vault `vault` (its id) with `key`. */
export async function addFaceId(name, vault, key) {
  const cred = await navigator.credentials.create({ publicKey: {
    rp: { name: 'Basic Bodice Block' }, user: { id: rand(16), name, displayName: name }, challenge: rand(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    extensions: { prf: { eval: { first: PRF_INPUT } } },
  } });
  const id = bytesToB64(new Uint8Array(cred.rawId));
  const ext = cred.getClientExtensionResults().prf;
  if (!ext?.enabled) throw new Error('This device cannot keep a key with Face ID. It needs iOS 18 or later.');
  const prf = ext.results?.first ? new Uint8Array(ext.results.first) : (await signIn([id])).prf; // some devices answer only on sign-in
  const entry = { id, name, vault, ...(await wrapKey(prf, key)) };
  writeJSON(FACEID_KEY, [...listFaceIds(), entry]);
  return entry;
}

/** Face check, then the vault key for `vault` and the name of the passkey used. */
export async function unlockWithFaceId(vault) {
  const list = listFaceIds().filter((e) => e.vault === vault);
  if (!list.length) throw new Error('Face ID was set up for an older version of the notes. Unlock with the passphrase, then add Face ID again.');
  const { id, prf } = await signIn(list.map((e) => e.id));
  const entry = list.find((e) => e.id === id);
  return { key: await unwrapKey(prf, entry), name: entry.name };
}
