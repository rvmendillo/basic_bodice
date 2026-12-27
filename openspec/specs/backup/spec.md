# backup Specification

## Purpose

How a person's profiles and settings are backed up and restored: encrypted backups with a passphrase or Face ID, made automatically after changes and kept on the device or saved to Files.

## Requirements

### Requirement: Automatic backups without a passphrase
While the app is unlocked with Face ID, the app SHALL keep automatic encrypted backups of the profiles on the device, openable with the same passkey's Face ID on any device.

#### Scenario: After a change
- **WHEN** the user changes a profile while unlocked with Face ID
- **THEN** a new encrypted backup SHALL be kept on the device, at most 10 per user

#### Scenario: Restore on another device
- **WHEN** a saved Face ID backup is restored on another device with the same passkey
- **THEN** Face ID SHALL open it without a passphrase

### Requirement: Studio data in backups
Backups (manual and automatic) SHALL include the Studio's encrypted records, files and keys wrapped for this device, and restore them.
#### Scenario: Automatic backup
- **WHEN** an automatic Face ID backup runs
- **THEN** it contains the Studio records
