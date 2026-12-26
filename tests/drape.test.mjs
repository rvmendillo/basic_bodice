// The 3D view's maths: the body file, shaping it to measurements, meshing the pieces, and the drape itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { parseAvatar, parseParts, placePart, renderPositions, bodyInfo, solveWeights, measuresWith, morph, normals, SHAPED, SEXES } from '../js/avatar.js';
import { drape, meshPiece, delaunay, resample, polyLength, inside, garmentOf, bodyField } from '../js/drape.js';

const file = readFileSync(new URL('../assets/avatar.bin', import.meta.url));
const avatar = parseAvatar(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
const FIGURES = {
  petite: { ...DEFAULTS, bust: 31, waist: 24, hip: 33, backWaistLength: 13.5, frontWaistLength: 12 },
  size8: { ...DEFAULTS },
  plus: { ...DEFAULTS, bust: 46, waist: 39, hip: 50, backWaistLength: 15 },
};

const read = (f) => { const b = readFileSync(new URL(`../assets/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
test('the body file: female and male on one topology, ten shape targets each, 30 face targets, texture coordinates, arms marked', () => {
  const V = avatar.vertices;
  for (const sex of SEXES) assert.equal(avatar.base[sex].length, V * 3);
  assert.ok(Math.max(...avatar.indices) < V && avatar.indices.length === avatar.render.tri.length);
  for (const sex of SEXES) assert.deepEqual(avatar.targets[sex].map((t) => t.name), ['bust-', 'bust+', 'waist-', 'waist+', 'hip-', 'hip+', 'backWaistLength-', 'backWaistLength+', 'weight-', 'weight+']);
  assert.equal(avatar.face.length, 30);
  assert.ok(Math.max(...avatar.render.map) < V && avatar.render.uv.every((u) => u >= 0 && u <= 1));
  const arms = avatar.arm.reduce((n, a) => n + a, 0);
  assert.ok(arms > 2000 && arms < 6000, `${arms} arm vertices`);
  const tall = (pos) => { const h = pos.filter((_, i) => i % 3 === 2); return Math.max(...h) - Math.min(...h); };
  assert.ok(tall(avatar.base.female) > 1.5 && tall(avatar.base.female) < 1.65 && tall(avatar.base.male) > tall(avatar.base.female), 'the male body is taller');
  assert.match(avatar.header.source, /Anny .*Apache-2\.0.*CC0/);
  assert.equal(renderPositions(avatar, avatar.base.female).length, avatar.render.map.length * 3);
});

test('eyes, brows, lashes and hair sit on the head and follow the body and face', () => {
  const parts = parseParts(read('parts.bin')), head = (pos) => Math.max(...pos.filter((_, i) => i % 3 === 2));
  assert.deepEqual(Object.keys(parts), ['eyes', 'eyebrows', 'eyelashes']);
  const top = head(avatar.base.female);
  for (const [name, part] of Object.entries(parts)) {
    const z = placePart(part, avatar.base.female).filter((_, i) => i % 3 === 2);
    assert.ok(Math.min(...z) > top - 0.2 && Math.max(...z) < top, `${name} on the face`);
    assert.ok(Math.max(...part.tri) < part.anchor.length);
  }
  const hair = parseParts(read('hair-bob02.bin')).bob02, tall = { ...FIGURES.plus, backWaistLength: 16 };
  for (const sex of SEXES) {
    const pos = morph(avatar, solveWeights(avatar, tall, sex), { sex, face: { [avatar.face[0].name]: 1 } });
    const z = placePart(hair, pos).filter((_, i) => i % 3 === 2);
    assert.ok(Math.max(...z) > head(pos) - 0.01 && Math.max(...z) < head(pos) + 0.06, `${sex}: hair on the head, whatever the shape`);
  }
});

test('the body is shaped to each figure: bust, waist, hip and back waist length within 1/4" (female; male within 1 1/4")', () => {
  for (const [name, m] of Object.entries(FIGURES)) {
    for (const sex of SEXES) {
      const w = solveWeights(avatar, m, sex), got = measuresWith(avatar, w, sex);
      for (const k of SHAPED) assert.ok(Math.abs(got[k] / 2.54 - m[k]) < (sex === 'female' ? 0.25 : 1.25), `${name} ${sex} ${k}: ${(got[k] / 2.54).toFixed(2)} vs ${m[k]}`); // the male body: a plus-size hip is at the edge of its range
      const pos = morph(avatar, w, { sex });
      assert.equal(pos.length, avatar.base.female.length);
      assert.ok(pos.every(Number.isFinite));
    }
  }
  assert.deepEqual(morph(avatar, {}), avatar.base.female, 'no weights: the base body');
  assert.deepEqual(bodyInfo(avatar).measures, avatar.header.bodies.female.measures);
  const n = normals(avatar.base.female, avatar.indices);
  for (let i = 0; i < n.length; i += 3) assert.ok(Math.abs(Math.hypot(n[i], n[i + 1], n[i + 2]) - 1) < 1e-3);
});

test('2D helpers: resampling, length, inside, Delaunay', () => {
  const sq = [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }];
  assert.equal(polyLength(sq), 12);
  assert.deepEqual(resample([{ x: 0, y: 0 }, { x: 4, y: 0 }], 4).map((q) => q.x), [0, 1, 2, 3, 4]);
  assert.ok(inside(sq, { x: 2, y: 2 }) && !inside(sq, { x: 5, y: 2 }));
  const tris = delaunay([...sq, { x: 2, y: 2 }]);
  assert.equal(tris.length, 4);
  const area = tris.reduce((s, [a, b, c]) => { const P = [...sq, { x: 2, y: 2 }]; return s + Math.abs((P[b].x - P[a].x) * (P[c].y - P[a].y) - (P[c].x - P[a].x) * (P[b].y - P[a].y)) / 2; }, 0);
  assert.equal(area, 16, 'the triangles tile the square');
});

test('every piece meshes with no flipped or missing triangles, darts left open to be sewn', () => {
  for (const c of [compute({ ...DEFAULTS }, {}), compute({ ...DEFAULTS }, { removeSecondDart: false }), computeSkirt({ ...DEFAULTS }, {})]) {
    for (const p of garmentOf(c).pieces) {
      const m = meshPiece(p.outline, p.runs.map((edges) => ({ edges, n: 12 })), p.holes);
      const signs = new Set(m.tris.map(([a, b, cc]) => Math.sign((m.uv[b].x - m.uv[a].x) * (m.uv[cc].y - m.uv[a].y) - (m.uv[cc].x - m.uv[a].x) * (m.uv[b].y - m.uv[a].y))));
      assert.equal(signs.size, 1, `${p.name}: all triangles wound the same way`);
      assert.ok(m.tris.length > 100, p.name);
      assert.equal(m.legs.length, p.holes.reduce((n, h) => n + h.legs.length, 0));
      for (const h of p.holes) {
        const g = h.poly.reduce((s, q) => ({ x: s.x + q.x / h.poly.length, y: s.y + q.y / h.poly.length }), { x: 0, y: 0 });
        assert.ok(!m.tris.some((t) => { const [a, b, cc] = t.map((i) => m.uv[i]); return inside([a, b, cc], g); }), `${p.name}: the dart is open`);
      }
    }
  }
});

test('the body field: negative inside, positive outside, gradients point out', () => {
  const f = bodyField(avatar.base.female, avatar.indices);
  assert.ok(f.sdf(0, -0.03, 0.1) < 0 && f.sdf(0, -0.3, 0.1) > 0 && f.sdf(0, 0, 3) === 1);
  const [, gy] = f.grad(0, -0.18, 0.1);
  assert.ok(gy < -0.5, 'in front of the body, out is towards the front');
});

for (const [name, m] of Object.entries(FIGURES)) {
  test(`drape, ${name}: bodice on the shoulders and skirt at the waist, seams closed, nothing inside the body`, () => {
    const body = { positions: morph(avatar, solveWeights(avatar, m)), indices: avatar.indices, arm: avatar.arm, landmarks: bodyInfo(avatar).landmarks };
    const feet = Math.min(...body.positions.filter((_, i) => i % 3 === 2));
    for (const c of [compute(m, {}), computeSkirt(m, {})]) {
      const t = performance.now(), r = drape(c, body);
      const ms = performance.now() - t, z = r.positions.filter((_, i) => i % 3 === 2);
      assert.equal(r.stats.inside, 0, `${c.garment}: cloth inside the body`);
      assert.ok(r.stats.seamGap < 0.06, `${c.garment}: seam gap ${r.stats.seamGap}`);
      assert.ok(r.positions.every(Number.isFinite));
      if (c.garment === 'skirt') {
        assert.ok(Math.max(...z) > body.landmarks.waist, 'the band at the waist');
        assert.ok(Math.min(...z) > feet + 0.2, 'the hem well above the feet');
      } else {
        assert.ok(Math.max(...z) > body.landmarks.nape - 0.05, `the neckline near the nape: ${Math.max(...z)}`);
        assert.equal(r.stats.away, 0, 'the bodice touches the body everywhere');
      }
      assert.equal(r.normals.length, r.positions.length);
      assert.ok(r.seams.length > 0 && r.indices.length > r.stats.vertices);
      assert.ok(ms < 15000, `${c.garment} took ${ms.toFixed(0)} ms`);
    }
  });
}

test('the worker: reads the body once, drapes, and reports an error instead of throwing', async () => {
  const sent = [];
  globalThis.self = { postMessage: (m) => sent.push(m) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => new Response(readFileSync(new URL(u)));
  try {
    await import('../js/drapeworker.js');
    await globalThis.self.onmessage({ data: { garment: 'bodice', m: { ...DEFAULTS }, opts: {}, sex: 'male', face: {} } });
    assert.ok(sent[0].pos.length > 0 && sent[0].garment.positions.length > 0 && 'bust' in sent[0].weights);
    await globalThis.self.onmessage({ data: { garment: 'skirt', m: { ...DEFAULTS, waist: 'x' }, opts: {} } });
    assert.ok(sent.at(-1).error);
  } finally { globalThis.fetch = realFetch; delete globalThis.self; }
});

test('the files of the person are the reviewed export (scripts/avatar.py, scripts/face-landmarks.mjs, scripts/arkit-shapes.py), with their licence', async () => {
  const { createHash } = await import('node:crypto');
  const { readdirSync } = await import('node:fs');
  const PINNED = {
    'assets/arkit.bin': '7b31b48bfc4dd76f330c653395192f7792f73f5397759476cf33169cb024c4e4', // scripts/arkit-shapes.py (Blender), story 10.5
    'assets/avatar.bin': '0d08986aa413427bc98de83608d14b10190e6c127b820110849cc0fe7622855e',
    'assets/eyebrows.webp': 'cbd620c48ce025319825513e3d93e4bcb3e124703cb5b72185bcf3e991a0b4ce',
    'assets/eyelashes.webp': '14c85c0673c7373296fbdf54b153c2b4ec91dc2cacfc20a25904e917d6355c54',
    'assets/eyes.webp': '100863d89aafecd63058d625d994cb169d00f684753fea89d11bd96ac590ac5b',
    'assets/face-landmarks.json': '694c3560cdd01559a237d4b34df30226490edc97068c2a939f597127891b780a',
    'assets/hair-bob01.bin': '738fc6401e0a61a257f29ac8a54a30209c6c8f21b9d3099488927fa3335c7a56',
    'assets/hair-bob01.webp': 'cff034ccb57c2ad0b1fd640156e654c7ed3eb7a5a15dfdb0646dcfd93649ad83',
    'assets/hair-bob02.bin': 'b84250889faf2507d451b00245bb691c65b07c678c524826dbc21c1068ff060a',
    'assets/hair-bob02.webp': '4b7f77d93c58e0c4108950f30065474d9ef83487a7f52c712c9f880cbd8980fd',
    'assets/hair-braid01.bin': 'ab4aef95b4b4354ffb3aa72027376ff4fd5a4f0fbc878f71fff227f61fffd624',
    'assets/hair-braid01.webp': '87cb44a20af28b0eb3234753760d23e4e3e59e51dd1d8eb50582ee17146a420e',
    'assets/hair-long01.bin': '148676e1c4bef320148e1306712f55f608bf5b77a032d6dbc6c8652061b0ade8',
    'assets/hair-long01.webp': '6e78c8b33d53155ec11325a3fb023381e33dd21f625886d747a8f3bf6a1e0c7b',
    'assets/hair-ponytail01.bin': '123d861773a2f9c81b0c3d942e451faf219cd5e9dffe8a04cbb0e4431b64e171',
    'assets/hair-ponytail01.webp': 'e64f66c24b3f9fa33cf60d3bfb8efb62bd887da7192d6a467636a58754fe4812',
    'assets/hair-short01.bin': '6dfe22dbb874d24f631e1357f24bd4329d10b344b99071bb1c69ee50dbafa5fd',
    'assets/hair-short01.webp': '1116e65cb821c31ee4ded49a2fc09db64e037ca59d7ba639003d660e49d4bb25',
    'assets/hair-short02.bin': '35c359c72275cccd178a1a959b1bdf42f304926b63a44b8c386ec6e3e0e8bc39',
    'assets/hair-short02.webp': 'e66c300576a72a341b73f26c9e62e17045bf94aecfbb078cdd257af9c29fab6e',
    'assets/hair-short03.bin': 'c2b173cd0e2ccb36c58f2b7bd93d725c3f98edce2bfa0d4e51232d95a978871f',
    'assets/hair-short03.webp': 'bc168ca2ffd761bee116658baa8b7040e5bc050efed45099e6569025924294be',
    'assets/hair-short04.bin': '2a1f31e1c94da63f891fb3ec349e90c095fc6abc0003586a8f213e0b4fb8f149',
    'assets/hair-short04.webp': 'e44e7f08dc122767f150d3031111877863226f851f6eae2aa8abfd02ab0445eb',
    'assets/parts.bin': 'c55ea76eacb04def2bf9ff81e061d2aba05262c1b5443daf7a856db61830995d',
    'assets/skin-female.webp': '0436998acab644fd456d7e1d4275cf4b310f8bcf8e0edda093116029b4b3f989',
    'assets/skin-male.webp': '5fc54638de82e24941b195ae50d03ef3b73eeb9ff6b33987be71917411516c17',
  };
  assert.deepEqual(readdirSync(new URL('../assets/', import.meta.url)).filter((f) => f !== 'avatar.LICENSE').map((f) => `assets/${f}`).sort(), Object.keys(PINNED).sort(), 'no file added or removed without a pin');
  for (const [f, h] of Object.entries(PINNED)) assert.equal(createHash('sha256').update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex'), h, f);
  assert.match(readFileSync(new URL('../assets/avatar.LICENSE', import.meta.url), 'utf8'), /Apache License, Version 2\.0[\s\S]*CC0[\s\S]*MediaPipe/);
});
