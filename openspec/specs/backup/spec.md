# backup Specification

## Purpose

TBD - created by archiving change add-face-id-backups. Update Purpose after archive.

## Requirements

### Requirement: Automatic backups without a passphrase
While the app is unlocked with Face ID, the app SHALL keep automatic encrypted backups of the profiles on the device, openable with the same passkey's Face ID on any device.

#### Scenario: After a change
- **WHEN** the user changes a profile while unlocked with Face ID
- **THEN** a new encrypted backup SHALL be kept on the device, at most 10 per user

#### Scenario: Restore on another device
- **WHEN** a saved Face ID backup is restored on another device with the same passkey
- **THEN** Face ID SHALL open it without a passphrase
