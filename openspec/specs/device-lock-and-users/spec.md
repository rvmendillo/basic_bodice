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

### Requirement: One approval for the app and the organization
A registration request SHALL carry the device's Studio key inside its sealed part, so that its safety code covers it. On the organization's owner's device, approving SHALL ask for one choice: only its own backup, or a role. With a role the device SHALL be in the organization with that approval, a role that sees money included. One approved for its own backup only SHALL get a role later without comparing codes again. On any other device the page SHALL say that the owner gives roles.

#### Scenario: A new device with a role that sees money
- **WHEN** the owner compares the safety code, chooses Accounting staff and approves
- **THEN** the device opens the app with Face ID and has the Studio with its money, without asking a second time

#### Scenario: Only its own backup
- **WHEN** the owner approves a device with Only its own backup
- **THEN** it opens the app, and is in no organization until the owner gives it a role

#### Scenario: Nothing chosen
- **WHEN** the owner taps Approve without choosing
- **THEN** nothing is approved, and the app asks to choose first

#### Scenario: A request from an earlier version
- **WHEN** the request has no Studio key
- **THEN** the device is approved for the app as before, and asks to join later

#### Scenario: Changed on its way
- **WHEN** somebody puts another Studio key into the request
- **THEN** the safety codes differ
