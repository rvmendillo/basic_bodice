# class-notes Specification

## Purpose

How the class notes are opened, read and kept: the app lock opens them for the session, they are published as separate sealed files, and their voices stay compact.

## Requirements

### Requirement: App lock opens the class notes
The class notes SHALL open without another authentication for a user who unlocked the app at the lock screen, for the rest of that app session, and SHALL ask every time for a user without an app lock.

#### Scenario: Locked user opens notes again
- **WHEN** a locked user unlocked the app and opens the notes a second time
- **THEN** the notes SHALL open without asking

#### Scenario: Open user
- **WHEN** a user without an app lock opens the notes
- **THEN** the notes SHALL ask for authentication each time

### Requirement: Compact voices
The sealed voices SHALL be Opus at 16 kbps mono in MP4.

#### Scenario: Unsupported device
- **WHEN** the browser cannot play Opus in MP4 and the user taps Play
- **THEN** the app SHALL say the device can't play the voice and needs iOS 17 or later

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
