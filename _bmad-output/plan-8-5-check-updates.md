---
title: 'Check for updates button'
type: feature
ticket: '8-5-check-updates'
created: '2026-12-20'
status: draft
route: oneshot
risk: low
context: ['docs/stories/8-5-check-updates.md', 'openspec/changes/add-check-updates/specs/app-updates/spec.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent
**Traces:** Story 8.5 AC1–AC6; OpenSpec add-check-updates.
Add a "Check for updates" button in About that runs an update check on demand.

## Boundaries & Constraints
**Always:** the button works offline: every outcome shows a visible Reload button (`#update-reload`, calls `location.reload()`); never disable it for being offline; 100% lines/functions coverage; plain-English messages from the story; reuse the existing `controllerchange` toast.
**Never:** touch face files, `ios/`, `scripts/walkthrough.mjs`, styles; change `sw.js` caching.

## I/O Matrix
| ID | Scenario | Expected |
|----|----------|----------|
| AC3a | server version == VERSION | "You have the latest version (X)" + Reload button (refresh) |
| AC3b | server newer | "Version X is available" + Reload button |
| AC2 | reg.installing/waiting after update() | "Downloading the new version…" |
| AC4 | fetch fails/offline | "Offline: you have version X saved on this device." + Reload button (reload works from the SW cache) |
| AC5 | no service worker | "Reload the page to get the latest version." |

</frozen-after-approval>

## Code Map
- `index.html` About sheet: in the group with "Open the web app", add `<button class="cell cell-button" id="btn-check-updates">Check for updates</button>`, and after the group `<p class="muted small" id="update-status" aria-live="polite"></p>`.
- `js/app.js` `registerWorker` (~line 2025): store the registration in a module variable `swReg`. New `async function checkUpdates()`: disable the button; show "Checking…"; if there is no `swReg`, show the AC5 message. Otherwise `await swReg.update()`. If `swReg.installing || swReg.waiting`, show AC2. Otherwise `fetch('js/version.js', {cache:'no-store'})`, regex `VERSION\s*=\s*'([^']+)'`, then compare numerically by dotted parts against `VERSION` (from `js/version.js`). On catch, show AC4. Re-enable the button in `finally`. Wire it in `init`.
- `tests/e2e/run.mjs`: in the About section, click the button and expect the latest text. Set the context offline, click, expect the AC4 text and a visible Reload button, then set it back online. Cover the newer-version branch by routing `**/js/version.js` to a body with `9.9.9`, then unroute. Check that the AC5 branch is covered by the existing file/no-SW runs; if not, make the version comparison a small exported pure helper unit-tested in `tests/`.
- `docs/user-guide.md` (About: Check for updates); `CHANGELOG.md` 1.29.0 entry.

## Verification
- `npm run check` exit 0 and 100%.
