# studio-roles

## ADDED Requirements

### Requirement: A role given with the approval
The owner SHALL be able to give a device its role while approving it. The device's key SHALL then be taken from the request whose safety code was compared. That key SHALL be kept in the list under the owner's signature, also when the device gets no role yet.

#### Scenario: A role later
- **WHEN** the owner gives a role to a device that was approved for its own backup only
- **THEN** it is in the organization at its next sync, without asking and without another code

#### Scenario: Another key under its name
- **WHEN** someone asks to join in that device's name with another key
- **THEN** that request waits for the owner's tap and shows its own safety code
