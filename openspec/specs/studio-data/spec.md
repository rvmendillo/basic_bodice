# studio-data Specification

## Purpose

How the TDR Studio keeps its records: encrypted on each device, synced between approved devices without losing anything, backed up, restored and exported.

## Requirements

### Requirement: Structured encrypted records
The Studio SHALL keep each entity (client, measurement set, design, material, supplier, batch, labor activity, costing, quotation, order, production record, payment, expense, journal entry) as its own record. Each record has an id, a type, its fields, a version and timestamps. Records are encrypted with AES-256-GCM in IndexedDB, never as one document.
#### Scenario: A client is saved
- **WHEN** the owner saves a client
- **THEN** one encrypted client record is stored, with version 1 and an audit entry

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

### Requirement: Delete, and bring back
Whoever may change a record SHALL be able to delete it. A deleted record SHALL leave every list, total, stock figure, statement and export at once, on every device. It SHALL stay sealed in the store with who deleted it, when and why, so that it can be brought back as it was: at once with Undo, and later from the Audit log.
#### Scenario: Deleted and brought back
- **WHEN** an expense is deleted and then brought back
- **THEN** the lists, the totals and the books are exactly as before it was deleted

#### Scenario: A device with an earlier version
- **WHEN** a record is deleted here and another device still runs 1.55
- **THEN** it counts for nothing there either, as an archived record; a list of that version that also has cancelled records (payments, expenses, stock) shows it as cancelled

#### Scenario: A number is given once
- **WHEN** a quotation or one of its versions is deleted, and another one is made
- **THEN** the new one has the next number, not the number of the deleted one

### Requirement: What belongs to a record
Before a record is deleted that others belong to, the app SHALL name them with their number. What makes no sense without it SHALL go with it; what may stay SHALL go only when the person says so. All of them SHALL come back together. A deletion that would leave the stock impossible SHALL be refused, naming what stands in the way.
#### Scenario: An order with payments
- **WHEN** an order with two payments and three hours of labor is deleted
- **THEN** the app names them before, all of them leave the lists and the books, and bringing the order back brings all of them back

#### Scenario: One version of a quotation
- **WHEN** a later version of a quotation is deleted, and no order was made from it
- **THEN** the other versions stay, and the page shows the newest of them

#### Scenario: Fabric that was already used
- **WHEN** a purchase is deleted whose fabric an order has used
- **THEN** the app names that order and deletes nothing, until the use was deleted or voided

### Requirement: The owner back from their copy
A phone that restores the copy of the Studio's owner (capability own-copies) SHALL be the owner again at its next sync, also when the Studio's keys were renewed since. The key for that SHALL lie only inside the encrypted copy. An owner's device that was taken out of the Studio SHALL leave no copy that can do this.

#### Scenario: The owner's phone is lost
- **WHEN** the owner restores their copy on a new approved phone and syncs
- **THEN** that phone is the Studio's owner, with every record, and the others keep working

#### Scenario: A copy of a phone that was taken out
- **WHEN** a copy is restored from an owner's phone that was taken out of the Studio afterwards
- **THEN** it gives no place in the Studio: the device asks to join

### Requirement: What opens the Studio's backup file
The Studio's backup file SHALL open with the Face ID passkey of the person who saved it, with a passphrase of 10 or more characters, or with either. Someone whose lock has Face ID SHALL need no passphrase. The page SHALL say what opens the file before it is saved. A file that only a passkey opens SHALL be refused by versions that do not know it with the words that the app needs an update.

#### Scenario: Saved and restored with Face ID
- **WHEN** the owner saves a backup without typing anything, and restores it on a new phone with the same passkey
- **THEN** Face ID opens it, and the phone is the Studio's owner again after Sync now

#### Scenario: A passphrase as well
- **WHEN** a passphrase was typed too
- **THEN** the file opens with either, also where that passkey is not

#### Scenario: Another passkey
- **WHEN** a file is opened with another passkey, or with a passphrase it does not have
- **THEN** it is refused, and the reason is said

### Requirement: It syncs without opening the Studio
A device in an organization SHALL sync after the app is opened or unlocked, when it comes back to the screen or online, and shortly after a change, whether the Studio, the Dressmaker or the Designer is open. It SHALL NOT delay the first screen. Without a connection it SHALL wait. A device that was given a place while it was away SHALL take it by itself.

#### Scenario: Only the Dressmaker is open
- **WHEN** a client is measured in the Dressmaker and the Studio is not opened
- **THEN** the other devices have the new measurements after their next sync

#### Scenario: Approved meanwhile
- **WHEN** a device with nothing of its own was approved with a role, and its app is opened
- **THEN** the organization's clients appear in its Dressmaker without a tap in the Studio

#### Scenario: Several organizations on one device
- **WHEN** the app stays open
- **THEN** the open organization syncs as before, and the others at least once an hour

### Requirement: A branch for each organization
The first organization SHALL stay on the branch `studio-data`. Each further one SHALL have a branch of its own, named by its ID. Everything in them SHALL be sealed as before, and a push to one SHALL start no build.

#### Scenario: Two organizations
- **WHEN** both sync at the same time
- **THEN** each writes only to its own branch
