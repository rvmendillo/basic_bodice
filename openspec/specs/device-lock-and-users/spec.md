# device-lock-and-users Specification

## Purpose
Locking the app at launch, users on one device, and backups.

## Requirements

### Requirement: Lock at launch
The system SHALL let each user on a device lock the whole app at launch with Face ID, Face ID plus a PIN, and/or a passphrase (at least one), keeping their profiles encrypted; or choose Notes only.

#### Scenario: Face ID and PIN only
- **WHEN** a user locks with Face ID and a PIN and no passphrase
- **THEN** launch asks for Face ID and the PIN; a wrong PIN is refused

#### Scenario: whole app
- **WHEN** a user chose Whole app
- **THEN** launch shows the profile screen, then their way in

### Requirement: Users
The system SHALL keep each user's profiles apart, encrypted under their own key, with a launch screen of profile tiles.

#### Scenario: switch user
- **WHEN** Switch user is tapped
- **THEN** the profile screen shows and nothing stays open

### Requirement: Backups
The system SHALL save and restore an encrypted backup of a user's profiles and settings, never the class notes.

#### Scenario: restore
- **WHEN** a backup and its passphrase are given
- **THEN** its profiles are added, or replace the current ones after a confirm

### Requirement: One approval per device
The system SHALL bind each Face ID approval made since 1.24.0 to the device's own non-extractable key, so a passkey synced by iCloud Keychain opens the notes only on the device that was approved, and SHALL refuse to approve the same device twice.

#### Scenario: Another device on the same Apple ID
- **WHEN** a device that has the synced passkey but no approval of its own tries Face ID
- **THEN** it is told to approve this device and nothing opens

### Requirement: A role per user
Each app user SHALL have a Studio role. The first user is owner/admin. Only an owner/admin can change roles, and the last owner/admin cannot be demoted.
#### Scenario: Last owner
- **WHEN** the only owner/admin tries to change their own role
- **THEN** the change is refused with a message
