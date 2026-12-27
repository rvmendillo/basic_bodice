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
- each device pushes only its own sealed change files, so pushes never conflict;
- records merge per field, last writer wins by a hybrid logical clock;
- stock movements and payments are events with unique ids, applied once;
- each change shows "Saved on this device" until it is synced, then "Synced".
#### Scenario: Offline edits on two devices
- **WHEN** the iPad and the iPhone each change a different field of a client offline, then reconnect
- **THEN** both changes are kept, and no record is lost or duplicated

#### Scenario: A payment entered twice
- **WHEN** the same payment event arrives from two syncs
- **THEN** it is counted once

### Requirement: Backup, restore and export
The Studio SHALL make a full encrypted backup file, restore it into a test profile, and export each table as CSV and all data as JSON. The automatic Face ID backups include the Studio data.
#### Scenario: Backup and restore
- **WHEN** a backup is restored into a test profile
- **THEN** clients, materials, stock, costing and quotations are intact
