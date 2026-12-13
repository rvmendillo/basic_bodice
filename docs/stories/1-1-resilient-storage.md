---
title: 'Resilient, versioned storage'
type: feature
status: done
---
## Intent
**Problem:** v1.0 kept one measurement set; blocked or corrupt storage could lose data; out-of-range typos (355) drafted absurd patterns.
**Approach:** `js/store.js` never throws (memory fallback); schema v2 in `js/profiles.js` with field-by-field sanitising and v1 migration; 1–120 in limit.
## Boundaries
**Always:** start with usable data. **Never:** delete v1 keys (harmless, allows rollback).
## Tasks & Acceptance
- [x] `js/store.js` -- read/write JSON with fallback
- [x] `js/profiles.js` -- `sanitize`, `migrateV1`, `defaultData`, limits
- [x] `js/app.js` -- load/save through profiles; prefs persist; field message for out-of-range
- Given blocked storage, the app starts and About says changes are not saved (e2e).
- Given v1 data, one profile with values, rounding, dart and checkmarks (unit + e2e).
## Review Triage Log
| Finding | Verdict | Action |
|---|---|---|
| Deleting the current profile called `save()` on a missing profile (TypeError) | high | patched: `switchProfile` saves only if current exists |
| Inline `style=` on progress bar would break under CSP | medium | patched: CSSOM |
## Verification
`npm test`, `npm run e2e`
