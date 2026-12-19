# FreeSewing core (vendored)

- Source: `@freesewing/core` 4.10.2 (MIT), https://freesewing.org, with its dependencies bezier-js 6.1.4,
  hooks 0.3.2 and lodash.get/set/unset/clonedeep (all MIT).
- Built with esbuild 0.25 from an entry of `export { Point, Path } from '@freesewing/core'`:
  `npx esbuild entry.mjs --bundle --format=esm --minify --outfile=core.js`
  (`@freesewing/plugin-transform@4.10.2` and `@freesewing/config@4.10.2` installed too: core-plugins imports them).
- Used by `js/geometry.js` for exact Bézier lengths and path intersections. SHA-256 pinned in `tests/profiles.test.mjs`.
- No `eval` or `new Function`; no network access.
