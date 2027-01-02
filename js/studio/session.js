// The Studio open on this device for the signed-in person (story 11.0 G2, §4F, 11.9): one organization's room (rooms.js) with its
// keys, its encrypted store, the person's role there, this device's place among the others, and the sync. Once this device is
// in an organization the sync runs by itself: a few seconds after a change, when a Studio tab opens, now and then while the
// app is on screen, back in the app and back online. "Sync now" does the same at once. A device joins by an organization's ID,
// starts one, or finds that somebody let it in (`look`), and then its person is asked first.
import { openStore, idbBackend, newScopeKey } from './store.js';
import { hlcClock, remote } from './sync.js';
import * as K from './link.js';
import { FIRST, branchesOf, findOrg, idOn, placeFor, spoken } from './org.js';
import { inRoom, openRoom, rooms, dropRoom, filesOf, noteShared } from './rooms.js';
import { selfOf } from './self.js';
import { ROLES, can, withOwner } from './roles.js';
import { LINKED, linkDue, linkProfiles, linksKey, linksOf } from './people.js';
import { readAll } from './records.js';
import { claim, nobodyApart, settle, tieToOrders, unite } from './joining.js';
import { isMine, myName } from './whose.js';
import { guard } from './closing.js';
import { shortDay } from '../day.js';
import { logRound } from './logsync.js';

const req = (r) => new Promise((ok, no) => { r.onsuccess = r.onerror = () => (r.error ? no(r.error) : ok(r.result)); });
const KEYS = 'bodice-studio-keys', DATA = 'bodice-studio-data', SYNC = 'bodice-studio-sync', ROLES_KEY = 'bodice-studio-roles';
/** The keys of room `room` on this device, made once and kept in IndexedDB; `replace`: kept in their place. */
async function localKeys(room, replace = null) {
  const open = filesOf(room).open(inRoom(KEYS, room), 1);
  open.onupgradeneeded = () => open.result.createObjectStore('k');
  const db = await req(open);
  try {
    let keys = replace ?? await req(db.transaction('k').objectStore('k').get('keys'));
    if (!keys || replace) { keys ??= { studio: await newScopeKey(), finance: await newScopeKey() }; await req(db.transaction('k', 'readwrite').objectStore('k').put(keys, 'keys')); }
    return { old: [], ...keys };
  } finally { db.close(); }
}
/** One sync of a room at a time in the whole browser: another tab of the app may be at it. */
const alone = (room, fn) => (navigator.locks ? navigator.locks.request(inRoom(SYNC, room), { ifAvailable: true }, (l) => (l ? fn() : { state: 'busy' })) : fn());
const AFTER_CHANGE = 5000, ON_SCREEN = 120000, ELSEWHERE = 300000, ASKED = 30000, FRESH = 60000, TROUBLE = [60000, 900000], HOUR = 3600000; // ms: when the sync runs by itself; how often the log says that a person opened the Studio

async function open(ctx, user, room) {
  const files = filesOf(room), box = K.kv(inRoom(SYNC, room), files), appDev = (await ctx.deviceId?.().catch(() => null)) ?? null; // this approved device's id (the notes' devices page)
  const { device, pair } = await selfOf(K.kv(SYNC), appDev); // the same device in every organization
  const clock = hlcClock(device), backend = idbBackend(inRoom(DATA, room), files);
  const savedRoles = () => JSON.parse(localStorage.getItem(inRoom(ROLES_KEY, room)) ?? '{}'), saveRoles = (r) => { localStorage.setItem(inRoom(ROLES_KEY, room), JSON.stringify(r)); };
  /** Roles of the people on a phone whose Studio is its own, with an owner among them. */
  const rolesFor = (all) => { const was = savedRoles(), roles = withOwner(was, user, all.map((p) => p.id)); if (roles !== was) saveRoles(roles); return roles; };
  const me = { device, pair, ...(await box.get('trust')), keep: () => box.put('trust', { root: me.root, turn: me.turn, good: me.good, org: me.org }) }; // what it knows of the Studio's owner (link.js join)
  const S = { ctx, user, room, box, device, pair, appDev, me, trouble: '', why: '', running: null, all: await localKeys(room), place: (await box.get('place')) ?? null, roles: savedRoles, saveRoles };
  S.org = (await box.get('org')) ?? null; // the organization of this room: { id, branch }; none: what is here stays here
  S.share = (await box.get('share')) ?? 'all'; // which clients of this phone go there: 'all', 'match' (only those they have too), 'pick' (joining.js)
  if (!S.place && await box.get('joined')) S.place = { state: 'in', role: savedRoles()[user] ?? 'seamstress', user, gen: null }; // synced before 1.54: the keys file says its role at the next sync
  if (S.place && !S.org) S.org = { id: null, branch: FIRST }; // in from before 1.58: the first one, whose ID comes with the next sync
  /** The Dressmaker's profiles that are this organization's, and what the phone keeps of them. */
  S.profiles = () => S.ctx.profiles?.(room) ?? null;
  const people = () => S.ctx.people?.() ?? [], alonePerson = () => people().length <= 1;

  /**
   * The person's role: on a phone in the Studio, what they were given here; the phone's own when nobody else on it has a role.
   * Anyone else is a seamstress until the owner gives them a role: a second person does not see the money.
   */
  const roleHere = () => {
    if (!S.place?.role) return rolesFor(people())[user] ?? 'seamstress';
    const own = savedRoles()[user], phones = own || S.place.state !== 'in' || !people().some((p) => p.id !== user && savedRoles()[p.id]);
    const role = [own, phones && S.place.role, 'seamstress'].find((r) => ROLES[r] && (S.all.finance || !ROLES[r].finance)); // no one sees money on a phone without its key
    if (!own && role === S.place.role && S.place.state === 'in') saveRoles({ ...savedRoles(), [user]: role }); // kept: the next person is not the first
    return role;
  };
  let read = null;
  /** Everything the screens show (records.js): read once, and again after something was written here, by the sync or in another tab. */
  S.data = () => (read ??= readAll(S.store).catch((e) => { read = null; throw e; }));
  S.renew = () => { read = null; };
  /** (Re)open the store with the keys the person's role sees; `whole` is the phone's own, for the sync. */
  S.open = () => {
    S.role = roleHere();
    S.keys = ROLES[S.role].finance ? S.all : { studio: S.all.studio, old: S.all.old.map(({ studio }) => ({ studio })) }; // a role without finance access is not given the finance key, even here
    const who = () => { const name = people().find((p) => p.id === user)?.name, where = S.ctx.deviceName?.(appDev); return { ...(name ? { name } : {}), role: S.role, ...(where ? { where } : {}) }; };
    const of = (keys) => openStore({ backend, keys, user, device, clock, who, guard: (changes) => guard(changes, { read: (instead) => (instead ? readAll(S.store, { instead }) : S.data()), why: () => S.why, says: shortDay, manage: () => ROLES[S.role].manage }), onWrite: (types) => { S.unlinked ||= types.some((t) => LINKED.has(t)); S.renew(); S.tell(); S.ctx.changed?.(); if (S.place?.state === 'in') S.soon(AFTER_CHANGE); } });
    S.store = of(S.keys); S.whole = of(S.all); S.renew(); noteShared(room, S.place?.state === 'in' && can(S.role, 'designs'));
  };
  S.setKeys = async (keys) => { S.all = await localKeys(room, keys); S.open(); };
  S.setPlace = async (p) => { S.place = p; await box.put('place', p); noteShared(room, p?.state === 'in' && can(S.role, 'designs')); };
  S.setOrg = async (o) => { S.org = o; await box.put('org', o); };
  S.setShare = async (how) => { S.share = how; await box.put('share', how); };
  /** The organization by the name its owner gave it, or its ID; '' for a room that is in none. */
  S.orgName = async () => (S.org ? (await S.store.get('config-org').catch(() => null))?.name || (S.org.id ? spoken(S.org.id) : 'The organization') : '');
  /** The repository's side of this device's organization, through the app's GitHub token; null without one. */
  S.remote = async () => { const token = await S.ctx.token?.(); return token ? remote({ token, repo: await S.ctx.repo(), branch: S.org?.branch ?? FIRST }) : null; };
  S.told = new Set(); // the status lines on screen (devices-ui.js)
  S.tell = () => { for (const f of S.told) f(); };

  // ---------- the sync ----------
  /** Why there is no token: none is shared, or this person cannot open the class notes it is shared through. */
  const noToken = () => (S.ctx.tokenShared() ? 'What you do here is kept on this phone. It is sent when someone who can open the class notes opens the Studio here.' : 'Sync needs a GitHub token: share one with every approved device in About › Publishing.');
  /** Take the place the keys file gives this device, its role and keys. Returns whether anything changed. */
  async function adopt(j, branch) {
    const was = S.place, inside = !!was?.role, id = j.file.org?.id ?? S.org?.id ?? null;
    if (S.org?.id !== id || S.org.branch !== branch) await S.setOrg({ id, branch });
    if (!j.first && was?.state === 'in' && was.gen === j.gen && was.role === j.role && !!S.all.finance === !!j.keys.finance) return false;
    if (!inside && !j.first) { await linkProfiles(S); await settle(S.whole); await box.put('joining', true); } // what is here becomes theirs: every client as a record, and nothing that would change how they work
    await S.setKeys(await K.keepOld(j.keys, S.all, { own: !inside }));
    if (j.first || !inside || (j.keys.finance && !ROLES[was.role].finance)) await S.whole.resendAll(); // what was made here before the others could have it, with its own clocks: it replaces nothing newer
    saveRoles({ ...savedRoles(), [alonePerson() ? user : j.user ?? user]: j.role });
    await S.setPlace({ state: 'in', role: j.role, user: j.user, gen: j.gen });
    S.open();
    return true;
  }
  /** What only this device can put right in its older records, once, before others read them (joining.js). */
  async function prepare() { if (await box.get('prepared')) return; await tieToOrders(S.whole); await claim(S); await box.put('prepared', true); }
  async function once(manual, force, { ask = null, start = null, accept = null } = {}) {
    const token = await S.ctx.token?.();
    if (!token) { if (!manual) return null; throw new Error(noToken()); }
    const repo = await S.ctx.repo(), at = (branch) => remote({ token, repo, branch }), was = S.place, id = start ?? ask ?? accept?.id ?? null;
    const branch = ask ? await findOrg(at, ask, K.KEYS_PATH) : start ? await placeFor(at, start, K.KEYS_PATH) : accept?.branch ?? S.org?.branch;
    if (!branch) return { state: 'none', changed: false };
    await prepare();
    const rem = at(branch), j = await K.join({ rem, me, user, keys: S.all, appDev, org: id, back: await box.get('back'), force, make: !!start || (manual && was?.role === 'owner'), ask: !!ask || (manual && !start && !accept) || 'given', owner: was?.role === 'owner' && S.role === 'owner' });
    if (j.state !== 'in') {
      if (j.state === 'none' && was?.role) throw new Error(`The Studio's files are not on GitHub any more: ${was.role === 'owner' ? 'Sync now puts them back' : 'its owner puts them back with Sync now'}.`);
      if (accept) throw new Error('This device is not on their list any more: ask its owner to let it in again.');
      const state = j.state === 'asked' ? 'asked' : was?.role ? 'out' : null; // out: it was in, and was taken out
      const moved = state !== (was?.state ?? null);
      if (moved) await S.setPlace(state ? { ...was, state } : null);
      if (state === 'asked' && S.org?.branch !== branch) await S.setOrg({ id: id ?? idOn(branch), branch }); else if (!state) await S.alone();
      return { state: state ?? j.state, changed: moved };
    }
    if (was?.state === 'in' && S.all.finance && !j.keys.finance) { if (await S.whole.waiting()) await K.syncRound({ rem, box, store: S.whole, keys: S.all, device, clock }); await logRound({ rem, box, store: S.whole, keys: S.all, device }); } // its role lost money: what was recorded here before goes first, for after this there is no key for it
    const changed = await adopt(j, branch);
    if (j.first && was && was.state !== 'in') S.ctx.toast('This device is the Studio\'s owner again. Everything on it goes to GitHub again.');
    await box.put('back', null);
    if (j.role === 'owner') { await K.welcome(rem, me, j.file); S.asking = Object.keys(j.file.requests ?? {}).length; } // devices given a role beforehand are let in with it
    if ((await box.get('outbox'))?.length) { await S.whole.resendAll(); await box.put('outbox', []); } // waiting since before 1.54, when changes were kept in a list of their own
    const retry = changed || !!(await box.get('retry')) || (await box.get('version')) !== (S.ctx.version ?? ''); // files that could not be read may be readable now
    if (retry) await box.put('retry', true);
    const round = (send) => K.syncRound({ rem, box, store: S.whole, keys: S.all, device, clock, retry, manual, send });
    let first = null, same = [];
    if (await box.get('joining') || S.share === 'match') { first = await round(false); if (first.received || changed) same = await unite(S); await box.put('joining', null); } // what they have is read before anything goes there: a client both have is one then, now and later
    const r = await round(true);
    if (first) r.received += first.received;
    await box.put('retry', false); await box.put('version', S.ctx.version ?? '');
    const log = await logRound({ rem, box, store: S.whole, keys: S.all, device });
    if (log.mended) await S.whole.note('mended', { title: `${log.mended} ${log.mended === 1 ? 'entry was' : 'entries were'} missing or changed there` });
    if (r.received || changed) { S.renew(); S.untidy = true; S.ctx.changed?.(); if (can(S.role, 'designs')) await linkProfiles(S); } // clients from the other devices are in the Dressmaker too
    return { state: 'in', changed, same, ...r };
  }
  /** Forget the Studio this device was in (its owner started it again): it asks to join as a new one, with all it has. */
  S.forget = async () => {
    await Promise.all(['seen', 'unread', 'head', 'log'].map((k) => box.put(k, null)));
    Object.assign(me, { root: null, turn: 0, good: null, org: null }); await me.keep(); await S.setPlace(null);
  };
  /** In no organization (any more, or after all): every client of the Dressmaker is in the Studio here. */
  S.alone = async () => { await S.setOrg(null); await S.setShare('all'); await nobodyApart(S); };
  /** Take back a request to join that nobody has answered. */
  S.unask = async () => { const rem = await S.remote(); if (!rem) throw new Error(noToken()); await K.unask(rem, me); await S.forget(); await S.alone(); S.tell(); };
  /** Whether GitHub can be reached, and has an organization with the ID `id` (null: any): what is wrong is thrown, before anything here changes. */
  S.reach = async (id = null) => {
    const token = await S.ctx.token?.();
    if (!token) throw new Error(noToken());
    const repo = await S.ctx.repo(), at = (branch) => remote({ token, repo, branch });
    if (id ? !await findOrg(at, id, K.KEYS_PATH) : !(await branchesOf(at)).length) throw new Error(`No organization has the ID ${spoken(id)}. Its owner sees the ID in Studio › Settings, once the app there is up to date.`);
  };
  /** The Dressmaker's profiles of clients that others brought: they go from this phone with their organization. */
  const theirs = async () => { const links = await linksOf(S), name = myName(S), of = new Map((await S.whole.list('client', { archived: true })).map((c) => [c.id, c])); return (S.profiles() ?? []).filter((p) => { const c = of.get(links[p.id]?.client); return c?.whose?.length && !isMine(c, name); }); };
  /**
   * Leave the organization: everything of it goes from this phone, so that nothing can get into another one. The clients of the person
   * here stay in their Dressmaker, unless the organization had a room of its own: that goes as a whole.
   */
  S.leave = async () => {
    if (S.org?.branch) await decline(S.org.branch); // its owner may not have taken this phone off the list yet: it does not go in again by itself
    const gone = room ? S.profiles() ?? [] : await theirs(), drop = () => { for (const p of gone) S.ctx.dropProfile(p.id); };
    await S.still();
    if (room) { opening.clear(); await dropRoom(room, [KEYS, DATA, SYNC, ROLES_KEY]); drop(); return; } // the room first: what is shown then is another one's
    await S.forget(); await S.setOrg(null); drop(); // nothing syncs from here on
    await S.whole.backend.clear(); await Promise.all([linksKey(S), 'seq', 'mine', 'back', 'retry', 'outbox', 'joining'].map((k) => box.put(k, null)));
    await S.alone(); saveRoles({}); await S.setKeys({ studio: await newScopeKey(), finance: await newScopeKey() }); S.unlinked = true; S.tell();
  };
  /**
   * Sync now: `manual` (the button) also puts an owner's list back, or asks again; `ask`: an organization's ID, to join it; `start`:
   * the ID of a new one; `accept`: one that let this device in ({ id, branch }, from `look`); `force`: the owner's own over another's.
   * One at a time; the button waits for its turn.
   */
  S.sync = async ({ manual = false, force = false, ...how } = {}) => {
    if (S.running) { const r = await S.running.catch(() => null); if (!manual) return r; }
    S.running = S.ctx.during(() => alone(room, () => once(manual, force, how))).finally(() => { S.running = null; });
    try { const r = await S.running; S.trouble = ''; S.fails = 0; S.last = Date.now(); return r; } finally { S.tell(); }
  };
  let timer = null;
  /** No sync is running, and none is to come by itself: what it still wrote would be there again after everything is taken away. */
  S.still = async () => { clearTimeout(timer); timer = null; await S.running?.catch(() => null); clearTimeout(timer); timer = null; };
  /** This phone is the only one in it: its files go from GitHub. In the first room what is here stays, and is this phone's own; a further room goes as a whole. */
  S.end = async () => { await S.still(); await (await S.remote()).drop(); if (room) { await S.leave(); return; } await S.forget(); await S.alone(); S.tell(); };
  /** Sync by itself in `ms`, once: several changes in a row go together. */
  S.soon = (ms) => { clearTimeout(timer); timer = setTimeout(S.auto, ms); };
  S.auto = async () => {
    clearTimeout(timer); timer = null;
    if (!navigator.onLine || S !== current || (room && !rooms().includes(room))) return;
    if (S.ctx.writing?.()) { S.soon(AFTER_CHANGE); return; } // they type in the Dressmaker: nothing changes under their fingers
    try {
      const r = await S.sync();
      if (r?.received || r?.changed) S.ctx.refresh(); // the screen follows, unless something is half typed
      if (!r && S.place?.state === 'in' && await S.whole.waiting()) { S.trouble = noToken(); S.tell(); }
      if (r && !timer && document.visibilityState === 'visible') { if (r.state === 'in') S.soon(S.ctx.onScreen() ? ON_SCREEN : ELSEWHERE); else if (r.state === 'asked' && S.ctx.onScreen()) S.soon(ASKED); }
    } catch (e) {
      S.trouble = e.status === 0 ? '' : e.message; S.tell(); // offline: the line says so by itself
      S.fails = (S.fails ?? 0) + 1;
      if (await S.whole.waiting()) S.soon(Math.min(TROUBLE[0] * 2 ** (S.fails - 1), TROUBLE[1]));
    }
  };
  /** Nobody has the Studio open: the Dressmaker's clients and the organization's are brought together, and it syncs. */
  S.quiet = async () => { if (S.place?.state === 'in' && can(S.role, 'designs') && linkDue(S)) await linkProfiles(S); await S.auto(); };
  /** A Studio tab is on screen: sync unless that was done just now. */
  S.touch = () => { if (Date.now() - (S.last ?? 0) > FRESH) S.soon(300); else if (!timer) S.soon(ON_SCREEN); };
  S.leaving = () => { if (timer && S.place?.state === 'in') S.auto(); }; // the app goes to the background: what waits goes now
  S.open();
  navigator.storage?.persist?.().catch(() => false); // the browser may not clear the records to make room for other sites
  clock.see(await S.whole.lastClock());
  await S.whole.takeOver();
  /** The person looks at the Studio: said in the log at most once an hour. A copy or a sync in the background opens it for nobody. */
  S.looked = async () => {
    const opened = (await box.get('opened')) ?? {};
    if (Date.now() - Date.parse(opened[user]) < HOUR) return;
    await S.whole.note('open'); await box.put('opened', { ...opened, [user]: new Date().toISOString() });
  };
  return S;
}

let current = null, whose = ''; // the one that is open, and for whom
const opening = new Map(); // room → its session
/** The Studio for the app's current user, in the room that is open for them, or in `room`. Another person signed in: their own role and keys. */
export async function session(ctx, room = null) {
  const user = ctx.user || 'owner', at = room ?? openRoom(user);
  if (whose !== user) { opening.clear(); whose = user; }
  if (!opening.has(at)) opening.set(at, open(ctx, user, at));
  let S;
  try { S = await opening.get(at); } catch (e) { opening.delete(at); throw e; }
  S.ctx = ctx;
  if (at === openRoom(user)) current = S;
  return S;
}
/**
 * Whether an owner let this device into an organization that it has no room for: [{ id, branch, role }]; without a `role` it was given
 * one beforehand, asks now, and waits. Nothing is taken over from there: the person is asked first (org-ui.js).
 */
export async function look(ctx) {
  const token = await ctx.token?.(), main = K.kv(SYNC);
  if (!token) return [];
  const self = await selfOf(main, (await ctx.deviceId?.().catch(() => null)) ?? null), repo = await ctx.repo(), at = (branch) => remote({ token, repo, branch }), no = new Set((await main.get('declined')) ?? []), out = [];
  for (const room of rooms()) {
    if (!rooms().includes(room)) continue; // taken off the phone meanwhile
    const box = K.kv(inRoom(SYNC, room), filesOf(room)), [org, place, joined] = await Promise.all(['org', 'place', 'joined'].map((k) => box.get(k)));
    if (org || place || joined) no.add(org?.branch ?? FIRST);
  }
  for (const branch of await branchesOf(at)) {
    if (no.has(branch)) continue;
    const j = await K.join({ rem: at(branch), me: { ...self }, user: ctx.user || 'owner', keys: {}, appDev: (await ctx.deviceId?.().catch(() => null)) ?? null, make: false, ask: 'given' }).catch((e) => { if (e.status === 0) throw e; return { state: 'none' }; }); // one that reads badly is none
    if (j.state === 'in' || j.state === 'asked') out.push({ id: j.file?.org?.id ?? idOn(branch), branch, role: j.role ?? null });
  }
  return out;
}
/** The person here does not want to be in the organization on `branch`: it is not offered again. They can still join it by its ID. */
export async function decline(branch) { const main = K.kv(SYNC); await main.put('declined', [...new Set([...((await main.get('declined')) ?? []), branch])]); }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') current?.soon(500); else current?.leaving(); });
window.addEventListener('online', () => current?.soon(500));
window.addEventListener('offline', () => current?.tell());
