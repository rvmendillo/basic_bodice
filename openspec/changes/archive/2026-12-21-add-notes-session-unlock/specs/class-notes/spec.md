## ADDED Requirements

### Requirement: App lock opens the class notes
The class notes SHALL open without another authentication for a user who unlocked the app at the lock screen, for the rest of that app session, and SHALL ask every time for a user without an app lock.

#### Scenario: Locked user opens notes again
- **WHEN** a locked user unlocked the app and opens the notes a second time
- **THEN** the notes SHALL open without asking

#### Scenario: Open user
- **WHEN** a user without an app lock opens the notes
- **THEN** the notes SHALL ask for authentication each time
