// Story 10.7: the Studio render's seal is the same in the app (js/studio.js) and the job (scripts/studio/seal.py).
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { newKeyPair, seal, open, packRequest, unpackRequest, url64, from64 } from '../js/studio.js';

const py = (code, input = '') => execFileSync('python3', ['-c', `import sys; sys.path.insert(0, 'scripts/studio'); from seal import *\n${code}`], { input, encoding: 'utf8' }).trim();

test('seal: opened only with the right key and purpose; any change is refused', async () => {
  const me = await newKeyPair(), other = await newKeyPair();
  const s = await seal(me.publicRaw, new Uint8Array([1, 2, 3]), 'request');
  assert.deepEqual([...await open(s, me.privateKey, me.publicRaw, 'request')], [1, 2, 3]);
  await assert.rejects(open(s, other.privateKey, other.publicRaw, 'request'));
  await assert.rejects(open(s, me.privateKey, me.publicRaw, 'result'), undefined, 'the purpose is bound');
  const o = JSON.parse(s); o.ct = url64(from64(o.ct).map((b, i) => (i === 0 ? b ^ 1 : b)));
  await assert.rejects(open(JSON.stringify(o), me.privateKey, me.publicRaw, 'request'));
  await assert.rejects(open('{"v":2}', me.privateKey, me.publicRaw, 'request'), /not a sealed render/);
  await assert.rejects(open(JSON.stringify({ v: 1, epk: 'AA', iv: 'AA', ct: 'AA' }), me.privateKey, me.publicRaw, 'request'), /not a sealed render/);
});

test('seal: the app and the render job read each other (Python cryptography)', async () => {
  // the job's key pair, made by Python; the app seals to it, Python opens it
  const [privB64, pubB64] = py("k = X25519PrivateKey.generate(); from cryptography.hazmat.primitives import serialization as s\nprint(url64(k.private_bytes(s.Encoding.Raw, s.PrivateFormat.Raw, s.NoEncryption())), url64(raw(k.public_key())))").split(' ');
  const sealed = await seal(from64(pubB64), new TextEncoder().encode('made-up photos'), 'request');
  assert.equal(py(`print(open_(sys.stdin.read(), private_from_b64('${privB64}'), 'request').decode())`, sealed), 'made-up photos');
  // the job seals the result to the app's one-time key; the app opens it
  const me = await newKeyPair();
  const back = py(`print(seal(from64('${url64(me.publicRaw)}'), b'made-up render', 'result'))`);
  assert.equal(new TextDecoder().decode(await open(back, me.privateKey, me.publicRaw, 'result')), 'made-up render');
});

test('a request packs 3 to 22 photos, the look and the reply key; the job unpacks the same', async () => {
  const me = await newKeyPair(), photos = [new Uint8Array([1]), new Uint8Array([2, 2]), new Uint8Array([3, 3, 3])];
  const b = packRequest(photos, { sex: 'female', hair: 'bob02' }, me.publicRaw), u = unpackRequest(b);
  assert.deepEqual(u.photos.map((p) => [...p]), [[1], [2, 2], [3, 3, 3]]);
  assert.deepEqual([...u.reply], [...me.publicRaw]); assert.equal(u.look.hair, 'bob02');
  assert.equal(py("import base64\nlook, reply, photos = unpack_request(base64.b64decode(sys.stdin.read()))\nprint(look['hair'], len(photos), [len(p) for p in photos])", Buffer.from(b).toString('base64')), "bob02 3 [1, 2, 3]");
  assert.throws(() => packRequest(photos.slice(0, 2), {}, me.publicRaw), /3 to 22/);
  assert.throws(() => packRequest(Array(23).fill(new Uint8Array(1)), {}, me.publicRaw), /3 to 22/);
});
