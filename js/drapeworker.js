// Draping runs here, off the page. In: { garment, m, opts } (a profile's draft). Out: { body, garment, weights } or { error }.
// The body file is read once and kept for the next drape.
import { compute } from './calc.js';
import { computeSkirt } from './skirt.js';
import { parseAvatar, solveWeights, morph, normals } from './avatar.js';
import { drape } from './drape.js';

let avatar = null;
self.onmessage = async ({ data }) => {
  try {
    avatar ??= parseAvatar(await (await fetch(new URL('../assets/avatar.bin', import.meta.url))).arrayBuffer());
    const c = (data.garment === 'skirt' ? computeSkirt : compute)(data.m, data.opts);
    const weights = solveWeights(avatar, data.m), positions = morph(avatar, weights);
    const body = { positions, indices: avatar.indices, normals: normals(positions, avatar.indices) };
    const garment = drape(c, { ...avatar, positions });
    self.postMessage({ body, garment, weights }, [positions.buffer, body.normals.buffer, garment.positions.buffer, garment.normals.buffer, garment.indices.buffer, garment.seams.buffer]);
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  }
};
