# JSTS (vendored)

- Source: `jsts` 2.12.1 (EDL-1.0 OR EPL-1.0), the JavaScript port of the JTS Topology Suite: the OGC Simple Features
  geometry engine behind GIS tools (PostGIS's GEOS is its C++ port).
- Built with esbuild 0.25 from an entry exporting `GeometryFactory`, `Coordinate` and `IsValidOp`
  (`--bundle --format=esm --minify`).
- Used by `js/geometry.js` for OGC validity of each piece (closed ring, no self-intersection) and its area.
- SHA-256 pinned in `tests/profiles.test.mjs`. No `eval`, no network access.
