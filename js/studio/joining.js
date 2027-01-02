// A device on its way into an organization (story 11.9; spec organization): what it has of its own, what of that comes along and
// what stays, and how the rest becomes the organization's. What the organization has is read before anything goes there, so a
// client both have becomes one, and the organization's own settings stay. The same later, when the person chooses again.
import { TYPES } from './store.js';
import { orderIds } from './books.js';
import { currentOf, near } from './drafting.js';
import { clientFitting } from './fittings.js';
import { draftId, keepLinks, linkProfiles, linksOf } from './people.js';
import { withMe, myName, isMine } from './whose.js';
import { plural, today } from './kit.js';

const plain = (s) => String(s ?? '').trim().toLowerCase(), digits = (s) => String(s ?? '').replace(/\D/g, '');
/** Whether two sets of measurements are one person's: what both have is the same, and both have something. */
export const alike = (v, w) => { const both = Object.keys(v).filter((k) => v[k] != null && w[k] != null); return both.length > 0 && both.every((k) => near(v[k], w[k])); };
/** Whether two clients are the same person: the same name, and the same measurements; or, when they have none in common, the same phone number or e-mail address. */
function samePerson(a, b, v, w) {
  if (plain(a.name) !== plain(b.name)) return false;
  const both = Object.keys(v).some((k) => v[k] != null && w[k] != null), tel = digits(a.phone);
  return both ? alike(v, w) : (tel.length > 6 && tel === digits(b.phone)) || (!!plain(a.email) && plain(a.email) === plain(b.email));
}

// ---------- what this device has ----------
/** What makes a client one who always comes along, and what of the Studio is counted for the person: [type, one, many]. */
const WORK = [['order', 'an order'], ['quotation', 'an estimate'], ['design', 'a design'], ['costing', 'a costing']];
const COUNTED = [['order', 'order'], ['quotation', 'estimate'], ['payment', 'payment'], ['expense', 'expense'], ['payable', 'bill'], ['stock', 'stock move'], ['design', 'design']];
/**
 * What this phone has of its person's own: { clients: [{ id (the profile's), name, client (its record here, or null), why ("an
 * order": it always comes along), off (true, 'match': it stays here now), common (somebody else has it too) }], studio: "2 orders, 5 payments" }.
 */
export async function ownThings(S, D) {
  const links = await linksOf(S), me = myName(S);
  const clients = S.profiles().filter((p) => !S.ctx.isSample(p)).map((p) => {
    const client = links[p.id]?.client ?? null, c = client && D.get(client);
    return { id: p.id, name: p.name, client, off: c?.local ?? p.private ?? false, why: WORK.find(([t]) => client && D.all(t).some((r) => r.client === client))?.[1] ?? '', common: !!c && ((c.whose ?? []).length > 1 || (!!c.whose && !isMine(c, me))) };
  }).sort((a, b) => a.name.localeCompare(b.name));
  return { clients, studio: COUNTED.map(([t, one]) => [D.all(t).length, one]).filter(([n]) => n).map(([n, one]) => plural(n, one)).join(', ') };
}
export const nothing = (own) => !own.clients.length && !own.studio;
/** Which of `own` stay on this phone when the person chooses `share` ('all', 'match' or 'pick', with `ticked(id)`). One with work always goes; one that somebody else has too is theirs as well. */
export const staying = (own, share, ticked) => own.clients.filter((c) => !c.why && !c.common && (share === 'match' || (share === 'pick' && !ticked(c.id))));

/** A client that others have, as one of this phone's own: a record of its own with the same contact and measurements. The shared one goes, from their Dressmakers too. Returns the new id. */
async function takeBack(st, c, sets, drafts, mark) {
  const own = ({ id, type, v, archived, updated, deleted, local, ...fields }) => fields, mine = await st.create('client', own(c), { local: mark }); // eslint-disable-line no-unused-vars
  for (const m of sets) { const made = await st.create('measurement', { ...own(m), client: mine.id }); if (m.archived) await st.archive(made.id); }
  await st.remove([c.id, ...sets.map((m) => m.id), ...drafts], 'Taken back: it stays on the phone of the person it belongs to', { back: true });
  return mine.id;
}
/**
 * `some` of this phone's clients are on it only, from now on, with everything about them (`mark`: true, or 'match': until the
 * organization has the same one). Nobody else has anything of one that was never sent; what the log said of it goes. One that was
 * is taken back.
 */
export async function keepHere(S, some, mark = true) {
  const st = S.whole, links = await linksOf(S), from = await st.origins('client'), sets = await st.list('measurement', { archived: true }), drafts = new Set((await st.list('draft')).map((d) => d.id)), alone = [];
  for (const { id, client } of some) {
    S.ctx.changeProfile(id, { private: mark });
    if (!client) continue; // it has no record yet: it gets one that stays here (people.js)
    if (from.get(client)?.alone) { alone.push(client); continue; }
    links[id] = { ...links[id], client: await takeBack(st, await st.get(client), sets.filter((m) => m.client === client), drafts.has(draftId(client)) ? [draftId(client)] : [], mark) };
  }
  if (alone.length) { const all = await st.setLocal(alone, mark); await st.hide(all, ((await S.box.get('log'))?.sent ?? 0) + 1); }
  await keepLinks(S, links); S.renew();
}
/** `some` of the clients that are on this phone only are shared from now on. */
export async function shareAgain(S, some) {
  const links = await linksOf(S), st = S.whole;
  for (const { id } of some) {
    const c = links[id] && await st.get(links[id].client);
    S.ctx.changeProfile(id, { private: false });
    if (c?.local) { await st.share([c.id]); await st.note('create', { type: 'client', id: c.id, title: c.name }); }
  }
  S.unlinked = true; S.renew();
}
/** In no organization every client is an ordinary one. */
export async function nobodyApart(S) {
  const local = [...await S.whole.origins('client')].filter(([, o]) => o.local).map(([id]) => id);
  if (local.length) await S.whole.share(local);
  for (const p of S.profiles() ?? []) if (p.private) S.ctx.changeProfile(p.id, { private: false });
  S.unlinked = true; S.renew();
}
/** The person chose what of theirs is shared: what stays, stays, the others go; and how it is with the clients they add later. */
export async function choose(S, own, share, ticked) {
  const stay = new Set(staying(own, share, ticked)), mark = share === 'match' ? 'match' : true;
  await shareAgain(S, own.clients.filter((c) => c.off && !stay.has(c)));
  await keepHere(S, [...stay].filter((c) => c.off !== mark), mark);
  await S.setShare(share); await linkProfiles(S); S.renew();
}

// ---------- on the way in ----------
const BY_ORDER = ['payment', 'expense', 'stock', 'costing', 'fitting', 'qc'];
/** What was recorded before 1.54 knows its order only by the number: it gets the order's id, before another business's order with that number is here too. */
export async function tieToOrders(st) {
  const all = await st.lists([...BY_ORDER, 'order', 'quotation'], { archived: true }), idOf = orderIds(all.order);
  for (const t of BY_ORDER) for (const r of all[t]) { const id = r.order && !r.orderId && !r.archived ? idOf(r) : null; if (id) await st.keep(t, r.id, { orderId: id }); }
  for (const o of all.order) { const q = o.quotation && !o.quotationId && !o.archived ? all.quotation.find((x) => x.number === o.quotation) : null; if (q) await st.keep('order', o.id, { quotationId: q.id }); }
}
/** The clients that were added on this device, before clients said whose they are, belong to the person here. */
export async function claim(S) {
  const me = myName(S), from = await S.whole.origins('client');
  if (me) for (const c of await S.whole.list('client', { archived: true })) { const o = from.get(c.id); if (!c.whose && (o.here || o.alone)) await S.whole.keep('client', c.id, { whose: [me] }, { away: true }); }
}
/** Prices, rates, stages, closed books and reconciled statements have the same ids on every device: this one's own go, so that the organization's stay as they are. */
export async function settle(st) {
  const read = await st.lists(['setting', 'config', 'rate', 'reconcile'], { archived: true, deleted: true });
  const own = [...read.setting.filter((s) => s.kind === 'pricing' || s.kind === 'closing'), ...read.config, ...read.rate.filter((r) => r.id.startsWith('rate-')), ...read.reconcile].map((r) => r.id);
  if (own.length) { await st.backend.drop(own); await st.hide(own); }
}
const CONTACT = ['phone', 'email', 'address', 'dates', 'colours', 'prefs', 'notes'];
/**
 * What the organization has is here now: each client of this device that never went there, and that the organization has too,
 * becomes one with it (not one that its person keeps to themselves). Its orders, estimates and designs are that one's, what nobody
 * had noted of them is added, and it belongs to both. Returns their names.
 */
export async function unite(S, { day = today() } = {}) {
  const st = S.whole, types = Object.keys(TYPES).filter((t) => t !== 'file' && t !== 'document'), all = await st.lists(types, { archived: true }), from = await st.origins('client');
  const live = all.client.filter((c) => !c.archived), values = (id) => currentOf(all.measurement.filter((m) => m.client === id && !m.archived)), theirs = live.filter((c) => !from.get(c.id)?.alone), to = new Map(), drop = [], me = myName(S);
  for (const c of live.filter((x) => from.get(x.id)?.alone && x.local !== true)) {
    const v = values(c.id), t = theirs.find((x) => ![...to.values()].includes(x) && samePerson(c, x, v, values(x.id)));
    if (!t) continue;
    to.set(c.id, t);
    const w = values(t.id), adds = Object.keys(v).some((k) => v[k] != null && w[k] == null);
    for (const type of types) for (const r of all[type]) {
      if (r.client !== c.id) continue;
      if (type === 'draft' || (type === 'measurement' && !adds)) drop.push(r.id); else if (!r.archived || r.voided?.at) await st.keep(type, r.id, { client: t.id }, { away: true });
    }
    const more = Object.fromEntries(CONTACT.filter((k) => c[k] && !t[k]).map((k) => [k, c[k]])), whose = withMe(t, me);
    if (whose || Object.keys(more).length) await st.keep('client', t.id, { ...more, ...(whose ? { whose } : {}) }, { title: Object.keys(more).length ? t.name : '' });
    drop.push(c.id);
  }
  if (!to.size) return [];
  const links = await linksOf(S), theirsToo = new Set(Object.values(links).filter((l) => to.has(l.client)).map((l) => to.get(l.client).id));
  for (const [id, l] of Object.entries(links)) if (theirsToo.has(l.client)) { S.ctx.dropProfile(id); delete links[id]; } // the second profile it got when it came without measurements yet, and nobody could tell that it is the same
  const names = [...to.values()].map((t) => t.name), fits = (o) => all.fitting.filter((f) => f.orderId === o.id && !f.archived);
  for (const [id, l] of Object.entries(links)) {
    const t = to.get(l.client), meets = t && clientFitting(t, { orders: all.order.filter((o) => !o.archived), fits, day });
    if (t) links[id] = { client: t.id, mine: l.mine, theirs: l.theirs, values: {}, ...(meets ? { fitting: l.fitting } : {}) }; // the name is written as the organization has it, and the next fitting is theirs, when they have one
  }
  await st.backend.drop(drop); await keepLinks(S, links); await st.note('united', { title: names.join(', ') }); S.renew();
  return names;
}
/**
 * A sync in two halves (`round(send)`: link.js syncRound): what they have is read, and compared with what is here, before anything goes
 * there; what came while it was sent is compared too. `changed`: this device's place is a new one. Returns what the sync did, and the
 * names of who was the `same`.
 */
export async function inHalves(S, round, changed) {
  const first = await round(false), same = first.received || changed ? await unite(S) : [], r = await round(true);
  return { ...r, received: first.received + r.received, same: r.received ? [...same, ...await unite(S)] : same };
}
