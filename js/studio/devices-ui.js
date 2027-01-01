// The Studio's devices, sync and backup (story 11.0 G2, G3, G5, §4F; specs studio-data, studio-roles): a status line on
// every tab (saved on this device, or synced), and on Today the sync, the people who share this phone, the devices in the
// Studio, and the backup. Devices get their role on the class notes' Approved devices page (studioDesk); a device that asks
// can also be let in here.
import { ROLES, setRole } from './roles.js';
import { remote } from './sync.js';
import * as K from './link.js';
import * as B from './backup.js';
import { session } from './session.js';
import { h, field, input, select, group, button, today } from './kit.js';

export const roleOptions = Object.entries(ROLES).map(([k, r]) => [k, r.name]);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const at = (iso) => { const d = new Date(iso); return d.toDateString() === new Date().toDateString() ? `at ${d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : `on ${d.toLocaleDateString()}`; };
const codeHere = (S) => K.safetyCode(S.pair.publicRaw);
/** What a role decides, in words. */
const roleSays = ({ name, finance, tabs, manage }) => { const t = tabs.map((x) => x[0].toUpperCase() + x.slice(1)); return `${name}: sees ${t.slice(0, -1).join(', ')} and ${t.at(-1)}, ${finance ? 'with prices and money' : 'no prices or money'}${manage ? ', and gives the others their role' : ''}.`; };

/** What the sync has to say: '' for a device on its own. */
export async function syncText(S) {
  const state = S.place?.state, n = await S.whole.waiting(), last = await S.box.get('last');
  if (state === 'asked') return `This device asked to join the Studio: its owner lets it in (safety code ${await codeHere(S)}).`;
  if (state === 'out') return 'This device was taken out of the Studio: what is here stays, and nothing new arrives.';
  if (state !== 'in') return '';
  if (S.trouble) return S.trouble;
  if (n) return `${plural(n, 'change')} saved on this device, ${navigator.onLine ? 'not sent yet' : 'sent once it is back online'}.`;
  return last ? `Synced ${at(last)}.` : 'Not synced yet.';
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
/** The section, drawn on Today after the cards. After an action the page and its tabs are drawn again (`S.ctx.refresh`), unless something is half typed. */
export async function devicesSection(S) {
  const state = S.place?.state;
  const syncNow = async (e) => {
    const tapped = e.currentTarget, label = tapped.textContent;
    let says;
    tapped.disabled = true; tapped.textContent = 'Syncing…';
    try {
      const r = await syncByHand(S);
      says = r.state === 'asked' ? `Asked to join: the Studio's owner lets this device in. Its safety code is ${await codeHere(S)}.` : r.state === 'busy' ? 'The app is syncing in another tab.'
        : `Synced: ${r.sent} sent, ${r.received} received${r.sealed ? ` (${plural(r.sealed, 'file')} kept sealed from this role)` : ''}.${r.unread ? ` ${plural(r.unread, 'file')} from another device cannot be read here yet.` : ''}`;
    } catch (err) { says = err.message; }
    tapped.disabled = false; tapped.textContent = label;
    await S.ctx.refresh(); S.ctx.toast(says); // said once the screen shows it
  };
  const out = [...group('Sync between devices',
    state ? statusLine(S, 'cell muted st-sync-state') : h('div', { class: 'cell muted st-sync-state', text: 'The Studio is on this device only. The first device to share it is its owner\'s; the others ask to join.' }),
    button(SYNC_BUTTON[state] ?? 'Share the Studio, or ask to join it', syncNow, 'cell cell-button st-sync'),
    state ? h('div', { class: 'cell' }, h('span', { class: 'cell-label', text: 'This device\'s safety code' }), h('span', { class: 'cell-value st-code', text: await codeHere(S) })) : null),
  state ? h('p', { class: 'footnote', text: 'The Studio\'s owner sees the same six digits for this device in Class notes › Approved devices, and compares them before letting it in.' }) : null].filter(Boolean);
  if (S.store.unreadable.size) out.push(h('p', { class: 'footnote st-unreadable', text: `${plural(S.store.unreadable.size, 'record')} on this device cannot be opened with its keys: sync, or restore a backup.` }));
  if (!ROLES[S.role].manage) return out;

  const people = S.ctx.people();
  if (people.length > 1) { // a phone several people share: the owner gives each their role
    const rows = people.map((p) => {
      const now = p.id === S.user ? S.role : S.roles()[p.id] ?? 'seamstress', sel = select('role', roleOptions, now, `Role for ${p.name}`);
      sel.addEventListener('change', async () => {
        try {
          S.saveRoles(setRole(S.roles(), p.id, sel.value, S.user)); // read fresh: another tab may have changed them
          if (p.id === S.user) S.open(); // your own role: its keys and tabs now
          await S.ctx.refresh(); S.ctx.toast(`${p.name} is now ${ROLES[sel.value].name}.`);
        } catch (e) { sel.value = now; S.ctx.toast(e.message); }
      });
      return h('div', { class: 'cell st-person' }, h('span', { class: 'cell-label', text: `${p.name}${p.id === S.user ? ' (you)' : ''}` }), sel);
    });
    out.push(...group('People on this phone', ...rows), h('p', { class: 'footnote', text: 'Each person opens the Studio with their role. A role without money sees no prices here, but the money key is on the phone itself: to keep money apart, give that person their own phone.' }));
  }

  if (state === 'in') {
    const box = h('div', { id: 'st-devices' });
    out.push(...group('Devices in the Studio', button(S.asking ? `${plural(S.asking, 'device asks', 'devices ask')} to join: show` : 'Show the devices and their roles', () => drawDevices(S, box).catch((e) => S.ctx.toast(e.message)), 'cell cell-button st-devices-show')), box);
  }

  const pass = input('pass', { type: 'password', autocomplete: 'new-password' }), picker = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': 'Backup file' });
  const mine = state === 'in' && S.place.role === 'owner', kept = Object.values(S.me.good?.backups ?? {}).map((b) => b.at).sort().at(-1); // the backups that make a new phone the owner
  out.push(...group('Backup', field('Passphrase (10+ characters; keep it apart from the file)', pass),
    button('Save a backup', async () => {
      try {
        const back = mine ? { ...(await B.backupPair()), root: S.me.root } : null, text = await B.backup(S.whole, S.all, pass.value, { back });
        await S.ctx.deliver(new Blob([text], { type: 'application/json' }), `tdr-studio-backup-${today()}.json`);
        pass.value = '';
        const sorry = back && await remoteOf(S).then((rem) => K.addBackup(rem, S.me, back)).then(() => '', (e) => e.message);
        await S.ctx.refresh();
        S.ctx.toast(sorry ? `Backup saved: it opens your records, but it cannot make a new phone the Studio's owner. Save one again later for that. (${sorry})` : 'Backup saved: the records stay encrypted; the passphrase opens it.');
      } catch (e) { S.ctx.toast(e.message); }
    }, 'cell cell-button st-backup'),
    button('Restore a backup', () => { if (pass.value) picker.click(); else S.ctx.toast('Type the backup\'s passphrase first.'); }, 'cell cell-button st-restore')), picker,
  ...(mine ? [h('p', { class: 'footnote st-backup-state', text: kept ? `Last backup ${at(kept)}. If this phone is lost, a new one with the backup is the Studio's owner again.` : 'No backup yet. If this phone is lost, only a backup makes a new phone the Studio\'s owner: save one, and keep it off this phone.' })] : []));
  picker.onchange = async () => {
    const f = picker.files[0]; picker.value = '';
    try {
      const got = await B.readBackup(await f.text(), pass.value);
      if (state !== 'in') { await S.setKeys(await K.keepOld(got.keys, S.all, { own: true })); await S.box.put('back', got.back); } // a new device takes the backup's keys, and is the Studio's owner again at its next sync
      const n = await B.restoreInto(S.whole, got);
      pass.value = ''; await S.ctx.refresh(); S.ctx.toast(`Restored ${plural(n.restored, 'record')}: what was newer here is kept.${n.unread ? ` ${plural(n.unread, 'record')} could not be opened.` : ''}`); S.soon(1000);
    } catch (e) { S.ctx.toast(e.message); }
  };
  return out;
}

const remoteOf = async (S) => {
  const token = await S.ctx.token();
  if (!token) throw new Error('The Studio\'s devices need a GitHub token: share one in About › Publishing.');
  if (!S.me.root) await S.sync({ manual: true }); // in from before 1.54: the owner's signature goes on the list first
  return remote({ token, repo: await S.ctx.repo() });
};
/** Who is in and who asks. A device on the notes' Approved devices page gets its role there; any other one here. */
async function drawDevices(S, box) {
  const rem = await remoteOf(S), file = await K.ownerFile(rem, S.me), again = () => drawDevices(S, box);
  const run = (fn, done) => async () => { try { await fn(); await again(); S.soon(300); S.ctx.toast(done()); } catch (e) { S.ctx.toast(e.message); } };
  const listed = (x) => (x.appDev && S.ctx.deviceName(x.appDev)) || '', nameOf = (d, x) => (d === S.device ? 'This device' : listed(x) || `Device ${d.slice(0, 6)}`);
  const asking = await Promise.all(Object.entries(file.requests ?? {}).map(async ([d, r]) => {
    const name = nameOf(d, r), role = select('role', roleOptions, file.presets?.[r.appDev] ?? 'seamstress', `Role for ${name}`);
    return h('div', { class: 'cell st-request' }, h('span', { class: 'cell-label', text: `${name} asks to join · safety code ${await K.requestCode(r)}` }), role,
      button('Let in', run(() => K.giveRole(rem, S.me, { device: d }, role.value, { admit: true }), () => `${name} is in, as ${ROLES[role.value].name}.`), 'nav-text st-admit'),
      button('Refuse', run(() => K.takeOut(rem, S.me, { device: d }, { refuse: true }), () => `${name} was refused.`), 'nav-text danger st-refuse'));
  }));
  const ins = await Promise.all(Object.entries(file.devices).map(async ([d, x]) => {
    const name = nameOf(d, x), label = h('span', { class: 'cell-label', text: `${name} · safety code ${await K.memberCode(x)}` });
    if (d === S.device || listed(x)) return h('div', { class: 'cell st-member' }, label, h('span', { class: 'badge', text: ROLES[x.role].name }));
    const role = select('role', roleOptions, x.role, `Role for ${name}`);
    role.addEventListener('change', run(() => K.giveRole(rem, S.me, { device: d }, role.value), () => `${name} is now ${ROLES[role.value].name}.`));
    return h('div', { class: 'cell st-member' }, label, role, button('Take out', async () => {
      if (confirm(`Take ${name} out of the Studio? It keeps what it has, but gets nothing new.`)) await run(() => K.takeOut(rem, S.me, { device: d }), () => `${name} is out; the Studio has new keys.`)();
    }, 'nav-text danger st-dismiss'));
  }));
  box.replaceChildren(...(asking.length ? group('Asking to join', ...asking) : []), ...group('In the Studio', ...ins, button('Open Approved devices', S.ctx.openDevices, 'cell cell-button st-open-devices')),
    h('p', { class: 'footnote', text: 'Set each device\'s role in Class notes › Approved devices: tap the device. An asking device shows a safety code: let it in when it is the same as here.' }));
}

const WHY = { // why a role cannot be given here, and what to do
  none: 'The Studio is on this device only, so no other device has a role in it yet. Open it, and under Today tap “Share the Studio, or ask to join it”.',
  asked: 'This device asked to join the Studio itself. Its owner lets it in on their own device, on this same page.', out: 'This device is not in the Studio any more. To ask again, open the Studio, and under Today tap “Ask to join again”.',
  in: 'Only the Studio\'s owner gives roles, on their own device, on this same page.',
};
/**
 * The Studio on the notes' Approved devices page: each approved device's place in it with its role and safety code (`stateOf`;
 * absent where this device cannot know), and for its owner (`can`) giving a role (`give`), letting in the one that asks
 * (`admit`) and taking out (`takeOut`). `why`: when they cannot be given here, the reason and what to do; `next`: that is in
 * the Studio. `here`: this device's own id there, `code`: its own code. A device that is in, or asked, syncs first: so opening
 * the page is enough for the owner's phone to be the owner again (link.js join).
 */
export async function studioDesk(ctx) {
  const S = await session(ctx);
  let trouble = '', rem = null, file = null;
  if (S.place?.role) await S.sync().then((r) => r?.changed && ctx.refresh(), (e) => { trouble = e.message; });
  const state = S.place?.state ?? 'none', owner = state === 'in' && S.role === 'owner' && S.place.role === 'owner'; // the Studio's owner on the sync branch, not only on this phone
  if (state === 'in') try { rem = await remoteOf(S); file = await (owner ? K.ownerFile : K.signedFile)(rem, S.me); } catch (e) { trouble = e.message; }
  const act = (fn) => async (appDev, role) => { ({ file } = await fn(appDev, role)); S.soon(300); return K.deviceState(file, appDev); };
  return { here: S.appDev, code: await codeHere(S), can: owner && !!file, why: trouble || WHY[state], next: !trouble && (state === 'none' || state === 'out'),
    roles: Object.fromEntries(roleOptions), says: Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [k, roleSays(r)])), money: Object.keys(ROLES).filter((r) => ROLES[r].finance),
    stateOf: file && ((appDev) => K.deviceState(file, appDev)),
    give: act((appDev, role) => K.giveRole(rem, S.me, { appDev }, role)), admit: act((appDev, role) => K.giveRole(rem, S.me, { appDev }, role, { admit: true })),
    takeOut: act((appDev) => K.takeOut(rem, S.me, { appDev })) };
}
