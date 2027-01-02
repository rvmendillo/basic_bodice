// When this device backs itself up to GitHub, and About › Backup on GitHub (stories 11.6, 11.8; spec own-copies): what goes into a copy
// (js/copies.js makes it), the notice the person reads before the first one leaves the phone, the switch, the list of copies to
// restore from, and putting one back. The copies' key comes from the passkey the person opens the app with: no other is made, and who
// came in with the passphrase is asked for it when they want one. The same face check opens the GitHub token: nothing is typed.
import { copyPlace, makeCopy, copyState, findCopies, readCopy, deleteCopies, markOf } from './copies.js';
import { kv } from './kv.js';
import { readJSON, writeJSON } from './store.js';
import { sanitize, mergeProfiles, isFresh } from './profiles.js';
import { IN_BODY } from './measures.js';

export const COPIES_KEY = 'bodice.copies.v1'; // { user: { on, told } }: each person's own choice, and when they read the notice
const QUIET = 45000, EVERY = 600000, SOONER = 60000; // ms: after an unlock or a change; between two copies; before another one when the app goes to the background
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
/** When a copy was made, as one says it: "today, 2:05 PM", "Jan 1, 6:20 PM". */
export const when = (iso, now = new Date()) => { const d = new Date(iso); return `${d.toDateString() === now.toDateString() ? 'today' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, ${d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`; };
/** What is in a copy, in a line. */
export const inside = ({ ids, studio, counts }) => [plural(ids.length, 'profile'), studio && `the Studio with ${plural(counts.records, 'record')}${counts.files ? ` and ${plural(counts.files, 'photo')}` : ''}`].filter(Boolean).join(', ');
/** A profile as it goes into a copy: without the numbers fitted to a face from a photo (constitution VI: a face stays on the phone). */
const faceless = (p) => { if (!p.look) return p; const { face: _f, shape: _s, ...look } = p.look; return { ...p, look }; }; // eslint-disable-line no-unused-vars
/** Which profile of a copy is which one here, when they are the same client's but were made apart: { theirs: { id, keys, body } } (profiles.js mergeProfiles). Both are links as js/studio/people.js keeps them. */
export function sameClients(theirs, mine) {
  const of = (id, all) => ({ id, keys: all.filter((k) => !k.startsWith(IN_BODY)), body: all.filter((k) => k.startsWith(IN_BODY)).map((k) => k.slice(IN_BODY.length)) });
  const here = new Map(Object.entries(mine).map(([id, l]) => [l.client, of(id, Object.keys(l.values))])), same = {};
  for (const [id, l] of Object.entries(theirs)) { const q = here.get(l.client); if (q && q.id !== id) same[id] = q; }
  return same;
}

/**
 * The copies of the person in the app. `ctx`: me() → { user, passkey (the one that opens the app), key (null until Face ID was asked) },
 * or null when their lock has no passkey; ask() asks for that one; face() asks for any passkey and gives { key }; shared(): a token is in the notes; approved(); token(); repo(); data(), put(data); studio(make, room) → their Studio in a room (js/studio/rooms.js) or null; where() (this
 * device's name); version; quiet() (nothing is open or half typed); during(fn); toast(); sheet(id, open).
 */
export function ownCopies(ctx) {
  const box = kv('bodice-copies'), $ = (id) => document.getElementById(id), ms = (n) => window.__copyMs ?? n;
  const el = (tag, text, cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
  let timer = null, running = null, made = 0, trouble = '';
  const all = () => readJSON(COPIES_KEY) ?? {}, mine = () => all()[ctx.me()?.user] ?? {}, choose = (what) => { const { user } = ctx.me(); writeJSON(COPIES_KEY, { ...all(), [user]: { ...all()[user], ...what } }); };
  const slot = () => { const { user, passkey } = ctx.me(); return `${user}:${passkey}`; }, on = () => !!ctx.me() && ctx.approved() && mine().on !== false;
  /** The copies' key; who came in with the passphrase is asked for Face ID once, who has no passkey here for any of theirs. */
  const mineKey = async () => { if (!ctx.me()) return (await ctx.face()).key; if (!ctx.me().key) await ctx.ask(); return ctx.me().key; };
  const place = async () => { const token = await ctx.token(); return token ? copyPlace({ token, repo: await ctx.repo() }) : null; };

  /** What the person has here now, for a copy: { things, head }. */
  async function everything(key) {
    const data = ctx.data(), things = new Map();
    for (const p of data.profiles) { const q = faceless(p), { updated: _u, ...rest } = q; things.set(`p:${p.id}`, { v: await markOf(rest), get: async () => q }); } // eslint-disable-line no-unused-vars -- saved again without a change, it is the same
    const studio = await ctx.studio() && await (await import('./studio/whole.js')).everyStudio(ctx.studio, { box, key });
    for (const [k, x] of studio?.things ?? []) things.set(k, x);
    return { things, head: { version: ctx.version, prefs: data.prefs, current: data.current, ids: data.profiles.map((p) => p.id), studio: studio?.head ?? null, counts: studio?.counts ?? {} } };
  }
  const noToken = (what) => new Error(ctx.shared() ? `${what} needs the GitHub token, which is in the class notes: open them once.` : `${what} needs a GitHub token: share one with every approved device, under Publishing.`);
  async function once() {
    const to = await place(), { key } = ctx.me(), at = slot();
    if (!to) throw noToken('The backup');
    const done = await makeCopy({ place: to, key, box, slot: at, ...await everything(key), where: ctx.where() });
    made = Date.now(); trouble = '';
    return done;
  }
  /** Make a copy now, one at a time in the whole browser: what changed since the last one, or null. */
  const copy = () => (running ??= ctx.during(() => (navigator.locks ? navigator.locks.request('bodice-own-copy', once) : once())).finally(() => { running = null; }));

  /** Before the first copy leaves the phone the person reads what it is, once; resolves to whether they keep it on. Copies of theirs from another device are offered there too. */
  async function tell() {
    const there = await place().then((to) => findCopies(to, ctx.me().key)).catch(() => []), sheet = $('sheet-copy'), newest = there[0];
    $('copy-found').hidden = !newest || !isFresh(ctx.data());
    if (newest) $('copy-found-what').textContent = `A backup of yours is there, from ${newest.where || 'another device'} (${when(newest.copies[0].at)}): ${inside(newest.copies[0].head)}.`;
    return new Promise((done) => {
      const answer = (yes) => { choose({ on: yes, told: new Date().toISOString() }); ctx.sheet('sheet-copy', false); draw(); done(yes); };
      $('copy-yes').onclick = () => answer(true); $('copy-no').onclick = () => answer(false);
      $('copy-found-go').onclick = async () => { answer(true); await restore(newest, newest.copies[0]); };
      sheet.onclose = () => { if (!mine().told) done(false); }; // closed without an answer: asked again the next time
      ctx.sheet('sheet-copy', true);
    });
  }
  const wait = (n) => { clearTimeout(timer); timer = setTimeout(auto, n); };
  /** A copy by itself, when everything it needs is here; otherwise it waits, and says nothing. */
  async function auto() {
    clearTimeout(timer); timer = null;
    if (!on() || !ctx.me().key || !navigator.onLine) return; // the switch, an unlock or the connection calls it again
    try {
      if (!await ctx.token()) return;
      if (!mine().told && !ctx.quiet()) { wait(ms(QUIET)); return; }
      if (!mine().told && !await tell()) return;
      await copy();
    } catch (e) { if (e.status !== 0) { trouble = e.message; wait(ms(EVERY)); } } // without a connection it waits for one
    draw();
  }

  // ---------- About › Backup on GitHub ----------
  /** How it stands, in a few words. */
  const state = async () => {
    const last = ctx.me() && await copyState(box, slot());
    return running ? 'Backing up…' : !ctx.me() || !ctx.approved() ? 'Needs Face ID on an approved device' : mine().on === false ? `Off${last ? `: the last one is from ${when(last.at)}` : ''}` : last ? when(last.at) : 'None yet';
  };
  const sayState = async () => {
    const why = trouble || (on() && !ctx.me().key ? 'You came in with the passphrase: the next one waits for your Face ID. Back up to GitHub now asks for it.' : '');
    $('copy-state').textContent = await state();
    $('copy-why').textContent = why; $('copy-why').hidden = !why;
  };
  function draw() {
    const may = !!ctx.me() && ctx.approved();
    $('copy-on').checked = on(); $('copy-on').disabled = !may; $('copy-now').disabled = !may || !!running;
    return sayState();
  }
  /** Do what a button asks: what is wrong is said, and the page is right again after it. */
  const act = (fn) => async () => { try { await fn(); } catch (e) { ctx.toast(e.message); } draw(); };
  async function now() {
    await mineKey();
    if (!mine().told) choose({ told: new Date().toISOString() }); // they read it here
    const run = copy(); draw();
    const done = await run;
    ctx.toast(done ? `Backed up to GitHub, encrypted: ${done.sent ? plural(done.sent, 'thing') : 'the settings'} had changed.` : 'The backup on GitHub is up to date.');
  }
  /** The copies that this person's Face ID opens, each with Restore. With none, another passkey can be tried. */
  async function list(other = false) {
    const key = other ? (await ctx.face()).key : await mineKey(), to = await place(), box_ = $('copy-list');
    if (!to) throw noToken('Restoring');
    box_.replaceChildren(el('div', 'Looking…', 'cell muted'));
    const found = await findCopies(to, key).catch((e) => { box_.replaceChildren(); throw e; });
    const rows = found.flatMap((from) => from.copies.map((c) => {
      const row = el('div', '', 'cell copy-row'), text = el('span', '', 'cell-label'), b = el('button', 'Restore', 'nav-text copy-restore');
      text.append(el('span', `${from.where || 'A device'}, ${when(c.at)}`), document.createElement('br'), el('small', inside(c.head)));
      b.type = 'button'; b.setAttribute('aria-label', `Restore the backup of ${when(c.at)}`);
      b.onclick = act(() => restore(from, c, key));
      row.append(text, b); return row;
    }));
    if (!rows.length) { const b = el('button', 'Look with another passkey', 'cell cell-button'); b.type = 'button'; b.onclick = act(() => list(true)); rows.push(el('div', 'No backup on GitHub opens with this Face ID passkey.', 'cell muted'), b); }
    box_.replaceChildren(...rows);
  }
  /** Put copy `c` of device `from` back here: what is newer here stays, nothing here is deleted. */
  async function restore(from, c, key = ctx.me().key) {
    ctx.toast(`Restoring the backup of ${when(c.at)}…`, null, null, 0);
    await ctx.during(async () => {
      const profiles = new Map(), { head } = c, back = head.studio && await (await import('./studio/whole.js')).everyStudioBack(ctx.studio, head.studio);
      await readCopy(await place(), key, from, c, async (k, v) => { if (k.startsWith('p:')) profiles.set(k.slice(2), v); else await back?.take(k, v); }, (i, n) => { if (n > 3) ctx.toast(`Restoring the backup of ${when(c.at)}: ${Math.round((100 * i) / n)}%`, null, null, 0); });
      const theirs = sanitize({ profiles: head.ids.map((id) => profiles.get(id)).filter(Boolean), prefs: head.prefs, current: head.current });
      const r = mergeProfiles(ctx.data(), theirs, Object.assign({}, ...((await back?.links()) ?? []).map(([links, here]) => sameClients(links, here)))), { ids } = r;
      ctx.put(r.data);
      const done = await back?.end((links, here) => { const out = { ...here }; for (const [id, l] of Object.entries(links)) if (ids[id]) out[ids[id]] ??= l; return out; });
      ctx.toast(`Restored the backup of ${when(c.at)}: ${inside(head)}. What was newer here stays.${done?.unread ? ` ${plural(done.unread, 'record')} could not be opened.` : ''}`);
    });
    wait(ms(QUIET));
  }
  async function remove() {
    const key = await mineKey(), to = await place();
    if (!to) throw noToken('Deleting them');
    if (!window.confirm('Delete every backup on GitHub that your Face ID opens, also those of your other devices? This turns the one of this device off. What is on your devices stays.')) return;
    if (ctx.me()) choose({ on: false });
    clearTimeout(timer); timer = null; await running?.catch(() => {}); // one on its way would put the branch there again
    const n = await deleteCopies(to, key, box, ctx.me() ? slot() : '');
    $('copy-list').replaceChildren();
    ctx.toast(n ? `Deleted from GitHub: the backups of ${plural(n, 'device')}.` : 'There were no backups of yours on GitHub.');
  }
  $('copy-on').onchange = act(async () => { const yes = $('copy-on').checked; choose({ on: yes, told: new Date().toISOString() }); if (yes) { await mineKey(); wait(0); } });
  $('copy-now').onclick = act(now); $('copy-find').onclick = act(() => list()); $('copy-delete').onclick = act(remove);
  addEventListener('online', () => { if (on()) wait(ms(QUIET)); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && timer && on() && mine().told && Date.now() - made > ms(SOONER)) auto(); }); // what waits goes now, if the phone lets it
  return {
    /** Something changed, or the app was unlocked: a copy follows, at most every ten minutes. */
    soon() { if (!timer && on()) wait(Math.max(ms(QUIET), made + ms(EVERY) - Date.now())); },
    draw, state, now,
  };
}
/** The person is no longer on this device: their choice goes with them (their copies on GitHub stay, until they are deleted). */
export function dropCopies(user) { const { [user]: _gone, ...rest } = readJSON(COPIES_KEY) ?? {}; writeJSON(COPIES_KEY, rest); } // eslint-disable-line no-unused-vars
