// The Studio's devices, sync and backup screen (story 11.0 G2, G5, G6, §4F): on Today, for every role. Sync now sends
// this device's sealed changes and takes the others'; a new device asks to join, and the owner lets it in with a role
// (the role decides which keys it receives), changes a role, or takes a lost device out. The owner can save a backup
// (the records as sealed, the keys under a passphrase) and restore one.
import { ROLES, setRole } from './roles.js';
import * as K from './link.js';
import { h, field, input, select, group, button, empty } from './kit.js';

const roleOptions = Object.entries(ROLES).map(([k, r]) => [k, r.name]);

/** Sync once now, joining first: { state, sent?, received?, skipped? }. Adopts the Studio's keys the first time it is let in. */
export async function syncNow(S) {
  const repo = await S.ctx.repo(), token = await S.ctx.token?.();
  if (!token) throw new Error('Sync needs the GitHub token: keep it in About › Publishing (or open the class notes once, for the shared one).');
  const rem = K.remote({ token, repo });
  const j = await K.join({ rem, device: S.device, pair: S.pair, user: S.user, keys: S.keys });
  if (j.state === 'asked') return { state: 'asked' };
  const fresh = j.state === 'member' && (await S.box.get('gen') ?? 0) !== j.gen; // keys changed since (a device was taken out)
  if (j.state === 'member' && (!(await S.box.get('joined')) || fresh)) { // first time in: this device's records move to the Studio's keys
    await K.rekey(S.store.backend, S.keys, j.keys); await S.saveKeys(j.keys); await S.box.put('outbox', []);
    await S.box.put('joined', true); await S.box.put('gen', j.gen); S.setRole(j.role); await S.reopen(j.keys);
    for (const r of await S.store.backend.all()) await S.requeue(r); // what was made here before joining goes to the others
  } else if (j.state === 'owner') await S.box.put('joined', true);
  return { state: j.state, ...(await K.syncRound({ rem, box: S.box, store: S.store, keys: S.keys, device: S.device })) };
}

/** The section, drawn in `root` (after Today's cards). `redraw()` draws Today again. */
export async function devicesSection(S, redraw) {
  const wait = await K.waiting(S.box), last = await S.box.get('last');
  const out = [...group('Sync between devices',
    h('div', { class: 'cell muted st-sync-state', text: `${wait ? `${wait} change${wait === 1 ? '' : 's'} saved on this device, waiting to sync` : 'Nothing waiting'}${last ? ` · last synced ${new Date(last).toLocaleString()}` : ''}.` }),
    button('Sync now', async () => {
      try {
        const r = await syncNow(S);
        S.ctx.toast(r.state === 'asked' ? 'Asked to join the Studio: the owner lets this device in from their Today.' : `Synced: ${r.sent} sent, ${r.received} received${r.skipped ? ` (${r.skipped} kept sealed from this role)` : ''}.`);
      } catch (e) { S.ctx.toast(e instanceof TypeError ? 'Sync needs the internet: your changes stay saved here.' : e.message); }
      await redraw();
    }, 'cell cell-button st-sync'))];
  if (!ROLES[S.role].manage) return out;
  const people = S.ctx.people?.() ?? [];
  if (people.length > 1) { // a phone several people share: the owner gives each their role
    const rows = people.map((p) => {
      const sel = select('role', roleOptions, S.roles[p.id] ?? 'seamstress', `Role for ${p.name}`);
      sel.addEventListener('change', async () => {
        try {
          S.roles = S.saveRoles(setRole(S.loadRoles(), p.id, sel.value, S.user)); // read fresh: another tab may have changed them
          if (p.id === S.user) { S.role = sel.value; await S.reopen(S.all); } // your own role: its keys and tabs now
          await redraw(); S.ctx.toast(`${p.name} is now ${ROLES[sel.value].name}.`);
        } catch (e) { sel.value = S.roles[p.id] ?? 'seamstress'; S.ctx.toast(e.message); }
      });
      return h('div', { class: 'cell st-person' }, h('span', { class: 'cell-label', text: `${p.name}${p.id === S.user ? ' (you)' : ''}` }), sel);
    });
    out.push(...group('People on this phone', ...rows), h('p', { class: 'footnote', text: 'Each person opens the Studio with their role. On a shared phone the money key is on the phone itself: a role without money sees no prices here, but for money kept apart give that person their own phone (Devices and roles).' }));
  }
  const box = h('div', { id: 'st-devices' });
  out.push(...group('Devices and roles', button('Show the devices in the Studio', () => drawDevices(S, box).catch((e) => S.ctx.toast(e.message)), 'cell cell-button st-devices-show')), box);
  const pass = input('pass', { type: 'password', autocomplete: 'new-password', 'aria-label': 'Backup passphrase' });
  const picker = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, 'aria-label': 'Backup file' });
  out.push(...group('Backup', field('Passphrase (10+ characters; keep it apart from the file)', pass),
    button('Save a backup', async () => {
      try {
        const text = await K.backup(S.store, S.keys, pass.value);
        S.ctx.deliver(new Blob([text], { type: 'application/json' }), `tdr-studio-backup-${new Date().toISOString().slice(0, 10)}.json`);
        pass.value = ''; S.ctx.toast('Backup saved: the records stay encrypted; the passphrase opens it.');
      } catch (e) { S.ctx.toast(e.message); }
    }, 'cell cell-button st-backup'),
    button('Restore a backup', () => picker.click(), 'cell cell-button st-restore')), picker);
  picker.onchange = async () => {
    const f = picker.files?.[0]; picker.value = '';
    if (!f) return;
    try {
      const got = await K.readBackup(await f.text(), pass.value);
      if (await S.box.get('joined') && !(await K.sameKeys(got.keys, S.all))) throw new Error('This backup is from another Studio: restoring it here would stop sync. Restore it on a device that has not joined.');
      await K.rekey(S.store.backend, S.keys, got.keys); await S.saveKeys(got.keys); await S.reopen(got.keys);
      const n = await K.restoreInto(S.store.backend, got.records, S.requeue); // restored records go to the other devices too
      pass.value = ''; S.ctx.toast(`Restored ${n} record${n === 1 ? '' : 's'} (newer ones here kept).`); await redraw();
    } catch (e) { S.ctx.toast(e.message); }
  };
  return out;
}

async function drawDevices(S, box) {
  const token = await S.ctx.token?.();
  if (!token) throw new Error('Showing the devices needs the GitHub token.');
  const rem = K.remote({ token, repo: await S.ctx.repo() }), { devices, requests } = await K.members(rem);
  const redraw = () => drawDevices(S, box).catch((e) => S.ctx.toast(e.message));
  const asking = Object.entries(requests).map(([d, r]) => {
    const role = select('role', roleOptions, 'seamstress', `Role for ${r.user}`);
    return h('div', { class: 'cell st-request' }, h('span', { class: 'cell-label', text: `${r.user} asks to join (${d})` }), role,
      button('Let in', async () => { await K.admit(rem, S.keys, d, role.value); S.ctx.toast(`${r.user} is in, as ${ROLES[role.value].name}.`); await redraw(); }, 'nav-text st-admit'));
  });
  const ins = Object.entries(devices).map(([d, x]) => {
    const role = select('role', roleOptions, x.role, `Role for ${x.user}`);
    if (d === S.device) role.disabled = true;
    role.addEventListener('change', async () => { await K.admit(rem, S.keys, d, role.value); S.ctx.toast(`${x.user} is now ${ROLES[role.value].name}.`); await redraw(); });
    return h('div', { class: 'cell st-member' }, h('span', { class: 'cell-label', text: `${x.user}${d === S.device ? ' (this device)' : ''}` }), role,
      d === S.device ? null : button('Take out', async () => {
        if (!confirm(`Take ${x.user}'s device out of the Studio? It keeps what it has, but gets nothing new.`)) return;
        await K.dismiss(rem, d);
        // a new money key, so what is added from now on stays closed to the device taken out
        const next = await K.rotate(rem, S.all); // new keys for both scopes: the device taken out keeps only what it had
        await K.rekey(S.store.backend, S.all, next); await S.saveKeys(next); await S.reopen(next); await S.box.put('outbox', []);
        for (const r of await S.store.backend.all()) await S.requeue(r); // everything sent again under the new keys
        await redraw(); S.ctx.toast(`${x.user}'s device is out; the Studio has new keys (Sync now to send them).`);
      }, 'nav-text danger st-dismiss'));
  });
  box.replaceChildren(...group('Asking to join', ...(asking.length ? asking : [empty('No one is asking.')])), ...group('In the Studio', ...(ins.length ? ins : [empty('Sync once to put this device in.')])));
}
