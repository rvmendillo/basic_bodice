// An organization's sync branch on GitHub, and the clock its changes carry (story 11.0 G2, G5; spec studio-data). Through the
// repository's `studio-data` branch, or that of another organization (org.js): each device writes only its own sealed change files (ops/<device>/<number>.json), so
// two devices never write the same file. Which change wins is decided field by field, by a hybrid logical clock.

/** A hybrid logical clock: "<ms>-<counter>-<device>", which compares as text. `see(h)`: the next one comes after `h`. */
export function hlcClock(device, now = () => Date.now()) {
  let last = 0, n = 0;
  const tick = () => {
    const t = Math.max(now(), last);
    n = t === last ? n + 1 : 0; last = t;
    return `${String(t).padStart(15, '0')}-${String(n).padStart(6, '0')}-${device}`;
  };
  tick.see = (h) => { const [t, c] = String(h).split('-').map(Number); if (t > last || (t === last && c > n)) { last = t; n = c || 0; } };
  return tick;
}

/** GitHub did not answer (`status` 0), or not with what was asked. */
export class GitHubError extends Error { constructor(message, status) { super(message); this.status = status; } }
const WHY = {
  401: 'the GitHub token is no longer valid: share a new one in About › Publishing', 403: 'the GitHub token may not write to this repository, or GitHub asks to wait a little',
  404: 'the GitHub token cannot see this repository', 429: 'GitHub asks to wait a little',
};
/** Someone else wrote that file since it was read. */
export const conflicted = (e) => e.status === 409 || e.status === 422;
const SKIP = '[skip ci]'; // the sync's own commits start no build
const num = (seq) => String(seq).padStart(8, '0');

/** GitHub's REST calls for one repository: { api, okJson, send }. What goes wrong is said in words: `what` failed, or `offline`. */
export function github({ token, repo, fetchFn = globalThis.fetch?.bind(globalThis), what = 'Sync', offline = 'Sync needs the internet: your changes stay saved here.' }) {
  const api = (path, init = {}) => fetchFn(`https://api.github.com/repos/${repo.owner}/${repo.repo}${path}`, { ...init, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } })
    .catch(() => { throw new GitHubError(offline, 0); });
  const okJson = async (r, doing) => { if (!r.ok) throw new GitHubError(`${what}: ${doing} failed (GitHub ${r.status}${WHY[r.status] ? `: ${WHY[r.status]}` : ''}).`, r.status); return r.json(); };
  const send = (method, path, body, doing) => api(path, { method, body: JSON.stringify(body) }).then((r) => okJson(r, doing));
  return { api, okJson, send };
}
/** The repository side, through the app's GitHub token. */
export function remote({ token, repo, fetchFn, branch = 'studio-data' }) {
  const { api, okJson, send } = github({ token, repo, fetchFn });
  const trees = new Map(), tree = (sha, deep = false) => { // what a tree holds never changes: each is read once
    const k = `${sha} ${deep}`;
    if (!trees.has(k)) trees.set(k, api(`/git/trees/${sha}${deep ? '?recursive=1' : ''}`).then((r) => okJson(r, 'listing the changes')).catch((e) => { trees.delete(k); throw e; }));
    return trees.get(k);
  };
  const folder = async (head, name) => (await tree(head)).tree.find((x) => x.path === name && x.type === 'tree')?.sha ?? null;
  /** Every file under tree `sha`, two folders deep: [{ m: what `pattern` finds in its path, path, sha }]. */
  const filesIn = async (sha, pattern) => {
    const all = await tree(sha, true), rows = all.truncated ? [] : all.tree;
    if (all.truncated) for (const d of (await tree(sha)).tree) rows.push(...(await tree(d.sha)).tree.map((x) => ({ ...x, path: `${d.path}/${x.path}` })));
    return rows.map((x) => ({ m: x.type === 'blob' && x.path.match(pattern), path: x.path, sha: x.sha })).filter((x) => x.m);
  };
  return {
    /** The branch's newest commit, or null when there is no such branch yet. */
    async head() {
      const r = await api(`/git/ref/heads/${branch}`);
      return r.status === 404 ? null : (await okJson(r, 'reading the sync branch')).object.sha;
    },
    /** The branches whose names begin with `prefix`. */
    async branches(prefix) { return (await okJson(await api(`/git/matching-refs/heads/${prefix}`), 'looking for the organizations')).map((r) => r.ref.slice('refs/heads/'.length)); },
    /** Make the branch when it is missing: only the sync's files, none of the app's. */
    async ensureBranch() {
      if (await this.head()) return;
      const t = await send('POST', '/git/trees', { tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: 'The Studio\'s sync between approved devices: every file here is encrypted. Written by the app.\n' }] }, 'making the sync branch');
      const c = await send('POST', '/git/commits', { message: `Studio: the sync branch ${SKIP}`, tree: t.sha, parents: [] }, 'making the sync branch');
      await send('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: c.sha }, 'making the sync branch').catch((e) => { if (!conflicted(e)) throw e; }); // another device made it just now
    },
    /** Take the branch away, with all that is on it. */
    async drop() { const r = await api(`/git/refs/heads/${branch}`, { method: 'DELETE' }); if (!r.ok && r.status !== 404 && r.status !== 422) await okJson(r, 'deleting its files'); }, // 422: there is no such branch
    /** Every change file at commit `head`: [{ device, seq, sha }], each device's oldest first. */
    async list(head) {
      const ops = await folder(head, 'ops');
      return ops ? (await filesIn(ops, /^([^/]+)\/(\d+)\.json$/)).map((x) => ({ device: x.m[1], seq: Number(x.m[2]), sha: x.sha })).sort((a, b) => a.device.localeCompare(b.device) || a.seq - b.seq) : [];
    },
    /** The log's files at commit `head` (logsync.js): { tree, files: [{ device, from, to, path, sha }] }; `files` null when nothing changed there since the folder was `known`. */
    async logFiles(head, known) {
      const log = head && await folder(head, 'audit');
      if (log && log === known) return { tree: log, files: null };
      return { tree: log || null, files: log ? (await filesIn(log, /^([^/]+)\/(\d+)-(\d+)\.json$/)).map((x) => ({ device: x.m[1], from: Number(x.m[2]), to: Number(x.m[3]), path: `audit/${x.path}`, sha: x.sha })) : [] };
    },
    /** Write a log file, over version `sha` of it or as a new one (refused, `conflicted`, when it is not so); returns its sha. */
    async putLog(path, text, sha = null) {
      return (await send('PUT', `/contents/${path}`, { message: `Studio: the log ${SKIP}`, content: btoa(text), branch, ...(sha ? { sha } : {}) }, 'sending the log')).content.sha;
    },
    /** One file's text. */
    async read({ sha }) { return atob((await okJson(await api(`/git/blobs/${sha}`), 'fetching changes')).content.replace(/\s/g, '')); },
    /** Write this device's change file number `seq` (refused, `conflicted`, when it is there already). */
    async push(device, seq, text) {
      await send('PUT', `/contents/ops/${device}/${num(seq)}.json`, { message: `Studio: changes ${SKIP}`, content: btoa(text), branch }, 'sending changes');
    },
    /** In one commit after `head`: write this device's files `parts` ([{ seq, text }]) and take away its files `old`, whose content is in them. */
    async replace(device, parts, old, head) {
      const at = (seq) => `ops/${device}/${num(seq)}.json`;
      await this.commit(parts.map((p) => ({ path: at(p.seq), text: p.text })), old.map(at), `Studio: ${old.length} change files made one`, head);
    },
    /** In one commit after `head` (or after the newest one): write `parts` ([{ path, text }]) and take away the files `old` (their paths). */
    async commit(parts, old, message, head = null) {
      head ??= await this.head();
      const base = await okJson(await api(`/git/commits/${head}`), 'reading the sync branch'), at = (path) => ({ path, mode: '100644', type: 'blob' });
      const t = await send('POST', '/git/trees', { base_tree: base.tree.sha, tree: [...parts.map((p) => ({ ...at(p.path), content: p.text })), ...old.map((p) => ({ ...at(p), sha: null }))] }, 'tidying the sync branch');
      const c = await send('POST', '/git/commits', { message: `${message} ${SKIP}`, tree: t.sha, parents: [head] }, 'tidying the sync branch');
      await send('PATCH', `/git/refs/heads/${branch}`, { sha: c.sha, force: false }, 'tidying the sync branch');
    },
    /** A JSON file on the sync branch (the keys file): { json, sha }, or null when there is none yet. One that is not JSON reads as empty. */
    async getJSON(path) {
      const r = await api(`/contents/${path}?ref=${branch}`);
      if (r.status === 404) return null;
      const f = await okJson(r, `reading ${path}`);
      let json = null;
      try { json = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\s/g, '')), (c) => c.charCodeAt(0)))); } catch { /* spoiled */ }
      return { json: json ?? {}, sha: f.sha };
    },
    /** Write a JSON file on the sync branch; `sha` the version read (refused, `conflicted`, if someone changed it since). */
    async putJSON(path, json, sha, message) {
      const bytes = new TextEncoder().encode(JSON.stringify(json, null, 1)); let bin = '';
      for (const b of bytes) bin += String.fromCharCode(b);
      await send('PUT', `/contents/${path}`, { message: `${message} ${SKIP}`, content: btoa(bin), branch, ...(sha ? { sha } : {}) }, `saving ${path}`);
    },
  };
}
