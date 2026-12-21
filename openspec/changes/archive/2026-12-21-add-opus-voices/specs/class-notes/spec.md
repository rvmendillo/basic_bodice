## ADDED Requirements

### Requirement: Compact voices
The sealed voices SHALL be Opus at 16 kbps mono in MP4.

#### Scenario: Unsupported device
- **WHEN** the browser cannot play Opus in MP4 and the user taps Play
- **THEN** the app SHALL say the device can't play the voice and needs iOS 17 or later
