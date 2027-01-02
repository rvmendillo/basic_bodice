// The organizations with real phones (story 11.9; specs organization, studio-data, studio-atelier). organizationChecks: two owners
// with two lists of clients and two books become one, what one keeps to herself is nowhere, a draft goes from one Dressmaker to the
// other without the Studio, and the choice is changed later. organizationsChecks: several organizations, two of them on one phone,
// and nothing of one in the other. Made-up people and businesses only.
import { sharedStudio } from './studio.mjs';
import { inspect } from './inspect.mjs';
import { readable } from '../helpers/plain.mjs';

/** What the phones here can do besides (studio-hands.mjs): the Dressmaker, and one approval for a new phone. */
function more(it) {
  const { pg, studio } = it;
  Object.assign(it, {
    studio: async () => { if (await pg.isVisible('.view.active .seg-mode button[data-v=studio]')) await pg.click('.view.active .seg-mode button[data-v=studio]'); await studio(); },
    /** The Dressmaker's tab `tab`. */
    dress: async (tab = 'clients') => { if (!await pg.isVisible('.tab[data-view=view-clients]')) { if (await pg.isVisible('.tab[data-st=today]')) await it.tab('today'); await pg.click('.view.active .seg-mode button[data-v=dressmaker]'); } await pg.click(`.tab[data-view=view-${tab}]`); await pg.waitForSelector(`#view-${tab}.active`); },
    /** A client in the Dressmaker: a name, and measurements by their key. */
    client: async (name, m = {}) => { await it.dress(); await pg.click('#client-new'); await pg.waitForSelector('#view-measure.active'); await pg.fill('#profile-name', name); await pg.press('#profile-name', 'Tab'); for (const [k, v] of Object.entries(m)) { await pg.fill(`#f-${k}`, v); await pg.press(`#f-${k}`, 'Tab'); } await pg.evaluate(() => document.activeElement.blur()); },
    /** The profiles there are, all of them or those on screen, by name. */
    profiles: () => pg.evaluate(() => window.__bodice.data().profiles), shown: () => pg.$$eval('#client-list .client-name', (l) => l.map((x) => x.textContent).sort()),
    /** Wait until the Dressmaker has profile `name` (or has it no more), by itself: the app is looked at again now and then, nobody opens the Studio for it. */
    has: async (name, yes = true, ok = () => true) => { for (let i = 0; i < 150; i++) { if (i % 30 === 0) await it.again(); const p = (await it.profiles()).find((x) => x.name === name); if (yes ? p && ok(p) : !p) return p ?? null; await pg.waitForTimeout(150); } throw new Error(`${it.tag}: ${yes ? 'no' : 'still'} ${name} in the Dressmaker: ${JSON.stringify((await it.profiles()).map((p) => [p.name, p.style, p.private ?? '']))}`); },
    /** The fitting and notes of client `name`, open. */
    card: async (name) => { await it.dress(); const c = pg.locator('.client', { has: pg.locator(`.client-name:text-is("${name}")`) }); if (!await c.locator('.client-notes').isVisible()) await c.locator('.client-more > summary').click(); return c; },
    /** Wait until the list of clients on screen has nobody called `name`. */
    without: (name) => pg.waitForFunction((n) => { const l = document.querySelector('.view.active .st-client-list'); return !!l && !l.textContent.includes(n); }, name),
    /** Open organization page `name` from Settings. */
    org: async (name = '') => { await it.settings(); await it.open('organization'); if (name) await it.open(name); },
  });
  return it;
}
/** `it`, a new phone, asks from its lock screen; `own` approves it and gives it `role` ('own': only its own backup). */
async function approved(own, it, name, person, role) {
  await it.pg.waitForSelector('#app-lock:not([inert])', { state: 'visible' }); await it.pg.evaluate(() => { document.getElementById('lock-reg').open = true; });
  await it.pg.fill('#lock-reg-name', name); await it.pg.fill('#lock-reg-owner', person); await it.pg.uncheck('#lock-reg-existing'); await it.pg.click('#lock-reg-go'); await it.pg.waitForSelector('#lock-reg-out', { state: 'visible' });
  const request = await it.pg.inputValue('#lock-reg-code'); if (await own.pg.isVisible('.tab[data-view=view-clients]')) await own.studio();
  await own.devices(); if (!await own.pg.evaluate(() => document.getElementById('reg-paste-box').open)) await own.pg.click('#reg-paste-box > summary');
  await own.pg.fill('#reg-paste', request); await own.pg.waitForSelector('#reg-role-cell', { state: 'visible' }); await own.pg.selectOption('#reg-role', role);
  await own.pg.click('#reg-approve'); await own.notes(`Approved: ${name} (${person}).`); await own.notes('Published: live in about a minute'); await own.close();
  await it.pg.reload(); await it.unlock();
}
const names = (l) => l.map((x) => x.name).sort().join();
/** An order with a price, and a payment for it. */
async function business(it, { client, garment, paid }) {
  await it.list('costings'); await it.open('sheet'); await it.fill({ garment, client: { label: client }, hours: '10' }); await it.shows('Quote at', '.st-result'); await it.tap('.view.active .st-quote', 'made'); await it.on('quote');
  await it.tap('.view.active .st-quote-sent', 'sent'); await it.tap('.view.active .st-quote-approve', 'approved'); await it.tap('.view.active .st-quote-order', 'made from'); await it.on('order', garment);
  await it.add('payment-new'); await it.fill({ amount: paid }); await it.save('recorded.');
}

export async function organizationChecks({ ok, axe, closeContext, provoked, OUT, ...kit }) {
  const looks = async (it, what) => { await it.pg.screenshot({ path: `${OUT}/${what.replace(/\W+/g, '-')}.png` }); const bad = await it.pg.evaluate(inspect); ok(`looks: nothing cut off or in the way - ${what}`, !bad.length, bad.map((x) => x.join(': ')).join(' | ').slice(0, 600)); };
  const { site, studio, phones, phone, approveHere } = await sharedStudio({ provoked, ...kit });
  const ana = more(await phone('org-ana')); await approveHere(ana, 'Ana phone', 'Ana');
  await ana.client('Made-up Rosa', { bust: '36', waist: '28' }); await ana.client('Made-up Lia', { bust: '33' }); await ana.studio(); await business(ana, { client: 'Made-up Rosa', garment: 'Terno', paid: '1000' }); const id = await ana.start();
  // Bea works on her own first: clients, and a business with the same order number
  const bea = more(await phone('org-bea')); await approved(ana, bea, 'Bea phone', 'Bea', 'own');
  for (const [n, m] of [['Made-up Rosa', { bust: '36', hip: '39' }], ['Made-up Mila', { bust: '40' }], ['Made-up Nora', { bust: '41' }], ['Made-up Olga', { bust: '43' }]]) await bea.client(n, m);
  await bea.studio(); await business(bea, { client: 'Made-up Mila', garment: 'Filipiniana', paid: '700' }); await bea.settings();
  ok('organization: an approved phone in none keeps its clients and its books to itself', (await bea.text('.st-to-organization')).includes('In no organization') && Object.keys(studio().devices).length === 1 && !site.paths().some((p) => p.startsWith('ops/') && !p.startsWith(`ops/${Object.keys(studio().devices)[0]}`)) && (await ana.profiles()).every((p) => p.name !== 'Made-up Mila'));

  // ---------- let in: asked first ----------
  await ana.devices(); await ana.pg.click('#faceid-list .faceid-row:has-text("Bea phone")'); await ana.pg.waitForSelector('#edit-studio', { state: 'visible' }); await ana.pg.waitForFunction(() => document.querySelector('#edit-role-note').textContent.startsWith('In no organization')); await ana.pg.selectOption('#edit-role', 'owner'); await ana.pg.waitForFunction(() => document.querySelector('#edit-role-note').textContent.startsWith('In the organization as Owner / admin.')); await ana.pg.click('#edit-cancel'); await ana.close();
  await bea.pg.reload(); await bea.unlock(); await bea.says('An organization let this phone in, as Owner / admin. Nothing of this phone has gone there.');
  await bea.pg.click('#toast button:has-text("Look")'); await bea.on('organization'); await bea.press('.st-org-invite'); await bea.on('org-share'); const before = await bea.text();
  ok('organization: a phone with a business of its own is asked what comes along, and told how much there is', before.includes('Its owner let this phone in, as Owner / admin') && before.includes('1 order, 1 estimate, 1 payment') && before.includes('Nothing of this phone went there') && (await bea.pg.$$eval('.view.active .st-choice label', (l) => l.map((x) => `${x.textContent}${x.querySelector('input').checked ? '*' : ''}`).join())) === 'Everything*,Only clients they have too,I choose one by one,Nothing: it stays apart', before.slice(0, 500));
  await bea.fill({ share: 'pick' }); await bea.pg.waitForSelector('.view.active .st-along', { state: 'visible' }); const list = await bea.pg.$$eval('.view.active .st-along', (l) => l.map((x) => [x.textContent, x.querySelector('input').checked, x.querySelector('input').disabled].join()));
  ok('organization: one by one, each client has a tick; one with an order always comes along, and says why', list.join(' | ') === 'Made-up Milahas an order,true,true | Made-up Nora,true,false | Made-up Olga,true,false | Made-up Rosa,true,false', list.join(' | '));
  await axe(bea.pg, 'organization, what comes along'); await looks(bea, 'organization, what comes along');
  await bea.pg.uncheck('.view.active .st-along:has-text("Made-up Olga") input'); await bea.save('This phone is in Made-up Atelier now, as Owner / admin.'); ok('organization: the same client in both lists is one client then, and the app says which', (await bea.last()).includes('The same client in both, one now: Made-up Rosa.'), await bea.last());

  // ---------- one list, two books in one ----------
  await ana.studio(); await ana.sync(); await ana.list('clients'); await ana.shows('Made-up Nora', '.st-client-list'); const all = await ana.text('.st-client-list');
  ok('organization: both owners see all clients, the one both had only once; the one that stays on Bea\'s phone is not there', ['Made-up Lia', 'Made-up Mila', 'Made-up Nora'].every((n) => all.includes(n)) && all.split('Made-up Rosa').length === 2 && !all.includes('Olga'), all);
  await ana.filter('whose', 'mine'); await ana.without('Made-up Mila'); const hers = await ana.text('.st-client-list'); await ana.filter('whose', 'both'); await ana.without('Made-up Lia'); const both = await ana.text('.st-client-list'); await ana.filter('whose', '');
  ok('organization: the list shows all, one\'s own, or those in common', hers.includes('Made-up Lia') && hers.includes('Made-up Rosa') && !hers.includes('Nora') && both.includes('Made-up Rosa') && !both.includes('Nora'), `${hers} || ${both}`);
  await ana.open('client', 'Made-up Rosa'); ok('organization: a client says whose it is', (await ana.text()).includes('Ana, Bea')); await ana.open('measures'); await ana.shows('Full hip39"'); ok('organization: and has the measurements that either of them took', (await ana.text()).includes('Waist28"')); await ana.back('client');
  await ana.list('invoices'); await ana.shows('Filipiniana', '.st-invoice-list'); const inv = await ana.pg.$$eval('.view.active .st-invoice', (l) => l.map((x) => x.textContent)); const num = inv.map((t) => t.match(/\d{4}-\d+/)?.[0]);
  ok('organization: two orders with the same number stay two, each with its own client', inv.length === 2 && num[0] === num[1] && inv.some((t) => t.includes('Made-up Rosa') && t.includes('Terno')) && inv.some((t) => t.includes('Made-up Mila') && t.includes('Filipiniana')), inv.join(' | '));
  await ana.open('payments'); const pays = await ana.text(); ok('organization: and the payments of both are in the books, each for its own order', /₱1,000\.00/.test(pays) && /₱700\.00/.test(pays), pays.slice(0, 300));
  const beas = Object.keys(studio().devices).find((d) => site.paths().some((p) => p.startsWith(`ops/${d}/`)) && studio().devices[d].user !== Object.values(studio().devices)[0].user); await bea.list('reports'); await bea.open('audit'); const log = await bea.text();
  ok('organization: what stays on one phone is in no file and in no log', !!beas && readable(site.everything(), 'Olga', 'Made-up').length === 0 && !log.includes('Olga') && (await ana.profiles()).every((p) => !p.name.includes('Olga')) && (await bea.profiles()).find((p) => p.name === 'Made-up Olga').private === true, log.slice(0, 200));

  await bea.list('clients'); await bea.open('client', 'Made-up Olga'); ok('organization: on her own phone such a client is in the Studio like any other, and says so', (await bea.text('.st-h-sub')) === 'On this phone only' && (await bea.text('.st-client-local')) === 'Share with Made-up Atelier', await bea.text('.st-h-sub')); await looks(bea, 'organization, a client who is on this phone only'); await bea.back('');

  // ---------- a draft, from one Dressmaker to the other: nobody opens the Studio ----------
  await bea.dress(); await ana.dress(); const nora = await ana.card('Made-up Nora'); await nora.locator('.client-notes').fill('Left shoulder lower, made-up'); await ana.pg.click('#view-clients .large-title');
  await bea.has('Made-up Nora', true, (p) => p.client?.notes === 'Left shoulder lower, made-up'); ok('organization: a note in one Dressmaker is in the other, with the Studio open on neither', await bea.pg.isVisible('#view-clients'));
  await nora.locator('.client-open').click(); await ana.pg.waitForSelector('#view-measure.active'); await ana.pg.click('#btn-style'); await ana.pg.click('#seg-family button[data-v=skirt]'); await ana.pg.click('.style-card[data-id=skirt-panel]'); await ana.pg.click('.tab[data-view=view-steps]'); await ana.pg.locator('.step-check').first().click();
  const p = await bea.has('Made-up Nora', true, (x) => x.style === 'skirt-panel' && x.done.length === 1); ok('organization: and the style with the step that is done', p.done[0].startsWith('skirt-panel:'), p.done.join());

  // ---------- chosen again ----------
  await bea.dress(); const olga = await bea.card('Made-up Olga'); ok('organization: the Dressmaker shows who is only on this phone', await olga.locator('.client-alone').isChecked() && !(await (await bea.card('Made-up Nora')).locator('.client-alone').isChecked())); await axe(bea.pg, 'dressmaker, clients in an organization'); await looks(bea, 'dressmaker, clients in an organization');
  await bea.hear(async () => (await bea.card('Made-up Olga')).locator('.client-alone').uncheck(), 'Made-up Olga is shared with Made-up Atelier.'); await ana.dress(); await ana.has('Made-up Olga'); ok('organization: shared later, she is on the other phone', true);
  bea.pg.once('dialog', (d) => d.dismiss()); await bea.hear(async () => (await bea.card('Made-up Olga')).locator('.client-alone').click(), 'Made-up Olga is still shared.'); await bea.hear(async () => (await bea.card('Made-up Mila')).locator('.client-alone').click(), 'Made-up Mila has an order there, so this client stays shared.'); await bea.hear(async () => (await bea.card('Made-up Lia')).locator('.client-alone').click(), 'Made-up Lia is somebody else\'s client, so this one stays shared.');
  const asks = []; bea.pg.once('dialog', (d) => { asks.push(d.message()); d.accept(); }); await bea.hear(async () => (await bea.card('Made-up Olga')).locator('.client-alone').click(), 'Made-up Olga stays on this phone only.'); await ana.has('Made-up Olga', false);
  ok('organization: taken back, the client goes from the other phone too, and the app says before that it was shared', asks[0].includes('goes from the other devices') && asks[0].includes('Audit Log') && !!(await bea.has('Made-up Olga')), asks[0]);
  await bea.studio(); await bea.org('org-clients'); await bea.fill({ share: 'match' }); await looks(bea, 'organization, which clients are shared'); bea.pg.once('dialog', (d) => { asks.push(d.message()); d.accept(); }); await bea.save('stays on this phone only.');
  await ana.has('Made-up Nora', false); ok('organization: only those both have: the others go back to her phone, the one with an order stays and is named', asks[1].startsWith('Take 1 client back?') && (await bea.last()).includes('1 client with an order, an estimate or a design is still shared') && (await bea.has('Made-up Nora')).private === 'match', `${asks[1]} | ${await bea.last()}`);
  await bea.client('Made-up Pia', { bust: '45' }); await bea.studio(); await bea.sync(); await bea.list('clients'); ok('organization: one added after that waits on her phone', (await bea.has('Made-up Pia', true, (x) => x.private === 'match')).private === 'match' && (await bea.text('.st-client:has-text("Made-up Pia")')).includes('On this phone only'));
  await ana.client('Made-up Pia', { bust: '45' }); await bea.has('Made-up Pia', true, (x) => !x.private); ok('organization: until the other owner has the same one', true);
  // from the client's page in the Studio
  await bea.studio(); await bea.list('clients'); await bea.open('client', 'Made-up Nora'); await bea.tap('.view.active .st-client-local', 'Made-up Nora is shared with Made-up Atelier.'); await ana.has('Made-up Nora'); await bea.pg.waitForFunction(() => document.querySelector('.view.active .st-client-local')?.textContent === 'Keep on this phone only');
  bea.pg.once('dialog', (d) => d.accept()); await bea.tap('.view.active .st-client-local', 'Made-up Nora stays on this phone only.'); await ana.has('Made-up Nora', false); ok('organization: shared and taken back on the client\'s page too, which stays open', (await bea.text('.st-h')) === 'Made-up Nora' && (await bea.text('.st-h-sub')).startsWith('On this phone only'), await bea.text('.st-h-sub'));
  ok('organization: its ID is the same on both phones', (await (async () => { await bea.org(); return bea.text('.st-org-id'); })()).trim() === id);
  for (const it of phones) await closeContext(it.ctx);
}

export async function organizationsChecks({ ok, axe, closeContext, provoked, OUT, ...kit }) {
  const looks = async (it, what) => { await it.pg.screenshot({ path: `${OUT}/${what.replace(/\W+/g, '-')}.png` }); const bad = await it.pg.evaluate(inspect); ok(`looks: nothing cut off or in the way - ${what}`, !bad.length, bad.map((x) => x.join(': ')).join(' | ').slice(0, 600)); };
  const { site, studio, phones, phone, approveHere } = await sharedStudio({ provoked, ...kit });
  const ana = more(await phone('orgs-ana')); await approveHere(ana, 'Ana phone', 'Ana'); await ana.client('Made-up Rosa', { bust: '36' }); await ana.studio(); await ana.start();
  // a friend with an approved phone starts one of her own beside it
  const cara = more(await phone('orgs-cara')); await approved(ana, cara, 'Cara phone', 'Cara', 'own'); await cara.client('Made-up Vera', { bust: '38' }); await cara.studio(); const id = await cara.start('Made-up Bridal'), branch = `org-${id.replace('-', '').toLowerCase()}`;
  ok('organizations: a second one has files and keys of its own', site.refs.has(branch) && Object.keys(site.json('keys.json', branch).devices).length === 1 && Object.keys(studio().devices).length === 1 && Object.keys(site.json('keys.json', branch).devices)[0] !== Object.keys(studio().devices)[0], [...site.refs.keys()].join());
  await cara.back('settings'); await cara.sync(); await ana.sync(); ok('organizations: and neither has a client of the other', names((await ana.profiles()).filter((p) => p.name.startsWith('Made-up'))) === 'Made-up Rosa' && names((await cara.profiles()).filter((p) => p.name.startsWith('Made-up'))) === 'Made-up Vera');

  // ---------- an accountant of both ----------
  const mia = more(await phone('orgs-mia')); await approved(ana, mia, 'Mia phone', 'Mia', 'designer'); await mia.says('This phone is in the organization Made-up Atelier now, as Designer.'); await mia.studio(); await mia.list('clients'); await mia.shows('Made-up Rosa', '.st-client-list');
  ok('organizations: with one organization its name is not over the tabs', !(await mia.pg.$('.view.active .st-org-now')));
  await mia.org('org-join'); ok('organizations: a phone that is in one is told that the next one is apart', (await mia.text()).includes('Nothing of Made-up Atelier goes there') && !(await mia.pg.$('.view.active [name=share]'))); await mia.fill({ id }); await mia.save('Asked. Its owner compares'); await mia.on('organization', id); const code = await (async () => { await mia.back('settings').catch(() => mia.settings()); await mia.shows(' ', '.st-code'); return mia.text('.st-code'); })();
  await cara.sync(); await cara.devices(); await cara.pg.click('#faceid-list .faceid-row:has-text("Mia phone")'); await cara.pg.waitForFunction(() => document.querySelector('#edit-role-note').textContent.startsWith('It asks to join')); ok('organizations: its owner sees the same safety code', (await cara.pg.textContent('#edit-role-note')).includes(code.trim()), code);
  await cara.pg.selectOption('#edit-role', 'accounting'); await cara.pg.click('#edit-admit'); await cara.pg.waitForFunction(() => document.querySelector('#edit-role-note').textContent.startsWith('In the organization as Accounting staff.')); await cara.pg.click('#edit-cancel'); await cara.close();
  await mia.sync(); await mia.pg.waitForSelector('.tab[data-st=sales]:not([hidden])'); await mia.list('clients'); await mia.shows('Made-up Vera', '.st-client-list'); const there = await mia.text('.st-client-list');
  ok('organizations: each has its own clients, role and tabs on the phone', !there.includes('Rosa') && (await mia.tabs()) === 'today,sales,expenses,reports,atelier' && (await mia.pg.textContent('.view.active .st-org-now')) === 'Made-up Bridal', `${there} | ${await mia.tabs()}`); await axe(mia.pg, 'organizations, the open one\'s name over a tab'); await looks(mia, 'organizations, a list with the open one\'s name');
  await mia.press('.st-org-now'); await mia.on('organization', 'Made-up Bridal'); await axe(mia.pg, 'organizations, the page with the others'); await looks(mia, 'organizations, the page with the others'); await mia.tap('.view.active .st-org-other', 'Made-up Atelier is open now.'); await mia.pg.waitForFunction(() => document.querySelector('.tab[data-st=sales]').hidden); await mia.list('clients'); await mia.shows('Made-up Rosa', '.st-client-list');
  ok('organizations: one tap opens the other, with the role one has there', (await mia.tabs()) === 'today,clients,orders' && !(await mia.text('.st-client-list')).includes('Vera'), await mia.tabs());
  // the Dressmaker follows
  await mia.dress(); await mia.pg.waitForSelector('#client-org-cell', { state: 'visible' }); await mia.pg.waitForFunction(() => document.querySelectorAll('#client-org option').length === 2); ok('organizations: the Dressmaker shows the open one\'s clients', (await mia.shown()).includes('Made-up Rosa') && !(await mia.shown()).includes('Made-up Vera'), (await mia.shown()).join()); await looks(mia, 'organizations, the Dressmaker\'s clients');
  await mia.pg.selectOption('#client-org', { label: 'Made-up Bridal' }); await mia.pg.waitForFunction(() => ![...document.querySelectorAll('#client-list .client-name')].some((x) => x.textContent === 'Made-up Rosa')); ok('organizations: and can open the other one', !(await mia.shown()).includes('Made-up Rosa') && !(await mia.pg.inputValue('#profile-name')).includes('Rosa'), (await mia.shown()).join());
  await mia.pg.selectOption('#client-org', { label: 'Made-up Atelier' }); await mia.pg.waitForFunction(() => [...document.querySelectorAll('#client-list .client-name')].some((x) => x.textContent === 'Made-up Rosa')); await mia.client('Made-up Tina', { bust: '35' }); await ana.has('Made-up Tina'); await cara.studio(); await cara.sync(); ok('organizations: a client added in one goes only there', (await cara.profiles()).every((p) => p.name !== 'Made-up Tina') && Object.keys(site.json('keys.json', branch).devices).length === 2 && Object.keys(studio().devices).length === 2);
  await mia.pg.reload(); await mia.unlock(); await mia.pg.click('.view.active .seg-mode button[data-v=studio]').catch(() => {}); await mia.studio(); ok('organizations: the one that was open is open again', (await mia.pg.textContent('.view.active .st-org-now')) === 'Made-up Atelier');
  await mia.list('clients'); await mia.press('.st-whose button', 'Mine'); await mia.without('Made-up Rosa'); ok('organizations: who makes the garments can list their own clients too', (await mia.text('.st-client-list')).includes('Made-up Tina')); await mia.press('.st-whose button', 'All'); await mia.shows('Made-up Rosa', '.st-client-list');

  // ---------- leaving, and ending one ----------
  await mia.press('.st-org-now'); await mia.on('organization'); await mia.tap('.view.active .st-org-other', 'Made-up Bridal is open now.'); await mia.press('.st-org-now'); await mia.on('organization', 'Made-up Bridal'); mia.pg.once('dialog', (d) => d.accept()); await mia.tap('.view.active .st-org-leave', 'This phone is not in it any more.');
  const left = await mia.pg.evaluate(async () => [(await indexedDB.databases()).map((d) => d.name).filter((n) => /bodice-studio-.*-[a-z0-9]{8}$/.test(n)).length, Object.keys(localStorage).filter((k) => /bodice-studio-roles-/.test(k)).length, window.__bodice.data().profiles.filter((p) => p.org).length]);
  ok('organizations: left, nothing of it is on the phone: no records, no keys, no client', left.join() === '0,0,0' && (await mia.tabs()) === 'today,clients,orders' && !(await mia.pg.$('.view.active .st-org-now')), left.join());
  await cara.sync(); await cara.settings(); await cara.open('devices'); await cara.pg.waitForSelector('.view.active .st-member'); await cara.back('settings'); await cara.devices(); await cara.pg.click('#faceid-list .faceid-row:has-text("Mia phone")'); await cara.pg.waitForFunction(() => document.querySelector('#edit-role-note').textContent.startsWith('In the organization as')); cara.pg.once('dialog', (d) => d.accept()); await cara.pg.selectOption('#edit-role', 'none'); await cara.pg.waitForFunction(() => document.querySelector('#edit-role-note').textContent.startsWith('In no organization')); await cara.pg.click('#edit-cancel'); await cara.close();
  await cara.org(); const asked = cara.answer(false); await cara.press('.st-org-delete'); await cara.pg.waitForFunction(() => !document.querySelector('.view.active .st-org-delete').hasAttribute('aria-busy')); ok('organizations: no longer sharing it is asked first', asked[0]?.startsWith('Take Made-up Bridal off GitHub?') && site.refs.has(branch), asked.join()); cara.answer(true); await cara.tap('.view.active .st-org-delete', 'It is on this phone only.'); await cara.list('clients'); ok('organizations: no longer shared, its files are gone from GitHub and everything is still on the phone', !site.refs.has(branch) && (await cara.text('.st-client-list')).includes('Made-up Vera'));
  // asked to join, and the request taken back
  const first = studio().org.id; await cara.org('org-join'); await cara.fill({ id: first, share: 'all' }); await cara.save('Asked. Its owner compares'); await cara.on('organization'); ok('organizations: asked, by its ID', Object.keys(studio().requests).length === 1); await cara.tap('.view.active .st-org-unask', 'The request is taken back.'); await cara.on('organization', 'This phone only'); ok('organizations: the request taken back, the phone is in none, with its own clients', !Object.keys(studio().requests).length && (await cara.text('.st-h')) === 'This phone only' && (await cara.has('Made-up Vera')).private === undefined, await cara.text('.st-h'));
  // who leaves the organization of the first room keeps what is theirs, and is not put in again
  await mia.press('.st-org-now').catch(() => mia.org()); await mia.on('organization', 'Made-up Atelier'); mia.pg.once('dialog', (d) => d.accept()); await mia.tap('.view.active .st-org-leave', 'This phone is not in it any more.'); await mia.has('Made-up Rosa', false); await mia.pg.reload(); await mia.unlock(); await mia.pg.waitForTimeout(2500); await mia.pg.click('.view.active .seg-mode button[data-v=studio]').catch(() => {}); await mia.studio(); await mia.settings();
  ok('organizations: left, only one\'s own clients are on the phone, and it is not put in again by itself', !!(await mia.has('Made-up Tina')) && (await mia.text('.st-to-organization')).includes('In no organization'), await mia.text('.st-to-organization'));
  // its name, and the ID as a message
  await ana.org(); await ana.pg.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.sent = t; }; }); await ana.tap('.view.active .st-org-send', 'Copied: paste it into a message.'); const sent = await ana.pg.evaluate(() => window.sent); ok('organizations: the ID goes into a message with the way to use it', /Made-up Atelier.*[2-9A-Z]{4}-[2-9A-Z]{4}.*Join an organization/.test(sent), sent);
  await ana.open('org-name'); await ana.fill({ name: 'Made-up Atelier, two' }); await ana.save('Made-up Atelier, two: saved.'); await ana.on('organization', 'Made-up Atelier, two'); ok('organizations: its name can be changed', true);
  // a new one beside what is there: it starts empty, and is deleted again
  await cara.start('Made-up Second', { share: 'none' }); await cara.list('clients'); ok('organizations: started apart, it has none of the clients that are there', !(await cara.text('.st-client-list')).includes('Vera') && (await cara.pg.textContent('.view.active .st-org-now')) === 'Made-up Second');
  await cara.press('.st-org-now'); await cara.on('organization'); cara.pg.once('dialog', (d) => d.accept()); await cara.tap('.view.active .st-org-delete', 'The organization is deleted.'); await cara.list('clients'); ok('organizations: deleted, the other one is open again with its clients', (await cara.text('.st-client-list')).includes('Made-up Vera') && ![...site.refs.keys()].some((r) => r.startsWith('org-')));
  for (const it of phones) await closeContext(it.ctx);
}
