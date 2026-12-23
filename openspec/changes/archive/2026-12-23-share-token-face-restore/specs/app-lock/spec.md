## MODIFIED Requirements

### Requirement: Restore after a data clear
An approval SHALL be restorable on the same device after its website data is cleared. An approval without a PIN SHALL be restored with Face ID alone, and one with a PIN with Face ID and the PIN. Only this app's entry of the passkey (Safari or the Home Screen app) SHALL be restored, and the move SHALL be published by itself when a token is kept or shared.

#### Scenario: Restore
- **WHEN** the user types the PIN and passes Face ID on the lock screen
- **THEN** the app SHALL open and the approval SHALL be bound to the new device key

#### Scenario: Restore with Face ID alone
- **WHEN** a browser's data was cleared, its approval has no PIN, and the user passes Face ID on the lock screen
- **THEN** the app SHALL open, the approval SHALL be bound to the new device key, and the users file SHALL be published with it

#### Scenario: The other app's entry
- **WHEN** the only entry of that passkey belongs to the other app on that device
- **THEN** the restore SHALL be refused and say to register this app as that device's other place

## ADDED Requirements

### Requirement: A restore copy without a PIN
After a Face ID unlock, the system SHALL give this device's entry a restore copy without a PIN when the entry has no PIN, no code server and no copy yet. The copy SHALL record the app the entry is on, and SHALL be published. A PIN set on the entry SHALL remove that copy.

#### Scenario: First unlock after the update
- **WHEN** an approved device without a PIN unlocks the app with Face ID and a token is kept or shared
- **THEN** its entry SHALL get the restore copy and the users file SHALL be published
