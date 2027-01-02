---
title: 'One organization, online on every approved device'
type: feature
ticket: '11-9-one-organization-online'
created: '2027-01-02'
status: in-progress
baseline_revision: 'a0fc3a5de85d5c7b3cdc3908597510e73556710e'
route: 'oneshot'
route_source: 'pinned'
risk: 'high'
review: 'none'
review_source: 'pinned'
lenses_ran: []
review_loop_iteration: 0
context: ['openspec/changes/one-organization-online/specs/organization/spec.md', 'openspec/changes/one-organization-online/specs/device-lock-and-users/spec.md', 'openspec/changes/one-organization-online/specs/studio-atelier/spec.md', 'docs/studio/data.md', 'docs/security.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The owner asked to "make all data and profiles per devices approved autosync to github but encrypted", with separate copies "unless maybe theres an organization id that will allow online sync between roles and devices". Today there is one unnamed Studio for everybody, a new device needs two approvals, and most of a Dressmaker's profile stays on the phone it was made on. On 2 January the owner added, for two owners with different clients: "maybe merge everything first but add option to modify it like allow matching only. also allow creation of multiple organizations".

**Approach:** The Studio there is becomes the first organization, with an ID. A device in none keeps to itself. One approval with one safety code gives a device its place: only its own backup, or a role. Profiles sync too, without anything fitted to a face; each client can be left on this phone only. It syncs without opening the Studio. Whoever joins brings everything, only the clients both have, one by one, or nothing, and can change that later. Anyone can start further organizations, and a device can be in several, each with a room of its own.

</frozen-after-approval>

## Code Map

- `js/studio/link.js` -- `join`, `giveRole`, `takeOut`, `deviceState`: the list of devices; `word.js` signs it
- `js/studio/session.js` -- `once`, `adopt`, `S.sync`, `S.soon`: when and with what it syncs
- `js/studio/people.js` -- `linkUp`: a profile and its client kept the same
- `js/studio/devices-ui.js` -- `syncCells`, `studioDesk`; `js/app.js` -- `showRequest`, `#reg-approve`, `editStudioRole`, `studioCtx`
- `js/faceid.js` -- `makeRequest`, `openRequest`, `approveRequest`
- `js/profiles.js` -- `cleanProfile`: what a profile holds; `js/copies.js` -- what of it never leaves the phone

## Implementation Notes

## Verification

**Commands:**
- `node --test tests/studio-*.test.mjs tests/faceid.test.mjs` -- expected: all pass
- `E2E_PART=studiosync node tests/e2e/run.mjs`, `E2E_PART=organization node tests/e2e/run.mjs` -- expected: 0 failed
- `npm run check` -- expected: 100% of lines and functions of `js/`
