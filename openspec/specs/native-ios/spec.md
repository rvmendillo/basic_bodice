# native-ios Specification

## Purpose

The native iOS app: drafting equal to the web engine, and the class notes opened with the app's own Face ID key, approved on the web like any device.

## Requirements

### Requirement: The native app joins as its own device
The native app SHALL make its own key, used only with Face ID, and SHALL ask to join with a registration request in the web app's format. An approved device SHALL approve it like any other device.

#### Scenario: Register and approve
- **WHEN** the native app's request code is approved on an approved device and published
- **THEN** the native app SHALL open the class notes with Face ID

### Requirement: Native notes stay private
The native app SHALL keep only the encrypted files on the iPhone, and SHALL keep the key to the notes in memory only, dropped when the app leaves the foreground.

#### Scenario: Approval removed
- **WHEN** the native app's entry is removed on the web and the app refreshes
- **THEN** the app SHALL say it is no longer approved and show no notes
