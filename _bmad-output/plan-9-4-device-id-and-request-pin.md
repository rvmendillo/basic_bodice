---
title: 'Device ID shown; PIN and options for devices approved by request'
type: feature
ticket: '9-4-device-id-and-request-pin'
created: '2026-12-21'
status: draft
route: full
risk: high
context: ['docs/stories/9-4-device-id-and-request-pin.md', '.specify/memory/constitution.md', 'docs/security.md', 'js/faceid.js', 'js/devicekey.js', 'js/vault.js']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent
**Traces:** Story 9.4 AC1–AC5.
- Show this device's ID.
- Let a device approved by request set its own PIN and options, staying bound to that device.

## Boundaries & Constraints
**Always:**
- Keys never leave the device.
- The converted entry carries `dev` and uses `bound()`.
- Changes to the notes stay pending until published (the existing flow).
- 100% lines and functions.

**Never:**
- Weaken binding: no synced, unbound entries are created.
- Never show or log keys.
- Touch the drape, styles, face, comic or `ios/`.

</frozen-after-approval>

## Code Map
- `js/devicekey.js`: `deviceKey()` gives `{ id }`.
- `index.html`: About › This device group gets a row with the ID and a Copy button.
- `js/faceid.js`:
  - `registerDevice` and `regUnwrap` (request entries with `epk`).
  - `bound(prf, entry)` joins in the device key.
  - `wrapFields` and `rewrapEntry`.
  - Add `convertRequestEntry(entry, key, opts)`: a face check with `entry.id`, then `bound(prf, { dev: here.id, name })`, then `wrapFields(..., opts)`. It returns `{ id, dev, iv, wrapped, pin?, alt? }`. It must run on the device whose REG_KEY record holds `entry.id`; otherwise it throws `ELSEWHERE`.
- `js/vault.js` `changeVault`: today `rewrap` keeps the other fields. Add a `convert: { id, dev, iv, wrapped, pin?, alt? }` change that drops `epk`, sets `dev` and replaces the wrap.
- `js/app.js`:
  - `#reg-form` gets the PIN, PIN-optional and opens fields, saved in REG_KEY next to the sealed key.
  - After a Face ID unlock through a request entry that has pending options, call `convertRequestEntry` and change the notes, with the pending note.
  - The edit panel (~1840) allows the PIN for an `epk` entry when it is this device's own (its REG_KEY record exists). Saving converts it.
  - The approved-devices list marks "(this device)".
- Upgrade of unbound entries (AC5): for an entry without `dev` that opens on this device (an `epk` entry with its REG_KEY record, or a pre-1.24 direct entry), show "Update to this device's ID" after unlock and in Edit. It uses the same `convertRequestEntry` path (for a direct entry: face check, then `bound(prf, { dev })`, then `wrapFields`), keeping the PIN and `alt` (the PIN must be typed again to re-wrap a PIN entry; say so).
- Tests: `tests/faceid.test.mjs` (or a new file) for the conversion with the WebCrypto stubs the existing tests use; e2e in `tests/e2e/run.mjs` next to the registration tests (it uses `__bodice.asDevice(...)` for the second device).
- Docs: `docs/security.md`, `docs/user-guide.md`, CHANGELOG (1.33.0), the version in 4 places.

## Verification
- `npm run check`: exit 0, 100%.

## Review Triage Log

Review: bmad-code-review lenses (blind-hunter, edge-case-hunter, verification-gap, intent-alignment), constitution, OWASP (A01 access control, A04 insecure design).

| # | Finding | Severity | Decision |
|---|---|---|---|
| 1 | "PIN optional" on a passkey entry with no device ID (`bindable`) called `altFor`, adding an `alt` wrap not bound to a device: a synced passkey on any device could open the notes without the PIN. | High (security) | Fixed. The toggle stays enabled. On the entry's own device it says "Update <name> to this device's ID first, then make its PIN optional."; elsewhere "This can only be done on <name>'s device." No change is made. e2e covers it. |
| 2 | The registration options were converted and queued again on every Face ID unlock while the vault was unpublished (new wrap, new "Download" each time). | Medium | Fixed. `markQueued(id)` sets `queued` on the REG_KEY record once the conversion is in the notes; `unlockWithFaceId` then skips the conversion. Unit test covers it. "Update to this device's ID" stays available if the download is lost. |
| 3 | Reading `REG_KEY[id].pend` before `regUnwrap` threw a TypeError (blank message) when the registration key was missing. | Low | Fixed: `regUnwrap` first, so its "registered on another device" message shows. Found by e2e. |
