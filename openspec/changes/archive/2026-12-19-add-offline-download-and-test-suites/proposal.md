## Why
User requests: "is it possible to add everything downloadable in pwa and store as cache offline" and "add integration, end to end, and performance testing". Constitution: II (100% coverage, tests), IV (phone, offline).

## What Changes
- About › Offline: Download everything for offline (CAD engines and the notes file), with progress, the space used, and persistent storage asked for.
- The geometry libraries load with the first pattern instead of at startup.
- Test suites: integration (tests/integration), end to end on the published build and offline, performance budgets (tests/perf), all in CI.

## Impact
js/offline.js (new), js/app.js, index.html, css, sw.js, tests/integration, tests/perf, tests/e2e, package.json, CI, docs.
