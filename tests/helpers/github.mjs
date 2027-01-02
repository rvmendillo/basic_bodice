// A small GitHub for tests: one repository in memory, answering the REST calls the app makes (js/studio/sync.js,
// js/publish.js) the way GitHub does: branches, commits, trees and blobs, a file written over the version it read or
// refused. Unit tests use `fetch`, the browser tests answer page requests with `handle`.
import { createHash } from 'node:crypto';

const sha1 = (s) => createHash('sha1').update(s).digest('hex');
const b64 = (s) => Buffer.from(s, 'utf8').toString('base64');

export function fakeGitHub({ name = 'me/app', branch = 'main', files = { 'index.html': '<!doctype html>' }, treeLimit = Infinity } = {}) {
  const blobs = new Map(), trees = new Map(), commits = new Map(), refs = new Map();
  let n = 0;
  const blob = (content) => { const raw = Buffer.from(content, 'base64'), sha = sha1(Buffer.concat([Buffer.from(`blob ${raw.length}\0`), raw])); blobs.set(sha, content); return sha; }; // git's own
  const tree = (map) => { const sha = sha1(`tree ${JSON.stringify([...map].sort())}`); trees.set(sha, map); return sha; };
  const commit = (t, parents, message) => { const sha = sha1(`commit ${++n} ${t} ${message}`); commits.set(sha, { tree: t, parents, message }); return sha; };
  const filesAt = (ref) => trees.get(commits.get(refs.get(ref)).tree);
  refs.set(branch, commit(tree(new Map(Object.entries(files).map(([p, c]) => [p, blob(b64(c))]))), [], 'start'));
  const gh = {
    refs, commits, down: false, log: [],
    /** Called before each write as GitHub sees it: (method, path) → a status to answer instead, or nothing. */
    before: null,
    /** Called after each write was done: true loses the reply on the way back. */
    lost: null,
    /** The paths on a branch, and one file's text. */
    paths: (ref = 'studio-data') => (refs.has(ref) ? [...filesAt(ref).keys()].sort() : []),
    text: (path, ref = 'studio-data') => { const s = refs.has(ref) && filesAt(ref).get(path); return s ? Buffer.from(blobs.get(s), 'base64').toString('utf8') : null; },
    json: (path, ref) => JSON.parse(gh.text(path, ref)),
    /** Everything ever written, as text: nothing readable may be in it. */
    everything: () => [...blobs.values()].map((b) => Buffer.from(b, 'base64').toString('latin1')).join('\n'),
    /** GitHub clears away files that are in no branch's history any more. */
    sweep(keep = () => false) { const live = new Set(); for (const r of refs.values()) for (let c = [r]; c.length;) { const x = commits.get(c.pop()); for (const s of trees.get(x.tree).values()) live.add(s); c.push(...x.parents); } for (const s of [...blobs.keys()]) if (!live.has(s) && !keep(s)) blobs.delete(s); return blobs.size; },
    /** Write a file as another program would. */
    write(path, text, ref = 'studio-data') { const m = new Map(filesAt(ref)); m.set(path, blob(b64(text))); refs.set(ref, commit(tree(m), [refs.get(ref)], 'by hand')); },
    /** Answer one request: { status, body }. `path` with its query, from the repository on ('/contents/keys.json?ref=…'). */
    handle(method, path, body = null) {
      gh.log.push(`${method} ${path.split('?')[0]}`);
      const wants = method !== 'GET' && gh.before?.(method, path);
      if (wants) return { status: wants, body: { message: 'as the test asked' } };
      const [p, q = ''] = path.split('?'), query = new URLSearchParams(q);
      return answer(method, p, query, body);
    },
    /** fetch(), for the app's modules in unit tests. */
    async fetch(url, init = {}) {
      if (gh.down) throw new TypeError('Failed to fetch');
      const u = new URL(url), at = `/repos/${name}`, m = init.method ?? 'GET';
      if (!u.pathname.startsWith(at)) throw new Error(`Not this repository: ${url}`);
      const r = gh.handle(m, u.pathname.slice(at.length) + u.search, init.body ? JSON.parse(init.body) : null);
      if (m !== 'GET' && r.status < 300 && gh.lost?.(m, u.pathname.slice(at.length))) throw new TypeError('Failed to fetch');
      return new Response(r.status === 204 ? null : JSON.stringify(r.body), { status: r.status, headers: { 'content-type': 'application/json' } });
    },
  };
  const no = (status, message) => ({ status, body: { message } });
  const treeOf = (sha) => trees.get(sha) ?? trees.get(commits.get(sha)?.tree) ?? null;
  /** A tree's entries at one level, or all (`deep`); sub-trees get a sha of their own, as GitHub's do. */
  function entries(map, deep) {
    const out = new Map();
    for (const [path, sha] of map) {
      const [head, ...rest] = path.split('/');
      if (rest.length) out.set(head, { path: head, type: 'tree', mode: '040000', sha: tree(new Map([...map].filter(([x]) => x.startsWith(`${head}/`)).map(([x, s]) => [x.slice(head.length + 1), s]))) });
      if (deep || !rest.length) out.set(path, { path, type: 'blob', mode: '100644', sha });
    }
    return [...out.values()];
  }
  function answer(method, p, query, body) {
    if (p === '') return { status: 200, body: { default_branch: branch } };
    if (p.startsWith('/git/ref/heads/')) { const r = refs.get(decodeURIComponent(p.slice(15))); return r ? { status: 200, body: { object: { sha: r } } } : no(404, 'Not Found'); }
    if (p === '/git/refs') { const b = body.ref.replace('refs/heads/', ''); if (refs.has(b)) return no(422, 'Reference already exists'); refs.set(b, body.sha); return { status: 201, body: {} }; }
    if (p.startsWith('/git/matching-refs/heads/')) return { status: 200, body: [...refs].filter(([b]) => b.startsWith(p.slice(25))).map(([b, sha]) => ({ ref: `refs/heads/${b}`, object: { sha } })) };
    if (p === '/git/blobs') return { status: 201, body: { sha: blob(body.encoding === 'base64' ? body.content : b64(body.content)) } };
    if (p.startsWith('/git/refs/heads/')) {
      const b = p.slice(16);
      if (method === 'DELETE') return refs.delete(b) ? { status: 204, body: null } : no(422, 'Reference does not exist');
      if (!refs.has(b)) return no(422, 'Reference does not exist');
      if (!body.force && !commits.get(body.sha).parents.includes(refs.get(b))) return no(422, 'Update is not a fast forward');
      refs.set(b, body.sha); return { status: 200, body: {} };
    }
    if (p === '/git/trees') {
      const lost = body.tree.find((e) => e.sha && !blobs.has(e.sha));
      if (lost) return no(422, `tree.sha ${lost.sha} is not a valid blob`);
      const map = new Map(body.base_tree ? trees.get(body.base_tree) : []);
      for (const e of body.tree) if (e.sha === null) map.delete(e.path); else map.set(e.path, e.sha ?? blob(b64(e.content)));
      return { status: 201, body: { sha: tree(map) } };
    }
    if (p.startsWith('/git/trees/')) {
      const map = treeOf(p.slice(11)), all = map && entries(map, query.has('recursive'));
      return map ? { status: 200, body: { tree: query.has('recursive') ? all.slice(0, treeLimit) : all, truncated: query.has('recursive') && all.length > treeLimit } } : no(404, 'Not Found');
    }
    if (p === '/git/commits') return { status: 201, body: { sha: commit(body.tree, body.parents, body.message) } };
    if (p.startsWith('/git/commits/')) return { status: 200, body: { tree: { sha: commits.get(p.slice(13)).tree } } };
    if (p.startsWith('/git/blobs/')) return blobs.has(p.slice(11)) ? { status: 200, body: { content: blobs.get(p.slice(11)).replace(/(.{60})/g, '$1\n'), encoding: 'base64' } } : no(404, 'Not Found');
    const file = decodeURIComponent(p.replace('/contents/', '')), ref = body?.branch ?? query.get('ref') ?? branch;
    if (!refs.has(ref)) return no(404, method === 'GET' ? 'No commit found for the ref' : 'Branch not found');
    const map = filesAt(ref), sha = map.get(file);
    if (method === 'GET') return sha ? { status: 200, body: { sha, content: blobs.get(sha).replace(/(.{60})/g, '$1\n'), encoding: 'base64' } } : no(404, 'Not Found');
    if (sha && !body.sha) return no(422, 'Invalid request. "sha" wasn\'t supplied.');
    if (body.sha && sha !== body.sha) return no(409, `${file} does not match ${body.sha}`);
    if (method === 'DELETE') { const less = new Map(map); less.delete(file); refs.set(ref, commit(tree(less), [refs.get(ref)], body.message)); return { status: 200, body: {} }; }
    const next = new Map(map), made = blob(body.content);
    next.set(file, made); refs.set(ref, commit(tree(next), [refs.get(ref)], body.message));
    return { status: sha ? 200 : 201, body: { content: { sha: made }, commit: { sha: refs.get(ref) } } };
  }
  return gh;
}
