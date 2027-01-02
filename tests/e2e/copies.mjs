// A person's own copies on GitHub in the browser (story 11.6; spec own-copies): an approved phone with the Studio's owner on it
// tells once what it will do, copies itself, is cleared, and has everything back from the copy; then the switch, the list and
// deleting. The engine itself: copies.test.mjs. Made-up people and business only (constitution VII).
import { sharedStudio, REPO } from './studio.mjs';
import { inspect } from './inspect.mjs';

const copiesOn = (site) => [...site.refs.keys()].filter((b) => b.startsWith('copy-'));

export async function copiesChecks({ ok, axe, closeContext, provoked, smallTargets, OUT, ...kit }) {
  const { site, studio, phone, approveHere } = await sharedStudio({ provoked, ...kit });
  const own = await phone('copies'), { pg, ctx } = own; await ctx.addInitScript(() => { window.__copyMs = 300; });
  const state = (t) => pg.waitForFunction((x) => document.querySelector('#copy-state').textContent.startsWith(x), t, { timeout: 15000 }).catch(async () => { throw new Error(`copies: waited for the state "${t}"; it says "${await pg.textContent('#copy-state')}" ${await pg.textContent('#copy-why')}`); });
  const head = () => site.refs.get(copiesOn(site)[0]), moved = async (was) => { for (let i = 0; i < 150 && head() === was; i++) await pg.waitForTimeout(100); return head() !== was; };
  const about = async () => { await pg.click('.tab[data-view=view-measure]'); await pg.click('#btn-about'); await pg.waitForSelector('#sheet-about[open]'); }, closed = async () => { await pg.click('#sheet-about [data-close]'); await pg.waitForSelector('#sheet-about', { state: 'hidden' }); };
  const names = () => pg.evaluate(() => window.__bodice.data().profiles.map((p) => p.name).sort().join());

  // ---------- told once, before anything leaves the phone ----------
  await approveHere(own, 'Ana phone', 'Ana'); await pg.waitForSelector('#sheet-copy[open]', { timeout: 20000 }); const says = await pg.textContent('#sheet-copy');
  ok('own copies: before the first one leaves the phone it is said what goes, where, who can open it, and what never goes', ['your profiles and measurements', 'your Studio', 'Only your Face ID opens it', 'The repository is public', '3D face and its photo'].every((t) => says.includes(t)) && copiesOn(site).length === 0 && await pg.isHidden('#copy-found'), says);
  await axe(pg, 'the notice about the copies'); const bad = await pg.evaluate(inspect); ok('looks: nothing cut off or in the way - the notice about the copies', !bad.length, bad.map((x) => x.join(': ')).join(' | ').slice(0, 400)); await pg.screenshot({ path: `${OUT}/copies-notice.png` });
  await pg.keyboard.press('Escape'); await pg.waitForSelector('#sheet-copy', { state: 'hidden' }); ok('own copies: closed without an answer, nothing is sent', copiesOn(site).length === 0); await pg.reload(); await own.unlock(); await pg.waitForSelector('#sheet-copy[open]', { timeout: 20000 });
  await pg.click('#copy-yes'); ok('own copies: once the person agrees, the first copy goes by itself', await moved(undefined) && copiesOn(site).length === 1);

  // ---------- by itself after a change, encrypted, and never in the app's or the Studio's way ----------
  let was = head(); await pg.fill('#profile-name', 'Dana Gawa-gawa'); await pg.press('#profile-name', 'Enter'); await pg.fill('#f-bust', '37'); await pg.press('#f-bust', 'Tab'); ok('own copies: after a change another one follows by itself', await moved(was));
  await own.studio(); await own.tab('clients'); await own.add('client-new'); await own.fill({ name: 'Made-up Rosa', phone: '0917 111 1111' }); await own.save('Made-up Rosa'); await own.tab('money'); await own.add('expense-new'); await own.fill({ amount: '750' }); await own.save('₱750.00: recorded.'); await own.sync(); await own.tab('today');
  await pg.click('.view.active .seg-mode button[data-v=dressmaker]'); await about(); await own.tap('#copy-now', 'Copied to GitHub, encrypted').catch(() => own.says('The copy on GitHub is up to date.')); await state('today, '); const branch = copiesOn(site)[0], commit = site.commits.get(head());
  const files = site.paths(branch), text = files.map((p) => Buffer.from(site.text(p, branch), 'utf8').toString('latin1')).join('\n');
  ok('own copies: one commit without a past, and nothing in it that can be read: no name, no number, no owner, no device', commit.parents.length === 0 && files.every((p) => p === 'index' || /^[0-9a-f]{16}$/.test(p)) && !/Dana|Rosa|Ana phone|0917|750|profile|client/.test(text + files.join() + commit.message), `${files.length} files`);
  await own.tap('#copy-now', 'The copy on GitHub is up to date.'); ok('own copies: with nothing changed, nothing is sent', true);

  // ---------- the switch; without a connection ----------
  await pg.uncheck('#copy-on'); await state('Off: the last one is from today'); await closed(); was = head(); await pg.fill('#f-waist', '30'); await pg.press('#f-waist', 'Tab'); await pg.waitForTimeout(1500); ok('own copies: switched off, nothing goes any more', head() === was);
  await about(); await own.offline(true); await pg.check('#copy-on'); await pg.waitForTimeout(700); ok('own copies: without a connection it waits, and says nothing', await pg.isHidden('#copy-why') && head() === was && (await pg.textContent('#copy-state')).startsWith('today')); await own.offline(false); ok('own copies: back online, what waited goes', await moved(was)); await closed();
  was = head(); await pg.fill('#f-hip', '40'); await pg.press('#f-hip', 'Tab'); await pg.evaluate(() => { window.__copyMs = 0; Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState; window.__copyMs = 300; document.dispatchEvent(new Event('visibilitychange')); }); ok('own copies: what waits goes when the app is left', await moved(was));
  site.before = (m, p) => (p === '/git/blobs' ? 403 : 0); provoked.add(`copies: Failed to load resource: the server responded with a status of 403 (Forbidden) @ /repos/${REPO}/git/blobs`); await pg.fill('#f-hip', '41'); await pg.press('#f-hip', 'Tab'); await about(); await pg.waitForSelector('#copy-why:not([hidden])'); const why = await pg.textContent('#copy-why'); site.before = null; was = head();
  ok('own copies: when GitHub refuses, About says why, and it goes the next time', why.includes('The copy on GitHub: sending it failed') && await moved(was), why); await closed();

  // ---------- who says no ----------
  await pg.evaluate(() => { const k = 'bodice.copies.v1', all = JSON.parse(localStorage.getItem(k)); for (const x of Object.values(all)) delete x.told; localStorage.setItem(k, JSON.stringify(all)); }); await pg.reload(); await own.unlock(); await pg.waitForSelector('#sheet-copy[open]', { timeout: 20000 }); was = head(); await pg.click('#copy-no'); await pg.waitForSelector('#sheet-copy', { state: 'hidden' });
  await about(); await state('Off: the last one is from today'); const no = !(await pg.isChecked('#copy-on')); await pg.waitForTimeout(1000); ok('own copies: who says no sends nothing, and can switch it on later', no && head() === was); await pg.check('#copy-on'); await state('today, '); await closed();

  // ---------- the phone is cleared: the same passkey brings everything back ----------
  await own.studio(); await own.synced(); const owner = Object.keys(studio().devices)[0], cdp = await ctx.newCDPSession(pg), before = await names(); await pg.waitForTimeout(800); await cdp.send('Storage.clearDataForOrigin', { origin: new URL(pg.url()).origin, storageTypes: 'all' }); await pg.goto(kit.URL0);
  await pg.waitForSelector('#app-lock:not([inert])', { state: 'visible' }); await pg.click('#lock-restore'); await pg.waitForSelector('#app-lock', { state: 'hidden' }); await pg.waitForSelector('#sheet-copy[open]', { timeout: 20000 }); const empty = await names(), offer = await pg.textContent('#copy-found');
  ok('own copies: a cleared phone is told that a copy of theirs is there, from which device, from when, and what is in it', empty === 'Size 8 (class sample)' && /^A copy of yours is there, from Ana phone \(today, [^)]+\): \d+ profiles?, the Studio with \d+ records?\.Restore it now$/.test(offer), `${empty} | ${offer}`); await pg.screenshot({ path: `${OUT}/copies-found.png` });
  await own.tap('#copy-found-go', 'Restored the copy of today'); const back = await pg.evaluate(() => { const p = window.__bodice.data().profiles.find((x) => x.name === 'Dana Gawa-gawa'); return [p.m.bust, p.m.waist, p.m.hip, document.querySelector('#f-bust').value].join(); });
  ok('own copies: every profile is back as it was, on screen too', await names() === before && back === '37,30,41,37', `${before} | ${await names()} | ${back}`);
  await own.studio(); await own.tab('clients'); const clients = await own.text(); await own.tab('money'); await own.open('expenses'); const spent = await own.text(); await own.sync('This device is the Studio\'s owner again').catch(() => own.sync());
  ok('own copies: the Studio is back with its clients and its money, and this phone is its owner again', clients.includes('Made-up Rosa') && spent.includes('₱750.00') && Object.entries(studio().devices).some(([d, x]) => d !== owner && x.role === 'owner') && (await own.role()) === 'You are here as Owner / admin', `${JSON.stringify(Object.values(studio().devices).map((x) => x.role))} ${await own.role()}`);
  await own.tab('clients'); await own.open('client', 'Made-up Rosa'); ok('own copies: and each client has their own profile still, none twice', await names() === before, await names());

  // ---------- the list, another passkey, and deleting them ----------
  await own.tab('today'); await pg.click('.view.active .seg-mode button[data-v=dressmaker]'); await about(); await pg.click('#copy-find'); await pg.waitForSelector('.copy-row'); const rows = await pg.$$eval('.copy-row', (l) => l.map((x) => x.textContent)); await axe(pg, 'the copies to restore from'); const small = await pg.evaluate(smallTargets); ok('own copies: tap targets >= 44px', small.length === 0, small.join(' '));
  ok('own copies: the list has each copy that this Face ID opens, with its device, its time and what is in it', rows.length >= 1 && rows.every((t) => /^Ana phone, today, .+profiles?, the Studio with \d+ records?Restore$/.test(t)), rows.join(' | ')); await own.tap('.copy-restore', 'Restored the copy of today'); ok('own copies: restored a second time, nothing is there twice', await names() === before, await names());
  // none of theirs there, and another passkey to look with
  const kept = copiesOn(site).map((b) => [b, site.refs.get(b)]); for (const [b] of kept) site.refs.delete(b); await pg.click('#copy-find'); await pg.waitForFunction(() => document.querySelector('#copy-list').textContent.includes('No copy on GitHub opens with this Face ID passkey.')); await pg.click('#copy-list button'); await pg.waitForFunction(() => !document.querySelector('#copy-list').textContent.includes('Looking') && document.querySelector('#copy-list').textContent.includes('Look with another passkey')); ok('own copies: with none of theirs, it says so, and another passkey can be tried', true); for (const [b, sha] of kept) site.refs.set(b, sha);
  const asked = own.answer(false); await pg.click('#copy-delete'); for (let i = 0; i < 50 && !asked.length; i++) await pg.waitForTimeout(100); ok('own copies: deleting asks first', asked[0]?.startsWith('Delete every copy on GitHub that your Face ID opens') && copiesOn(site).length === kept.length, asked.join());
  own.answer(true); await own.tap('#copy-delete', 'Deleted from GitHub: the copies of'); await state('Off'); ok('own copies: deleted, none is left on GitHub, and they are off', copiesOn(site).length === 0 && !(await pg.isChecked('#copy-on'))); own.answer(true); await own.tap('#copy-delete', 'There were no copies of yours on GitHub.');

  // ---------- one who came in with a passphrase, and is taken off the phone again ----------
  await pg.fill('#user-name', 'Helper'); await pg.fill('#user-pass', 'helper-pass-1'); await pg.click('#user-add'); await own.says('Added Helper.'); await pg.click('#user-switch'); await pg.waitForSelector('#lock-users', { state: 'visible' }); await pg.click('#lock-users button:has-text("Helper")'); await pg.fill('#lock-pass', 'helper-pass-1'); await pg.click('#lock-unlock'); await pg.waitForSelector('#app-lock', { state: 'hidden' });
  await about(); await state('Needs Face ID'); ok('own copies: who came in with a passphrase has no copies, and it says what they need', await pg.isDisabled('#copy-on') && await pg.isDisabled('#copy-now')); await own.tap('#copy-find', 'Copies are read with a GitHub token'); await own.tap('#copy-delete', 'Deleting them needs a GitHub token');
  const choices = () => pg.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('bodice.copies.v1'))).length), had = await choices(); own.answer(true); await own.tap('#users-list .user-remove', 'Removed Ana'); await pg.waitForFunction((n) => Object.keys(JSON.parse(localStorage.getItem('bodice.copies.v1'))).length < n, had); ok('own copies: a person taken off the phone takes their choice with them', had === 1);
  await closeContext(ctx);
}
