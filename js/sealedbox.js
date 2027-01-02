// libsodium's sealed box (crypto_box_seal), which GitHub asks for when an app saves an Actions secret (story 10.15): only
// the holder of the recipient's private half can open it. X25519 comes from Web Crypto; Salsa20, Poly1305 and BLAKE2b from
// the audited @noble libraries (vendor/). Loaded only when the studio is set up.
import { hsalsa, xsalsa20poly1305 } from '../vendor/noble-ciphers/salsa.js';
import { blake2b } from '../vendor/noble-hashes/blake2.js';
import { freshPair } from './keybox.js';

const X = { name: 'X25519' };
const words = (bytes) => new Uint32Array(Uint8Array.from(bytes).buffer);
const join = (a, b) => { const out = new Uint8Array(a.length + b.length); out.set(a); out.set(b, a.length); return out; };
const SIGMA = words(new TextEncoder().encode('expand 32-byte k')); // Salsa20's constant

/** The box's key and nonce, as libsodium makes them from the shared secret and the two public keys. */
export function boxOf(shared, epk, to) {
  const key = new Uint32Array(8);
  hsalsa(SIGMA, words(shared), new Uint32Array(4), key);
  return xsalsa20poly1305(new Uint8Array(key.buffer), blake2b(join(epk, to), { dkLen: 24 }));
}
/** `message` (bytes) sealed to the public key `to` (32 bytes): a one-time public key, then the box. `eph`: that one-time pair, given only by the tests. */
export async function sealedBox(message, to, eph = null) {
  const e = eph ?? await freshPair(), epk = new Uint8Array(await crypto.subtle.exportKey('raw', e.publicKey));
  const shared = await crypto.subtle.deriveBits({ name: 'X25519', public: await crypto.subtle.importKey('raw', to, X, false, []) }, e.privateKey, 256);
  return join(epk, boxOf(new Uint8Array(shared), epk, to).encrypt(message));
}
