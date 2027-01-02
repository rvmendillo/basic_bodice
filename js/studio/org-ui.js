// The organizations on screen (story 11.9; spec organization): the one that is open with its name, its ID and what of one's own
// is shared with it, and the others on this phone; joining one by its ID, starting one, and being let in. Before anything of this
// phone goes anywhere its person chooses what: everything, only the clients both have, one by one, or nothing.
import { ROLES, can } from './roles.js';
import { idFrom, newId, spoken } from './org.js';
import { addRoom, beginRoom, chooseRoom, roomFor, rooms } from './rooms.js';
import { choose, keepHere, nothing, ownThings, shareAgain, staying } from './joining.js';
import { linkProfiles, linksOf } from './people.js';
import { decline, look, session } from './session.js';
import { safetyCode } from './link.js';
import { h, field, input, choice, valuesOf, section, to, note, button, need, page, formPage, plural, row } from './kit.js';

/** Who decides for this phone: its owner here, or whoever is alone on it. */
const decides = (S) => ROLES[S.role].manage || S.ctx.people().length <= 1;
const ASK = 'The person this phone belongs to decides that.';
/** Show what is in room `room` from now on, in the whole app. */
async function openIt(S, room) { chooseRoom(S.user, room); await S.ctx.switched(); await S.ctx.refresh(); }
/** How a place stands, in a few words. */
const stands = (T) => ({ in: ROLES[T.role].name, asked: 'Asked to join', out: 'Taken out' })[T.place?.state] ?? 'In no organization';
const sharedId = (S) => (S.org?.id ? spoken(S.org.id) : '');

// ---------- what comes along ----------
const CHOICES = [['all', 'Everything'], ['match', 'Only clients they have too'], ['pick', 'I choose one by one'], ['none', 'Nothing: it stays apart']];
const SAYS = {
  all: 'Every client here is shared with everyone whose role works with clients. One they have too, with the same name and the same measurements, becomes one client.',
  match: 'A client they have too, with the same name and the same measurements, becomes one. All the others stay on this phone only, also those you add later, until they have them too.',
  pick: 'Who is ticked is shared. The others stay on this phone only.', none: 'What is here stays as it is. The organization gets a place of its own on this phone, and you switch between the two.',
};
const FIRST = { ...SAYS, all: 'Every client here is shared with the devices you let in whose role works with clients.' }; // where nobody else is yet
/** The choice, with a list to tick when it is one by one: [the choice, the list, what it means]. `options`: which of CHOICES there are (without clients only all or nothing); `now`: how it is; `means`: SAYS. */
function along(own, options, now = 'all', means = SAYS) {
  const title = own.clients.length ? `Your ${plural(own.clients.length, 'client')} here` : 'What is here', says = note(means[now], 'st-along-says');
  const box = choice('share', title, CHOICES.filter(([k]) => options.includes(k) && (own.clients.length || !['match', 'pick'].includes(k))), now);
  const list = section('', own.clients.map((c) => h('label', { class: 'cell st-check st-along' }, h('input', { type: 'checkbox', name: `with-${c.id}`, checked: !!c.why || c.common || !c.off, disabled: !!c.why || c.common }), h('span', { class: 'cell-label', text: c.name }), c.why || c.common ? h('span', { class: 'cell-value', text: c.why ? `has ${c.why}` : 'theirs too' }) : null)));
  const show = () => { const { share } = valuesOf(box); list.hidden = share !== 'pick'; says.textContent = means[share]; };
  box.addEventListener('change', show); show();
  return [h('h3', { class: 'group-title', text: title }), box, list, says];
}
/** What the Studio here has goes too, unless it stays apart: said before. */
const has = (own) => `The Studio on this phone has ${own.studio}. Unless you choose Nothing,`;
const books = (own) => (own.studio ? note(`${has(own)} they go into the same books as theirs, as far as your role there goes. Clients with an order, an estimate or a design always come with them. Prices, rates, stages and closed books stay as the organization has them.`, 'st-along-studio') : null);
const ours = (own) => (own.studio ? note(`${has(own)} they are the organization's then. Clients with an order, an estimate or a design always come with them.`, 'st-along-studio') : null);
const ticked = (el) => (id) => el.querySelector(`[name="with-${id}"]`).checked;

/**
 * Into an organization, with what is here (`share`), or into a room of its own: when nothing is to come along, or this phone is in one
 * already. `how`: S.sync's ask, start or accept; `done(session, how the sync went)`: what to say then.
 */
async function enter(S, id, how, share, el, done) {
  if (!S.org && share !== 'none') {
    let r;
    try { await choose(S, await ownThings(S, await S.data()), share, ticked(el)); r = alone(await S.sync({ manual: true, ...how })); } catch (e) { if (!S.org) await S.alone(); throw e; }
    return `${await done(S, r)}${r.same?.length ? ` The same client in both, one now: ${r.same.join(', ')}.` : ''}`;
  }
  const room = beginRoom(roomFor(id ?? newId())), N = await session(S.ctx, room);
  let says;
  try { says = await done(N, alone(await N.sync({ manual: true, ...how }))); } catch (e) { await N.leave(); throw e; }
  addRoom(room); await openIt(S, room); S.ctx.toast(says); await S.ctx.openStudio('organization');
  return null; // another organization is on screen now
}
/** Another tab of the app is at it: nothing was done here. */
const alone = (r) => { if (r.state === 'busy') throw new Error('The app is syncing in another tab. Try again in a moment.'); return r; };
/** What was chosen: everything when there was nothing to choose, a room of its own when this phone is in an organization already. */
const chosen = (S, own, v) => (S.org ? 'none' : nothing(own) ? 'all' : v.share);
const shared = async (S, D) => (S.org ? { own: { clients: [], studio: '' }, parts: [note(`Nothing of ${await S.orgName()} goes there: this phone has both, and you switch between them.`)] } : await ownThings(S, D).then((own) => ({ own })));

// ---------- the pages ----------
const about = 'In an organization the devices share the clients, their drafts and the Studio by themselves, encrypted, each as far as its role goes.';
/** Every organization on this phone, the open one first in `here`: [{ room, S, name }]. */
const onPhone = async (S) => Promise.all(rooms().map(async (room) => { const T = room === S.room ? S : await session(S.ctx, room); return { room, T, name: (await T.orgName()) || 'This phone only' }; }));
/** For Settings: which organization is open, and the way to all of them. */
export async function orgRow(S) {
  const n = rooms().length, name = await S.orgName();
  return to(S, { title: name || 'In no organization', sub: name && name !== sharedId(S) ? sharedId(S) : '', value: S.invites?.length ? plural(S.invites.length, 'invitation') : n > 1 ? `${n} on this phone` : '', tone: S.invites?.length ? 'st-late' : '' }, 'organization');
}
/** What one does with the open one. */
async function openOne(S) {
  const state = S.place?.state, { manage } = ROLES[S.role], mine = decides(S), gone = async (says) => { await S.ctx.switched(); await S.ctx.refresh(); S.ctx.toast(says); };
  const leave = (label, ask, done) => button(label, async () => { if (!S.ctx.confirm(ask)) return; await S.leave(); await gone(done); }, 'cell cell-button danger st-org-leave');
  if (!state) return S.room ? [h('div', { class: 'cell muted st-org-none', text: 'Its owner did not let this phone in, or the organization is no more.' }), leave('Take it off this phone', 'Take it off this phone? What was recorded here is in no other place.', 'It is off this phone.')]
    : [h('div', { class: 'cell muted st-org-none', text: 'What is recorded here stays on this phone, and in your own backup on GitHub.' })];
  const id = S.org.id ? h('div', { class: 'cell st-org' }, h('span', { class: 'cell-label', text: 'Organization ID' }), h('span', { class: 'cell-value st-org-id', text: spoken(S.org.id) })) : null;
  if (state === 'asked') return [id, button('Take the request back', async () => { await (S.room ? S.unask().then(() => S.leave()) : S.unask()); await gone('The request is taken back.'); }, 'cell cell-button st-org-unask')];
  if (state === 'out') return [id, mine ? leave(S.room ? 'Take it off this phone' : 'Leave it', `Leave this organization? ${S.room ? 'Its clients and its Studio are' : 'What this phone has of its Studio is'} taken off this phone.${S.room ? '' : ' Clients of your own stay in the Dressmaker.'} What was recorded here since this phone was taken out is in no other place.`, 'This phone is not in it any more.') : null];
  const owners = Object.values(S.me.good?.devices ?? {}), last = S.place.role === 'owner' && owners.filter((x) => x.role === 'owner').length < 2;
  return [id, S.org.id ? button('Send the ID', async () => S.ctx.sendText('Organization ID', `Our organization${(await S.orgName()) === spoken(S.org.id) ? '' : ` ${await S.orgName()}`} in Basic Bodice Block: ${spoken(S.org.id)}. In the app: Studio, Settings, tap the first line, then Join an organization.`), 'cell cell-button st-org-send') : null,
    manage ? to(S, 'Its name', 'org-name') : null, mine && can(S.role, 'designs') ? to(S, { title: 'Which of my clients are shared', value: { all: 'All', match: 'In common', pick: 'Some' }[S.share] }, 'org-clients') : null,
    mine && !last ? leave('Leave it', `Leave ${await S.orgName()}? Everything of it is taken off this phone${S.room ? '' : '; clients of your own stay in the Dressmaker'}. Its owner then takes this phone off the list.`, 'This phone is not in it any more.') : null,
    mine && last && owners.length === 1 ? (S.room ? button('Delete this organization', async () => {
      if (!S.ctx.confirm(`Delete ${await S.orgName()} for good? Its clients, orders and money are deleted here and on GitHub. This cannot be undone.`)) return;
      await S.end(); await gone('The organization is deleted.');
    }, 'cell cell-button danger st-org-delete') : button('Stop sharing it', async () => {
      if (!S.ctx.confirm(`Take ${await S.orgName()} off GitHub? Everything stays on this phone, and in your own backup. Its ID is no longer valid.`)) return;
      await S.end(); await gone('It is on this phone only.');
    }, 'cell cell-button danger st-org-delete')) : null];
}
export const orgPages = {
  async organization(S) {
    lookAgain(S);
    const all = await onPhone(S), here = all.find((x) => x.room === S.room), mine = decides(S);
    return page(here.name, S.place?.state === 'in' ? `This phone is in it as ${ROLES[S.place.role].name}` : stands(S), section('', await openOne(S)),
      ...(S.invites ?? []).map((i) => section('Let in', [to(S, { title: i.id ? spoken(i.id) : 'An organization', sub: i.role ? `Its owner let this phone in, as ${ROLES[i.role].name}` : 'This phone asks to join; its owner lets it in', value: i.role ? 'Look' : '', tone: 'st-late' }, 'org-share', { id: i.branch }, 'st-org-invite')])),
      all.length > 1 ? section('Others on this phone', all.filter((x) => x !== here).map(({ room, T, name }) => row({ title: name, sub: [name === sharedId(T) ? '' : sharedId(T), stands(T)].filter(Boolean).join(' · '), value: 'Open', k: `org:${room}`, cls: 'st-org-other', onclick: async () => { await openIt(S, room); S.ctx.toast(`${name} is open now.`); } }))) : null,
      mine ? section('', [to(S, 'Join an organization', 'org-join'), to(S, 'Start an organization', 'org-start')]) : null, note(about));
  },
  'org-name': (S, D) => formPage(S, 'org-name', 'Its name', { cls: 'st-org-name', save: 'Save the name', run: async (v) => { need(v.name, 'name', 'Type a name.'); await S.store.save('config', 'config-org', { kind: 'org', key: 'org', name: v.name }); return `${v.name}: saved.`; } },
    h('div', { class: 'group' }, field('Name', input('name', { value: D.get('config-org')?.name ?? '', maxlength: '60', placeholder: 'Your atelier' }))), note('Every device of the organization shows it. On GitHub it is encrypted, like everything else.')),
  async 'org-join'(S, D) {
    if (!decides(S)) return page('Join an organization', '', note(ASK));
    const { own, parts } = await shared(S, D);
    return formPage(S, 'org-join', 'Join an organization', { cls: 'st-org-join', save: 'Ask to join', saveCls: 'st-org-ask', run: async (v, _, el) => {
      const id = idFrom(v.id);
      need(id, 'id', 'An ID has eight letters and figures, like K7QX-3MPA. It has no O, 0, I or 1.');
      need(!(await onPhone(S)).some((x) => x.T.org?.id === id), 'id', 'This phone is in that one already.');
      await S.reach(id);
      return enter(S, id, { ask: id }, chosen(S, own, v), el, async (N, r) => (r.state === 'in' ? `In the organization ${await N.orgName()}.` : 'Asked. Its owner compares this phone\'s safety code and lets it in: the code is in Settings.'));
    } }, h('div', { class: 'group' }, field('Organization ID', input('id', { autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'K7QX-3MPA', maxlength: '12' }))), note('Its owner has the ID in Studio › Settings. Knowing it gives no access: the owner lets each device in.'),
    ...(parts ?? (nothing(own) ? [] : [...along(own, ['all', 'match', 'pick', 'none']), books(own)])));
  },
  async 'org-start'(S, D) {
    if (!decides(S)) return page('Start an organization', '', note(ASK));
    const { own, parts } = await shared(S, D);
    return formPage(S, 'org-start', 'Start an organization', { cls: 'st-org-start', save: 'Start it', saveCls: 'st-org-go', run: async (v, _, el) => {
      need(v.name, 'name', 'Give it a name.'); await S.reach();
      const id = newId();
      return enter(S, id, { start: id }, chosen(S, own, v), el, async (N) => { await N.store.save('config', 'config-org', { kind: 'org', key: 'org', name: v.name }); return `${v.name} is started. Its ID is ${spoken(N.org.id)}.`; });
    } }, h('div', { class: 'group' }, field('Name', input('name', { maxlength: '60', placeholder: 'Your atelier' }))), note(`${about} This phone is its owner's: you let the other devices in, and give each its role.`),
    ...(parts ?? (nothing(own) ? [] : [...along(own, ['all', 'pick', 'none'], 'all', FIRST), ours(own)])));
  },
  /** Somebody let this phone in (`id`: the branch): what comes along, or staying out. */
  async 'org-share'(S, D, { id: branch }) {
    const i = S.invites?.find((x) => x.branch === branch), name = i?.id ? spoken(i.id) : 'An organization';
    if (!i) return null;
    if (!i.role) return page(name, 'This phone asks to join', note(`Its owner gave this phone a role and lets it in on their own device, after comparing this safety code: ${await safetyCode(S.pair.publicRaw)}.`));
    const { own, parts } = await shared(S, D), r = ROLES[i.role];
    const p = formPage(S, `org-share:${branch}`, name, { sub: `Its owner let this phone in, as ${r.name}`, cls: 'st-org-share', save: 'Join it', saveCls: 'st-org-yes', run: async (v, _, el) => {
      return enter(S, i.id, { accept: i }, chosen(S, own, v), el, async (N) => { S.invites = N.invites = S.invites.filter((x) => x !== i); return `This phone is in ${await N.orgName()} now, as ${r.name}.`; });
    } }, note(`Nothing of this phone went there, and nothing came from there.${r.finance || !own.studio || S.org ? '' : ` ${r.name} sees no prices and no money: what the Studio here has of them stays on this phone, out of sight, unless you choose Nothing.`}`), ...(parts ?? [...along(own, ['all', 'match', 'pick', 'none']), books(own)]));
    p.nodes.push(section('', [button('No, stay out of it', async () => { await decline(branch); S.invites = S.invites.filter((x) => x !== i); await S.done(); S.ctx.toast('This phone stays out of it. You can still join it with its ID.'); }, 'cell cell-button st-org-no')]));
    return p;
  },
  /** Which of one's own clients are shared, chosen again. */
  async 'org-clients'(S, D) {
    if (!decides(S) || S.place?.state !== 'in' || !can(S.role, 'designs')) return null;
    const own = await ownThings(S, D);
    return formPage(S, 'org-clients', 'Which of my clients are shared', { sub: await S.orgName(), cls: 'st-org-clients', save: 'Save', saveCls: 'st-org-chosen', run: async (v, _, el) => {
      const back = staying(own, v.share, ticked(el)).filter((c) => c.client && !c.off);
      if (back.length && !S.ctx.confirm(`Take ${plural(back.length, 'client')} back? ${back.length === 1 ? 'It stays' : 'They stay'} on this phone only, and ${back.length === 1 ? 'goes' : 'go'} from the other devices, your own too. ${back.length === 1 ? 'It was' : 'They were'} shared already: an owner can bring ${back.length === 1 ? 'it' : 'them'} back from the Audit Log.`)) return null;
      await choose(S, own, v.share, ticked(el)); S.soon(300);
      const kept = v.share === 'match' ? own.clients.filter((c) => c.why && !c.common).length : 0;
      return `Saved.${back.length ? ` ${plural(back.length, 'client')} ${back.length === 1 ? 'stays' : 'stay'} on this phone only.` : ''}${kept ? ` ${plural(kept, 'client')} with an order, an estimate or a design ${kept === 1 ? 'is' : 'are'} still shared.` : ''}`;
    } }, ...along(own, ['all', 'match', 'pick'], S.share));
  },
};

/** On a client's page in an organization: that they are on this phone only, and the way to change it; nothing for one who is also somebody else's, or has work there. */
export async function localPart(S, D, c) {
  const own = S.place?.state === 'in' && can(S.role, 'designs') ? (await ownThings(S, D)).clients.find((x) => x.client === c.id) : null;
  if (!own || (!c.local && (own.why || own.common))) return null;
  return section('', [button(c.local ? `Share with ${await S.orgName()}` : 'Keep on this phone only', async () => {
    const says = await shareOne(S, own.id, !!c.local);
    S.became(c.id, (await linksOf(S))[own.id]?.client); await S.redraw(); S.ctx.toast(says);
  }, 'cell cell-button st-client-local')], c.local ? note('On this phone only. An order, an estimate or a design for this client shares them with the organization.', 'st-local') : null);
}
/** What a list says of such a client. */
export const LOCAL = 'On this phone only';

// ---------- let in while nobody looked ----------
let told = false; // said once each time the app is opened
/** With the page of the organizations open: look again, at most once a minute, and show what came. */
function lookAgain(S) {
  if (!navigator.onLine || !decides(S) || Date.now() - (S.sought ?? 0) < 60000) return;
  S.sought = Date.now();
  look(S.ctx).then((l) => { const was = JSON.stringify(S.invites ?? []); S.invites = l; if (JSON.stringify(l) !== was) S.redraw(); }, () => {}); // without a connection there is nothing to say
}
/** Once after the app was opened, and each hour: the other organizations on this phone sync too, and it looks whether somebody let it in. */
export async function around(ctx) {
  const S = await session(ctx);
  for (const room of rooms()) if (room !== S.room) { const T = await session(ctx, room); if (T.place) await T.sync().catch(() => null); } // what is wrong there is said when it is opened
  await invited(ctx);
}
/** [[room, its organization's name]], for the Dressmaker. */
export const roomNames = async (ctx) => (await onPhone(await session(ctx))).map(({ room, name }) => [room, name]);
/** One client of the Dressmaker (`id`: its profile) is shared with the organization from now on, or is on this phone only. Returns what to say. */
export async function shareOne(S, id, share) {
  const c = (await ownThings(S, await S.data())).clients.find((x) => x.id === id), org = await S.orgName();
  if (!c) return '';
  if (share) { await shareAgain(S, [c]); await linkProfiles(S); S.soon(300); return org ? `${c.name} is shared with ${org}.` : `${c.name} is an ordinary client of the Studio here now.`; }
  if (c.why || c.common) return c.why ? `${c.name} has ${c.why} there, so this client stays shared.` : `${c.name} is somebody else's client, so this one stays shared.`;
  if (c.client && !(await S.whole.origins('client')).get(c.client)?.alone && !S.ctx.confirm(`Take ${c.name} back? This client stays on this phone only, and goes from the other devices, your own too. An owner can bring it back from the Audit Log.`)) return `${c.name} is still shared.`;
  await keepHere(S, [c]); if (S.share === 'all') await S.setShare('pick'); S.soon(300);
  return `${c.name} stays on this phone only.`;
}
/** Look whether somebody let this phone in. With nothing of its own on it, and one organization only, it is in at once; otherwise its person is asked. */
export async function invited(ctx) {
  const invites = await look(ctx), main = await session(ctx, ''), S = await session(ctx), [first, ...more] = invites.filter((i) => i.role);
  main.invites = S.invites = invites;
  if (!first) return;
  if (!main.org && !more.length && nothing(await ownThings(main, await main.data()))) {
    await main.sync({ manual: true, accept: first }); main.invites = S.invites = invites.filter((i) => i !== first);
    await ctx.refresh(); ctx.toast(`This phone is in the organization ${await main.orgName()} now, as ${ROLES[main.place.role].name}.`);
  } else if (!told) { told = true; ctx.toast(`An organization let this phone in, as ${ROLES[first.role].name}. Nothing of this phone has gone there.`, 'Look', () => ctx.openStudio('organization')); }
}
/** The name of what is open, over every tab, with the way to the others: only where this phone has more than one. */
export async function orgLine(S, root) {
  const several = rooms().length > 1, name = several && ((await S.orgName()) || 'This phone only');
  let el = root.querySelector('.st-org-now');
  if (!several) { el?.remove(); return; }
  if (!el) { el = h('button', { class: 'st-org-now', type: 'button' }); root.prepend(el); }
  el.onclick = () => { S.tapped = null; return S.go('organization'); }; el.textContent = name; el.setAttribute('aria-label', `${name}: the open organization. Open another one`);
}
