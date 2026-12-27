// The Studio render's sheet (story 10.7): set up the studio, send photos, and get the render back. Loaded on demand.
// The photos are redrawn as JPEG here (no location or other details), sealed to the studio key and sent to the
// repository's studio branch; the render comes back sealed to a one-time key that never leaves this phone and is
// deleted from GitHub once fetched. The one-time key (not extractable) and the last render, still sealed to it, are kept in
// IndexedDB: each person's own on a shared phone, never in a backup, and gone with "Delete this render".
import * as S from './studio.js';

const $ = (s) => document.querySelector(s);
const DB = 'bodice-studio', STORE = 'pending';
function db() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = r.onerror = () => (r.error ? no(r.error) : ok(r.result));
  });
}
async function store(mode, fn) {
  const d = await db();
  try {
    return await new Promise((ok, no) => { const t = d.transaction(STORE, mode), r = fn(t.objectStore(STORE)); t.oncomplete = t.onerror = () => (t.error ? no(t.error) : ok(r?.result)); });
  } finally { d.close(); }
}
const mine = (what) => `${what}:${deps.user()}`;
const read = (key) => store('readonly', (s) => s.get(key)), keep = (key, v) => store('readwrite', (s) => s.put(v, key));
/** The render on its way: { id, reply (its one-time key), at }. Before 1.54 it had no person's name on it. */
export const pending = async () => (await read(mine('render'))) ?? read('render');
const drop = () => store('readwrite', (s) => { s.delete('render'); return s.delete(mine('render')); });

let deps = null, urls = [];
const PIN = 'bodice.studio.pin.v1'; // the studio's public key this phone trusts (public, not a secret)
export const limits = { bytes: 15e6 }; // what one request may carry (GitHub's API takes the file in one go)
/** A photo as JPEG bytes, at most 1600 px: redrawn, so nothing but the picture goes (no location, no camera details). */
export async function asJpeg(file, max = 1600) {
  let bm;
  try { bm = await createImageBitmap(file); } catch { throw new Error(`${file.name || 'A photo'} could not be read here: choose JPEG photos (on iPhone, Settings › Camera › Formats › Most Compatible).`); }
  const k = Math.min(1, max / Math.max(bm.width, bm.height));
  const c = new OffscreenCanvas(Math.round(bm.width * k), Math.round(bm.height * k));
  c.getContext('2d').drawImage(bm, 0, 0, c.width, c.height); bm.close?.();
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.85 })).arrayBuffer());
}

const say = (t) => { $('#studio-status').textContent = t; };
const auth = async () => { const t = await deps.token(); if (!t) throw new Error('The render needs a GitHub token: share one with every approved device in About › Publishing.'); return { token: t, repo: deps.repo() }; };

function clear() {
  for (const u of urls) URL.revokeObjectURL(u);
  urls = []; $('#studio-result').replaceChildren(); $('#studio-result').hidden = $('#studio-last').hidden = true;
}
function show(files) {
  clear();
  const box = $('#studio-result');
  for (const [name, bytes] of Object.entries(files)) {
    const clip = name.endsWith('.mp4'), blob = new Blob([bytes], { type: clip ? 'video/mp4' : 'image/png' }), u = URL.createObjectURL(blob); urls.push(u);
    const what = clip ? 'turning clip' : `${name.replace('.png', '')} picture`, el = document.createElement(clip ? 'video' : 'img');
    el.src = u; el.className = 'studio-shot';
    if (clip) { el.controls = true; el.loop = true; el.muted = true; el.playsInline = true; el.setAttribute('aria-label', 'Your render, turning'); } else el.alt = `Your render: the ${what}`;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'studio-save'; b.textContent = `Save the ${what}`;
    b.onclick = () => deps.save(blob, `studio-${name}`); // on an iPhone: the share sheet, so it can go to Photos
    box.append(el, b);
  }
  box.hidden = $('#studio-last').hidden = false;
}

let timer = 0, looking = null, sending = false;
/** Check again every 20 seconds while the sheet is open and a render is on its way. */
function watch() { clearTimeout(timer); timer = setTimeout(check, 20000, 'auto'); }
/** The render on its way (`on`), how far the job is (`part` 0 to 1, null: not known), and Try again when it has stopped. */
function progress(on, { part = null, stopped = false } = {}) {
  const bar = $('#studio-bar'); bar.hidden = part === null; bar.value = part ?? 0;
  $('#studio-waiting').hidden = !on; $('#studio-again').hidden = !stopped;
}
/** The last render, from this phone. */
async function showLast() {
  const key = mine('last'), last = await read(key);
  if (!last || !$('#studio-result').hidden) return;
  try { show(await S.openRender(last.sealed, last.reply)); } catch (e) { await store('readwrite', (s) => s.delete(key)); say(e.message); }
}
/** Look for the render on its way, one look at a time (the sheet's own and a tap would each take the render from the other). `how`: 'auto', 'tap', or the sheet opened. */
export function check(how) { if (!how) showKey(); return looking ??= look(how).finally(() => { looking = null; }); }
async function look(how) {
  if (how === 'auto' && !$('#sheet-studio')?.open) return false; // the sheet was closed: stop watching
  await showLast();
  const p = await pending();
  if (!p) { progress(false); return false; }
  try {
    const a = await auth(), got = await S.fetchRender(p.id, p.reply, a);
    if (got) {
      await keep(mine('last'), { ...p, sealed: got.sealed }); await drop(); show(got.files); progress(false);
      say(`Your render is here. It stays on this phone, encrypted, until you delete it or the next one comes.${got.deleted ? ' It was deleted from GitHub.' : ' GitHub did not delete it: delete results/ on the studio branch.'}`);
      return true;
    }
    const at = S.progressWords(await S.renderProgress({ ...a, since: p.at }).catch(() => null), p.at);
    progress(true, at);
    say(at.stopped ? `${at.words} Your photos are still on GitHub, sealed: Try again sends them for a new render.` : at.words);
    if (!at.stopped) watch();
  } catch (e) {
    say(e.message); progress(!e.failed);
    if (e.failed) await drop(); else watch(); // no connection just now: the render is still on its way
  }
  return false;
}
/** The same sealed photos for a new job: nothing to choose again. */
export const again = () => alone('#studio-again', async () => {
  await looking; const p = await pending();
  say('Sending the same photos again…');
  const at = await S.resendRender(p.id, await auth());
  if (at === null) { await drop(); progress(false); return say('Those photos are no longer on GitHub. Choose them again.'); }
  await keep(mine('render'), { ...p, at }); progress(true, { part: 0 });
  say('Sent again. The progress shows here while this sheet is open.'); watch();
}, say);
/** Stop waiting: the photos leave GitHub too, and the one-time key goes, so nobody can open that render. */
export const forget = () => alone('#studio-cancel', async () => {
  await looking; const p = await pending(); if (!p) return; // it came just now
  clearTimeout(timer); await drop(); progress(false);
  const gone = await S.forgetRender(p.id, await auth()).catch(() => false);
  say(gone ? 'Forgotten, and the photos are off GitHub.' : 'Forgotten on this phone. The sealed photos could not be taken off GitHub just now; they go when the studio next runs.');
}, say);
/** Delete the last render from this phone. */
export const remove = () => alone('#studio-delete', async () => {
  if (!deps.confirm('Delete this render from this phone? To see it again, the photos must be sent again.')) return;
  await store('readwrite', (s) => s.delete(mine('last'))); clear(); say('The render is deleted from this phone.');
}, say);

/** One tap at a time on this button, while `fn` runs; an update waits for it. */
async function alone(button, fn, tell) {
  const b = $(button); if (b.disabled) return;
  b.disabled = true;
  try { await deps.during(fn); } catch (e) { tell(e.message); } finally { b.disabled = false; }
}
const sayKey = (t) => { $('#studio-key').textContent = t; };
const day = (t) => new Date(t).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
let offered = null; // the new key whose code is on the screen: only that one can be accepted
const isNew = (raw) => { const pin = localStorage.getItem(PIN); return !!pin && !!raw && S.url64(raw) !== pin; };
/** The studio key's state in words, and Use the new key when it is not the one this phone trusts. Returns the state, with `trouble` when photos must not be sent. */
async function keyState(a) {
  const st = await S.studioState(a), code = st.raw && await S.safetyCode(st.raw), changed = isNew(st.raw);
  offered = changed ? S.url64(st.raw) : null; $('#studio-use').hidden = !changed;
  const trouble = S.keyTrouble(st) ?? (changed ? `The studio has a new key. Its code is ${code}. If the phone that made it shows the same code, tap Use the new key. If nobody made one, do not send photos: someone else can change this repository, so make a new GitHub token.` : null);
  sayKey(trouble ?? `The studio is set up${st.made ? ` since ${day(st.made)}` : ''}. Key code ${code}.${st.saved === undefined ? ' This GitHub token may not check its secret.' : ''}`);
  return { ...st, code, trouble };
}
const showKey = async () => { try { await keyState(await auth()); } catch (e) { sayKey(e.message); } };
export const useNewKey = () => alone('#studio-use', async () => {
  localStorage.setItem(PIN, offered); await keyState(await auth()); say('This phone now uses the new studio key.');
}, sayKey);

/** A new studio key, its secret saved in GitHub by the app; shown to paste only when the token may not save it. */
export const setUp = () => alone('#studio-setup', async () => {
  const a = await auth(); sayKey('Looking at the studio key…');
  const st = await keyState(a);
  if (st.raw && !deps.confirm(`The studio already has a key${st.made ? `, made ${day(st.made)}` : ''}. Make a new one? Photos already sent can then no longer be opened, and every other phone has to accept the new key.`)) return;
  sayKey('Making the key and saving it in GitHub…');
  const { publicRaw, secret } = await S.setUpStudio(a), code = await S.safetyCode(publicRaw);
  localStorage.setItem(PIN, S.url64(publicRaw)); offered = null; $('#studio-use').hidden = true; // this phone trusts the key it made
  $('#studio-secret').value = secret ?? ''; $('#studio-secret-group').hidden = !secret;
  sayKey(secret ? `The key is made (code ${code}), but this GitHub token may not save its secret. Copy the secret below into the repository: Settings › Secrets and variables › Actions › New repository secret, named STUDIO_KEY. It is shown once and not kept on this phone.`
    : `The studio is set up: its secret is saved in GitHub, and there is nothing to copy. Key code ${code}. You can send photos now.`);
}, sayKey);

/** Send photos for a render; one sending at a time, and an update waits for it. */
export async function send(files) {
  if (sending) return;
  sending = true;
  await deps.during(() => sendNow(files)); sending = false;
}
async function sendNow(files) {
  try {
    if (files.length < 3 || files.length > 22) throw new RangeError('Choose 3 to 22 photos of your face: front, turned a little either way, and in profile.');
    if (await pending()) throw new Error('A render is already on its way: check for it first.');
    const a = await auth(), { raw: studioRaw, code, trouble } = await keyState(a);
    if (trouble) throw new Error(trouble);
    const first = localStorage.getItem(PIN) ? '' : ` This phone uses this studio key for the first time: its code is ${code}, the same as on the phone that made it.`;
    if (!deps.confirm(`Send ${files.length} photos to the studio? They go to GitHub, sealed so that only this repository's studio job can open them, and are deleted once rendered.${first}`)) return;
    const photos = [];
    for (const [i, f] of [...files].entries()) { say(`Preparing photo ${i + 1} of ${files.length}…`); photos.push(await asJpeg(f)); }
    if (photos.reduce((n, p) => n + p.length, 0) > limits.bytes) throw new RangeError('Those photos are too large together: choose fewer (12 is plenty).');
    localStorage.setItem(PIN, S.url64(studioRaw)); // first use on this phone: trust this key from now on
    say(`Sending ${files.length} photos, sealed…`);
    const own = { ...await S.newRender(), at: Date.now() };
    await keep(mine('render'), own); // first: should the app close now, the render can still be opened
    try { await keep(mine('render'), { ...own, at: await S.submitRender(photos, deps.look(), { ...own, studioRaw, ...a }) }); } catch (e) { await drop(); throw e; }
    progress(true, { part: 0 }); say(`Sent. Your render takes about ${S.USUAL.tools + S.USUAL.pictures} minutes. The progress shows here while this sheet is open; you can also close the app and look later.`);
    watch();
  } catch (e) { say(e.message); }
}

/** Wire the sheet: deps { token(), repo(), user(), look(), save(blob, name), confirm(text), during(fn): an update waits while fn runs }. */
export function setup(d) {
  deps = d;
  $('#studio-setup').onclick = () => setUp();
  $('#studio-copy').onclick = async () => { try { await navigator.clipboard.writeText($('#studio-secret').value); say('Copied. Paste it as the STUDIO_KEY secret.'); } catch { $('#studio-secret').select(); } };
  $('#studio-pick').onclick = () => $('#studio-file').click();
  $('#studio-file').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) send(f); };
  $('#studio-check').onclick = () => check('tap');
  $('#studio-again').onclick = again; $('#studio-cancel').onclick = forget; $('#studio-delete').onclick = remove; $('#studio-use').onclick = useNewKey;
  $('#sheet-studio').addEventListener('close', () => { $('#studio-secret').value = ''; $('#studio-secret-group').hidden = true; clear(); say(''); });
}
