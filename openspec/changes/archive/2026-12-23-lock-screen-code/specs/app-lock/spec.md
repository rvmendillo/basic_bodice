## ADDED Requirements

### Requirement: The authenticator code on the lock screen
When this device's way in needs the authenticator code, the lock screen SHALL ask for it with Face ID and SHALL check it before the app opens. The class notes SHALL NOT ask for it again in that session.

#### Scenario: Code needed
- **WHEN** this device's way in has its code switched on and the lock screen opens
- **THEN** it SHALL show the Authenticator code field, and Face ID SHALL NOT be asked while the field is empty

#### Scenario: A wrong code
- **WHEN** Face ID passes with a wrong code
- **THEN** the app SHALL stay locked and say "Wrong authenticator code."

#### Scenario: The right code
- **WHEN** Face ID passes with the right code
- **THEN** the app SHALL open, and the notes opened with that face check SHALL NOT ask for the code again

#### Scenario: Restore after a data clear
- **WHEN** an approval that needs the code is restored with Face ID
- **THEN** the code SHALL be asked, and nothing SHALL be restored without the right code
