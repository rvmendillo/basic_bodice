# Story 9.4: See this device's ID; PIN and other unlock options for devices approved by request

Status: done

## Story
As a user, I want to see this device's ID in the app so I can check an approval is bound to it, and I want to add or change a PIN (and its options) on a device that was approved by a registration request, as I can for one approved directly.

## Acceptance Criteria
1. About › This device shows "This device's ID" (the `deviceKey().id`, read-only, copy button), and Class notes › Approved devices marks the entry bound to this device "(this device)". The ID is not secret: it identifies, it does not unlock.
2. The registration form ("New device? Register it") has the same unlock options as a direct approval: PIN (6+), "PIN optional (opens with or without it)", Face ID opens notes only / whole app. They are kept on the requesting device only.
3. On that device, after the approval is published and it opens the notes with Face ID, Edit on its own entry allows setting, changing or removing the PIN and the PIN-optional switch. The change re-wraps the key for this device only: the entry becomes a direct, device-bound entry (`dev` = this device's ID, key bound by `bound()`), never a synced one; the old `epk` wrap is removed. Options chosen at registration are applied the first time, with a note to download the updated vault and send it to be published, as for other changes.
4. Another device (even with the same synced passkey) can neither open nor edit the entry; Edit on another device keeps saying it must be done on that device.
5. Older approvals without a device ID (approved by request before 1.24.0, like Tintin's, or approved directly before 1.24.0) keep working. When such a device opens the notes with Face ID, the app offers "Update to this device's ID": one more Face ID check re-wraps its key bound to this device's ID (`dev` + `bound()`), keeping its PIN and options, and leaves the change pending to publish. The same action is in Edit for that entry, on that device only. After the update, the entry shows its device ID and no other device can use it.
6. Tests: unit for the conversion (made-up vault), e2e for the ID display, registering with a PIN, editing the PIN on the registered device, refusal on a second device. 100% coverage; BMAD adversarial and full review.
