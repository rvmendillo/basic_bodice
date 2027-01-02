// The Studio's devices, sync and backup (story 11.0 G2, G3, G5, §4F, 11.2; specs studio-data, studio-roles): a status line on
// every tab (saved on this device, or synced), and, from Settings, the sync, the devices in the Studio, the people who share
// this phone, and the backup. Devices get their role on the Approved devices page (studioDesk); a device that asks
// can also be let in here.
import { ROLES, setRole } from './roles.js';
import { orgRow } from './org-ui.js';
import * as K from './link.js';
import * as B from './backup.js';
import { owns, putBack } from './whole.js';
import { session } from './session.js';
import { today, plural, h, field, fileField, input, select, group, section, note, empty, button, need, at, page, formPage } from './kit.js';

export const roleOptions = Object.entries(ROLES).map(([k, r]) => [k, r.name]);
const when = (iso) => { const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? `at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : `on ${d.toLocaleDateString()}`; };
const codeHere = (S) => K.safetyCode(S.pair.publicRaw);
/** What a role decides, in words. */
const roleSays = ({ name, finance, tabs, manage }) => { const t = tabs.map((x) => (finance && x === 'today' ? 'Dashboard' : x[0].toUpperCase() + x.slice(1))); return `${name}: sees ${t.slice(0, -1).join(', ')} and ${t.at(-1)}, ${finance ? 'with prices and money' : 'no prices or money'}${manage ? ', and gives the others their role' : ''}.`; };

/** What the sync has to say: '' for a device on its own. */
export async function syncText(S) {
  const state = S.place?.state, n = await S.whole.waiting(), last = await S.box.get('last');
  if (state === 'asked') return `This device asked to join the organization: its owner lets it in (safety code ${await codeHere(S)}).`;
  if (state === 'out') return 'This device was taken out of the organization: what is here stays, and nothing new arrives.';
  if (state !== 'in') return '';
  if (S.trouble) return S.trouble;
  if (n) return `${plural(n, 'change')} saved on this device, ${navigator.onLine ? 'not sent yet' : 'sent once it is back online'}.`;
  return last ? `Synced ${when(last)}.` : 'Not synced yet.';
}
/** A line that follows the sync for as long as it is on screen. */
export function statusLine(S, cls = 'st-status') {
  const el = h('div', { class: cls, hidden: true });
  let shown = false;
  const draw = async () => {
    if (el.isConnected) shown = true; else if (shown) { S.told.delete(draw); return; }
    const text = await syncText(S);
    el.textContent = text; el.hidden = !text;
  };
  S.told.add(draw); draw();
  return el;
}

/** Sync, as asked by hand. When another device started the Studio on GitHub again, the person here says which one stays. */
async function syncByHand(S) {
  try { return await S.sync({ manual: true }); } catch (e) {
    if (!e.stranger) throw e;
    const owner = !!S.me.good;
    if (!confirm(`${e.message} ${owner ? 'Put this phone\'s Studio back? The other device then asks to join it.' : 'Ask to join it, if its owner told you so? What is on this device stays, and goes to it too.'}`)) throw e;
    if (!owner) await S.forget();
    return S.sync({ manual: true, force: owner });
  }
}
const SYNC_BUTTON = { in: 'Sync now', asked: 'Check again', out: 'Ask to join again' };
/** What the devices that ask to join say to the Studio's owner: '' when none does. */
export const asking = (S) => (S.asking && ROLES[S.role].manage && S.place?.state === 'in' ? plural(S.asking, 'device asks to join', 'devices ask to join') : '');
/** The sync, for Settings: how it stands, and the button. */
export function syncCells(S) {
  const state = S.place?.state;
  if (!state) return [h('div', { class: 'cell muted st-sync-state', text: 'What is recorded here stays on this phone, and in your own backup on GitHub.' })];
  const syncNow = async (e) => {
    const tapped = e.currentTarget, label = tapped.textContent;
    let says;
    tapped.textContent = 'Syncing…';
    try {
      const r = await syncByHand(S);
      says = r.state === 'asked' ? `Asked to join: the Studio's owner lets this device in. Its safety code is ${await codeHere(S)}.` : r.state === 'busy' ? 'The app is syncing in another tab.'
        : `Synced: ${r.sent} sent, ${r.received} received${r.sealed ? ` (${plural(r.sealed, 'file')} kept sealed from this role)` : ''}.${r.unread ? ` ${plural(r.unread, 'file')} from another device cannot be read here yet.` : ''}`;
    } catch (err) { says = err.message; }
    tapped.textContent = label;
    await S.ctx.refresh(); S.ctx.toast(says); // said once the screen shows it
  };
  const code = h('span', { class: 'cell-value st-code' });
  codeHere(S).then((c) => { code.textContent = c; });
  return [statusLine(S, 'cell muted st-sync-state'), button(SYNC_BUTTON[state], syncNow, 'cell cell-button st-sync'), h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: 'This device\'s safety code' }), code)];
}
/** Records that the keys here do not open, said in Settings. */
export const unreadable = (S) => (S.store.unreadable.size ? note(`${plural(S.store.unreadable.size, 'record')} on this device cannot be opened with its keys: sync, or restore a backup.`, 'st-unreadable') : null);

/** The devices in the Studio, read from GitHub when the page is opened (`p`), and again when one more asks to join. */
function devicesBox(S, p) {
  const was = S.devicesBox;
  if (was?.page === p && was.asking === S.asking) return was.el;
  const el = h('div', { id: 'st-devices' }, ...(was?.page === p ? was.el.childNodes : [h('p', { class: 'footnote', text: 'Reading the list…' })]));
  S.devicesBox = { page: p, asking: S.asking, el };
  drawDevices(S, el).catch((e) => { S.devicesBox = null; el.replaceChildren(note(e.message, 'st-wrong')); });
  return el;
}
/** Whether this phone's backup can make a new one the Studio's owner. */
/** When the last backup that can do that was saved: '' for none, or on a phone that is not the owner's. */
export const lastBackup = (S) => { const at_ = Object.values(S.me.good?.backups ?? {}).map((b) => b.at).filter(Boolean).sort().at(-1); return owns(S) ? (at_ ? `the last one ${when(at_)}` : 'none yet') : ''; };

/** The backup on GitHub (js/owncopy.js), which has the Studio in it: when the last one was made, and one now. Face ID is all it takes. */
function onGitHub(S) {
  const C = S.ctx.copies, last = h('span', { class: 'cell-value st-github-state', role: 'status' }), say_ = async () => { last.textContent = await C.state(); };
  say_();
  return [section('On GitHub', [h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: 'Last one' }), last), C.may() ? button('Back up to GitHub now', async () => { try { await C.now(); } finally { await say_(); } }, 'cell cell-button primary st-backup-github') : null, button('Turn it on or off, or restore from it', C.open, 'cell cell-button st-open-copies')]),
    note('Everything of yours on this phone, encrypted before it leaves. It needs only the Face ID passkey you open the app with: no passphrase, no token to type. It also goes by itself after changes.')];
}

export const devicePages = {
  /** The devices in a shared Studio; on a device on its own, how to share it (Find leads here either way). */
  devices: async (S, D, p) => page('Devices in the organization', await S.orgName(), S.place?.state === 'in' ? devicesBox(S, p) : group('', await orgRow(S), ...syncCells(S))),
  /** A phone several people share: the owner gives each their role. */
  people: (S) => page('People on this phone', '', h('div', { class: 'group' }, ...(S.ctx.people().length ? S.ctx.people() : [null]).map((p) => {
    if (!p) return empty('Only you so far. Whoever is added in About › Users on this device has a role here.');
    const now = p.id === S.user ? S.role : S.roles()[p.id] ?? 'seamstress', sel = select('role', roleOptions, now, `Role for ${p.name}`);
    sel.addEventListener('change', async () => {
      try {
        S.saveRoles(setRole(S.roles(), p.id, sel.value, S.user)); // read fresh: another tab may have changed them
        if (p.id === S.user) S.open(); // your own role: its keys and tabs now
        await S.whole.note('role', { title: `${p.name}: ${ROLES[sel.value].name}` }); await S.ctx.refresh(); S.ctx.toast(`${p.name} is now ${ROLES[sel.value].name}.`);
      } catch (e) { sel.value = now; S.ctx.toast(e.message); }
    });
    return h('label', { class: 'cell st-person' }, h('span', { class: 'cell-label', text: `${p.name}${p.id === S.user ? ' (you)' : ''}` }), sel);
  })), note('Each person opens the Studio with their role. A role without money sees no prices here, but the money key is on the phone itself: to keep money apart, give that person their own phone.')),
  backup(S) {
    const mine = S.ctx.passkey.here(); // they open the app with a passkey: it opens the file too, and a passphrase is for where that passkey is not
    const save = async (v) => {
      const face = mine ? await S.ctx.passkey.use().catch((e) => { if (v.pass) return null; throw e; }) : null, back = owns(S) ? { ...(await B.backupPair()), root: S.me.root } : null, text = await at_(() => B.backup(S.whole, S.all, v.pass, { back, face, org: S.org }));
      await S.ctx.deliver(new Blob([text], { type: 'application/json' }), `tdr-studio-backup-${today()}.json`); await S.whole.note('backup');
      const sorry = back && await remoteOf(S).then((rem) => K.addBackup(rem, S.me, back)).then(() => '', (e) => e.message);
      return sorry ? `Backup saved: it opens your records, but it cannot make a new phone the Studio's owner. Save one again later for that. (${sorry})` : `Backup saved: the records stay encrypted; ${[face && 'your Face ID', v.pass && 'the passphrase'].filter(Boolean).join(' or ')} opens it.`;
    };
    const p = formPage(S, 'backup', 'Save a backup', { sub: lastBackup(S), cls: 'st-backup-form', save: 'Save the backup file', saveCls: 'st-backup', run: save }, h('h3', { class: 'group-title', text: 'In a file' }), h('div', { class: 'group' }, field('Passphrase', input('pass', { type: 'password', autocomplete: 'new-password', placeholder: mine ? 'Optional' : '10 or more characters' }))),
      note(`Everything in the Studio, encrypted: the records, the photos, the audit log and their keys. ${mine ? 'It opens with the Face ID passkey you open the app with: nothing new to set up or to remember. With a passphrase of 10 or more characters it also opens where that passkey is not.' : 'Keep the passphrase apart from the file: without it nothing in the file can be read.'}${owns(S) ? ' If this phone is lost, a new one with the backup is the Studio\'s owner again.' : ''}`));
    p.nodes.unshift(...onGitHub(S));
    return p;
  },
  restore(S) {
    const restore = async (v, _, el) => {
      const f = el.querySelector('[name="file"]').files[0];
      need(f, 'file', 'Choose the backup file.');
      const text = await f.text(), id = v.pass ? null : B.passkeyOf(text);
      need(id || v.pass, 'pass', 'Type the backup\'s passphrase.');
      const got = id ? await at('file', async () => B.readBackup(text, '', await S.ctx.passkey.of(id))) : await at_(() => B.readBackup(text, v.pass));
      const n = await putBack(S, got);
      return `Restored ${plural(n.restored, 'record')}: what was newer here is kept.${n.unread ? ` ${plural(n.unread, 'record')} could not be opened.` : ''}`;
    };
    return formPage(S, 'restore', 'Restore a backup', { cls: 'st-restore-form', save: 'Restore it', saveCls: 'st-restore', run: restore }, h('div', { class: 'group' }, fileField('Backup file', 'file', { accept: 'application/json,.json' }), field('Its passphrase', input('pass', { type: 'password', autocomplete: 'off', placeholder: 'If it has one' }))),
      note('What is in the file is added to what is here. Where both have a record, what was changed last stays.'));
  },
};
/** What is wrong with a passphrase is said at its field. */
const at_ = (fn) => at('pass', fn);

const remoteOf = async (S) => {
  if (!await S.ctx.token()) throw new Error('The organization\'s devices need a GitHub token: share one in About › Publishing.');
  if (!S.me.root) await S.sync({ manual: true }); // in from before 1.54: the owner's signature goes on the list first
  return S.remote();
};
/** Who is in and who asks. A device on the notes' Approved devices page gets its role there; any other one here. */
async function drawDevices(S, box) {
  const rem = await remoteOf(S), file = await K.ownerFile(rem, S.me), again = () => drawDevices(S, box);
  const run = (fn, done, what) => async () => { try { await fn(); await S.whole.note(...what()); await again(); S.soon(300); S.ctx.toast(done()); } catch (e) { S.ctx.toast(e.message); } };
  const listed = (x) => (x.appDev && S.ctx.deviceName(x.appDev)) || '', nameOf = (d, x) => (d === S.device ? 'This device' : listed(x) || `Device ${d.slice(0, 6)}`);
  const asks = await Promise.all(Object.entries(file.requests ?? {}).map(async ([d, r]) => {
    const name = nameOf(d, r), role = select('role', roleOptions, file.presets?.[r.appDev] ?? 'seamstress', `Role for ${name}`);
    return h('div', { class: 'cell st-request' }, h('span', { class: 'cell-label', text: `${name} asks to join · safety code ${await K.requestCode(r)}` }), role,
      button('Let in', run(() => K.giveRole(rem, S.me, { device: d }, role.value, { admit: true }), () => `${name} is in, as ${ROLES[role.value].name}.`, () => ['admit', { title: `${name}, as ${ROLES[role.value].name}` }]), 'nav-text st-admit'),
      button('Refuse', run(() => K.takeOut(rem, S.me, { device: d }, { refuse: true }), () => `${name} was refused.`, () => ['takeout', { title: `${name}: refused` }]), 'nav-text danger st-refuse'));
  }));
  const ins = await Promise.all(Object.entries(file.devices).map(async ([d, x]) => {
    const name = nameOf(d, x), label = h('span', { class: 'cell-label', text: `${name} · safety code ${await K.memberCode(x)}` });
    if (d === S.device || listed(x)) return h('div', { class: 'cell st-member' }, label, h('span', { class: 'badge', text: ROLES[x.role].name }));
    const role = select('role', roleOptions, x.role, `Role for ${name}`);
    role.addEventListener('change', run(() => K.giveRole(rem, S.me, { device: d }, role.value), () => `${name} is now ${ROLES[role.value].name}.`, () => ['role', { title: `${name}: ${ROLES[role.value].name}` }]));
    return h('div', { class: 'cell st-member' }, label, role, button('Take out', async () => {
      if (confirm(`Take ${name} out of the organization? It keeps what it has, but gets nothing new.`)) await run(() => K.takeOut(rem, S.me, { device: d }), () => `${name} is out; the organization has new keys.`, () => ['takeout', { title: name }])();
    }, 'nav-text danger st-dismiss'));
  }));
  box.replaceChildren(...(asks.length ? group('Asking to join', ...asks) : []), ...group('In the organization', ...ins, button('Open Approved devices', S.ctx.openDevices, 'cell cell-button st-open-devices')),
    h('p', { class: 'footnote', text: 'Set each device\'s role in About › Approved devices: tap the device. An asking device shows a safety code: let it in when it is the same as here.' }));
}

const WHY = { // why a role cannot be given here, and what to do
  none: 'This device is in no organization, so it gives no roles. To share the Studio with other devices, open it, and under Settings tap “Start an organization”.',
  asked: 'This device asked to join an organization itself. Its owner lets it in on their own device, on this same page.', out: 'This device is not in the organization any more. To ask again, open the Studio, and under Settings tap “Ask to join again”.',
  in: 'Only the organization\'s owner gives roles, on their own device, on this same page.',
};
/**
 * The Studio on the notes' Approved devices page: each approved device's place in it with its role and safety code (`stateOf`;
 * absent where this device cannot know), and for its owner (`can`) giving a role (`give`), letting in the one that asks
 * (`admit`), one that is approved right now, whose safety code was compared (`vouch`), and taking out (`takeOut`). `org`: the
 * open organization, { id, name }. `why`: when they cannot be given here, the reason and what to do; `next`: that is in
 * the Studio. `here`: this device's own id there, `code`: its own code. A device that is in, or asked, syncs first: so opening
 * the page is enough for the owner's phone to be the owner again (link.js join).
 */
export async function studioDesk(ctx) {
  const S = await session(ctx);
  let trouble = '', rem = null, file = null;
  if (S.place?.role) await S.sync().then((r) => r?.changed && ctx.refresh(), (e) => { trouble = e.message; });
  const state = S.place?.state ?? 'none', owner = state === 'in' && S.role === 'owner' && S.place.role === 'owner'; // the Studio's owner on the sync branch, not only on this phone
  if (state === 'in') try { rem = await remoteOf(S); file = await (owner ? K.ownerFile : K.signedFile)(rem, S.me); } catch (e) { trouble = e.message; }
  const act = (fn, done) => async (appDev, role) => { ({ file } = await fn(appDev, role)); await S.whole.note(done, { title: [ctx.deviceName(appDev), role && ROLES[role].name].filter(Boolean).join(', as ') }); S.soon(300); return K.deviceState(file, appDev); };
  return { here: S.appDev, code: await codeHere(S), org: state === 'in' ? { id: S.org?.id ?? null, name: await S.orgName() } : null, can: owner && !!file, why: trouble || WHY[state], next: !trouble && (state === 'none' || state === 'out'),
    roles: Object.fromEntries(roleOptions), says: Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, roleSays(r)])), money: Object.keys(ROLES).filter((r) => ROLES[r].finance),
    stateOf: file && ((appDev) => K.deviceState(file, appDev)),
    give: act((appDev, role) => K.giveRole(rem, S.me, { appDev }, role), 'role'), admit: act((appDev, role) => K.giveRole(rem, S.me, { appDev }, role, { admit: true }), 'admit'),
    takeOut: act((appDev) => K.takeOut(rem, S.me, { appDev }), 'takeout'),
    vouch: (key, role) => act(() => K.vouch(rem, S.me, key, role), role ? 'admit' : 'known')(key.appDev, role) };
}
