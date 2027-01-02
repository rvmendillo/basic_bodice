// Draping runs here, off the page. In: first { body: { avatar, extra } } (the files avatar.bin and face-extra.bin, which
// the page has already), then { garment, style?, m, opts, sex, face, exact? } (a profile's draft, its chosen style and
// look; exact: the 1:1 face offsets). A block drapes as js/drape.js does it; any other style from its own pieces
// (js/drapestyle.js), checked: no NaN, sewn seams closed within 1 cm, the cloth outside the body.
// Out: { pos (the shaped body's positions), garment (with who `wears` it), weights }, { styleError } (the style cannot be shown in 3D) or
// { error }.
import { compute } from './calc.js';
import { computeSkirt } from './skirt.js';
import { parseAvatar, parseFaceExtra, solveWeights, morph, bodyInfo, addKids } from './avatar.js';
import { drape } from './drape.js';
import { drapeStyle } from './drapestyle.js';
import { styleById, draftStyle } from './styles/index.js';
import { kidGroupOf } from './styles/kids.js';

/** Why a draped style cannot be shown ('' when it can): AC5's checks. */
export function styleProblem(g) {
  if (!g.positions.every(Number.isFinite)) return 'the cloth could not be settled';
  if (g.stats.seamGap > 0.01) return `a seam stays ${(g.stats.seamGap * 100).toFixed(1)} cm open`;
  if (!(g.stats.median >= 0)) return 'the cloth ends up inside the body';
  return g.seams.length ? '' : 'no seams to sew';
}

let avatar = null;
self.onmessage = async ({ data }) => {
  try {
    if (data.body) {
      avatar = parseAvatar(data.body.avatar);
      if (data.body.extra) avatar.faceExtra = parseFaceExtra(data.body.extra); // the sliders' other face changes (story 10.6)
      return;
    }
    const sex = data.sex === 'male' ? 'male' : 'female';
    const st = styleById(data.style), styled = st && !st.block;
    const c = styled ? null : (data.garment === 'skirt' ? computeSkirt : compute)(data.m, data.opts);
    const kid = st?.family === 'kids' ? kidGroupOf(st.id) : null; // a Kids style: on a child of its size's age
    if (kid && !avatar.kids) addKids(avatar, await (await fetch(new URL('../assets/avatar-kids.bin', import.meta.url))).arrayBuffer());
    const weights = kid ? {} : solveWeights(avatar, data.m, sex), pos = morph(avatar, weights, { sex, face: data.face ?? {}, exact: kid ? null : data.exact ?? null, kid });
    const body = { positions: pos, indices: avatar.indices, arm: avatar.arm, landmarks: bodyInfo(avatar, sex, kid).landmarks };
    let garment;
    if (styled) {
      try {
        garment = drapeStyle(await draftStyle(st.id, data.m, data.opts), body, data.steps ? { steps: Math.min(220, Math.max(1, Math.round(data.steps))) } : {});
      } catch (e) { self.postMessage({ styleError: String(e?.message ?? e) }); return; }
      const why = styleProblem(garment);
      if (why) { self.postMessage({ styleError: why }); return; }
    } else garment = drape(c, body);
    garment.wears = kid ? 'child' : sex === 'male' ? 'man' : 'woman'; // under it: js/avatar.js dressed
    self.postMessage({ pos, garment, weights }, [pos.buffer, garment.positions.buffer, garment.normals.buffer, garment.indices.buffer, garment.seams.buffer]);
  } catch (e) {
    self.postMessage({ error: String(e?.message ?? e) });
  }
};
