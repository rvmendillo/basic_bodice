# Testing

Three layers. CI runs all of them on every push and deploys only when they pass.

Before the first run on a new machine, download the browser:

```bash
npx playwright install chromium
```

| Command | What it runs |
|---|---|
| `npm run lint` | ESLint over the whole repo. |
| `npm test` | Unit tests (`node --test tests/*.test.mjs`). |
| `npm run e2e` | Browser tests: Playwright with Chromium, plus axe accessibility checks. |
| `npm run coverage` | Unit tests and browser tests together under coverage. Fails if any file in `js/` is below 100% of lines or functions. |
| `npm run check` | `lint`, then `coverage`. What CI runs. |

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

One script drives Chromium against a local static server (`tests/e2e/server.mjs`). The contexts are:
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

`npm run coverage` uses [c8](https://github.com/bcoe/c8), pinned at 12.0.0 (with `overrides` for glob 15.0.5 and minimatch 11.0.13, so `npm audit` is clean). It runs on every Node version the project supports (`engines`: `^20.19.0 || ^22.13.0 || >=24`).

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
