// Publish the users file to GitHub from the app (1.39.2, story 10.9): with the publisher's own token, kept on this device
// encrypted under its own key and the app lock key of the person who saved it, so it opens only while they are in. Or
// (1.43.0, story 10.12) a token shared with every approved device: inside the users file, encrypted with a key derived
// from the notes' data key, so only a device that opens the notes can read it. Never in plain text in the app's code, the
// repository or CI. A fine-grained token (this repository only, Contents: Read and write) is safer than a classic one.
// It commits notes/users.enc.json (the ciphertext of the ways in) to the default branch (the source) and to gh-pages (the
// live site), only if both still hold the file the notes were opened from: nobody's publish is overwritten.
// A stolen token could also change the app's code: revoke it on GitHub at once if a device is lost.
import { deviceKey } from './devicekey.js';
import { bytesToB64, b64ToBytes, changeVault, passkeyRecipients } from './vault.js';
import { notesKeyFromPrf, wantsRestore, wrapKey, placeHere } from './faceid.js';
import { readJSON, writeJSON, removeKey } from './store.js';

export const API = 'https://api.github.com';
export const PAGES_BRANCH = 'gh-pages';
export const TOKEN_KEY = 'bodice.ghToken.v1';
const PATH = 'notes/users.enc.json';
const INFO = 'Basic Bodice Block GitHub token v1:';
export const NEEDS_LOCK = 'Turn the app lock on first: the token is kept under your lock, for you only.';
export const STALE = 'The users file changed on GitHub since the notes were opened here: close the notes, open them again, and make the change again (a publish takes about a minute to reach the site).';

/** The repository to publish to: { owner, repo } from <meta name="github-repo" content="owner/repo">, or null. */
export function repoOf(doc = globalThis.document) {
  const m = /^([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))\/([A-Za-z0-9._-]{1,100})$/.exec(doc?.querySelector('meta[name="github-repo"]')?.content ?? '');
  return m && !/^\.+$/.test(m[2]) ? { owner: m[1], repo: m[2] } : null;
}
/** A token as pasted: fine-grained (github_pat_…) or classic (ghp_…), or null. */
export const cleanToken = (t) => { const s = String(t ?? '').trim(); return /^github_pat_[A-Za-z0-9_]{20,255}$/.test(s) || /^ghp_[A-Za-z0-9]{30,255}$/.test(s) ? s : null; };
/** A classic token: it reaches every repository its owner can. */
export const isClassic = (t) => /^ghp_/.test(String(t ?? '').trim());
export const CLASSIC_NOTE = 'A classic token reaches every repository you own: a fine-grained token for this repository only is safer.';
export const NOT_TOKEN = 'That is not a GitHub token: paste a fine-grained token (github_pat_…) or a classic one (ghp_…).';

/** The token's key: from this device's own key and the person's lock key K, for that person only. */
async function tokenKey(K, user) {
  const { key } = await deviceKey();
  const enc = (s) => new TextEncoder().encode(s);
  const salt = new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: enc(`${INFO}device`) }, key, 256)); // the device key derives bits only
  try {
    const base = await crypto.subtle.importKey('raw', K, 'HKDF', false, ['deriveKey']);
    return await crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: enc(`${INFO}${user}`) }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  } finally { salt.fill(0); }
}
const tokens = () => { const all = readJSON(TOKEN_KEY); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; };
/** Keep `token` for `user` (whose lock key is K), encrypted (AES-256-GCM). */
export async function saveToken(token, owner) {
  const { K, user } = owner ?? {};
  if (!K || !user) throw new Error(NEEDS_LOCK);
  const t = cleanToken(token);
  if (!t) throw new Error(NOT_TOKEN);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tokenKey(K, user), new TextEncoder().encode(t)));
  writeJSON(TOKEN_KEY, { ...tokens(), [user]: { v: 1, iv: bytesToB64(iv), data: bytesToB64(data) } });
}
/** The token kept for `user`, or null: none, or it does not open (another device, another key). */
export async function loadToken(owner) {
  const { K, user } = owner ?? {};
  const rec = K && user ? tokens()[user] : null;
  if (!rec?.iv || !rec?.data) return null;
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(rec.iv) }, await tokenKey(K, user), b64ToBytes(rec.data))); } catch { return null; }
}
export const hasToken = (user) => !!(user && tokens()[user]?.data);
/** Forget `user`'s token on this device (it stays valid on GitHub until revoked there). */
export function forgetToken(user) {
  const { [user]: _gone, ...rest } = tokens(); // eslint-disable-line no-unused-vars
  if (Object.keys(rest).length) writeJSON(TOKEN_KEY, rest); else removeKey(TOKEN_KEY);
}

// ---------- The token shared with every approved device (1.43.0): in the users file, under the notes' data key ----------
const SHARED_INFO = new TextEncoder().encode(`${INFO}shared`), SHARED_AAD = new TextEncoder().encode('publish');
async function sharedKey(master) {
  const base = await crypto.subtle.importKey('raw', master, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: SHARED_INFO }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
/** Whether the users file `text` holds a shared token. */
export const isShared = (text) => { try { return !!JSON.parse(text)?.publish?.data; } catch { return false; } };
/** The users file with `token` shared with every approved device (AES-256-GCM under the notes' data key), or without it (null). */
export async function shareToken(text, master, token) {
  const { publish: _old, ...o } = JSON.parse(text); // eslint-disable-line no-unused-vars
  if (token === null) return JSON.stringify(o);
  const t = cleanToken(token);
  if (!t) throw new Error(NOT_TOKEN);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: SHARED_AAD }, await sharedKey(master), new TextEncoder().encode(t)));
  return JSON.stringify({ ...o, publish: { v: 1, iv: bytesToB64(iv), data: bytesToB64(data) } });
}
/** The token shared in the users file `text`, or null: none, or it does not open with this data key. */
export async function sharedToken(text, master) {
  if (!master || !isShared(text)) return null;
  const { iv, data } = JSON.parse(text).publish;
  try { return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64ToBytes(iv), additionalData: SHARED_AAD }, await sharedKey(master), b64ToBytes(data))); } catch { return null; }
}

/** The git blob SHA-1 of `text` (what GitHub calls a file's sha). */
export async function gitBlobSha(text) {
  const body = new TextEncoder().encode(text), head = new TextEncoder().encode(`blob ${body.length}\0`);
  const all = new Uint8Array(head.length + body.length); all.set(head); all.set(body, head.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', all))].map((b) => b.toString(16).padStart(2, '0')).join('');
}
/** What to do about each way GitHub can refuse. */
export function githubMessage(status) {
  if (status === 401) return 'GitHub refused the token (expired or revoked): make a new one and keep it in About › Publishing.';
  if (status === 403) return 'The token cannot write to this repository: give it Repository permissions › Contents: Read and write, for this repository.';
  if (status === 404) return 'GitHub did not find the repository with this token: make the token for this repository.';
  if (status === 409 || status === 422) return STALE;
  return `GitHub answered with an error (${status}): try again later.`;
}

/**
 * Commit `text` (the users file) as notes/users.enc.json to the repository's default branch and to gh-pages, with the
 * token, only if each still holds `base` (the file the notes were opened from; null: no file) or already holds `text`
 * (a publish cut off halfway, tried again). Nothing is written if one differs. Returns the branches. `fetchFn` for tests.
 */
export async function publishUsers(text, { base = null, token, message = 'Notes: users file updated from the app', fetchFn = (...a) => fetch(...a), repo = repoOf() } = {}) {
  if (!repo) throw new Error('This copy of the app does not know its GitHub repository.');
  if (!token) throw new Error('Keep or share a GitHub token first (About › Publishing).');
  const gh = async (path, { allow404, ...init } = {}) => {
    let r;
    try {
      r = await fetchFn(`${API}/repos/${repo.owner}/${repo.repo}${path}`, { ...init, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
    } catch { throw new Error('GitHub could not be reached: check the internet connection, then tap Publish now.'); }
    if (!r.ok && !(allow404 && r.status === 404)) throw new Error(githubMessage(r.status));
    return r;
  };
  const { default_branch: main } = await (await gh('')).json();
  const branches = [...new Set([main, PAGES_BRANCH])], want = base == null ? null : await gitBlobSha(base), goal = await gitBlobSha(text), shas = {};
  for (const branch of branches) { // every branch first: nothing is written unless each holds the base (or this file already)
    const cur = await gh(`/contents/${PATH}?ref=${encodeURIComponent(branch)}`, { allow404: true });
    shas[branch] = cur.ok ? (await cur.json()).sha : null;
    if (shas[branch] !== want && shas[branch] !== goal) throw new Error(STALE);
  }
  const content = bytesToB64(new TextEncoder().encode(text));
  for (const branch of branches.filter((b) => shas[b] !== goal)) await gh(`/contents/${PATH}`, { method: 'PUT', body: JSON.stringify({ message, content, branch, ...(shas[branch] ? { sha: shas[branch] } : {}) }) });
  return branches;
}

// ---------- What js/app.js asks for (1.43.0): About › Publishing, and the fixes a device publishes after a Face ID unlock ----------
/**
 * About › Publishing: keep `typed` for the person in (`owner`), or share it with every approved device (`share`), then
 * publish the users file with it. `users()`: { text, base, key, open } (the file, the one published, the notes' key).
 * Returns { msg } and, when shared, { file, open } (the file now published).
 */
export async function keepToken(typed, { share, owner, users }) {
  const note = isClassic(typed) ? ` ${CLASSIC_NOTE}` : '';
  if (!share) { await saveToken(typed, owner); return { msg: `Token kept on this device, encrypted, for you only.${note}` }; }
  if (!cleanToken(typed)) throw new Error(NOT_TOKEN);
  return { msg: `Token shared with every approved device and published.${note}`, ...(await setShared(typed, { owner, users })) };
}
/** Share `token` in the users file (null: stop sharing), published at once with a token: { file, open }. */
export async function setShared(token, { owner, users }) {
  const u = await users();
  const file = await shareToken(u.text, u.key, token);
  const use = token ?? await sharedToken(u.text, u.key) ?? await loadToken(owner);
  await publishUsers(file, { base: u.base, token: use, message: token ? 'Notes: GitHub token shared with every approved device' : 'Notes: GitHub token no longer shared' });
  return { file, open: !!u.open };
}
/**
 * After a Face ID unlock (`face`: { id, prf }): what this device fixes in the users file by itself, published with a token
 * (shared, or the person's own): its approval moved to its new device ID after a restore (`start` differs from `raw`, the
 * file as published), and a restore copy without a PIN for its passkey, with the app it is on (Face ID alone then restores
 * it after the next data clear). Returns the file published, or null (nothing to fix); throws when it could not publish.
 */
export async function fixUsers(start, raw, face, owner) {
  const found = await notesKeyFromPrf(start, face.id, face.prf);
  if (!found) return null;
  const entry = passkeyRecipients(start).find((r) => r.id === found.id);
  const text = wantsRestore(entry) ? await changeVault(start, found.key, { restore: { id: entry.id, ...(await wrapKey(face.prf, found.key)), place: placeHere() } }) : start;
  if (text === raw) return null;
  const token = await sharedToken(text, found.key) ?? await loadToken(owner);
  if (!token) throw new Error('no token is kept or shared here: publish the users file from Class notes to keep it.');
  await publishUsers(text, { base: raw, token, message: start === raw ? 'Notes: Face ID restore copy added' : 'Notes: a device approved again after its website data was cleared' });
  return text;
}
