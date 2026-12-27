// The Studio render's sheet (story 10.7): set up the studio, send photos, and get the render back. Loaded on demand.
// The photos are redrawn as JPEG here (no location or other details), sealed to the studio key and sent to the
// repository's studio branch; the render comes back sealed to a one-time key that never leaves this phone and is
// deleted from GitHub once fetched. The one-time key waits in IndexedDB (not extractable) until the render is back.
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
export const pending = () => store('readonly', (s) => s.get('render'));
const keep = (v) => store('readwrite', (s) => s.put(v, 'render'));
const drop = () => store('readwrite', (s) => s.delete('render'));

const PIN = 'bodice.studio.pin.v1'; // the studio's public key this phone trusts (public, not a secret)
export const EXPIRES = 26 * 3600e3; // the job deletes a render not fetched within a day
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

let deps = null, urls = [];
const say = (t) => { $('#studio-status').textContent = t; };
const auth = async () => { const t = await deps.token(); if (!t) throw new Error('Keep a GitHub token first (About › Publishing), or open the class notes once to use the shared one.'); return { token: t, repo: deps.repo() }; };

function show(files) {
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  const box = $('#studio-result'); box.replaceChildren();
  for (const [name, bytes] of Object.entries(files)) {
    const u = URL.createObjectURL(new Blob([bytes], { type: name.endsWith('.mp4') ? 'video/mp4' : 'image/png' })); urls.push(u);
    const el = document.createElement(name.endsWith('.mp4') ? 'video' : 'img');
    el.src = u; el.className = 'studio-shot';
    if (el.tagName === 'VIDEO') { el.controls = true; el.loop = true; el.muted = true; el.playsInline = true; el.setAttribute('aria-label', 'The render, turning'); } else el.alt = `The render: ${name.replace('.png', '').replace('-', ' ')}`;
    const a = document.createElement('a'); a.href = u; a.download = `studio-${name}`; a.textContent = `Save ${name}`; a.className = 'studio-save';
    box.append(el, a);
  }
  box.hidden = false;
}

let timer = 0;
/** Check again every 20 seconds while the sheet is open and a render is on its way. */
function watch() { clearTimeout(timer); timer = setTimeout(check, 20000, true); }
export async function check(auto = false) {
  if (auto && !$('#sheet-studio')?.open) return false; // the sheet was closed: stop watching
  const p = await pending();
  if (!p) return false;
  try {
    const got = await S.fetchRender(p.id, p.reply, await auth());
    if (!got) {
      if (Date.now() - p.at > EXPIRES) { await drop(); say('That render was not fetched within a day and has expired: send the photos again.'); return false; }
      const pr = await S.renderProgress({ ...(await auth()), since: p.at }).catch(() => null), mins = Math.max(0, Math.round((Date.now() - p.at) / 60000));
      const where = !pr ? 'It takes about 10–20 minutes.' : pr.status === 'queued' ? 'Waiting for a GitHub runner to start.'
        : pr.status === 'in_progress' ? `Step ${Math.min(pr.done + 1, pr.steps)} of ${pr.steps}: ${pr.step}.` : pr.conclusion === 'failure' ? 'The studio job failed: see Actions › studio on GitHub.' : 'Finishing: the render is being saved.';
      say(`Your render is being made (sent ${mins} min ago). ${where} This updates by itself while this sheet is open.`); watch(); return false;
    }
    await drop(); show(got.files);
    say(got.deleted ? 'Your render is here. It was deleted from GitHub when it came; save what you want to keep.' : 'Your render is here, but GitHub did not delete it: delete results/ on the studio branch, or it goes within a day.');
    return true;
  } catch (e) { if (e.failed) await drop(); say(e.message); return false; }
}

export async function setUp() {
  try {
    const a = await auth(), k = await S.makeStudioKey();
    await S.publishStudioKey(k.publicRaw, a);
    localStorage.setItem(PIN, S.url64(k.publicRaw)); // this phone trusts the key it made
    $('#studio-secret').value = k.secret; $('#studio-secret-group').hidden = false;
    say('The studio key is made. Copy the secret below into the repository (Settings › Secrets and variables › Actions › New repository secret, named STUDIO_KEY). It is shown once and not kept on this phone.');
  } catch (e) { say(e.message); }
}

export async function send(files) {
  try {
    if (files.length < 3 || files.length > 22) throw new RangeError('Choose 3 to 22 photos of your face: front, turned a little either way, and in profile.');
    if (await pending()) throw new Error('A render is already on its way: check for it first.');
    const a = await auth(), studioRaw = await S.studioKey({ ...a, pinned: localStorage.getItem(PIN) });
    if (!studioRaw) throw new Error(S.NO_KEY);
    if (!deps.confirm(`Send ${files.length} photos to the studio? They go to GitHub, sealed so that only this repository's studio job can open them, and are deleted once rendered.`)) return;
    say('Preparing the photos…');
    const photos = [];
    for (const f of files) photos.push(await asJpeg(f));
    if (photos.reduce((n, p) => n + p.length, 0) > limits.bytes) throw new RangeError('Those photos are too large together: choose fewer (12 is plenty).');
    localStorage.setItem(PIN, S.url64(studioRaw)); // first use on this phone: trust this key from now on
    say('Sending…');
    const { id, reply } = await S.submitRender(photos, deps.look(), { studioRaw, ...a });
    await keep({ id, reply, at: Date.now() });
    say('Sent. Your render takes about 10–20 minutes; this sheet checks for it when you open it.');
  } catch (e) { say(e.message); }
}

/** Wire the sheet: deps { openSheet, token(), repo(), look(), confirm(text) }. */
export function setup(d) {
  deps = d;
  $('#studio-setup').onclick = () => setUp();
  $('#studio-copy').onclick = async () => { try { await navigator.clipboard.writeText($('#studio-secret').value); say('Copied. Paste it as the STUDIO_KEY secret.'); } catch { $('#studio-secret').select(); } };
  $('#studio-pick').onclick = () => $('#studio-file').click();
  $('#studio-file').onchange = (e) => { const f = [...e.target.files]; e.target.value = ''; if (f.length) send(f); };
  $('#studio-check').onclick = () => check();
  $('#studio-cancel').onclick = async () => { await drop(); say('Forgotten on this phone. A render already on its way is deleted from GitHub within a day.'); };
  $('#sheet-studio').addEventListener('close', () => { $('#studio-secret').value = ''; $('#studio-secret-group').hidden = true; for (const u of urls) URL.revokeObjectURL(u); urls = []; $('#studio-result').replaceChildren(); $('#studio-result').hidden = true; });
}
