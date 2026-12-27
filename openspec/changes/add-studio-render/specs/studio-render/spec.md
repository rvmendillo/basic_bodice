## ADDED Requirements
### Requirement: Opt-in sealed upload
The app SHALL send face photos for a Studio render only after the user confirms each time. The photos SHALL be redrawn as JPEG without metadata and sealed to the repository's studio key.
#### Scenario: Not confirmed
- **WHEN** the user picks photos and declines the confirmation
- **THEN** nothing is sent to GitHub

#### Scenario: Sealed request
- **WHEN** the user confirms
- **THEN** the request on the `studio` branch is a sealed envelope (`v`, `epk`, `iv`, `ct`) with no photo or look in the clear

### Requirement: Studio key set-up
The app SHALL make the studio key on the device, publish only its public half as `studio.pub`, and show the private half once for the user to paste as the `STUDIO_KEY` secret, without keeping it.
#### Scenario: Set up
- **WHEN** the user taps Set up the studio
- **THEN** `studio.pub` is published on the default branch and the secret is shown, not stored, and cleared when the sheet closes

### Requirement: Sealed render back, deleted when done
The job SHALL seal each render to the request's one-time key and delete the request. The app SHALL open the render with the key kept on the device and delete it from GitHub once fetched.
#### Scenario: Render fetched
- **WHEN** the render is on the `studio` branch and the user checks for it
- **THEN** the stills and the clip are shown, and the render is deleted from GitHub

#### Scenario: Not ready
- **WHEN** the user checks before the render is made
- **THEN** the sheet says it is being made and nothing changes
