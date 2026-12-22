## ADDED Requirements

### Requirement: A closer profile from a free server, only by consent
The app SHALL send a face photo to the free public server only after the person taps the option and confirms a warning each time, and SHALL use the server's 3D head to give the 1:1 face shape its depth.

#### Scenario: Not confirmed
- **WHEN** the person taps the option and does not confirm
- **THEN** nothing SHALL be sent

#### Scenario: Confirmed
- **WHEN** the person confirms
- **THEN** the photo SHALL go re-encoded, without metadata, and the face geometry check SHALL include the profile

#### Scenario: The server cannot help
- **WHEN** the server's allowance is used up, it is busy or unreachable
- **THEN** the app SHALL say so and keep the match made on the phone
