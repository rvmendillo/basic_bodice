# Proposal

## Why
Story 11.9. The owner asked for all data and profiles of the approved devices to sync to GitHub, encrypted, and to keep devices apart "unless maybe theres an organization id that will allow online sync between roles and devices". For two owners with different clients: "maybe merge everything first but add option to modify it like allow matching only. also allow creation of multiple organizations". Today there is one unnamed Studio for everybody, a new device needs two approvals, and most of a Dressmaker's profile stays on the phone it was made on.

## What Changes
- **An organization with an ID and a name.** The Studio there is becomes the first one. Anyone can start further ones; each has files, keys and records of its own, and a device can be in several and switch. A device in none keeps to itself.
- **One approval**, with one safety code: only its own backup, or a role in the organization.
- **Profiles sync** to owner, designer and pattern maker, without anything fitted to a face.
- **Choosing what comes along:** everything, only the clients both have, one by one, or nothing (kept apart); it can be changed later. The same client in both lists becomes one and belongs to both.
- **It syncs by itself** after unlocking, without opening the Studio.

Constitution: V (the request's own safety code covers the Studio key; no new secret), VI (nothing fitted to a face leaves the phone), VII (sealed, by role, only from and to approved devices; no device registers again), II (tests), IV (offline: it waits).

## Capabilities

### New Capabilities
- `organization`: the ID, who belongs to one, joining, starting one, leaving nothing behind in another.

### Modified Capabilities
- `studio-data`: what syncs, when, and on which branch.
- `studio-roles`: a role given with the approval.
- `studio-atelier`: one list of clients, now with their drafts.
- `device-lock-and-users`: one approval for the app and the organization.

## Impact
- `js/studio/link.js`, `word.js`, `sync.js`, `session.js`, `people.js`, `store.js`, `logsync.js`, `devices-ui.js`; `js/faceid.js`, `js/app.js`, `js/profiles.js`, `index.html`.
- New: `js/studio/org.js`, `js/studio/rooms.js`, `js/studio/joining.js`, `js/studio/whose.js`, `js/studio/org-ui.js`, `js/studio/self.js`, `js/drafts.js`. The workflows leave branches `org-*` alone.
- The users file, the lock, the passkeys, the device keys and the sealed files on GitHub keep their formats. Versions from 1.54 on go on beside it; what they do not know they set aside.
