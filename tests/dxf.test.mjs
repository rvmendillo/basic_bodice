import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULTS, compute } from '../js/calc.js';
import { computeSkirt } from '../js/skirt.js';
import { pieceOutlines } from '../js/draw.js';
import { toDXF, dxfPieces, AAMA } from '../js/dxf.js';

/** A small DXF reader: blocks with their polylines (vertices), lines and texts, each with its layer. */
function readDXF(text) {
  const lines = text.split('\n'), pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([Number(lines[i]), lines[i + 1]]);
  const blocks = {}, inserts = [];
  let section = '', block = null, ent = null, poly = null;
  const close = () => {
    if (!ent) return;
    if (ent.type === 'BLOCK') { block = { name: ent[2], polys: [], lines: [], texts: [] }; blocks[block.name] = block; }
    else if (ent.type === 'POLYLINE') { poly = { layer: Number(ent[8]), v: [] }; block.polys.push(poly); }
    else if (ent.type === 'VERTEX') poly.v.push({ x: Number(ent[10]), y: Number(ent[20]) });
    else if (ent.type === 'LINE') block.lines.push({ layer: Number(ent[8]) });
    else if (ent.type === 'TEXT') block.texts.push(ent[1]);
    else if (ent.type === 'INSERT') inserts.push(ent[2]);
    ent = null;
  };
  for (const [code, v] of pairs) {
    if (code !== 0) { if (ent) ent[code] = v; else if (code === 2) section = v; continue; }
    close();
    if (v === 'ENDBLK') block = null;
    else if (['BLOCK', 'POLYLINE', 'VERTEX', 'LINE', 'TEXT'].includes(v) || (v === 'INSERT' && section === 'ENTITIES')) ent = { type: v };
  }
  return { blocks, inserts };
}

test('dxf: a band\'s grain runs along its length, the other pieces\' along their centre lines', () => {
  const pieces = dxfPieces(computeSkirt({ ...DEFAULTS }, { seam: 0.5 }));
  assert.deepEqual(pieces.map((p) => [p.name, p.grain]), [['Skirt back', 'y'], ['Skirt front', 'y'], ['Waist band', 'x']]);
  const { blocks } = readDXF(toDXF(computeSkirt({ ...DEFAULTS }, { seam: 0.5 })));
  assert.equal(Object.values(blocks).filter((b) => b.lines.some((l) => l.layer === AAMA.GRAIN)).length, 3, 'a grain line on every piece');
});

test('dxf: one block per bodice piece; cut and sew lines match the outlines; fold and grain; AAMA text', () => {
  const c = compute({ ...DEFAULTS }, { seam: 0.625 });
  const text = toDXF(c, { size: '8' });
  assert.match(text, /^0\nSECTION\n2\nHEADER/); assert.match(text, /\n0\nEOF\n$/);
  const pieces = dxfPieces(c), outlines = pieceOutlines(c);
  assert.deepEqual(pieces.map((p) => [p.name, p.qty]), [['Bodice back', 2], ['Bodice front', 1]], 'front on the fold: cut 1');
  assert.ok(pieces[1].fold && !pieces[0].fold);
  const { blocks, inserts } = readDXF(text);
  assert.deepEqual(Object.keys(blocks).sort(), ['P1', 'P2']); assert.equal(inserts.length, 2);
  for (const [i, id] of ['P1', 'P2'].entries()) {
    const b = blocks[id];
    const sew = b.polys.find((x) => x.layer === AAMA.SEW), cut = b.polys.find((x) => x.layer === AAMA.CUT);
    assert.equal(sew.v.length, outlines[i].pts.length, 'the sew line is the finished outline');
    sew.v.forEach((v, k) => { assert.ok(Math.abs(v.x - outlines[i].pts[k].x) < 1e-3 && Math.abs(v.y - outlines[i].pts[k].y) < 1e-3); });
    assert.ok(cut.v.length >= 3, 'a cut line');
    assert.ok(b.lines.some((l) => l.layer === AAMA.GRAIN), 'a grain line');
    assert.ok(b.texts.includes('Size: 8') && b.texts.some((t) => t.startsWith('Piece Name: Bodice')));
  }
  assert.ok(blocks.P2.lines.some((l) => l.layer === AAMA.MIRROR), 'the front has a mirror (fold) line');
});

test('dxf: no seam allowance: the cut line is the outline and there is no sew line; skirt has three pieces', () => {
  const c = compute({ ...DEFAULTS }, {});
  const pieces = dxfPieces(c);
  assert.ok(pieces.every((p) => !p.sew));
  assert.deepEqual(pieces[0].cut, pieceOutlines(c)[0].pts);
  const s = computeSkirt({ ...DEFAULTS }, { seam: 0.5 });
  const sp = dxfPieces(s);
  assert.deepEqual(sp.map((p) => p.name), ['Skirt back', 'Skirt front', 'Waist band']);
  assert.equal(sp[2].sew, undefined, 'the waist band has its allowance built in');
  const text = toDXF(s, { style: 'Line\nbreak' });
  assert.match(text, /Style Name: Line break/); assert.match(text, /Size: -/);
});
