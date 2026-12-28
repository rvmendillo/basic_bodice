## ADDED Requirements

### Requirement: Keeping everything downloaded is a choice
The larger downloads SHALL be fetched by themselves only when Keep everything downloaded is on. It SHALL be off until switched on, and SHALL say how much it downloads. Updating the app itself SHALL NOT depend on it.

#### Scenario: Off
- **WHEN** Keep everything downloaded is off and a new version starts
- **THEN** only the app itself SHALL have been downloaded, and packages already on the device SHALL stay
