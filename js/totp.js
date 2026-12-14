// Authenticator codes (TOTP, RFC 6238): 6 digits, 30-second steps, HMAC-SHA-1, as Microsoft and Google Authenticator use.
// Pure Web Crypto: the same code runs in the browser, in Node (tests) and in the Cloudflare Worker (worker/notes-2fa.js).

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const STEP = 30;

/** Bytes -> base32 without padding (the authenticator apps' "manual key"). */
export function toBase32(bytes) {
  let bits = 0, value = 0, out = '';
  for (const b of bytes) {
    value = (value << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  return bits > 0 ? out + B32[(value << (5 - bits)) & 31] : out;
}
/** Base32 -> bytes; spaces, case and padding are ignored. Throws on other characters. */
export function fromBase32(text) {
  const s = text.toUpperCase().replace(/[\s=]/g, '');
  let bits = 0, value = 0;
  const out = [];
  for (const c of s) {
    const i = B32.indexOf(c);
    if (i < 0) throw new Error('Not a valid authenticator key.');
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}

/** A new 20-byte (160-bit) secret, as base32. */
export const newTotpSecret = () => toBase32(crypto.getRandomValues(new Uint8Array(20)));

/** The 6-digit code for base32 `secret` in 30-second step `step` (default: now). */
export async function totpCode(secret, step = Math.floor(Date.now() / 1000 / STEP)) {
  const key = await crypto.subtle.importKey('raw', fromBase32(secret), { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const msg = new Uint8Array(8);
  new DataView(msg.buffer).setBigUint64(0, BigInt(step));
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, msg));
  const o = h[19] & 15;
  const n = (((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1_000_000;
  return String(n).padStart(6, '0');
}

/** The step `code` matches, allowing one step either side for clock drift; -1 if none. */
export async function matchStep(secret, code, now = Date.now()) {
  const c = String(code).replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return -1;
  const t = Math.floor(now / 1000 / STEP);
  for (const s of [t, t - 1, t + 1]) if (await totpCode(secret, s) === c) return s;
  return -1;
}
export const checkCode = async (secret, code, now) => (await matchStep(secret, code, now)) >= 0;

/** The otpauth:// link (and QR content) an authenticator app adds. */
export const otpauthURI = (label, secret, issuer = 'Basic Bodice Block') =>
  `otpauth://totp/${encodeURIComponent(`${issuer}:${label}`)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=${STEP}`;
