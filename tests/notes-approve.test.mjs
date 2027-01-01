import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sealVault, openVault, changeVault, passkeyRecipients, bytesToB64 } from '../js/vault.js';
import { REQUEST_PREFIX } from '../js/faceid.js';
import { approveInVault, describe } from '../scripts/notes-approve.mjs';

const url64 = (b) => bytesToB64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function request(name, dev) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const { x, y } = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return REQUEST_PREFIX + url64(new TextEncoder().encode(JSON.stringify({ v: 1, id: `id-${name}-${dev.slice(0, 4)}`, name, owner: name, x, y, at: new Date().toISOString().slice(0, 10), dev })));
}

test('approve: old approvals with the same name go, the request is added bound to its device id', async () => {
  const sealed = await sealVault([{ name: 'n.md', caption: 'n', type: 'text/markdown', data: bytesToB64(new TextEncoder().encode('# made-up')) }], { passphrase: 'made-up pass phrase', strict: false });
  const { key } = await openVault(sealed.text, { passphrase: 'made-up pass phrase' });
  const devA = 'AAAAAAAAAAAAAAAAAAAAAA==', devB = 'BBBBBBBBBBBBBBBBBBBBBA==';
  let text = (await approveInVault(sealed.text, key, await request('RV', devA))).text;
  text = (await approveInVault(text, key, await request('Tintin', 'CCCCCCCCCCCCCCCCCCCCCA=='))).text;
  const out = await approveInVault(text, key, await request('RV', devB), 'RV');
  const rv = passkeyRecipients(out.text).filter((r) => r.name === 'RV');
  assert.equal(rv.length, 1);
  assert.equal(rv[0].dev, devB);
  assert.ok(passkeyRecipients(out.text).some((r) => r.name === 'Tintin'));
  assert.equal(out.request.dev, devB);
  assert.ok((await openVault(out.text, { passphrase: 'made-up pass phrase' })).items.length === 1);
  assert.ok(describe(out.text).some((l) => l.includes(`device id ${devB}`)));
  const again = await approveInVault(out.text, key, await request('Other', devB)); // the same device again: updated, not added
  assert.equal(again.updated, true);
  assert.deepEqual(passkeyRecipients(again.text).filter((r) => r.dev === devB).map((r) => r.name), ['Other']);
  await assert.rejects(approveInVault(again.text, key, await request('tintin', 'DDDDDDDDDDDDDDDDDDDDDA==')), /A device called “tintin” is already approved/);
  assert.ok(changeVault);
});
