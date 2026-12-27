// Studio render (story 10.7): the photos and the look, sealed on this device to the repository's own studio key, are
// rendered off the phone by the repository's GitHub Actions job (.github/workflows/studio.yml: Blender, strand hair,
// Cycles), and the stills and clip come back sealed to a one-time key made here for that render. Opt-in, said plainly.
//
// Seal (v1), the same in scripts/studio/seal.py and the native app's StudioRender.swift:
//   X25519(eph, recipient) -> HKDF-SHA-256(salt = eph public || recipient public, info "Basic Bodice Block studio v1")
//   -> AES-256-GCM (12-byte nonce, additional data "studio:" + purpose). JSON { v: 1, epk, iv, ct }, base64url.

const enc = new TextEncoder();
const INFO = enc.encode('Basic Bodice Block studio v1');
const b64 = (b) => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); }; // in parts: photos are MBs
export const url64 = (b) => b64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const from64 = (s) => { const b = atob(String(s).replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (String(s).length % 4)) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
const X = { name: 'X25519' };

/** A new X25519 key pair: { privateKey (CryptoKey), publicRaw (32 bytes) }. */
export async function newKeyPair() {
  const k = await crypto.subtle.generateKey(X, false, ['deriveBits']); // the private half never leaves (IndexedDB keeps it as is)
  return { privateKey: k.privateKey, publicRaw: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) };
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
export const NO_KEY = 'The studio is not set up: make its key first (Studio › Set up the studio).';
const gh = (token, fetchFn) => async (repo, path, init = {}) => {
  const r = await fetchFn(`https://api.github.com/repos/${repo.owner}/${repo.repo}${path}`, { ...init, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  return r;
};
const ok = async (r, what) => { if (!r.ok) throw new Error(`Studio: ${what} failed (GitHub ${r.status}).`); return r.json(); };

/**
 * Set up the studio: a new key pair. The private key (base64url) goes, by the user, into the repository's Actions
 * secret STUDIO_KEY, and is shown once and never kept here; the public key is published as studio.pub.
 */
export async function makeStudioKey() {
  const k = await crypto.subtle.generateKey(X, true, ['deriveBits']);
  const jwk = await crypto.subtle.exportKey('jwk', k.privateKey);
  return { secret: jwk.d, publicRaw: new Uint8Array(await crypto.subtle.exportKey('raw', k.publicKey)) };
}
export async function publishStudioKey(publicRaw, { token, repo, fetchFn = (...a) => fetch(...a) }) {
  const call = gh(token, fetchFn), info = await ok(await call(repo, ''), 'reading the repository');
  const cur = await call(repo, `/contents/studio.pub?ref=${encodeURIComponent(info.default_branch)}`);
  const sha = cur.ok ? (await cur.json()).sha : undefined;
  await ok(await call(repo, '/contents/studio.pub', { method: 'PUT', body: JSON.stringify({ message: 'Studio: the studio key (public half)', content: btoa(url64(publicRaw) + '\n'), branch: info.default_branch, ...(sha ? { sha } : {}) }) }), 'publishing the studio key');
}
export const KEY_CHANGED = 'The studio key on GitHub changed since this phone last used it: if you made a new one, set up the studio again on this phone; otherwise do not send photos.';
/** The studio's public key from studio.pub, or null if not set up. `pinned` (base64url): the key this phone trusts. */
export async function studioKey({ token, repo, fetchFn = (...a) => fetch(...a), pinned = null }) {
  const r = await gh(token, fetchFn)(repo, '/contents/studio.pub');
  if (r.status === 404) return null;
  const raw = from64(atob((await ok(r, 'reading the studio key')).content.replace(/\s/g, '')).trim());
  if (raw.length !== 32) throw new Error('Studio: studio.pub is not a key.');
  if (pinned && url64(raw) !== pinned) throw new Error(KEY_CHANGED); // someone with write access swapped it
  return raw;
}

/** Send a render: the photos (JPEG bytes) and the look, sealed to the studio key. Returns { id, reply } (keep reply). */
export async function submitRender(photos, look, { studioRaw, token, repo, fetchFn = (...a) => fetch(...a), id = url64(crypto.getRandomValues(new Uint8Array(9))) }) {
  const call = gh(token, fetchFn), reply = await newKeyPair();
  const sealed = await seal(studioRaw, packRequest(photos, look, reply.publicRaw), 'request');
  let br = await call(repo, `/git/ref/heads/${BRANCH}`);
  if (br.status === 404) { // the studio branch: made once, from the default branch
    const info = await ok(await call(repo, ''), 'reading the repository'), head = await ok(await call(repo, `/git/ref/heads/${encodeURIComponent(info.default_branch)}`), 'reading the default branch');
    br = await call(repo, '/git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${BRANCH}`, sha: head.object.sha }) });
  }
  await ok(br, 'making the studio branch');
  await ok(await call(repo, `/contents/requests/${id}.json`, { method: 'PUT', body: JSON.stringify({ message: `Studio: render ${id}`, content: btoa(sealed), branch: BRANCH }) }), 'sending the render');
  return { id, reply };
}

/**
 * How the studio job is getting on (GitHub Actions, the newest run on the studio branch): { status, step, done, steps,
 * started } or null when the token cannot read Actions (a fine-grained token without "Actions: Read") or none ran.
 */
export async function renderProgress({ token, repo, fetchFn = (...a) => fetch(...a), since = 0 }) {
  const call = gh(token, fetchFn), r = await call(repo, `/actions/workflows/studio.yml/runs?branch=${BRANCH}&per_page=1`);
  if (!r.ok) return null;
  const run = (await r.json()).workflow_runs?.[0];
  if (!run) return null;
  if (Date.parse(run.created_at ?? run.run_started_at ?? 0) < since - 60000) return { status: 'queued', step: '', done: 0, steps: 0 }; // the newest run is an earlier render's: ours has not started
  const jr = await call(repo, `/actions/runs/${run.id}/jobs`), steps = jr.ok ? ((await jr.json()).jobs?.[0]?.steps ?? []) : [];
  const now = steps.find((x) => x.status === 'in_progress') ?? steps.filter((x) => x.status === 'completed').at(-1);
  return { status: run.status, conclusion: run.conclusion, step: now?.name ?? '', done: steps.filter((x) => x.status === 'completed').length, steps: steps.length, started: run.run_started_at ?? run.created_at };
}

/**
 * The render, once the job has made it: { files: { 'front.png': bytes, …, 'turn.mp4': bytes }, deleted }, or null if
 * not yet. A failed render is deleted too, and throws with `failed` set.
 */
export async function fetchRender(id, reply, { token, repo, fetchFn = (...a) => fetch(...a), remove = true }) {
  const call = gh(token, fetchFn), meta = await call(repo, `/contents/results/${id}.json?ref=${BRANCH}`);
  if (meta.status === 404) return null;
  const { sha } = await ok(meta, 'reading the render');
  const blob = await ok(await call(repo, `/git/blobs/${sha}`), 'fetching the render'); // the blob API: up to 100 MB
  const text = new TextDecoder().decode(from64(blob.content.replace(/\s/g, '').replace(/\+/g, '-').replace(/\//g, '_')));
  const del = async () => (await call(repo, `/contents/results/${id}.json`, { method: 'DELETE', body: JSON.stringify({ message: `Studio: render ${id} fetched`, sha, branch: BRANCH }) })).ok;
  if (text.startsWith('{"error"')) {
    await del();
    throw Object.assign(new Error(`Studio: the render failed: ${JSON.parse(text).error}`), { failed: true });
  }
  const files = unpackFiles(await open(text, reply.privateKey, reply.publicRaw, 'result'));
  return { files, deleted: remove ? await del() : false };
}
