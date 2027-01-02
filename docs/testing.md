# Testing

Five layers: unit, integration, end to end (browser), the published build, and performance. CI runs all of them on every push and deploys only when they pass.

Before the first run on a new machine, download the browsers:

```bash
npx playwright install chromium webkit
```

| Command | What it runs |
|---|---|
| `npm run lint` | ESLint over the whole repo. |
| `npm test` | Unit tests (`node --test tests/*.test.mjs`). |
| `npm run e2e` | Browser tests: Playwright with Chromium, plus axe accessibility checks. `E2E_BROWSER=<path>` runs them in another build of it: GitHub's is older than the one here, and they differ (see below). |
| `npm run e2e:safari` | The same browser tests in Safari's engine (WebKit): every part that needs no Face ID. `E2E_ROOT=_site` runs them on the published build, as CI does. |
| `npm run coverage` | Unit tests and browser tests together under coverage. Fails if any file in `js/` is below 100% of lines or functions. |
| `npm run test:integration` | Integration tests (`tests/integration/`): modules chained as the app chains them, with the real CAD engines. |
| `npm run e2e:pages` | Builds the published site (`_site/`, minified) and runs the whole browser suite on it. |
| `npm run perf` | Performance budgets: Node timings and download sizes (`tests/perf/budgets.test.mjs`), then the built site on an emulated iPhone 13 with the CPU slowed 4x (`tests/perf/browser.mjs`). |
| `npm run audit:ui` | The audit of every screen: about 1,200 in eight ways (iPhone SE and iPad, upright and on their side, light and dark), in a little over a minute. `ONLY=order,sheet-`, `SIZES=`, `SCHEMES=` and `OUT=folder` (pictures) narrow or keep it. Run it before every release that touches a screen, and look at the pictures. |
| `npm run check` | `lint`, then `coverage` (unit, integration and browser tests). CI also runs `e2e:pages` and `perf`. |

## Integration tests (`tests/integration/`)
- `pattern-pipeline`: for the bodice and the skirt, three figures each: share link, then profile, draft, drawing, SVG, PDF (fit and tiled), DXF, geometry check, and the Full CAD check (OpenCascade and ezdxf). The same pattern must come out on both ends of the link, and every check must pass.
- `notes-and-data` (made-up notes only): seal, switch to strict mode, add the voice under the same key, open by each way in, and check every book page has its voice and, for a step, its drawing; profiles through an encrypted backup and back, added or replacing.

## Performance (`tests/perf/`)
Budgets with a wide margin over today's numbers, so a real slowdown fails and noise does not.

| Budget | Limit | Today |
|---|---|---|
| Bodice draft / skirt draft | 5 ms | under 0.1 ms |
| Geometry check (bodice) | 60 ms | about 9 ms |
| PDF fit / tiled | 80 ms | about 10 ms |
| App shell, precached: every module of the app (gzipped) | 620 KB | about 598 KB |
| CAD engines, on demand (gzipped) | 20 MB | about 17 MB |
| Notes file | 8 MB | 7.3 MB |
| iPhone 13, CPU 4x slower: first contentful paint | 1.8 s | about 0.3 s |
| Largest contentful paint | 2.5 s | about 1.1 s |
| First load transfer (gzipped) | 300 KB | about 257 KB |
| A measurement changed: drafted, checked, drawn | 300 ms | about 90 ms |
| First 3D view: loaded, sewn, draped, its picture drawn | 8 s | about 5 s |
| Full CAD check, first time (50 Mbit/s) / again | 30 s / 3 s | about 9 s / 0.1 s |

The test server gzips like GitHub Pages, so transfer sizes are real.

## Unit tests (`tests/*.test.mjs`)

- **`calc.test.mjs`:**
  - every handwritten value on the class-note sheets (bodice and skirt);
  - geometry rules (neckline marks, armhole, darts, the 3" gap);
  - Patterns 1 and 2, and the dart chart rows;
  - curves, seam allowance and cutting layout;
  - the For sale output;
  - label layout (no overlaps);
  - PDF tiling, PDF text bounds, and the PNG dpi chunk;
  - error messages for impossible measurements.
- **`profiles.test.mjs`:** the data schema, cleaning bad data, moving v1 data, share-link encode and decode, preferences.
- **`vault.test.mjs`:**
  - sealing and opening the class-notes vault: photos and typed notes, a wrong passphrase, a changed file, a fresh salt and IV each time;
  - the script's `--open`;
  - the structure of the committed `notes/notes.enc.json`, without decrypting it.
- **`docs.test.mjs`:** the [step map](class-notes.md) names only real steps and lists every step.
- **`md.test.mjs`:** the typed-notes markdown parser: every block and inline rule, and HTML that stays text.
- **`store.test.mjs`:** `store.js` with fake storage: missing, blocked, full, corrupt. Each test imports a fresh copy, because the module checks storage once when it loads.
- The brand logo is tested in `profiles.test.mjs`, and the SVG title, logo and test-square options in `calc.test.mjs`.

## Browser tests (`tests/e2e/run.mjs`)

**Two browser versions.** Before a release, one of the two full runs (`check` or `e2e:pages`) is made in the version GitHub uses. In Chromium up to 153 a file that failed to load once is never asked for again until the page is opened anew; in newer ones it is. A retry that the newer version hides stopped the first push of 1.54.0 (`js/ondemand.js`).

**Two engines (1.54.1).** An iPhone keeps keys, files and updates its own way, and Chrome alone did not show it: a page drawn again jumped to its top, a tap right after typing was lost, a key kept in IndexedDB was gone once the app was closed, and after an update the old program went on running. So CI runs the parts that need no Face ID in Safari's engine too, in a job of its own, and deploys only when both jobs pass.
- On Linux that engine fails to make about one X25519 pair in 256 (31 of 8,000 measured, without the app; Chrome none). The app makes such a pair again (`js/keybox.js` `freshPair`), so a run does not fail by chance.
- It has no stand-in for Face ID, the camera, or WebGL in workers on Linux. Those checks run in Chromium only, and on the owner's iPhone.
- "No connection" is played there by closing the test server's port; cutting requests in the browser upsets its service worker. Pictures are not taken there, because Playwright adds a style tag for them, which the app's own policy refuses.
- `tests/e2e/keys.mjs` closes the app and opens it again. In every browser test, a page that keeps an X25519 key in IndexedDB as it is writes an error, and the run fails.
- Nothing may be cut off, stick out, break an amount in two or be too small to tap: `tests/e2e/inspect.mjs`, used by the audit of every screen and, for the pages that need two phones, by `tests/e2e/studio.mjs`.

**The Studio's parts.** `organization` (two owners with two lists of clients: what comes along, what stays, a draft from one Dressmaker to the other), `organizations` (several, two of them on one phone), `studio` (the work of an atelier), `studionav` (finding one's way), `studiomoney` (the books), `studiolog` (deleting, voiding and the Audit log: one record of every kind), `studiodraft` (the Dressmaker's measurements and drafts in the Studio), `studiobooks` (the layout of the owner and accounting on an iPhone and an iPad: Dashboard and charts, tables, statement, recurring expenses, reconciling, closed books), `studiosync` and `studioowner` (several devices, with a made-up GitHub), and `copies` (a person's own backup on GitHub: told once, made, the phone cleared, everything back; in with the passphrase, then one Face ID check). One part alone: `E2E_PART=studiolog node tests/e2e/run.mjs`.

**Waiting for something asynchronous.** Playwright's `waitForFunction` takes the promise of an async condition for a yes and returns at once. ESLint refuses it; ask again with `evaluate` instead.

**Dates.** A made-up registration request carries today's date, or the test sets the clock: requests run out after 7 days, and a fixed date stops every release a week later.

One script drives the browser against a local static server (`tests/e2e/server.mjs`). The contexts are:
- iPhone, in dark mode, in landscape, and on iPad;
- a share link;
- v1 data moving to v2;
- blocked storage;
- desktop, with downloads;
- the artifact copy.

There are also contexts for full and corrupt storage, and for the Class notes vault with service workers blocked.

It checks:
- every view and sheet, run through axe;
- exports: PNG, SVG and PDF files are opened and checked;
- profiles, share links, the update and error toasts, install help;
- full screen, Fit, the step stepper, Continue and Done & next;
- tap-target size, no CSP violations, no console errors;
- the Class notes sheet:
  - its vault is a test fixture made with a test passphrase and served in place of the real file;
  - unlock, typed notes rendered safely, wrong passphrase, offline, server error, and clean-up on close, also inside the artifact simulation.

Set `OUT=dir` to keep screenshots and downloads.

## Coverage (100% of `js/`)

`npm run coverage` uses [c8](https://github.com/bcoe/c8), pinned at 12.0.0 (with `overrides` for glob 15.0.20 and minimatch 11.0.31, so `npm audit` is clean). It runs on every Node version the project supports (`engines`: `^20.19.0 || ^22.13.0 || >=24`).

1. The unit tests run under c8. Node writes V8 coverage for every test process into `coverage/tmp/`.
2. The browser tests run with `COV_DIR=coverage/tmp`. Each page records Chromium's V8 coverage, with `page.coverage.startJSCoverage`. The script URLs are mapped back to the files in the repo, and the result is written to the same folder before the page closes.
   - For these runs only, Chromium starts with `--disable-features=RenderDocument`. Otherwise each reload gets a new frame and V8 drops the earlier document's counts.
   - A plain `npm run e2e` does not use the flag.
3. `c8 report` merges both sources and reports every file in `js/`, including files no test loads (`--all`). It fails unless each file has 100% of lines and functions (`--per-file --lines 100 --functions 100`).

The text table prints in the terminal; the HTML report is `coverage/index.html`, which git ignores. Branch coverage is reported but not enforced.

Rules for keeping it at 100%:
- No `c8 ignore` or `istanbul ignore` comments, no excluded files, no lowered thresholds.
- Code no test can reach is removed, not marked as ignored.
- Things a real browser rarely does are faked in the test page: blocked storage, a share sheet, an install prompt, a new service worker, an uncaught error.
