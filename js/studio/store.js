// The Studio's record store (story 11.0, 11.4; constitution VII): one encrypted record per entity, versioned. Fields are
// sealed under the key of the record's scope (seal.js); the record's id and type are the additional data, so a sealed body
// cannot be moved to another record. Each field keeps the clock of its last change (`_hlc`, sealed with it), so two devices'
// records merge field by field. A change not yet sent is marked on its record, in the same write: closing the app at any
// moment loses nothing. What a person does is written down in the audit log (audit.js) in that same write too: both are
// there, or neither. A deleted record stays, sealed, out of everything that is shown or counted, and can be brought back.
// The backend is IndexedDB in the browser (idbBackend) or memory in tests (memoryBackend).
import { SCOPES, sealJSON, openScoped } from './seal.js';
import { entriesAfter, openEntry, logKey, changesOf } from './audit.js';
import { kindOf, titleOf } from './words.js';
export { SCOPES, b64, unb64, newScopeKey, sealJSON, openJSON, openScoped } from './seal.js';

/** Record types and their scope: everything about money is finance (sealed apart, for the roles that see it). */
export const TYPES = Object.freeze({
  client: 'studio', measurement: 'studio', design: 'studio', supplier: 'studio', material: 'studio', order: 'studio',
  stage: 'studio', config: 'studio', fitting: 'studio', qc: 'studio', file: 'studio', campaign: 'studio', inquiry: 'studio', post: 'studio',
  batch: 'finance', stock: 'finance', rate: 'finance', costing: 'finance', quotation: 'finance', version: 'finance', payment: 'finance',
  expense: 'finance', payable: 'finance', journal: 'finance', setting: 'finance', document: 'finance', recurring: 'finance', reconcile: 'finance',
});
/**
 * What a record of each type has from the moment it is made. One without it is a change that came here before the record itself
 * (a sync cut short, or a file this device cannot open yet): it is kept, and shown once the rest has arrived.
 */
const MADE_WITH = Object.freeze({ client: ['name'], measurement: ['client', 'values'], design: ['name'], supplier: ['name'], material: ['name', 'unit'], order: ['number'], fitting: ['date'], qc: ['items'], inquiry: ['name'], campaign: ['name'], post: ['text'],
  quotation: ['versions'], stock: ['kind'], costing: ['kind'], payment: ['amount'], expense: ['amount'], payable: ['kind'], journal: ['lines'], recurring: ['from', 'every'], reconcile: ['account', 'ticked'] });
const arrived = (type, rec) => (MADE_WITH[type] ?? []).every((k) => rec[k] !== undefined);
export const scopeOf = (type) => { const s = TYPES[type]; if (!s) throw new TypeError(`Not a Studio record type: ${type}`); return s; };

/** Photos and documents: large, and read one at a time. Their ids say so (since 1.55), so a list never loads them. */
const LARGE = new Set(['file', 'document']), LARGE_ID = 'file-';

/** Records and log entries in memory (tests, and a store not yet persisted). `before`: a log as it was kept before 1.56.0. */
export function memoryBackend({ before = [] } = {}) {
  const recs = new Map(), log = new Map(), copy = (x) => structuredClone(x), chain = (d) => [...log.values()].filter((e) => e.d === d).sort((a, b) => a.n - b.n), last = (d) => chain(d).at(-1) ?? null;
  const put = (e) => log.set(logKey(e.d, e.n), copy(e));
  return {
    get: async (id) => copy(recs.get(id) ?? null),
    write: async (list, said = null) => {
      if (list.some(([r, was]) => was !== undefined && (recs.get(r.id)?.v ?? 0) !== was) || (said && last(said.entries[0].d)?.ct !== said.last?.ct)) return false;
      for (const [r] of list) recs.set(r.id, copy(r));
      for (const e of said?.entries ?? []) put(e);
      return true;
    },
    all: async ({ large = true } = {}) => [...recs.values()].filter((r) => large || !r.id.startsWith(LARGE_ID)).map(copy),
    large: async () => [...recs.keys()].filter((id) => id.startsWith(LARGE_ID)),
    last: async (d) => copy(last(d)),
    entries: async (d, from = 1, to = Infinity) => (d ? chain(d).filter((e) => e.n >= from && e.n <= to) : [...log.values()]).map(copy),
    numbers: async () => [...log.values()].map(({ d, n }) => [d, n]),
    keep: async (entries) => entries.forEach(put),
    rechain: async (d, end, from, entries) => {
      if (last(d)?.ct !== end?.ct) return false;
      for (const e of chain(d)) if (e.n >= from) log.delete(logKey(d, e.n));
      entries.forEach(put);
      return true;
    },
    before: async () => copy(before),
  };
}

/**
 * Records and log entries in IndexedDB (`bodice-studio-data`). `all({ large: false })` leaves the photos and documents where
 * they are. An entry is kept under its device and number; what was logged before 1.56.0 lies in the same store under plain
 * numbers, and stays there.
 */
export function idbBackend(name = 'bodice-studio-data', idb = globalThis.indexedDB) {
  const full = (e) => (e.name === 'QuotaExceededError' ? new Error('This device is full, so this was not saved. Make room on it, then try again.') : e);
  const open = () => new Promise((ok, no) => {
    const r = idb.open(name, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('records', { keyPath: 'id' }); r.result.createObjectStore('audit', { autoIncrement: true }); };
    r.onsuccess = r.onerror = () => (r.error ? no(r.error) : ok(r.result));
  });
  const run = async (stores, mode, fn) => {
    const db = await open();
    try {
      return await new Promise((ok, no) => { const t = db.transaction(stores, mode), out = fn(...stores.map((s) => t.objectStore(s))); t.oncomplete = t.onerror = t.onabort = () => (t.error ? no(full(t.error)) : ok(out.result)); });
    } finally { db.close(); }
  };
  const chain = (d, from = 1, to = null) => IDBKeyRange.bound(logKey(d, from), to === null ? `${d}/\uffff` : logKey(d, to)), put = (log, e) => log.put(e, logKey(e.d, e.n));
  /** Ask all of `asks` ([a request, whether its answer is as it must be]), then, if they are, `then()`. */
  const when = (asks, then) => {
    const done = { result: true };
    let left = asks.length;
    for (const [q, right] of asks) q.onsuccess = () => { done.result &&= right(q.result); left--; if (!left && done.result) then(); };
    return done;
  };
  const stillLast = (log, d, end) => [log.openCursor(chain(d), 'prev'), (c) => (c?.value.ct ?? '') === (end?.ct ?? '')];
  return {
    get: async (id) => (await run(['records'], 'readonly', (s) => s.get(id))) ?? null,
    /**
     * Write records, [[record, the version that is there now (0: none yet; undefined: whatever it is)]], and the log entries
     * that go with them, `said` { last: the entry they follow, entries }: all in one transaction, or nothing at all when one of
     * those is no longer so. Returns which. Two tabs, or a save during a sync, never undo each other.
     */
    write: (list, said = null) => run(['records', 'audit'], 'readwrite', (s, log) => when(
      [...list.map(([r, was]) => [s.get(r.id), (x) => was === undefined || (x?.v ?? 0) === was]), ...(said ? [stillLast(log, said.entries[0].d, said.last)] : [])],
      () => { for (const [r] of list) s.put(r); for (const e of said?.entries ?? []) put(log, e); })),
    all: ({ large = true } = {}) => run(['records'], 'readonly', (s) => {
      if (large) return s.getAll();
      const before = s.getAll(IDBKeyRange.upperBound(LARGE_ID, true)), after = s.getAll(IDBKeyRange.lowerBound(`${LARGE_ID}\uffff`));
      return { get result() { return [...before.result, ...after.result]; } };
    }),
    /** The ids of the photos and documents that `all({ large: false })` leaves where they are. */
    large: () => run(['records'], 'readonly', (s) => s.getAllKeys(IDBKeyRange.bound(LARGE_ID, `${LARGE_ID}\uffff`))),
    /** The last entry of device `d`'s chain, or null. */
    last: (d) => run(['audit'], 'readonly', (log) => { const q = log.openCursor(chain(d), 'prev'); return { get result() { return q.result?.value ?? null; } }; }),
    /** The entries: of every device, or of device `d` from number `from` to `to`, in order. */
    entries: (d, from = 1, to = null) => run(['audit'], 'readonly', (log) => log.getAll(d ? chain(d, from, to) : IDBKeyRange.lowerBound(''))),
    /** Which entries are here: [[device, number]]. */
    numbers: async () => (await run(['audit'], 'readonly', (log) => log.getAllKeys(IDBKeyRange.lowerBound('')))).map((k) => { const i = k.lastIndexOf('/'); return [k.slice(0, i), Number(k.slice(i + 1))]; }),
    /** Keep entries as they are (from another device, or a backup). */
    keep: (entries) => run(['audit'], 'readwrite', (log) => { for (const e of entries) put(log, e); return {}; }),
    /** Put `entries` in the place of device `d`'s from number `from` on, if `end` is still the last one. Returns whether it did. */
    rechain: (d, end, from, entries) => run(['audit'], 'readwrite', (log) => when([stillLast(log, d, end)], () => { log.delete(chain(d, from)); for (const e of entries) put(log, e); })),
    /** What was logged before 1.56.0: [{ at, hlc, user, device, action, type, id, v }]. */
    before: () => run(['audit'], 'readonly', (log) => log.getAll(IDBKeyRange.upperBound('', true))),
  };
}

/** Freeze a value with all that is in it. */
const fixed = (v) => { if (v && typeof v === 'object') { Object.values(v).forEach(fixed); Object.freeze(v); } };
const newId = (type) => `${LARGE.has(type) ? LARGE_ID : ''}${crypto.randomUUID()}`;
const ARCHIVED = '$archived'; // the clock of the archived flag, among the fields' clocks
const later = (a, b) => b == null || String(a) > String(b); // clocks compare as text (hlc strings are zero-padded)
const newest = (clocks) => Object.values(clocks).reduce((a, b) => (later(b, a) ? b : a), '');
const shown = ({ _hlc, ...fields }) => fields; // eslint-disable-line no-unused-vars -- each field's clock stays inside the sealed body
const PACK = 200; // actions from before 1.56.0 in one entry
const recAad = (r) => `${r.type}:${r.id}`;
const isoOf = (hlc) => { const ms = Number(String(hlc).split('-')[0]); return Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : new Date().toISOString(); };
/** Whether a record was deleted (and not merely put away, or brought back by a device that knows no deleting). */
const isGone = (r, f) => r.archived && !!f.deleted;
/** What is done in the log's words: a record put away with a reason was voided. */
const DONE = { archive: (p) => (p.voided ? 'void' : 'archive'), restore: (p) => ('voided' in p ? 'unvoid' : 'restore') };
/**
 * The store: `keys` { studio, finance?, old? } (a role without finance access has no finance key: those records stay
 * sealed), the user making changes, a clock (hlcClock() from sync.js, or Date.now for one device). `who()`: their name and
 * role, for the log. `onWrite(types)` hears that records of those types changed here (a sync can follow). `guard(changes)` is asked
 * before what a person does is written ([{ id, type, rec }], as each would be): it throws to refuse, or gives what the log keeps with it.
 */
export function openStore({ backend = memoryBackend(), keys, user = 'owner', device = 'this', clock = () => Date.now(), who = () => ({}), onWrite = null, guard = null } = {}) {
  const mine = `-${device}`;
  const sees = (scope) => !!keys?.[scope];
  const need = (type) => { if (!sees(scopeOf(type))) throw new Error(`This role cannot see ${type} records.`); return keys[scopeOf(type)]; };
  const fieldsOf = (r) => openScoped(keys, r.scope, recAad(r), r.body);
  /** The clocks of a record's fields (a record from before clocks were kept: its own). */
  const clocksOf = (r, f) => f._hlc ?? Object.fromEntries(Object.keys(f).map((k) => [k, r.hlc]));
  /**
   * Write records, and for what a person does (`action`) the log, all of it or nothing: `items` [{ id, type, action, more (for
   * the log), make }]. `make(base, fields)` gives { fields, clocks, archived?, created?, wait }, or null for no change. All are
   * read and written again when someone else wrote one meanwhile. Returns each record as it is now, null where nothing changed.
   */
  async function write(items) {
    for (;;) {
      const recs = [], log = [], out = [], done = [], now = new Date().toISOString();
      for (const { id, type, action, more = {}, make } of items) {
        const base = await backend.get(id);
        if (!base && !type) throw new Error(`No record ${id}.`);
        const t = base?.type ?? type, key = need(t), cur = base ? await fieldsOf(base) : {}, next = await make(base, cur);
        if (!next) { out.push(null); continue; }
        const rec = { id, type: t, scope: scopeOf(t), v: (base?.v ?? 0) + 1, hlc: String(newest(next.clocks)), created: next.created ?? base?.created ?? now, updated: now,
          archived: next.archived ?? base?.archived ?? false, wait: base?.wait === 'all' ? 'all' : next.wait || base?.wait || false, ...(base?.sent ? { sent: base.sent } : {}) };
        rec.body = await sealJSON(key, recAad(rec), { ...next.fields, _hlc: next.clocks });
        recs.push([rec, base?.v ?? 0]); out.push({ ...shown(next.fields), id, type: t, v: rec.v, archived: rec.archived });
        if (action) done.push({ id, type: t, rec: { id, type: t, v: rec.v, archived: rec.archived, created: rec.created, updated: rec.updated, ...shown(next.fields) } });
        if (action) log.push({ s: rec.scope, body: { at: now, hlc: rec.hlc, user, ...who(), action, type: t, kind: kindOf(t, next.fields), id, title: titleOf(t, next.fields), changes: changesOf(shown(cur), next.fields), ...more } });
      }
      if (!recs.length) return out;
      const said = guard && done.length ? await guard(done) : {};
      for (const l of log) Object.assign(l.body, said);
      const last = log.length ? await backend.last(device) : null;
      if (await backend.write(recs, log.length ? { last, entries: await entriesAfter(last, device, keys, log) } : null)) return out;
    }
  }
  /** Fields changed by the person here, at this moment, and the record put away or brought back (`archived`). */
  const changed = (patch, archived) => (base, cur) => {
    const hlc = String(clock()), old = clocksOf(base, cur), all = cur.deleted && archived !== undefined ? { deleted: null, ...patch } : patch;
    return { fields: { ...shown(cur), ...all }, clocks: { ...old, ...Object.fromEntries(Object.keys(all).map((k) => [k, hlc])), ...(archived === undefined ? {} : { [ARCHIVED]: hlc }) }, archived, wait: true };
  };
  /** The records are written: say which types changed. */
  const wrote = (out) => { onWrite?.(out.filter(Boolean).map((r) => r.type)); return out; };
  async function change(id, action, patch, archived) {
    const [out] = await write([{ id, action: DONE[action]?.(patch) ?? action, more: patch.voided?.why ? { why: patch.voided.why } : {}, make: changed(patch, archived) }]).then(wrote);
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
      const [out] = await write([{ id, type, action: 'create', make: (base) => {
        if (base) throw new Error(`There is a record ${id} already.`);
        const hlc = String(clock()); return { fields, clocks: Object.fromEntries(Object.keys(fields).map((k) => [k, hlc])), wait: true };
      } }]).then(wrote);
      return out;
    },
    /** Change fields (a new version; what was there before is in the log). Where nothing is different, nothing is written. */
    async update(id, patch) {
      const now = await store.get(id);
      return now && Object.entries(patch).every(([k, v]) => JSON.stringify(now[k] ?? null) === JSON.stringify(v ?? null)) ? now : change(id, 'update', patch);
    },
    /** Change record `id`, or make it when there is none yet (a setting has the same id on every device). */
    save: async (type, id, patch) => ((await backend.get(id)) ? store.update(id, patch) : store.create(type, { id, ...patch })),
    /** Put a record away: it is only out of use. `patch`: changed in the same write (`voided`: why it no longer counts). */
    archive: (id, patch = {}) => change(id, 'archive', patch, true),
    restore: (id, patch = {}) => change(id, 'restore', patch, false),
    /** Make record `id`, or make it again with these fields when it was put away or deleted: what has the same id on every device (an expense of a plan, a statement). */
    async make(type, id, fields) { return (await backend.get(id)) ? store.restore(id, fields) : store.create(type, { id, ...fields }); },
    /** Put record `id` right with a new one that has `fields`: both in one write, the old one void from `at` on. Returns the new one. */
    async putRight(id, fields, at, why = 'Put right by a new entry') {
      const old = await backend.get(id), next = newId(old.type), hlc = String(clock()), voided = { at, why }, made = { ...fields, replaces: id };
      const [out] = await write([{ id: next, type: old.type, action: 'create', make: () => ({ fields: made, clocks: Object.fromEntries(Object.keys(made).map((k) => [k, hlc])), wait: true }) },
        { id, action: 'void', more: { why }, make: changed({ voided }, true) }]).then(wrote);
      return out;
    },
    /**
     * Delete records, all of them or none: the one that was asked for first, then what goes with it. They are out of everything
     * at once, on every device, and stay sealed with who did it, when and `why`, to be brought back together (`group`).
     */
    async remove([first, ...rest], why = '') {
      const group = crypto.randomUUID(), deleted = { at: new Date().toISOString(), by: user, ...who(), group, ...(why ? { why } : {}) };
      return wrote(await write([first, ...rest].map((id) => ({ id, action: 'delete', more: { group, ...(why ? { why } : {}), ...(id === first ? {} : { with: first }) }, make: (base, cur) => (isGone(base, cur) ? null : changed({ deleted: { ...deleted, was: base.archived } }, true)(base, cur)) }))));
    },
    /** Bring deleted records back as they were before, all of them or none. */
    async bringBack([first, ...rest]) {
      return wrote(await write([first, ...rest].map((id) => ({ id, action: 'bringback', more: id === first ? {} : { with: first }, make: (base, cur) => (isGone(base, cur) ? changed({ deleted: null }, !!cur.deleted.was)(base, cur) : null) }))));
    },
    /** Read one record (null when missing or not visible to this role). */
    async get(id) { const r = await backend.get(id); return r && sees(r.scope) ? full(r) : null; },
    /**
     * All visible records of several types, read at once: { type: [records, oldest first] } (archived ones only when asked;
     * none for a type this role cannot see; `deleted`: those too). One no key opens is left out (`unreadable`), and one that has not wholly arrived.
     */
    async lists(types, { archived = false, deleted = false } = {}) {
      const out = Object.fromEntries(types.map((t) => [t, []]));
      for (const r of await backend.all({ large: types.some((t) => LARGE.has(t)) })) {
        if (!Object.hasOwn(out, r.type) || (r.archived && !archived) || !sees(r.scope)) continue;
        try { const rec = await full(r); if (arrived(r.type, rec) && (deleted || !isGone(r, rec))) out[r.type].push(rec); store.unreadable.delete(r.id); } catch { store.unreadable.add(r.id); }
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
      const [done] = await write([{ id: c.id, type: c.type, make: (base, cur) => {
        const clocks = base ? { ...clocksOf(base, cur) } : {}, fields = shown(cur), at = c.at ?? isoOf(c.hlc);
        let archived = base?.archived ?? false, took = !base;
        const take = (f, v) => { const h = c.hlcs?.[f] ?? c.hlc; if (!later(h, clocks[f])) return; clocks[f] = h; took = true; if (f === ARCHIVED) archived = v; else fields[f] = v; };
        for (const [f, v] of Object.entries(c.fields ?? {})) take(f, v);
        if (c.kind !== 'set') take(ARCHIVED, c.kind === 'archive');
        else if (c.archived !== undefined) take(ARCHIVED, c.archived);
        const created = base && base.created <= at ? base.created : at; // when it was made, wherever that was
        return took || created !== base.created ? { fields, clocks, archived, created, wait: resend ? 'all' : false } : null;
      } }]); // no entry in the log: it is in that of the device where it was done
      return !!done;
    },
    /** How many records hold a change that has not been sent. */
    waiting: async () => (await backend.all()).filter((r) => r.wait && sees(r.scope)).length,
    /** Send every record again, with the clocks its fields have (a device that joins; a restored backup): nothing newer elsewhere is replaced. */
    async resendAll() { for (const r of await backend.all()) if (r.wait !== 'all') await backend.write([[{ ...r, wait: 'all' }, r.v]]); },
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
          if (await backend.write([[{ ...r, sent: later(m.sent, r.sent) ? m.sent : r.sent, wait: r.v === m.v ? false : r.wait && true }, r.v]])) break;
        }
      }
    },
    /** Every record sealed as it is (for a backup: it stays encrypted). */
    sealed: () => backend.all(),
    /** The latest clock here: this device's next change comes after it. */
    lastClock: async () => (await backend.all()).reduce((a, r) => (later(r.hlc, a) ? r.hlc : a), ''),

    // ---------- the audit log (audit.js) ----------
    /** Log what is done with the Studio and changes no record: a document sent, an export, a role given. */
    async note(action, { scope = 'studio', ...more } = {}) {
      if (!sees(scope)) return;
      for (let done = false; !done;) { const last = await backend.last(device); done = await backend.write([], { last, entries: await entriesAfter(last, device, keys, [{ s: scope, body: { at: new Date().toISOString(), user, ...who(), action, ...more } }]) }); }
    },
    /** What was logged before 1.56.0 (who, when, which record) goes into this device's chain, once: before its first entry. */
    async takeOver() {
      if (await backend.last(device)) return;
      const old = (await backend.before()).filter((e) => e.user !== 'sync' && TYPES[e.type]), packs = [];
      for (const s of SCOPES.filter(sees)) { const own = old.filter((e) => TYPES[e.type] === s); for (let i = 0; i < own.length; i += PACK) packs.push({ s, body: { at: own[i].at, action: 'before', old: own.slice(i, i + PACK).map((e) => [e.at, e.user, e.action, e.type, e.id]) } }); }
      if (packs.length) await backend.write([], { last: null, entries: await entriesAfter(null, device, keys, packs) });
    },
    /** What an entry says (audit.js openEntry), or null for a role that may not read it. */
    readEntry: (e) => openEntry(keys, e).catch(() => null),
    /** The log as far as this role reads it, each device's in order: [{ device, n, at, user, name, role, action, … }]. */
    async history() { const out = []; for (const e of await backend.entries()) { const body = await store.readEntry(e); if (body) out.push({ device: e.d, n: e.n, ...body }); } return out; },
    /**
     * This device's own entries from number `from` on, sealed anew with the keys in use, after `last`. Only for those no other
     * device has seen. What was done with money before this device joined with a role that sees none is there without its figures.
     */
    async rechain(from, last) {
      for (let done = false; !done;) {
        const own = await backend.entries(device), bodies = [];
        for (const e of own.filter((x) => x.n >= from)) { const body = await openEntry(keys, e).catch(() => ({ action: 'unreadable' })); bodies.push(sees(e.s) ? { s: e.s, body } : { s: 'studio', body: { ...body, title: '', changes: [] } }); }
        done = await backend.rechain(device, own.at(-1) ?? null, from, await entriesAfter(last, device, keys, bodies));
      }
    },
    backend,
  };
  return store;
}
