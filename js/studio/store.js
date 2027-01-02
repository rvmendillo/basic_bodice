// The Studio's record store (story 11.0, constitution VII): one encrypted record per entity, versioned, with an
// append-only audit log. Fields are sealed with AES-256-GCM under the key of the record's scope ('studio' for the
// atelier, 'finance' for costs, rates, prices, payments and accounts); the record's id and type are the additional
// data, so a sealed body cannot be moved to another record. Deleting archives (undoable); nothing is ever erased.
// Each field keeps the clock of its last change (`_hlc`, sealed with it), so two devices' records merge field by field.
// A change not yet sent is marked on its record, in the same write: closing the app at any moment loses nothing.
// The backend is IndexedDB in the browser (idbBackend) or memory in tests (memoryBackend).

const enc = new TextEncoder(), dec = new TextDecoder();
export const SCOPES = Object.freeze(['studio', 'finance']);
/** Record types and their scope: everything about money is finance (sealed apart, for the roles that see it). */
export const TYPES = Object.freeze({
  client: 'studio', measurement: 'studio', design: 'studio', supplier: 'studio', material: 'studio', order: 'studio',
  stage: 'studio', config: 'studio', fitting: 'studio', qc: 'studio', file: 'studio', campaign: 'studio', inquiry: 'studio', post: 'studio',
  batch: 'finance', stock: 'finance', rate: 'finance', costing: 'finance', quotation: 'finance', version: 'finance', payment: 'finance',
  expense: 'finance', payable: 'finance', journal: 'finance', setting: 'finance', document: 'finance',
});
/**
 * What a record of each type has from the moment it is made. One without it is a change that came here before the record itself
 * (a sync cut short, or a file this device cannot open yet): it is kept, and shown once the rest has arrived.
 */
const MADE_WITH = Object.freeze({ client: ['name'], measurement: ['client', 'values'], design: ['name'], supplier: ['name'], material: ['name', 'unit'], order: ['number'], fitting: ['date'], qc: ['items'], inquiry: ['name'], campaign: ['name'], post: ['text'],
  quotation: ['versions'], stock: ['kind'], costing: ['kind'], payment: ['amount'], expense: ['amount'], payable: ['kind'], journal: ['lines'] });
const arrived = (type, rec) => (MADE_WITH[type] ?? []).every((k) => rec[k] !== undefined);
export const scopeOf = (type) => { const s = TYPES[type]; if (!s) throw new TypeError(`Not a Studio record type: ${type}`); return s; };

export const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
export const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** A new AES-256-GCM key for a scope (extractable: it is wrapped for each device that may hold it). */
export const newScopeKey = () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
/** `value` sealed as JSON under `key`, for one use only (`aad`): { iv, ct }. */
export async function sealJSON(key, aad, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return { iv: b64(iv), ct: b64(new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(aad) }, key, enc.encode(JSON.stringify(value))))) };
}
export async function openJSON(key, aad, { iv, ct }) {
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv), additionalData: enc.encode(aad) }, key, unb64(ct))));
}
/**
 * Open what was sealed for a scope. `keys`: { studio, finance?, old? }: the keys in use, and older ones ({ studio?,
 * finance? } each: from before a device was taken out, or before this one joined). AES-GCM refuses every key but the
 * right one, so each is tried in turn.
 */
export async function openScoped(keys, scope, aad, sealed) {
  let why = new Error('No key opens this.');
  for (const k of [keys?.[scope], ...(keys?.old ?? []).map((o) => o[scope])]) if (k) try { return await openJSON(k, aad, sealed); } catch (e) { why = e; }
  throw why;
}

/** Photos and documents: large, and read one at a time. Their ids say so (since 1.55), so a list never loads them. */
const LARGE = new Set(['file', 'document']), LARGE_ID = 'file-';

/** Records and audit entries in memory (tests, and a store not yet persisted). */
export function memoryBackend() {
  const recs = new Map(), audit = [];
  return {
    get: async (id) => structuredClone(recs.get(id) ?? null),
    put: async (rec, was) => { if (was !== undefined && (recs.get(rec.id)?.v ?? 0) !== was) return false; recs.set(rec.id, structuredClone(rec)); return true; },
    all: async ({ large = true } = {}) => [...recs.values()].filter((r) => large || !r.id.startsWith(LARGE_ID)).map((r) => structuredClone(r)),
    log: async (e) => { audit.push(structuredClone(e)); },
    audit: async () => audit.map((e) => structuredClone(e)),
  };
}

/**
 * Records and audit entries in IndexedDB (`bodice-studio-data`). `put(rec, was)` writes only over version `was` (0: no
 * record yet), in one transaction, and says whether it did: two tabs, or a save during a sync, never undo each other.
 * `all({ large: false })` leaves the photos and documents where they are.
 */
export function idbBackend(name = 'bodice-studio-data', idb = globalThis.indexedDB) {
  const full = (e) => (e.name === 'QuotaExceededError' ? new Error('This device is full, so this was not saved. Make room on it, then try again.') : e);
  const open = () => new Promise((ok, no) => {
    const r = idb.open(name, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id' }); r.result.createObjectStore('audit', { autoIncrement: true }); };
    r.onsuccess = r.onerror = () => (r.error ? no(r.error) : ok(r.result));
  });
  const run = async (store, mode, fn) => {
    const db = await open();
    try {
      return await new Promise((ok, no) => { const t = db.transaction(store, mode), out = fn(t.objectStore(store)); t.oncomplete = t.onerror = t.onabort = () => (t.error ? no(full(t.error)) : ok(out.result)); });
    } finally { db.close(); }
  };
  return {
    get: async (id) => (await run('records', 'readonly', (s) => s.get(id))) ?? null,
    put: (rec, was) => run('records', 'readwrite', (s) => {
      const done = { result: true }, q = s.get(rec.id);
      q.onsuccess = () => { done.result = was === undefined || (q.result?.v ?? 0) === was; if (done.result) s.put(rec); };
      return done;
    }),
    all: ({ large = true } = {}) => run('records', 'readonly', (s) => {
      if (large) return s.getAll();
      const before = s.getAll(IDBKeyRange.upperBound(LARGE_ID, true)), after = s.getAll(IDBKeyRange.lowerBound(`${LARGE_ID}\uffff`));
      return { get result() { return [...before.result, ...after.result]; } };
    }),
    log: (e) => run('audit', 'readwrite', (s) => s.add(e)),
    audit: () => run('audit', 'readonly', (s) => s.getAll()),
  };
}

/** Freeze a value with all that is in it. */
const fixed = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(fixed); Object.freeze(v); } };
const newId = (type) => `${LARGE.has(type) ? LARGE_ID : ''}${crypto.randomUUID()}`;
const ARCHIVED = '$archived'; // the clock of the archived flag, among the fields' clocks
const later = (a, b) => b == null || String(a) > String(b); // clocks compare as text (hlc strings are zero-padded)
const newest = (clocks) => Object.values(clocks).reduce((a, b) => (later(b, a) ? b : a), '');
const shown = ({ _hlc, ...fields }) => fields; // eslint-disable-line no-unused-vars -- each field's clock stays inside the sealed body
const recAad = (r) => `${r.type}:${r.id}`;
const isoOf = (hlc) => { const ms = Number(String(hlc).split('-')[0]); return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : new Date().toISOString(); };
/**
 * The store: `keys` { studio, finance?, old? } (a role without finance access has no finance key: those records stay
 * sealed), the user making changes, a clock (hlcClock() from sync.js, or Date.now for one device). `onWrite()` hears
 * that something changed here (a sync can follow).
 */
export function openStore({ backend = memoryBackend(), keys, user = 'owner', device = 'this', clock = () => Date.now(), onWrite = null } = {}) {
  const mine = `-${device}`;
  const sees = (scope) => !!keys?.[scope];
  const need = (type) => { if (!sees(scopeOf(type))) throw new Error(`This role cannot see ${type} records.`); return keys[scopeOf(type)]; };
  const fieldsOf = (r) => openScoped(keys, r.scope, recAad(r), r.body);
  /** The clocks of a record's fields (a record from before clocks were kept: its own). */
  const clocksOf = (r, f) => f._hlc ?? Object.fromEntries(Object.keys(f).map((k) => [k, r.hlc]));
  /**
   * Write one record: `make(base, fields)` gives { fields, clocks, archived?, created?, wait }, or null for no change. Read
   * and written again when someone else wrote it meanwhile.
   */
  async function put(id, type, action, by, make) {
    for (;;) {
      const base = await backend.get(id);
      if (!base && !type) throw new Error(`No record ${id}.`);
      const key = need(base?.type ?? type), cur = base ? await fieldsOf(base) : {};
      const next = await make(base, cur);
      if (!next) return null;
      const t = base?.type ?? type, now = new Date().toISOString();
      const rec = { id, type: t, scope: scopeOf(t), v: (base?.v ?? 0) + 1, hlc: String(newest(next.clocks)), created: next.created ?? base?.created ?? now, updated: now,
        archived: next.archived ?? base?.archived ?? false, wait: base?.wait === 'all' ? 'all' : next.wait || base?.wait || false, ...(base?.sent ? { sent: base.sent } : {}) };
      rec.body = await sealJSON(key, recAad(rec), { ...next.fields, _hlc: next.clocks });
      if (!(await backend.put(rec, base?.v ?? 0))) continue;
      await backend.log({ at: now, hlc: rec.hlc, ...by, action, type: t, id, v: rec.v }); // who, when, what (never the fields themselves)
      return { ...shown(next.fields), id, type: t, v: rec.v, archived: rec.archived };
    }
  }
  const byMe = { user, device };
  async function change(id, action, patch, archived) {
    const out = await put(id, null, action, byMe, (base, cur) => {
      const hlc = String(clock()), old = clocksOf(base, cur);
      return { fields: { ...shown(cur), ...patch }, clocks: { ...old, ...Object.fromEntries(Object.keys(patch).map((k) => [k, hlc])), ...(archived === undefined ? {} : { [ARCHIVED]: hlc }) }, archived, wait: true };
    });
    onWrite?.();
    return out;
  }
  const opened = new Map(); // what was opened, by record: a sealed body has its own iv, so the same iv is the same content (frozen: every reader gets this one)
  const full = async (r) => {
    const kept = opened.get(r.id);
    if (kept?.iv === r.body.iv) return { ...kept.rec };
    const rec = { id: r.id, type: r.type, v: r.v, archived: r.archived, created: r.created, updated: r.updated, ...shown(await fieldsOf(r)) };
    if (LARGE.has(r.type)) return rec;
    for (const v of Object.values(rec)) fixed(v);
    opened.set(r.id, { iv: r.body.iv, rec });
    return { ...rec };
  };
  const store = {
    /** Create a record; returns it with its id. */
    async create(type, { id = newId(type), ...fields }) {
      need(type);
      const out = await put(id, type, 'create', byMe, (base) => {
        if (base) throw new Error(`There is a record ${id} already.`);
        const hlc = String(clock()); return { fields, clocks: Object.fromEntries(Object.keys(fields).map((k) => [k, hlc])), wait: true };
      });
      onWrite?.();
      return out;
    },
    /** Change fields (a new version; what changed when stays in the audit). */
    update: (id, patch) => change(id, 'update', patch),
    /** Change record `id`, or make it when there is none yet (a setting has the same id on every device). */
    save: async (type, id, patch) => ((await backend.get(id)) ? store.update(id, patch) : store.create(type, { id, ...patch })),
    /** Delete = archive (kept, with its history; Undo restores it). `patch`: changed in the same write (why it was cancelled). */
    archive: (id, patch = {}) => change(id, 'archive', patch, true),
    restore: (id, patch = {}) => change(id, 'restore', patch, false),
    /** Read one record (null when missing or not visible to this role). */
    async get(id) { const r = await backend.get(id); return r && sees(r.scope) ? full(r) : null; },
    /**
     * All visible records of several types, read at once: { type: [records, oldest first] } (archived ones only when asked;
     * none for a type this role cannot see). One no key opens is left out (`unreadable`), and one that has not wholly arrived.
     */
    async lists(types, { archived = false } = {}) {
      const out = Object.fromEntries(types.map((t) => [t, []]));
      for (const r of await backend.all({ large: types.some((t) => LARGE.has(t)) })) {
        if (!Object.hasOwn(out, r.type) || (r.archived && !archived) || !sees(r.scope)) continue;
        try { const rec = await full(r); if (arrived(r.type, rec)) out[r.type].push(rec); store.unreadable.delete(r.id); } catch { store.unreadable.add(r.id); }
      }
      for (const l of Object.values(out)) l.sort((a, b) => String(a.created).localeCompare(String(b.created)));
      return out;
    },
    /** All visible records of one type, the same way. */
    list: async (type, how) => (await store.lists([type], how))[type],
    unreadable: new Set(),
    finance: sees('finance'), // whether this role holds the money key

    // ---------- between devices (link.js) ----------
    /**
     * Another device's change, or a backup's: { kind: 'set', id, type, fields, hlc, hlcs?, archived?, at? } or { kind:
     * 'archive' | 'restore', id, type, hlc }. Each field is taken only when its clock (`hlcs`, or the change's own) is later
     * than the one here, so the same change twice, or changes in any order, end the same. `resend`: other devices may not have
     * it (a restored backup). Returns whether anything here changed; null when this role holds no key for it.
     */
    async applyRemote(c, { resend = false } = {}) {
      if (!sees(scopeOf(c.type))) return null;
      const done = await put(c.id, c.type, 'sync', { user: 'sync', device: 'sync' }, (base, cur) => {
        const clocks = base ? { ...clocksOf(base, cur) } : {}, fields = shown(cur), at = c.at ?? isoOf(c.hlc);
        let archived = base?.archived ?? false, took = !base;
        const take = (f, v) => { const h = c.hlcs?.[f] ?? c.hlc; if (!later(h, clocks[f])) return; clocks[f] = h; took = true; if (f === ARCHIVED) archived = v; else fields[f] = v; };
        for (const [f, v] of Object.entries(c.fields ?? {})) take(f, v);
        if (c.kind !== 'set') take(ARCHIVED, c.kind === 'archive');
        else if (c.archived !== undefined) take(ARCHIVED, c.archived);
        const created = base && base.created <= at ? base.created : at; // when it was made, wherever that was
        return took || created !== base.created ? { fields, clocks, archived, created, wait: resend ? 'all' : false } : null;
      });
      return !!done;
    },
    /** How many records hold a change that has not been sent. */
    waiting: async () => (await backend.all()).filter((r) => r.wait && sees(r.scope)).length,
    /** Send every record again, with the clocks its fields have (a device that joins; a restored backup): nothing newer elsewhere is replaced. */
    async resendAll() { for (const r of await backend.all()) if (r.wait !== 'all') await backend.put({ ...r, wait: 'all' }, r.v); },
    /**
     * What waits to be sent: [{ change, scope, mark }]. A record's own new changes, or all of it (resendAll). `everything`:
     * all this device ever wrote, waiting or not (to put its many small files into one).
     */
    async pending({ everything = false } = {}) {
      const out = [];
      for (const r of await backend.all()) {
        if (!(r.wait || everything) || !sees(r.scope)) continue;
        let f;
        try { f = await fieldsOf(r); } catch { store.unreadable.add(r.id); continue; }
        const clocks = clocksOf(r, f), all = r.wait === 'all' && !everything;
        const has = Object.keys(clocks).filter((k) => all || (String(clocks[k]).endsWith(mine) && (everything || later(clocks[k], r.sent))));
        const hlcs = Object.fromEntries(has.map((k) => [k, clocks[k]])), hlc = newest(hlcs), fields = Object.fromEntries(has.filter((k) => k !== ARCHIVED).map((k) => [k, f[k]]));
        out.push({ scope: r.scope, mark: { id: r.id, v: r.v, sent: hlc }, change: has.length ? { kind: 'set', id: r.id, type: r.type, fields, hlc, hlcs, at: r.created, ...(ARCHIVED in hlcs ? { archived: r.archived } : {}) } : null });
      }
      return out;
    },
    /** These were sent (pending()'s marks): they no longer wait, unless they changed meanwhile. */
    async sent(marks) {
      for (const m of marks) {
        for (;;) {
          const r = await backend.get(m.id);
          if (await backend.put({ ...r, sent: later(m.sent, r.sent) ? m.sent : r.sent, wait: r.v === m.v ? false : r.wait && true }, r.v)) break;
        }
      }
    },
    /** Every record sealed as it is (for a backup: it stays encrypted). */
    sealed: () => backend.all(),
    /** The latest clock here: this device's next change comes after it. */
    lastClock: async () => (await backend.all()).reduce((a, r) => (later(r.hlc, a) ? r.hlc : a), ''),
    audit: () => backend.audit(),
    backend,
  };
  return store;
}
