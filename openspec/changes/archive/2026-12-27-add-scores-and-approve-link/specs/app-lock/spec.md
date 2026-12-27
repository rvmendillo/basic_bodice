## ADDED Requirements

### Requirement: The lock screen is drawn first
The web app SHALL draw its lock screen from the page itself, before any of its code runs, and SHALL remove it only once the app has found that no lock applies on this device or a user has unlocked.

#### Scenario: Opening the app
- **WHEN** the page first paints
- **THEN** only the lock screen SHALL show, and none of the app's screens

### Requirement: Measured scores
The web app's built site SHALL score 100 in Lighthouse Best Practices, Accessibility and SEO, in both mobile and desktop modes, and at least 95 in Performance, checked in CI.

#### Scenario: CI
- **WHEN** CI builds the site
- **THEN** Lighthouse SHALL run in every category, mobile and desktop, and a score below its floor SHALL fail the build
