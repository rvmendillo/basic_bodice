// The face from a photo, kept only on this device: encrypted under the device's own key; another device cannot open it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useDeviceStore } from '../js/devicekey.js';
import { saveFace, loadFace, deleteFace, useFaceStore, saveFaceShape, loadFaceShape } from '../js/facestore.js';
import { packExact, unpackExact } from '../js/facefit.js';

const memory = () => { let v; return { get: async () => v, put: async (x) => { v = x; } }; };
const faces = () => { const m = new Map(); return { m, get: async (k) => m.get(k), put: async (k, v) => { m.set(k, v); }, del: async (k) => { m.delete(k); } }; };

test('face store: kept encrypted, opened here only, bound to the profile, deleted', async () => {
  const f = faces(); useFaceStore(f); useDeviceStore(memory());
  const bytes = new TextEncoder().encode('RIFF....WEBPVP8 a face texture');
  await saveFace('p1', bytes);
  const rec = f.m.get('p1');
  assert.equal(rec.v, 1);
  assert.ok(!new TextDecoder().decode(rec.data).includes('WEBP'), 'ciphertext only');
  assert.deepEqual(await loadFace('p1'), bytes);
  f.m.set('p2', rec); assert.equal(await loadFace('p2'), null, 'moved to another profile: does not open');
  assert.equal(await loadFace('none'), null);
  useDeviceStore(memory()); assert.equal(await loadFace('p1'), null, 'another device: does not open');
  await deleteFace('p1'); assert.equal(f.m.has('p1'), false);
  useFaceStore(null); useDeviceStore(null);
});

test('face shape: the 1:1 offsets kept encrypted beside the texture, to 1e-5 m; another device gets null; Delete face removes both', async () => {
  const f = faces(); useFaceStore(f); useDeviceStore(memory());
  const e = { ids: Uint32Array.from([5, 1234]), dx: Float32Array.from([0.00123, -0.0005]), dz: Float32Array.from([0.002, 0]) };
  await saveFace('p1', new TextEncoder().encode('RIFF....WEBP')); await saveFaceShape('p1', packExact(e));
  const rec = f.m.get('p1:shape');
  assert.equal(rec.v, 1); assert.ok(rec.data.length >= packExact(e).length + 16, 'ciphertext with its tag');
  const u = unpackExact(await loadFaceShape('p1'));
  assert.deepEqual([...u.ids], [5, 1234]); u.dx.forEach((x, i) => assert.ok(Math.abs(x - e.dx[i]) <= 1e-5));
  const tex = f.m.get('p1'); f.m.set('p1', rec); assert.equal(await loadFace('p1'), null, 'the shape record swapped onto the texture key does not open'); f.m.set('p1', tex);
  f.m.set('p2:shape', rec); assert.equal(await loadFaceShape('p2'), null, 'bound to its profile');
  useDeviceStore(memory()); assert.equal(await loadFaceShape('p1'), null, 'another device: null, the model face is shown');
  await deleteFace('p1'); assert.equal(f.m.has('p1'), false); assert.equal(f.m.has('p1:shape'), false);
  useFaceStore(null); useDeviceStore(null);
});
