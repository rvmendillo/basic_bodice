// A made-up atelier for looking at the Studio (constitution VII: demos use made-up businesses and clients only): clients,
// designs with drawn sketches, stock in batches, costings, quotations in every state, orders in every stage, money both ways
// and growth. Used by the screen audit, the walkthrough video and the browser tests; nothing here is in the app.
//   await fillStudio(page)   — in a page whose Studio layout is open (its first person is the owner)

/** Runs in the page. `day`: today there, YYYY-MM-DD. */
async function business(day) {
  const at = (p) => import(new URL(p, document.baseURI).href);
  const [V, { plusDays }, { photoField }] = await Promise.all([at('./js/studio/versions.js'), at('./js/day.js'), at('./js/studio/photos.js')]);
  const S = document.querySelector('.st-root').session ?? [...document.querySelectorAll('.st-root')].find((r) => r.session).session, st = S.store, ago = (n) => plusDays(day, -n), ahead = (n) => plusDays(day, n), id = {};
  const make = async (k, type, fields) => { const r = await st.create(type, fields); id[k] = r.id; return r; };

  // ---------- people ----------
  await make('mara', 'client', { name: 'Mara Halimbawa', phone: '0900 000 0001', email: 'mara@example.com', address: '1 Made-up Street, Quezon City', prefs: 'Clean lines, no lace', colours: 'Ivory, champagne', dates: 'Wedding February 14', notes: 'Left shoulder a little lower', created: ago(120) });
  await make('tala', 'client', { name: 'Tala Kathang-Isip', phone: '0900 000 0002', prefs: 'Structured bodices', colours: 'Emerald', created: ago(90) });
  await make('ligaya', 'client', { name: 'Ligaya Demo', phone: '0900 000 0003', email: 'ligaya@example.com', dates: 'Debut June 20', created: ago(60) });
  await make('bea', 'client', { name: 'Bea Paningin', email: 'bea@example.com', created: ago(45) });
  await make('isko', 'client', { name: 'Isko Sampol', phone: '0900 000 0005', prefs: 'Barong with modern cut', created: ago(30) });
  await make('old', 'client', { name: 'Former Client', created: ago(400) }); await st.archive(id.old);
  await make('set1', 'measurement', { client: id.mara, date: ago(118), unit: 'in', values: { bust: '71/2', waist: '29', hip: '39' } });
  await make('set2', 'measurement', { client: id.mara, date: ago(20), unit: 'in', values: { bust: '35', waist: '113/4', hip: '77/2', 'custom:Bicep': '43/4' } });
  await make('set3', 'measurement', { client: id.tala, date: ago(70), unit: 'cm', values: { bust: '86', waist: '68', hip: '94' } });
  await make('set4', 'measurement', { client: id.ligaya, date: ago(40), unit: 'in', values: { bust: '33', waist: '26', hip: '36' } });

  // ---------- designs, each with a drawn sketch ----------
  const sketch = (colour, w, h, dress) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#f7f3ec'; g.fillRect(0, 0, w, h); g.fillStyle = colour; g.strokeStyle = '#4a3f39'; g.lineWidth = w / 150; g.beginPath(); dress(g, w, h); g.closePath(); g.fill(); g.stroke(); return c.toDataURL('image/jpeg', 0.86); };
  const column = (g, w, h) => { g.moveTo(w * .38, h * .12); g.lineTo(w * .62, h * .12); g.quadraticCurveTo(w * .66, h * .25, w * .58, h * .36); g.quadraticCurveTo(w * .66, h * .5, w * .62, h * .94); g.lineTo(w * .38, h * .94); g.quadraticCurveTo(w * .34, h * .5, w * .42, h * .36); g.quadraticCurveTo(w * .34, h * .25, w * .38, h * .12); };
  const ball = (g, w, h) => { g.moveTo(w * .36, h * .16); g.quadraticCurveTo(w * .5, h * .22, w * .64, h * .16); g.lineTo(w * .57, h * .4); g.quadraticCurveTo(w * .92, h * .55, w * .94, h * .93); g.lineTo(w * .06, h * .93); g.quadraticCurveTo(w * .08, h * .55, w * .43, h * .4); };
  const design = async (k, fields, colour, shape) => {
    const url = sketch(colour, 600, 800, shape), f = await st.create('file', { kind: 'image', url, w: 600, h: 800 });
    await make(k, 'design', { date: ago(30), thumb: sketch(colour, 96, 128, shape), ...photoField(f.id, { w: 600, h: 800 }), ...fields });
  };
  await design('column', { name: 'Ivory column gown', category: 'Bridal and entourage', client: id.mara, fabrics: 'Duchess satin, silk lining', colours: 'Ivory', silhouette: 'Column', neckline: 'Straight, boned', sleeves: 'Detachable cape sleeves', skirt: 'Column with back slit', embellishment: 'Hand-sewn pearls at the waist', time: 'Eight weeks', description: 'Clean satin column with a cape for the ceremony.', construction: 'Boned inner corset, waist stay.' }, '#efe6d6', column);
  await design('ball', { name: 'Emerald ball gown', category: 'Evening gowns', client: id.tala, fabrics: 'Duchess satin, tulle', colours: 'Emerald', silhouette: 'Ball gown', neckline: 'Sweetheart', skirt: 'Full, six panels', time: 'Six weeks' }, '#2f7a5b', ball);
  await design('debut', { name: 'Blush debut gown', category: 'Evening gowns', client: id.ligaya, fabrics: 'Chiffon over lining', colours: 'Blush', silhouette: 'A-line' }, '#e9b7b0', ball);
  await design('barong', { name: 'Modern barong', category: 'Menswear', client: null, fabrics: 'Organza', colours: 'Natural' }, '#e8dcc0', column);

  // ---------- suppliers, materials, batches ----------
  await make('tela', 'supplier', { name: 'Tela House', contact: '0900 111 0001', address: 'Stall 5, Made-up Market', rating: 4, notes: 'Cuts to the inch' });
  await make('bead', 'supplier', { name: 'Bead Corner', contact: 'beads@example.com', address: 'Shop 12, Sample Arcade', rating: 5 });
  await make('notion', 'supplier', { name: 'Notion Supply', contact: '0900 111 0003' });
  const mat = (k, f) => make(k, 'material', { unitQty: '1', description: '', colour: '', notes: '', width: null, reorder: null, size: null, supplier: '', ...f });
  await mat('satin', { name: 'Duchess satin', category: 'Duchess satin', colour: 'Ivory', unit: 'yd', useUnit: 'in', width: '58', reorder: '3', supplier: 'Tela House' });
  await mat('emerald', { name: 'Duchess satin', category: 'Duchess satin', colour: 'Emerald', unit: 'yd', useUnit: 'in', width: '58', reorder: '2', supplier: 'Tela House' });
  await mat('chiffon', { name: 'Chiffon', category: 'Chiffon', colour: 'Blush', unit: 'yd', useUnit: 'in', width: '60', reorder: '4', supplier: 'Tela House' });
  await mat('lining', { name: 'Lining', category: 'Lining', colour: 'Ivory', unit: 'yd', useUnit: 'in', width: '45', supplier: 'Tela House' });
  await mat('zip', { name: 'Invisible zipper', category: 'Zipper', colour: 'Ivory', unit: 'piece', useUnit: 'in', size: '24', reorder: '5', supplier: 'Notion Supply' });
  await mat('pearls', { name: 'Glass pearls, 4 mm', category: 'Pearls', colour: 'Ivory', unit: 'g', unitQty: '100', useUnit: 'g', reorder: '1', supplier: 'Bead Corner' });
  await mat('bone', { name: 'Spiral steel boning', category: 'Boning', unit: 'm', useUnit: 'cm' });
  await st.save('setting', `mat-${id.pearls}`, { kind: 'material', material: id.pearls, markup: '25', price: null });
  const buy = (k, m, qty, price, date, supplier, o = {}) => make(k, 'stock', { kind: 'purchase', material: id[m], batch: `demo-${k}`, qty: String(qty), price: String(price), total: String(qty * price), at: date, method: 'cash', lot: '', location: '', supplier: { tela: 'Tela House', bead: 'Bead Corner', notion: 'Notion Supply' }[supplier], supplierId: id[supplier], ...o });
  await buy('b1', 'satin', 12, 420, ago(75), 'tela', { lot: 'S-114', location: 'Shelf 1' }); await buy('b2', 'satin', 8, 455, ago(18), 'tela', { lot: 'S-131', location: 'Shelf 1', method: 'gcash' });
  await buy('b3', 'emerald', 10, 430, ago(60), 'tela', { location: 'Shelf 2' }); await buy('b4', 'chiffon', 10, 250, ago(55), 'tela', { location: 'Shelf 3' });
  await buy('b5', 'chiffon', 6, 265, ago(6), 'tela', { method: 'account' }); await buy('b6', 'lining', 20, 95, ago(75), 'tela'); await buy('b7', 'zip', 8, 60, ago(50), 'notion');
  await buy('b8', 'pearls', 3, 180, ago(40), 'bead'); await buy('b9', 'bone', 15, 35, ago(80), 'notion');
  await make('billb5', 'payable', { kind: 'bill', stock: id.b5, supplier: 'Tela House', supplierId: id.tela, ref: 'INV-2231', owed: '1590', due: ahead(9), date: ago(6) });

  // ---------- quotations ----------
  const quotes = [];
  const quote = async (k, client, d, garment, price, date, inputs, change = {}) => {
    const c = await st.get(id[client]), q = await V.createQuote(st, quotes, { client: c, garment, price: { n: BigInt(price), d: 1n }, method: 'x2.5', inputs: { material: '5040', labor: '8550', hours: '34', overhead: '10', profit: '25', other: '0', ...inputs }, date, ...(d ? await V.fromDesign(st, await st.get(id[d])) : {}) });
    quotes.push(q); id[k] = q.id;
    const v = V.versionsOf(q, [])[0]; if (Object.keys(change).length) await V.saveVersion(st, q, v, change);
    return q;
  };
  const read = async (k) => { const rec = await st.get(id[k]); return { rec, vs: V.versionsOf(rec, (await st.list('version')).filter((v) => v.quotation === rec.id)) }; };
  const move = async (k, ...steps) => { for (const [status, date] of steps) { const { rec, vs } = await read(k); await V.mark(st, rec, vs.at(-1), status, date); } };
  await quote('q1', 'mara', 'column', 'Ivory column gown', 27171, ago(110), {}, { completion: 'ten weeks after the deposit', services: [{ name: 'Veil', amount: '1800' }] }); await move('q1', ['sent', ago(109)], ['approved', ago(105)]);
  await quote('q2', 'tala', 'ball', 'Emerald ball gown', 32400, ago(65), { material: '7100', labor: '9800', hours: '39' }); await move('q2', ['sent', ago(64)], ['approved', ago(60)]);
  await quote('q3', 'ligaya', 'debut', 'Blush debut gown', 18500, ago(38), { material: '3600', labor: '5900', hours: '24' }); await move('q3', ['sent', ago(37)], ['approved', ago(33)]);
  await quote('q4', 'mara', null, 'Rehearsal dinner dress', 12600, ago(28), { material: '2100', labor: '4200', hours: '17' }); await move('q4', ['sent', ago(27)], ['approved', ago(25)]);
  await quote('q5', 'isko', 'barong', 'Modern barong', 9800, ago(26), { material: '1500', labor: '3300', hours: '13' }); await move('q5', ['sent', ago(26)], ['approved', ago(24)]);
  await quote('q6', 'bea', null, 'Cocktail dress', 11200, ago(4), {}); await move('q6', ['sent', ago(3)]);
  await quote('q7', 'bea', null, 'Corset top', 7400, ago(40), {}); await move('q7', ['sent', ago(39)], ['declined', ago(30)]);
  await quote('q8', 'tala', null, 'Silk slip dress', 8900, ago(30), {}); await move('q8', ['sent', ago(29)]); // its validity is over
  await quote('q9', 'ligaya', 'debut', 'Bolero for the debut gown', 4300, ago(1), {});

  // ---------- orders, from every approved quotation ----------
  const order = async (k, q, stage, date, fields = {}, set = null) => { const { rec, vs } = await read(q); const o = await V.makeOrder(st, rec, vs.at(-1), { date, stage, measurement: set }); id[k] = o.id; if (Object.keys(fields).length) await st.update(o.id, fields); return o; };
  await order('o1', 'q1', 'Final fitting', ago(105), { due: ahead(6), assigned: ['Made-up Seamstress'], construction: 'Waist stay before the zipper.', refs: 'Cape photo from the client' }, id.set2);
  await order('o2', 'q2', 'Construction', ago(60), { due: ago(3), assigned: ['Made-up Seamstress', 'Made-up Assistant'] }, id.set3);
  await order('o3', 'q3', 'Fabric cutting', ago(33), { due: ahead(21) }, id.set4);
  await order('o4', 'q4', 'Delivered', ago(25), { due: ago(5), deliveredAt: ago(6) }, id.set2);
  await order('o5', 'q5', 'Quality inspection', ago(24), { due: ahead(2), assigned: ['Made-up Tailor'] });
  const num = async (o) => (await st.get(id[o])).number;
  const use = async (k, m, batch, qty, o, date, kind = 'withdrawal') => make(k, 'stock', { kind, material: id[m], batch: `demo-${batch}`, qty: String(qty), at: date, order: await num(o), orderId: id[o] });
  await use('u1', 'satin', 'b1', 6, 'o1', ago(80 - 10)); await use('u2', 'lining', 'b6', 5, 'o1', ago(70)); await use('u3', 'pearls', 'b8', '5/2', 'o1', ago(30)); await use('u4', 'emerald', 'b3', '17/2', 'o2', ago(50)); await use('u5', 'zip', 'b7', 1, 'o2', ago(20));
  await use('u6', 'chiffon', 'b4', 5, 'o4', ago(22)); await use('u7', 'lining', 'b6', 3, 'o4', ago(22)); await use('u8', 'chiffon', 'b4', '1/2', 'o4', ago(12), 'remnant'); await use('u9', 'bone', 'b9', 4, 'o1', ago(68)); await use('u10', 'zip', 'b7', 3, 'o1', ago(25));
  const work = async (o, activity, hours, rate, date) => st.create('costing', { kind: 'labor', order: await num(o), orderId: id[o], activity, hours: String(hours), rate: String(rate), date });
  for (const [a, hrs, r, n] of [['design', 2, 250, 104], ['pattern', 5, 300, 95], ['toile', 4, 250, 90], ['cutting', 3, 200, 70], ['construction', 14, 250, 55], ['finishing', 3, 200, 12]]) await work('o1', a, hrs, r, ago(n));
  await work('o2', 'pattern', 6, 300, ago(52)); await work('o2', 'construction', 9, 250, ago(15)); await work('o4', 'construction', 11, 250, ago(14)); await work('o4', 'finishing', 3, 200, ago(8)); await work('o5', 'construction', 8, 250, ago(7));
  await st.create('fitting', { orderId: id.o1, order: await num('o1'), client: id.mara, date: ago(45), notes: 'Toile a little wide at the waist', changes: 'Take in 1/2 inch at each side seam', next: ago(9), nextTime: '10:00' });
  await st.create('fitting', { orderId: id.o1, order: await num('o1'), client: id.mara, date: ago(9), notes: 'Good. Hem half an inch long', changes: 'Raise the hem', next: ahead(2), nextTime: '14:30' });
  await st.create('fitting', { orderId: id.o3, order: await num('o3'), client: id.ligaya, date: ago(12), notes: 'Toile approved', changes: '', next: day, nextTime: '16:00' });
  await st.create('qc', { orderId: id.o4, order: await num('o4'), date: ago(7), items: Object.fromEntries(['fit', 'seams', 'zipper', 'lining', 'hem', 'embellishment', 'finishing', 'pressing', 'appearance'].map((k) => [k, true])), notes: '', passed: true });

  // ---------- money ----------
  await st.create('journal', { date: ago(110), memo: 'Put in by the owner: Cash (to begin with)', lines: [{ account: 1000, debit: '60000' }, { account: 3000, credit: '60000' }] });
  const pay = async (o, amount, method, date, ref = '') => st.create('payment', { order: await num(o), orderId: id[o], amount: String(amount), method, ref, notes: '', date });
  await pay('o1', '28971/2', 'bank', ago(105), 'BT 1180'); await pay('o1', '28971/3', 'gcash', ago(9), 'GC 7781'); await pay('o2', 16200, 'gcash', ago(60), 'GC 5520'); await pay('o3', 9250, 'cash', ago(33)); await pay('o4', 6300, 'cash', ago(25)); await pay('o4', 6300, 'maya', ago(6)); await pay('o5', 4900, 'bank', ago(24));
  const spend = (category, amount, date, memo = '', o = null) => st.create('expense', { category, amount: String(amount), method: 'cash', memo, date, ...(o ? { orderId: id[o] } : {}) });
  for (const n of [0, 1, 2]) { const d = plusDays(`${day.slice(0, 7)}-02`, -30 * n); if (d <= day) { await spend('rent', 6000, d, 'Workroom'); await spend('electricity', 1850 - n * 120, d); await spend('internet', 1299, d); } }
  await spend('transportation', 240, ago(8), 'Delivery', 'o4'); await spend('maintenance', 650, ago(15), 'Needle bar of the sewing machine'); await spend('wages', 3500, ago(14), 'Made-up Assistant, two weeks');
  await make('dye', 'payable', { kind: 'bill', supplier: 'Dye Works', supplierId: null, ref: 'D-77', owed: '800', category: 'other', due: ago(4), date: ago(20) }); await st.create('payable', { kind: 'pay', bill: id.dye, amount: '300', method: 'cash', date: ago(10) });
  await st.create('costing', { kind: 'sheet', name: 'Bolero idea', client: id.ligaya, date: ago(2), notes: 'Ask about the lace first', settings: S.D?.pricing?.() ?? { materialMarkup: '15', overhead: '10', profit: '25', multipliers: ['2.5', '3'], overheadOnMultiplier: false }, other: '0', material: '500', laborCost: '1500', price: '5512/2', design: null, lines: [{ material: id.chiffon, qty: '72', unit: 'in', whole: false }], labor: [{ activity: 'construction', hours: '6', rate: '250' }] });

  // ---------- growth ----------
  await make('fair', 'campaign', { name: 'Bridal fair', channel: 'In person', notes: 'Ten percent off the veil', start: ago(50) }); await make('reel', 'campaign', { name: 'Fitting-day reels', channel: 'Instagram', notes: '', start: ago(25) });
  await st.create('inquiry', { name: 'Ana Tanong', contact: '0900 222 0001', message: 'Bridesmaids, five dresses', campaign: id.fair, status: 'new', date: ago(1) }); await st.create('inquiry', { name: 'Carlo Tanong', contact: 'carlo@example.com', message: 'Barong for a christening', campaign: id.reel, status: 'replied', date: ago(5) });
  await st.create('inquiry', { name: 'Ligaya Demo', contact: '0900 000 0003', message: 'Debut gown', campaign: id.fair, status: 'won', client: id.ligaya, date: ago(42) }); await st.create('inquiry', { name: 'Dina Tanong', contact: '', message: 'Asked the price only', campaign: null, status: 'lost', date: ago(20) });
  await st.create('post', { date: ahead(1), channel: 'Instagram', text: 'Hemming day: how a column gown gets its clean edge.', campaign: id.reel, status: 'ready' }); await st.create('post', { date: ahead(6), channel: 'Facebook', text: 'Three questions to ask before a debut gown fitting.', campaign: null, status: 'idea' }); await st.create('post', { date: ago(4), channel: 'Instagram', text: 'Emerald satin, first look.', campaign: id.reel, status: 'posted' });

  // ---------- what was put right: one expense recorded twice and deleted, one void, a client's number corrected ----------
  const twice = await st.create('expense', { category: 'transportation', amount: '240', method: 'cash', memo: 'Delivery', date: ago(8) }); await st.remove([twice.id], 'Recorded twice');
  const wrong = await st.create('expense', { category: 'packaging', amount: '180', method: 'gcash', memo: 'Garment bags', date: ago(11) }); await st.archive(wrong.id, { voided: { at: ago(10), why: 'The shop took them back' } });
  await st.update(id.tala, { phone: '0900 000 0022' }); Object.assign(id, { twice: twice.id, wrong: wrong.id });
  S.renew(); await S.redraw(); // each client has a profile in the Dressmaker now

  // ---------- in the Dressmaker on this phone: what is being drafted for them ----------
  const draft = async (k, what, m = {}) => { const name = (await st.get(id[k])).name, p = window.__bodice.data().profiles.find((x) => x.name === name); if (p) Object.assign(p, what, { m: { ...p.m, ...m }, client: { ...p.client, ...what.client } }); };
  const steps = (style, n) => Array.from({ length: n }, (_, i) => `${style}:${i + 1}`);
  await draft('mara', { style: 'bodice-princess-shoulder', done: steps('bodice-princess-shoulder', 6), client: { notes: 'Left shoulder a little lower. Likes a firm waist.' }, spec: { materials: '6 yd ivory duchess satin\n5 yd lining\nInvisible zipper, 22 in\nBoning, 4 yd' } });
  await draft('tala', { garment: 'skirt', style: 'skirt-ball', done: [] }, { floorLength: 41.5, ballGore: 11 });
  await st.update(id.bea, { fitting: ahead(4) }); await st.update(id.isko, { fitting: ahead(1) });
  S.renew(); await S.redraw();
  return id;
}

/** Fill the Studio open in `page` with the made-up atelier; returns the ids of its records by their short names. */
export async function fillStudio(page, day = null) {
  return page.evaluate(business, day ?? await page.evaluate(() => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); }));
}
