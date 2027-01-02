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
import { listen, hands, reopened, SEAMSTRESS, DESIGNER } from './studio-hands.mjs';
import { SAFARI } from './parts.mjs';
import { inspect } from './inspect.mjs';
import { fillStudio } from '../../scripts/studio-demo.mjs';
import { placesFor } from '../../js/studio/find.js';

const money = (t) => t.replace(/\s+/g, ' ');
/** A picture drawn in the page, as a file to choose. */
const drawn = async (pg, name = 'sketch.png') => ({ name, mimeType: 'image/png', buffer: Buffer.from(await pg.evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 90; const g = c.getContext('2d'); g.fillStyle = '#c9a'; g.fillRect(10, 10, 40, 70); return c.toDataURL('image/png').split(',')[1]; }), 'base64') });
const YEAR = new Date().getFullYear(), DAY = (n = 0) => { const d = new Date(Date.now() + n * 864e5); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-'); };

export async function studioChecks({ b, devices, ok, axe, newPage, closeContext, smallTargets, URL0, clipboard }) {
  // One phone, from the first client to the statements (story 11.0, 11.2); made-up atelier data only (constitution VII)
  const ctx = await b.newContext({ ...devices['iPhone 13'], ...clipboard });
  await ctx.addInitScript(listen);
  const pg = await newPage(ctx, 'studio'), me = hands(pg), V = '.view.active', targets = async (what) => { const bad = await pg.evaluate(smallTargets); ok(`studio: tap targets >= 44px, ${what}`, bad.length === 0, bad.join(' ')); };
  const profile = (n) => pg.evaluate((x) => window.__bodice.data().profiles.find((p) => p.name === x), n);
  await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  await pg.fill('#profile-name', 'Made-up Regular'); await pg.press('#profile-name', 'Tab'); // a client of the Dressmaker's, before the Studio is opened
  await pg.click('#view-measure .seg-mode button[data-v=studio]'); await pg.waitForSelector('#view-st-today.active .st-tiles');
  ok('studio: a third layout; the first user is the owner, with the places of QuickBooks Online', await pg.$$eval('.tab[data-st]:not([hidden])', (t) => t.map((x) => x.dataset.st).join()) === 'today,sales,expenses,reports,atelier'
    && (await pg.textContent('#toast')).includes('Studio: Dashboard, Sales, Expenses, Reports and Atelier'), await pg.textContent('#toast'));
  ok('studio dashboard: with nothing in it yet, it says where to start', (await pg.$$eval('.st-start .st-row-t', (l) => l.map((x) => x.textContent).join())) === 'Add a customer,Add a material,Work out a price');
  await axe(pg, 'studio, an empty dashboard'); await targets('an empty dashboard');
  await me.press('.st-start', 'Work out a price'); await me.on('sheet'); await me.press('.st-no-materials'); await me.on('material-new'); await me.back('sheet'); await me.back(''); ok('studio costing: with no material yet, it offers to add what was bought', true);

  // ---------- clients: one list with the Dressmaker ----------
  await me.open('client-new'); await me.back(''); await me.list('clients'); await me.open('client-new');
  ok('studio forms: what is wrong is said at the form, with the focus on that field', await me.refused('Type the name.', 'name'));
  await me.fill({ name: 'Made-up Client', phone: '0917 000 0000' });
  await me.hear(() => pg.press(`${V} .st-main [name=phone]`, 'Enter'), 'Added Made-up Client: also in the Dressmaker\'s clients.'); await me.on('client', 'Made-up Client');
  ok('studio clients: the keyboard\'s Go adds the client, and their page is shown', (await me.text()).includes('0917 000 0000') && (await me.text()).includes('Customer since') && (await pg.getAttribute(`${V} .st-call`, 'href')) === 'tel:09170000000');
  await me.back('');
  ok('studio clients: one list with the Dressmaker: the new client has a profile, and the profiles are Studio clients', !!(await profile('Made-up Client')) && (await pg.$$('.st-client')).length === await pg.evaluate(() => window.__bodice.data().profiles.length));
  ok('studio clients: listed by name', await pg.$$eval('.st-client .st-row-t', (l) => { const n = l.map((x) => x.textContent); return n.join() === [...n].sort((a, z) => a.localeCompare(z)).join() && n.length > 1; }));
  await me.open('client', 'Made-up Client'); await me.open('measures'); ok('studio clients: measurements have no field in the Studio; they are taken in the Dressmaker', !(await pg.$(`${V} .st-main input`)) && (await me.text()).includes('Measurements are taken in the Dressmaker.') && !(await pg.$(`${V} .st-set-away`)));
  await me.measure({ bust: '36', Neck: '14' }); await me.shows('Neck14"'); await me.measure({ waist: '71 cm' }); await me.shows('Earlier (1)');
  const setsText = money(await me.text()), { body } = await profile('Made-up Client');
  ok('studio clients: what is measured in the Dressmaker is here at once, in a dated set; the one before is kept', setsText.includes('Bust36"') && setsText.includes('Waist27 15/16"') && setsText.includes('Neck14"') && setsText.includes('in the Dressmaker') && (await pg.$$('.st-mset')).length === 1 && body.neck === 14, setsText);
  await pg.click(`${V} .st-mset summary`); await me.shows('from the Dressmaker', '.st-mset'); await me.tap(`${V} .st-mset .st-set-away`, 'Left out: these measurements no longer count.'); await me.shows('left out', '.st-mset');
  await me.hear(() => pg.click('.toast-action'), 'The measurements count again.');
  await me.measure({ Neck: '' }); await me.shows('Earlier (2)'); ok('studio clients: one that is emptied in the Dressmaker is gone here too, and stays in the earlier set', !(await me.text('.st-part')).includes('Neck') && (await me.text()).includes('Neck14"') && (await profile('Made-up Client')).body.neck === null);
  await axe(pg, 'studio, measurements'); await me.back('client');
  await me.open('client-edit'); await me.fill({ name: '' }); ok('studio clients: a client keeps a name', await me.refused('Type the name.', 'name'));
  await me.fill({ name: 'Made-up Client B', email: 'made-up@example.test', dates: 'birthday 3 May', notes: 'allergic to wool, made-up' }); await me.save('Made-up Client B: saved.'); await me.on('client', 'Made-up Client B');
  ok('studio clients: the details can be changed; the Dressmaker\'s profile takes the new name', !!(await profile('Made-up Client B')) && ['allergic to wool, made-up', 'birthday 3 May', '0917 000 0000'].every((t) => t && setsText !== t) && (await me.text()).includes('allergic to wool, made-up') && (await me.text()).includes('0917 000 0000'));
  await me.open('client-edit'); await me.fill({ name: 'Made-up Client' }); await me.save('Made-up Client: saved.'); await me.on('client'); await axe(pg, 'studio, a client'); await targets('a client');
  ok('studio: the records are sealed in IndexedDB (no client name in the clear)', await pg.evaluate(() => new Promise((yes) => { const r = indexedDB.open('bodice-studio-data', 1); r.onsuccess = () => { const q = r.result.transaction('records').objectStore('records').getAll(); q.onsuccess = () => { yes(q.result.length > 0 && !JSON.stringify(q.result).includes('Made-up')); r.result.close(); }; }; })));
  await me.list('clients'); const nClients = (await pg.$$('.st-client')).length;
  await me.open('client-new'); await me.fill({ name: 'Made-up Second' }); await me.save('Added Made-up Second'); await me.on('client', 'Made-up Second');
  await me.tap(`${V} .st-client-archive`, 'Made-up Second: archived.'); await me.on('');
  ok('studio clients: an archived client leaves the list, and one is back at the list', (await pg.$$('.st-client')).length === nClients);
  await me.hear(() => pg.click('.toast-action'), 'Made-up Second is back.'); await me.open('client', 'Made-up Second'); await me.tap(`${V} .st-client-archive`, 'archived'); await me.on('');
  await pg.click(`${V} .st-old summary`); await me.tap('.st-restore-client', 'Made-up Second is back in the list.');
  ok('studio clients: Undo, and Restore under Archived, bring one back', (await pg.$$('.st-client')).length === nClients + 1 && !(await pg.$('.st-archived')));
  await me.open('client', 'Made-up Second'); await me.tap(`${V} .st-client-archive`, 'archived');

  // ---------- the design library ----------
  await me.open('client', 'Made-up Client'); await me.open('design-new'); ok('studio designs: a design has a name', await me.refused('Name the design.', 'name'));
  ok('studio designs: added from a client, it is for them', (await pg.locator(`${V} .st-main [name=client] option:checked`).textContent()) === 'Made-up Client');
  await Promise.all([pg.waitForEvent('filechooser'), pg.click(`${V} .st-design-photo`)]); const picking = await pg.getAttribute(`${V} .st-design-photo`, 'aria-busy');
  await pg.evaluate(() => document.querySelector('.view.active .st-design-form input[type=file]').dispatchEvent(new Event('cancel'))); // what the browser says when the person closes the picker
  await pg.waitForFunction(() => !document.querySelector('.view.active .st-design-photo').hasAttribute('aria-busy')); ok('studio forms: closing the photo picker without choosing leaves the button ready for the next tap', picking === 'true');
  const sketch = await drawn(pg), broken = { name: 'not-a-photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') };
  await me.hear(() => me.choose('.st-design-photo', broken), 'could not be read here: choose a JPEG or PNG'); await me.choose('.st-design-photo', [sketch, { ...sketch, name: 'back.png' }]); await pg.waitForFunction(() => document.querySelectorAll('.view.active .st-strip-i').length === 2);
  await pg.click(`${V} .st-strip-i button`); await me.fill({ name: 'Made-up gown sketch', category: 'Evening gowns', silhouette: 'A-line', fabrics: 'Duchess satin', colours: 'blush satin' }); await me.save('Design Made-up gown sketch saved.'); await me.on('design', 'Made-up gown sketch');
  await pg.waitForFunction(() => document.querySelector('.view.active .st-figure img')?.src.startsWith('data:image/jpeg'));
  ok('studio designs: a design with its sketch, category and details', (await pg.$$(`${V} .st-figure`)).length === 1 && (await me.text()).includes('Evening gowns') && (await me.text()).includes('blush satin'));
  await me.hear(() => me.choose('.st-more-photos', [sketch]), 'Picture added.'); const asked = me.answer(false); await pg.click(`${V} .st-pic-remove`); await pg.waitForFunction(() => !document.querySelector('.view.active .st-pic-remove').hasAttribute('aria-busy'));
  ok('studio designs: taking a picture out asks first', asked[0] === 'Remove this picture from the design?' && (await pg.$$(`${V} .st-figure`)).length === 2); me.answer(true); await me.tap(`${V} .st-pic-remove`, 'Picture removed.');
  await me.open('design-edit'); await me.fill({ time: 'Six weeks' }); await me.save('Made-up gown sketch: saved.'); await me.on('design'); await axe(pg, 'studio, a design');
  await me.list('designs'); await me.open('design-new'); await me.fill({ name: 'Made-up barong', category: 'Menswear' }); await me.save('saved'); await me.on('design'); await me.list('designs');
  await pg.selectOption(`${V} [name=category]`, 'Menswear'); await pg.waitForFunction(() => document.querySelectorAll('.view.active .st-design').length === 1); ok('studio designs: the library shows one category at a time', (await me.text('.st-design-list')).includes('Made-up barong'));
  await me.open('design', 'Made-up barong'); await me.tap(`${V} .st-design-archive`, 'archived'); await pg.waitForSelector(`${V} .st-old`); await pg.selectOption(`${V} [name=category]`, ''); await me.shows('Made-up gown sketch', '.st-design-list');

  // ---------- materials and suppliers ----------
  await me.list('materials'); await me.open('material-new'); ok('studio stock: a material has a name', await me.refused('Type the material\'s name.', 'name'));
  await me.fill({ name: 'Chiffon, made-up', width: '60', reorder: '2', price: 'abc', qty: '10' }); ok('studio stock: a price that is no number is refused, at its field', await me.refused('The price: type a number', 'price'));
  await me.fill({ price: '250', method: 'account' }); ok('studio stock: what is bought on account has a supplier', await me.refused('Type the vendor the money is owed to.', 'supplier')); await me.fill({ method: 'cash' });
  await me.save('Added Chiffon, made-up.'); await me.on('material', 'Chiffon, made-up'); const chiffon = money(await me.text());
  ok('studio stock: a material with its purchase batch, what is on hand and what it is worth', chiffon.includes('On hand10 yd') && chiffon.includes('Worth, at cost₱2,500.00') && chiffon.includes('Batches (1)') && chiffon.includes('Reorder when down to2 yd'), chiffon); await axe(pg, 'studio, a material');
  await me.open('material-edit'); ok('studio stock: once bought, what it is sold by stays', !(await pg.$(`${V} .st-main [name=unit]`)) && (await me.text()).includes('It is sold by the yd')); await me.fill({ markup: '20', supplier: 'Made-up Textiles' }); await me.save('saved'); await me.on('material'); await me.shows('cost + 20%');
  await me.open('material-edit'); await me.fill({ markup: '' }); await me.save('saved'); await me.on('material'); await me.shows('cost + 15%');
  await me.open('buy'); await me.fill({ price: '260', qty: '180', qtyUnit: 'in', lot: 'L-2', location: 'Shelf 1' }); ok('studio stock: the usual supplier is there already', (await me.value('supplier')) === 'Made-up Textiles'); await me.save('5 yd of Chiffon, made-up bought for ₱1,300.00.'); await me.on('material');
  await me.open('batch', 'left', 'Bought'); await me.open('batch-edit'); await me.fill({ status: 'unusable', note: 'a stain, made-up' }); await me.save('Batch saved.'); await me.on('batch'); await me.back('material'); await me.shows('not usable'); ok('studio stock: a batch that cannot be used does not count as on hand', !money(await me.text()).includes('On hand15 yd'));
  await me.press('.st-to-batch', 'not usable'); await me.on('batch'); await me.open('batch-edit'); await me.fill({ status: 'usable' }); await me.save('Batch saved.'); await me.on('batch');
  await me.hear(() => me.choose('.st-receipt-add', { ...sketch, name: 'receipt.png' }), 'Receipt kept, encrypted.'); await me.hear(() => me.choose('.st-receipt-add', { name: 'invoice.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 made-up') }), 'Receipt kept, encrypted.');
  const invoice = await me.file('button.st-receipt'); ok('studio stock: a receipt stays with its batch: a photo, and a PDF as it is', invoice.name === 'invoice.pdf' && readFileSync(invoice.path, 'utf8') === '%PDF-1.4 made-up' && (await pg.$$(`${V} .st-receipt img`)).length === 1);
  await me.hear(() => me.choose('.st-receipt-add', { name: 'large.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(1.6e6, 32) }), 'larger than 1.5 MB');
  await me.list('vendors'); await me.open('supplier', 'Made-up Textiles'); await me.open('supplier-edit'); await me.fill({ rating: '4', notes: 'reliable, made-up', supplies: 'Chiffon' }); await me.save('saved'); await me.on('supplier'); const stars = (await me.text('.st-h-sub')).includes('★★★★'); await me.back('');
  ok('studio vendors: with a rating, and what was bought from them', stars && money(await me.text('.st-supplier')).includes('1 purchase, ₱1,300.00'));
  await me.open('supplier-new'); ok('studio vendors: a vendor has a name', await me.refused('Type the vendor\'s name.', 'name')); await me.fill({ name: 'Made-up Remnants' }); await me.save('Made-up Remnants'); await me.list('vendors');
  await me.open('supplier', 'Made-up Remnants'); const second = await me.page(); await me.list('materials'); await me.open('material', 'Chiffon'); await me.open('buy'); await me.fill({ price: '240', qty: '1', supplier: 'made-up remnants' }); await me.save('1 yd of Chiffon'); await me.list('vendors');
  await me.open('prices'); ok('studio vendors: their prices side by side, the lowest first', second === 'supplier' && money(await me.text()).includes('Made-up Remnants₱240.00') && money(await me.text()).indexOf('Remnants') < money(await me.text()).indexOf('Textiles')); await me.back('');

  // ---------- a costing: the spec's Test 5 by its parts: chiffon 45" (₱312.50) and labor 34 h (₱8,550), three ways ----------
  await me.list('costings'); await me.open('sheet'); await me.shows('Type how much material and how many hours'); await me.fill({ qty: '45', unit: 'in' });
  const LABOR = [['design', '2'], ['pattern', '5'], ['toile', '4'], ['cutting', '3'], ['construction', '15'], ['finishing', '5']];
  for (const [i, [act, hrs]] of LABOR.entries()) { if (i) await pg.click(`${V} .st-labor-add`); const row = pg.locator(`${V} .st-labor`).nth(i); await row.locator('[name=activity]').selectOption(act); await row.locator('[name=hours]').fill(hrs); }
  await pg.click(`${V} .st-labor-add`); await pg.locator(`${V} .st-labor-remove`).last().click(); await me.shows('₱26,009.38');
  const prices = await pg.$$eval(`${V} .st-method-p`, (l) => l.map((x) => x.textContent)), sums = money(await me.text('.st-result'));
  // material ₱312.50 + 15% = ₱359.38; labor ₱8,550; overhead ₱855: cost-plus (359.375 + 8550 + 855) × 1.25
  ok('studio costing: the three methods side by side while typing, from the material and labor lines', prices.join() === '₱12,205.47,₱21,734.38,₱26,009.38' && sums.includes('Materials ₱312.50 at cost, labor 34 h for ₱8,550.00. Only you see these figures.'), `${prices.join()} ${sums.slice(-160)}`);
  await pg.locator(`${V} .st-how summary`).first().click(); ok('studio costing: each price says how it is made up', money(await me.text('.st-how')).includes('₱855.00')); await axe(pg, 'studio, a costing'); await targets('a costing');
  await pg.locator(`${V} .st-line-more summary`).click(); await me.fill({ cost: '400' }); await me.shows('Say why this cost is used.', '.st-wrong'); await me.fill({ note: 'a better chiffon, made-up' }); await me.shows('Materials ₱400.00 at cost', '.st-result'); await me.fill({ cost: '', note: '', whole: true }); await me.shows('Materials ₱500.00 at cost', '.st-result');
  await me.fill({ whole: false, qty: 'much' }); await me.shows('How much: type a number', '.st-wrong'); await me.fill({ qty: '45' }); await me.shows('₱12,205.47', '.st-result');
  await pg.click(`${V} .st-sheet-more summary`); await me.fill({ profit: '30' }); await me.shows('₱12,693.69', '.st-result'); await me.fill({ profit: '25' }); await me.shows('₱12,205.47', '.st-result');
  await pg.click(`${V} .st-sheet-keep`); await me.shows('Type what the garment is.', '.st-wrong'); await me.fill({ garment: 'Evening gown' }); await pg.click(`${V} .st-quote`); await me.shows('Choose the customer first.', '.st-wrong');
  await me.fill({ client: { label: 'Made-up Client' } }); await me.tap(`${V} .st-sheet-keep`, 'Evening gown: kept.'); await me.on('sheet', 'Evening gown'); ok('studio costing: a costing is kept, and is there with its price', (await pg.locator(`${V} .st-labor`).count()) === 6 && (await me.value('qty')) === '45' && (await me.text('.st-result')).includes('₱12,205.47'));
  const first = pg.locator(`${V} .st-labor`).first(), rate = await first.locator('[name=rate]').inputValue(); await first.locator('[name=activity]').selectOption('pattern');
  ok('studio costing: another activity brings its own rate', (await first.locator('[name=rate]').inputValue()) !== rate); await first.locator('[name=activity]').selectOption('design'); await me.shows('₱12,205.47', '.st-result');
  await first.locator('[name=hours]').fill('3'); await me.fill({ notes: 'One more hour of design' }); await me.tap(`${V} .st-sheet-keep`, 'Evening gown: kept.'); await me.back(''); await me.open('sheet', 'Evening gown');
  const changed = (await first.locator('[name=hours]').inputValue()) === '3' && (await me.value('notes')) === 'One more hour of design' && !(await me.text('.st-result')).includes('₱12,205.47'); await first.locator('[name=hours]').fill('2'); await me.fill({ notes: '' }); await me.tap(`${V} .st-sheet-keep`, 'Evening gown: kept.'); await me.shows('₱12,205.47', '.st-result');
  ok('studio costing: a kept costing can be changed, and has the change when it is opened again', changed);

  // ---------- the quotation ----------
  await me.tap(`${V} .st-quote`, `Estimate TDR-${YEAR}-001 made`); await me.on('quote', 'Evening gown');
  const pdf = await me.file('.st-quote-pdf'), paper = readFileSync(pdf.path, 'latin1');
  ok('studio quotation: Open the PDF gives the document, in the sample\'s layout (Appendix A), with the price and no internal costs or rates', pdf.name === `TDR-${YEAR}-001.pdf` && ['(Made-up Client)', '(12,205.47)', '(TDR ATELIER)', '(PAYMENT SCHEDULE)', '(Insert image)'].every((t) => paper.includes(t)) && !['8,550', '312.50', '(250'].some((t) => paper.includes(t)), pdf.name);
  await me.open('quote-edit'); await pg.click(`${V} .st-service-add`); await me.fill({ service: 'Veil' }); ok('studio quotation: a service has a price', await me.refused('Veil: type its price, or 0.', 'amount'));
  await me.fill({ service: '', amount: '900' }); ok('studio quotation: a service has a name', await me.refused('Name the service.', 'service')); await me.fill({ service: 'Veil', shares: '50/30' }); ok('studio quotation: the payment shares add up', await me.refused('add up to 100', 'shares'));
  await me.fill({ shares: '50/30/20', validDays: '0' }); ok('studio quotation: it is valid for some days', await me.refused('Valid for: a whole number from 1 to 365.', 'validDays')); await me.fill({ validDays: '10', completion: 'three weeks after the deposit', fittings: '3' });
  ok('studio quotation: the fittings are named in what is included, and the other way round', /3 fittings|three/i.test(await me.value('inclusions'))); await me.fill({ inclusions: 'Two fittings, made-up\nPressing' }); await me.fill({ fittings: '2' });
  await me.fill({ design: { label: 'Made-up gown sketch' } }); await pg.waitForFunction(() => document.querySelector('.view.active [name=silhouette]').value === 'A-line'); await pg.waitForSelector(`${V} .st-thumb img`); ok('studio quotation: filled in from a design, with its picture', (await me.value('fabric')) === 'Duchess satin');
  await pg.click(`${V} .st-photo-remove`); await me.shows('No photo yet', '.st-thumb'); await me.hear(() => me.choose('.st-photo', broken), 'could not be read'); await me.choose('.st-photo', sketch); await pg.waitForSelector(`${V} .st-thumb img`); await axe(pg, 'studio, changing a quotation');
  await me.save(`TDR-${YEAR}-001: saved.`); await me.on('quote'); const pdf2 = readFileSync((await me.file('.st-quote-pdf')).path, 'latin1'), pays = money(await me.text());
  ok('studio quotation: garment details, a priced service, the design photo in the PDF, the schedule from the total', ['(Silhouette: A-line)', '(Veil)', '(13,105.47)', '/Subtype /Image', '(6,552.74)'].every((t) => pdf2.includes(t)) && !pdf2.includes('(Insert image)') && pays.includes('Total₱13,105.47') && pays.includes('Estimated completionthree weeks after the deposit'), pays);
  const mail = await pg.getAttribute(`${V} .st-mail`, 'href'); ok('studio quotation: Email it as text opens a message with it', mail.startsWith('mailto:made-up%40example.test') && decodeURIComponent(mail).includes('TOTAL QUOTATION: ₱13,105.47')); await axe(pg, 'studio, a quotation'); await targets('a quotation');
  const shared = await me.file('.st-quote-share'); await me.shows('Sent', '.st-quote-state'); ok('studio quotation: Send it saves the PDF where sharing is not offered, and the quotation is then sent', shared.name === `TDR-${YEAR}-001.pdf`);
  await me.open('quote-edit'); await me.fill({ details: 'Hand embellishment' }); await me.save(`Saved as TDR-${YEAR}-001-r1.`); await me.on('quote');
  ok('studio quotation: changing a sent one makes a new version and keeps the sent one', (await pg.$$(`${V} .st-quote-v`)).length === 2 && (await me.text('.st-h-sub')).includes('-001-r1') && (await me.text('.st-quote-state')).includes('A draft'));
  await me.press('.st-quote-v', 'sent'); await me.on('quote'); await me.shows('This is an earlier version'); await me.press('.st-quote-newest'); await me.shows('A draft', '.st-quote-state');
  await pg.evaluate(() => { navigator.canShare = () => true; navigator.share = async () => { throw new DOMException('not now', 'AbortError'); }; }); await pg.click(`${V} .st-quote-share`); await pg.waitForFunction(() => !document.querySelector('.view.active .st-quote-share').hasAttribute('aria-busy')); const kept = (await me.text('.st-quote-state')).includes('A draft');
  await pg.evaluate(() => { navigator.share = async (x) => { window.__shared = x.files[0].name; }; }); await me.tap(`${V} .st-quote-share`, 'sent.'); ok('studio quotation: closing the share sheet sends nothing; sharing marks it as sent', kept && (await pg.evaluate(() => window.__shared)) === `TDR-${YEAR}-001-r1.pdf`);
  await pg.evaluate(() => { delete navigator.canShare; delete navigator.share; }); const popup = pg.waitForEvent('popup', { timeout: 5000 }).catch(() => null); await pg.click(`${V} .st-quote-print`); await (await popup)?.close();
  await me.open('quote-inside'); ok('studio quotation: how it was worked out is for the owner only', money(await me.text()).includes('Garment construction, 15 h')); await me.back('quote');
  await me.tap(`${V} .st-quote-approve`, 'approved. Now make the order.');
  // a second one, given to the client by hand, and declined
  await me.list('costings'); await me.open('sheet', 'Evening gown'); await me.tap(`${V} .st-quote`, '-002 made'); await me.on('quote'); await me.tap(`${V} .st-quote-sent`, 'sent.'); await me.tap(`${V} .st-quote-decline`, 'declined.');
  ok('studio quotation: a declined one keeps its status and offers no order', (await me.text('.st-quote-state')).includes('Declined') && !(await pg.$(`${V} .st-quote-order`)) && !(await pg.$(`${V} .st-quote-approve`)));
  await me.list('estimates'); await me.filter('status', 'declined'); const declined = await pg.$$eval(`${V} .st-quote-row`, (l) => l.map((x) => x.textContent)); await me.filter('status', 'approved'); ok('studio estimates: filtered by how they stand', declined.length === 1 && declined[0].includes('Declined') && (await pg.$$(`${V} .st-quote-row`)).length === 1, declined.join());

  // ---------- the order ----------
  await me.press('.st-quote-row', 'Approved'); await me.on('quote'); await me.tap(`${V} .st-quote-order`, 'made from'); await me.on('order', 'Evening gown');
  await me.fill({ stage: 'Fabric cutting' }); await me.says('Evening gown: Fabric cutting.'); await me.tap(`${V} .st-next`, 'Evening gown: '); ok('studio orders: the approved quotation becomes the production order, moved through its stages', (await me.text()).includes('ORD-') && (await me.value('stage')) !== 'Fabric cutting');
  await axe(pg, 'studio, an order'); await targets('an order');
  await me.open('order-edit'); await me.fill({ garment: '' }); ok('studio orders: an order keeps its garment', await me.refused('Type what the garment is.', 'garment')); await me.fill({ garment: 'Evening gown', due: DAY(9), construction: 'french seams, made-up', whoElse: 'Made-up Helper', design: { label: 'Made-up gown sketch' } }); await me.save('Evening gown: saved.'); await me.on('order');
  const order = money(await me.text()); ok('studio orders: its delivery, who makes it, and its design', order.includes('Made byMade-up Helper') && order.includes('Design and notesMade-up gown sketch')); await me.open('order-about'); await me.shows('french seams, made-up'); await me.back('order');
  await me.open('order-fittings'); await me.open('fitting-new'); ok('studio orders: a fitting says something', await me.refused('Say what was seen', 'notes')); await me.choose('.st-fit-photo', sketch); await pg.waitForSelector(`${V} .st-strip-i`);
  await me.fill({ notes: 'waist loose, made-up', changes: 'take in 1/2"', next: DAY(4), nextTime: '14:30' }); await me.save('Fitting saved.'); await me.on('order-fittings'); ok('studio orders: a fitting with its photo, what to change, and the next appointment', (await me.text('.st-next-fitting')).includes('2:30') && (await me.text('.st-fit')).includes('take in 1/2"') && (await me.text('.st-fit')).includes('1 photo'));
  await me.open('fitting'); await pg.waitForSelector(`${V} .st-pics img[src^="data:"]`); await me.open('fitting-edit'); await me.fill({ notes: 'waist loose, hem even' }); await me.save('Fitting saved.'); await me.on('fitting'); await me.tap(`${V} .st-fit-away`, 'The fitting: archived.'); await me.on('order-fittings'); await me.hear(() => pg.click('.toast-action'), 'The fitting is back.'); await me.back('order');
  await me.fill({ stage: 'Quality inspection' }); await me.says('Quality inspection'); await me.open('order-qc'); await me.fill({ seams: true }); await me.choose('.st-qc-photo', await drawn(pg, 'finished.png')); await me.shows('Remove', '.st-strip'); await me.save('Saved: not everything is checked yet.'); await me.on('order'); await me.shows('1 of 9');
  await me.open('order-qc'); ok('studio orders: a quality check keeps photos of the garment', (await pg.locator(`${V} .st-pics img`).count()) === 1); await me.back('order');
  await me.open('order-qc'); await me.fill(Object.fromEntries(['fit', 'zipper', 'lining', 'hem', 'embellishment', 'finishing', 'pressing', 'appearance'].map((k) => [k, true]))); await me.save('Passed: ready for release.'); await me.on('order'); ok('studio orders: a quality check that passes moves the order on', (await me.value('stage')) === 'Ready for release' && (await me.text()).includes('passed'));
  await me.open('order-hours'); await me.open('hours-new'); await pg.evaluate(() => { window.__same = true; }); await me.fill({ hours: '0' }); await pg.press(`${V} [name=hours]`, 'Enter'); await me.shows('Type how many hours.', '.st-wrong'); ok('studio forms: the keyboard\'s Go does not load the page again', await pg.evaluate(() => window.__same === true));
  await me.fill({ activity: 'pattern' }); const patternRate = await me.value('rate'); await me.fill({ activity: 'construction', hours: '34' }); ok('studio orders: hours come with the activity\'s own rate', patternRate === '300' && (await me.value('rate')) === '250'); await me.save('34 h of garment construction logged.'); await me.on('order-hours'); await me.open('hours-new'); await me.fill({ hours: '1' }); await me.save('logged'); await me.on('order-hours'); await pg.locator(`${V} .st-labor-line summary`).first().click(); await me.open('delete'); await me.shows('Delete these hours?', '.st-h'); await me.save('Deleted: '); await me.on('order-hours'); await me.back('order');
  await me.open('order-materials'); await me.open('use'); await me.press('.st-choose', 'Chiffon'); await me.on('use'); await me.fill({ qty: '999' }); ok('studio stock: more than there is, is refused', await me.refused('is left', 'qty')); await me.fill({ qty: '3', qtyUnit: 'yd' }); await me.save('3 yd of Chiffon, made-up taken for Evening gown.'); await me.on('order-materials');
  await me.open('remnant'); await me.press('.st-choose', 'Chiffon'); await me.on('remnant'); await me.fill({ qty: '9', qtyUnit: 'yd' }); ok('studio stock: no more comes back than was taken', await me.refused('was taken from that batch', 'qty')); await me.fill({ qty: '0.5', qtyUnit: 'yd' }); await me.save('is back in its batch.'); await me.on('order-materials'); const used = money(await me.text()); ok('studio stock: used from the oldest batch, less what was left over', used.includes('In all, less what was left over₱625.00'), used); await me.back('order');
  await me.list('materials'); await me.open('material', 'Chiffon'); await me.open('waste'); await me.fill({ qty: '0.25' }); await me.save('recorded.'); await me.on('material'); await me.open('count'); await me.fill({ qty: '1' }); ok('studio stock: a count that differs says why', await me.refused('Say why it is different', 'note')); await me.fill({ note: 'counted, made-up' }); await me.save('Counted: '); await me.on('material');
  await me.open('count'); await me.fill({ qty: '1' }); await me.save('The count is right: nothing to change.'); await me.on('material'); await me.open('moves'); ok('studio stock: everything recorded is an event of its own', (await pg.$$(`${V} .st-main .st-row`)).length === 7, String((await pg.$$(`${V} .st-main .st-row`)).length));
  await me.open('move', 'Counted'); await pg.click(`${V} .st-undo summary`); ok('studio stock: voiding something recorded says why', await me.refused('Say why: it is kept with it.', 'why')); await me.fill({ why: 'wrong batch, made-up' }); await me.save('Void: this count no longer counts');
  await me.list('materials'); await me.open('material', 'Chiffon'); await pg.locator(`${V} .st-to-batch`).last().click(); await me.on('batch'); await pg.click(`${V} .st-undo summary`); await me.fill({ why: 'made-up' }); ok('studio stock: a purchase that was used stays', await me.refused('something recorded later needs it', 'why'));
  await me.list('orders'); await me.open('order', 'Evening gown'); await me.open('order-cost'); const cost = money(await me.text()); ok('studio orders: what it really cost, against the estimate and the price', cost.includes('Labor, 34 h₱8,500.00') && cost.includes('Actual cost') && cost.includes('Profit') && /(Over|Under) the estimate/.test(cost), cost); await me.back('order');
  await me.open('order-write'); await pg.evaluate(() => { window.open = (u, t) => { window.__opened = [u, t]; return null; }; }); const begun = await me.value('text'); await me.fill({ kind: 'update' }); const update = await me.value('text'); await me.tap(`${V} .st-write-copy`, 'Copied: paste it in Messenger'); await pg.click(`${V} .st-write-mail`);
  ok('studio orders: a message to the client, ready to read, copy and mail', begun !== update && begun.startsWith('Hello Made-up!') && (await pg.evaluate(() => navigator.clipboard.readText())) === update && (await pg.evaluate(() => window.__opened[0])).startsWith('mailto:made-up%40example.test'), `${begun.slice(0, 60)} | ${update.slice(0, 60)} | ${await pg.evaluate(() => window.__opened?.[0].slice(0, 60))}`); await me.back('order');
  await me.open('order-measures'); await me.tap(`${V} .st-order-draft`, 'Drafting for Made-up Client'); await pg.waitForSelector('#view-measure.active');
  ok('studio orders: drafting from the client\'s measurements opens Measure with them (71 cm waist = 27.953")', await pg.evaluate(() => Math.abs(window.__bodice.state.m.waist - 27.953) < 0.001 && /Made-up Client/.test(document.querySelector('#profile-name').value)));
  const back = await pg.textContent('#measure-back'); await pg.click('#measure-back'); await pg.waitForSelector('#view-st-atelier.active'); await me.on('order-measures'); ok('studio orders: ‹ Studio at the top of Measure leads back to the page one came from', back === '‹ Studio' && await pg.isHidden('#measure-back'), back);
  // reset to the class's sample: nobody's measurements, in the Studio too; the earlier ones stay
  await me.list('clients'); await me.open('client', 'Made-up Client'); await me.open('measures'); const had = await pg.$$eval(`${V} .st-mset`, (l) => l.length); await me.press('.st-measure-there'); await pg.waitForSelector('#view-measure.active');
  const inks = () => pg.$$eval('#f-waist, #f-hip', (l) => l.map((x) => `${x.value} ${x.classList.contains('not-taken') ? 'grey' : 'black'}`).join()), typed = await inks(); await pg.evaluate(() => { document.getElementById('advanced').open = true; }); await pg.click('#btn-reset'); await pg.waitForTimeout(600); await pg.click('#btn-reset'); const now = await inks();
  ok('measure: what was typed is in black and the sample in grey, also after Reset to Size 8', typed === '27 15/16 black,37 4/8 grey' && now === '28 grey,37 4/8 grey', `${typed} | ${now}`);
  await pg.click('#measure-back'); await me.shows('None now: reset in the Dressmaker'); ok('studio clients: after a reset the sample is not taken for the client\'s, and the earlier sets stay', (await pg.$$(`${V} .st-mset`)).length === had + 1 && !/Waist28/.test(await me.text()), await me.text());

  await closeContext(ctx);
}

/** One approved order and what it took, written straight into the records: a client, chiffon in one batch, a quotation of ₱13,105.47 and its order. */
async function oneOrder(day) {
  const at = (p) => import(new URL(p, document.baseURI).href), V = await at('./js/studio/versions.js'), S = document.querySelector('#st-today').session, st = S.store;
  const client = await st.create('client', { name: 'Made-up Client', phone: '0917 000 0000', email: 'made-up@example.test', created: day });
  const m = await st.create('material', { name: 'Chiffon, made-up', category: 'Chiffon', unit: 'yd', unitQty: '1', useUnit: 'in', width: '60', reorder: null, supplier: 'Made-up Textiles' });
  await st.create('stock', { kind: 'purchase', material: m.id, batch: 'made-up-1', qty: '10', price: '250', total: '2500', at: day, method: 'cash', lot: '', location: '', supplier: 'Made-up Textiles', supplierId: null });
  const q = await V.createQuote(st, [], { client, garment: 'Evening gown', price: { n: 1310547n, d: 100n }, method: 'x2.5', inputs: { material: '625', labor: '8500', hours: '34', overhead: '10', profit: '25', other: '0' }, date: day });
  for (const s of ['sent', 'approved']) await V.mark(st, q, V.versionsOf(q, await st.list('version'))[0], s, day);
  const o = await V.makeOrder(st, q, V.versionsOf(q, await st.list('version'))[0], { date: day, stage: 'Ready for release' });
  await st.create('stock', { kind: 'withdrawal', material: m.id, batch: 'made-up-1', qty: '5/2', at: day, order: o.number, orderId: o.id });
  await st.create('costing', { kind: 'labor', order: o.number, orderId: o.id, activity: 'construction', hours: '34', rate: '250', date: day });
  S.renew(); await S.redraw();
}

export async function studioMoneyChecks({ b, devices, ok, axe, newPage, closeContext, smallTargets, URL0, at, clipboard }) {
  // The money of one order: payments, expenses, bills, the books, growth, what is set once, and the backup
  const ctx = await b.newContext({ ...devices['iPhone 13'], ...clipboard });
  await ctx.addInitScript(listen);
  const pg = await newPage(ctx, 'studio money'), me = hands(pg, 'studio money'), V = '.view.active', targets = async (what) => { const bad = await pg.evaluate(smallTargets); ok(`studio: tap targets >= 44px, ${what}`, bad.length === 0, bad.join(' ')); };
  const profile = (n) => pg.evaluate((x) => window.__bodice.data().profiles.find((p) => p.name === x), n);
  await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  await pg.click('#view-measure .seg-mode button[data-v=studio]'); await pg.waitForSelector('#view-st-today.active .st-tiles');
  await pg.evaluate(oneOrder, DAY());

  // ---------- money ----------
  await me.list('invoices'); await me.add('payment-new'); await me.shows('₱13,105.47 agreed, ₱0.00 received, ₱13,105.47 left', '.st-pay-owed'); ok('studio money: Receive payment is filled in with what is left, and today', (await me.value('amount')) === '13105.47' && (await me.value('method')) === 'cash' && (await me.value('date')) === DAY()); await me.fill({ amount: '-5' }); ok('studio money: an amount below zero is refused', await me.refused('cannot be negative', 'amount')); await me.fill({ amount: '0' }); ok('studio money: nothing is no payment', await me.refused('Type the amount.', 'amount'));
  await me.fill({ amount: '6102.74', method: 'gcash', ref: 'GC-1' }); await me.hear(() => pg.$eval(`${V} .st-pay-save`, (x) => { x.click(); x.click(); }), '₱6,102.74 from Made-up Client: recorded. ₱7,002.73 is left.'); await me.on(''); // tapped twice: one payment
  ok('studio money: a payment leaves the balance, and a double tap records it once', money(await me.text('.st-invoice')).includes('₱7,002.73') && (await me.text('.st-invoice')).includes('Partly paid') && money(await me.text('.st-to-payments')).includes('1'));
  await me.press('.st-invoice'); await me.on('order-pay'); await me.open('payment-new'); ok('studio money: from an invoice a payment is received: the balance now, and the method used last', (await me.value('amount')) === '7002.73' && (await me.value('method')) === 'gcash'); await me.fill({ amount: '99999' }); const asked = me.answer(false); await pg.click(`${V} .st-pay-save`); await pg.waitForFunction(() => !document.querySelector('.view.active .st-pay-save').hasAttribute('aria-busy')); ok('studio money: more than the balance asks first', asked[0]?.includes('is more than the ₱7,002.73 left on this order') && (await me.page()) === 'payment-new'); await pg.reload(); await me.on('payment-new'); await me.back('order-pay'); await me.back('');
  await me.open('payments'); await me.open('payment'); await me.open('payment-edit'); await me.fill({ notes: 'by her sister, made-up' }); await me.save('recorded'); await me.on('payment'); await me.open('payment-edit'); await me.fill({ amount: '6102.70' }); await me.save('₱6,102.70 from Made-up Client'); await me.on('payment', '₱6,102.70'); await me.back('payments');
  ok('studio money: a changed amount is a new entry, and the old one stays, void at ₱0.00', (await pg.$$(`${V} .st-payment`)).length === 2 && /void, was ₱[\d,.]+/.test(await me.text('.st-payment.st-gone')) && (await me.text('.st-payment.st-gone .st-row-v')) === '₱0.00'); await me.back('');
  await me.list('expenses'); await me.open('expense-new'); await me.fill({ amount: 'x' }); ok('studio money: an expense is a number', await me.refused('type a number', 'amount')); await me.fill({ category: 'rent', amount: '8000', memo: 'workroom, made-up' }); await me.save('Rent, ₱8,000.00: recorded.'); await me.on('');
  await me.open('expense-new'); await me.fill({ category: 'transportation', amount: '150', order: { index: 1 } }); await me.save('Transportation, ₱150.00: recorded.'); await me.on(''); await me.open('expense', 'Transportation'); await me.open('expense-edit'); await me.fill({ memo: 'delivery' }); await me.save('recorded'); await me.on('expense'); await me.shows('Only for'); await pg.click(`${V} .st-undo summary`); await me.fill({ why: 'paid by the client' }); await me.save('Void: this expense no longer counts, and stays in the list at ₱0.00.'); await me.back('');
  await me.list('bills'); await me.open('bill-new'); ok('studio money: a bill says who sent it', await me.refused('Type who sent the bill.', 'supplier')); await me.fill({ supplier: 'Made-up Textiles', ref: 'INV-7', amount: '1500', due: '2020-01-01' }); await me.save('Bill of ₱1,500.00 from Made-up Textiles: recorded.'); await me.on('');
  await me.add('bill-pay'); await me.press('.st-choose', 'INV-7'); await me.on('bill-pay'); await me.fill({ amount: '99999' }); ok('studio money: no more is paid than is owed', await me.refused('That is more than the ₱1,500.00 left.', 'amount')); await me.fill({ amount: '200' }); await me.save('₱200.00 paid to Made-up Textiles.'); await me.on('');
  ok('studio money: what the atelier owes, part paid and late', /Overdue, due Jan 1, 2020.*₱1,300\.00/.test(money(await me.text('.st-ap'))), await me.text('.st-ap')); await me.open('bill', 'INV-7'); await me.open('bill-paid'); await pg.click(`${V} .st-undo summary`); await me.fill({ why: 'made-up' }); await me.save('Void: this payment no longer counts, and stays in the list at ₱0.00.'); await me.on('bill-paid'); await me.back('bill'); await me.open('bill-pay'); await me.save('₱1,500.00 paid'); await me.on('bill'); await me.shows('paid', '.st-h-sub'); await me.back('');
  await axe(pg, 'studio, bills'); await targets('bills');
  // bought on account: its bill makes itself, and stays while it is paid
  await me.list('materials'); await me.open('material', 'Chiffon'); await me.open('buy'); await me.fill({ price: '300', qty: '2', method: 'account', due: DAY(20) }); await me.save('2 yd of Chiffon'); await me.on('material'); await me.list('bills'); await me.shows('₱600.00', '.st-ap'); await me.open('bill', '₱600.00'); await me.open('bill-pay'); await me.fill({ amount: '100' }); await me.save('paid'); await me.on('bill'); await me.open('batch'); await pg.click(`${V} .st-undo summary`); await me.fill({ why: 'sent back' }); ok('studio money: a purchase whose bill is partly paid is not voided', await me.refused('void that first, under Expenses', 'why'));

  // ---------- the books ----------
  await me.list('reports'); await me.open('own-money'); await me.fill({ what: 'move', place: 'cash', to: 'cash', amount: '50' }); ok('studio books: money moves between two places', await me.refused('Choose two different places.', 'to')); await me.fill({ what: 'in', amount: '20000' }); await me.save('Put in by the owner: Cash, ₱20,000.00.'); await me.on(''); for (const [v, t] of [[{ what: 'out', amount: '500' }, 'Taken out by the owner'], [{ what: 'move', to: 'bank', amount: '1000', memo: 'made-up' }, 'Moved from Cash to Bank']]) { await me.open('own-money'); await me.fill(v); await me.save(t); await me.on(''); }
  await me.open('entry-new'); await me.fill({ amount: '10', debit: '1000', credit: '1000', memo: 'x' }); ok('studio books: an entry has two accounts', await me.refused('Choose two different accounts.', 'credit')); await me.fill({ memo: 'Bank fee, made-up', debit: '6900', credit: '1000' }); await me.save('Entry of ₱10.00 recorded.'); await me.on('');
  await pg.selectOption(`${V} [name=period]`, 'year'); await me.open('report', 'Profit and Loss'); const income = money(await me.text()); ok('studio books: the income statement, with the accountant and BIR notes', income.includes('Sales₱13,105.47') && income.includes('Rent₱8,000.00') && income.includes('Philippine accountant') && income.includes('BIR') && income.includes('Net income₱'), income.slice(0, 500)); await me.back('');
  await me.open('report', 'Cash Flow'); const cash = money(await me.text()); ok('studio books: cash by where it came from and went', ['Received from customers₱6,102.70', 'Put in by the owner₱20,000.00', 'At the end'].every((t) => cash.includes(t)), cash); await me.back(''); await me.open('report', 'Balance Sheet'); ok('studio books: the balance sheet balances', (await me.text('.st-report-says')).includes('the sheet balances')); await me.back(''); await me.open('report', 'Trial Balance'); ok('studio books: the trial balance', (await me.text('.st-report-says')).includes('Debits and credits balance.')); await me.back(''); await me.open('accounts'); await axe(pg, 'studio, the chart of accounts');
  await me.open('account', 'Cash'); ok('studio books: each account\'s ledger, with what it had before', money(await me.text()).includes('Beginning balance₱0.00') && money(await me.text()).includes('Ending balance')); await me.open('entry', 'Moved'); await me.shows('₱1,000.00 debit'); await pg.click(`${V} .st-undo summary`); await me.fill({ why: 'made-up' }); await me.save('Void: this entry no longer counts, and stays in the list at ₱0.00.'); await me.back('account'); await me.back('accounts'); await me.back('');
  await me.open('journal'); await me.open('entry', 'Rent'); await me.press('.st-source'); await me.on('expense'); ok('studio books: an entry leads to the record it comes from', (await me.text('.st-h')).includes('₱8,000.00')); await me.back('entry'); await me.back('journal'); await me.back('');
  await me.open('export'); const zipped = await me.file('.st-export-zip'); await me.fill({ table: 'journal' }); const jcsv = await me.file('.st-export-table'), all = await me.file('.st-export-json'), jtext = readFileSync(jcsv.path, 'utf8');
  ok('studio export: every table in one .zip, one as CSV, and every record as JSON', /^tdr-tables-.*\.zip$/.test(zipped.name) && readFileSync(zipped.path).subarray(0, 2).toString() === 'PK' && jcsv.name.startsWith('tdr-journal-') && jtext.includes('13105.47') && all.name.endsWith('.json') && readFileSync(all.path, 'utf8').includes('Made-up Client')); await me.says('It is not encrypted, so keep it safe.'); await me.back('');

  // ---------- growth ----------
  await me.list('growth'); await me.open('campaign-new'); ok('studio growth: a campaign has a name', await me.refused('Name the campaign.', 'name')); await me.fill({ name: 'Made-up bridal fair', channel: 'Bridal fair' }); await me.save('Made-up bridal fair: added.'); await me.on('campaign'); await me.open('campaign-edit'); await me.fill({ notes: 'ten percent off, made-up' }); await me.save('Saved.'); await me.on('campaign');
  await me.open('inquiry-new'); ok('studio growth: an inquiry says who asked', await me.refused('Type who asked.', 'name')); await me.fill({ name: 'Made-up Lead', message: 'debut gown', contact: 'lead@example.test' }); await me.save('Made-up Lead: added.'); await me.on('campaign'); await me.open('inquiry', 'Made-up Lead'); await me.open('inquiry-edit'); await me.fill({ message: 'debut gown, June' }); await me.save('Saved.'); await me.on('inquiry');
  await me.fill({ status: 'replied' }); await me.says('Replied.'); await me.fill({ status: 'won' }); await me.says('Made-up Lead is now a customer.'); await me.press('.st-inquiry-client'); await me.on('client', 'Made-up Lead'); await me.back('inquiry'); await me.back('campaign'); ok('studio growth: a campaign, and who became a client through it', money(await me.text()).includes('Became customers1') && !!(await profile('Made-up Lead')));
  await me.open('post-new'); ok('studio growth: a post says something', await me.refused('Type the text', 'text')); await me.fill({ text: 'Fitting day, made-up\nCome and see.', channel: 'Instagram', date: DAY(3) }); await me.save('Added to the plan.'); await me.on('campaign'); await me.open('post', 'Fitting day'); await me.tap(`${V} .st-post-copy`, 'Copied: paste it where you post.'); await me.open('post-edit'); await me.fill({ channel: 'Facebook' }); await me.save('Saved.'); await me.on('post'); await me.fill({ status: 'posted' }); await me.says('Posted.'); await me.back('campaign'); await me.back('');
  ok('studio growth: what is posted, and who is a client now, stand apart', (await pg.$$(`${V} .st-old`)).length === 2); for (const f of await pg.$$(`${V} .st-old summary`)) await f.click(); await me.shows('Fitting day'); await me.shows('Made-up Lead');
  await axe(pg, 'studio, growth'); await me.list('reports'); const says = {}; for (const [id, name] of [['profit', 'Profit by garment'], ['best', 'Best sellers'], ['used', 'Most used materials'], ['spent', 'Expenses by category'], ['made', 'Production'], ['stock', 'Inventory valuation'], ['months', 'By month']]) { await me.press('.st-report', name); await me.on('report', name); says[id] = money(await me.text()); await me.back(''); }
  ok('studio reports: profit by garment, best sellers, materials used, expenses, production, the stock, by month', says.profit.includes('Evening gown') && says.best.includes('1 order') && says.used.includes('Chiffon, made-up') && says.spent.includes('Rent₱8,000.00') && says.made.includes('Being made1') && /Chiffon, made-up.*Total₱[\d,.]+/.test(says.stock) && says.months.includes('Received'), JSON.stringify(says).slice(0, 900));

  // ---------- settings: what is set once ----------
  await me.tab('today'); await pg.click(`${V} .st-tool-settings`); await me.on('settings'); await axe(pg, 'studio, settings'); await targets('settings'); await me.open('rates'); await me.open('rate', 'Construction'); await me.fill({ rate: '0' }); ok('studio settings: an hour costs something', await me.refused('Type what an hour costs.', 'rate')); await me.fill({ rate: '275' }); await me.save('Garment construction: ₱275.00 an hour.'); await me.on('rates');
  await me.open('rate-new'); await me.fill({ name: 'garment construction', rate: '1' }); ok('studio settings: an activity is there once', await me.refused('is in the list already', 'name')); await me.fill({ name: 'Embroidery, made-up', rate: '300' }); await me.save('Embroidery, made-up: ₱300.00 an hour.'); await me.on('rates'); await me.open('rate', 'Embroidery'); await me.tap(`${V} .st-rate-away`, 'archived. Hours logged with it stay as they are.'); await me.on('rates'); await me.hear(() => pg.click('.toast-action'), 'is back in the list'); await me.open('rate', 'Embroidery'); await me.tap(`${V} .st-rate-away`, 'archived'); await me.on('rates'); await me.tap(`${V} .st-restore-rate`, 'is back in the list'); await me.back('settings');
  await me.open('pricing'); await me.fill({ profit: 'x' }); await me.refused('type a number', 'profit'); await me.fill({ profit: '30', multipliers: '2.5, 3, 4' }); await me.save('Saved: new costings use these.'); await me.on('settings'); await me.open('methods'); await me.open('method-new'); await me.fill({ name: 'GCash' }); await me.refused('', 'name'); await me.fill({ name: 'PayPal, made-up' }); await me.save('PayPal, made-up: added.'); await me.on('methods'); await me.tap(`${V} .st-method-away`, 'archived'); await pg.click(`${V} .st-old summary`); await me.tap(`${V} .st-restore-method`, 'is back in the list'); await me.back('settings');
  await me.open('stages'); await me.fill({ stages: '' }); ok('studio settings: at least one stage before Delivered', await me.refused('List at least one stage before Delivered.', 'stages')); await me.fill({ stages: 'Design approval\nPattern drafting\nSewing\nDelivered' }); await me.save('Stages saved.'); await me.on('settings');
  await me.list('orders'); await me.open('order', 'Evening gown'); ok('studio settings: the owner\'s own production stages; an order at one that is gone stays there until it is moved', (await pg.$$eval(`${V} [name=stage] option`, (o) => o.map((x) => x.value))).join() === 'Design approval,Pattern drafting,Sewing,Delivered,Ready for release' && (await me.value('stage')) === 'Ready for release');
  await me.fill({ stage: 'Sewing' }); await me.says('Evening gown: Sewing.');
  await me.open('order-pay'); ok('studio orders: its invoice: amount, deposit and payments', money(await me.text()).includes('Amount₱13,105.47') && (await me.text('.st-balance')).includes('₱7,002.77')); await me.back('order'); ok('studio orders: Receive payment is on the order while something is owed', (await me.text('.st-to-order-pay')).includes('₱7,002.77 left') && await pg.isVisible(`${V} .st-receive`));
  await me.tap(`${V} .st-deliver`, 'Evening gown: Delivered. ₱7,002.77 is still owed: record it when it is paid.'); await me.on('payment-new'); await axe(pg, 'studio, delivered with money owed'); const ready = [await me.value('amount'), await me.value('method')].join(); await me.save('₱7,002.77 from Made-up Client: recorded. Paid in full.'); await me.on('order'); await me.shows('Delivered', '.st-main .cell-label');
  ok('studio orders: delivered with money owed, the payment is ready: one tap, and the order is paid', ready === '7002.77,gcash' && (await me.text('.st-to-order-pay')).includes('paid') && !(await pg.$(`${V} .st-receive`)), ready);
  // an order that is cancelled, and brought back
  await me.open('order-cancel'); ok('studio orders: cancelling one says why', await me.refused('Say why', 'why')); await me.fill({ why: 'the wedding is off, made-up', paid: 'back' }); await me.save('cancelled. It stays in the history.'); await me.on('order'); ok('studio orders: a cancelled one says when and why', (await me.text()).includes('the wedding is off, made-up')); await me.tap(`${V} .st-order-back`, 'is back.'); await me.open('order-pay'); ok('studio orders: brought back, with the payments given back then', (await me.text('.st-balance')).includes('₱0.00')); await me.back('order'); await me.open('order-cancel'); await me.fill({ why: 'made-up', paid: 'kept' }); await me.save('cancelled'); await me.on('order'); await me.tap(`${V} .st-order-back`, 'is back.');

  // ---------- one device: what the sync needs, and the backup ----------
  await me.tab('today'); await pg.click(`${V} .st-tool-settings`); await me.on('settings');
  ok('studio sync: on one device it says so', (await me.text('.st-sync-state')).startsWith('What is recorded here stays on this phone') && !(await pg.isVisible('#st-today .st-status')) && !(await pg.$(`${V} .st-to-devices`)) && !(await pg.$(`${V} .st-to-people`)));
  await me.open('organization'); await me.open('org-start'); ok('organization: starting one needs a name', await me.refused('Give it a name.', 'name')); await me.fill({ name: 'Made-up Atelier' }); await me.refused('Sync needs a GitHub token: share one with every approved device in About › Publishing.'); ok('organization: and the GitHub token', (await me.page()) === 'org-start'); await me.fill({ name: '' }); await me.back('organization'); await me.back('settings');
  await me.open('backup'); await me.fill({ pass: 'short' }); ok('studio backup: a passphrase that is too short is refused', await me.refused('at least 10', 'pass')); await me.fill({ pass: 'made-up passphrase 1' }); const bk = await me.file('.st-backup'), sealedText = readFileSync(bk.path, 'utf8'); await me.says('Backup saved: the records stay encrypted; the passphrase opens it.'); await me.on('settings');
  ok('studio backup: a file whose records stay encrypted and whose keys open only with the passphrase', /^tdr-studio-backup-\d{4}-\d\d-\d\d\.json$/.test(bk.name) && !sealedText.includes('Made-up') && JSON.parse(sealedText).records.length > 5);
  await me.open('restore'); ok('studio backup: restoring needs the file', await me.refused('Choose the backup file.', 'file')); await pg.setInputFiles(`${V} .st-main [name=file]`, bk.path); ok('studio backup: and its passphrase', await me.refused('Type the backup\'s passphrase.', 'pass')); await me.fill({ pass: 'the wrong passphrase' }); ok('studio backup: a wrong passphrase is refused', await me.refused('Wrong passphrase', 'pass'));
  await me.fill({ pass: 'made-up passphrase 1' }); await me.save('Restored 0 records: what was newer here is kept.'); await me.on('settings'); ok('studio backup: restoring keeps what is here and newer', true);
  await me.tab('today'); const now = money(await me.text('.st-side')); ok('studio dashboard: the figures of the business, each in its place', ['Profit and loss', 'Income and expenses', 'Invoices', 'Cash and banks', 'Bank accounts', 'Expenses by kind', 'Garments being made', 'Fittings and deliveries'].every((t) => now.includes(t)), now.slice(0, 600));

  // ---------- another role: no money anywhere ----------
  await reopened(pg, { gone: 'owner' }, null); // a lock set up later, or access restored, gives the same person a new id
  ok('studio roles: an owner who is no longer on the phone does not lock its Studio', (await pg.$$eval('.tab[data-st]:not([hidden])', (t) => t.map((x) => x.dataset.st).join())) === 'today,sales,expenses,reports,atelier');
  await reopened(pg, ...SEAMSTRESS);
  await pg.waitForFunction(() => document.querySelector('#st-today .st-cards') && document.querySelectorAll('.tab[data-st]:not([hidden])').length === 2);
  ok('studio roles: a seamstress opens Today and Orders only, without prices or balances', (await pg.$$eval('.tab[data-st]:not([hidden])', (t) => t.map((x) => x.dataset.st).join())) === 'today,orders' && !(await pg.textContent('#st-today')).includes('₱'));
  await pg.evaluate(async (url) => { await import(url).then((m) => m.render('sales', document.querySelector('#st-sales'), { user: 'owner', toast() {}, deliver() {} })); }, at('js/studio/ui.js'));
  ok('studio roles: Sales refuses a seamstress', (await pg.textContent('#st-sales')) === 'Sales is not for your role here (Seamstress).', await pg.textContent('#st-sales'));
  await closeContext(ctx);
}

export async function studioNavChecks({ b, devices, ok, axe, newPage, closeContext, smallTargets, URL0 }) {
  // Finding one's way (story 11.2, criteria 28 to 34), in a made-up atelier that is at work: pages and Back, the browser's own
  // Back, a reload, Find, Add, what is half typed, long lists; then a wide screen, and a role that sees no money
  const start = async (device, tag) => {
    const ctx = await b.newContext({ ...devices[device] }); await ctx.addInitScript(listen);
    const pg = await newPage(ctx, tag); await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
    await pg.click('#view-measure .seg-mode button[data-v=studio]'); await pg.waitForSelector('#view-st-today.active .st-tiles');
    return { ctx, pg, me: hands(pg, tag), id: await fillStudio(pg) };
  };
  const { ctx, pg, me, id } = await start('iPhone 13', 'studio way'), V = '.view.active', back = () => pg.textContent(`${V} .st-back`), titles = (sel) => pg.$$eval(`${V} ${sel} .st-row-t`, (l) => l.map((x) => x.textContent).join());

  // ---------- pages, and Back ----------
  const delivery = pg.locator(`${V} .st-plan`, { hasText: 'Delivery: Isko' }); await delivery.scrollIntoViewIfNeeded(); const top = await pg.evaluate(() => scrollY); await delivery.click(); await me.on('order', 'Modern barong');
  ok('studio way: a page starts at its top, a screen reader is at its name, and Back says where it goes', (await back()) === '‹ Dashboard' && (await pg.getAttribute(`${V} .st-back`, 'aria-label')) === 'Back to Dashboard' && await pg.evaluate(() => document.activeElement.matches('.st-h') && scrollY === 0));
  await me.open('client', 'Isko'); const second = await back(); await me.back('order', 'Modern barong'); await me.back('');
  ok('studio way: Back goes to what a page was opened from; the list is where it was, at the row that was tapped', second === '‹ Modern barong' && top > 0 && Math.abs(await pg.evaluate(() => scrollY) - top) < 3 && await pg.evaluate(() => document.activeElement.textContent.includes('Delivery: Isko')), `${second} ${top}`);
  await pg.evaluate(() => { window.__same = true; }); await delivery.click(); await me.on('order'); await me.open('client', 'Isko'); await pg.goBack(); await me.on('order'); await pg.goForward(); await me.on('client', 'Isko'); await pg.evaluate((gap) => { history.back(); if (gap) setTimeout(() => history.back(), gap); else history.back(); }, SAFARI ? 50 : 0); await me.on(''); // Safari makes one of two in the same instant
  ok('studio way: the browser\'s Back (a swipe from the edge, Android\'s Back) closes the page and not the app, also twice at once', await pg.isVisible('#view-st-today.active') && await pg.evaluate(() => window.__same === true));
  await delivery.click(); await me.on('order'); await me.open('client', 'Isko'); await pg.evaluate(() => { const x = document.querySelector('.view.active .st-back'); x.click(); x.click(); }); await me.on(''); await delivery.click(); await me.on('order'); await me.open('client', 'Isko');
  await pg.reload(); await me.on('client', 'Isko'); await me.back('order', 'Modern barong'); await me.back(''); ok('studio way: after a reload the pages that were open are open, and Back still goes where it went', true);

  // ---------- each tab keeps its pages ----------
  await me.list('orders'); await me.open('order', 'Ivory column gown'); await me.open('order-measures'); await pg.click('.tab[data-st=sales]'); await pg.waitForSelector('#view-st-sales.active .st-invoice'); await pg.click('.tab[data-st=atelier]'); await me.on('order-measures');
  await pg.click(`${V} .st-order-draft`); await pg.waitForSelector('#view-measure.active'); await pg.waitForFunction(() => !history.state?.st); await pg.click('#view-measure .seg-mode button[data-v=studio]'); await pg.waitForSelector('#view-st-atelier.active .st-split'); await me.on('order-measures');
  ok('studio way: a tab has the page that was open in it, also after another part of the app, whose Back is its own', true);
  await pg.click('.tab[data-st=atelier]'); await me.on(''); await pg.evaluate(() => scrollTo(0, 300)); await pg.click('.tab[data-st=atelier]'); await pg.waitForFunction(() => scrollY === 0); ok('studio way: a second tap on the tab shows its list, and one more goes to its top', true);
  await me.open('order', 'Emerald ball gown'); await pg.evaluate(() => { location.hash = '#approve=made-up'; }); await pg.waitForSelector('#sheet-notes[open]'); const clean = !pg.url().includes('#'); await pg.click('#sheet-notes [data-close]'); ok('studio way: a link opened in the app is read, and the page under it stays', clean && (await me.page()) === 'order'); await me.back('');
  await me.open('order', 'Ivory column gown'); await pg.evaluate(() => scrollTo(0, 200)); await pg.waitForSelector(`${V} .nav.scrolled`); ok('studio way: scrolled down, the bar says what is open', (await pg.textContent(`${V} .nav-small`)) === 'Ivory column gown'); await me.back('');

  // ---------- Find ----------
  const number = await pg.evaluate((x) => document.querySelector('#st-atelier').session.store.get(x).then((o) => o.number), id.o1);
  await pg.click(`${V} .st-tool-find`); await me.on('find'); ok('studio find: the field has the keyboard at once, and shows what was opened last', await pg.evaluate(() => document.activeElement.matches('.st-find-all')) && (await titles('.st-found .st-part:first-child')).startsWith('Ivory column gown,Emerald ball gown')); await axe(pg, 'studio, Find');
  await pg.fill(`${V} .st-find-all`, number); await me.shows('Orders (1)', '.st-found'); await me.press('.st-found-row', 'Ivory column gown'); await me.on('order', 'Ivory column gown'); const from = await back(); await me.back('find'); ok('studio find: an order by its number; Back is Find again, with what was typed', from === '‹ Find' && (await pg.inputValue(`${V} .st-find-all`)) === number);
  await pg.fill(`${V} .st-find-all`, 'mara'); await me.shows('Customers (1)', '.st-found'); const mara = await me.text('.st-found'); await pg.fill(`${V} .st-find-all`, 'gcash'); await me.shows('In the Studio', '.st-found'); const gcash = await titles('.st-place');
  ok('studio find: a name finds the customer and all that is theirs; another word for a place finds the place', ['Orders (2)', 'Estimates (2)', 'Designs (1)'].every((t) => mara.includes(t)) && gcash.includes('Payments received') && gcash.includes('Ways people pay'), `${mara.slice(0, 200)} ${gcash}`);
  await me.press('.st-place', 'Payments received'); await me.on('payments'); await me.back('find'); await pg.fill(`${V} .st-find-all`, 'zzz'); await me.shows('Nothing found for "zzz".', '.st-found'); await me.back('');

  const shown = []; // every place Find lists opens its page, with its name at the top
  for (const [part, all] of placesFor('owner')) for (const p of all) {
    await me.find(p.title); await pg.evaluate((t) => { [...document.querySelectorAll('.view.active .st-place')].find((x) => x.querySelector('.st-row-t').textContent === t).click(); }, p.title); await me.on(p.page);
    const title = await pg.textContent(`${V} .st-h`), says = (await pg.textContent(`${V} .st-main`)).length > title.length + 20; if (!title || !says || /undefined|NaN|\[object/.test(await pg.textContent(`${V} .st-main`))) shown.push(`${part}: ${p.title} (${p.page}) "${title}"`);
    await me.back('find'); await me.back('');
  }
  ok('studio find: every place it lists opens, says its name and has something to say', shown.length === 0, shown.join(' | '));
  await me.find('devices in'); await me.press('.st-place', 'Devices in the organization'); await me.on('devices'); ok('studio find: on a phone whose Studio is its own, the devices page offers to share it', (await me.text()).includes('What is recorded here stays on this phone') && await pg.isVisible(`${V} .st-main .st-to-organization`)); await me.back('find'); await me.back('');

  // ---------- Add ----------
  await me.open('order', 'Ivory column gown'); await pg.click(`${V} .st-tool-add`); await me.on('add'); const offers = await titles('.st-add-here'), tools = await pg.isVisible(`${V} .st-tool-find`); await axe(pg, 'studio, Add');
  ok('studio add: what can be added to what is open comes first', (await pg.$eval(`${V} .st-main h3`, (x) => x.textContent)) === 'Ivory column gown, Mara Halimbawa' && offers === 'Receive payment,A fitting,Hours,A material used,A quality check,An expense for it,Measurements of Mara Halimbawa' && !tools, offers);
  await me.press('.st-add-here', 'A fitting'); await me.on('fitting-new'); await me.back('order', 'Ivory column gown'); await me.tab('today'); await pg.click(`${V} .st-tool-add`); await me.on('add'); const any = await titles('.st-add-any');
  ok('studio add: after the form one is back where one was; with nothing open, every form by its part', !(await pg.$(`${V} .st-add-here`)) && ['Receive payment', 'Estimate', 'Invoice', 'Customer', 'Expense', 'Bill', 'Vendor', 'Journal entry', 'A fitting', 'A campaign'].every((t) => any.split(',').includes(t)), any);
  await me.press('.st-add-any', 'Measurements of a customer'); await me.on('measures'); await me.press('.st-choose', 'Tala'); await me.shows('Tala', '.st-h-sub'); ok('studio add: a form that needs a client, a material or an order asks for which first', true); await me.back('');
  await me.add('buy', 'Purchase of a material'); await me.press('.st-choose', 'Chiffon'); await me.fill({ qty: '2', price: '250', supplier: 'Made-up Fabrics' }); await me.save('2 yd of Chiffon bought for ₱500.00.'); await me.on(''); await me.add('waste'); await me.press('.st-choose', 'Chiffon'); await me.shows('Chiffon', '.st-h-sub'); await me.back('');
  ok('studio add: a purchase from Add: which material, then how much', true);

  // ---------- what is half typed ----------
  await me.list('clients'); await me.open('client-new'); await me.fill({ name: 'Half Typed', phone: '0900 000 9999' }); await me.back(''); const row = await pg.isVisible(`${V} .st-to-client-new`) && !(await pg.isVisible(`${V} #st-client-form`)); await me.list('orders'); await me.list('clients');
  await me.open('client-new'); ok('studio forms: what is half typed waits, and never takes the place of the row that opens it', row && (await me.value('name')) === 'Half Typed' && (await me.text('.st-again')).includes('You began this earlier.') && await pg.isVisible(`${V} .st-again`));
  await me.press('.st-again button', 'Start over'); await pg.waitForFunction(() => document.querySelector('.view.active [name=name]').value === ''); ok('studio forms: Start over empties it', !(await pg.isVisible(`${V} .st-again`))); await me.back('');
  await me.list('orders'); await me.open('order', 'Ivory column gown'); await me.open('order-fittings'); await me.open('fitting-new'); await me.fill({ notes: 'half a note, made-up' }); await me.back('order-fittings'); await me.back('order'); await me.open('order-hours'); await me.open('hours-new'); await me.fill({ hours: '1.5' }); await me.save('logged.'); await me.on('order-hours'); await me.back('order'); await me.open('order-fittings'); await me.open('fitting-new');
  ok('studio forms: another form saved meanwhile leaves it as it was', (await me.value('notes')) === 'half a note, made-up');
  await me.fill({ notes: '' }); await me.list('costings'); await me.open('sheet'); await me.fill({ garment: 'Half worked out' }); await me.back(''); await me.list('materials'); await me.open('material-new'); await me.fill({ name: 'New tulle' }); await me.save('New tulle'); await me.list('costings'); await me.open('sheet');
  ok('studio forms: what was added meanwhile can be chosen in a half typed form', (await me.value('garment')) === 'Half worked out' && await pg.$$eval(`${V} [name=material] option`, (l) => l.some((x) => x.textContent.includes('New tulle')))); await me.press('.st-again button', 'Start over'); await pg.waitForFunction(() => document.querySelector('.view.active [name=garment]').value === ''); await me.back('');
  await me.list('orders'); await me.open('order', 'Ivory column gown'); await me.open('order-fittings'); await me.open('fitting-new'); await me.fill({ notes: 'half a note, made-up' });
  // drawn again (a change from another device) only once nobody types or is about to tap
  const again = (what) => pg.evaluate((x) => { if (x) { window.__split = document.querySelector('.view.active .st-split'); document.querySelector('.view.active .st-root').session.ctx.refresh(); } return document.querySelector('.view.active .st-split') === window.__split; }, what), drawn = () => pg.waitForFunction(() => document.querySelector('.view.active .st-split') !== window.__split);
  await pg.focus(`${V} [name=notes]`); await again(true); await pg.waitForTimeout(700); const typing = await again(false); await pg.evaluate(() => document.activeElement.blur()); await drawn();
  { const name = await pg.locator(`${V} .st-h`).boundingBox(); await pg.mouse.move(name.x + 20, name.y + name.height / 2); } await pg.mouse.down(); await again(true); await pg.waitForTimeout(700); const tapping = await again(false); await pg.mouse.up(); await drawn(); ok('studio: the screen is not drawn again under someone who types, or is about to tap', typing && tapping && (await me.value('notes')) === 'half a note, made-up');
  await me.fill({ notes: '' });
  await me.list('orders'); await me.open('order', 'Emerald ball gown'); const stood = []; // drawn again by the sync, a page stays where it was read
  for (const part of [0.4, 1]) {
    const was = await pg.evaluate((k) => { scrollTo(0, Math.round((document.documentElement.scrollHeight - innerHeight) * k)); return new Promise((ok) => { requestAnimationFrame(() => setTimeout(() => ok(scrollY), 100)); }); }, part);
    await pg.evaluate(() => { const x = document.activeElement; if (x !== document.body) x.blur(); }); await again(true); await drawn(); await pg.waitForTimeout(150); stood.push([was, await pg.evaluate(() => scrollY)]);
  }
  ok('studio: drawn again, a page stays where it was scrolled', stood.every(([x, y]) => x > 50 && Math.abs(x - y) < 2), JSON.stringify(stood)); await me.back('');
  await me.list('clients');

  // ---------- long lists ----------
  await pg.evaluate(async () => { const S = document.querySelector('#st-sales').session; for (let i = 10; i < 70; i++) await S.store.create('client', { name: `Made-up ${i}`, created: '2026-01-02' }); S.renew(); await S.redraw(); });
  const n = () => pg.$$eval(`${V} .st-client`, (l) => l.length), first = await n(); await me.press('.st-client-list button', 'Show'); const all = await n(); await pg.fill(`${V} .st-find`, 'made-up 3'); const found = await n(), idle = await pg.evaluate(() => !document.querySelector('#st-sales').session.ctx.typing(document));
  ok('studio lists: fifty at a time, a search in a long one, which is nothing half typed', first === 50 && all > 60 && found === 15 && idle, `${first} ${all} ${found} ${idle}`); await me.open('client', 'Made-up 33'); await me.back(''); ok('studio lists: the search is still there after Back', (await n()) === 15 && (await pg.inputValue(`${V} .st-find`)) === 'made-up 3');
  await axe(pg, 'studio, a long list'); const bad = await pg.evaluate(smallTargets); ok('studio: tap targets >= 44px, a long list', bad.length === 0, bad.join(' '));
  // a message at the bottom is not in the way
  await me.open('client', 'Made-up 33'); await me.open('client-edit'); await me.fill({ notes: 'made-up' }); await me.save('Made-up 33: saved.'); await me.on('client'); const through = await pg.evaluate(() => { const r = document.querySelector('#toast .toast-msg').getBoundingClientRect(); return !document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('#toast'); });
  await pg.waitForTimeout(1100); await me.back(''); ok('app: a message lets taps through, and goes at the next one', through && await pg.isHidden('#toast'));

  // ---------- opened in a hurry ----------
  const hurry = async (...taps) => { await me.tab('today'); await pg.click(`${V} .seg-mode button[data-v=dressmaker]`); await pg.waitForSelector('#view-measure.active'); await pg.reload(); await pg.waitForSelector('#mtable tr', { state: 'attached' }); await pg.evaluate((l) => l.forEach((s) => document.querySelector(s).click()), ['#view-measure .seg-mode button[data-v=studio]', ...taps]); };
  await hurry('.tab[data-st=sales]'); await pg.click(`${V} .st-seg button[data-v=customers]`); await pg.click(`${V} .st-to-client-new`); await me.on('client-new'); ok('studio: a second tab tapped while the first still opens is the one that answers', await pg.isVisible('#view-st-sales.active [name=name]')); await me.back('');
  await hurry('#view-st-today .seg-mode button[data-v=dressmaker]'); await pg.waitForTimeout(1500); ok('studio: left while it still opens, it stays closed', await pg.evaluate(() => document.querySelector('#view-measure.active') && !document.querySelector('#st-today').session && !history.state?.st && history.scrollRestoration === 'auto'));
  await closeContext(ctx);

  // ---------- a wide screen: the list and the page side by side ----------
  const w = await start('iPad Pro 11 landscape', 'studio wide'), wp = w.pg; await reopened(wp, ...DESIGNER); await wp.waitForFunction(() => document.querySelector('.view.active .st-split') && document.querySelectorAll('.tab[data-st]:not([hidden])').length === 3); await w.me.list('orders');
  ok('studio wide: with nothing open, the page says what to do', (await wp.isVisible(`${V} .st-none`)) && (await wp.textContent(`${V} .st-none`)).startsWith('Open something from the list'));
  await w.me.press('.st-order', 'Ivory column gown'); await w.me.on('order', 'Ivory column gown'); const beside = await wp.evaluate(() => { const [s, m] = ['.st-side', '.st-main'].map((x) => document.querySelector(`.view.active ${x}`).getBoundingClientRect()); return s.width > 280 && m.left >= s.right && m.top < innerHeight; }), on = await wp.$$eval(`${V} .st-order.on .st-row-t`, (l) => l.map((x) => x.textContent).join());
  ok('studio wide: the list stays beside the page, with the row that is open marked, and no Back', beside && on === 'Ivory column gown' && !(await wp.isVisible(`${V} .st-back`)), on); await axe(wp, 'studio, a list and its page side by side');
  await w.me.press('.st-side .st-order', 'Emerald ball gown'); await w.me.on('order', 'Emerald ball gown'); const flat = await wp.evaluate(() => history.state.st); await w.me.open('client', 'Tala'); ok('studio wide: another row takes the page\'s place; a page opened from the page has a Back to it', flat === 1 && await wp.isVisible(`${V} .st-back`) && (await wp.textContent(`${V} .st-back`)) === '‹ Emerald ball gown'); await w.me.back('order', 'Emerald ball gown');
  const wideBad = await wp.evaluate(smallTargets); ok('studio: tap targets >= 44px, a wide screen', wideBad.length === 0, wideBad.join(' '));
  // a designer's lists: from Today, twenty at a time, with a search
  await w.me.tab('today'); await w.me.press('.st-cards button', 'Garments being made'); await w.me.on('order-list', 'Orders'); await w.me.press('.st-cards button', 'Active clients'); await w.me.on('client-list', 'Clients'); ok('studio today: a designer\'s figures open the lists they count', (await wp.$$(`${V} .st-main .st-client`)).length === 5);
  await wp.evaluate(async () => { const S = document.querySelector('.view.active .st-root').session; for (let i = 10; i < 40; i++) await S.store.create('client', { name: `Made-up ${i}`, created: '2026-01-02' }); S.renew(); await S.redraw(); }); await w.me.list('clients'); const count = () => wp.$$eval(`${V} .st-side .st-client`, (l) => l.length), few = await count(); await w.me.press('.st-side .st-client-list button', 'Show'); const many = await count(); await wp.fill(`${V} .st-side .st-find`, 'made-up 3');
  ok('studio lists: twenty at a time, and a search in a long one', few === 20 && many > 30 && await count() === 12, `${few} ${many} ${await count()}`);

  // ---------- a seamstress: her orders, and no money anywhere ----------
  await reopened(wp, ...SEAMSTRESS); await wp.waitForFunction(() => document.querySelector('.view.active .st-split') && document.querySelectorAll('.tab[data-st]:not([hidden])').length === 2); const seen = [];
  const look = async () => { seen.push(await wp.textContent(`${V} .st-body`)); };
  await w.me.tab('today'); await look(); await w.me.list('orders'); await look(); await w.me.press('.st-order', 'Ivory column gown'); await w.me.on('order'); await look(); for (const x of ['order-about', 'order-measures', 'order-fittings', 'order-qc']) { await w.me.open(x); await look(); await w.me.back('order'); }
  await wp.click(`${V} .st-tool-add`); await w.me.on('add'); const mayAdd = await wp.$$eval(`${V} .st-main .st-row-t`, (l) => l.map((x) => x.textContent).join()); await look(); await w.me.back('order'); await w.me.find('mara'); await w.me.shows('Orders (', '.st-found'); await look(); await wp.fill(`${V} .st-find-all`, 'payment'); await w.me.shows('Nothing found for "payment".', '.st-found');
  await wp.evaluate(() => document.querySelector('.view.active .st-root').session.go('payments')); const stays = await w.me.page();
  ok('studio roles: a seamstress sees her orders, their measurements, fittings and checks, and no money: not in Find or Add either, nor by its page', !seen.some((t) => t.includes('₱')) && mayAdd === 'A fitting,A quality check,A fitting,A quality check' && stays !== 'payments', `${mayAdd} | ${stays} | ${seen.findIndex((t) => t.includes('₱'))}`);
  await closeContext(w.ctx);
}

export const REPO = 'rvmendillo/basic_bodice';
const TOKEN = `github_pat_${'MadeUp7'.repeat(6)}`, PASS = 'e2e-pass';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, accept', 'access-control-allow-methods': 'GET, PUT, POST, PATCH, DELETE' };

/** One published site and its GitHub, and phones that use it: { site, live, studio, auths, phones, phone, approveHere }. */
export async function sharedStudio({ b, devices, newPage, provoked, newPasskeys, authOpts, URL0 }) {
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
    for (const p of ['git/ref/heads/studio-data', 'contents/keys.json', 'contents/keys.json?ref=studio-data']) provoked.add(`${tag}: Failed to load resource: the server responded with a status of 404 (Not Found) @ /repos/${REPO}/${p}`); // before the Studio is shared
    it.offline = async (off) => {
      for (const p of ['contents/keys.json', 'git/ref/heads/studio-data', 'git/matching-refs/heads/org-']) if (off) provoked.add(`${tag}: Failed to load resource: net::ERR_INTERNET_DISCONNECTED @ /repos/${REPO}/${p}`); // a sync may be on its way
      it.down = off; await ctx.setOffline(off);
    };
    await ctx.addInitScript(listen); await ctx.addInitScript(() => { window.__orgMs = 700; }); Object.assign(it, hands(pg, tag));
    /** Wait for a text in `sel`; a miss says what is there instead. */
    const says = async (sel, t) => { try { await pg.waitForFunction(([s, x]) => document.querySelector(s)?.textContent.includes(x), [sel, t], { timeout: 20000 }); } catch { throw new Error(`${tag}: waited for "${t}" in ${sel}, which says "${await pg.evaluate((s) => document.querySelector(s)?.textContent, sel)}"`); } };
    it.notes = (t) => says('#notes-msg', t);
    it.studio = async () => { if (await pg.isVisible('#view-measure .seg-mode')) await pg.click('#view-measure .seg-mode button[data-v=studio]'); await pg.waitForSelector('.view.active .st-split'); await it.tab('today'); await pg.waitForSelector('#st-today .st-tiles, #st-today .st-cards'); }; // each person's layout is kept: the Studio opens on it
    it.tabs = () => pg.$$eval('.tab[data-st]:not([hidden])', (l) => l.map((x) => x.dataset.st).join());
    /** The line under the tab's name: how the sync stands. */
    it.line = async (t) => { try { await pg.waitForFunction((x) => document.querySelector('.view.active .st-status')?.textContent.startsWith(x), t, { timeout: 30000 }); } catch { throw new Error(`${tag}: waited for the line "${t}"; it says "${await pg.evaluate(() => document.querySelector('.view.active .st-status')?.textContent)}"`); } };
    it.synced = () => it.line('Synced');
    it.settings = async () => { await it.tab('today'); await pg.click('.view.active .st-tool-settings'); await it.on('settings'); };
    /** Settings, and its sync button; it says `t`. */
    it.sync = async (t = 'Synced: ') => { await it.settings(); await it.tap('.view.active .st-sync', t); };
    it.role = async () => { await it.settings(); return it.text('.st-h-sub'); };
    /** Start an organization called `name`, and give its ID: its page is open then. That its branch is not there yet is no fault. */
    it.start = async (name = 'Made-up Atelier', rest = {}) => {
      await it.settings(); await it.open('organization'); await it.open('org-start'); await it.fill({ name, ...rest }); await it.save(`${name} is started. Its ID is `); await it.on('organization', name);
      const id = (await it.text('.st-org-id')).trim(); provoked.add(`${tag}: Failed to load resource: the server responded with a status of 404 (Not Found) @ /repos/${REPO}/git/ref/heads/org-${id.replace('-', '').toLowerCase()}`); return id;
    };
    /** Back in the app after a while: it syncs by itself. */
    it.again = () => pg.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    it.unlock = async () => { await pg.waitForSelector('#app-lock:not([inert])', { state: 'visible' }); await pg.click('#lock-faceid'); await pg.waitForSelector('#app-lock', { state: 'hidden' }); };
    it.about = async () => { await it.tab('today'); await pg.click('#btn-about-s'); await pg.waitForSelector('#sheet-about[open]'); };
    /** The Approved devices page, beside the notes. */
    it.devices = async () => { await it.tab('today'); await pg.click('#btn-notes-s'); await it.notes('Unlocked'); await pg.click('#seg-notes button[data-v=devices]'); };
    /** This device's safety code, as its Studio shows it. */
    it.code = async () => { await it.settings(); await it.shows(' ', '.st-code'); const code = await it.text('.st-code'); await it.tab('today'); return code; };
    it.close = async () => { await pg.click('#sheet-notes [data-close]'); await pg.waitForSelector('#sheet-notes', { state: 'hidden' }); };
    phones.push(it);
    await pg.goto(URL0); await pg.waitForFunction(() => document.querySelector('#mtable tr') || document.querySelector('#app-lock')?.offsetParent); // an approved site opens locked on a new phone
    return it;
  };
  /** Approve a phone with the notes' passphrase, on the phone itself. */
  const approveHere = async (it, name, owner) => {
    await it.pg.click('#btn-notes'); await it.pg.fill('#notes-pass', PASS); await it.pg.click('#notes-unlock'); await it.notes('Unlocked');
    await it.pg.click('#seg-notes button[data-v=devices]'); await it.pg.click('#faceid-more > summary'); // what one comes for is open already: this device is not approved yet
    await it.pg.fill('#faceid-name', name); await it.pg.fill('#faceid-owner', owner); await it.pg.click('#faceid-add'); await it.notes('Published: live in about a minute');
    await it.close(); await it.pg.reload(); await it.unlock();
  };
  return { site, live, studio, auths, phones, phone, approveHere };
}
/** The page of the device named `n`, from `it`'s Approved devices, and the start of what it says of its Studio role. */
const deviceRow = (n) => `#faceid-list .faceid-row:has-text("${n}")`;
const editDevice = async (it, n) => { if (await it.pg.isVisible('#edit-back')) await it.pg.click('#edit-back'); await it.pg.click(deviceRow(n)); await it.pg.waitForFunction((x) => !document.querySelector('#edit-panel').hidden && document.querySelector('#edit-title').textContent === x, n); };
const roleNote = (it, t) => it.pg.waitForFunction((x) => document.querySelector('#edit-role-note').textContent.startsWith(x), t, { timeout: 20000 })
  .catch(async () => { throw new Error(`${it.tag}: waited for "${t}"; the Studio role says "${await it.pg.textContent('#edit-role-note')}"`); });

export async function studioSyncChecks({ ok, axe, closeContext, provoked, smallTargets, OUT, ...kit }) {
  /** Nothing is cut off, too small to tap or in the way (inspect.mjs): what the audit of every screen cannot open, as it takes two phones. */
  const looks = async (it, what) => { const bad = await it.pg.evaluate(inspect); ok(`looks: nothing cut off or in the way - ${what}`, !bad.length, bad.map((x) => x.join(': ')).join(' | ').slice(0, 600)); };
  const { site, live, studio, auths, phones, phone, approveHere } = await sharedStudio({ provoked, ...kit });

  // ---------- the owner's phone: approved, then the Studio shared ----------
  const own = await phone('studio-owner');
  await approveHere(own, 'Ana phone', 'Ana');
  await own.studio();
  await own.list('clients'); await own.open('client-new'); await own.fill({ name: 'Made-up Rosa', phone: '0917 111 1111' }); await own.save('Added Made-up Rosa'); await own.on('client', 'Made-up Rosa');
  await own.open('measures'); await own.measure({ bust: '36', waist: '29', hip: '39', Wrist: '6 2/8' }); await own.shows('Wrist6 2/8"');
  // an order, from a costing and its quotation
  await own.list('materials'); await own.open('material-new'); await own.fill({ name: 'Crepe, made-up', price: '400', qty: '6' }); await own.save('Added Crepe'); await own.on('material');
  await own.list('costings'); await own.open('sheet'); await own.fill({ garment: 'Barong gown', client: { label: 'Made-up Rosa' }, qty: '72', hours: '10' }); await own.shows('Quote at', '.st-result'); await own.tap('.view.active .st-quote', 'made'); await own.on('quote');
  await own.tap('.view.active .st-quote-sent', 'sent'); await own.tap('.view.active .st-quote-approve', 'approved'); await own.tap('.view.active .st-quote-order', 'made from'); await own.on('order', 'Barong gown');
  await own.settings();
  ok('studio sync: in no organization nothing is sent, and Settings says so', !site.refs.has('studio-data') && (await own.text('.st-sync-state')).startsWith('What is recorded here stays on this phone') && (await own.text('.st-to-organization')).includes('In no organization'));
  await own.open('organization', '', 'This phone only'); await axe(own.pg, 'organization, none yet'); await own.open('org-start'); await looks(own, 'start an organization');
  const along = await own.text('.st-along-studio'); ok('organization: before it starts it says what comes along', (await own.pg.$$eval('.view.active .st-choice label', (l) => l.map((x) => x.textContent).join())) === 'Everything,I choose one by one,Nothing: it stays apart' && along.includes('1 order, 1 estimate'), along);
  await own.fill({ name: 'Made-up Atelier' }); await own.offline(true); await own.press('.st-org-go'); await own.shows('Sync needs the internet', '.st-wrong'); await own.offline(false);
  provoked.add(`studio-owner: Failed to load resource: net::ERR_INTERNET_DISCONNECTED @ /repos/${REPO}/git/matching-refs/heads/org-`);
  await own.save('Made-up Atelier is started. Its ID is '); await own.on('organization', 'Made-up Atelier'); const orgId = await own.text('.st-org-id');
  ok('organization: started, it has an ID that is easy to read out, under its owner\'s signature', /^[2-9A-HJ-NP-Z]{4}-[2-9A-HJ-NP-Z]{4}$/.test(orgId) && JSON.parse(studio().word).org.id === orgId.replace('-', ''), orgId);
  await axe(own.pg, 'organization, its page'); await looks(own, 'organization, its page'); await own.back('settings'); ok('organization: Settings shows its name and its ID', (await own.text('.st-to-organization')).includes('Made-up Atelier') && (await own.text('.st-to-organization')).includes(orgId));
  await own.sync(); await own.sync(); // nothing is on its way when the connection goes
  await own.offline(true); await own.sync('Sync needs the internet: your changes stay saved here.'); await own.offline(false);
  provoked.add(`studio-owner: Failed to load resource: net::ERR_INTERNET_DISCONNECTED @ /repos/${REPO}/contents/keys.json?ref=studio-data`); provoked.add(`studio-owner: Failed to load resource: net::ERR_INTERNET_DISCONNECTED @ /repos/${REPO}/git/ref/heads/studio-data`); provoked.add(`studio-owner: Failed to load resource: net::ERR_INTERNET_DISCONNECTED @ /repos/${REPO}/contents/keys.json`);
  await own.sync();
  ok('studio sync: the first device shares the Studio with the app\'s shared token, on a branch of its own that holds only the sync\'s files', site.paths().every((p) => p === 'README.md' || p === 'keys.json' || /^ops\/[\w-]+\/\d{8}\.json$/.test(p) || /^audit\/[\w-]+\/\d{8}-\d{8}\.json$/.test(p)) && site.paths().length >= 5
    && [...auths].join() === `Bearer ${TOKEN}`, site.paths().join());
  const words = (x) => (typeof x === 'string' ? (x.startsWith('{') ? words(JSON.parse(x)) : [x]) : x && typeof x === 'object' ? [...Object.keys(x), ...Object.values(x).flatMap(words)] : []), synced = site.paths().filter((p) => p !== 'README.md').flatMap((p) => words(JSON.parse(site.text(p))));
  const plain = synced.filter((w) => /[^\w+/=:.-]|Rosa$|Barong|Crepe|Made-up/.test(w)); // ids, dates, roles and sealed text have no space; each name here has one (looked for letter by letter, sealed text has every short word at some time)
  ok('studio sync: nothing readable on GitHub: no client, garment, price or device name', synced.length > 30 && !plain.length && !/Rosa|Barong|Crepe|Made-up|Ana phone/.test(site.text('README.md')), `${synced.length} texts; ${plain.slice(0, 3).join(' | ').slice(0, 200)}`);
  await own.synced(); await own.list('orders'); await own.line('Synced at'); ok('studio sync: the state is on every tab', true);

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
  // one approval: the owner chooses there what the device gets; here only its own backup, and a role a moment later
  await own.pg.waitForSelector('#reg-role-cell', { state: 'visible' }); const gives = await own.pg.textContent('#reg-role-note');
  ok('approve: the owner chooses what the device gets, and nothing is chosen for them', (await own.pg.inputValue('#reg-role')) === '' && (await own.pg.$$('#reg-role option')).length === 8 && gives.includes('Made-up Atelier') && gives.includes('You compare this one safety code only'), gives);
  await axe(own.pg, 'approved devices, a request with its choice'); await looks(own, 'approved devices, a request with its choice');
  await own.pg.click('#reg-approve'); await own.notes('Choose first what it gets'); ok('approve: without a choice nothing is approved', !live().includes('Mia tablet'));
  await own.pg.selectOption('#reg-role', 'own'); await own.pg.click('#reg-approve'); await own.notes('Approved: Mia tablet (Mia).'); await own.notes('Published: live in about a minute');
  await own.says('Mia tablet is approved, with its own backup only.'); ok('approve: its key is known from then on, and it is in no organization', Object.keys(studio().devices).length === 1 && Object.keys(studio().known).length === 1 && !Object.keys(studio().requests ?? {}).length);

  // ---------- its Studio role, on the Approved devices page ----------
  const row = deviceRow, badge = (n) => own.pg.waitForFunction(([s, t]) => [...document.querySelectorAll('#faceid-list .faceid-row')].find((r) => r.textContent.includes(s))?.querySelector('.studio-badge')?.textContent === t, n, { timeout: 20000 });
  const note = (t) => roleNote(own, t), edit = (n) => editDevice(own, n);
  await badge(['Ana phone', 'Owner / admin']);
  ok('approved devices: each one shows its Studio role; one that is not in it shows none', !(await own.pg.$(`${row('Mia tablet')} .studio-badge`)));
  await edit('Ana phone'); await note('This device is yours');
  ok('approved devices: the owner\'s own phone keeps its role (another owner first), and shows what the role decides and its safety code', await own.pg.isDisabled('#edit-role') && (await own.pg.inputValue('#edit-role')) === 'owner'
    && (await own.pg.textContent('#edit-role-says')) === 'Owner / admin: sees Dashboard, Sales, Expenses, Reports and Atelier, with prices and money, and gives the others their role.' && /^\d{3} \d{3}$/.test(await own.pg.textContent('#edit-code')), await own.pg.textContent('#edit-studio'));
  ok('approved devices: the organization\'s name and ID stand over the list', (await own.pg.textContent('#org-here')).includes('Made-up Atelier') && (await own.pg.textContent('#org-id')) === orgId);
  await edit('Mia tablet'); await note('In no organization: it has its own backup only. Its safety code was compared');
  ok('approved devices: a device\'s page is grouped: way in, Studio role and safety code, remove; the role lists all six and none', (await own.pg.$$eval('#edit-panel .group-title', (l) => l.filter((x) => x.offsetParent).map((x) => x.textContent).join())) === 'Way in,Studio role and safety code,Remove'
    && (await own.pg.$$('#edit-role option')).length === 7 && /^\d{3} \d{3}$/.test(await own.pg.textContent('#edit-code')) && await own.pg.isHidden('#edit-studio-open'), await own.pg.textContent('#edit-studio'));
  await axe(own.pg, 'approved devices, edit with a Studio role'); await looks(own, 'approved devices, a device in the Studio');
  ok('approved devices: tap targets >= 44px', (await own.pg.evaluate(smallTargets)).length === 0, (await own.pg.evaluate(smallTargets)).join(' '));
  await own.pg.screenshot({ path: `${OUT}/m-device-role.png` });
  await own.pg.selectOption('#edit-role', 'seamstress'); await note('In the organization as Seamstress.'); await badge(['Mia tablet', 'Seamstress']);
  ok('approved devices: a role given later needs no second code: it is in at once', Object.values(studio().devices).map((d) => d.role).sort().join() === 'owner,seamstress' && !Object.keys(studio().requests ?? {}).length);
  await own.pg.click('#edit-cancel'); await own.close();

  // ---------- the second phone: in by itself with its role ----------
  await mia.pg.reload(); await mia.unlock(); await mia.says('This phone is in the organization Made-up Atelier now, as Seamstress.');
  ok('organization: a new phone is in by itself once its app is opened, without the Studio, a token or a second code', Object.keys(studio().finance).length === 1 && !(await mia.pg.isVisible('#view-st-today')));
  await mia.studio(); await mia.sync(); const got = await mia.last();
  ok('studio sync: the seamstress gets the Studio\'s records; the money files stay sealed from her role', got.includes('kept sealed from this role'), got);
  const here = await mia.role(); await mia.tab('today'); ok('studio roles: her role decides the tabs, and nothing shows money', (await mia.tabs()) === 'today,orders' && here === 'You are here as Seamstress' && !(await mia.pg.textContent('#st-today')).includes('₱'), `${await mia.tabs()} | ${here}`);
  // her own Approved devices page: roles and safety codes are there to read, and who changes them
  const hers = await mia.code(), owns = await own.code();
  await mia.devices(); await editDevice(mia, 'Mia tablet'); await roleNote(mia, 'In the organization as Seamstress. Only the organization\'s owner gives roles');
  ok('approved devices: whoever is in the Studio sees each device\'s role, what it decides and its safety code; only the owner can change it', await mia.pg.isDisabled('#edit-role') && (await mia.pg.inputValue('#edit-role')) === 'seamstress' && /^\d{3} \d{3}$/.test(hers)
    && (await mia.pg.textContent('#edit-code')) === hers && (await mia.pg.textContent('#edit-role-says')) === 'Seamstress: sees Today and Orders, no prices or money.' && (await mia.pg.$$('#faceid-list .studio-badge')).length === 2, await mia.pg.textContent('#edit-studio'));
  await editDevice(mia, 'Ana phone'); await roleNote(mia, 'In the organization as Owner / admin. Only the organization\'s owner gives roles');
  ok('approved devices: the owner\'s device shows its own code there', (await mia.pg.textContent('#edit-code')) === owns);
  await mia.pg.click('#edit-cancel'); await mia.close();
  await mia.list('orders'); ok('studio sync: the order is there, without the quotation or a price', (await mia.text('.st-order')).includes('Barong gown') && (await mia.text('.st-order')).includes('Made-up Rosa') && !(await mia.pg.$('.view.active .st-seg')) && !(await mia.pg.textContent('#st-orders')).includes('₱'));
  // a change goes by itself, and arrives by itself
  await own.list('orders'); await own.open('order', 'Barong gown'); await mia.open('order', 'Barong gown'); await mia.fill({ stage: 'Delivered' }); await mia.says('Barong gown: Delivered.'); ok('studio orders: delivered by someone without a money role, with money owed: nothing is said of it', !/₱|owed/.test((await mia.last()) + (await mia.pg.textContent('#st-orders'))) && (await mia.page()) === 'order', await mia.last());
  await mia.fill({ stage: 'Construction' }); await mia.says('Barong gown: Construction.'); await mia.line('1 change saved on this device'); await mia.synced();
  await own.again(); await own.pg.waitForFunction(() => document.querySelector('.view.active [name=stage]')?.value === 'Construction', null, { timeout: 20000 });
  ok('studio sync: a change is sent a few seconds after, and shows on the other phone without a tap', true);

  // ---------- another role: clients, on both phones ----------
  await own.devices(); await badge(['Mia tablet', 'Seamstress']); await edit('Mia tablet'); await note('In the organization as Seamstress.');
  ok('approved devices: the owner sees the same safety code for it as it shows itself', (await own.pg.textContent('#edit-code')) === hers, `${hers} | ${await own.pg.textContent('#edit-code')}`);
  await own.pg.selectOption('#edit-role', 'designer'); await note('In the organization as Designer.'); await badge(['Mia tablet', 'Designer']); await own.pg.click('#edit-cancel'); await own.close();
  await mia.sync(); await mia.pg.waitForFunction(() => document.querySelectorAll('.tab[data-st]:not([hidden])').length === 3);
  ok('studio roles: a new role reaches the device at its next sync', (await mia.tabs()) === 'today,clients,orders' && (await mia.role()) === 'You are here as Designer');
  const profile = (it, n) => it.pg.evaluate((x) => window.__bodice.data().profiles.find((p) => p.name === x)?.m ?? null, n);
  await mia.list('clients');
  ok('one list of clients: the Studio\'s client is a Dressmaker client on the second phone too, with the measurements', await (async () => { const m = await profile(mia, 'Made-up Rosa'); return m?.bust === 36 && m.waist === 29 && m.hip === 39; })() && await mia.pg.evaluate(() => window.__bodice.data().profiles.find((p) => p.name === 'Made-up Rosa').body.wrist) === 6.25);
  // both change the same client while apart: both changes stay
  const openRosa = async (it) => { await it.list('clients'); await it.open('client', 'Made-up Rosa'); };
  await openRosa(mia); await openRosa(own); await mia.offline(true); await own.offline(true);
  await mia.open('client-edit'); await mia.fill({ notes: 'narrow shoulders, made-up' }); await mia.save('Made-up Rosa: saved.'); await mia.on('client'); await mia.line('1 change saved on this device, sent once it is back online.');
  ok('studio sync: offline, the change is kept here and says so', true);
  await own.open('client-edit'); await own.fill({ phone: '0917 222 2222' }); await own.save('Made-up Rosa: saved.'); await own.on('client'); await own.open('measures'); await own.measure({ waist: '28.5' }); await own.shows('Waist28 4/8"');
  await own.offline(false); await own.synced(); await mia.offline(false); await mia.synced(); await mia.shows('0917 222 2222');
  ok('studio sync: two people changed one client while apart: both changes stay, and the client stays open', (await mia.page()) === 'client' && (await mia.text()).includes('narrow shoulders, made-up'));
  ok('one list of clients: the new waist reached the Dressmaker on the second phone', (await profile(mia, 'Made-up Rosa')).waist === 28.5, JSON.stringify(await profile(mia, 'Made-up Rosa')));
  // a form half typed is not redrawn from under the fingers
  await mia.open('design-new'); await mia.fill({ name: 'Half typed' }); await own.sync();
  await openRosa(own); ok('studio sync: her notes reached the owner', (await own.text()).includes('narrow shoulders, made-up'));
  await own.open('client-edit'); await own.fill({ prefs: 'long sleeves' }); await own.save('Made-up Rosa: saved.'); await own.synced();
  await mia.again(); for (let i = 0; i < 100 && !await mia.pg.evaluate(async () => (await document.querySelector('#st-clients').session.store.list('client')).some((c) => c.prefs === 'long sleeves')); i++) await mia.pg.waitForTimeout(200); await mia.pg.waitForTimeout(600); // longer than a screen waits to be drawn again
  ok('studio sync: a form half typed keeps what is in it, and the person stays in it', (await mia.value('name')) === 'Half typed' && await mia.pg.evaluate(() => document.activeElement.name === 'name'));
  await mia.fill({ name: '' }); await mia.back('client'); await mia.shows('long sleeves');
  // the Dressmaker's side: a client added and measured there is the Studio's, on both phones
  await mia.tab('today'); await mia.pg.click('#view-st-today .seg-mode button[data-v=dressmaker]');
  await mia.pg.click('.tab[data-view=view-clients]'); await mia.pg.click('#client-new'); await mia.pg.waitForSelector('#view-measure.active');
  await mia.pg.fill('#profile-name', 'Made-up Lia'); await mia.pg.press('#profile-name', 'Tab'); await mia.pg.fill('#f-bust', '33'); await mia.pg.press('#f-bust', 'Tab');
  await mia.studio(); await mia.list('clients'); await mia.shows('Made-up Lia', '.st-client-list'); await mia.synced(); await mia.sync();
  await own.sync(); await own.list('clients'); await own.shows('Made-up Lia', '.st-client-list');
  ok('one list of clients: a client added in the Dressmaker on one phone is a client and a Dressmaker profile on the other', (await profile(own, 'Made-up Lia'))?.bust === 33, JSON.stringify(await profile(own, 'Made-up Lia')));

  // ---------- money: given, and taken back ----------
  await own.devices(); await edit('Mia tablet'); await own.pg.selectOption('#edit-role', 'accounting'); await note('In the organization as Accounting staff.'); await own.pg.click('#edit-cancel'); await own.close();
  await mia.sync(); await mia.pg.waitForSelector('.tab[data-st=sales]:not([hidden])'); await mia.list('invoices');
  const owes = await mia.text('.st-invoice'); ok('studio roles: with a money role, the prices written before reach the device', owes.includes('Made-up Rosa') && owes.includes('₱'), owes.slice(0, 200));
  await mia.offline(true); await mia.add('payment-new'); await mia.fill({ amount: '500' }); await mia.save('₱500.00 from Made-up Rosa: recorded.'); await mia.on(''); // recorded while away: not sent yet
  const gen = studio().gen ?? 0;
  await own.devices(); await edit('Mia tablet'); await own.pg.selectOption('#edit-role', 'patternmaker'); await note('In the organization as Pattern maker.'); await own.pg.click('#edit-cancel'); await own.close();
  ok('studio roles: a money role taken back gives the Studio new keys', studio().gen === gen + 1 && Object.keys(studio().finance).length === 1);
  await mia.offline(false); await mia.sync(); await mia.pg.waitForFunction(() => document.querySelector('.tab[data-st=sales]').hidden);
  await own.sync(); await own.list('invoices'); await own.open('payments'); ok('studio sync: a payment she recorded before that, not sent yet, still reaches the owner', (await own.text()).includes('₱500.00'), await own.text());
  const keysHere = (it) => it.pg.evaluate(() => new Promise((yes) => { const r = indexedDB.open('bodice-studio-keys', 1); r.onsuccess = () => { const q = r.result.transaction('k').objectStore('k').get('keys'); q.onsuccess = () => { r.result.close(); const { old, ...now } = q.result; yes({ now: Object.keys(now).sort().join(), old: old.filter((k) => !k.own).map((k) => Object.keys(k).join()) }); }; }; }));
  const left = await keysHere(mia);
  ok('studio roles: the device keeps no money key, new or old', left.now === 'studio' && left.old.every((k) => !k.includes('finance')) && !(await mia.pg.textContent('#st-today')).includes('₱'), JSON.stringify(left));

  // ---------- deleted here and gone there; the Audit log of both phones (story 11.4) ----------
  const inLog = async (it, text) => { await it.pg.fill('.view.active .st-main .st-find', text); return it.pg.$$eval('.view.active .st-log', (l) => l.map((x) => x.textContent)); };
  await own.list('reports'); await own.open('audit'); const paidBy = await inLog(own, 'mia ₱500.00'), staged = await inLog(own, 'mia barong');
  ok('studio log: what was done on the other phone is in it, with who did it', paidBy.length === 1 && /^Added payment: ₱500.00, Barong gown, Made-up Rosa.*Mia/.test(paidBy[0]) && staged.some((t) => /^Changed order: Barong gown, Made-up Rosa.*Mia/.test(t)), `${paidBy.join(' | ')} || ${staged.join(' | ')}`);
  await own.press('.st-log', 'Changed order'); await own.on('audit-entry'); const what = await own.text(); ok('studio log: on which device, and what was there before', what.includes('Mia tablet') && what.includes('Stage') && what.includes('was '), what); await own.back('audit'); await own.pg.waitForSelector('.view.active .st-log-state'); ok('studio log: whole, from both devices', /^Complete: \d+ entries from 2 devices/.test(await own.pg.textContent('.view.active .st-log-state')), await own.pg.textContent('.view.active .st-log-state'));
  await mia.sync(); const sealedHere = await mia.pg.evaluate(async () => { const { store } = document.querySelector('.view.active .st-root').session, all = await store.backend.entries(); let n = 0; for (const e of all) if (!await store.readEntry(e)) n++; return [all.length, n, all.every((e) => e.s === 'studio' || e.s === 'finance')]; });
  await mia.find('audit'); await mia.shows('Nothing found', '.st-found'); await mia.back('settings'); ok('studio log: a role without money keeps all of it, cannot open what is about money, and has no page for it', sealedHere[0] > 20 && sealedHere[1] > 5 && sealedHere[2], sealedHere.join());
  await own.list('clients'); await own.open('client', 'Made-up Lia'); await own.open('delete'); await own.fill({ why: 'made-up twice' }); await own.save('Deleted: Made-up Lia.'); await own.sync(); await mia.sync(); await mia.list('clients'); const onHers = await mia.text('.st-client-list');
  ok('studio delete: gone on the other phone too; her draft in the Dressmaker stays', !onHers.includes('Made-up Lia') && (await profile(mia, 'Made-up Lia'))?.bust === 33, onHers);
  await own.find('deleted records'); await own.press('.st-place', 'Deleted records'); await own.on('audit'); await own.press('.st-log', 'Deleted customer: Made-up Lia'); await own.on('audit-entry'); await own.tap('.view.active .st-log-back', 'back as it was.'); await own.sync(); await mia.sync(); await mia.list('clients'); await mia.shows('Made-up Lia', '.st-client-list');
  ok('studio delete: brought back from the log, on both phones, and still one client each', (await own.pg.evaluate(async () => (await document.querySelector('.view.active .st-root').session.store.list('client')).filter((c) => c.name === 'Made-up Lia').length)) === 1);
  // someone with the token changes the log on GitHub: the phone that has the entries puts them back, and says so in the log
  const file = site.paths().find((p) => p.startsWith('audit/') && JSON.parse(site.text(p)).entries.length > 1), right = site.text(file), spoilt = JSON.parse(right); spoilt.entries.splice(0, 1); spoilt.entries[0].ct = spoilt.entries[0].ct.slice(4); site.write(file, JSON.stringify(spoilt));
  await own.sync(); await own.sync(); await own.list('reports'); await own.open('audit'); const mended = await inLog(own, 'put the log'); ok('studio log: entries changed or taken out on GitHub are put back, and that is in the log itself', site.text(file) === right && mended.length === 1 && mended[0].includes('missing or changed there'), `${site.text(file) === right} ${mended.join()}`); await own.back('');

  // ---------- the owner's backup, and a phone two people share ----------
  const saveBackup = async (says) => { await own.settings(); await own.open('backup'); await own.fill({ pass: 'made-up passphrase 1' }); const f = await own.file('.st-backup'); await own.says(says); await own.on('settings'); return f.path; };
  await own.settings(); const none = await own.text('.st-to-backup'); ok('studio backup: the owner is told that there is none yet', none.includes('none yet'), none);
  await own.offline(true); await saveBackup('it cannot make a new phone the Studio\'s owner'); await own.offline(false);
  const backup = await saveBackup('Backup saved: the records stay encrypted'); await own.shows('the last one at', '.st-to-backup');
  ok('studio backup: one saved online can make a new phone the owner, and Settings says when that was', Object.values(studio().backups).length === 1);
  await own.open('devices'); await own.pg.waitForSelector('.view.active .st-member');
  ok('studio devices: Settings leads to who is in, by the approved devices\' names, with their safety codes, and to where the roles are set', (await own.pg.$$eval('.view.active .st-member', (l) => l.map((x) => x.textContent).sort().join())) === `Mia tablet · safety code ${hers}Pattern maker,This device · safety code ${owns}Owner / admin`, await own.pg.$$eval('.view.active .st-member', (l) => l.map((x) => x.textContent).join()));
  await axe(own.pg, 'studio, devices'); await looks(own, 'studio, devices');
  await own.press('.st-open-devices'); await own.notes('Unlocked'); await own.close();
  await own.about(); await own.pg.fill('#user-name', 'Helper'); await own.pg.fill('#user-pass', 'helper-pass-1'); await own.pg.click('#user-add'); await own.says('Added Helper.'); await own.pg.click('#sheet-about [data-close]');
  await own.settings(); await own.open('people', '2'); await looks(own, 'studio, people on this phone');
  await own.pg.selectOption('.st-person:has-text("(you)") select', 'designer'); await own.says('only owner');
  ok('studio roles: the only owner of a phone cannot step down', (await own.pg.$eval('.st-person:has-text("(you)") select', (x) => x.value)) === 'owner');
  await own.pg.selectOption('.st-person:has-text("Helper") select', 'assistant'); await own.says('Helper is now Production assistant.');
  await own.about(); await own.pg.click('#user-switch'); await own.pg.waitForSelector('#lock-users', { state: 'visible' });
  await own.pg.click('#lock-users button:has-text("Helper")'); await own.pg.fill('#lock-pass', 'helper-pass-1'); await own.pg.click('#lock-unlock'); await own.pg.waitForSelector('#app-lock', { state: 'hidden' });
  await own.studio();
  ok('studio roles: on a phone two people share, each opens the Studio with their own role', (await own.tabs()) === 'today,orders' && (await own.role()) === 'You are here as Production assistant' && !(await own.pg.$('.view.active .st-to-people')) && !(await own.pg.textContent('#st-today')).includes('₱'));
  await own.sync('It is sent when someone who can open the class notes opens the Studio here.');
  await own.list('orders'); await own.open('order', 'Barong gown'); await own.fill({ stage: 'Embellishment' }); await own.says('Barong gown: Embellishment.'); await own.line('What you do here is kept on this phone.');
  ok('studio sync: someone who cannot open the class notes (nor the token shared through them) is told what happens to their changes', true);
  await own.about(); await own.pg.click('#user-switch'); await own.pg.waitForSelector('#lock-users', { state: 'visible' }); await own.pg.click('#lock-users button:not(:has-text("Helper"))'); await own.unlock();
  await own.studio(); ok('studio roles: the owner is the owner again after the other person synced', (await own.tabs()) === 'today,sales,expenses,reports,atelier' && (await own.role()) === 'You are here as Owner / admin');
  await own.synced(); await mia.sync(); await mia.list('orders'); await mia.open('order', 'Barong gown');
  ok('studio sync: what the other person did goes with the owner\'s next sync', (await mia.value('stage')) === 'Embellishment', await mia.value('stage'));

  // ---------- the sync branch deleted on GitHub (it looks like an old branch there) ----------
  site.refs.delete('studio-data');
  await mia.sync('The Studio\'s files are not on GitHub any more: its owner puts them back with Sync now.');
  await own.tab('today'); await own.again(); await own.pg.waitForFunction(() => document.querySelector('#st-today .st-status')?.textContent.endsWith('Sync now puts them back.'), null, { timeout: 20000 });
  ok('studio sync: files deleted on GitHub are not put back by themselves; the owner is told how', !site.refs.has('studio-data'));
  await own.sync(); await mia.sync();
  ok('studio sync: Sync now puts the Studio back as it was, and each device sends what it has again', Object.values(studio().devices).map((d) => d.role).sort().join() === 'owner,patternmaker' && new Set(site.paths().filter((p) => p.startsWith('ops/')).map((p) => p.split('/')[1])).size === 2, site.paths().join());

  // ---------- the Studio started again by another device ----------
  site.refs.delete('studio-data');
  await join({ rem: remote({ token: 't', repo: { owner: REPO.split('/')[0], repo: REPO.split('/')[1] }, fetchFn: site.fetch }), me: { device: 'other', pair: await newKeyPair() }, user: 'x', keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  const answer = (it, yes) => { const seen = []; it.pg.once('dialog', (d) => { seen.push(d.message()); if (yes) d.accept(); else d.dismiss(); }); return seen; };
  const asked = answer(mia, true); await mia.sync('Asked to join: ');
  ok('studio devices: started again by another device: a member may ask to join that one, on its owner\'s word', asked[0].includes('started again by another device') && asked[0].includes('Ask to join it') && Object.keys(studio().requests).length === 1);
  answer(own, false); await own.sync('was started again by another device'); ok('studio devices: the owner says no: nothing changes', Object.keys(studio().devices).join() === 'other');
  answer(own, true); await own.sync(); answer(mia, true); await mia.sync();
  ok('studio devices: the owner puts their own Studio back, and the member is in it again with the same role', Object.values(studio().devices).map((d) => d.role).sort().join() === 'owner,patternmaker' && (await mia.tabs()) === 'today,clients,orders', JSON.stringify(studio().devices));
  await mia.list('clients'); ok('studio devices: with every client', (await mia.text('.st-client-list')).includes('Made-up Rosa'));

  // ---------- a lost phone ----------
  await own.devices(); await edit('Mia tablet'); await own.pg.evaluate(() => { document.querySelector('#notes-msg').textContent = ''; });
  own.pg.once('dialog', (d) => d.accept()); await own.pg.click('#edit-remove .faceid-remove'); await own.notes('It is out of the organization too.');
  ok('approved devices: removing a device takes it out of the Studio too, with new keys', Object.keys(studio().devices).length === 1 && studio().gen === gen + 2 && !JSON.stringify(studio().presets ?? {}).includes('patternmaker') && !live().includes('Mia tablet'));
  await own.close(); await own.sync();
  await mia.again(); await mia.line('This device was taken out of the organization');
  await mia.settings(); ok('studio devices: a device taken out says so, and gets nothing new', (await mia.text('.st-sync')) === 'Ask to join again');

  // ---------- the owner's phone lost: a new one, from the backup ----------
  const fresh = await phone('studio-new');
  await fresh.pg.waitForSelector('#app-lock:not([inert])', { state: 'visible' });
  await fresh.pg.route('**/js/studio/self.js*', (r) => r.abort(), { times: 1 }); provoked.add('studio-new: Failed to load resource: net::ERR_FAILED @ /js/studio/self.js'); // its request is as an earlier version makes it: without the key for the organization
  await fresh.pg.evaluate(() => { document.getElementById('lock-reg').open = true; });
  await fresh.pg.fill('#lock-reg-name', 'Ana new phone'); await fresh.pg.fill('#lock-reg-owner', 'Ana'); await fresh.pg.uncheck('#lock-reg-existing'); await fresh.pg.click('#lock-reg-go'); await fresh.pg.waitForSelector('#lock-reg-out', { state: 'visible' });
  const request = await fresh.pg.inputValue('#lock-reg-code');
  await own.devices(); await own.pg.click('#reg-paste-box > summary'); await own.pg.fill('#reg-paste', request); await own.pg.waitForSelector('#reg-found', { state: 'visible' }); ok('approve: a request from an earlier version is approved for the app, as before', await own.pg.isHidden('#reg-role-cell')); await own.pg.click('#reg-approve'); await own.notes('Approved: Ana new phone (Ana).'); await own.notes('Published: live in about a minute'); await own.close();
  await fresh.pg.reload(); await fresh.unlock(); await fresh.studio();
  await fresh.settings(); await fresh.open('organization'); await fresh.open('org-join'); await fresh.fill({ id: 'K7QX-3MPA' }); await fresh.press('.st-org-ask'); await fresh.shows('No organization has the ID K7QX-3MPA.', '.st-wrong'); await fresh.fill({ id: 'K7QX' }); await fresh.press('.st-org-ask'); await fresh.shows('eight letters and figures', '.st-wrong');
  ok('organization: an ID that nobody has, or that is none, sends nothing', !Object.keys(studio().requests ?? {}).length);
  await fresh.fill({ id: orgId.toLowerCase().replace('-', ' ') }); await fresh.save('Asked. Its owner compares'); await fresh.on('organization'); await fresh.back('settings'); await fresh.sync('Asked to join: ');
  ok('studio devices: a device that knows the ID asks, and shows its safety code', Object.keys(studio().requests).length === 1 && /Its safety code is \d{3} \d{3}\./.test(await fresh.last()));
  await fresh.open('restore'); await fresh.pg.setInputFiles('.view.active .st-main [name=file]', backup); await fresh.fill({ pass: 'made-up passphrase 1' }); await fresh.save('Restored '); await fresh.on('settings'); await fresh.sync();
  ok('studio backup: on a new phone the backup makes its owner the Studio\'s owner again', (await fresh.role()) === 'You are here as Owner / admin' && Object.values(studio().devices).filter((d) => d.role === 'owner').length === 2, JSON.stringify(Object.values(studio().devices).map((d) => d.role)));
  await fresh.list('clients'); ok('studio backup: with every client', (await fresh.text('.st-client-list')).includes('Made-up Rosa') && (await fresh.text('.st-client-list')).includes('Made-up Lia'));
  await fresh.list('invoices'); await fresh.open('payments'); ok('studio backup: and the money', (await fresh.text()).includes('₱500.00'));

  // ---------- out of the Studio, still approved; and a device that is not on the approved list ----------
  await own.sync(); await own.devices(); await badge(['Ana new phone', 'Owner / admin']); await edit('Ana new phone'); await note('In the organization as Owner / admin.');
  own.pg.once('dialog', (d) => d.dismiss()); await own.pg.selectOption('#edit-role', 'none');
  ok('approved devices: taking it out asks first, and Cancel changes nothing', (await own.pg.inputValue('#edit-role')) === 'owner' && Object.keys(studio().devices).length === 2);
  own.pg.once('dialog', (d) => d.accept()); await own.pg.selectOption('#edit-role', 'none'); await note('In no organization: it has its own backup only.');
  await own.pg.waitForFunction((n) => { const r = [...document.querySelectorAll('#faceid-list .faceid-row')].find((x) => x.textContent.includes(n)); return r && !r.querySelector('.studio-badge'); }, 'Ana new phone');
  ok('approved devices: taken out of the Studio, it is still an approved device', Object.keys(studio().devices).length === 1 && live().length > 0 && !!(await own.pg.$(row('Ana new phone'))));
  await own.pg.selectOption('#edit-role', 'assistant'); await note('It gets this role when it opens the Studio.'); await own.pg.selectOption('#edit-role', 'none'); await note('In no organization: it has its own backup only.');
  ok('approved devices: a role that still waits is taken back without a question', !Object.keys(studio().presets ?? {}).length);
  await own.pg.click('#edit-cancel'); await own.close();
  await fresh.settings(); await fresh.again(); await fresh.shows('Ask to join again', '.st-sync');
  await fresh.sync('Asked to join: '); const shows = (await fresh.last()).match(/\d{3} \d{3}/)?.[0];
  await own.devices(); await badge(['Ana new phone', 'asks to join the organization']); await edit('Ana new phone'); await note('It asks to join.');
  ok('approved devices: a device that asks shows the safety code it shows itself', !!shows && (await own.pg.textContent('#edit-role-note')).includes(shows), shows);
  await own.pg.selectOption('#edit-role', 'accounting'); ok('approved devices: choosing its role lets nothing in yet', Object.keys(studio().devices).length === 1);
  await own.pg.click('#edit-admit'); await note('In the organization as Accounting staff.'); await badge(['Ana new phone', 'Accounting staff']); await own.pg.click('#edit-cancel'); await own.close();
  await fresh.again(); await fresh.pg.waitForFunction(() => [...document.querySelectorAll('.tab[data-st]:not([hidden])')].map((x) => x.dataset.st).join() === 'today,sales,expenses,reports,atelier', null, { timeout: 20000 }).catch(() => {}); ok('approved devices: let in with a tap, it is in with that role, by itself', (await fresh.tabs()) === 'today,sales,expenses,reports,atelier', await fresh.tabs());
  const rem = remote({ token: 't', repo: { owner: REPO.split('/')[0], repo: REPO.split('/')[1] }, fetchFn: site.fetch }), asks = async (device) => join({ rem, me: { device, pair: await newKeyPair() }, user: 'x', keys: { studio: await newScopeKey(), finance: await newScopeKey() } });
  const list = async () => { await own.settings(); await own.open('devices'); await own.pg.waitForSelector('.view.active .st-request'); };
  await asks('desk-one'); const code = await requestCode(studio().requests['desk-one']); await list();
  ok('studio devices: one that is not on the approved list asks in the Studio itself, with its safety code', (await own.pg.textContent('.st-request')).includes(`Device desk-o asks to join · safety code ${code}`), await own.pg.textContent('.st-request'));
  await own.tap('.st-refuse', 'Device desk-o was refused.'); ok('studio devices: refused, it is not in', !Object.keys(studio().requests).length && Object.keys(studio().devices).length === 2 && !(await own.pg.$('.st-request')));
  await asks('second-desk'); await list(); await own.pg.selectOption('.st-request select', 'designer'); await own.tap('.st-admit', 'Device second is in, as Designer.');
  await own.pg.selectOption('.st-member select', 'patternmaker'); await own.says('Device second is now Pattern maker.');
  ok('studio devices: let in with a role, and the role changed there', studio().devices['second-desk'].role === 'patternmaker');
  await own.pg.waitForFunction(() => document.querySelector('.st-member select')?.value === 'patternmaker'); own.pg.once('dialog', (d) => d.dismiss()); await own.pg.click('.st-dismiss');
  own.pg.once('dialog', (d) => d.accept()); await own.tap('.st-dismiss', 'Device second is out; the organization has new keys.');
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
  await own.pg.click('#btn-notes'); await own.notes('Unlocked'); await own.pg.click('#seg-notes button[data-v=devices]'); await editDevice(own, 'Ana phone'); await roleNote(own, 'The Studio was never opened on this device. Open it, and under Settings tap');
  ok('approved devices: the Studio role and safety code are on the page before the Studio is used, with what they are for and what to do', await own.pg.isVisible('#edit-studio') && await own.pg.isDisabled('#edit-role') && (await own.pg.textContent('#edit-code')) === 'None until it opens the Studio'
    && (await own.pg.textContent('#edit-studio')).includes('whether they see prices and money') && (await own.pg.textContent('#edit-studio')).includes('Compare them before you let it in'), await own.pg.textContent('#edit-studio'));
  await axe(own.pg, 'approved devices, the Studio not used yet');
  await own.pg.click('#edit-studio-open'); await own.pg.waitForSelector('#view-st-today.active .st-tiles');
  ok('approved devices: Open the Studio closes the notes and opens it', await own.pg.isHidden('#sheet-notes'));
  await own.devices(); await editDevice(own, 'Ana phone'); await roleNote(own, 'This device is in no organization, so it gives no roles.');
  ok('approved devices: in no organization yet: this device has its safety code, and the way to start one is named', /^\d{3} \d{3}$/.test(await own.pg.textContent('#edit-code')) && await own.pg.isVisible('#edit-studio-open'), await own.pg.textContent('#edit-studio'));
  await own.close();
  // a client, and an expense for the money side; shared; then what Safari made of it
  await own.list('clients'); await own.add('client-new'); await own.fill({ name: 'Made-up Rosa' }); await own.save('Made-up Rosa');
  await own.list('expenses'); await own.add('expense-new'); await own.fill({ amount: '750' }); await own.save('₱750.00: recorded.');
  await own.start();
  const id = await asSafariLeftIt(own, site), files = site.paths().filter((p) => p.startsWith('ops/')).length;
  await own.pg.reload(); await own.unlock(); await own.devices();
  await own.pg.waitForFunction(() => document.querySelector('#faceid-list .studio-badge')?.textContent === 'Owner / admin', null, { timeout: 20000 }).catch(async () => { throw new Error(`no badge; ${await own.pg.textContent('#faceid-list')}; ${site.text('keys.json').slice(0, 300)}`); });
  await editDevice(own, 'Ana phone'); await roleNote(own, 'This device is yours, the organization\'s owner.');
  ok('the owner\'s iPhone that lost its key: opening Approved devices is enough, it is the owner again, and the list is signed now', !!studio().word && studio().devices[id].role === 'owner' && !Object.keys(studio().requests).length && studio().devices[id].user !== 'their-first-id'
    && (await own.pg.evaluate(() => window.said.join())).includes('This device is the Studio\'s owner again.'), `${JSON.stringify(studio()).slice(0, 300)} | ${await own.pg.evaluate(() => window.said.join())}`);
  await own.close(); await own.tab('today'); await own.synced();
  ok('the owner\'s iPhone that lost its key: everything it has went to GitHub again', site.paths().filter((p) => p.startsWith('ops/')).length >= files + 2, site.paths().join());
  await own.list('clients'); const clients = await own.text(); await own.list('expenses');
  ok('the owner\'s iPhone that lost its key: with every record, and the money', clients.includes('Made-up Rosa') && (await own.text()).includes('₱750.00'));
  const code = await own.code();
  await own.pg.reload(); await own.unlock(); await own.studio(); await own.synced();
  ok('the owner\'s iPhone: closed and opened again, it has the same safety code and asks nobody', (await own.code()) === code && !Object.keys(studio().requests).length);
  // a second person on that phone, without a role of their own
  await own.about(); await own.pg.fill('#user-name', 'Helper'); await own.pg.fill('#user-pass', 'helper-pass-1'); await own.pg.click('#user-add'); await own.says('Added Helper.');
  await own.pg.click('#user-switch'); await own.pg.waitForSelector('#lock-users', { state: 'visible' });
  await own.pg.click('#lock-users button:has-text("Helper")'); await own.pg.fill('#lock-pass', 'helper-pass-1'); await own.pg.click('#lock-unlock'); await own.pg.waitForSelector('#app-lock', { state: 'hidden' });
  await own.studio(); const here = await own.role(); await own.tab('today');
  ok('studio roles: a second person on the owner\'s phone sees no money until the owner gives them a role', (await own.tabs()) === 'today,orders' && here === 'You are here as Seamstress' && !(await own.pg.textContent('#st-today')).includes('₱'), `${await own.tabs()} | ${here}`);
  for (const it of phones) await closeContext(it.ctx);
}
