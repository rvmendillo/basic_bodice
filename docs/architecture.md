# Architecture v1.9

A static ES-module PWA with no build step. Hosted on GitHub Pages (`gh-pages` branch) and as a Claude artifact. See [deploy](deploy.md).

| Module | Role |
|---|---|
| `js/calc.js` | Bodice formulas, fraction parsing and formatting, the measurement table, the Waist Dart Intake Chart, curves (pure). |
| `js/skirt.js` | Skirt block steps 1–12 and waist band WB1–WB3. Returns the same shape as `compute()`, so drawing, steps and exports reuse it (pure). |
| `js/draw.js` | Drawing ops tagged by step, label layout, seam-allowance offset, line lengths, For sale ops, SVG. |
| `js/pdf.js` | Vector PDF writer: fit, tiled 1:1, text pages, logo. |
| `js/png.js` | PNG pHYs (dpi) chunk. |
| `js/store.js` | Storage that never throws, with a memory fallback. |
| `js/profiles.js` | Data schema v2, cleaning, v1 migration, share-link encode and decode (pure). |
| `js/vault.js` | Class-notes vault: `sealNotes` and `openNotes`. Argon2id key (vendor/noble-hashes), AES-256-GCM with Web Crypto, base64 text (browser and Node). |
| `js/faceid.js` | Face ID: passkeys with the WebAuthn PRF extension. The PRF secret (HKDF-SHA-256) wraps the vault's 32-byte key with AES-GCM; entries `{ id, name, vault, iv, wrapped }` in localStorage `bodice.faceid.v1`. Several per device. |
| `js/md.js` | `parseMarkdown()`: the typed notes as a tree of blocks and inline runs (pure). The app builds the DOM from it with `textContent`, so no HTML is ever parsed. |
| `js/brand.js` | Name, tagline, URLs, logo geometry (shared by SVG and PDF). |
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
- `notes/notes.enc.json` is text:

  ```
  {"v":2,"kdf":{"name":"Argon2id","m":65536,"t":3,"p":1,"salt":B64},"iv":B64,"data":B64}
  ```

- The key: Argon2id (RFC 9106: 64 MiB, 3 passes, 1 lane), from `vendor/noble-hashes` (`@noble/hashes` 2.5.0, MIT, pure JS). A damaged file cannot ask for more than 256 MiB, 10 passes or 4 lanes. Files sealed with PBKDF2-SHA-256 (`"name":"PBKDF2","hash","iterations"`) still open.
  ```
  ```

- `data` (v2) is AES-256-GCM over `[4-byte header length][header JSON {items:[{name, caption, type, size}]}][the files' raw bytes]`, so the file itself shows no names, captions or count, and base64 is applied only once. Version 1 (base64 inside a JSON bundle) still opens.
- Items are `image/jpeg`, `image/png` or `image/webp` photos, or `text/markdown` typed notes. `data` is base64 of the bytes, or of the UTF-8 text.
- The app fetches the file only when the user unlocks. The service worker does not precache it.
- Decrypted photos exist only as `blob:` URLs, which are revoked when the sheet closes. The typed notes are drawn first, from `parseMarkdown()`, and removed on close too.
- `scripts/notes-vault.mjs` seals a folder of photos and `.md` notes with the passphrase in `NOTES_PASSPHRASE`. `--open` writes them back out, for re-keying.

## Security
- CSP meta:
  - `default-src 'self'`;
  - no inline script or style attributes;
  - `img-src 'self' data: blob:`;
  - `object-src 'none'`, `base-uri 'self'`, `form-action 'none'`.
- HTML is built only with `esc()`.
- The artifact copy leaves out the meta, because the host sets its own policy.

## Offline and updates
- `sw.js` uses cache `bodice-<VERSION>`: network first, with the cache as fallback; only complete 200 same-origin responses are cached.
- Offline, only a page load falls back to `index.html`. Any other request (a script, the notes) that is not in the cache fails, so the app can say it is offline instead of reading the page as data.
- When a new worker takes over a page that already had one, the app shows a Reload toast.
- It checks for updates when it returns to the foreground.

## Quality gates
- `npm run lint` (ESLint).
- `npm run coverage`: node:test unit tests and the Playwright + axe browser tests under c8, needing 100% of lines and functions for each `js/` file.
- GitHub Actions runs both. On the default branch it then pushes to `gh-pages`.

See [testing](testing.md).
