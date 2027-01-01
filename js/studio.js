// Studio render (story 10.7): the photos and the look, sealed on this device to the repository's own studio key, are
// rendered off the phone by the repository's GitHub Actions job (.github/workflows/studio.yml: Blender's Cycles), and
// the stills and clip come back sealed to a one-time key made here for that render. Opt-in, said plainly.
//
// Seal (v1), the same in scripts/studio/seal.py and the native app's StudioRender.swift:
//   X25519(eph, recipient) -> HKDF-SHA-256(salt = eph public || recipient public, info "Basic Bodice Block studio v1")
//   -> AES-256-GCM (12-byte nonce, additional data "studio:" + purpose). JSON { v: 1, epk, iv, ct }, base64url.
import { newPair, openPair } from './keybox.js';

const enc = new TextEncoder();
const INFO = enc.encode('Basic Bodice Block studio v1');
const b64 = (b) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }; // in parts: photos are MBs
export const url64 = (b) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const from64 = (s) => { const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(s).length % 4)) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const X = { name: 'X25519' };

/** A new X25519 key pair, for use now: { privateKey (not extractable), publicRaw (32 bytes) }. One to keep: keybox.js. */
export async function newKeyPair() {
  const k = await crypto.subtle.generateKey(X, false, ['deriveBits']);
  return { privateKey: k.privateKey, publicRaw: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) };
}
/** Six digits from a public key: two people compare them, to see that both phones have the same one. */
export async function safetyCode(publicRaw) {
  const d = new DataView(await crypto.subtle.digest('SHA-256', publicRaw)), n = String(d.getUint32(0) % 1000000).padStart(6, '0');
  return `${n.slice(0, 3)} ${n.slice(3)}`;
}
async function aesKey(priv, peerRaw, saltA, saltB) {
  const peer = await crypto.subtle.importKey('raw', peerRaw, X, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'X25519', public: peer }, priv, 256));
  if (shared.every((v) => v === 0)) throw new Error('Studio: a bad key.'); // a low-order point
  const salt = new Uint8Array(64); salt.set(saltA, 0); salt.set(saltB, 32);
  const base = await crypto.subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: INFO }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Seal `bytes` to the recipient's X25519 public key (32 bytes), for `purpose` (bound as additional data). */
export async function seal(recipientRaw, bytes, purpose, { eph = null, iv = crypto.getRandomValues(new Uint8Array(12)) } = {}) {
  const e = eph ?? await newKeyPair();
  const key = await aesKey(e.privateKey, recipientRaw, e.publicRaw, recipientRaw);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`studio:${purpose}`) }, key, bytes));
  return JSON.stringify({ v: 1, epk: url64(e.publicRaw), iv: url64(iv), ct: url64(ct) });
}

/** Open a seal with our private key (and our public key, which is in the key's salt). Throws if anything was changed. */
export async function open(sealed, privateKey, ownRaw, purpose) {
  const o = typeof sealed === 'string' ? JSON.parse(sealed) : sealed;
  if (o?.v !== 1 || typeof o.epk !== 'string' || typeof o.iv !== 'string' || typeof o.ct !== 'string') throw new Error('Studio: not a sealed render.');
  const epk = from64(o.epk), iv = from64(o.iv);
  if (epk.length !== 32 || iv.length !== 12) throw new Error('Studio: not a sealed render.');
  const key = await aesKey(privateKey, epk, epk, ownRaw);
  return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`studio:${purpose}`) }, key, from64(o.ct)));
}

/**
 * What a render needs, as one blob: the photos (JPEG bytes, 3..22), the look, and the key the result is sealed to.
 * Packed as: uint32 header length, JSON header { look, reply, photos: [sizes] }, then the photos one after another.
 */
export function packRequest(photos, look, replyRaw) {
  if (!Array.isArray(photos) || photos.length < 3 || photos.length > 22) throw new RangeError('Studio: choose 3 to 22 photos.');
  const head = enc.encode(JSON.stringify({ v: 1, look, reply: url64(replyRaw), photos: photos.map((p) => p.length) }));
  const out = new Uint8Array(4 + head.length + photos.reduce((n, p) => n + p.length, 0));
  new DataView(out.buffer).setUint32(0, head.length);
  out.set(head, 4);
  let at = 4 + head.length;
  for (const p of photos) { out.set(p, at); at += p.length; }
  return out;
}
export function unpackRequest(bytes) {
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  let at = 4 + n;
  const photos = head.photos.map((len) => { const p = bytes.subarray(at, at + len); at += len; return p; });
  return { look: head.look, reply: from64(head.reply), photos };
}

/** The render's files (front.png, three-quarter.png, side.png, turn.mp4), packed as the job packs them (job.py pack). */
export function unpackFiles(bytes) {
  const n = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0), head = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + n)));
  let at = 4 + n;
  return Object.fromEntries(head.files.map(([name, len]) => { const f = bytes.subarray(at, at + len); at += len; return [name, f]; }));
}

// The way there and back: a `studio` branch of the repository, through the GitHub API with the app's own token.
// requests/<id>.json: the request sealed to the studio key; results/<id>.json: the render sealed to the one-time key.
export const BRANCH = 'studio';
const gh = (token, fetchFn) => async (repo, path, init = {}) => {
  try {
    return await fetchFn(`https://api.github.com/repos/${repo.owner}/${repo.repo}${path}`, { ...init, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  } catch { throw new Error('Studio: GitHub could not be reached. Check the connection.'); } // each browser has its own words for this
};
const ok = async (r, what) => { if (!r.ok) throw new Error(`Studio: ${what} failed (GitHub ${r.status}).`); return r.json(); };
const refused = (r) => r.status === 403 || r.status === 404; // what GitHub says to a token that may not do this
const SECRET = '/actions/secrets/STUDIO_KEY';

/** A new studio key: { secret, publicRaw }. The secret (the private half, base64url) goes into the repository's STUDIO_KEY secret and nowhere else. */
export async function makeStudioKey() {
  const k = await crypto.subtle.generateKey(X, true, ['deriveBits']);
  const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
  return { secret: jwk.d, publicRaw: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) };
}
/** The public half, as studio.pub on the default branch. Its commit starts no tests and no deploy ([skip ci]). */
export async function publishStudioKey(publicRaw, { token, repo, fetchFn = (...a) => fetch(...a) }) {
  const call = gh(token, fetchFn), info = await ok(await call(repo, ''), 'reading the repository');
  const cur = await call(repo, `/contents/studio.pub?ref=${encodeURIComponent(info.default_branch)}`);
  const sha = cur.ok ? (await cur.json()).sha : undefined;
  await ok(await call(repo, '/contents/studio.pub', { method: 'PUT', body: JSON.stringify({ message: 'Studio: the studio key (public half) [skip ci]', content: btoa(url64(publicRaw) + '\n'), branch: info.default_branch, ...(sha ? { sha } : {}) }) }), 'publishing the studio key');
}
/**
 * Set up the studio in one go (story 10.15): a new key, its public half published, its private half saved as the STUDIO_KEY
 * secret, sealed to GitHub's own key for this repository. In that order, a set-up cut short shows as a key newer than its
 * secret (`keyTrouble`). Returns { publicRaw, secret }: the secret only when the token may not save it, for the user to paste.
 */
export async function setUpStudio(a) {
  const { token, repo, fetchFn = (...x) => fetch(...x) } = a, call = gh(token, fetchFn), k = await makeStudioKey();
  const box = await call(repo, '/actions/secrets/public-key'), theirs = refused(box) ? null : await ok(box, 'reading GitHub\'s key');
  await publishStudioKey(k.publicRaw, a);
  if (!theirs) return k;
  const { sealedBox } = await import('./sealedbox.js');
  const r = await call(repo, SECRET, { method: 'PUT', body: JSON.stringify({ encrypted_value: b64(await sealedBox(enc.encode(k.secret), from64(theirs.key))), key_id: theirs.key_id }) });
  if (refused(r)) return k;
  if (!r.ok) throw new Error(`Studio: saving the secret failed (GitHub ${r.status}). Tap Set up the studio again.`);
  return { publicRaw: k.publicRaw, secret: null };
}
/** The studio's public key from studio.pub, or null if not set up. */
export async function studioKey({ token, repo, fetchFn = (...a) => fetch(...a) }) {
  const r = await gh(token, fetchFn)(repo, '/contents/studio.pub');
  if (r.status === 404) return null;
  const raw = from64(atob((await ok(r, 'reading the studio key')).content.replace(/\s/g, '')).trim());
  if (raw.length !== 32) throw new Error('Studio: studio.pub is not a key.');
  return raw;
}
/**
 * The studio key's state: { raw, made, saved }: the public key (null: none), when it was published, and when its secret was
 * last saved (null: never, undefined: this token may not ask). GitHub tells a secret's dates, never its value.
 */
export async function studioState(a) {
  const { token, repo, fetchFn = (...x) => fetch(...x) } = a, call = gh(token, fetchFn), raw = await studioKey(a);
  if (!raw) return { raw };
  const [c, s] = await Promise.all([call(repo, '/commits?path=studio.pub&per_page=1'), call(repo, SECRET)]);
  const made = c.ok ? Date.parse((await c.json())[0]?.commit?.committer?.date) : NaN;
  if (s.ok) return { raw, made, saved: Date.parse((await s.json()).updated_at) };
  return { raw, made, saved: s.status === 404 && (await call(repo, '/actions/secrets/public-key')).ok ? null : undefined }; // 404 is also what a token hears that may not ask
}
/** Why the studio cannot be used as it is, or null: photos sent now could not be opened. */
export function keyTrouble({ raw, made, saved }) {
  if (!raw) return 'The studio is not set up yet. Tap Set up the studio.';
  if (saved === null) return 'The studio has a key, but its secret is not saved in GitHub. Tap Set up the studio.';
  if (saved < made) return 'The studio has a newer key than the secret saved in GitHub, so it could not open your photos. Tap Set up the studio.';
  return null;
}

/** A render's name and one-time key: { id, reply (as keybox.js keeps it) }. Kept on this phone before the photos go: without it nobody can open the render. */
export const newRender = async () => ({ id: url64(crypto.getRandomValues(new Uint8Array(9))), reply: await newPair() });
/** Send the photos (JPEG bytes) and the look for the render { id, reply }, sealed to the studio key. Returns when GitHub got them. */
export async function submitRender(photos, look, { id, reply, studioRaw, token, repo, fetchFn = (...a) => fetch(...a) }) {
  const call = gh(token, fetchFn);
  const sealed = await seal(studioRaw, packRequest(photos, look, reply.publicRaw), 'request');
  let br = await call(repo, `/git/ref/heads/${BRANCH}`);
  if (br.status === 404) { // the studio branch: made once, from the default branch
    const info = await ok(await call(repo, ''), 'reading the repository'), head = await ok(await call(repo, `/git/ref/heads/${encodeURIComponent(info.default_branch)}`), 'reading the default branch');
    br = await call(repo, '/git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: head.object.sha }) });
  }
  await ok(br, 'making the studio branch');
  return when(await ok(await call(repo, `/contents/requests/${id}.json`, { method: 'PUT', body: JSON.stringify({ message: `Studio: render ${id}`, content: btoa(sealed), branch: BRANCH }) }), 'sending the photos'));
}
const when = (put) => Date.parse(put.commit?.committer?.date) || Date.now(); // GitHub's clock, which the job's times are in
const text = (blob) => atob(blob.content.replace(/\s/g, ''));

/** Send the same sealed photos again, for a new job. Returns when GitHub got them, or null if they are no longer there. */
export async function resendRender(id, { token, repo, fetchFn = (...a) => fetch(...a) }) {
  const call = gh(token, fetchFn), path = `/contents/requests/${id}.json`, meta = await call(repo, `${path}?ref=${BRANCH}`);
  if (meta.status === 404) return null;
  const { sha } = await ok(meta, 'reading the photos sent'), blob = await ok(await call(repo, `/git/blobs/${sha}`), 'reading the photos sent');
  return when(await ok(await call(repo, path, { method: 'PUT', body: JSON.stringify({ message: `Studio: render ${id} again`, content: btoa(`${text(blob)}\n`), sha, branch: BRANCH }) }), 'sending the photos again')); // the line end makes it a change: that starts the job
}
/** Take a render's sealed photos and pictures off the studio branch. True when neither is there any more. */
export async function forgetRender(id, { token, repo, fetchFn = (...a) => fetch(...a) }) {
  const call = gh(token, fetchFn);
  const gone = await Promise.all(['requests', 'results'].map(async (dir) => ({ dir, meta: await call(repo, `/contents/${dir}/${id}.json?ref=${BRANCH}`) })));
  let all = true;
  for (const { dir, meta } of gone) if (meta.status !== 404) all = meta.ok && await take(call, repo, dir, id, (await meta.json()).sha) && all; // one after the other: each is a commit
  return all;
}
const take = async (call, repo, dir, id, sha) => (await call(repo, `/contents/${dir}/${id}.json`, { method: 'DELETE', body: JSON.stringify({ message: `Studio: render ${id} done [skip ci]`, sha, branch: BRANCH }) })).ok;

/**
 * How the studio job is getting on (GitHub Actions, the newest run on the studio branch): { status, conclusion, step, at,
 * ended, started } or null when the token cannot read Actions (a fine-grained token without "Actions: Read") or none ran.
 * `step` is the one it is in, or the one it ended at; `at` when that began.
 */
export async function renderProgress({ token, repo, fetchFn = (...a) => fetch(...a), since = 0 }) {
  const call = gh(token, fetchFn), r = await call(repo, `/actions/workflows/studio.yml/runs?branch=${BRANCH}&per_page=1`);
  if (!r.ok) return null;
  const run = (await r.json()).workflow_runs?.[0];
  if (!run) return null;
  if (Date.parse(run.created_at ?? run.run_started_at ?? 0) < since - 60000) return { status: 'queued', step: '' }; // the newest run is an earlier render's: ours has not started
  const jr = await call(repo, `/actions/runs/${run.id}/jobs`), steps = jr.ok ? ((await jr.json()).jobs?.[0]?.steps ?? []) : [];
  const now = steps.find((x) => x.status === 'in_progress') ?? steps.find((x) => !['success', 'skipped', null, undefined].includes(x.conclusion)) ?? steps.filter((x) => x.status === 'completed').at(-1);
  return { status: run.status, conclusion: run.conclusion ?? null, step: now?.name ?? '', at: Date.parse(now?.started_at) || since, started: Date.parse(run.run_started_at ?? run.created_at), ended: Date.parse(run.updated_at) || since };
}
/** Minutes: the job's tools, then the pictures (scripts/studio/job.py ONE). In all about 20. */
export const USUAL = { tools: 2, pictures: 18 };
const LIMIT = 75; // minutes after which a job must have ended: GitHub stops it at 60, and it may wait before it starts
const minutes = (ms) => Math.max(0, Math.round(ms / 60000)), some = (n) => (n === 1 ? '1 minute' : `${n} minutes`);
const PART = { Render: 'making the pictures', Leave: 'saving your render' }; // the workflow's steps, by their first word; the others get it ready
/**
 * The job's progress in plain words: { words, part, stopped }. `part`: how much is done, 0 to 1 (null: not known). `stopped`:
 * it ended without a render, or must have. `p` from renderProgress; `sent`: when the photos were sent.
 */
export function progressWords(p, sent, now = Date.now()) {
  const ago = minutes(now - sent), when = ago ? `${some(ago)} ago` : 'just now', all = USUAL.tools + USUAL.pictures;
  const going = (words, part) => ({ words, part, stopped: false }), stop = (words) => ({ words, part: null, stopped: true });
  const step = PART[p?.step?.split(' ')[0]], saving = () => going('Your render is made and is being saved.', 1);
  if (p?.status === 'completed') {
    if (p.conclusion === 'success') return now - p.ended < 3 * 60000 ? saving() : stop('The studio ended without leaving your render.');
    return stop(p.step === 'The studio key is set' ? 'The studio stopped: its secret is not saved in GitHub. Tap Set up the studio, then Try again.' : `The studio stopped while ${step ?? 'getting its tools ready'}, so your render was not made.`);
  }
  if (p?.status === 'in_progress') {
    if (step === PART.Leave) return saving();
    const spent = minutes(now - p.at), part = Math.min(0.97, Math.max(0.02, (now - p.started) / (all * 60000)));
    if (step !== PART.Render) return going(`Getting the tools ready, then the pictures: about ${all} minutes in all.`, part);
    return going(spent <= USUAL.pictures ? `Making the pictures: ${spent} of about ${USUAL.pictures} minutes.` : `Making the pictures: ${some(spent)} so far, longer than usual. It stops by itself within the hour.`, part);
  }
  if (ago > LIMIT) return stop('Your render should have been here by now.');
  if (p) return going(`Sent ${when}. Waiting for GitHub to start the studio; then it takes about ${all} minutes.`, 0);
  return going(`Sent ${when}. Your render takes about ${all} minutes. To see each step here, give your GitHub token “Actions: Read” (fine-grained) or the repo scope (classic).`, null);
}

/** A render's files ({ 'front.png': bytes, …, 'turn.mp4': bytes }), opened with the one-time key made for it. */
export async function openRender(sealed, reply) {
  let bytes;
  try { const own = await openPair(reply); bytes = await open(sealed, own.privateKey, own.publicRaw, 'result'); } catch { throw new Error('Studio: that render was not made for this phone, so it cannot be opened here.'); } // a browser's own error for this has no words
  return unpackFiles(bytes);
}
/**
 * The render, once the job has made it: { files, sealed, deleted }, or null if not yet. A failed render is deleted too, and
 * throws with `failed` set.
 */
export async function fetchRender(id, reply, { token, repo, fetchFn = (...a) => fetch(...a), remove = true }) {
  const call = gh(token, fetchFn), meta = await call(repo, `/contents/results/${id}.json?ref=${BRANCH}`);
  if (meta.status === 404) return null;
  const { sha } = await ok(meta, 'reading the render');
  const sealed = text(await ok(await call(repo, `/git/blobs/${sha}`), 'fetching the render')); // the blob API: up to 100 MB; plain ASCII (base64 and JSON marks)
  if (sealed.startsWith('{"error"')) {
    await take(call, repo, 'results', id, sha);
    throw Object.assign(new Error(`The studio could not make your render: ${JSON.parse(sealed).error}`), { failed: true });
  }
  const files = await openRender(sealed, reply);
  return { files, sealed, deleted: remove ? await take(call, repo, 'results', id, sha) : false };
}
