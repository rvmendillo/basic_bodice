// Keys that stay (story 11.3; spec studio-data): the app closed and opened again, this device's Studio key and a render on its
// way are still there, in Safari's engine too, which reads an X25519 key kept in IndexedDB back as nothing. Made-up photos.
import { makeStudioKey, seal, open, unpackRequest, url64 } from '../../js/studio.js';
import { fakeGitHub } from '../helpers/github.mjs';

const REPO = 'made-up/atelier';
/** A page goes wrong (and the run fails) when an X25519 key is kept in IndexedDB as it is. `window.oldKeys`: a test that keeps one as versions before 1.54.1 did. */
export const guardKeys = () => {
  const holds = (v) => (v instanceof CryptoKey ? v.algorithm.name === 'X25519' : !!v && typeof v === 'object' && !ArrayBuffer.isView(v) && !(v instanceof Blob) && Object.values(v).some(holds));
  for (const m of ['put', 'add']) { const was = IDBObjectStore.prototype[m]; IDBObjectStore.prototype[m] = function keep(v, ...k) { if (!window.oldKeys && holds(v)) console.error('An X25519 key was kept in IndexedDB as it is: Safari loses it (js/keybox.js).'); return was.call(this, v, ...k); }; }
};

export async function keyChecks({ b, devices, ok, newPage, closePage, closeContext, provoked, URL0, at }) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }), site = fakeGitHub({ name: REPO }), studio = await makeStudioKey(), when = new Date().toISOString();
  site.write('studio.pub', `${url64(studio.publicRaw)}\n`, 'main');
  await ctx.route('https://api.github.com/**', async (route) => {
    const q = route.request(), u = new URL(q.url()), path = u.pathname.slice(`/repos/${REPO}`.length), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, accept', 'access-control-allow-methods': 'GET, PUT, POST, DELETE' };
    const a = q.method() === 'OPTIONS' ? { status: 204 } : path === '/commits' ? { status: 200, body: [{ commit: { committer: { date: when } } }] } : path.startsWith('/actions/secrets/') ? { status: 200, body: { updated_at: when } }
      : path.startsWith('/actions/') ? { status: 200, body: { workflow_runs: [] } } : site.handle(q.method(), path + u.search, q.postData() ? JSON.parse(q.postData()) : null);
    await route.fulfill({ status: a.status, headers, contentType: 'application/json', body: a.body ? JSON.stringify(a.body) : '' });
  });
  provoked.add(`keys: Failed to load resource: the server responded with a status of 404 (Not Found) @ /repos/${REPO}/git/ref/heads/studio`); // the studio branch, before the first photos
  /** The app opened anew: its page, with the Studio drawn and the render's part ready. */
  const opened = async (tag) => {
    const pg = await newPage(ctx, tag); await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
    if (await pg.isVisible('#view-measure .seg-mode')) await pg.click('#view-measure .seg-mode button[data-v=studio]');
    await pg.waitForSelector('#st-today .st-tiles, #st-today .st-cards');
    await pg.evaluate(async (url) => { const u = await import(url); u.setup({ token: async () => 'made-up', repo: () => ({ owner: 'made-up', repo: 'atelier' }), user: () => 'ana', look: () => ({ hair: 'bob02' }), save() {}, confirm: () => true, during: (f) => f() }); }, at('js/studioui.js'));
    return pg;
  };
  /** This device's Studio key as it is kept, opened with the app's own code: its public half, and whether the private one works. */
  const key = (pg) => pg.evaluate(async ([link, box, lib]) => {
    const { kv } = await import(link), { openPair } = await import(box), L = await import(lib), pair = await openPair(await kv().get('pair'));
    return pair && { pub: L.url64(pair.publicRaw), works: new TextDecoder().decode(await L.open(await L.seal(pair.publicRaw, new TextEncoder().encode('yes'), 't'), pair.privateKey, pair.publicRaw, 't')) === 'yes', out: pair.privateKey.extractable };
  }, [at('js/studio/link.js'), at('js/keybox.js'), at('js/studio.js')]);

  let pg = await opened('keys');
  const before = await key(pg);
  await pg.evaluate(async (url) => {
    const c = document.createElement('canvas'); c.width = c.height = 64; c.getContext('2d').fillRect(0, 0, 64, 64);
    const blob = await new Promise((done) => { c.toBlob(done, 'image/png'); });
    await (await import(url)).send([1, 2, 3].map((n) => new File([blob], `${n}.png`, { type: 'image/png' })));
  }, at('js/studioui.js'));
  const sent = site.paths('studio').find((p) => p.startsWith('requests/'));
  ok('keys: photos for a render go off, sealed', !!sent && (await pg.textContent('#studio-status')).startsWith('Sent.'), await pg.textContent('#studio-status'));
  await closePage(pg); // the app is closed; meanwhile the job makes the picture, sealed to the key in the request
  const priv = await crypto.subtle.importKey('jwk', { kty: 'OKP', crv: 'X25519', x: url64(studio.publicRaw), d: studio.secret }, { name: 'X25519' }, false, ['deriveBits']);
  const { reply } = unpackRequest(await open(site.text(sent, 'studio'), priv, studio.publicRaw, 'request')), pic = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const head = Buffer.from(JSON.stringify({ files: [['front.png', pic.length]] })), size = Buffer.alloc(4); size.writeUInt32BE(head.length);
  site.write(sent.replace('requests/', 'results/'), await seal(reply, Buffer.concat([size, head, pic]), 'result'), 'studio');

  pg = await opened('keys-again');
  const after = await key(pg);
  ok('keys: closed and opened again, this device has the same Studio key, and it can be used but not read out', !!before && after?.pub === before.pub && after.works && after.out === false, JSON.stringify([before, after]));
  await pg.evaluate(async (url) => { await (await import(url)).check('tap'); }, at('js/studioui.js'));
  ok('keys: closed and opened again, a render on its way is still known, and opens', (await pg.textContent('#studio-status')).startsWith('Your render is here.') && await pg.$$eval('#studio-result img', (l) => l.length) === 1, await pg.textContent('#studio-status'));
  await closePage(pg); pg = await opened('keys-third');
  await pg.evaluate(async (url) => { await (await import(url)).check('tap'); }, at('js/studioui.js'));
  ok('keys: and a render that came stays on this phone, sealed, until it is deleted', await pg.$$eval('#studio-result img', (l) => l.length) === 1, await pg.textContent('#studio-status'));
  await closeContext(ctx);
}
