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
The Studio SHALL make a full encrypted backup file and restore it into a test profile. A backup of a Studio that is shared SHALL let a new device be its owner again, also when keys were renewed after it was saved. The page SHALL say when the last backup was made. Each table SHALL be exported as CSV, all of them together in one .zip, and all data as JSON; the app SHALL say that these files are not encrypted. A role without money gets no table with money.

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

#### Scenario: Everything as tables
- **WHEN** the owner saves all tables
- **THEN** one .zip holds a CSV for each table that has something in it, with exact amounts

### Requirement: Keys that every browser keeps
A device's private keys (its Studio key, a backup's key on its way back, a render's one-time key) SHALL be kept so that Safari and Chrome both read them back after the app was closed: sealed under an AES key of this device that cannot be read out. A key kept the earlier way SHALL go on working where the browser reads it.

#### Scenario: Closed and opened in Safari
- **WHEN** a device joined the Studio, and the app is closed and opened again in Safari
- **THEN** it SHALL open its keys with the same key pair, and SHALL NOT ask to join again

#### Scenario: A render on its way
- **WHEN** photos were sent for a render, and the app is closed and opened again in Safari
- **THEN** the progress SHALL be shown, and the render SHALL open

#### Scenario: A key that is gone
- **WHEN** a kept key cannot be read back
- **THEN** the device SHALL make a new one and ask to join again (by itself when the owner gave it a role, else with one tap), and SHALL keep its records

### Requirement: The owner's phone comes back by itself
An owner's device that lost its key SHALL be the Studio's owner again at its next sync, by itself, only when all of these hold: the list was never signed and names this device as its owner; this phone was the owner's; it can open changes written in its name. It SHALL then sign the list and send everything it has again. Any other device SHALL ask to join.

#### Scenario: The key was lost before the list was signed
- **WHEN** such a phone syncs
- **THEN** it SHALL be the owner, the list SHALL be signed, and every record SHALL be on GitHub again

#### Scenario: A phone that cannot open the changes
- **WHEN** a device with the same name cannot open the changes written in that name
- **THEN** it SHALL ask to join, and the list SHALL stay as it is

#### Scenario: A signed list
- **WHEN** the list was signed, and its owner's key is gone
- **THEN** the device SHALL ask to join, and a backup file SHALL be the way to be the owner again

### Requirement: A change that comes before its record
A change to a record that has not arrived on this device yet (a sync cut short, or a file this device cannot open) SHALL be kept, and SHALL show with the record once that has arrived. Until then no screen SHALL show it, and no screen SHALL stop working because of it.

#### Scenario: The order comes after its new stage
- **WHEN** a sync brings a change to an order's stage, and is cut short before the order itself
- **THEN** the lists show the orders that are there, and after the next sync the order is listed at its new stage
