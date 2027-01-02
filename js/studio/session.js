// The Studio open on this device for the signed-in person (story 11.0 G2, §4F): its keys, its encrypted store, the
// person's role, this device's place among the others, and the sync. Once this device is in the Studio the sync runs by
// itself: when a Studio tab opens, a few seconds after a change, now and then while it stays on screen, back in the app
// and back online. "Sync now" does the same at once, and is how a device first shares the Studio or asks to join.
import { openStore, idbBackend, newScopeKey } from './store.js';
import { hlcClock, remote } from './sync.js';
import * as K from './link.js';
import { ROLES, can, withOwner } from './roles.js';
import { LINKED, linkProfiles } from './people.js';
import { newPair, openPair } from '../keybox.js';
import { readAll } from './records.js';
import { guard } from './closing.js';
import { shortDay } from '../day.js';
import { logRound } from './logsync.js';

const req = (r) => new Promise((ok, no) => { r.onsuccess = r.onerror = () => (r.error ? no(r.error) : ok(r.result)); });
/** This device's Studio keys, made once and kept in IndexedDB (`bodice-studio-keys`); `replace`: kept in their place. */
async function localKeys(replace = null) {
  const open = indexedDB.open('bodice-studio-keys', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('k');
  const db = await req(open);
  try {
    let keys = replace ?? await req(db.transaction('k').objectStore('k').get('keys'));
    if (!keys || replace) { keys ??= { studio: await newScopeKey(), finance: await newScopeKey() }; await req(db.transaction('k', 'readwrite').objectStore('k').put(keys, 'keys')); }
    return { old: [], ...keys };
  } finally { db.close(); }
}
const ROLES_KEY = 'bodice-studio-roles';
const savedRoles = () => JSON.parse(localStorage.getItem(ROLES_KEY) ?? '{}');
const saveRoles = (r) => { localStorage.setItem(ROLES_KEY, JSON.stringify(r)); };
/** Roles of the people ([{ id }]) on a phone whose Studio is its own, with an owner among them. */
export function rolesFor(user, people = []) {
  const was = savedRoles(), roles = withOwner(was, user, people.map((p) => p.id));
  if (roles !== was) saveRoles(roles);
  return roles;
}
/** An id for this device in the Studio, safe in a file path: the approved device's own (js/devicekey.js), or a new one. */
const deviceName = (appDev) => (appDev ? appDev.replace(/[+/=]/g, (c) => ({ '+': '-', '/': '_', '=': '' })[c]) : crypto.randomUUID().slice(0, 8));
/** One sync at a time in the whole browser: another tab of the app may be at it. */
const alone = (fn) => (navigator.locks ? navigator.locks.request('bodice-studio-sync', { ifAvailable: true }, (l) => (l ? fn() : { state: 'busy' })) : fn());
const AFTER_CHANGE = 5000, ON_SCREEN = 120000, ASKED = 30000, FRESH = 60000, TROUBLE = [60000, 900000], HOUR = 3600000; // ms: when the sync runs by itself; how often the log says that a person opened the Studio

async function open(ctx, user) {
  const box = K.kv(), appDev = (await ctx.deviceId?.().catch(() => null)) ?? null; // this approved device's id (the notes' devices page)
  let device = await box.get('device'), pair = await openPair(await box.get('pair'));
  if (!device) { device = deviceName(appDev); await box.put('device', device); }
  if (!pair) { const made = await newPair(); await box.put('pair', made); pair = await openPair(made); }
  const clock = hlcClock(device), backend = idbBackend();
  const me = { device, pair, ...(await box.get('trust')), keep: () => box.put('trust', { root: me.root, turn: me.turn, good: me.good }) }; // what it knows of the Studio's owner (link.js join)
  const S = { ctx, user, box, device, pair, appDev, me, trouble: '', why: '', running: null, all: await localKeys(), place: (await box.get('place')) ?? null, roles: savedRoles, saveRoles };
  if (!S.place && await box.get('joined')) S.place = { state: 'in', role: savedRoles()[user] ?? 'seamstress', user, gen: null }; // synced before 1.54: the keys file says its role at the next sync
  const people = () => S.ctx.people?.() ?? [], alonePerson = () => people().length <= 1;

  /**
   * The person's role: on a phone in the Studio, what they were given here; the phone's own when nobody else on it has a role.
   * Anyone else is a seamstress until the owner gives them a role: a second person does not see the money.
   */
  const roleHere = () => {
    if (!S.place?.role) return rolesFor(user, people())[user] ?? 'seamstress';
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
    S.store = of(S.keys); S.whole = of(S.all); S.renew();
  };
  S.setKeys = async (keys) => { S.all = await localKeys(keys); S.open(); };
  S.setPlace = async (p) => { S.place = p; await box.put('place', p); };
  S.told = new Set(); // the status lines on screen (devices-ui.js)
  S.tell = () => { for (const f of S.told) f(); };

  // ---------- the sync ----------
  /** Why there is no token: none is shared, or this person cannot open the class notes it is shared through. */
  const noToken = () => (S.ctx.tokenShared() ? 'What you do here is kept on this phone. It is sent when someone who can open the class notes opens the Studio here.' : 'Sync needs a GitHub token: share one with every approved device in About › Publishing.');
  /** Take the place the keys file gives this device, its role and keys. Returns whether anything changed. */
  async function adopt(j) {
    const was = S.place, inside = !!was?.role;
    if (!j.first && was?.state === 'in' && was.gen === j.gen && was.role === j.role && !!S.all.finance === !!j.keys.finance) return false;
    await S.setKeys(await K.keepOld(j.keys, S.all, { own: !inside }));
    if (j.first || !inside || (j.keys.finance && !ROLES[was.role].finance)) await S.whole.resendAll(); // what was made here before the others could have it, with its own clocks: it replaces nothing newer
    saveRoles({ ...savedRoles(), [alonePerson() ? user : j.user]: j.role });
    await S.setPlace({ state: 'in', role: j.role, user: j.user, gen: j.gen });
    S.open();
    return true;
  }
  async function once(manual, force) {
    const token = await S.ctx.token?.();
    if (!token) { if (!manual) return null; throw new Error(noToken()); }
    const rem = remote({ token, repo: await S.ctx.repo() }), was = S.place;
    const j = await K.join({ rem, me, user, keys: S.all, appDev, back: await box.get('back'), force, make: manual && (!was?.role || was.role === 'owner'), ask: manual || 'given', owner: was?.role === 'owner' && S.role === 'owner' });
    if (j.state !== 'in') {
      if (j.state === 'none' && was?.role) throw new Error(`The Studio's files are not on GitHub any more: ${was.role === 'owner' ? 'Sync now puts them back' : 'its owner puts them back with Sync now'}.`);
      const state = j.state === 'asked' ? 'asked' : was?.role ? 'out' : null; // out: it was in, and was taken out
      const moved = state !== (was?.state ?? null);
      if (moved) await S.setPlace(state ? { ...was, state } : null);
      return { state: state ?? j.state, changed: moved };
    }
    if (was?.state === 'in' && S.all.finance && !j.keys.finance) { if (await S.whole.waiting()) await K.syncRound({ rem, box, store: S.whole, keys: S.all, device, clock }); await logRound({ rem, box, store: S.whole, keys: S.all, device }); } // its role lost money: what was recorded here before goes first, for after this there is no key for it
    const changed = await adopt(j);
    if (j.first && was && was.state !== 'in') S.ctx.toast('This device is the Studio\'s owner again. Everything on it goes to GitHub again.');
    await box.put('back', null);
    if (j.role === 'owner') { await K.welcome(rem, me, j.file); S.asking = Object.keys(j.file.requests ?? {}).length; } // devices given a role beforehand are let in with it
    if ((await box.get('outbox'))?.length) { await S.whole.resendAll(); await box.put('outbox', []); } // waiting since before 1.54, when changes were kept in a list of their own
    const retry = changed || !!(await box.get('retry')) || (await box.get('version')) !== (S.ctx.version ?? ''); // files that could not be read may be readable now
    if (retry) await box.put('retry', true);
    const r = await K.syncRound({ rem, box, store: S.whole, keys: S.all, device, clock, retry, manual });
    await box.put('retry', false); await box.put('version', S.ctx.version ?? '');
    const log = await logRound({ rem, box, store: S.whole, keys: S.all, device });
    if (log.mended) await S.whole.note('mended', { title: `${log.mended} ${log.mended === 1 ? 'entry was' : 'entries were'} missing or changed there` });
    if (r.received || changed) { S.renew(); S.untidy = true; S.ctx.changed?.(); if (can(S.role, 'designs')) await linkProfiles(S); } // clients from the other devices are in the Dressmaker too
    return { state: 'in', changed, ...r };
  }
  /** Forget the Studio this device was in (its owner started it again): it asks to join as a new one, with all it has. */
  S.forget = async () => {
    await Promise.all(['seen', 'unread', 'head', 'log'].map((k) => box.put(k, null)));
    Object.assign(me, { root: null, turn: 0, good: null }); await me.keep(); await S.setPlace(null);
  };
  /** Sync now: `manual` (the button) also shares the Studio, or asks to join it; `force`: the owner's own over another's. One at a time; the button waits for its turn. */
  S.sync = async ({ manual = false, force = false } = {}) => {
    if (S.running) { const r = await S.running.catch(() => null); if (!manual) return r; }
    S.running = S.ctx.during(() => alone(() => once(manual, force))).finally(() => { S.running = null; });
    try { const r = await S.running; S.trouble = ''; S.fails = 0; S.last = Date.now(); return r; } finally { S.tell(); }
  };
  let timer = null;
  /** Sync by itself in `ms`, once: several changes in a row go together. */
  S.soon = (ms) => { clearTimeout(timer); timer = setTimeout(S.auto, ms); };
  S.auto = async () => {
    clearTimeout(timer); timer = null;
    if (!navigator.onLine || S !== current) return;
    try {
      const r = await S.sync();
      if (r?.received || r?.changed) S.ctx.refresh(); // the screen follows, unless something is half typed
      if (!r && S.place?.state === 'in' && await S.whole.waiting()) { S.trouble = noToken(); S.tell(); }
      if (r && S.ctx.onScreen() && !timer) { if (r.state === 'in') S.soon(ON_SCREEN); else if (r.state === 'asked') S.soon(ASKED); }
    } catch (e) {
      S.trouble = e.status === 0 ? '' : e.message; S.tell(); // offline: the line says so by itself
      S.fails = (S.fails ?? 0) + 1;
      if (await S.whole.waiting()) S.soon(Math.min(TROUBLE[0] * 2 ** (S.fails - 1), TROUBLE[1]));
    }
  };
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

let current = null, opening = null;
/** The Studio for the app's current user (another person signed in: their own role and keys). */
export async function session(ctx) {
  const user = ctx.user || 'owner';
  if (opening?.user !== user) opening = { user, made: open(ctx, user) };
  try { current = await opening.made; } catch (e) { opening = null; throw e; }
  current.ctx = ctx;
  return current;
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') current?.soon(500); else current?.leaving(); });
window.addEventListener('online', () => current?.soon(500));
window.addEventListener('offline', () => current?.tell());
