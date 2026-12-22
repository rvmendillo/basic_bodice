# Story 10.1: The whole app locked on approved devices; Who's sewing; Face ID alone; the existing passkey; one device, two places

Status: done

## Story
As the owner, I want an approved device to open the whole app only with its own Face ID (no passphrase needed), to pick who is sewing first, to reuse the passkey I already have instead of making new ones, and to have Safari and the Home Screen app count as one device.

## Acceptance Criteria
1. Once a device's approval is published, the app starts on "Who's sewing?": a tile per user on this device and per approved device in the notes (all of them, also ones that cannot open here). Another device's tile says "<Name>'s Face ID works only on <Name>'s device." and opens nothing.
2. This device's tile (or a notes-only user on it) locks the app with this device's Face ID alone; the device's data is sealed in the lock and the plain copy removed. An approved device's lock cannot be turned off in About.
3. Approving a device or registering one uses the passkey this site already has ("Use my existing passkey", on by default, remembered); with none chosen, the switch goes off and one more tap makes a new passkey. The same synced passkey can serve several devices: each entry keeps its own id (`cred` names the passkey) and its device binding.
4. A device's second place (Safari or the Home Screen app, which keep separate storage and device keys) joins it: "This is: Another app on <device>"; the approved list shows its places together; each place stays bound to its own device key.
5. A request-approved entry of this device may lock the app (Face ID only); a user locked with only a passphrase gains Face ID in the same approval.
6. Tests: unit (shared passkey, places, groups), e2e (tiles, other-device message, Face ID-only lock, kept lock, first start, no existing passkey); 100% lines and functions.
