// Class notes vault: photos and typed notes sealed with AES-256-GCM and kept as
// base64 text, so the public repository and site never hold a readable image, caption or note.
// Web Crypto only: the same code runs in the browser and in Node 20+ (scripts/notes-vault.mjs, tests).
//
// Sealed text, v3: {"v":3,"iv":B64,"data":B64,"recipients":[...]}. A random 32-byte data key encrypts the files; each
// recipient wraps that key with AES-GCM: {"type":"passphrase"|"recovery","kdf":{"name":"Argon2id","m","t","p","salt"},"iv","wrapped"}
// (a typed secret through Argon2id, RFC 9106: 64 MiB, 3 passes; pure JS from @noble/hashes in vendor/) or
// {"type":"passkey","id","name","iv","wrapped"} (an approved device: its passkey's PRF secret, js/faceid.js), with
// optional "kind":"key" (a security key such as a YubiKey), "pin":{Argon2id settings,"salt"} (then the PIN is needed too)
// "alt":{"iv","wrapped"} (the same key wrapped without the PIN, so the PIN is optional) and "server":{"url","id"} (then a share from the code server, worker/notes-2fa.js, given for a live authenticator code).
// {"type":"tag","id","name","iv","wrapped","pin"?} is an NFC tag: a random secret on the tag, through HKDF (js/tag.js).
// Optional top-level "totp":{"iv","wrapped"}: an authenticator secret under the data key, checked in the app after
// unlocking. That check is a speed bump only: whoever opens the data key can skip it.
// data: AES-GCM over [4-byte header length, big-endian][header JSON {"items":[{"name","caption","type","size"}]}][the files'
// raw bytes], so base64 is applied once. Older files still open: v2 (that data under a key straight from the passphrase,
// {"kdf":{...,"salt"},"iv","data"}) and v1 (base64 inside a JSON bundle). PBKDF2-SHA-256 settings still open too.
// An item is a photo (jpeg, png, webp) or typed notes (text/markdown: the UTF-8 text as base64).
//
// v4 (1.34.0): the notes in separate files, so approving a device changes one small file and each package downloads
// (and can be removed) on its own. notes/users.enc.json: {"v":4,"recipients":[as v3],"check":{"iv","data"},"totp"?,
// "parts":{"<name>":{"file","size"}}}: the recipients wrap the master key as in v3, and "check" (AES-GCM of CHECK under
// it) proves a key. Each part, notes/<file>: {"v":4,"part":"<name>","iv","data"}: its items packed as v3, under
// HKDF-SHA-256(master key, "Basic Bodice Block notes part v4: <name>"), with the part's name as additional data, so a
// part cannot be passed off as another. Parts: notes (typed notes and photos), voice (the book's voice), comic.

import { argon2idAsync } from '../vendor/noble-hashes/argon2.js';

export const NOTES_ERROR = 'Wrong passphrase or damaged file';
export const NOTE_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp', 'text/markdown', 'audio/mp4', 'audio/mpeg', 'application/json']); // audio: the ebook's voiceover (Opus in MP4 since 1.32.0, AAC before; MP3 in files sealed before 1.23.0); JSON: the comic's dialogue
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

/** Argon2id settings: RFC 9106's second recommendation (64 MiB, 3 passes, one lane: JavaScript has no threads here). */
export const ARGON2 = Object.freeze({ m: 65536, t: 3, p: 1 });
// A damaged file must not ask for absurd work: at most 256 MiB, 10 passes, 4 lanes.
const validArgon = (k) => Number.isInteger(k.m) && Number.isInteger(k.t) && Number.isInteger(k.p)
  && k.p >= 1 && k.p <= 4 && k.m >= 8 * k.p && k.m <= 262144 && k.t >= 1 && k.t <= 10;
const validKdf = (k) => (k.name === 'Argon2id' ? validArgon(k) : k.name === 'PBKDF2' && k.hash === 'SHA-256' && validIterations(k.iterations));

/** The 32-byte AES key a passphrase makes for this salt and these settings. */
async function rawKey(passphrase, salt, k) {
  const secret = new TextEncoder().encode(passphrase.normalize('NFC'));
  if (k.name === 'Argon2id') return argon2idAsync(secret, salt, { m: k.m, t: k.t, p: k.p, dkLen: 32 }); // yields to the page while it works
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: k.iterations }, base, 256));
}
/** The 32-byte secret a device PIN adds to a passkey's (js/faceid.js): Argon2id over the PIN with `pin`'s salt and settings. */
export async function pinSecret(pin, { salt, ...k }) {
  if (!validKdf(k)) throw new RangeError('Damaged: its key settings are not ones this app makes.');
  return rawKey(pin, b64ToBytes(salt), k);
}
const aesKey = (raw, use) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]);

/** v2 and v3 plaintext: [4-byte header length, big-endian][header JSON {items:[{name, caption, type, size}]}][the files' raw bytes]. */
function pack(items) {
  const files = items.map((it) => b64ToBytes(it.data));
  const head = new TextEncoder().encode(JSON.stringify({ items: items.map(({ name, caption, type }, i) => ({ name, caption, type, size: files[i].length })) }));
  const plain = new Uint8Array(4 + head.length + files.reduce((n, f) => n + f.length, 0));
  new DataView(plain.buffer).setUint32(0, head.length);
  plain.set(head, 4);
  files.reduce((at, f) => (plain.set(f, at), at + f.length), 4 + head.length);
  return plain;
}
const seal = async (raw, bytes) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(raw, 'encrypt'), bytes))) };
};
const unseal = async (raw, iv, data) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(iv) }, await aesKey(raw, 'decrypt'), b64ToBytes(data)));

/** Settings for a typed secret (passphrase or recovery code): Argon2id by default, PBKDF2 when `iterations` is given (older files, tests). */
function kdfFor({ iterations, argon2 = ARGON2 } = {}) {
  const kdf = iterations === undefined ? { name: 'Argon2id', ...argon2 } : { name: 'PBKDF2', hash: 'SHA-256', iterations };
  if (kdf.name === 'PBKDF2' && !validIterations(iterations)) throw new RangeError(`Notes: iterations must be a whole number from 1 to ${MAX_ITERATIONS}.`);
  if (kdf.name === 'Argon2id' && !validArgon(kdf)) throw new RangeError('Notes: Argon2id needs whole m (KiB, 8·p to 262144), t (1-10) and p (1-4).');
  return kdf;
}
/** A recipient that opens the data key with a typed secret: { type: 'passphrase' | 'recovery', kdf, iv, wrapped }. */
async function secretRecipient(type, secret, dataKey, opts) {
  if (typeof secret !== 'string' || !secret) throw new TypeError(`Notes: a ${type} is required.`);
  const kdf = kdfFor(opts), salt = crypto.getRandomValues(new Uint8Array(16));
  const { iv, data } = await seal(await rawKey(secret, salt, kdf), dataKey);
  return { type, kdf: { ...kdf, salt: bytesToB64(salt) }, iv, wrapped: data };
}

/**
 * Seal photos and typed notes (vault v3). A random 32-byte data key encrypts the files; each recipient wraps that key:
 * a passphrase, a recovery code (strict mode) or an approved device's passkey (js/faceid.js). Returns { text, key }.
 * @param {{name: string, caption: string, type: string, data: string}[]} items data: the file's bytes as base64
 */
export async function sealVault(items, { passphrase, recovery, ...opts } = {}) {
  if (!validItems(items)) throw new TypeError('Notes: give at least one { name, caption, type, data } item: a jpeg, png or webp photo or markdown text, as base64.');
  if (!passphrase && !recovery) throw new TypeError('Notes: a passphrase is required.');
  const key = crypto.getRandomValues(new Uint8Array(32));
  const recipients = [];
  if (passphrase !== undefined) recipients.push(await secretRecipient('passphrase', passphrase, key, opts));
  if (recovery !== undefined) recipients.push(await secretRecipient('recovery', recovery, key, opts));
  return { text: JSON.stringify({ v: 3, recipients, ...(await seal(key, pack(items))) }), key };
}
/** Seal with a passphrase: the vault text. */
export const sealNotes = async (items, passphrase, opts = {}) => (await sealVault(items, { ...opts, passphrase })).text;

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

const validServer = (v) => v === undefined || (!!v && typeof v.id === 'string' && typeof v.url === 'string' && v.url.startsWith('https://'));
const validPin = (p) => p === undefined || (!!p && p.name === 'Argon2id' && validArgon(p));
const validAlt = (a) => a === undefined || (!!a && typeof a.iv === 'string' && typeof a.wrapped === 'string');
const optStr = (v) => v === undefined || typeof v === 'string';
const validEpk = (e) => e === undefined || (!!e && typeof e.x === 'string' && typeof e.y === 'string');
/** A restore copy (1.39.1): the key under the passkey's secret and a PIN, not bound to a device ({ pin: Argon2id, iv, wrapped }). */
const validRescue = (r) => r === undefined || (!!r && validAlt(r) && !!r.pin && r.pin.name === 'Argon2id' && validArgon(r.pin));
const validRecipient = (r) => !!r && typeof r.iv === 'string' && typeof r.wrapped === 'string' && (r.code === undefined || typeof r.code === 'boolean') && validAlt(r.alt) && optStr(r.owner) && optStr(r.registered) && validEpk(r.epk) && optStr(r.dev) && optStr(r.cred) && optStr(r.place) && optStr(r.group)
  && (r.type === 'tag' ? typeof r.id === 'string' && typeof r.name === 'string' && validPin(r.pin)
    : r.type === 'passkey' ? typeof r.id === 'string' && typeof r.name === 'string' && (r.pin === undefined || (!!r.pin && r.pin.name === 'Argon2id' && validArgon(r.pin))) && validServer(r.server) && validRescue(r.rescue) && validAlt(r.restore) : ['passphrase', 'recovery'].includes(r.type) && !!r.kdf && validKdf(r.kdf));
const validParts = (p) => !!p && typeof p === 'object' && !Array.isArray(p)
  && Object.entries(p).every(([n, f]) => PART_NAME.test(n) && !!f && typeof f.file === 'string' && FILE_NAME.test(f.file) && Number.isInteger(f.size) && f.size >= 0);
function parse(text) {
  const o = JSON.parse(text);
  if ((o.v === 3 || o.v === 4) && !(Array.isArray(o.recipients) && o.recipients.every(validRecipient))) throw new Error(NOTES_ERROR);
  if (o.v === 4 && !(o.check && typeof o.check.iv === 'string' && typeof o.check.data === 'string' && validParts(o.parts))) throw new Error(NOTES_ERROR);
  if (o.totp !== undefined && !(o.totp && typeof o.totp.iv === 'string' && typeof o.totp.wrapped === 'string')) throw new Error(NOTES_ERROR);
  if (o.publish !== undefined && !(o.publish && typeof o.publish.iv === 'string' && typeof o.publish.data === 'string')) throw new Error(NOTES_ERROR); // the shared GitHub token (1.43.0), encrypted
  const u43 = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
  if (o.apk !== undefined && !(o.apk && u43(o.apk.x) && u43(o.apk.y) && o.ask && typeof o.ask.iv === 'string' && typeof o.ask.wrapped === 'string')) throw new Error(NOTES_ERROR); // the approvers' key (1.46.0)
  if (o.v !== 3 && o.v !== 4 && !((o.v === 1 || o.v === 2) && validKdf(o.kdf))) throw new Error(NOTES_ERROR);
  return o;
}

/**
 * Open vault text with a typed secret (the passphrase, or in a v3 file also the recovery code), or with the 32-byte data
 * key (Face ID unwraps it from a passkey recipient). Returns { items, key }. Every failure (parse, version, decrypt,
 * shape) is the same Error(NOTES_ERROR): it tells nothing about the file.
 */
export async function openVault(text, { passphrase, key } = {}) {
  try {
    const o = parse(text);
    let raw = key && new Uint8Array(key), via = key ? null : 'passphrase'; // which way in opened it: 'passphrase' | 'recovery' (null: a key given)
    if (!raw && (o.v === 3 || o.v === 4)) { // try each typed-secret recipient
      for (const r of o.recipients.filter((x) => x.kdf)) { // the passphrase and the recovery code
        raw = await unseal(await rawKey(passphrase, b64ToBytes(r.kdf.salt), r.kdf), r.iv, r.wrapped).catch(() => null);
        if (raw) { via = r.type; break; }
      }
    }
    if (!raw) { // v1 and v2: the key comes straight from the passphrase
      const salt = b64ToBytes(o.kdf.salt);
      if (salt.length !== 16) throw new Error(NOTES_ERROR);
      raw = await rawKey(passphrase, salt, o.kdf);
    }
    if (o.v === 4) { // the users file: the key is proved by the check; the items are in the parts (openPart)
      if (raw.length !== 32 || utf8(await unseal(raw, o.check.iv, o.check.data)) !== CHECK) throw new Error(NOTES_ERROR);
      return { items: [], key: raw, via, parts: o.parts };
    }
    if (raw.length !== 32 || b64ToBytes(o.iv).length !== 12) throw new Error(NOTES_ERROR);
    const plain = await unseal(raw, o.iv, o.data);
    const items = o.v === 1 ? JSON.parse(utf8(plain)).items : unpack(plain);
    if (!validItems(items)) throw new Error(NOTES_ERROR);
    return { items: items.map(pick), key: raw, via };
  } catch {
    throw new Error(NOTES_ERROR);
  }
}
/** Open vault text with the passphrase (or recovery code): the items. */
export const openNotes = async (text, passphrase) => (await openVault(text, { passphrase })).items;

/** The vault's recipients without their secrets: [{ type, name?, id? }]; [] for a v1 or v2 file, or text that is no vault. */
export function vaultRecipients(text) {
  try {
    const o = parse(text);
    return o.v === 3 || o.v === 4 ? o.recipients.map(({ type, name, id, kind, pin, server, code, alt, owner, registered, epk, dev, cred, place, group }) => ({ type, ...(name === undefined ? {} : { name, id, ...(kind ? { kind } : {}), ...(dev ? { dev } : {}), ...(cred ? { cred } : {}), ...(place ? { place } : {}), ...(group ? { group } : {}), ...(pin ? { pin: true } : {}), ...(server ? { server: true } : {}), ...(alt ? { pinOptional: true } : {}), ...(owner ? { owner } : {}), ...(registered ? { registered } : {}), ...(epk ? { epk: true } : {}) }), ...(typeof code === 'boolean' ? { code } : {}) })) : [];
  } catch { return []; }
}
/** Whether the file asks for an authenticator code in the app after unlocking. */
export function vaultHasTotp(text) {
  try { return parse(text).totp !== undefined; } catch { return false; }
}
/**
 * Whether opening with way in `via` (a recipient id, or 'passphrase' / 'recovery') also needs the in-app code. While
 * the file has a code secret, only "code": false lets a way in skip it (so 1.13 and 1.14 files ask every way in).
 */
export function needsCode(text, via) {
  try {
    const o = parse(text);
    if (!o.totp) return false;
    const r = (o.recipients ?? []).find((x) => x.id === via || (x.kdf && x.type === via));
    return !!r && r.code !== false; // no flag yet (1.13/1.14 files, or a way in added before): the code is needed
  } catch { return false; }
}
/** The in-app authenticator secret (base32) under data `key`, or null when the file has none. */
export async function vaultTotp(text, key) {
  const { totp } = parse(text);
  return totp ? new TextDecoder().decode(await unseal(new Uint8Array(key), totp.iv, totp.wrapped)) : null;
}
/** Passkey recipients in full ({ id, name, iv, wrapped }): Face ID unwraps the data key with one of them. */
export const passkeyRecipients = (text) => (vaultRecipients(text).length ? parse(text).recipients.filter((r) => r.type === 'passkey') : []);
/** NFC tag recipients in full: a tag's secret unwraps the data key from one of them. */
export const tagRecipients = (text) => (vaultRecipients(text).length ? parse(text).recipients.filter((r) => r.type === 'tag') : []);

/**
 * A changed copy of a v3 vault, opened with `key`: the files stay as they are, only the recipients change.
 * change: { addPasskey: recipient } | { addTag: recipient } | { remove: passkey or tag id } | { passphrase: new passphrase } (adds or replaces it)
 *       | { strict: recovery code } (drops the passphrase, adds or replaces the recovery code)
 *       | { totp: base32 secret | null } (sets or drops the in-app code check; set: every way in asks for it)
 *       | { setCode: { ref: recipient id | 'passphrase' | 'recovery', on } } (that way in asks for the code, or not)
 *       | { setAlt: { id, alt: { iv, wrapped } } } | { dropAlt: id } (a PIN entry's PIN becomes optional, or required again)
 *       | { edit: { id, name?, owner? } } | { rewrap: { id, iv, wrapped, pin?, alt? } } (rename; a new wrap, e.g. a new PIN)
 *       | { convert: { id, dev, iv, wrapped, pin?, alt? } } (bound to its device: epk dropped, dev set, the wrap replaced)
 *       | { replace: { id, entry } } (an approved device approved again: its entry updated where it was, 1.39.1)
 *       | { retire: [passkey ids] } (passkeys no longer used: each device asks its passkey manager to drop them).
 * Kdf options as sealVault.
 * The last way in can never be removed: a file must keep a passphrase or a recovery code. Device, key and tag names
 * stay unique (any case). A passkey no entry uses any more is added to `retired` (the list devices clean up from).
 */
export async function changeVault(text, key, change, opts = {}) {
  const o = parse(text);
  if (o.v !== 3 && o.v !== 4) throw new Error('Notes: re-seal this file first (version 3 is needed).');
  await openVault(text, { key }); // the key must open it
  if (change.part) { // v4: a part sealed again (sealPart): its file and size in the list
    const { name, file, size } = change.part;
    if (o.v !== 4 || !PART_NAME.test(name) || !FILE_NAME.test(file) || !Number.isInteger(size) || size < 0) throw new TypeError('Notes: give a part { name, file, size } of a version 4 file.');
    return JSON.stringify({ ...o, parts: { ...o.parts, [name]: { file, size } } });
  }
  if (change.totp !== undefined) {
    const { totp, ...rest } = o; // eslint-disable-line no-unused-vars
    const unflag = ({ code, ...r }) => r; // eslint-disable-line no-unused-vars
    if (change.totp === null) return JSON.stringify({ ...rest, recipients: rest.recipients.map(unflag) });
    const { iv, data } = await seal(new Uint8Array(key), new TextEncoder().encode(change.totp));
    return JSON.stringify({ ...rest, recipients: rest.recipients.map((r) => ({ ...r, code: true })), totp: { iv, wrapped: data } }); // every way in asks for it, until switched off one by one
  }
  if (change.items) { // new contents under the same data key: every way in (passphrase, devices, tags) still opens it
    if (o.v === 4) throw new TypeError('Notes: a version 4 file keeps its items in parts: seal the part (sealPart).');
    if (!validItems(change.items)) throw new TypeError('Notes: give at least one { name, caption, type, data } item.');
    return JSON.stringify({ ...o, ...(await seal(new Uint8Array(key), pack(change.items))) });
  }
  let list = o.recipients;
  if (change.retire) { // passkeys no longer used, named for the devices to drop
    if (!Array.isArray(change.retire) || !change.retire.every((id) => typeof id === 'string' && CRED.test(id))) throw new TypeError('Notes: give passkey ids to retire.');
    return JSON.stringify(withRetired(o, list, change.retire));
  }
  if (change.replace) { // an approved device approved again: the entry is updated where it is (a new passkey, wrap or name)
    const { id, entry } = change.replace;
    if (!list.some((r) => r.id === id && r.type === 'passkey') || !entry || !validRecipient({ type: 'passkey', ...entry })) throw new Error('Notes: no such device to update.');
    list = list.map((r) => (r.id === id ? { type: 'passkey', ...entry } : r));
  } else if (change.edit) { // name and owner: plain fields, no key needed
    const { id, name, owner } = change.edit, clean = (t) => String(t ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!list.some((r) => r.id === id)) throw new Error('Notes: no such way in.');
    list = list.map((r) => {
      if (r.id !== id) return r;
      const { owner: _o, ...rest } = r; // eslint-disable-line no-unused-vars
      const o = owner === undefined ? r.owner : clean(owner);
      return { ...rest, name: name === undefined ? r.name : clean(name) || r.name, ...(o ? { owner: o } : {}) };
    });
  } else if (change.rewrap) { // a new wrap of the key for this entry (PIN set, changed or removed)
    const { id, iv, wrapped, pin, alt, rescue } = change.rewrap;
    if (!list.some((r) => r.id === id && (r.type === 'passkey' || r.type === 'tag')) || !validAlt({ iv, wrapped }) || !validPin(pin) || !validAlt(alt) || !validRescue(rescue)) throw new Error('Notes: no such way in.');
    list = list.map((r) => {
      if (r.id !== id) return r;
      const { pin: _p, alt: _a, rescue: _r, restore: _s, ...rest } = r; // eslint-disable-line no-unused-vars
      return { ...rest, iv, wrapped, ...(pin ? { pin } : {}), ...(alt ? { alt } : {}), ...(rescue ? { rescue } : {}), ...(!pin && r.restore ? { restore: r.restore } : {}) }; // a PIN removed: no PIN restore copy; a PIN set: none without it
    });
  } else if (change.convert) { // a request-approved or older entry bound to its device: its epk goes, dev and the new wrap come
    const { id, dev, iv, wrapped, pin, alt, rescue } = change.convert;
    const ok = typeof dev === 'string' && /^[A-Za-z0-9+/]{22}==$/.test(dev) && validAlt({ iv, wrapped }) && validPin(pin) && validAlt(alt) && validRescue(rescue);
    if (!ok || !list.some((r) => r.id === id && r.type === 'passkey' && r.kind !== 'key' && !r.server && (!r.dev || r.dev === dev))) throw new Error('Notes: no such device to update.');
    list = list.map((r) => {
      if (r.id !== id) return r;
      const { pin: _p, alt: _a, epk: _e, dev: _d, rescue: _r, restore: _s, ...rest } = r; // eslint-disable-line no-unused-vars
      return { ...rest, dev, iv, wrapped, ...(pin ? { pin } : {}), ...(alt ? { alt } : {}), ...(rescue ? { rescue } : {}), ...(!pin && r.restore ? { restore: r.restore } : {}) };
    });
  } else if (change.restore) { // 1.43.0: the restore copy of a passkey with no PIN (its secret alone), and the app it is on
    const { id, iv, wrapped, place } = change.restore;
    if (!validAlt({ iv, wrapped }) || !optStr(place) || !list.some((r) => r.id === id && r.type === 'passkey' && r.kind !== 'key' && !r.server && !r.pin)) throw new Error('Notes: no such device to update.');
    list = list.map((r) => (r.id === id ? { ...r, restore: { iv, wrapped }, ...(place && !r.place ? { place } : {}) } : r));
  } else if (change.setAlt || change.dropAlt) { // a PIN entry that also opens without its PIN (alt: the key wrapped by the device or tag alone)
    const id = change.setAlt?.id ?? change.dropAlt;
    if (!list.some((r) => r.id === id && r.pin) || (change.setAlt && !(change.setAlt.alt && validAlt(change.setAlt.alt)))) throw new Error('Notes: no such entry with a PIN.');
    list = list.map((r) => { if (r.id !== id) return r; const { alt, ...rest } = r; return change.setAlt ? { ...rest, alt: change.setAlt.alt } : rest; }); // eslint-disable-line no-unused-vars
  } else if (change.setCode) {
    const { ref, on } = change.setCode;
    if (!list.some((r) => r.id === ref || (r.kdf && r.type === ref))) throw new Error('Notes: no such way in.');
    list = list.map((r) => (r.id === ref || (r.kdf && r.type === ref) ? { ...r, code: !!on } : r));
  } else if (change.addPasskey) list = [...list.filter((r) => r.id !== change.addPasskey.id), { type: 'passkey', ...change.addPasskey }];
  else if (change.addTag) list = [...list.filter((r) => r.id !== change.addTag.id), { ...change.addTag, type: 'tag' }];
  else if (change.remove) list = list.filter((r) => r.id !== change.remove);
  else if (change.passphrase !== undefined) {
    const code = list.find((r) => r.kdf)?.code; // keeps the code setting of the passphrase (or recovery code) it replaces
    list = [...list.filter((r) => r.type !== 'passphrase'), { ...(await secretRecipient('passphrase', change.passphrase, key, opts)), ...(code !== undefined ? { code } : {}) }];
  }
  else if (change.strict !== undefined) {
    const code = list.find((r) => r.type === 'passphrase')?.code; // the recovery code keeps the passphrase's setting
    list = [...list.filter((r) => !r.kdf), { ...(await secretRecipient('recovery', change.strict, key, opts)), ...(code !== undefined ? { code } : {}) }];
  }
  else throw new TypeError('Notes: nothing to change.');
  const touched = change.addPasskey?.id ?? change.addTag?.id ?? change.replace?.entry?.id ?? (change.edit?.name !== undefined ? change.edit.id : null);
  const named = (r) => (r.type === 'passkey' || r.type === 'tag') && String(r.name ?? '').trim().toLowerCase();
  const mine = touched != null && list.find((r) => r.id === touched);
  if (mine && named(mine) && list.some((r) => r !== mine && named(r) === named(mine))) throw new Error(`Notes: “${mine.name}” is already the name of another device, key or tag.`);
  return JSON.stringify(withRetired(o, list, []));
}
const CRED = /^[A-Za-z0-9+/_-]{4,512}={0,2}$/;
/** The passkey (credential) id of a passkey entry: its own `cred`, else its id (js/faceid.js credOf). */
const credIn = (r) => r.cred ?? r.id;
/** The file with recipients `list`, and `retired` grown by `more` and by every passkey the old list used that the new one does not. */
function withRetired(o, list, more) {
  const now = new Set(list.filter((r) => r.type === 'passkey').map(credIn));
  const gone = o.recipients.filter((r) => r.type === 'passkey' && !now.has(credIn(r))).map(credIn);
  const retired = [...new Set([...(Array.isArray(o.retired) ? o.retired.filter((id) => typeof id === 'string' && CRED.test(id)) : []), ...gone, ...more])].filter((id) => !now.has(id)).slice(-200);
  const { retired: _r, ...rest } = o; // eslint-disable-line no-unused-vars
  return { ...rest, recipients: list, ...(retired.length ? { retired } : {}) };
}
/** Passkeys the notes no longer use (most recent last): each device asks its passkey manager to drop them. */
export function retiredCreds(text) {
  try { const o = parse(text); return Array.isArray(o.retired) ? o.retired.filter((id) => typeof id === 'string' && CRED.test(id)) : []; } catch { return []; }
}

// ---------- v4: the users file and the parts ----------
const CHECK = 'Basic Bodice Block notes v4';
const PART_NAME = /^[a-z][a-z0-9-]{0,31}$/;
const FILE_NAME = /^[a-z][a-z0-9-]{0,31}\.enc\.json$/;
/** The users file's name and each part's file, in notes/. */
export const USERS_FILE = 'users.enc.json';
export const PART_FILES = Object.freeze({ notes: 'notes.enc.json', voice: 'voice.enc.json', comic: 'comic.enc.json' });
/** Which part an item goes in: the comic's dialogue and voices, the book's voice, or the notes (typed notes, photos). */
export const partOf = (it) => (it.name.startsWith('comic/') || it.name.startsWith('voice/comic/') ? 'comic' : it.type.startsWith('audio/') ? 'voice' : 'notes');
const partKey = async (master, name) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32),
  info: new TextEncoder().encode(`Basic Bodice Block notes part v4: ${name}`) }, await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveBits']), 256));
const ad = (name) => ({ additionalData: new TextEncoder().encode(name) });

/** A part's file text: `items` under the part's own key (derived from the master `key`), bound to its `name`. */
export async function sealPart(name, items, key) {
  if (!PART_NAME.test(name) || !validItems(items)) throw new TypeError('Notes: give a part name and at least one { name, caption, type, data } item.');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, ...ad(name) }, await aesKey(await partKey(new Uint8Array(key), name), 'encrypt'), pack(items));
  return JSON.stringify({ v: 4, part: name, iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(data)) });
}
/** A part's items, opened with the master `key`; the same Error(NOTES_ERROR) for any failure (wrong key, part or file). */
export async function openPart(text, key, name) {
  try {
    const o = JSON.parse(text);
    if (o.v !== 4 || o.part !== name || !PART_NAME.test(name) || b64ToBytes(o.iv).length !== 12) throw new Error(NOTES_ERROR);
    const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(o.iv), ...ad(name) }, await aesKey(await partKey(new Uint8Array(key), name), 'decrypt'), b64ToBytes(o.data)));
    const items = unpack(plain);
    if (!validItems(items)) throw new Error(NOTES_ERROR);
    return items.map(pick);
  } catch {
    throw new Error(NOTES_ERROR);
  }
}
/**
 * The v4 files for `key`: the users file (from `recipients` and `totp` as they are, e.g. a v3 file's, or a new passphrase)
 * and a part per name in `parts` ({ name: items }, empty parts left out). Returns { users, files: { file: text } }.
 */
export async function sealFiles(parts, key, { recipients, totp, passphrase, ...opts } = {}) {
  const list = recipients ?? [await secretRecipient('passphrase', passphrase, key, opts)];
  const files = {}, manifest = {};
  for (const [name, items] of Object.entries(parts)) {
    if (!items.length) continue;
    const file = PART_FILES[name] ?? `${name}.enc.json`, text = await sealPart(name, items, key);
    files[file] = text; manifest[name] = { file, size: text.length };
  }
  const users = JSON.stringify({ v: 4, recipients: list, check: await seal(key, new TextEncoder().encode(CHECK)), ...(totp ? { totp } : {}), parts: manifest });
  parse(users);
  return { users, files };
}
/** A v3 file's items and ways in as v4 files (same master key, so every way in still opens them): { users, files }. */
export async function splitVault(text, key) {
  const o = parse(text);
  if (o.v !== 3) throw new TypeError('Notes: only a version 3 file can be split.');
  const { items } = await openVault(text, { key });
  const parts = { notes: [], voice: [], comic: [] };
  for (const it of items) parts[partOf(it)].push(it);
  return sealFiles(parts, key, { recipients: o.recipients, totp: o.totp });
}

/** A new recovery code: 6 groups of 5 random lowercase letters (about 141 bits), easy to write down and type. */
export function newRecoveryCode() {
  const letters = [];
  while (letters.length < 30) {
    for (const b of crypto.getRandomValues(new Uint8Array(40))) if (b < 234 && letters.length < 30) letters.push(String.fromCharCode(97 + (b % 26))); // 234 = 9·26: no bias
  }
  return letters.join('').match(/.{5}/g).join(' ');
}

// The approvers' key (1.46.0): an ECDH P-256 pair whose public half ("apk") new devices seal their request's name, owner
// and place to, and whose private half ("ask") is sealed under the notes' key, so only a device that opens the notes reads
// who is asking. Added once, by the first approved device that changes the file; nothing else in the file changes.
const APPROVERS_INFO = new TextEncoder().encode('Basic Bodice Block approvers v1'), APPROVERS_AD = new TextEncoder().encode('approvers');
const approversWrap = async (key) => crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: APPROVERS_INFO },
  await crypto.subtle.importKey('raw', new Uint8Array(key), 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
/** The users file with the approvers' key added when it has none (the notes' key `key` seals its private half). */
export async function withApprovers(text, key) {
  const o = JSON.parse(text);
  if (o.apk && o.ask) return text;
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const pub = await crypto.subtle.exportKey('jwk', pair.publicKey), iv = crypto.getRandomValues(new Uint8Array(12));
  const priv = new TextEncoder().encode(JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)));
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: APPROVERS_AD }, await approversWrap(key), priv));
  return JSON.stringify({ ...o, apk: { x: pub.x, y: pub.y }, ask: { iv: bytesToB64(iv), wrapped: bytesToB64(wrapped) } });
}
/** The approvers' private key (for openRequest), or null when the file has none or `key` is not its notes' key. */
export async function openApprovers(text, key) {
  try {
    const { ask } = JSON.parse(text);
    if (!ask || !key) return null;
    const jwk = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(ask.iv), additionalData: APPROVERS_AD }, await approversWrap(key), b64ToBytes(ask.wrapped))));
    return await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
  } catch { return null; }
}
