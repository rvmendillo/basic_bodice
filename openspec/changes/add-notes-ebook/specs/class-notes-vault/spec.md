## ADDED Requirements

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
