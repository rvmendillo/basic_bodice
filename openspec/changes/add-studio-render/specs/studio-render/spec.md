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
The app SHALL make the studio key on the device, publish only its public half as `studio.pub`, and save the private half as the repository's `STUDIO_KEY` Actions secret with the app's GitHub token, sealed to GitHub's own key for the repository. It SHALL NOT keep or log the private half. When the token may not write secrets, the app SHALL show the private half once for the user to paste, and clear it when the sheet closes. Publishing the public half SHALL NOT start a test run or a deploy.
#### Scenario: Set up in one tap
- **WHEN** the user taps Set up the studio and the token may write Actions secrets
- **THEN** the secret is saved in the repository, `studio.pub` is published on the default branch, and nothing is shown to copy

#### Scenario: A token without that permission
- **WHEN** GitHub refuses the secret
- **THEN** `studio.pub` is published and the secret is shown once to paste, not stored, and cleared when the sheet closes

#### Scenario: Tapped again while it works
- **WHEN** the user taps Set up the studio twice
- **THEN** one key is made

### Requirement: A studio key is not replaced by accident
The app SHALL ask before it replaces a studio key that exists, saying that photos already sent can no longer be opened and that other phones must accept the new key. It SHALL show whether the studio is set up, since when, and a 6-digit code of its key. When the key was published after its secret was last saved, the app SHALL say so and SHALL NOT send photos.
#### Scenario: Not replaced
- **WHEN** a studio key exists and the user declines the question
- **THEN** neither `studio.pub` nor the secret changes

#### Scenario: The secret belongs to an earlier key
- **WHEN** `studio.pub` changed after `STUDIO_KEY` was last saved
- **THEN** the sheet says that the studio must be set up again, and no photos are sent

#### Scenario: Another phone sees a new key
- **WHEN** the key on GitHub is not the one this phone trusts
- **THEN** no photos are sent, and the phone shows the new key's code and Use the new key

### Requirement: The render finishes in time
The job SHALL give each render a time limit within the workflow's own, make the three stills first at full size, and make the turn in the time left. If the turn cannot be made, the stills SHALL be sent without it. A render of one person SHALL take under 20 minutes on a four-core runner.
#### Scenario: A slow machine
- **WHEN** the pictures take longer than expected
- **THEN** each is stopped at its limit and the render still comes back

#### Scenario: The turn fails
- **WHEN** the stills are made and the turn is not
- **THEN** the stills are sealed and sent back

### Requirement: The job always answers
For every request the job SHALL leave a render, or a sentence that says what to do, and delete the request. It SHALL tell apart: the secret is not the studio key in use, the photos were sealed to an earlier key, no face could be read, and the time ran out. The answer SHALL NOT say what is in a photo.
#### Scenario: Photos sealed to an earlier key
- **WHEN** a request cannot be opened and the secret is the key in `studio.pub`
- **THEN** the app says that the photos were sealed to an earlier key and to send them again

### Requirement: Truthful progress
While a render is on its way the app SHALL show what is happening, with the minutes passed and expected. A job that failed, was cancelled or ran out of time SHALL be shown as stopped, with Try again, which sends the same sealed request again.
#### Scenario: The job was stopped
- **WHEN** the job ended without a render
- **THEN** the sheet says that it stopped and offers Try again

#### Scenario: Try again
- **WHEN** the user taps Try again
- **THEN** the same sealed photos start a new job, without choosing them again

#### Scenario: The photos are gone
- **WHEN** the user taps Try again and the request is no longer on GitHub
- **THEN** the app says to choose the photos again

### Requirement: Sealed render back, deleted when done
The job SHALL seal each render to the request's one-time key and delete the request. The app SHALL open the render with the key kept on the device and delete it from GitHub once fetched.
#### Scenario: Render fetched
- **WHEN** the render is on the `studio` branch and the user checks for it
- **THEN** the stills and the clip are shown, and the render is deleted from GitHub

#### Scenario: Not ready
- **WHEN** the user checks before the render is made
- **THEN** the sheet says it is being made and nothing changes

### Requirement: The last render stays on the phone
The app SHALL keep the last render on the phone, sealed to its one-time key, until its person deletes it or the next render comes. On a shared phone each person SHALL see only their own. A render on its way that the user forgets SHALL be taken off GitHub with its photos.
#### Scenario: Opened again
- **WHEN** the sheet is opened after the render was shown and closed
- **THEN** the render is shown again, from the phone

#### Scenario: Another person on the same phone
- **WHEN** someone else signs in and opens the sheet
- **THEN** the first person's render is neither shown nor fetched

#### Scenario: Deleted
- **WHEN** the user deletes the render
- **THEN** it and its key are gone from the phone

#### Scenario: Forgotten
- **WHEN** the user forgets a render on its way
- **THEN** its sealed photos are deleted from GitHub and the phone stops waiting
