# FreeSewing core (vendored)

- Source: `@freesewing/core` 4.10.2 (MIT), https://freesewing.org, with its dependencies bezier-js 6.1.4,
  (MIT) and the parts of lodash it imports (MIT).
- Built with esbuild 0.25 from an entry that imports only the two classes the app uses, straight from the package
  sources (so FreeSewing's plugins are left out: 51 KB instead of 176 KB):
  `export { Point } from '@freesewing/core/src/point.mjs'; export { Path } from '@freesewing/core/src/path.mjs';`
  `npx esbuild entry.mjs --bundle --format=esm --minify --outfile=core.js`
- Used by `js/geometry.js` for exact Bézier lengths and path intersections. SHA-256 pinned in `tests/profiles.test.mjs`.
- No `eval` or `new Function`; no network access.
