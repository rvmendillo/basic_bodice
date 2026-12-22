# app-lock Specification

## Purpose

How the app locks on a device: approved devices lock the whole app (Who's sewing, then Face ID or a passphrase), an unregistered device opens only to register once devices are approved, and existing passkeys are reused.

## Requirements

### Requirement: Approved devices lock the whole app
An approved device SHALL start on the lock screen, and its own Face ID SHALL be enough to open the whole app.

#### Scenario: Another device's tile
- **WHEN** the user taps the tile of an approved device bound to another device
- **THEN** the lock screen SHALL say that its Face ID works only on that device and SHALL open nothing

#### Scenario: First start after approval
- **WHEN** this device's approval is published and the app starts with no user on it
- **THEN** this device's Face ID SHALL create a user locked with Face ID alone

### Requirement: Reuse the existing passkey
Approving or registering a device SHALL use a passkey the site already has when the user chooses to, and SHALL make a new one only after none was chosen.

#### Scenario: None chosen
- **WHEN** no existing passkey is chosen
- **THEN** the app SHALL say so and the next tap SHALL make a new passkey

### Requirement: Locked on every unregistered device
Once the users file lists approved devices, the app SHALL open on an unregistered device only to register it.

#### Scenario: A new browser
- **WHEN** a browser that is not registered opens the app
- **THEN** it SHALL show Register this device and nothing else of the app

### Requirement: Restore after a data clear
An approval with a PIN SHALL be restorable on the same device with Face ID and the PIN after its website data is cleared.

#### Scenario: Restore
- **WHEN** the user types the PIN and passes Face ID on the lock screen
- **THEN** the app SHALL open and the approval SHALL be bound to the new device key

### Requirement: Approvals update, names stay unique
Approving a device again SHALL update its entry in place, and no two devices, keys or tags SHALL share a name.

#### Scenario: Approved again
- **WHEN** an approved device is approved again
- **THEN** its entry SHALL be updated and no second entry added
