# own-copies Specification

## Purpose

Each person's own encrypted copy of everything they have on an approved device, kept on GitHub by itself, so that a lost or cleared phone costs nothing. Nobody else can read it.

## Requirements

### Requirement: Told before anything leaves
Before the first copy is sent, the app SHALL say once, in plain words, what goes to GitHub, that it is encrypted on the device, who can open it, that the repository is public, and what never goes. The person SHALL be able to say no there. Until they answered, nothing SHALL be sent.
#### Scenario: Closed without an answer
- **WHEN** the notice is closed without choosing
- **THEN** nothing is sent, and it is shown again another time

### Requirement: Everything of the person, and only theirs
A copy SHALL hold the person's profiles, their settings, and the Studio's records, photos, log and keys as far as their role sees them. It SHALL NOT hold the 3D face, its photo or the numbers fitted to it, the app lock, passkeys, the device's own keys or the GitHub token.
#### Scenario: A seamstress's copy
- **WHEN** a person whose role sees no money is copied
- **THEN** no money record, no entry about one and no money key is in it

### Requirement: Encrypted for one person
A copy SHALL be encrypted on the device with AES-256-GCM under a key that comes from that person's Face ID passkey and cannot be read out. The names of its files and of its branch SHALL say nothing about the person, the device or the contents.
#### Scenario: Somebody downloads it
- **WHEN** anyone downloads the branch from the public repository
- **THEN** they find encrypted files with random names, and no name, number, owner or kind of record

### Requirement: By itself, and little at a time
On an approved device that was unlocked with Face ID and has a GitHub token, a copy SHALL follow a change by itself, at most every ten minutes, and when the app goes to the background. Only what changed SHALL be sent. Without a connection, a token or an unlock it SHALL wait and SHALL say nothing. What GitHub refuses SHALL be said in About.
#### Scenario: One payment
- **WHEN** one payment is recorded in a Studio with a thousand records
- **THEN** the next copy sends that payment, its log entry and the list, not the thousand records

#### Scenario: Cut short
- **WHEN** the connection breaks in the middle of the first copy
- **THEN** the next one goes on with what is not there yet

### Requirement: Eight copies, no history
The newest copy SHALL be kept, and one for each of the last seven days that had one. Older ones SHALL be in no branch and no history. When a device's branch was changed or deleted by someone else, the device SHALL send everything again.
#### Scenario: A mistake from Tuesday
- **WHEN** the person restores on Friday
- **THEN** they can choose the copy as it was at the end of Monday

### Requirement: Restore from GitHub
With the same passkey, a person SHALL find their copies on any approved device, each with its device, its time and what is in it, and SHALL be able to put one back. What is newer on the device SHALL stay, nothing SHALL be deleted, and nothing SHALL be there twice. A new or cleared device SHALL be offered the newest one by itself.
#### Scenario: The phone was cleared
- **WHEN** the owner unlocks a cleared phone with the same passkey and restores the copy offered
- **THEN** every profile, the Studio with its money and its log are back, and each client still has their one profile

#### Scenario: No copy opens
- **WHEN** no copy opens with the passkey that was used
- **THEN** the app says so, and offers to look with another passkey

### Requirement: The person decides
About SHALL show whether copies are on, when the last one was made, and why one is not. It SHALL have a switch, Copy now, and the deleting of all copies that this person's Face ID opens. Deleting SHALL ask first, turn copies off, and leave everything on the devices.
#### Scenario: Deleted for good
- **WHEN** the person deletes their copies while one is being made
- **THEN** no branch of theirs is left afterwards
