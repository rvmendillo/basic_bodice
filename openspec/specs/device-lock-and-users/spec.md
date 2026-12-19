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
