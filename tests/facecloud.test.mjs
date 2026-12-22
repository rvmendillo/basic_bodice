// Match my face, higher quality (1.38.0): the server's 3D head read, lined up and sampled; the server's API, mocked.
// Heads here are made up (an ellipsoid face with two eyeballs, FLAME's vertex count), never a real person's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readGlb, headDepth, profileTargets, serverMessage, serverHead, SPACE } from '../js/facecloud.js';
import { glb, head, faceZ, mouth } from './helpers/glb.mjs';

test('readGlb: positions with the node\'s transform, indices; strided and unindexed meshes; anything else refused', () => {
  const P = [0, 0, 0, 1, 0, 0, 0, 1, 0], I = [0, 1, 2];
  const a = readGlb(glb(P, I, { node: { translation: [1, 2, 3] } }));
  assert.deepEqual([...a.positions], [1, 2, 3, 2, 2, 3, 1, 3, 3]);
  assert.deepEqual([...a.indices], I);
  const r = readGlb(glb(P, I, { node: { rotation: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [2, 2, 2] } })); // 90° about z, twice the size
  assert.deepEqual([...r.positions].map((x) => Math.round(x * 1e6) / 1e6 + 0), [0, 0, 0, 0, 2, 0, -2, 0, 0]); // + 0: no -0
  const m = readGlb(glb(P, I, { node: { matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1] }, stride: 16 }));
  assert.deepEqual([...m.positions], [5, 0, 0, 6, 0, 0, 5, 1, 0]);
  assert.deepEqual([...readGlb(glb(P, I, { noIndices: true })).indices], [0, 1, 2]);
  for (const indexType of [5123, 5121]) assert.deepEqual([...readGlb(glb(P, [2, 1, 0], { indexType })).indices], [2, 1, 0]); // 16- and 8-bit indices
  const bad = new Uint8Array(glb(P, I)); bad[0] = 0;
  assert.throws(() => readGlb(bad.buffer), /could not be read/);
  assert.throws(() => readGlb(glb(P, [0, 1, 7])), /could not be read/); // an index past the vertices
  assert.throws(() => readGlb(new ArrayBuffer(4)), /could not be read/);
});

const S = 2000, TH = 0.1, OX = 360, OY = 400; // the photo: 2000 px a metre, turned 0.1 rad, shifted
const toPhoto = ([x, y]) => [S * (Math.cos(TH) * x - Math.sin(TH) * -y) + OX, S * (Math.sin(TH) * x + Math.cos(TH) * -y) + OY];
const grid = [];
for (let y = -0.09; y <= 0.09; y += 0.015) for (let x = -0.07; x <= 0.07; x += 0.014) grid.push([x, y]);
grid.splice(1, 0, [0, 0]); // point 1: the nose tip, the face's nearest point

test('headDepth: lined up on the eyes, the face\'s own depth at each photo point (eyeballs left out), unknown elsewhere', () => {
  const pts = grid.map(toPhoto), eyes = [[-0.03, 0.03], [0.03, 0.03]].map(toPhoto).reverse(); // in either order
  const d = headDepth(head(), pts, eyes);
  assert.ok(Math.abs(d.scale - S) < 1e-6 * S, `scale ${d.scale}`);
  grid.forEach(([x, y], i) => {
    if (mouth(x, y)) return;
    assert.ok(Math.abs(d.depth[i] - -faceZ(x, y) * S) < 0.003 * S, `point ${i}: ${d.depth[i]} against ${-faceZ(x, y) * S}`);
  });
  assert.ok(d.coverage > 0.95, `coverage ${d.coverage}`);
  assert.ok(d.noseOff < 0.1, `nose ${d.noseOff}`);
  const inMouth = [[0, -0.06]].map(toPhoto), off = [[0.5, 0.5]].map(toPhoto);
  const m = headDepth(head(), [...pts, ...inMouth, ...off], eyes);
  assert.equal(m.depth.at(-2), null, 'through the open mouth: the wall behind is far off');
  assert.equal(m.depth.at(-1), null, 'outside the head');
  assert.throws(() => headDepth({ positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]) }, pts, eyes), /did not answer with a face/);
});

test('headDepth: nothing to see (only eyeballs) gives no depth at all', () => {
  const h = head(), eyesOnly = { positions: h.positions, indices: h.indices.filter((_, i) => h.indices[i - (i % 3)] >= 3931) };
  const d = headDepth(eyesOnly, [toPhoto([0, 0])], [[-0.03, 0.03], [0.03, 0.03]].map(toPhoto));
  assert.deepEqual(d.depth, [null]); assert.equal(d.coverage, 0); assert.equal(d.noseOff, Infinity);
});

test('headDepth: a head that does not line up shows in noseOff', () => {
  const pts = grid.map(toPhoto), eyes = [[-0.03, 0.03], [0.03, 0.03]].map(toPhoto);
  const moved = pts.map(([x, y], i) => (i === 1 ? [x + 0.05 * S, y] : [x, y]));
  assert.ok(headDepth(head(), moved, eyes).noseOff > 0.25);
});

test('profileTargets: the depth turned back by the head\'s turn, in metres, at the fitted face\'s mean depth', () => {
  const q = [[0, 0, 30], [40, 10, 0], [-40, 10, 0], [0, -50, 10], [0, 60, 5]]; // a face in its own frame (pixels, z towards the viewer)
  const fittedY = [0.1, 0.2, 0.3, 0.4, 0.5], k = 0.001;
  for (const yaw of [0, 0.3]) {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    const cam = q.map(([x, y, z]) => [c * x + s * z, y, -s * x + c * z]); // turned about the vertical axis
    const pts = cam.map(([x, y]) => [x + 300, -y + 300]), depth = cam.map(([, , z]) => -z + 1000);
    const matrix = yaw ? [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1] : null; // column-major: the face's axes in the camera's frame
    const ys = profileTargets(depth, pts, matrix, k, fittedY);
    const mean = (a) => a.reduce((x, y) => x + y) / a.length;
    assert.ok(Math.abs(mean(ys) - mean(fittedY)) < 1e-12);
    q.forEach(([, , z], i) => assert.ok(Math.abs((ys[i] - ys[0]) - -k * (z - q[0][2])) < 1e-9, `yaw ${yaw} point ${i}`)); // nearer the viewer: more to the front (-y)
  }
  const some = profileTargets([1000, null, 1010], [[0, 0], [1, 1], [2, 2]], null, k, [0.1, 0.2, 0.3]);
  assert.equal(some[1], null);
  assert.ok(Math.abs(some[2] - some[0] - 0.01) < 1e-12);
  assert.deepEqual(profileTargets([null, null], [[0, 0], [1, 1]], null, k, [0, 0]), [null, null]);
});

test('serverMessage: a message for each way the server can fail', () => {
  assert.match(serverMessage(new Error('You have exceeded your ZeroGPU runs limit.')), /daily allowance is used up/);
  assert.match(serverMessage(new Error('HTTP 401')), /refused the token/);
  assert.match(serverMessage(new Error('HTTP 403')), /refused the token/);
  assert.match(serverMessage(new Error('HTTP 429')), /busy/);
  assert.match(serverMessage(new Error('Queue is full')), /busy/);
  assert.match(serverMessage(new Error('HTTP 502')), /an error \(502\)/);
  assert.match(serverMessage(new TypeError('Failed to fetch')), /could not be reached/);
  assert.equal(serverMessage(new Error('Something else.')), 'Something else.');
  assert.match(serverMessage(null), /could not make a 3D face/);
});

/** A mocked server: its answers by path, every request kept. */
function mockServer({ events, glbUrl = `${SPACE}/gradio_api/file=/tmp/x/00000.glb`, status = {}, config, throwOn } = {}) {
  const asked = [];
  const sse = (events ?? [{ msg: 'estimation', rank: 2 }, { msg: 'estimation', rank: 0 }, { msg: 'process_starts' },
    { msg: 'process_completed', success: true, output: { data: ['✅ done', null, null, null, null, { path: '/tmp/x/00000.glb', url: glbUrl }] } }])
    .map((e) => (typeof e === 'string' ? `${e}\n\n` : `data: ${JSON.stringify(e)}\n\n`)).join(''); // a string: a block as it is (a comment, an event name)
  const fetchFn = async (url, init = {}) => {
    asked.push({ url, init });
    const path = new URL(url).pathname;
    if (throwOn && path.includes(throwOn)) throw new TypeError('Failed to fetch');
    const code = Object.entries(status).find(([p]) => path.includes(p))?.[1] ?? 200;
    const body = (x) => ({ ok: code < 400, status: code, json: async () => x });
    if (path === '/config') return body(config ?? { dependencies: [{ id: 0, api_name: 'start_session' }, { id: 3, api_name: 'generate_results_and_mesh', targets: [[7, 'click']] }] });
    if (path.endsWith('/upload')) return body(['/tmp/gradio/abc/face.jpg']);
    if (path.endsWith('/queue/join')) return body({ event_id: 'e1' });
    if (path.endsWith('/queue/data')) {
      const bytes = new TextEncoder().encode(sse), cut = Math.floor(bytes.length / 3); // split mid-event
      const chunks = [bytes.slice(0, cut), bytes.slice(cut)];
      return { ok: code < 400, status: code, body: { getReader: () => ({ read: async () => (chunks.length ? { done: false, value: chunks.shift() } : { done: true }), cancel: async () => { throw new Error('already closed'); } }) } };
    }
    if (path.includes('/gradio_api/file=')) return { ok: true, status: 200, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer };
    return body(null);
  };
  return { asked, fetchFn };
}

test('serverHead: upload, queue (followed), the GLB; the token goes with every request and only to the server', async () => {
  const { asked, fetchFn } = mockServer(), said = [];
  const out = await serverHead(new Blob([new Uint8Array([9])], { type: 'image/jpeg' }), { token: 'hf_test', onStatus: (t) => said.push(t), fetchFn });
  assert.deepEqual([...new Uint8Array(out)], [1, 2, 3]);
  assert.ok(asked.every((a) => a.init.headers.Authorization === 'Bearer hf_test' && a.url.startsWith(SPACE)));
  const join = JSON.parse(asked.find((a) => a.url.endsWith('/queue/join')).init.body);
  assert.equal(join.fn_index, 3); assert.equal(join.trigger_id, 7); assert.equal(join.data[0].path, '/tmp/gradio/abc/face.jpg'); assert.equal(join.data[1], null);
  assert.ok(asked.find((a) => a.url.includes('/queue/data')).url.endsWith(`session_hash=${join.session_hash}`));
  assert.deepEqual(said, ['Uploading the photo…', 'In the free server\'s queue: 2 ahead…', 'Next in the free server\'s queue…', 'The free server is making your 3D face (about a minute)…', 'Reading the 3D face…']);
  // no token: no Authorization; a file named on another host is fetched from the server itself
  const other = mockServer({ glbUrl: 'https://elsewhere.example/x.glb', config: { dependencies: [{ id: 5, api_name: 'generate_results_and_mesh' }] },
    events: [': ping', { msg: 'process_completed', success: true, output: { data: ['✅', null, null, null, null, { path: '/tmp/y/00000.glb', url: 'https://elsewhere.example/x.glb' }] } }] });
  await serverHead(new Blob([]), { fetchFn: other.fetchFn });
  assert.ok(other.asked.every((a) => !a.init.headers.Authorization && a.url.startsWith(SPACE)));
  assert.equal(JSON.parse(other.asked.find((a) => a.url.endsWith('/queue/join')).init.body).trigger_id, null); // no trigger named: none
  assert.ok(other.asked.at(-1).url.endsWith('/gradio_api/file=/tmp/y/00000.glb'));
});

test('serverHead: each failure as a message', async () => {
  const fail = (opts) => serverHead(new Blob([]), { fetchFn: mockServer(opts).fetchFn }).then(() => assert.fail('no error'), (e) => e.message);
  assert.match(await fail({ events: [{ msg: 'process_completed', success: false, title: 'ZeroGPU quota exceeded', output: { error: 'You have exceeded your ZeroGPU runs limit.' } }] }), /daily allowance/);
  assert.match(await fail({ events: [{ msg: 'process_completed', success: false }] }), /could not make a 3D face/);
  assert.match(await fail({ events: [{ msg: 'process_completed', success: true, output: { data: ['❌ No face found', null, null, null, null, null] } }] }), /found no face/);
  assert.match(await fail({ events: [{ msg: 'process_completed', success: true, output: {} }] }), /could not make a 3D face/);
  assert.match(await fail({ events: [{ msg: 'estimation', rank: 1 }] }), /stopped answering/);
  assert.match(await fail({ status: { '/upload': 401 } }), /refused the token/);
  assert.match(await fail({ status: { '/queue/join': 429 } }), /busy/);
  assert.match(await fail({ throwOn: '/config' }), /could not be reached/);
  assert.match(await fail({ config: { dependencies: [] } }), /has changed/);
  assert.match(await fail({ config: {} }), /has changed/);
});
