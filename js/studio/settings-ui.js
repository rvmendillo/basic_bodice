// Settings (story 11.2; specs studio-screens, studio-costing): what is set once, in one place. The phone itself (the sync, the
// Studio's devices, the people who share it, the backup), how prices are worked out (labor rates, percentages, ways people pay)
// and the stages of an order. The rates and percentages start as the specification has them, and the owner changes them here.
import { php, short, amount, R } from './money.js';
import { ROLES, can } from './roles.js';
import { saveRate, showRate, readPricing, PRICING_ID, METHODS, addMethod } from './settings.js';
import { DEFAULTS } from './costing.js';
import { LAST } from './orders-ui.js';
import { syncCells, unreadable, asking, lastBackup } from './devices-ui.js';
import { orgRow } from './org-ui.js';
import { h, field, input, number, area, check, section, to, adds, page, line, note, button, need, at, formPage, putAway, archived, deleteRow, plural, shortDay } from './kit.js';

// ---------- an activity and what an hour of it costs ----------
const RATE = (r) => h('div', { class: 'group' }, field('Activity', input('name', { value: r?.name ?? '', placeholder: 'Required' })), field('An hour costs (₱)', number('rate', r ? short(r.rate) : '')));
const keepRate = (S, id) => async (v, now) => {
  const rate = at('rate', () => amount(v.rate, 'The rate'));
  need(v.name, 'name', 'Name the activity.'); need(R(rate).n > 0n, 'rate', 'Type what an hour costs.');
  need(!now.rates().some((x) => x.id !== id && !x.gone && x.name.toLowerCase() === v.name.toLowerCase()), 'name', `${v.name} is in the list already.`);
  await saveRate(S.store, id, { name: v.name, rate });
  return `${v.name}: ${php(rate)} an hour.`;
};
const showAgain = (S, r) => async () => { await showRate(S.store, r, true); await S.redraw(); S.ctx.toast(`${r.name} is back in the list.`); };

export const settingsPages = {
  async settings(S, D) {
    const { role } = S, { manage } = ROLES[role], fin = can(role, 'costing'), P = D.pricing(), people = S.ctx.people();
    return page('Settings', `You are here as ${ROLES[role].name}`,
      section('Organization', [await orgRow(S), ...syncCells(S), manage && S.place?.state === 'in' ? to(S, { title: 'Devices in the organization', value: asking(S), tone: 'st-late' }, 'devices') : null, manage && people.length > 1 ? to(S, { title: 'People on this phone', value: String(people.length) }, 'people') : null], unreadable(S)),
      manage ? section('Backup', [to(S, { title: 'Save a backup', sub: lastBackup(S) }, 'backup'), to(S, 'Restore a backup', 'restore')]) : null,
      fin ? section('Prices', [to(S, { title: 'What an hour costs', value: plural(D.rates().filter((r) => !r.archived).length, 'activity', 'activities') }, 'rates'), to(S, { title: 'How prices are worked out', value: `${P.materialMarkup}% markup` }, 'pricing'), to(S, { title: 'Ways people pay', value: String(D.methods().length) }, 'methods')]) : null,
      manage ? section('Orders', [to(S, { title: 'Production stages', value: String(D.stages().length) }, 'stages')]) : null,
      fin ? section('Books', [to(S, 'Chart of Accounts', 'accounts'), to(S, 'Recurring expenses', 'recurring'), to(S, 'Reconcile', 'reconcile'), to(S, { title: 'Close the books', value: D.closing() ? `up to ${shortDay(D.closing().to, D.day)}` : '' }, 'closing'), to(S, 'Audit Log', 'audit'), to(S, 'Export', 'export')]) : null, note('Everything here is encrypted on this device.'));
  },
  rates(S, D) {
    const all = D.rates().filter((r) => !r.gone), gone = all.filter((r) => r.archived);
    return page('What an hour costs', '', section('', [adds(S, 'Add an activity', 'rate-new'), ...all.filter((r) => !r.archived).map((r) => to(S, { title: r.name, value: `${php(r.rate)} / h` }, 'rate', { id: r.id }, 'st-rate'))]),
      gone.length ? section(`Archived (${gone.length})`, gone.map((r) => h('div', { class: 'cell st-archived' }, h('span', { class: 'cell-label', text: r.name }), button('Restore', showAgain(S, r), 'nav-text st-restore-rate')))) : null,
      note('A new rate counts from now on. Hours already logged keep the rate they were logged at.'));
  },
  rate(S, D, { id }) {
    const r = D.rates().find((x) => x.id === id && !x.archived);
    if (!r) return null;
    const p = formPage(S, `rate:${id}`, r.name, { cls: 'st-rate-form', save: 'Save the rate', saveCls: 'st-rate-save', run: keepRate(S, id) }, RATE(r));
    p.nodes.push(section('', [button('Archive this activity', async () => { await showRate(S.store, r, false); S.drop(id); await S.done(); S.ctx.toast(`${r.name}: archived. Hours logged with it stay as they are.`, 'Undo', showAgain(S, r)); }, 'cell cell-button st-rate-away'), D.get(id) ? deleteRow(S, D.get(id)) : null]));
    return p;
  },
  'rate-new': (S) => formPage(S, 'rate-new', 'New activity', { cls: 'st-rate-form', save: 'Add the activity', saveCls: 'st-rate-add', run: keepRate(S, null) }, RATE(null)),
  pricing(S, D) {
    const P = D.pricing();
    return formPage(S, 'pricing', 'How prices are worked out', { cls: 'st-pricing-form', save: 'Save', saveCls: 'st-pricing-save', run: async (v) => {
      const p = readPricing(v);
      await S.store.save('setting', PRICING_ID, { kind: 'pricing', ...p });
      return 'Saved: new costings use these.';
    } }, h('div', { class: 'group' }, field('Material markup (%)', number('materialMarkup', P.materialMarkup)), field('Overhead (% of labor)', number('overhead', P.overhead)), field('Profit (% of production cost)', number('profit', P.profit)), field('Labor multipliers', input('multipliers', { value: P.multipliers.join(', ') })),
      check('overheadOnMultiplier', 'Add overhead to the multiplier prices too', P.overheadOnMultiplier)), note(`As it began: ${DEFAULTS.materialMarkup}% markup, ${DEFAULTS.overhead}% overhead, ${DEFAULTS.profit}% profit, labor ×${DEFAULTS.multipliers.join(' and ×')}. Costings and estimates made before stay as they are.`));
  },
  methods(S, D) {
    const own = D.all('setting').filter((s) => s.kind === 'method');
    return page('Ways people pay', '', section('', [adds(S, 'Add a way to pay', 'method-new'), ...METHODS.map(([, name]) => line(name, '')), ...own.filter((m) => !m.archived).map((m) => h('div', { class: 'cell st-paid-by' }, h('span', { class: 'cell-label', text: m.name }), button('Archive', () => putAway(S, m.id, m.name), 'nav-text st-method-away'), button('Delete', () => S.go('delete', { id: m.id }), 'nav-text danger st-method-delete'))), line('Other', '')]),
      archived(S, 'old-methods', own.filter((m) => m.archived), (m) => m.name, 'st-restore-method'), note('What is paid in a way of your own is kept under "Other payment channels" in the books. What was paid with an archived one stays.'));
  },
  'method-new': (S) => formPage(S, 'method-new', 'A way to pay', { cls: 'st-method-form', save: 'Add it', saveCls: 'st-method-add', run: async (v, now) => { await at('name', () => addMethod(S.store, now.methods(), v.name)); return `${v.name}: added.`; } }, h('div', { class: 'group' }, field('Name', input('name', { placeholder: 'Credit card, PayPal…' })))),
  stages(S, D) {
    const now = D.stages(), cfg = D.live('config').find((c) => c.key === 'stages'), standing = now.map((s) => [s, D.orders().filter((o) => o.stage === s).length]).filter(([s, n]) => n && s !== LAST);
    return formPage(S, 'stages', 'Production stages', { id: 'st-stages-form', save: 'Save the stages', saveCls: 'st-stages-save', run: async (v) => {
      const typed = [...new Set(v.stages.split('\n').map((x) => x.trim()).filter((x) => x && x.toLowerCase() !== LAST.toLowerCase()))];
      need(typed.length, 'stages', `List at least one stage before ${LAST}.`);
      await S.store.save('config', cfg?.id ?? 'config-stages', { key: 'stages', list: [...typed, LAST] });
      return 'Stages saved.';
    } }, h('div', { class: 'group' }, h('label', { class: 'cell st-long' }, area('stages', now.slice(0, -1).join('\n'), { rows: 13, 'aria-label': 'Production stages, one per line' }))), note(`One on each line, in order; "${LAST}" is always the last. Orders at a stage you take out stay there until you move them.`),
    standing.length ? section('Orders at each now', standing.map(([s, n]) => line(s, String(n)))) : null);
  },
};
