## ADDED Requirements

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
