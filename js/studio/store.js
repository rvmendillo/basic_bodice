// The Studio's record store (story 11.0, constitution VII): one encrypted record per entity, versioned, with an
// append-only audit log. Fields are sealed with AES-256-GCM under the key of the record's scope ('studio' for the
// atelier, 'finance' for costs, rates, prices, payments and accounts); the record's id and type are the additional
// data, so a sealed body cannot be moved to another record. Deleting archives (undoable); nothing is ever erased.
// The backend is IndexedDB in the browser (idbBackend) or memory in tests (memoryBackend).

const enc = new TextEncoder(), dec = new TextDecoder();
export const SCOPES = Object.freeze(['studio', 'finance']);
/** Record types and their scope: everything about money is finance (sealed apart, for the roles that see it). */
export const TYPES = Object.freeze({
  client: 'studio', measurement: 'studio', design: 'studio', supplier: 'studio', material: 'studio', order: 'studio',
  stage: 'studio', config: 'studio', fitting: 'studio', qc: 'studio', file: 'studio', campaign: 'studio', inquiry: 'studio',
  batch: 'finance', stock: 'finance', rate: 'finance', costing: 'finance', quotation: 'finance', payment: 'finance',
  expense: 'finance', payable: 'finance', journal: 'finance', setting: 'finance',
});
export const scopeOf = (type) => { const s = TYPES[type]; if (!s) throw new TypeError(`Not a Studio record type: ${type}`); return s; };

const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** A new AES-256-GCM key for a scope (extractable: it is wrapped for each device that may hold it). */
export const newScopeKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);

export async function sealFields(key, rec, fields) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(`${rec.type}:${rec.id}`) }, key, enc.encode(JSON.stringify(fields))));
  return { iv: b64(iv), ct: b64(ct) };
}
export async function openFields(key, rec) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(rec.body.iv), additionalData: enc.encode(`${rec.type}:${rec.id}`) }, key, unb64(rec.body.ct));
  return JSON.parse(dec.decode(pt));
}

/** Records and audit entries in memory (tests, and a store not yet persisted). */
export function memoryBackend() {
  const recs = new Map(), audit = [];
  return {
    get: async (id) => recs.get(id) ?? null,
    put: async (rec) => { recs.set(rec.id, structuredClone(rec)); },
    all: async () => [...recs.values()].map((r) => structuredClone(r)),
    log: async (e) => { audit.push(structuredClone(e)); },
    audit: async () => audit.map((e) => structuredClone(e)),
  };
}

/** Records and audit entries in IndexedDB (`bodice-studio-data`). */
export function idbBackend(name = 'bodice-studio-data', idb = globalThis.indexedDB) {
  const open = () => new Promise((ok, no) => {
    const r = idb.open(name, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id' }); r.result.createObjectStore('audit', { autoIncrement: true }); };
    r.onsuccess = r.onerror = () => (r.error ? no(r.error) : ok(r.result));
  });
  const run = async (store, mode, fn) => {
    const db = await open();
    try {
      return await new Promise((ok, no) => { const t = db.transaction(store, mode), q = fn(t.objectStore(store)); t.oncomplete = t.onerror = () => (t.error ? no(t.error) : ok(q?.result)); });
    } finally { db.close(); }
  };
  return {
    get: async (id) => (await run('records', 'readonly', (s) => s.get(id))) ?? null,
    put: (rec) => run('records', 'readwrite', (s) => s.put(rec)),
    all: () => run('records', 'readonly', (s) => s.getAll()),
    log: (e) => run('audit', 'readwrite', (s) => s.add(e)),
    audit: () => run('audit', 'readonly', (s) => s.getAll()),
  };
}

const newId = () => crypto.randomUUID();
const later = (a, b) => b == null || String(a) > String(b); // clocks compare as text (hlc strings are zero-padded)
const shown = ({ _hlc, ...fields }) => fields; // eslint-disable-line no-unused-vars -- each field's clock stays inside the sealed body
/**
 * The store: keys { studio, finance? } (a role without finance access has no finance key: those records stay sealed),
 * the user making changes, a clock (hlcClock() from sync.js, or Date.now for one device). `onWrite(change)` hears
 * every local change for sync (sync.js merge's shape); `applyRemote(change)` takes another device's, field by field,
 * the later clock winning, and is not heard again. Each field's clock is kept sealed in the record (`_hlc`).
 */
export function openStore({ backend = memoryBackend(), keys, user = 'owner', device = 'this', clock = () => Date.now(), onWrite = null } = {}) {
  const keyFor = (type) => { const k = keys?.[scopeOf(type)]; if (!k) throw new Error(`This role cannot see ${type} records.`); return k; };
  const stamp = () => ({ at: new Date().toISOString(), hlc: clock(), user, device });
  async function write(type, id, fields, base, action, t = stamp()) {
    const k = keyFor(type);
    const rec = { id, type, scope: scopeOf(type), v: (base?.v ?? 0) + 1, hlc: t.hlc, created: base?.created ?? t.at, updated: t.at, archived: base?.archived ?? false };
    if (action === 'archive') rec.archived = true;
    if (action === 'restore') rec.archived = false;
    if (action === 'sync') rec.archived = !!fields._archived;
    const { _archived, ...kept } = fields; // eslint-disable-line no-unused-vars
    rec.body = await sealFields(k, rec, kept);
    await backend.put(rec);
    await backend.log({ ...t, action, type, id, v: rec.v }); // who, when, what (never the fields themselves)
    return { ...shown(kept), id, type, v: rec.v, archived: rec.archived };
  }
  const stampFields = (fields, keys, hlc, old = {}) => ({ ...fields, _hlc: { ...old, ...Object.fromEntries(keys.map((x) => [x, hlc])) } });
  const tell = (change) => onWrite?.(change);
  async function setArchived(id, on) {
    const base = await backend.get(id);
    if (!base) throw new Error(`No record ${id}.`);
    const cur = await openFields(keyFor(base.type), base), t = stamp(), out = await write(base.type, id, stampFields(cur, ['$archived'], t.hlc, cur._hlc), base, on ? 'archive' : 'restore', t);
    await tell({ kind: on ? 'archive' : 'restore', id, type: base.type, hlc: t.hlc });
    return out;
  }
  return {
    /** Create a record; returns it with its id. */
    async create(type, { id = newId(), ...fields }) {
      const t = stamp(), out = await write(type, id, stampFields(fields, Object.keys(fields), t.hlc), null, 'create', t);
      await tell({ kind: 'set', id, type, fields, hlc: t.hlc });
      return out;
    },
    /** Change fields (a new version; the earlier version stays in the audit, the record keeps its history id). */
    async update(id, patch) {
      const base = await backend.get(id);
      if (!base) throw new Error(`No record ${id}.`);
      const cur = await openFields(keyFor(base.type), base), t = stamp();
      const out = await write(base.type, id, stampFields({ ...cur, ...patch }, Object.keys(patch), t.hlc, cur._hlc), base, 'update', t);
      await tell({ kind: 'set', id, type: base.type, fields: patch, hlc: t.hlc });
      return out;
    },
    /** Read one record (null when missing or not visible to this role). */
    async get(id) {
      const r = await backend.get(id);
      if (!r || !keys?.[r.scope]) return null;
      return { id: r.id, type: r.type, v: r.v, archived: r.archived, created: r.created, updated: r.updated, ...shown(await openFields(keys[r.scope], r)) };
    },
    /** All visible records of a type (archived ones only when asked). */
    async list(type, { archived = false } = {}) {
      const out = [];
      for (const r of await backend.all()) {
        if (r.type !== type || (r.archived && !archived) || !keys?.[r.scope]) continue;
        out.push({ id: r.id, type: r.type, v: r.v, archived: r.archived, created: r.created, updated: r.updated, ...shown(await openFields(keys[r.scope], r)) });
      }
      return out.sort((a, b) => String(a.created).localeCompare(String(b.created)));
    },
    /** Delete = archive (kept, with its history; Undo restores it). */
    archive: (id) => setArchived(id, true),
    restore: (id) => setArchived(id, false),
    /**
     * Another device's change (sync.js shape): each field taken only when its clock is later than this device's, so
     * the same change twice, or changes in any order, end the same. Returns false when this role holds no key for it.
     */
    async applyRemote(c) {
      if (!keys?.[scopeOf(c.type)]) return false;
      const base = await backend.get(c.id), cur = base ? await openFields(keyFor(c.type), base) : {}, clocks = { ...(cur._hlc ?? {}) };
      const next = { ...cur, _archived: base?.archived ?? false };
      if (c.kind === 'set') for (const [f, v] of Object.entries(c.fields)) { if (later(c.hlc, clocks[f])) { next[f] = v; clocks[f] = c.hlc; } }
      else if (later(c.hlc, clocks.$archived)) { next._archived = c.kind === 'archive'; clocks.$archived = c.hlc; }
      next._hlc = clocks;
      await write(c.type, c.id, next, base, 'sync', { at: new Date().toISOString(), hlc: c.hlc, user: 'sync', device: 'sync' });
      return true;
    },
    /** Every record sealed as it is (for a backup: it stays encrypted). */
    sealed: () => backend.all(),
    audit: () => backend.audit(),
    backend,
  };
}
