## MODIFIED Requirements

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

## ADDED Requirements

### Requirement: A change that comes before its record
A change to a record that has not arrived on this device yet (a sync cut short, or a file this device cannot open) SHALL be kept, and SHALL show with the record once that has arrived. Until then no screen SHALL show it, and no screen SHALL stop working because of it.

#### Scenario: The order comes after its new stage
- **WHEN** a sync brings a change to an order's stage, and is cut short before the order itself
- **THEN** the lists show the orders that are there, and after the next sync the order is listed at its new stage
