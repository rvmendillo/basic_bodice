# device-lock-and-users

## ADDED Requirements

### Requirement: One approval for the app and the organization
A registration request SHALL carry the device's Studio key inside its sealed part, so that its safety code covers it. On the organization's owner's device, approving SHALL ask for one choice: only its own backup, or a role. With a role the device SHALL be in the organization with that approval, a role that sees money included. One approved for its own backup only SHALL get a role later without comparing codes again. On any other device the page SHALL say that the owner gives roles.

#### Scenario: A new device with a role that sees money
- **WHEN** the owner compares the safety code, chooses Accounting staff and approves
- **THEN** the device opens the app with Face ID and has the Studio with its money, without asking a second time

#### Scenario: Only its own backup
- **WHEN** the owner approves a device with Only its own backup
- **THEN** it opens the app, and is in no organization until the owner gives it a role

#### Scenario: Nothing chosen
- **WHEN** the owner taps Approve without choosing
- **THEN** nothing is approved, and the app asks to choose first

#### Scenario: A request from an earlier version
- **WHEN** the request has no Studio key
- **THEN** the device is approved for the app as before, and asks to join later

#### Scenario: Changed on its way
- **WHEN** somebody puts another Studio key into the request
- **THEN** the safety codes differ
