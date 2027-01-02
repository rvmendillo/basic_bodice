// Growth (story 11.0 Phase 4 4A–4D, 11.2; spec studio-growth): the marketing: the plan of posts, who asked, and what each campaign
// brought. What sells and what it brings are reports (reports-ui.js), a tap away from here.
import * as Rp from './reports.js';
import { can } from './roles.js';
import { linkProfiles } from './people.js';
import { today, h, field, input, area, date, select, suggest, section, to, adds, page, line, facts, button, changedIn, need, formPage, fold, archiveButton, list, few, shortDay } from './kit.js';

export const INQUIRY = Object.freeze([['new', 'New'], ['replied', 'Replied'], ['won', 'Became a customer'], ['lost', 'Did not go on']]);
export const POST = Object.freeze([['idea', 'An idea'], ['ready', 'Ready'], ['posted', 'Posted']]);
const nameIn = (all, id) => all.find(([k]) => k === id)?.[1] ?? '', byDay = (a, b) => b.date.localeCompare(a.date) || b.created.localeCompare(a.created);

/** The posts still to be made, the next first. */
const planned = (D) => D.live('post').filter((p) => p.status !== 'posted').sort((a, b) => a.date.localeCompare(b.date));
const asking = (D) => D.live('inquiry').filter((i) => ['new', 'replied'].includes(i.status)).sort(byDay);

export function growth(S, D) {
  const posts = planned(D), open = asking(D), brought = results(D);
  return h('div', { class: 'st-columns' }, section('What sells', [['months', 'By month'], ['profit', 'Profit by garment'], ['best', 'Best sellers']].map(([id, name]) => to(S, name, 'report', { id }, 'st-report'))),
    few(S, 'posts', `Posts planned (${posts.length})`, posts.map((p) => () => postRow(S, D, p)), { cls: 'st-post-list', none: 'Nothing planned yet.', after: [adds(S, 'Plan a post', 'post-new'), ...posted(S, D)] }),
    few(S, 'inquiries', `Who asked (${open.length})`, open.map((i) => () => inquiryRow(S, i)), { cls: 'st-inquiry-list', none: 'No open inquiries.', after: [adds(S, 'Add an inquiry', 'inquiry-new'), ...answered(S, D)] }),
    few(S, 'campaigns', 'Campaigns', brought.map((r) => () => campaignRow(S, r)), { cls: 'st-campaign-list', none: 'None yet.', after: [adds(S, 'Add a campaign', 'campaign-new')] }));
}
const posted = (S, D) => { const done = D.live('post').filter((p) => p.status === 'posted').sort(byDay); return done.length ? [fold(S, 'done-posts', `Posted (${done.length})`, () => list(S, 'done-posts', done.map((p) => ({ text: `${p.text} ${p.channel}`, make: () => postRow(S, D, p) })), { what: 'posts', none: '' }), 'st-old')] : []; };
const answered = (S, D) => { const done = D.live('inquiry').filter((i) => !['new', 'replied'].includes(i.status)).sort(byDay); return done.length ? [fold(S, 'done-inquiries', `Customers now, or did not go on (${done.length})`, () => list(S, 'done-inquiries', done.map((i) => ({ text: `${i.name} ${i.message} ${i.contact}`, make: () => inquiryRow(S, i) })), { what: 'who asked', none: '' }), 'st-old')] : []; };
/** Every campaign with what it brought, the newest first. */
const results = (D) => { const all = D.live('campaign').sort((a, b) => String(b.start).localeCompare(String(a.start))), of = new Map(Rp.campaignResults(all, D.live('inquiry')).map((r) => [r.id, r])); return all.map((c) => ({ c, ...of.get(c.id) })); };

const postRow = (S, D, p) => to(S, { title: p.text.split('\n')[0], sub: [p.channel, nameIn(POST, p.status), D.get(p.campaign)?.name].filter(Boolean).join(' · '), value: shortDay(p.date, D.day), tone: p.status !== 'posted' && p.date < D.day ? 'st-late' : '' }, 'post', { id: p.id }, 'st-post');
const inquiryRow = (S, i) => to(S, { title: i.name, sub: i.message, value: nameIn(INQUIRY, i.status) }, 'inquiry', { id: i.id }, 'st-inquiry');
const campaignRow = (S, { c, inquiries, won }) => to(S, { title: c.name, sub: c.channel, value: inquiries ? `${inquiries} asked, ${won} became customers` : '' }, 'campaign', { id: c.id }, 'st-campaign');

const CHANNELS = ['Facebook', 'Instagram', 'TikTok', 'Messenger', 'Bridal fair'];
const channels = (D) => [...CHANNELS, ...D.live('campaign').map((c) => c.channel), ...D.live('post').map((p) => p.channel)];
const campaignPick = (D, value) => field('Campaign', select('campaign', [['', '—'], ...D.live('campaign').map((c) => [c.id, c.name])], value ?? ''));
/** A status that is changed where it is shown. */
const status = (S, r, names, changed = null) => {
  const s = select('status', names, r.status, 'Status');
  s.addEventListener('change', async () => { await S.store.update(r.id, { status: s.value }); const says = changed && await changed(s.value); await S.redraw(); S.ctx.toast(says || `${nameIn(names, s.value)}.`); });
  return field('Status', s);
};
/** Keep what was changed in a form; no campaign is kept as none. */
const save = async (S, id, el) => { const what = changedIn(el); if ('campaign' in what) what.campaign ||= null; if (Object.keys(what).length) await S.store.update(id, what); return 'Saved.'; };

const POST_FIELDS = (D, p = {}) => h('div', { class: 'group' }, field('Day', date('date', p.date ?? D.day)), field('Where', suggest('channel', channels(D), { value: p.channel ?? '' })), field('Text', area('text', p.text ?? '', { rows: 5 })), campaignPick(D, p.campaign));
const goodPost = (v) => { need(v.date, 'date', 'Choose the day.'); need(v.text, 'text', 'Type the text, or what it is about.'); };
const INQUIRY_FIELDS = (D, i = {}) => h('div', { class: 'group' }, field('Name', input('name', { value: i.name ?? '', autocapitalize: 'words', placeholder: 'Required' })), field('Phone or email', input('contact', { value: i.contact ?? '' })), field('Asked about', area('message', i.message ?? '', { rows: 2 })), campaignPick(D, i.campaign));
const CAMPAIGN_FIELDS = (D, c = {}) => h('div', { class: 'group' }, field('Name', input('name', { value: c.name ?? '', placeholder: 'Required' })), field('Where', suggest('channel', channels(D), { value: c.channel ?? '' })), field('Starts', date('start', c.start ?? D.day)), field('Plan and offer', area('notes', c.notes ?? '', { rows: 3 })));

export const growthPages = {
  growth: (S, D) => page('Growth', '', growth(S, D)),
  post(S, D, { id }) {
    const p = D.get(id);
    if (!p) return null;
    return page(`Post, ${shortDay(p.date, D.day)}`, p.channel ?? '', section('', [status(S, p, POST), h('div', { class: 'cell st-long' }, h('span', { class: 'st-text', text: p.text })),
      button('Copy the text', async () => { await navigator.clipboard.writeText(p.text); S.ctx.toast('Copied: paste it where you post.'); }, 'cell cell-button st-post-copy')]),
    section('', [D.get(p.campaign) ? to(S, { title: 'Campaign', value: D.get(p.campaign).name }, 'campaign', { id: p.campaign }) : null, to(S, 'Change this post', 'post-edit', { id })]), archiveButton(S, { ...p, name: 'The post' }, 'post', { cls: 'st-post-away' }));
  },
  'post-new': (S, D, { campaign }) => formPage(S, `post-new:${campaign ?? ''}`, 'Plan a post', { sub: D.get(campaign)?.name, cls: 'st-post-form', save: 'Add it to the plan', saveCls: 'st-post-add', run: async (v) => { goodPost(v); await S.store.create('post', { ...v, campaign: v.campaign || null, status: 'idea' }); return 'Added to the plan.'; } }, POST_FIELDS(D, { campaign })),
  'post-edit': (S, D, { id }) => formPage(S, `post-edit:${id}`, 'Change the post', { sub: D.get(id)?.text.split('\n')[0], cls: 'st-post-form', save: 'Save the post', run: async (v, _, el) => { goodPost(v); return save(S, id, el); } }, POST_FIELDS(D, D.get(id))),
  inquiry(S, D, { id }) {
    const i = D.get(id);
    if (!i) return null;
    /** Who became a client is one from then on, here and in the Dressmaker. */
    const won = async (is) => {
      if (is !== 'won' || i.client) return '';
      const c = await S.store.create('client', { name: i.name, ...(i.contact?.includes('@') ? { email: i.contact } : { phone: i.contact ?? '' }), notes: i.message ?? '', created: today() });
      await S.store.update(id, { client: c.id }); await linkProfiles(S);
      return `${i.name} is now a customer.`;
    };
    return page(i.name, `Asked ${shortDay(i.date, D.day)}`, section('', [status(S, i, INQUIRY, won), ...facts([['Phone or email', i.contact], ['Asked about', i.message]])]),
      section('', [i.client && D.get(i.client) && can(S.role, 'clients') ? to(S, { title: 'Customer', value: D.get(i.client).name }, 'client', { id: i.client }, 'st-inquiry-client') : null, D.get(i.campaign) ? to(S, { title: 'Campaign', value: D.get(i.campaign).name }, 'campaign', { id: i.campaign }) : null, to(S, 'Change it', 'inquiry-edit', { id })]), archiveButton(S, i, 'inquiry', { cls: 'st-inquiry-away' }));
  },
  'inquiry-new': (S, D, { campaign }) => formPage(S, `inquiry-new:${campaign ?? ''}`, 'Who asked', { sub: D.get(campaign)?.name, cls: 'st-inquiry-form', save: 'Add the inquiry', saveCls: 'st-inquiry-add', run: async (v) => { need(v.name, 'name', 'Type who asked.'); await S.store.create('inquiry', { ...v, campaign: v.campaign || null, status: 'new', date: today() }); return `${v.name}: added.`; } }, INQUIRY_FIELDS(D, { campaign })),
  'inquiry-edit': (S, D, { id }) => formPage(S, `inquiry-edit:${id}`, 'Change the inquiry', { sub: D.get(id)?.name, cls: 'st-inquiry-form', save: 'Save', run: async (v, _, el) => { need(v.name, 'name', 'Type who asked.'); return save(S, id, el); } }, INQUIRY_FIELDS(D, D.get(id))),
  campaign(S, D, { id }) {
    const c = D.get(id), brought = results(D).find((r) => r.c.id === id), asked = D.live('inquiry').filter((i) => i.campaign === id).sort(byDay), posts = D.live('post').filter((p) => p.campaign === id).sort(byDay);
    if (!c) return null;
    return page(c.name, [c.channel, shortDay(c.start, D.day)].filter(Boolean).join(' · '), section('', [line('Asked', String(brought?.inquiries ?? 0)), line('Became customers', String(brought?.won ?? 0)), ...facts([['Plan and offer', c.notes]]), to(S, 'Change this campaign', 'campaign-edit', { id })]),
      few(S, `asked:${id}`, 'Who asked', asked.map((i) => () => inquiryRow(S, i)), { none: 'No one yet.', after: [adds(S, 'Add an inquiry', 'inquiry-new', { campaign: id })] }),
      few(S, `posts:${id}`, 'Its posts', posts.map((p) => () => postRow(S, D, p)), { none: 'None planned.', after: [adds(S, 'Plan a post', 'post-new', { campaign: id })] }), archiveButton(S, c, 'campaign', { cls: 'st-campaign-away' }));
  },
  'campaign-new': (S, D) => formPage(S, 'campaign-new', 'New campaign', { cls: 'st-campaign-form', save: 'Add the campaign', saveCls: 'st-campaign-add', run: async (v) => { need(v.name, 'name', 'Name the campaign.'); const c = await S.store.create('campaign', v); return [`${v.name}: added.`, 'campaign', { id: c.id }]; } }, CAMPAIGN_FIELDS(D)),
  'campaign-edit': (S, D, { id }) => formPage(S, `campaign-edit:${id}`, 'Change the campaign', { sub: D.get(id)?.name, cls: 'st-campaign-form', save: 'Save', run: async (v, _, el) => { need(v.name, 'name', 'Name the campaign.'); return save(S, id, el); } }, CAMPAIGN_FIELDS(D, D.get(id))),
};
