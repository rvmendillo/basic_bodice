# Clipper2 (vendored)

- Source: `clipper2-ts` 3.0.1 (BSL-1.0), a TypeScript port of Angus Johnson's Clipper2, the polygon clipping and
  offsetting library used across CAD/CAM and 3D printing slicers.
- Built with esbuild 0.25 from `export { Clipper, ClipType, FillRule, JoinType, EndType } from 'clipper2-ts'`
  (`--bundle --format=esm --minify`).
- Used by `js/geometry.js` to re-derive each seam allowance independently and compare it with the app's own.
- SHA-256 pinned in `tests/profiles.test.mjs`. No `eval`, no network access.
