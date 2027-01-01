// Studio roles and keys (spec studio-roles): the owner wraps the scope keys per device; finance only for finance roles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROLES, roleOf, can, setRole, withOwner, wrapFor, unwrapMine, removeDevice } from '../js/studio/roles.js';
import { newKeyPair } from '../js/studio.js';
import { ownerKey } from '../js/studio/word.js';
import { newScopeKey, openStore, memoryBackend } from '../js/studio/store.js';

test('roles: six, owner has every tab, seamstress no money; the last owner stays', () => {
  assert.equal(Object.keys(ROLES).length, 6); assert.ok(can('owner', 'money')); assert.ok(!can('seamstress', 'money')); assert.ok(can('accounting', 'money'));
  assert.throws(() => roleOf('boss'), /Not a role/);
  let r = { ana: 'owner' };
  r = setRole(r, 'bea', 'seamstress', 'ana'); assert.equal(r.bea, 'seamstress');
  assert.throws(() => setRole(r, 'ana', 'designer', 'ana'), /only owner\/admin/);
  assert.throws(() => setRole(r, 'ana', 'owner', 'bea'), /Only an owner\/admin/);
  r = setRole(setRole(r, 'cy', 'owner', 'ana'), 'ana', 'designer', 'cy'); assert.equal(r.ana, 'designer');
});
test('a phone whose Studio is its own has an owner among the people on it', () => {
  assert.deepEqual(withOwner({}, 'ana'), { ana: 'owner' }, 'the first to open it'); const r = { ana: 'owner', bea: 'seamstress' };
  assert.equal(withOwner(r, 'bea', ['ana', 'bea']), r, 'nobody else while the owner is there'); assert.equal(withOwner(r, 'cy', ['ana', 'bea', 'cy']), r);
  assert.equal(withOwner({ owner: 'owner' }, 'ana', ['ana']).ana, 'owner', 'a lock set up after the Studio was first opened gives the same person an id');
  assert.equal(withOwner({ old: 'owner' }, 'ana', ['ana', 'bea']).ana, 'owner', 'access restored under a new id, on a phone two people share');
  assert.equal(withOwner({ old: 'owner', bea: 'seamstress' }, 'bea', ['bea']).bea, 'owner', 'alone on it: nobody else could be');
  const left = { old: 'owner', bea: 'seamstress' }; assert.equal(withOwner(left, 'bea', ['bea', 'cy']), left, 'a role given is not outgrown by the owner leaving');
});
test('keys: a seamstress device opens the atelier records but never the finance ones; the owner key is the owner\'s only; removal takes its keys away', async () => {
  const keys = { studio: await newScopeKey(), finance: await newScopeKey(), owner: await ownerKey() }, be = memoryBackend();
  const owner = openStore({ backend: be, keys });
  await owner.create('client', { name: 'Made-up Client' }); await owner.create('payment', { amount: '9500.63' });
  const ipad = await newKeyPair(), phone = await newKeyPair();
  let file = await wrapFor(null, keys, { device: 'ipad', publicRaw: ipad.publicRaw, user: 'ana', role: 'owner' });
  file = await wrapFor({ ...file, presets: { x: 'designer' } }, keys, { device: 'phone', publicRaw: phone.publicRaw, user: 'bea', role: 'seamstress', appDev: 'app-2' });
  assert.deepEqual(file.presets, { x: 'designer' }, 'the rest of the file stays'); assert.equal(file.devices.phone.appDev, 'app-2'); assert.ok(!('appDev' in file.devices.ipad));
  const mine = await unwrapMine(file, 'phone', phone);
  assert.ok(mine.studio && !mine.finance, 'no finance key for a seamstress');
  const st = openStore({ backend: be, keys: mine });
  assert.equal((await st.list('client')).length, 1); assert.equal((await st.list('payment')).length, 0);
  const own = await unwrapMine(file, 'ipad', ipad); assert.ok(own.finance); assert.deepEqual(own.owner.pub, keys.owner.pub); assert.ok(!mine.owner && !file.owner.phone, 'the owner key only for the owner\'s device');
  assert.equal((await openStore({ backend: be, keys: own }).list('payment'))[0].amount, '9500.63');
  await assert.rejects(unwrapMine(file, 'phone', ipad), 'another device cannot open its wrap');
  // promoted to accounting: the finance key is wrapped for it too; demoted again: taken away
  file = await wrapFor(file, keys, { device: 'phone', publicRaw: phone.publicRaw, user: 'bea', role: 'accounting' });
  assert.ok((await unwrapMine(file, 'phone', phone)).finance);
  file = await wrapFor(file, keys, { device: 'phone', publicRaw: phone.publicRaw, user: 'bea', role: 'assistant' });
  assert.ok(!(await unwrapMine(file, 'phone', phone)).finance);
  // made an owner, and one no more
  file = await wrapFor(file, keys, { device: 'phone', publicRaw: phone.publicRaw, user: 'bea', role: 'owner' }); assert.ok((await unwrapMine(file, 'phone', phone)).owner);
  file = await wrapFor(file, keys, { device: 'phone', publicRaw: phone.publicRaw, user: 'bea', role: 'designer' }); assert.ok(!(await unwrapMine(file, 'phone', phone)).owner && !file.finance.phone);
  file = removeDevice(file, 'phone');
  assert.equal(await unwrapMine(file, 'phone', phone), null); assert.ok(!file.devices.phone);
});
