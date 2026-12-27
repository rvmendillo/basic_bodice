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

### Requirement: Approvals update, names stay unique
Approving a device again SHALL update its entry in place, and no two devices, keys or tags SHALL share a name.

#### Scenario: Approved again
- **WHEN** an approved device is approved again
- **THEN** its entry SHALL be updated and no second entry added

### Requirement: A restore copy without a PIN
After a Face ID unlock, the system SHALL give this device's entry a restore copy without a PIN when the entry has no PIN, no code server and no copy yet. The copy SHALL record the app the entry is on, and SHALL be published. A PIN set on the entry SHALL remove that copy.

#### Scenario: First unlock after the update
- **WHEN** an approved device without a PIN unlocks the app with Face ID and a token is kept or shared
- **THEN** its entry SHALL get the restore copy and the users file SHALL be published

### Requirement: The authenticator code on the lock screen
When this device's way in needs the authenticator code, the lock screen SHALL ask for it with Face ID and SHALL check it before the app opens. The class notes SHALL NOT ask for it again in that session.

#### Scenario: Code needed
- **WHEN** this device's way in has its code switched on and the lock screen opens
- **THEN** it SHALL show the Authenticator code field, and Face ID SHALL NOT be asked while the field is empty

#### Scenario: A wrong code
- **WHEN** Face ID passes with a wrong code
- **THEN** the app SHALL stay locked and say "Wrong authenticator code."

#### Scenario: The right code
- **WHEN** Face ID passes with the right code
- **THEN** the app SHALL open, and the notes opened with that face check SHALL NOT ask for the code again

#### Scenario: Restore after a data clear
- **WHEN** an approval that needs the code is restored with Face ID
- **THEN** the code SHALL be asked, and nothing SHALL be restored without the right code

### Requirement: The lock screen is drawn first
The web app SHALL draw its lock screen from the page itself, before any of its code runs, and SHALL remove it only once the app has found that no lock applies on this device or a user has unlocked.

#### Scenario: Opening the app
- **WHEN** the page first paints
- **THEN** only the lock screen SHALL show, and none of the app's screens

### Requirement: Measured scores
The web app's built site SHALL score 100 in Lighthouse Best Practices, Accessibility and SEO, in both mobile and desktop modes, and at least 95 in Performance, checked in CI.

#### Scenario: CI
- **WHEN** CI builds the site
- **THEN** Lighthouse SHALL run in every category, mobile and desktop, and a score below its floor SHALL fail the build
