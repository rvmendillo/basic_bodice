// The 3D view's maths: the body file, shaping it to measurements, meshing the pieces, and the drape itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { parseAvatar, parseParts, readChunks, eyeTriangles, placePart, renderPositions, bodyInfo, solveWeights, measuresWith, morph, normals, addKids, dressed, SHAPED, SEXES } from '../js/avatar.js';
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

test('the eyes are seen: the body\'s own plain eyeballs and tongue are not drawn, nor the clear cornea that the texture paints black', () => {
  const { tri, skin, map } = avatar.render, drawn = new Set(skin), rest = tri.filter((_, i) => !drawn.has(tri[i - (i % 3)])), pos = avatar.base.female;
  assert.deepEqual([skin.length / 3, rest.length / 3], [26692, 728]); // two eyeballs of 140 triangles and a tongue of 448
  const { eyes } = parseParts(read('parts.bin')), at = placePart(eyes, pos), { ball, cornea } = eyeTriangles(eyes);
  assert.deepEqual([ball.length / 3, cornea.length / 3], [1060, 980]);
  assert.ok(rest.every((r) => Math.hypot(pos[map[r] * 3], pos[map[r] * 3 + 2] - 0.6) < 0.08 && pos[map[r] * 3 + 1] < -0.06), 'all of it inside the face');
  const front = (of) => Math.min(...Array.from(of, (v) => at[v * 3 + 1])); // the front of the body looks towards -y
  assert.ok(front(cornea) < front(ball) - 0.002, 'the cornea bulges in front of the eyeball');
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

test('the worker: drapes on the body it is given, and reports an error instead of throwing', async () => {
  const sent = [], of = (f) => { const b = readFileSync(new URL(`../assets/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  globalThis.self = { postMessage: (m) => sent.push(m) };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (u) => { throw new Error(`the worker asked for ${u}`); };
  try {
    await import('../js/drapeworker.js');
    const ask = (data) => globalThis.self.onmessage({ data });
    await ask({ body: { avatar: of('avatar.bin'), extra: null } });
    assert.equal(sent.length, 0, 'the body alone: nothing to answer');
    await ask({ garment: 'bodice', m: { ...DEFAULTS }, opts: {}, sex: 'male', face: {} });
    assert.ok(sent[0].pos.length > 0 && sent[0].garment.positions.length > 0 && 'bust' in sent[0].weights); assert.equal(sent[0].garment.wears, 'man');
    await ask({ garment: 'skirt', m: { ...DEFAULTS, waist: 'x' }, opts: {} });
    assert.ok(sent.at(-1).error);
    await ask({ body: { avatar: of('avatar.bin'), extra: of('face-extra.bin') } }); // the face's other changes move the face, and nothing else
    for (const face of [{}, { 'chin-cleft-incr': 1 }]) await ask({ garment: 'skirt', m: { ...DEFAULTS }, opts: {}, sex: 'female', face });
    const [a, b] = sent.slice(-2).map((x) => x.pos), moved = a.filter((v, i) => v !== b[i]).length;
    assert.ok(moved > 0 && moved < 3000, `${moved} numbers moved`); assert.equal(sent.at(-1).garment.wears, 'woman');
  } finally { globalThis.fetch = realFetch; delete globalThis.self; }
});

test('nobody is without the base garment: what it covers on every body, and most of all on the children\'s', () => {
  const bin = (f) => { const b = readFileSync(new URL(`../assets/${f}`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
  const a = addKids(parseAvatar(bin('avatar.bin')), bin('avatar-kids.bin')), she = a.base.female, vertex = (list) => Array.from(list, (r) => a.render.map[r]), skin = [...new Set(vertex(a.render.skin))];
  // places on the woman's own shape; every body has them at the same vertices
  const trunk = (lo, hi) => skin.filter((v) => !a.arm[v] && she[v * 3 + 2] > lo && she[v * 3 + 2] < hi), legs = skin.filter((v) => she[v * 3 + 2] < -0.2), hands = skin.filter((v) => Math.abs(she[v * 3]) > 0.3), head = skin.filter((v) => she[v * 3 + 2] > 0.52);
  const chest = skin.filter((v) => [[0.066], [-0.066]].some(([x]) => Math.hypot(she[v * 3] - x, she[v * 3 + 1] + 0.135, she[v * 3 + 2] - 0.287) < 0.04)), parting = skin.filter((v) => Math.hypot(she[v * 3], she[v * 3 + 2] + 0.11) < 0.025);
  assert.ok(chest.length > 60 && parting.length > 6 && legs.length > 500 && hands.length > 500 && head.length > 500);
  const bodies = [['woman', she], ['man', a.base.male], ...['female', 'male'].flatMap((s) => Object.values(a.kids[s]).map((pos) => ['child', pos]))], triangles = {};
  assert.equal(bodies.length, 8);
  for (const [wears, pos] of bodies) {
    const d = dressed(a, pos, normals(pos, a.indices), wears), left = new Set(vertex(d.skin)), bare = (list) => list.filter((v) => left.has(v)).length, none = (list, what) => assert.equal(bare(list), 0, `${wears}: ${what}`), whole = (list, what) => assert.equal(bare(list), list.length, `${wears}: ${what}`);
    assert.ok(d.positions.length === d.normals.length && d.positions.length % 9 === 0 && d.positions.every(Number.isFinite) && d.normals.every(Number.isFinite));
    whole(legs, 'the legs below it'); whole(hands, 'the hands'); whole(head, 'the head'); none(parting, 'where the legs part');
    if (wears !== 'man') none(chest, 'the chest');
    if (wears === 'child') none(trunk(-0.125, 0.3), 'all of a child from the thighs to under the arms');
    triangles[wears] = d.positions.length / 9;
    const low = (k) => Math.min(...Array.from(d.positions.filter((_, i) => i % 3 === k))), high = (k) => Math.max(...Array.from(d.positions.filter((_, i) => i % 3 === k))), box = (k) => [0, 1].map((e) => [Math.min, Math.max][e](...Array.from(pos.filter((_, i) => i % 3 === k))));
    for (const k of [0, 1, 2]) { const [lo, hi] = box(k); assert.ok(low(k) >= lo - 0.0011 && high(k) <= hi + 0.0011, 'it lies on the body'); }
  }
  assert.ok(triangles.child > triangles.woman && triangles.woman > triangles.man);
  const pos = a.kids.female.children, N = normals(pos, a.indices);
  for (const wears of [undefined, 'nobody', null]) assert.deepEqual(dressed(a, pos, N, wears), dressed(a, pos, N, 'child'), 'whoever is not known gets what covers the most');
});

test('the files of the person are read number by number as they are written', () => {
  const buf = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), { header, chunks } = readChunks(buf), a = parseAvatar(buf), [lo, hi] = header.box;
  assert.deepEqual(a.base.female, Float32Array.from(chunks.female, (q, i) => lo[i % 3] + ((q + 32767) / 65534) * (hi[i % 3] - lo[i % 3])));
  assert.deepEqual(a.render.uv, Float32Array.from(chunks.uv, (u) => u / 65535));
  for (const t of a.targets.female) assert.deepEqual(t.deltas, Float32Array.from(chunks[`female.${t.name}.d`], (d) => d * header.targets.find((x) => x.body === 'female' && x.name === t.name).scale));
});

test('the files of the person are the reviewed export (scripts/avatar.py, scripts/face-landmarks.mjs, scripts/arkit-shapes.py, scripts/avatar-extra.py), with their licence', async () => {
  const { createHash } = await import('node:crypto');
  const { readdirSync } = await import('node:fs');
  const PINNED = {
    'assets/face-extra.bin': '00731961331871e05a37d936c12e868f979700b2ecc322fe9d1656eec7ce599e', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-afro01.bin': '06fe7e6ac73ebb299612ea196f6b80af53abf1bf7ccafc6dc01269eb707ee00d', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-afro01.webp': '6002d252f8f3d1d0b2802b0c0df0333f3dc86d3065491f432b7bb60e88d8953c', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-cortushaggygreenhair.bin': '6f95985cf2a15f192101778700ee6ae9346d05a50f48bfd85cfe608e59cb5568', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-cortushaggygreenhair.webp': '009ce85f783909ee949dce65a3c7fe3bf1532535fbe47347a7577c661b4d9bfd', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-cortushortmessyhair.bin': 'a839607fa3e144a887d4bf14e67a710e1f89f1839173f2dfbaf56f0a590e7f5e', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-cortushortmessyhair.webp': 'd08c964d3bb89b7dd4bf8b53dfd5f6879c1db018068439e3520171c59b83edff', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-cortustraightbangs.bin': 'f1aa76555a3248b78a833bb55ccea89d1677238b08280da9223a95e28fc11c53', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-cortustraightbangs.webp': '444c0a2edae90dd4e65c32616bb1b6aa8f5078235ce59d052d86bc92c717ba07', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-cortustrawberrycloudhair.bin': 'c1ce71d3a5546f38e7636b201660fbcdf888e65b7bdd59187df9f2a1b6106ec8', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-cortustrawberrycloudhair.webp': '4dea53c9e503ea86fbeeacc25a0da8da2a9db684657bf8ecee0fa1664a0a9484', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair01.bin': 'cd5fb715ab7ec5a133d40260822bba8fadc9a8448c0291d71d711eb322291d6d', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair01.webp': 'afc72571274bd8b9337f122d3454e682ee4c6a816a6651934fd042e0178975a2', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair02.bin': '0ac3c324263a465d007d0ddfeb6566f96fa65b7a80f1cb39c8d2e04380d746d3', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair02.webp': 'd697ff27c050d5686d6c1192cd1c02478f9a22a98fd09cc8a4bafd3967e5f3cd', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair05.bin': '150c37ea2f9f803c0442bb2f06cf1c3ed584337ec9a5daf6000bc470078f4c7f', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair05.webp': 'ecbf5a9d32311f06ba3ffd184d2bc1d619d440ab9014ca68df6e04bc095c849d', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair06.bin': 'a1f89078102f4761796f4432fdf2a474fc6f7fc31cf68909c41eeaae0eca68c2', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair06.webp': '21b670e0642e8d3a00e58d43b48b1a0a03b746e3d74acd84e46d4cbeadf893f5', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair11.bin': 'dba65e8393d64bd8b7f7dad75b493b513bcd592e689e92a59008d3efca9c1ee8', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair11.webp': '17e0708f5939f17253f6364767cbd0daeb61973369061789833f02d4c7359173', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair12.bin': '40c31c4f700d8c40f196fde103d56eb4c0ff94e7bda73aaf7d22d9da2c0c9c01', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair12.webp': 'b11365c75758c7f11ae4755e026c03ae19158155a07a18e38adaab2ec553445c', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair13.bin': 'a408876bbb500b5ad4b40a9d1f93ccf2e8056d6eca3b653429a6871a72f1e0da', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair13.webp': '1a5c42159f22ff6e80ceda39351198732e6f880e3a65300db24cba157550c76d', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair14.bin': '352c1015bc7526296adbb6a204457eafaf32c87b62183065856512cc5f3409ef', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair14.webp': '96031d37af3c93e54786781045d615a3bbf191aead6829fb3d476e449bb692ff', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair17.bin': '8cb378062c6987d99ec2a21eead88c5411e24d1647dc9b8307693e5fb1d42395', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair17.webp': 'c37555b3feb3f803d684c4bd154fc8ab5e7703881686707be775842d8eac0bfe', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair18.bin': '7735541269ea704f04973496699a8afbcf660db2f026b989701b662c1758ba43', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-culturalibrehair18.webp': 'dee0185e68ad0b7ce75b10b85069c5fe87db7e2f63586c9697df519781e8db5b', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsadriennehair.bin': '41ab5cadf0c535f854defae6d6f750f04f285cd41f60a6b7bc1ab267981b49e4', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsadriennehair.webp': '4c8a5d090a1866260b409f5859b68987376f873c7ba37a2b6e93480bc3fa551a', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsashleymayhair.bin': '9cd22a82e10348515e44e7ffce2428aef27cb7687d2b0abc5872112025b03816', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsashleymayhair.webp': 'c271714161dee491ef9971e4ce599c8f51841ef6974eb46144e18627ac00a5af', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsbraidedrows.bin': '60d7e72b579f5cbf157525bf0430565e6221ad50f72899d93dc88392e6caaa0a', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsbraidedrows.webp': '73f2e64ff78ebea3fbde317e0655847a86a23394b8ca8c4e164c32a8ef6b1717', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsdaisyhair.bin': 'f3655f98246e80106045c218af0e9c1a092aca65b5e178b2c35b664f61c56743', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsdaisyhair.webp': '6d12d77ac82dbb09186330003f86608691717f8043f370590d7c0dd158e1b7e0', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsdoublemhbraid.bin': '449ad708f036d179aab26d1b3697d0cc42f7f2a95266f5376800a47a66582aa8', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsdoublemhbraid.webp': '7588f5f9f61ae3c76633fd764913f287374ba3d5a72b44e8c2b74c1875c8c869', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsfrenchbraidvariation.bin': 'acf7f2fdc4a46e2fadea1381702f5d3c2e5522fd23e2810f0ddb4c7983715400', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsfrenchbraidvariation.webp': '68580d6d2ff004c078bbbe017472b5fd967ec4c079b9263dd24e6805b788d66d', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsgrumphair.bin': '6951fb18c6d10db8ed3837a68c92f962d277eb0664c7607838c01c989c03f256', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsgrumphair.webp': 'a1cd6da4c5a4cdfa106d21da1cc2645d186c28150e9daa919cedd96c49966570', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvshazelhair.bin': '014c48a467e0d632a1252af156f63f6eda7197e30c380051aab375f643cfd841', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvshazelhair.webp': '439af5da2183b2cb4573c405c67cb5bddf7d0babcf05ed8a5c8d863e8c20b771', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsinvertedcurlybob.bin': '5c6ddec8eef7fa1e58512ac58584ea3267c12d0bb6f080884f348e74c3c76d93', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsinvertedcurlybob.webp': 'abeb8a40a00f94239841518a56da478d2cd165ccf1d04488cb583924cf3cacb7', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsislandprincesshair.bin': 'c75f0b056ebdbba32d11353a390a712a9432c68021c6bcb1fe6ab9c2a689b201', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsislandprincesshair.webp': '02743060e668f2a45bb6155b72a9222820d605ee03e63a8952d3a53607854e71', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsladyhippyhair.bin': 'a60c01d163f3ca9d6ce91a103f5fa1e8363c0f9f21fa1311d132be65d06c1e4f', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsladyhippyhair.webp': 'ab429d1bf9cb74d52641058c1cfd88e64c1354921ad24c5037d52aa9e9bdaa68', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvslarahair.bin': '2b9ad6e6c29878f6ffd6a7b2f69b221801786dcad6f7b7e6d6a9a21c37c24e8e', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvslarahair.webp': '3c358db626821ee89517c2031875212c47990ceb47c5a2c212aacdb6d437d310', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsmaxwellhair.bin': '283db408868588d4f5fc7e0ef392afe608b645a647d5f83f9aefb39b93f810cc', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsmaxwellhair.webp': '65c5bb5e3ccc5468e3ac9a1f94ae5669426f9059bd5d30539322c47f3cbaa342', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsmickyafro.bin': '1141eedd950c3473669723bd74aba00a4e6ea035a86648aa04501da328c95510', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsmickyafro.webp': '4cafe2076622c4049652454c09e821436b3c122b62edec53d0a87617e49f5ef7', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsreversefrenchbraidbu.bin': '251d241fca3080db029e60e9d5bfa1a6aeb1cc9818740eebd826e56f325e3b33', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsreversefrenchbraidbu.webp': '5641de5cf335fe92f32e0afefaae56da3006a638141dbe06e8bf82fa9f4cbe44', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsshortdaisyhair.bin': 'a54efee1cdcebe4857f68c01fec590f72ae13d6ad497530ca32bba1b36002453', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsshortdaisyhair.webp': '6d12d77ac82dbb09186330003f86608691717f8043f370590d7c0dd158e1b7e0', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsshortsidedo.bin': '12b81a19e89d2588b07e967f85f6fe32b8187da8de56ac1ec81e3c4a629c68ea', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsshortsidedo.webp': 'cef20cd28d2aa9ad9193e5a0eae6f88197e7f08eee424942d6118823082bd9b8', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsunkemptfrenchbraid.bin': '3d17a7163f99a19c2c0980fd69bcfffc631942e51f7d85808f159699cd66b527', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvsunkemptfrenchbraid.webp': '41ba0816e9758579fe7d33b393feb607224e60e14d8bd5157eb3b580b394196f', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvswavybob.bin': '236efcbf82a26c5a8b132adac77b2cf0491dc58c9eab3bebccff50a455492c0d', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvswavybob.webp': '82d9c2e8338c66b107aba8285314007a0bacfd00f6a3c6cde6d93e13c1590d11', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvswitchylilbob.bin': '07adc3a8a877d648775077a83ba1041051c5a707b5a223f3f053ddaf61e0668b', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-elvswitchylilbob.webp': 'e845c5fc6ed33596cee373a836c218f1bd3ed542f5c8dcd955cbdea36f535eac', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-faydaenhair1.bin': '34bd1047d988e8f97da88afe903a7b104343518323d892976e6a6ca247edbd89', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-faydaenhair1.webp': '8227488b79649b0f398d6d9b50b151a53f9ae174fd8167ac0ce3d4529fbc4260', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-grinsegoldwigbowtie.bin': 'ce931d5f826fba5a52d6aea3e6844047a5a171dd7f753ae3fefd2309476abc0e', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-grinsegoldwigbowtie.webp': '7ed2e8d2deb83e025fa0976a624738b0e875fc724fd924c8c707a08db9a4d332', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-grinsegoldwigbunblondebr.bin': '74f14f916a65a79f95be77cf4c5b7b863fb637cdc550b0111b6a94c4124ff4c0', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-grinsegoldwigbunblondebr.webp': '79dc8c403cdef7e8f84ce4b969b12a27c0e67afbaaceb88657863e9575562047', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-learninganimehair.bin': '90b488832070c0fc612887bd7edb5785288ba9ac4d62622971981af2b19e94c6', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-learninganimehair.webp': '95a8f0b3f4eeb6b5dc866efea958ce01e18964a908a48a626478eb5e0f557e4d', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-littlerightbobcuthair.bin': '35343873dd4c0160863ed021c3a26f538ccf05e92b27a48187566766a80aa8b0', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-littlerightbobcuthair.webp': 'ae9dcd9cf11b003b4103f58524dc49b8e39cd60ef83175db98d14369151b1b45', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-o4sakenchinesebob01.bin': 'ad774953280e9a3173c732e94295941cfbe7897751d58aebcde287b3a8d94b23', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-o4sakenchinesebob01.webp': 'c45c0478fa2c7e8a0750ffb333ff0c00952e1da7d407b90a871fe3d2b2236287', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-o4sakencurly01.bin': 'cf80349801295267b089a6ab13a1b01c3d36d532c7b62fdc70ed325f1eaa62b9', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-o4sakencurly01.webp': 'c45c0478fa2c7e8a0750ffb333ff0c00952e1da7d407b90a871fe3d2b2236287', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-o4sakenlong01.bin': 'a17b11d5d3b6c27b8fd6601574b0ebe3e98cc671939087dd84335723e0e06e21', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-o4sakenlong01.webp': 'c45c0478fa2c7e8a0750ffb333ff0c00952e1da7d407b90a871fe3d2b2236287', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-punkduckalpha7curly.bin': '15eda36c1f2bc11568801526d0f928d9bdf0d5931eb7ea663fcfcf2ef7ae349e', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-punkduckalpha7curly.webp': '803466b5508938f800dade3093e417481def9ee3f93a13e4c5561cb391e5453c', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-punkduckalpha7curly2.bin': '173a008ad133c30a14f1411987671ad5430e42550587596cc13a94fa2f82f2e1', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-punkduckalpha7curly2.webp': '02fa50d9637bebb22adf61126be80607dcb3fc5d741912f09a878711ad1c66b4', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-punkduckalpha7long.bin': '12540183d73be7b598bdfaf5fdeecab9e0807da3ae9499a8995df692b927b82a', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-punkduckalpha7long.webp': '9fed2d91d6bbe64a3298011930f49f640585318cf762bbdbfebba523afa01252', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-punkduckalpha7long2.bin': 'ec5985bbb227333d6bcbec70167d323839ded4a12ad58114acd50edd9314c9b2', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-punkduckalpha7long2.webp': 'e8f028b586a3e45080c489601b37a61ea5ea40ce360f4387644bbdedb091f4e5', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-rehmanpolanskihairbunbro.bin': 'd13744981069efe9768b53d1e46cab7ede9d95def37544e4b525f902dc00d7e6', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-rehmanpolanskihairbunbro.webp': 'bf26ed655ff7b725b2f51a2791e78d91df4921fcea6a36db3a8db1ace6451520', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-sonntag78blondwithheadba.bin': 'c96681adc0cf6c7202a618c20f91fa9ec95212a02e97b6b5d4e70729f9a8696f', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-sonntag78blondwithheadba.webp': 'af976ac92497fccfe9d7f4a2ed6ebc25ea01dd4b9a211a5b4c7aee2b399bbce7', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-sonntag78junglebookhair.bin': 'd2ab8f94943bb889c197f47cfa510c4ddfcd3868b6963fb273f4f18e930bc886', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-sonntag78junglebookhair.webp': 'acd3609ad4aea6b6ce5ce2b917a56ebc7ae3632a0d2b4bd0a37aafb7b1634e7d', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigobluntbob.bin': '826010ff6ddb08b5ccae9fd9a82bfddf727a8b280c9a829d80c6ede012a2d411', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigobluntbob.webp': '95e8a6610259553e69ff41cf18e74e58cc6a73622a98a05473bb1ea09ca89196', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigobluntbobwithbangs.bin': '35422c98e28206f34847a174eb34481ec0501ce2a9211c40c3868f60e4308717', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigobluntbobwithbangs.webp': 'd3fe54e56716e33a7cb61446a62e44ccfab48c8852ad8023bfd38f055d7b55ec', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigocurledunderbob.bin': '4ac8edc7256fcd92f2cec31ef660520e52421779d6a59e591b9648288df59b0a', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigocurledunderbob.webp': '3789c05d2bd840cae6056adf932279a3c770a1f785e62a2b603a233708619125', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigocurledunderbobwithb.bin': 'f676c18a620150205aae6dc2de2205cadea1e9c5adff80feb6af822ffd24e1a9', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigocurledunderbobwithb.webp': '652164573e017f413d977cc2428d22e773610c629846c02b2979847eaead8ba1', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigoinvertedbob.bin': '28d1775f82c6f9347c21026d126382fddea70b7db478065d84ed21095ffbe599', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigoinvertedbob.webp': 'f3f68de46e927b7bbc716398f45036f0cbca134b7a5a86d54277b30259cb9b94', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigoinvertedbobwithbang.bin': '25694f944d3c2defe339859cb64218187f7e96d25546c73b2d9130274666dbe0', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair-toigoinvertedbobwithbang.webp': 'c7737c6833e032140a06cc7b7fbc921e8746be1d365cfc1ae927d8358aa2fc14', // story 10.6 (scripts/avatar-extra.py)
    'assets/hair.json': '61e731847adfa17ffb7c933457baa6d54d88f8197090941e555ff187293d34de', // story 10.6 (scripts/avatar-extra.py)
    'assets/mouth.bin': 'e362753187c983751a2d54d4d911126122c0f1fb04148b03b9c7a2b018fd4ce7', // story 10.6 (scripts/avatar-extra.py)
    'assets/teeth.webp': '8433ab25c68f9d405f60eaa06d887f42f9da67b0da0d95fe27e05d5777563e0f', // story 10.6 (scripts/avatar-extra.py)
    'assets/tongue.webp': 'f720c3fdb5aeb92e5fb03c681132750f6e81b9d708f259a0ec94f6e00cfa8d99', // story 10.6 (scripts/avatar-extra.py)
    'assets/arkit.bin': '7b31b48bfc4dd76f330c653395192f7792f73f5397759476cf33169cb024c4e4', // scripts/arkit-shapes.py (Blender), story 10.5
    'assets/avatar.bin': '0d08986aa413427bc98de83608d14b10190e6c127b820110849cc0fe7622855e',
    'assets/avatar-kids.bin': '6bb095adf73e99c30f7a57bc41b419c35c25b0bd9a8dbe79df7bcac8c4c46d3a', // the children's bodies, scripts/avatar-age.py (story 10.8)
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
