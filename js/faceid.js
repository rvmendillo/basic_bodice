// Face ID for the class notes: approved devices are passkeys listed in the vault file itself (js/vault.js, v3).
// A passkey (WebAuthn with the PRF extension: iOS 18+ Safari, also Touch ID and Windows Hello) hands out a secret only
// after the device has checked the face. That secret (through HKDF) wraps the vault's data key in the passkey's
// recipient entry. The website cannot tell faces apart: the device only says yes or no. On iPhone, iCloud Keychain syncs
// passkeys, so every device on the same Apple ID has an approved passkey: each approval is also bound to this device's
// own key (js/devicekey.js, never synced), so it opens the notes on this device only, and a device is approved once.
import { bytesToB64, b64ToBytes, passkeyRecipients, vaultRecipients, retiredCreds, pinSecret, ARGON2, openApprovers } from './vault.js';
import { readJSON, writeJSON } from './store.js';
import { today } from './day.js';
import { deviceKey, deviceSecret } from './devicekey.js';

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
/** This device's approval in the file, if it has one (entries made here carry this device's `dev`). */
export async function approvedHere(text) {
  const { id } = await deviceKey();
  return passkeyRecipients(text).find((r) => r.dev === id) ?? null;
}
/** The passkey entries that can open the notes on this device: its own, and synced ones from before 1.24.0. */
export async function usableHere(text) {
  const { id } = await deviceKey();
  return passkeyRecipients(text).filter((r) => !r.dev || r.dev === id);
}
export const ELSEWHERE = (name) => `This passkey is approved for ${name}, not this device. Approve this device separately.`;
/** The passkey behind an entry: its own id, or `cred` when one passkey (synced by iCloud Keychain) serves several devices. */
export const credOf = (r) => r.cred ?? r.id;
/** The ids of a new entry for passkey `cred` on device `dev`: the passkey's own id, unless an entry already has it. */
function entryIds(cred, dev, text) {
  return dev && passkeyRecipients(text).some((r) => r.id === cred) ? { id: `${cred}~${dev.slice(0, 8).replace(/[+/]/g, '_')}`, cred } : { id: cred };
}
/** Where this copy of the app runs: the Home Screen app or the browser. Each keeps its own device key (separate storage). */
export const placeHere = () => (globalThis.matchMedia?.('(display-mode: standalone)').matches || globalThis.navigator?.standalone === true ? 'Home Screen app' : 'Browser');
/** This device's usable entries, the ones bound to it first (a passkey shared with other devices has an entry on each). */
const usableFirst = async (text) => (await usableHere(text)).sort((a, b) => (b.dev ? 1 : 0) - (a.dev ? 1 : 0));
/** A passkey's secret, joined to this device's for an entry bound to a device (`dev`); refused on any other device. */
async function bound(prf, entry) {
  if (!entry.dev) return prf; // approved before 1.24.0: synced, any device with the passkey
  const d = await deviceKey();
  if (d.id !== entry.dev) throw new Error(ELSEWHERE(entry.name));
  return joined(prf, await deviceSecret(d.key));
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
let asked = 0; // passkey sheets on screen
/** Whether the device is asking for Face ID (or a passkey) right now: an update waits for the answer. */
export const asking = () => asked > 0;
/** navigator.credentials get or create. */
async function ask(how, options) {
  asked++;
  try { return await navigator.credentials[how](options); } finally { asked--; }
}
/**
 * Ask the device for a face check with one of `ids`: { id, prf } of the passkey used. With `both`, one check gives two
 * secrets: prf for the class notes and prf2 for the app lock (WebAuthn PRF evaluates two inputs at once).
 */
async function signIn(ids, both = false) {
  const cred = await ask('get', { publicKey: {
    challenge: rand(32), userVerification: 'required', allowCredentials: ids.map((id) => ({ type: 'public-key', id: b64ToBytes(id) })),
    extensions: { prf: { eval: { first: PRF_INPUT, ...(both ? { second: STARTUP_INPUT } : {}) } } },
  } });
  const res = cred.getClientExtensionResults().prf?.results;
  if (!res?.first || (both && !res.second)) throw new Error('This device gave no key for Face ID. It needs iOS 18 or later.');
  const handle = cred.response?.userHandle;
  return { id: bytesToB64(new Uint8Array(cred.rawId)), prf: new Uint8Array(res.first), ...(both ? { prf2: new Uint8Array(res.second) } : {}), ...(handle ? { user: new Uint8Array(handle) } : {}) };
}
/** One face check for the app lock and the class notes: { id, prf, prf2 }. */
export const faceBoth = (ids) => signIn(ids, true);
/**
 * The class notes' data key from a face check already made (the app lock's): { key, name, id }, or null when that
 * device needs more (a required PIN, a code server) or is not approved in this file.
 */
export async function notesKeyFromPrf(text, id, prf) {
  const entry = (await usableFirst(text)).find((r) => credOf(r) === id);
  if (!entry || entry.server || (entry.pin && !entry.alt)) return null;
  try { return { key: entry.epk ? await regUnwrap(prf, entry) : await unwrapKey(await bound(prf, entry), entry.pin ? entry.alt : entry), name: entry.name, id: entry.id }; } catch { return null; }
}

/**
 * Approve this device (or, with securityKey, a security key such as a YubiKey): a new passkey named `name` whose secret
 * wraps the data `key`; with a `pin`, the PIN is needed as well; with `server` ({ url, id, share: async () => bytes }), a code-server share
 * too (an authenticator code each time). The passkey recipient for the vault file.
 */
export async function approveDevice(name, key, { pin = '', securityKey = false, server, pinOptional = false, owner = '', both = false, text = '', existing = false, group = '', fallback = 'Device' } = {}) {
  checkPin(pin);
  const here = !securityKey && await deviceKey();
  let taken = here ? passkeyRecipients(text).find((r) => r.dev === here.id) : undefined; // approved before: its entry is updated (1.39.1)
  // A passkey this site already has (any device on the same Apple ID): no new one; the device key still binds the entry here.
  const got0 = existing && !securityKey ? await signIn([], both) : null;
  if (got0) refuseRetired(got0.id, text);
  const cred = got0 ? null : await ask('create', { publicKey: {
    rp: { name: 'Basic Bodice Block' }, user: { id: rand(16), name, displayName: name }, challenge: rand(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: securityKey ? { authenticatorAttachment: 'cross-platform', residentKey: 'discouraged', userVerification: 'required' }
      : { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    extensions: { prf: { eval: { first: PRF_INPUT, ...(both ? { second: STARTUP_INPUT } : {}) } } },
  } });
  const id = got0 ? got0.id : bytesToB64(new Uint8Array(cred.rawId));
  const ext = got0 ? { enabled: true } : cred.getClientExtensionResults().prf;
  if (!ext?.enabled) throw new Error(securityKey ? 'This security key cannot keep a key for the notes (it needs hmac-secret / PRF).' : 'This device cannot keep a key with Face ID. It needs iOS 18 or later.');
  taken ??= here ? passkeyRecipients(text).find(sameApp(id, { group, place: placeHere(), name })) : undefined; // this app, its data cleared
  // Some devices answer only on sign-in. With `both`, the app lock's secret comes in the same face check (prf2).
  const got = got0 ?? (ext.results?.first && (!both || ext.results.second) ? { prf: new Uint8Array(ext.results.first), ...(both ? { prf2: new Uint8Array(ext.results.second) } : {}) } : await signIn([id], both));
  const pinKdf = pin ? { name: 'Argon2id', ...ARGON2, salt: bytesToB64(rand(16)) } : undefined;
  const share = server && await server.share(); // after the passkey: a network wait first would use up the tap that Safari needs
  const dev = here ? { dev: here.id } : {}, secret = await bound(got.prf, dev.dev ? { ...dev, name } : {});
  const pinSec = pinKdf && await pinSecret(pin, pinKdf); // once: the PIN wrap and the restore copy share it (their keys differ)
  const wrapped = await wrapKey(secret, key, pinSec, share);
  const alt = pinKdf && pinOptional ? await wrapKey(secret, key, undefined, share) : undefined; // opens without the PIN too
  const rest = taken ? withoutEntry(text, taken.id) : text, together = group && passkeyRecipients(rest).find((r) => r.id === group || r.group === group);
  const ids = entryIds(id, dev.dev, rest);
  name = uniqueEntryName(name || taken?.name || fallback, rest, together, here ? placeHere() : ''); // approved again with no name typed: its own name
  return { ...ids, name, ...(taken ? { replaces: taken.id } : {}), ...dev, ...(owner ? { owner } : {}), ...(here ? { place: placeHere() } : {}), ...(together ? { group: together.group ?? together.id } : {}), registered: today(), ...(securityKey ? { kind: 'key' } : {}), ...(pinKdf ? { pin: pinKdf } : {}), ...(alt ? { alt } : {}),
    ...(server ? { server: { url: server.url, id: server.id } } : {}), ...wrapped, ...(pinSec && here ? { rescue: { pin: pinKdf, ...(await wrapKey(got.prf, key, pinSec)) } } : {}), ...(both ? { lockFace: { id, prf2: got.prf2 } } : {}) };
}

// ---------- Registering a device by request: the new device asks, an approved device approves ----------
// The new device makes its passkey and an ECDH P-256 key pair. The private key is kept on the device, sealed by the
// passkey's secret (so only Face ID opens it); the public key goes in a request code. An approved device (unlocked)
// derives a shared secret with an ephemeral key pair and wraps the notes' data key with it: the entry carries the
// ephemeral public key ("epk"). The new device opens it with Face ID, its sealed private key and that epk. No server.
export const REG_KEY = 'bodice.reg.v1';
/** Where the native iOS app asks from (story 9.2): it joins with its own Face ID key (Secure Enclave), not a passkey. */
export const NATIVE_PLACE = 'iOS app';
export const REQUEST_PREFIX = 'BBREQ1.';
const REG_INFO = new TextEncoder().encode('Basic Bodice Block device registration v1');
const toUrl = (b) => b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const toStd = (u) => { const b = u.replace(/-/g, '+').replace(/_/g, '/'); return b + '='.repeat((4 - (b.length % 4)) % 4); };
export const url64 = (b) => toUrl(bytesToB64(b)), from64 = (s) => b64ToBytes(toStd(s));
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
async function regKey(prf) {
  const base = await crypto.subtle.importKey('raw', prf, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: REG_INFO }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const ecdhBits = async (priv, x, y) => new Uint8Array(await crypto.subtle.deriveBits(
  { name: 'ECDH', public: await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x, y, ext: true }, ECDH, true, []) }, priv, 256));

/**
 * New device: a passkey (Face ID) plus a sealed key pair; the request code to send to someone with an approved device. `studio`: { pub,
 * device }, its key among an organization's devices (js/studio/self.js): whoever approves it can give it its place there at once (1.58.0).
 */
export async function registerDevice(name, owner = '', text = '', { pin = '', pinOptional = false, scope = 'notes', existing = false, group = '', studio = null } = {}) {
  checkPin(pin);
  const here = await deviceKey(); // approved before: once approved, the request updates its entry (a new passkey, 1.39.1)
  const got0 = existing ? await signIn([]) : null; // a passkey this site already has: no new one
  if (got0) refuseRetired(got0.id, text);
  const cred = got0 ? null : await ask('create', { publicKey: {
    rp: { name: 'Basic Bodice Block' }, user: { id: rand(16), name, displayName: name }, challenge: rand(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    extensions: { prf: { eval: { first: PRF_INPUT } } },
  } });
  const id = got0 ? got0.id : bytesToB64(new Uint8Array(cred.rawId));
  const ext = got0 ? { enabled: true } : cred.getClientExtensionResults().prf;
  if (!ext?.enabled) throw new Error('This device cannot keep a key with Face ID. It needs iOS 18 or later.');
  const prf = got0 ? got0.prf : ext.results?.first ? new Uint8Array(ext.results.first) : (await signIn([id])).prf;
  const pair = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const priv = new TextEncoder().encode(JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)));
  const iv = rand(12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await regKey(prf), priv));
  // The unlock options chosen here stay on this device, sealed like the key: applied when the approval first opens here.
  const want = pin || scope === 'app' ? await sealReg(prf, { pin, pinOptional: !!pin && !!pinOptional, scope: scope === 'app' ? 'app' : 'notes' }) : null;
  // v2 (1.46.0): a signing key for the request, and what it says (name, owner, place, group), sealed here too, so the
  // same device can renew its request (new dates, new signature) with one face check and no new passkey.
  const signer = await crypto.subtle.generateKey(ECDSA, true, ['sign', 'verify']);
  const meta = { name, owner, place: placeHere(), ...(group ? { group } : {}), ...(studio ? { studio: { k: studio.pub, ...(studio.device === toUrl(here.id) ? {} : { d: studio.device }) } } : {}) };
  const sign = await sealReg(prf, { jwk: await crypto.subtle.exportKey('jwk', signer.privateKey), meta, dev: here.id });
  writeJSON(REG_KEY, { ...(readJSON(REG_KEY) ?? {}), [id]: { iv: bytesToB64(iv), sealed: bytesToB64(sealed), sign, ...(want ? { pend: want } : {}) } });
  const { x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return makeRequest({ id, dev: here.id, x, y, meta, signer: signer.privateKey, apk: approversKey(text) });
}

/** Renew this device's request `id` (expired, or about to): the same key and ids, new dates and signature. One face check. */
export async function renewRequest(id, text = '') {
  const reg = readJSON(REG_KEY)?.[id];
  if (!reg?.sign) throw new Error('Register this device again: its request was made before requests could be renewed.');
  const { prf } = await signIn([id]);
  const [priv, s] = [JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(reg.iv) }, await regKey(prf), b64ToBytes(reg.sealed)))), await openReg(prf, reg.sign)];
  const signer = await crypto.subtle.importKey('jwk', s.jwk, ECDSA, true, ['sign']);
  return makeRequest({ id, dev: s.dev, x: priv.x, y: priv.y, meta: s.meta, signer, apk: approversKey(text) });
}
/** This device's requests that are not approved yet: the passkey ids that can be renewed here. */
export const pendingRequests = () => Object.entries(readJSON(REG_KEY) ?? {}).filter(([, r]) => r?.sign).map(([k]) => k);

const ECDSA = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' };
const BOX_INFO = new TextEncoder().encode('Basic Bodice Block request v2');
/** The approvers' public key from a users file ({ x, y }), or null before an approved device first publishes (1.46.0). */
export function approversKey(text) {
  try { const a = JSON.parse(text)?.apk; return a && /^[A-Za-z0-9_-]{43}$/.test(a.x) && /^[A-Za-z0-9_-]{43}$/.test(a.y) ? { x: a.x, y: a.y } : null; } catch { return null; }
}
/** The signed fields, in one fixed order (the native app signs the same): JSON of an array of strings and whole numbers. */
const signed = (o) => new TextEncoder().encode(JSON.stringify([o.v, o.id, o.dev, o.x, o.y, o.sk.x, o.sk.y, o.epk?.x ?? '', o.epk?.y ?? '', o.iv, o.box, o.ts, o.exp]));
const boxAad = (o) => new TextEncoder().encode(`${o.id}.${o.dev}.${o.ts}`);
/** The box's key: ECDH with the approvers' key (only approved devices can open it), else from the request itself. */
async function boxKey(o, { priv, ephPriv, apk } = {}) {
  let ikm;
  if (o.epk) ikm = ephPriv ? await ecdhBits(ephPriv, apk.x, apk.y) : await ecdhBits(priv, o.epk.x, o.epk.y);
  else ikm = new TextEncoder().encode(`open:${o.id}.${o.dev}.${o.ts}`); // no approvers key published yet: readable by anyone, still signed
  const base = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: BOX_INFO }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** A v2 request: ids in base64url, the metadata sealed in `box`, dates, and an ECDSA signature over every field. */
async function makeRequest({ id, dev, x, y, meta, signer, apk }) {
  const now = Math.floor(Date.now() / 1000), pub = await crypto.subtle.exportKey('jwk', await publicOf(signer));
  const o = { v: 2, id: toUrl(id), dev: toUrl(dev), x, y, sk: { x: pub.x, y: pub.y }, ts: now, exp: now + REQUEST_LIFE };
  let ephPriv;
  if (apk) { const eph = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']); ephPriv = eph.privateKey; const e = await crypto.subtle.exportKey('jwk', eph.publicKey); o.epk = { x: e.x, y: e.y }; }
  const iv = rand(12);
  o.iv = url64(iv);
  o.box = url64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: boxAad(o) }, await boxKey(o, { ephPriv, apk }), new TextEncoder().encode(JSON.stringify(meta)))));
  o.sig = url64(new Uint8Array(await crypto.subtle.sign(SIG, signer, signed(o))));
  return REQUEST_PREFIX + url64(new TextEncoder().encode(JSON.stringify(o)));
}
/** The public half of an ECDSA private key (from its JWK). */
async function publicOf(priv) { // the signing key is always made or imported extractable, on this device only
  const j = await crypto.subtle.exportKey('jwk', priv);
  return crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: j.x, y: j.y }, ECDSA, true, ['verify']);
}

/** How long a registration request can be approved: 7 days (seconds). */
export const REQUEST_LIFE = 7 * 24 * 3600;
/**
 * A request's safety code: 6 digits from SHA-256 of the whole request. The new device shows it, and the approver sees it
 * worked out from the request they received: if anything in it was changed on the way (the key, the name), the codes
 * differ. This is the out-of-band check a signature cannot give, since a swapped request would be signed by its swapper.
 */
export async function requestSafetyCode(code) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(code ?? '').trim())));
  const n = ((h[0] << 16) | (h[1] << 8) | h[2]) % 1_000_000;
  return String(n).padStart(6, '0').replace(/^(\d{3})/, '$1 ');
}

async function sealReg(prf, obj) {
  const iv = rand(12);
  return { iv: bytesToB64(iv), sealed: bytesToB64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await regKey(prf), new TextEncoder().encode(JSON.stringify(obj))))) };
}
const openReg = async (prf, { iv, sealed }) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(iv) }, await regKey(prf), b64ToBytes(sealed))));

/** A request code read back: { id, name, owner, x, y, at }, or an error that says what is wrong. */
export function readRequest(code) {
  const s = String(code ?? '').trim();
  let r;
  try { r = JSON.parse(new TextDecoder().decode(from64(s.slice(REQUEST_PREFIX.length)))); } catch { r = null; }
  const b64u = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v);
  if (!s.startsWith(REQUEST_PREFIX) || !r || r.v !== 1 || typeof r.id !== 'string' || !b64u(r.x) || !b64u(r.y)) throw new Error('That is not a registration request from this app.');
  // Expiry: `exp` (seconds) when the request has it, else 7 days from its date (older apps); never more than 30 days ahead.
  const now = Date.now() / 1000, day = typeof r.at === 'string' && /^\d{4}-\d\d-\d\d/.test(r.at) ? Date.parse(`${r.at.slice(0, 10)}T00:00:00Z`) / 1000 : NaN;
  // with neither (made-up requests in tests, never this app's own): as before, taken as made today. Expiry guards against
  // stale honest requests; a changed one is caught by its safety code, not by its dates.
  const exp = Number.isFinite(r.exp) ? r.exp : Number.isFinite(day) ? day + REQUEST_LIFE + 24 * 3600 : now + REQUEST_LIFE;
  if (!Number.isFinite(exp) || exp < now) throw new Error('This request has expired: make a new one on that device, then approve it within 7 days.');
  if (exp > now + 30 * 24 * 3600) throw new Error('That is not a registration request from this app.');
  const clean = (t) => String(t ?? '').trim().slice(0, 40);
  const dev = typeof r.dev === 'string' && /^[A-Za-z0-9+/]{22}==$/.test(r.dev) ? { dev: r.dev } : {}; // this device's id (1.24.0 and later)
  const place = ['Home Screen app', 'Browser', NATIVE_PLACE].includes(r.place) ? { place: r.place } : {}; // where on that device (1.35.0; the iOS app 1.42.0)
  const group = typeof r.group === 'string' && /^[A-Za-z0-9+/=_~-]{1,100}$/.test(r.group) ? { group: r.group } : {}; // the approved device it joins
  return { id: r.id, name: clean(r.name) || 'Device', owner: clean(r.owner), x: r.x, y: r.y, at: typeof r.at === 'string' ? r.at.slice(0, 10) : today(), ...dev, ...place, ...group };
}

/**
 * Any request, read strictly: v2 (1.46.0) has its signature checked and its dates, then its sealed metadata opened (with
 * the approvers' private key `approvers` when it was sealed to them; without it, `sealed: true` and no name yet); v1 as
 * readRequest. Ids come back in standard Base64, as the users file keeps them.
 */
export async function openRequest(code, { approvers } = {}) {
  const s = String(code ?? '').trim();
  let o;
  try { o = JSON.parse(new TextDecoder().decode(from64(s.slice(REQUEST_PREFIX.length)))); } catch { o = null; }
  if (o?.v !== 2) return readRequest(s);
  const u43 = (v) => typeof v === 'string' && /^[A-Za-z0-9_-]{43}$/.test(v), ok = s.startsWith(REQUEST_PREFIX)
    && typeof o.id === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(o.id) && /^[A-Za-z0-9_-]{22}$/.test(o.dev ?? '') && u43(o.x) && u43(o.y)
    && u43(o.sk?.x) && u43(o.sk?.y) && (o.epk === undefined || (u43(o.epk.x) && u43(o.epk.y))) && /^[A-Za-z0-9_-]{16}$/.test(o.iv ?? '')
    && typeof o.box === 'string' && /^[A-Za-z0-9_-]{22,2000}$/.test(o.box) && Number.isInteger(o.ts) && Number.isInteger(o.exp) && typeof o.sig === 'string';
  if (!ok) throw new Error('That is not a registration request from this app.');
  let good;
  try {
    const vk = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: o.sk.x, y: o.sk.y }, ECDSA, false, ['verify']);
    good = await crypto.subtle.verify(SIG, vk, from64(o.sig), signed(o));
  } catch { good = false; }
  if (!good) throw new Error('This request was changed after it was made (its signature does not match): ask for a new one.');
  const now = Date.now() / 1000;
  if (o.exp < now) throw new Error('This request has expired: open the app on that device, and it renews the request.');
  if (o.exp > now + 30 * 24 * 3600 || o.exp - o.ts > REQUEST_LIFE + 60) throw new Error('That is not a registration request from this app.');
  const base = { id: toStd(o.id), x: o.x, y: o.y, at: today(new Date(o.ts * 1000)), dev: toStd(o.dev), exp: o.exp, v: 2 };
  if (o.epk && !approvers) return { ...base, name: 'Device', owner: '', sealed: true };
  let meta;
  try {
    meta = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: from64(o.iv), additionalData: boxAad(o) }, await boxKey(o, { priv: approvers }), from64(o.box))));
  } catch { throw new Error('This request could not be opened here (it was sealed for other approvers): ask for a new one.'); }
  const clean = (t) => String(t ?? '').trim().slice(0, 40);
  const place = ['Home Screen app', 'Browser', NATIVE_PLACE].includes(meta.place) ? { place: meta.place } : {};
  const group = typeof meta.group === 'string' && /^[A-Za-z0-9+/=_~-]{1,100}$/.test(meta.group) ? { group: meta.group } : {};
  const key = meta.studio?.k, as = meta.studio?.d ?? o.dev, studio = typeof key === 'string' && /^[A-Za-z0-9_-]{43}$/.test(key) && typeof as === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(as) ? { studio: { appDev: base.dev, pub: key, device: as } } : {};
  return { ...base, name: clean(meta.name) || 'Device', owner: clean(meta.owner), ...place, ...group, ...studio };
}

/** Approver (notes unlocked with `key`): the passkey entry for a request, the data key wrapped for that device only. */
export async function approveRequest(code, key, text = '') {
  const r = await openRequest(code, { approvers: await openApprovers(text, key) }), all = passkeyRecipients(text);
  refuseRetired(r.id, text);
  // approved before (its device ID), an older entry of the same passkey bound to no device, or this same app whose website
  // data was cleared (a new device key): updated, not added again
  const taken = (r.dev && all.find((x) => x.dev === r.dev)) || all.find((x) => !x.dev && credOf(x) === r.id) || all.find(sameApp(r.id, r));
  const eph = await crypto.subtle.generateKey(ECDH, true, ['deriveBits']);
  const { x, y } = await crypto.subtle.exportKey('jwk', eph.publicKey);
  const wrapped = await wrapKey(await ecdhBits(eph.privateKey, r.x, r.y), key);
  const rest = taken ? withoutEntry(text, taken.id) : text;
  const together = r.group && passkeyRecipients(rest).find((e) => e.id === r.group || e.group === r.group); // another app on an approved device
  return { ...entryIds(r.id, r.dev, rest), name: uniqueEntryName(r.name, rest, together, r.place), ...(taken ? { replaces: taken.id } : {}), ...(r.dev ? { dev: r.dev } : {}), ...(r.owner ? { owner: r.owner } : {}), ...(r.place ? { place: r.place } : {}),
    ...(together ? { group: together.group ?? together.id } : {}), registered: today(), epk: { x, y }, ...wrapped };
}

/**
 * The entry of this same app on this same device, after its website data was cleared (so a new device key): the same
 * passkey, and either the same place of the same device (another app on it) or, for a device of its own, the same name
 * and place. The device's own entry is never mistaken for another app joining it.
 */
const sameApp = (cred, { group = '', place = '', name = '' }) => (x) => credOf(x) === cred && (group
  ? x.group === group && x.place === place
  : !x.group && String(x.name ?? '').toLowerCase() === String(name).toLowerCase() && (!x.place || x.place === place));
/** The users file without the entry `id` (an entry about to be replaced does not take its own name or id). */
function withoutEntry(text, id) {
  try { const o = JSON.parse(text); return JSON.stringify({ ...o, recipients: o.recipients.filter((r) => r.id !== id) }); } catch { return text; }
}
/**
 * A device's name, unique among the approved devices, keys and tags (any case): another app on an approved device is
 * called after it with its place ("RV (Browser)"); any other name already in use is refused, with a hint.
 */
export function uniqueEntryName(name, text, together, place = '') {
  const taken = (n) => vaultRecipients(text).some((r) => (r.type === 'passkey' || r.type === 'tag') && String(r.name ?? '').trim().toLowerCase() === n.trim().toLowerCase());
  let n = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, 40) || 'Device';
  if (together && taken(n)) n = `${(together.name || n).replace(/ \([^)]*\)$/, '')} (${place || 'other app'})`.slice(0, 40);
  if (taken(n)) throw new Error(`A device called “${n}” is already approved: give this one another name (for example “${n.slice(0, 30)}'s iPad”).`);
  return n;
}

// ---------- Restore after a data clear (1.39.1): Face ID + the PIN open a copy not bound to a device, then bind it again ----------
/** Approved devices that can be restored here: entries with a restore copy, with a PIN (rescue) or without (restore; not security keys). */
export const restorable = (text) => passkeyRecipients(text).filter((r) => (r.rescue || r.restore) && r.kind !== 'key');
/** 1.43.0: whether an entry should get a restore copy without a PIN (Face ID alone): a Face ID passkey with no PIN or code server. */
export const wantsRestore = (r) => r?.type === 'passkey' && r.kind !== 'key' && !r.server && !r.pin && !r.restore;
/** The entry of passkey `cred` for this app (Safari or the Home Screen app): the one with its place, else the only one with none. */
function entryForHere(text, cred) {
  const all = passkeyRecipients(text).filter((r) => credOf(r) === cred && r.kind !== 'key' && !r.server), none = all.filter((r) => !r.place);
  return all.find((r) => r.place === placeHere()) ?? (none.length === 1 ? none[0] : null);
}
/**
 * After this app's website data was cleared (Safari clears a site's data after 7 days without a visit), so a new device
 * key: Face ID with a passkey that has a restore copy opens the key, with the PIN when the copy has one; this app's entry
 * of that passkey is then bound to this device again (Face ID alone opens it here, as before). `ids`: the passkeys to offer
 * (one device's). Returns { key, entry (bound here, replacing `replaces`), replaces, id, prf, prf2, user }.
 */
export async function restoreHere(text, pin, ids) {
  const all = restorable(text), offered = ids?.length ? all.filter((r) => ids.includes(credOf(r))) : all;
  if (!all.length) throw new Error('No approved device can be restored here: register this one.');
  if (!pin && offered.length && offered.every((r) => !r.restore)) throw new Error('Type the PIN set for this device.');
  const got = await signIn([...new Set(ids?.length ? ids : all.map(credOf))], true); // the app lock's secret in the same face check
  const copies = all.filter((r) => credOf(r) === got.id), entry = entryForHere(text, got.id);
  if (!copies.length) throw new Error('That passkey has no restore copy: register this device.');
  if (!entry) throw new Error('This passkey is approved for the other app on that device, not this one: register this app as its other place.');
  const plain = [entry, ...copies].find((r) => r.restore), withPin = [entry, ...copies].find((r) => r.rescue);
  let key = plain ? await unwrapKey(got.prf, plain.restore).catch(() => null) : null; // Face ID alone
  if (!key) {
    if (!withPin) throw new Error('That restore copy did not open: register this device.');
    if (!pin) throw new Error('Type the PIN set for this device.');
    try { key = await unwrapKey(got.prf, withPin.rescue, await pinSecret(pin, withPin.rescue.pin)); } catch { throw new Error(PIN_ERROR); }
  }
  const here = await deviceKey();
  const { epk: _e, dev: _d, iv: _i, wrapped: _w, alt, pin: _p, ...rest } = entry; // eslint-disable-line no-unused-vars
  const fields = await wrapFields(await bound(got.prf, { dev: here.id, name: entry.name }), key, { pin, pinOptional: !!alt });
  return { key, entry: { ...rest, dev: here.id, place: placeHere(), ...fields }, replaces: entry.id, id: got.id, prf: got.prf, prf2: got.prf2, user: got.user };
}

// ---------- Older passkeys (1.39.1): each device asks its passkey manager to drop the ones the notes no longer use ----------
const url64Id = (id) => id.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const rpId = () => globalThis.location?.hostname;
/** A retired passkey chosen for a new approval: refused (it is not deleted here: an app lock may still use it). */
function refuseRetired(id, text) {
  if (retiredCreds(text).includes(id)) throw new Error('That passkey is no longer used (it was replaced): choose your current passkey, or make a new one.');
}
/** Ask the passkey manager to drop passkey `id` (WebAuthn Signal API, iOS 26 / Chrome 132; elsewhere nothing happens). */
export async function forgetPasskey(id) {
  const P = globalThis.PublicKeyCredential;
  if (typeof P?.signalUnknownCredential !== 'function') return false;
  try { await P.signalUnknownCredential({ rpId: rpId(), credentialId: url64Id(id) }); return true; } catch { return false; }
}
/** Whether this browser can ask its passkey manager to drop a passkey (the WebAuthn Signal API). */
export const canForgetPasskeys = () => typeof globalThis.PublicKeyCredential?.signalUnknownCredential === 'function';
/**
 * Only when asked (it deletes them from Passwords, on every device with the same iCloud Keychain): the passkeys the notes
 * retired, except `keep` (passkeys an app lock on this device still uses), are dropped from the passkey manager, and this
 * device's records of them (a registration's sealed key) removed. Returns { asked, kept }: how many were asked, and kept.
 */
export async function forgetRetired(text, keep = []) {
  const all = retiredCreds(text), todo = all.filter((id) => !keep.includes(id));
  const regs = readJSON(REG_KEY) ?? {};
  if (todo.some((id) => regs[id])) writeJSON(REG_KEY, Object.fromEntries(Object.entries(regs).filter(([id]) => !todo.includes(id))));
  const asked = (await Promise.all(todo.map(forgetPasskey))).filter(Boolean).length;
  return { asked, kept: all.length - todo.length };
}

/** The data key from a registered device's entry: Face ID's secret opens the sealed private key, then ECDH with epk. */
async function regUnwrap(prf, entry) {
  const rec = readJSON(REG_KEY)?.[credOf(entry)];
  if (!rec) throw new Error(`${entry.name} was registered on another device: its key is not on this one.`);
  const jwk = await openReg(prf, rec).catch(() => { throw new Error(`This device could not open ${entry.name}'s registration key: register it again.`); });
  const priv = await crypto.subtle.importKey('jwk', jwk, ECDH, false, ['deriveBits']);
  return unwrapKey(await ecdhBits(priv, entry.epk.x, entry.epk.y), entry);
}

/** The wrap fields for `key` under `secret` (a passkey's PRF or a tag's secret), with a new `pin` (empty: none). */
export async function wrapFields(secret, key, { pin = '', pinOptional = false, rescuePrf = null } = {}) {
  checkPin(pin);
  const pinKdf = pin ? { name: 'Argon2id', ...ARGON2, salt: bytesToB64(rand(16)) } : undefined;
  const pinSec = pinKdf && await pinSecret(pin, pinKdf);
  const wrapped = await wrapKey(secret, key, pinSec);
  return { ...wrapped, ...(pinKdf ? { pin: pinKdf } : {}), ...(pinKdf && pinOptional ? { alt: await wrapKey(secret, key) } : {}),
    ...(pinKdf && rescuePrf ? { rescue: { pin: pinKdf, ...(await wrapKey(rescuePrf, key, pinSec)) } } : {}) }; // the restore copy (1.39.1): the passkey's secret and the PIN
}
/** Edit an approved passkey's PIN: one face check with that passkey, then a new wrap ({ id, iv, wrapped, pin?, alt? }). */
export async function rewrapEntry(entry, key, opts) {
  checkPin(opts?.pin ?? '');
  const { prf } = await signIn([credOf(entry)]);
  return { id: entry.id, ...(await wrapFields(await bound(prf, entry), key, { ...opts, rescuePrf: entry.dev ? prf : null })) };
}

/** Whether `entry` can be bound to this device's ID here: a Face ID passkey with no device ID, or a request entry made here. */
export async function canBindHere(entry) {
  if (!bindable(entry)) return false;
  const { id } = await deviceKey();
  if (entry.dev && entry.dev !== id) return false;
  return entry.epk ? !!readJSON(REG_KEY)?.[credOf(entry)] : !entry.dev;
}
/** Whether `entry` is one that "Update to this device's ID" is for (on its own device): request-approved or with no device ID. */
export const bindable = (entry) => entry?.type === 'passkey' && entry.kind !== 'key' && !entry.server && (!!entry.epk || !entry.dev);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** The entry's new wrap bound to this device (dev + bound()), after checking `prf` really opens it on this device. */
async function convertWith(prf, entry, key, opts) {
  if (!(await canBindHere(entry))) throw new Error(ELSEWHERE(entry.name));
  const here = await deviceKey();
  const check = entry.epk ? regUnwrap(prf, entry) : !entry.pin || entry.alt ? unwrapKey(prf, entry.alt ?? entry) : null; // a PIN-only entry: the PIN is typed again
  if (check && !same(await check.catch(() => new Uint8Array(0)), key)) throw new Error('This passkey did not open the notes.');
  return { id: entry.id, dev: here.id, ...(await wrapFields(await bound(prf, { dev: here.id, name: entry.name }), key, { ...opts, rescuePrf: prf })) };
}
/**
 * A device approved by request (epk), or an older entry with no device ID, becomes a direct entry bound to this device:
 * one face check with its passkey, then the key wrapped with this device's key joined in, with `opts` ({ pin, pinOptional }).
 * Refused (ELSEWHERE) on any other device: its sealed request key, or its device ID, is not here.
 */
export async function convertRequestEntry(entry, key, opts = {}) {
  checkPin(opts.pin ?? '');
  if (!(await canBindHere(entry))) throw new Error(ELSEWHERE(entry.name));
  return convertWith((await signIn([credOf(entry)])).prf, entry, key, opts);
}

/** Mark the registration options of `id` as queued (applied to a vault awaiting publication): not applied again. */
export function markQueued(id) {
  const all = readJSON(REG_KEY) ?? {};
  if (all[id]) writeJSON(REG_KEY, { ...all, [id]: { ...all[id], queued: true } });
}

/** Make an existing PIN entry's PIN optional: one face check with that passkey, then the key wrapped without the PIN. */
export async function altFor(entry, key) {
  return wrapKey(await bound((await signIn([credOf(entry)])).prf, entry), key);
}

/**
 * Face check with one of the vault's approved passkeys: the data key and the name of the device used. `pin` for a device
 * that has one; `share(server)` fetches the code-server share for one that needs an authenticator code.
 */
export async function unlockWithFaceId(text, pin = '', share = null) {
  const all = passkeyRecipients(text), approved = await usableFirst(text); // only this device's own passkey is offered
  if (!all.length) throw new Error('No device is approved yet. Unlock with the passphrase, then approve this device.');
  if (!approved.length) throw new Error('This device is not approved yet: a passkey synced from another device opens the notes only there. Unlock with the passphrase, then approve this device.');
  const { id, prf } = await signIn([...new Set(approved.map(credOf))]);
  const entry = approved.find((r) => credOf(r) === id);
  if (entry.epk) {
    const key = await regUnwrap(prf, entry), rec = readJSON(REG_KEY)[id], pend = rec.pend; // regUnwrap first: it explains a missing key
    if (!pend || rec.queued) return { key, name: entry.name, id: entry.id, cred: id };
    // Options chosen at registration: applied now with the same face check (the change waits to be published).
    const want = await openReg(prf, pend);
    return { key, name: entry.name, id: entry.id, cred: id, convert: await convertWith(prf, entry, key, want), scope: want.scope };
  }
  const secret = await bound(prf, entry); // another device with the same synced passkey stops here
  if (entry.pin && !pin && !entry.alt) throw new Error(`${entry.name} also needs its PIN: enter it, then try again.`);
  if (entry.server && !share) throw new Error(`${entry.name} also needs an authenticator code: enter it, then try again.`);
  const s = entry.server ? await share(entry.server) : undefined; // a wrong code throws here, with the server's reason
  try {
    const usePin = entry.pin && pin; // a typed PIN is always checked; without one, an optional-PIN entry uses its alt wrap
    return { key: await unwrapKey(secret, usePin ? entry : entry.alt ?? entry, usePin && await pinSecret(pin, entry.pin), s), name: entry.name, id: entry.id, cred: id };
  } catch { throw new Error(entry.pin ? PIN_ERROR : 'This entry did not open the notes.'); }
}
