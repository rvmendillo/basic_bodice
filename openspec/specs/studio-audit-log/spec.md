# studio-audit-log Specification

## Purpose

A permanent trail of everything that is done in the Studio: who did what, when, on which device, and what it was before and after. It cannot be edited in the app, and what goes missing shows.

## Requirements

### Requirement: Every action is logged with the change itself
The Studio SHALL write one log entry for each creation, change, deletion, voiding, archiving and return of a record, in the same transaction as the record. An entry SHALL hold the person and their role, the device, the time, the action, the record by its name at that moment, each changed field before and after, and the reason where one was given. A photo or document SHALL be logged only as changed. A change that cannot be logged SHALL NOT be made.
#### Scenario: A payment is corrected
- **WHEN** a payment of ₱5,000.00 is corrected to ₱6,000.00
- **THEN** the log has an entry with the person, the device, the time, and the amount before (₱5,000.00) and after (₱6,000.00)
#### Scenario: The device is full
- **WHEN** the browser cannot store the entry
- **THEN** the record is not changed either, and the app says why

### Requirement: Other actions are logged too
The Studio SHALL also log: a quotation made into a document, shared or marked as sent; an export; a backup saved or restored; a role given or changed; a device let in or taken out; and that a person opened the Studio, at most once an hour for each person and device.
#### Scenario: An export
- **WHEN** the payments are exported for the accountant
- **THEN** the log says who exported what, in which format, and when

### Requirement: Nobody edits the log
The app SHALL offer no way to change or delete an entry, to nobody. Entries SHALL be numbered for each device without gaps, and each SHALL carry the SHA-256 fingerprint of the one before it, so that a missing or changed entry shows.
#### Scenario: An entry is changed from outside
- **WHEN** an entry kept on GitHub is replaced by another one
- **THEN** the devices that have the original notice it, keep the original, and put it back on GitHub

### Requirement: Every device keeps the whole log
Each device in the Studio SHALL keep every entry of every device, sealed. It SHALL open only those of the scopes its role may read. What is missing on GitHub SHALL be put back: a device's own entries by that device, another's by a device whose role sees money.
#### Scenario: The files are deleted on GitHub
- **WHEN** the log's files are deleted from the repository
- **THEN** the next sync of the owner's device writes back all entries it has, and each other device its own

#### Scenario: A role without money
- **WHEN** a seamstress's device syncs
- **THEN** it keeps the entries about money sealed, and cannot open them

### Requirement: Entries from before a device joined
Entries a device wrote before it joined a Studio SHALL be sealed with the Studio's keys before they are sent for the first time. A device that comes back after its storage was cleared SHALL continue the numbering it had.
#### Scenario: A phone that worked alone joins
- **WHEN** a phone with 40 entries of its own joins the Studio
- **THEN** the Studio's other devices can read those 40 entries

### Requirement: The Audit log page
Owner and accounting SHALL have a page with the log, newest first, that can be filtered by person, kind of record, action and period, and searched. An entry SHALL open with its fields before and after in words and pesos, not in the program's terms. The page SHALL say whether the log is complete.
#### Scenario: Who deleted this?
- **WHEN** the owner filters by "Deleted"
- **THEN** the page lists each deletion with the person, the time and the record's name, and offers to bring it back

### Requirement: What was logged before
Entries that were logged before 1.56.0 SHALL be taken over with their time, person, device, action and record, and marked as logged without details. A change that arrives from a device with an earlier version SHALL be shown as a change without details.
#### Scenario: The first start of 1.56.0
- **WHEN** a device with a log from 1.54 starts 1.56.0
- **THEN** the page shows those actions too, each once

### Requirement: The log in backups and exports
A Studio backup SHALL hold the whole log, sealed as it is. Restoring SHALL add the entries that are missing, and never replace one. The export SHALL offer the log as a table and in "everything as JSON".
#### Scenario: A new phone
- **WHEN** a backup is restored on a new phone
- **THEN** the Audit log page shows the entries from before, and the restoring itself
