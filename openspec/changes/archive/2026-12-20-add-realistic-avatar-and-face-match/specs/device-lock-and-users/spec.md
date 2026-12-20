## ADDED Requirements

### Requirement: One approval per device
The system SHALL bind each Face ID approval made since 1.24.0 to the device's own non-extractable key, so a passkey synced by iCloud Keychain opens the notes only on the device that was approved, and SHALL refuse to approve the same device twice.

#### Scenario: Another device on the same Apple ID
- **WHEN** a device that has the synced passkey but no approval of its own tries Face ID
- **THEN** it is told to approve this device and nothing opens
