// Face ID for the class notes: approved devices are passkeys listed in the vault file itself (js/vault.js, v3).
// A passkey (WebAuthn with the PRF extension: iOS 18+ Safari, also Touch ID and Windows Hello) hands out a secret only
// after the device has checked the face. That secret (through HKDF) wraps the vault's data key in the passkey's
// recipient entry. The website cannot tell faces apart: the device only says yes or no. On iPhone, iCloud Keychain syncs
// passkeys, so every device on the same Apple ID can use an approved passkey.
import { bytesToB64, b64ToBytes, passkeyRecipients } from './vault.js';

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

async function wrapping(prf) {
  const base = await crypto.subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: PRF_INPUT }, base,
    { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** Wrap the vault's data key with a passkey's secret, and back. */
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

/** Approve this device: a new passkey named `name` whose secret wraps the data `key`. The passkey recipient for the vault file. */
export async function approveDevice(name, key) {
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
  return { id, name, ...(await wrapKey(prf, key)) };
}

/** Face check with one of the vault's approved passkeys: the data key and the name of the device used. */
export async function unlockWithFaceId(text) {
  const approved = passkeyRecipients(text);
  if (!approved.length) throw new Error('No device is approved yet. Unlock with the passphrase, then approve this device.');
  const { id, prf } = await signIn(approved.map((r) => r.id));
  const entry = approved.find((r) => r.id === id);
  return { key: await unwrapKey(prf, entry), name: entry.name };
}
