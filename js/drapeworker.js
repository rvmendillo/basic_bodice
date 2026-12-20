// Draping runs here, off the page. In: { garment, m, opts, sex, face } (a profile's draft and look).
// Out: { pos (the shaped body's positions), garment, weights } or { error }. The body file is read once and kept.
import { compute } from './calc.js';
import { computeSkirt } from './skirt.js';
import { parseAvatar, solveWeights, morph, bodyInfo } from './avatar.js';
import { drape } from './drape.js';

let avatar = null;
self.onmessage = async ({ data }) => {
  try {
    avatar ??= parseAvatar(await (await fetch(new URL('../assets/avatar.bin', import.meta.url))).arrayBuffer());
    const sex = data.sex === 'male' ? 'male' : 'female';
    const c = (data.garment === 'skirt' ? computeSkirt : compute)(data.m, data.opts);
    const weights = solveWeights(avatar, data.m, sex), pos = morph(avatar, weights, { sex, face: data.face ?? {} });
    const garment = drape(c, { positions: pos, indices: avatar.indices, arm: avatar.arm, landmarks: bodyInfo(avatar, sex).landmarks });
    self.postMessage({ pos, garment, weights }, [pos.buffer, garment.positions.buffer, garment.normals.buffer, garment.indices.buffer, garment.seams.buffer]);
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  }
};
