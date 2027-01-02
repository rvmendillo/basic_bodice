// Deleting, voiding and the Audit log in the browser (story 11.4; specs studio-data, studio-audit-log), in a made-up atelier
// that is at work: one record of every kind deleted and brought back, with the same lists, books and stock after it; what goes
// with a record, what the person chooses, what stands in the way; the log's page with its filters, and what an entry says.
// Two devices and the files on GitHub: studioSyncChecks in studio.mjs. Made-up business only (constitution VII).
import { readFileSync } from 'node:fs';
import { listen, hands } from './studio-hands.mjs';
import { fillStudio } from '../../scripts/studio-demo.mjs';

const V = '.view.active';
/** The atelier in figures, as the screens have them: how many of each kind, every entry of the books, and what is left of each batch. */
const figures = () => {
  const S = document.querySelector('.view.active .st-root').session, exact = (x) => `${x.n}/${x.d}`;
  return S.data().then((D) => JSON.stringify([
    ['client', 'measurement', 'design', 'supplier', 'material', 'order', 'fitting', 'qc', 'campaign', 'inquiry', 'post', 'stock', 'costing', 'quotation', 'version', 'payment', 'expense', 'payable', 'journal', 'setting', 'rate', 'recurring', 'reconcile'].map((t) => [t, D.live(t).length, D.all(t).length]),
    D.journal().map((e) => [e.id, e.date, e.lines.map((l) => [l.account, exact(l.debit), exact(l.credit)])]), [...D.state().batches.values()].map((b) => [b.id, exact(b.left)]), D.state().problems.length, [...D.owed()].map(([id, r]) => [id, exact(r.balance)])]));
};

export async function studioLogChecks({ b, devices, ok, axe, newPage, closeContext, smallTargets, URL0 }) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], acceptDownloads: true }); await ctx.addInitScript(listen);
  const pg = await newPage(ctx, 'studio log'), me = hands(pg, 'studio log');
  await pg.goto(URL0); await pg.waitForSelector('#mtable tr', { state: 'attached' });
  await pg.click('#view-measure .seg-mode button[data-v=studio]'); await pg.waitForSelector('#view-st-today.active .st-tiles');
  const id = await fillStudio(pg);
  /** Open page `page` on the tab that is on screen, from its list. */
  const open = async (page, args) => { await pg.evaluate(async ([p, a]) => { const S = document.querySelector('.view.active .st-root').session; await S.part(S.on.tab, S.shown.seg[S.on.tab]); await S.go(p, a); }, [page, args]); };
  const gone = (x) => pg.evaluate(async (i) => { const S = document.querySelector('.view.active .st-root').session, D = await S.data(); return !D.get(i) && !!D.kept(i); }, x);
  const words = async () => { const t = await pg.textContent(`${V} .st-body`); return /undefined|NaN|\[object|null/.exec(t)?.[0] ?? ''; };
  const drop = async (t = 'Deleted: ') => me.hear(() => pg.click(`${V} .st-delete-go`), t), undo = async () => me.hear(() => pg.click('#toast .toast-action'), 'back as it was.');

  // ---------- one record of every kind: deleted, and brought back as it was ----------
  const own = await pg.evaluate(async (o4) => {
    const S = document.querySelector('.view.active .st-root').session, st = S.store, rate = await st.create('rate', { name: 'Beading', rate: '400' }), method = await st.create('setting', { kind: 'method', name: 'PayPal' }), o = await st.get(o4);
    const qc = await st.create('qc', { order: o.number, orderId: o4, date: '2027-01-02', items: {}, notes: 'made-up', passed: true });
    const plan = await st.create('recurring', { category: 'internet', amount: '1299', method: 'gcash', memo: '', every: 'month', from: '2026-01-31', until: '' }), statement = await st.create('reconcile', { id: 'reconcile-1030-2026-01-31', account: 1030, to: '2026-01-31', end: '0', begin: '0', ticked: {}, on: 0, done: '2026-02-01' });
    await S.redraw(); const D = await S.data(), one = (t, f = () => true) => D.live(t).find(f).id;
    return { measurement: one('measurement'), sheet: one('costing', (c) => c.kind === 'sheet'), hours: one('costing', (c) => c.kind === 'labor'), fitting: one('fitting'), payment: one('payment'), expense: one('expense'), paid: one('payable', (p) => p.kind === 'pay'), entry: one('journal'), inquiry: one('inquiry'), post: one('post'), rate: rate.id, method: method.id, qc: qc.id, plan: plan.id, statement: statement.id };
  }, id.o4);
  const kinds = [['customer', id.bea, 'customer'], ['measurement', own.measurement, 'these measurements'], ['design', id.column, 'design'], ['vendor', id.notion, 'vendor'], ['material', id.zip, 'material'], ['order', id.o4, 'order'], ['fitting', own.fitting, 'fitting'], ['hours', own.hours, 'these hours'], ['costing', own.sheet, 'costing'], ['estimate', id.q1, 'estimate'],
    ['purchase on account', id.b5, 'purchase'], ['use', id.u9, 'this use of material'], ['payment', own.payment, 'payment'], ['expense', own.expense, 'expense'], ['bill', id.dye, 'this bill'], ['payment of a bill', own.paid, 'this payment'], ['entry of one\'s own', own.entry, 'this entry'], ['campaign', id.fair, 'campaign'], ['inquiry', own.inquiry, 'inquiry'], ['post', own.post, 'post'], ['activity', own.rate, 'this activity'], ['way to pay', own.method, 'this way to pay'], ['quality check', own.qc, 'quality check'], ['recurring expense', own.plan, 'recurring expense'], ['reconciliation', own.statement, 'reconciliation']];
  const wrong = [], before = await pg.evaluate(figures);
  for (const [kind, x, says] of kinds) {
    await open('delete', { id: x }); await me.on('delete'); const title = await pg.textContent(`${V} .st-h`), bad = [];
    if (!title.includes(says)) bad.push(`title "${title}"`); await drop(); if (!await gone(x)) bad.push('still there'); const after = await pg.evaluate(figures); if (after === before) bad.push('nothing changed'); const odd = await words(); if (odd) bad.push(`says ${odd}`);
    await undo(); if (await pg.evaluate(figures) !== before) bad.push('not as it was'); if (bad.length) wrong.push(`${kind}: ${bad.join(', ')}`);
  }
  ok(`studio delete: one record of each of ${kinds.length} kinds is gone at once, and Undo brings it back as it was: lists, books, stock and balances`, wrong.length === 0, wrong.join(' | '));

  // ---------- what goes with it, and what the person chooses ----------
  await me.list('orders'); await me.open('order', 'Ivory column gown'); await me.open('delete'); const said = await me.text(); await axe(pg, 'studio, delete an order'); const small = await pg.evaluate(smallTargets); ok('studio: tap targets >= 44px, delete', small.length === 0, small.join(' '));
  ok('studio delete: an order says what goes with it, and when to cancel it instead', ['2 payments, ₱24,142.50', '2 fittings', 'Hours, logged 6 times', 'The estimate stays.', '“Cancel this order” instead'].every((t) => said.includes(t)), said);
  await me.fill({ why: 'A test order, made-up' }); await drop('Deleted: Ivory column gown, Mara Halimbawa.'); await me.on(''); const left = await pg.evaluate(async (o) => { const D = await document.querySelector('.view.active .st-root').session.data(); return ['payment', 'fitting', 'qc', 'stock', 'costing'].map((t) => D.all(t).filter((x) => D.idOf(x) === o).length).join(); }, id.o1);
  ok('studio delete: nothing of the order is left in any list, and one is back at the list', left === '0,0,0,0,0' && !(await me.text('.st-side')).includes('Ivory column gown')); await undo();
  await me.list('clients'); await me.open('client', 'Mara'); await me.open('delete'); ok('studio delete: a client\'s designs, quotations and orders go only when one says so', await pg.$$eval(`${V} .st-main input[type=checkbox]`, (l) => l.length >= 3 && l.every((x) => !x.checked)));
  await drop('Deleted: Mara Halimbawa.'); await me.on(''); const without = [];
  for (const [page, x] of [['order', id.o1], ['order-about', id.o1], ['order-measures', id.o1], ['order-write', id.o1], ['order-pay', id.o1], ['order-edit', id.o1], ['quote', id.q1], ['quote-edit', id.q1], ['design', id.column], ['design-edit', id.column]]) {
    await open(page, { id: x }); await me.on(page); const odd = await words(); if (odd) without.push(`${page} says ${odd}`);
    for (const k of await pg.$$eval(`${V} .st-main [data-k^="to:"]`, (l) => l.map((e) => e.dataset.k))) { // no row leads nowhere
      const opens = await pg.evaluate(async (y) => { // the row's button is busy until what it opens is drawn
        const S = document.querySelector('.view.active .st-root').session, n = S.under().length, row = document.querySelector(`.view.active .st-main [data-k="${CSS.escape(y)}"]`);
        row.click(); while (row.hasAttribute('aria-busy')) await new Promise((r) => { setTimeout(r, 10); });
        return S.under().length > n;
      }, k);
      if (opens) await me.back(page); else without.push(`${page}: ${k} opens nothing`);
    }
  }
  ok('studio delete: what is kept of a deleted client still opens, whole, and no row in it leads nowhere', without.length === 0, without.join(' | ')); await me.list('clients');
  await me.open('client', 'Tala'); await me.open('delete'); await pg.evaluate(() => document.querySelectorAll('.view.active .st-main input[type=checkbox]').forEach((x) => { x.checked = true; })); await drop(); const all = await pg.evaluate(async (c) => { const D = await document.querySelector('.view.active .st-root').session.data(); return ['measurement', 'design', 'quotation', 'order'].map((t) => D.all(t).filter((x) => x.client === c).length).join(); }, id.tala);
  ok('studio delete: with everything of theirs', all === '0,0,0,0', all); await undo();

  // ---------- what stands in the way ----------
  await me.list('materials'); await open('delete', { id: id.b1 }); await me.on('delete'); ok('studio delete: a purchase whose cloth was used says so, and leads to what needs it', (await me.text()).includes('has been used since') && !(await pg.$(`${V} .st-delete-go`)));
  await me.press('.st-main .st-move', 'Used'); await me.on('move'); await pg.click(`${V} .st-undo summary`); await me.fill({ why: 'made-up' }); await me.save('Void: this use of material no longer counts'); await me.back('delete'); await drop(); await undo();
  await open('delete', { id: id.o3 }); await pg.evaluate(async (o) => { const S = document.querySelector('.view.active .st-root').session; await S.whole.create('payment', { order: 'x', orderId: o, amount: '100', method: 'cash', date: '2027-01-02' }); S.renew(); }, id.o3); await me.refused('Something was recorded for it meanwhile', 'why'); ok('studio delete: what was recorded meanwhile is not deleted unseen', !(await gone(id.o3))); await me.back('');

  // ---------- the log ----------
  await me.list('reports'); await me.open('audit'); const top = await pg.$$eval(`${V} .st-log .st-row-t`, (l) => l.slice(0, 4).map((x) => x.textContent)); await pg.waitForSelector(`${V} .st-log-state`); const whole = await pg.textContent(`${V} .st-log-state`);
  ok('studio log: the newest first, each with what was done to what; and it says that it is whole', top[0].startsWith('Added payment: ₱100.00') && /^Brought back after deleting purchase/.test(top[1]) && /^Deleted purchase/.test(top[2]) && /^Complete: \d+ entries from 1 device, none missing and none changed/.test(whole), `${top.join(' | ')} | ${whole}`); await axe(pg, 'studio, the audit log'); const tiny = await pg.evaluate(smallTargets); ok('studio: tap targets >= 44px, the audit log', tiny.length === 0, tiny.join(' '));
  await me.fill({ what: 'clients', done: 'delete' }); const clients = await pg.$$eval(`${V} .st-log .st-row-t`, (l) => l.map((x) => x.textContent)); await me.fill({ what: '', done: '' }); await pg.fill(`${V} .st-find`, 'recorded twice'); const found = await pg.$$eval(`${V} .st-log .st-row-t`, (l) => l.map((x) => x.textContent)); await pg.fill(`${V} .st-find`, 'no such words'); const none = await me.text('.st-log-list'); await pg.fill(`${V} .st-find`, '');
  ok('studio log: by kind and action, and by words', clients.length >= 3 && clients.every((t) => /^Deleted (customer|measurements)/.test(t)) && found.join() === 'Deleted expense: ₱240.00, Transportation, Delivery' && none.includes('Nothing like that in the log.'), `${clients.join(' | ')} || ${found.join(' | ')}`);
  await me.fill({ span: 'last-year' }); const old = await pg.$$(`${V} .st-log`); await me.fill({ span: 'day' }); const now = await pg.$$(`${V} .st-log`); await me.press('.st-show-more'); ok('studio log: by period, thirty at a time', old.length === 0 && now.length === 30 && (await pg.$$(`${V} .st-log`)).length === 60, `${old.length} ${now.length}`);
  await pg.fill(`${V} .st-find`, 'tala 0022'); await me.press('.st-log', 'Changed customer: Tala'); await me.on('audit-entry'); const entry = await me.text(); ok('studio log: an entry has what was there before and after, and opens the record', entry.includes('was 0900 000 0002') && entry.includes('0900 000 0022') && entry.includes('this device')); await me.press('.st-log-open'); await me.on('client', 'Tala'); await me.back('audit-entry'); await me.back('audit'); ok('studio log: the search is still there after Back', (await pg.inputValue(`${V} .st-find`)) === 'tala 0022'); await pg.fill(`${V} .st-find`, '');

  // ---------- brought back from the log, days later ----------
  await me.back(''); await open('delete', { id: id.o1 }); await me.fill({ why: 'made-up' }); await drop(); await me.find('deleted records'); await me.press('.st-place', 'Deleted records'); await me.on('audit', 'Deleted records'); await me.press('.st-log', 'Deleted order: Ivory column gown'); await me.on('audit-entry'); const group = await me.text();
  ok('studio log: a deleted order has its reason, and what was deleted with it', group.includes('made-up') && group.includes('Together with it') && group.includes('Deleted payment')); await me.tap(`${V} .st-log-back`, 'back as it was.'); const back = await pg.evaluate(async (o) => { const D = await document.querySelector('.view.active .st-root').session.data(); return [!!D.get(o), D.of('payment', o).length, D.of('fitting', o).length].join(); }, id.o1); ok('studio log: brought back with all that went with it', back === 'true,2,2' && !(await pg.$(`${V} .st-log-back`)), back);

  // ---------- a receipt goes with its purchase, or alone ----------
  const doc = await pg.evaluate(async (e) => {
    const S = document.querySelector('.view.active .st-root').session, { batch } = await S.store.get(e), name = 'receipt.pdf', mime = 'application/pdf';
    const d = await S.store.create('document', { of: batch, name, mime, url: 'data:application/pdf;base64,JVBERi0xLjQgbWFkZS11cA==' }); await S.store.save('batch', batch, { [`doc:${d.id}`]: { name, mime } }); await S.redraw(); return { id: d.id, batch };
  }, id.b5), there = () => pg.evaluate((x) => document.querySelector('.view.active .st-root').session.store.get(x).then((r) => !!r && !(r.archived && r.deleted)), doc.id);
  await open('delete', { id: id.b5 }); const takes = await me.text(); await drop(); const went = !(await there()); await undo(); ok('studio delete: the receipt of a purchase goes with it, and comes back with it', takes.includes('1 receipt') && went && await there(), takes);
  await open('batch', { id: doc.batch }); const asked = me.answer(true); await me.tap('.st-receipt-away', 'Receipt deleted.'); ok('studio stock: a receipt can be deleted by itself', asked.join() === 'Delete receipt.pdf?' && !(await there()) && !(await pg.$(`${V} .st-receipt`)), asked.join());

  // ---------- one version of a quotation ----------
  const quote = async (price) => { await open('quote', { id: id.q6 }); await me.open('quote-edit'); await me.fill({ price }); await me.save('Saved as TDR-'); await me.on('quote'); return (await pg.textContent(`${V} .st-h-sub`)).split(' · ').at(-1); };
  await me.list('estimates'); const first = await quote('12000'); await me.open('delete', 'Delete this version'); const keeps = await me.text(); await drop(); await me.on('quote'); const shows = await me.text('.st-h-sub'), alone = await pg.$(`${V} .st-quote-v`);
  ok('studio delete: one version of a quotation; the page then shows the newest that is left', /-r1$/.test(first) && keeps.includes('The other versions stay.') && !/-r\d/.test(shows) && !alone, `${first} ${keeps} ${shows}`); await undo(); await me.shows('-r1', '.st-h-sub');
  await open('delete', { id: await pg.evaluate((q) => document.querySelector('.view.active .st-root').session.data().then((D) => D.live('version').find((v) => v.quotation === q && v.number).id), id.q6) }); await drop(); const second = await quote('12500');
  ok('studio quotation: the number of a deleted version is not given again', second === first.replace('-r1', '-r2'), `${first} ${second}`);
  await me.tap(`${V} .st-quote-sent`, 'sent.'); await me.tap(`${V} .st-quote-approve`, 'approved.'); await pg.click(`${V} .st-quote-order`); await me.on('order'); await open('quote', { id: id.q6 }); await me.open('delete', 'Delete this version'); const stop = await me.text();
  ok('studio delete: a version an order was made from says so, and stays', /Order ORD-\S+ was made from it\. Delete the order first\./.test(stop) && !(await pg.$(`${V} .st-delete-go`)), stop);
  await open('quote', { id: id.q1 }); await pg.evaluate(() => document.addEventListener('click', (e) => { if (e.target.closest('.st-mail')) e.preventDefault(); }, { once: true })); await pg.click(`${V} .st-mail`); // no mail program here
  let mailed = false; for (let i = 0; i < 50 && !mailed; i++) { mailed = await pg.evaluate(() => document.querySelector('.view.active .st-root').session.whole.history().then((l) => l.some((x) => x.action === 'mail'))); if (!mailed) await pg.waitForTimeout(100); } ok('studio log: a quotation written to the client by e-mail is in it', mailed);

  // ---------- a void bill stays in its list ----------
  await me.list('bills'); await open('bill-new', {}); await me.fill({ supplier: 'Made-up Repairs', amount: '450', ref: 'MR-1' }); await me.save('Bill of ₱450.00 from Made-up Repairs'); await open('bills', {}); await me.press('.st-ap', 'Made-up Repairs'); await me.on('bill'); await pg.click(`${V} .st-undo summary`); await me.fill({ why: 'made-up' }); await me.save('Void: '); await open('bills', {});
  const bill = await pg.textContent(`${V} .st-ap.st-void`); ok('studio money: a void bill stays in the list, at ₱0.00; its page says what it was', bill.includes('Made-up Repairs') && bill.includes('MR-1') && bill.includes('Void') && bill.includes('₱0.00'), bill); await me.press('.st-ap.st-void', 'Made-up Repairs'); await me.on('bill'); await me.shows('It was₱450.00'); await me.back('bills'); await me.back('');

  // ---------- documents, exports and messages are in it too ----------
  await open('quote', { id: id.q1 }); await me.file('.st-quote-pdf'); await open('export', {}); await pg.selectOption(`${V} [name=table]`, 'audit'); let csv; await me.hear(async () => { csv = await me.file('.st-export-table'); }, 'saved. It is not encrypted'); await open('audit', {}); const last = await pg.$$eval(`${V} .st-log .st-row-t`, (l) => l.slice(0, 3).map((x) => x.textContent)); const table = readFileSync(csv.path, 'utf8');
  ok('studio log: a document made and an export are in it, and it can be exported itself', last[0].startsWith('Exported tdr-audit-') && last[1].startsWith('Made the PDF of estimate: TDR-') && table.includes('before and after') && /Changed,client,Tala Kathang-Isip,Phone: 0900 000 0002 → 0900 000 0022/.test(table), `${last.join(' | ')} ${table.slice(0, 300)}`);

  // ---------- an entry changed outside the app, and one taken away ----------
  await open('audit', {}); await me.shows('Complete: ', '.st-log-state');
  const put = (how) => pg.evaluate(async (x) => { const { whole, device } = document.querySelector('.view.active .st-root').session, all = await whole.backend.entries(device), end = all.at(-1); if (x === 'changed') await whole.backend.keep([{ ...all[4], ct: all[5].ct }]); else await whole.backend.rechain(device, end, all[2].n, all.slice(3)); }, how);
  await put('changed'); await open('audit', {}); await me.shows('changed outside the app', '.st-log-state'); const altered = await pg.textContent(`${V} .st-log-state`), red = await pg.$eval(`${V} .st-log-state`, (x) => x.classList.contains('st-wrong')); await put('missing'); await open('audit', {}); await me.shows('is missing', '.st-log-state'); const short = await pg.textContent(`${V} .st-log-state`);
  ok('studio log: an entry changed outside the app, or taken away, is said in red, with the device it is from', /Entry 5 of this device was changed outside the app\./.test(altered) && red && short.startsWith('1 entry of this device is missing.'), `${altered} | ${short}`);
  await closeContext(ctx);
}
