import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DEFAULTS, FIELDS, parseInches, compute } from '../js/calc.js';
import { buildOps } from '../js/draw.js';
import { pdfText, fitPage, assemble, printedBy } from '../js/pdf.js';
import { VERSION } from '../js/version.js';
import { BRAND, logoSVG, logoPathD } from '../js/brand.js';
import {
  sanitize, migrateV1, defaultData, makeProfile, uniqueName, cleanName, encodeShare, decodeShare, validMeasurement, SAMPLE_NAME, NAME_MAX, cleanBody, give, take, cleanClient, daysTo, clientOrder, FABRICS,
} from '../js/profiles.js';
import { FABRIC_WIDTHS } from '../js/cutting.js';

test('version is the same in the app, the service worker, package.json and the browser tests', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const e2e = readFileSync(new URL('./e2e/run.mjs', import.meta.url), 'utf8');
  assert.match(sw, new RegExp(`const VERSION = '${VERSION.replace(/\./g, '\\.')}'`));
  assert.equal(pkg.version, VERSION);
  assert.ok(e2e.includes(`Version ${VERSION}`), 'the About check in tests/e2e/run.mjs');
});

test('every module the app loads is cached for offline use', () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
  const assets = sw.match(/const ASSETS = \[([^\]]*)\]/)[1];
  const js = (d) => readdirSync(new URL(`../js/${d}`, import.meta.url)).filter((f) => f.endsWith('.js')).map((f) => `js/${d}${f}`);
  const modules = [...js(''), ...js('styles/'), ...js('studio/')]; // every module, new ones too: one version's code is always whole on the device (1.54)
  assert.ok(modules.length >= 80);
  for (const f of [...modules, 'css/styles.css', 'css/tour.css', 'vendor/qrcode/qrcode.js']) assert.ok(assets.includes(`'./${f}'`), f);
  assert.ok(!assets.includes('notes'), 'the class notes are never precached');
  for (const v of ['noble-hashes', 'noble-ciphers']) for (const f of readdirSync(new URL(`../vendor/${v}/`, import.meta.url)).filter((n) => n.endsWith('.js'))) assert.ok(assets.includes(`'./vendor/${v}/${f}'`), f);
});

test('the coverage gate keeps its flags, runs in check and CI, and js/ has no ignore hints', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  for (const flag of ['--all', "--include 'js/**'", '--per-file', '--check-coverage', '--lines 100', '--functions 100']) assert.ok(pkg.scripts.coverage.includes(flag), flag);
  assert.ok(pkg.scripts.check.includes('npm run coverage'), 'check runs the gate');
  assert.match(readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'), /run: npm run coverage/);
  for (const f of readdirSync(new URL('../js/', import.meta.url)).filter((n) => n.endsWith('.js'))) {
    assert.doesNotMatch(readFileSync(new URL(`../js/${f}`, import.meta.url), 'utf8'), /(c8|v8|istanbul|node:coverage) ignore/, f);
  }
});

test('defaults: one Size 8 profile', () => {
  const d = defaultData();
  assert.equal(d.profiles.length, 1);
  assert.equal(d.profiles[0].name, SAMPLE_NAME);
  assert.deepEqual(d.profiles[0].m, { ...DEFAULTS });
  assert.equal(d.current, d.profiles[0].id);
});

test('sanitize: corrupt values fall back one by one, never throws', () => {
  for (const junk of [null, 1, 'x', [], {}, { profiles: 'no' }, { profiles: [] }, { profiles: [null, 3] }]) {
    const d = sanitize(junk);
    assert.equal(d.profiles.length, 1);
  }
  const d = sanitize({
    current: 'missing',
    profiles: [{ id: 'a', name: '  Ana\n ', m: { ...DEFAULTS, bust: 'x', waist: -2, hip: 999 }, den: 16, removeSecondDart: 'yes', done: ['1', 2, '3'] },
      { id: 'a', name: '', m: {} }],
    prefs: { paper: 'a4', labels: false, grid: 'no', guides: false },
  });
  const [a, b] = d.profiles;
  assert.equal(a.name, 'Ana');
  assert.equal(a.m.bust, DEFAULTS.bust); assert.equal(a.m.waist, DEFAULTS.waist); assert.equal(a.m.hip, DEFAULTS.hip);
  assert.equal(a.m.neckline, DEFAULTS.neckline);
  assert.equal(a.den, 16); assert.equal(a.removeSecondDart, true, 'junk falls back to pattern 2'); assert.deepEqual(a.done, ['1', '3']);
  assert.notEqual(b.id, a.id, 'duplicate ids are made unique');
  assert.equal(b.name, 'Untitled');
  assert.equal(d.current, a.id);
  assert.deepEqual(d.prefs, { paper: 'a4', labels: false, grid: true, guides: false, installHint: true, seam: 0, lengths: false, forSale: false, advancedOpen: false, authApp: 'microsoft', lockAfter: 5, fabric: 45, layout: 'dressmaker' });
});

test('the designer\'s settings (1.40.0): the layout, grade rules and materials kept, junk cleaned', () => {
  const d = sanitize({ profiles: [{ id: 'a', name: 'A', m: { ...DEFAULTS }, spec: { materials: `${'x'.repeat(2100)}` } }, { id: 'b', name: 'B', m: { ...DEFAULTS }, spec: { materials: 7 } }],
    prefs: { layout: 'designer', gradeRules: { bust: '1.5', waist: -1, hip: 9 } } });
  assert.equal(d.prefs.layout, 'designer');
  assert.equal(d.prefs.gradeRules.bust, 1.5); assert.equal(d.prefs.gradeRules.waist, 2, 'out of range: the default'); assert.equal(d.prefs.gradeRules.hip, 2);
  assert.equal(d.profiles[0].spec.materials.length, 2000); assert.equal(d.profiles[1].spec, undefined, 'not text: dropped');
  assert.equal(sanitize({ prefs: { layout: 'tailor' } }).prefs.layout, 'dressmaker');
  assert.equal(sanitize({ profiles: [{ id: 'a', name: 'A', m: { ...DEFAULTS } }], current: 'a', prefs: { layout: 'studio' } }).prefs.layout, 'studio', 'the Studio layout (story 11.0) is kept');
});

test('v1 data migrates into one profile with its checkmarks', () => {
  const d = migrateV1({ m: { ...DEFAULTS, bust: 36 }, den: 16, removeSecondDart: true, paper: 'a4' }, ['1', '4a']);
  assert.equal(d.profiles.length, 1);
  const p = d.profiles[0];
  assert.equal(p.name, 'My measurements');
  assert.equal(p.m.bust, 36); assert.equal(p.den, 16); assert.equal(p.removeSecondDart, true);
  assert.deepEqual(p.done, ['1', '4a']);
  assert.equal(d.prefs.paper, 'a4');
  assert.equal(migrateV1({ m: { ...DEFAULTS } }, null).profiles[0].name, SAMPLE_NAME);
  assert.equal(migrateV1(null, null), null);
});

test('names: cleaned, limited, unique', () => {
  assert.equal(cleanName('  a\tb  '), 'a b');
  assert.equal(cleanName('x'.repeat(99)).length, NAME_MAX);
  const ps = [makeProfile('Ana'), makeProfile('Ana (2)')];
  assert.equal(uniqueName('ana', ps), 'ana (3)');
  assert.equal(uniqueName('Bea', ps), 'Bea');
  assert.ok(uniqueName('y'.repeat(60), [makeProfile('y'.repeat(60))]).length <= NAME_MAX);
});

test('share links round-trip and reject damaged input', () => {
  const p = makeProfile('Ana & <b>', { ...DEFAULTS, bust: 34.4375, waistHipLevel: 35.43307086614173 }, { den: 16, removeSecondDart: true });
  const d = decodeShare(encodeShare(p));
  assert.ok(d.ok);
  assert.equal(d.profile.name, 'Ana & <b>');
  assert.equal(d.profile.m.bust, 34.4375);
  assert.ok(Math.abs(d.profile.m.waistHipLevel - 35.43307) < 1e-4);
  assert.equal(d.profile.den, 16); assert.equal(d.profile.removeSecondDart, true);
  assert.equal(decodeShare('?x=1'), null);
  const q = new URLSearchParams(encodeShare(p));
  for (const bad of ['', 'abc', '-3', '1e3', '0.5', '500', 'Infinity', '35 4/8']) {
    q.set('bust', bad);
    const r = decodeShare(q.toString());
    assert.equal(r.ok, false, bad);
    assert.match(r.error, /Bust/);
  }
  q.delete('hip'); q.set('bust', '35');
  assert.match(decodeShare(q.toString()).error, /Hip/);
});

test('measurement limits', () => {
  assert.ok(validMeasurement(1) && validMeasurement(120) && validMeasurement(35.5));
  for (const v of [0.99, 120.01, NaN, Infinity, '35', null]) assert.equal(validMeasurement(v), false, String(v));
});

test('centimetres, millimetres and inch marks', () => {
  assert.equal(parseInches('90 cm'), 90 / 2.54);
  assert.equal(parseInches('90cm'), 90 / 2.54);
  assert.equal(parseInches('90,5 CM'), 90.5 / 2.54);
  assert.equal(parseInches('900 mm'), 900 / 25.4);
  assert.equal(parseInches('35.5 in'), 35.5);
  assert.equal(parseInches('35 4/8"'), 35.5);
  assert.equal(parseInches('35 4/8 inches'), 35.5);
  for (const bad of ['cm', '90 km', '9 0 cm', '90 cm 2']) assert.ok(Number.isNaN(parseInches(bad)), bad);
});

test('outline view drops guides and the labels that name them, nothing else', () => {
  const c = compute({ ...DEFAULTS });
  const full = buildOps(c), out = buildOps(c, { guides: false });
  assert.ok(full.some((o) => o.dash));
  assert.ok(!out.some((o) => o.dash));
  const names = (ops) => ops.filter((o) => o.t === 'text').map((o) => o.text);
  for (const g of ['FSL', 'BSL', 'CB-Chest', 'CF-Bust']) { assert.ok(names(full).includes(g)); assert.ok(!names(out).includes(g)); }
  for (const k of ['Bust Point', 'FC', 'BC', 'Front USL', 'NCB']) assert.ok(names(out).includes(k), k);
  assert.equal(out.filter((o) => !o.dash && o.t === 'path').length, full.filter((o) => !o.dash && o.t === 'path').length);
});

test('brand mark and version on PDF pages', () => {
  const pdf = pdfText([{ text: 'hello' }]);
  assert.ok(pdf.includes('(Basic Bodice Block)'), 'the name alone until the app has told its version'); printedBy(VERSION);
  assert.ok(pdfText([{ text: 'x' }]).includes(`(Basic Bodice Block ${VERSION})`));
  assert.ok(pdf.includes('(Basic Bodice Block)'));
  const c = compute({ ...DEFAULTS });
  const fit = assemble([fitPage(buildOps(c), 'T', 'letter', [])]);
  assert.ok(fit.includes(`Basic Bodice Block ${VERSION}`));
  void FIELDS;
});

test('logo SVG: rounded tile by default, full-bleed square for icons, its own gradient id', () => {
  const svg = logoSVG();
  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100" aria-hidden="true">') && svg.endsWith('</svg>'));
  assert.ok(svg.includes('<linearGradient id="bb-g"') && svg.includes('rx="22" fill="url(#bb-g)"'));
  assert.ok(svg.includes(`stop-color="${BRAND.blue}"`) && svg.includes(`stop-color="${BRAND.pink}"`));
  assert.ok(svg.includes(`<path d="${logoPathD()}" fill="#fff"`) && svg.includes('<path d="M50 35L50 76"'), 'body and dashed centre front');
  const icon = logoSVG({ size: 512, rounded: false, id: 'ic' });
  assert.ok(icon.includes('width="512" height="512"') && icon.includes('rx="0" fill="url(#ic-g)"') && icon.includes('<linearGradient id="ic-g"') && !icon.includes('bb-g'));
});

test('share link without a pattern opens Pattern 2; curves round-trip', async () => {
  const { decodeShare, encodeShare, makeProfile } = await import('../js/profiles.js');
  const q = new URLSearchParams(encodeShare(makeProfile('A', undefined, { curves: { armBack: 2 } })));
  assert.equal(decodeShare(q.toString()).profile.curves.armBack, 2);
  q.delete('dart');
  assert.equal(decodeShare(q.toString()).profile.removeSecondDart, true);
});

test('garment: old profiles stay bodice; skirt saved and shared as g=skirt', () => {
  const d = sanitize({ v: 2, profiles: [{ id: 'a', name: 'Old', m: { ...DEFAULTS, skirtLength: undefined } }] });
  assert.equal(d.profiles[0].garment, 'bodice');
  assert.equal(d.profiles[0].m.skirtLength, 22);
  assert.equal(sanitize({ v: 2, profiles: [{ id: 'a', name: 'S', garment: 'skirt' }] }).profiles[0].garment, 'skirt');
  assert.equal(sanitize({ v: 2, profiles: [{ id: 'a', name: 'S', garment: 'dress' }] }).profiles[0].garment, 'bodice');
  const p = makeProfile('Skirt', { ...DEFAULTS, skirtLength: 24 }, { garment: 'skirt' });
  const q = new URLSearchParams(encodeShare(p));
  assert.equal(q.get('g'), 'skirt');
  const back = decodeShare(q.toString());
  assert.equal(back.profile.garment, 'skirt');
  assert.equal(back.profile.m.skirtLength, 24);
  assert.equal(new URLSearchParams(encodeShare(makeProfile('B'))).get('g'), null);
  // a link made before the skirt (no skirtLength, no g) still opens, as a bodice
  q.delete('skirtLength'); q.delete('g');
  const old = decodeShare(q.toString());
  assert.ok(old.ok);
  assert.equal(old.profile.garment, 'bodice');
  assert.equal(old.profile.m.skirtLength, 22);
});

// OWASP A08: the vendored libraries are exactly the reviewed copies. Update a hash only together with its library.
const VENDOR = {
  'vendor/noble-ciphers/_arx.js': '08e062a4ba5ce43666d7a7409de733b21603f217636566ea2c3824bdbe7664fb',
  'vendor/noble-ciphers/_poly1305.js': '0b347c41a612fe3079948fdbd22f265855111327fa4316f7e832f81512360c3b',
  'vendor/noble-ciphers/salsa.js': '7917f28e0f0c04e656bd2a3641758350c22f4cc57fee2041f0cb099e0aca418b',
  'vendor/noble-ciphers/utils.js': '2241b5d1811b3ce09ccac0f392cfb71e4962584f035b164e2f1ca5b5d4619fa7',
  'vendor/noble-hashes/_blake.js': 'c96a6beb67b88468af0382109bad1bd81e1262a59d2bbbec389043c388d29f46',
  'vendor/noble-hashes/_md.js': '42e514786ef8c7f68c07c9c421a3163541106fd1bec17b97ca3237335cce1807',
  'vendor/noble-hashes/_u64.js': '7d77cd3ac53dff972d8b1287c179a704c073f1699c9b9ecb701bec6d37d29c04',
  'vendor/noble-hashes/argon2.js': '571efbae4b89c5c5ce644fd5baa68e46e216bd072075febde2e5143fadbe0206',
  'vendor/noble-hashes/blake2.js': 'a522dd81e452c1c69c589832fb5d59c15bf5139d6f006c85b92cc26dfee9ef39',
  'vendor/noble-hashes/utils.js': '5b3845842f4fb7c85cf33eb1071ed1d8db73a7405a72e17223c1d74b6e78f212',
  'vendor/jsqr/jsqr.js': '02b7bc5b405278c2eab28e286839d2c54f8c38ecec02fd16c06e2f0924b7f04f',
  'vendor/qrcode/qrcode.js': 'ea91d7118a5395289170da848b7c6758b996163bfbccf312591ab65a4911b7c0',
  'vendor/clipper2/clipper.js': '963f228d82f71baeb57bbf38c864efc7adaf9bcabe0aedc5448d53e3f7fb9732',
  'vendor/jsts/jsts.js': '8ba6c6ea56c37d527772c22060ee1daa28a2712cf79e1e45e0c9ce370d25b929',
  'vendor/freesewing/core.js': '119521ee089258c769b41f2673ff99711b2e25b3cf52e0a95f71a7856ad9c552',
  'vendor/opencascade/replicad_single.js': '465b68c209b416396857fad30a6e33e7f5407907373cfe240c194af6d80c4a1d',
  'vendor/opencascade/replicad_single.wasm': 'a9335919fa64bfeaee3e241d3139ad134022682429c6688e20d8ca12093d33d9',
  'vendor/pyodide/pyodide-lock.json': '5dc2fc119108bc148c7457dc86e7675b5c87e1cafd420b9c34c1eaef7b36c010',
  'vendor/pyodide/pyodide.asm.mjs': '22514b8be6980e28a02c8b1d6387ce8dfe666fc4edf8d547cff5dce29ff4d972',
  'vendor/pyodide/pyodide.asm.wasm': 'e14d49ceca9b4a0e274ea918f3a898de2d3880b6e5573a6cfe1a2267ecc70329',
  'vendor/pyodide/pyodide.mjs': 'f126304e074782d62ef847d3f2d6c4e89872fa265b6d0e5ec8abdcb0699caf3d',
  'vendor/pyodide/python_stdlib.zip': '2bd3394a145bfbbe5bbc9d9d6ab9136abbb986c6fef6c142b3a2962227aa5c28',
  'vendor/pyodide/wheels/ezdxf-1.4.2-py3-none-any.whl': '86c9dd9102f7c2ce9e3fb5a31ca7785f563290b8a00372742687f658aff575a0',
  'vendor/pyodide/wheels/fonttools-4.62.1-py3-none-any.whl': '0d1516e073fd0a8d8e6d9af46417b6a26209a42518024a18f7085e72d2599605',
  'vendor/pyodide/wheels/numpy-2.4.6-cp314-cp314-pyemscripten_2026_0_wasm32.whl': 'a292c1f5d7d8a2208cd5e94fc467604c131cabcd2fc14fed6eefde121e7fabdf',
  'vendor/pyodide/wheels/pyparsing-3.3.2-py3-none-any.whl': 'f0dd8225b5f8e945980b400bd465b4b90cb0498a2eede0d9dbea98372f6110c5',
  'vendor/pyodide/wheels/typing_extensions-4.15.0-py3-none-any.whl': '4fec68770a05408e668a4fa53d6bf4f0f684b9dacf820c7c5d6e97d3ad225e29',
  'vendor/mediapipe/NOTICE.gz': 'b7cd12acc590a8332bfb9738fd3eb4ac33aa368dea51cead965c39d2a3553694',
  'vendor/mediapipe/face_landmarker.task': '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff',
  'vendor/mediapipe/hair_segmenter.task': '2628cf3ce5f695f604cbea2841e00befcaa3624bf80caf3664bef2656d59bf84',
  'vendor/mediapipe/vision.js': 'a17f78e4873648b6569641ed1dfc3a9b3ff23c4e30464c992ac1f29cf5c66a25',
  'vendor/mediapipe/vision_wasm_internal.js': '67b4ad679449712b3711f2979a580f893980e05e6ccec74c89149094387ed8b4',
  'vendor/mediapipe/vision_wasm_internal.wasm': '19a52123f13011bc106556d5c40f5deda922e01220ebb9acca9b2c7292bd0122',
  'vendor/three/three.js': '000d67a2e92dacbf586cd836daf46b22eb8b9965b3968ca92030e0c30f963de0',
};
test('vendored libraries match their pinned SHA-256', async () => {
  const { createHash } = await import('node:crypto');
  const { readFileSync, readdirSync } = await import('node:fs');
  const found = readdirSync(new URL('../vendor/', import.meta.url), { recursive: true }).filter((f) => /\.(js|mjs|wasm|zip|whl|json|task|gz)$/.test(f)).map((f) => `vendor/${f}`).sort(); // code, WebAssembly, Python wheels, lock file
  assert.deepEqual(found, Object.keys(VENDOR).sort(), 'no vendored file added or removed without a pinned hash');
  for (const [f, h] of Object.entries(VENDOR)) assert.equal(createHash('sha256').update(readFileSync(new URL(`../${f}`, import.meta.url))).digest('hex'), h, f);
});

test('CI pins actions to commit SHAs and fails on known-vulnerable dependencies', async () => {
  const { readFileSync } = await import('node:fs');
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  for (const m of ci.matchAll(/uses: (\S+)/g)) assert.match(m[1], /@[0-9a-f]{40}$/, m[1]);
  assert.match(ci, /npm audit --audit-level=moderate/);
});

test('supply chain: every locked package comes from the npm registry with an integrity hash', async () => {
  const { readFileSync } = await import('node:fs');
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));
  const pkgs = Object.entries(lock.packages).filter(([k]) => k);
  assert.ok(pkgs.length > 0);
  for (const [k, p] of pkgs) {
    if (p.link) continue;
    assert.match(p.resolved ?? '', /^https:\/\/registry\.npmjs\.org\//, k);
    assert.match(p.integrity ?? '', /^sha512-/, k);
  }
});

test('mobile: the installed app stays in its own scope', async () => {
  const { readFileSync } = await import('node:fs');
  const m = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(m.scope, './');
  assert.equal(m.start_url, './index.html');
});

test('splash screens: every iPhone link has its image at the right size, and no color-scheme condition (iOS skips those)', async () => {
  const { readFileSync } = await import('node:fs');
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const links = [...html.matchAll(/<link rel="apple-touch-startup-image" href="([^"]+)" media="([^"]+)">/g)];
  assert.ok(links.length >= 22);
  for (const [, href, media] of links) {
    assert.doesNotMatch(media, /prefers-color-scheme/, href);
    const [, pw, ph, d, o] = media.match(/device-width: (\d+)px\) and \(device-height: (\d+)px\) and \(-webkit-device-pixel-ratio: (\d)\) and \(orientation: (\w+)\)/);
    const png = readFileSync(new URL(`../${href}`, import.meta.url));
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)];
    assert.deepEqual([w, h], o === 'portrait' ? [pw * d, ph * d] : [ph * d, pw * d], href);
  }
});

test('prefs: the authenticator app is one of the known ones, Microsoft by default', async () => {
  const { sanitize, defaultData } = await import('../js/profiles.js');
  const base = defaultData();
  for (const app of ['microsoft', 'google', 'passwords', 'other']) assert.equal(sanitize({ ...base, prefs: { authApp: app } }).prefs.authApp, app);
  assert.equal(sanitize({ ...base, prefs: { authApp: '<script>' } }).prefs.authApp, 'microsoft');
});

test('prefs: lock after 1, 5, 15 minutes or never (0); anything else is 5', async () => {
  const { sanitize, defaultData } = await import('../js/profiles.js');
  const base = defaultData();
  for (const v of [1, 5, 15, 0]) assert.equal(sanitize({ ...base, prefs: { lockAfter: v } }).prefs.lockAfter, v);
  for (const v of [2, '5', null, -1]) assert.equal(sanitize({ ...base, prefs: { lockAfter: v } }).prefs.lockAfter, 5);
});

test('clients (1.39.0): a fitting date and notes cleaned, days to the fitting, the next fitting first', () => {
  assert.deepEqual(cleanClient({ fitting: '2026-12-26', notes: 'Hem 1/2" shorter.' }), { fitting: '2026-12-26', notes: 'Hem 1/2" shorter.' });
  assert.deepEqual(cleanClient({ fitting: '26/12/2026', notes: 7 }), { fitting: '', notes: '' });
  assert.deepEqual(cleanClient({ fitting: '2026-13-45' }), { fitting: '', notes: '' }, 'no such day');
  assert.deepEqual(cleanClient(null), { fitting: '', notes: '' });
  assert.equal(cleanClient({ notes: 'x'.repeat(1200) }).notes.length, 1000);
  assert.equal(daysTo('2026-12-26', '2026-12-22'), 4); assert.equal(daysTo('2026-12-20', '2026-12-22'), -2); assert.equal(daysTo('', '2026-12-22'), null);
  const ps = [{ name: 'Zoe', client: { fitting: '2026-12-30' } }, { name: 'Ana' }, { name: 'Bea', client: { fitting: '2026-12-23' } }, { name: 'Cy', client: { fitting: '2026-12-01' } }, { name: 'Ben', client: { fitting: '2026-12-22' } }];
  assert.deepEqual(clientOrder(ps, '2026-12-22').map((p) => p.name), ['Ben', 'Bea', 'Zoe', 'Ana', 'Cy']);
  const d = sanitize({ profiles: [{ id: 'a', name: 'Ana', m: { ...DEFAULTS }, client: { fitting: '2026-12-26', notes: 'n' } }, { id: 'b', name: 'Bo', m: { ...DEFAULTS } }], prefs: { fabric: 54 } });
  assert.deepEqual(d.profiles[0].client, { fitting: '2026-12-26', notes: 'n' }); assert.equal('client' in d.profiles[1], false);
  assert.equal(d.prefs.fabric, 54); assert.equal(sanitize({ profiles: [{ m: { ...DEFAULTS } }], prefs: { fabric: 33 } }).prefs.fabric, 45);
  assert.deepEqual(FABRICS, FABRIC_WIDTHS);
});

test('checkmarks: a block\'s, a skirt\'s and a style\'s steps are kept; anything else is dropped', () => {
  const d = sanitize({ profiles: [{ m: { ...DEFAULTS }, done: ['7', '4a', 'skirt:3', 'skirt-panel:12', '<b>', 'x'.repeat(60), 5] }] });
  assert.deepEqual(d.profiles[0].done, ['7', '4a', 'skirt:3', 'skirt-panel:12']);
});

test('more measurements (1.56.0): known ones and a person\'s own, in range, by a clean name; one that was taken out stays said', () => {
  assert.deepEqual(cleanBody({ neck: 14, wrist: null, 'custom:Nape  to waist': 15.5, bust: 36, hipp: 3, thigh: 'wide', knee: 0.2, 'custom:': 4, 'custom: ': 5 }), { neck: 14, wrist: null, 'custom:Nape to waist': 15.5 });
  assert.deepEqual([cleanBody(), cleanBody(null)], [{}, {}]); assert.equal(Object.keys(cleanBody(Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`custom:${i}`, 9])))).length, 60);
  const p = makeProfile('Ana'), [kept, plain] = sanitize({ v: 2, profiles: [{ ...p, body: { neck: 14, junk: 1 } }, makeProfile('Bea')] }).profiles; assert.deepEqual([kept.body, 'body' in plain], [{ neck: 14 }, false]);
  const typed = sanitize({ v: 2, profiles: [{ ...p, taken: ['hip', 'hip', 'nothing', 7] }] }).profiles[0]; assert.deepEqual([typed.taken, 'taken' in kept], [['hip'], false], 'which ones somebody typed'); take(typed, ['bust', 'hip']); assert.deepEqual(typed.taken, ['hip', 'bust']);
  give(typed, { bust: 38, hip: null, cuff: 9 }); give(typed, { cuff: null }); assert.deepEqual([typed.m.bust, typed.m.hip, 'cuff' in typed.m, typed.taken], [38, DEFAULTS.hip, false, ['bust']], 'given from elsewhere, or none any more'); assert.deepEqual([sanitize({ v: 2, profiles: [{ ...p, cleared: true }] }).profiles[0].cleared, 'cleared' in kept], [true, false]);
});
