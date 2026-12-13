# Architecture v1.1

Static ES-module PWA, no build step. Hosted on GitHub Pages (gh-pages branch) and as a Claude artifact.

| Module | Role |
|---|---|
| `js/calc.js` | Formulas, fraction parsing/formatting (pure) |
| `js/draw.js` | Drawing ops, label layout, SVG |
| `js/pdf.js` | Vector PDF writer: fit, tiled 1:1, text pages, logo |
| `js/png.js` | PNG pHYs (dpi) chunk |
| `js/store.js` | Storage that never throws (memory fallback) |
| `js/profiles.js` | Data schema v2, sanitising, v1 migration, share-link encode/decode (pure) |
| `js/brand.js` | Name, tagline, URLs, logo geometry (shared by SVG and PDF) |
| `js/version.js` | `VERSION`; must match `sw.js` and `package.json` (unit test) |
| `js/app.js` | UI |

## Data (localStorage `bodice.v2`)
`{ v: 2, current, profiles: [{ id, name, m, den, removeSecondDart, done[], created, updated }], prefs: { paper, labels, grid, guides, installHint } }`.
On first run, `bodice.v1` + `bodice.done.v1` migrate into one profile. Every field is sanitised on load.

## Share link
`<base>?share=1&name=…&<field>=<inches>…&den=8|16&dart=0|1`. Base is the page URL, or the public site when framed (artifact). All 12 fields required, each 1–120 in.

## Security
CSP meta: `default-src 'self'`, no inline script or style attributes, `img-src 'self' data: blob:`, `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`. HTML built with `esc()` only.

## Offline and updates
`sw.js`: cache `bodice-<VERSION>`, network first. App shows a Reload toast on `controllerchange` when a worker already controlled the page, and checks for updates when it returns to the foreground.

## Quality gates
`npm run lint` (ESLint), `npm test` (node:test), `npm run e2e` (Playwright + axe-core, local static server). GitHub Actions runs all three; on the default branch it then pushes to `gh-pages`.
