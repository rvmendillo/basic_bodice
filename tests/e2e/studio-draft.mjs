// The Dressmaker's data at work in the Studio (story 11.5; spec studio-atelier), on one phone: a client is measured, given a
// style, a fitting, notes and materials in the Dressmaker, and costed, quoted and made in the Studio, without typing any of
// it twice; the Studio has no field for a measurement. Made-up clients only (constitution VII).
import { listen, hands, reopened, SEAMSTRESS } from './studio-hands.mjs';

const V = '.view.active';
/** A day `n` days from today, as a date field has it. */
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-'); };

export async function studioDraftChecks({ b, devices, ok, axe, newPage, closeContext, smallTargets, URL0 }) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], acceptDownloads: true }); await ctx.addInitScript(listen);
  const pg = await newPage(ctx, 'studio draft'), me = hands(pg, 'studio draft');
  await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  const view = async (v) => { await pg.click(`.tab[data-view=${v}]`); await pg.waitForSelector(`#${v}.active`); };
  const studio = async () => { await pg.click(`${V} .seg-mode button[data-v=studio]`); await pg.waitForSelector('#view-st-today.active .st-split'); };
  /** From the Studio, or wherever the person is, to the Dressmaker's list of clients. */
  const dressmaker = async () => { if (!await pg.isVisible('.tab[data-view=view-clients]')) { if (!await pg.isVisible(`${V} .seg-mode`)) await pg.click('.tab[data-st=today], .tab[data-view=view-styles]'); await pg.click(`${V} .seg-mode button[data-v=dressmaker]`); } await view('view-clients'); };
  const profile = (n) => pg.evaluate((x) => window.__bodice.data().profiles.find((p) => p.name === x), n);
  const type = async (k, v) => { await pg.fill(`#f-${k}`, v); await pg.press(`#f-${k}`, 'Tab'); };

  // ---------- in the Dressmaker: measured, a style, two steps, a fitting, notes, the spec sheet's materials ----------
  await view('view-clients'); await pg.click('#client-new'); await pg.waitForSelector('#view-measure.active'); await pg.fill('#profile-name', 'Dana Gawa-gawa'); await pg.press('#profile-name', 'Enter');
  await pg.click('#btn-style'); await pg.click('#seg-family button[data-v=skirt]'); await pg.click('.style-card[data-id=skirt-godet]'); await pg.waitForSelector('#f-godetStart');
  await type('waist', '29'); await type('waistHipLevel', '8'); await type('skirtLength', '24 4/8'); await type('godetStart', '9');
  await view('view-steps'); for (const n of ['1', '2']) { await pg.click(`.step-check[data-step="${n}"]`); await pg.waitForSelector(`.step-check[data-step="${n}"][aria-pressed=true]`); }
  await view('view-clients'); const card = pg.locator('.client', { hasText: 'Dana Gawa-gawa' }); await card.locator('summary').click(); await card.locator('.client-notes').fill('Left hip a little higher'); await card.locator('.client-date').fill(inDays(5)); await pg.waitForFunction(() => /in 5 days/.test(document.querySelector('.client-fit.next')?.textContent ?? ''));
  await pg.click('#view-clients .seg-mode button[data-v=designer]'); await view('view-spec'); await pg.fill('#spec-materials', '3 yd crepe\nZipper, 9 in; Lining');
  const cut = async (w) => { await dressmaker(); await view('view-cut'); await pg.click(`#seg-fabric button[data-v="${w}"]`); const t = await pg.textContent('#cut-need'); return /You need ([\d /]+) yd/.exec(t)[1]; };
  const need45 = await cut(45), need60 = await cut(60);

  // ---------- in the Studio: the client has it all ----------
  await dressmaker(); await studio(); const soon = await me.text('.st-side'); ok('studio draft: a fitting set in the Dressmaker is planned on Today', soon.includes('Fitting: Dana Gawa-gawa'), soon);
  await me.press('.st-plan', 'Dana'); await me.on('client', 'Dana'); const has = await me.text(), img = await pg.$eval(`${V} .st-drawn`, (i) => [i.complete && i.naturalWidth > 0, i.src.slice(0, 19)]);
  ok('studio draft: the client\'s page has their garment with its drawing, how far it is, the fabric, the notes and the materials', ['Godet skirt', '2 of ', 'steps drafted', `${need45} yd of 45″`, `${need60} yd of 60″`, 'Left hip a little higher', '3 yd crepe, Zipper, 9 in, Lining', 'Next fitting'].every((t) => has.includes(t)) && img[0] && img[1] === 'data:image/svg+xml,', `${has} ${img}`);
  await axe(pg, 'studio, a client with a draft'); const small = await pg.evaluate(smallTargets); ok('studio: tap targets >= 44px, a client with a draft', small.length === 0, small.join(' '));
  for (const [row, there, check] of [['st-draft-at', 'view-steps', () => document.querySelectorAll('.step.done').length === 2], ['st-draft-cut', 'view-cut', () => /yd/.test(document.querySelector('#cut-need').textContent)],
    ['st-draft-notes', 'view-clients', () => document.querySelector('.client.current .client-more').open && document.querySelector('.client.current .client-notes').value === 'Left hip a little higher'], ['st-draft-spec', 'view-spec', () => document.querySelector('#spec-materials').value.startsWith('3 yd crepe')]]) {
    await me.press(`.${row}`); await pg.waitForSelector(`#${there}.active`); ok(`studio draft: "${row.slice(9)}" opens its place`, await pg.evaluate(check) && await pg.evaluate(() => window.__bodice.data().profiles.find((p) => p.id === window.__bodice.data().current).name) === 'Dana Gawa-gawa');
    await view(there === 'view-spec' ? 'view-styles' : 'view-clients'); await studio(); await me.on('client', 'Dana'); // and back in the Studio one is where one was
  }

  // ---------- measurements: all from the Dressmaker, each under its own name ----------
  await me.tab('clients', 'clients'); await me.open('client', 'Dana'); await me.open('measures'); const sets = await me.text(); ok('studio draft: every measurement from the Dressmaker stands in the client\'s set', ['in the Dressmaker', 'Waist', '29"', 'Waist to hip (waist-hip level)', '8"', 'Skirt Length', '24 4/8"', 'Godet notch below waist', '9"'].every((t) => sets.includes(t)), sets);
  await me.measure({ waistHipLevel: '8 1/2', skirtLength: '25', godetStart: '9 1/2', 'Crotch depth (riser)': '10 1/2', Inseam: '29' }); await me.shows('Inseam29"'); const after = await me.text(), m = (await profile('Dana Gawa-gawa')).m;
  ok('studio draft: measured again in the Dressmaker, it is all in the Studio; what was not measured stays', ['Waist29"', 'Waist to hip (waist-hip level)8 4/8"', 'Skirt Length25"', 'Godet notch below waist9 4/8"', 'Crotch depth (riser)10 4/8"'].every((t) => after.includes(t)) && m.riser === 10.5 && !/Bust|Full hip/.test(after), after);

  // ---------- a costing from the draft ----------
  await pg.evaluate(async (day) => { const st = document.querySelector('.view.active .st-root').session.store, buy = async (name, price, more) => { const x = await st.create('material', { name, category: 'Crepe', unit: 'yd', unitQty: '1', useUnit: 'in', ...more }); await st.create('stock', { kind: 'purchase', material: x.id, batch: `b-${name}`, qty: '12', price: String(price), total: String(price * 12), at: day, method: 'cash', lot: '', location: '' }); };
    await buy('Crepe', 180, { width: '60', colour: 'Sage' }); await buy('Lining', 90, { width: '45' }); await buy('Ribbon', 20, { width: '1' }); await buy('Unmeasured', 50, {}); await buy('Wool by the metre', 400, { unit: 'm', useUnit: 'm', width: '60' }); }, inDays(-3));
  const now60 = await pg.evaluate(async () => { const S = document.querySelector('.view.active .st-root').session, p = S.ctx.profiles().find((x) => x.name === 'Dana Gawa-gawa'), { draftedFrom } = await import('./js/studio/drafted.js'), { eighths } = await import('./js/cutting.js'); const d = await draftedFrom(p); return [eighths(d.need(60).yards), eighths(d.need(45).yards), d.need(60).metres.toFixed(1)]; }); // with the measurements as they are now
  await me.back('client'); await me.open('sheet'); await pg.waitForSelector(`${V} .st-from-draft`); const offers = await me.text('.st-from'); await axe(pg, 'studio, a costing from a draft');
  ok('studio draft: a new costing offers the draft: what it is, its fabric, the notes, and the spec sheet to check', ['From the draft', 'Godet skirt', `${now60[0]} yd of 60″`, 'Left hip a little higher', 'Spec sheet: 3 materials to check'].every((t) => offers.includes(t)) && await me.value('garment') === '', offers);
  await me.press('.st-from-name', 'Call it'); ok('studio draft: one tap gives the costing the garment\'s name, and the button goes', await me.value('garment') === 'Godet skirt' && !await pg.isVisible(`${V} .st-from-name`));
  const fabric = async (name) => { await pg.selectOption(`${V} .st-line [name=material]`, { label: name }); }, hint = () => pg.evaluate(() => { const x = document.querySelector('.view.active .st-line .st-need'); return x.hidden ? '' : x.textContent; });
  await fabric('Crepe, Sage'); await pg.waitForFunction(() => /60″/.test(document.querySelector('.view.active .st-line .st-need').textContent)); const at60 = await hint();
  ok('studio draft: a fabric says how much of it the draft needs, at its own width', at60 === `The draft needs ${now60[0]} yd at 60″: use it`, at60);
  await me.press('.st-line .st-need'); await pg.waitForSelector(`${V} .st-method`); ok('studio draft: a tap types the amount, and the prices appear', await me.value('qty') === now60[0] && await me.value('unit') === 'yd' && await hint() === '', await me.value('qty'));
  await me.fill({ qty: '2' }); ok('studio draft: what is typed afterwards stays, and the draft\'s amount is offered again', (await hint()).includes(`${now60[0]} yd`) && await me.value('qty') === '2');
  const others = []; for (const [name, says] of [['Lining', `${now60[1]} yd at 45″`], ['Ribbon', ''], ['Unmeasured', ''], ['Wool by the metre', `${now60[2]} m at 60″`]]) { await fabric(name); await pg.waitForFunction((t) => { const x = document.querySelector('.view.active .st-line .st-need'); return t ? !x.hidden && x.textContent.includes(t) : x.hidden; }, says, { timeout: 4000 }).catch(async () => others.push(`${name}: ${await hint()}`)); }
  ok('studio draft: lining at its width, wool in metres; a ribbon or a material without a width says nothing', others.length === 0, others.join(' | '));
  await pg.click(`${V} .st-from-sheet summary`); await pg.click(`${V} .st-from-sheet label >> nth=0`); ok('studio draft: the spec sheet\'s materials can be ticked off', await pg.$$eval(`${V} .st-from-sheet input`, (l) => l.map((x) => x.checked).join()) === 'true,false,false');
  const client = await me.value('client'); await pg.selectOption(`${V} [name=client]`, ''); await pg.waitForFunction(() => !document.querySelector('.view.active .st-from-draft') && document.querySelector('.view.active .st-line .st-need').hidden); await pg.selectOption(`${V} [name=client]`, client); await pg.waitForSelector(`${V} .st-from-draft`);
  ok('studio draft: for another client the offers change with them; what was typed stays', await me.value('garment') === 'Godet skirt' && await me.value('qty') === '2');

  // ---------- quoted, and made ----------
  await fabric('Crepe, Sage'); await me.fill({ hours: '6' }); await pg.waitForSelector(`${V} .st-quote`); await me.tap(`${V} .st-quote`, 'made'); await me.on('quote', 'Godet skirt'); await me.open('quote-edit'); ok('studio draft: a quotation that has the name already is not offered it', !await pg.isVisible(`${V} .st-from-name`));
  await me.fill({ name: 'Custom garment' }); await me.press('.st-from-name'); ok('studio draft: a quotation can take the garment\'s name from the draft', await me.value('name') === 'Godet skirt'); await me.fill({ name: 'Godet skirt in sage' }); await me.save('saved'); await me.on('quote', 'Godet skirt in sage');
  await me.tap(`${V} .st-quote-approve`, 'approved'); await me.tap(`${V} .st-quote-order`, 'made from'); await me.on('order'); await me.open('order-measures'); ok('studio draft: the order\'s measurements lead to the draft', (await me.text()).includes('Godet skirt') && await pg.isVisible(`${V} .st-draft-at`)); await me.back('order');
  await me.open('order-materials'); await me.open('use'); await me.press('.st-choose', 'Crepe'); await me.on('use'); await pg.waitForSelector(`${V} .st-need:not([hidden])`); await me.press('.st-need'); ok('studio draft: taking fabric from stock for the order offers what the draft needs', await me.value('qty') === now60[0] && await me.value('qtyUnit') === 'yd'); await me.save('taken for'); await me.on('order-materials'); await me.back('order');

  // ---------- the next fitting: one day, wherever it is changed ----------
  await me.open('order-fittings'); ok('studio draft: an order shows the day its client comes anyway', (await me.text()).includes('Dana Gawa-gawa comes on')); await me.tap(`${V} .st-fit-take`, 'next fitting'); ok('studio draft: one tap makes it a fitting of this order', (await me.text()).includes('Next appointment') && !await pg.isVisible(`${V} .st-fit-take`));
  const fits = () => pg.evaluate(async () => { const D = await document.querySelector('.st-root').session.data(), c = D.live('client').find((x) => x.name === 'Dana Gawa-gawa'); return [D.fittingOf(c)?.on, c.fitting ?? null, D.live('fitting').map((f) => f.next).join()]; });
  const day = async () => (await profile('Dana Gawa-gawa')).client.fitting; ok('studio draft: it is the same day in the Dressmaker, once', await day() === inDays(5) && (await fits()).join('|') === `${inDays(5)}||${inDays(5)}`, `${await day()} ${await fits()}`);
  await me.open('fitting'); await me.open('fitting-edit'); await me.fill({ next: inDays(8), nextTime: '15:00' }); await me.save('Fitting saved'); await me.on('fitting'); ok('studio draft: moved in the order, it has moved in the Dressmaker', await day() === inDays(8), await day());
  await me.tab('today'); await dressmaker(); const mine = pg.locator('.client', { hasText: 'Dana Gawa-gawa' }); if (!await mine.locator('.client-date').isVisible()) await mine.locator('summary').click(); await mine.locator('.client-date').fill(inDays(2)); await studio(); const moved = `${await pg.evaluate(async (d) => (await import('./js/day.js')).shortDay(d), inDays(2))}, 3:00 PM`; await me.shows(`Godet skirt in sage${moved}`, '.st-side');
  ok('studio draft: moved in the Dressmaker, the order\'s appointment has moved, with its time', (await fits()).join('|') === `${inDays(2)}||${inDays(2)}`, `${await fits()} ${moved}`);
  await me.tab('clients', 'clients'); await me.add('client-new'); await me.fill({ name: 'Lota Gawa-gawa', fitting: inDays(1) }); await me.save('Added'); await me.on('client', 'Lota'); ok('studio draft: a fitting arranged with a new client in the Studio is in the Dressmaker', (await profile('Lota Gawa-gawa')).client.fitting === inDays(1));
  ok('studio draft: a client nobody has drafted for yet has only the block to begin with', (await me.text()).includes('Basic bodice block') && !await pg.isVisible(`${V} .st-draft-cut`)); await me.open('client-edit', 'Next fitting'); await me.fill({ fitting: '' }); await me.save('saved'); ok('studio draft: taken back in the Studio, it is gone in the Dressmaker', (await profile('Lota Gawa-gawa')).client.fitting === '');

  // ---------- a seamstress sees the day, and no client behind it ----------
  await pg.evaluate(async (d) => { const S = document.querySelector('.view.active .st-root').session, c = (await S.store.list('client')).find((x) => x.name === 'Lota Gawa-gawa'); await S.store.update(c.id, { fitting: d }); }, inDays(1));
  await me.tab('today'); await reopened(pg, ...SEAMSTRESS); await pg.waitForSelector('#view-st-today.active .st-plan'); ok('studio draft: a seamstress sees the fitting on Today, and no row that opens a client', await pg.$$eval(`${V} .st-plan`, (l) => l.some((e) => e.textContent.includes('Lota') && e.tagName === 'DIV') && l.some((e) => e.textContent.includes('Dana') && e.tagName === 'BUTTON')));
  await closeContext(ctx);

  // ---------- without the styles' drafting code on the phone ----------
  const off = await b.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block' }); await off.addInitScript(listen); await off.route('**/js/styles/draft.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: 'throw new TypeError("The module could not be fetched");' })); // as without a connection, without the browser's own line about it
  const p2 = await newPage(off, 'studio draft, offline'), he = hands(p2, 'studio draft, offline'); await p2.goto(URL0); await p2.waitForSelector('#mtable tr', { state: 'attached' });
  await p2.evaluate(() => { const d = window.__bodice.data(), p = d.profiles[0]; Object.assign(p, { name: 'Dana Gawa-gawa', style: 'skirt-godet', garment: 'skirt' }); localStorage.setItem('bodice.v2', JSON.stringify(d)); }); await p2.reload(); await p2.waitForSelector('#view-measure.active');
  await p2.click('#view-measure .seg-mode button[data-v=studio]'); await p2.waitForSelector('#view-st-today.active .st-side'); await he.tab('clients', 'clients'); await he.open('client', 'Dana');
  ok('studio draft: a style that cannot be drafted without a connection says so, and the page opens all the same', /Godet skirt.*It cannot be drafted now.*Connect to the internet/s.test(await he.text()) && !await p2.isVisible(`${V} .st-draft-cut`), await he.text());
  await closeContext(off);
}
