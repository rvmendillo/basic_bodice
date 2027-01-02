// The Studio owner's word (story 11.0 §4F; specs studio-roles, studio-data; constitution VII). Every approved device can
// write to the sync branch, because they share one GitHub token. So all of the keys file but the requests to join (who is
// in, with which key and role, the roles given beforehand, the backups, the sealed keys) is signed with the owner's key: an
// ECDSA P-256 pair, whose private half only the owner's devices hold (and the owner's backups open). Each device remembers
// the owner key it first saw. When an owner's device is taken out there is a new one, signed with the one before.
const ALG = { name: 'ECDSA', namedCurve: 'P-256' }, SIG = { name: 'ECDSA', hash: 'SHA-256' }, enc = new TextEncoder();
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))), unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const publicHalf = ({ x, y }) => ({ x, y });

/** A new owner key: { priv (CryptoKey, extractable: it is sealed for the owner's other devices), pub: { x, y } }. */
export async function ownerKey() {
  const k = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify']);
  return { priv: k.privateKey, pub: publicHalf(await crypto.subtle.exportKey('jwk', k.publicKey)) };
}
/** The owner key as bytes to seal, and back. */
export const ownerKeyBytes = async (k) => enc.encode(JSON.stringify(await crypto.subtle.exportKey('jwk', k.priv)));
export async function ownerKeyOf(bytes) {
  const jwk = JSON.parse(new TextDecoder().decode(bytes));
  return { priv: await crypto.subtle.importKey('jwk', jwk, ALG, true, ['sign']), pub: publicHalf(jwk) };
}
/** `text` signed for one use (`use`), and whether it was signed with `pub`. */
const signText = async (k, use, text) => b64(await crypto.subtle.sign(SIG, k.priv, enc.encode(`${use}\n${text}`)));
async function verifies(pub, use, text, sig) {
  try { return await crypto.subtle.verify(SIG, await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', ...publicHalf(pub) }, ALG, false, ['verify']), unb64(sig), enc.encode(`${use}\n${text}`)); } catch { return false; }
}
const WORD = 'studio word', NEXT = 'studio owner';
/** The sealed keys in the file, as one short text for the word: no one can take one away or put another in its place. */
const sealedPart = async (file) => b64(await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify(['studio', 'finance', 'owner', 'old', 'roots'].map((n) => file[n] ?? null)))));
/** The keys file as it is now, signed with the owner key `k`. `turn` only goes up: the time, so that a Studio started again from a backup goes on too. */
export async function sign(file, k, now = Date.now()) {
  const { gen = 0, devices = {}, presets = {}, backups = {}, org = null, known = {} } = file;
  const word = JSON.stringify({ turn: Math.max((file.turn ?? 0) + 1, now), root: k.pub, gen, devices, presets, backups, org, known, sealed: await sealedPart(file) });
  return { ...file, ...JSON.parse(word), word, sig: await signText(k, WORD, word) };
}
/** The file with `next` as its owner key, signed with the one in use: a device that knows any earlier one finds its way. */
export const follow = async (file, k, next) => ({ ...file, roots: [...(file.roots ?? []), { root: next.pub, sig: await signText(k, NEXT, JSON.stringify(next.pub)) }] });

const not = (message, more) => Object.assign(new Error(message), more);
/** The file is not as the owner wrote it. An owner's device puts its own back (link.js join). */
export const spoiled = () => not('The Studio\'s list of devices on GitHub is not as its owner wrote it, so this device keeps what it has. The owner\'s next sync puts it right.', { spoiled: true });
/**
 * The file as its owner signed it, for a device that knows the owner key `root` and has seen turn `turn` (neither: the first
 * it sees). Refused: one nobody signed (`spoiled`), one signed by the owner of another Studio (`stranger`), and one older
 * than was seen (`status` 409, like one being written: GitHub can answer with it for a moment). A file from before 1.54 has
 * no word: its owner's next sync signs it. One signed by a version before 1.58 says nothing of the organization's ID (`org`)
 * and of the keys that were compared (`known`): what stands beside the word is anyone's.
 */
export async function signed(file, { root = null, turn = 0 } = {}) {
  if (!file.word && !root) return file;
  let word = null;
  try { word = JSON.parse(file.word); } catch { /* none, or not one */ }
  if (!word?.root || !await verifies(word.root, WORD, file.word, file.sig) || word.sealed !== await sealedPart(file)) throw spoiled();
  let known = root ?? word.root;
  for (const r of file.roots ?? []) if (await verifies(known, NEXT, JSON.stringify(r.root), r.sig)) known = r.root;
  if (word.root.x !== known.x || word.root.y !== known.y) throw not('The Studio on GitHub was started again by another device, not by the owner this device knows.', { stranger: true });
  if (word.turn < turn) throw not('An older list of the Studio\'s devices.', { status: 409 });
  return { ...file, org: null, known: {}, ...word };
}
