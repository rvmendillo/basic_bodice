// The face from a photo, kept only on this device: encrypted under the device's own key; another device cannot open it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useDeviceStore } from '../js/devicekey.js';
import { saveFace, loadFace, deleteFace, useFaceStore } from '../js/facestore.js';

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
