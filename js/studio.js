// Studio render (story 10.7): the photos and the look, sealed on this device to the repository's own studio key, are
// rendered off the phone by the repository's GitHub Actions job (.github/workflows/studio.yml: Blender, strand hair,
// Cycles), and the stills and clip come back sealed to a one-time key made here for that render. Opt-in, said plainly.
//
// Seal (v1), the same in scripts/studio/seal.py and the native app's StudioRender.swift:
//   X25519(eph, recipient) -> HKDF-SHA-256(salt = eph public || recipient public, info "Basic Bodice Block studio v1")
//   -> AES-256-GCM (12-byte nonce, additional data "studio:" + purpose). JSON { v: 1, epk, iv, ct }, base64url.

const enc = new TextEncoder();
const INFO = enc.encode('Basic Bodice Block studio v1');
export const url64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const from64 = (s) => { const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(s).length % 4)) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const X = { name: 'X25519' };

/** A new X25519 key pair: { privateKey (CryptoKey), publicRaw (32 bytes) }. */
export async function newKeyPair() {
  const k = await crypto.subtle.generateKey(X, true, ['deriveBits']);
  return { privateKey: k.privateKey, publicRaw: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) };
}
async function aesKey(priv, peerRaw, saltA, saltB) {
  const peer = await crypto.subtle.importKey('raw', peerRaw, X, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'X25519', public: peer }, priv, 256));
  if (shared.every((v) => v === 0)) throw new Error('Studio: a bad key.'); // a low-order point
  const salt = new Uint8Array(64); salt.set(saltA, 0); salt.set(saltB, 32);
  const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: INFO }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Seal `bytes` to the recipient's X25519 public key (32 bytes), for `purpose` (bound as additional data). */
export async function seal(recipientRaw, bytes, purpose, { eph = null, iv = crypto.getRandomValues(new Uint8Array(12)) } = {}) {
  const e = eph ?? await newKeyPair();
  const key = await aesKey(e.privateKey, recipientRaw, e.publicRaw, recipientRaw);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`studio:${purpose}`) }, key, bytes));
  return JSON.stringify({ v: 1, epk: url64(e.publicRaw), iv: url64(iv), ct: url64(ct) });
}

/** Open a seal with our private key (and our public key, which is in the key's salt). Throws if anything was changed. */
export async function open(sealed, privateKey, ownRaw, purpose) {
  const o = typeof sealed === 'string' ? JSON.parse(sealed) : sealed;
  if (o?.v !== 1 || typeof o.epk !== 'string' || typeof o.iv !== 'string' || typeof o.ct !== 'string') throw new Error('Studio: not a sealed render.');
  const epk = from64(o.epk), iv = from64(o.iv);
  if (epk.length !== 32 || iv.length !== 12) throw new Error('Studio: not a sealed render.');
  const key = await aesKey(privateKey, epk, epk, ownRaw);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`studio:${purpose}`) }, key, from64(o.ct)));
}

/**
 * What a render needs, as one blob: the photos (JPEG bytes, 3..22), the look, and the key the result is sealed to.
 * Packed as: uint32 header length, JSON header { look, reply, photos: [sizes] }, then the photos one after another.
 */
export function packRequest(photos, look, replyRaw) {
  if (!Array.isArray(photos) || photos.length < 3 || photos.length > 22) throw new RangeError('Studio: choose 3 to 22 photos.');
  const head = enc.encode(JSON.stringify({ v: 1, look, reply: url64(replyRaw), photos: photos.map((p) => p.length) }));
  const out = new Uint8Array(4 + head.length + photos.reduce((n, p) => n + p.length, 0));
  new DataView(out.buffer).setUint32(0, head.length);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const p of photos) { out.set(p, at); at += p.length; }
  return out;
}
export function unpackRequest(bytes) {
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  let at = 4 + n;
  const photos = head.photos.map((len) => { const p = bytes.subarray(at, at + len); at += len; return p; });
  return { look: head.look, reply: from64(head.reply), photos };
}
