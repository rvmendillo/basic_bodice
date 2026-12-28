# Proposal

## Why
Story 11.1. The owner asked to set each device's Studio role on the approved devices page, to have the GitHub token work across the app, for the missing QR approval, and for one list of clients in the Dressmaker and the Studio. Building the first showed that a role is only as good as the file it is written in: every approved device holds the same GitHub token, so any of them could write the Studio's list of devices. Reviewing the sync showed cases where a change could be lost.

## What Changes
- **Roles** are set in Approved devices › Edit, also before the device has opened the Studio. A role that sees money waits for the owner's tap with a safety code. A device taken out of the class notes leaves the Studio.
- **The list of devices is signed by the owner.** A list that is not the owner's word is not followed, and the owner's sync puts it right.
- **Nothing recorded is lost:** changes are kept in the order they were made, also when two devices work at the same moment, when an answer from GitHub is lost, when a role is taken back, or when the files are gone from GitHub.
- **A backup makes a new phone the owner**, also when keys were renewed after it was saved.
- **The shared GitHub token** works wherever it is needed once the app is unlocked.
- **QR approval:** codes large enough for a phone's camera on every screen that shows one, and a scanner (camera or a photo) on the approving device.
- **One list of clients on every device:** names and measurements travel both ways between the Dressmaker's profiles and the Studio.
- **The Studio render** says how far it is, and when it failed.

Constitution: V (approval, integrity), VII (business records: sealed, history kept, applied once), I (the users file still holds the token only as ciphertext), IV (offline, both orientations), II (tests).

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `studio-roles`: where roles are set, roles given beforehand, money roles by tap, renewed keys, the signed list.
- `studio-data`: how the sync keeps every change, what happens when files are gone or old, what a backup restores.
- `studio-atelier`: one list of clients.
- `class-notes-vault`: QR codes and the scanner; the shared token used across the app.

## Impact
- `js/studio/*` (new: `word.js`, `session.js`, `people.js`, `backup.js`), `js/app.js`, `js/faceid.js`, `js/studioui.js`, `js/qrscan.js` (new), `index.html`, `css/styles.css`.
- New vendored library: jsQR 1.4.0 (Apache-2.0), loaded when a code is scanned.
- `keys.json` on the `studio-data` branch gains fields. A Studio shared before 1.54 goes on as it is; its owner's first sync signs the list. A device still on 1.53 keeps its own data and joins in once updated.
- No change to the vault, users-file or lock formats, or to device keys.
