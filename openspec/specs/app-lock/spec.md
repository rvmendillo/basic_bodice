# app-lock Specification

## Purpose

TBD - created by archiving change add-locked-app-whos-sewing. Update Purpose after archive.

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
