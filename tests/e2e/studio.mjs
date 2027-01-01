// The TDR Studio (story 11.0) in a real browser; made-up atelier data only (constitution VII).
// studioChecks: the business on one device, tab by tab. studioSyncChecks: real devices that share it: two phones, each with
// its own storage, Face ID and approval, one small GitHub between them (the app's site and its Studio branch), driven as a
// person would: the second phone registers with its QR code, gets its role on the Approved devices page, and the records,
// clients and money follow the role; then a phone two people share, the files deleted on GitHub, the Studio started again by
// another device, a lost phone, and a new one from the backup. studioOwnerChecks: what the Approved devices page says before
// the Studio is used and shared, the owner's iPhone as Safari left it (its key lost) is the owner again, and a second person on it.
import { readFileSync } from 'node:fs';
import { sealFiles } from '../../js/vault.js';
import { shareToken } from '../../js/publish.js';
import { join, requestCode } from '../../js/studio/link.js';
import { remote } from '../../js/studio/sync.js';
import { newKeyPair, url64 } from '../../js/studio.js';
import { wrapFor } from '../../js/studio/roles.js';
import { newScopeKey } from '../../js/studio/store.js';
import { fakeGitHub } from '../helpers/github.mjs';

export async function studioChecks({ b, devices, ok, axe, newPage, closeContext, smallTargets, URL0, at }) {
  // TDR Studio (story 11.0): the third layout; made-up atelier data only (constitution VII)
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: { width: 1180, height: 820 } }); // an iPad, landscape
  const dm = await newPage(ctx, 'studio');
  await dm.goto(URL0); await dm.waitForSelector('#mtable tr', { state: 'attached' });
  await dm.fill('#profile-name', 'Made-up Regular'); await dm.press('#profile-name', 'Tab'); // a client of the Dressmaker's, before the Studio is opened
  await dm.click('#view-measure .seg-mode button[data-v=studio]');
  await dm.waitForFunction(() => document.querySelector('#view-st-today').classList.contains('active') && document.querySelector('#st-today .st-cards'));
  ok('studio: a third layout with Today, Clients, Costing, Orders and Money; the first user is the owner', await dm.$$eval('.tab[data-st]:not([hidden])', (t) => t.map((x) => x.dataset.st).join()) === 'today,clients,costing,orders,money'
    && (await dm.textContent('#st-today')).includes('Owner / admin') && (await dm.textContent('#toast')).includes('Studio: Today, Clients, Costing, Orders and Money'));
  ok('studio: the Dressmaker\'s clients are the Studio\'s from the first tab on', (await dm.textContent('#st-today .st-card:has-text("Active clients") .st-card-v')) === '1', await dm.textContent('#st-today .st-cards'));
  await axe(dm, 'studio, today');
  const stTab = async (t) => { await dm.$eval(`#st-${t}`, (x) => { x.textContent = 'Opening'; }); await dm.click(`.tab[data-st=${t}]`); await dm.waitForFunction((x) => !document.querySelector(`#st-${x}`).textContent.startsWith('Opening'), t); };
  await stTab('clients');
  await dm.click('#st-client-form button'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Type the client'));
  await dm.fill('#st-client-form [name=name]', 'Made-up Client'); await dm.fill('#st-client-form [name=phone]', '0917 000 0000');
  await dm.click('#st-client-form button'); await dm.waitForSelector('.st-client:has-text("Made-up Client")');
  ok('studio clients: one list with the Dressmaker: the new client has a profile, and the profiles are Studio clients', await dm.evaluate(() => JSON.parse(localStorage.getItem('bodice.v2')).profiles.some((p) => p.name === 'Made-up Client'))
    && (await dm.$$('.st-client')).length === await dm.evaluate(() => JSON.parse(localStorage.getItem('bodice.v2')).profiles.length));
  await dm.click('.st-client:has-text("Made-up Client")'); await dm.waitForSelector('.st-measure-form');
  await dm.fill('.st-measure-form [name=bust]', '35.5'); await dm.fill('.st-measure-form [name=custom]', 'Bicep = 11; nothing');
  await dm.click('.st-measure-form button'); await dm.waitForSelector('.st-mset');
  await dm.click('.st-measure-form button'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Type at least one measurement'));
  await dm.fill('.st-measure-form [name=waist]', 'wide'); await dm.click('.st-measure-form button'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Waist: type a number'));
  await dm.selectOption('.st-measure-form [name=unit]', 'cm'); await dm.fill('.st-measure-form [name=waist]', '71'); await dm.click('.st-measure-form button');
  await dm.waitForFunction(() => document.querySelectorAll('.st-mset').length === 2);
  /** What sticks out at the side on an iPhone (390 px wide): a person could neither read nor tap it. */
  const fits = async (what) => {
    await dm.setViewportSize({ width: 390, height: 844 });
    const out = await dm.$$eval('.view.active .st-root .group *, .view.active .st-root .st-cards *', (l) => l.filter((x) => x.offsetParent && x.getBoundingClientRect().right > x.closest('.group, .st-cards').getBoundingClientRect().right + 1).map((x) => `${x.className || x.tagName}: ${x.textContent.slice(0, 50)}`));
    await dm.setViewportSize({ width: 1180, height: 820 });
    ok(`studio: on an iPhone nothing is cut off at the side - ${what}`, out.length === 0, out.join(' | ').slice(0, 600));
  };
  const profileOf = (n) => dm.evaluate((x) => window.__bodice.data().profiles.find((p) => p.name === x), n);
  ok('studio clients: measured in the Studio, their Dressmaker profile follows (71 cm = 27.953")', await (async () => { const p = await profileOf('Made-up Client'); return p.m.bust === 35.5 && Math.abs(p.m.waist - 27.952756) < 1e-5; })());
  ok('studio clients: a client, and dated measurement sets kept in a history (in and cm, custom fields)', (await dm.textContent('#st-client-detail')).includes('Bust 35.50"') && (await dm.textContent('#st-client-detail')).includes('Waist 71.00 cm')
    && (await dm.textContent('#st-client-detail')).includes('Bicep 11.00"'));
  ok('studio: the records are sealed in IndexedDB (no client name in the clear)', await dm.evaluate(() => new Promise((ok) => { const r = indexedDB.open('bodice-studio-data', 1); r.onsuccess = () => { const q = r.result.transaction('records').objectStore('records').getAll(); q.onsuccess = () => { ok(q.result.length >= 3 && !JSON.stringify(q.result).includes('Made-up')); r.result.close(); }; }; })));
  // the client's own details, and a new name on both sides
  await dm.fill('.st-client-edit [name=name]', ''); await dm.click('.st-client-save'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Type the client'));
  await dm.fill('.st-client-edit [name=name]', 'Made-up Client B'); await dm.fill('.st-client-edit [name=email]', 'made-up@example.test'); await dm.fill('.st-client-edit [name=notes]', 'allergic to wool, made-up');
  await dm.click('.st-client-save'); await dm.waitForSelector('.st-client:has-text("Made-up Client B")');
  ok('studio clients: the details can be changed; the Dressmaker\'s profile takes the new name', !!(await profileOf('Made-up Client B')) && (await dm.inputValue('.st-client-edit [name=notes]')) === 'allergic to wool, made-up' && (await dm.inputValue('.st-client-edit [name=phone]')) === '0917 000 0000');
  await dm.fill('.st-client-edit [name=name]', 'Made-up Client'); await dm.click('.st-client-save'); await dm.waitForFunction(() => document.querySelector('#st-client-detail .st-h')?.textContent === 'Made-up Client');
  ok('studio clients: listed by name', await dm.$$eval('.st-client', (l) => { const n = l.map((x) => x.textContent); return n.join() === [...n].sort((a, b) => a.localeCompare(b)).join() && n.length > 1; }));
  await axe(dm, 'studio, clients'); await fits('clients');
  const nClients = (await dm.$$('.st-client')).length;
  await dm.fill('#st-client-form [name=name]', 'Made-up Second'); await dm.click('#st-client-form button'); await dm.waitForFunction((n) => document.querySelectorAll('.st-client').length === n + 1, nClients);
  await dm.click('.st-client:has-text("Made-up Second")'); await dm.waitForFunction(() => document.querySelector('#st-client-detail .st-h')?.textContent === 'Made-up Second');
  dm.once('dialog', (d) => d.dismiss()); await dm.click('#st-client-detail .st-client-archive'); await dm.waitForTimeout(200);
  ok('studio clients: archiving asks first', (await dm.$$('.st-client')).length === nClients + 1);
  dm.once('dialog', (d) => d.accept()); await dm.click('#st-client-detail .st-client-archive'); await dm.waitForFunction((n) => document.querySelectorAll('.st-client').length === n, nClients);
  ok('studio clients: an archived client leaves the list (kept, with its history)', (await dm.textContent('#st-client-list')).includes('Made-up Client') && !(await dm.textContent('#st-client-list')).includes('Second'));
  await dm.click('#st-client-archived summary'); await dm.click('.st-archived:has-text("Made-up Second") .st-restore-client'); await dm.waitForSelector('.st-client:has-text("Made-up Second")');
  ok('studio clients: Restore, under Archived, brings one back', !(await dm.$('.st-archived')) && (await dm.$$('.st-client')).length === nClients + 1);
  await dm.click('.st-client:has-text("Made-up Second")'); await dm.waitForFunction(() => document.querySelector('#st-client-detail .st-h')?.textContent === 'Made-up Second');
  dm.once('dialog', (d) => d.accept()); await dm.click('#st-client-detail .st-client-archive'); await dm.waitForFunction((n) => document.querySelectorAll('.st-client').length === n, nClients);
  await stTab('costing');
  const mf = (k, v) => dm.fill(`#st-material-form [name=${k}]`, v);
  await mf('name', 'Chiffon, made-up'); await mf('price', 'abc'); await mf('qty', '10'); await dm.click('#st-material-form button');
  await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('type a number'));
  await mf('price', '250'); await mf('width', '60'); await mf('reorder', '2'); await dm.click('#st-material-form button');
  await dm.waitForFunction(() => document.querySelector('#st-costing').textContent.includes('Chiffon, made-up') && document.querySelector('#st-costing').textContent.includes('in 1 batch'));
  ok('studio costing: a material with its purchase batch, stock and value', (await dm.textContent('#st-costing')).includes('10.00 × 1 yd left in 1 batch · ₱2,500.00'));
  // the spec's Test 5 by its parts: chiffon 45" (₱312.50) and labor 34 h (₱8,550) on the three methods
  await dm.fill('.st-line [name=qty]', '45');
  for (const [act, hrs] of [['design', '2'], ['pattern', '5'], ['toile', '4'], ['cutting', '3'], ['construction', '15'], ['finishing', '5']]) {
    const rows = await dm.$$('.st-labor'), row = rows[rows.length - 1];
    await (await row.$('select')).selectOption(act); await (await row.$('input')).fill(hrs);
    await dm.click('button:has-text("Add a labor line")');
  }
  await dm.click('.st-compare'); await dm.waitForSelector('.st-method');
  const prices = await dm.$$eval('.st-method-p', (l) => l.map((x) => x.textContent));
  // material ₱312.50 + 15% = ₱359.38; labor ₱8,550; overhead ₱855: cost-plus (359.375 + 8550 + 855) × 1.25
  ok('studio costing: the three methods side by side from the material and labor lines', prices.join() === '₱12,205.47,₱21,734.38,₱26,009.38' && (await dm.textContent('#st-result')).includes('labor 34.00 h, ₱8,550.00'), prices.join());
  await dm.click('.st-quote'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Choose the client'));
  await dm.selectOption('#st-costing [name=client]', { label: 'Made-up Client' }); await dm.fill('#st-costing [name=garment]', 'Evening gown');
  const [qpdf] = await Promise.all([dm.waitForEvent('download'), dm.click('.st-quote')]);
  const qtext = readFileSync(await qpdf.path(), 'latin1');
  ok('studio quotation: made from the costing, the sample\'s layout (Appendix A), the price and no internal costs or rates', /^TDR-\d{4}-001\.pdf$/.test(qpdf.suggestedFilename()) && qtext.includes('(Made-up Client)') && qtext.includes('(12,205.47)')
    && qtext.includes('(TDR ATELIER)') && qtext.includes('(PAYMENT SCHEDULE)') && qtext.includes('(Insert image)') && !qtext.includes('8,550') && !qtext.includes('312.50') && !qtext.includes('(250'), qpdf.suggestedFilename());
  await Promise.all([dm.waitForEvent('download'), dm.click('.st-quote')]); // a second quotation, to decline
  await axe(dm, 'studio, costing');
  await stTab('orders');
  await dm.waitForFunction(() => document.querySelectorAll('.st-quote-row').length === 2);
  await dm.click('.st-quote-row >> nth=0'); await dm.waitForSelector('.st-quote-decline');
  await dm.click('.st-quote-decline'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('declined'));
  ok('studio quotation: a declined one keeps its status and offers no order', (await dm.textContent('#st-quote-edit')).includes('declined') && !(await dm.$('.st-quote-order')) && !(await dm.$('.st-quote-approve')));
  await dm.click('.st-quote-row:has-text("-001")'); await dm.waitForFunction(() => document.querySelector('#st-quote-edit .st-h')?.textContent.includes('-001'));
  const qf = (k, v) => dm.fill(`#st-quote-form [name=${k}]`, v);
  await qf('silhouette', 'A-line'); await qf('fabric', 'Duchess satin'); await qf('services', 'Veil 900'); await dm.click('.st-quote-save');
  await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Name = amount'));
  await qf('services', 'Veil = 900'); await qf('shares', '50/30'); await dm.click('.st-quote-save');
  await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('add up to 100'));
  await qf('shares', '50/30/20'); await qf('validDays', '0'); await dm.click('.st-quote-save');
  await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('whole number of days'));
  await qf('validDays', '10'); await dm.click('.st-photo-remove');
  const [bad] = await Promise.all([dm.waitForEvent('filechooser'), dm.click('.st-photo')]);
  await bad.setFiles({ name: 'not-a-photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
  await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('could not be read'));
  const sketch = Buffer.from(await dm.evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 90; const g = c.getContext('2d'); g.fillStyle = '#c9a'; g.fillRect(10, 10, 40, 70); return c.toDataURL('image/png').split(',')[1]; }), 'base64');
  const [fc] = await Promise.all([dm.waitForEvent('filechooser'), dm.click('.st-photo')]);
  await fc.setFiles({ name: 'sketch.png', mimeType: 'image/png', buffer: sketch }); await dm.waitForSelector('.st-thumb img');
  await dm.click('.st-quote-save'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Quotation saved'));
  const [q2] = await Promise.all([dm.waitForEvent('download'), dm.click('.st-quote-pdf')]);
  const q2text = readFileSync(await q2.path(), 'latin1');
  ok('studio quotation: edited before sending: garment details, a priced service, the design photo in the PDF, the schedule from the total', q2text.includes('(Silhouette: A-line)') && q2text.includes('(Veil)') && q2text.includes('(13,105.47)')
    && q2text.includes('/Subtype /Image') && !q2text.includes('(Insert image)') && q2text.includes('(6,552.74)'));
  ok('studio quotation: Email opens a message with the quotation\'s text', (await dm.getAttribute('.st-mail', 'href')).startsWith('mailto:') && decodeURIComponent(await dm.getAttribute('.st-mail', 'href')).includes('TOTAL QUOTATION: ₱13,105.47'));
  const [sharedPdf] = await Promise.all([dm.waitForEvent('download'), dm.click('.st-quote-share')]);
  await dm.waitForFunction(() => document.querySelector('#st-quote-edit .footnote')?.textContent.includes('sent'));
  ok('studio quotation: Share saves the PDF where sharing is not offered, and the quotation is then sent', sharedPdf.suggestedFilename().endsWith('-001.pdf'));
  await qf('price', '12205.47'); await qf('details', 'Hand embellishment'); await dm.click('.st-quote-save');
  await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('new version'));
  ok('studio quotation: changing a sent quotation makes a new version and keeps the sent one', (await dm.$$('.st-quote-v')).length === 2 && (await dm.textContent('#st-quote-edit .st-h')).includes('-001-r1')
    && (await dm.textContent('#st-quote-edit')).includes('sent'));
  await dm.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => { window.__shared = true; }; });
  await dm.click('.st-quote-share'); await dm.waitForFunction(() => window.__shared && document.querySelector('.st-quote-approve') && !document.querySelector('.st-quote-sent'));
  await dm.evaluate(() => { delete navigator.canShare; delete navigator.share; }); // the stub served its turn
  const popup = dm.waitForEvent('popup', { timeout: 5000 }).catch(() => null); await dm.click('.st-quote-print'); const pw = await popup; await pw?.close();
  await dm.click('.st-quote-approve'); await dm.waitForSelector('.st-quote-order');
  await dm.click('.st-quote-order'); await dm.waitForSelector('.st-order');
  await dm.selectOption('.st-order select', 'Fabric cutting'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Fabric cutting'));
  ok('studio orders: the approved quotation becomes the production order, moved through its stages', (await dm.textContent('#st-orders')).includes('ORD-') && await dm.$eval('.st-order select', (x) => x.value) === 'Fabric cutting'
    && (await dm.textContent('#st-quote-edit')).includes('Production order ORD-'));
  ok('studio quotation: the owner sees the costing behind it, marked as never on the quotation', (await dm.textContent('.st-internal')).includes('never on the quotation'));
  await axe(dm, 'studio, quotation editor');
  await stTab('money');
  await dm.click('.st-ar .st-receive'); await dm.waitForSelector('.st-pay-form');
  const filled = await dm.$$eval('.st-pay-form [name]', (l) => l.map((x) => x.value).join('|')), thisDay = await dm.evaluate(() => new Date().toLocaleDateString('sv'));
  ok('studio money: Receive payment, on the line of who owes: what is left, today and the way of paying are filled in', filled === `13105.47|${thisDay}|cash||` && (await dm.getAttribute('.st-receive', 'aria-expanded')) === 'true', filled);
  await axe(dm, 'studio, receive payment'); await fits('receive payment');
  await dm.click('.st-ar .st-receive'); await dm.waitForSelector('.st-pay-form', { state: 'detached' });
  ok('studio money: a second tap closes the payment form', (await dm.getAttribute('.st-receive', 'aria-expanded')) === 'false');
  await dm.click('.st-ar .st-receive');
  await dm.fill('.st-pay-form [name=amount]', '-5'); await dm.click('.st-pay-record'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('cannot be negative'));
  await dm.fill('.st-pay-form [name=amount]', '0'); await dm.click('.st-pay-record'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('Type the amount'));
  const asked = dm.waitForEvent('dialog').then(async (d) => { await d.dismiss(); return d.message(); });
  await dm.fill('.st-pay-form [name=amount]', '13105.48'); await dm.click('.st-pay-record');
  ok('studio money: more than is left is recorded only when confirmed', (await asked) === '₱13,105.48 is more than the ₱13,105.47 left on this order. Record it?' && (await dm.textContent('.st-ar')).includes('paid ₱0.00 · ₱13,105.47 left · unpaid'), await dm.textContent('.st-ar'));
  await dm.fill('.st-pay-form [name=amount]', '6102.74'); await dm.selectOption('.st-pay-form [name=method]', 'gcash'); await dm.$eval('.st-pay-record', (b) => { b.click(); b.click(); }); // tapped twice: one payment
  await dm.waitForFunction(() => document.querySelector('.st-ar')?.textContent.includes('partial'));
  ok('studio money: a partial payment leaves the balance and says partial', (await dm.textContent('.st-ar')).includes('paid ₱6,102.74 · ₱7,002.73 left · partial'), await dm.textContent('.st-ar'));
  await dm.fill('#st-exp-form [name=amount]', 'x'); await dm.click('#st-exp-form button'); await dm.waitForFunction(() => document.querySelector('#toast')?.textContent.includes('type a number'));
  await dm.fill('#st-exp-form [name=amount]', '8000'); await dm.click('#st-exp-form button'); await dm.waitForFunction(() => document.querySelector('#st-money').textContent.includes('₱8,000.00'));
  const money = await dm.textContent('#st-money');
  ok('studio money: income statement, balance sheet and cash flow from the double-entry journal, with the accountant and BIR notes', money.includes('Sales₱13,105.47') && money.includes('Operating expenses₱8,000.00') && money.includes('BalancedYes')
    && money.includes('Philippine accountant') && money.includes('BIR'), money.slice(0, 400));
  await axe(dm, 'studio, money');
  await stTab('today'); await dm.waitForFunction(() => document.querySelector('#st-today').textContent.includes('₱7,002.73')).catch(() => {});
  ok('studio today: the dashboard counts what is there', (await dm.textContent('#st-today')).includes('Outstanding balances') && (await dm.textContent('#st-today')).includes('₱7,002.73'));
  ok('studio: tap targets >= 44px', (await dm.evaluate(smallTargets)).length === 0, (await dm.evaluate(smallTargets)).join(' '));
  // on this device only: what the sync needs, and the backup
  const toastHas = (t) => dm.waitForFunction((x) => document.querySelector('#toast')?.textContent.includes(x), t);
  ok('studio sync: on one device it says so', (await dm.textContent('#st-today .st-sync-state')).startsWith('The Studio is on this device only.') && !(await dm.isVisible('#st-today .st-status')));
  await dm.click('.st-sync'); await toastHas('Sync needs a GitHub token: share one with every approved device in About › Publishing.');
  ok('studio devices: nothing to show before the Studio is shared', !(await dm.$('.st-devices-show')) && !(await dm.$('.st-person')));
  await dm.fill('#st-today [name=pass]', 'short'); await dm.click('.st-backup'); await toastHas('at least 10');
  await dm.fill('#st-today [name=pass]', 'made-up passphrase 1'); const [bk] = await Promise.all([dm.waitForEvent('download'), dm.click('.st-backup')]);
  const bkPath = await bk.path(), bkText = readFileSync(bkPath, 'utf8');
  ok('studio backup: a file whose records stay encrypted and whose keys open only with the passphrase', /^tdr-studio-backup-\d{4}-\d\d-\d\d\.json$/.test(bk.suggestedFilename()) && !bkText.includes('Made-up') && JSON.parse(bkText).records.length > 5);
  await dm.fill('#st-today [name=pass]', 'the wrong passphrase');
  const [fc1] = await Promise.all([dm.waitForEvent('filechooser'), dm.click('.st-restore')]); await fc1.setFiles(bkPath); await toastHas('Wrong passphrase');
  await dm.fill('#st-today [name=pass]', 'made-up passphrase 1');
  const [fc2] = await Promise.all([dm.waitForEvent('filechooser'), dm.click('.st-restore')]); await fc2.setFiles(bkPath); await toastHas('Restored 0 records');
  ok('studio backup: restoring keeps what is here and newer', (await dm.textContent('#toast')).includes('what was newer here is kept'));
  await axe(dm, 'studio, sync and backup'); await fits('today');
  // stock moves and suppliers (§1D, §1G)
  await stTab('costing');
  await dm.click('.st-supplier-add'); await toastHas('Type the supplier');
  await dm.fill('#st-supplier-form [name=name]', 'Made-up Textiles'); await dm.selectOption('#st-supplier-form [name=rating]', '4'); await dm.fill('#st-supplier-form [name=notes]', 'reliable, made-up');
  await dm.click('.st-supplier-add'); await toastHas('Added Made-up Textiles');
  const sf = (k, v) => dm.fill(`#st-stock-form [name=${k}]`, v), sk = (k) => dm.selectOption('#st-stock-form [name=kind]', k);
  await dm.$eval('#st-stock-form [name=material]', (x) => x.dispatchEvent(new Event('change')));
  await sk('purchase'); await sf('qty', '5'); await sf('price', '260'); await dm.selectOption('#st-stock-form [name=supplier]', 'Made-up Textiles'); await dm.click('.st-stock-record'); await toastHas('Buy more: recorded');
  await sk('withdrawal'); await sf('qty', '3'); await dm.click('.st-stock-record'); await toastHas('Choose the order');
  await dm.selectOption('#st-stock-form [name=order]', { index: 1 }); await sf('qty', '999'); await dm.click('.st-stock-record'); await toastHas('Not enough in stock');
  await sf('qty', '3'); await dm.click('.st-stock-record'); await toastHas('Use for an order: recorded');
  await sk('remnant'); await sf('qty', '0.5'); await dm.click('.st-stock-record'); await toastHas('Choose the batch');
  await dm.selectOption('#st-stock-form [name=batch]', { index: 1 }); await dm.selectOption('#st-stock-form [name=order]', { index: 1 }); await dm.click('.st-stock-record'); await toastHas('Remnant back to its batch: recorded');
  await sk('wastage'); await dm.selectOption('#st-stock-form [name=batch]', { index: 1 }); await sf('qty', '0.25'); await dm.check('#st-stock-form [name=fromStock]'); await dm.click('.st-stock-record'); await toastHas('Wastage or damage: recorded');
  await sk('adjustment'); await dm.selectOption('#st-stock-form [name=batch]', { index: 1 }); await sf('qty', '0.25'); await dm.click('.st-stock-record'); await toastHas('needs a note');
  await sf('note', 'counted, made-up'); await dm.click('.st-stock-record'); await toastHas('Counted correction: recorded');
  ok('studio stock: buying more, using for an order (FIFO), a remnant back, damage and a counted correction, each an event; impossible moves refused', (await dm.$$('.st-move')).length === 6 && (await dm.textContent('#st-costing')).includes('Made-up Textiles'));
  await fits('costing');
  // an order's production (§1H, §1I, §1J)
  await stTab('orders'); await dm.click('#st-orders .st-order-open'); await dm.waitForSelector('.st-fit-form');
  await dm.click('.st-fit-save'); await toastHas('Say what was seen');
  await dm.fill('.st-fit-form [name=notes]', 'waist loose, made-up'); await dm.fill('.st-fit-form [name=changes]', 'take in 1/2"'); await dm.click('.st-fit-save'); await dm.waitForSelector('.st-fit');
  await dm.selectOption('#st-orders .st-order select', 'Quality inspection'); await toastHas('Quality inspection');
  await dm.check('.st-qc-form [name=seams]'); await dm.click('.st-qc-save'); await toastHas('not everything is checked');
  for (const k of ['fit', 'seams', 'zipper', 'lining', 'hem', 'embellishment', 'finishing', 'pressing', 'appearance']) await dm.check(`.st-qc-form [name=${k}]`);
  await dm.click('.st-qc-save'); await toastHas('Passed: ready for release');
  await dm.evaluate(() => { window.__same = true; }); await dm.fill('.st-labor-form [name=hours]', '0'); await dm.press('.st-labor-form [name=hours]', 'Enter'); await dm.waitForTimeout(300);
  ok('studio forms: the keyboard\'s Go in a form with one field does not load the page again', await dm.evaluate(() => window.__same === true && document.querySelector('.st-labor-form [name=hours]')?.value === '0'));
  await dm.click('.st-labor-log'); await toastHas('Type the hours');
  await dm.fill('.st-labor-form [name=hours]', '34'); await dm.click('.st-labor-log'); await toastHas('Hours logged');
  const od = await dm.textContent('#st-orders #st-order-detail');
  ok('studio orders: fittings, a QC check that moves the order on, labor logged and the actual cost against the estimate', od.includes('take in 1/2"') && od.includes('QC passed') && od.includes('Labor, 34.00 h') && od.includes('Estimated cost') && od.includes('Actual cost')
    && await dm.$eval('#st-orders .st-order select', (x) => x.value) === 'Ready for release', od.slice(0, 300));
  await dm.click('.st-deliver'); await toastHas('delivered. ₱7,002.73 is still owed');
  const owing = '#st-order-detail .st-owed';
  ok('studio orders: delivered with money owed, it says how much and opens Receive payment with it, paid the way the last one was', (await dm.inputValue(`${owing} [name=amount]`)) === '7002.73' && (await dm.inputValue(`${owing} [name=method]`)) === 'gcash'
    && await dm.$eval('#st-orders .st-order select', (x) => x.value) === 'Delivered' && (await dm.textContent('#st-order-detail')).includes(`delivered ${thisDay}`), await dm.textContent(owing));
  await axe(dm, 'studio, delivered with money owed'); await fits('an order');
  await dm.click(`${owing} .st-pay-record`); await toastHas('paid in full');
  ok('studio orders: one tap later the order is paid, with both payments on its page', (await dm.textContent(`${owing} .st-ar`)).includes('paid ₱13,105.47 · ₱0.00 left · paid') && (await dm.$$(`${owing} .st-paid`)).length === 2 && !(await dm.$(`${owing} .st-receive`)) && !(await dm.$('.st-pay-form')),
    await dm.textContent(owing));
  // designs and the client's relationship (§1B, 4C)
  await stTab('clients'); await dm.click('.st-client:has-text("Made-up Client")'); await dm.waitForSelector('.st-design-form');
  await dm.click('.st-design-save'); await toastHas('Name the design');
  await dm.fill('.st-design-form [name=name]', 'Made-up gown sketch'); await dm.fill('.st-design-form [name=colours]', 'blush satin');
  await Promise.all([dm.waitForEvent('filechooser'), dm.click('.st-design-photo')]); const picking = await dm.getAttribute('.st-design-photo', 'aria-busy');
  await dm.evaluate(() => document.querySelector('.st-design-form input[type=file]').dispatchEvent(new Event('cancel'))); // what the browser says when the person closes the picker
  ok('studio forms: closing the photo picker without choosing leaves the button ready for the next tap', picking === 'true' && await dm.waitForFunction(() => !document.querySelector('.st-design-photo').hasAttribute('aria-busy'), null, { timeout: 3000 }).then(() => true, () => false));
  const [dfc] = await Promise.all([dm.waitForEvent('filechooser'), dm.click('.st-design-photo')]); await dfc.setFiles({ name: 'sketch.png', mimeType: 'image/png', buffer: sketch }); await toastHas('Photo ready');
  await dm.click('.st-design-save'); await dm.waitForSelector('.st-design-img');
  await dm.fill('.st-crm-form [name=colours]', 'blush, ivory'); await dm.fill('.st-crm-form [name=dates]', 'birthday 3 May'); await dm.click('.st-crm-save'); await toastHas('Saved.');
  await dm.waitForFunction(() => document.querySelector('#st-client-detail')?.textContent.includes('History: 1 order')).catch(() => {});
  ok('studio clients: designs with a sketch, preferences and dates, and the order history', (await dm.textContent('#st-client-detail')).includes('Made-up gown sketch') && (await dm.$eval('.st-crm-form [name=dates]', (x) => x.value)) === 'birthday 3 May'
    && (await dm.textContent('#st-client-detail')).includes('History: 1 order'), (await dm.textContent('#st-client-detail')).slice(0, 300));
  // reports, suppliers, exports and marketing (§2, 4A–4D)
  await stTab('money'); await dm.waitForSelector('.st-campaign-add');
  const rep = await dm.textContent('#st-money');
  ok('studio reports: by month, best sellers, materials used, production, suppliers side by side', rep.includes('Reports and growth') && rep.includes('Evening gown') && rep.includes('Made-up Textiles ★★★★') && rep.includes('Delivered1') && rep.includes('Chiffon, made-up'), rep.slice(rep.indexOf('Reports'), rep.indexOf('Reports') + 500));
  const [jcsv] = await Promise.all([dm.waitForEvent('download'), dm.click('.st-csv-journal')]);
  const jtext = readFileSync(await jcsv.path(), 'utf8');
  ok('studio export: the journal as CSV for an accountant, materials used included', jtext.startsWith('date,entry,account') && jtext.includes('Cost of goods sold: materials') && jtext.includes('13105.47'));
  const [ocsv] = await Promise.all([dm.waitForEvent('download'), dm.click('.st-csv-orders')]); const [ecsv] = await Promise.all([dm.waitForEvent('download'), dm.click('.st-csv-expenses')]);
  ok('studio export: orders with what was paid, and expenses', readFileSync(await ocsv.path(), 'utf8').includes('13105.47,13105.47') && readFileSync(await ecsv.path(), 'utf8').includes('8000.00'));
  await dm.click('.st-campaign-add'); await toastHas('Name the campaign');
  await dm.fill('#st-campaign-form [name=name]', 'Made-up bridal fair'); await dm.click('.st-campaign-add'); await toastHas('Campaign Made-up bridal fair added');
  await dm.click('.st-inquiry-add'); await toastHas('Type who asked');
  await dm.fill('#st-inquiry-form [name=name]', 'Made-up Lead'); await dm.fill('#st-inquiry-form [name=message]', 'debut gown'); await dm.selectOption('#st-inquiry-form [name=campaign]', { label: 'Made-up bridal fair' });
  await dm.click('.st-inquiry-add'); await dm.waitForSelector('.st-inquiry select');
  await dm.selectOption('.st-inquiry select', 'replied'); await toastHas('Replied');
  await dm.selectOption('.st-inquiry select', 'won'); await toastHas('is now a client');
  ok('studio marketing: a campaign, an inquiry from it that became a client', (await dm.textContent('#st-money')).includes('1 inquiry · 1 became clients'));
  await axe(dm, 'studio, reports and growth'); await fits('money');
  // payables (§3C): a purchase on account, a bill, payments; the spec's other reports
  await stTab('costing');
  await dm.selectOption('#st-stock-form [name=kind]', 'purchase'); await dm.fill('#st-stock-form [name=qty]', '2'); await dm.fill('#st-stock-form [name=price]', '300');
  await dm.selectOption('#st-stock-form [name=supplier]', 'Made-up Textiles'); await dm.check('#st-stock-form [name=onAccount]'); await dm.click('.st-stock-record'); await toastHas('Buy more: recorded');
  await stTab('money');
  await dm.click('.st-bill-add'); await toastHas('Choose the supplier');
  await dm.selectOption('#st-bill-form [name=supplier]', 'Made-up Textiles'); await dm.fill('#st-bill-form [name=ref]', 'INV-7'); await dm.fill('#st-bill-form [name=owed]', '1500'); await dm.fill('#st-bill-form [name=due]', '2020-01-01');
  await dm.click('.st-bill-add'); await toastHas('Bill from Made-up Textiles recorded');
  await dm.fill('#st-billpay-form [name=amount]', '0'); await dm.click('.st-billpay-add'); await toastHas('Type the amount');
  await dm.fill('#st-billpay-form [name=amount]', '99999'); await dm.click('.st-billpay-add'); await toastHas('more than the');
  await dm.fill('#st-billpay-form [name=amount]', '200'); await dm.click('.st-billpay-add'); await toastHas('Paid ₱200.00');
  const apText = await dm.textContent('#st-money');
  ok('studio payables: a purchase on account and a bill, a partial payment, balances and overdue status; the books still balance', apText.includes('₱600.00 · paid ₱200.00 · ₱400.00 left · partial') && apText.includes('INV-7 · due 2020-01-01') && apText.includes('overdue')
    && apText.includes('BalancedYes'), apText.slice(apText.indexOf('Payables'), apText.indexOf('Payables') + 300));
  ok('studio reports: expenses by category, inventory value, profitability by garment type', apText.includes('Expenses: rent') && apText.includes('Inventory value at batch cost') && apText.includes('Profitability by garment type'));
  // custom stages, order details, and drafting from the client's measurements (2A, 2B)
  await stTab('orders');
  await dm.fill('#st-stages-form textarea', 'Design approval\nPattern drafting\nSewing'); await dm.click('.st-stages-save'); await toastHas('ending with Delivered');
  await dm.fill('#st-stages-form textarea', 'Design approval\nPattern drafting\nSewing\nDelivered'); await dm.click('.st-stages-save'); await toastHas('Stages saved');
  ok('studio orders: the owner changes the production stages', (await dm.$$eval('#st-orders .st-order select option', (o) => o.map((x) => x.value))).join() === 'Design approval,Pattern drafting,Sewing,Delivered');
  await dm.evaluate(() => { document.querySelector('.st-order-form')?.classList.add('was'); });
  await dm.click('#st-orders .st-order-open'); await dm.waitForSelector('.st-order-form:not(.was)'); // drawn again: the order was open already
  await dm.fill('.st-order-form [name=due]', '2027-03-01'); await dm.fill('.st-order-form [name=construction]', 'french seams, made-up'); await dm.click('.st-order-save'); await toastHas('Order saved');
  const [ffc] = await Promise.all([dm.waitForEvent('filechooser'), dm.click('.st-fit-photo')]); await ffc.setFiles({ name: 'fit.png', mimeType: 'image/png', buffer: sketch }); await toastHas('Photo ready');
  await dm.fill('.st-fit-form [name=notes]', 'second fitting, made-up'); await dm.fill('.st-fit-form [name=next]', '2027-02-20'); await dm.click('.st-fit-save'); await dm.waitForSelector('.st-fit img');
  ok('studio orders: delivery date and construction notes kept; a fitting with its photo and next appointment', (await dm.$eval('.st-order-form [name=construction]', (x) => x.value)) === 'french seams, made-up' && (await dm.textContent('#st-orders #st-order-detail')).includes('next 2027-02-20'),
    JSON.stringify([await dm.$eval('.st-order-form [name=construction]', (x) => x.value), await dm.textContent('#st-orders #st-order-detail')]).slice(0, 400));
  await dm.selectOption('#st-orders .st-order select', 'Sewing'); await toastHas('Sewing'); await dm.selectOption('#st-orders .st-order select', 'Delivered'); await toastHas('delivered.');
  ok('studio orders: Delivered chosen in the list: the day is kept, and with nothing owed there is nothing more to do', (await dm.textContent('#st-order-detail')).includes(`delivered ${thisDay}`) && !(await dm.textContent('#toast')).includes('owed') && !(await dm.$('.st-pay-form')), await dm.textContent('#toast'));
  // orders as versions before 1.54.1 kept them: a price with a fraction of a centavo behind it (₱819.8611…), and one at ₱0
  await dm.evaluate(async (url) => {
    const { session } = await import(url), { store } = await session({ user: Object.keys(JSON.parse(localStorage.getItem('bodice-studio-roles')))[0] });
    for (const [number, price] of [['ORD-OLD-1', '29515/36'], ['ORD-OLD-2', '0']]) {
      const o = await store.create('order', { number, client: null, clientName: 'Made-up Old', garment: 'Old gown', stage: 'Design approval', date: '2026-12-01' });
      await store.create('costing', { kind: 'order', order: number, orderId: o.id, price, schedule: [] });
    }
  }, at('js/studio/session.js'));
  await stTab('money');
  const line = (n) => dm.textContent(`.st-ar:has-text("ORD-OLD-${n}")`);
  ok('studio money: an order at ₱0 is paid, and does not stop the books', (await line(2)).includes('₱0.00 left · paid') && (await dm.textContent('#st-money')).includes('BalancedYes'), await dm.textContent('#st-money').then((t) => t.slice(0, 300)));
  const unpaid = await line(1);
  await dm.click('.st-ar:has-text("ORD-OLD-1") .st-receive'); await dm.click('.st-pay-record'); await toastHas('Recorded ₱819.86 from Made-up Old: paid in full.');
  ok('studio money: an old price with a hidden fraction of a centavo is paid by the amount shown, in one tap', unpaid.includes('₱819.86 · paid ₱0.00 · ₱819.86 left · unpaid') && (await line(1)).includes('paid ₱819.86 · ₱0.00 left · paid') && (await dm.textContent('#st-money')).includes('BalancedYes'), await line(1));
  await stTab('orders'); await dm.click('#st-orders .st-order:has-text("Made-up Client") .st-order-open'); await dm.waitForSelector('.st-order-draft');
  await dm.click('.st-order-draft'); await dm.waitForFunction(() => document.querySelector('#view-measure').classList.contains('active'));
  ok('studio orders: drafting from the client\'s measurements opens Measure with them (71 cm waist = 27.953")', await dm.evaluate(() => Math.abs(window.__bodice.state.m.waist - 27.953) < 0.001 && /Made-up Client/.test(document.querySelector('#profile-name').value)),
    JSON.stringify(await dm.evaluate(() => [window.__bodice.state.m.waist, document.querySelector('#profile-name').value])));
  await dm.click('#view-measure .seg-mode button[data-v=studio]'); await dm.waitForSelector('#view-st-today.active');
  // the person who owned this phone's Studio is not on it any more (a lock set up later, or access restored, gives the same person a new id)
  await dm.evaluate(() => localStorage.setItem('bodice-studio-roles', '{"gone":"owner"}')); await dm.reload(); await dm.waitForSelector('.tab[data-st=today]', { state: 'attached' });
  await dm.evaluate(() => document.querySelector('.tab[data-st=today]').click()); await dm.waitForSelector('#st-today .st-cards');
  ok('studio roles: an owner who is no longer on the phone does not lock its Studio', await dm.$$eval('.tab[data-st]:not([hidden])', (t) => t.map((x) => x.dataset.st).join()) === 'today,clients,costing,orders,money' && (await dm.textContent('#st-today')).includes('Signed in as Owner / admin'));
  await dm.evaluate(() => { const r = JSON.parse(localStorage.getItem('bodice-studio-roles')); delete r.gone; localStorage.setItem('bodice-studio-roles', JSON.stringify(r)); });
  // a seamstress (another role) sees only Today and Orders, and no money anywhere
  await dm.evaluate(() => new Promise((done) => { // as on a phone that joined the Studio as a seamstress's
    const r = JSON.parse(localStorage.getItem('bodice-studio-roles')); for (const k of Object.keys(r)) r[k] = 'seamstress'; localStorage.setItem('bodice-studio-roles', JSON.stringify(r));
    const d = indexedDB.open('bodice-studio-sync', 1); d.onsuccess = () => { const q = d.result.transaction('kv', 'readwrite').objectStore('kv').put({ state: 'in', role: 'seamstress', user: 'x', gen: 0 }, 'place'); q.onsuccess = () => { d.result.close(); done(); }; };
  }));
  await dm.reload(); await dm.waitForSelector('.tab[data-st=today]', { state: 'attached' });
  await dm.evaluate(() => document.querySelector('.tab[data-st=today]').click());
  await dm.waitForFunction(() => document.querySelector('#st-today .st-cards') && !document.querySelector('#st-today').textContent.includes('₱') && document.querySelectorAll('.tab[data-st]:not([hidden])').length === 2).catch(() => {});
  ok('studio roles: a seamstress opens Today and Orders only, without prices or balances', await dm.$$eval('.tab[data-st]:not([hidden])', (t) => t.map((x) => x.dataset.st).join()) === 'today,orders'
    && !(await dm.textContent('#st-today')).includes('₱'), JSON.stringify({ tabs: await dm.$$eval('.tab[data-st]:not([hidden])', (t) => t.map((x) => x.dataset.st)), today: (await dm.textContent('#st-today')).slice(0, 200), roles: await dm.evaluate(() => localStorage.getItem('bodice-studio-roles')), layout: await dm.evaluate(() => window.__bodice?.state?.layout) }));
  await dm.evaluate(async (url) => { await import(url).then((m) => m.render('money', document.querySelector('#st-money'), { user: Object.keys(JSON.parse(localStorage.getItem('bodice-studio-roles')))[0], toast() {}, deliver() {} })); }, at('js/studio/ui.js'));
  ok('studio roles: Money refuses a seamstress', (await dm.textContent('#st-money')) === 'Money is not for your role here (Seamstress).');
  await closeContext(ctx);
}

const REPO = 'rvmendillo/basic_bodice', TOKEN = `github_pat_${'MadeUp7'.repeat(6)}`, PASS = 'e2e-pass';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, accept', 'access-control-allow-methods': 'GET, PUT, POST, PATCH, DELETE' };

/** One published site and its GitHub, and phones that use it: { site, live, studio, auths, phones, phone, approveHere }. */
async function sharedStudio({ b, devices, newPage, provoked, newPasskeys, authOpts, URL0 }) {
  // the published site: a users file with a passphrase and the shared GitHub token, no devices approved yet
  const key = crypto.getRandomValues(new Uint8Array(32)), made = await sealFiles({ notes: [{ name: 'zz Class notes (typed).md', caption: 'Class notes (typed)', type: 'text/markdown', data: Buffer.from('# Made-up notes').toString('base64') }] }, key, { passphrase: PASS, argon2: { m: 64, t: 1, p: 1 } });
  const site = fakeGitHub({ name: REPO, branch: 'claude/main', files: { 'notes/users.enc.json': await shareToken(made.users, key, TOKEN) } });
  site.refs.set('gh-pages', site.refs.get('claude/main'));
  const live = () => site.text('notes/users.enc.json', 'gh-pages'), studio = (path = 'keys.json') => site.json(path), auths = new Set();
  const phones = [];
  /** A phone: its own storage, its own Face ID (`auth`: the same iCloud passkeys as another phone's are not needed here). */
  const phone = async (tag, device = 'iPhone 13') => {
    const ctx = await b.newContext({ ...devices[device], serviceWorkers: 'block', acceptDownloads: true }), pg = await newPage(ctx, tag), it = { tag, ctx, pg, down: false };
    ctx.setDefaultTimeout(15000); await ctx.addInitScript(newPasskeys);
    const cdp = await ctx.newCDPSession(pg);
    await cdp.send('WebAuthn.enable'); await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { ...authOpts, hasPrf: true } });
    await pg.route('**/notes/users.enc.json', (r) => r.fulfill({ contentType: 'application/json', body: live() }));
    await pg.route('**/notes/notes.enc.json*', (r) => r.fulfill({ contentType: 'application/json', body: made.files['notes.enc.json'] }));
    await pg.route('https://api.github.com/**', async (route) => {
      const r = route.request(), u = new URL(r.url());
      if (it.down) { await route.abort('internetdisconnected'); return; }
      if (r.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: CORS }); return; }
      auths.add((await r.allHeaders()).authorization);
      const a = site.handle(r.method(), u.pathname.slice(`/repos/${REPO}`.length) + u.search, r.postData() ? JSON.parse(r.postData()) : null);
      await route.fulfill({ status: a.status, headers: CORS, contentType: 'application/json', body: JSON.stringify(a.body) });
    });
    for (const p of ['git/ref/heads/studio-data', 'contents/keys.json']) provoked.add(`${tag}: Failed to load resource: the server responded with a status of 404 (Not Found) @ /repos/${REPO}/${p}`); // before the Studio is shared
    it.offline = async (off) => { it.down = off; await ctx.setOffline(off); };
    await ctx.addInitScript(() => { // every message shown, so a short one is not missed
      window.said = [];
      new MutationObserver(() => { const t = document.querySelector('#toast .toast-msg')?.textContent; if (t && t !== window.said.at(-1)) window.said.push(t); }).observe(document, { subtree: true, childList: true, characterData: true });
    });
    /** Wait for a text in `sel`; a miss says what is there instead. */
    const says = async (sel, t) => { try { await pg.waitForFunction(([s, x]) => document.querySelector(s)?.textContent.includes(x), [sel, t], { timeout: 20000 }); } catch { throw new Error(`${tag}: waited for "${t}" in ${sel}, which says "${await pg.evaluate((s) => document.querySelector(s)?.textContent, sel)}"`); } };
    it.says = async (t) => { try { await pg.waitForFunction((x) => window.said.some((y) => y.includes(x)), t, { timeout: 20000 }); } catch { throw new Error(`${tag}: waited for the message "${t}"; it said ${JSON.stringify(await pg.evaluate(() => window.said))}`); } };
    it.notes = (t) => says('#notes-msg', t);
    /** Tap `sel`, and wait for a message that is new. */
    it.tap = async (sel, t) => { await pg.evaluate(() => { const m = document.querySelector('#toast .toast-msg'); if (m) m.textContent = ''; }); await pg.evaluate(() => { window.said.length = 0; }); await pg.click(sel); await it.says(t); };
    it.tab = async (t) => { await pg.evaluate((x) => document.querySelector(`#st-${x} .st-body`)?.classList.add('was'), t); await pg.click(`.tab[data-st=${t}]`); await pg.waitForSelector(`#st-${t} .st-body:not(.was) > *`); }; // drawn anew
    it.studio = async () => { if (await pg.isVisible('#view-measure .seg-mode')) await pg.click('#view-measure .seg-mode button[data-v=studio]'); await it.tab('today'); await pg.waitForSelector('#st-today .st-cards'); }; // each person's layout is kept: the Studio opens on it
    it.tabs = () => pg.$$eval('.tab[data-st]:not([hidden])', (l) => l.map((x) => x.dataset.st).join());
    it.synced = () => pg.waitForFunction(() => document.querySelector('.view.active .st-status')?.textContent.startsWith('Synced'), null, { timeout: 30000 });
    it.sync = async () => { await it.tab('today'); await it.tap('.st-sync', 'Synced: '); };
    it.unlock = async () => { await pg.waitForSelector('#app-lock:not([inert])', { state: 'visible' }); await pg.click('#lock-faceid'); await pg.waitForSelector('#app-lock', { state: 'hidden' }); };
    it.about = async () => { await pg.click('.tab[data-st=today]'); await pg.click('#btn-about-s'); await pg.waitForSelector('#sheet-about[open]'); };
    it.devices = async () => { await pg.click('.tab[data-st=today]'); await pg.click('#btn-notes-s'); await it.notes('Unlocked'); };
    it.close = async () => { await pg.click('#sheet-notes [data-close]'); await pg.waitForSelector('#sheet-notes', { state: 'hidden' }); };
    phones.push(it);
    await pg.goto(URL0); await pg.waitForFunction(() => document.querySelector('#mtable tr') || document.querySelector('#app-lock')?.offsetParent); // an approved site opens locked on a new phone
    return it;
  };
  /** Approve a phone with the notes' passphrase, on the phone itself. */
  const approveHere = async (it, name, owner) => {
    await it.pg.click('#btn-notes'); await it.pg.fill('#notes-pass', PASS); await it.pg.click('#notes-unlock'); await it.notes('Unlocked');
    await it.pg.$eval('#faceid-more', (d) => { d.open = true; }).catch(() => {});
    await it.pg.fill('#faceid-name', name); await it.pg.fill('#faceid-owner', owner); await it.pg.click('#faceid-add'); await it.notes('Published: live in about a minute');
    await it.close(); await it.pg.reload(); await it.unlock();
  };
  return { site, live, studio, auths, phones, phone, approveHere };
}
/** The Edit panel of the device named `n` on `it`'s Approved devices page, and the start of what it says of its Studio role. */
const deviceRow = (n) => `#faceid-list .faceid-row:has-text("${n}")`;
const editDevice = async (it, n) => { await it.pg.click(deviceRow(n)); await it.pg.waitForFunction((x) => !document.querySelector('#edit-panel').hidden && document.querySelector('#edit-title').textContent === `Edit ${x}`, n); };
const roleNote = (it, t) => it.pg.waitForFunction((x) => document.querySelector('#edit-role-note').textContent.startsWith(x), t, { timeout: 20000 })
  .catch(async () => { throw new Error(`${it.tag}: waited for "${t}"; the Studio role says "${await it.pg.textContent('#edit-role-note')}"`); });

export async function studioSyncChecks({ ok, axe, closeContext, provoked, smallTargets, OUT, ...kit }) {
  const { site, live, studio, auths, phones, phone, approveHere } = await sharedStudio({ provoked, ...kit });

  // ---------- the owner's phone: approved, then the Studio shared ----------
  const own = await phone('studio-owner');
  await approveHere(own, 'Ana phone', 'Ana');
  await own.studio();
  await own.tab('clients');
  await own.pg.fill('#st-client-form [name=name]', 'Made-up Rosa'); await own.pg.fill('#st-client-form [name=phone]', '0917 111 1111'); await own.tap('#st-client-form button', 'Added Made-up Rosa');
  await own.pg.click('.st-client:has-text("Made-up Rosa")'); await own.pg.waitForSelector('.st-measure-form');
  for (const [k, v] of [['bust', '36'], ['waist', '29'], ['hip', '39']]) await own.pg.fill(`.st-measure-form [name=${k}]`, v);
  await own.tap('.st-measure-form button', 'Measurements saved');
  // an order, from a costing and its quotation
  await own.tab('costing');
  await own.pg.fill('#st-material-form [name=name]', 'Crepe, made-up'); await own.pg.fill('#st-material-form [name=price]', '400'); await own.pg.fill('#st-material-form [name=qty]', '6'); await own.tap('#st-material-form button', 'Added Crepe');
  await own.pg.waitForSelector('.st-line [name=material] option', { state: 'attached' });
  await own.pg.fill('.st-line [name=qty]', '72'); await own.pg.fill('.st-labor [name=hours]', '10'); await own.pg.click('.st-compare'); await own.pg.waitForSelector('.st-quote');
  await own.pg.selectOption('#st-costing [name=client]', { label: 'Made-up Rosa' }); await own.pg.fill('#st-costing [name=garment]', 'Barong gown');
  await Promise.all([own.pg.waitForEvent('download'), own.pg.click('.st-quote')]);
  await own.tab('orders'); await own.pg.click('.st-quote-row'); await own.pg.waitForSelector('.st-quote-approve');
  await own.tap('.st-quote-approve', 'approved'); await own.tap('.st-quote-order', 'made from');
  await own.tab('today');
  ok('studio sync: nothing is sent before the owner shares it', !site.refs.has('studio-data') && (await own.pg.textContent('.st-sync-state')).startsWith('The Studio is on this device only.'));
  await own.offline(true); await own.tap('.st-sync', 'Sync needs the internet: your changes stay saved here.'); await own.offline(false);
  provoked.add(`studio-owner: Failed to load resource: net::ERR_INTERNET_DISCONNECTED @ /repos/${REPO}/contents/keys.json`);
  await own.tap('.st-sync', 'Synced: ');
  ok('studio sync: the first device shares the Studio with the app\'s shared token, on a branch of its own that holds only the sync\'s files', site.paths().every((p) => p === 'README.md' || p === 'keys.json' || /^ops\/[\w-]+\/\d{8}\.json$/.test(p)) && site.paths().length >= 4
    && [...auths].join() === `Bearer ${TOKEN}`, site.paths().join());
  ok('studio sync: nothing readable on GitHub: no client, garment, price or device name', !/Rosa|Barong|Crepe|made-up|Ana phone/i.test(site.paths().map((p) => site.text(p)).join('\n')));
  await own.synced();
  ok('studio sync: the state is on every tab', (await own.pg.textContent('#st-today .st-status')).startsWith('Synced at') && await (async () => { await own.tab('orders'); return (await own.pg.textContent('#st-orders .st-status')).startsWith('Synced at'); })());

  // ---------- a second phone registers from its lock screen; the owner scans its QR code ----------
  const mia = await phone('studio-mia');
  await mia.pg.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
  await mia.pg.evaluate(() => { document.getElementById('lock-reg').open = true; });
  await mia.pg.fill('#lock-reg-name', 'Mia tablet'); await mia.pg.fill('#lock-reg-owner', 'Mia'); await mia.pg.uncheck('#lock-reg-existing'); await mia.pg.click('#lock-reg-go');
  await mia.pg.waitForSelector('#lock-reg-qr-box', { state: 'visible', timeout: 20000 });
  const qr = await mia.pg.locator('#lock-reg-qr').screenshot(), sas = (await mia.pg.textContent('#lock-reg-sas')).match(/\d{3}[ -]?\d{3}/)?.[0];
  await own.devices();
  const [fc] = await Promise.all([own.pg.waitForEvent('filechooser'), own.pg.click('#reg-photo')]); await fc.setFiles({ name: 'qr.png', mimeType: 'image/png', buffer: qr });
  await own.notes('A registration request from Mia tablet (Mia)');
  ok('approve by QR: the code shown on the new phone\'s lock screen, photographed, gives its request here, with the same safety code', !!sas && (await own.pg.textContent('#notes-msg')).includes(sas), `${sas} | ${await own.pg.textContent('#notes-msg')}`);
  await own.pg.click('#reg-approve'); await own.notes('Approved: Mia tablet (Mia).'); await own.notes('Published: live in about a minute');

  // ---------- its Studio role, on the Approved devices page ----------
  const row = deviceRow, badge = (n) => own.pg.waitForFunction(([s, t]) => [...document.querySelectorAll('#faceid-list .faceid-row')].find((r) => r.textContent.includes(s))?.querySelector('.studio-badge')?.textContent === t, n, { timeout: 20000 });
  const note = (t) => roleNote(own, t), edit = (n) => editDevice(own, n);
  await badge(['Ana phone', 'Owner / admin']);
  ok('approved devices: each one shows its Studio role; one that is not in it shows none', !(await own.pg.$(`${row('Mia tablet')} .studio-badge`)));
  await edit('Ana phone'); await note('This device is yours');
  ok('approved devices: the owner\'s own phone keeps its role (another owner first), and shows what the role decides and its safety code', await own.pg.isDisabled('#edit-role') && (await own.pg.inputValue('#edit-role')) === 'owner'
    && (await own.pg.textContent('#edit-role-says')) === 'Owner / admin: sees Today, Clients, Costing, Orders and Money, with prices and money, and gives the others their role.' && (await own.pg.textContent('#edit-code')) === (await own.pg.textContent('#st-today .st-code')), await own.pg.textContent('#edit-studio'));
  await edit('Mia tablet'); await note('Not in the Studio.');
  ok('approved devices: the Edit panel is grouped: way in, Studio role and safety code, remove; the role lists all six and "Not in the Studio"', (await own.pg.$$eval('#edit-panel .group-title', (l) => l.filter((x) => x.offsetParent).map((x) => x.textContent).join())) === 'Edit Mia tablet,Way in,Studio role and safety code,Remove'
    && (await own.pg.$$('#edit-role option')).length === 7 && (await own.pg.textContent('#edit-code')) === 'None until it opens the Studio' && await own.pg.isHidden('#edit-studio-open'), await own.pg.textContent('#edit-studio'));
  await axe(own.pg, 'approved devices, edit with a Studio role');
  ok('approved devices: tap targets >= 44px', (await own.pg.evaluate(smallTargets)).length === 0, (await own.pg.evaluate(smallTargets)).join(' '));
  await own.pg.screenshot({ path: `${OUT}/m-device-role.png` });
  await own.pg.selectOption('#edit-role', 'seamstress'); await note('It gets this role when it opens the Studio.'); await badge(['Mia tablet', 'Seamstress (has not joined yet)']);
  ok('approved devices: a role given before the device has opened the Studio waits for it', Object.values(studio().presets).join() === 'seamstress' && Object.keys(studio().devices).length === 1);
  await own.pg.click('#edit-cancel'); await own.close();

  // ---------- the second phone: in by itself with its role ----------
  await mia.pg.reload(); await mia.unlock();
  await mia.studio();
  await mia.pg.waitForFunction(() => document.querySelector('#st-today .st-status')?.textContent.startsWith('This device asked to join the Studio'), null, { timeout: 30000 });
  ok('studio devices: a device with a role waiting asks by itself, with no token to type and no notes to open', Object.keys(studio().requests).length === 1);
  await own.sync();
  ok('studio devices: the owner\'s sync lets it in with the role it was given', Object.values(studio().devices).map((d) => d.role).sort().join() === 'owner,seamstress' && !Object.keys(studio().requests).length && Object.keys(studio().finance).length === 1);
  await mia.tap('.st-sync', 'Synced: ');
  const got = await mia.pg.evaluate(() => window.said.at(-1));
  ok('studio sync: the seamstress gets the Studio\'s records; the money files stay sealed from her role', got.includes('kept sealed from this role'), got);
  ok('studio roles: her role decides the tabs, and nothing shows money', (await mia.tabs()) === 'today,orders' && (await mia.pg.textContent('#st-today')).includes('Signed in as Seamstress') && !(await mia.pg.textContent('#st-today')).includes('₱'), `${await mia.tabs()} | ${await mia.pg.textContent('#st-today')}`);
  // her own Approved devices page: roles and safety codes are there to read, and who changes them
  const hers = await mia.pg.textContent('#st-today .st-code');
  await mia.devices(); await editDevice(mia, 'Mia tablet'); await roleNote(mia, 'In the Studio as Seamstress. Only the Studio\'s owner gives roles');
  ok('approved devices: whoever is in the Studio sees each device\'s role, what it decides and its safety code; only the owner can change it', await mia.pg.isDisabled('#edit-role') && (await mia.pg.inputValue('#edit-role')) === 'seamstress' && /^\d{3} \d{3}$/.test(hers)
    && (await mia.pg.textContent('#edit-code')) === hers && (await mia.pg.textContent('#edit-role-says')) === 'Seamstress: sees Today and Orders, no prices or money.' && (await mia.pg.$$('#faceid-list .studio-badge')).length === 2, await mia.pg.textContent('#edit-studio'));
  await editDevice(mia, 'Ana phone'); await roleNote(mia, 'In the Studio as Owner / admin. Only the Studio\'s owner gives roles');
  ok('approved devices: the owner\'s device shows its own code there', (await mia.pg.textContent('#edit-code')) === (await own.pg.textContent('#st-today .st-code')));
  await mia.pg.click('#edit-cancel'); await mia.close();
  await mia.tab('orders');
  ok('studio sync: the order is there, without the quotation or a price', (await mia.pg.textContent('#st-orders')).includes('Made-up Rosa · Barong gown') && !(await mia.pg.$('.st-quote-row')) && !(await mia.pg.textContent('#st-orders')).includes('₱'));
  await mia.pg.evaluate(() => { window.said.length = 0; }); await mia.pg.selectOption('.st-order select', 'Delivered'); await mia.says(' delivered.');
  ok('studio orders: delivered by someone without a money role, with money owed: nothing is said of it', !/₱|owed/.test(await mia.pg.evaluate(() => window.said.join())) && !(await mia.pg.$('.st-pay-form')) && !(await mia.pg.textContent('#st-orders')).includes('₱'), await mia.pg.evaluate(() => window.said.join()));
  // a change goes by itself, and arrives by itself
  await mia.pg.selectOption('.st-order select', 'Construction'); await mia.pg.waitForFunction(() => document.querySelector('#st-orders .st-status')?.textContent.startsWith('1 change saved on this device'), null, { timeout: 10000 });
  await mia.synced();
  await own.tab('orders'); await own.pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // back in the app
  await own.pg.waitForFunction(() => document.querySelector('#st-orders .st-order select')?.value === 'Construction', null, { timeout: 20000 });
  ok('studio sync: a change is sent a few seconds after, and shows on the other phone without a tap', true);

  // ---------- another role: clients, on both phones ----------
  await own.devices(); await badge(['Mia tablet', 'Seamstress']); await edit('Mia tablet'); await note('In the Studio as Seamstress.');
  ok('approved devices: the owner sees the same safety code for it as it shows itself', (await own.pg.textContent('#edit-code')) === hers, `${hers} | ${await own.pg.textContent('#edit-code')}`);
  await own.pg.selectOption('#edit-role', 'designer'); await note('In the Studio as Designer.'); await badge(['Mia tablet', 'Designer']); await own.pg.click('#edit-cancel'); await own.close();
  await mia.sync(); await mia.pg.waitForFunction(() => document.querySelectorAll('.tab[data-st]:not([hidden])').length === 3);
  ok('studio roles: a new role reaches the device at its next sync', (await mia.tabs()) === 'today,clients,orders' && (await mia.pg.textContent('#st-today')).includes('Signed in as Designer'));
  const profile = (it, n) => it.pg.evaluate((x) => window.__bodice.data().profiles.find((p) => p.name === x)?.m ?? null, n);
  await mia.tab('clients');
  ok('one list of clients: the Studio\'s client is a Dressmaker client on the second phone too, with the measurements', await (async () => { const m = await profile(mia, 'Made-up Rosa'); return m?.bust === 36 && m.waist === 29 && m.hip === 39; })());
  // both change the same client while apart: both changes stay
  const openRosa = async (it) => { await it.tab('clients'); await it.pg.click('.st-client:has-text("Made-up Rosa")'); await it.pg.waitForSelector('.st-client-edit'); };
  await openRosa(mia); await openRosa(own); await mia.offline(true); await own.offline(true);
  await mia.pg.fill('.st-client-edit [name=notes]', 'narrow shoulders, made-up'); await mia.tap('.st-client-save', 'Made-up Rosa: saved.');
  ok('studio sync: offline, the change is kept here and says so', await mia.pg.waitForFunction(() => document.querySelector('#st-clients .st-status')?.textContent === '1 change saved on this device, sent once it is back online.', null, { timeout: 10000 }).then(() => true));
  await own.pg.fill('.st-client-edit [name=phone]', '0917 222 2222'); await own.tap('.st-client-save', 'Made-up Rosa: saved.');
  await own.pg.fill('.st-measure-form [name=waist]', '28.5'); await own.tap('.st-measure-form button', 'Measurements saved');
  await own.offline(false); await own.synced(); await mia.offline(false); await mia.synced();
  await mia.pg.waitForFunction(() => document.querySelector('.st-client-edit [name=phone]')?.value === '0917 222 2222', null, { timeout: 20000 });
  ok('studio sync: two people changed one client while apart: both changes stay, and the client stays open', (await mia.pg.inputValue('.st-client-edit [name=notes]')) === 'narrow shoulders, made-up');
  ok('one list of clients: the new waist reached the Dressmaker on the second phone', (await profile(mia, 'Made-up Rosa')).waist === 28.5, JSON.stringify(await profile(mia, 'Made-up Rosa')));
  // a form half typed is not redrawn from under the fingers
  await mia.pg.fill('.st-design-form [name=name]', 'Half typed'); await own.sync();
  await openRosa(own); ok('studio sync: her notes reached the owner', (await own.pg.inputValue('.st-client-edit [name=notes]')) === 'narrow shoulders, made-up');
  await own.pg.fill('.st-client-edit [name=prefs]', 'long sleeves'); await own.tap('.st-client-save', 'Made-up Rosa: saved.'); await own.synced();
  await mia.pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await mia.pg.waitForTimeout(3000);
  ok('studio sync: a form half typed keeps what is in it', (await mia.pg.inputValue('.st-design-form [name=name]')) === 'Half typed');
  await mia.pg.fill('.st-design-form [name=name]', '');
  // the Dressmaker's side: a client added and measured there is the Studio's, on both phones
  await mia.pg.click('.tab[data-st=today]'); await mia.pg.click('#view-st-today .seg-mode button[data-v=dressmaker]');
  await mia.pg.click('.tab[data-view=view-clients]'); await mia.pg.click('#client-new'); await mia.pg.waitForSelector('#view-measure.active');
  await mia.pg.fill('#profile-name', 'Made-up Lia'); await mia.pg.press('#profile-name', 'Tab'); await mia.pg.fill('#f-bust', '33'); await mia.pg.press('#f-bust', 'Tab');
  await mia.studio(); await mia.tab('clients'); await mia.pg.waitForSelector('.st-client:has-text("Made-up Lia")'); await mia.synced(); await mia.sync();
  await own.sync(); await own.tab('clients'); await own.pg.waitForSelector('.st-client:has-text("Made-up Lia")');
  ok('one list of clients: a client added in the Dressmaker on one phone is a client and a Dressmaker profile on the other', (await profile(own, 'Made-up Lia'))?.bust === 33, JSON.stringify(await profile(own, 'Made-up Lia')));

  // ---------- money: given, and taken back ----------
  await own.devices(); await edit('Mia tablet'); await own.pg.selectOption('#edit-role', 'accounting'); await note('In the Studio as Accounting staff.'); await own.pg.click('#edit-cancel'); await own.close();
  await mia.sync(); await mia.pg.waitForSelector('.tab[data-st=money]:not([hidden])'); await mia.tab('money');
  ok('studio roles: with a money role, the prices written before reach the device', (await mia.pg.textContent('.st-ar')).includes('Made-up Rosa') && (await mia.pg.textContent('.st-ar')).includes('₱'), await mia.pg.textContent('#st-money').then((t) => t.slice(0, 200)));
  await mia.offline(true); await mia.pg.click('.st-ar .st-receive'); await mia.pg.fill('.st-pay-form [name=amount]', '500'); await mia.tap('.st-pay-record', 'Recorded ₱500.00'); // recorded while away: not sent yet
  const gen = studio().gen ?? 0;
  await own.devices(); await edit('Mia tablet'); await own.pg.selectOption('#edit-role', 'patternmaker'); await note('In the Studio as Pattern maker.'); await own.pg.click('#edit-cancel'); await own.close();
  ok('studio roles: a money role taken back gives the Studio new keys', studio().gen === gen + 1 && Object.keys(studio().finance).length === 1);
  await mia.offline(false); await mia.pg.click('.tab[data-st=today]'); await mia.tap('.st-sync', 'Synced: '); await mia.pg.waitForFunction(() => document.querySelector('.tab[data-st=money]').hidden);
  await own.sync(); await own.tab('money'); ok('studio sync: a payment she recorded before that, not sent yet, still reaches the owner', (await own.pg.textContent('.st-ar')).includes('paid ₱500.00'), await own.pg.textContent('.st-ar'));
  const keysHere = (it) => it.pg.evaluate(() => new Promise((yes) => { const r = indexedDB.open('bodice-studio-keys', 1); r.onsuccess = () => { const q = r.result.transaction('k').objectStore('k').get('keys'); q.onsuccess = () => { r.result.close(); const { old, ...now } = q.result; yes({ now: Object.keys(now).sort().join(), old: old.filter((k) => !k.own).map((k) => Object.keys(k).join()) }); }; }; }));
  const left = await keysHere(mia);
  ok('studio roles: the device keeps no money key, new or old', left.now === 'studio' && left.old.every((k) => !k.includes('finance')) && !(await mia.pg.textContent('#st-today')).includes('₱'), JSON.stringify(left));

  // ---------- the owner's backup, and a phone two people share ----------
  await own.tab('today'); const saveBackup = async (says) => { await own.pg.fill('#st-today [name=pass]', 'made-up passphrase 1'); const [f] = await Promise.all([own.pg.waitForEvent('download').catch(async () => { throw new Error(`no backup file; it said ${JSON.stringify(await own.pg.evaluate(() => window.said))}`); }), own.tap('.st-backup', says)]); return f.path(); };
  ok('studio backup: the owner is told what a backup is for before there is one', (await own.pg.textContent('.st-backup-state')).startsWith('No backup yet.'));
  await own.offline(true); await saveBackup('it cannot make a new phone the Studio\'s owner'); await own.offline(false);
  const backup = await saveBackup('Backup saved: the records stay encrypted'); await own.pg.waitForFunction(() => document.querySelector('.st-backup-state')?.textContent.startsWith('Last backup at'));
  ok('studio backup: one saved online can make a new phone the owner, and Today says when that was', Object.values(studio().backups).length === 1);
  await own.pg.click('.st-devices-show'); await own.pg.waitForSelector('.st-member');
  ok('studio devices: Today lists who is in, by the approved devices\' names, and leads to where the roles are set', (await own.pg.$$eval('.st-member', (l) => l.map((x) => x.textContent).sort().join())) === `Mia tablet · safety code ${hers}Pattern maker,This device · safety code ${await own.pg.textContent('#st-today .st-code')}Owner / admin`, await own.pg.$$eval('.st-member', (l) => l.map((x) => x.textContent).join()));
  await axe(own.pg, 'studio, devices');
  await own.pg.click('.st-open-devices'); await own.notes('Unlocked'); await own.close();
  await own.about(); await own.pg.fill('#user-name', 'Helper'); await own.pg.fill('#user-pass', 'helper-pass-1'); await own.pg.click('#user-add'); await own.says('Added Helper.'); await own.pg.click('#sheet-about [data-close]');
  await own.pg.click('.tab[data-st=orders]'); await own.tab('today'); await own.pg.waitForSelector('.st-person select');
  await own.pg.selectOption('.st-person:has-text("(you)") select', 'designer'); await own.says('only owner');
  ok('studio roles: the only owner of a phone cannot step down', (await own.pg.$eval('.st-person:has-text("(you)") select', (x) => x.value)) === 'owner');
  await own.pg.selectOption('.st-person:has-text("Helper") select', 'assistant'); await own.says('Helper is now Production assistant.');
  await own.about(); await own.pg.click('#user-switch'); await own.pg.waitForSelector('#lock-users', { state: 'visible' });
  await own.pg.click('#lock-users button:has-text("Helper")'); await own.pg.fill('#lock-pass', 'helper-pass-1'); await own.pg.click('#lock-unlock'); await own.pg.waitForSelector('#app-lock', { state: 'hidden' });
  await own.studio();
  ok('studio roles: on a phone two people share, each opens the Studio with their own role', (await own.tabs()) === 'today,orders' && (await own.pg.textContent('#st-today')).includes('Signed in as Production assistant') && !(await own.pg.$('.st-person')) && !(await own.pg.textContent('#st-today')).includes('₱'));
  await own.tap('.st-sync', 'It is sent when someone who can open the class notes opens the Studio here.');
  await own.tab('orders'); await own.pg.selectOption('.st-order select', 'Embellishment');
  await own.pg.waitForFunction(() => document.querySelector('#st-orders .st-status')?.textContent.startsWith('What you do here is kept on this phone.'), null, { timeout: 15000 });
  ok('studio sync: someone who cannot open the class notes (nor the token shared through them) is told what happens to their changes', true);
  await own.about(); await own.pg.click('#user-switch'); await own.pg.waitForSelector('#lock-users', { state: 'visible' }); await own.pg.click('#lock-users button:not(:has-text("Helper"))'); await own.unlock();
  await own.studio(); ok('studio roles: the owner is the owner again after the other person synced', (await own.tabs()) === 'today,clients,costing,orders,money' && (await own.pg.textContent('#st-today')).includes('Signed in as Owner / admin'));
  const stageOnMia = () => mia.pg.evaluate(() => document.querySelector('#st-orders .st-order select')?.value);
  await own.synced(); await mia.sync(); await mia.tab('orders');
  ok('studio sync: what the other person did goes with the owner\'s next sync', (await stageOnMia()) === 'Embellishment', await stageOnMia());

  // ---------- the sync branch deleted on GitHub (it looks like an old branch there) ----------
  site.refs.delete('studio-data');
  await mia.tab('today'); await mia.tap('.st-sync', 'The Studio\'s files are not on GitHub any more: its owner puts them back with Sync now.');
  await own.tab('today'); await own.pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await own.pg.waitForFunction(() => document.querySelector('#st-today .st-status')?.textContent.endsWith('Sync now puts them back.'), null, { timeout: 20000 });
  ok('studio sync: files deleted on GitHub are not put back by themselves; the owner is told how', !site.refs.has('studio-data'));
  await own.sync(); await mia.sync();
  ok('studio sync: Sync now puts the Studio back as it was, and each device sends what it has again', Object.values(studio().devices).map((d) => d.role).sort().join() === 'owner,patternmaker' && new Set(site.paths().filter((p) => p.startsWith('ops/')).map((p) => p.split('/')[1])).size === 2, site.paths().join());

  // ---------- the Studio started again by another device ----------
  site.refs.delete('studio-data');
  await join({ rem: remote({ token: 't', repo: { owner: REPO.split('/')[0], repo: REPO.split('/')[1] }, fetchFn: site.fetch }), me: { device: 'other', pair: await newKeyPair() }, user: 'x', keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  const answer = (it, yes) => { const seen = []; it.pg.once('dialog', (d) => { seen.push(d.message()); if (yes) d.accept(); else d.dismiss(); }); return seen; };
  const asked = answer(mia, true); await mia.tap('.st-sync', 'Asked to join: ');
  ok('studio devices: started again by another device: a member may ask to join that one, on its owner\'s word', asked[0].includes('started again by another device') && asked[0].includes('Ask to join it') && Object.keys(studio().requests).length === 1);
  answer(own, false); await own.tap('.st-sync', 'was started again by another device'); ok('studio devices: the owner says no: nothing changes', Object.keys(studio().devices).join() === 'other');
  answer(own, true); await own.tap('.st-sync', 'Synced: '); answer(mia, true); await mia.tap('.st-sync', 'Synced: ');
  ok('studio devices: the owner puts their own Studio back, and the member is in it again with the same role', Object.values(studio().devices).map((d) => d.role).sort().join() === 'owner,patternmaker' && (await mia.tabs()) === 'today,clients,orders', JSON.stringify(studio().devices));
  await mia.tab('clients'); ok('studio devices: with every client', (await mia.pg.textContent('#st-client-list')).includes('Made-up Rosa'));

  // ---------- a lost phone ----------
  await own.devices(); await edit('Mia tablet'); await own.pg.evaluate(() => { document.querySelector('#notes-msg').textContent = ''; });
  own.pg.once('dialog', (d) => d.accept()); await own.pg.click('#edit-remove .faceid-remove'); await own.notes('It is out of the Studio too.');
  ok('approved devices: removing a device takes it out of the Studio too, with new keys', Object.keys(studio().devices).length === 1 && studio().gen === gen + 2 && !JSON.stringify(studio().presets ?? {}).includes('patternmaker') && !live().includes('Mia tablet'));
  await own.close(); await own.sync();
  await mia.pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await mia.pg.waitForFunction(() => document.querySelector('.view.active .st-status')?.textContent.startsWith('This device was taken out of the Studio'), null, { timeout: 20000 });
  await mia.tab('today'); ok('studio devices: a device taken out says so, and gets nothing new', (await mia.pg.textContent('.st-sync')) === 'Ask to join again');

  // ---------- the owner's phone lost: a new one, from the backup ----------
  const fresh = await phone('studio-new');
  await fresh.pg.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
  await fresh.pg.evaluate(() => { document.getElementById('lock-reg').open = true; });
  await fresh.pg.fill('#lock-reg-name', 'Ana new phone'); await fresh.pg.fill('#lock-reg-owner', 'Ana'); await fresh.pg.uncheck('#lock-reg-existing'); await fresh.pg.click('#lock-reg-go'); await fresh.pg.waitForSelector('#lock-reg-out', { state: 'visible' });
  const request = await fresh.pg.inputValue('#lock-reg-code');
  await own.devices(); await own.pg.fill('#reg-paste', request); await own.pg.click('#reg-approve'); await own.notes('Approved: Ana new phone (Ana).'); await own.notes('Published: live in about a minute'); await own.close();
  await fresh.pg.reload(); await fresh.unlock(); await fresh.studio();
  await fresh.tap('.st-sync', 'Asked to join: the Studio\'s owner lets this device in.');
  ok('studio devices: a device with no role waiting asks when told to, and shows its safety code', /Its safety code is \d{3} \d{3}\./.test(await fresh.pg.evaluate(() => window.said.at(-1))));
  await fresh.pg.fill('#st-today [name=pass]', 'made-up passphrase 1'); const [bc] = await Promise.all([fresh.pg.waitForEvent('filechooser'), fresh.pg.click('.st-restore')]); await bc.setFiles(backup); await fresh.says('Restored ');
  await fresh.tap('.st-sync', 'Synced: ');
  ok('studio backup: on a new phone the backup makes its owner the Studio\'s owner again', (await fresh.pg.textContent('#st-today')).includes('Signed in as Owner / admin') && Object.values(studio().devices).filter((d) => d.role === 'owner').length === 2, JSON.stringify(Object.values(studio().devices).map((d) => d.role)));
  await fresh.tab('clients'); ok('studio backup: with every client', (await fresh.pg.textContent('#st-client-list')).includes('Made-up Rosa') && (await fresh.pg.textContent('#st-client-list')).includes('Made-up Lia'));
  await fresh.tab('money'); ok('studio backup: and the money', (await fresh.pg.textContent('.st-ar')).includes('paid ₱500.00'));

  // ---------- out of the Studio, still approved; and a device that is not on the approved list ----------
  await own.sync(); await own.devices(); await badge(['Ana new phone', 'Owner / admin']); await edit('Ana new phone'); await note('In the Studio as Owner / admin.');
  own.pg.once('dialog', (d) => d.dismiss()); await own.pg.selectOption('#edit-role', 'none');
  ok('approved devices: Not in the Studio asks first, and Cancel changes nothing', (await own.pg.inputValue('#edit-role')) === 'owner' && Object.keys(studio().devices).length === 2);
  own.pg.once('dialog', (d) => d.accept()); await own.pg.selectOption('#edit-role', 'none'); await note('Not in the Studio.');
  await own.pg.waitForFunction((n) => { const r = [...document.querySelectorAll('#faceid-list .faceid-row')].find((x) => x.textContent.includes(n)); return r && !r.querySelector('.studio-badge'); }, 'Ana new phone');
  ok('approved devices: taken out of the Studio, it is still an approved device', Object.keys(studio().devices).length === 1 && live().length > 0 && !!(await own.pg.$(row('Ana new phone'))));
  await own.pg.selectOption('#edit-role', 'assistant'); await note('It gets this role when it opens the Studio.'); await own.pg.selectOption('#edit-role', 'none'); await note('Not in the Studio.');
  ok('approved devices: a role that still waits is taken back without a question', !Object.keys(studio().presets ?? {}).length);
  await own.pg.click('#edit-cancel'); await own.close();
  await fresh.tab('today'); await fresh.pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await fresh.pg.waitForFunction(() => document.querySelector('.st-sync')?.textContent === 'Ask to join again', null, { timeout: 20000 });
  await fresh.tap('.st-sync', 'Asked to join: '); const shows = (await fresh.pg.evaluate(() => window.said.at(-1))).match(/\d{3} \d{3}/)?.[0];
  await own.devices(); await badge(['Ana new phone', 'asks to join the Studio']); await edit('Ana new phone'); await note('It asks to join.');
  ok('approved devices: a device that asks shows the safety code it shows itself', !!shows && (await own.pg.textContent('#edit-role-note')).includes(shows), shows);
  await own.pg.selectOption('#edit-role', 'accounting'); ok('approved devices: choosing its role lets nothing in yet', Object.keys(studio().devices).length === 1);
  await own.pg.click('#edit-admit'); await note('In the Studio as Accounting staff.'); await badge(['Ana new phone', 'Accounting staff']); await own.pg.click('#edit-cancel'); await own.close();
  await fresh.sync(); ok('approved devices: let in with a tap, it is in with that role', (await fresh.tabs()) === 'today,costing,orders,money', await fresh.tabs());
  const rem = remote({ token: 't', repo: { owner: REPO.split('/')[0], repo: REPO.split('/')[1] }, fetchFn: site.fetch }), asks = async (device) => join({ rem, me: { device, pair: await newKeyPair() }, user: 'x', keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  const list = async () => { await own.tab('today'); await own.pg.click('.st-devices-show'); await own.pg.waitForSelector('.st-member'); };
  await asks('desk-one'); const code = await requestCode(studio().requests['desk-one']); await list();
  ok('studio devices: one that is not on the approved list asks in the Studio itself, with its safety code', (await own.pg.textContent('.st-request')).includes(`Device desk-o asks to join · safety code ${code}`), await own.pg.textContent('.st-request'));
  await own.tap('.st-refuse', 'Device desk-o was refused.'); ok('studio devices: refused, it is not in', !Object.keys(studio().requests).length && Object.keys(studio().devices).length === 2 && !(await own.pg.$('.st-request')));
  await asks('second-desk'); await list(); await own.pg.selectOption('.st-request select', 'designer'); await own.tap('.st-admit', 'Device second is in, as Designer.');
  await own.pg.selectOption('.st-member select', 'patternmaker'); await own.says('Device second is now Pattern maker.');
  ok('studio devices: let in with a role, and the role changed there', studio().devices['second-desk'].role === 'patternmaker');
  await own.pg.waitForFunction(() => document.querySelector('.st-member select')?.value === 'patternmaker'); own.pg.once('dialog', (d) => d.dismiss()); await own.pg.click('.st-dismiss');
  own.pg.once('dialog', (d) => d.accept()); await own.tap('.st-dismiss', 'Device second is out; the Studio has new keys.');
  ok('studio devices: taken out there too, after a question', Object.keys(studio().devices).length === 2);
  for (const it of phones) await closeContext(it.ctx);
}

/** Write this phone's Studio as 1.54.0 left the owner's iPhone: never signed, its key pair read back as nothing, its person under another id, and asking itself to join. */
async function asSafariLeftIt(it, site) {
  const f = site.json('keys.json'), [id, mine] = Object.entries(f.devices)[0], lost = await newKeyPair();
  const { studio, finance } = await wrapFor({}, { studio: await newScopeKey(), finance: await newScopeKey() }, { device: id, publicRaw: lost.publicRaw, user: mine.user, role: 'accounting' });
  site.write('keys.json', JSON.stringify({ v: 1, studio, finance, devices: { [id]: { ...mine, pub: url64(lost.publicRaw), user: 'their-first-id' } }, requests: { [id]: { pub: Buffer.from((await newKeyPair()).publicRaw).toString('base64'), user: mine.user, appDev: mine.appDev, at: '2026-12-28T01:15:47.000Z' } } }));
  await it.pg.evaluate(async () => {
    localStorage.setItem('bodice-studio-roles', '{"their-first-id":"owner"}');
    await new Promise((done) => { const r = indexedDB.open('bodice-studio-sync', 1); r.onsuccess = () => { const t = r.result.transaction('kv', 'readwrite'), s = t.objectStore('kv');
      s.put(null, 'pair'); s.put(null, 'trust'); s.put({ state: 'asked', role: 'owner', user: 'their-first-id', gen: null }, 'place'); t.oncomplete = () => { r.result.close(); done(); }; }; });
  });
  return id;
}
export async function studioOwnerChecks({ ok, axe, closeContext, provoked, ...kit }) {
  const { site, studio, phones, phone, approveHere } = await sharedStudio({ provoked, ...kit });
  const own = await phone('studio-back');
  await approveHere(own, 'Ana phone', 'Ana');
  // before the Studio is used, and before it is shared: the page says so, and leads there
  await own.pg.click('#btn-notes'); await own.notes('Unlocked'); await editDevice(own, 'Ana phone'); await roleNote(own, 'The Studio was never opened on this device. Open it, and under Today tap');
  ok('approved devices: the Studio role and safety code are on the page before the Studio is used, with what they are for and what to do', await own.pg.isVisible('#edit-studio') && await own.pg.isDisabled('#edit-role') && (await own.pg.textContent('#edit-code')) === 'None until it opens the Studio'
    && (await own.pg.textContent('#edit-studio')).includes('whether they see prices and money') && (await own.pg.textContent('#edit-studio')).includes('Compare them before you let it in'), await own.pg.textContent('#edit-studio'));
  await axe(own.pg, 'approved devices, the Studio not used yet');
  await own.pg.click('#edit-studio-open'); await own.pg.waitForSelector('#view-st-today.active .st-cards');
  ok('approved devices: Open the Studio closes the notes and opens it', await own.pg.isHidden('#sheet-notes'));
  await own.devices(); await editDevice(own, 'Ana phone'); await roleNote(own, 'The Studio is on this device only');
  ok('approved devices: not shared yet: this device has its safety code, and the way to share it is named', /^\d{3} \d{3}$/.test(await own.pg.textContent('#edit-code')) && await own.pg.isVisible('#edit-studio-open'), await own.pg.textContent('#edit-studio'));
  await own.close();
  // a client, and an expense for the money side; shared; then what Safari made of it
  await own.tab('clients'); await own.pg.fill('#st-client-form [name=name]', 'Made-up Rosa'); await own.tap('#st-client-form button', 'Added Made-up Rosa');
  await own.tab('money'); await own.pg.fill('#st-exp-form [name=amount]', '750'); await own.tap('#st-exp-form button', 'Recorded ₱750.00');
  await own.tab('today'); await own.tap('.st-sync', 'Synced: ');
  const id = await asSafariLeftIt(own, site), files = site.paths().filter((p) => p.startsWith('ops/')).length;
  await own.pg.reload(); await own.unlock(); await own.devices();
  await own.pg.waitForFunction(() => document.querySelector('#faceid-list .studio-badge')?.textContent === 'Owner / admin', null, { timeout: 20000 }).catch(async () => { throw new Error(`no badge; ${await own.pg.textContent('#faceid-list')}; ${site.text('keys.json').slice(0, 300)}`); });
  await editDevice(own, 'Ana phone'); await roleNote(own, 'This device is yours, the Studio\'s owner.');
  ok('the owner\'s iPhone that lost its key: opening Approved devices is enough, it is the owner again, and the list is signed now', !!studio().word && studio().devices[id].role === 'owner' && !Object.keys(studio().requests).length && studio().devices[id].user !== 'their-first-id'
    && (await own.pg.evaluate(() => window.said.join())).includes('This device is the Studio\'s owner again.'), `${JSON.stringify(studio()).slice(0, 300)} | ${await own.pg.evaluate(() => window.said.join())}`);
  await own.close(); await own.tab('today'); await own.synced();
  ok('the owner\'s iPhone that lost its key: everything it has went to GitHub again', site.paths().filter((p) => p.startsWith('ops/')).length >= files + 2, site.paths().join());
  await own.tab('clients'); const clients = await own.pg.textContent('#st-client-list'); await own.tab('money');
  ok('the owner\'s iPhone that lost its key: with every record, and the money', clients.includes('Made-up Rosa') && (await own.pg.textContent('#st-money')).includes('₱750.00'));
  const code = await (async () => { await own.tab('today'); return own.pg.textContent('#st-today .st-code'); })();
  await own.pg.reload(); await own.unlock(); await own.studio(); await own.synced();
  ok('the owner\'s iPhone: closed and opened again, it has the same safety code and asks nobody', (await own.pg.textContent('#st-today .st-code')) === code && !Object.keys(studio().requests).length);
  // a second person on that phone, without a role of their own
  await own.about(); await own.pg.fill('#user-name', 'Helper'); await own.pg.fill('#user-pass', 'helper-pass-1'); await own.pg.click('#user-add'); await own.says('Added Helper.');
  await own.pg.click('#user-switch'); await own.pg.waitForSelector('#lock-users', { state: 'visible' });
  await own.pg.click('#lock-users button:has-text("Helper")'); await own.pg.fill('#lock-pass', 'helper-pass-1'); await own.pg.click('#lock-unlock'); await own.pg.waitForSelector('#app-lock', { state: 'hidden' });
  await own.studio();
  ok('studio roles: a second person on the owner\'s phone sees no money until the owner gives them a role', (await own.tabs()) === 'today,orders' && (await own.pg.textContent('#st-today')).includes('Signed in as Seamstress') && !(await own.pg.textContent('#st-today')).includes('₱'), await own.tabs());
  for (const it of phones) await closeContext(it.ctx);
}
