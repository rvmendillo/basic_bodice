# class-notes Specification

## Purpose

TBD - created by archiving change add-notes-session-unlock. Update Purpose after archive.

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
