## ADDED Requirements

### Requirement: The face scan starts and says what is wrong
The native app SHALL ask for camera access before the scan's session runs, and SHALL start the session once its view is on screen. It SHALL say plainly when the camera is off, has failed, is interrupted or cannot track, and SHALL offer Try again. It SHALL keep the front view after 3 steady frames (turn under 10°, tilt under 20°) and each side between 15° and 45°.

#### Scenario: First scan
- **WHEN** the user opens the scan for the first time
- **THEN** the app SHALL ask for camera access, and then SHALL show the camera

#### Scenario: A camera image that cannot be read
- **WHEN** a kept frame cannot be read
- **THEN** the app SHALL say so and offer Try again, rather than stay stuck

### Requirement: The scanned shape on the head
The native app SHALL move the head onto a scanned face's surface by up to 12 mm, fading at the scan's edge.

#### Scenario: A measured face shape
- **WHEN** a scanned face is worn
- **THEN** the head's front SHALL follow the scan wherever it is within 12 mm

### Requirement: App lock first
The native app SHALL, on an iPhone with a passcode, show only its lock view until Face ID or the passcode succeeds. It SHALL cover its screens while inactive, and SHALL lock again when it comes back after the "Lock after" time (Immediately by default, or 1 or 5 minutes).

#### Scenario: Launch
- **WHEN** the app opens
- **THEN** the first view SHALL be the lock view

#### Scenario: Back from the Home Screen
- **WHEN** the user returns after the Lock after time
- **THEN** the app SHALL be locked

### Requirement: The Pattern screen as on the web
The native app SHALL draw the pattern as the web does: on white, with a 1" grid, back pieces blue (#0a84ff) and front pieces red (#ff375f), with a legend, a zoom bar and Labels and Grid switches. Its PDF and PNG SHALL use the same colours and grid.

#### Scenario: Grid switched off
- **WHEN** the user turns Grid off
- **THEN** the pattern SHALL be drawn without the grid, and the setting SHALL be kept
