// Generates icons, iPhone splash screens and the social preview from the vector logo in js/brand.js,
// and writes the splash <link> tags into index.html. Run: node scripts/brand-assets.mjs
import { createRequire } from 'node:module';
import { writeFileSync, readFileSync } from 'node:fs';
import { BRAND, logoSVG, logoPathD } from '../js/brand.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = new URL('../', import.meta.url).pathname;

// iPhone sizes (portrait; landscape screens are made from them) in CSS px and device pixel ratio.
const PHONES = [[430, 932, 3], [393, 852, 3], [428, 926, 3], [390, 844, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [375, 667, 2], [402, 874, 3], [440, 956, 3]];

const page = (body, bg) => `<!DOCTYPE html><html><body style="margin:0;background:${bg};width:100vw;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:-apple-system,Helvetica,Arial,sans-serif">${body}</body></html>`;
const maskable = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BRAND.blue}"/><stop offset="1" stop-color="${BRAND.pink}"/></linearGradient></defs><rect width="100" height="100" fill="url(#g)"/><g transform="translate(50 50) scale(.72) translate(-50 -50)"><path d="${logoPathD()}" fill="#fff"/></g></svg>`;

const b = await chromium.launch();
async function shot(html, w, h, dpr, file) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await p.setContent(html);
  await p.screenshot({ path: root + file, omitBackground: false });
  await p.close();
}
writeFileSync(root + 'icons/favicon.svg', logoSVG({ size: 64, id: 'fav' }));
writeFileSync(root + 'icons/logo.svg', logoSVG({ size: 512, id: 'logo' }));
const square = logoSVG({ size: 512, rounded: false, id: 'ic' }).replace(/width="512" height="512"/, 'width="100%" height="100%"');
for (const [n, f] of [[180, 'icons/apple-touch-icon.png'], [192, 'icons/icon-192.png'], [512, 'icons/icon-512.png']]) {
  await shot(page(square, '#fff'), n, n, 1, f);
}
await shot(page(maskable.replace(/width="512" height="512"/, 'width="100%" height="100%"'), '#fff'), 512, 512, 1, 'icons/icon-512-maskable.png');

const links = [];
for (const [pw, ph, d] of PHONES) {
  for (const land of [false, true]) {
    const [w, h] = land ? [ph, pw] : [pw, ph];
    for (const dark of [false, true]) {
      const file = `icons/splash/${w * d}x${h * d}${dark ? '-dark' : ''}.png`;
      const fg = dark ? '#fff' : '#000', sub = dark ? 'rgba(235,235,245,.6)' : 'rgba(60,60,67,.6)';
      await shot(page(`${logoSVG({ size: 112, id: 's' })}<div style="margin-top:18px;font-size:22px;font-weight:700;color:${fg}">${BRAND.name}</div><div style="margin-top:4px;font-size:15px;color:${sub}">${BRAND.tagline}</div>`, dark ? '#000' : '#f2f2f7'), w, h, d, file);
      links.push(`<link rel="apple-touch-startup-image" href="${file}" media="(device-width: ${pw}px) and (device-height: ${ph}px) and (-webkit-device-pixel-ratio: ${d}) and (orientation: ${land ? 'landscape' : 'portrait'}) and (prefers-color-scheme: ${dark ? 'dark' : 'light'})">`);
    }
  }
}
await shot(page(`<div style="display:flex;align-items:center;gap:56px">${logoSVG({ size: 260, id: 'og' })}<div><div style="font-size:72px;font-weight:800;color:#000;letter-spacing:-1px">${BRAND.name}</div><div style="font-size:34px;color:#555;margin-top:14px">${BRAND.tagline}</div><div style="font-size:26px;color:#8e8e93;margin-top:26px">Every calculation · pattern to scale · full-size PDF</div></div></div>`, '#f2f2f7'), 1200, 630, 1, 'icons/og.png');
await b.close();

const html = readFileSync(root + 'index.html', 'utf8');
const block = `<!-- SPLASH -->\n${links.join('\n')}\n<!-- /SPLASH -->`;
const out = html.includes('<!-- /SPLASH -->')
  ? html.replace(/<!-- SPLASH -->[\s\S]*?<!-- \/SPLASH -->/, block)
  : html.replace('<!-- SPLASH -->', block);
writeFileSync(root + 'index.html', out);
console.log(`icons, ${links.length} splash screens and og.png written`);
