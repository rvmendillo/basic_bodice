// Sealing for the Studio (constitution VII): AES-256-GCM under the key of a scope, 'studio' for the atelier, 'finance' for
// costs, rates, prices, payments and accounts. What a sealed text belongs to is the additional data, so it cannot be moved
// to another place. Used for the records (store.js), the audit log (audit.js), the sync files and the keys file (link.js).

const enc = new TextEncoder(), dec = new TextDecoder();
export const SCOPES = Object.freeze(['studio', 'finance']);
export const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** A new AES-256-GCM key for a scope (extractable: it is wrapped for each device that may hold it). */
export const newScopeKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
/** `value` sealed as JSON under `key`, for one use only (`aad`): { iv, ct }. */
export async function sealJSON(key, aad, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, enc.encode(JSON.stringify(value))))) };
}
export async function openJSON(key, aad, { iv, ct }) {
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: enc.encode(aad) }, key, unb64(ct))));
}
/**
 * Open what was sealed for a scope. `keys`: { studio, finance?, old? }: the keys in use, and older ones ({ studio?,
 * finance? } each: from before a device was taken out, or before this one joined). AES-GCM refuses every key but the
 * right one, so each is tried in turn.
 */
export async function openScoped(keys, scope, aad, sealed) {
  let why = new Error('No key opens this.');
  for (const k of [keys?.[scope], ...(keys?.old ?? []).map((o) => o[scope])]) if (k) try { return await openJSON(k, aad, sealed); } catch (e) { why = e; }
  throw why;
}
