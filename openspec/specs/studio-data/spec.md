# studio-data Specification

## Purpose

How the TDR Studio keeps its records: encrypted on each device, synced between approved devices without losing anything, backed up, restored and exported.

## Requirements

### Requirement: Structured encrypted records
The Studio SHALL keep each entity (client, measurement set, design, material, supplier, batch, labor activity, costing, quotation, order, production record, payment, expense, journal entry) as its own record. Each record has an id, a type, its fields, a version and timestamps. Records are encrypted with AES-256-GCM in IndexedDB, never as one document.
#### Scenario: A client is saved
- **WHEN** the owner saves a client
- **THEN** one encrypted client record is stored, with version 1 and an audit entry

### Requirement: Audit log and no silent loss
The Studio SHALL record each create, change, archive and restore in an append-only audit log (who, when, what). Deleting archives a record, and the archive can be undone. Records with financial or stock history are never removed.
#### Scenario: Accidental deletion
- **WHEN** a material with purchase batches is deleted
- **THEN** it is archived, its batches and history stay, and Undo brings it back

### Requirement: Sync between approved devices
The Studio SHALL sync through the repository's `studio-data` branch:
- each device writes only its own sealed change files, so pushes never conflict;
- records merge per field, last writer wins by a hybrid logical clock;
- stock movements and payments are events with unique ids, applied once;
- each change shows "Saved on this device" until it is synced, then "Synced";
- what is recorded before a role or a key changes is still sent.

#### Scenario: Offline edits on two devices
- **WHEN** the iPad and the iPhone each change a different field of a client offline, then reconnect
- **THEN** both changes are kept, and no record is lost or duplicated

#### Scenario: A payment entered twice
- **WHEN** the same payment event arrives from two syncs
- **THEN** it is counted once

#### Scenario: An answer that never came
- **WHEN** GitHub stored a file but its answer was lost
- **THEN** the next sync SHALL find that out and go on, without sending the change twice

#### Scenario: The same cloth used on two devices
- **WHEN** two devices offline each use cloth from the same batch, together more than it holds
- **THEN** both uses SHALL be kept, the pages SHALL still open, and the batch SHALL show what is left as none

#### Scenario: Closed right after a change
- **WHEN** the app is closed just after a change was saved
- **THEN** the change SHALL be sent the next time the Studio is opened

### Requirement: Backup, restore and export
The Studio SHALL make a full encrypted backup file, restore it into a test profile, and export each table as CSV and all data as JSON. A backup of a Studio that is shared SHALL let a new device be its owner again, also when keys were renewed after it was saved. The page SHALL say when the last backup was made.

#### Scenario: Backup and restore
- **WHEN** a backup is restored into a test profile
- **THEN** clients, materials, stock, costing and quotations are intact

#### Scenario: The only owner's phone is lost
- **WHEN** a new phone restores the owner's backup file and taps Sync now
- **THEN** it SHALL be an owner's device again, with every record, money included

#### Scenario: What is here and newer
- **WHEN** a backup is restored where a record is newer
- **THEN** the newer record SHALL stay

#### Scenario: A backup from before 1.54
- **WHEN** such a file is restored
- **THEN** its records SHALL come back, archived ones archived, and the device SHALL ask to join as before
