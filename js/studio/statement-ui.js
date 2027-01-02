// The statement of account on screen (story 11.7; spec studio-accounting): for a customer and a period, what was open, what came to
// it, what was paid and what is left, and the document that says the same, to send, open or print. How it is worked out: statement.js.
import { php, cmp, mul, ZERO } from './money.js';
import { statementOf, statementPdf, statementText, statementFile } from './statement.js';
import { BUSINESS, missing } from './paper.js';
import { AGES } from './reports.js';
import { periodNow, periodPick, said, endOf } from './period.js';
import { h, section, row, page, line, note, empty, button, choose, handOver, printed, plural, shortDay } from './kit.js';

const PERIOD = ['statement', 'all']; // its own period: everything, until another is chosen
export const statementPages = {
  statement(S, D, p) {
    const c = D.get(p.id), with_ = (id) => D.allOrders().filter((o) => o.client === id && o.price);
    if (!p.id) return choose(S, p, 'Statement of account', D.live('client').map((x) => ({ x, n: with_(x.id).length })).filter(({ n }) => n).sort((a, b) => a.x.name.localeCompare(b.x.name)).map(({ x, n }) => ({ id: x.id, title: x.name, sub: plural(n, 'invoice') })), { what: 'customers', none: 'No customer has an invoice yet.' });
    if (!c) return null;
    const days = periodNow(S, D, ...PERIOD), first = with_(c.id).map((o) => o.date).sort()[0] ?? D.day, s = statementOf(D, c, { from: days.from || first, to: endOf(D, days) });
    const made = () => { const odd = missing(statementText(s)); if (odd) S.ctx.toast(`The document has no letters for ${odd} and shows "?" there: write it another way.`); return new File([statementPdf(s)], statementFile(s), { type: 'application/pdf' }); };
    const log = (what) => S.store.note(what, { scope: 'finance', type: 'client', id: c.id, title: `Statement of account, ${c.name}` }); // a document that leaves the app
    const share = async () => { const how = await handOver(S, made(), { title: 'Statement of account', text: `${BUSINESS}: your statement of account.` }); if (how) await log(how); };
    const due = cmp(s.closing, ZERO), late = AGES.filter(([k]) => cmp(s.ages[k], ZERO) > 0);
    return page('Statement of account', c.name, periodPick(S, D, ...PERIOD),
      section(said(D, { from: s.from, to: s.to }), [line('Balance before', php(s.opening)), ...s.rows.map((r) => row({ title: r.text, sub: `${shortDay(r.date, D.day)} · ${r.ref} · balance ${php(r.balance)}`, value: php(r.amount), cls: `st-statement-row${cmp(r.amount, ZERO) < 0 ? ' st-paid-row' : ''}` })), s.rows.length ? null : empty('Nothing in this period.'),
        line(due < 0 ? 'In their favour' : 'Amount due', php(due < 0 ? mul(s.closing, -1) : s.closing), 'st-total st-statement-due')]),
      due > 0 ? section('Since when', late.map(([k, name]) => line(name, php(s.ages[k])))) : null,
      section('The document', [button('Send it (Messenger, Viber, email…)', share, 'cell cell-button st-statement-share'), button('Open the PDF', async () => { const file = made(); await S.ctx.deliver(file, file.name); await log('pdf'); }, 'cell cell-button st-statement-pdf'), button('Print it', async () => { await printed(S, made()); await log('print'); }, 'cell cell-button st-statement-print'),
        h('a', { class: 'cell cell-button st-mail', onclick: () => { log('mail'); }, href: `mailto:${encodeURIComponent(c.email ?? '')}?subject=${encodeURIComponent(`${BUSINESS}: statement of account`)}&body=${encodeURIComponent(statementText(s))}` }, 'Email it as text')]),
      note('What was agreed, paid and is still owed. It says that it is not an official BIR invoice or receipt.'));
  },
};
