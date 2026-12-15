// NFC tags for the class notes. A tag holds a link to the app whose #fragment carries a random 32-byte secret; the
// fragment never leaves the phone (browsers do not send it to the server). On iPhone, holding the phone to the tag opens
// the link; Android Chrome can also read and write tags in the page (Web NFC). The secret, through HKDF (and with
// Argon2id over a PIN, when the tag has one), wraps the vault's data key in a "tag" recipient:
// {"type":"tag","id","name","iv","wrapped","pin"?}. Anyone who reads an unprotected tag can open the notes: use a PIN.
import { bytesToB64, b64ToBytes, pinSecret, ARGON2 } from './vault.js';
import { wrapKey, unwrapKey, checkPin, wrapFields, PIN_ERROR } from './faceid.js';

const url64 = (bytes) => bytesToB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const from64 = (s) => b64ToBytes(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));

/** A new tag for data `key`: { recipient, url } with url = `base` + #tag=<id>.<secret>. */
export async function newTag(name, key, base, { pin = '', pinOptional = false } = {}) {
  checkPin(pin);
  const id = url64(crypto.getRandomValues(new Uint8Array(9))), secret = crypto.getRandomValues(new Uint8Array(32));
  const pinKdf = pin ? { name: 'Argon2id', ...ARGON2, salt: bytesToB64(crypto.getRandomValues(new Uint8Array(16))) } : undefined;
  const wrapped = await wrapKey(secret, key, pinKdf && await pinSecret(pin, pinKdf));
  const alt = pinKdf && pinOptional ? await wrapKey(secret, key) : undefined;
  return { recipient: { type: 'tag', id, name, ...(pinKdf ? { pin: pinKdf } : {}), ...(alt ? { alt } : {}), ...wrapped }, url: `${base.split('#')[0]}#tag=${id}.${url64(secret)}` };
}

/** The tag link again, from the tag just read (to write it to a new sticker). */
export const tagLink = ({ id, secret }, base) => `${base.split('#')[0]}#tag=${id}.${url64(secret)}`;

/** { id, secret } from a location hash like #tag=<id>.<secret>, or null. */
export function readTagHash(hash) {
  const m = /^#tag=([A-Za-z0-9_-]{12})\.([A-Za-z0-9_-]{43})$/.exec(hash || '');
  return m ? { id: m[1], secret: from64(m[2]) } : null;
}

/** Open the data key with a tag read from `text`'s recipients: { key, name }. */
export async function unlockWithTag(recipients, { id, secret }, pin = '') {
  const entry = recipients.find((r) => r.type === 'tag' && r.id === id);
  if (!entry) throw new Error('This NFC tag is not (or no longer) approved for these notes.');
  if (entry.pin && !pin && !entry.alt) throw new Error(`${entry.name} also needs its PIN: enter it, then tap Unlock with the NFC tag.`);
  try {
    const usePin = entry.pin && pin;
    return { key: await unwrapKey(secret, usePin ? entry : entry.alt ?? entry, usePin && await pinSecret(pin, entry.pin)), name: entry.name, id };
  } catch { throw new Error(entry.pin ? PIN_ERROR : 'This NFC tag did not open the notes.'); }
}

/** Edit a tag's PIN, from the tag just read: a new wrap ({ id, iv, wrapped, pin?, alt? }). */
export const rewrapTag = (read, key, opts) => wrapFields(read.secret, key, opts).then((w) => ({ id: read.id, ...w }));
/** Make a tag's PIN optional, from the tag just read: the key wrapped by the tag's secret alone. */
export const altForTag = ({ secret }, key) => wrapKey(secret, key);

/** Android Chrome (Web NFC): write the link to a tag, or read one. */
export const webNfc = () => typeof globalThis.NDEFReader === 'function';
export async function writeTag(url) {
  await new globalThis.NDEFReader().write({ records: [{ recordType: 'url', data: url }] });
}
export function scanTag(signal) {
  return new Promise((resolve, reject) => {
    const r = new globalThis.NDEFReader();
    r.onreading = (e) => {
      for (const rec of e.message.records) {
        if (rec.recordType !== 'url') continue;
        const t = readTagHash(new URL(new TextDecoder().decode(rec.data)).hash);
        if (t) { resolve(t); return; }
      }
      reject(new Error('That NFC tag has no notes key on it.'));
    };
    r.scan({ signal }).catch(reject);
  });
}
