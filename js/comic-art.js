// The comic's two characters as small inline SVG: original flat shapes, no outline style borrowed from any comic.
// Tala: a pattern-maker with a bun and a tape measure. Mika, the student: short hair and a notebook. Three poses each.
// Animated by CSS (css/styles.css): the body breathes, the eyes blink, and while a bubble speaks its mouth and arms move.
export const POSES = Object.freeze(['explain', 'point', 'ask']);

const LOOK = {
  tala: { skin: '#c68863', hair: '#3b2a20', top: '#0058bc', extra: '<circle cx="32" cy="9" r="6" fill="#3b2a20"/><path d="M22 40 q10 8 20 0" stroke="#ffcc00" stroke-width="3" fill="none"/>' },
  student: { skin: '#f0c8a0', hair: '#8a5a2b', top: '#ff9500', extra: '<rect x="38" y="46" width="12" height="15" rx="2" fill="#fff" stroke="#6e6e73"/>' },
};
// Arms for each pose, as two paths from the shoulders (22,40) and (42,40).
const ARMS = {
  explain: 'M22 40 L12 52 M42 40 L54 30',
  point: 'M22 40 L14 56 M42 40 L60 38',
  ask: 'M22 40 L16 54 M42 40 L44 24',
};

/** A character in a pose, as an SVG string (decorative: the bubble names the speaker). Unknown values fall back. */
export function character(who, pose) {
  const known = Object.hasOwn(LOOK, who), c = known ? LOOK[who] : LOOK.student, p = Object.hasOwn(ARMS, pose) ? pose : 'explain', arms = ARMS[p];
  return `<svg class="char char-${known ? who : 'student'} pose-${p}" viewBox="0 0 64 80" width="64" height="80" aria-hidden="true" focusable="false"><g class="body">`
    + `<rect x="20" y="38" width="24" height="34" rx="10" fill="${c.top}"/>`
    + `<path class="arms" d="${arms}" stroke="${c.skin}" stroke-width="5" stroke-linecap="round" fill="none"/>`
    + `<g class="head"><circle cx="32" cy="24" r="12" fill="${c.skin}"/>`
    + `<path d="M20 22 q12 -16 24 0 q-12 -6 -24 0z" fill="${c.hair}"/>`
    + `<g class="eyes"><circle cx="28" cy="25" r="1.5" fill="#1d1d1f"/><circle cx="36" cy="25" r="1.5" fill="#1d1d1f"/></g>`
    + `<path class="mouth" d="M28 30 q4 ${p === 'ask' ? 0 : 3} 8 0" stroke="#1d1d1f" stroke-width="1.5" fill="none"/></g>`
    + `${c.extra}</g></svg>`;
}

/** The pose of a bubble: the student asks; Tala explains, and points at the drawing on every other line. */
export const poseFor = (who, i) => (who === 'student' ? 'ask' : i % 2 ? 'point' : 'explain');
