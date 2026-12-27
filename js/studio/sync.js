// Studio sync between approved devices (story 11.0 G2, G5; spec studio-data). Through the repository's `studio-data`
// branch: each device writes only its own sealed change files (ops/<device>/<seq>.json), so two devices never write
// the same file and pushes never conflict. Records merge field by field, the latest change winning by a hybrid
// logical clock (ties: the device id); events (stock moves, payments) merge as a set, each applied once by its id.
// Nothing is assumed to run in the background: sync runs on open, on return to the app, and on "Sync now".

/** A hybrid logical clock: "<ms>-<counter>-<device>", ordered as text when ms are zero-padded. */
export function hlcClock(device, now = () => Date.now()) {
  let last = 0, n = 0;
  const tick = (seen = 0) => {
    const t = Math.max(now(), last, seen);
    n = t === last ? n + 1 : 0; last = t;
    return `${String(t).padStart(15, '0')}-${String(n).padStart(6, '0')}-${device}`;
  };
  tick.see = (h) => { const t = Number(String(h).split('-')[0]); if (t > last) { last = t; n = 0; } };
  return tick;
}
export const hlcMs = (h) => Number(String(h).split('-')[0]);

/**
 * Merge changes into a state: { records: { id: { type, fields: { k: { v, hlc } }, archived: { v, hlc } } }, events: { id: event } }.
 * A change: { kind: 'set', id, type, fields: { k: v }, hlc } | { kind: 'archive' | 'restore', id, hlc } | { kind: 'event', event }.
 * Applying the same change twice, or changes in any order, gives the same state.
 */
export function merge(state, changes) {
  const out = { records: { ...state.records }, events: { ...state.events } };
  for (const c of changes) {
    if (c.kind === 'event') { if (!c.event?.id) throw new TypeError('An event needs an id.'); if (!out.events[c.event.id]) out.events[c.event.id] = c.event; continue; }
    if (!c.id || !c.hlc) throw new TypeError('A change needs an id and a clock.');
    const r = out.records[c.id] ? { ...out.records[c.id], fields: { ...out.records[c.id].fields } } : { type: c.type, fields: {}, archived: { v: false, hlc: '' } };
    if (c.kind === 'set') {
      for (const [k, v] of Object.entries(c.fields ?? {})) if (!r.fields[k] || c.hlc > r.fields[k].hlc) r.fields[k] = { v, hlc: c.hlc };
      r.type = r.type ?? c.type;
    } else if (c.kind === 'archive' || c.kind === 'restore') {
      if (c.hlc > r.archived.hlc) r.archived = { v: c.kind === 'archive', hlc: c.hlc };
    } else throw new TypeError(`Not a change: ${c.kind}`);
    out.records[c.id] = r;
  }
  return out;
}
/** A merged record as plain fields. */
export const view = (r) => ({ ...Object.fromEntries(Object.entries(r.fields).map(([k, x]) => [k, x.v])), type: r.type, archived: r.archived.v });

/**
 * The repository side, through the app's GitHub token: a device's own files, and everyone else's since last time.
 * `seal(text)` and `open(text)` seal and open a change file (the studio scope key; finance changes go under its key).
 */
export function remote({ token, repo, fetchFn = globalThis.fetch?.bind(globalThis), branch = 'studio-data' }) {
  const api = async (path, init = {}) => fetchFn(`https://api.github.com/repos/${repo.owner}/${repo.repo}${path}`, { ...init, cache: 'no-store', headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
  const okJson = async (r, what) => { if (!r.ok) throw new Error(`Sync: ${what} failed (GitHub ${r.status}).`); return r.json(); };
  return {
    async ensureBranch() {
      const r = await api(`/git/ref/heads/${branch}`);
      if (r.ok) return;
      if (r.status !== 404) await okJson(r, 'reading the sync branch');
      const info = await okJson(await api(''), 'reading the repository'), head = await okJson(await api(`/git/ref/heads/${encodeURIComponent(info.default_branch)}`), 'reading the default branch');
      await okJson(await api('/git/refs', { method: 'POST', body: JSON.stringify({ ref: `refs/heads/${branch}`, sha: head.object.sha }) }), 'making the sync branch');
    },
    /** Write this device's next change file (never written by another device: no conflict). */
    async push(device, seq, text) {
      await okJson(await api(`/contents/ops/${device}/${String(seq).padStart(8, '0')}.json`, { method: 'PUT', body: JSON.stringify({ message: `Studio: changes ${device} ${seq}`, content: btoa(text), branch }) }), 'sending changes');
    },
    /** A JSON file on the sync branch (the keys file): { json, sha }, or null when there is none yet. */
    async getJSON(path) {
      const r = await api(`/contents/${path}?ref=${branch}`);
      if (r.status === 404) return null;
      const f = await okJson(r, `reading ${path}`);
      return { json: JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(f.content.replace(/\s/g, '')), (c) => c.charCodeAt(0)))), sha: f.sha };
    },
    /** Write a JSON file on the sync branch; `sha` the version read (refused if someone changed it since). */
    async putJSON(path, json, sha, message) {
      const bytes = new TextEncoder().encode(JSON.stringify(json, null, 1)); let bin = '';
      for (const b of bytes) bin += String.fromCharCode(b);
      await okJson(await api(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: btoa(bin), branch, ...(sha ? { sha } : {}) }) }), `saving ${path}`);
    },
    /** Every device's files after the ones already seen: [{ device, seq, text }]. `seen`: { device: lastSeq }. */
    async pull(seen = {}) {
      const top = await api(`/contents/ops?ref=${branch}`);
      if (top.status === 404) return [];
      const out = [];
      for (const d of (await okJson(top, 'listing changes')).filter((x) => x.type === 'dir')) {
        const files = await okJson(await api(`/contents/ops/${d.name}?ref=${branch}`), 'listing a device\'s changes');
        for (const f of files.sort((a, b) => a.name.localeCompare(b.name))) {
          const seq = Number(f.name.replace('.json', ''));
          if (seq <= (seen[d.name] ?? 0)) continue;
          const blob = await okJson(await api(`/git/blobs/${f.sha}`), 'fetching changes');
          out.push({ device: d.name, seq, text: atob(blob.content.replace(/\s/g, '')) });
        }
      }
      return out;
    },
  };
}

/**
 * One sync round: push what is waiting here, pull the others, merge. `outbox`: [{ seq, changes }] not yet sent.
 * Returns { state, seen, sent } — what was sent leaves the outbox ("Saved on this device" → "Synced").
 */
export async function syncOnce({ state, seen = {}, outbox = [], device, rem, seal, open }) {
  await rem.ensureBranch();
  const sent = [];
  for (const o of outbox) { await rem.push(device, o.seq, await seal(JSON.stringify(o.changes))); sent.push(o.seq); }
  let next = state;
  const now = { ...seen };
  for (const f of await rem.pull(seen)) {
    if (f.device === device) { now[device] = Math.max(now[device] ?? 0, f.seq); continue; } // our own, already merged
    next = merge(next, JSON.parse(await open(f.text)));
    now[f.device] = Math.max(now[f.device] ?? 0, f.seq);
  }
  return { state: next, seen: now, sent };
}
