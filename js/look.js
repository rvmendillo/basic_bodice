// The 3D person's look, kept per profile: body, hairstyle, colours (sRGB with alpha, '#rrggbbaa') and face weights.
export const FABRICS = Object.freeze({ rose: '#c9566fff', denim: '#3d5a80ff', linen: '#d8cbb0ff', sage: '#7d9a7eff' });
export const HAIRSTYLES = Object.freeze({ bob02: 'Bob', bob01: 'Side bob', ponytail01: 'Ponytail', long01: 'Long', braid01: 'Braid', short01: 'Short', short02: 'Crop', short03: 'Buzz', short04: 'Fade' });
export const DEFAULT_LOOK = Object.freeze({ sex: 'female', hair: 'bob02', hairColor: '#6b4a35ff', skin: '#e0b496ff', eyes: '#5a3b22ff', fabric: FABRICS.rose, face: {} });
export const PRESETS = Object.freeze({
  skin: ['#f6d7c3ff', '#e0b496ff', '#c68e68ff', '#a0694aff', '#6f4531ff', '#4a2d20ff'],
  hairColor: ['#1c1410ff', '#3b2a20ff', '#6b4a35ff', '#a87a4bff', '#d8b47aff', '#9a9a9aff', '#a3362aff'],
  eyes: ['#3b2416ff', '#5a3b22ff', '#2f6b8eff', '#4f7a4aff', '#7a7a7aff'],
  fabric: Object.values(FABRICS),
});
const HEX = /^#[0-9a-f]{8}$/;
const FACE_MAX = 60;

/** Any stored value -> a valid look (unknown or bad fields fall back to the defaults). */
export function cleanLook(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const col = (v, d) => (typeof v === 'string' && HEX.test(v.toLowerCase()) ? v.toLowerCase() : d);
  const face = {};
  if (r.face && typeof r.face === 'object') {
    for (const [k, v] of Object.entries(r.face).slice(0, FACE_MAX)) {
      if (/^[a-z0-9-]{1,40}$/.test(k) && Number.isFinite(v)) face[k] = Math.max(-1, Math.min(1, v));
    }
  }
  const shape = {};
  if (r.shape && typeof r.shape === 'object') {
    for (const [k, v] of Object.entries(r.shape).slice(0, 52)) {
      if (/^[a-zA-Z]{4,24}$/.test(k) && Number.isFinite(v) && v > 0) shape[k] = Math.min(1, Math.round(v * 100) / 100);
    }
  }
  return {
    sex: r.sex === 'male' ? 'male' : 'female',
    hair: r.hair === '' || Object.hasOwn(HAIRSTYLES, r.hair) ? r.hair : DEFAULT_LOOK.hair,
    hairColor: col(r.hairColor, DEFAULT_LOOK.hairColor), skin: col(r.skin, DEFAULT_LOOK.skin), eyes: col(r.eyes, DEFAULT_LOOK.eyes),
    fabric: col(r.fabric, DEFAULT_LOOK.fabric), face,
    ...(Object.keys(shape).length ? { shape } : {}), // ARKit face controls (0..1), story 10.5
  };
}
