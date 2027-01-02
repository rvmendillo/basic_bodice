// A person's own copy of everything they have on this device, on GitHub, by itself (story 11.6; spec own-copies). Only
// ciphertext goes there, under a key that comes from that person's Face ID and is nowhere else; the names of the files and of
// the branch say nothing. What is copied is a set of things, each under a key of its own ("p:<profile>", "r:<record>"). A copy
// sends the things that changed, together in one file (a pack), and the list of the packs that make it; where two packs have
// the same thing, the later one counts. Packs never change, so the copies of several days share them. One branch for each
// device, with a single commit that has no parents: what is no longer in a copy is not in the branch's history either.
import { github, GitHubError } from './studio/sync.js';
import { bytesToB64, b64ToBytes } from './vault.js';
import { today } from './day.js';

const enc = new TextEncoder();
const through = async (bytes, way) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(way)).arrayBuffer());
const aad = (name) => enc.encode(`own-copy:${name}`);
/** A value as the file `name`: packed (gzip), then encrypted (AES-256-GCM); its nonce first. */
export async function seal(key, name, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(name) }, key, await through(enc.encode(JSON.stringify(value)), new CompressionStream('gzip'))));
  const out = new Uint8Array(12 + ct.length);
  out.set(iv); out.set(ct, 12);
  return out;
}
/** What the file `name` holds; throws when this key does not open it, or it is another file. */
export async function unseal(key, name, bytes) {
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: aad(name) }, key, bytes.subarray(12)));
  return JSON.parse(new TextDecoder().decode(await through(plain, new DecompressionStream('gzip'))));
}
const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** A short mark of a value: another one means that it changed. */
export async function markOf(value) { return bytesToB64(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify(value)))).subarray(0, 12)); }

// ---------- the repository's side ----------
const PREFIX = 'copy-', INDEX = 'index', SKIP = '[skip ci]'; // these commits start no build
/** The branches `copy-…` of the repository, through the app's GitHub token. */
export function copyPlace({ token, repo, fetchFn }) {
  const { api, okJson, send } = github({ token, repo, fetchFn, what: 'The backup on GitHub', offline: 'No connection: the backup waits.' });
  const ref = (branch) => `/git/refs/heads/${branch}`;
  return {
    /** The newest commit of a branch, or null when it is not there. */
    async head(branch) { const r = await api(`/git/ref/heads/${branch}`); return r.status === 404 ? null : (await okJson(r, 'reading it')).object.sha; },
    /** Put a file's bytes there; returns its sha. It is in no branch yet. */
    put: async (bytes) => (await send('POST', '/git/blobs', { content: bytesToB64(bytes), encoding: 'base64' }, 'sending it')).sha,
    /** A commit without parents that holds `files` ({ name: sha }); returns its sha. */
    async commit(files) {
      const t = await send('POST', '/git/trees', { tree: Object.entries(files).map(([path, sha]) => ({ path, mode: '100644', type: 'blob', sha })) }, 'saving it');
      return (await send('POST', '/git/commits', { message: `copy ${SKIP}`, tree: t.sha, parents: [] }, 'saving it')).sha;
    },
    /** Let a branch be at `commit`; `there`: it is there already. */
    move: (branch, commit, there) => (there ? send('PATCH', ref(branch), { sha: commit, force: true }, 'saving it') : send('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: commit }, 'saving it')),
    /** Every branch with a copy: [{ branch, head }]. */
    async all() { return (await okJson(await api(`/git/matching-refs/heads/${PREFIX}`), 'looking for copies')).map((r) => ({ branch: r.ref.slice('refs/heads/'.length), head: r.object.sha })); },
    /** The files at a commit: { name: sha }. */
    async files(head) { return Object.fromEntries((await okJson(await api(`/git/trees/${head}`), 'reading it')).tree.map((x) => [x.path, x.sha])); },
    get: async (sha) => b64ToBytes((await okJson(await api(`/git/blobs/${sha}`), 'reading it')).content.replace(/\s/g, '')),
    /** Take a branch away. */
    async drop(branch) { const r = await api(ref(branch), { method: 'DELETE' }); if (!r.ok && r.status !== 404 && r.status !== 422) await okJson(r, 'deleting it'); }, // 422: there is no such branch
  };
}

// ---------- making a copy ----------
const MAX = 3e6; // characters in a pack: one request GitHub takes, and a phone has room for
export const DAYS = 7; // besides the newest copy, one for each of so many days that had one
/** What is remembered of a branch before anything is sent there; `commit`: where it is now, or null. */
const begun = (branch = PREFIX + hex(8), commit = null) => ({ v: 1, branch, commit, next: null, packs: [], copies: [], files: {} });
/** Which pack counts for each thing: the last one that has it. */
const placesOf = (packs) => { const at = new Map(); packs.forEach((p, i) => { for (const k of Object.keys(p.has)) at.set(k, i); }); return at; };
/**
 * Bring the copy of this device up to date. `place`: copyPlace(); `key`: backup.js copyKeyFrom(); `box`: kv(), where what was sent is
 * remembered under `slot` (one for each person and passkey), so a copy cut short goes on from there. `things`: Map of key →
 * { v (its mark), big (a photo: kept apart from what changes often), get() → its value, or null for what this person may not
 * have }. `head`: what the list itself says of this copy (preferences, keys, numbers). Returns { sent: how many things
 * had changed, at }, or null when nothing had since the last one.
 */
export async function makeCopy({ place, key, box, slot, things, head, where = '', now = new Date() }) {
  const was = await box.get(slot), there = was ? await place.head(was.branch) : null;
  // when the branch is not as this device left it, somebody changed or deleted it: everything goes there again
  let s = was && (there === was.commit || (there && there === was.next?.commit)) ? was : begun(was?.branch, there);
  const keep = () => box.put(slot, s), mark = await markOf(head);
  if (there && there === s.next?.commit) { s = { ...s, ...s.next, next: null }; await keep(); } // it moved, and this device was cut off before it knew
  const last = s.copies[0];
  const at = placesOf(s.packs), again = new Set(); // packs that are mostly out of date are made anew
  s.packs.forEach((p, i) => { const all = Object.keys(p.has), live = all.filter((k) => at.get(k) === i && things.has(k)); if (live.length * 2 < all.length) again.add(i); });
  const isHere = (k, x) => { const i = at.get(k); return i !== undefined && !again.has(i) && s.packs[i].has[k] === x.v; };
  const changed = [...things].filter(([k, x]) => !isHere(k, x));
  if (!changed.length && last?.mark === mark) return null;
  s.packs = s.packs.filter((_, i) => !again.has(i));
  for (const big of [true, false]) {
    let pack = {}, has = {}, size = 0;
    const add = async (k, x) => { const v = await x.get(); has[k] = x.v; if (v === null) return; pack[k] = v; size += JSON.stringify(v).length; };
    const flush = async () => {
      if (!Object.keys(has).length) return;
      const n = hex(8), sha = await place.put(await seal(key, n, pack));
      s.packs.push({ n, sha, size, big, has }); pack = {}; has = {}; size = 0;
      await keep(); // what is there now is not sent again when the next one fails
    };
    for (const [k, x] of changed) if (!!x.big === big) { await add(k, x); if (size >= MAX) await flush(); }
    // the last packs that are not much larger than what is new join it: few files, and nothing is sent often
    while (Object.keys(has).length) {
      const i = s.packs.findLastIndex((p) => p.big === big), p = s.packs[i];
      if (!p || p.size > 2 * size || p.size + size > MAX) break;
      const on = placesOf(s.packs);
      for (const k of Object.keys(p.has)) if (on.get(k) === i && !(k in has) && things.has(k)) await add(k, things.get(k));
      s.packs.splice(i, 1);
    }
    await flush();
  }
  const day = today(now), copies = [{ at: now.toISOString(), day, mark, head, packs: s.packs.map((p) => p.n) }, ...s.copies.filter((c) => c.day !== day)].slice(0, 1 + DAYS);
  const shas = { ...s.files, ...Object.fromEntries(s.packs.map((p) => [p.n, p.sha])) }, files = Object.fromEntries([...new Set(copies.flatMap((c) => c.packs))].map((n) => [n, shas[n]]));
  try {
    const index = await place.put(await seal(key, INDEX, { v: 1, where, copies })), commit = await place.commit({ [INDEX]: index, ...files });
    s = { ...s, next: { commit, copies, files } }; await keep();
    await place.move(s.branch, commit, !!there);
    s = { ...s, ...s.next, next: null }; await keep();
  } catch (e) {
    if (!(e instanceof GitHubError && e.status === 422 && s.copies.length)) throw e;
    await box.put(slot, begun(s.branch, there)); // GitHub no longer has a file that was sent long ago: everything goes again
    return makeCopy({ place, key, box, slot, things, head, where, now });
  }
  return { sent: changed.length, at: copies[0].at };
}
/** What this device remembers of its copies: { branch, at (the last one) }, or null. */
export const copyState = async (box, slot) => { const s = await box.get(slot); return s?.copies.length ? { branch: s.branch, at: s.copies[0].at } : null; };

// ---------- finding and reading copies ----------
/** The copies on GitHub that this key opens: [{ branch, where (the device), copies: [{ at, day, head, packs }], files }], the newest first. */
export async function findCopies(place, key) {
  const out = [];
  for (const { branch, head } of await place.all()) {
    const files = await place.files(head);
    let list;
    try { list = await unseal(key, INDEX, await place.get(files[INDEX])); } catch (e) { if (e instanceof GitHubError) throw e; continue; } // someone else's, or not one of this app's
    out.push({ branch, where: list.where, copies: list.copies, files });
  }
  return out.sort((a, b) => b.copies[0].at.localeCompare(a.copies[0].at));
}
/** Read one of them, a pack at a time, the newest first: `take(key, value)` for each thing, once, as it was in that copy. `step(done, of)` hears how far it is. */
export async function readCopy(place, key, { files }, copy, take, step = () => {}) {
  const seen = new Set(), packs = [...copy.packs].reverse();
  for (const [i, n] of packs.entries()) {
    const pack = await unseal(key, n, await place.get(files[n])).catch((e) => { throw e instanceof GitHubError ? e : new Error('A part of this backup cannot be read: choose one of another day.', { cause: e }); });
    for (const [k, v] of Object.entries(pack)) if (!seen.has(k)) { seen.add(k); await take(k, v); }
    step(i + 1, packs.length);
  }
}
/** Delete every copy that this key opens, and forget what was sent. Returns how many branches there were. */
export async function deleteCopies(place, key, box, slot) {
  const mine = await findCopies(place, key);
  for (const { branch } of mine) await place.drop(branch);
  await box.drop(slot);
  return mine.length;
}
