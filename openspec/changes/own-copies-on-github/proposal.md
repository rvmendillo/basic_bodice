# Proposal

## Why
Story 11.6. The owner asked to "make all data and profiles per devices approved autosync to github but encrypted", and chose a separate copy for each device, unless an organization ID joins them (1.58.0). Today only a Studio that is shared goes to GitHub. Profiles, and a Studio of one's own, are lost with the phone unless a backup was saved by hand.

## What Changes
- An approved device copies everything of the person who unlocked it with Face ID to the repository, by itself: profiles, settings, and the Studio as far as their role sees it, with its log and keys.
- Encrypted on the device, under a key that only that person's Face ID gives. Names of files and branches say nothing.
- After changes, at most every ten minutes, and when the app is left. Only what changed is sent. Kept: the newest copy and one for each of the last seven days that had one.
- Before the first copy the person reads what it is, once, and can say no. **About › Copies on GitHub** has the switch, when the last copy was made, Copy now, Restore from GitHub, and Delete my copies.
- A new or cleared phone with the same passkey is offered its copy, and has everything back. With the owner's copy it is the Studio's owner again.
- **BREAKING (a promise):** About said that what one types stays on the device. It now says that it leaves only encrypted, and what for.

Constitution: VI (never the 3D face or its photo; the numbers fitted to a face are left out too), VII (only sealed; the money key only to a role that has it), V (keys: HKDF from the passkey's secret, AES-256-GCM, no network but this repository), II (tests), IV (phone, offline).

## Capabilities

### New Capabilities
- `own-copies`: what goes, when, what is kept, who can open it, restoring and deleting.

### Modified Capabilities
- `backup`: which backup holds the Studio.
- `studio-data`: a phone that restores the owner's copy is the owner again.

## Impact
- New `js/copies.js` (making, finding and reading copies), `js/owncopy.js` (when, the notice, About), `js/studio/whole.js` (the Studio's part), `js/kv.js`; `js/backup.js` (the key), `js/profiles.js` (merging), `js/studio/session.js`, `sync.js`, `backup.js`, `js/app.js`, `index.html`.
- Branches `copy-<random>` in the repository, one for each device and passkey. GitHub's tests do not run on them.
- No change to any stored format. Files and automatic backups from before still open.
