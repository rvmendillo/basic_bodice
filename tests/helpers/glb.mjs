// Test helpers for the free server's 3D head (1.38.0): a GLB writer and a made-up FLAME-sized head (never a real person's).
import { FLAME_VERTICES } from '../../js/facecloud.js';

/** A GLB of positions (xyz) and indices (`indexType`: 5125, 5123 or 5121), its node given `node` (translation, matrix…), positions with `stride` bytes. */
export function glb(positions, indices, { node = {}, stride = 12, noIndices = false, indexType = 5125 } = {}) {
  const isz = { 5125: 4, 5123: 2, 5121: 1 }[indexType], n = positions.length / 3, posBytes = n * stride, idxBytes = noIndices ? 0 : indices.length * isz;
  const bin = new DataView(new ArrayBuffer(Math.ceil((posBytes + idxBytes) / 4) * 4));
  for (let v = 0; v < n; v++) for (let c = 0; c < 3; c++) bin.setFloat32(v * stride + c * 4, positions[v * 3 + c], true);
  if (!noIndices) indices.forEach((x, i) => (isz === 4 ? bin.setUint32(posBytes + i * 4, x, true) : isz === 2 ? bin.setUint16(posBytes + i * 2, x, true) : bin.setUint8(posBytes + i, x)));
  const json = {
    asset: { version: '2.0' }, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, ...node }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, ...(noIndices ? {} : { indices: 1 }) }] }],
    accessors: [{ bufferView: 0, componentType: 5126, count: n, type: 'VEC3' }, ...(noIndices ? [] : [{ bufferView: 1, componentType: indexType, count: indices.length, type: 'SCALAR' }])],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: posBytes, ...(stride !== 12 ? { byteStride: stride } : {}) }, ...(noIndices ? [] : [{ buffer: 0, byteOffset: posBytes, byteLength: idxBytes }])],
    buffers: [{ byteLength: bin.byteLength }],
  };
  let text = JSON.stringify(json); while (text.length % 4) text += ' ';
  const j = new TextEncoder().encode(text), out = new DataView(new ArrayBuffer(12 + 8 + j.length + 8 + bin.byteLength));
  out.setUint32(0, 0x46546c67, true); out.setUint32(4, 2, true); out.setUint32(8, out.byteLength, true);
  out.setUint32(12, j.length, true); out.setUint32(16, 0x4e4f534a, true); new Uint8Array(out.buffer, 20, j.length).set(j);
  out.setUint32(20 + j.length, bin.byteLength, true); out.setUint32(24 + j.length, 0x004e4942, true);
  new Uint8Array(out.buffer, 28 + j.length).set(new Uint8Array(bin.buffer));
  return out.buffer;
}

// A made-up FLAME-sized head: a face (an ellipsoid cap towards +z) with a hole for the mouth, a wall far behind it, and
// two eyeballs (FLAME's own vertex ranges) bulging in front of the face, which the depth must leave out.
export const faceZ = (x, y) => 0.05 * Math.sqrt(Math.max(0, 1 - (x / 0.11) ** 2 - (y / 0.16) ** 2));
export const mouth = (x, y) => Math.abs(x) < 0.012 && Math.abs(y + 0.06) < 0.006;
/** The head: its face 20 × 28 cm round the nose tip (0, 0), the eyes 6 cm apart at height `eyeY`. */
export function head({ eyeY = 0.03 } = {}) {
  const P = new Float32Array(FLAME_VERTICES * 3), I = [], G = 60, at = (i, j) => i * G + j;
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const x = -0.1 + (0.2 * j) / (G - 1), y = -0.14 + (0.28 * i) / (G - 1); P.set([x, y, faceZ(x, y)], at(i, j) * 3); }
  for (let i = 0; i + 1 < G; i++) for (let j = 0; j + 1 < G; j++) {
    const x = -0.1 + (0.2 * (j + 0.5)) / (G - 1), y = -0.14 + (0.28 * (i + 0.5)) / (G - 1);
    if (!mouth(x, y)) I.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
  }
  const w = 3600; P.set([-0.2, -0.2, -0.3, 0.2, -0.2, -0.3, 0, 0.3, -0.3], w * 3); I.push(w, w + 1, w + 2); // the wall behind
  for (const [from, cx] of [[3931, 0.03], [4477, -0.03]]) {
    for (let v = 0; v < 546; v++) { const a = (v / 546) * Math.PI * 2, b = ((v % 21) / 21) * Math.PI; P.set([cx + 0.012 * Math.cos(a) * Math.sin(b), eyeY + 0.012 * Math.sin(a) * Math.sin(b), 0.06 + 0.012 * Math.cos(b)], (from + v) * 3); }
    for (let v = 0; v + 2 < 546; v += 3) I.push(from + v, from + v + 1, from + v + 2);
  }
  return { positions: P, indices: Uint32Array.from(I) };
}
