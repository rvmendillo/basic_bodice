# app-updates Specification

## Purpose

How a person checks for a newer version of the app and reloads into it, online or offline.

## Requirements

### Requirement: Check for updates on demand
The app SHALL offer a "Check for updates" button in About › Updates that reports whether a newer version exists. When one waits, it SHALL offer to restart into it.

#### Scenario: Up to date
- **WHEN** the user taps Check for updates and the server version equals the running version
- **THEN** the status SHALL say that this is the latest version, with its number

#### Scenario: Newer version
- **WHEN** the server version is newer or a new service worker installs
- **THEN** the status SHALL say that it is downloading, or ready, and Restart now into the new version SHALL be offered once it is ready

#### Scenario: Offline
- **WHEN** the check fails
- **THEN** the status SHALL say the app is offline with the saved version

### Requirement: One whole version at a time
The app SHALL store a version only when every file of it matches the hashes that version was published with, and SHALL otherwise keep the version in use. It SHALL open from the device first, in one version, online or offline, and SHALL never mix code of two versions.

#### Scenario: Opened within minutes of a release
- **WHEN** the browser or the host still serves an older copy of a file
- **THEN** the file SHALL be fetched again past that copy, and the version SHALL NOT be stored until it matches

#### Scenario: The download is cut off
- **WHEN** a file cannot be fetched while a version is being stored
- **THEN** the version in use SHALL stay, and the download SHALL be tried again later

#### Scenario: Another site on the same address
- **WHEN** a new version starts and old ones are cleared
- **THEN** only this app's own stored files SHALL be deleted

### Requirement: A new version starts by itself, and loses nothing
With Update automatically on, which is the default, a downloaded version SHALL start by itself just after opening, on the lock screen, back after a minute away, or after ten minutes untouched. It SHALL NOT start while a sheet or the class notes are open, a form is half typed, a registration request is shown, or something is being published, synced or downloaded. It SHALL start by itself at most once a session for a version.

#### Scenario: A form is half typed
- **WHEN** a new version is ready and a form has something typed in it that is not saved
- **THEN** the app SHALL NOT restart until it is saved or cleared

#### Scenario: A person with a lock
- **WHEN** a new version is ready after a person unlocked the app
- **THEN** it SHALL start when the app is locked again or left alone, so that they are not asked to unlock twice

#### Scenario: A slow phone
- **WHEN** the running version is still busy, for example opening, when the new one is to start
- **THEN** the restart SHALL wait until the new version has taken over, and SHALL NOT open the old one again

#### Scenario: Switched off
- **WHEN** Update automatically is off and a new version is ready
- **THEN** the app SHALL offer Restart, and SHALL NOT restart by itself

### Requirement: No notice without an update
The app SHALL say that a version is ready, or that it was updated, only when the version number differs from the running one.

#### Scenario: The same version published again
- **WHEN** the site was published again with the same version number
- **THEN** nothing SHALL be said, and the new files SHALL be used from the next restart

### Requirement: Older versions arrive too
A device on any earlier version SHALL get the newest version by opening the app while online, with its approvals, keys and saved work unchanged.

#### Scenario: From a version before 1.54
- **WHEN** a device with an earlier version opens the app online
- **THEN** the new version SHALL be stored whole and SHALL be the one that opens next, also offline
