# Proposal

## Why
Story 10.14. The owner asked for updates that apply by themselves, on by default, for older versions too, and to be told only when there really is one. Looking into it showed that a phone opened within 10 minutes of a release kept old files under the new version's name, and nothing repaired that until the next release.

## What Changes
- The published build carries the start of every file's SHA-256. The service worker stores a file only when its bytes match, and installs a version whole or not at all.
- The app opens from the phone first, always in one version, online or offline.
- A new version waits, and starts by itself at a moment that loses nothing (the default). With the switch off, a Restart button is offered.
- About has an Updates group. Keeping everything downloaded (about 115 MB) is a separate switch, off by default.
- Only the app's own caches are ever deleted: all of the owner's Pages sites share one origin.

Constitution: IV (offline, both orientations), V (integrity of code: OWASP A08), II (tests), I (the approved devices list is never checked against a version, and is still only stored sealed).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `app-updates`: whole versions by hash, the automatic start and its moments, the offer, older versions; the on-demand check says what was found.
- `offline-downloads`: keeping everything downloaded is its own choice.

## Impact
- `sw.js`, `js/update.js` (new), `js/app.js`, `index.html`, `js/offline.js`, `scripts/build-pages.mjs`.
- No change to the origin, the vault, the users file, the lock or the device keys: an approved device stays approved.
- Versions before 1.54 update to this one by themselves: the new worker takes over at once over them.
