// Key pairs that stay on this device (story 11.3; spec studio-data). Safari reads an X25519 private key kept in IndexedDB back
// as nothing once the app was closed (WebKit bug 328001): this device's Studio key and a render's one-time key were lost
// there. Bytes and AES keys it does keep. So the private half is kept encrypted, under an AES key of its own that cannot be
// read out, and made a key again to be used. What that changes is said in docs/security.md: a script running on this site
// could copy the private half, where before it could only use it.
const X = { name: 'X25519' }, AES = 'AES-GCM';

/** A new X25519 pair, as the browser makes it. Made again when that fails: Safari's engine on Linux, where the tests run, fails at about one in 256. */
export async function freshPair(extractable = false) {
  for (let n = 1; ; n++) try { return await crypto.subtle.generateKey(X, extractable, ['deriveBits']); } catch (e) { if (n === 5) throw e; }
}

/** The private half { x, d } (base64url, as in a JWK) as it is kept: { v, publicRaw, key, iv, ct }. */
export async function keepPair({ x, d }, publicRaw) {
  const key = await crypto.subtle.generateKey({ name: AES, length: 256 }, false, ['encrypt', 'decrypt']), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: AES, iv, additionalData: publicRaw }, key, new TextEncoder().encode(JSON.stringify({ x, d }))));
  return { v: 1, publicRaw, key, iv, ct };
}
/** A new pair, as it is kept. */
export async function newPair() {
  const k = await freshPair(true);
  return keepPair(await crypto.subtle.exportKey('jwk', k.privateKey), new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)));
}
/**
 * A kept pair to use: { privateKey (not extractable), publicRaw }, or null when there is none or it cannot be read. One that
 * a browser kept as a key, from before 1.54.1, is used as it is.
 */
export async function openPair(kept) {
  if (kept?.privateKey) return kept;
  try {
    const { publicRaw, key, iv, ct } = kept, { x, d } = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: AES, iv, additionalData: publicRaw }, key, ct)));
    return { publicRaw, privateKey: await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'X25519', x, d }, X, false, ['deriveBits']) };
  } catch { return null; }
}
