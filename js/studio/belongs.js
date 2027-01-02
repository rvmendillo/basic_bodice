// What belongs to a record (story 11.4; spec studio-data): what goes with it when it is deleted, what the person chooses
// about, what stays, and what stands in the way. Pure: it reads `D` (records.js), and the deleting is in delete-ui.js.
import { fromJSON, php, sum } from './money.js';
import { mayOpen } from './find.js';
import { photosOf } from './photos.js';
import { neededBy } from './inventory.js';
import { finished } from './reconcile.js';
import { shortDay } from '../day.js';
import { titleOf } from './words.js';

/** The page on which a record of each type is changed: whoever may open it may delete such a record. Measurements go with a client, so both are for those who work with them. */
const CHANGED_ON = Object.freeze({
  client: 'design-edit', measurement: 'design-edit', design: 'design-edit', fitting: 'fitting-edit', qc: 'order-qc', order: 'order-cancel', quotation: 'quote-edit', version: 'quote-edit', costing: 'sheet', rate: 'rate', setting: 'methods',
  material: 'material-edit', supplier: 'supplier-edit', stock: 'count', payment: 'payment-edit', expense: 'expense-edit', payable: 'bill-new', journal: 'entry-new', campaign: 'campaign-edit', inquiry: 'inquiry-edit', post: 'post-edit', recurring: 'recurring-edit', reconcile: 'reconcile',
});
export const mayDelete = (role, r) => !!CHANGED_ON[r.type] && mayOpen(role, CHANGED_ON[r.type]);

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`, ids = (list) => list.map((r) => r.id), money = (list, k = 'amount') => php(sum(list.map((r) => fromJSON(r[k] ?? '0'))));
/** The photo records of `list` that no quotation shows as well. */
const photos = (D, list) => { const used = new Set([...D.all('version'), ...D.all('quotation').flatMap((q) => q.versions ?? [])].map((v) => v.image?.file)); return list.flatMap(photosOf).map((p) => p.file).filter((f) => f && !used.has(f)); };
const receipts = (batch) => Object.keys(batch ?? {}).filter((k) => k.startsWith('doc:') && batch[k]).map((k) => k.slice(4));
/** Payments of the bills `bills`. */
const paid = (D, bills) => { const of = new Set(ids(bills)); return D.all('payable').filter((p) => p.kind === 'pay' && of.has(p.bill)); };

/** An order with all that was recorded for it: [[how many of what, ids]]. */
function ofOrder(D, id) {
  const mine = (t) => D.all(t).filter((x) => D.idOf(x) === id), cost = mine('costing'), fits = mine('fitting'), checks = mine('qc'), pays = mine('payment'), hours = cost.filter((c) => c.kind === 'labor'), moves = mine('stock').filter((e) => e.kind !== 'purchase');
  return [[pays.length && `${count(pays.length, 'payment')}, ${money(pays.filter((p) => !p.archived))}`, ids(pays)], [count(fits.length, 'fitting'), ids(fits)], [count(checks.length, 'quality check'), ids(checks)], [`Hours, logged ${count(hours.length, 'time')}`, ids(hours)], [count(moves.length, 'material used or put back', 'materials used or put back'), ids(moves)],
    ['', [...ids(cost.filter((c) => c.kind === 'order')), ...ids(D.all('journal').filter((j) => j.kept === id)), ...photos(D, [...fits, ...checks])]]];
}
const ofQuotation = (D, q) => { const own = D.all('version').filter((v) => v.quotation === q.id); return [[count(D.versions(q).length, 'version'), ids(own)]]; };
/** Purchases with their bills, what was paid on those, their batches and receipts. */
function ofPurchases(D, list) {
  const of = new Set(ids(list)), bills = D.all('payable').filter((b) => b.kind === 'bill' && of.has(b.stock)), pays = paid(D, bills), batches = list.map((e) => D.kept(e.batch)).filter(Boolean);
  return [[bills.length && `${count(bills.length, 'bill')}, ${money(bills.filter((b) => !b.archived), 'owed')}`, ids(bills)], [pays.length && `${count(pays.length, 'payment')} to the supplier, ${money(pays.filter((p) => !p.archived))}`, ids(pays)], [count(batches.flatMap(receipts).length, 'receipt'), batches.flatMap(receipts)], ['', ids(batches)]];
}
const named = (list) => list.filter(([, x]) => x.length), all = (list) => list.flatMap(([, x]) => x);

/**
 * What belongs to record `r`: { goes: what is deleted with it, [[what, ids]] ('' for what nobody sees as a thing of its own);
 * may: what the person chooses about, [{ key, says, ids, on }]; stays: a line about what stays, or ''; stops: why it cannot be
 * deleted, or ''; way: the stock moves that stand in the way }.
 */
export function belongings(D, r) {
  const out = { goes: [], may: [], stays: '', stops: '', way: [] }, mine = (t, k = r.type) => D.all(t).filter((x) => x[k] === r.id);
  const may = (key, list, says, more = () => []) => { if (list.length) out.may.push({ key, says: `${says[0].toUpperCase()}${says.slice(1)}`, ids: [...ids(list), ...list.flatMap(more)], on: false }); };
  const say = {
    client() {
      const sets = mine('measurement'), drawn = mine('design'), quotes = mine('quotation'), orders = mine('order'), sheets = mine('costing').filter((c) => c.kind === 'sheet');
      out.goes = [[count(sets.length, 'measurement set'), ids(sets)], ['', ids(mine('draft'))]];
      may('designs', drawn, count(drawn.length, 'design'), (d) => photos(D, [d])); may('sheets', sheets, count(sheets.length, 'costing')); may('quotes', quotes, count(quotes.length, 'quotation'), (q) => all(ofQuotation(D, q)));
      may('orders', orders, `${count(orders.length, 'order')}, with the payments and all that was recorded for ${orders.length === 1 ? 'it' : 'them'}`, (o) => all(ofOrder(D, o.id)));
      if (out.may.length) out.stays = 'What you keep still has the client\'s name on it.';
    },
    design() { out.goes = [[count(photos(D, [r]).length, 'photo'), photos(D, [r])]]; if (D.all('costing').some((c) => c.design === r.id) || D.all('order').some((o) => o.design === r.id)) out.stays = 'The costings and orders made from it stay.'; },
    fitting() { out.goes = [['', photos(D, [r])]]; },
    qc() { out.goes = [['', photos(D, [r])]]; },
    order() {
      const own = D.all('expense').filter((e) => D.idOf(e) === r.id);
      out.goes = ofOrder(D, r.id); may('expenses', own, `${count(own.length, 'expense')} for it, ${money(own.filter((e) => !e.archived))}`); if (own.length) out.may[0].on = true;
      if (D.kept(r.quotationId)) out.stays = 'The quotation stays.';
    },
    quotation() { out.goes = ofQuotation(D, r); if (D.allOrders().some((o) => o.quotationId === r.id || o.quotation === r.number)) out.stays = 'The order made from it stays, with its price and payments.'; },
    version() {
      const made = D.allOrders().find((o) => o.version === r.number && o.quotationId === r.quotation);
      if (made) out.stops = `Order ${made.number} was made from it. Delete the order first.`; else out.stays = 'The other versions stay.';
    },
    material() {
      const moves = mine('stock'), bought = moves.filter((e) => e.kind === 'purchase'), used = moves.filter((e) => e.kind !== 'purchase'), orders = new Set(used.map(D.idOf).filter(Boolean)).size;
      out.goes = [[bought.length && `${count(bought.length, 'purchase')}, ${money(bought.filter((e) => !e.archived), 'total')}`, ids(bought)], [count(used.length, 'use, count or waste of it', 'uses, counts or wastes of it'), ids(used)], ...ofPurchases(D, bought), ['', ids([D.kept(`mat-${r.id}`)].filter(Boolean))]];
      out.stays = [orders && `${orders === 1 ? 'One order' : `${orders} orders`} used it: what ${orders === 1 ? 'it' : 'they'} cost gets lower.`, D.all('costing').some((c) => c.lines?.some((l) => l.material === r.id)) && 'The costings with it keep its name.'].filter(Boolean).join(' ');
    },
    supplier() { if (D.all('stock').some((e) => e.supplierId === r.id || e.supplier === r.name) || D.all('payable').some((b) => b.supplierId === r.id)) out.stays = 'What you bought there, and its bills, stay with the name.'; },
    stock() {
      const why = r.archived ? '' : neededBy(D.moves(), r.id), batches = new Set(D.state().moves.filter((m) => m.event === r.id).map((m) => m.batch).concat(r.kind === 'purchase' ? r.batch : []));
      if (why) { out.stops = `${r.kind === 'purchase' ? 'What was bought then has been used since.' : 'Something recorded later needs it.'} Delete or void that first.`; out.way = [...new Set(D.state().moves.filter((m) => batches.has(m.batch) && m.event !== r.id).map((m) => m.event))].map(D.get).filter((e) => e && !e.archived && e.kind !== 'purchase' && e.at >= r.at); } else if (r.kind === 'purchase') out.goes = ofPurchases(D, [r]);
    },
    payable() {
      const made = r.stock && D.get(r.stock);
      if (made && !made.archived) out.stops = 'Its purchase makes this bill. Delete the purchase, and the bill goes with it.'; else if (r.kind === 'bill') { const pays = paid(D, [r]); out.goes = [[pays.length && `${count(pays.length, 'payment')}, ${money(pays.filter((p) => !p.archived))}`, ids(pays)]]; }
    },
    journal() { if (r.kept && D.get(r.kept)) out.stops = 'It belongs to a cancelled order: bring that order back, or delete it, and this entry goes too.'; },
    rate() { out.stays = 'Hours logged with it keep its name and rate.'; },
    recurring() { out.stays = 'What was recorded from it stays. It is not proposed any more.'; },
    reconcile() { if (finished(D.live('reconcile'), r.account).some((x) => x.to > r.to)) out.stops = 'A later one begins with its balance. Delete that one first.'; else out.stays = 'The entries on it stay as they are. They can be ticked again.'; },
    setting() { out.stays = 'What was paid that way stays.'; },
    campaign() { if (mine('inquiry').length || mine('post').length) out.stays = 'Its posts, and the people who asked, stay.'; },
  };
  say[r.type]?.();
  const on = r.archived ? null : D.onStatement(r);
  if (on) out.stays = [out.stays, `It is on the statement of ${shortDay(on, D.day)}, which was reconciled: the next one will say that it is gone.`].filter(Boolean).join(' ');
  out.goes = named(out.goes);
  return out;
}
/**
 * What record `r` is called where it stands alone: its title (as it is now, or as it was, `title`) with the material, client or
 * order it is about, and its days as they are read: "Duchess satin, Oct 24", "₱5,000.00, Ivory column gown, Mara Halimbawa".
 */
export function called(D, r, title = titleOf(r.type, r)) {
  const about = D.kept({ stock: r.material, batch: r.material, measurement: r.client, draft: r.client }[r.type])?.name, order = D.kept(D.idOf(r));
  const named_ = order && r.type !== 'order' ? title.replace(/(^|, )order \S+/, `$1${[order.garment, order.clientName].filter(Boolean).join(', ')}`) : title;
  return [about, named_].filter(Boolean).join(', ').replace(/\b\d{4}-\d\d-\d\d\b/g, (d) => shortDay(d, D.day));
}
