// Publish the users file to GitHub from the app (1.39.2, story 10.9): with the publisher's own fine-grained token (this
// repository only, Contents: Read and write), kept on this device encrypted under its own key and the app lock key of the
// person who saved it, so it opens only while they are in. Never in the app's code, the repository or CI.
// It commits notes/users.enc.json (the ciphertext of the ways in) to the default branch (the source) and to gh-pages (the
// live site), only if both still hold the file the notes were opened from: nobody's publish is overwritten.
// A stolen token could also change the app's code: revoke it on GitHub at once if a device is lost.
import { deviceKey } from './devicekey.js';
import { bytesToB64, b64ToBytes } from './vault.js';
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
/** A fine-grained token as pasted (github_pat_…), or null. */
export const cleanToken = (t) => { const s = String(t ?? '').trim(); return /^github_pat_[A-Za-z0-9_]{20,255}$/.test(s) ? s : null; };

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
/** Keep `token` for `user` (whose lock key is K), encrypted (AES-256-GCM). A classic token is refused: it reaches every repository. */
export async function saveToken(token, owner) {
  const { K, user } = owner ?? {};
  if (!K || !user) throw new Error(NEEDS_LOCK);
  if (/^\s*gh[pousr]_/.test(String(token ?? ''))) throw new Error('A classic token reaches every repository you own: make a fine-grained token for this repository only (it starts with github_pat_).');
  const t = cleanToken(token);
  if (!t) throw new Error('That is not a GitHub token: paste a fine-grained token (it starts with github_pat_).');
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
  if (!token) throw new Error('Keep a GitHub token first (About › Publishing).');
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
