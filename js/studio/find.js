// Finding one's way (story 11.2, 11.7; spec studio-screens): whom each page is for, the Studio's places under the words people use,
// what each record is found by, and what can be added, for what is open first. The owner and accounting have the places, the words
// and the order of QuickBooks Online, and find each thing by both words. Pure: the screens are in find-ui.js.
import { ROLES, can, keepsBooks } from './roles.js';
import { inTerms, termsFor } from './terms.js';

/** Who may open each page: those whose role may open that part (roles.js `may`), the owner ('manage'), or everyone (''). */
const FOR = Object.freeze({
  '': ['find', 'add', 'settings', 'delete', 'organization', 'org-join', 'org-start', 'org-share', 'org-clients'],
  clients: ['client-list', 'client-new', 'client-edit', 'client', 'measures'],
  designs: ['design-list', 'design-new', 'design-edit', 'design'],
  orders: ['order-list', 'plan', 'order', 'order-about', 'order-measures', 'order-edit', 'order-fittings', 'fitting', 'fitting-new', 'fitting-edit', 'order-qc', 'order-write'],
  costing: ['sheet-list', 'sheet', 'material-list', 'supplier-list', 'low-list', 'problems', 'material', 'material-new', 'material-edit', 'buy', 'use', 'remnant', 'waste', 'count', 'moves', 'move', 'batch', 'batch-edit', 'supplier', 'supplier-new', 'supplier-edit', 'prices',
    'quote-list', 'quote', 'quote-inside', 'quote-edit', 'order-pay', 'order-hours', 'hours-new', 'order-materials', 'order-cost', 'order-cancel', 'rates', 'rate', 'rate-new', 'pricing', 'methods', 'method-new'],
  money: ['invoices', 'payments', 'payment', 'payment-new', 'payment-edit', 'statement', 'expenses', 'expense', 'expense-new', 'expense-edit', 'bills', 'bill', 'bill-new', 'bill-pay', 'bill-paid', 'recurring', 'recurring-new', 'recurring-edit', 'recurring-due',
    'report', 'journal', 'accounts', 'account', 'entry', 'entry-new', 'own-money', 'reconcile', 'reconciled', 'closing', 'export', 'audit', 'audit-entry', 'growth', 'post', 'post-new', 'post-edit', 'inquiry', 'inquiry-new', 'inquiry-edit', 'campaign', 'campaign-new', 'campaign-edit'],
  manage: ['devices', 'people', 'backup', 'restore', 'stages', 'org-name'],
});
const WHO = new Map(Object.entries(FOR).flatMap(([who, pages]) => pages.map((p) => [p, who])));
/** Every page there is. */
export const PAGE_NAMES = Object.freeze([...WHO.keys()]);
/** Whether `role` may open page `page`. */
export const mayOpen = (role, page) => { const who = WHO.get(page); return who === '' || (who === 'manage' ? ROLES[role].manage : who !== undefined && can(role, who)); };

const frozen = (parts, item) => Object.freeze(parts.map(([part, all]) => Object.freeze([part, Object.freeze(all.map((x) => Object.freeze(item(...x))))])));
const SETTINGS = ['Settings', [['settings', 'Settings', 'options sync share devices role preferences'], ['rates', 'What an hour costs', 'labor rates wages activities'], ['pricing', 'How prices are worked out', 'markup overhead profit multipliers percent'], ['methods', 'Ways people pay', 'payment methods gcash bank card paypal'], ['stages', 'Production stages', 'steps orders'],
  ['organization', 'Organizations', 'id join start switch company team online sync share several'], ['devices', 'Devices in the organization', 'phones ipad studio approve join roles'], ['people', 'People on this phone', 'roles staff users'], ['backup', 'Save a backup', 'copy export file github upload face id passkey'], ['restore', 'Restore a backup', 'recover import file lost phone']]];
const placed = (page, title, words, args = {}) => ({ page, title, words, args });
/** The places: [part, [[page, name, other words for it, { id }]]]; those of an atelier, and those of QuickBooks Online. */
const PLACES = frozen([['Clients and designs', [['client-list', 'Clients', 'customers people contacts measurements'], ['design-list', 'Designs', 'sketches photos library drawings styles']]],
  ['Orders', [['order-list', 'Orders', 'production garments jobs work deliveries fittings stages'], ['plan', 'Fittings and deliveries', 'calendar appointments schedule late plan']]], SETTINGS], placed);
const BOOK_PLACES = frozen([
  ['Sales', [['invoices', 'Invoices', 'orders sales receivables owed balances unpaid debts'], ['invoices', 'Overdue invoices', 'late unpaid collect debts owed balances', { id: 'late' }], ['quote-list', 'Estimates', 'quotations quotes offers prices pdf documents'], ['quote-list', 'Waiting for approval', 'estimates quotations sent answer', { id: 'sent' }],
    ['client-list', 'Customers', 'clients people contacts measurements'], ['payments', 'Payments received', 'gcash maya cash deposits receipts'], ['statement', 'Statement of account', 'customer client owes balance document pdf']]],
  ['Expenses', [['expenses', 'Expenses', 'rent electricity water internet wages spending costs'], ['bills', 'Bills', 'supplier vendor payables you owe invoices accounts payable'], ['supplier-list', 'Vendors', 'suppliers shops stores bought from'], ['recurring', 'Recurring expenses', 'rent wages internet every month repeat planned'], ['prices', 'Compare vendors\' prices', 'suppliers cheapest']]],
  ['Reports', [['report', 'Profit and Loss', 'p&l income statement net sales', { id: 'income' }], ['report', 'Balance Sheet', 'assets liabilities equity', { id: 'balance' }], ['report', 'Cash Flow', 'money in out', { id: 'cash' }], ['report', 'A/R Aging', 'accounts receivable who owes late', { id: 'ar' }], ['report', 'A/P Aging', 'accounts payable you owe late', { id: 'ap' }],
    ['report', 'General Ledger', 'books accounts', { id: 'ledger' }], ['report', 'Trial Balance', 'debit credit', { id: 'trial' }], ['journal', 'Journal', 'entries bookkeeping debit credit'], ['accounts', 'Chart of Accounts', 'coa ledger register'], ['reconcile', 'Reconcile', 'bank statement gcash match'], ['closing', 'Close the books', 'month end year lock period'],
    ['own-money', 'Transfer, or your own money', 'capital owner drawings bank moved put in took out'], ['audit', 'Audit Log', 'history trail who changed deleted when log'], ['audit', 'Deleted records', 'bring back restore undo trash bin recover', { show: 'delete' }], ['export', 'Export for your accountant', 'csv excel spreadsheet zip json download tables'],
    ['report', 'By month', 'sales reports', { id: 'months' }], ['report', 'Profit by garment', 'margin', { id: 'profit' }], ['report', 'Best sellers', 'popular', { id: 'best' }], ['report', 'Expenses by category', 'spending', { id: 'spent' }], ['report', 'Most used materials', 'fabrics', { id: 'used' }], ['report', 'Inventory valuation', 'in stock at cost worth value', { id: 'stock' }], ['report', 'Production', 'days repeat customers clients delivered', { id: 'made' }]]],
  ['Atelier', [['order-list', 'Orders', 'production garments jobs work deliveries fittings stages'], ['plan', 'Fittings and deliveries', 'calendar appointments schedule late plan'], ['design-list', 'Designs', 'sketches photos library drawings styles'], ['sheet-list', 'Costings', 'cost calculator price margin profit'], ['material-list', 'Materials', 'fabrics stock inventory lace zippers beads batches'],
    ['low-list', 'Materials running low', 'reorder shortage restock buy'], ['growth', 'Posts, inquiries and campaigns', 'marketing growth facebook instagram tiktok calendar plan leads who asked bridal fair']]], SETTINGS], placed);
/** The places a role has: [[part, [{ page, title, words, args }]]]. */
export const placesFor = (role) => (keepsBooks(role) ? BOOK_PLACES : PLACES).map(([part, all]) => [part, all.filter((p) => mayOpen(role, p.page))]).filter(([, all]) => all.length);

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
  const t = termsFor(role);
  const kinds = KINDS.filter(([page]) => mayOpen(role, page)).map(([page, name, all, says, more]) => ({ page, name: inTerms(t, name), found: all(D).map((r) => ({ id: r.id, ...says(r, D), more: more(r, D) })).filter((x) => has(join(x.title, x.sub, x.more).toLowerCase(), words))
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

/** What can be added: [part, [[page, name, more under it, { id }]]]; for an atelier, and as the + New of QuickBooks Online has it. */
const added = (page, title, sub = '', args = {}) => ({ page, title, sub, args });
const MEASURED = ['measures', 'Measurements of a client', 'They are taken in the Dressmaker'], SKETCHED = ['design-new', 'A design', 'Sketches and photos, for a client or for later'];
const ADDS = frozen([['Clients and designs', [['client-new', 'A client'], MEASURED, SKETCHED]], ['Orders', [['fitting-new', 'A fitting'], ['order-qc', 'A quality check']]]], added);
const BOOK_ADDS = frozen([
  ['Customers', [['payment-new', 'Receive payment'], ['sheet', 'Estimate', 'Work out the price first, then quote it', { id: 'new' }], ['quote-list', 'Invoice', 'Make the order of an approved estimate', { id: 'approved' }], ['statement', 'Statement of account', 'What was agreed, paid and is still owed'], ['client-new', 'Customer']]],
  ['Vendors', [['expense-new', 'Expense'], ['bill-new', 'Bill', 'To pay later'], ['bill-pay', 'Pay a bill'], ['buy', 'Purchase of a material'], ['supplier-new', 'Vendor']]],
  ['Other', [['own-money', 'Transfer, or your own money'], ['entry-new', 'Journal entry'], ['recurring-new', 'Recurring expense']]],
  ['Atelier', [['fitting-new', 'A fitting'], ['hours-new', 'Hours worked'], ['use', 'Material used for an order'], ['material-new', 'A material', 'New, with its first purchase'], ['count', 'A count of what is left'], ['waste', 'Something wasted or damaged'], ['order-qc', 'A quality check'], ['measures', 'Measurements of a customer', 'They are taken in the Dressmaker'], ['design-new', 'A design', 'Sketches and photos']]],
  ['Growth', [['post-new', 'A post'], ['inquiry-new', 'Someone who asked'], ['campaign-new', 'A campaign']]]], added);
/** What a role can add, part by part. */
export const addsFor = (role) => (keepsBooks(role) ? BOOK_ADDS : ADDS).map(([part, all]) => [part, all.filter((a) => mayOpen(role, a.page))]).filter(([, all]) => all.length);

/** What is added to the record that is open, by its page: (the record) → [[page, name, args]]. */
const FOR_OPEN = Object.freeze({
  client: (c) => [['sheet', 'Estimate', { id: 'new', client: c.id }], ['statement', 'Statement of account', { id: c.id }], ['measures', 'Measurements', { id: c.id }], ['design-new', 'A design', { client: c.id }]],
  order: (o) => [['payment-new', 'Receive payment', { order: o.id }], ['fitting-new', 'A fitting', { id: o.id }], ['hours-new', 'Hours', { id: o.id }], ['use', 'A material used', { order: o.id }], ['order-qc', 'A quality check', { id: o.id }], ['expense-new', 'An expense for it', { order: o.id }], ...(o.client ? [['measures', `Measurements of ${o.clientName}`, { id: o.client }]] : [])],
  design: (d) => [['sheet', 'Work out its price', { id: 'new', design: d.id }]],
  material: (m) => [['buy', 'A purchase', { id: m.id }], ['use', 'Used for an order', { id: m.id }], ['count', 'A count of what is left', { id: m.id }], ['waste', 'Wasted or damaged', { id: m.id }]],
  bill: (b) => [['bill-pay', 'Pay this bill', { id: b.id }]],
  supplier: (s) => [['bill-new', 'Bill', { supplier: s.id }]],
  campaign: (c) => [['inquiry-new', 'Someone who asked', { campaign: c.id }], ['post-new', 'A post', { campaign: c.id }]],
});
/** The record a page is about: the page of the record itself (an order's fittings are about the order). */
const about = (page) => (['measures', 'statement'].includes(page) ? 'client' : /^order-(?!list)/.test(page) ? 'order' : page);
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
