# Proposal

## Why
Story 12.1. The first 3D view is slow, and its time limit in the tests is met by chance: on 2 January 2027 a push that changed only notes failed with 8,146 ms of 8,000. Its parts load one after another, and the body's file is downloaded twice.

## What Changes
- three.js, the person's files, the hair, the saved face and the draping worker load side by side.
- The body's file is downloaded once. The worker gets a copy from the page.
- The face's 52 expression shapes are prepared with the first expression.
- The time limit stays 8 s and now counts until the picture is drawn.

Constitution: IV (works on a phone, offline after the first load), II (tests), VI (the saved face stays on the phone as before).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `fitting-3d`: how the first view loads, and how long it may take.

## Impact
- `js/app.js`, `js/drapeworker.js`, `js/avatar.js`, `js/view3d.js`; `tests/perf/browser.mjs`.
- No file, format or saved data changes. The shaped body and the cloth are the same.
