## ADDED Requirements

### Requirement: Keys that every browser keeps
A device's private keys (its Studio key, a backup's key on its way back, a render's one-time key) SHALL be kept so that Safari and Chrome both read them back after the app was closed: sealed under an AES key of this device that cannot be read out. A key kept the earlier way SHALL go on working where the browser reads it.

#### Scenario: Closed and opened in Safari
- **WHEN** a device joined the Studio, and the app is closed and opened again in Safari
- **THEN** it SHALL open its keys with the same key pair, and SHALL NOT ask to join again

#### Scenario: A render on its way
- **WHEN** photos were sent for a render, and the app is closed and opened again in Safari
- **THEN** the progress SHALL be shown, and the render SHALL open

#### Scenario: A key that is gone
- **WHEN** a kept key cannot be read back
- **THEN** the device SHALL make a new one and ask to join again (by itself when the owner gave it a role, else with one tap), and SHALL keep its records

### Requirement: The owner's phone comes back by itself
An owner's device that lost its key SHALL be the Studio's owner again at its next sync, by itself, only when all of these hold: the list was never signed and names this device as its owner; this phone was the owner's; it can open changes written in its name. It SHALL then sign the list and send everything it has again. Any other device SHALL ask to join.

#### Scenario: The key was lost before the list was signed
- **WHEN** such a phone syncs
- **THEN** it SHALL be the owner, the list SHALL be signed, and every record SHALL be on GitHub again

#### Scenario: A phone that cannot open the changes
- **WHEN** a device with the same name cannot open the changes written in that name
- **THEN** it SHALL ask to join, and the list SHALL stay as it is

#### Scenario: A signed list
- **WHEN** the list was signed, and its owner's key is gone
- **THEN** the device SHALL ask to join, and a backup file SHALL be the way to be the owner again
