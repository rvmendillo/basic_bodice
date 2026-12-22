## ADDED Requirements

### Requirement: Notes in separate sealed files
The class notes SHALL be published as a users file holding the ways in and separate sealed parts, so an approval changes only the users file.

#### Scenario: Approving a device
- **WHEN** a device is approved
- **THEN** only `notes/users.enc.json` SHALL change

#### Scenario: Voice on use
- **WHEN** a voiced page of the book is opened for the first time
- **THEN** the app SHALL fetch the voice part then, not at unlock

### Requirement: Notes organised by topic
The unlocked notes SHALL show a contents list, the typed notes, then the photos grouped by topic in course order.

#### Scenario: Contents entry
- **WHEN** the user taps a topic in the contents
- **THEN** that topic SHALL open and scroll into view
