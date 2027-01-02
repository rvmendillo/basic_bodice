# Architecture

A static ES-module PWA. It runs from the source as it is; the published site is the same files made smaller (`scripts/build-pages.mjs`). Hosted on GitHub Pages (`gh-pages` branch) and as a Claude artifact. See [deploy](deploy.md).

| Module | Role |
|---|---|
| `js/calc.js` | Bodice formulas, fraction parsing and formatting, the measurement table, the Waist Dart Intake Chart, curves (pure). |
| `js/skirt.js` | Skirt block steps 1–12 and waist band WB1–WB3. Returns the same shape as `compute()`, so drawing, steps and exports reuse it (pure). |
| `js/draw.js` | Drawing ops tagged by step, label layout, seam-allowance offset, line lengths, For sale ops, SVG. |
| `js/pdf.js` | Vector PDF writer: fit, tiled 1:1, text pages, logo. |
| `js/png.js` | PNG pHYs (dpi) chunk. |
| `js/store.js` | Storage that never throws, with a memory fallback. |
| `js/profiles.js` | Data schema v2, cleaning, v1 migration, share-link encode and decode (pure). |
| `js/measures.js` | Every measurement there is: its name, its part of the body, and the drafting's keys for it. What no block asks for stands under More measurements, and is kept in a profile's `body` (pure). |
| `js/vault.js` | Class-notes vault: `sealNotes` and `openNotes`. Argon2id key (vendor/noble-hashes), AES-256-GCM with Web Crypto, base64 text (browser and Node). |
| `js/faceid.js` | Approved devices: passkeys with the WebAuthn PRF extension. The PRF secret (HKDF-SHA-256) wraps the vault's data key as a passkey recipient in the vault file. |
| `js/md.js` | `parseMarkdown()`: the typed notes as a tree of blocks and inline runs (pure). The app builds the DOM from it with `textContent`, so no HTML is ever parsed. |
| `js/brand.js` | Name, tagline, URLs, logo geometry (shared by SVG and PDF). |
| `js/update.js` | When a new version starts by itself, and when it is offered (pure but for the browser it is given). |
| `js/qrscan.js` | Reads a request's QR code from the camera or a photo (the browser's own detector, else `vendor/jsqr`). |
| `js/day.js` | Dates of the person's own day. |
| `js/copies.js`, `js/owncopy.js` | A person's own encrypted copy on GitHub: `copies.js` makes, finds, reads and deletes copies (files of what changed, and a list of the files that make each copy); `owncopy.js` (About › Backup on GitHub) decides when, tells the person first, and is About › Copies on GitHub. The Studio's part: `js/studio/whole.js`. What was sent is remembered in IndexedDB `bodice-copies` (`js/kv.js`). |
| `js/keybox.js` | Keeps an X25519 key pair in a form that every browser reads back: its private half as ciphertext under an AES key that cannot be read out. Used for the Studio's device key, a backup's key and a render's one-time key. |
| `js/ondemand.js` | Parts that load when first needed (the geometry libraries, the drafting code): after a failed load, the next try asks at an address of its own, because some browsers remember a failed one until the app is opened again. |
| `js/version.js` | `VERSION`. Must match `sw.js`, `package.json` and the e2e script (unit test). |
| `js/app.js` | UI: views, sheets, pattern canvas, exports, toasts. |

## Geometry
- Inches, y up, waist at y = 0.
- `compute()` and `computeSkirt()` return:
  - `table`;
  - `steps` (each with `n`, `title`, `text` and `lines`);
  - points, darts and stages for the step-by-step view;
  - `summary`.
- `buildOps()` produces drawing ops tagged with the step that introduces them (`s`) and the step that supersedes them (`u`). The pattern view and every export draw from the same ops.

## Geometry validation
- `js/geometry.js`, on every pattern: FreeSewing core (exact Bezier lengths, edge crossings), JSTS (OGC validity, area), Clipper2 (seam allowance coverage and width). `pieceOutlines` (js/draw.js) gives each piece's points and exact edge paths.
- `js/cad.js` + `js/cadworker.js`, on demand: a module Web Worker loads OpenCascade (vendor/opencascade, 23 MB WebAssembly) and Pyodide with ezdxf (vendor/pyodide, wheels pinned to Pyodide's lock). The page's CSP does not apply inside the worker, which only receives plain geometry and DXF text. The service worker keeps these files in their own cache (`bodice-engines-…`), cache first, kept across app updates.

## 3D view
- `scripts/avatar.py` (offline, Python): Anny's female body in its A-pose, simplified to 12k triangles with the same collapses replayed on ten shape targets (bust, waist, hip, back waist length, weight, each up and down), the targets' effect on the body's measurements (cm, from torso slices without the arms), and an arm mask. Writes `assets/avatar.bin` (quantized, sparse targets).
- `js/avatar.js`: parses it, solves the target weights for a profile's measurements (coordinate descent), morphs and computes normals.
- `js/drape.js`: each half piece meshed (resampled outline runs, a hex grid inside, Delaunay, darts cut out as holes with legs to sew); halves mirrored; seams paired point for point (runs given equal counts); pieces arranged around the torso; then position-based dynamics: stretch and bend from the pattern's lengths, tethers against stretch, seams closed first with no gravity, then held as stitches; the body as a signed distance field (voxels by ray parity, chamfer distances) pushing out vertices and edge midpoints, with friction; the skirt's band tacked at the waist. Strip triangles close the seams on screen.
- `js/drapeworker.js` runs it off the page; `js/view3d.js` draws it with three.js (OrbitControls), on demand.
- **Side by side (1.57.0).** `open3D` asks for three.js, the person's files, the hair, the saved face and the worker at once, and the draping begins as soon as the body is there. The page downloads the body once and gives the worker a copy. The face's 52 expression shapes go to the graphics chip with the first expression. The draping loops over flat lists of numbers, with plain square roots.
- **Nobody without a base garment (1.57.0).** `avatar.js` `dressed` cuts a plain garment out of the body's own mesh and leaves out the skin under it: a child's is the most closed one, and is what anyone gets who is not known. The edge is worked out on the woman's own shape, because all bodies share one mesh. The native app does not have it yet (story 12.2).

## Style library (1.27.0)
- `js/styles/ops.js` (pure): rotate, pivot (slash and spread), closeDart, clip and split, trueHem, layout helpers.
- `js/styles/skirts.js`: the skirt styles from the block's points (`blockPieces`), each `make(b)` returning pieces with edge kinds and the notes' allowances; open darts become inner lines (`extractDarts`).
- `js/styles/index.js`: the registry (`STYLES`, `FAMILIES`), `draftStyle` (the block's result + `style`, laid-out `pieces`, `firstStyleStep`, steps block → style → cutting). `js/draw.js` `styleOps`/`styleOutlines`, `js/dxf.js`, `js/geometry.js` read `c.pieces`.

## Face texture and hairstyle (1.26.0)
- `js/facetex.js` (pure): the face triangles (Delaunay over the photo's 468 points, eye and mouth holes removed), a feathered mask, a projection bake of the photo onto the skin texture (each texel of the fitted 3D face placed on the photo by the landmark similarity, weighted by how squarely it faces the camera), a colour match, and SSIM.
- `js/facefit.js`: `hairFeatures`, `pickHair`, `hairColour` from the hair mask; `js/faceworker.js` runs the hair segmenter when asked.
- `js/facestore.js`: the face layer encrypted under the device key in IndexedDB. `js/view3d.js` `setFace` bakes the skin tint into a canvas and lays the face over it.

## The 3D person and Match my face (1.25.0)
- `scripts/avatar.py` (format v2): Anny's female and male bodies at full resolution with texture coordinates (render vertices per position and UV), measurement targets per body and 30 face targets (int8 with a scale, sparse), MakeHuman CC0 eyes, eyebrows, eyelashes and nine hairstyles fitted by their `.mhclo` rule on MakeHuman's base mesh and bound to the nearest head vertex (anchor + offset), and WebP textures. `js/avatar.js` reads it (`readChunks`, `parseAvatar`, `parseParts`, `placePart`, `renderPositions`).
- `js/look.js`: the look per profile (`cleanLook`); `js/colorpicker.js`: sRGB + alpha picker; `js/view3d.js`: textured skin tinted by the skin colour, eyes, brows and lashes, hair loaded per style, fabric opacity.
- `scripts/face-landmarks.mjs` maps MediaPipe's 478 face points to body vertices by detecting them on a front render of the avatar (`assets/face-landmarks.json`).
- Match my face: `js/faceworker.js` (a classic worker: MediaPipe's loader uses `importScripts`) finds the points; `js/facefit.js` aligns (similarity), fits the face weights by ridge least squares on the front view, samples colours and makes the checker report. The photo is an ImageBitmap handed to the worker and closed there; the canvas showing it is cleared when the sheet closes.

## Class notes ebook
- `js/ebook.js` splits the typed notes into chapters and pages (a page per `###` heading or per "(app step N)" paragraph) and turns a page into spoken text. The book view draws a step page with `buildOps(c, { upto })` and animates the highlighted (new) lines with the Web Animations API.
- `scripts/notes-book.mjs` makes the voice (Piper, then Opus 16 kbps mono in MP4 via `scripts/voice-encode.mjs`; `scripts/notes-reencode.mjs` re-encodes voices already sealed) and re-seals the notes with `changeVault(text, key, { items })`: the same data key, so the recipients are unchanged.

## Published site
- `scripts/build-pages.mjs` writes `_site/`: only served files, code and CSS minified by esbuild (modules kept as modules), the manifest and markup trimmed. `npm run e2e:pages` runs the full browser suite on it; `scripts/deploy-pages.sh` publishes it as gh-pages.

## Data (localStorage `bodice.v2`)
```
{ v: 2, current,
  profiles: [{ id, name, m, den, removeSecondDart, garment, saleSize, curves, done[], created, updated }],
  prefs: { paper, labels, grid, guides, installHint, seam, lengths, forSale, advancedOpen } }
```
- On first run, `bodice.v1` and `bodice.done.v1` move into one profile.
- Every field is cleaned on load, and a bad field falls back on its own.

## Share link
`<base>?share=1&name=…&<field>=<inches>…&den=8|16&dart=0|1&g=skirt&c_<curve>=…`
- Base is the page URL, or the public site when the app runs in a frame (artifact).
- Every measurement is required and must be 1–120 in. Only changed curve values are sent.

## Class-notes vault
- `notes/notes.enc.json` (v3) is text:

  ```
  {"v":3,"iv":B64,"data":B64,"recipients":[
    {"type":"passphrase"|"recovery","kdf":{"name":"Argon2id","m":65536,"t":3,"p":1,"salt":B64},"iv":B64,"wrapped":B64},
    {"type":"passkey","id":B64,"name":"Ana's iPhone","iv":B64,"wrapped":B64}]}
  ```

- A random 32-byte data key encrypts `data` with AES-256-GCM. The data is `[4-byte header length][header JSON {items:[{name, caption, type, size}]}][the files' raw bytes]`, so the file itself shows no names, captions or count.
- Each recipient wraps the data key with AES-GCM:
  - **passphrase** and **recovery:** a key from Argon2id (`vendor/noble-hashes`, `@noble/hashes` 2.5.0, MIT; RFC 9106: 64 MiB, 3 passes). A damaged file cannot ask for more than 256 MiB, 10 passes or 4 lanes.
  - **passkey:** an approved device or security key (`"kind":"key"`). The secret its passkey releases after a face check (WebAuthn PRF), through HKDF-SHA-256 (`js/faceid.js`). With `"pin":{Argon2id settings,"salt"}`, the HKDF input is the PRF secret followed by Argon2id(PIN), so both are needed. With `"server":{"url","id"}`, a 32-byte share from the code server (`worker/notes-2fa.js`, given only for a live TOTP code) follows as well.
  - **tag:** an NFC tag. `{"type":"tag","id","name","iv","wrapped","pin"?}`; the tag's link carries `#tag=<id>.<32-byte secret>` (base64url), and the secret (plus Argon2id(PIN)) goes through HKDF to wrap the data key (`js/tag.js`).
  - **Registered device (passkey recipient with `epk`, `owner`, `registered`):** the new device keeps an ECDH P-256 private key in `localStorage['bodice.reg.v1'][id]`, sealed with AES-GCM under HKDF(PRF secret, "Basic Bodice Block device registration v1"). Its request code `BBREQ1.<base64url JSON {v,id,name,owner,x,y,at}>` carries only the public key. The approver derives ECDH bits with an ephemeral key pair, wraps the data key with them (HKDF, AES-GCM) and stores the ephemeral public key as `epk`.
  - **Users (per device):** `localStorage['bodice.users.v1']` = `{"v":1,"users":[{"id","name", ...app lock record}]}`; each user's saved data is encrypted under their own K. `bodice.lastUser` remembers who the lock screen picks first.
  - **App lock (per device, `js/applock.js`):** `localStorage['bodice.lock.v1']` = `{"v":1,"iv","data","pass":{kdf,iv,wrapped},"passkey"?:{id,iv,wrapped}}`: the saved data (`bodice.v2`) encrypted under a random K; K wrapped by Argon2id(lock passphrase) and by HKDF of the passkey's second PRF output (input "Basic Bodice Block app lock v1"). While on, `store.js` keeps `bodice.v2` in memory only and seals every write.
  - **alt (on a passkey or tag recipient with a PIN, optional):** `{"iv","wrapped"}`, the data key wrapped by the PRF or tag secret alone, so the PIN is optional. With a PIN typed, the PIN wrap is used (and checked); without, `alt`.
  - **code (on any recipient, optional boolean):** whether that way in also needs the in-app authenticator code. While `totp` is set, only `"code": false` lets a way in skip the code (so 1.13/1.14 files ask every way in). `openVault` returns `via` (`'passphrase'`/`'recovery'`); Face ID and tag unlocks return the entry `id`; `needsCode(text, via)` decides.
  - **totp (top level, optional):** `{"iv","wrapped"}`, an authenticator secret under the data key. The app checks a code against it after unlocking (a speed bump only). `js/totp.js` is RFC 6238 (SHA-1, 6 digits, 30 s); `js/codeserver.js` talks to the Worker.
- Changing recipients (`changeVault`) leaves `data` as it is. Removing a passkey does not re-key; a full lock-out means re-sealing.
- At least one passphrase or recovery recipient always stays.
- The app works on its own copy, which the user downloads and sends in to be published (there is no token in the app).
- v2 files (a key straight from the passphrase, `{"kdf","iv","data"}`) and v1 still open. So do PBKDF2-SHA-256 settings.
- Items are photos (`image/jpeg`, `image/png`, `image/webp`) or `text/markdown` typed notes, drawn from `parseMarkdown()` (`js/md.js`) with `textContent` only.
- The app fetches the file only on Unlock, and the service worker does not precache it. Decrypted photos exist only as `blob:` URLs, revoked when the sheet closes.
- `scripts/notes-vault.mjs` seals a folder with the passphrase in `NOTES_PASSPHRASE`, `--open` writes the files back, and `--recipients` lists the ways in. `scripts/notes-compress.py` shrinks photos first.

## Security
- CSP meta:
  - `default-src 'self'`;
  - no inline script or style attributes;
  - `img-src 'self' data: blob:`;
  - `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`.
- HTML is built only with `esc()`.
- The artifact copy leaves out the meta, because the host sets its own policy.

## Offline and updates (1.54.0)
- `scripts/build-pages.mjs` writes the start (96 bits) of every published file's SHA-256 into `sw.js` (`HASHES`), and a build mark that names its cache. In the repository both are empty: a page run from the source checks nothing.
- **An address per content (1.54.1):** the build writes that hash into every reference to an own `.js` or `.css` file too (`?v=…`: imports, workers, the page's links), from the files that use no other upwards. Safari answers a module from memory when the page before had loaded it, whatever the worker would say; a new content has a new address, so the new version's own code runs. Files may therefore not import each other in a circle: the build stops and names them.
- **Install:** the worker stores a version whole or not at all. It keeps the files the phone already has when their hash is right, fetches the others, and fetches a wrong one again past the browser's own copy (GitHub Pages lets browsers keep files for 10 minutes). Then it waits.
- **Take over:** `js/update.js` asks the waiting worker its version, waits for a good moment (`goodMoment`), sends `take-over` and restarts the page once the new worker has taken over. The old worker finishes its work first, so a restart before that would open the old version again. Over a version before 1.54 the worker takes over at once. The page restarts only when the new worker is fully in charge (`activated`): until then Safari loads the page past it, from the network.
- **Use:** every file comes from the phone first, in the version of the page that asks. Code of two versions never mixes: a file is given only as exactly the one its address names, and any other version's is an error, not a guess. The larger downloads (`js/offline.js`) have a cache of their own that stays between versions.
- `notes/users.enc.json` is not checked against a version: the app publishes it by itself.
- Only caches whose name starts with `bodice-` are ever deleted: the owner's other Pages sites share this origin.

## The Studio
- **Rules and screens apart.** `records.js` reads everything once (`readAll`) and works out the rest when asked: stock, what is owed, the journal, what an order cost. The screens draw from that. Which module does what: [the Studio's README](studio/README.md#for-a-developer); the records: [data](studio/data.md).
- **Pages.** `ui.js` has the tabs of each role and every page; `nav.js` keeps the pages that are open, each with an entry in the browser's history; `find.js` says who may open each. A page is `{ title, sub, nodes }`, made new each time. `kit.js` `put` puts it in place of the old one: a half-typed form stays the element it is, the focus stays, and the page keeps its height meanwhile (Safari would go to its top).
- **Two layouts (1.57.0).** A role has its tabs, and apart from them what it may open (`roles.js`); pages know nothing of tabs, so the same page serves both. The owner and accounting have the places of QuickBooks Online and its words (`terms.js`, on screen only), and lists that are tables where there is room (`table.js`: 900 × 501 px and more, as in `css/styles.css`).
- **Reports** are worked out as lines (`sheets.js`): the screen, the spreadsheet and the tests read the same ones. The Dashboard's charts (`chart.js`) are drawn from the same figures, as SVG, without a library.
- **Closed books** are guarded in the store: before a write it asks `closing.js`, which works out the journal with the change and compares. So every way in is covered, also a cost that moves through the batches.
- **On an iPhone** a field reports its change in the very tap that leaves it, and the tap is lost when what is under the finger is replaced or moves. So figures are written into the text that is there (`kit.js` `say`), and a redraw waits until the finger has done its work.
- `js/studio/store.js` keeps records in IndexedDB, each sealed for its scope (`studio`, `finance`, `owner`). A change and its entry in the audit log (`audit.js`) are one transaction. `logsync.js` keeps the log the same on every device and on GitHub. `belongs.js` says what goes with a record that is deleted. `js/studio/sync.js` sends and reads sealed changes on the `studio-data` branch, one file per device and number (a further organization has a branch of its own); for each field the later change wins, by a clock that all devices agree on.
- **Organizations (1.58.0).** `org.js` has the IDs and the branches, `rooms.js` the places on a device, `session.js` opens the room that is open for the person and syncs it; once an hour the others too. `joining.js` is what happens to a device's own things on the way in: what the organization has is read first, the same client in both becomes one, and nothing is sent before. `org-ui.js` has the screens.
- **Clients and drafts** are kept the same on both sides by `people.js`: what both had when they last agreed is remembered for each, so the side that changed is copied to the other. `js/drafts.js` says what of a draft is shared; what is not in its list stays on the device.
- `js/studio/word.js` holds the list of devices as its owner signed it; `js/studio/link.js` lets devices in and out and renews keys. See [security](security.md#the-studio-on-several-devices-1540).
- Money (`js/studio/money.js`) is exact rational numbers over BigInt.

## Parts that load when needed
`js/ondemand.js` loads a part once and, when that failed, again the next time under an address of its own, because a browser may remember that an address failed. What the part itself imports and the phone may not have yet (three.js) is fetched first, so that nothing is remembered as failed.

## The Studio render (1.49.0, 1.54.0)
- `js/studio.js` seals the photos and sends them to the `studio` branch; `js/studioui.js` is the sheet. `js/sealedbox.js` seals the key's secret the way GitHub wants it.
- The `studio` branch runs its own copy of `.github/workflows/studio.yml`, which takes the app and its scripts from the default branch: a fix to a script needs no change on that branch.
- `scripts/studio/job.py` opens each request, runs `fit.mjs` (the app's own face match in a headless browser) and `render.py` (Blender's Cycles), seals the answer and deletes the request. All requests together get 48 minutes of the job's 60, one render at most 18.
- `render.py` makes the three stills first, then the turn in the time that is left. On four cores a still at 1080 × 1350 takes 120 s (its limit) and a frame of the turn at 720 × 900 about 9.5 s: about 16 minutes for the stills and 60 frames. `plan.py` shares out the time; on a slower machine the turn has fewer frames, and is always whole.

## Quality gates
- `npm run lint` (ESLint).
- `npm run coverage`: node:test unit tests and the Playwright + axe browser tests under c8, needing 100% of lines and functions for each `js/` file.
- GitHub Actions runs both. On the default branch it then pushes to `gh-pages`.

See [testing](testing.md).

## The native app's face match (native 1.3.0, story 9.7)
- **FaceKit** (`ios/BodiceKit/Sources/FaceKit`, Foundation only) ports `js/avatar.js`, `js/look.js`, `js/facefit.js` and `js/facetex.js` line for line. It keeps V8's `Math.hypot` and `Math.round`, `Uint8ClampedArray` and `Float32Array` stores, and the operation order. `HeadRender` draws the head front on, on the CPU, for the pixel-likeness check.
- **Goldens:** `scripts/ios-face-golden.mjs` writes the web's answers (faces made from the avatar, made-up pixels) to `FaceKitTests/Golden`, and CI checks that they are current. FaceKitTests match them: the avatar and the body exactly, the fit and the 1:1 offsets to 1e-9, the same checks and packed bytes. They run with `swift test`, on macOS and on Linux.
- **Points:** MediaPipe Tasks for iOS 0.10.35 (Apache-2.0, static; `ios/scripts/mediapipe.sh`), with the web's `face_landmarker.task` and `hair_segmenter.task`.
- **App:**
  - `FaceDetector` runs MediaPipe;
  - `FaceMatching` follows `js/facematch.js` in order and wording;
  - `PersonStage` draws with RealityKit (ARView `.nonAR`), or the CPU render without Metal;
  - `FaceStore` keeps the face encrypted.
- **Parity in CI:**
  - a Linux job runs `scripts/ios-face-web.mjs`, which renders the e2e's test face with the web's code and records the web's points and answers;
  - `BodiceBlockTests` checks, in the simulator, the iPhone's points and the pipeline on the web's points against them, and 1:1 on the iPhone's own points.
