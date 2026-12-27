// The detailed walkthrough video: every feature, in chapters, with a male voiceover and captions.
// Run: PIPER=$(which piper) PIPER_VOICE=/path/to/en_US-ryan-high.onnx npm run walkthrough   (needs ffmpeg)
// Output: store/video/walkthrough-1080x1920.mp4, walkthrough-1920x1080.mp4 and walkthrough.vtt (chapters and captions).
// Everything on screen is demo data: a made-up notes file sealed here and made-up users. The real notes are never used.
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, renameSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { serve } from '../tests/e2e/server.mjs';
import { BRAND, logoSVG } from '../js/brand.js';
import { sealVault } from '../js/vault.js';

const require = createRequire(process.env.NODE_PATH ? `${process.env.NODE_PATH}/` : import.meta.url);
const { chromium } = require('playwright');
const root = new URL('..', import.meta.url).pathname;
const vdir = `${root}store/video/`;
const tmp = `${root}store/.walk/`;
const PIPER = process.env.PIPER, PIPER_VOICE = process.env.PIPER_VOICE;
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true }); mkdirSync(vdir, { recursive: true });

// ---------- demo notes: typed notes plus one sample "photo" (the app icon, not a class note) ----------
const DEMO_PASS = 'demo-walk-pass';
const SAMPLE = '# Sample class notes\n\nThese are **sample** notes for the video.\n\n1. Square the paper\n2. Mark the bust line\n3. Draw the darts\n\n| Measure | Inches |\n|---|---|\n| Bust | 35 1/2 |\n| Waist | 28 |\n\n## 1. Basic Bodice Block\n\n**1. Square** (app step 1): Draw a square.\n';
// A made-up comic page for step 1: two speech bubbles, no voices.
const COMIC = JSON.stringify([{ who: 'student', text: 'What comes first?' }, { who: 'tala', text: 'Draw a square, the size of your block.' }]);
const { text: VAULT } = await sealVault([
  { name: 'notes.md', caption: 'Class notes (typed)', type: 'text/markdown', data: Buffer.from(SAMPLE).toString('base64') },
  { name: 'comic/2-step-1-square.json', caption: 'Step 1', type: 'application/json', data: Buffer.from(COMIC).toString('base64') },
  { name: 'sample.png', caption: 'Sample photo', type: 'image/png', data: readFileSync(`${root}icons/icon-512.png`).toString('base64') },
], { passphrase: DEMO_PASS, argon2: { m: 64, t: 1, p: 1 } });
let live = VAULT; // the "published" file: a download replaces it, as publishing would

// ---------- the script: [chapter, voiceover line, caption, action] ----------
const S = [];
const ch = (title, sub) => S.push({ chapter: title, sub });
const say = (line, cap, act) => S.push({ line, cap, act });

ch('Basic Bodice Block', 'The complete walkthrough');
say('This is Basic Bodice Block, an app that drafts your bodice and skirt blocks step by step, from your own measurements.', 'Draft your block, step by step', async () => {});
say('It is free, it works offline, and you can add it to your Home Screen from Safari, with Share, then Add to Home Screen.', 'Free · Offline · Add to Home Screen', async () => {});

ch('1 · Measurements', 'Type them your way');
say('Start on the Measure tab. Type each measurement in inches, with fractions like thirty five and four eighths.', 'Inches and fractions', async (p) => {
  await type(p, '#f-bust', '35 4/8'); await type(p, '#f-waist', '28'); await type(p, '#f-hip', '37 4/8');
});
say('Or type centimeters, and the app converts them for you.', 'Centimeters convert', async (p) => {
  await type(p, '#f-neckline', '39.4cm'); await p.waitForTimeout(600); await type(p, '#f-neckline', '15 4/8');
});
say('A value that cannot be right is caught straight away, with a clear message. Fix it, and the draft comes back.', 'Mistakes are caught', async (p) => {
  await type(p, '#f-waist', '80'); await p.waitForTimeout(1600); await type(p, '#f-waist', '28');
});
say('Round to an eighth or a sixteenth of an inch, and pick pattern one, with two front darts, or pattern two, with one.', 'Rounding and pattern', async (p) => {
  await scrollTo(p, '#seg-den'); await click(p, '#seg-den button[data-v="16"]'); await p.waitForTimeout(500); await click(p, '#seg-den button[data-v="8"]');
  await click(p, '#seg-pattern button[data-v="1"]'); await p.waitForTimeout(900); await click(p, '#seg-pattern button[data-v="2"]');
});
say('Under Advanced, tune the standard curves: the armhole guide, the neckline and the hip.', 'Advanced curves', async (p) => {
  await p.evaluate(() => { document.querySelector('#advanced').open = true; document.querySelector('#curves').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
});

ch('2 · Profiles', 'One app for every client');
say('Each client gets a profile. Add a new one, duplicate it, rename it, and switch between them.', 'Profiles', async (p) => {
  await top(p); await click(p, '#btn-profiles'); await p.waitForTimeout(800); await click(p, '#btn-dup'); await p.waitForTimeout(900);
  await closeSheets(p);
  await type(p, '#profile-name', 'Ana, fitting 2');
});
say('Share a profile by link. The person who opens it sees a preview first, and adds it only if they want to.', 'Share by link', async (p) => {
  await scrollTo(p, '#btn-share-m'); await p.waitForTimeout(800);
});

ch('3 · Steps', 'Every calculation shown');
say('The Steps tab follows the class notes. Every step shows its calculation, to the eighth of an inch.', 'Every step, every number', async (p) => {
  await tab(p, 'view-steps'); await p.mouse.wheel(0, 700); await p.waitForTimeout(900); await p.mouse.wheel(0, 700);
});
say('Tick each step as you draft it on paper. Continue takes you to the next one.', 'Tick as you go', async (p) => {
  await tab(p, 'view-steps'); await click(p, '.step-check'); await p.waitForTimeout(500); await click(p, '#btn-continue');
});

ch('4 · Pattern', 'Front and back, ready to trace');
say('The Pattern tab draws the front and back to scale, with the darts below the waist and a three inch gap between them.', 'Drawn to scale', async (p) => {
  await tab(p, 'view-pattern'); await p.selectOption('#step-select', '');
});
say('Step through the draft full screen, and watch each line appear in order.', 'Step by step, full screen', async (p, dur) => {
  await p.selectOption('#step-select', '1'); await click(p, '#btn-full'); await p.waitForTimeout(300);
  const n = await p.$$eval('#step-select option', (o) => o.length - 1), each = Math.max(150, Math.min(400, (dur * 1000) / n - 40));
  for (let i = 0; i < n; i++) { await p.click('#fs-next', { force: true }).catch(() => {}); await p.waitForTimeout(each); }
  await click(p, '#fs-close');
});
say('Zoom in to check a detail, then tap Fit to see it all again.', 'Zoom and Fit', async (p) => {
  await click(p, '#zoom-in'); await p.waitForTimeout(400); await click(p, '#zoom-in'); await p.waitForTimeout(900); await click(p, '#zoom-fit');
});
say('Turn on line lengths to measure every line, and switch labels, grid and guides on or off.', 'Lengths, labels, grid', async (p) => {
  await check(p, '#opt-lengths', true); await scrollTo(p, '#opt-lengths'); await p.waitForTimeout(1200); await check(p, '#opt-lengths', false);
});
say('Add a seam allowance, and the grainline and cutting notes appear. It is ready to cut.', 'Seam allowance and grainline', async (p) => {
  await tab(p, 'view-measure'); await scrollTo(p, '#seg-seam'); await click(p, '#seg-seam button[data-v="0.625"]'); await p.waitForTimeout(600);
  await tab(p, 'view-pattern'); await p.selectOption('#step-select', '');
});

ch('5 · Skirt', 'The skirt block and waist band');
say('Switch to Skirt, and the same steps draft the skirt block and its waist band from your waist and hip.', 'Skirt block', async (p) => {
  await tab(p, 'view-measure'); await pickBlock(p, 'skirt'); await p.waitForTimeout(700);
  await tab(p, 'view-pattern'); await p.selectOption('#step-select', '');
});

ch('6 · Styles', 'Every style in the class notes');
say('Tap Style to open the style library. Choose Bodice or Skirt, search by name, and see each style drafted from your own measurements.', 'The style library', async (p) => {
  await tab(p, 'view-measure'); await pickBlock(p, 'skirt'); await p.waitForTimeout(400);
  await click(p, '#btn-style'); await p.waitForTimeout(600); await p.evaluate(() => document.getElementById('style-grid').scrollBy({ top: 600, behavior: 'smooth' })); await p.waitForTimeout(1200);
});
say('Pick the panel skirt. The steps start from the basic skirt, then cut the panels on the dart lines, with notches and the sewing allowances from the notes.', 'Panel skirt', async (p) => {
  await type(p, '#style-search', 'panel'); await p.waitForTimeout(400); await click(p, '.style-card[data-id="skirt-panel"]'); await p.waitForTimeout(600);
  await tab(p, 'view-pattern'); await p.selectOption('#step-select', ''); await p.waitForTimeout(400); await scrollTo(p, '#pattern-canvas');
});
say('Circle skirts use the radius formulas from the notes. Styles the notes only name, like the peplum, are drafted by standard practice and marked so.', 'Circle skirts and variations', async (p) => {
  await tab(p, 'view-measure'); await click(p, '#btn-style'); await type(p, '#style-search', 'circle'); await p.waitForTimeout(1200);
  await click(p, '.style-card[data-id="skirt-circle-full"]'); await tab(p, 'view-pattern'); await p.selectOption('#step-select', ''); await p.waitForTimeout(600);
});
say('The library has five families: Bodice, Skirt, Blazer, Sleeve and Collar.', 'Five style families', async (p) => {
  await tab(p, 'view-measure'); await click(p, '#btn-style'); await type(p, '#style-search', '');
  for (const f of ['bodice', 'skirt', 'blazer', 'sleeve', 'collar']) { await click(p, `#seg-family button[data-v="${f}"]`); await p.waitForTimeout(550); }
});
say('The three-panel blazer, drafted on the blazer table.', 'Three-panel blazer', (p) => pickStyle(p, 'blazer', 'blazer-three-panel'));
say('The tailored sleeve, drafted from the armhole.', 'Tailored sleeve', (p) => pickStyle(p, 'sleeve', 'sleeve-tailored'));
say('And the notch collar, with its lapel.', 'Notch collar', async (p) => {
  await pickStyle(p, 'collar', 'collar-notch'); await p.waitForTimeout(900);
  await tab(p, 'view-measure'); await click(p, '#btn-style'); await click(p, '#seg-family button[data-v="bodice"]'); await click(p, '.style-card[data-id="bodice-basic"]'); await closeSheets(p);
});

ch('7 · Geometry check', 'Ready to cut, checked');
say('Under every pattern, a geometry check confirms each piece is closed, nothing crosses, and the seams and dart legs match. The Full CAD check rebuilds the pieces in a CAD kernel.', 'Geometry and CAD checks', async (p) => {
  await scrollTo(p, '#geo-check'); await p.waitForTimeout(1500);
});

ch('8 · 3D fitting', 'See it on a body');
say('Every style drapes in 3D, like this mermaid skirt.', 'Any style in 3D', async (p) => {
  await pickStyle(p, 'skirt', 'skirt-mermaid'); await click(p, '#view-3d');
  await p.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(800);
});
say('View in 3D drapes the pattern on a body shaped to your measurements. Turn it with a finger, or choose front, side or back.', 'Draped in 3D', async (p) => {
  await tab(p, 'view-measure'); await pickBlock(p, 'bodice'); await tab(p, 'view-pattern');
  await click(p, '#view-3d'); await p.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 60000 }).catch(() => {});
  for (const v of ['side', 'back', 'front']) { await click(p, `#seg-look [data-v="${v}"]`); await p.waitForTimeout(700); }
});
say('Customize the person like a game: female or male, a hairstyle, and skin, hair, eye and fabric colours with the colour picker, alpha included.', 'Customize', async (p) => {
  await click(p, '#look-toggle'); await p.waitForTimeout(500); await click(p, '#hair-styles button:nth-child(4)'); await p.waitForTimeout(800);
  await click(p, '#seg-colour [data-v="fabric"]'); await p.waitForTimeout(800);
});

ch('9 · Match my face', 'On your phone only');
say('Match my face reads a photo on your phone. It fits the face shape, picks a hairstyle, and puts the face from the photo on the person. A checker shows how close the match is. The photo is never uploaded.', 'Match my face', async (p) => {
  const url = await p.evaluate(async () => {
    const host = document.createElement('div'); for (const [k, v] of [['width', '480px'], ['height', '600px'], ['position', 'fixed'], ['left', '-2000px']]) host.style.setProperty(k, v); document.body.append(host);
    const A = await import('./js/avatar.js'), V = await import('./js/view3d.js');
    const av = A.parseAvatar(await (await fetch('./assets/avatar.bin')).arrayBuffer()), parts = A.parseParts(await (await fetch('./assets/parts.bin')).arrayBuffer());
    const face = Object.fromEntries(av.face.map((t, k) => [t.name, k % 4 === 0 ? 0.8 : k % 4 === 1 ? -0.6 : 0]));
    const none = { positions: new Float32Array(9), indices: new Uint32Array([0, 1, 2]), normals: new Float32Array(9), seams: new Float32Array(6) };
    const v = V.createView(host); v.show(av, parts, A.morph(av, {}, { face }), none, { hair: '', skin: '#c68e68ff' }); v.look('face');
    await new Promise((r) => setTimeout(r, 1500)); v.look('face'); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const u = host.querySelector('canvas').toDataURL('image/png'); host.remove(); return u;
  }); // a face rendered from the 3D person itself: never a real person's photo
  await p.setInputFiles('#face-file', { name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') });
  await p.waitForFunction(() => !document.getElementById('face-report').hidden, null, { timeout: 120000 }).catch(() => {});
  await sheetTo(p, '#face-report'); await p.waitForTimeout(1200);
});
say('Use it, and the 3D person wears your face. Delete face removes it whenever you like.', 'Your face, kept encrypted on this phone', async (p) => {
  await click(p, '#face-use'); await p.waitForFunction(() => document.getElementById('view3d-status').hidden && !document.querySelector('#sheet-face[open]'), null, { timeout: 60000 }).catch(() => {});
  await click(p, '#seg-look [data-v="face"]'); await p.waitForTimeout(1500); await closeSheets(p);
});

ch('10 · Export and print', 'Full size at home');
say('Export a PNG, an SVG, or a P D F that fits one page, or is tiled to print full size on letter or A4 paper.', 'PNG · SVG · PDF', async (p) => {
  await tab(p, 'view-measure'); await pickBlock(p, 'bodice'); await tab(p, 'view-export');
});
say('The steps P D F prints every calculation. For patterns you sell, add a for-sale label with the size.', 'Steps PDF and for-sale label', async (p) => {
  await check(p, '#opt-sale', true); await type(p, '#sale-size', 'Size 8'); await scrollTo(p, '#sale-preview'); await p.waitForTimeout(1200); await check(p, '#opt-sale', false);
});

ch('11 · Class notes', 'Sealed, and only for you');
say('Your class notes travel with the app, sealed. Nobody can read them without a way in, not even the website.', 'Sealed class notes', async (p) => {
  await tab(p, 'view-measure'); await top(p); await click(p, '#btn-notes');
});
say('Unlock them with the passphrase. The typed notes come first, then the photos.', 'Unlock with the passphrase', async (p) => {
  await type(p, '#notes-pass', DEMO_PASS); await click(p, '#notes-unlock'); await waitMsg(p, 'Unlocked'); await p.waitForTimeout(400);
  await p.evaluate(() => document.getElementById('notes-list').scrollIntoView({ behavior: 'smooth', block: 'start' }));
});
say('Read them as a book, or switch to Comic, where the steps are told in speech bubbles.', 'Book or Comic', async (p) => {
  await click(p, '#book-open'); await p.waitForTimeout(600); await click(p, '#book-mode button[data-v="comic"]'); await p.waitForTimeout(500);
  await click(p, '#book-next'); await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('#comic-panels .bubble')?.scrollIntoView({ behavior: 'smooth', block: 'center' })); await hold(p, 1500);
  await click(p, '#sheet-book [data-close]');
});
say('Approve this device, and from then on Face ID opens the notes. Add a PIN for a second factor, and make it optional if you like.', 'Face ID and PIN', async (p) => {
  await sheetTo(p, '#faceid-title'); await type(p, '#faceid-name', 'My iPhone'); await click(p, '#faceid-add'); await waitMsg(p, 'Approved'); await download(p);
});
say('Add an NFC tag: write its link to a sticker, and hold your phone to it to open the notes.', 'NFC tag', async (p) => {
  await type(p, '#faceid-name', 'Studio tag'); await click(p, '#tag-add'); await waitMsg(p, 'Added'); await sheetTo(p, '#tag-new'); await p.waitForTimeout(1400); await click(p, '#tag-done');
});
say('Turn on an authenticator code from Microsoft or Google Authenticator. Pick your app, copy the key, and paste it there.', 'Authenticator code', async (p) => {
  await sheetTo(p, '#totp-off'); await click(p, '#totp-start'); await sheetTo(p, '#totp-setup'); await p.waitForTimeout(1500);
});
say('Then choose, for every way in, whether it also needs the code. Any mix works.', 'Choose per way in', async (p) => {
  await lockNotes(p); await p.click('#btn-notes'); await type(p, '#notes-pass', DEMO_PASS); await click(p, '#notes-unlock'); await waitMsg(p, 'Unlocked'); await sheetTo(p, '#faceid-title');
});

ch('12 · New devices', 'Register, then approve');
say('On a new phone, tap Register this device. It makes a request code with no secret in it.', 'Register a new device', async (p) => {
  // Bea's iPad: in one browser it stands for a second device with its own device key (one approval per device).
  await lockNotes(p); await p.evaluate(() => window.__bodice.asDevice('bea-ipad')); await p.click('#btn-notes'); await p.evaluate(() => { document.getElementById('reg-box').open = true; });
  await type(p, '#reg-name', "Bea's iPad"); await type(p, '#reg-owner', 'Bea'); await click(p, '#reg-go'); await waitMsg(p, 'Send this request'); await p.waitForTimeout(600);
});
say('On a phone that is already approved, paste the request and approve it. Only the new phone can open what it gets.', 'Approve it', async (p) => {
  const code = await p.inputValue('#reg-code'); await p.evaluate(() => window.__bodice.asDevice('device')); // back on the approved iPhone
  await lockNotes(p); await p.click('#btn-notes'); await type(p, '#notes-pass', DEMO_PASS); await click(p, '#notes-unlock'); await waitMsg(p, 'Unlocked');
  await sheetTo(p, '#reg-title'); await p.fill('#reg-paste', code); await click(p, '#reg-approve'); await waitMsg(p, 'Approved'); await sheetTo(p, '#faceid-title');
});

ch('13 · Lock and users', 'Everyone keeps their own');
say('In About, lock the app at startup. Each person on the device gets their own user, with their own profiles and their own lock.', 'App lock and users', async (p) => {
  await lockNotes(p); await click(p, '#btn-about'); await check(p, '#lock-app', true); await p.waitForTimeout(500);
  await type(p, '#lock-name', 'Ana'); await type(p, '#lock-new-pass', 'ana-demo-pass'); await click(p, '#lock-enable'); await p.waitForTimeout(900);
  await type(p, '#user-name', 'Bea'); await type(p, '#user-pass', DEMO_PASS); await click(p, '#user-add'); await p.waitForTimeout(800);
  await sheetTo(p, '#users-title');
});
say('Opening the app asks who you are, then Face ID or your passphrase. Everyone shares the class notes.', 'Who are you?', async (p) => {
  await click(p, '#user-switch'); await p.waitForSelector('#app-lock:not([inert])', { state: 'visible' }); await p.waitForTimeout(600);
  await click(p, '#lock-users button:nth-child(2)'); await p.waitForTimeout(500); await type(p, '#lock-pass', DEMO_PASS); await click(p, '#lock-unlock');
  await p.waitForSelector('#app-lock', { state: 'hidden' });
});
say('Unlocked at startup, the notes open without asking again, and reopen the same way.', 'Notes open after the app lock', async (p) => {
  await click(p, '#btn-notes'); await waitMsg(p, 'Unlocked'); await p.waitForTimeout(700); await click(p, '#sheet-notes [data-close]'); await p.waitForTimeout(400);
  await click(p, '#btn-notes'); await waitMsg(p, 'Unlocked'); await p.waitForTimeout(700); await closeSheets(p);
});

ch('14 · New styles', 'Pants, bustiers, stretch and kids');
say('Kids styles drape on a child of their size: a toddler, a child of seven, or a junior of twelve.', 'Kids on a child\'s body', async (p) => {
  await pickStyle(p, 'kids', 'kids-skirt-children'); await click(p, '#view-3d');
  await p.waitForFunction(() => document.getElementById('view3d-status').hidden, null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
});

ch('15 · TDR Studio', 'Clients, costing, orders and money');
say('Choose Studio in the layout switch. The Studio keeps clients, costing, orders and money, encrypted on this phone.', 'The Studio', async (p) => {
  await tab(p, 'view-measure'); await p.evaluate(() => document.querySelector('#view-measure .seg-mode button[data-v=studio]').click());
  await p.waitForSelector('#st-today .st-cards', { timeout: 15000 }); await p.waitForTimeout(800);
});
say('Add a client, and keep their measurements as dated sets. An earlier set is never overwritten.', 'Clients and measurements', async (p) => {
  await click(p, '.tab[data-st=clients]'); await p.waitForSelector('#st-client-form');
  await type(p, '#st-client-form [name=name]', 'Sample Client'); await type(p, '#st-client-form [name=phone]', '0917 000 0000');
  await click(p, '#st-client-form button'); await p.waitForSelector('.st-client'); await click(p, '.st-client');
  await p.waitForSelector('#st-client-detail form'); await type(p, '#st-client-detail [name=bust]', '35.5'); await click(p, '#st-client-detail form button'); await p.waitForTimeout(600);
});
say('Costing buys material in batches, adds labor by the hour, and compares three ways to price the garment side by side.', 'Costing', async (p) => {
  await click(p, '.tab[data-st=costing]'); await p.waitForSelector('#st-material-form');
  await type(p, '#st-material-form [name=name]', 'Chiffon'); await type(p, '#st-material-form [name=price]', '250'); await type(p, '#st-material-form [name=qty]', '10');
  await click(p, '#st-material-form button'); await p.waitForTimeout(800);
  await type(p, '.st-line [name=qty]', '45');
  const rows = await p.$$('.st-labor'); await (await rows[0].$('input')).fill('34');
  await p.selectOption('#st-costing [name=client]', { label: 'Sample Client' }).catch(() => {}); await type(p, '#st-costing [name=garment]', 'Evening gown');
  await click(p, '.st-compare'); await p.waitForSelector('.st-method'); await scrollTo(p, '.st-methods'); await p.waitForTimeout(1500);
});
say('Quote at one price, and the quotation comes out in the TDR Atelier layout: the final price and what is included, never the costs or the profit.', 'The quotation', async (p) => {
  await click(p, '.st-quote'); await p.waitForTimeout(1200);
  await click(p, '.tab[data-st=orders]'); await p.waitForSelector('.st-quote-row'); await click(p, '.st-quote-row'); await p.waitForSelector('#st-quote-form');
  await type(p, '#st-quote-form [name=silhouette]', 'A-line'); await type(p, '#st-quote-form [name=services]', 'Matching shawl = 1800');
  await click(p, '.st-quote-save'); await p.waitForTimeout(900); await scrollTo(p, '.st-quote-print'); await p.waitForTimeout(1200);
});
say('Edit it before sending, add a design photo, then print, email, or share it to Messenger. When the client approves, it becomes the production order.', 'Send, approve, produce', async (p) => {
  await click(p, '.st-quote-approve'); await p.waitForSelector('.st-quote-order', { timeout: 5000 }).catch(() => {}); await click(p, '.st-quote-order');
  await p.waitForSelector('.st-order', { timeout: 5000 }).catch(() => {}); await top(p); await p.waitForTimeout(1200);
});
say('Money records payments and expenses in exact pesos, with the income statement, balance sheet and cash flow, and exports for your accountant.', 'Money', async (p) => {
  await click(p, '.tab[data-st=money]'); await p.waitForSelector('#st-pay-form');
  await type(p, '#st-pay-form [name=amount]', '5000'); await click(p, '#st-pay-form button'); await p.waitForTimeout(900);
  await scrollTo(p, '#st-money .st-ar'); await p.waitForTimeout(1500);
});
say('Each person has a role. A seamstress sees orders, not money. Sync shares the Studio between approved phones, sealed.', 'Roles and sync', async (p) => {
  await click(p, '.tab[data-st=today]'); await p.waitForTimeout(700); await scrollTo(p, '.st-sync'); await p.waitForTimeout(1500);
  await tab(p, 'view-measure').catch(() => {});
});

ch('16 · Private by design', 'Nothing leaves your device');
say('About shows the version. Check for updates says whether a newer one is ready, even offline.', 'Check for updates', async (p) => {
  await closeSheets(p); await click(p, '#btn-about'); await sheetTo(p, '#btn-check-updates'); await click(p, '#btn-check-updates');
  await p.waitForFunction(() => !document.getElementById('btn-check-updates').disabled && document.getElementById('update-status').textContent !== 'Checking…', null, { timeout: 8000 }).catch(() => {});
  await p.waitForTimeout(900); await closeSheets(p);
});
say('Your measurements stay on your device. Nothing is uploaded, and there is no tracking. Switch away, and the notes hide at once.', 'Private by design', async () => {});
say('Basic Bodice Block. Free, it works offline, and it is yours.', BRAND.url.replace('https://', ''), async () => {});

// ---------- helpers ----------
const closeSheets = (p) => p.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
// 1.39.0: the pattern sits inside Draft (See the pattern), the exports inside Cut (More exports)
const INNER = { 'view-pattern': ['view-steps', '#btn-see-pattern'], 'view-export': ['view-cut', '#cut-more'] };
async function tab(p, id) {
  await closeSheets(p);
  const [owner, link] = INNER[id] ?? [id];
  await p.click(`.tab[data-view=${owner}]`);
  if (link) await p.click(link);
  await p.evaluate(() => window.scrollTo({ top: 0 }));
}
const top = (p) => p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
const scrollTo = (p, sel) => p.evaluate((s) => document.querySelector(s)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), sel);
const sheetTo = async (p, sel) => { await p.evaluate((s) => document.querySelector(s)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), sel); await p.waitForTimeout(700); };
const click = (p, sel) => p.click(sel, { timeout: 5000 }).catch(() => p.evaluate((s) => document.querySelector(s)?.click(), sel));
async function type(p, sel, text) {
  await p.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel);
  await p.fill(sel, ''); await p.click(sel, { timeout: 3000 }).catch(() => p.focus(sel)); await p.waitForTimeout(120); await p.type(sel, text, { delay: 55 });
  await p.evaluate((s) => { const e = document.querySelector(s); e?.dispatchEvent(new Event('change', { bubbles: true })); e?.blur(); }, sel);
}
const check = (p, sel, on) => p.evaluate(([s, on]) => { const e = document.querySelector(s); if (e && e.checked !== on) e.click(); }, [sel, on]);
const waitMsg = (p, t) => p.waitForFunction((x) => document.getElementById('notes-msg').textContent.startsWith(x), t, { timeout: 15000 });
async function download(p) { const [dl] = await Promise.all([p.waitForEvent('download'), click(p, '#vault-download')]); live = readFileSync(await dl.path(), 'utf8'); }
async function pickStyle(p, fam, id) {
  await tab(p, 'view-measure'); await click(p, '#btn-style'); await type(p, '#style-search', '');
  await click(p, `#seg-family button[data-v="${fam}"]`); await p.waitForTimeout(400); await click(p, `.style-card[data-id="${id}"]`);
  await p.waitForFunction((x) => window.__bodice?.state.result?.style === x, id, { timeout: 5000 }).catch(() => {});
  await tab(p, 'view-pattern'); await p.selectOption('#step-select', ''); await p.waitForTimeout(500);
  // The style's pieces are drawn below the block: bring the first piece's name into view, then hold.
  await p.evaluate((fam) => {
    const names = (window.__bodice?.state.result?.pieces ?? []).map((x) => x.name.toUpperCase());
    const texts = [...document.querySelectorAll('#pattern-canvas svg text')].filter((e) => names.includes(e.textContent.trim()));
    const t = texts.find((e) => e.textContent.toLowerCase().includes(fam)) ?? texts[0]; // the collar or sleeve itself, else the first piece
    t?.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
  }, fam);
  await hold(p, 1500);
}
const hold = (p, ms) => p.waitForTimeout(ms);
/** The garment's basic block, chosen in the style picker (the picker sets the garment). */
async function pickBlock(p, fam) {
  await click(p, '#btn-style'); await click(p, `#seg-family button[data-v="${fam}"]`); await click(p, `.style-card[data-id="${fam}-basic"]`);
}
async function lockNotes(p) { await closeSheets(p); await p.waitForTimeout(200); }

// ---------- voice ----------
const lines = S.filter((x) => x.line);
const voice = new Map();
if (PIPER && PIPER_VOICE) {
  for (const [i, x] of lines.entries()) {
    const file = `${tmp}vo-${i}.wav`;
    execFileSync(PIPER, ['-m', PIPER_VOICE, '-f', file, '--length-scale', '0.97', '--sentence-silence', '0.2'], { input: x.line, stdio: ['pipe', 'ignore', 'ignore'] });
    voice.set(x, { file, dur: Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString()) });
  }
}

// ---------- recording ----------
const srv = await serve(root);
const browser = await chromium.launch();
async function record(name, VW, VH) {
  const land = VW > VH;
  const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, deviceScaleFactor: 2, isMobile: !land, hasTouch: true, serviceWorkers: 'block',
    acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], recordVideo: { dir: tmp, size: { width: VW, height: VH } } });
  await ctx.addInitScript(() => { if (!localStorage.getItem('bodice.v2')) localStorage.setItem('bodice.v2', JSON.stringify({ v: 2, prefs: { installHint: false } })); });
  const p = await ctx.newPage();
  live = VAULT;
  await p.route('**/notes/notes.enc.json*', (r) => r.fulfill({ contentType: 'application/json', body: live })); // demo notes only
  await p.route(/\/notes\/(users|voice|comic)\.enc\.json(\?.*)?$/, (r) => r.fulfill({ status: 404, body: '' })); // never the real users file: the demo vault is a single file
  const cdp = await ctx.newCDPSession(p);
  await cdp.send('WebAuthn.enable'); // a simulated Face ID, so the device scenes really run
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true, hasPrf: true } });
  const t0 = Date.now();
  await p.goto(srv.url); await p.waitForSelector('#pattern-canvas', { state: 'attached' });
  const card = (title, sub) => p.evaluate(([svg, title, sub]) => {
    document.getElementById('ad-card')?.remove();
    const d = document.createElement('div'); d.id = 'ad-card';
    Object.assign(d.style, { position: 'fixed', inset: '0', zIndex: '100', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '16px',
      background: 'linear-gradient(160deg,#0a84ff,#ff375f)', color: '#fff', textAlign: 'center', padding: '32px', fontFamily: '-apple-system,Helvetica,Arial,sans-serif' });
    const img = new Image(); img.src = `data:image/svg+xml;base64,${btoa(svg)}`; img.width = 96; img.height = 96;
    const h = document.createElement('div'); h.textContent = title; Object.assign(h.style, { fontSize: '36px', fontWeight: '800' });
    const s = document.createElement('div'); s.textContent = sub; Object.assign(s.style, { fontSize: '20px', opacity: '.92' });
    d.append(img, h, s); document.body.append(d);
  }, [logoSVG({ size: 96, id: 'w' }), title, sub]);
  const uncard = () => p.evaluate(() => document.getElementById('ad-card')?.remove());
  const caption = (text) => p.evaluate(([text, land]) => {
    let d = document.getElementById('ad-cap');
    if (!d) {
      d = document.createElement('div'); d.id = 'ad-cap';
      Object.assign(d.style, { position: 'fixed', left: land ? '22%' : '14px', right: land ? '22%' : '14px', bottom: land ? '28px' : '34px', zIndex: '99', padding: '12px 16px', borderRadius: '14px',
        background: 'rgba(0,0,0,.8)', color: '#fff', fontSize: '19px', fontWeight: '700', textAlign: 'center', pointerEvents: 'none', fontFamily: '-apple-system,Helvetica,Arial,sans-serif' });
      document.body.append(d);
    }
    d.textContent = text;
  }, [text, land]);
  const cues = []; // { start, end, text, chapter }
  const at = () => (Date.now() - t0) / 1000;
  for (const x of S) {
    if (x.chapter) {
      const start = at();
      await caption(''); await card(x.chapter, x.sub); await p.waitForTimeout(1800); await uncard();
      cues.push({ start, end: at(), text: x.chapter, chapter: true });
      continue;
    }
    const v = voice.get(x), start = at();
    x.at ??= {}; x.at[name] = start;
    await caption(x.cap);
    try { await x.act(p, v?.dur ?? 3); } catch (e) { console.warn(`scene "${x.cap}": ${e.message.split('\n')[0]}`); }
    const left = start * 1000 + (v?.dur ?? 3) * 1000 + 400 - (Date.now() - t0);
    if (left > 0) await p.waitForTimeout(left);
    cues.push({ start, end: at(), text: x.line });
  }
  await caption(''); await card(BRAND.name, 'Free · Works offline'); await p.waitForTimeout(2500);
  const secs = at();
  const video = p.video();
  await ctx.close();
  renameSync(await video.path(), `${tmp}${name}.webm`);
  console.log(`recorded ${name} ${secs.toFixed(1)} s`);
  return { raw: `${tmp}${name}.webm`, secs, cues };
}
const portrait = await record('portrait', 540, 960);
const ONLY_PORTRAIT = process.env.PORTRAIT_ONLY === '1';
const landscape = ONLY_PORTRAIT ? null : await record('landscape', 960, 540);
await browser.close();
srv.close();

// ---------- encode: H.264 30 fps, voice lines placed at their scene times ----------
const TRIM = 0.4;
function make(take, name, vf, file) {
  const src = ['-ss', String(TRIM), '-i', take.raw];
  const vo = lines.filter((x) => voice.has(x));
  let audio;
  if (vo.length) {
    vo.forEach((x) => src.push('-i', voice.get(x).file));
    const parts = vo.map((x, i) => `[${i + 1}:a]aresample=48000,adelay=${Math.max(0, Math.round((x.at[name] - TRIM) * 1000))}:all=1[v${i}]`);
    audio = `${parts.join(';')};${vo.map((_, i) => `[v${i}]`).join('')}amix=inputs=${vo.length}:normalize=0,apad,loudnorm=I=-16:TP=-1.5[a]`;
  } else { src.push('-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'); audio = '[1:a]anull[a]'; }
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...src, '-filter_complex', `[0:v]${vf}[v];${audio}`, '-map', '[v]', '-map', '[a]',
    '-t', String(take.secs - TRIM), '-r', '30', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-c:v', 'libx264', '-profile:v', 'high', '-crf', '21',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-movflags', '+faststart', file], { stdio: 'inherit' });
}
make(portrait, 'portrait', 'scale=1080:1920:flags=lanczos,setsar=1', `${vdir}walkthrough-1080x1920.mp4`);
if (landscape) make(landscape, 'landscape', 'scale=1920:1080:flags=lanczos,setsar=1', `${vdir}walkthrough-1920x1080.mp4`);

// ---------- chapters and captions (WebVTT, portrait timing) ----------
const ts = (s) => { const t = Math.max(0, s - TRIM); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), sec = (t % 60).toFixed(3).padStart(6, '0'); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${sec}`; };
writeFileSync(`${vdir}walkthrough.vtt`, `WEBVTT\n\n${portrait.cues.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.end)}\n${c.chapter ? `[${c.text}]` : c.text}\n`).join('\n')}`);
rmSync(tmp, { recursive: true, force: true });
console.log(`walkthrough: ${(portrait.secs - TRIM).toFixed(0)} s portrait${landscape ? `, ${(landscape.secs - TRIM).toFixed(0)} s landscape` : ''}`);
