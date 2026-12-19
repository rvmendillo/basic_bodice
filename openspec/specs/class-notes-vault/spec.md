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

### Requirement: Notes as an ebook
The system SHALL present the unlocked typed notes as a book with a table of contents, one page at a time, where a page that names an app step shows the app's drawing of that step with the new lines animated (still when reduced motion is asked).

#### Scenario: Contents
- **WHEN** the user opens Read as a book and taps Contents
- **THEN** every page is listed by chapter and tapping one opens it

### Requirement: Sealed voiceover
The system SHALL play a spoken reading of each page from audio sealed in the notes file under the same data key, and SHALL read on to the next page when asked; the audio never exists in plain form outside memory.

#### Scenario: Read on
- **WHEN** the voice of a page ends and Read on is on
- **THEN** the next page opens and its voice plays
