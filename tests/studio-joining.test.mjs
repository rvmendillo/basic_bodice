// Two owners, two lists of clients, one organization (story 11.9; spec organization): what comes along and what stays, the same
// client in both lists, whose it is, the organization's own settings, orders with the same number, and choosing again later.
// Made-up people and businesses only.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as J from '../js/studio/joining.js';
import * as W from '../js/studio/whose.js';
import { draftId } from '../js/studio/people.js';
import { PRICING_ID, saveRate } from '../js/studio/settings.js';
import { CLOSING } from '../js/studio/closing.js';
import { DEFAULT_RATES } from '../js/studio/costing.js';
import { statementId } from '../js/studio/reconcile.js';
import { receivables } from '../js/studio/books.js';
import { fromJSON, php, R } from '../js/studio/money.js';
import { SAMPLE_NAME, give } from '../js/profiles.js';
import { today, plusDays } from '../js/day.js';
import { phone, send, newKeys } from './helpers/phone.mjs';

/** Ana's organization, and Bea's phone with her own list, a moment before she joins: what the session does then (session.js adopt, once). */
async function two() {
  const keys = await newKeys(), ana = await phone('ana-phone', 'Ana', { keys }), bea = await phone('bea-phone', 'Bea');
  ana.add('Made-up Rosa', { bust: 36, waist: 28 }); ana.add('Made-up Lia', { bust: 33 }); ana.S.org = { id: 'AAAA2222' }; await ana.link();
  return { keys, ana, bea };
}
/** Bea's phone is let in: the settings that stay, the organization's keys, everything to be sent, theirs read first, then one list. */
async function join(bea, ana, keys) {
  bea.S.org = ana.S.org; await bea.link(); await J.settle(bea.S.whole);
  bea.S.setKeys({ ...keys, old: [{ ...bea.S.all, old: undefined, own: true }] }); await bea.S.whole.resendAll();
  await send(ana, bea); const same = await J.unite(bea.S); await send(bea, ana); await bea.link(); await send(bea, ana); await ana.link(); // what follows from one list goes with the next sync
  return same;
}

test('everything: a client in both lists becomes one and belongs to both, the others stand beside each other, on both phones', async () => {
  const { keys, ana, bea } = await two(); bea.add(' made-up rosa', { bust: 36, hip: 39 }); bea.add('Made-up Mila', { bust: 40 }); bea.add('Made-up Lia', { bust: 35 }); bea.add(SAMPLE_NAME);
  await bea.link(); const mine = await bea.client('made-up rosa'); await bea.S.store.create('order', { number: '2027-001', client: mine.id, clientName: 'Made-up Rosa', garment: 'Terno', stage: 'Design approval', date: '2027-01-02' }); await bea.S.store.update(mine.id, { phone: '0917 000 1111' });
  assert.deepEqual(await join(bea, ana, keys), ['Made-up Rosa']);
  for (const d of [ana, bea]) assert.deepEqual(await d.clients(), ['Made-up Lia', 'Made-up Lia', 'Made-up Mila', 'Made-up Rosa']);
  const rosa = await ana.client('Made-up Rosa'); assert.deepEqual([rosa.whose, rosa.phone], [['Ana', 'Bea'], '0917 000 1111'], 'what nobody had noted of her is added');
  assert.equal((await ana.S.store.list('order'))[0].client, rosa.id, 'her order is that one\'s'); assert.deepEqual((await ana.client('Made-up Mila')).whose, ['Bea']);
  assert.deepEqual(ana.names(), ['Made-up Lia', 'Made-up Lia (2)', 'Made-up Mila', 'Made-up Rosa']); const p = ana.profiles.find((x) => x.name === 'Made-up Rosa'); assert.deepEqual([p.m.bust, p.m.waist, p.m.hip], [36, 28, 39], 'the hip that only one of them took is on both');
  assert.equal(bea.profiles.find((x) => x.name.startsWith('Made-up Rosa')).m.waist, 28); assert.equal(Object.values(await bea.links()).filter((l) => l.client === rosa.id).length, 1);
  assert.ok((await bea.S.store.history()).some((e) => e.action === 'united' && e.title === 'Made-up Rosa'));
  const everyone = await ana.S.store.list('client'); assert.deepEqual(everyone.filter((c) => W.shownAs(c, 'mine', 'Bea')).map((c) => c.name).sort(), ['Made-up Lia', 'Made-up Mila', 'Made-up Rosa']); assert.deepEqual(everyone.filter((c) => W.shownAs(c, 'both', 'Ana')).map((c) => c.name), ['Made-up Rosa']);
  for (let i = 0; i < 2; i++) { await ana.link(); await bea.link(); } assert.equal((await ana.S.store.list('client')).length, 4, 'and it stays so');
});
test('the same name alone makes nobody one; without measurements the phone number or the e-mail does', async () => {
  const { keys, ana, bea } = await two(), on = async (d, name, f) => d.S.store.update((await d.client(name)).id, f);
  for (const n of ['Made-up Cora', 'Made-up Dina', 'Made-up Elsa']) { ana.add(n); bea.add(n); } await ana.link(); await bea.link();
  await on(ana, 'Made-up Cora', { phone: '+63 917 222 3333' }); await on(bea, 'Made-up Cora', { phone: '63917-2223333' }); await on(ana, 'Made-up Dina', { email: 'dina@example.com' }); await on(bea, 'Made-up Dina', { email: 'Dina@Example.com ' });
  assert.deepEqual((await join(bea, ana, keys)).sort(), ['Made-up Cora', 'Made-up Dina']); assert.equal((await ana.clients()).filter((n) => n === 'Made-up Elsa').length, 2);
  assert.ok(!J.alike({ bust: 36 }, { waist: 28 }) && !J.alike({ bust: 36 }, { bust: 37 }) && J.alike({ bust: 36, hip: null }, { bust: 36, hip: 40 }));
});
test('the next fitting of a client both have is the organization\'s, or the one that came along when there is none', async () => {
  const soon = plusDays(today(), 3), later = plusDays(today(), 9);
  for (const [theirs, mine, is] of [[soon, later, soon], ['', later, later]]) {
    const { keys, ana, bea } = await two(); bea.add('Made-up Rosa', { bust: 36 }, { client: { fitting: mine, notes: '' } });
    if (theirs) ana.profiles[0].client = { fitting: theirs, notes: '' }; await ana.link(); await join(bea, ana, keys);
    assert.equal((await bea.client('Made-up Rosa')).fitting, is); assert.equal(bea.profiles[0].client.fitting, is);
  }
});
test('only those both have: the others stay on that phone, in no file and no log; they go once the organization has the same client', async () => {
  const { keys, ana, bea } = await two(); bea.add('Made-up Rosa', { bust: 36 }); bea.add('Made-up Mila', { bust: 40 }); bea.add('Made-up Nora', { bust: 41 }); await bea.link();
  await bea.S.store.create('design', { name: 'Terno', client: (await bea.client('Made-up Nora')).id });
  const own = await J.ownThings(bea.S, await bea.S.data()); assert.deepEqual(own.clients.map((c) => [c.name, c.why]), [['Made-up Mila', ''], ['Made-up Nora', 'a design'], ['Made-up Rosa', '']]); assert.equal(own.studio, '1 design');
  assert.deepEqual(J.staying(own, 'match').map((c) => c.name), ['Made-up Mila', 'Made-up Rosa']); assert.deepEqual(J.staying(own, 'pick', (id) => id === own.clients[0].id).map((c) => c.name), ['Made-up Rosa']); assert.deepEqual(J.staying(own, 'all'), []);
  await J.choose(bea.S, own, 'match'); assert.deepEqual([await bea.clients(), await bea.alone()], [['Made-up Nora'], ['Made-up Mila', 'Made-up Rosa']], 'one with work of hers comes along');
  await join(bea, ana, keys); assert.deepEqual(await ana.clients(), ['Made-up Lia', 'Made-up Nora', 'Made-up Rosa']); assert.deepEqual((await ana.client('Made-up Rosa')).whose, ['Ana', 'Bea']);
  const said = JSON.stringify(await bea.S.store.history()); assert.ok(!said.includes('Mila') && said.includes('Nora') && (await bea.S.store.history()).some((e) => e.action === 'private')); const mila = bea.profiles.find((p) => p.name === 'Made-up Mila'); assert.equal(mila.private, 'match');
  bea.add('Made-up Olga', { bust: 44 }); await bea.link(); assert.equal(bea.profiles.at(-1).private, 'match', 'one added later waits too');
  ana.add('Made-up Mila', { bust: 40 }); await ana.link(); await send(ana, bea); assert.deepEqual(await J.unite(bea.S), ['Made-up Mila']); await bea.link(); assert.equal(mila.private, undefined); assert.deepEqual(await bea.alone(), ['Made-up Olga']); await send(bea, ana); assert.deepEqual((await ana.client('Made-up Mila')).whose, ['Ana', 'Bea']); assert.equal((await ana.clients()).filter((n) => n === 'Made-up Mila').length, 1);
});
test('only those both have, while the other owner is still typing: one that comes without measurements first is the same one once they are there, also when they come while this phone sends', async () => {
  const { keys, ana, bea } = await two(), to = { client: 'Made-up Pia' }; bea.add('Made-up Pia', { bust: 45 }); await bea.link(); await J.choose(bea.S, await J.ownThings(bea.S, await bea.S.data()), 'match'); await join(bea, ana, keys);
  const pia = ana.add('Made-up Pia'); await ana.link(); await send(ana, bea); assert.deepEqual(await J.unite(bea.S), [], 'the name alone makes nobody one'); await bea.link(); assert.deepEqual(bea.names().filter((n) => n.startsWith(to.client)), ['Made-up Pia', 'Made-up Pia (2)']);
  give(pia, { bust: 45 }); await ana.link(); const halves = []; // her measurements arrive in the second half
  const r = await J.inHalves(bea.S, async (sends) => { halves.push(sends); if (!sends) return { received: 0, sent: 0 }; await send(ana, bea); return { received: 1, sent: 2 }; }, false); assert.deepEqual([halves, r], [[false, true], { received: 1, sent: 2, same: ['Made-up Pia'] }]);
  await bea.link(); const own = bea.profiles.filter((p) => p.name.startsWith(to.client)); assert.deepEqual([own.map((p) => p.name), own[0].private, Object.keys(await bea.links()).length], [['Made-up Pia'], undefined, bea.profiles.length], 'one profile, with its link'); await send(bea, ana); assert.deepEqual((await ana.client('Made-up Pia')).whose, ['Ana', 'Bea']);
  assert.deepEqual(await J.inHalves(bea.S, async () => ({ received: 0, sent: 0 }), false), { received: 0, sent: 0, same: [] }); assert.deepEqual((await J.inHalves(bea.S, async () => ({ received: 0, sent: 0 }), true)).same, []);
});
test('one by one, and chosen again: one taken back goes from the other phones and stays on this one; one shared again is there again', async () => {
  const { keys, ana, bea } = await two(); bea.add('Made-up Mila', { bust: 40 }); bea.add('Made-up Nora', { bust: 41 }); await bea.link(); const id = (n) => bea.profiles.find((p) => p.name === n).id, things = async () => J.ownThings(bea.S, await bea.S.data());
  await J.choose(bea.S, await things(), 'pick', (x) => x === id('Made-up Mila')); await join(bea, ana, keys); assert.ok((await ana.clients()).includes('Made-up Mila') && !(await ana.clients()).includes('Made-up Nora')); assert.equal(bea.S.share, 'pick');
  // from some to all
  await J.choose(bea.S, await things(), 'all'); await send(bea, ana); await ana.link(); assert.ok((await ana.clients()).includes('Made-up Nora')); assert.ok(ana.names().includes('Made-up Nora')); const has = ana.profiles.length;
  // and back: Ana's own clients, and one both have, are not Bea's to take
  const all = await things(); assert.deepEqual(all.clients.filter((c) => c.common).map((c) => c.name), ['Made-up Lia', 'Made-up Rosa']);
  await J.choose(bea.S, all, 'pick', (x) => x !== id('Made-up Mila')); assert.deepEqual(await bea.clients(), ['Made-up Lia', 'Made-up Nora', 'Made-up Rosa']); await send(bea, ana); await ana.link();
  assert.deepEqual(await ana.clients(), ['Made-up Lia', 'Made-up Nora', 'Made-up Rosa']); assert.equal(ana.profiles.length, has - 1, 'its draft goes from Ana\'s Dressmaker too'); assert.equal(bea.profiles.find((p) => p.name === 'Made-up Mila').m.bust, 40);
  const gone = (await ana.S.store.list('client', { archived: true, deleted: true })).find((c) => c.name === 'Made-up Mila'); assert.ok(gone.deleted.back && gone.deleted.why.startsWith('Taken back'));
  await bea.link(); assert.equal(bea.profiles.filter((p) => p.name.startsWith('Made-up Mila')).length, 1); assert.deepEqual(await bea.alone(), ['Made-up Mila']); await J.shareAgain(bea.S, [{ id: id('Made-up Mila') }]); assert.ok(bea.S.unlinked); await bea.link(); await send(bea, ana); await ana.link(); assert.ok((await ana.clients()).includes('Made-up Mila') && ana.names().includes('Made-up Mila'));
  assert.ok(J.nothing({ clients: [], studio: '' }) && !J.nothing({ clients: [], studio: '1 order' }));
});
test('prices, rates, stages, closed books and reconciled statements stay as the organization has them; rates and ways to pay of one\'s own come along', async () => {
  const { keys, ana, bea } = await two(), st = bea.S.store; await ana.S.store.save('setting', PRICING_ID, { kind: 'pricing', materialMarkup: '30' });
  await st.save('setting', PRICING_ID, { kind: 'pricing', materialMarkup: '90' }); await st.save('setting', CLOSING, { kind: 'closing', to: '2026-12-31' }); await st.save('config', 'config-stages', { key: 'stages', list: ['Cut', 'Delivered'] });
  await saveRate(st, DEFAULT_RATES[0].id, { name: 'Sewing', rate: R('900') }); await saveRate(st, null, { name: 'Beading, made-up', rate: R('300') }); await st.create('setting', { kind: 'method', name: 'Barter' }); await st.make('reconcile', statementId(1000, '2026-12-31'), { account: 1000, to: '2026-12-31', ticked: {}, done: '2027-01-01' });
  await join(bea, ana, keys); for (const d of [ana, bea]) { const all = async (t) => d.S.store.list(t); assert.equal((await d.S.store.get(PRICING_ID)).materialMarkup, '30'); assert.deepEqual([(await all('config')).length, (await all('reconcile')).length, await d.S.store.get(CLOSING)], [0, 0, null]); assert.deepEqual((await all('rate')).map((r) => r.name), ['Beading, made-up']); assert.ok((await all('setting')).some((s) => s.name === 'Barter')); }
  await J.settle((await phone('empty', 'Cora')).S.whole); // nothing to put away
});
test('two orders with the same number keep their own payments, also those recorded before orders had an id', async () => {
  const { keys, ana, bea } = await two(), order = async (d, price) => { const o = await d.S.store.create('order', { number: '2026-001', clientName: 'x', garment: price, stage: 'Delivered', date: '2026-12-01' }); await d.S.store.create('costing', { kind: 'order', order: '2026-001', price }); return o; };
  const a = await order(ana, '5000'), b = await order(bea, '7000'); await ana.S.store.create('payment', { order: '2026-001', amount: '5000', date: '2026-12-02' }); await bea.S.store.create('payment', { order: '2026-001', amount: '3000', date: '2026-12-02' });
  await bea.S.store.create('quotation', { number: 'Q-1', versions: 1 }); await bea.S.store.update(b.id, { quotation: 'Q-1' }); const old = await bea.S.store.create('payment', { order: '2026-001', amount: '1', date: '2026-12-02' }); await bea.S.store.archive(old.id, { voided: { at: '2026-12-03', why: 'typo' } });
  await J.tieToOrders(ana.S.whole); await J.tieToOrders(bea.S.whole); await join(bea, ana, keys);
  for (const d of [ana, bea]) { const D = await d.S.data(), owed = receivables(D.orders(), D.live('payment'), '2027-01-02'); assert.deepEqual([a, b].map((o) => php(owed.get(o.id).balance)), ['₱0.00', '₱4,000.00']); assert.ok((await d.S.store.get(b.id)).quotationId); }
  assert.equal(fromJSON((await ana.S.store.get(old.id)).amount).n, 1n); assert.equal((await ana.S.store.get(old.id)).orderId, undefined, 'a void one stays as it is');
});
test('clients added here before they said whose they are belong to the person here; others\' do not', async () => {
  const { ana, bea } = await two(); const c = await ana.S.store.create('client', { name: 'Made-up Old', created: '2026-12-01' }); assert.equal(c.whose, undefined); await send(ana, bea); await bea.S.store.create('client', { name: 'Made-up Hers', created: '2026-12-01' });
  bea.S.setKeys(ana.S.all); await send(ana, bea); for (const d of [ana, bea]) { await J.claim(d.S); await J.claim(d.S); } assert.deepEqual((await ana.S.store.get(c.id)).whose, ['Ana']);
  const nobody = await phone('nobody', ''); await nobody.S.store.create('client', { name: 'Made-up Old', created: '2026-12-01' }); await J.claim(nobody.S); assert.equal((await nobody.client('Made-up Old')).whose, undefined);
  assert.deepEqual([W.myName(ana.S), W.myName(nobody.S), W.withMe({ whose: ['Ana'] }, 'ana '), W.withMe({}, 'Bea'), W.withMe({}, '')], ['Ana', '', null, ['Bea'], null]);
  assert.deepEqual(W.everyone([{ whose: ['Bea', 'ana'] }, {}, { whose: ['Ana'] }], ['Cora', '']), ['Ana', 'Bea', 'Cora']); assert.ok(W.several([{ whose: ['Ana'] }], 'Bea') && !W.several([{ whose: ['Ana'] }, {}], 'Ana')); assert.ok(W.shownAs({}, '', 'Ana') && !W.shownAs({}, 'mine', 'Ana') && !W.isMine({ whose: ['Ana'] }, '')); assert.equal(W.SHOW.length, 2);
});
test('a draft that only one of them has comes into the one client; where both have one, the organization\'s stays', async () => {
  const { keys, ana, bea } = await two(); ana.profiles.find((p) => p.name === 'Made-up Lia').style = 'skirt-godet'; await ana.link();
  bea.add('Made-up Rosa', { bust: 36 }, { style: 'skirt-ball', done: ['skirt-ball:1'] }); bea.add('Made-up Lia', { bust: 33 }, { style: 'skirt-ball' }); await join(bea, ana, keys);
  const style = (d, n) => d.profiles.find((p) => p.name === n).style; assert.deepEqual([style(ana, 'Made-up Rosa'), style(bea, 'Made-up Rosa'), style(ana, 'Made-up Lia'), style(bea, 'Made-up Lia')], ['skirt-ball', 'skirt-ball', 'skirt-godet', 'skirt-godet']);
  const rosa = await ana.client('Made-up Rosa'); assert.deepEqual((await ana.S.store.get(draftId(rosa.id))).steps, ['skirt-ball:1']); assert.equal((await ana.S.store.list('draft')).length, 2);
});

test('one who stays on this phone has everything there still: contact, notes, every set of measurements; nothing of them is ever sent', async () => {
  const { keys, ana, bea } = await two(), st = bea.S.store, p = bea.add('Made-up Olga', { bust: 40 }); await bea.link(); const c = await bea.client('Made-up Olga'); await st.update(c.id, { phone: '0917 555 6666', notes: 'allergic to wool, made-up' });
  await st.create('measurement', { client: c.id, date: '2026-10-01', unit: 'in', values: { bust: '39' } }); await J.choose(bea.S, await J.ownThings(bea.S, await bea.S.data()), 'pick', () => false); await join(bea, ana, keys);
  const own = await bea.client('Made-up Olga'); assert.deepEqual([own.id, own.local, own.phone, own.notes], [c.id, true, '0917 555 6666', 'allergic to wool, made-up']); assert.equal((await bea.S.store.list('measurement')).filter((m) => m.client === c.id).length, 2); assert.equal(p.private, true);
  // changed and measured again: still hers alone, and the log says no more than that
  await bea.S.store.update(c.id, { phone: '0917 777 8888' }); p.m.waist = 31; p.taken.push('waist'); await bea.link(); assert.equal((await bea.S.store.list('measurement')).filter((m) => m.client === c.id && m.local).length, 3); assert.equal((await bea.S.whole.pending({ everything: true })).filter((w) => [c.id].includes(w.change?.id) || w.change?.fields?.client === c.id).length, 0); await bea.S.whole.resendAll(); assert.equal(await bea.S.whole.waiting(), (await bea.S.whole.pending()).length);
  await send(bea, ana); await ana.link(); assert.ok(!(await ana.clients()).includes('Made-up Olga')); const log = await bea.S.store.history(); assert.ok(!JSON.stringify(log).includes('Olga') && !JSON.stringify(log).includes('0917') && log.filter((e) => e.action === 'private').length >= 5);
  // the same name there does not take her over: her person keeps her to herself
  ana.add('Made-up Olga', { bust: 40 }); await ana.link(); await send(ana, bea); assert.deepEqual(await J.unite(bea.S), []); await bea.link(); assert.equal((await bea.client('Made-up Olga')).phone ?? '', '0917 777 8888');
});
test('once there is an order for one who stays on this phone, that client is everybody\'s, with all of them', async () => {
  const { keys, ana, bea } = await two(), p = bea.add('Made-up Olga', { bust: 40 }); await bea.link(); await J.choose(bea.S, await J.ownThings(bea.S, await bea.S.data()), 'pick', () => false); await join(bea, ana, keys); const c = await bea.client('Made-up Olga'); assert.ok(c.local);
  await bea.S.store.create('order', { number: '2027-009', client: c.id, clientName: 'Made-up Olga', garment: 'Gown', stage: 'Design approval', date: '2027-01-02' }); assert.deepEqual(await bea.alone(), []); await bea.link(); assert.equal(p.private, undefined, 'the Dressmaker shows it too');
  await send(bea, ana); await ana.link(); assert.ok((await ana.clients()).includes('Made-up Olga')); assert.equal(ana.profiles.find((x) => x.name === 'Made-up Olga').m.bust, 40); assert.equal((await ana.S.store.list('order'))[0].client, c.id);
});
test('one taken back is this phone\'s own again with everything about them, also what the others added; in no organization nobody is apart', async () => {
  const { keys, ana, bea } = await two(); bea.add('Made-up Mila', { bust: 40 }); await join(bea, ana, keys); const c = await ana.client('Made-up Mila'); await ana.S.store.update(c.id, { address: 'Made-up Street 5' }); const old = await ana.S.store.create('measurement', { client: c.id, date: '2026-10-01', unit: 'in', values: { bust: '39' } }); await ana.S.store.archive(old.id); await send(ana, bea);
  await J.choose(bea.S, await J.ownThings(bea.S, await bea.S.data()), 'pick', () => false); const mine = await bea.client('Made-up Mila'); assert.ok(mine.local && mine.id !== c.id); assert.equal(mine.address, 'Made-up Street 5'); assert.deepEqual((await bea.S.store.list('measurement', { archived: true })).filter((m) => m.client === mine.id).map((m) => m.archived).sort(), [false, true]); assert.equal((await bea.links())[bea.profiles.find((x) => x.name === 'Made-up Mila').id].client, mine.id);
  await bea.link(); assert.equal(bea.profiles.filter((x) => x.name.startsWith('Made-up Mila')).length, 1); await J.nobodyApart(bea.S); assert.deepEqual(await bea.alone(), []); assert.ok(bea.profiles.every((x) => !x.private)); await J.nobodyApart(bea.S);
});

test('left again: every record and the whole log go from the phone; the Dressmaker\'s clients begin a list of their own', async () => {
  const { keys, ana, bea } = await two(); bea.add('Made-up Mila', { bust: 40 }); await join(bea, ana, keys); assert.ok((await bea.S.whole.list('client')).length > 1);
  const { backend } = bea.S.whole; await backend.clear(); assert.deepEqual([(await backend.all()).length, (await backend.entries()).length], [0, 0]);
});
