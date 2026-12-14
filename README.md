# Basic Bodice Block

An iOS-style progressive web app that drafts the **Basic Bodice Block** and the **Basic Skirt Block with Waist Band** from the Size 8 class notes, step by step.
It does every calculation the notes ask for, shows each one, and draws the pattern to scale. It exports PNG, SVG and PDF, including full-size tiled pages.

- Live site: <https://rvmendillo.github.io/basic_bodice/>, also published as a Claude artifact.
- Works offline after the first visit, in portrait and landscape. Install it from Safari with **Share › Add to Home Screen**.

## What it does

- **Bodice:**
  - steps 1–20 and "How to remove the second front dart", exactly as the notes give them;
  - darts below the waist from the Waist Dart Intake Chart;
  - a 3" gap between front and back;
  - cutting layout.
  - **Pattern 1** has two front darts (large bust). **Pattern 2** has one front dart (most figures, the default).
- **Skirt:** steps 1–12, waist band WB1–WB3, cutting layout.
- **Measure:**
  - profiles, share links;
  - inches, fractions, cm or mm;
  - editable standard curves;
  - the measurement table.
- **Pattern view:**
  - step-by-step drafting;
  - Fit, zoom and full screen;
  - Labels, Grid, Guides and Line lengths switches.
- **Exports:**
  - PNG (150 dpi), SVG (inches);
  - PDF fit to one page;
  - full-size 1:1 tiled PDF, with a test square and alignment marks;
  - steps PDF, and a complete PDF;
  - copy calculations;
  - **For sale** print: lines plus `Size 8, B-35.5 W-26 H-38`, nothing else.
- **Class notes:** the typed-out notes and their photos, encrypted, opened in the app with a passphrase.

## Docs

| For | Read |
|---|---|
| Using the app | [docs/user-guide.md](docs/user-guide.md) |
| Each step the app draws and where it comes from (the notes themselves are private) | [docs/class-notes.md](docs/class-notes.md) |
| Every request and decision, in order | [docs/decisions.md](docs/decisions.md) |
| What changed in each version | [CHANGELOG.md](CHANGELOG.md) |
| Product requirements, architecture, epics, stories (BMAD) | [docs/prd.md](docs/prd.md), [docs/architecture.md](docs/architecture.md), [docs/epics.md](docs/epics.md), [docs/stories/](docs/stories/) |
| Tests and the 100% coverage gate | [docs/testing.md](docs/testing.md) |
| Deploying: GitHub Pages, Claude artifact, store assets, class-notes vault | [docs/deploy.md](docs/deploy.md) |
| Security: every OWASP list (Top 10 2025, Mobile, Client-Side, ASVS L1) and how each item is handled; NFC tags | [docs/security.md](docs/security.md) |
| The optional code server for authenticator codes | [worker/README.md](worker/README.md) |

## Develop

There is no build step: plain ES modules, served as they are. Node 20.19+, 22.13+ or 24+ (what ESLint 10 needs; see `engines` in `package.json`).

```bash
npm install
```

```bash
npx playwright install chromium
```

The second command downloads the browser the e2e tests drive (CI adds `--with-deps` for its system libraries).

```bash
npm run check
```

`npm run check` runs lint, then the coverage gate: unit tests and browser tests, which must cover 100% of lines and functions in `js/`.

```bash
npm run e2e
```

Runs the browser tests only (Playwright, Chromium, axe accessibility checks).

To try the app, serve the folder over HTTP, for example with `npx serve .`, and open `index.html`.
