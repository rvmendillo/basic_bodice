## MODIFIED Requirements

### Requirement: A publisher's own token, kept safe
The system SHALL accept a fine-grained (`github_pat_`) or a classic (`ghp_`) GitHub token, and SHALL warn that a classic one reaches every repository of its owner. A token kept for one person SHALL be encrypted under this device's own key and that person's app lock key. No token SHALL be in plain text in the code, the repository, CI, a backup or an export.

#### Scenario: Another device
- **WHEN** a copy of this device's storage is opened on another device
- **THEN** a token kept for one person SHALL NOT open

#### Scenario: A classic token
- **WHEN** a classic token (ghp_) is pasted
- **THEN** it SHALL be accepted with a warning that it reaches every repository of its owner

## ADDED Requirements

### Requirement: A token shared with every approved device
The system SHALL keep a shared token in the users file only as ciphertext under a key derived from the notes' data key. Every device that opens the notes SHALL publish its changes with it, unless its person keeps a token of their own.

#### Scenario: Shared
- **WHEN** a token is kept with Share with every approved device on
- **THEN** the users file SHALL hold it encrypted, and the file SHALL be published

#### Scenario: Stop sharing
- **WHEN** Stop sharing the token is tapped
- **THEN** the token SHALL be taken out of the users file, and the file SHALL be published
