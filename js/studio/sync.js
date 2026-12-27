// The Studio's sync branch on GitHub, and the clock its changes carry (story 11.0 G2, G5; spec studio-data). Through the
// repository's `studio-data` branch: each device writes only its own sealed change files (ops/<device>/<number>.json), so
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

/** The repository side, through the app's GitHub token. */
export function remote({ token, repo, fetchFn = globalThis.fetch?.bind(globalThis), branch = 'studio-data' }) {
  const api = (path, init = {}) => fetchFn(`https://api.github.com/repos/${repo.owner}/${repo.repo}${path}`, { ...init, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } })
    .catch(() => { throw new GitHubError('Sync needs the internet: your changes stay saved here.', 0); });
  const okJson = async (r, what) => { if (!r.ok) throw new GitHubError(`Sync: ${what} failed (GitHub ${r.status}${WHY[r.status] ? `: ${WHY[r.status]}` : ''}).`, r.status); return r.json(); };
  const send = (method, path, body, what) => api(path, { method, body: JSON.stringify(body) }).then((r) => okJson(r, what));
  const tree = async (sha, deep) => okJson(await api(`/git/trees/${sha}${deep ? '?recursive=1' : ''}`), 'listing the changes');
  return {
    /** The branch's newest commit, or null when there is no such branch yet. */
    async head() {
      const r = await api(`/git/ref/heads/${branch}`);
      return r.status === 404 ? null : (await okJson(r, 'reading the sync branch')).object.sha;
    },
    /** Make the branch when it is missing: only the sync's files, none of the app's. */
    async ensureBranch() {
      if (await this.head()) return;
      const t = await send('POST', '/git/trees', { tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: 'The Studio\'s sync between approved devices: every file here is encrypted. Written by the app.\n' }] }, 'making the sync branch');
      const c = await send('POST', '/git/commits', { message: `Studio: the sync branch ${SKIP}`, tree: t.sha, parents: [] }, 'making the sync branch');
      await send('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: c.sha }, 'making the sync branch').catch((e) => { if (!conflicted(e)) throw e; }); // another device made it just now
    },
    /** Every change file at commit `head`: [{ device, seq, sha }], each device's oldest first. */
    async list(head) {
      const ops = (await tree(head)).tree.find((x) => x.path === 'ops' && x.type === 'tree');
      if (!ops) return [];
      const all = await tree(ops.sha, true), rows = all.truncated ? [] : all.tree;
      if (all.truncated) for (const d of (await tree(ops.sha)).tree) rows.push(...(await tree(d.sha)).tree.map((x) => ({ ...x, path: `${d.path}/${x.path}` })));
      return rows.map((x) => ({ m: x.type === 'blob' && x.path.match(/^([^/]+)\/(\d+)\.json$/), sha: x.sha })).filter((x) => x.m)
        .map((x) => ({ device: x.m[1], seq: Number(x.m[2]), sha: x.sha })).sort((a, b) => a.device.localeCompare(b.device) || a.seq - b.seq);
    },
    /** One change file's text. */
    async read({ sha }) { return atob((await okJson(await api(`/git/blobs/${sha}`), 'fetching changes')).content.replace(/\s/g, '')); },
    /** Write this device's change file number `seq` (refused, `conflicted`, when it is there already). */
    async push(device, seq, text) {
      await send('PUT', `/contents/ops/${device}/${num(seq)}.json`, { message: `Studio: changes ${SKIP}`, content: btoa(text), branch }, 'sending changes');
    },
    /** In one commit after `head`: write this device's files `parts` ([{ seq, text }]) and take away its files `old`, whose content is in them. */
    async replace(device, parts, old, head) {
      const base = await okJson(await api(`/git/commits/${head}`), 'reading the sync branch'), at = (seq) => ({ path: `ops/${device}/${num(seq)}.json`, mode: '100644', type: 'blob' });
      const t = await send('POST', '/git/trees', { base_tree: base.tree.sha, tree: [...parts.map((p) => ({ ...at(p.seq), content: p.text })), ...old.map((n) => ({ ...at(n), sha: null }))] }, 'tidying the changes');
      const c = await send('POST', '/git/commits', { message: `Studio: ${old.length} change files made one ${SKIP}`, tree: t.sha, parents: [head] }, 'tidying the changes');
      await send('PATCH', `/git/refs/heads/${branch}`, { sha: c.sha, force: false }, 'tidying the changes');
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
