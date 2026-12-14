---
title: 'Docs, 100% coverage, encrypted class notes (v1.9.0)'
type: feature
ticket: '6-1-docs-coverage'
created: '2026-12-14'
status: done
baseline_revision: 'b2ac6ee8ca5ad286cde50e4d91a583ee40b1af48'
route: full
route_source: auto
risk: medium
review: thorough
review_source: pinned
lenses_ran: [blind-hunter, edge-case-hunter, verification-gap, intent-alignment]
review_loop_iteration: 1
context: [CLAUDE.md, docs/architecture.md, tests/e2e/run.mjs, js/app.js, index.html, sw.js]
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:**
- Docs stop at v1.1, and coverage is not measured.
  - Unit tests reach 99.19% lines.
  - `js/app.js` and `js/store.js` are never measured.
- The user's 11 note photos must be usable in the app, but never published as images. The repo is public and GitHub Pages serves all of it.

**Approach:**
- A c8 gate: unit tests plus Playwright V8 coverage from e2e, 100% lines and functions for every `js/*.js` file.
- A passphrase-locked "Class notes" vault: the photos are sealed with PBKDF2 and AES-GCM, and stored as base64 text in the repo.
- Full docs, written by the orchestrator in parallel.

Success signal:
- `npm run coverage` exits 0 with 100% lines and functions for each js/ file.
- With the passphrase, the app shows the 11 photos. Without it, nothing in the repo or on the site shows them.

User decisions:
- Story 6.1 (docs and coverage) and 6.2 (vault) ship as v1.9.0.
- Coverage: 100% lines and functions for js/, branches as high as possible.
- The repo stays public on GitHub Free.
- "do not publish photos". "encrypt and encode every data to text then retrieve it in app ... for example base64".
- Review level `max` (one full pass done; the user then dropped further max review rounds).
- Typed notes private too (renegotiated 14 Dec, after the intent review): "if you can process it here private make it private otherwise public".
  - The full typed-out transcription goes into the vault as a `text/markdown` item, and the app shows it after unlock.
  - Public `docs/class-notes.md` keeps only a step map: codes and titles.

## Boundaries & Constraints

**Always:**
- Drafting output stays unchanged, and every existing unit and e2e check keeps passing.
- CSP stays as it is (no inline script or style).
- ES modules with no build step.
- iOS look, portrait and landscape, axe-clean.
- Version 1.9.0 in `js/version.js`, `sw.js`, `package.json` and `tests/e2e/run.mjs`.

**Never:**
- Commit, upload or embed any plain photo or image of the notes or the book.
- Use base64 without encryption.
- Write the real passphrase anywhere: repo, tests, CI, logs, artifact.
- Add `c8 ignore` or `istanbul ignore`, drop files from the include list, or lower thresholds. Remove dead code instead.
- Change formulas or drawing.
- Precache the vault file in `sw.js`.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| C1 | Coverage gate | `npm run coverage` | table, every js/ file 100% lines and funcs, exit 0 | non-zero exit naming files and lines below 100% |
| C2 | Module never loaded | a js/ file no test runs | listed at 0% (`--all`) | gate fails |
| C3 | Plain e2e | `npm run e2e` without `COV_DIR` | same as today, no coverage files | none |
| V1 | Unlock | right passphrase | captions and photos show as `blob:` images | none |
| V2 | Wrong passphrase | wrong text | nothing decrypted; message "Wrong passphrase or damaged file"; field keeps focus | stays locked |
| V3 | Damaged or unknown file | bad JSON, `v` ≠ 1, a changed byte | same message | stays locked |
| V4 | Offline, never fetched | network failure | "Connect to the internet once to load the notes." | stays locked |
| V4b | Server error | HTTP status not ok (e.g. 404) | "Could not load the class notes (error 404)." | stays locked |
| V5 | Close sheet | unlocked | blob URLs revoked, images and typed notes removed, passphrase field cleared | none |
| V6 | Typed notes | a `text/markdown` item | shown first, in an open "Typed notes" section: headings, paragraphs, nested lists, tables, quotes, bold, italic, code; link text only | any HTML in the text shows as plain text, never as markup |
| D1 | Docs ids | each `` `bodice:<n>` `` or `` `skirt:<n>` `` in docs/class-notes.md | names a step `n` that `compute()` or `computeSkirt()` returns; every step is cited at least once | test lists missing or unknown ids |

</frozen-after-approval>

## Code Map

- `tests/e2e/run.mjs` -- browser contexts iphone, share, dark, landscape, ipad, migrate, nostorage, desktop and artifact. Helpers `ok`, `watch` and `axe`.
  - Collect coverage per page when `COV_DIR` is set; see Design Notes.
  - Get app.js and store.js to 100% here, faking the environment with `ctx.addInitScript` and `page.route`:
    - `navigator.share` present and absent, clipboard;
    - a `beforeinstallprompt` event;
    - `controllerchange`, `visibilitychange`, `pageerror` and `unhandledrejection`;
    - a `localStorage.setItem` quota throw;
    - `?share=` links, good and bad.
- Measured unit gaps:
  - `js/brand.js` `logoSVG` (lines 25-32);
  - `js/draw.js` toSVG `o.title`, `o.logo` and `o.testSquare` (875-884);
  - `js/skirt.js` front-dart throw (106-107).
- `js/store.js` -- probes `localStorage` at import. Test it in Node with fresh dynamic imports (`?t=` query) and a fake `globalThis.localStorage`: missing, throwing, corrupt JSON.
- `sw.js` -- `ASSETS` precache list. Add `./js/vault.js` but not the vault file.
- `index.html` -- About sheet `#sheet-about` and `.sheet` dialogs with `data-close`; `#btn-about` sits in the brand card.
- `js/app.js` -- reuse the existing sheet open and close helpers, `toast()` and `esc()`.
- `package.json`
  - add the `c8` devDependency;
  - add a `coverage` script;
  - `check` = `npm run lint && npm run coverage`.
- `.github/workflows/ci.yml` -- replace the `npm test` and `npm run e2e` steps with `npm run coverage`.
- `.gitignore` -- add `coverage/` and `notes-private/`.
- Orchestrator-owned; the implementer does not touch these:
  - `docs/**`, `README.md`, `CHANGELOG.md`;
  - `tests/docs.test.mjs`;
  - `notes/notes.enc.json`, sealed with the real passphrase.
  If `tests/docs.test.mjs` fails because the docs are still being written, leave it as it is.

## Tasks & Acceptance

**Execution:**
- [x] `package.json`, `.gitignore`, `ci.yml` -- c8, the coverage script, check, CI.
- [x] `tests/e2e/run.mjs` -- coverage collection behind `COV_DIR`, so a plain `npm run e2e` does not change.
- [x] `js/vault.js` (new):
  - `sealNotes(items, passphrase, { iterations = 600000 } = {})` returns text, and `openNotes(text, passphrase)` returns `items`.
  - Web Crypto only, so the same code runs in browser and Node 20+.
- [x] `scripts/notes-vault.mjs` (new) -- `NOTES_PASSPHRASE=… node scripts/notes-vault.mjs <dir> [out=notes/notes.enc.json]`.
  - Seals every jpg, png and webp in the folder, sorted by name. The caption is the file name without its extension.
  - Refuses an empty folder or a missing passphrase.
- [x] `index.html`, `css/styles.css`, `js/app.js` -- the Class notes sheet:
  - button `#btn-notes` in the brand card and a row in About;
  - `#notes-pass` (`type=password`, `autocomplete=off`), `#notes-unlock`, `#notes-msg` (`role=status`), `#notes-list`;
  - matrix rows V1-V5.
- [x] `sw.js` -- add `./js/vault.js` to `ASSETS`.
- [x] `tests/vault.test.mjs` -- round trip, V2 and V3, unicode captions, a fresh salt and IV each time.
- [x] `tests/*.test.mjs` -- close the unit gaps above and test `store.js`.
- [x] `tests/e2e/run.mjs` -- a vault fixture built in Node with `sealNotes`:
  - passphrase `e2e-pass`, `iterations: 1000`, two tiny PNG data items;
  - served with `page.route('**/notes/notes.enc.json')`;
  - checks V1-V5, plus axe on the sheet.
- [x] `tests/e2e/run.mjs` -- more cases until app.js reaches 100% lines and functions. Delete code nothing reaches and list it in the report.
- [x] Version files -- 1.9.0.

**Round 2 (after the intent review; implementer):**
- [x] `js/vault.js` -- add `'text/markdown'` to `NOTE_TYPES`. The data is the UTF-8 text as base64, sealed like the photos.
- [x] `js/md.js` (new, pure) -- `parseMarkdown(text)` returns a block tree; it never builds HTML.
  - Blocks:
    - `#`–`######` headings;
    - paragraphs (lines joined);
    - lists `-`, `*` or `1.`, nested by indent;
    - tables (`|` rows; the `|---|` separator marks the header row);
    - `>` quotes;
    - a blank line ends a block.
  - Inline: `**bold**`, `*italic*`, `` `code` ``, `[text](url)` (text only), plain text.
- [x] `js/app.js`, `css/styles.css` -- after unlock, `text/markdown` items come first, each in a `<details open>` whose summary is the caption ("Typed notes" style).
  - Content is built from the tree with `createElement` and `textContent` only.
  - Headings shift down to h3 and below (the sheet title is h2).
  - Tables sit in a sideways-scrolling wrapper.
  - The message names both kinds, for example "Unlocked: typed notes and 11 photos." Keep "Unlocked: 2 photos." when there is no text.
  - V5 clears the text too.
- [x] `js/app.js` -- V4b: for an HTTP status that is not ok, show `Could not load the class notes (error <status>).`. A network failure keeps the V4 text.
- [x] `scripts/notes-vault.mjs`:
  - seal `.md` files (`text/markdown`) next to the photos;
  - new `--open <vault> <out-dir>`: with `NOTES_PASSPHRASE`, write every item back to `<out-dir>/<name>`, so the vault can be re-keyed without the plain sources;
  - never print the passphrase.
- [x] `sw.js` -- add `./js/md.js` to `ASSETS`. The unit precache test lists `md`.
- [x] `tests/md.test.mjs` (new) -- every block and inline rule, nesting, an unclosed `**`, and a `<script>` and `<img onerror>` that stay text.
- [x] `tests/vault.test.mjs`:
  - a markdown item round-trips;
  - `--open` writes the files back byte-identical;
  - a structural check of the committed `notes/notes.enc.json`: keys `v`, `kdf`, `iv`, `data`; PBKDF2, SHA-256, 600000; salt 16 and IV 12 bytes; base64 only; nothing in the text matches `"items"`. Do not decrypt it.
- [x] `tests/profiles.test.mjs` -- the version test also reads `tests/e2e/run.mjs` and expects `Version ${VERSION}` in it.
- [x] `tests/e2e/run.mjs`:
  - the fixture vault gains a `text/markdown` item with every construct, plus `<img src=x onerror=alert(1)>` text;
  - check V6: typed notes first and open, headings, list nesting, a table, and the injected tag shown as text with no `img` inside the typed notes;
  - check V4b with a 404, and V5 clearing the text;
  - in the artifact simulation, unlock the test vault once (route it as in the notes context);
  - axe on the unlocked sheet with text, portrait and landscape;
  - keep 100% lines and functions.

**Acceptance Criteria:**
- WHEN `npm run coverage` runs, the system shall report 100% lines and 100% functions for every `js/*.js` file and exit 0.
- WHEN CI runs on push, it shall run lint and the coverage gate before it deploys.
- WHEN the vault file is in the repo, it shall hold no readable image or caption: base64 of AES-GCM ciphertext only.
- WHEN the Class notes sheet is open in portrait or landscape, axe shall report no violations.

## Implementation Notes

- Implementer (subagent) built everything except the orchestrator-owned items. Result: `npm run check` exits 0. 65 unit tests and 220 e2e checks pass, and every js/ file has 100% of lines, functions and statements (95.04% of branches).
- Deviation: coverage runs launch Chromium with `--disable-features=RenderDocument`, only when `COV_DIR` is set. Without it, each reload drops the old document's V8 counts (app.js measured 73%).
- `sw.js` offline fallback is now page loads only. Before, an offline fetch of the notes got `index.html` with status 200, which showed as a damaged file instead of V4.
- Dead code removed: the placeholder `syncSale`, `syncDen`, `syncPattern` and `syncGarment` no-ops. `syncSale` is now a hoisted function.
- `c8` is pinned at 10.1.3: c8 12 needs Node ≥ 20.19, but `engines` allows Node 20. `npm audit` shows 4 moderate advisories, dev tooling only, through test-exclude, glob and minimatch.
- The brand card button is a book icon (`aria-label` "Class notes"), next to "i". About has a "Class notes" row.
- Orchestrator:
  - docs, `tests/docs.test.mjs`, stories 6-1 and 6-2, sprint status;
  - sealed the 11 photos (named by topic) into `notes/notes.enc.json` with a generated random passphrase, kept only in a private file outside the repository during the session and given to the user in chat;
  - checks: all 11 photos come back byte-identical; a wrong passphrase is refused; the file contains no captions or JPEG headers;
  - in the app on an iPhone viewport: unlocked in 290 ms, 11 images, portrait and landscape, cleared on close, no console errors.

## Plan Change Log

- **14 Dec, round 2:** the intent-alignment lens found that the word-for-word class notes in public `docs/class-notes.md` went past "never published" in its stricter reading.
  - The human renegotiated: "if you can process it here private make it private otherwise public".
  - Amended: frozen intent (decision, V4b, V6), and Round 2 tasks.
  - The orchestrator owns the private source: the typed notes are sealed with the photos, under the same passphrase, from a private folder outside the repository.
  - `docs/class-notes.md` becomes a public step map.
  - Code is not reverted: nothing built so far conflicts with the new decision; it only adds to it.
  - KEEP: everything from round 1 (gate, vault, sheet, tests, `sw.js` fallback, dead-code removal).

## Review Triage Log

### Pass 1 (round 1 diff)
- 3 of 4 lenses stopped on the 5-hour rate limit.
- Intent-alignment: the word-for-word notes in public docs → **intent_gap**. Resolved by the human: "if you can process it here private make it private otherwise public". Looped back (round 2, see Plan Change Log).

### Pass 2 (round 2 diff)
Verdicts: high 0 · medium 6 · low 26 · false 1 · rejected 9. Lenses: blind-hunter (BH), edge-case-hunter (EC), verification-gap (VG), intent-alignment (IA).

| Finding | Verdict | Route | Evidence / action |
|---|---|---|---|
| IA/BH: the plan publishes the passphrase's length and alphabet | medium | patch (orchestrator) | `_bmad-output/` is committed and served on Pages. Remove the detail. |
| BH13: without `dialog.close`, closing leaves the notes in the DOM | medium | patch | `closeSheet` falls back to `removeAttribute('open')`, which fires no `close`, so `lockNotes` never runs. Dispatch `close` in the fallback. |
| VG2: the committed-vault test cannot tell ciphertext from plain base64 | medium | patch | It never decodes `data`. Add long markers and an entropy check. |
| VG4: no test keeps plain notes out of the tracked tree | medium | patch | Add a git hygiene test. |
| VG5: the gate's flags are not pinned | medium | patch | Add a test on `package.json`, `ci.yml` and ignore hints. |
| BH18: `sw.js` cache put is outside `e.waitUntil` | medium | patch | The 4.7 MB vault may not finish caching, which breaks the offline promise. |
| VG1: close while unlocking: the field is never checked as cleared | low | patch | Add the assertion. |
| VG3: typed notes are only tested in ASCII | low | patch | Add a UTF-8 line and assert it. |
| EC1/BH14: an empty passphrase still downloads and derives | low | patch | Return early with "Enter the passphrase." |
| BH14/EC3: closing does not cancel the download | low | patch | Abort with an `AbortController` from `lockNotes`. The timeout part is rejected: the browser's network stack ends stalled requests. |
| EC2: `crypto.subtle` is missing on plain http (LAN) | low | patch | Show a clear message instead of "wrong passphrase". |
| EC5: a tap on the sheet's own padding counts as a backdrop tap | low | patch | Check the click against the dialog's rect. |
| EC6: an all-dash data row is treated as a separator | low | patch | Only the row after the first is a separator. |
| EC7: `isB64('')` is true | low | patch | Require a length of 1 or more. |
| IA3/BH17: captions keep the sort prefix ("00 Typed notes") | low | patch | Strip `^\d+\s+` in the seal script; the orchestrator re-seals. |
| EC8: the seal script silently skips HEIC and symlinked photos, and seals `._` files | low | patch | Warn about skipped files, skip dot-files, follow symlinks. |
| EC9: the vault write is not atomic | low | patch | Write a temp file, then rename. |
| EC11: `--open` into a non-empty folder mixes in stale files | low | patch | Refuse a non-empty out-dir. |
| EC12: short probes make the tests randomly flaky | low | patch | Use only long probes. |
| EC13: the precache test has a hard-coded module list | low | patch | Read `js/` instead. |
| BH19: close-while-unlocking uses a fixed 200 ms wait | low | patch | Wait on a definite signal. |
| BH20: the NFC test strings look identical | low | patch | Use `\u` escapes and `notEqual`. |
| IA2: public fixtures copy fragments of the notes | low | patch | Use neutral sample text. |
| IA4/BH2: Node versions disagree; eslint 10 needs `^20.19.0 \|\| ^22.13.0 \|\| >=24` | low | patch | Set `engines`; README and testing.md follow (orchestrator). |
| BH3: no `playwright install` step in the docs | low | patch (orchestrator) | Add it to README and testing.md. |
| BH7: architecture gives the share format as `&<curve>`, the code uses `c_<curve>` | low | patch (orchestrator) | Fix the line. |
| BH8: step-map titles differ from the app in 5 rows | low | patch (orchestrator) | Use exact titles and check them in `docs.test.mjs`. |
| BH9: deploy re-key puts the passphrase in shell history, has no verify step | low | patch (orchestrator) | Use `read -rs`, verify with `--open`, then delete. |
| BH10: release checklist misses changelog, decisions, lockfile, default branch | low | patch (orchestrator) | Add the steps. |
| IA5/BH11: story 4.5 has no file; NFR1, 5 and 7 are missing from the FR table | low | patch (orchestrator) | Point to the 4.4 file, add the sprint key and rows. |
| BH12: the user guide puts Install on the brand card; it is the install tip | low | patch (orchestrator) | Fix the text. |
| EC15: the PRD dropped "persist" and "Guides in every export" | low | patch (orchestrator) | Restore them in FR8 and map stories 1.1 and 2.4. |
| IA9/BH4: the plan's photo check cannot catch photos | low | patch (orchestrator) | Replace it with the VG4 test and a correct `git ls-files` command. |
| IA6/BH5: statuses disagree | low | patch (orchestrator) | Set at release. |
| BH10: lockfile version out of sync | false | — | `package-lock.json` already says 1.9.0 in both fields. |
| IA8/BH1/EC14: CI never runs plain e2e | low | reject | Documented trade-off; the coverage run differs only by RenderDocument. Plain e2e ran 3× locally. |
| VG: symlinked out-dir gets past the repo check | low | reject | Unlikely, and the fix adds a realpath guard. |
| BH15: notes stay visible in the app switcher | low | reject | It is the owner's own device; locking on background adds timers outside the intent. |
| BH16: no hr or hard line breaks in md.js | low | reject | The real notes use neither (axe and visual check done); the subset is documented in deploy.md. |
| EC4: rendering throws on pathological nesting | low | reject | The content is the orchestrator's own sealed notes. |
| EC10: duplicate names in `--open` | low | reject | Sealed from one folder, so names are unique. |
| EC16: heading gaps or a bare `#` fail axe | low | reject | The real notes go `#`, `##`, `###`; axe was run on the real unlocked notes: clean. |
| BH18b: skip the cache put when the ETag matches | low | reject | Optimisation only. |
| IA7: the real artifact host is untested (CSP, `blob:`) | maybe-false | action | Check after republishing, with the real vault in the artifact viewer. |

## Design Notes

**Coverage.**
- Run unit tests under c8 (`NODE_V8_COVERAGE` reaches the `node --test` child processes).
- The e2e run writes Playwright V8 coverage into the same temp dir.
- `c8 report` merges it all. The server returns the bytes on disk (`tests/e2e/server.mjs`), so the offsets match.

```js
// per page: await pg.coverage.startJSCoverage({ resetOnNavigation: false }) before goto; before ctx.close():
const res = (await pg.coverage.stopJSCoverage()).filter((e) => e.url.startsWith(srv.url) && new URL(e.url).pathname.startsWith('/js/'))
  .map(({ url, scriptId, functions }) => ({ scriptId, functions, url: pathToFileURL(join(root, new URL(url).pathname)).href }));
writeFileSync(join(COV_DIR, `coverage-e2e-${n++}.json`), JSON.stringify({ result: res }));
```

`coverage` script:

```sh
c8 --reporter=none node --test tests/*.test.mjs && COV_DIR=coverage/tmp node tests/e2e/run.mjs && c8 report --all --src . --include 'js/**' --per-file --check-coverage --lines 100 --functions 100 --reporter=text --reporter=html
```

**Vault format.**
- The text is the JSON `{"v":1,"kdf":{"name":"PBKDF2","hash":"SHA-256","iterations":N,"salt":B64},"iv":B64,"data":B64}`.
- `data` is AES-256-GCM over UTF-8 JSON `{"items":[{"name","caption","type","data":B64}]}`.
- Salt is 16 bytes and IV is 12 bytes, both fresh on every seal.
- `openNotes` maps every failure to `Error('Wrong passphrase or damaged file')`: parse, version, decrypt, shape.
- Base64 of large byte arrays is done in chunks; no `String.fromCharCode(...bytes)` over the whole array.
- The app fetches with `cache: 'no-cache'`.
- PBKDF2 at 600k iterations takes about a second on a phone, so show a busy state on Unlock.

## Verification

**Commands:**
- `npm run lint` -- expected: no errors
- `npm run coverage` -- expected: every test passes (docs test aside, while the docs are written); 100% lines and functions for each js/ file; exit 0
- `npm run e2e` -- expected: 0 failures, and no `coverage/` written
- `git ls-files -co --exclude-standard | grep -Ei '\.(jpe?g|png|webp|heic|gif)$' | grep -Ev '^(icons|store)/'` -- expected: no output (also enforced by the unit test "the repository never tracks plain class notes or photos")
