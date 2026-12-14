// Class notes vault: photos and typed notes sealed with a passphrase (PBKDF2-SHA-256 key, AES-256-GCM) and kept as
// base64 text, so the public repository and site never hold a readable image, caption or note.
// Web Crypto only: the same code runs in the browser and in Node 20+ (scripts/notes-vault.mjs, tests).
//
// Sealed text: {"v":2,"kdf":{"name":"PBKDF2","hash":"SHA-256","iterations":N,"salt":B64},"iv":B64,"data":B64}
// data (v2): AES-GCM over [4-byte header length, big-endian][UTF-8 JSON {"items":[{"name","caption","type","size"}]}][the files' bytes,
// one after another]. Raw bytes, so base64 is applied once (v1 put base64 inside the JSON, then base64 again: about 1.78x the files).
// v1 data: AES-GCM over the UTF-8 JSON {"items":[{"name","caption","type","data":B64}]}; still opened.
// An item is a photo (jpeg, png, webp) or typed notes (text/markdown: the UTF-8 text as base64).

export const NOTES_ERROR = 'Wrong passphrase or damaged file';
export const NOTE_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'text/markdown']);
const MAX_ITERATIONS = 10_000_000; // a damaged count must not lock up the page

/** Bytes -> base64, in chunks: spreading a whole photo into String.fromCharCode would overflow the call stack. */
export function bytesToB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Base64 -> bytes (throws on text that is not base64). */
export function b64ToBytes(b64) {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// A plain character class: a pattern of 4-character groups overflows the regexp stack on a large photo.
const isB64 = (s) => typeof s === 'string' && s.length > 0 && s.length % 4 === 0 && /^[A-Za-z0-9+/]*={0,2}$/.test(s); // an empty file is no photo
const validIterations = (n) => Number.isInteger(n) && n >= 1 && n <= MAX_ITERATIONS;
const validItems = (items) => Array.isArray(items) && items.length > 0 && items.every((it) => it
  && typeof it.name === 'string' && typeof it.caption === 'string' && NOTE_TYPES.includes(it.type) && isB64(it.data));
const pick = ({ name, caption, type, data }) => ({ name, caption, type, data });

async function deriveKey(passphrase, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/**
 * Seal photos and typed notes into vault text, with a fresh salt and IV every time.
 * @param {{name: string, caption: string, type: string, data: string}[]} items data: the file's bytes as base64
 */
export async function sealNotes(items, passphrase, { iterations = 600000 } = {}) {
  if (!validItems(items)) throw new TypeError('Notes: give at least one { name, caption, type, data } item: a jpeg, png or webp photo or markdown text, as base64.');
  if (typeof passphrase !== 'string' || !passphrase) throw new TypeError('Notes: a passphrase is required.');
  if (!validIterations(iterations)) throw new RangeError(`Notes: iterations must be a whole number from 1 to ${MAX_ITERATIONS}.`);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const files = items.map((it) => b64ToBytes(it.data));
  const head = new TextEncoder().encode(JSON.stringify({ items: items.map(({ name, caption, type }, i) => ({ name, caption, type, size: files[i].length })) }));
  const plain = new Uint8Array(4 + head.length + files.reduce((n, f) => n + f.length, 0));
  new DataView(plain.buffer).setUint32(0, head.length);
  plain.set(head, 4);
  files.reduce((at, f) => (plain.set(f, at), at + f.length), 4 + head.length);
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await deriveKey(passphrase, salt, iterations), plain));
  return JSON.stringify({ v: 2, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations, salt: bytesToB64(salt) }, iv: bytesToB64(iv), data: bytesToB64(data) });
}

const utf8 = (bytes) => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
/** v2 plaintext -> items with base64 data; the sizes must add up to exactly the bytes after the header. */
function unpack(plain) {
  const n = new DataView(plain.buffer).getUint32(0);
  const { items } = JSON.parse(utf8(plain.subarray(4, 4 + n)));
  let at = 4 + n;
  const out = items.map((it) => {
    if (!Number.isInteger(it.size) || it.size < 1) throw new Error(NOTES_ERROR);
    const data = bytesToB64(plain.subarray(at, at + it.size));
    at += it.size;
    return { ...it, data };
  });
  if (at !== plain.length) throw new Error(NOTES_ERROR);
  return out;
}

/** Open vault text. Every failure (parse, version, decrypt, shape) is the same Error(NOTES_ERROR): it tells nothing about the file. */
export async function openNotes(text, passphrase) {
  try {
    const o = JSON.parse(text);
    const k = o.kdf;
    if ((o.v !== 1 && o.v !== 2) || k.name !== 'PBKDF2' || k.hash !== 'SHA-256' || !validIterations(k.iterations)) throw new Error(NOTES_ERROR);
    const salt = b64ToBytes(k.salt), iv = b64ToBytes(o.iv);
    if (salt.length !== 16 || iv.length !== 12) throw new Error(NOTES_ERROR);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, await deriveKey(passphrase, salt, k.iterations), b64ToBytes(o.data)));
    const items = o.v === 1 ? JSON.parse(utf8(plain)).items : unpack(plain);
    if (!validItems(items)) throw new Error(NOTES_ERROR);
    return items.map(pick);
  } catch {
    throw new Error(NOTES_ERROR);
  }
}
