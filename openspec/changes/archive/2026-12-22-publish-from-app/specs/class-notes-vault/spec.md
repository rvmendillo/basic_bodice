## MODIFIED Requirements

### Requirement: Changes are published as a file
The system SHALL keep any change to the notes file as a download until it is published; it works on the device until the notes close. A publisher with their own token kept on the device MAY publish the users file from the app instead.

#### Scenario: approval
- **WHEN** a device is approved
- **THEN** Download updated vault appears and the change lasts only once published

#### Scenario: Published at once
- **WHEN** a change is made and the person who is in has a GitHub token kept on this device
- **THEN** the users file SHALL be committed to the source branch and to gh-pages, and nothing SHALL wait afterwards

#### Scenario: Publish now
- **WHEN** publishing fails, or a change waits from before
- **THEN** the change SHALL keep waiting with Publish now and the download

## ADDED Requirements

### Requirement: A publisher's own token, kept safe
The system SHALL accept only a fine-grained GitHub token. It SHALL keep the token encrypted under a key from this device's own key and the app lock key of the person who saved it. It SHALL never put the token in the code, the repository, CI, a backup or an export.

#### Scenario: Another device
- **WHEN** a copy of this device's storage is opened on another device
- **THEN** the token SHALL NOT open

#### Scenario: A classic token
- **WHEN** a classic token (ghp_) is pasted
- **THEN** it SHALL be refused, because it reaches every repository of its owner

### Requirement: No lost update
The system SHALL refuse to publish when the users file on either branch differs from the one the notes were opened from, before anything is written.

#### Scenario: Someone published first
- **WHEN** the users file on GitHub changed since the notes were opened here
- **THEN** nothing SHALL be written, and the message SHALL say to open the notes again and redo the change
