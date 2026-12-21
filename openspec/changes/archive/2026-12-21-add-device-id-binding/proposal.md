## Why
Story 9.4. Users want to see this device's ID, and set a PIN and unlock options on a device approved by a registration request, as for one approved directly. Older approvals without a device ID (approved by request before 1.24.0, or approved directly before 1.24.0) should be bindable to their own device. Constitution: II (privacy: keys never leave the device), III (tested, 100%), V (one change at a time, published as a file).

## What Changes
- About › This device shows "This device's ID" (public, read-only, Copy). Approved devices marks "(this device)".
- The registration form has PIN, "PIN optional" and "Face ID opens the whole app"; the options are sealed on the requesting device with its Face ID secret and applied on the first Face ID unlock after approval.
- A request-approved entry (epk) or an entry with no device ID becomes a direct entry bound to this device (`dev` + `bound()`), with a new wrap and the optional PIN; the epk wrap is dropped. Vault change `convert`.
- "Update to this device's ID" (list and Edit) and PIN edits on such entries are visible on every device; on any other device they refuse with "This can only be done on <name>'s device." and change nothing.
- Fix: the book and comic voices no longer pre-check `canPlayType` (iOS Safari answers "" for Opus in MP4 and still plays it); the "can't play" message shows only when play() or the element reports an unsupported format.

## Impact
js/faceid.js, js/vault.js, js/app.js, js/ebook.js, index.html, tests, docs/security.md, docs/user-guide.md, CHANGELOG (1.33.0).
