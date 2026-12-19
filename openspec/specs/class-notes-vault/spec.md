# class-notes-vault Specification

## Purpose
The encrypted class notes and the ways to open them.

## Requirements

### Requirement: Never in plain form
The system SHALL publish the class notes only encrypted (vault v3: AES-256-GCM, a random data key wrapped per way in).

#### Scenario: the published file
- **WHEN** anyone downloads notes.enc.json
- **THEN** it holds no readable text, caption, image or count

### Requirement: Ways in
The system SHALL open the notes with the passphrase, a recovery code (strict mode), an approved device (Face ID through WebAuthn PRF), a security key or an NFC tag, each optionally with a PIN and the authenticator code.

#### Scenario: Face ID with a PIN
- **WHEN** an approved device has a required PIN
- **THEN** Face ID alone is refused and Face ID plus the PIN opens the notes

### Requirement: Changes are published as a file
The system SHALL keep any change to the notes file as a download until it is published; it works on the device until the notes close.

#### Scenario: approval
- **WHEN** a device is approved
- **THEN** Download updated vault appears and the change lasts only once published
