// Brand: name, tagline, links and the logo (a bodice block between the back blue and the front pink).
export const BRAND = Object.freeze({
  name: 'Basic Bodice Block',
  short: 'Bodice',
  tagline: 'Draft your block, step by step.',
  url: 'https://rvmendillo.github.io/basic_bodice/',
  repo: 'https://github.com/rvmendillo/basic_bodice',
  blue: '#0a84ff',
  pink: '#ff375f',
});

// Logo geometry in a 100 x 100 box, y down. Bodice front with two waist darts.
export const LOGO_BODY = [
  ['M', 40, 20], ['C', 40, 27, 44, 31, 50, 31], ['C', 56, 31, 60, 27, 60, 20],
  ['L', 75, 26], ['C', 71, 34, 70, 43, 78, 47], ['L', 76, 80],
  ['L', 64, 80], ['L', 61, 58], ['L', 58, 80], ['L', 42, 80], ['L', 39, 58], ['L', 36, 80],
  ['L', 24, 80], ['L', 22, 47], ['C', 30, 43, 29, 34, 25, 26], ['Z'],
];
export const LOGO_CF = [[50, 35], [50, 76]]; // dashed centre-front line

export const logoPathD = (cmds = LOGO_BODY) => cmds.map(([c, ...n]) => c + n.join(' ')).join(' ');

/** Logo as SVG markup. rounded: draw the rounded-square tile (false = full-bleed square, for app icons). */
export function logoSVG({ size = 100, rounded = true, id = 'bb' } = {}) {
  const [a, b] = LOGO_CF;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">`
    + `<defs><linearGradient id="${id}-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BRAND.blue}"/><stop offset="1" stop-color="${BRAND.pink}"/></linearGradient></defs>`
    + `<rect width="100" height="100" rx="${rounded ? 22 : 0}" fill="url(#${id}-g)"/>`
    + `<path d="${logoPathD()}" fill="#fff" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/>`
    + `<path d="M${a.join(' ')}L${b.join(' ')}" stroke="${BRAND.blue}" stroke-opacity=".55" stroke-width="1.6" stroke-dasharray="3 2.5"/>`
    + '</svg>';
}
