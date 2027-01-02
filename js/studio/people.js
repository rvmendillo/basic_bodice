// One list of clients (the owner: "clients in dressmaker should be same clients in studio"): each Dressmaker profile is a
// Studio client, and each Studio client has a profile on every device whose user works with clients. Profiles are this
// device's own and clients are shared, so what links them stays on the device, sealed: for each profile its client, and the
// names, measurements (drafting.js), next fitting and draft (js/drafts.js) both had when they last agreed. Whichever side
// changed since then is copied to the other. One that is to stay on this device (the record's `local`, the profile's
// `private`) has a client like any other, which is never sent.
import { openScoped, sealJSON } from './store.js';
import { orderIds } from './books.js';
import { clientFitting } from './fittings.js';
import { allOf, asSet, currentOf, isStart, near, parted } from './drafting.js';
import { myName, withMe } from './whose.js';
import { BLANK, draftOf, meet as meetDraft } from '../drafts.js';
import { can } from './roles.js';
import { inRoom } from './rooms.js';
import { today } from './kit.js';
export { currentOf };

/** The records that what the Dressmaker shows of a client comes from. */
export const LINKED = new Set(['client', 'measurement', 'draft', 'order', 'fitting']);
/** The record of a client's draft: the same on every device. */
export const draftId = (client) => `draft-${client}`;

const plain = (s) => String(s ?? '').trim().toLowerCase();
/**
 * Bring this device's profiles and the Studio's clients together; returns the links, { profile id: { client, mine, theirs
 * (the two names), values, fitting } }. `profiles`: [{ id, name, m, body, taken, fitting }]; `app`: what the Dressmaker offers, add(name,
 * { m, body }) and change(id, { name?, m?, body?, fitting?, draft?, private? }), each giving the profile's name as it is there ({ id, name };
 * null when it has no room), and drop(id); `defaults`: the measurements a new profile starts with, which are nobody's own; `sample`: whether
 * a profile is only the app's example. `draft`: whether the drafts are shared too (in an organization); `me`: the name of whom a client added here belongs to; `share` 'match': what is added here goes to
 * the organization only when it has the same client. A profile deleted here is not made again, and its client stays; an archived or deleted
 * client gets no new one, and its profile here stays as it is, unless the person it belongs to took it back to their own phone.
 */
export async function linkUp({ store, links = {}, profiles, app, defaults = {}, sample = () => false, day = today(), me = '', share = 'all', draft = true }) {
  const out = structuredClone(links), read = await store.lists(['client', 'measurement', 'draft', 'order', 'fitting'], { archived: true, deleted: true }), all = read.client, drafts = new Map(read.draft.map((d) => [d.client, d])), live = (t) => read[t].filter((r) => !r.archived), sets = new Map(), here = new Set(profiles.map((p) => p.id));
  for (const s of live('measurement')) sets.set(s.client, [...(sets.get(s.client) ?? []), s]);
  const idOf = orderIds(read.order), orders = live('order'), fits = (o) => live('fitting').filter((f) => idOf(f) === o.id);
  const of = (id, from = null) => currentOf((sets.get(id) ?? []).filter((s) => !from || s.from === from));
  /** What is a profile's own: what somebody typed, and before 1.56.0, which did not note that, what is not as the drafting begins; `had`: what both sides had already. */
  const own = (p, had = {}) => Object.fromEntries(Object.entries(allOf(p)).filter(([k, v]) => had[k] != null || p.taken?.includes(k) || !isStart(k, v, defaults)));
  const linked = () => new Set(Object.entries(out).filter(([id]) => here.has(id)).map(([, l]) => l.client));
  for (const p of profiles) { // before 1.54 the link was in the shared record
    const c = !out[p.id] && all.find((x) => x.profile === p.id);
    if (c) out[p.id] = { client: c.id, mine: c.name, theirs: c.name, values: of(c.id, 'dressmaker') };
  }
  for (const p of profiles) {
    let l = out[p.id], c = l && all.find((x) => x.id === l.client);
    if (c?.deleted?.back && c.archived) { app.drop(p.id); delete out[p.id]; here.delete(p.id); continue; }
    if (sample(p)) { // not a client; before 1.54 it became one: put away, unless something was recorded for it
      let used = false;
      for (const t of c ? ['measurement', 'design', 'order', 'fitting', 'quotation'] : []) used ||= (await store.list(t, { archived: true })).some((r) => r.client === c.id);
      if (!used) { if (c && !c.archived) { await store.archive(c.id); c.archived = true; } delete out[p.id]; continue; }
    }
    if (c?.archived || (l && !c && store.unreadable?.has(l.client))) continue; // rests until it is restored, or readable
    if (!c) { // new here: the client of that name with the same measurements (another device added it), or a new one; one that only goes where they have it too needs at least one of them
      const taken = linked(), v = own(p), local = p.private || (share === 'match' ? 'match' : false), agree = (t) => { const both = Object.keys(v).filter((k) => v[k] != null && t[k] != null); return (!local || both.length > 0) && both.every((k) => near(v[k], t[k])); };
      c = local === true ? null : all.find((x) => !x.archived && !x.local && !taken.has(x.id) && plain(x.name) === plain(p.name) && agree(of(x.id)));
      if (!c) { c = await store.create('client', { name: p.name, created: day, from: 'dressmaker', ...(me ? { whose: [me] } : {}) }, { local: local || undefined }); all.push(c); } else { const whose = withMe(c, me); if (whose) { await store.keep('client', c.id, { whose }); c.whose = whose; } }
      l = out[p.id] = { client: c.id, mine: p.name, theirs: c.name, values: {} };
    }
    if ((p.private ?? false) !== (c.local ?? false)) app.change(p.id, { private: c.local ?? false }); // shared meanwhile, because there is work for them
    // the name: from the side that changed it
    if (p.name !== l.mine) { if (c.name !== p.name) { await store.update(c.id, { name: p.name }); c.name = p.name; } l.mine = p.name; } else if (c.name !== l.theirs) l.mine = app.change(p.id, { name: c.name }).name;
    l.theirs = c.name;
    // the measurements: one changed here is a new dated set in the Studio, and so is one taken out; one from a newer set there
    // (another device's Dressmaker) is the profile's. One the client never had, still at its starting value here, is nobody's
    const mine = own(p, l.values), theirs = of(c.id);
    const changed = Object.keys(mine).filter((k) => !near(mine[k], l.values[k]) && !near(mine[k], theirs[k]));
    let next = { ...mine, ...theirs, ...Object.fromEntries(changed.map((k) => [k, mine[k]])) };
    const date = (sets.get(c.id) ?? []).reduce((d, s) => (s.date > d ? s.date : d), day); // never before a set there is (another device's clock may be ahead): the newest one counts
    if (changed.length) { const set = { date, ...asSet(next, changed) }; await store.create('measurement', { client: c.id, ...set, from: 'dressmaker' }); next = { ...next, ...currentOf([set]) }; } // two that are one in the Studio are one here too
    const now = own(p); // without what only the links know: that is noted in the profile then
    if (Object.keys(next).some((k) => !near(now[k], next[k]))) app.change(p.id, parted(next));
    l.values = next;
    if (p.fitting !== undefined) await meet(p, c, l);
    if (draft && !c.local && p.garment) await draw(p, c, l);
  }
  /** The next fitting: one day on both sides. Changed in the Dressmaker, it moves the appointment it was, in its order, or is the client's own. A day that is over changes nothing. */
  async function meet(p, c, l) {
    const coming = (d) => (d && d >= day ? d : ''), b = clientFitting(c, { orders, fits, day }), mine = coming(p.fitting), theirs = b?.on ?? '', was = coming(l.fitting);
    if (mine === was || mine === theirs) { if (mine !== theirs) app.change(p.id, { fitting: theirs }); l.fitting = theirs; return; }
    if (b?.fitting && theirs === was) { await store.update(b.fitting.id, { next: mine }); b.fitting.next = mine; } else { await store.update(c.id, { fitting: mine || null }); c.fitting = mine || null; }
    l.fitting = mine;
  }
  /** The draft: garment, style, notes, steps done and the rest (js/drafts.js). A step that is ticked off is nothing for the log. */
  async function draw(p, c, l) {
    const r = meetDraft(p, drafts.get(c.id), l.draft), there = Object.keys(r.there);
    if (there.length) await store.keep('draft', draftId(c.id), { client: c.id, ...r.there }, { title: there.some((k) => k !== 'steps') ? c.name : '' });
    if (Object.keys(r.here).length) app.change(p.id, { draft: r.here });
    l.draft = r.was;
  }
  const known = new Set(Object.values(out).map((l) => l.client)); // those whose profile was deleted here too
  for (const c of all) {
    if (c.archived || known.has(c.id)) continue;
    const values = of(c.id), fitting = clientFitting(c, { orders, fits, day })?.on ?? '', p = app.add(c.name, parted(values), fitting); // a client from the Studio, or another device
    if (p) { const l = out[p.id] = { client: c.id, mine: p.name, theirs: c.name, values, fitting }; if (drafts.has(c.id)) await draw({ ...BLANK, id: p.id }, c, l); }
  }
  return out;
}

/** Where a person's links are kept on this device. */
export const linksKey = (S) => `links:${S.user}`;
/** The signed-in person's links on this device: names and measurements, so they are sealed with the Studio's key. */
export async function linksOf(S) {
  const sealed = await S.box.get(linksKey(S));
  try { return sealed ? await openScoped(S.all, 'studio', linksKey(S), sealed) : {}; } catch { return {}; } // sealed with keys no longer here: linked again, by name
}
/** Keep other links in their place (after a restore): looked at again the next time. */
export async function keepLinks(S, links) { await S.box.put(linksKey(S), await sealJSON(S.all.studio, linksKey(S), links)); S.unlinked = true; }
const profilesNow = (S) => JSON.stringify(S.profiles()?.map((p) => [p.id, p.name, p.m, p.body, p.taken, p.fitting, p.private, draftOf(p)]) ?? null);
/** Whether the Dressmaker's clients here (`S.linked`) or the Studio's (`S.unlinked`) changed since they were last brought together. */
export const linkDue = (S) => S.unlinked || S.linked !== profilesNow(S);
/** Bring profiles and clients together for the open Studio session (one at a time: two at once could add a client twice). */
export async function linkProfiles(S) {
  if (!S.profiles() || (S.role && !can(S.role, 'designs'))) return; // accounting sees customers, and has none in its Dressmaker
  S.unlinked = false; // what is changed from here on is for the next time
  const run = async () => S.box.put(linksKey(S), await sealJSON(S.all.studio, linksKey(S), await linkUp({ store: S.store, links: await linksOf(S), profiles: S.profiles(), app: { add: (name, parts, fitting) => S.ctx.newProfile(name, parts, fitting, S.room), change: S.ctx.changeProfile, drop: S.ctx.dropProfile },
    defaults: S.ctx.defaults, sample: S.ctx.isSample, me: myName(S), share: S.share, draft: !!S.org })));
  await (navigator.locks ? navigator.locks.request(inRoom('bodice-studio-links', S.room), run) : run());
  S.linked = profilesNow(S);
}
/** This device's profile for a client, as the Dressmaker has it (js/profiles.js), or null. */
export async function profileOf(S, client) {
  const all = S.profiles() ?? [], links = all.length ? await linksOf(S) : {};
  return all.find((p) => links[p.id]?.client === client) ?? null;
}
