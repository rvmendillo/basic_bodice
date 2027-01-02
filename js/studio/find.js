// Finding one's way (story 11.2; spec studio-screens): whom each page is for, the Studio's places under the words people use,
// what each record is found by, and what can be added, for what is open first. Pure: the screens are in find-ui.js.
import { ROLES, can } from './roles.js';

/** Who may open each page: those whose role has that tab ('costing' is every role that sees money), the owner ('manage'), or everyone (''). */
const FOR = Object.freeze({
  '': ['find', 'add', 'settings', 'delete'],
  clients: ['client-list', 'client-new', 'client-edit', 'client', 'measures', 'design-list', 'design-new', 'design-edit', 'design'],
  orders: ['order-list', 'order', 'order-about', 'order-measures', 'order-edit', 'order-fittings', 'fitting', 'fitting-new', 'fitting-edit', 'order-qc', 'order-write'],
  costing: ['sheet-list', 'sheet', 'material-list', 'supplier-list', 'low-list', 'material', 'material-new', 'material-edit', 'buy', 'use', 'remnant', 'waste', 'count', 'moves', 'move', 'batch', 'batch-edit', 'supplier', 'supplier-new', 'supplier-edit', 'prices',
    'quote-list', 'quote', 'quote-inside', 'quote-edit', 'order-pay', 'order-hours', 'hours-new', 'order-materials', 'order-cost', 'order-cancel', 'rates', 'rate', 'rate-new', 'pricing', 'methods', 'method-new'],
  money: ['owed-list', 'payments', 'payment', 'payment-new', 'payment-edit', 'expenses', 'expense', 'expense-new', 'expense-edit', 'bills', 'bill', 'bill-new', 'bill-pay', 'bill-paid', 'income', 'cash', 'balance', 'accounts', 'account', 'journal', 'entry', 'entry-new', 'own-money', 'export', 'audit', 'audit-entry',
    'growth', 'months', 'report', 'post', 'post-new', 'post-edit', 'inquiry', 'inquiry-new', 'inquiry-edit', 'campaign', 'campaign-new', 'campaign-edit'],
  manage: ['devices', 'people', 'backup', 'restore', 'stages'],
});
const WHO = new Map(Object.entries(FOR).flatMap(([who, pages]) => pages.map((p) => [p, who])));
/** Every page there is. */
export const PAGE_NAMES = Object.freeze([...WHO.keys()]);
/** Whether `role` may open page `page`. */
export const mayOpen = (role, page) => { const who = WHO.get(page); return who === '' || (who === 'manage' ? ROLES[role].manage : who !== undefined && can(role, who)); };

/** The places: [part, [[page, name, other words for it, { id }]]]. */
const PLACES = Object.freeze([
  ['Clients and designs', [['client-list', 'Clients', 'customers people contacts measurements'], ['design-list', 'Designs', 'sketches photos library drawings styles']]],
  ['Orders', [['order-list', 'Orders', 'production garments jobs work deliveries fittings stages'], ['quote-list', 'Quotations', 'quotes estimates offers prices pdf documents'], ['quote-list', 'Waiting for approval', 'quotations sent answer', { id: 'sent' }]]],
  ['Prices and materials', [['sheet-list', 'Costings', 'cost calculator price margin profit'], ['material-list', 'Materials', 'fabrics stock inventory lace zippers beads batches'], ['low-list', 'Materials running low', 'reorder shortage restock buy'], ['supplier-list', 'Suppliers', 'vendors shops stores bought from'], ['prices', 'Compare suppliers\' prices', 'cheapest']]],
  ['Money', [['owed-list', 'Owed to you', 'receivables balances unpaid debts deposits collect late'], ['payments', 'Payments received', 'gcash maya cash deposits receipts'], ['expenses', 'Expenses', 'rent electricity water internet wages spending costs'], ['bills', 'Supplier bills', 'payables you owe invoices accounts payable']]],
  ['Books', [['income', 'Income', 'profit loss statement net sales'], ['cash', 'Cash', 'cash flow money in out'], ['balance', 'Balance sheet', 'assets liabilities equity'], ['journal', 'Journal', 'entries bookkeeping debit credit'], ['accounts', 'Accounts, trial balance', 'ledger chart'], ['own-money', 'Money you put in, took out or moved', 'capital owner drawings transfer bank'], ['audit', 'Audit log', 'history trail who changed deleted when log'], ['audit', 'Deleted records', 'bring back restore undo trash bin recover', { show: 'delete' }], ['export', 'Export for your accountant', 'csv excel spreadsheet zip json download tables']]],
  ['Growth', [['months', 'By month', 'sales reports'], ['report', 'Profit by garment', 'reports margin', { id: 'profit' }], ['report', 'Best sellers', 'reports popular', { id: 'best' }], ['report', 'Most used materials', 'reports fabrics', { id: 'used' }], ['report', 'Expenses by category', 'reports spending', { id: 'spent' }], ['report', 'Production', 'reports days repeat clients delivered', { id: 'made' }], ['report', 'What is in stock, at cost', 'reports inventory valuation stock value worth', { id: 'stock' }],
    ['growth', 'Posts, inquiries and campaigns', 'marketing facebook instagram tiktok calendar plan leads who asked bridal fair']]],
  ['Settings', [['settings', 'Settings', 'options sync share devices role preferences'], ['rates', 'What an hour costs', 'labor rates wages activities'], ['pricing', 'How prices are worked out', 'markup overhead profit multipliers percent'], ['methods', 'Ways people pay', 'payment methods gcash bank card paypal'], ['stages', 'Production stages', 'steps orders'],
    ['devices', 'Devices in the Studio', 'phones ipad approve join roles'], ['people', 'People on this phone', 'roles staff users'], ['backup', 'Save a backup', 'copy export file'], ['restore', 'Restore a backup', 'recover import file lost phone']]],
].map(([part, all]) => Object.freeze([part, Object.freeze(all.map(([page, title, words, args = {}]) => Object.freeze({ page, title, words, args })))])));
/** The places a role has: [[part, [{ page, title, words, args }]]]. */
export const placesFor = (role) => PLACES.map(([part, all]) => [part, all.filter((p) => mayOpen(role, p.page))]).filter(([, all]) => all.length);

const join = (...parts) => parts.flat().filter(Boolean).join(' ');
/**
 * What can be found: [page, the kind (many), the records, what one says ({ title, sub }), what else it is found by]. A
 * client's own words, a garment's, a number: any of them.
 */
const KINDS = Object.freeze([
  ['client', 'Clients', (D) => D.live('client'), (c) => ({ title: c.name, sub: c.phone || c.email }), (c) => join(c.phone, String(c.phone ?? '').replace(/\D/g, ''), c.email, c.address, c.dates, c.colours, c.prefs, c.notes)],
  ['order', 'Orders', (D) => D.orders(), (o) => ({ title: o.garment, sub: `${o.clientName} · ${o.stage}` }), (o) => join(o.number, o.assigned ?? [], o.construction, o.refs)],
  ['quote', 'Quotations', (D) => D.live('quotation'), (q, D) => { const v = D.versions(q).at(-1); return { title: v.garment?.name ?? 'Custom garment', sub: `${v.clientName ?? q.clientName} · ${v.number}` }; }, (q, D) => join(q.number, D.versions(q).map((v) => [v.number, v.garment?.fabric, v.garment?.silhouette, v.garment?.details]).flat())],
  ['design', 'Designs', (D) => D.live('design'), (d, D) => ({ title: d.name, sub: join(d.category, D.get(d.client) ? `· ${D.get(d.client).name}` : '') }), (d) => join(d.silhouette, d.neckline, d.sleeves, d.skirt, d.fabrics, d.colours, d.embellishment, d.description, d.construction, d.notes)],
  ['material', 'Materials', (D) => D.live('material'), (m) => ({ title: `${m.name}${m.colour ? `, ${m.colour}` : ''}`, sub: m.category }), (m) => join(m.description, m.supplier, m.notes)],
  ['supplier', 'Suppliers', (D) => D.live('supplier'), (s) => ({ title: s.name, sub: s.supplies }), (s) => join(s.contact, s.address, s.notes, s.aka ?? [])],
  ['sheet', 'Costings', (D) => D.live('costing').filter((c) => c.kind === 'sheet'), (c, D) => ({ title: c.name, sub: D.get(c.client)?.name ?? '' }), (c) => join(c.notes)],
  ['inquiry', 'Who asked', (D) => D.live('inquiry'), (i) => ({ title: i.name, sub: i.message }), (i) => join(i.contact)],
  ['campaign', 'Campaigns', (D) => D.live('campaign'), (c) => ({ title: c.name, sub: c.channel }), (c) => join(c.notes)],
]);
const wordsOf = (text) => text.toLowerCase().split(/\s+/).filter(Boolean), has = (hay, words) => words.every((w) => hay.includes(w));
/** Whether a name begins with what was typed, or one of its words does: those come first. */
const near = (title, words) => { const t = title.toLowerCase(); return t.startsWith(words.join(' ')) ? 0 : t.split(/[\s,]+/).some((x) => words.some((w) => x.startsWith(w))) ? 1 : 2; };
/**
 * What `text` finds for `role`: { places: [{ page, title, args }], kinds: [{ page, name, found: [{ id, title, sub }] }] }. Every
 * word typed must be known of a thing. Nothing typed finds nothing.
 */
export function find(D, role, text) {
  const words = wordsOf(text), places = [];
  if (!words.length) return { places, kinds: [] };
  for (const [part, all] of placesFor(role)) for (const p of all) if (has(join(p.title, p.words, part).toLowerCase(), words)) places.push(p);
  const kinds = KINDS.filter(([page]) => mayOpen(role, page)).map(([page, name, all, says, more]) => ({ page, name, found: all(D).map((r) => ({ id: r.id, ...says(r, D), more: more(r, D) })).filter((x) => has(join(x.title, x.sub, x.more).toLowerCase(), words))
    .map(({ id, title, sub }) => ({ id, title, sub: sub ?? '' })).sort((a, b) => near(a.title, words) - near(b.title, words) || a.title.localeCompare(b.title)) })).filter((k) => k.found.length);
  return { places: places.sort((a, b) => near(a.title, words) - near(b.title, words)), kinds };
}
/** One record as Find shows it, by the page that opens it: { page, id, title, sub }, or null when it is gone, or not for this role. */
export function named(D, role, page, id) {
  const kind = KINDS.find(([p]) => p === page), r = kind && mayOpen(role, page) ? D.get(id) : null;
  return r && !r.archived ? { page, id, sub: '', ...kind[3](r, D) } : null;
}
/** Whether a page is one that Find remembers as opened. */
export const remembered = (page, id) => !!id && id !== 'new' && KINDS.some(([p]) => p === page);

/** What can be added: [part, [[page, name, more under it, { id }]]]. */
const ADDS = Object.freeze([
  ['Clients and designs', [['client-new', 'A client'], ['measures', 'Measurements of a client', 'They are taken in the Dressmaker'], ['design-new', 'A design', 'Sketches and photos, for a client or for later']]],
  ['Prices and materials', [['sheet', 'A costing or a quotation', 'Work out the price first, then quote it', { id: 'new' }], ['material-new', 'A material', 'New, with its first purchase'], ['buy', 'A purchase', 'More of a material you have'], ['use', 'Material used for an order'], ['count', 'A count of what is left'], ['waste', 'Something wasted or damaged'], ['supplier-new', 'A supplier']]],
  ['Orders', [['quote-list', 'An order', 'Open the quotation the client approved', {}], ['fitting-new', 'A fitting'], ['order-qc', 'A quality check'], ['hours-new', 'Hours worked']]],
  ['Money', [['payment-new', 'Receive payment'], ['expense-new', 'An expense'], ['bill-new', 'A supplier\'s bill, to pay later'], ['bill-pay', 'A payment to a supplier'], ['own-money', 'Money you put in, took out or moved'], ['entry-new', 'Another journal entry']]],
  ['Growth', [['post-new', 'A post'], ['inquiry-new', 'Someone who asked'], ['campaign-new', 'A campaign']]],
].map(([part, all]) => Object.freeze([part, Object.freeze(all.map(([page, title, sub = '', args = {}]) => Object.freeze({ page, title, sub, args })))])));
/** What a role can add, part by part. */
export const addsFor = (role) => ADDS.map(([part, all]) => [part, all.filter((a) => mayOpen(role, a.page))]).filter(([, all]) => all.length);

/** What is added to the record that is open, by its page: (the record) → [[page, name, args]]. */
const FOR_OPEN = Object.freeze({
  client: (c) => [['measures', 'Measurements', { id: c.id }], ['sheet', 'Work out a price', { id: 'new', client: c.id }], ['design-new', 'A design', { client: c.id }]],
  order: (o) => [['payment-new', 'A payment', { order: o.id }], ['fitting-new', 'A fitting', { id: o.id }], ['hours-new', 'Hours', { id: o.id }], ['use', 'A material used', { order: o.id }], ['order-qc', 'A quality check', { id: o.id }], ['expense-new', 'An expense for it', { order: o.id }], ...(o.client ? [['measures', `Measurements of ${o.clientName}`, { id: o.client }]] : [])],
  design: (d) => [['sheet', 'Work out its price', { id: 'new', design: d.id }]],
  material: (m) => [['buy', 'A purchase', { id: m.id }], ['use', 'Used for an order', { id: m.id }], ['count', 'A count of what is left', { id: m.id }], ['waste', 'Wasted or damaged', { id: m.id }]],
  bill: (b) => [['bill-pay', 'A payment', { id: b.id }]],
  campaign: (c) => [['inquiry-new', 'Someone who asked', { campaign: c.id }], ['post-new', 'A post', { campaign: c.id }]],
});
/** The record a page is about: the page of the record itself (an order's fittings are about the order). */
const about = (page) => (['measures'].includes(page) ? 'client' : /^order-(?!list)/.test(page) ? 'order' : page);
/** What can be added to what is open: { title, adds: [{ page, title, args }] } for the nearest of `under` (the pages open, the nearest first) that takes something, or null. */
export function addsHere(D, role, under) {
  for (const { page, id } of under) {
    const make = FOR_OPEN[about(page)], r = make && D.get(id);
    if (!r || r.archived) continue;
    const adds = make(r).filter(([p]) => mayOpen(role, p)).map(([p, title, args]) => ({ page: p, title, args }));
    if (adds.length) return { title: r.garment ? `${r.garment}, ${r.clientName}` : r.name ?? (r.supplier ? `Bill from ${r.supplier}` : 'This'), adds };
  }
  return null;
}
