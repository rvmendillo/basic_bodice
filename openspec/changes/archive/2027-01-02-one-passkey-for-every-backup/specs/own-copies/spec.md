## ADDED Requirements

### Requirement: The passkey is all it takes
Backing up to GitHub, restoring and deleting SHALL need one face check with the passkey that opens the app: it SHALL give the backup's key and open the shared GitHub token. No new passkey SHALL be made, and no passphrase or token typed. The app SHALL say so where a backup is made, in About and in the Studio. Where the device's way in needs the authenticator code, the token SHALL be opened by the class notes or the lock screen only.

#### Scenario: In with the passphrase
- **WHEN** someone whose lock has Face ID opens the app with the passphrase and taps Back up to GitHub now
- **THEN** Face ID is asked for once, the backup goes, and the next ones go by themselves

#### Scenario: Waiting for Face ID
- **WHEN** someone came in with the passphrase and changes something
- **THEN** nothing is sent, and About says that the next backup waits for Face ID

#### Scenario: From the Studio
- **WHEN** the owner opens Studio › Settings › Save a backup
- **THEN** it says when the last backup on GitHub was made, and one tap makes another

#### Scenario: A lock without Face ID
- **WHEN** a person's lock has no passkey
- **THEN** About says that a backup on GitHub needs Face ID on an approved device

## MODIFIED Requirements

### Requirement: By itself, and little at a time
On an approved device whose person was recognised with Face ID since it was opened, and that has a GitHub token, a copy SHALL follow a change by itself, at most every ten minutes, and when the app goes to the background. Only what changed SHALL be sent. Without a connection, a token or Face ID it SHALL wait and SHALL not interrupt. What GitHub refuses SHALL be said in About.

#### Scenario: One payment
- **WHEN** one payment is recorded in a Studio with a thousand records
- **THEN** the next copy sends that payment, its log entry and the list, not the thousand records

#### Scenario: Cut short
- **WHEN** the connection breaks in the middle of the first copy
- **THEN** the next one goes on with what is not there yet

### Requirement: The person decides
About SHALL show whether backups go to GitHub by themselves, when the last one was made, and why one is not. It SHALL have a switch, Back up to GitHub now (also while the switch is off), and the deleting of all backups that this person's Face ID opens. Deleting SHALL ask first, turn the switch off, and leave everything on the devices.

#### Scenario: Deleted for good
- **WHEN** the person deletes their copies while one is being made
- **THEN** no branch of theirs is left afterwards
