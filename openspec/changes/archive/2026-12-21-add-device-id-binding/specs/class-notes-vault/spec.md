## ADDED Requirements

### Requirement: Device ID binding
The system SHALL show this device's public ID and SHALL let a device approved by request, or an approval without a device ID, be bound to its own device's ID (the key re-wrapped with the device key joined in, the request wrap removed) with its own PIN and options; it SHALL never create an entry that is not bound to a device, and SHALL refuse the binding on any other device without changing the notes.

#### Scenario: options chosen at registration
- **WHEN** a device registers with a PIN and is approved, and then opens the notes with Face ID
- **THEN** its entry becomes bound to its device ID with that PIN, and the change waits to be published

#### Scenario: another device
- **WHEN** another device, even with the same synced passkey, taps Update to this device's ID or changes that entry's PIN
- **THEN** it says "This can only be done on <name>'s device." and the notes file is unchanged

#### Scenario: an older approval
- **WHEN** an approval without a device ID opens on its own device and the user taps Update to this device's ID
- **THEN** the entry carries this device's ID and no other device can open the notes with it

## MODIFIED Requirements

### Requirement: Sealed voiceover
The system SHALL play a spoken reading of each page from audio sealed in the notes file under the same data key, and SHALL read on to the next page when asked; the audio never exists in plain form outside memory. It SHALL try to play without a format pre-check and say the device cannot play the voice only when playing reports an unsupported format.

#### Scenario: Read on
- **WHEN** the voice of a page ends and Read on is on
- **THEN** the next page opens and its voice plays

#### Scenario: unsupported format
- **WHEN** play() rejects with NotSupportedError or the audio element reports a decode or unsupported-source error
- **THEN** the app says "This device can't play the voice (needs iOS 17 or later)."
