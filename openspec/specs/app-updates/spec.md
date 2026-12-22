# app-updates Specification

## Purpose

How a person checks for a newer version of the app and reloads into it, online or offline.

## Requirements

### Requirement: Check for updates on demand
The app SHALL offer a "Check for updates" button in About that reports whether a newer version exists.

#### Scenario: Up to date
- **WHEN** the user taps Check for updates and the server version equals the running version
- **THEN** the status SHALL read "You have the latest version" with the version
- **AND** Reload SHALL still be offered as a refresh

#### Scenario: Newer version
- **WHEN** the server version is newer or a new service worker installs
- **THEN** the status SHALL say so and offer Reload

#### Scenario: Offline
- **WHEN** the check fails
- **THEN** the status SHALL say the app is offline with the saved version
- **AND** Reload SHALL still be offered and SHALL reload the app from the device cache
