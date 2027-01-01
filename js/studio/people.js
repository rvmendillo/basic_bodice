// One list of clients (the owner: "clients in dressmaker should be same clients in studio"): each Dressmaker profile is a
// Studio client, and each Studio client has a profile on every device whose user works with clients. Profiles are this
// device's own and clients are shared, so what links them stays on the device, sealed: for each profile its client, and
// the names and measurements both had when they last agreed. Whichever side changed since then is copied to the other.
import { toJSON, fromJSON, fixed, mul } from './money.js';
import { openScoped, sealJSON } from './store.js';
import { validMeasurement } from '../profiles.js';
import { today, amount } from './kit.js';

/** Measurements the drafting and the Studio share, in inches. */
export const DRAFT_KEYS = Object.freeze(['bust', 'waist', 'hip']);
const pick = (m) => Object.fromEntries(DRAFT_KEYS.filter((k) => Number.isFinite(m?.[k])).map((k) => [k, m[k]]));
const near = (a, b) => (a ?? null) === (b ?? null) || Math.abs(a - b) < 1e-4; // NaN with one missing: not near
const same = (a, b) => DRAFT_KEYS.every((k) => near(a[k], b[k]));
const plain = (s) => String(s ?? '').trim().toLowerCase();
const byTime = (a, b) => String(a.date).localeCompare(String(b.date)) || String(a.created).localeCompare(String(b.created));
/** A client's current measurements for drafting, in inches: each from the newest dated set that has it. */
export function currentOf(sets) {
  const m = {};
  for (const set of [...sets].sort(byTime)) for (const k of DRAFT_KEYS) {
    if (!set.values[k]) continue;
    const v = Number(fixed(set.unit === 'cm' ? mul(fromJSON(set.values[k]), { n: 50n, d: 127n }) : fromJSON(set.values[k]), 6)); // 1 cm = 50/127 in, exact
    if (validMeasurement(v)) m[k] = v;
  }
  return m;
}
/**
 * Bring this device's profiles and the Studio's clients together; returns the links, { profile id: { client, mine, theirs
 * (the two names), values } }. `profiles`: [{ id, name, m }]; `app`: what the Dressmaker offers, add(name, m) and
 * change(id, { name?, m? }), each giving the profile's name as it is there ({ id, name }; null when it has no room);
 * `defaults`: the measurements a new profile starts with, which are nobody's own; `sample`: whether a profile is only the
 * app's example. A profile deleted here is not made again, and its client stays; an archived client gets no new one.
 */
export async function linkUp({ store, links = {}, profiles, app, defaults = {}, sample = () => false }) {
  const out = structuredClone(links), all = await store.list('client', { archived: true }), sets = new Map(), here = new Set(profiles.map((p) => p.id));
  for (const s of await store.list('measurement')) sets.set(s.client, [...(sets.get(s.client) ?? []), s]);
  const of = (id, from = null) => currentOf((sets.get(id) ?? []).filter((s) => !from || s.from === from));
  const own = (p) => (same(pick(p.m), pick(defaults)) ? {} : pick(p.m)), any = (o) => Object.keys(o).length > 0;
  const linked = () => new Set(Object.entries(out).filter(([id]) => here.has(id)).map(([, l]) => l.client));
  for (const p of profiles) { // before 1.54 the link was in the shared record
    const c = !out[p.id] && all.find((x) => x.profile === p.id);
    if (c) out[p.id] = { client: c.id, mine: c.name, theirs: c.name, values: of(c.id, 'dressmaker') };
  }
  for (const p of profiles) {
    let l = out[p.id], c = l && all.find((x) => x.id === l.client);
    if (sample(p)) { // not a client; before 1.54 it became one: put away, unless something was recorded for it
      let used = false;
      for (const t of c ? ['measurement', 'design', 'order', 'fitting', 'quotation'] : []) used ||= (await store.list(t, { archived: true })).some((r) => r.client === c.id);
      if (!used) { if (c && !c.archived) { await store.archive(c.id); c.archived = true; } delete out[p.id]; continue; }
    }
    if (c?.archived || (l && !c && store.unreadable?.has(l.client))) continue; // rests until it is restored, or readable
    if (!c) { // new here: the client of that name with the same measurements (another device added it), or a new one
      const taken = linked(), v = own(p), agree = (t) => DRAFT_KEYS.every((k) => v[k] == null || t[k] == null || near(v[k], t[k]));
      c = all.find((x) => !x.archived && !taken.has(x.id) && plain(x.name) === plain(p.name) && agree(of(x.id)));
      if (!c) { c = await store.create('client', { name: p.name, created: today(), from: 'dressmaker' }); all.push(c); }
      l = out[p.id] = { client: c.id, mine: p.name, theirs: c.name, values: {} };
    }
    // the name: from the side that changed it
    if (p.name !== l.mine) { if (c.name !== p.name) { await store.update(c.id, { name: p.name }); c.name = p.name; } l.mine = p.name; } else if (c.name !== l.theirs) l.mine = app.change(p.id, { name: c.name }).name;
    l.theirs = c.name;
    // the measurements: one changed here is a new dated set in the Studio; one from a newer set there is the profile's. One
    // the client never had, still at its starting value here, is nobody's
    const mine = any(l.values) ? Object.fromEntries(Object.entries(pick(p.m)).filter(([k, v]) => l.values[k] != null || !near(v, defaults[k]))) : own(p), theirs = of(c.id);
    const changed = DRAFT_KEYS.filter((k) => mine[k] != null && !near(mine[k], l.values[k]) && !near(mine[k], theirs[k]));
    const next = { ...mine, ...theirs, ...Object.fromEntries(changed.map((k) => [k, mine[k]])) };
    const date = (sets.get(c.id) ?? []).reduce((d, s) => (s.date > d ? s.date : d), today()); // never before a set there is (another device's clock may be ahead): the newest one counts
    if (changed.length) await store.create('measurement', { client: c.id, date, unit: 'in', values: Object.fromEntries(Object.entries(next).map(([k, v]) => [k, toJSON(amount(String(v), k))])), from: 'dressmaker' });
    if (any(next) && !same(pick(p.m), { ...pick(p.m), ...next })) app.change(p.id, { m: next });
    l.values = next;
  }
  const known = new Set(Object.values(out).map((l) => l.client)); // those whose profile was deleted here too
  for (const c of all) {
    if (c.archived || known.has(c.id)) continue;
    const values = of(c.id), p = app.add(c.name, values); // a client from the Studio, or another device
    if (p) out[p.id] = { client: c.id, mine: p.name, theirs: c.name, values };
  }
  return out;
}

const linksKey = (S) => `links:${S.user}`;
/** The signed-in person's links on this device: names and measurements, so they are sealed with the Studio's key. */
async function linksOf(S) {
  const sealed = await S.box.get(linksKey(S));
  try { return sealed ? await openScoped(S.all, 'studio', linksKey(S), sealed) : {}; } catch { return {}; } // sealed with keys no longer here: linked again, by name
}
const profilesNow = (S) => JSON.stringify(S.ctx.profiles?.() ?? null);
/** Whether the Dressmaker's clients here changed since they were last brought together with the Studio's (`S.linked`). */
export const linkDue = (S) => S.linked !== profilesNow(S);
/** Bring profiles and clients together for the open Studio session (one at a time: two at once could add a client twice). */
export async function linkProfiles(S) {
  if (!S.ctx.profiles) return;
  const run = async () => S.box.put(linksKey(S), await sealJSON(S.all.studio, linksKey(S), await linkUp({ store: S.store, links: await linksOf(S), profiles: S.ctx.profiles(), app: { add: S.ctx.newProfile, change: S.ctx.changeProfile },
    defaults: S.ctx.defaults, sample: S.ctx.isSample })));
  await (navigator.locks ? navigator.locks.request('bodice-studio-links', run) : run());
  S.linked = profilesNow(S);
}
/** This device's profile for a client, or null. */
export async function profileOf(S, client) {
  const here = new Set(S.ctx.profiles().map((p) => p.id));
  return Object.entries(await linksOf(S)).find(([p, l]) => l.client === client && here.has(p))?.[0] ?? null;
}
